// Action 41b (21/12/2026, feuille de route refaire-zero, section D) : IFU (imprimé fiscal unique) de chaque banque lu UNE fois
// et rangé en FAITS (api/_faits.js), puis jugé contre les « informations connues de l'administration » de la déclaration
// déposée (jeu « declaration », action 41a). Le robot envoie le texte « pdftotext -layout » (ou l'OCR en colonnes d'un scan).
// Chaque IFU a son LECTEUR (mise en page de la banque, réglé dans config/perso.json papiersFiscaux.ifu.lecteurs par motif de
// nom de fichier) : une liste fermée de lignes imprimées (libellé officiel de l'IFU + code de case), valeur lue telle quelle :
//   euros avec ou sans centimes (« 9.29 », « 1 945 », « NEANT » = 0) → centimes ; case imprimée sans montant → fait « vide ».
// Le SIRET du payeur est lu sur l'IFU (« N° SIRET au 31-12-AAAA ») : c'est lui qui relie l'IFU au payeur de la déclaration.
// Juge (feuille de route, section D) : par case et par payeur, montant de l'IFU arrondi à l'euro le plus proche (0,50 → 1)
// = montant imprimé pour ce payeur sur la déclaration ; payeur sans IFU = à prouver ; IFU d'un payeur absent de la déclaration
// avec un montant non nul = écart (oubli). Fonctions pures. Aucun montant ni nom de l'utilisateur dans ce fichier.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait, cleJeu, cleFin } from '../../api/_faits.js';

const req = createRequire(import.meta.url);
export const VERSION_IFU = req('../../config/lecteurs.json').ifu;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');

/** cases jugées par l'action 41b (revenus de capitaux mobiliers de la 2042) */
export const CASES_IFU = ['2DC', '2TR', '2BH', '2CK'];
const V = '(NEANT|-?\\d{1,3}(?: \\d{3})+(?:[.,]\\d{1,2})?|-?\\d+(?:[.,]\\d{1,2})?)';
const L = (/** @type {string} */ debut, /** @type {string} */ fin = '') => new RegExp(`^${debut}\\s+${V}${fin}$`);
const LV = (/** @type {string} */ debut) => new RegExp(`^${debut}(?:\\s+${V})?$`); // case imprimée, montant facultatif

/**
 * Lecteurs : lignes imprimées de chaque mise en page d'IFU (libellés officiels de l'imprimé, jamais une valeur de l'utilisateur).
 * @type {Record<string, { case: string, re: RegExp }[]>}
 */
export const LECTEURS = {
  // page « aide à la déclaration » (texte de l'OCR en colonnes) : « libellé  CODE  montant »
  'aide-code-nu': [
    { case: '2DC', re: L('Revenus des actions et parts abattement de 40% si option barème\\s+DC') },
    { case: '2TR', re: L('Intérêts et autres produits de placement à revenu fixe\\s+Gains\\s+TR') },
    { case: '2BH', re: L('Revenus déjà soumis aux prélèvements sociaux avec CSG déductible si option barème\\s+BH') },
    { case: '2CK', re: L('Prélèvement forfaitaire non libératoire déjà versé\\s+CK') }
  ],
  // « montants pré-remplis ou à reporter » : « libellé  [voir notice]  2XX  [montant] »
  'montants-preremplis': [
    { case: '2DC', re: LV('Revenus des actions et parts abattement de 40% si option barème\\s+2DC') },
    { case: '2TR', re: LV('Intérêts et autres produits de placement à revenu fixe\\s+voir notice\\s+2TR') },
    { case: '2BH', re: LV('Revenus déjà soumis aux prélèvements sociaux avec CSG déductible si option pour le barème\\s+2BH') },
    { case: '2CK', re: LV('Prélèvement forfaitaire non libératoire déjà versé\\s+2CK') }
  ],
  // « déclaration 2042 : montants à reporter » avec points de conduite : « libellé ......  XX  montant »
  'points-de-conduite': [
    { case: '2DC', re: L('Revenus des actions et parts \\(crédit d\'impôt inclus\\)\\.{3,}\\s*DC') },
    { case: '2TR', re: L('Produits de placement à revenu fixe \\.{3,}\\s*TR') },
    { case: '2BH', re: L('Revenus déjà soumis aux prélèvements sociaux\\.{3,}\\s*BH') },
    // deux lignes distinctes imprimées chacune avec le renvoi « CK » : la notice de la 2042 fait de 2CK la somme des crédits
    // à reporter (prélèvement forfaitaire et autres crédits restituables) ; ce ne sont pas un détail et son total
    { case: '2CK', re: L('Crédits d\'impôt restituables \\.{3,}\\s*CK') },
    { case: '2CK', re: L('Crédits d\'impôt prélèvement restituable \\.{3,}\\s*CK') }
  ],
  // récapitulatif d'intérêts « gains  montant  TR » et formulaire 2561 ter « 2CK  montant  des versements  2DH »
  'recap-interets': [
    { case: '2TR', re: new RegExp(`^gains\\s+${V}\\s+TR$`) },
    { case: '2CK', re: new RegExp(`^2CK\\s+${V}\\s+des versements\\s+2DH$`) }
  ],
  // formulaire 2561 ter sans montant : « Autres crédits d'impôt restituables  2CK  versements effectués à/c du  2UU »
  'formulaire-2561': [
    { case: '2CK', re: /^Autres crédits d['’]impôt restituables 2CK versements effectués à\/c du 2UU()$/ }
  ],
  // relevé fiscal avec rubriques « montants à reporter » sans montant imprimé
  'releve-sans-montant': [
    { case: '2DC', re: /^Revenus distribués éligibles à l'abattement de 40% 2DC()$/ },
    { case: '2TR', re: /^pas droit à l'abattement Autre revenus \(crédit d'impôt inclus\) 2TR()$/ },
    { case: '2BH', re: /^Produits susceptibles d'ouvrir droit à CSG déductible en cas d'option pour le barème progressif 2BH()$/ },
    { case: '2CK', re: /^Autres crédits d'impôt restituables 2CK à\/c du 27\/09\/17 avec abattement 2UU()$/ }
  ]
};

/** « 9.29 », « 1 945 », « 29 », « NEANT » → centimes ; null si illisible */
export function centimes(/** @type {string} */ v) {
  if (v === 'NEANT') return 0;
  const m = /^(-?)(\d{1,3}(?: \d{3})+|\d+)(?:[.,](\d{1,2}))?$/.exec(v);
  if (!m) return null;
  return (m[1] ? -1 : 1) * (Number(m[2].replace(/ /g, '')) * 100 + Number((m[3] || '0').padEnd(2, '0')));
}

/**
 * Faits d'un IFU. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null, lecteur?: string | null, an?: number, origine?: string }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: { cle: string, raison: string }[] }}
 */
export function faitsIfu(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('IFU : empreinte du PDF invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte);
  /** @type {[string, any][]} */ const faits = [];
  /** @type {{ cle: string, raison: string }[]} */ const aProuver = [];
  const ajouter = (/** @type {number} */ p, /** @type {Record<string, any>} */ v) => faits.push([cleFait({ type: 'ifu', sha: f.octetsSha, position: p, version: VERSION_IFU }), { ...v, texte_sha: texteSha }]);
  const lecteur = f.lecteur && Object.hasOwn(LECTEURS, f.lecteur) ? LECTEURS[f.lecteur] : null;
  if (!lecteur) aProuver.push({ cle: 'lecteur', raison: 'IFU sans lecteur réglé (config/perso.json papiersFiscaux.ifu.lecteurs) : rien lu' });
  let pos = 0;
  /** @type {{ case: string, p: number, t: string } | null} */ let videAvant = null; // case imprimée sans montant : la ligne suivante ne doit pas porter le montant
  /** @type {{ case: string, valeur: number | null, p: number, t: string }[]} */ const orphelins = [];
  /** @type {{ case: string, p: number, t: string } | null} */ let codeAvant = null; // code jugé sans montant hors lecteur (relecture 7)
  /** @type {{ p: number, t: string } | null} */ let nombreAvant = null; // ligne précédente faite d'un seul montant (relecture 2, MOYEN)
  /** @type {Set<any>} */ const vues = new Set(); // ligne du lecteur déjà lue (relecture 2, MOYEN : une ligne lue deux fois n'est jamais additionnée)
  /** @type {{ p: number, t: string } | null} */ let chiffreAvant = null; // ligne précédente non lue portant un chiffre (relecture 8)
  for (const ligne of texte.split('\n')) {
    // relecture 8 (GRAVE) : espaces insécables (milliers « 1 299,00 », exemple) ramenées à une espace simple, même longueur (places justes) // inventé
    const brute = ligne.replace(/[\u00a0\u202f\u2007]/g, ' ');
    const marge = brute.length - brute.trimStart().length, t = brute.trim();
    const p = pos + marge; // place = début de la ligne imprimée (un fait par ligne au plus)
    pos += brute.length + 1;
    if (!t) continue;
    const vide = videAvant, avant = nombreAvant, code = codeAvant, chiffre = chiffreAvant; videAvant = null; nombreAvant = null; codeAvant = null; chiffreAvant = null;
    // relecture 5 (GRAVE) : ligne faite d'un montant, quel que soit son format (« 12,49 € », « 1.234,56 », « − 5 ») ; après une // inventé
    // case lue « vide », c'est un montant passé à la ligne, jamais une case vide
    // (une référence de 15 chiffres collés n'est pas un montant)
    const seulMontant = /^[-−+]?\s*(?:\d{1,9}|\d{1,3}(?:[ .']\d{3})+)(?:[.,]\d{1,2})?\s*(?:€|EUR|euros?)?$/i.test(t);
    if (code && seulMontant) { orphelins.push({ case: code.case, valeur: null, p, t }); continue; }
    if (vide && seulMontant) { orphelins.push({ case: vide.case, valeur: null, p, t }); continue; }
    if (seulMontant) { nombreAvant = { p, t }; chiffreAvant = { p, t }; continue; }
    // SIRET du payeur pour l'année imprimée (« N° SIRET au 31-12-AAAA  NNN NNN NNN NNNNN ») : 14 chiffres, blancs permis
    const s = /SIRET au 31[-/]12[-/] ?(\d{4})\s+(\d{3} ?\d{3} ?\d{3} ?\d{5})(?!\d)/i.exec(t);
    if (s && (!f.an || Number(s[1]) === f.an)) {
      ajouter(p, { libelle_imprime: `SIRET au 31-12-${s[1]}`, reference: s[2].replace(/ /g, ''), periode_imprimee: s[1], champs: { rubrique: 'siret' } });
      // relecture 6 (FAIBLE) : le reste de la ligne du SIRET passe aussi par la garde
      const g = garde(t.replace(s[0], ' ').replace(/\s{2,}/g, ' '));
      if (g) orphelins.push({ ...g, valeur: null, p: p + 1, t });
      continue;
    }
    const t1 = t.replace(/\s{2,}/g, ' ');
    const l = lecteur && lecteur.find((x) => x.re.test(t1));
    // relecture 5 (GRAVE) : après une case vide, toute ligne non lue qui porte un chiffre (hors codes et dates) est gardée illisible
    // relecture 8 (GRAVE) : idem après un code jugé sans montant hors lecteur (tableau « codes en en-tête, montants dessous »)
    const cv = vide || code;
    if (!l && cv && /\d/.test(retirer(t1))) { orphelins.push({ case: cv.case, valeur: null, p, t: t1 }); continue; }
    if (l) {
      const m = /** @type {RegExpExecArray} */ (l.re.exec(t1));
      const libelle = (m[1] ? t1.slice(0, t1.lastIndexOf(m[1])) : t1).trim();
      // relecture 2 (MOYEN) : même ligne du lecteur lue deux fois (IFU répété) ; (FAIBLE) montant recollé par la réduction des
      // blancs (« 12   345 ») : illisible, jamais une somme ni un nombre que l'IFU n'imprime pas
      const pb = vues.has(l) ? `${l.case} : ligne imprimée deux fois sur l'IFU` : m[1] && !t.includes(m[1]) ? `${l.case} : montant en plusieurs colonnes` : null;
      vues.add(l);
      if (pb) { aProuver.push({ cle: l.case, raison: pb }); ajouter(p, { libelle_imprime: libelle, champs: { case_imprimee: l.case, illisible: 1, raison: pb } }); continue; }
      // relecture 2 (MOYEN) : case vide précédée d'une ligne qui n'est qu'un montant = montant au-dessus de la case
      if (!m[1] && avant) orphelins.push({ case: l.case, valeur: null, p: avant.p, t: avant.t });
      if (!m[1]) { ajouter(p, { libelle_imprime: libelle, champs: { case_imprimee: l.case, vide: 1 } }); videAvant = { case: l.case, p, t: t1 }; continue; }
      const c = centimes(m[1]);
      if (c === null) { aProuver.push({ cle: l.case, raison: `${l.case} : montant illisible sur l'IFU` }); ajouter(p, { libelle_imprime: libelle, champs: { case_imprimee: l.case, illisible: 1, raison: `${l.case} : montant illisible sur l'IFU` } }); continue; }
      ajouter(p, { libelle_imprime: libelle, montant: c, champs: { case_imprimee: l.case } });
      continue;
    }
    // garde : une case jugée suivie d'un nombre sur une ligne que le lecteur ne connaît pas (« 2CK  249 » du formulaire)
    // relecture 41b (GRAVE) : toute ligne non reconnue qui porte un code de case jugée (« 2TR » ou « TR » seul, avant ou après
    // le montant) ET un nombre est gardée ; seul le montant qui redit la valeur lue est accepté, le reste est illisible
    const g = garde(t1);
    if (g) { orphelins.push({ ...g, p, t: t1 }); continue; }
    // relecture 7 (GRAVE) : code de case jugée sans montant sur une ligne que le lecteur ne lit pas : un montant seul sur la
    // ligne d'avant ou d'après est gardé illisible (même mécanisme que la case lue « vide »)
    const o = CODE_JUGE.exec(t1);
    if (o) {
      const k = `2${o[1].toUpperCase()}`;
      // relecture 8 (GRAVE) : toute ligne non lue juste au-dessus qui porte un chiffre (montants puis codes en dessous)
      if (chiffre) orphelins.push({ case: k, valeur: null, p: chiffre.p, t: chiffre.t });
      codeAvant = { case: k, p, t: t1 };
      continue;
    }
    if (/\d/.test(retirer(t1))) chiffreAvant = { p, t: t1 };
  }
  // un montant imprimé hors des lignes du lecteur est accepté seulement s'il redit le montant lu (copie du formulaire) ;
  // sinon il est rangé illisible (à prouver) : jamais un montant de l'IFU oublié en silence
  // relecture 41b (GRAVE) : sans lecteur, ou une case du lecteur introuvable = illisible (rangé après la fin du texte, place unique) ;
  // ne rien lire n'est jamais une preuve
  let fin = texte.length;
  if (!lecteur) ajouter(fin++, { libelle_imprime: 'IFU sans lecteur réglé', champs: { rubrique: 'lecteur', illisible: 1, raison: 'IFU sans lecteur réglé : rien lu' } });
  // relecture 4 (GRAVE) : contrôle PAR LIGNE du lecteur (deux lignes peuvent porter la même case, ex. 2CK)
  for (const k of lecteur ? lecteur.filter((x) => !vues.has(x)).map((x) => x.case) : []) {
    const raison = `${k} : ligne attendue par le lecteur introuvable sur l'IFU`;
    aProuver.push({ cle: k, raison });
    ajouter(fin++, { libelle_imprime: `${k} introuvable`, champs: { case_imprimee: k, illisible: 1, raison } });
  }
  const lus = lectureIfu(faits);
  for (const o of orphelins) {
    if (o.valeur !== null && lus.cases[o.case] !== undefined && Math.abs(lus.cases[o.case]) === Math.abs(o.valeur)) continue;
    const raison = `${o.case} : montant imprimé hors des lignes connues du lecteur`;
    aProuver.push({ cle: o.case, raison });
    ajouter(o.p, { libelle_imprime: o.t.slice(0, 120), champs: { case_imprimee: o.case, illisible: 1, raison } });
  }
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_IFU), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: texte.split('\f').length, origine: f.origine === 'ocr' ? 'ocr' : 'texte', version_code: VERSION_IFU, texte_sha: texteSha }]);
  return { doc, faits, aProuver };
}

/** lecture d'un IFU : SIRET du payeur, montants par case (centimes), cases vides, illisibles */
export function lectureIfu(/** @type {[string, any][]} */ faits) {
  /** @type {{ sirets: string[], cases: Record<string, number>, vides: string[], illisibles: string[] }} */ const r = { sirets: [], cases: {}, vides: [], illisibles: [] };
  for (const [, v] of faits) {
    const c = v.champs || {};
    if (c.rubrique === 'lecteur') { r.illisibles.push('lecteur'); continue; }
    if (c.rubrique === 'siret') { if (!r.sirets.includes(v.reference)) r.sirets.push(v.reference); continue; }
    if (!c.case_imprimee) continue;
    if (c.illisible) r.illisibles.push(c.case_imprimee);
    else if (c.vide) r.vides.push(c.case_imprimee);
    else r.cases[c.case_imprimee] = (r.cases[c.case_imprimee] || 0) + v.montant;
  }
  return r;
}

/** arrondi à l'euro le plus proche, 0,50 compte pour 1 (feuille de route, section D) ; sur la valeur absolue (prélèvement imprimé en négatif) */
/** ligne sans codes de case (« 2 UU », « 2DH »), dates (« 27/09/2017 »), renvois de note (« (2) »), numéros d'imprimé, SIRET,
 * références longues ni zéros (un zéro ne cache aucun montant) : ce qui reste de chiffres est un montant possible */
// relecture 6 : codes jugés seulement sous la forme « 2XX » / « 2 XX » (« 5 TR » = montant 5 puis code TR, jamais retiré) ;
// les autres codes (« 2 UU », « 2DH ») sous toute forme
// relecture 7 (MOYEN) : bornes = ni lettre ni chiffre (« [2TR] », « 2TR/2BH », « Case2TR », « =75 ») ; « 2 » collé à une lettre permis
const FIN = '(?![\\p{L}0-9])';
const CODE_JUGE = new RegExp(`(?:(?<![0-9])2 ?|(?<![\\p{L}0-9]))(DC|TR|BH|CK)${FIN}`, 'iu');
const AMBIGU = new RegExp(`(?<![0-9])2 (?:DC|TR|BH|CK)${FIN}`, 'iu');
const retirer = (/** @type {string} */ t) => t.replace(new RegExp(`(?<![0-9])2 ?(?:DC|TR|BH|CK)${FIN}`, 'giu'), ' ').replace(new RegExp(`(?<![\\p{L}0-9])\\d ?(?!(?:DC|TR|BH|CK)${FIN})[A-Z]{2}${FIN}`, 'gu'), ' ').replace(/\d{1,2}[/.-]\d{1,2}[/.-] ?\d{2,4}/g, ' ').replace(/\(\d{1,2}\)/g, ' ')
  // relecture 8 : numéros d'imprimé (« n° 2042 », « 2042C », « 2042 C »), SIRET et références de 13 chiffres ou plus, zéros
  .replace(/(?:n°|ou|déclaration|formulaire)\s*(?:2042|2044|2047|2086|2561)(?:\s?(?:C|K|RICI|IOM|PRO|SD|bis|ter))?(?![\p{L}0-9])/giu, ' ')
  .replace(/\b(?:2042|2044|2047|2086|2561)(?:C|K|RICI|IOM|PRO|SD)(?![\p{L}0-9])/gu, ' ').replace(/\b\d{3} ?\d{3} ?\d{3} ?\d{5}\b|\d{13,}/g, ' ')
  .replace(/(?<![\d.,])0(?:[.,]0{1,2})?(?![\d.,])/g, ' ');
const MONTANT = /(?:^|\s)(NEANT|-?\d{1,3}(?: \d{3})+(?:[.,]\d{1,2})?|-?\d+(?:[.,]\d{1,2})?)(?=\s|$)/g;
/**
 * Garde d'une ligne que le lecteur ne connaît pas : un code de case jugée (« 2TR », « (2TR) », « TR », minuscules de l'OCR)
 * ET un chiffre restant (hors codes, dates, renvois de note) = montant possible ; valeur lue seulement si un seul montant exact.
 * « 2 TR » espacé sans autre montant est ambigu (montant 2 ou code) : illisible.
 * @returns {{ case: string, valeur: number | null } | null}
 */
function garde(/** @type {string} */ t1) {
  const o = CODE_JUGE.exec(t1);
  if (!o) return null;
  const sans = retirer(t1);
  const n = [...sans.matchAll(MONTANT)].map((x) => x[1]);
  const ambigu = AMBIGU.test(t1) && !n.length;
  if (!n.length && !/\d/.test(sans) && !ambigu) return null;
  const exact = n.length === 1 && !/\d/.test(sans.replace(MONTANT, ' '));
  return { case: `2${o[1].toUpperCase()}`, valeur: exact ? centimes(n[0]) : null };
}
const trie = (/** @type {Record<string, number>} */ o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
export const euros = (/** @type {number} */ c) => Math.floor((Math.abs(c) + 50) / 100);

/**
 * Jeu « ifu » de l'exercice : par case et par payeur, IFU (arrondi) contre la déclaration déposée (informations connues de
 * l'administration, faits du jeu « declaration ») ; puis somme des payeurs contre la case de la déclaration.
 * @param {number} an
 * @param {{ docs: { doc: string, id: string, nom: string, modifie: string | null, texte_sha: string | null, faits: [string, any][] }[], manquant: string | null, juge?: { admin: Record<string, { payeurs: { siret: string, nom: string, montant: number }[], total: number | null }>, cases: Record<string, any>, fois?: Record<string, number>, illisibles?: { cle: string, raison: string }[] } | null }} e
 * @param {Date} maintenant
 */
export function jeuIfu(an, e, maintenant) {
  /** @type {{ doc: string | null, raison: string }[]} */ const aProuver = [];
  if (e.manquant) aProuver.push({ doc: null, raison: e.manquant });
  if (!e.juge) aProuver.push({ doc: null, raison: 'déclaration déposée pas encore rangée (jeu « declaration ») : rien pour juger' });
  // un IFU par payeur : deux copies du même payeur doivent dire la même chose (sinon rien pour trancher)
  // relecture 2 (GRAVE) : un IFU illisible en partie, ou deux IFU divergents du même SIRET, rendent le payeur DOUTEUX : toutes
  // ses cases sont à prouver (jamais jugées sur la 1re copie) ; un IFU sans SIRET lu rend TOUTES les cases à prouver
  /** @type {Map<string, { cases: Record<string, number>, vides: string[], docs: string[], douteux: boolean }>} */ const parPayeur = new Map();
  let inconnu = false;
  for (const d of e.docs) {
    const l = lectureIfu(d.faits);
    for (const k of l.illisibles) aProuver.push({ doc: d.doc, raison: `${k} illisible sur l'IFU` });
    if (l.sirets.length !== 1) { inconnu = true; aProuver.push({ doc: d.doc, raison: `IFU : ${l.sirets.length} SIRET de payeur lus pour l'exercice (1 exigé)` }); continue; }
    const s = l.sirets[0], deja = parPayeur.get(s), douteux = l.illisibles.length > 0;
    if (deja) {
      // deux IFU du même SIRET (copies) doivent dire la même chose ; deux contrats différents d'un même payeur restent à prouver
      // (aucune règle lue pour les additionner) — choix sûr, jamais un faux « juste »
      if (!douteux && !deja.douteux && trie(deja.cases) !== trie(l.cases)) aProuver.push({ doc: d.doc, raison: 'deux IFU du même payeur avec des montants différents : rien pour trancher' });
      deja.douteux ||= douteux || trie(deja.cases) !== trie(l.cases) || trie(Object.fromEntries(deja.vides.sort().map((x) => [x, 0]))) !== trie(Object.fromEntries([...l.vides].sort().map((x) => [x, 0])));
      deja.docs.push(d.doc);
      continue;
    }
    parPayeur.set(s, { cases: l.cases, vides: l.vides, docs: [d.doc], douteux });
  }
  // relecture 2 (MOYEN) : ligne illisible de la déclaration sur une case jugée = case à prouver
  const declIllisibles = new Set(((e.juge && e.juge.illisibles) || []).map((x) => x.cle));
  /** @type {{ case: string, siret: string, ifu: number | null, declaration: number | null, statut: string, raison?: string }[]} */ const lignes = [];
  const admin = (e.juge && e.juge.admin) || {};
  // relecture 41b (GRAVE) : sans déclaration rangée, rien n'est jugé (aucun contrôle compté juste contre rien)
  const casesJugees = e.juge ? CASES_IFU : [];
  // relecture 3 (GRAVE) : une case dont la déclaration n'est pas sûre (une ligne illisible quelconque de la déclaration, ou total
  // imprimé des informations de l'administration absent ou différent de la somme des payeurs lus) n'est jamais jugée juste
  const declDouteuse = declIllisibles.size > 0;
  // relecture 4 (MOYEN) : case imprimée plusieurs fois sur la déclaration = valeur non sûre
  const doute = (/** @type {string} */ k) => declDouteuse || (e.juge && e.juge.fois && e.juge.fois[k] > 1) || (admin[k] ? admin[k].total === null || admin[k].payeurs.reduce((x, p) => x + p.montant, 0) !== admin[k].total : false);
  for (const k of casesJugees) {
    const decl = admin[k] ? admin[k].payeurs : [];
    for (const p of decl) {
      // relecture 4 (MOYEN) : un même SIRET imprimé deux fois pour la case (deux comptes) : aucune règle pour apparier les IFU
      if (decl.filter((x) => x.siret === p.siret).length > 1) { lignes.push({ case: k, siret: p.siret, ifu: null, declaration: p.montant, statut: 'à prouver', raison: 'payeur imprimé plusieurs fois pour la case : rien pour apparier les IFU' }); continue; }
      const i = parPayeur.get(p.siret);
      if (!i) { lignes.push({ case: k, siret: p.siret, ifu: null, declaration: p.montant, statut: 'à prouver', raison: 'payeur de la déclaration sans IFU rangé' }); continue; }
      if (i.douteux) { lignes.push({ case: k, siret: p.siret, ifu: null, declaration: p.montant, statut: 'à prouver', raison: 'IFU du payeur illisible ou en copies différentes' }); continue; }
      if (!(k in i.cases)) { lignes.push({ case: k, siret: p.siret, ifu: null, declaration: p.montant, statut: 'à prouver', raison: `l'IFU du payeur n'imprime pas de montant en ${k}` }); continue; }
      if (k !== '2CK' && i.cases[k] < 0) { lignes.push({ case: k, siret: p.siret, ifu: i.cases[k], declaration: p.montant, statut: 'à prouver', raison: `montant négatif imprimé en ${k}` }); continue; }
      const juste = euros(i.cases[k]) * 100 === p.montant;
      lignes.push({ case: k, siret: p.siret, ifu: i.cases[k], declaration: p.montant, statut: juste ? 'juste' : 'écart', ...(juste ? {} : { raison: 'IFU arrondi à l\'euro différent du montant de la déclaration' }) });
    }
    // IFU d'un payeur que la déclaration ne porte pas pour cette case : un montant non nul = oubli (écart)
    for (const [s, i] of parPayeur) {
      if (decl.some((p) => p.siret === s)) continue;
      // relecture 3 (MOYEN) : déclaration douteuse sur cette case : un payeur « absent » est peut-être la ligne illisible
      if (doute(k) && (i.cases[k] !== undefined || i.vides.includes(k))) { lignes.push({ case: k, siret: s, ifu: i.cases[k] ?? null, declaration: null, statut: 'à prouver', raison: 'déclaration douteuse sur cette case (ligne illisible ou total différent des payeurs)' }); continue; }
      if (i.douteux) { lignes.push({ case: k, siret: s, ifu: null, declaration: null, statut: 'à prouver', raison: 'IFU du payeur illisible ou en copies différentes' }); continue; }
      const v = i.cases[k];
      // relecture 41b (GRAVE) : une case que la mise en page de l'IFU n'imprime pas ne donne aucune ligne (ni juste ni écart) ;
      // les cases que le lecteur attend sont toutes lues ou illisibles (faitsIfu), donc rien n'est perdu en silence
      if (v === undefined && !i.vides.includes(k)) continue;
      if (v !== undefined && k !== '2CK' && v < 0) { lignes.push({ case: k, siret: s, ifu: v, declaration: null, statut: 'à prouver', raison: `montant négatif imprimé en ${k}` }); continue; }
      if (v === undefined || euros(v) === 0) {
        lignes.push({ case: k, siret: s, ifu: v ?? 0, declaration: null, statut: 'juste', raison: v !== undefined ? 'montant arrondi à 0, absent de la déclaration' : 'case imprimée sans montant sur l\'IFU, absente de la déclaration' });
        continue;
      }
      lignes.push({ case: k, siret: s, ifu: v, declaration: null, statut: 'écart', raison: 'montant de l\'IFU absent de la déclaration (oubli)' });
    }
  }
  // somme des payeurs (IFU arrondis) = case de la déclaration
  /** @type {{ case: string, statut: string, raison?: string }[]} */ const cases = [];
  for (const k of casesJugees) {
    const l = lignes.filter((x) => x.case === k);
    const caseDecl = e.juge && Number.isInteger(e.juge.cases[k]) ? e.juge.cases[k] : null;
    if (!l.length && caseDecl === null && !inconnu && !doute(k)) continue;
    if (inconnu) { cases.push({ case: k, statut: 'à prouver', raison: 'un IFU sans SIRET lu : payeur inconnu' }); continue; }
    if (doute(k)) { cases.push({ case: k, statut: 'à prouver', raison: 'déclaration douteuse sur cette case (ligne illisible ou total différent des payeurs)' }); continue; }
    if (l.some((x) => x.statut === 'à prouver')) { cases.push({ case: k, statut: 'à prouver', raison: 'un payeur au moins sans montant d\'IFU' }); continue; }
    const somme = l.reduce((s, x) => s + (x.ifu === null ? 0 : euros(x.ifu) * 100), 0);
    cases.push(somme === (caseDecl ?? 0) ? { case: k, statut: 'juste' } : { case: k, statut: 'écart', raison: 'somme des IFU arrondis différente de la case déclarée' });
  }
  for (const x of cases) if (x.statut === 'à prouver' && !lignes.some((y) => y.case === x.case && y.statut === 'à prouver')) aProuver.push({ doc: null, raison: `${x.case} : ${x.raison}` });
  for (const x of lignes) if (x.statut === 'à prouver') aProuver.push({ doc: null, raison: `${x.case} payeur ${x.siret.slice(0, 9)} : ${x.raison}` });
  const contenu = {
    regle: 'IFU : lignes imprimées par lecteur de mise en page, SIRET du payeur lu sur l\'IFU ; juge par case et par payeur = montant de la déclaration déposée (informations connues de l\'administration), IFU arrondi à l\'euro (0,50 → 1) ; payeur sans IFU = à prouver ; IFU non nul absent de la déclaration = écart',
    version_code: VERSION_IFU,
    docs: e.docs.map((x) => ({ doc: x.doc, id: x.id, modifie: x.modifie, texte_sha: x.texte_sha, faits: x.faits.length })),
    payeurs: [...parPayeur.entries()].map(([s, i]) => ({ siret: s, cases: i.cases, vides: i.vides, docs: i.docs })),
    lignes, cases, a_prouver: aProuver,
    compteurs: { avis: e.docs.length, faits: e.docs.reduce((s, x) => s + x.faits.length, 0), champs_lus: lignes.length, attendus: lignes.length, attendus_lus: lignes.filter((x) => x.statut !== 'à prouver').length, controles_justes: lignes.filter((x) => x.statut === 'juste').length + cases.filter((x) => x.statut === 'juste').length, controles_faux: lignes.filter((x) => x.statut === 'écart').length + cases.filter((x) => x.statut === 'écart').length, ecarts_ancienne: 0, a_prouver: aProuver.length },
    // un écart est un constat (montant de l'IFU ≠ déclaration), pas un doute : il reste hors des « à prouver », mais le jeu
    // n'est complet que si tout est juste
    complet: aProuver.length === 0 && e.docs.length > 0 && !lignes.some((x) => x.statut === 'écart') && !cases.some((x) => x.statut === 'écart')
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu('ifu', an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin('ifu', an, maintenant), { jeu: jeu[0], version_code: VERSION_IFU, docs: e.docs.length, a_prouver: aProuver.length }]);
  return { jeu, fin };
}
