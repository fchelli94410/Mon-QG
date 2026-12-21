// Lot A-4 (21/12/2026, feuille de route LMNP 2025, actions 18 à 20 ; case 294 de la 2033-B) : intérêts et capital de l'exercice
// LUS sur les lignes du tableau d'amortissement de la banque (colonne intérêts des échéances de l'exercice, pauses et reports
// compris ; règle 6 du plan : jamais recalculés par un taux), comparés aux écritures 661 du FEC du cabinet attribuées au prêt.
// Texte « pdftotext -layout » rangé par le robot « Classement » (base-juge-prets:<an>). Fonctions pures, montants en centimes.
//
// Intérêts de l'exercice = Σ colonne intérêts des échéances datées de l'exercice + intérêts différés dus après la dernière
// échéance de l'exercice − intérêts différés dus avant la première (charge de l'exercice : un différé couru en décembre et payé en
// janvier compte dans l'exercice ; un différé de l'an dernier payé cette année n'y compte pas). Capital = Σ colonne capital.
import { lireEcheances, tableauxDuPret, entreeInvalide, sensRefuse, lendemain } from './prets-bilan.js';

export { lireEcheances }; // relecture M5 : lecteur unique, dans prets-bilan.js (cases 156 et 294)

/**
 * Intérêts et capital de l'exercice sur un tableau, dans sa période (tableau remplacé en cours d'année : { du?, au? }).
 * Si la période va jusqu'au 31/12, le tableau doit continuer après (ou le prêt être soldé), sinon il peut s'arrêter avant.
 * @param {string} texte @param {string} lecteur @param {number} an @param {{ du?: string, au?: string }} [periode]
 */
export function interetsTableau(texte, lecteur, an, periode = {}) {
  const r = lireEcheances(texte, lecteur);
  if (!r.ok) return r;
  const debut = [`${an}-01-01`, periode.du || ''].sort()[1], fin = [`${an}-12-31`, periode.au || `${an}-12-31`].sort()[0];
  const idx = r.lignes.map((x, i) => (x.date >= debut && x.date <= fin ? i : -1)).filter((i) => i >= 0);
  if (!idx.length) return { ok: false, raison: `aucune échéance du ${debut} au ${fin} sur le tableau` };
  const der = r.lignes[idx[idx.length - 1]];
  if (fin === `${an}-12-31` && !r.lignes.some((x) => x.date > fin) && der.crd !== 0) return { ok: false, raison: 'tableau arrêté avant la fin de l’exercice (aucune échéance après le 31/12)' };
  // relecture F4 : tableau qui commence dans l'exercice avec des différés dès sa 1re ligne, sans période « du » : différés d'avant inconnus
  if (idx[0] === 0 && r.lignes[0].differes !== 0 && !periode.du) return { ok: false, raison: 'tableau qui commence dans l’exercice avec des intérêts différés dès sa 1re ligne : différés dus au début inconnus (période « du » à déclarer)' };
  // lot A-4b (MOYEN 2) : 1re échéance du tableau retenue : son restant doit être contrôlé (déblocage ou montant débloqué avant elle),
  // comme pour la case 156 ; sinon rien ne contrôle ses colonnes (ligne sans restant imprimé comprise)
  if (idx[0] === 0 && !r.premierControle) return { ok: false, raison: '1re échéance du tableau retenue sans restant contrôlé (aucune échéance ni déblocage avant elle) : tableau illisible' };
  const avant = idx[0] > 0 ? r.lignes[idx[0] - 1].differes : 0;
  const sel = idx.map((i) => r.lignes[i]);
  return { ok: true, interets: sel.reduce((t, x) => t + x.interets, 0) + der.differes - avant, capital: sel.reduce((t, x) => t + x.capital, 0), nb: sel.length, du: debut, au: fin };
}

/** lot A-4b : documents de prêt qui ne sont pas des tableaux : attestation annuelle des intérêts de la banque (total du prêt) */
export const LECTEURS_ATTESTATION = ['attestation-interets'];
// montant « n,nn » (milliers séparés par espace, espace insécable, point ou rien), jamais un taux (suivi de « % »)
const MONTANT = /(?<![\d,.])(?:\d{1,3}(?:[ \u00a0\u202f.]\d{3})+|\d+),\d\d(?!\d)(?!\s*%)/g;
/**
 * Lot A-4b : lecteur STRICT d'une attestation d'intérêts (texte « -layout », ou OCR des pages scannées, rangé par le robot
 * « Classement ») : l'année de l'exercice est imprimée ; les montants lus sont ceux écrits APRÈS le libellé des intérêts, sur la même
 * ligne (config › libelle_interets, motif sans casse) ; un seul montant (répété à l'identique au plus), sinon illisible avec la
 * raison. Jamais de montant pris sur une autre ligne, jamais de calcul.
 * @param {{ texte?: string, ocr?: { relues?: number, nonLues?: number } }} doc @param {number} an @param {string} libelle
 * @returns {{ ok: true, interets: number } | { ok: false, raison: string }}
 */
export function lireAttestationInterets(doc, an, libelle) {
  const texte = String((doc && doc.texte) || '');
  const ko = (/** @type {string} */ r) => ({ ok: /** @type {false} */ (false), raison: `attestation d’intérêts : ${r}` });
  if (doc && doc.ocr && Number(doc.ocr.nonLues) > 0) return ko('pages scannées non lues par l’OCR');
  if (!texte.trim()) return ko('aucun texte lu (scan illisible même après OCR)');
  if (!libelle) return ko('libellé des intérêts non déclaré (config/liasses-deposees.json › prets › libelle_interets)');
  if (!new RegExp(`(?<!\\d)${an}(?!\\d)`).test(texte)) return ko(`année ${an} non imprimée`);
  const re = new RegExp(libelle, 'i');
  let vus = 0; /** @type {number[]} */ const montants = [];
  for (const l of texte.split('\n')) {
    const m = re.exec(l);
    if (!m) continue;
    vus++;
    for (const x of l.slice(m.index + m[0].length).matchAll(MONTANT)) montants.push(Math.round(Number(x[0].replace(/[ \u00a0\u202f.]/g, '').replace(',', '.')) * 100));
  }
  if (!vus) return ko('libellé des intérêts absent');
  const uniques = [...new Set(montants)];
  if (!uniques.length) return ko('aucun montant après le libellé des intérêts sur sa ligne');
  if (uniques.length > 1) return ko('plusieurs montants après le libellé des intérêts');
  return { ok: true, interets: uniques[0] };
}

/**
 * Lot A-4b : corps envoyé au serveur pour un document de prêt déclaré : tableau = texte « -layout » (comme avant) ; attestation =
 * texte lu en entier par le lecteur du robot (pdftotext puis OCR des pages sans texte : compta/preuves/lecture.mjs › lirePdf), avec
 * le compte des pages OCR et la version de lecture (le serveur relit si elle change).
 * @param {any} t entrée de config @param {Buffer} octets @param {string} sha
 * @param {{ texteDuPdf: (o: Buffer) => string, lirePdf: (o: Buffer) => { texte: string, relues: number, nonLues: number }, lecture: string }} outils
 */
export function corpsDocumentPret(t, octets, sha, { texteDuPdf, lirePdf, lecture }) {
  if (!LECTEURS_ATTESTATION.includes(t && t.lecteur)) return { octetsSha: sha, texte: texteDuPdf(octets) };
  const r = lirePdf(octets);
  return { octetsSha: sha, texte: r.texte, ocr: { relues: r.relues, nonLues: r.nonLues }, lecture };
}

/**
 * Lot A-4b : intérêts d'un prêt lus sur l'attestation de la banque (total du prêt) : statut de la lecture, puis part du bien (quote-part
 * prouvée seulement, sinon « a-prouver » : part jamais déduite), puis comparaison au FEC comme pour un tableau.
 * @param {any} base @param {any} t @param {Record<string, any>} lus @param {Record<string, any>} quotesParts @param {number} an
 */
function interetsAttestation(base, t, lus, quotesParts, an) {
  const l = lus && lus[t.pret];
  if (!l || typeof l.texte !== 'string') return { ...base, tableau: null, statut: 'illisible', cause: `attestation ${t.pret} pas encore lue par le robot « Classement »` };
  if ((l.fichier || null) !== (t.fichier || t.item || null)) return { ...base, tableau: null, statut: 'illisible', cause: `attestation ${t.pret} rangée ≠ attestation déclarée (config changée) : à relire par le robot « Classement »` };
  const a = lireAttestationInterets(l, an, t.libelle_interets);
  if (!a.ok) return { ...base, tableau: null, statut: 'illisible', cause: a.raison, attestation: { statut: 'illisible', sha256: l.sha256 || null } };
  const lu = { ...base, interets_banque: a.interets, attestation: { statut: 'lu', sha256: l.sha256 || null, fichier: l.fichier } };
  /** @type {number} */ let taux = 1;
  if (t.quotePart) {
    const q = (quotesParts || {})[t.quotePart];
    if (!q || typeof q.taux !== 'number' || !Number.isFinite(q.taux) || q.taux <= 0 || q.taux > 1) return { ...lu, tableau: null, statut: 'a-prouver', cause: `intérêts de l’exercice lus sur l’attestation de la banque (total du prêt) ; quote-part du bien non prouvée (config quotesParts › ${t.quotePart}${q && q.raison ? ` : ${q.raison}` : ''}) : part du bien non déduite` };
    taux = q.taux;
  }
  const tableau = Math.round(a.interets * taux), ecart = tableau - base.fec;
  return { ...lu, tableau, ecart, taux, ...(ecart === 0 ? { statut: 'prouvee', cause: 'intérêts lus sur l’attestation de la banque × quote-part = écritures 661 du FEC au centime' } : { statut: 'a-prouver', cause: 'intérêts lus sur l’attestation ≠ écritures 661 du FEC, écart sans cause écrite' }) };
}

/**
 * Relecture M2 : attribue chaque écriture 661 du FEC à un prêt par la SEULE référence propre au prêt écrite dans la config
 * (config/classement.json › prets › refFec, motif sans numéro complet) : le libellé 661 contient la référence d'un seul prêt ;
 * si l'écriture (journal + numéro) porte des comptes 164 de prêts, ce prêt doit en être. Sinon non attribuée (gardée « a-prouver »,
 * jamais devinée par un mot quelconque du libellé ni par l'écriture seule).
 * @param {any[]} fec lignes { cle, journal, ecriture, compte, libelle } @param {any[]} prets
 */
export function attribuerInterets(fec, prets) {
  /** @type {Map<string, any[]>} */ const parEcriture = new Map();
  for (const l of fec) if (l.ecriture != null && l.ecriture !== '') { const k = `${l.journal}|${l.ecriture}`; parEcriture.set(k, [...(parEcriture.get(k) || []), l]); }
  const refs = prets.filter((p) => typeof p.refFec === 'string' && p.refFec).map((p) => ({ p, re: new RegExp(p.refFec, 'i') }));
  /** @type {Map<string, string>} */ const parCle = new Map();
  /** @type {string[]} */ const nonAttribuees = [];
  for (const l of fec.filter((x) => /^661/.test(String(x.compte)))) {
    const autres = l.ecriture != null && l.ecriture !== '' ? parEcriture.get(`${l.journal}|${l.ecriture}`) || [] : [];
    const dans = prets.filter((p) => autres.some((x) => (p.comptes || []).includes(x.compte)));
    const ids = refs.filter((x) => x.re.test(String(l.libelle || ''))).map((x) => x.p);
    if (ids.length === 1 && (!dans.length || dans.includes(ids[0]))) parCle.set(l.cle, ids[0].id); else nonAttribuees.push(l.cle);
  }
  return { parCle, nonAttribuees };
}

/**
 * Contrôle de la case 294 prêt par prêt. prets/tableaux/lus/quotesParts : comme controlePrets (prets-bilan.js) ; fec = lignes du FEC
 * ({ cle, journal, ecriture, date, compte, libelle, debit, credit }). Par prêt : intérêts des tableaux de l'exercice × quote-part
 * (arrondi une seule fois sur le total), écritures 661 attribuées, écart = tableau − FEC ; statut prouvee (égal au centime),
 * a-corriger (cause_interets + source écrites dans la config), a-prouver (écart sans cause, tableau non déclaré ou non rangé,
 * quote-part non prouvée), illisible (tableau non lu, changé, mal lu, périodes qui se chevauchent).
 * @param {{ an: number, prets: any[], tableaux: any[], lus: Record<string, any>, quotesParts: Record<string, any>, fec: any[] }} e
 */
export function controleInterets({ an, prets, tableaux, lus, quotesParts, fec }) {
  const lignes = (fec || []).filter((l) => l && String(l.date || '').startsWith(`${an}-`));
  const { parCle, nonAttribuees } = attribuerInterets(lignes, prets || []);
  const res = (prets || []).map((p) => {
    const miennes = lignes.filter((l) => parCle.get(l.cle) === p.id);
    const base = { pret: p.id, fec: miennes.reduce((t, l) => t + (l.debit || 0) - (l.credit || 0), 0), ecritures: miennes.map((l) => l.cle) };
    const ts = tableauxDuPret(tableaux, p.id);
    if (!ts.length) return { ...base, tableau: null, statut: 'a-prouver', cause: 'tableau d’amortissement non déclaré (config/liasses-deposees.json › prets)' };
    // lot A-4b : attestation d'intérêts de la banque : seule source du prêt (jamais additionnée à un tableau)
    const att = ts.filter((t) => LECTEURS_ATTESTATION.includes(t.lecteur));
    if (att.length) return att.length === 1 && ts.length === 1 ? interetsAttestation(base, att[0], lus, quotesParts, an) : { ...base, tableau: null, statut: 'illisible', cause: 'attestation d’intérêts et tableau (ou deux attestations) déclarés pour le même prêt : une seule source (config/liasses-deposees.json › prets)' };
    const tri = [...ts].sort((a, b) => String((a.periode || {}).du || '').localeCompare(String((b.periode || {}).du || '')));
    for (let i = 1; i < tri.length; i++) if (!(tri[i - 1].periode || {}).au || !(tri[i].periode || {}).du || tri[i - 1].periode.au >= tri[i].periode.du) return { ...base, tableau: null, statut: 'illisible', cause: 'périodes des tableaux du prêt qui se chevauchent ou sans bornes (config/liasses-deposees.json › prets › periode)' };
    // relecture M4 : périodes contiguës (sinon des échéances tombent entre deux tableaux)
    for (let i = 1; i < tri.length; i++) if (lendemain(tri[i - 1].periode.au) !== tri[i].periode.du) return { ...base, tableau: null, statut: 'illisible', cause: 'périodes des tableaux du prêt non contiguës : trou entre deux tableaux (config/liasses-deposees.json › prets › periode)' };
    for (const t of ts) { const inv = entreeInvalide(t, lus, quotesParts); if (inv) return { ...base, tableau: null, ...inv }; }
    let brut = 0; /** @type {any[]} */ const docs = [];
    for (const t of tri) {
      const r = interetsTableau(lus[t.pret].texte, t.lecteur, an, t.periode || {});
      if (!r.ok || r.interets === undefined) return { ...base, tableau: null, statut: 'illisible', cause: `tableau ${t.pret} : ${'raison' in r ? r.raison : 'intérêts non lus'}` };
      const taux = t.quotePart ? quotesParts[t.quotePart].taux : 1;
      brut += r.interets * taux;
      docs.push({ tableau: t.pret, du: r.du, au: r.au, interets: r.interets, capital: r.capital, echeances: r.nb, taux, sha256: lus[t.pret].sha256 || null });
    }
    const tableau = Math.round(brut), ecart = tableau - base.fec, lu = { ...base, tableau, ecart, docs };
    // lot A-4b (MOYEN 1) : « a-corriger » seulement si la cause est prouvée par une pièce nommée (source) ; une raison sans pièce
    // (raison_interets) ou une cause sans source laisse l'écart « a-prouver », avec la raison
    const c = ts.find((t) => t.cause_interets && t.source);
    const sansPiece = ts.find((t) => t.raison_interets || (t.cause_interets && !t.source));
    if (!c && sansPiece && ecart !== 0) return { ...lu, statut: 'a-prouver', cause: `écart sans cause prouvée par une pièce : ${sansPiece.raison_interets || sansPiece.cause_interets}` };
    if (c) {
      const refus = sensRefuse(ecart, c.sens_interets, 'sens_interets'); // relecture M1 : la cause doit coller au sens de l'écart
      return refus ? { ...lu, statut: 'a-prouver', cause: `${refus} ; cause écrite : ${c.cause_interets}` } : { ...lu, statut: 'a-corriger', cause: String(c.cause_interets), source: String(c.source) };
    }
    if (ecart === 0) return { ...lu, statut: 'prouvee', cause: 'intérêts lus sur le tableau = écritures 661 du FEC au centime' };
    return { ...lu, statut: 'a-prouver', cause: 'intérêts lus sur le tableau ≠ écritures 661 du FEC, écart sans cause écrite' };
  });
  return { prets: res, non_attribuees: nonAttribuees, tableau_centimes: res.every((x) => Number.isInteger(x.tableau)) ? res.reduce((t, x) => t + (x.tableau || 0), 0) : null };
}
