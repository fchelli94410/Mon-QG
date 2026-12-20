// Étape 5 du plan de reconstruction (docs/PLAN-RECONSTRUCTION.md, règles 2, 6, 11) : relier chaque ligne de banque « pièce
// attendue » à la pièce rangée par Franck dans OneDrive (LMNP<aa>/<bien>), par programme, sans IA : la pièce doit contenir le
// MONTANT EXACT de la ligne dans son texte, et la date de la ligne doit tomber dans la fenêtre tirée du nom de la pièce
// (« AAAA-MM - … » : du 1er du mois − 45 jours à la fin du mois + 62 jours ; « AAAA - … » : l'année et janvier suivant).
// Une seule pièce = reliée ; plusieurs du même dossier = bien sûr (dossier), pièce non choisie (« plusieurs »). Plusieurs dossiers = ambiguë.
// Aucune = sans pièce. Le signe n'est pas lu sur la pièce (facture ou avoir) : relevé de mesure, pas encore un juge. Rien n'est deviné. Aucune donnée ici (dépôt public).

export const VERSION_RELIER = 'relier-1';

// pas de date « 10.03.2025 » (suivi d'un séparateur et d'un chiffre) ni de taux « 20.00 % »
const MT = /(?<![\d.,/])[-−]?(\d{1,3}(?:[ \u00a0\u202f.]\d{3})+|\d+)[.,](\d{2})(?![\d]|[.,/]\d|\s*%)/g;

/** ensemble des montants (centimes, valeur absolue) écrits dans un texte */
export function montantsDuTexte(/** @type {string} */ texte) {
  const s = new Set();
  for (const m of String(texte || '').matchAll(MT)) {
    s.add(Number(m[1].replace(/[ \u00a0\u202f.]/g, '')) * 100 + Number(m[2]));
    // « 3 459,50 » peut être une quantité puis un prix : le dernier groupe seul est gardé aussi
    const g = /[ \u00a0\u202f](\d{3})$/.exec(m[1]);
    if (g) s.add(Number(g[1]) * 100 + Number(m[2]));
  }
  return s;
}

const jour = (/** @type {Date} */ d) => d.toISOString().slice(0, 10);
const decaler = (/** @type {string} */ iso, /** @type {number} */ j) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + j); return jour(d); };

/** fenêtre de date d'une pièce tirée de son nom ; null si le nom ne commence pas par une année */
export function fenetreDuNom(/** @type {string} */ nom) {
  const m = /^(\d{4})(?:-(\d\d))?\b/.exec(String(nom));
  if (!m) return null;
  const a = Number(m[1]);
  if (!m[2]) return { debut: `${a}-01-01`, fin: `${a + 1}-01-31` };
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12) return null;
  const fin = jour(new Date(Date.UTC(a, mo, 0)));
  return { debut: decaler(`${m[1]}-${m[2]}-01`, -45), fin: decaler(fin, 62) };
}

/**
 * @param {{ id: string, date: string, montant: number }[]} lignes lignes « pièce attendue » (centimes signés)
 * @param {{ dossier: string, nom: string, id: string, texte: string }[]} pieces pièces rangées avec leur texte
 */
export function relierPieces(lignes, pieces) {
  const lues = pieces.map((p) => ({ ...p, fenetre: fenetreDuNom(p.nom), montants: montantsDuTexte(p.texte), vide: !String(p.texte || '').trim() }));
  /** @type {any[]} */ const reliees = [], ambigues = [], sansPiece = [];
  for (const l of lignes) {
    const v = Math.abs(l.montant);
    const cands = lues.filter((p) => p.fenetre && l.date >= p.fenetre.debut && l.date <= p.fenetre.fin && p.montants.has(v));
    const dossiers = [...new Set(cands.map((p) => p.dossier))];
    if (!cands.length) sansPiece.push({ ligne: l.id });
    else if (dossiers.length > 1) ambigues.push({ ligne: l.id, dossiers });
    // plusieurs pièces du même dossier : le bien est sûr, la pièce non (rien deviné : piece null, « plusieurs »)
    else reliees.push({ ligne: l.id, dossier: dossiers[0], piece: cands.length === 1 ? cands[0].id : null, plusieurs: cands.length > 1 });
  }
  return { reliees, ambigues, sansPiece, sansTexte: lues.filter((p) => p.vide).length, sansDate: lues.filter((p) => !p.fenetre).length };
}
