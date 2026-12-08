// Feuille de contrôle et « Je signe » (05/12/2026, étape 6 ; FC1, FCR3, FCR4 ; spécifications § 3).
// Toute balise <div class="feuille-ctrl" data-decl="lmnp|fci|chelsy|perso" data-an="AAAA"> est remplie : une ligne par case
// à saisir sur impots.gouv, dans l'ordre de l'écran de saisie, avec son montant, sa pièce source et ses contrôles.
// « Je signe » n'est possible que si la feuille est signable ; la signature est vérifiée et enregistrée par le serveur.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const eur = (v) => (v == null ? '—' : `${Number(v).toLocaleString('fr-FR')} €`);
  const quand = (d) => new Date(d).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  function rendu(f, decl, an) {
    if (!f) return `<section class="bloc"><h2>Feuille de contrôle ${esc(an)}</h2><p class="sous">Pas encore de feuille : les chiffres de ${esc(an)} ne sont pas prêts. <a href="/api/home?op=planb&decl=${encodeURIComponent(decl)}&an=${encodeURIComponent(an)}">Plan B (mode d’emploi manuel)</a></p></section>`;
    const s = f.signature || { etat: 'non signée' };
    const etat = s.etat === 'signée' ? `✅ Signée le ${esc(quand(s.quand))}` : s.etat === 'à resigner' ? '⚠ À resigner : un chiffre a changé depuis la signature' : 'Pas encore signée';
    const bouton = s.etat === 'signée' ? `<button class="plein" data-imprimer>Imprimer ou garder en PDF</button>` : f.signable ? `<button class="plein" data-signer="${esc(decl)}" data-an="${esc(an)}">Je signe</button>` : `<p class="erreur">Signature impossible : ${esc(f.raisons.join(' ; '))}</p>`;
    const lignes = f.lignes.map((l) => `<tr${l.controles.some((c) => !c.ok) ? ' class="ko"' : ''}><td class="num">${l.n}</td><td>${esc(l.formulaire)}</td><td class="num">${esc(l.case)}</td><td class="txt">${esc(l.clair)}</td><td>${eur(l.montant)}${l.ecartN1 ? ' <small class="a-verifier">très différent de l’an dernier</small>' : ''}</td><td class="txt"><small>${esc(l.sources.map((x) => x.nom).join(', ') || 'sans pièce')}</small></td></tr>`).join('');
    // 06/12 (COL5 perso) : ligne banque de la feuille perso (débits jugés, à justifier > 45 jours, PayPal, comptes non repris)
    const b = f.banque, banque = b ? `<p class="${b.bloquant ? 'erreur' : 'sous'}">${b.exemptee ? 'ℹ' : b.bloquant ? '✖' : '✅'} ${esc(b.texte)}</p>${(b.nonRepris || []).length ? `<p class="sous">Comptes non repris ici : ${b.nonRepris.map((n) => `${esc(n.compte)} (${esc(n.raison)}${n.debits ? `, ${n.debits} débit${n.debits > 1 ? 's' : ''}` : ''})`).join(' ; ')}</p>` : ''}` : '';
    // 08/12 : déclaration préparée avant le dépôt : un papier absent = case « manquante », montrée ici ; le reste est calculé
    const manquants = (f.manquants || []).length ? `<div class="manquants"><p><b>${f.manquants.length} case${f.manquants.length > 1 ? 's' : ''} manquante${f.manquants.length > 1 ? 's' : ''}</b> (ne bloque pas le calcul des autres) :</p><ul class="points">${f.manquants.map((m) => `<li>🟠 ${esc(m.case)} : ${esc(m.texte)}</li>`).join('')}</ul></div>` : '';
    const totaux = f.totaux.length ? `<p class="sous">Totaux de contrôle à comparer avec impots.gouv : ${f.totaux.map((t) => `${esc(t.nom)} = ${eur(t.montant)}`).join(' · ')}</p>` : '';
    return `<section class="bloc feuille"><h2>Feuille de contrôle : ${esc(f.titre)} ${esc(an)}</h2>
      <p><b>${etat}</b>${f.preparee ? ` · préparée par Mon QG avant le dépôt${f.provisoire ? `, <b>provisoire</b> : connu au ${esc(String(f.provisoire).split('-').reverse().join('/'))}, recalculé à chaque ouverture` : ''}` : ''}</p>${bouton}${manquants}${banque}${totaux}
      <p class="sous"><a href="/api/home?op=planb&decl=${encodeURIComponent(decl)}&an=${encodeURIComponent(an)}">Télécharger le plan B</a> (mode d’emploi manuel et cases, suffit sans Mon QG)</p>
      <details><summary>${f.lignes.length} case${f.lignes.length > 1 ? 's' : ''} à saisir, dans l’ordre de l’écran impots.gouv</summary>
      <table class="calcul"><thead><tr><th>N°</th><th>Formulaire</th><th>Case</th><th></th><th>Montant</th><th>Pièce</th></tr></thead><tbody>${lignes}</tbody></table></details>
      <p class="sous">Version ${esc(f.empreinte.slice(0, 12))}. Un chiffre qui change annule la signature.</p></section>`;
  }

  async function remplir(el) {
    el.dataset.fait = '1';
    // 06/12 : sans data-an, l'année est choisie par le serveur (règle unique api/_calendrier.js › anneeSuivie) et renvoyée
    const decl = el.dataset.decl, demande = el.dataset.an ? `&an=${encodeURIComponent(el.dataset.an)}` : '';
    el.innerHTML = '<p class="charge">Feuille de contrôle…</p>';
    try {
      const r = await fetch(`/api/home?op=feuille&decl=${encodeURIComponent(decl)}${demande}`, { credentials: 'same-origin' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message || j.error || 'Erreur ' + r.status);
      el.innerHTML = rendu(j.feuille, decl, String(j.an));
      if (j.feuille && window.apresDepot) window.apresDepot(el, j.feuille, decl, String(j.an), j.casesDeficits); // 06/12 (FC3, P7, P9) : public/apres-depot.js
    } catch (e) { el.innerHTML = `<section class="bloc"><p class="erreur">Feuille de contrôle illisible : ${esc(e.message)}</p></section>`; }
  }

  // FC1 : feuille signée = PDF (impression du navigateur, seule la feuille est imprimée, tout dépliée)
  document.addEventListener('click', (ev) => {
    const p = ev.target instanceof Element ? ev.target.closest('[data-imprimer]') : null;
    if (!p) return;
    const sec = p.closest('.feuille'); if (!sec) return;
    sec.querySelectorAll('details').forEach((d) => { d.open = true; });
    document.body.classList.add('imprime-feuille'); sec.classList.add('a-imprimer');
    window.print();
    document.body.classList.remove('imprime-feuille'); sec.classList.remove('a-imprimer');
  });
  const st = document.createElement('style');
  st.textContent = '@media print{body.imprime-feuille *{visibility:hidden}body.imprime-feuille .a-imprimer,body.imprime-feuille .a-imprimer *{visibility:visible}body.imprime-feuille .a-imprimer{position:absolute;left:0;top:0;width:100%}body.imprime-feuille .a-imprimer button{display:none}}';
  document.head.appendChild(st);

  document.addEventListener('click', async (ev) => {
    const b = ev.target instanceof Element ? ev.target.closest('[data-signer]') : null;
    if (!b) return;
    if (!confirm('Je signe : j’ai relu la feuille, chaque case a sa pièce, et je recopierai ces montants sur impots.gouv.')) return;
    b.setAttribute('disabled', '');
    const r = await fetch('/api/home?op=signer', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decl: b.dataset.signer, an: Number(b.dataset.an) }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { alert(j.message || j.error || 'Signature refusée'); b.removeAttribute('disabled'); return; }
    const el = b.closest('.feuille-ctrl'); if (el) remplir(el);
  });
  const chercher = () => document.querySelectorAll('.feuille-ctrl:not([data-fait])').forEach(remplir);
  new MutationObserver(chercher).observe(document.documentElement, { childList: true, subtree: true });
  chercher();
})();
