// Action 41c (21/12/2026, feuille de route refaire-zero, section D) : statut de chaque case de l'action 41 imprimée sur la
// déclaration déposée de l'exercice. Aucune lecture de document ici : seulement des jeux déjà rangés (déclaration, IFU, avis
// de l'exercice et de l'an passé) et les lignes du journal de banque. Chaque case est « juste » (preuves égales), « écart »
// (preuves lues et différentes) ou « à prouver » (preuve absente, douteuse ou pas encore codée, avec la raison).
//   2DC 2TR 2BH 2CK : statut de la case dans le jeu « ifu » (action 41b).
//   8HW 8HX : somme des prélèvements à la source de l'exercice lus en banque (motif config/perso.json) = 8HW + 8HX, et
//     acomptes imprimés sur l'avis de l'exercice = 8HW et 8HX.
//   avance : crédits « avance » lus en banque l'année qui suit l'exercice (avance de janvier N+1, imputée sur l'impôt des
//     revenus N, relecture 41c GRAVE) = case avance = avance imprimée sur l'avis de l'exercice.
//   4BA : résultat (ligne 420, bénéfice) de la 2044 déposée, jeu « f2044 » complet (lignes lues, sommes imprimées justes).
//   8UU : case cochée = au moins un compte à l'étranger imprimé (3916) ; chaque compte détenu hors de France pendant l'exercice
//     (config/perso.json papiersFiscaux.comptesEtranger : années de détention LUES, avec leur source) doit y être, sinon écart ;
//     8UU non imprimée alors qu'un compte est détenu = écart ; exercice dont la détention n'est pas établie = à prouver.
//   6DE : « CSG déductible … pour l'imposition des revenus perçus en <exercice> » imprimée sur l'avis de l'an passé = 6DE.
// Montants en centimes entiers.
import { cleJeu, cleFin } from '../../api/_faits.js';

export const VERSION_CASES41 = 'cases41-v2';
const IFU = ['2DC', '2TR', '2BH', '2CK'];

/** libellé de banque comparable, sans blanc ni « | » (ligne coupée par le relevé, sur un blanc ou au milieu d'un mot) :
 * « REVENUS 202 | 5 » et « REVENUS | 2025 » donnent tous deux « REVENUS2025 » ; le motif est réduit de la même façon */
const net = (/** @type {string} */ l) => String(l || '').replace(/[\s|]+/g, '').toUpperCase();

/** comptes détenus pendant l'exercice, séparés par le pays du compte LU pour cet exercice (2 lettres de l'IBAN, config) :
 * tenu en France (IBAN FR, ex. succursale française d'une banque étrangère) = pas « à l'étranger » (CGI art. 1649 A) ;
 * pays non lu = inconnu, jamais compté comme oubli
 * @param {{ comptes: { id: string, motif: string, annees: string[], pays?: Record<string, string> }[] }} et @param {number} an */
function detention(et, an) {
  const a = String(an), tenus = et.comptes.filter((c) => c.annees.includes(a));
  const pays = (/** @type {any} */ c) => (c.pays && typeof c.pays[a] === 'string' ? c.pays[a].toUpperCase() : '');
  return { detenus: tenus.filter((c) => pays(c) && pays(c) !== 'FR'), enFrance: tenus.filter((c) => pays(c) === 'FR'), inconnus: tenus.filter((c) => !pays(c)) };
}

/**
 * @param {number} an
 * @param {{ decl: any, ifu: any, avis: any, avisAvant: any, f2044?: any, banque: { id: string, date: string, montant: number, libelle: string }[] | null,
 *   regles: { pas: { motif: string, annee: string }, avance: { motif: string } }, connues: string[],
 *   etranger?: { etablies: string[], comptes: { id: string, motif: string, annees: string[], pays?: Record<string, string> }[] } | null }} e
 *   decl, ifu, avis, avisAvant : valeur du jeu actif (ou null) ; banque : lignes de l'exercice et de l'année suivante, tous les comptes suivis (null = non lues)
 */
export function statutsCases41(an, e) {
  /** @type {{ case: string, statut: string, raison?: string, preuves?: Record<string, any> }[]} */ const cases = [];
  const l = e.decl && e.decl.lecture;
  if (!l) return { cases, raison: 'déclaration déposée pas encore rangée (jeu « declaration ») : rien à juger' };
  const imprimees = Object.keys(l.cases).filter((k) => e.connues.includes(k)).sort();
  const illisibles = new Set((l.illisibles || []).map((/** @type {any} */ x) => x.cle));
  const ap = (/** @type {string} */ k, /** @type {string} */ raison) => cases.push({ case: k, statut: 'à prouver', raison });
  const avisL = e.avis && e.avis.lecture, avantL = e.avisAvant && e.avisAvant.lecture;
  // valeur d'un avis lue une seule fois et sans ligne illisible du même nom
  const surAvis = (/** @type {any} */ r, /** @type {string} */ k) => (r && Number.isInteger(r[k]) && r.fois[k] === 1 && !r.illisibles.some((/** @type {any} */ x) => x.cle === k) ? r[k] : null);
  const banque = (/** @type {RegExp} */ re, /** @type {(m: number) => boolean} */ sens, /** @type {number} */ annee) => (e.banque ? e.banque.filter((x) => x.date >= `${annee}-01-01` && x.date <= `${annee}-12-31` && sens(x.montant) && re.test(net(x.libelle))) : null);
  const motif = (/** @type {string} */ m) => new RegExp(net(m), 'i');
  const pas = motif(e.regles.pas.motif), anPas = net(e.regles.pas.annee.replaceAll('{an}', String(an)));
  for (const k of imprimees) {
    const v = l.cases[k];
    if (illisibles.has(k) || l.fois[k] !== 1) { ap(k, 'case illisible ou imprimée plusieurs fois sur la déclaration'); continue; }
    if (IFU.includes(k)) {
      const c = e.ifu && Array.isArray(e.ifu.cases) ? e.ifu.cases.find((/** @type {any} */ x) => x.case === k) : null;
      if (!c) { ap(k, 'aucun statut de cette case dans le jeu « ifu »'); continue; }
      cases.push({ case: k, statut: c.statut, ...(c.raison ? { raison: `IFU : ${c.raison}` } : {}) });
      continue;
    }
    if (k === '8HW' || k === '8HX') {
      const hw = l.cases['8HW'], hx = l.cases['8HX'];
      if (!Number.isInteger(hw) || !Number.isInteger(hx) || illisibles.has('8HW') || illisibles.has('8HX') || l.fois['8HW'] !== 1 || l.fois['8HX'] !== 1) { ap(k, '8HW et 8HX se prouvent ensemble : l\'une manque ou est illisible'); continue; }
      const lignes = banque(pas, (m) => m < 0, an);
      if (!lignes) { ap(k, 'journal de banque de l\'exercice non lu'); continue; }
      const pris = lignes.filter((x) => net(x.libelle).includes(anPas));
      if (!pris.length) { ap(k, 'aucun prélèvement à la source de l\'exercice lu en banque'); continue; }
      const somme = -pris.reduce((s, x) => s + x.montant, 0);
      // 8HX = acomptes de prélèvements sociaux = colonnes CSG-CRDS + PSOL de l'avis (constat du run 50812891522 : PSOL seul ≠ 8HX)
      const air = surAvis(avisL, 'acomptes_ir'), acs = surAvis(avisL, 'acomptes_csg_crds'), aps = surAvis(avisL, 'acomptes_psol');
      if (air === null || acs === null || aps === null) { ap(k, 'acomptes illisibles ou absents de l\'avis de l\'exercice'); continue; }
      const sienAvis = k === '8HW' ? Math.abs(air) : Math.abs(acs) + Math.abs(aps);
      const preuves = { banque: pris.map((x) => x.id), banque_total: somme, avis: sienAvis };
      if (somme !== hw + hx) { cases.push({ case: k, statut: 'écart', raison: 'prélèvements à la source lus en banque ≠ 8HW + 8HX', preuves }); continue; }
      if (sienAvis !== v) { cases.push({ case: k, statut: 'écart', raison: 'acompte imprimé sur l\'avis ≠ case déclarée', preuves }); continue; }
      cases.push({ case: k, statut: 'juste', preuves });
      continue;
    }
    if (k === 'avance') {
      const lignes = banque(motif(e.regles.avance.motif), (m) => m > 0, an + 1);
      if (!lignes) { ap(k, 'journal de banque de l\'année qui suit l\'exercice non lu'); continue; }
      const somme = lignes.reduce((s, x) => s + x.montant, 0);
      const av = surAvis(avisL, 'avance');
      if (av === null) { ap(k, 'avance illisible ou absente de l\'avis de l\'exercice'); continue; }
      const preuves = { banque: lignes.map((x) => x.id), banque_total: somme, avis: av };
      // relecture 41c (GRAVE) : banque, case et avis toujours comparés, même sans crédit lu (somme 0)
      cases.push(somme === v && av === v ? { case: k, statut: 'juste', preuves } : { case: k, statut: 'écart', raison: 'crédits d\'avance en banque, avis et case déclarée différents', preuves });
      continue;
    }
    if (k === '4BA') {
      const j = e.f2044;
      if (!j || !j.lecture) { ap(k, '2044 déposée de l\'exercice pas encore rangée (jeu « f2044 »)'); continue; }
      if (!j.complet) { ap(k, '2044 déposée : ligne illisible ou somme imprimée fausse (voir le jeu « f2044 »)'); continue; }
      const r = j.lecture.r420;
      if (!Number.isInteger(r) || r < 0) { ap(k, '2044 en déficit : report en 4BB/4BC pas encore codé'); continue; }
      cases.push(r === v ? { case: k, statut: 'juste', preuves: { f2044_420: r } } : { case: k, statut: 'écart', raison: 'ligne 420 de la 2044 ≠ 4BA', preuves: { f2044_420: r } });
      continue;
    }
    if (k === '8UU') {
      // relecture 41c3 (GRAVE) : détention lue par exercice (jamais déduite des dates de suivi compta) ; un oubli PROUVÉ (compte
      // détenu absent du 3916) est un écart même si la liste n'est pas complète ; « juste » seulement si la liste de l'exercice est
      // établie complète ET que chaque compte imprimé y correspond
      if (!e.etranger) { ap(k, 'comptes détenus à l\'étranger absents des réglages (config)'); continue; }
      const declares = Array.isArray(l.comptes) ? l.comptes : [];
      const { detenus, enFrance, inconnus } = detention(e.etranger, an);
      const de = (/** @type {any} */ d, /** @type {{ motif: string }} */ c) => new RegExp(c.motif, 'i').test(String(d.organisme || ''));
      const oublis = detenus.filter((c) => !declares.some((/** @type {any} */ d) => de(d, c)));
      const preuves = { declares: declares.length, detenus: detenus.map((c) => c.id), enFrance: enFrance.map((c) => c.id), paysNonLu: inconnus.map((c) => c.id) };
      if (v !== 'X') { cases.push({ case: k, statut: 'à prouver', raison: '8UU imprimée sans coche lisible', preuves }); continue; }
      if (!declares.length) { cases.push({ case: k, statut: 'écart', raison: '8UU cochée sans compte à l\'étranger imprimé (3916)', preuves }); continue; }
      if (oublis.length) { cases.push({ case: k, statut: 'écart', raison: `compte détenu à l'étranger absent du 3916 : ${oublis.map((c) => c.id).join(', ')}`, preuves }); continue; }
      if (inconnus.length) { cases.push({ case: k, statut: 'à prouver', raison: `pays du compte (IBAN) non lu pour l'exercice : ${inconnus.map((c) => c.id).join(', ')}`, preuves }); continue; }
      if (!e.etranger.etablies.includes(String(an))) { cases.push({ case: k, statut: 'à prouver', raison: 'liste des comptes détenus à l\'étranger pendant l\'exercice non établie complète (config)', preuves }); continue; }
      if (declares.some((/** @type {any} */ d) => ![...detenus, ...enFrance].some((c) => de(d, c)))) { cases.push({ case: k, statut: 'à prouver', raison: 'compte imprimé au 3916 absent de la liste des comptes détenus : liste incomplète', preuves }); continue; }
      cases.push({ case: k, statut: 'juste', preuves });
      continue;
    }
    if (k === '6DE') {
      if (!avantL) { ap(k, `avis de l'an passé (revenus ${an - 1}) pas encore rangé`); continue; }
      const lu = avantL.csg_deductible_suivante && avantL.csg_deductible_suivante[String(an)];
      const douteux = avantL.illisibles.some((/** @type {any} */ x) => x.cle === 'csg_deductible_suivante') || avantL.fois[`csg_deductible_suivante ${an}`] !== 1;
      if (!Number.isInteger(lu) || douteux) { ap(k, `CSG déductible pour les revenus ${an} absente ou illisible sur l'avis de l'an passé`); continue; }
      cases.push(lu === v ? { case: k, statut: 'juste', preuves: { avis_avant: lu } } : { case: k, statut: 'écart', raison: 'CSG déductible de l\'avis de l\'an passé ≠ 6DE', preuves: { avis_avant: lu } });
      continue;
    }
    ap(k, 'preuve de cette case pas encore codée (action 41c, lots suivants)');
  }
  // relecture 41c3 (MOYEN) : 8UU absente alors qu'un compte à l'étranger est détenu = oubli (8UU et 3916)
  if (!imprimees.includes('8UU') && e.connues.includes('8UU') && e.etranger) {
    const { detenus, inconnus } = detention(e.etranger, an);
    if (detenus.length) cases.push({ case: '8UU', statut: 'écart', raison: `8UU non cochée alors qu'un compte est détenu à l'étranger : ${detenus.map((c) => c.id).join(', ')}`, preuves: { declares: 0, detenus: detenus.map((c) => c.id) } });
    else if (inconnus.length) cases.push({ case: '8UU', statut: 'à prouver', raison: `8UU non cochée ; pays du compte (IBAN) non lu pour l'exercice : ${inconnus.map((c) => c.id).join(', ')}`, preuves: { declares: 0, paysNonLu: inconnus.map((c) => c.id) } });
  }
  return { cases, raison: null };
}

/**
 * Jeu « cases41 » de l'exercice. Fini quand : chaque case de l'action 41 imprimée a un statut ; complet = toutes « juste ».
 * @param {number} an @param {Parameters<typeof statutsCases41>[1]} e @param {Date} maintenant
 */
export function jeuCases41(an, e, maintenant) {
  const { cases, raison } = statutsCases41(an, e);
  const n = (/** @type {string} */ s) => cases.filter((x) => x.statut === s).length;
  const contenu = {
    regle: 'action 41 : chaque case imprimée sur la déclaration déposée a un statut ; IFU = jeu « ifu » ; 8HW/8HX = prélèvements à la source de l\'exercice en banque et acomptes de l\'avis ; avance = crédits en banque et avis ; 4BA = ligne 420 de la 2044 ; 8UU = comptes détenus à l\'étranger imprimés au 3916 ; 6DE = avis de l\'an passé ; sinon à prouver avec la raison',
    version_code: VERSION_CASES41,
    sources: { declaration: !!(e.decl && e.decl.lecture), ifu: !!e.ifu, f2044: !!e.f2044, avis: !!e.avis, avis_avant: !!e.avisAvant, banque: e.banque ? e.banque.length : null },
    cases, a_prouver: raison ? [{ raison }] : cases.filter((x) => x.statut === 'à prouver').map((x) => ({ case: x.case, raison: x.raison })),
    compteurs: { cases: cases.length, justes: n('juste'), ecarts: n('écart'), a_prouver: raison ? 1 : n('à prouver') },
    complet: !raison && cases.length > 0 && cases.every((x) => x.statut === 'juste')
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu('cases41', an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin('cases41', an, maintenant), { jeu: jeu[0], version_code: VERSION_CASES41, cases: cases.length, a_prouver: contenu.compteurs.a_prouver }]);
  return { jeu, fin };
}
