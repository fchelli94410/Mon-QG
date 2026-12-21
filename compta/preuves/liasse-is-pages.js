// Lot C2-2a1 (21/12/2026, sous-plan C2-2a1 relu « pro », hors dépôt) : juge de la liasse IS des
// sociétés (2033-A, 2033-B, 2033-C cadres I-II, 2033-D cadre I-A) ; lot C2-2a2-x1 (sous-plan relu « pro ») : 2033-C cadre III, lu sur le texte « pdftotext -layout » de la plaquette déposée.
// Le juge ne prouve rien : il sert seulement à comparer. Fonctions pures, sans IA ni réseau. Les lecteurs LMNP de liasse-pages.js et
// liasse.js sont réutilisés SANS modification ; l'actif de la 2033-A est relu par colonnes ici (lireLignesCodes y range le net dans la
// colonne des amortissements quand ceux-ci sont vides).
// Règle R4 (plan-c2.md) : une case vide vaut 0 seulement si son code est trouvé sur la page ET si les contrôles de la page tiennent ;
// un contrôle faux rend « illisible » toutes les cases vides de la page et les cases imprimées du contrôle faux.
// Tolérance d'arrondi d'un total ou d'une colonne calculée : ⌈termes non nuls / 2⌉ euros (chaque terme est arrondi séparément).
import { MONTANT, valeur, lireColonnes, lireRenvois, lireLignesCodes, RANGEES_ACTIF, CODES_PASSIF, CODES_RENVOIS, RANGEES_2033C, RANGEES_2033D } from './liasse-pages.js';
import { lireCases2033B } from './liasse.js';
import { LIASSE_CASES } from '../faits/liasse-cases.js';

export const VERSION_JUGE_IS = 'juge-is-a2x1';
/** formulaires de ce lot et leurs cadres dans config/liasse-cases.json */
export const CADRES_A1 = /** @type {Record<string, string[]>} */ ({ '2033-A': ['Actif', 'Passif', 'Renvois'], '2033-B': ['A - Résultat comptable', 'B - Résultat fiscal'],
  '2033-C': ['I - Immobilisations', 'II - Amortissements', 'III - Plus-values, moins-values'], '2033-D': ['I-A - Provisions'] });
/** cases de la 2033-B absentes de CODES_2033B (cases « dont » et exonérations) : lues par code isolé ; vides jamais à 0 tant que la
 * formule de leur total (342, « dont » de 350) n'est pas confirmée sur la notice 2033-NOT-SD */
export const B_EN_PLUS = ['986', '989', '138', '991', '992', '993', '987', '127', '181', '655', '641', '643', '645', '647', '648', '649', '990'];
const RANGEE_601 = ['601', '603', '605', '607'];

/** champs d'une ligne séparés par deux espaces au moins, avec début (d) et fin (f) */
const champsDe = (/** @type {string} */ l) => [...l.matchAll(/\S+(?: \S+)*/g)].map((m) => ({ t: m[0], d: /** @type {number} */ (m.index), f: /** @type {number} */ (m.index) + m[0].length }));
/** le champ est le code (seul, ou précédé d'un libellé qui ne finit pas par un chiffre) */
const estCode = (/** @type {string} */ t, /** @type {string} */ code) => t === code || (t.endsWith(` ${code}`) && /[^\d\s]\s*$/.test(t.slice(0, -code.length - 1)));
/** montant collé devant le code (« 1 234 042 », « 1 234 ) 042 ») : préfixe ENTIER montant, sinon null ; un appel de renvoi « (2) »
 * n'est jamais un montant */
const colle = (/** @type {string} */ t, /** @type {string} */ code) => {
  if (!t.endsWith(` ${code}`)) return null;
  const p = t.slice(0, -code.length - 1).trim().replace(/\s+\)$/, ')');
  return !/^\(\d\)$/.test(p) && MONTANT.test(p) ? valeur(p) : null;
};
/** libellé qui finit par un chiffre mais contient une lettre, suivi du code (« … col. 2 312 ») */
const libelleCode = (/** @type {string} */ t, /** @type {string} */ k) => t.endsWith(` ${k}`) && /[A-Za-zÀ-ÿ]/.test(t.slice(0, -k.length - 1)) && !MONTANT.test(t.slice(0, -k.length - 1));
export const tolerance = (/** @type {number[]} */ termes) => Math.ceil(termes.filter((x) => x).length / 2);
const somme = (/** @type {Record<string, number>} */ o, /** @type {string[]} */ ks) => ks.reduce((t, k) => t + (o[k] || 0), 0);

/** page d'un formulaire : texte entre deux sauts de page (\f) qui porte l'en-tête DGFiP ; deux pages = null (deux lectures possibles) */
export function pageDe(/** @type {string} */ texte, /** @type {RegExp} */ entete) {
  const p = String(texte || '').split('\f').filter((x) => entete.test(x));
  return p.length === 1 ? p[0] : null;
}
export const ENTETES = /** @type {Record<string, RegExp>} */ ({ '2033-A': /2033-A-SD/, '2033-B': /2033-B-SD/, '2033-C': /N° 2033-C\s*\d{4}/, '2033-D': /N° 2033-D\s*\d{4}/ });

/**
 * 2033-A actif par colonnes : en-têtes « Brut », « Amortissements… », « Net » (N puis N-1) lus sur la page. Pour chaque rangée
 * (code brut, code amort) : montants classés par position ; net N et N-1 rangés à part (contrôle seulement).
 * @param {string} texte
 * @returns {{ cases: Record<string, number>, net: Record<string, number>, illisibles: string[], orphelins?: number, erreur?: string }}
 */
export function lireActif(texte) {
  const brut = String(texte || '').split('\n');
  const h = brut.findIndex((l) => /\bBrut\b/.test(l) && /Amortissements/.test(l) && (l.match(/\bNet\b/g) || []).length >= 2);
  const codes = RANGEES_ACTIF.flat();
  if (h < 0) return { cases: {}, net: {}, illisibles: codes, erreur: 'en-têtes Brut / Amortissements / Net de l’actif introuvables' };
  const xNet = [...brut[h].matchAll(/\bNet\b/g)].map((m) => /** @type {number} */ (m.index));
  const xN = xNet[0], xN1 = xNet[1];
  const lignes = brut.map(champsDe);
  /** @type {Record<string, number>} */ const cases = {};
  /** @type {Record<string, number>} */ const net = {};
  /** @type {Set<string>} */ const ill = new Set();
  // où est imprimé un code : champ code (n, i) ou montant collé devant le code
  const ou = (/** @type {string} */ code) => lignes.flatMap((ch, n) => ch.map((c, i) => (estCode(c.t, code) || colle(c.t, code) !== null ? { n, i } : null)).filter((x) => x).map((x) => /** @type {{ n: number, i: number }} */ (x)));
  for (const [b, a] of RANGEES_ACTIF) {
    const ob = ou(b), oa = ou(a);
    if (ob.length !== 1 || oa.length !== 1 || ob[0].n < h || oa[0].n < h) { ill.add(b); ill.add(a); continue; }
    const nb = ob[0].n, na = oa[0].n;
    if (nb !== na) {
      // codes empilés : vides seulement si aucune des deux lignes ne porte de nombre après son code
      const nu = (/** @type {{ n: number, i: number }} */ o) => !lignes[o.n].slice(o.i + 1).some((c) => /\d/.test(c.t)) && colle(lignes[o.n][o.i].t, lignes[o.n][o.i].t.slice(-3)) === null;
      if (nu(ob[0]) && nu(oa[0])) { cases[b] = 0; cases[a] = 0; } else { ill.add(b); ill.add(a); }
      continue;
    }
    const ch = lignes[nb], ia = oa[0].i;
    /** @type {number[]} */ const vb = [], va = [], vn = [], vn1 = [];
    let faux = false;
    const cA = colle(ch[ia].t, a);
    if (cA !== null) vb.push(cA);
    for (let j = ob[0].i + 1; j < ch.length; j++) {
      if (j === ia) continue;
      const c = ch[j];
      if (!/\d/.test(c.t)) continue;
      if (!MONTANT.test(c.t)) { faux = true; break; }
      if (j < ia) vb.push(valeur(c.t));
      else if (c.d < xN) va.push(valeur(c.t));
      else if (xN1 === undefined || c.d < xN1) vn.push(valeur(c.t));
      else vn1.push(valeur(c.t));
    }
    if (faux || vb.length > 1 || va.length > 1 || vn.length > 1 || vn1.length > 1) { ill.add(b); ill.add(a); continue; }
    cases[b] = vb[0] || 0; cases[a] = va[0] || 0;
    if (vn.length) net[b] = vn[0];
  }
  // montant à gauche de la colonne Net sur une ligne du bloc actif sans code d'actif : non attribuable, page fausse
  // (bloc : de la première ligne portant un code d'actif à l'en-tête du passif ; la ligne des numéros de colonnes est avant)
  const aCode = (/** @type {any[]} */ ch) => ch.some((c) => codes.some((k) => estCode(c.t, k) || colle(c.t, k) !== null));
  const debut = lignes.findIndex((ch, n) => n > h && aCode(ch));
  const fin = brut.findIndex((l, n) => n > h && /Exercice N/.test(l));
  const orphelins = debut < 0 ? 0 : lignes.slice(debut, fin < 0 ? lignes.length : fin).filter((ch) => !aCode(ch) && ch.some((c) => MONTANT.test(c.t) && !/^\(\d\)$/.test(c.t) && c.d < xN)).length; // « (2) » = appel de renvoi
  for (const k of ill) delete cases[k];
  return { cases, net, illisibles: [...ill].sort(), orphelins };
}

/**
 * Cases imprimées « code isolé, montant à sa droite sur la même ligne » : seuls les champs-montants comptent, lecture arrêtée au
 * code suivant de la liste ; code absent ou imprimé deux fois = illisible ; deux montants = illisible ; aucun montant = vide.
 * @param {string} texte @param {string[]} codes @param {string[]} [arrets] codes qui arrêtent la lecture (en plus de `codes`)
 */
export function lireCodesIsoles(texte, codes, arrets = []) {
  const lignes = String(texte || '').split('\n').map(champsDe);
  const stop = [...new Set([...codes, ...arrets])];
  /** @type {Record<string, number>} */ const cases = {};
  /** @type {string[]} */ const illisibles = [];
  for (const k of codes) {
    // code imprimé seul ou collé derrière un montant (« 1 234 314 » : 1 234 appartient au code d'avant, 314 est ce code)
    // (ou libellé qui finit par un chiffre mais contient une lettre : « … col. 2 312 »)
    const ou = lignes.flatMap((ch) => ch.map((c, i) => (estCode(c.t, k) || libelleCode(c.t, k) || colle(c.t, k) !== null ? ch.slice(i + 1) : null)).filter((x) => x));
    if (ou.length !== 1) { illisibles.push(k); continue; }
    /** @type {number[]} */ const vus = [];
    for (const c of /** @type {any[]} */ (ou[0])) {
      if (stop.some((x) => estCode(c.t, x) || colle(c.t, x) !== null)) { const v = stop.map((x) => colle(c.t, x)).find((x) => x !== null); if (v !== undefined && v !== null) vus.push(v); break; }
      if (MONTANT.test(c.t)) vus.push(valeur(c.t));
    }
    if (vus.length > 1) illisibles.push(k); else cases[k] = vus.length ? vus[0] : 0;
  }
  return { cases, illisibles };
}

/**
 * Montants imprimés après un code sur sa ligne, jusqu'au code suivant de `arrets` : null si le code n'est pas trouvé une seule fois.
 * @param {string} texte @param {string} code @param {string[]} arrets
 */
export function montantsApres(texte, code, arrets) {
  const lignes = String(texte || '').split('\n').map(champsDe);
  const ou = lignes.flatMap((ch) => ch.map((c, i) => (estCode(c.t, code) || libelleCode(c.t, code) ? ch.slice(i + 1) : null)).filter((x) => x));
  if (ou.length !== 1) return null;
  /** @type {number[]} */ const vus = [];
  for (const c of /** @type {any[]} */ (ou[0])) {
    const v = arrets.map((x) => colle(c.t, x)).find((x) => x !== null);
    if (v !== undefined && v !== null) { vus.push(v); break; }
    if (arrets.some((x) => estCode(c.t, x))) break;
    if (MONTANT.test(c.t)) vus.push(valeur(c.t));
  }
  return vus;
}

/** un contrôle : total lu = somme lue, à la tolérance d'arrondi ; cases manquantes = contrôle impossible (faux) */
function controle(/** @type {Record<string, number>} */ cases, /** @type {string} */ nom, /** @type {string} */ total, /** @type {[string, number][]} */ termes) {
  const lus = [total, ...termes.map(([k]) => k)].every((k) => k in cases);
  const calc = termes.reduce((t, [k, s]) => t + s * (cases[k] || 0), 0);
  const ok = lus && Math.abs((cases[total] || 0) - calc) <= tolerance(termes.map(([k]) => cases[k] || 0));
  return { nom, ok, cases: [total, ...termes.map(([k]) => k)] };
}
const plus = (/** @type {string[]} */ ks) => ks.map((k) => /** @type {[string, number]} */ ([k, 1]));

/**
 * Applique R4 à une page : vides → 0 si tous les contrôles tiennent, sinon « illisible » ; imprimées d'un contrôle faux → illisible.
 * @param {string} formulaire @param {string[]} attendus @param {Record<string, number>} lus @param {string[]} illisibles
 * @param {{ nom: string, ok: boolean, cases: string[] }[]} controles @param {string[]} [videsInterdits] vides jamais à 0 (raison donnée)
 * @param {string} [raisonInterdits]
 */
function etats(formulaire, attendus, lus, illisibles, controles, videsInterdits = [], raisonInterdits = '') {
  const faux = controles.filter((c) => !c.ok);
  const dansFaux = new Set(faux.flatMap((c) => c.cases));
  /** @type {Record<string, { valeur: number|null, etat: string, raison: string|null }>} */ const out = {};
  for (const k of attendus) {
    if (illisibles.includes(k) || !(k in lus)) { out[k] = { valeur: null, etat: 'illisible', raison: 'code absent, imprimé deux fois ou montants ambigus sur la page' }; continue; }
    const v = lus[k];
    if (v !== 0 && dansFaux.has(k)) { out[k] = { valeur: null, etat: 'illisible', raison: `contrôle faux : ${faux.filter((c) => c.cases.includes(k)).map((c) => c.nom).join(', ')}` }; continue; }
    if (v !== 0) { out[k] = { valeur: v, etat: 'imprime', raison: null }; continue; }
    if (videsInterdits.includes(k)) { out[k] = { valeur: null, etat: 'illisible', raison: raisonInterdits }; continue; }
    if (faux.length) { out[k] = { valeur: null, etat: 'illisible', raison: `case vide sur une page dont un contrôle est faux (${faux.map((c) => c.nom).join(', ')})` }; continue; }
    out[k] = { valeur: 0, etat: 'vide-ancre', raison: null };
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [`${formulaire}|${k}`, v]));
}

/** codes de la liste commune pour un formulaire et ses cadres de ce lot */
const attendusDe = (/** @type {string} */ f) => LIASSE_CASES.cases.filter((c) => c.formulaire === f && CADRES_A1[f].includes(c.cadre)).map((c) => c.case);

/** @param {string|null} page */
export function juge2033A(page) {
  const att = attendusDe('2033-A');
  if (!page) return { cases: etats('2033-A', att, {}, att, []), controles: [], erreur: 'page 2033-A introuvable ou en double' };
  const ac = lireActif(page), pa = lireColonnes(page, CODES_PASSIF), re = lireRenvois(page, CODES_RENVOIS), d131 = lireCodesIsoles(page, ['131'], CODES_PASSIF);
  const lus = { ...ac.cases, ...pa.cases, ...re.cases, ...d131.cases };
  const ill = [...ac.illisibles, ...pa.illisibles, ...re.illisibles, ...d131.illisibles];
  const ctl = [
    controle(lus, '044', '044', plus(['010', '014', '028', '040'])), controle(lus, '048', '048', plus(['012', '016', '030', '042'])),
    controle(lus, '096', '096', plus(['050', '060', '064', '068', '072', '092', '080', '084'])), controle(lus, '098', '098', plus(['052', '062', '066', '070', '074', '094', '082', '086'])),
    controle(lus, '110', '110', plus(['044', '096'])), controle(lus, '112', '112', plus(['048', '098'])),
    controle(lus, '142', '142', plus(['120', '124', '126', '130', '132', '134', '136', '137', '140'])), controle(lus, '176', '176', plus(['156', '164', '166', '172', '173', '175', '174'])),
    controle(lus, '180', '180', plus(['142', '154', '176'])), controle(lus, 'actif net = passif', '180', [['110', 1], ['112', -1]]),
    // net N lu sur la ligne du code brut = brut − amortissements (le net imprimé sans code sur une autre ligne n'est pas attribué)
    { nom: 'aucun montant d’actif hors ligne de code', ok: !ac.orphelins, cases: [] },
    ...Object.entries(ac.net).map(([b, n]) => { const a = /** @type {string[]} */ (RANGEES_ACTIF.find((r) => r[0] === b))[1]; const ok = b in lus && a in lus && Math.abs(n - (lus[b] - lus[a])) <= tolerance([lus[b], lus[a]]); return { nom: `net ${b}`, ok, cases: [b, a] }; })
  ];
  return { cases: etats('2033-A', att, lus, ill, ctl), controles: ctl, erreur: ac.erreur || pa.erreur };
}

/** @param {string|null} page */
export function juge2033B(page) {
  const att = attendusDe('2033-B');
  if (!page) return { cases: etats('2033-B', att, {}, att, []), controles: [], erreur: 'page 2033-B introuvable ou en double' };
  const b = lireCases2033B(page), en = lireCodesIsoles(page, B_EN_PLUS, ['342', '350', '346', '344', '345']);
  // 312 et 314 : « 312  1 234 314 » (montant de 312 collé au code 314) n'est pas lu par lireCases2033B : relu par code isolé
  const rb = lireCodesIsoles(page, ['312', '314'], ['316']);
  const lus = { ...b.cases, ...en.cases };
  /** @type {string[]} */ let ill = [...b.illisibles, ...en.illisibles];
  for (const k of ['312', '314']) {
    if (k in lus) continue;
    if (k in rb.cases) { lus[k] = rb.cases[k]; ill = ill.filter((x) => x !== k); } else ill.push(k);
  }
  // contrôles de lireCases2033B : une case de total illisible rend la page fausse pour les vides (R4)
  const TOTAUX = ['232', '264', '270', '310', '352', '354'];
  const ctl = TOTAUX.map((k) => ({ nom: `total ${k}`, ok: !b.illisibles.includes(k) && k in b.cases, cases: [k] }));
  // une case lue 0 dont la ligne porte un montant non attribué (case « dont » à mi-ligne, à gauche de la colonne N) : illisible
  const tousB = LIASSE_CASES.cases.filter((c) => c.formulaire === '2033-B').map((c) => c.case);
  for (const k of tousB) {
    if (lus[k] !== 0) continue;
    const m = montantsApres(page, k, tousB.filter((x) => x !== k));
    if (m && m.some((x) => x !== 0)) ill.push(k);
  }
  const r310 = lus['310'];
  ctl.push({ nom: '312 = bénéfice de 310', ok: '312' in lus && r310 !== undefined && lus['312'] === Math.max(0, r310), cases: ['312', '310'] },
    { nom: '314 = perte de 310', ok: '314' in lus && r310 !== undefined && lus['314'] === Math.max(0, -r310), cases: ['314', '310'] });
  if (b.erreur) ctl.push({ nom: b.erreur, ok: false, cases: [] });
  return { cases: etats('2033-B', att, lus, ill, ctl, [...B_EN_PLUS, '342'], 'case vide : formule du total 342 et des « dont » de 350 non confirmée sur la notice 2033-NOT-SD'), controles: ctl, erreur: b.erreur };
}

/** contrôles en ligne (fin = début + augmentations − diminutions) et en colonne (total = Σ lignes) d'un tableau de rangées de 4 */
function controlesTableau(/** @type {Record<string, number>} */ lus, /** @type {string[][]} */ lignesT, /** @type {string[]} */ total) {
  const ctl = lignesT.map((r) => controle(lus, `ligne ${r[0]}`, r[3], [[r[0], 1], [r[1], 1], [r[2], -1]]));
  for (let c = 0; c < 4; c++) ctl.push(controle(lus, `colonne ${total[c]}`, total[c], plus(lignesT.map((r) => r[c]))));
  return ctl;
}

/** 2033-C cadre III : trois lignes imprimées (TO TAL 578, plus-values taxables / régularisations, TOTAL) */
export const RANGEES_2033C_III = [['578', '580', '582', '584', '586', '581', '587', '589'], ['579', '590', '583', '594', '595'], ['596', '585', '597', '599']];
const LIBELLES_ENTETE_III = ['Court terme *', 'Court terme', 'Long terme'];

/**
 * 2033-C cadre III (sous-plan C2-2a2-x1) : ancre « Valeur d'actif » unique avant la ligne de 578 ; lignes d'en-tête (chiffres seuls,
 * champs en « % », libellés fixes) ; lignes de détail numérotées 1 à 10 sans autre chiffre ; aucun montant hors d'une ligne de code
 * entre la ligne de 578 et celle de 596. Sinon les cases vides du cadre sont illisibles (jamais 0).
 * @param {string} page
 */
export function lireCadreIII(page) {
  const codes = RANGEES_2033C_III.flat();
  const lignes = String(page || '').split('\n').map(champsDe);
  const aCode = (/** @type {any[]} */ ch, /** @type {string} */ k) => ch.some((c) => estCode(c.t, k) || colle(c.t, k) !== null);
  const ancres = lignes.map((ch, n) => (ch.some((c) => /Valeur d['’]actif/.test(c.t)) ? n : -1)).filter((n) => n >= 0);
  const l578 = lignes.findIndex((ch) => aCode(ch, '578')), l596 = lignes.findIndex((ch) => aCode(ch, '596'));
  if (ancres.length !== 1 || l578 <= ancres[0] || l596 < l578) return { cases: {}, illisibles: codes, raison: 'ancre « Valeur d’actif » absente, en double ou après la ligne 578' };
  const r = lireLignesCodes(page, RANGEES_2033C_III);
  /** @type {string[]} */ const fautes = [];
  // en-tête puis détail 1 à 10 entre l'ancre et la ligne de 578
  const bloc = lignes.slice(ancres[0] + 1, l578).filter((ch) => ch.length);
  const i1 = bloc.findIndex((ch) => ch[0].d < 20 && ch[0].t === '1');
  if (i1 < 0) fautes.push('ligne de détail 1 absente');
  for (const ch of bloc.slice(0, i1 < 0 ? bloc.length : i1)) {
    if (!ch.every((c) => /^\d$/.test(c.t) || /%$/.test(c.t) || LIBELLES_ENTETE_III.includes(c.t))) fautes.push('en-tête inconnu');
  }
  /** @type {string[]} */ const nums = [];
  for (const ch of i1 < 0 ? [] : bloc.slice(i1)) {
    if (ch[0].d < 20 && /^(?:[1-9]|10)$/.test(ch[0].t)) nums.push(ch[0].t); else if (/\d/.test(ch[0].t)) fautes.push('chiffre sur une ligne de détail');
    if (ch.slice(1).some((c) => /\d/.test(c.t))) fautes.push('chiffre sur une ligne de détail');
  }
  if (i1 >= 0 && nums.join(',') !== '1,2,3,4,5,6,7,8,9,10') fautes.push('lignes de détail 1 à 10 absentes ou dans le désordre');
  // montant hors d'une ligne de code : à gauche du premier code, ou sur une ligne sans code
  for (const ch of lignes.slice(l578, l596 + 1)) {
    const premier = ch.findIndex((c) => codes.some((k) => estCode(c.t, k) || colle(c.t, k) !== null));
    if (ch.some((c, i) => MONTANT.test(c.t) && !/^\(\d\)$/.test(c.t) && (premier < 0 || i < premier))) fautes.push('montant hors d’une ligne de code');
  }
  const ill = new Set(r.illisibles);
  if (fautes.length) for (const k of codes) if (!(k in r.cases) || r.cases[k] === 0) ill.add(k);
  return { cases: r.cases, illisibles: [...ill], raison: fautes.length ? [...new Set(fautes)].join(', ') : null };
}

/** @param {string|null} page */
export function juge2033C(page) {
  const att = attendusDe('2033-C');
  if (!page) return { cases: etats('2033-C', att, {}, att, []), controles: [], erreur: 'page 2033-C introuvable ou en double' };
  const r = lireLignesCodes(page, RANGEES_2033C), iii = lireCadreIII(page);
  const lus = { ...r.cases, ...iii.cases };
  const immo = RANGEES_2033C.filter((x) => Number(x[0]) >= 400 && Number(x[0]) < 490), amort = RANGEES_2033C.filter((x) => Number(x[0]) >= 495 && Number(x[0]) < 570);
  const ctl = [...controlesTableau(lus, immo, ['490', '492', '494', '496']), ...controlesTableau(lus, amort, ['570', '572', '574', '576']),
    controle(lus, 'ligne 490', '496', [['490', 1], ['492', 1], ['494', -1]]), controle(lus, 'ligne 570', '576', [['570', 1], ['572', 1], ['574', -1]]),
    // seule formule du cadre III tirée des libellés imprimés : valeur résiduelle = valeur d'actif − amortissements
    controle(lus, '582 = 578 − 580', '582', [['578', 1], ['580', -1]])];
  return { cases: etats('2033-C', att, lus, [...r.illisibles, ...iii.illisibles], ctl), controles: ctl, erreur: iii.raison ? `cadre III : ${iii.raison}` : undefined };
}

/** @param {string|null} page */
export function juge2033D(page) {
  const att = attendusDe('2033-D');
  if (!page) return { cases: etats('2033-D', att, {}, att, []), controles: [], erreur: 'page 2033-D introuvable ou en double' };
  const r = lireLignesCodes(page, [...RANGEES_2033D, RANGEE_601]);
  const lignesT = RANGEES_2033D.filter((x) => x[0] !== '680');
  const ctl = [...controlesTableau(r.cases, lignesT, ['680', '682', '684', '686']), controle(r.cases, 'ligne 680', '686', [['680', 1], ['682', 1], ['684', -1]]),
    controle(r.cases, 'ligne 601', '607', [['601', 1], ['603', 1], ['605', -1]])];
  return { cases: etats('2033-D', att, r.cases, r.illisibles, ctl), controles: ctl };
}

/**
 * Juge des 266 cases des lots C2-2a1 et C2-2a2-x1 sur le texte de la plaquette (pages séparées par \f).
 * @param {string} texte
 */
export function jugeLiasseA1(texte) {
  const parts = /** @type {[string, (p: string|null) => any][]} */ ([['2033-A', juge2033A], ['2033-B', juge2033B], ['2033-C', juge2033C], ['2033-D', juge2033D]]);
  /** @type {Record<string, any>} */ const cases = {};
  /** @type {any[]} */ const controles = [];
  /** @type {string[]} */ const erreurs = [];
  for (const [f, fn] of parts) {
    const r = fn(pageDe(texte, ENTETES[f]));
    Object.assign(cases, r.cases);
    for (const c of r.controles) controles.push({ formulaire: f, ...c });
    if (r.erreur) erreurs.push(`${f} : ${r.erreur}`);
  }
  return { version: VERSION_JUGE_IS, cases, controles, erreurs };
}
