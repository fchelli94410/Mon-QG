// Outil LMNP, écran Déclaration : état de suivi des amortissements dont la déduction est écartée (art. 39 C), total puis un état par bien.
// Sorti de lmnp.js (05/12, plafond de taille). Appelé par lmnp.js : window.LMNPEtat39C(etat, { esc, eur }).
window.LMNPEtat39C = function (e, { esc, eur }) {
  const lignes = [['detention', 'A — % de détention (personne physique)'], ['B', 'B — Amortissements non déduits des exercices antérieurs'], ['C', 'C — Amortissements non déduits de l\'exercice'], ['D', 'D — Total avant imputation (B + C)'],
    ['limite', 'F — Limite : loyers acquis diminués des autres charges'], ['G', 'G — Imputés sur le résultat de l\'exercice'], ['H', 'H — Restant à déduire sur les exercices suivants (B de l\'an prochain)']];
  const val = (o, k) => (k === 'detention' ? `${o[k]} %` : eur(o[k]));
  return `<section class="bloc"><h2>7. État de suivi des amortissements (article 39 C)</h2><div class="defile"><table class="chiffres liste"><thead><tr><th class="txt"></th><th>Total (liasse)</th>${e.biens.map((b) => `<th>${esc(b.nom)}</th>`).join('')}</tr></thead>
    <tbody>${lignes.map(([k, lib]) => `<tr class="${k === 'D' || k === 'H' ? 'tot' : ''}"><td class="txt">${lib}</td><td>${val(e.total, k)}</td>${e.biens.map((b) => `<td>${val(b, k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="sous">Un état par bien est demandé par le formulaire ; le total est sûr (une seule activité de loueur en meublé). Répartition par bien : ${esc(e.sourceB)} pour B, prorata des dotations pour C, prorata de B pour G.</p></section>`;
};

