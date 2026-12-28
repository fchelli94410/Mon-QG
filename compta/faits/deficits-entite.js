// Lot deficits-is-1 (28/12/2026, étape 34, lot 2 ; fiche docs/lancements/LOT-deficits-is-1.json) : déficits reportables de la
// 2033-D cadre II (982, 982 bis, 982 ter, 983, 984, 860, 870) et cases 346, 356, 360 de la 2033-B. Module pur, sans lecture.
// Sources : notice 2033-NOT-SD 2026 (982 = 870 de l'exercice précédent ; 983 = 360 ; 984 = reste ; 860 = 372 ; 870 = 984 + 860) ;
// CGI art. 209, I, al. 3 (imputation plafonnée : franchise + 50 % de l'excédent, config/fiscalite.json › reportDeficitsIS) ;
// CGI art. 220 quinquies (report en arrière, sur option). Rien n'est déduit : sans source lue, la case reste sans montant, à prouver.
import { REPRIS } from '../preuves/reprise-n1.js';
import { plafondImputation } from '../../api/_societes_suivi.js';

const D = (/** @type {string} */ k) => `2033-D|${k}`, B = (/** @type {string} */ k) => `2033-B|${k}`;
/** Cases calculées ici (aucune cause d'écart cherchée dans les comptes). */
export const IDS_DEFICITS = Object.freeze([...['982', '982 bis', '982 ter', '983', '984', '860', '870'].map(D), ...['346', '356', '360'].map(B)]);
const entier = (/** @type {any} */ v) => Number.isInteger(v);
const LIMITES_360 = 'majoration du plafond pour abandons de créances en procédure collective ou conciliation (CGI art. 209, I, al. 3) non vérifiée (pièce : jugement ou K-bis) ; limite de la loi de finances pour 2025, art. 97, hors champ';
const SUITE_982 = 'suite des exercices supposée (clôture au 31/12, dates non lues) ; conditions du CGI art. 221, 5 (changement d\'activité) non vérifiées ; déficits nés sous l\'impôt sur le revenu jamais pris';
const PAPIER_982 = 'à lire : 2033-D déposée de l\'exercice précédent (ligne 870), ou statuts et K-bis s\'il s\'agit du premier exercice, ou 2058-B si l\'exercice précédent était au régime normal ; les autres lignes de la plaquette précédente (982, 984) ne sont jamais prises comme montant';
const PAPIER_TRANSFERT = 'déficits transférés de plein droit (CGI art. 209, II-2-a ; notice 2033-NOT-SD) : à lire, K-bis, BODACC ou procès-verbal d\'assemblée de l\'opération (aucun écrit lu)';
const OPTION_356 = 'option pour le report en arrière : à lire, ligne 356 de la 2033-B déposée de l\'exercice et 2039-SD jointe au relevé de solde 2572-SD, ou décision de la société ; jamais 0 supposé';
const PAPIER_N1_356 = 'à lire : 2033-B déposée de l\'exercice précédent (lignes 352 et 370)';

/** Case de la plaquette précédente lisible (imprimée ou vide sur une page lue, entier de centimes multiple de 100, ≥ 0) : euros, sinon null. */
function luN1(/** @type {any} */ n1, /** @type {string} */ id) {
  const p = n1 && n1.cases ? n1.cases[id] : null;
  const ok = !!p && (p.etat === 'imprime' || p.etat === 'vide-ancre') && entier(p.centimes) && p.centimes % 100 === 0 && p.centimes >= 0;
  return ok ? { euros: p.centimes / 100, vide: p.etat === 'vide-ancre' } : null;
}

/**
 * Statut d'une case calculée : sans montant ou avec un doute → « a-prouver » ; sinon comparée à la plaquette de l'exercice (« à
 * comparer », jamais une preuve) ; une case qui dépend d'une reprise n'est jamais « juste ».
 * @param {any} x @param {number | null} appli @param {string[]} doutes @param {string[]} infos @param {string[]} repris
 */
function juger(x, appli, doutes, infos, repris) {
  const base = { ...x, appli, cause: null };
  const txt = (/** @type {string[]} */ l) => [...new Set(l)].join(' ; ');
  if (appli === null || doutes.length) return { ...base, statut: 'a-prouver', raison: txt([...doutes, ...infos]) };
  if (!entier(x.imprime)) return repris.length ? { ...base, statut: REPRIS, raison: txt([`case de la plaquette de l'exercice non lue : non comparée`, `jamais prouvé : dépend de ${repris.join(', ')} repris`, ...infos]) } : { ...base, statut: 'illisible', raison: txt(['case de la plaquette non lue : non comparée', ...infos]) };
  if (appli !== x.imprime) return { ...base, statut: 'ecart', raison: txt([`appli ${appli} €, plaquette ${x.imprime} € : écart sans cause écrite`, ...infos]) };
  return repris.length ? { ...base, statut: REPRIS, raison: txt([`égal à la plaquette, jamais prouvé : dépend de ${repris.join(', ')} repris`, ...infos]) } : { ...base, statut: 'juste', raison: infos.length ? txt(infos) : null };
}

/** Dépendance d'une case : ajoute le doute ou la reprise ; rend le montant (null si absent). */
function dep(/** @type {any} */ y, /** @type {string} */ nom, /** @type {string[]} */ doutes, /** @type {string[]} */ repris) {
  if (!y || !entier(y.appli)) { doutes.push(`dépend de ${nom} sans montant`); return null; }
  if (y.statut === REPRIS) repris.push(nom); else if (y.statut !== 'juste') doutes.push(`dépend de ${nom} à prouver`);
  return y.appli;
}

/**
 * Cases 982, 982 bis, 982 ter, 983, 984 (2033-D) et 346, 356, 360 (2033-B), après 352 et 354, avant 370 et 372.
 * @param {{ an: number, cases: Record<string, any>, n1: any, journal: any, fisc: any, global: string[], reprisAnnees: readonly number[], transferts: { montant: number, nombre: number } | null }} p
 */
export function deficitsEntite({ an, cases, n1, journal, fisc, global, reprisAnnees, transferts }) {
  /** @type {Record<string, any>} */ const out = { ...cases };
  const plaquetteN1 = n1 && typeof n1 === 'object' ? n1 : null;
  const reprise = reprisAnnees.includes(an);
  const ouverture = `la plaquette du cabinet n'est reprise que pour l'ouverture ${reprisAnnees.join(', ')} ; 870 de l'exercice précédent calculée par l'appli : lot suivant`;
  const n1Doute = !plaquetteN1 ? `plaquette de l'exercice précédent non rangée (premier exercice ou liasse normale ?)` : (plaquetteN1.a_prouver || []).length ? `plaquette de l'exercice précédent à prouver : ${plaquetteN1.a_prouver.join(' ; ')}` : null;
  const set = (/** @type {string} */ id, /** @type {any} */ v) => { if (out[id]) out[id] = v; };

  // 982 : 870 de la 2033-D de l'exercice précédent, reprise (jamais juste)
  if (out[D('982')]) {
    const x = out[D('982')];
    const l = plaquetteN1 && !n1Doute ? luN1(plaquetteN1, D('870')) : null;
    if (!reprise) set(D('982'), juger(x, null, [ouverture], [], []));
    else if (!l) set(D('982'), juger(x, null, [n1Doute || 'ligne 870 de la 2033-D de l\'exercice précédent non lue, illisible ou absente', PAPIER_982], [], []));
    else set(D('982'), juger(x, l.euros, [...global], [`ligne 870 de la 2033-D de l'exercice précédent (plaquette du cabinet)${l.vide ? ' vide sur une page lue : 0' : ''}`, SUITE_982], ['870 de l\'exercice précédent']));
  }
  // 982 bis (montant) et 982 ter (nombre) : transferts sur agrément, jamais déduits
  for (const [k, champ] of /** @type {[string, 'montant' | 'nombre'][]} */ ([['982 bis', 'montant'], ['982 ter', 'nombre']])) {
    const x = out[D(k)];
    if (!x) continue;
    const v = transferts && entier(transferts[champ]) && transferts[champ] >= 0 ? transferts[champ] : null;
    const montre = entier(x.imprime) ? [`plaquette : ${x.imprime} (montré, jamais pris)`] : [];
    set(D(k), v === null ? juger(x, null, [PAPIER_TRANSFERT, ...montre], [], []) : juger(x, v, [...global], [], []));
  }

  // 360 = 983 : imputation de l'exercice, plafonnée
  const c352 = out[B('352')];
  /** @type {string[]} */ const d360 = [...global], i360 = [LIMITES_360], r360 = [];
  let v360 = /** @type {number | null} */ (null);
  const r352 = dep(c352, '352', d360, r360);
  if (r352 !== null && r352 < 0) d360.push('352 négatif : incohérent');
  else if (r352 === 0) v360 = 0;
  else if (r352 !== null) {
    const f = fisc && entier(fisc.franchise) && fisc.franchise > 0 && typeof fisc.tauxAuDela === 'number' && fisc.tauxAuDela > 0 && fisc.tauxAuDela <= 1 && Array.isArray(fisc.annees) && fisc.annees.includes(an) ? fisc : null;
    if (!f) d360.push(`config/fiscalite.json › reportDeficitsIS absent, illisible ou sans l'année ${an}`);
    else {
      const plafond = plafondImputation(r352, { reportDeficitsIS: f }); // une seule fonction source du plafond (api/_societes_suivi.js)
      if (r352 > f.franchise) i360.push(`plafond : ${f.franchise} € + ${f.tauxAuDela * 100} % de l'excédent, arrondi à l'euro inférieur`);
      const cap = Math.min(r352, plafond);
      const s = dep(out[D('982')], '982', d360, r360);
      const bis = out[D('982 bis')] && entier(out[D('982 bis')].appli) ? dep(out[D('982 bis')], '982 bis', d360, r360) : null;
      if (s !== null && bis !== null) v360 = Math.min(s + bis, cap);
      else if (s !== null && s >= cap) v360 = cap;
      else if (s !== null) d360.push(`dépend de 982 bis à prouver : 360 au moins égal à 982 (${s} €)`);
    }
  }
  if (out[B('360')]) set(B('360'), juger(out[B('360')], v360, d360, i360, r360));
  if (out[D('983')]) set(D('983'), juger(out[D('983')], v360, d360, ['983 = 360 de la 2033-B', ...i360], r360));

  // 984 = 982 + 982 bis − 983
  if (out[D('984')]) {
    /** @type {string[]} */ const d = [...global], r = [];
    const a = dep(out[D('982')], '982', d, r), b = dep(out[D('982 bis')], '982 bis', d, r), c = dep(out[D('983')], '983', d, r);
    let v = a === null || b === null || c === null ? null : a + b - c;
    if (v !== null && v < 0) { d.push('984 négatif : imputation supérieure aux déficits, incohérent'); v = null; }
    set(D('984'), juger(out[D('984')], v, d, ['984 = 982 + 982 bis − 983'], r));
  }

  // 356 (report en arrière, sur option) et 346 (créance)
  if (out[B('356')]) {
    /** @type {string[]} */ const d = [...global], r = [], i = [];
    let v = /** @type {number | null} */ (null);
    const c354 = out[B('354')];
    const bal = journal && journal.balance && typeof journal.balance === 'object' ? journal.balance : {};
    const gl = journal && journal.comparaison && Array.isArray(journal.comparaison.lignes) ? journal.comparaison.lignes : [];
    const credit699 = Object.entries(bal).some(([n, b]) => /^699/.test(n) && !!b && b.credit > 0) || gl.some((/** @type {any} */ l) => !!l && /^699/.test(String(l.gl || '')) && l.gl_credit > 0);
    const r354 = dep(c354, '354', d, r);
    if (r354 === null || d.length > global.length) { /* sans montant ou à prouver : 356 sans montant */ if (!d.some((t) => /354/.test(t))) d.push('dépend de 354'); }
    else if (credit699) d.push('crédit au compte 699 (créance de report en arrière possible) : 356 et 346 à prouver');
    else if (r354 === 0) { v = 0; i.push('aucun déficit de l\'exercice : aucun report en arrière'); }
    else if (!reprise) d.push(`${OPTION_356} ; ${ouverture.split(' ; ')[0]}`);
    else if (n1Doute) d.push(n1Doute, PAPIER_N1_356);
    else {
      const b352 = luN1(plaquetteN1, B('352')), b370 = luN1(plaquetteN1, B('370'));
      if (b352 && b352.euros === 0) { v = 0; r.push('352 de l\'exercice précédent'); i.push('bénéfice fiscal de l\'exercice précédent nul (ligne 352 de la plaquette précédente) : aucun report en arrière (CGI art. 220 quinquies)'); }
      else if (b370 && b370.euros === 0) { v = 0; r.push('370 de l\'exercice précédent'); i.push('bénéfice de l\'exercice précédent entièrement effacé par les déficits (ligne 370 de la plaquette précédente) : aucun report en arrière (CGI art. 220 quinquies)'); }
      else if (b352 && b370) d.push(OPTION_356);
      else d.push(PAPIER_N1_356);
    }
    const x = out[B('356')];
    if (entier(x.imprime) && x.imprime > 0) { d.push(`plaquette : ${x.imprime} € en 356 (montré, jamais pris)`, OPTION_356); v = null; }
    const j = juger(x, v, d, i, r);
    set(B('356'), j);
    if (out[B('346')]) set(B('346'), juger(out[B('346')], j.appli === 0 ? 0 : null, j.appli === 0 ? d : [...d, 'dépend de 356'], ['créance de report en arrière : « dont » de 350, jamais ajoutée'], r));
  }
  return out;
}

/** 860 = 372 ; 870 = 984 + 860 (après le résultat fiscal 370 / 372). @param {Record<string, any>} cases @param {string[]} global */
export function finCadreII(cases, global) {
  /** @type {Record<string, any>} */ const out = { ...cases };
  if (out[D('860')]) {
    /** @type {string[]} */ const d = [...global], r = [];
    const v = dep(out[B('372')], '372', d, r);
    out[D('860')] = juger(out[D('860')], v, d, ['860 = 372 de la 2033-B'], r);
  }
  if (out[D('870')]) {
    /** @type {string[]} */ const d = [...global], r = [];
    const a = dep(out[D('984')], '984', d, r), b = dep(out[D('860')], '860', d, r);
    out[D('870')] = juger(out[D('870')], a === null || b === null ? null : a + b, d, ['870 = 984 + 860'], r);
  }
  return out;
}
