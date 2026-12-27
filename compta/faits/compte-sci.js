// Lot chelsy-sci-compte-2 (27/12/2026, fiche docs/lancements/LOT-chelsy-sci-compte-2.json, avis avant code « pro » ; règle
// chelsy-sci-compte-2 de config/decisions-compta.json, avis d'un expert-comptable « pro », règle (A)) : compte des comptes courants des
// SCI réglées (od.sci.liste) dont l'entité détient des parts, jugé au 31/12 sur le solde du journal calculé avec les comptes du cabinet :
//   - solde créditeur : subdivision 468 de la SCI si la SCI n'est pas associée de l'entité (associés lus : attestation signée et statuts du
//     jeu jur, mêmes listes ; chaque personne morale associée identifiée par la liste FERMÉE od.sci.associes_non_sci, références de config) ;
//     SCI associée (nom lu dans une source nommée od.sci.liste[].nom_source, égal après normaliserNom) : compte du cabinet gardé (455) ;
//   - solde débiteur S : historique du compte (FEC du cabinet lus, contigus jusqu'à N, et journal de N), repère = dernière écriture où le
//     solde cumulé est ≤ 0 (ou à-nouveau ≤ 0) ; fonds versés = débits du compte dont TOUS les crédits de la même écriture sont sur une
//     banque de l'entité (od.sci.banques_fec et comptes de banque du journal), après le repère : nuls → subdivision 467 ; ≥ S →
//     subdivision de 2674 ; entre les deux → « à prouver » (partage non appliqué) ; débit après le repère contre une autre contrepartie que
//     les banques et la liste fermée od.sci.contreparties_admises → « à prouver » ;
//   - sinon (règle absente ou pas « pro », parts non lues, historique sans repère, lecture coupée, subdivision absente) : compte du
//     cabinet gardé, « à prouver » avec la raison exacte de la fiche (RAISONS_SCI).
// Solde jugé SEULEMENT quand son point de départ est lu (refus de la relecture du 27/12, GRAVE 1) : à-nouveaux de N tirés du FEC N-1 du
// cabinet (jamais d'une ouverture rangée, qui peut porter la SCI sur une subdivision ou l'omettre), compte du cabinet présent dans ce FEC
// et à-nouveau du journal égal à sa clôture, aucune subdivision de la SCI ni alternative du compte mouvementée dans l'exercice ; solde =
// compte du cabinet + ses subdivisions. Sinon R-HISTO, quel que soit le sens du solde.
// Le montant ne change jamais : seul le numéro de compte (renvoi par cfgDerive : reprise, noms des libellés, contreparties, comptes
// courants de od.sci.liste, comptes à prouver et alternatives retirés ENSEMBLE, correspondance et cause de présentation au grand livre).
// Garde des deux passages (3e relecture) : résultat ou solde des comptes d'une SCI différent entre les deux journaux = premier passage
// gardé, R-PASSAGES (passagesSci). Solde nul : rien dérivé.
// LIMITES ÉCRITES (aussi dans LIMITE_SCI) : code d'à-nouveau tiré de cfg.ouverture.code ; une ligne illisible du FEC N-1 = R-HISTO pour
// toutes les SCI ; partage min(S, fonds versés) de l'expert non appliqué (réserve (a)) ; pertes portées au compte prises telles que passées
// (réserve (b)) ; comptes 17 et numéro 2675 non lus ; nom d'une SCI seulement par une source nommée en config (aucun nom dans le code).
// Fonctions pures ; aucune donnée réelle ici.
import { createRequire } from 'node:module';
import { normaliserNom } from './fait-enregistre.js';
import { refConfig } from './don-fait.js';
import { ligneSci } from './od-fin.js';

const req = createRequire(import.meta.url);
/** règles comptables jugées (lecture seule) */
export const CHOIX_SCI = req('../../config/decisions-compta.json').choix;
const VERSION_JUR = req('../../config/lecteurs.json')['jur-entite'];
/** nom du point du journal d'une SCI */
export const QUOI_SCI = (/** @type {string} */ id) => `compte SCI ${id}`;
const EST_QUOI = /^compte SCI (.+)$/;

/** Raisons exactes de la fiche (champ raisons_exactes) ; les parties entre <> sont remplies par le calcul. */
export const RAISONS_SCI = {
  R467: (/** @type {string} */ repere, /** @type {string} */ fec, /** @type {number} */ an) => `Créance sur une société dont l'entité est associée, née de quotes-parts de résultat attribuées sans fonds versés par l'entité depuis le dernier solde nul ou créditeur du compte (${repere}, ${fec} et journal ${an}) : pas un prêt (PCG art. 1212-26), nature quotes-parts (art. 1011-5), solde tantôt débiteur tantôt créditeur (art. 1214-46) : compte 467, autres créances.`,
  R267: (/** @type {string} */ repere, /** @type {number} */ n, /** @type {string} */ fec) => `Créance née de fonds versés par l'entité depuis sa banque après le dernier solde nul ou créditeur du compte (${repere}, ${n} versements, ${fec}) à une société dont elle détient des parts, au moins égaux au solde : créance rattachée à une participation (PCG art. 1212-26), compte 2674, immobilisations financières.`,
  R468: (/** @type {number} */ an) => `Dette envers une société dont l'entité est associée (solde créditeur) : pas une créance 267 (art. 1212-26), la société n'est pas associée de l'entité (associés lus : attestation et statuts ${an}) donc pas 455 (art. 1214-45), aucun emprunt prouvé : compte 468, autres dettes (art. 1214-46).`,
  HISTO: (/** @type {string} */ detail) => `à prouver : historique du compte depuis son ouverture (${detail}) : classement 467 / 267 non jugé (compte du cabinet gardé)`,
  PARTS: 'parts de l\'entité dans la SCI non lues pour l\'exercice (jeu sci absent, SCI absente ou parts nulles)',
  ASSOCIES: (/** @type {string} */ detail) => `associés de l'entité non lus ou discordants (attestation / statuts), personne morale associée non identifiée (liste associes_non_sci), ou nom de la SCI sans source nommée : ${detail}`,
  ASSOCIEE: (/** @type {string} */ source) => `la SCI est associée de l'entité (nom de la SCI lu dans ${source}, égal après normaliserNom à un associé lu) : compte 455 gardé (art. 1214-45)`,
  MIXTE: 'fonds versés par l\'entité après le dernier solde ≤ 0 non nuls mais inférieurs au solde : part versée et part de quotes-parts non séparées (partage de l\'expert non appliqué, réserve (a))',
  ECRITURE: (/** @type {string} */ ou) => `écriture qui débite le compte de la SCI après le dernier solde ≤ 0 avec une contrepartie hors banques_fec et hors contreparties_admises (${ou}) : fonds versés non établis, nature non établie`,
  SOUS_COMPTE: (/** @type {string} */ k) => `subdivision du compte choisi (${k}) absente de la config pour cette SCI`,
  REGLE: (/** @type {string} */ id) => `règle ${id} absente ou non « pro » : classement du cabinet gardé, « à prouver »`,
  PLAFOND: (/** @type {string} */ detail) => `lecture incomplète : ${detail}`,
  SOLDE: 'solde du compte de la SCI illisible (montant non entier en centimes)',
  NUL: 'solde nul au 31/12 : rien à classer, compte du cabinet gardé',
  PASSAGES: (/** @type {string} */ detail) => `à prouver : journal refait avec le compte choisi différent du premier passage (${detail}) : premier passage gardé, compte du cabinet gardé`
};

/** limites écrites dans chaque décision (champ limite) @param {string[]} banquesAProuver */
export const LIMITE_SCI = (banquesAProuver) => [
  'code du journal d\'à-nouveau tiré de cfg.ouverture.code (« AN » s\'il manque) : des à-nouveaux du FEC portés sous un autre code sont lus comme des écritures ; une seule ligne illisible du FEC N-1 (débit ou crédit non entier en centimes, compte vide, écriture sans numéro ni journal), sur n\'importe quel compte, met toutes les SCI en R-HISTO',
  'écritures d\'un même jour rangées par code journal puis numéro d\'écriture (ordre arbitraire, le FEC ne donne pas l\'heure) : le repère (dernier solde ≤ 0) peut dépendre de cet ordre quand plusieurs écritures du compte tombent le même jour',
  ...(banquesAProuver.length ? [`banques_fec contient ${banquesAProuver.join(', ')}, compte(s) dont la nature est encore « à prouver » (comptes_a_prouver, ex. dépôt à terme du cabinet) : un débit du compte de la SCI contre lui est compté comme fonds versés`] : [])
].join(' ; ');

const centimes = (/** @type {any} */ x) => Number.isSafeInteger(x);
const texte = (/** @type {any} */ x) => typeof x === 'string' && x.trim() !== '';
/** ordre d'une écriture du FEC : date, code journal, numéro (nombre si chiffres) @param {any} a @param {any} b */
const avant = (a, b) => a.date.localeCompare(b.date) || String(a.journal).localeCompare(String(b.journal)) || (/^\d+$/.test(a.num) && /^\d+$/.test(b.num) ? Number(a.num) - Number(b.num) : String(a.num).localeCompare(String(b.num)));

/**
 * Exercice d'un FEC pour un compte : à-nouveau (journal d'ouverture) et écritures qui touchent le compte (toutes leurs lignes). null si
 * une ligne est illisible (débit / crédit non entier, compte vide, écriture sans numéro).
 * @param {any[]} faits @param {string} compte @param {string} code code du journal d'ouverture
 */
function exerciceFec(faits, compte, code) {
  /** @type {Map<string, any>} */ const ecr = new Map();
  let ouverture = 0;
  for (const f of faits) {
    const c = String((f && f.compte_fec) || ''), ch = (f && f.champs) || {};
    if (!c || !centimes(ch.debit) || !centimes(ch.credit)) return null;
    const j = String(f.journal_fec || ''), n = ch.ecriture_num === undefined || ch.ecriture_num === null ? '' : String(ch.ecriture_num);
    if (j === code) { if (c === compte) ouverture += ch.debit - ch.credit; continue; }
    if (!n || !j || typeof f.date !== 'string') return null;
    const k = `${j}|${n}`, x = ecr.get(k) || { journal: j, num: n, date: f.date, lignes: [] };
    if (f.date < x.date) x.date = f.date;
    x.lignes.push({ compte: c, debit: ch.debit, credit: ch.credit }); ecr.set(k, x);
  }
  const ecritures = [...ecr.values()].filter((x) => x.lignes.some((/** @type {any} */ y) => y.compte === compte)).sort(avant);
  return { ouverture, ecritures };
}

/** exercice N tiré du journal calculé (premier passage) @param {any} j @param {string} compte */
function exerciceJournal(j, compte) {
  let ouverture = 0;
  const ecritures = [];
  for (const x of (j && j.ecritures) || []) {
    const ls = (x.lignes || []).map((/** @type {any} */ y) => ({ compte: String(y.compte), debit: y.debit || 0, credit: y.credit || 0 }));
    if (!ls.some((/** @type {any} */ y) => y.compte === compte)) continue;
    if (x.origine === 'ouverture') { for (const y of ls) if (y.compte === compte) ouverture += y.debit - y.credit; continue; }
    ecritures.push({ journal: String(x.journal), num: String(x.num), date: String(x.date), lignes: ls });
  }
  return { ouverture, ecritures: ecritures.sort(avant) };
}

/** solde du compte après les écritures d'un exercice @param {{ ouverture: number, ecritures: any[] }} x @param {string} compte */
const cloture = (x, compte) => x.ouverture + x.ecritures.reduce((t, e) => t + e.lignes.filter((/** @type {any} */ y) => y.compte === compte).reduce((u, /** @type {any} */ y) => u + y.debit - y.credit, 0), 0);

/**
 * Règle (A) sur un compte débiteur. Rend { cas, ... } : 'histo' (detail), 'ecriture' (ou), ou { fonds, n, repere, de, a }.
 * @param {{ an: number, compte: string, journal: any, fecs: Record<string, any[]>, premier: number, code: string, banques: Set<string>, admises: Set<string>, arret: number | null }} e
 *   arret : premier exercice manquant où le serveur a arrêté la lecture (les plus anciens ne sont pas lus)
 */
function regleA({ an, compte, journal, fecs, premier, code, banques, admises, arret }) {
  const n = exerciceJournal(journal, compte);
  /** @type {{ an: number, x: { ouverture: number, ecritures: any[] } }[]} */ const segment = [{ an, x: n }];
  let rupture = null;
  for (let k = an - 1; k >= premier; k--) {
    const f = fecs[String(k)];
    if (!Array.isArray(f)) break;
    const x = exerciceFec(f, compte, code);
    if (!x) { rupture = `FEC ${k} illisible`; break; }
    if (cloture(x, compte) !== segment[0].x.ouverture) { rupture = `chaîne des à-nouveaux rompue en ${k + 1}`; break; }
    segment.unshift({ an: k, x });
  }
  const lus = segment.filter((s) => s.an < an).map((s) => s.an);
  const manque = [];
  for (let k = premier; k < an; k++) if (!Array.isArray(fecs[String(k)])) manque.push(k);
  const nonRanges = () => (arret !== null && manque.includes(arret) ? `FEC ${arret} non rangé${arret > premier ? ` ; FEC de ${premier}${arret - 1 > premier ? `-${arret - 1}` : ''} non lus (lecture arrêtée au premier exercice manquant)` : ''}` : `FEC de ${manque.length > 1 ? `${manque[0]}-${manque[manque.length - 1]}` : manque[0]} non rangés`);
  // points de l'historique : à-nouveau de chaque exercice contigu (égal à la clôture du précédent), puis une valeur par écriture
  /** @type {{ quand: string, solde: number, e: any }[]} */ const points = [];
  let solde = segment[0].x.ouverture;
  points.push({ quand: `à-nouveau ${segment[0].an}`, solde, e: null });
  for (const s of segment) {
    if (s !== segment[0]) points.push({ quand: `à-nouveau ${s.an}`, solde, e: null });
    for (const e of s.x.ecritures) {
    solde += e.lignes.filter((/** @type {any} */ y) => y.compte === compte).reduce((u, /** @type {any} */ y) => u + y.debit - y.credit, 0);
    points.push({ quand: e.date, solde, e });
    }
  }
  // à-nouveau de N non tiré d'un FEC N-1 contigu : solde de départ inconnu, aucun point n'est sûr (défense : déjà refusé par l'appelant)
  if (segment[0].an === an) return { cas: 'histo', detail: `${manque.includes(an - 1) ? `FEC ${an - 1} non rangé` : rupture || `FEC ${an - 1} sans lien avec le journal`} : solde de départ de ${an} non lu`, de: null, a: null, manque };
  // repère (règle, point 2) : dernière écriture au solde cumulé ≤ 0 ; à défaut, dernier à-nouveau ≤ 0 lu (mêmes fonds versés ensuite)
  let i = -1;
  points.forEach((p, k) => { if (p.solde <= 0 && p.e) i = k; });
  if (i < 0) points.forEach((p, k) => { if (p.solde <= 0) i = k; });
  const de = lus.length ? lus[0] : null, a = lus.length ? lus[lus.length - 1] : null;
  if (i < 0) {
    const d = [];
    if (manque.length) d.push(nonRanges());
    if (rupture) d.push(`${rupture} après le dernier solde ≤ 0`);
    d.push(`premier exercice lu (${segment[0].an}) ouvert débiteur sans solde ≤ 0 ensuite`);
    return { cas: 'histo', detail: d.join(' ; '), de, a, manque };
  }
  let fonds = 0, nb = 0;
  for (const p of points.slice(i + 1)) {
    if (!p.e) continue;
    const e = p.e, deb = e.lignes.filter((/** @type {any} */ y) => y.compte === compte).reduce((u, /** @type {any} */ y) => u + y.debit, 0);
    if (!(deb > 0)) continue;
    const contre = e.lignes.filter((/** @type {any} */ y) => y.compte !== compte && y.credit > 0).map((/** @type {any} */ y) => y.compte);
    if (contre.length && contre.every((/** @type {string} */ c) => banques.has(c))) { fonds += deb; nb += 1; continue; }
    if (contre.length && contre.every((/** @type {string} */ c) => admises.has(c))) continue;
    return { cas: 'ecriture', ou: `écriture ${e.journal} ${e.num} du ${e.date}`, de, a, manque };
  }
  return { cas: 'juge', fonds, n: nb, repere: points[i].quand, de, a, manque, solde };
}

/** associés lus : attestation signée, statuts, mêmes listes, jeu sans réserve du lecteur en vigueur ; sinon la raison @param {any} jur */
function associesLus(jur) {
  if (!jur || typeof jur !== 'object') return { raison: 'jeu jur absent' };
  if (jur.version_code !== VERSION_JUR) return { raison: 'jeu jur d\'une autre version du lecteur' };
  if (!Array.isArray(jur.a_prouver) || jur.a_prouver.length) return { raison: 'jeu jur avec réserves (a_prouver)' };
  const a = jur.attestation, s = jur.statuts;
  if (!a || !a.signature_vue_le || !Array.isArray(a.associes) || !a.associes.length) return { raison: 'attestation non lue ou non signée' };
  if (!s || !Array.isArray(s.associes)) return { raison: 'statuts non lus' };
  const k = (/** @type {any[]} */ l) => l.map((x) => JSON.stringify([normaliserNom(x && x.nom), x && x.forme, x && x.parts])).sort().join('|');
  if (s.associes.length !== a.associes.length || k(s.associes) !== k(a.associes)) return { raison: 'associés des statuts différents de ceux de l\'attestation' };
  if (!a.associes.every((/** @type {any} */ x) => x && (x.forme === 'physique' || x.forme === 'morale') && texte(x.nom))) return { raison: 'associé de forme ou de nom illisible' };
  return { associes: a.associes };
}

/**
 * Compte d'une SCI au solde créditeur : 468 si elle n'est pas associée, 455 gardé si elle l'est, sinon la raison.
 * @param {{ s: any, S: any, jur: any, resoudre: (r: any) => string | null }} e @returns {{ cas: 'non-associee' } | { cas: 'associee', source: string } | { cas: 'illisible', detail: string }}
 */
function sciAssociee({ s, S, jur, resoudre }) {
  const l = associesLus(jur);
  if (!l.associes) return { cas: 'illisible', detail: /** @type {string} */ (l.raison) };
  const connus = (Array.isArray(S.associes_non_sci) ? S.associes_non_sci : []).map((/** @type {any} */ x) => {
    const n = x && typeof x === 'object' ? resoudre(x.ref) : null;
    return n ? normaliserNom(`${texte(x.forme) ? `${x.forme} ` : ''}${n}`) : '';
  }).filter(Boolean);
  const ns = s.nom_source && typeof s.nom_source === 'object' && texte(s.nom_source.source) ? resoudre(s.nom_source.ref) : null;
  const nomSci = ns ? normaliserNom(ns) : '';
  for (const x of l.associes.filter((/** @type {any} */ y) => y.forme === 'morale')) {
    const n = normaliserNom(x.nom);
    if (nomSci && n === nomSci) return { cas: 'associee', source: String(s.nom_source.source).trim() };
    if (connus.includes(n)) continue;
    return { cas: 'illisible', detail: nomSci ? 'personne morale associée non identifiée' : 'personne morale associée non identifiée et nom de la SCI sans source nommée' };
  }
  return { cas: 'non-associee' };
}

/**
 * Règle lue : « pro » seulement avec une première année lisible (4 chiffres) ; avant = exercice antérieur à cette année (rien ne change).
 * @param {any} S od.sci @param {any[]} choix @param {number} an
 */
function regleLue(S, choix, an) {
  const r = choix.find((c) => c && c.id === S.regle_compte), lue = r && /^\d{4}$/.test(String(r.premiere_annee ?? '')) ? Number(r.premiere_annee) : NaN;
  const pro = !!r && r.verdict === 'pro' && Number.isInteger(lue);
  return { pro, avant: pro && an < lue };
}

/**
 * Lecture des FEC anciens utile (serveur, FAIBLE 4 du refus) : réglage présent, règle « pro » applicable à l'exercice, à-nouveaux tirés du
 * FEC N-1 (pas d'ouverture rangée) et au moins une SCI de la liste aux parts lues. Sinon aucun classement ne peut être « prouve » par
 * l'historique : rien n'est lu. Jeu sci illisible : lu (le classement dira la raison).
 * @param {{ an: number, cfg: any, sci: any, ouverture?: boolean, choix?: any[] }} e
 */
export function sciAJuger({ an, cfg, sci, ouverture = false, choix = CHOIX_SCI }) {
  const S = cfg && cfg.od && cfg.od.sci;
  if (!S || !texte(S.regle_compte) || !Array.isArray(S.liste) || ouverture) return false;
  const r = regleLue(S, choix, an);
  if (!r.pro || r.avant) return false;
  try { return S.liste.some((/** @type {any} */ s) => { const g = ligneSci(sci || null, s.id, an); return !!g.x && Number.isInteger(g.x.parts) && g.x.parts > 0; }); } catch { return true; }
}

/** une ligne du journal (ou de la balance) porte ce compte @param {any} journal @param {string} c */
const mouvemente = (journal, c) => !!(journal && journal.balance && journal.balance[c]) || ((journal && journal.ecritures) || []).some((/** @type {any} */ x) => (x.lignes || []).some((/** @type {any} */ y) => String(y.compte) === c));

/**
 * Classement des comptes courants des SCI. Rend null si le réglage est absent (od.sci.regle_compte) ou l'exercice avant la première
 * année de la règle (rien ne change) ; sinon { decisions, cfgDerive, change }.
 * @param {{ an: number, cfg: any, journal: any, fec: any[], fecHisto?: { lus?: Record<string, any[]>, coupe?: string | null, coupeN1?: boolean, arret?: number } | null,
 *   sci?: any, jur?: any, choix?: any[], resoudre?: (r: any) => string | null, ouvertureLue?: boolean }} e journal : premier passage (comptes du cabinet)
 */
export function classerComptesSci(e) {
  const { an, cfg } = e, S = cfg && cfg.od && cfg.od.sci;
  if (!S || !texte(S.regle_compte) || !Array.isArray(S.liste)) return null;
  const choix = e.choix || CHOIX_SCI, resoudre = e.resoudre || refConfig;
  const { pro, avant } = regleLue(S, choix, an);
  if (avant) return null;
  const bal = (e.journal && e.journal.balance) || {};
  const alt = cfg.alternatives || {};
  // FEC lus : N-1 (déjà lu par le journal) et les plus anciens (fecHisto) ; aucun = historique vide
  /** @type {Record<string, any[]>} */ const fecs = { ...((e.fecHisto && e.fecHisto.lus) || {}) };
  if (Array.isArray(e.fec) && e.fec.length) fecs[String(an - 1)] = e.fec;
  const coupe = e.fecHisto && texte(e.fecHisto.coupe) ? String(e.fecHisto.coupe) : null, coupeN1 = !!coupe && !!e.fecHisto && e.fecHisto.coupeN1 === true;
  const arret = e.fecHisto && Number.isInteger(e.fecHisto.arret) ? /** @type {number} */ (e.fecHisto.arret) : null;
  const fecN1 = Array.isArray(e.fec) ? e.fec : [];
  const premier = Number.isInteger(S.premier_fec) && S.premier_fec < an ? S.premier_fec : an - 1;
  const banques = new Set([...(Array.isArray(S.banques_fec) ? S.banques_fec : [...Object.values(cfg.comptes || {}), ...Object.entries(cfg.reprise || {}).filter(([, v]) => Object.values(cfg.comptes || {}).includes(v)).map(([k]) => k)]), ...Object.values(cfg.comptes || {})].map(String));
  const admises = new Set((Array.isArray(S.contreparties_admises) ? S.contreparties_admises : []).map(String));
  const code = String((cfg.ouverture || {}).code || 'AN');
  const cap = cfg.comptes_a_prouver || {}, rep = cfg.reprise || {};
  const limite = LIMITE_SCI([...banques].filter((b) => cap[b] !== undefined || (rep[b] !== undefined && cap[String(rep[b])] !== undefined)));
  const decisions = S.liste.map((/** @type {any} */ s) => {
    const cab = String(s.compte_courant), sc = s.sous_comptes && typeof s.sous_comptes === 'object' ? s.sous_comptes : {};
    const base = { quoi: QUOI_SCI(s.id), sci: s.id, compte_cabinet: cab, repere: null, fonds_verses: null, historique: null, limite };
    const pas = (/** @type {string} */ cas, /** @type {string} */ raison, /** @type {any} */ plus = {}) => ({ ...base, compte: cab, cas, statut: 'a-prouver', raison, comptes: [cab, ...((alt[cab] || []).map(String))], ...plus });
    const vers = (/** @type {string} */ k, /** @type {string} */ cas, /** @type {string} */ raison, /** @type {any} */ plus = {}) => (texte(sc[k]) ? { ...base, compte: String(sc[k]), cas, statut: 'prouve', raison, comptes: [String(sc[k])], ...plus } : pas('R-SOUS-COMPTE', RAISONS_SCI.SOUS_COMPTE(k), plus));
    if (!pro) return pas('R-REGLE', RAISONS_SCI.REGLE(S.regle_compte));
    const g = ligneSci(e.sci || null, s.id, an);
    if (!g.x || !Number.isInteger(g.x.parts) || g.x.parts <= 0) return pas('R-PARTS', RAISONS_SCI.PARTS);
    // GRAVE 1 du refus : point de départ du solde lu, sinon aucun jugement, quel que soit le sens (solde nul compris)
    if (e.ouvertureLue === true) return pas('R-HISTO', RAISONS_SCI.HISTO(`à-nouveaux de ${an} lus dans l'ouverture rangée, pas dans le FEC ${an - 1} du cabinet : solde de départ du compte et de ses subdivisions non rapproché`));
    if (coupeN1) return pas('R-PLAFOND', RAISONS_SCI.PLAFOND(/** @type {string} */ (coupe)));
    const subs = [...new Set(Object.values(sc).filter(texte).map(String))].filter((c) => c !== cab);
    for (const c of [...subs, ...((alt[cab] || []).map(String))]) if (mouvemente(e.journal, c)) return pas('R-HISTO', RAISONS_SCI.HISTO(subs.includes(c) ? `subdivision ${c} de la SCI déjà mouvementée dans l'exercice : solde de la SCI réparti, non jugé` : `compte ${c}, autre classement possible du compte ${cab}, mouvementé dans l'exercice : solde de la SCI peut-être réparti, non jugé`));
    if (!fecN1.length) return pas('R-HISTO', RAISONS_SCI.HISTO(`FEC ${an - 1} non rangé : solde de départ de ${an} non lu`));
    if (!fecN1.some((f) => f && String(f.compte_fec) === cab)) return pas('R-HISTO', RAISONS_SCI.HISTO(`compte ${cab} absent du FEC ${an - 1} du cabinet : solde de départ non lu`));
    const x1 = exerciceFec(fecN1, cab, code);
    if (!x1) return pas('R-HISTO', RAISONS_SCI.HISTO(`FEC ${an - 1} illisible pour le compte ${cab}`));
    if (cloture(x1, cab) !== exerciceJournal(e.journal, cab).ouverture) return pas('R-HISTO', RAISONS_SCI.HISTO(`à-nouveau ${an} du journal différent de la clôture du FEC ${an - 1} pour le compte ${cab}`));
    // solde de la SCI = compte du cabinet + ses subdivisions (nulles ici : une subdivision mouvementée a déjà été refusée)
    const solde = [cab, ...subs].reduce((t, c) => t + (bal[c] ? bal[c].solde : 0), 0);
    if (!centimes(solde)) return pas('R-SOLDE', RAISONS_SCI.SOLDE);
    if (solde === 0) return { ...base, compte: cab, cas: 'nul', statut: 'prouve', raison: RAISONS_SCI.NUL, comptes: [cab] };
    if (solde < 0) {
      const q = sciAssociee({ s, S, jur: e.jur || null, resoudre });
      if (q.cas === 'illisible') return pas('R-ASSOCIES', RAISONS_SCI.ASSOCIES(q.detail));
      if (q.cas === 'associee') return { ...base, compte: cab, cas: 'R-ASSOCIEE', statut: 'prouve', raison: RAISONS_SCI.ASSOCIEE(q.source), comptes: [cab] };
      return vers('468', 'R-468', RAISONS_SCI.R468(an));
    }
    if (coupe) return pas('R-PLAFOND', RAISONS_SCI.PLAFOND(coupe));
    const h = regleA({ an, compte: cab, journal: e.journal, fecs, premier, code, banques, admises, arret });
    const historique = { de: h.de, a: h.a, manque: h.manque };
    if (h.cas === 'histo') return pas('R-HISTO', RAISONS_SCI.HISTO(/** @type {string} */ (h.detail)), { historique });
    if (h.cas === 'ecriture') return pas('R-ECRITURE', RAISONS_SCI.ECRITURE(/** @type {string} */ (h.ou)), { historique });
    if (h.solde !== solde) return pas('R-HISTO', RAISONS_SCI.HISTO('solde de l\'historique différent du solde du journal'), { historique });
    const fec = h.de === null ? 'aucun FEC' : h.de === h.a ? `FEC ${h.de}` : `FEC ${h.de}-${h.a}`;
    const plus = { repere: h.repere, fonds_verses: h.fonds, historique };
    if (h.fonds === 0) return vers('467', 'R-467', RAISONS_SCI.R467(/** @type {string} */ (h.repere), fec, an), plus);
    if (/** @type {number} */ (h.fonds) >= solde) return vers('267', 'R-267', RAISONS_SCI.R267(/** @type {string} */ (h.repere), /** @type {number} */ (h.n), fec), plus);
    return pas('R-MIXTE', RAISONS_SCI.MIXTE, plus);
  });
  return { decisions, cfgDerive: deriverCfg(cfg, decisions), change: decisions.some((/** @type {any} */ d) => d.statut === 'prouve' && d.cas !== 'nul') };
}

/** résultat d'une balance (classes 6 et 7, produit positif) @param {Record<string, any>} b */
const resultatBalance = (b) => Object.entries(b || {}).filter(([c]) => /^[67]/.test(c)).reduce((t, [, v]) => t - ((v && v.solde) || 0), 0);

/**
 * Garde des deux passages (3e relecture, MOYEN 1) : le renvoi au compte choisi ne change que des numéros de compte. Rend null si le
 * résultat (classes 6 et 7) et, pour chaque SCI jugée, le solde total de ses comptes (compte du cabinet, subdivisions, alternatives du
 * compte du cabinet, compte choisi) sont égaux au centime dans les deux passages ; sinon le premier écart, en mots.
 * @param {{ cfg: any, decisions: any[], b1: Record<string, any>, b2: Record<string, any> }} e cfg : réglage brut ; b1, b2 : balances
 */
export function ecartPassages({ cfg, decisions, b1, b2 }) {
  const r1 = resultatBalance(b1), r2 = resultatBalance(b2);
  if (r1 !== r2) return `résultat ${r1} centimes au premier passage, ${r2} au second`;
  const alt = (cfg && cfg.alternatives) || {}, liste = ((cfg && cfg.od && cfg.od.sci) || {}).liste || [];
  for (const d of decisions || []) {
    const s = liste.find((/** @type {any} */ x) => x.id === d.sci) || {}, cab = String(d.compte_cabinet);
    const comptes = [...new Set([cab, ...Object.values(s.sous_comptes || {}).filter(texte).map(String), ...((alt[cab] || []).map(String)), ...(texte(d.compte) ? [String(d.compte)] : [])])];
    const somme = (/** @type {Record<string, any>} */ b) => comptes.reduce((t, c) => t + ((b && b[c] && b[c].solde) || 0), 0);
    if (somme(b1) !== somme(b2)) return `solde des comptes de la SCI ${d.sci} (${comptes.join(', ')}) : ${somme(b1)} centimes au premier passage, ${somme(b2)} au second`;
  }
  return null;
}

/**
 * Choix du passage (journalEntite) : rien de décidé = premier passage ; sinon journal refait avec le réglage dérivé, gardé seulement si
 * ecartPassages ne trouve aucun écart ; écart = premier passage gardé et chaque décision « prouve » (hors solde nul, qui ne dérive rien)
 * rendue « à prouver » R-PASSAGES, compte du cabinet gardé avec ses alternatives.
 * @param {{ cfg: any, k: { decisions: any[], cfgDerive: any, change: boolean }, r1: any, refaire: (cfg: any) => any }} e
 */
export function passagesSci({ cfg, k, r1, refaire }) {
  if (!k.change) return { r: r1, decisions: k.decisions };
  const r2 = refaire(k.cfgDerive);
  const ecart = ecartPassages({ cfg, decisions: k.decisions, b1: r1.journal.balance, b2: r2.journal.balance });
  if (!ecart) return { r: r2, decisions: k.decisions };
  const alt = (cfg && cfg.alternatives) || {};
  return { r: r1, decisions: k.decisions.map((d) => (d.statut === 'prouve' && d.cas !== 'nul' ? { ...d, compte: d.compte_cabinet, cas: 'R-PASSAGES', statut: 'a-prouver', raison: RAISONS_SCI.PASSAGES(ecart), comptes: [String(d.compte_cabinet), ...((alt[d.compte_cabinet] || []).map(String))] } : d)) };
}

/**
 * Réglage de l'entité avec les décisions « prouve » appliquées : compte du cabinet renvoyé au compte choisi (reprise de l'à-nouveau,
 * noms des libellés, contreparties, compte courant de od.sci.liste), retiré ENSEMBLE des comptes à prouver et des alternatives ;
 * correspondance compte choisi → compte du cabinet et cause « explique » de présentation (seulement à solde égal) ; alternatives du compte
 * du cabinet gardées dans od.sci.liste (alternatives_cabinet, vues par l'anti-doublon de la quote-part). Solde nul : rien dérivé.
 * Copie : cfg inchangé.
 * @param {any} cfg @param {any[]} decisions
 */
export function deriverCfg(cfg, decisions) {
  // solde nul (3e relecture, MOYEN 2) : rien à classer, donc rien dérivé (réglage brut pour ce compte)
  const ds = (decisions || []).filter((d) => d && d.statut === 'prouve' && d.cas !== 'nul' && texte(d.compte) && texte(d.compte_cabinet));
  if (!ds.length) return cfg;
  const c = structuredClone(cfg);
  const regle = String(((c.od || {}).sci || {}).regle_compte || '');
  for (const d of ds) {
    const cab = String(d.compte_cabinet), k = String(d.compte);
    if (c.comptes_a_prouver) delete c.comptes_a_prouver[cab];
    if (c.alternatives) delete c.alternatives[cab];
    if (c.od && c.od.sci && Array.isArray(c.od.sci.liste)) c.od.sci.liste = c.od.sci.liste.map((/** @type {any} */ s) => (s.id === d.sci ? { ...s, compte_courant: k, compte_cabinet: cab, decide: true, alternatives_cabinet: ((cfg.alternatives || {})[cab] || []).map(String) } : s));
    if (k === cab) continue;
    c.reprise = { ...(c.reprise || {}), [cab]: k };
    for (const T of Array.isArray(c.compte_libelle) ? c.compte_libelle : c.compte_libelle ? [c.compte_libelle] : []) for (const n of Object.keys(T.noms || {})) if (String(T.noms[n]) === cab) T.noms[n] = k;
    for (const r of Object.keys(c.contreparties || {})) if (String(c.contreparties[r]) === cab) c.contreparties[r] = k;
    c.correspondance = { ...(c.correspondance || {}), [k]: cab };
    c.causes = { ...(c.causes || {}) };
    if (!c.causes[cab]) c.causes[cab] = { cause: 'explique', meme_solde: true, article: `présentation seulement : compte ${k} de l'appli (règle ${regle}, ${d.cas}) au lieu de ${cab} du cabinet, même solde ; aucun effet sur le résultat ni l'impôt` };
  }
  return c;
}

/**
 * Réglage lu avec les décisions rangées dans le jeu journal (liasse, borne IS, forme du FEC) : jamais un nouveau calcul. Journal sans
 * décision (ancienne version, réglage absent) : réglage brut.
 * @param {any} cfg @param {any} journal valeur du jeu « journal-<e> »
 */
export function cfgSelonJournal(cfg, journal) {
  const ids = new Set((((cfg && cfg.od && cfg.od.sci) || {}).liste || []).map((/** @type {any} */ s) => s.id));
  const ds = ((journal && Array.isArray(journal.statuts) && journal.statuts) || []).filter((/** @type {any} */ s) => s && EST_QUOI.test(String(s.quoi)) && ids.has(s.sci) && s.quoi === QUOI_SCI(s.sci));
  return deriverCfg(cfg, ds);
}
