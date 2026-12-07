// Outil LMNP, écran Les chiffres (L6, 07/12/2026) : suivi à part des amortissements par bien (api/_suivi_deduits.js) :
// calculé, déduit, ARD restant, preuve (vérifié = liasse déposée) et ce qui minorera le prix d'acquisition en cas de vente.
// Appelé par lmnp.js : window.LMNPSuiviDeduits(suivi, { esc, eur }). Un montant inconnu s'écrit « inconnu », jamais « 0 € ».
window.LMNPSuiviDeduits = function (s, { esc, eur }) {
  if (!s || !s.parBien || !Object.keys(s.parBien).length) return '';
  const ou = (v) => (v == null ? 'inconnu' : eur(v)); // eur de lmnp.js : centimes → euros
  const mot = { verifie: '✅ vérifié (liasse déposée)', ecart: '⚠ vérifié, écart avec la liasse à régler', pas_commence: 'pas encore commencé', ambigu: '⚠ nom partagé par deux biens', non_verifie: '❔ non vérifié', incomplet: '⚠ incomplet', debut_inconnu: '⚠ date de début inconnue' };
  const lignes = Object.entries(s.parBien).map(([nom, b]) => `<tr><td class="doc">${esc(nom)}</td><td>${ou(b.cumulCalcule)}</td><td>${ou(b.cumulDeduit)}</td><td>${ou(b.ardRestant)}</td><td>${esc(mot[b.statut] || b.statut)}</td>
    <td>${b.plusValue.minoration == null ? `non chiffrée<br><span class="sous">${esc(b.plusValue.raison)}</span>` : ou(b.plusValue.minoration)}</td></tr>`).join('');
  return `<section class="bloc"><h2>Suivi à part pour la plus-value (jusqu'à ${esc(String(s.an))})</h2>
    <p class="sous">Calculé = amorti en comptabilité ; déduit = ce qui a vraiment baissé le bénéfice imposé ; ARD = amortissement mis de côté (art. 39 C), pas encore déduit. En cas de vente, seul le déduit baisse le prix d'achat retenu (art. 150 VB III du CGI, loi de finances 2025).</p>
    <div class="defile"><table class="chiffres"><thead><tr><th class="doc"></th><th>Calculé</th><th>Déduit</th><th>ARD restant</th><th>Preuve</th><th>À retirer du prix d'achat</th></tr></thead><tbody>${lignes}</tbody></table></div></section>`;
};
