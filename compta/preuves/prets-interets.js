// Lot A-4 (21/12/2026, feuille de route LMNP 2025, actions 18 à 20 ; case 294 de la 2033-B) : intérêts et capital de l'exercice
// LUS sur les lignes du tableau d'amortissement de la banque (colonne intérêts des échéances de l'exercice, pauses et reports
// compris ; règle 6 du plan : jamais recalculés par un taux), comparés aux écritures 661 du FEC du cabinet attribuées au prêt.
// Texte « pdftotext -layout » rangé par le robot « Classement » (base-juge-prets:<an>). Fonctions pures, montants en centimes.
//
// Intérêts de l'exercice = Σ colonne intérêts des échéances datées de l'exercice + intérêts différés dus après la dernière
// échéance de l'exercice − intérêts différés dus avant la première (charge de l'exercice : un différé couru en décembre et payé en
// janvier compte dans l'exercice ; un différé de l'an dernier payé cette année n'y compte pas). Capital = Σ colonne capital.
import { createRequire } from 'node:module';
import { lireEcheances, tableauxDuPret, entreeInvalide, quotePartInvalide, sensRefuse, lendemain } from './prets-bilan.js';

/** relecture M1 du lot A-4c : raisons de la dette au 31/12 (liste fermée ; texte écrit dans config/liasses-deposees.json › raisons_prets) */
export const RAISONS_DETTE = ['dette-a-prouver-banque'];
const req = createRequire(import.meta.url);
const TEXTES = /** @type {Record<string, string>} */ (req('../../config/liasses-deposees.json').raisons_prets || {});
/** relecture du lot A-4c (FAIBLE) : même jour du mois suivant (« aaaa-mm-jj ») */
const moisSuivant = (/** @type {string} */ d) => {
  const [a, m, j] = String(d || '').split('-').map(Number);
  return m === 12 ? `${a + 1}-01-${String(j).padStart(2, '0')}` : `${a}-${String(m + 1).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
};

export { lireEcheances }; // relecture M5 : lecteur unique, dans prets-bilan.js (cases 156 et 294)

/**
 * Intérêts et capital de l'exercice sur un tableau, dans sa période (tableau remplacé en cours d'année : { du?, au? }).
 * Si la période va jusqu'au 31/12, le tableau doit continuer après (ou le prêt être soldé), sinon il peut s'arrêter avant.
 * Lot A-4c : intérêts capitalisés (franchise) dans la période = charge ; avant = { crd, differes } de la dernière échéance retenue du
 * tableau précédent du même prêt : contrôle la 1re ligne d'un tableau qui commence sans déblocage ni échéance avant elle.
 * @param {string} texte @param {string} lecteur @param {number} an @param {{ du?: string, au?: string }} [periode]
 * @param {{ crd: number, differes: number, date?: string } | null} [avant]
 */
export function interetsTableau(texte, lecteur, an, periode = {}, avant = null) {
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
  // lot A-4c : sauf si elle est enchaînée au restant de la dernière échéance retenue du tableau d'avant (restant = précédent − capital)
  const l0 = r.lignes[0], chaine = idx[0] === 0 && !r.premierControle && !!avant;
  if (chaine && l0.crd !== /** @type {any} */ (avant).crd - l0.capital) return { ok: false, raison: '1re échéance du tableau non enchaînée au restant de la dernière échéance du tableau d’avant : tableau illisible' };
  // relecture (FAIBLE) : capital 0 sur la 1re ligne : « restant = précédent » ne prouve rien seul ; raccord seulement au mois suivant
  if (chaine && l0.capital === 0 && l0.date !== moisSuivant(/** @type {any} */ (avant).date)) return { ok: false, raison: '1re échéance du tableau sans capital amorti et pas au mois suivant la dernière échéance du tableau d’avant : raccord non prouvé, tableau illisible' };
  if (idx[0] === 0 && !r.premierControle && !chaine) return { ok: false, raison: '1re échéance du tableau retenue sans restant contrôlé (aucune échéance ni déblocage avant elle) : tableau illisible' };
  const dusAvant = idx[0] > 0 ? r.lignes[idx[0] - 1].differes : chaine ? /** @type {any} */ (avant).differes : 0;
  const sel = idx.map((i) => r.lignes[i]);
  const interets = sel.reduce((t, x) => t + x.interets + (x.capitalises || 0), 0) + der.differes - dusAvant;
  return { ok: true, interets, capital: sel.reduce((t, x) => t + x.capital, 0), nb: sel.length, du: debut, au: fin, fin_: { crd: der.crd, differes: der.differes, date: der.date }, echeances: sel.map((x) => ({ date: x.date, interets: x.interets })) };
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
 * Lot A-4c : libelleMontant (config › libelle_montant, motif sans casse) déclaré : si la ligne du libellé n'a aucun montant, la 1re
 * ligne NON VIDE qui la suit est lue, seulement si elle commence par ce libellé (« la somme de : … ») ; une autre ligne entre les deux
 * n'est jamais sautée.
 * @param {{ texte?: string, ocr?: { relues?: number, nonLues?: number } }} doc @param {number} an @param {string} libelle
 * @param {string} [libelleMontant]
 * @returns {{ ok: true, interets: number } | { ok: false, raison: string }}
 */
export function lireAttestationInterets(doc, an, libelle, libelleMontant = '') {
  const texte = String((doc && doc.texte) || '');
  const ko = (/** @type {string} */ r) => ({ ok: /** @type {false} */ (false), raison: `attestation d’intérêts : ${r}` });
  if (doc && doc.ocr && Number(doc.ocr.nonLues) > 0) return ko('pages scannées non lues par l’OCR');
  if (!texte.trim()) return ko('aucun texte lu (scan illisible même après OCR)');
  if (!libelle) return ko('libellé des intérêts non déclaré (config/liasses-deposees.json › prets › libelle_interets)');
  if (!new RegExp(`(?<!\\d)${an}(?!\\d)`).test(texte)) return ko(`année ${an} non imprimée`);
  const re = new RegExp(libelle, 'i'), reM = libelleMontant ? new RegExp(`^\\s*(?:${libelleMontant})`, 'i') : null;
  const lire = (/** @type {string} */ x) => [...x.matchAll(MONTANT)].map((y) => Math.round(Number(y[0].replace(/[ \u00a0\u202f.]/g, '').replace(',', '.')) * 100));
  let vus = 0; /** @type {number[]} */ const montants = [];
  const lignes = texte.split('\n');
  for (let i = 0; i < lignes.length; i++) {
    const l = lignes[i], m = re.exec(l);
    if (!m) continue;
    vus++;
    const ici = lire(l.slice(m.index + m[0].length));
    montants.push(...ici);
    if (ici.length || !reM) continue;
    let j = i + 1;
    while (j < lignes.length && !lignes[j].trim()) j++;
    const mm = j < lignes.length ? reM.exec(lignes[j]) : null;
    if (mm) montants.push(...lire(lignes[j].slice(mm[0].length)));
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
  const a = lireAttestationInterets(l, an, t.libelle_interets, t.libelle_montant);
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
    // lot A-4b : attestation d'intérêts de la banque : seule source du prêt (jamais additionnée à un tableau) ; lot A-4c : ou, avec
    // role « controle », contrôle d'un tableau du même prêt (jamais additionnée non plus)
    const att = ts.filter((t) => LECTEURS_ATTESTATION.includes(t.lecteur)), ctl = att.filter((t) => t.role === 'controle');
    const tabs = ts.filter((t) => !LECTEURS_ATTESTATION.includes(t.lecteur));
    if (att.length === 1 && !ctl.length && ts.length === 1) return interetsAttestation(base, att[0], lus, quotesParts, an);
    if (att.length && !(att.length === 1 && ctl.length === 1 && tabs.length)) return { ...base, tableau: null, statut: 'illisible', cause: 'attestation d’intérêts et tableau (ou deux attestations) déclarés pour le même prêt : une seule source, ou attestation en contrôle (role « controle ») d’au moins un tableau (config/liasses-deposees.json › prets)' };
    const tri = [...tabs].sort((a, b) => String((a.periode || {}).du || '').localeCompare(String((b.periode || {}).du || '')));
    for (let i = 1; i < tri.length; i++) if (!(tri[i - 1].periode || {}).au || !(tri[i].periode || {}).du || tri[i - 1].periode.au >= tri[i].periode.du) return { ...base, tableau: null, statut: 'illisible', cause: 'périodes des tableaux du prêt qui se chevauchent ou sans bornes (config/liasses-deposees.json › prets › periode)' };
    // relecture M4 : périodes contiguës (sinon des échéances tombent entre deux tableaux)
    for (let i = 1; i < tri.length; i++) if (lendemain(tri[i - 1].periode.au) !== tri[i].periode.du) return { ...base, tableau: null, statut: 'illisible', cause: 'périodes des tableaux du prêt non contiguës : trou entre deux tableaux (config/liasses-deposees.json › prets › periode)' };
    // lot A-4c : quote-part non prouvée : le tableau est lu quand même (intérêts du prêt entier, « interets_banque »), part jamais déduite
    const qp = tabs.map((t) => quotePartInvalide(t, quotesParts)).find(Boolean) || null;
    for (const t of tabs) { const inv = entreeInvalide(t, lus, quotesParts, true); if (inv) return { ...base, tableau: null, ...inv }; }
    /** @type {{ verse: number, sha256: string|null, fichier: string } | null} */ let controle = null;
    if (ctl.length) {
      const t = ctl[0], l = lus && lus[t.pret];
      if (!l || typeof l.texte !== 'string' || (l.fichier || null) !== (t.fichier || t.item || null)) return { ...base, tableau: null, statut: 'illisible', cause: `attestation ${t.pret} pas encore lue, ou rangée ≠ déclarée : à relire par le robot « Classement »` };
      const a = lireAttestationInterets(l, an, t.libelle_interets, t.libelle_montant);
      if (!a.ok) return { ...base, tableau: null, statut: 'illisible', cause: a.raison, attestation: { statut: 'illisible', sha256: l.sha256 || null } };
      // relecture M1 : un montant versé nul (« 0,00 ») mettrait toutes les échéances en dette : jamais lu comme contrôle
      if (!(a.interets > 0)) return { ...base, tableau: null, statut: 'illisible', cause: 'attestation d’intérêts : montant versé nul : ne contrôle rien (tableau non contrôlé)', attestation: { statut: 'illisible', sha256: l.sha256 || null } };
      controle = { verse: a.interets, sha256: l.sha256 || null, fichier: l.fichier };
    }
    let brut = 0, brut100 = 0; /** @type {any[]} */ const docs = [];
    /** @type {{ date: string, interets: number }[]} */ const ech = [];
    /** @type {{ crd: number, differes: number, date: string } | null} */ let avant = null;
    for (const t of tri) {
      const r = interetsTableau(lus[t.pret].texte, t.lecteur, an, t.periode || {}, avant);
      if (!r.ok || r.interets === undefined) return { ...base, tableau: null, statut: 'illisible', cause: `tableau ${t.pret} : ${'raison' in r ? r.raison : 'intérêts non lus'}` };
      const taux = qp ? null : t.quotePart ? quotesParts[t.quotePart].taux : 1;
      brut += r.interets * (taux || 0); brut100 += r.interets; avant = r.fin_ || null; ech.push(...(r.echeances || []));
      docs.push({ tableau: t.pret, du: r.du, au: r.au, interets: r.interets, capital: r.capital, echeances: r.nb, taux, sha256: lus[t.pret].sha256 || null });
    }
    // lot A-4c : attestation (intérêts versés dans l'exercice) = intérêts des k premières échéances de l'exercice ; les suivantes,
    // échues dans l'exercice et non versées au 31/12, sont une dette (charge de l'exercice) ; aucune suite égale = illisible
    /** @type {any} */ let extra = {};
    if (controle) {
      let k = -1;
      for (let i = 0, cumul = 0; i <= ech.length; cumul += i < ech.length ? ech[i].interets : 0, i++) if (cumul === controle.verse) { k = i; break; }
      if (k < 0) return { ...base, tableau: null, statut: 'illisible', cause: 'attestation d’intérêts : montant versé ≠ intérêts d’une suite d’échéances de l’exercice lues sur le tableau (de la 1re à l’une d’elles)', attestation: { statut: 'ecart', sha256: controle.sha256 } };
      const dette = ech.slice(k);
      // relecture M1 : la dette ne porte que les INTÉRÊTS de ces échéances (le capital échu impayé reste dans le restant dû) ; l'impayé
      // est déduit de l'attestation : « a-prouver » par la banque (relevé ou avis d'impayé), raison de la liste fermée RAISONS_DETTE
      const raison = RAISONS_DETTE[0];
      extra = { attestation: { statut: 'lu', verse: controle.verse, sha256: controle.sha256, fichier: controle.fichier }, dette_31_12: { echeances: dette, interets: dette.reduce((x, y) => x + y.interets, 0), statut: 'a-prouver', raison, texte: TEXTES[raison] || `raison ${raison} non écrite en config (config/liasses-deposees.json › raisons_prets)` } };
    }
    if (qp) return { ...base, tableau: null, interets_banque: Math.round(brut100), docs, ...extra, statut: 'a-prouver', cause: `intérêts de l’exercice lus sur le tableau de la banque (prêt entier) ; ${qp.cause} : part du bien non déduite` };
    const tableau = Math.round(brut), ecart = tableau - base.fec, lu = { ...base, tableau, ecart, docs, ...extra };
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
