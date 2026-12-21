// Lot 30 (21/12/2026, étape 6, case 156 de la 2033-A) : capital restant dû de chaque prêt à la fin de l'exercice, LU sur le
// tableau d'amortissement de la banque (règle 6 du plan : jamais recalculé), comparé au solde de ses comptes 164 du FEC du cabinet.
// Texte « pdftotext -layout » des tableaux rangé par le robot « Classement » (base-juge-prets:<an>, api/_compta_liasse_juge.js).
// Fonctions pures.

export const NB = /^\d{1,3}(?:[ \u00a0]\d{3})*,\d{2}$/;
export const cent = (/** @type {string} */ s) => Math.round(Number(s.replace(/[ \u00a0]/g, '').replace(',', '.')) * 100);
/** colonnes d'une ligne de tableau : séparées par 2 espaces ou plus (le séparateur de milliers est un espace seul) */
export const colonnes = (/** @type {string} */ l) => l.trim().split(/\s{2,}/);
/** lot A-4 : montant débloqué imprimé en tête d'un tableau LCL (« MONTANT TOTAL DEBLOQUE : EUR … ») : restant d'avant la 1re échéance */
export const montantDebloque = (/** @type {string} */ texte) => {
  const m = /MONTANT TOTAL DEBLOQUE\s*:\s*EUR\s+(\d{1,3}(?:[ \u00a0]\d{3})*,\d{2})\b/.exec(String(texte || ''));
  return m ? cent(m[1]) : null;
};
/** lot A-4 : début d'une ligne d'échéance LCL numérotée (« 001 jj/mm/aaaa … », nouveau prêt sans colonne d'intérêts différés) */
export const DEBUT_NUM = /^\s*(\d{3})\s+(\d\d)\/(\d\d)\/(\d{4})\s/;

/**
 * Lecteurs par mise en page de banque : date de la ligne et capital restant dû imprimé.
 * ca : « ECHEANCE[ DIFFEREE] jj/mm/aaaa … restant » (dernier montant de la ligne ; « PAUSE » sans montant = ligne d'information) ;
 * lcl : « ECH jj/mm/aaaa amortissement intérêts assurance frais échéance capital-restant intérêts-différés total » (8 montants).
 * Une ligne qui commence comme une échéance (type et date reconnus) mais dont les montants ne se lisent pas rend
 * { illisible: true } : le tableau entier devient illisible (relecture lot 30, G1), jamais la ligne sautée.
 * montants = autres montants imprimés sur la ligne (contrôle d'enchaînement du restant, relecture 2).
 * @typedef {{ date: string, crd: number, differes: number, montants: number[] }} Echeance
 * @type {Record<string, (l: string) => Echeance | { illisible: true, date: string } | null>}
 */
export const LECTEURS_PRETS = {
  ca: (l) => {
    const m = /^\s*ECHEANCE(?: DIFFEREE)?\s+(\d\d)\/(\d\d)\/(\d{4})\s/.exec(l);
    if (!m) return null;
    const c = colonnes(l), der = c[c.length - 1];
    const autres = c.slice(2, -1).filter((x) => NB.test(x)).map(cent);
    return NB.test(der) ? { date: `${m[3]}-${m[2]}-${m[1]}`, crd: cent(der), differes: 0, montants: autres } : { illisible: true, date: `${m[3]}-${m[2]}-${m[1]}` };
  },
  lcl: (l) => {
    const m = /^\s*ECH\s+(\d\d)\/(\d\d)\/(\d{4})\s/.exec(l);
    if (!m) return null;
    const c = colonnes(l).slice(1);
    return c.length === 8 && c.every((x) => NB.test(x)) ? { date: `${m[3]}-${m[2]}-${m[1]}`, crd: cent(c[5]), differes: cent(c[6]), montants: [c[0], c[6]].map(cent) } : { illisible: true, date: `${m[3]}-${m[2]}-${m[1]}` };
  },
  // lot A-4 : « NNN jj/mm/aaaa amortissement intérêts assurance frais échéance capital-restant » (6 montants, sans différés)
  'lcl-num': (l) => {
    const m = DEBUT_NUM.exec(l);
    if (!m) return null;
    const c = colonnes(l.slice(m[0].length)), date = `${m[4]}-${m[3]}-${m[2]}`;
    return c.length === 6 && c.every((x) => NB.test(x)) ? { date, crd: cent(c[5]), differes: 0, montants: [cent(c[0])] } : { illisible: true, date };
  },
};
/**
 * lot A-4 : tableaux déclarés d'un prêt (config/liasses-deposees.json › prets) : l'entrée du prêt lui-même (pret = id) ou ses
 * documents successifs (pretDe = id, chacun avec sa période { du?, au? } : tableau remplacé en cours d'année par un report ou un
 * nouveau prêt), dans l'ordre de la config.
 * @param {any[]} tableaux @param {string} id
 */
export const tableauxDuPret = (tableaux, id) => (tableaux || []).filter((x) => x && (x.pret === id || x.pretDe === id));
/** la période d'un tableau contient-elle la date ? (bornes absentes = ouvertes) @param {any} t @param {string} d */
export const dansPeriode = (t, d) => { const p = (t && t.periode) || {}; return (!p.du || p.du <= d) && (!p.au || d <= p.au); };
/**
 * lot A-4 : contrôles communs aux cases 156 et 294 sur une entrée de tableau : quote-part prouvée, texte rangé = tableau déclaré.
 * @returns {{ statut: string, cause: string } | null} null = entrée utilisable
 */
export function entreeInvalide(/** @type {any} */ t, /** @type {any} */ lus, /** @type {any} */ quotesParts) {
  if (t.quotePart) {
    const q = (quotesParts || {})[t.quotePart];
    if (!q || typeof q.taux !== 'number' || !Number.isFinite(q.taux) || q.taux <= 0 || q.taux > 1) return { statut: 'a-prouver', cause: `quote-part du bien dans le prêt non prouvée en base (config quotesParts › ${t.quotePart} absente ou sans taux entre 0 et 1)` };
  }
  if (!t.lecteur) return { statut: 'a-prouver', cause: String(t.raison || 'tableau d’amortissement sans mise en page déclarée') };
  const l = lus && lus[t.pret];
  if (!l || typeof l.texte !== 'string') return { statut: 'illisible', cause: `tableau ${t.pret} pas encore lu par le robot « Classement »` };
  if ((l.fichier || null) !== (t.fichier || t.item || null)) return { statut: 'illisible', cause: `tableau ${t.pret} rangé ≠ tableau déclaré (config changée) : à relire par le robot « Classement »` };
  return null;
}
const dateReelle = (/** @type {string} */ d) => { const t = Date.parse(`${d}T00:00:00Z`); return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d; };

/**
 * Capital restant dû au 31/12 de l'exercice : dernière échéance datée de l'exercice ou avant, à condition que le tableau
 * continue après le 31/12 (sinon il peut s'arrêter avant la fin : illisible), ou que le restant soit nul (prêt soldé).
 * @param {string} texte @param {string} lecteur @param {number} an
 * @returns {{ ok: true, crd: number, differes: number, date: string } | { ok: false, raison: string }}
 */
export function lireCapitalRestant(texte, lecteur, an) {
  const lire = Object.hasOwn(LECTEURS_PRETS, lecteur) ? LECTEURS_PRETS[lecteur] : null;
  if (!lire) return { ok: false, raison: 'mise en page de tableau inconnue' };
  const fin = `${an}-12-31`;
  // relecture 2 (M2) : une ligne de l'exercice qui commence comme une échéance (« ECH… jj/mm/aaaa ») sans être reconnue = illisible
  for (const l of String(texte || '').split('\n')) {
    const m = /^\s*ECH[A-Z]*(?:\s+[A-Z]+)*\s+\d\d\/\d\d\/(\d{4})\b/.exec(l);
    if (m && Number(m[1]) === an && lire(l) === null) return { ok: false, raison: 'ligne d’échéance de l’exercice non reconnue : tableau illisible' };
  }
  const brutes = String(texte || '').split('\n').map(lire).filter((x) => x !== null);
  if (!brutes.length) return { ok: false, raison: 'aucune échéance lue sur le tableau' };
  const mal = brutes.find((x) => 'illisible' in x);
  if (mal) return { ok: false, raison: `échéance du ${mal.date} aux montants illisibles (colonnes non séparées) : tableau illisible` };
  const lignes = /** @type {Echeance[]} */ (brutes);
  if (lignes.some((x) => !dateReelle(x.date))) return { ok: false, raison: 'date d’échéance impossible sur le tableau' };
  for (let i = 1; i < lignes.length; i++) if (lignes[i].date < lignes[i - 1].date) return { ok: false, raison: 'échéances lues hors de l’ordre des dates' };
  const avant = lignes.filter((x) => x.date <= fin), apres = lignes.filter((x) => x.date > fin);
  if (!avant.length) return { ok: false, raison: 'aucune échéance de l’exercice ou d’avant sur le tableau' };
  const der = avant[avant.length - 1];
  if (!apres.length && der.crd !== 0) return { ok: false, raison: 'tableau arrêté avant la fin de l’exercice (aucune échéance après le 31/12)' };
  // relecture 2 (M1) : restant retenu contrôlé sur la ligne d'avant : il en diffère de 0 ou d'un montant imprimé sur sa ligne
  // (capital amorti, intérêts différés ajoutés) ; sinon la colonne lue n'est pas le restant
  // lot A-4 : 1re échéance d'un nouveau prêt : contrôlée sur le montant débloqué imprimé en tête du tableau
  const prec = avant[avant.length - 2], deb = avant.length === 1 ? montantDebloque(texte) : null;
  if (!prec && deb === null) return { ok: false, raison: 'aucune échéance avant celle retenue : restant non contrôlable' };
  const delta = Math.abs((prec ? prec.crd : /** @type {number} */ (deb)) - der.crd);
  if (delta !== 0 && !der.montants.includes(delta)) return { ok: false, raison: `restant du ${der.date} non enchaîné à l’échéance d’avant : colonne lue douteuse` };
  return { ok: true, crd: der.crd, differes: der.differes, date: der.date };
}

/**
 * Contrôle de la case 156 prêt par prêt. prets = config/classement.json › prets ({ id, comptes }) ; tableaux = config des tableaux
 * de l'exercice (config/liasses-deposees.json › prets : { pret, lecteur, quotePart?, cause_ecart? }) ; lus = textes rangés
 * ({ [pret]: { texte, sha256 } }) ; soldes = solde créditeur de chaque compte du FEC (centimes) ; quotesParts = config/classement.json.
 * Statut par prêt : prouvee (restant lu = FEC au centime), a-corriger (écart expliqué par la cause écrite dans la config, avec sa
 * source), a-prouver (écart sans cause, tableau non déclaré, quote-part non prouvée, prêt sans compte au FEC), illisible.
 * @param {{ an: number, prets: any[], tableaux: any[], lus: Record<string, any>, soldes: Record<string, number>, quotesParts: Record<string, any> }} e
 */
export function controlePrets({ an, prets, tableaux, lus, soldes, quotesParts }) {
  return (prets || []).map((p) => {
    const comptes = Array.isArray(p.comptes) ? p.comptes : [];
    const fec = comptes.length ? comptes.reduce((t, c) => t + (soldes[c] || 0), 0) : null; // compte absent du FEC = solde nul
    const base = { pret: p.id, comptes, fec };
    if (!comptes.length) return { ...base, statut: 'a-prouver', cause: 'prêt sans compte d’emprunt au FEC du cabinet (absent du bilan) : part du bien à prouver' };
    // lot A-4 : plusieurs tableaux successifs : celui dont la période contient le 31/12
    const tous = tableauxDuPret(tableaux, p.id), t = tous.find((x) => dansPeriode(x, `${an}-12-31`));
    if (!t) return { ...base, statut: 'a-prouver', cause: tous.length ? 'aucun tableau déclaré dont la période contient le 31/12' : 'tableau d’amortissement non déclaré (config/liasses-deposees.json › prets)' };
    const inv = entreeInvalide(t, lus, quotesParts);
    if (inv) return { ...base, ...inv };
    const l = lus[t.pret];
    const r = lireCapitalRestant(l.texte, t.lecteur, an);
    if (!r.ok) return { ...base, statut: 'illisible', cause: r.raison };
    const taux = t.quotePart ? quotesParts[t.quotePart].taux : 1;
    const crd = Math.round(r.crd * taux), ecart = crd - (fec || 0);
    const lu = { ...base, crd, date: r.date, differes: r.differes, ecart, sha256: l.sha256 || null };
    if (ecart === 0) return { ...lu, statut: 'prouvee', cause: 'capital restant dû lu sur le tableau = solde du FEC au centime' };
    if (t.cause_ecart && t.source) return { ...lu, statut: 'a-corriger', cause: String(t.cause_ecart), source: String(t.source) };
    return { ...lu, statut: 'a-prouver', cause: 'capital restant dû lu sur le tableau ≠ solde du FEC, écart sans cause écrite' };
  });
}
