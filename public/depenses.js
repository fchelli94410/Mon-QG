// Onglet « Dépenses du mois » des sociétés tenues (26/11/2026, demande de Franck).
// Données : /api/home?op=<société>&vue=depenses (rapprochement fait par le robot du pointage, robots/depenses.mjs).
// D'abord les écarts à régler (une question à la fois, gros boutons), puis les notes de frais du mois, prêtes à imprimer.
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); const NOM_COMPLET = esc((window.QG_REGLAGES || {}).nomComplet || 'à remplir dans les réglages'); // 07/12 (T13) : lu dans public/reglages.js
  const eur = (n) => (n == null ? '–' : n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €');
  const date = (iso) => String(iso || '').split('-').reverse().join('/');
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const nomMois = (m) => `${MOIS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
  // 07/12 (T13) : sociétés, noms et lien des frais km lus dans public/reglages.js (écrit depuis config/gestion.json)
  const SOC = (window.QG_REGLAGES || { societes: [] }).societes;
  const NOMS = Object.fromEntries(SOC.map((x) => [x.court, x.nom]));
  const parCourt = (c) => SOC.find((x) => x.court === c) || null;
  // V3 : statut jugé par le serveur (statutJuge de api/_banque_juge.js : « justifié » sans papier = à justifier)
  const statutJuge = (l) => l.statutJuge || l.statut;
  // 26/11 (Franck) : raccourci vers SON tableau de frais km (il le tient lui-même et le fournit chaque mois si besoin)
  const COULEUR = { 'remboursée': 'var(--ok)', 'remboursée avec un écart': 'var(--manque)', 'définitive': 'var(--verif)', 'en attente': 'var(--manque)', 'faite à la main (tableur)': 'var(--verif)' };

  function tableNote(n) {
    return `<table class="calcul"><thead><tr><th>Date</th><th>Fournisseur</th><th>Objet</th><th>Payé avec</th><th>Montant</th><th>Justificatif</th></tr></thead><tbody>
      ${n.items.map((x) => `<tr><td>${date(x.date)}</td><td>${esc(x.fournisseur)}</td><td>${esc(x.objet)}</td><td>${esc(x.paye)}</td><td>${eur(x.montant)}</td><td>${x.justificatif === 'OK' ? '✓ OK' : '<b>MANQUANT</b>'}</td></tr>`).join('')}
      <tr class="tot"><td colspan="4">Total à rembourser</td><td>${eur(n.total)}</td><td></td></tr></tbody></table>`;
  }

  function html(dep, societe) {
    const nom = NOMS[societe] || societe;
    if (!dep) return '<p class="charge">Lecture du rapprochement…</p>';
    if (dep.erreur) return `<div class="bloc"><p class="erreur">${esc(dep.erreur)}</p></div>`;
    const intro = `<section class="bloc"><h2>Dépenses de ${esc(nom)}</h2><p class="sous">Chaque mois, après tes relevés, le robot lit tous tes comptes. Il rapproche chaque dépense de sa facture, range ce qui est à ${esc(nom)} et prépare la note de frais de ce que tu as payé de ta poche.${dep.maj ? ` Dernier passage : ${date(dep.maj.slice(0, 10))}.` : ''}</p>${(parCourt(societe) || { ecran: {} }).ecran.lienFraisKm ? `<p><a class="btn" href="${esc(parCourt(societe).ecran.lienFraisKm)}" target="_blank" rel="noopener">🚗 Mon outil frais km (Excel)</a></p>` : ''}</section>`;
    if (dep.absent || dep.robotAncien) return intro + '<section class="bloc"><p class="vide">Le premier rapprochement arrive au prochain passage du robot (le 10 du mois, ou à la demande).</p></section>';
    const ecarts = dep.ecarts || [];
    const blocEcarts = `<section class="bloc"><h2>À régler (${ecarts.length})</h2>${ecarts.length ? `<ul class="afaire">${ecarts.map((e) => `<li><span class="bien">${date(e.date)}</span><span>${esc(e.question)}<br><span class="ou">${esc(e.libelle)} · ${esc(e.compte)}</span>
      <span class="choix">${e.type === 'classer' || /perso|g[ée]n[ée]rale|n26|trade/i.test(e.compte)
        ? `<button class="btn petit" data-dep="${esc(e.cle)}" data-d="${esc((parCourt(societe) || { id: societe.toLowerCase() }).id)}">Oui, ${esc(nom)}</button>${SOC.filter((x) => x.court !== societe).map((x) => `<button class="btn petit" data-dep="${esc(e.cle)}" data-d="${esc(x.id)}">${esc(x.court)}</button>`).join('')}<button class="btn petit" data-dep="${esc(e.cle)}" data-d="perso">Perso</button>`
        : `<span class="ou">Dépose la facture dans le dossier des frais du mois : elle sera trouvée au prochain passage.</span>`}</span></span><span class="quand">${eur(e.montant)}</span></li>`).join('')}</ul>` : '<p class="vide">Rien à régler.</p>'}</section>`;
    const notes = (dep.ndf || []).slice().sort((a, b) => b.mois.localeCompare(a.mois));
    const blocNotes = `<section class="bloc"><h2>Notes de frais</h2><p class="sous">Ce que tu as payé de ta poche pour ${esc(nom)}. Une note devient définitive quand chaque ligne a sa facture et qu’aucune question ne reste. Tu l’imprimes ou tu la gardes en PDF, tu la signes, puis ${esc(nom)} te rembourse par virement avec son numéro en libellé.</p>
      ${notes.length ? notes.map((n) => `<details class="site"${n.etat === 'en attente' || n.etat === 'définitive' ? ' open' : ''}><summary><b>${esc(nomMois(n.mois))}</b> — ${eur(n.total)} <span class="etat" style="color:${COULEUR[n.etat] || 'inherit'}">${esc(n.etat)}${n.manquants ? ` · ${n.manquants} facture${n.manquants > 1 ? 's' : ''} manquante${n.manquants > 1 ? 's' : ''}` : ''}${n.questions ? ` · ${n.questions} question${n.questions > 1 ? 's' : ''}` : ''}${n.rembourse ? ` · virement de ${eur(n.rembourse.montant)} le ${date(n.rembourse.date)}${n.rembourse.ecart ? ` (écart ${eur(n.rembourse.ecart)})` : ''}` : n.etat === 'définitive' ? ' · à te rembourser' : ''}</span></summary>
        ${n.items.length ? tableNote(n) : '<p class="vide">Aucune dépense payée en perso ce mois-ci.</p>'}
        ${/définitive|remboursée/.test(n.etat) ? `<p><button class="btn" data-imprimer="${esc(n.mois)}">Imprimer la note ${esc(n.numero)}</button></p>` : ''}</details>`).join('') : '<p class="vide">Aucune note de frais pour l’instant.</p>'}</section>`;
    const surCompte = (dep.lignes || []).filter((l) => l.paye === 'société');
    const ok = surCompte.filter((l) => statutJuge(l) !== 'à justifier').length;
    const blocCompte = `<section class="bloc"><h2>Compte de ${esc(nom)}</h2><p>${ok} dépense${ok > 1 ? 's' : ''} sur ${surCompte.length} ont leur facture ou n’en ont pas besoin.</p></section>`;
    return intro + blocEcarts + blocNotes + blocCompte;
  }

  // Note imprimable, en bonne et due forme (une page, à signer)
  function imprimer(n) {
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(n.numero)}</title><style>
      body{font-family:Arial,sans-serif;margin:32px;color:#222}h1{font-size:20px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin:16px 0;font-size:13px}
      th,td{border:1px solid #999;padding:6px;text-align:left}td:nth-child(5){text-align:right;white-space:nowrap}.tot td{font-weight:bold}.sig{margin-top:40px;display:flex;justify-content:space-between}
      </style></head><body><h1>Note de frais ${esc(n.numero)}</h1>
      <p>Société : <b>${esc(NOMS[n.societe] || n.societe)}</b><br>Bénéficiaire : ${NOM_COMPLET}, gérant<br>Période : ${esc(nomMois(n.mois))}</p>
      ${tableNote(n)}
      <p>Dépenses engagées dans l’intérêt de la société, payées personnellement par le bénéficiaire. Justificatifs joints (copies fiables).<br>
      Remboursement par virement de la société, libellé « ${esc(n.numero)} ».</p>
      <div class="sig"><div>Fait le ${new Date().toLocaleDateString('fr-FR')}</div><div>Approuvé par le gérant<br><br>Signature :</div></div>
      </body></html>`);
    w.document.close();
    w.focus();
    w.print();
  }

  function brancher(root, { dep, an, recharger }) {
    root.querySelectorAll('[data-dep]').forEach((b) => {
      b.onclick = async () => {
        b.disabled = true;
        try {
          const r = await fetch('/api/lmnp-decision', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ an, cle: b.dataset.dep, decision: b.dataset.d }) });
          const j = await r.json().catch(() => ({}));
          if (!r.ok || j.erreur) throw new Error(j.erreur || j.message || 'Erreur ' + r.status);
          recharger();
        } catch (e) { b.disabled = false; alert('Pas enregistré : ' + e.message); }
      };
    });
    root.querySelectorAll('[data-imprimer]').forEach((b) => { b.onclick = () => { const n = (dep.ndf || []).find((x) => x.mois === b.dataset.imprimer); if (n) imprimer(n); }; });
  }

  window.Depenses = { html, brancher };
})();
