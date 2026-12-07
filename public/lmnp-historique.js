// Outil LMNP, écran Les chiffres (L6, 07/12/2026) : historique 2019-2025 des amortissements par bien (config/lmnp.json › deduitsHistorique,
// contrôlé par api/_suivi_deduits.js › historiqueDeduits) et proposition de répartition du différé 39 C (jamais appliquée sans décision de Franck).
// Fichier à part : public/lmnp.js est au plafond de lignes. Il ne le touche pas : il garde la réponse « vue=chiffres » que lmnp.js demande déjà
// (aucune lecture de plus) et ajoute son bloc quand l'écran Les chiffres est affiché. Tout texte passe par esc ; inconnu = « non trouvé », jamais 0.
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); const PRENOM = esc((window.QG_REGLAGES || {}).prenom || ''); // 07/12 (T13) : lu dans public/reglages.js
  const eur = (c) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const MOT = { prouve: 'prouvé', deduit: 'déduit de la chaîne', non_trouve: 'non trouvé' };
  const MOT39 = { lu: 'état 39 C lu', deduit: 'déduit (39 C non lu)' };

  /** Bloc HTML de l'historique ; '' si rien. @param {any} h suivi.historique @param {{ esc: Function, eur: Function }} o */
  function vue(h, o) {
    const e = (o && o.esc) || esc, m = (o && o.eur) || eur;
    if (!h || !h.parBien || !Object.keys(h.parBien).length) return '';
    const ans = [...new Set(Object.values(h.parBien).flatMap((b) => Object.keys(b.annees || {})))].sort();
    const ou = (v) => (v == null ? 'non trouvé' : m(v));
    const cel = (a) => (!a ? '<td></td>' : `<td>${ou(a.calcule)}<br><span class="sous">cumul ${ou(a.cumulFin)}</span><br><span class="sous">déduit : ${a.deduit == null ? 'non trouvé' : `${m(a.deduit)} (${e(MOT[a.statut] || a.statut)})`}</span></td>`);
    const lignes = Object.entries(h.parBien).map(([nom, b]) => `<tr><td class="doc">${e(nom)}</td>${ans.map((y) => cel(b.annees[y])).join('')}</tr>`).join('');
    const L = h.liasse || {};
    const liasse = `<tr class="tot"><td class="doc">Liasse (tous biens)</td>${ans.map((y) => { const l = L[y]; return !l ? '<td></td>' : `<td>déduit ${ou(l.deduit)}<br><span class="sous">différé fin ${ou(l.H)}</span><br><span class="sous">${e(MOT39[l.statut] || l.statut)}${l.origine && l.statut !== 'lu' ? ' : ' + e(l.origine) : ''}</span></td>`; }).join('')}</tr>`;
    const p = h.proposition, dec = h.repartitionDecidee;
    const prop = !p || p.impossible ? (p && p.impossible ? `<p class="sous">Proposition impossible : ${e(p.impossible)}</p>` : '')
      : `<h3>${dec ? `Répartition retenue le ${e(String(dec.date || '').split('-').reverse().join('/'))}` : `Proposition, à décider par ${PRENOM} (non appliquée)`}</h3><p class="sous">${e(p.methode)}.</p>
      <div class="defile"><table class="chiffres"><thead><tr><th class="doc"></th>${Object.keys(p.annees).map((y) => `<th>${e(y)}</th>`).join('')}<th>Différé au ${e(String(p.au).split('-').reverse().join('/'))}</th></tr></thead><tbody>
      ${Object.keys(p.ardFin).map((n) => `<tr><td class="doc">${e(n)}</td>${Object.keys(p.annees).map((y) => { const x = p.annees[y][n]; return `<td>${x ? `déduit ${m(x.deduit)}` : ''}</td>`; }).join('')}<td>${m(p.ardFin[n])}</td></tr>`).join('')}
      </tbody></table></div><p class="sous">Total liasse au ${e(String(p.au).split('-').reverse().join('/'))} : ${ou(p.hLiasse)}${p.ecartLiasse ? ` (écart d'arrondi ${m(p.ecartLiasse)})` : ''}. Rien n'est appliqué au suivi tant que ${PRENOM} n'a pas décidé.</p>`;
    const n = (h.constats || []).length;
    return `<section class="bloc" id="lmnp-historique"><h2>Historique des amortissements par bien (2019-${e(ans[ans.length - 1] || '')})</h2>
      <p class="sous">Relevé dans les pièces déjà reçues le ${e(String(h.releveLe || 'inconnu').split('-').reverse().join('/'))}. Chaque case : amorti dans l'année, cumul, et ce qui a vraiment baissé le bénéfice (déduit). « Non trouvé » : le cabinet a tenu un seul état 39 C pour tous les biens.</p>
      ${n ? `<p class="erreur">⚠ ${n} contrôle(s) en écart : ${(h.constats || []).map((c) => e(c.detail || c.code)).join(' ; ')}</p>` : '<p class="sous">Contrôles passés : cumuls, totaux de la liasse, chaîne 39 C.</p>'}
      <div class="defile"><table class="chiffres"><thead><tr><th class="doc"></th>${ans.map((y) => `<th>${e(y)}</th>`).join('')}</tr></thead><tbody>${lignes}${liasse}</tbody></table></div>${prop}</section>`;
  }
  window.LMNPHistorique = vue;

  // Branchement : garde la réponse « vue=chiffres » déjà demandée par lmnp.js, puis ajoute le bloc à l'écran Les chiffres.
  if (typeof window.fetch !== 'function' || typeof document === 'undefined') return;
  let dernier = null;
  const fetchAvant = window.fetch.bind(window);
  window.fetch = function (url, init) {
    const r = fetchAvant(url, init);
    if (typeof url === 'string' && url.indexOf('/api/lmnp?vue=chiffres') === 0) {
      r.then((rep) => (rep.ok ? rep.clone().json() : null)).then((d) => { dernier = d && d.cumulAmortissements && d.cumulAmortissements.suivi ? d.cumulAmortissements.suivi.historique : null; poser(); }).catch(() => {});
    }
    return r;
  };
  function poser() {
    const heure = document.querySelector('.heure-chiffres');
    if (!heure || !dernier || document.getElementById('lmnp-historique')) return;
    const html = vue(dernier, { esc, eur });
    if (!html) return;
    const bouton = document.querySelector('.lien-reglages[data-o="tout"]'), p = bouton && bouton.closest('p'), avant = p && p.previousElementSibling;
    if (avant) avant.insertAdjacentHTML('beforebegin', html); else heure.parentElement.insertAdjacentHTML('beforeend', html);
  }
  const app = document.getElementById('app');
  if (app && typeof MutationObserver === 'function') new MutationObserver(poser).observe(app, { childList: true, subtree: true });
})();
