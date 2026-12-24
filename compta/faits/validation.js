// Lot A77v (étape 77, validation commune des journaux, 24/12/2026 ; fiche docs/lancements/LOT-A77v.json) : comparaison d'un
// journal validé et d'un journal recalculé, commune à la location meublée et aux sociétés. Fonctions pures, non branchées :
// la règle comptable (date et journal des corrections, gel des numéros, verrou de l'exercice) est le lot V2, le branchement V3.
// Identité d'une écriture = sa « source » (unique dans les journaux 2025 des trois entités, mesuré en base le 24/12/2026).
// Classement de chaque écriture :
//   - identique : rien ne change (le numéro « num » n'est jamais comparé : le moteur renumérote quand une écriture s'insère) ;
//   - preuve : seuls statut, raison, preuve, lettrage ou causes d'une ligne, ou l'emplacement de la pièce, changent (seul changement permis après validation) ;
//   - descriptif : libellé, pièce, date de pièce, libellé de journal, origine ou nom de tiers changent (non permis après
//     validation : champs du FEC d'un enregistrement définitif, LPF art. A47 A-1 ; listés à part pour la règle de V2) ;
//   - comptable : journal, date ou lignes (compte, tiers, débit, crédit, comparées en multiensemble, sans leur ordre) changent ;
//   - nouvelle, disparue : source présente d'un seul côté (jamais appariée par le contenu).
// Un champ absent vaut null ; un champ inconnu, une source absente ou en double, un journal illisible = une erreur, aucun
// classement partiel. Sortie : sources et nombres, jamais un montant.

const ECRITURE_COMPTABLE = ['journal', 'date'];
const ECRITURE_DESCRIPTIF = ['lib', 'piece', 'pieceDate', 'journalLib', 'origine'];
const ECRITURE_AUTRES = ['num', 'source', 'lignes'];
const ECRITURE_PREUVE = ['pieceManque', 'piece_ref']; // lot FCI-71j : ce qui manque pour dater la pièce (change quand le papier est relié) ; lot journal-corrections-2 : emplacement lu (document, page, ligne)
const LIGNE_COMPTABLE = ['compte', 'aux', 'debit', 'credit'];
const LIGNE_DESCRIPTIF = ['auxLib'];
const LIGNE_PREUVE = ['statut', 'raison', 'preuve', 'lettrage', 'causes', 'biens']; // causes d'une ligne à prouver : lot journal-corrections-2 ; biens lus au classement (lot A77b1) : hors FEC, changent quand une pièce est reliée
const CHAMPS_ECRITURE = new Set([...ECRITURE_COMPTABLE, ...ECRITURE_DESCRIPTIF, ...ECRITURE_AUTRES, ...ECRITURE_PREUVE]);
const CHAMPS_LIGNE = new Set([...LIGNE_COMPTABLE, ...LIGNE_DESCRIPTIF, ...LIGNE_PREUVE]);

export const VERSION_VALIDATION = 'validation-1';

/** texte stable : clés d'objet triées, absent = null @param {any} v @returns {string} */
export function canon(v) {
  if (v === undefined || v === null) return 'null';
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (typeof v === 'object') return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const lignesDe = (/** @type {any[]} */ ls, /** @type {string[]} */ champs) => ls.map((l) => canon(champs.map((k) => l[k] ?? null))).sort();
const egaux = (/** @type {string[]} */ a, /** @type {string[]} */ b) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * forme d'un journal : null si lisible, sinon le code d'erreur et les champs inconnus
 * @param {any} j @returns {{ erreur: string, champs?: string[] } | null}
 */
function controler(j) {
  if (!objet(j) || !Array.isArray(j.ecritures)) return { erreur: 'journal-illisible' };
  /** @type {Set<string>} */ const inconnus = new Set();
  for (const e of j.ecritures) {
    if (!objet(e) || !Array.isArray(e.lignes) || !e.lignes.length) return { erreur: 'journal-illisible' };
    if (typeof e.journal !== 'string' || !e.journal.trim() || typeof e.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) return { erreur: 'journal-illisible' };
    for (const k of Object.keys(e)) if (!CHAMPS_ECRITURE.has(k)) inconnus.add(k);
    for (const l of e.lignes) {
      if (!objet(l) || !/^\d{3,}$/.test(String(l.compte ?? '')) || !Number.isInteger(l.debit) || !Number.isInteger(l.credit)) return { erreur: 'journal-illisible' };
      for (const k of Object.keys(l)) if (!CHAMPS_LIGNE.has(k)) inconnus.add(`lignes.${k}`);
    }
  }
  if (inconnus.size) return { erreur: 'champ-inconnu', champs: [...inconnus].sort() };
  return null;
}

/** sources du journal : Map source → écriture, ou le code d'erreur @param {any[]} ecritures */
function parSource(ecritures) {
  /** @type {Map<string, any>} */ const m = new Map();
  for (const e of ecritures) {
    const s = e.source;
    if (typeof s !== 'string' || !s.trim()) return { erreur: 'source-absente' };
    if (m.has(s)) return { erreur: 'source-en-double' };
    m.set(s, e);
  }
  return { m };
}

/**
 * classement d'une écriture présente des deux côtés
 * @param {any} a écriture validée @param {any} b écriture recalculée
 * @returns {{ classe: 'identique' | 'preuve' | 'descriptif' | 'comptable', champs: string[] }}
 */
export function classerEcriture(a, b) {
  const comptables = ECRITURE_COMPTABLE.filter((k) => canon(a[k]) !== canon(b[k]));
  if (!egaux(lignesDe(a.lignes, LIGNE_COMPTABLE), lignesDe(b.lignes, LIGNE_COMPTABLE))) comptables.push('lignes');
  const descriptifs = ECRITURE_DESCRIPTIF.filter((k) => canon(a[k]) !== canon(b[k]));
  const avecTiers = [...LIGNE_COMPTABLE, ...LIGNE_DESCRIPTIF];
  if (!comptables.includes('lignes') && !egaux(lignesDe(a.lignes, avecTiers), lignesDe(b.lignes, avecTiers))) descriptifs.push('auxLib');
  if (comptables.length) return { classe: 'comptable', champs: [...comptables, ...descriptifs] };
  if (descriptifs.length) return { classe: 'descriptif', champs: descriptifs };
  const toutes = [...avecTiers, ...LIGNE_PREUVE];
  const preuvesEcriture = ECRITURE_PREUVE.filter((k) => canon(a[k]) !== canon(b[k])); // lot FCI-71j
  const preuvesLignes = egaux(lignesDe(a.lignes, toutes), lignesDe(b.lignes, toutes)) ? [] : LIGNE_PREUVE.filter((k) => !egaux(lignesDe(a.lignes, [...LIGNE_COMPTABLE, k]), lignesDe(b.lignes, [...LIGNE_COMPTABLE, k])));
  if (preuvesEcriture.length || !egaux(lignesDe(a.lignes, toutes), lignesDe(b.lignes, toutes))) return { classe: 'preuve', champs: [...preuvesEcriture, ...preuvesLignes] };
  return { classe: 'identique', champs: [] };
}

/**
 * Compare un journal validé et un journal recalculé.
 * @param {any} valide journal validé ({ ecritures, an? }) @param {any} nouveau journal recalculé ({ ecritures, an? })
 * @param {{ an?: number }} [o] exercice attendu (le contenu rangé des sociétés n'a pas de champ an)
 * @returns {any} { erreur, champs? } ou { version, identiques, preuve, descriptif, comptable, nouvelles, disparues, corrections_requises }
 */
export function comparerJournaux(valide, nouveau, o = {}) {
  if (valide === null || valide === undefined) return { erreur: 'valide-absent' };
  if (nouveau === null || nouveau === undefined) return { erreur: 'nouveau-absent' };
  for (const j of [valide, nouveau]) { const c = controler(j); if (c) return c; }
  const ans = [valide.an, nouveau.an, o.an].filter((x) => x !== undefined && x !== null);
  if (new Set(ans.map(String)).size > 1) return { erreur: 'exercice-different' };
  const A = parSource(valide.ecritures), B = parSource(nouveau.ecritures);
  if (A.erreur) return { erreur: A.erreur };
  if (B.erreur) return { erreur: B.erreur };
  const va = /** @type {Map<string, any>} */ (A.m), vb = /** @type {Map<string, any>} */ (B.m);
  /** @type {string[]} */ const preuve = [], nouvelles = [], disparues = [];
  /** @type {{ source: string, champs: string[] }[]} */ const descriptif = [], comptable = [];
  let identiques = 0;
  for (const [s, a] of va) {
    const b = vb.get(s);
    if (!b) { disparues.push(s); continue; }
    const c = classerEcriture(a, b);
    if (c.classe === 'identique') identiques++;
    else if (c.classe === 'preuve') preuve.push(s);
    else (c.classe === 'descriptif' ? descriptif : comptable).push({ source: s, champs: c.champs });
  }
  for (const s of vb.keys()) if (!va.has(s)) nouvelles.push(s);
  return { version: VERSION_VALIDATION, identiques, preuve, descriptif, comptable, nouvelles, disparues, corrections_requises: comptable.length + descriptif.length + nouvelles.length + disparues.length };
}
