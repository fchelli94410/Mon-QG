// Outil LMNP, onglet Paiements (COL12, 07/12/2026) : entrées d'argent des plateformes en attente de leur pièce, listées une à une
// (nom exact à donner au fichier, dossier où le ranger, date limite), écarts des historiques annuels relus et historiques non lus
// (api/_lmnp_entrees.js) ; 7e relecture : lignes d'historique ignorées (mentions) ; 8e : historiques écartés (CSV lu, PDF ignoré). Appelé par lmnp.js : window.LMNPPiecesAttendues(d.pointage.juge.entrees, { esc }).
window.LMNPPiecesAttendues = function (e, { esc }) {
  if (!e) return '';
  const fr = (d) => String(d || '').split('-').reverse().join('/');
  const eur = (n) => Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const pieces = Array.isArray(e.piecesAttendues) ? e.piecesAttendues : [], ecarts = Array.isArray(e.ecarts) ? e.ecarts : [], nonLus = Array.isArray(e.historiquesNonLus) ? e.historiquesNonLus : [];
  const mentions = Array.isArray(e.mentions) ? e.mentions : []; // 7e relecture : lignes d'historique ignorées
  const ignores = Array.isArray(e.historiquesIgnores) ? e.historiquesIgnores : []; // 8e : « CSV lu, PDF ignoré »
  if (!pieces.length && !ecarts.length && !nonLus.length && !mentions.length && !ignores.length) return '';
  const ou = (p) => (p.dossiers && p.dossiers.length ? (p.dossiers.length > 1 ? 'dans un de ces dossiers : ' : 'dans ') + p.dossiers.join(' ; ') : 'dans le dossier LMNP du bien concerné (compte sans bien attitré)');
  const lignes = pieces.map((p) => `<li><span class="bien">${esc(p.compte)}</span><span>${esc(eur(p.montant))} reçus le ${esc(fr(p.date))} (« ${esc(String(p.libelle || '').slice(0, 60))} »)<br>
    <span class="ou">Range « ${esc(p.nom || p.piece)} »${p.nomHistorique ? ` (ou l'historique de l'année : « ${esc(p.nomHistorique)} »)` : ''} ${esc(ou(p))}</span></span><span class="quand">avant le ${esc(fr(p.limite))}</span></li>`).join('');
  return `${pieces.length ? `<section class="bloc"><h2>Pièces de plateforme attendues (${pieces.length})</h2><ul class="afaire">${lignes}</ul></section>` : ''}`
    + (ecarts.length ? `<section class="bloc"><h2>Écarts des historiques de plateforme (${ecarts.length})</h2><ul class="afaire">${ecarts.map((m) => `<li><span>⚠ ${esc(m)}</span></li>`).join('')}</ul></section>` : '')
    + (nonLus.length ? `<section class="bloc"><h2>Historiques de plateforme non lus (${nonLus.length})</h2><p class="sous">Un fichier non lu ne classe aucune entrée : télécharge l'export CSV de la plateforme (où : dit sur chaque ligne).</p><ul class="afaire">${nonLus.map((m) => `<li><span>❔ ${esc(m)}</span></li>`).join('')}</ul></section>` : '')
    + (mentions.length ? `<section class="bloc"><h2>Lignes d'historique ignorées (${mentions.length})</h2><p class="sous">Versement non effectué ou non prouvé : jamais compté.</p><ul class="afaire">${mentions.map((m) => `<li><span>ℹ ${esc(m)}</span></li>`).join('')}</ul></section>` : '')
    + (ignores.length ? `<section class="bloc"><h2>Historiques de plateforme écartés (${ignores.length})</h2><p class="sous">Un autre fichier lu couvre le même historique (CSV lu, PDF ignoré) : rien à faire.</p><ul class="afaire">${ignores.map((m) => `<li><span>ℹ ${esc(m)}</span></li>`).join('')}</ul></section>` : '');
};
