// Après la saisie sur impots.gouv (06/12/2026 ; FC3, P7, P9), sous la feuille de contrôle de chaque déclaration :
//  - FC3 : un petit formulaire pour recopier les montants relus sur impots.gouv (une case par ligne de la feuille, plus les
//          totaux) ; « Comparer » les garde et montre chaque écart, case par case. Perso : « Lire le PDF de la déclaration ».
//  - P7 (perso) : déficits LMNP 5GA à 5GJ préremplis comparés au registre ; les 10 cases sont dans le formulaire (clés
//          « 2042 C PRO 5GA »…, lues par api/_declaration_controles.js › valeurCase) : une case remplie envoie les 10 (vide = 0) ;
//  - P9 (perso) : PDF de la déclaration et de l'avis de l'année trouvés dans OneDrive, ou manquants.
// Appelé par public/feuille.js (window.apresDepot) une fois la feuille affichée.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const lire = async (url, o) => {
    const r = await fetch(url, { credentials: 'same-origin', ...(o || {}) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message || (j.error === 'onedrive' ? 'OneDrive indisponible' : j.error) || 'Erreur ' + r.status);
    return j;
  };
  const liste = (ok, textes, vide) => (textes.length ? `<ul class="points">${textes.map((t) => `<li>${ok ? '🟠' : '🔴'} ${esc(t)}</li>`).join('')}</ul>` : `<p class="sous">✅ ${esc(vide)}</p>`);

  function vueComparaison(j) {
    if (!j || !j.saisie) return '<p class="sous">Rien de relu pour l’instant.</p>';
    const c = j.comparaison;
    if (c.rienRelu) return `<p class="sous">🟠 Non relu : aucune case de la feuille relue${(j.saisie.nonTrouvees || []).length ? ' (rien trouvé dans le PDF)' : ''}. Recopier les montants à la main.</p>`;
    const non = (j.saisie.nonTrouvees || []).length ? `<p class="sous">Pas trouvées dans le PDF (à recopier) : ${esc(j.saisie.nonTrouvees.join(', '))}</p>` : '';
    return `<p class="sous">Relu le ${esc(new Date(j.saisie.quand).toLocaleString('fr-FR'))} (${esc(j.saisie.source)}) : ${c.nonRelues} case(s) non relue(s).</p>${liste(false, c.ecarts, c.complet ? 'Aucun écart de saisie.' : 'Aucun écart sur les cases relues (relu en partie).')}${non}`;
  }

  // 08/12 (n° 5) : cases de déficits et leur année servies par l'API (config/fiscalite.json › casesDeficitsLMNP), jamais écrites ici
  function formulaire(f, decl, an, casesDeficits) {
    const cle = (l) => `${l.formulaire} ${l.case}`, ligne = (k, clair, d) => `<tr><td>${esc(k)}</td><td class="txt"><small>${esc(clair)}</small></td><td><input data-case="${esc(k)}"${d ? ' data-deficit' : ''} inputmode="decimal" size="9"></td></tr>`;
    const deja = new Set(f.lignes.map(cle));
    const deficits = decl === 'perso' ? Object.entries(casesDeficits || {}).map(([c, y]) => [`2042 C PRO ${c}`, `déficit LMNP de ${y} restant`]).filter(([k]) => !deja.has(k)) : [];
    const lignes = f.lignes.filter((l) => l.montant != null).map((l) => ligne(cle(l), l.clair)).join('') + deficits.map(([k, c]) => ligne(k, c, true)).join('');
    const totaux = (f.totaux || []).map((t) => `<tr><td colspan="2">${esc(t.nom)}</td><td><input data-total="${esc(t.nom)}" inputmode="decimal" size="9"></td></tr>`).join('');
    return `<table class="calcul"><thead><tr><th>Case</th><th></th><th>Relu sur impots.gouv</th></tr></thead><tbody>${lignes}${totaux}</tbody></table>`;
  }

  async function controlesPerso(el, an) {
    const zone = el.querySelector('[data-perso]');
    const [d, a] = await Promise.allSettled([lire(`/api/home?op=deficits&an=${an}`), lire(`/api/home?op=archives&an=${an}`)]);
    const p7 = d.status === 'fulfilled' ? (d.value.rienRelu ? `<p class="sous">🟠 ${esc(d.value.message)}</p>` : d.value.erreur ? `<p class="erreur">${esc(d.value.erreur)}</p>` : liste(false, d.value.ecarts, 'Déficits LMNP 5GA à 5GJ = registre.') + liste(true, d.value.points || [], 'Rien d’autre à vérifier.')) : `<p class="erreur">${esc(d.reason.message)}</p>`;
    const p9 = a.status === 'fulfilled' ? liste(a.value.manques.every((m) => m.niveau === 'orange'), a.value.manques.map((m) => m.texte), `Déclaration et avis des revenus ${an} rangés.`) : `<p class="erreur">${esc(a.reason.message)}</p>`;
    zone.innerHTML = `<h3>Déficits LMNP préremplis (P7)</h3>${p7}<h3>Déclaration et avis archivés (P9)</h3>${p9}`;
  }

  window.apresDepot = async function (hote, f, decl, an, casesDeficits) {
    const el = document.createElement('section');
    el.className = 'bloc apres-depot';
    el.innerHTML = `<h2>Après la saisie sur impots.gouv</h2>
      <details><summary>Recopier les montants relus sur impots.gouv (contrôle case par case)</summary>${formulaire(f, decl, an, casesDeficits)}
      <p><button class="plein" data-comparer>Comparer à la feuille</button>${decl === 'perso' ? ' <button data-pdf>Lire le PDF de la déclaration</button>' : ''}</p></details>
      <div data-resultat><p class="charge">…</p></div>${decl === 'perso' ? '<div data-perso><p class="charge">Déficits et archives…</p></div>' : ''}`;
    hote.appendChild(el);
    const res = el.querySelector('[data-resultat]');
    const montrer = (p) => p.then((j) => { res.innerHTML = vueComparaison(j); if (decl === 'perso') controlesPerso(el, an); }, (e) => { res.innerHTML = `<p class="erreur">${esc(e.message)}</p>`; if (decl === 'perso') controlesPerso(el, an); });
    const envoyer = (corps) => montrer(lire('/api/home?op=saisie&an=' + an, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decl, ...corps }) }));
    el.querySelector('[data-comparer]').addEventListener('click', () => {
      const pris = (sel, k) => Object.fromEntries([...el.querySelectorAll(sel)].filter((i) => i.value.trim()).map((i) => [i.dataset[k], i.value.trim()]));
      const def = [...el.querySelectorAll('input[data-deficit]')], unDeficit = def.some((i) => i.value.trim());
      if (unDeficit) def.forEach((i) => { if (!i.value.trim()) i.value = '0'; }); // une case 5G remplie : les 10 envoyées (P7 lit tout)
      envoyer({ cases: pris('input[data-case]', 'case'), totaux: pris('input[data-total]', 'total') });
    });
    const pdf = el.querySelector('[data-pdf]');
    if (pdf) pdf.addEventListener('click', () => envoyer({ depuisPdf: true }));
    montrer(lire(`/api/home?op=saisie&decl=${encodeURIComponent(decl)}&an=${encodeURIComponent(an)}`));
  };
})();
