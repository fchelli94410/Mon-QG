// Lot C2-2a1 (21/12/2026, sous-plan C2-2a1 relu « pro », hors dépôt) : juge de la liasse IS des
// sociétés (2033-A, 2033-B, 2033-C cadres I-II, 2033-D cadre I-A) ; lot C2-2a2-x1 (sous-plan relu « pro ») : 2033-C cadre III ; lot C2-2a2-x2 : 2033-D cadres I-B et I-C ; lot C2-2a2-y : 2033-D cadres II, III, IV ; lots C2-2a2-z1a/z1b : nombre sans séparateur jamais ignoré, 2033-E effectifs et valeur ajoutée, lu sur le texte « pdftotext -layout » de la plaquette déposée.
// Le juge ne prouve rien : il sert seulement à comparer. Fonctions pures, sans IA ni réseau. Les lecteurs LMNP de liasse-pages.js et
// liasse.js sont réutilisés SANS modification ; l'actif de la 2033-A est relu par colonnes ici (lireLignesCodes y range le net dans la
// colonne des amortissements quand ceux-ci sont vides).
// Règle R4 (plan-c2.md) : une case vide vaut 0 seulement si son code est trouvé sur la page ET si les contrôles de la page tiennent ;
// un contrôle faux rend « illisible » toutes les cases vides de la page et les cases imprimées du contrôle faux.
// Tolérance d'arrondi d'un total ou d'une colonne calculée : ⌈termes non nuls / 2⌉ euros (chaque terme est arrondi séparément).
import { MONTANT, valeur, lireColonnes, lireRenvois, lireLignesCodes, RANGEES_ACTIF, CODES_PASSIF, CODES_RENVOIS, RANGEES_2033C, RANGEES_2033D } from './liasse-pages.js';
import { lireCases2033B } from './liasse.js';
import { LIASSE_CASES } from '../faits/liasse-cases.js';

export const VERSION_JUGE_IS = 'juge-is-a3k'; // a3k : lot A22a (liasse.js importé changé : case à 0 sans compte au FEC = lu-cabinet, VERSION_LIASSE liasse-10), lecture IS inchangée ; a3j : lot A26d (liasse.js importé changé : quote-part seulement hors comptes de produit, VERSION_LIASSE liasse-9 ; verdicts.js importé changé : verdicts-4), lecture IS inchangée ; a3i : lot A26c (liasse.js importé changé : preuve d'une ligne rapprochée plus stricte ; a3h pris par le lot AOUV), lecture IS inchangée ; a3h : lot AOUV (liasse.js importé changé : VERSION_LIASSE liasse-8, statut ouverture-n-1), lecture IS inchangée ; a3g : lot A-19b (liasse.js importé changé : VERSION_LIASSE liasse-7), lecture IS inchangée ; a3f : action 27 (liasse.js importé changé : VERSION_LIASSE), lecture IS inchangée ; a3d : lot A-4c (liasse.js importé changé : VERSION_LIASSE), lecture IS inchangée
/** formulaires de ce lot et leurs cadres dans config/liasse-cases.json */
export const CADRES_A1 = /** @type {Record<string, string[]>} */ ({ '2033-A': ['Actif', 'Passif', 'Renvois'], '2033-B': ['A - Résultat comptable', 'B - Résultat fiscal'],
  '2033-C': ['I - Immobilisations', 'II - Amortissements', 'III - Plus-values, moins-values'], '2033-D': ['I-A - Provisions', 'I-B - Amortissements dérogatoires', 'I-C - Provisions et charges à payer non déductibles',
    'II - Déficits reportables', 'III - Divers', 'IV - Travailleurs indépendants'], '2033-E': ['Effectifs', 'Valeur ajoutée', 'CVAE mono-établissement'],
  '2065': ['C - Récapitulation des éléments d\'imposition'] });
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
/** champ « en forme de nombre » (chiffres, espaces, points, virgules, parenthèses, tirets) avec un chiffre, renvoi « (n) » exclu */
const formeNombre = (/** @type {string} */ t) => /^[\d\s.,()-]+$/.test(t) && /\d/.test(t) && !/^\(\d\)$/.test(t);
export const tolerance = (/** @type {number[]} */ termes) => Math.ceil(termes.filter((x) => x).length / 2);
const somme = (/** @type {Record<string, number>} */ o, /** @type {string[]} */ ks) => ks.reduce((t, k) => t + (o[k] || 0), 0);

/** page d'un formulaire : texte entre deux sauts de page (\f) qui porte l'en-tête DGFiP ; deux pages = null (deux lectures possibles) */
export function pageDe(/** @type {string} */ texte, /** @type {RegExp} */ entete) {
  const p = String(texte || '').split('\f').filter((x) => entete.test(x));
  return p.length === 1 ? p[0] : null;
}
export const ENTETES = /** @type {Record<string, RegExp>} */ ({ '2033-A': /2033-A-SD/, '2033-B': /2033-B-SD/, '2033-C': /N° 2033-C\s*\d{4}/, '2033-D': /N° 2033-D\s*\d{4}/, '2033-E': /DGFiP N° 2033-E\s*\d{4}/, '2065': /N° 2065-SD/ });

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
  // lot FCI-32ter-2 : un champ qui commence dans la colonne Net N ou à sa droite (« 1 098 » en N-1) n'est jamais un code d'actif
  const avantNet = (/** @type {any} */ c) => !(xN !== undefined && c.d >= xN);
  const ou = (/** @type {string} */ code) => lignes.flatMap((ch, n) => ch.map((c, i) => ((estCode(c.t, code) || colle(c.t, code) !== null) && avantNet(c) ? { n, i } : null)).filter((x) => x).map((x) => /** @type {{ n: number, i: number }} */ (x)));
  for (const [b, a] of RANGEES_ACTIF) {
    const ob = ou(b), oa = ou(a);
    if (ob.length !== 1 || oa.length !== 1 || ob[0].n < h || oa[0].n < h) { ill.add(b); ill.add(a); continue; }
    const nb = ob[0].n, na = oa[0].n;
    // lot FCI-32ter-2 : codes empilés, code brut SEUL sur sa ligne (rien de chiffré avant ni après, aucun montant collé), montant
    // brut collé au code d'amortissement sur sa propre ligne, au plus 4 lignes plus bas, rien de chiffré à sa gauche (« 068 » puis
    // « 1 234 070 ») : la rangée se lit sur la ligne du code d'amortissement (contrôles de la page juges)
    const lb = lignes[nb], la = lignes[na];
    const seul = na > nb && na - nb <= 4 && colle(lb[ob[0].i].t, b) === null && !lb.some((c, i) => i !== ob[0].i && /\d/.test(c.t))
      && colle(la[oa[0].i].t, a) !== null && !la.slice(0, oa[0].i).some((c) => /\d/.test(c.t));
    if (nb !== na && !seul) {
      // codes empilés : vides seulement si aucune des deux lignes ne porte de nombre après son code
      const nu = (/** @type {{ n: number, i: number }} */ o) => !lignes[o.n].slice(o.i + 1).some((c) => /\d/.test(c.t)) && colle(lignes[o.n][o.i].t, lignes[o.n][o.i].t.slice(-3)) === null;
      if (nu(ob[0]) && nu(oa[0])) { cases[b] = 0; cases[a] = 0; } else { ill.add(b); ill.add(a); }
      continue;
    }
    const ch = lignes[na], ia = oa[0].i;
    /** @type {number[]} */ const vb = [], va = [], vn = [], vn1 = [];
    let faux = false;
    const cA = colle(ch[ia].t, a);
    if (cA !== null) vb.push(cA);
    for (let j = seul ? ia + 1 : ob[0].i + 1; j < ch.length; j++) {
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
  const aCode = (/** @type {any[]} */ ch) => ch.some((c) => avantNet(c) && codes.some((k) => estCode(c.t, k) || colle(c.t, k) !== null));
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
      if (/^\(\d\)$/.test(c.t)) continue; // appel de renvoi « (2) » : jamais un montant (lot z1a)
      if (MONTANT.test(c.t)) vus.push(valeur(c.t));
      else if (formeNombre(c.t)) vus.push(NaN, NaN); // « 1234 », « 1.234 » : nombre non lisible, jamais ignoré (lot z1a)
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
 * Case date (lot C2-2a2-z2a) : lue null = vide ancrée de valeur null (jamais 0, jamais « imprime »), illisible si un contrôle est faux.
 * @param {string} formulaire @param {string[]} attendus @param {Record<string, number|null>} lus @param {string[]} illisibles
 * @param {{ nom: string, ok: boolean, cases: string[] }[]} controles @param {string[]} [videsInterdits] vides jamais à 0 (raison donnée)
 * @param {string} [raisonInterdits] @param {Set<string>} [dates] codes de type date
 */
function etats(formulaire, attendus, lus, illisibles, controles, videsInterdits = [], raisonInterdits = '', dates = new Set()) {
  const faux = controles.filter((c) => !c.ok);
  const dansFaux = new Set(faux.flatMap((c) => c.cases));
  /** @type {Record<string, { valeur: number|null, etat: string, raison: string|null }>} */ const out = {};
  for (const k of attendus) {
    if (illisibles.includes(k) || !(k in lus)) { out[k] = { valeur: null, etat: 'illisible', raison: 'code absent, imprimé deux fois ou montants ambigus sur la page' }; continue; }
    const v = lus[k];
    if (v === null) {
      if (!dates.has(k)) { out[k] = { valeur: null, etat: 'illisible', raison: 'valeur absente' }; continue; }
      out[k] = faux.length ? { valeur: null, etat: 'illisible', raison: `case vide sur une page dont un contrôle est faux (${faux.map((c) => c.nom).join(', ')})` } : { valeur: null, etat: 'vide-ancre', raison: null };
      continue;
    }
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
  const ctl = TOTAUX.map((k) => ({ nom: `total ${k}`, ok: !/** @type {string[]} */ (b.illisibles).includes(k) && k in b.cases, cases: [k] }));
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

/** 2033-D cadre I-B : rangées (dotation, reprise) et numéro de ligne du cadre C imprimé à droite (681 : aucun) */
export const RANGEES_2033D_IB = [['681', '683'], ['700', '705'], ['710', '715'], ['720', '725'], ['730', '735'], ['740', '745'], ['750', '755'], ['760', '765']];

/**
 * 2033-D cadres I-B et I-C (sous-plan C2-2a2-x2) : lecture par position. Colonne C = x du champ « C » de la ligne « NON DÉDUCTIBLES » ;
 * dotation entre les deux codes ; reprise après le code de reprise et avant la colonne C ; numéro attendu à la colonne C (± 3) ;
 * 770, 775, 780 par code isolé ; 780 vide jamais 0 si une ligne du cadre C est remplie ou si la zone est indéfinie.
 * @param {string} page
 */
export function lireCadreIB(page) {
  const lignes = String(page || '').split('\n').map(champsDe);
  const codes = RANGEES_2033D_IB.flat();
  /** @type {Record<string, number>} */ const cases = {};
  /** @type {Set<string>} */ const ill = new Set();
  /** @type {string[]} */ const fautes = [];
  const ancres = lignes.filter((ch) => ch.some((c) => /NON DÉDUCTIBLES/.test(c.t)));
  const cs = ancres.length === 1 ? ancres[0].filter((c) => c.t === 'C') : [];
  const xC = cs.length === 1 ? cs[0].d : null;
  if (xC === null) fautes.push('colonne C introuvable (ligne « NON DÉDUCTIBLES » absente, en double ou sans champ « C » unique)');
  /** @type {number[]} */ const lignesRangees = [];
  RANGEES_2033D_IB.forEach(([dot, rep], n) => {
    const ou = lignes.map((ch, i) => (ch.some((c) => estCode(c.t, dot)) ? i : -1)).filter((i) => i >= 0);
    if (xC === null || ou.length !== 1) { ill.add(dot); ill.add(rep); lignesRangees.push(-1); return; }
    lignesRangees.push(ou[0]);
    const ch = lignes[ou[0]], iD = ch.findIndex((c) => estCode(c.t, dot)), iR = ch.findIndex((c, i) => i > iD && estCode(c.t, rep));
    if (iR < 0) { ill.add(dot); ill.add(rep); return; }
    const num = ch.filter((c) => Math.abs(c.d - xC) <= 3);
    const numOk = n === 0 ? num.length === 0 : num.length === 1 && num[0].t === String(n);
    if (!numOk) { ill.add(dot); ill.add(rep); return; }
    const lire = (/** @type {any[]} */ zone, /** @type {string} */ k) => {
      if (!zone.length) cases[k] = 0; else if (zone.length === 1 && MONTANT.test(zone[0].t)) cases[k] = valeur(zone[0].t); else ill.add(k);
    };
    lire(ch.slice(iD + 1, iR), dot);
    lire(ch.slice(iR + 1).filter((c) => c.d < /** @type {number} */ (xC) - 3), rep);
  });
  // un code collé à un montant n'est pas reconnu par estCode : la rangée est déjà illisible (code introuvable)
  const t = lireCodesIsoles(page, ['770', '775', '780'], ['775', '780']);
  Object.assign(cases, t.cases);
  for (const k of t.illisibles) ill.add(k);
  // lignes 1 à 7 du cadre C remplies : chiffre à droite de la colonne C, de la rangée précédente (exclue) à la rangée n (incluse)
  const indefini = xC === null || lignesRangees.some((i) => i < 0) || codes.some((k) => ill.has(k));
  let remplie = false;
  if (!indefini) {
    for (let n = 1; n < RANGEES_2033D_IB.length; n++) {
      for (const ch of lignes.slice(lignesRangees[n - 1] + 1, lignesRangees[n] + 1)) if (ch.some((c) => c.d > /** @type {number} */ (xC) + 3 && /\d/.test(c.t))) remplie = true;
    }
  }
  if (cases['780'] === 0 && (indefini || remplie)) { delete cases['780']; ill.add('780'); fautes.push(indefini ? 'zone du cadre C indéfinie : 780 vide non lu' : 'ligne du cadre C remplie et 780 vide'); }
  for (const k of codes) if (ill.has(k)) delete cases[k];
  return { cases, illisibles: [...ill], raison: fautes.length ? fautes.join(', ') : null };
}

/** cadres II, III, IV de la 2033-D (sous-plan C2-2a2-y) */
export const CODES_2033D_II = ['982', '982 bis', '982 ter', '983', '984', '860', '870'];
export const CODES_2033D_III = ['381', '325', '327', '374', '378', '399', '398', '397'];
export const CODES_2033D_IV = ['690', '691', '692', '693'];

/** montant d'un bloc qui n'est pas à droite d'un code du bloc sur sa ligne (renvoi « (n) » exclu) */
const orphelinsBloc = (/** @type {any[][]} */ lignes, /** @type {string[]} */ codes) => lignes.some((ch) => {
  const premier = ch.findIndex((c) => codes.some((k) => estCode(c.t, k) || colle(c.t, k) !== null));
  return ch.some((c, i) => MONTANT.test(c.t) && !/^\(\d\)$/.test(c.t) && (premier < 0 || i < premier));
});

/**
 * 2033-D cadres II (déficits), III (divers), IV (travailleurs indépendants). Ancres sensibles à la casse sur un champ entier ;
 * trois « 982 » lus par occurrence (982, bis, ter : ordre de lecture, vérifié par l'alignement de « bis » et de « … ter ») ;
 * 982 ter = nombre d'opérations (entier sans séparateur). Ordre de lecture seulement : un montant du bis imprimé à droite du 3e code
 * serait lu comme le ter ; aucune plaquette lue n'a de 982 non nul. Tout montant orphelin d'un bloc rend ses vides illisibles.
 * @param {string} page
 */
export function lireCadresII_IV(page) {
  const lignes = String(page || '').split('\n').map(champsDe);
  const ligneDe = (/** @type {(t: string) => boolean} */ f, /** @type {number} */ apres) => lignes.map((ch, n) => (n > apres && ch.some((c) => f(c.t)) ? n : -1)).filter((n) => n >= 0);
  const a2 = ligneDe((t) => t === 'DÉFICITS REPORTABLES', -1);
  const a3 = a2.length === 1 ? ligneDe((t) => t === 'DIVERS', a2[0]) : [];
  const a4 = a3.length === 1 ? ligneDe((t) => t === 'TRAVAILLEURS INDÉPENDANTS' || t === 'IV TRAVAILLEURS INDÉPENDANTS', a3[0]) : [];
  /** @type {Record<string, number>} */ const cases = {};
  /** @type {Set<string>} */ const ill = new Set();
  /** @type {string[]} */ const fautes = [];
  const texte = (/** @type {number} */ de, /** @type {number} */ a) => String(page).split('\n').slice(de, a).join('\n');
  const bloc = (/** @type {string[]} */ codes, /** @type {number[]} */ ouDe, /** @type {number[]} */ ouA, /** @type {string} */ nom) => {
    if (ouDe.length !== 1 || ouA.length !== 1) { codes.forEach((k) => ill.add(k)); fautes.push(`ancre du cadre ${nom} absente ou en double`); return null; }
    return { de: ouDe[0] + 1, a: ouA[0] };
  };
  // cadre II
  const b2 = bloc(CODES_2033D_II, a2, a3, 'II');
  if (b2) {
    const L = lignes.slice(b2.de, b2.a);
    /** @type {{ n: number, i: number }[]} */ const occ = [];
    L.forEach((ch, n) => ch.forEach((c, i) => { if (estCode(c.t, '982')) occ.push({ n, i }); }));
    const trois = ['982', '982 bis', '982 ter'];
    let ok = occ.length === 3 && occ[1].n === occ[2].n;
    if (ok) {
      const xB = L[occ[1].n][occ[1].i].d, xT = L[occ[2].n][occ[2].i].d;
      const suite = L.slice(occ[1].n + 1, occ[1].n + 4);
      ok = suite.some((ch) => ch.some((c) => c.t === 'bis' && Math.abs(c.d - xB) <= 3) && ch.some((c) => /ter$/.test(c.t) && c.f <= xT && xT - c.f <= 10));
    }
    if (!ok) { trois.forEach((k) => ill.add(k)); fautes.push('trois « 982 » (982, bis, ter) non trouvés à leur place'); } else {
      occ.forEach((o, j) => {
        const ch = L[o.n], fin = ch.findIndex((c, i) => i > o.i && estCode(c.t, '982'));
        const zone = ch.slice(o.i + 1, fin < 0 ? ch.length : fin), k = trois[j];
        if (!zone.length) cases[k] = 0;
        else if (zone.length === 1 && (k === '982 ter' ? /^\d+$/.test(zone[0].t) : MONTANT.test(zone[0].t))) cases[k] = k === '982 ter' ? Number(zone[0].t) : valeur(zone[0].t);
        else ill.add(k);
      });
    }
    const autres = lireCodesIsoles(texte(b2.de, b2.a), ['983', '984', '860', '870']);
    Object.assign(cases, autres.cases); autres.illisibles.forEach((k) => ill.add(k));
    if (orphelinsBloc(L, ['982', '983', '984', '860', '870'])) { fautes.push('montant orphelin dans le cadre II'); CODES_2033D_II.forEach((k) => { if (cases[k] === 0) ill.add(k); }); }
  }
  // cadres III et IV
  const b3 = bloc(CODES_2033D_III, a3, a4, 'III');
  const b4 = bloc(CODES_2033D_IV, a4, a4.length === 1 ? [lignes.length] : [], 'IV');
  for (const [b, codes, nom] of /** @type {[any, string[], string][]} */ ([[b3, CODES_2033D_III, 'III'], [b4, CODES_2033D_IV, 'IV']])) {
    if (!b) continue;
    const r = lireCodesIsoles(texte(b.de, b.a), codes);
    Object.assign(cases, r.cases); r.illisibles.forEach((k) => ill.add(k));
    if (orphelinsBloc(lignes.slice(b.de, b.a), codes)) { fautes.push(`montant orphelin dans le cadre ${nom}`); codes.forEach((k) => { if (cases[k] === 0) ill.add(k); }); }
  }
  for (const k of ill) delete cases[k];
  return { cases, illisibles: [...ill], raison: fautes.length ? fautes.join(', ') : null };
}

/** contrôle « a ≤ b » ou « a et b pas tous deux non nuls », sans tolérance ; case manquante = faux */
const inegal = (/** @type {Record<string, number>} */ lus, /** @type {string} */ nom, /** @type {string[]} */ ks, /** @type {(a: number, b: number) => boolean} */ f) => ({ nom, ok: ks.every((k) => k in lus) && f(lus[ks[0]], lus[ks[1]]), cases: ks });

/** 2033-E (lot C2-2a2-z1b) : cadres Effectifs (nombres) et Valeur ajoutée (montants) */
export const CODES_2033E_NOMBRES = ['376', '657', '651', '861'];
/** code de la 2033-E : champ égal au code, ou « libellé à lettre + code » */
const estCodeE = (/** @type {string} */ t, /** @type {string} */ k) => t === k || (t.endsWith(` ${k}`) && /[A-Za-zÀ-ÿ]/.test(t.slice(0, -k.length - 1)));
export const CODES_2033E_MONTANTS = ['108', '118', '119', '106', '115', '143', '113', '111', '153', '144', '121', '145', '125', '146', '133', '148', '128', '135', '150', '152', '137', '117'];

/**
 * 2033-E effectifs et valeur ajoutée : zone de « DECLARATION DES EFFECTIFS » (exclue) à la ligne de 117 (incluse). Code = champ égal au
 * code, ou « libellé à lettre + code » (« TOTAL 1 106 ») ; un autre champ MONTANT (« 3 125 ») n'est jamais un code (pas de montant collé
 * ici). Un code par ligne. Valeur = champs à droite du code. Nombre : /^\d+(,\d+)?$/. Orphelin (champ en forme de nombre ou « X » hors
 * code, à gauche du code ou sur une ligne sans code) : cases lues 0 illisibles. Vrai montant égal à un code : code doublé, illisible.
 * @param {string} page
 */
export function lireCadreE(page) {
  const codes = [...CODES_2033E_NOMBRES, ...CODES_2033E_MONTANTS];
  const lignes = String(page || '').split('\n').map(champsDe);
  const codeDe = (/** @type {string} */ t) => codes.find((k) => estCodeE(t, k));
  const ancres = lignes.map((ch, n) => (ch.some((c) => c.t === 'DECLARATION DES EFFECTIFS') ? n : -1)).filter((n) => n >= 0);
  const l117 = lignes.map((ch, n) => (ch.some((c) => estCodeE(c.t, '117')) ? n : -1)).filter((n) => n >= 0);
  if (ancres.length !== 1 || l117.length !== 1 || l117[0] <= ancres[0]) return { cases: {}, illisibles: codes, ligne117: null, raison: 'ancre « DECLARATION DES EFFECTIFS » ou code 117 absent, en double ou mal placé' };
  const zone = lignes.slice(ancres[0] + 1, l117[0] + 1);
  /** @type {Record<string, { n: number, i: number }[]>} */ const ou = Object.fromEntries(codes.map((k) => [k, []]));
  /** @type {Set<string>} */ const ill = new Set();
  let orphelin = false;
  zone.forEach((ch, n) => {
    const ici = ch.map((c, i) => ({ k: codeDe(c.t), i })).filter((x) => x.k);
    if (ici.length > 1) ici.forEach((x) => ill.add(/** @type {string} */ (x.k)));
    ici.forEach((x) => ou[/** @type {string} */ (x.k)].push({ n, i: x.i }));
    const premier = ici.length ? ici[0].i : ch.length;
    if (ch.some((c, i) => i < premier && !codeDe(c.t) && (formeNombre(c.t) || c.t === 'X'))) orphelin = true;
  });
  /** @type {Record<string, number>} */ const cases = {};
  for (const k of codes) {
    if (ou[k].length !== 1 || ill.has(k)) { ill.add(k); continue; }
    const champs = zone[ou[k][0].n].slice(ou[k][0].i + 1).map((c) => c.t);
    const nombre = CODES_2033E_NOMBRES.includes(k);
    if (!champs.length) cases[k] = 0;
    else if (champs.length === 1 && (nombre ? /^\d+(,\d+)?$/.test(champs[0]) : MONTANT.test(champs[0]))) cases[k] = nombre ? Number(champs[0].replace(',', '.')) : valeur(champs[0]);
    else ill.add(k);
  }
  if (orphelin) for (const k of codes) if (cases[k] === 0) ill.add(k);
  for (const k of ill) delete cases[k];
  return { cases, illisibles: [...ill], ligne117: l117[0], raison: orphelin ? 'montant orphelin dans la zone' : null };
}

export const CODES_2033E_CVAE = ['020', '022', '023', '026', '024', '160', '186'];
/** type de chaque case du cadre CVAE, lu dans la liste commune (absent = montant) */
const typeCvae = (/** @type {string} */ k) => LIASSE_CASES.cases.find((c) => c.formulaire === '2033-E' && c.case === k)?.type || 'montant';
/** date JJ/MM/AAAA réelle → AAAAMMJJ ; autre forme → null (seul format sourcé : en-têtes « au JJ/MM/AAAA » de la plaquette) */
function dateLue(/** @type {string} */ t) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
  if (!m) return null;
  const [j, mo, an] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(an, mo - 1, j));
  return d.getUTCFullYear() === an && d.getUTCMonth() === mo - 1 && d.getUTCDate() === j ? an * 10000 + mo * 100 + j : null;
}

/**
 * 2033-E cadre CVAE mono-établissement (lot C2-2a2-z2a) : zone = lignes après la ligne de 117 (exclue, donnée par lireCadreE) jusqu'à la
 * ligne de 186 (incluse). Un code par ligne, sauf la paire 024 / 160 (024 lit entre 024 et 160, 160 à droite). Valeur à droite du code
 * (CHOIX non sourcé : la plaquette 2025 n'imprime rien dans ce cadre ; repli prudent : orphelin). Coche : aucun champ = 0, tout champ =
 * illisible (aucune source ne dit quelle marque vaut « cochée »). Date : aucun champ = null ; JJ/MM/AAAA réelle → AAAAMMJJ ; sinon illisible.
 * Orphelin (forme de nombre, de date ou « X », à gauche du code ou sur une ligne sans code) : cases lues 0 ou null illisibles.
 * @param {string} page @param {number|null} ligne117 index de la ligne de 117 (lireCadreE)
 */
export function lireCadreCvae(page, ligne117) {
  const codes = CODES_2033E_CVAE;
  const tout = { cases: {}, illisibles: [...codes] };
  if (ligne117 === null || ligne117 === undefined) return { ...tout, raison: 'ligne 117 introuvable' };
  const lignes = String(page || '').split('\n').map(champsDe);
  const l186 = lignes.map((ch, n) => (n > ligne117 && ch.some((c) => estCodeE(c.t, '186')) ? n : -1)).filter((n) => n >= 0);
  if (l186.length !== 1) return { ...tout, raison: 'code 186 absent ou en double après 117' };
  const zone = lignes.slice(ligne117 + 1, l186[0] + 1);
  const codeDe = (/** @type {string} */ t) => codes.find((k) => estCodeE(t, k));
  const enFormeValeur = (/** @type {string} */ t) => formeNombre(t) || (/^[\d/]+$/.test(t) && /\d/.test(t)) || t === 'X';
  /** @type {Record<string, { n: number, i: number }[]>} */ const ou = Object.fromEntries(codes.map((k) => [k, []]));
  /** @type {Set<string>} */ const ill = new Set();
  let orphelin = false;
  zone.forEach((ch, n) => {
    const ici = ch.map((c, i) => ({ k: codeDe(c.t), i })).filter((x) => x.k);
    const paire = ici.length === 2 && ici[0].k === '024' && ici[1].k === '160';
    if (ici.length > 1 && !paire) ici.forEach((x) => ill.add(/** @type {string} */ (x.k)));
    ici.forEach((x) => ou[/** @type {string} */ (x.k)].push({ n, i: x.i }));
    const premier = ici.length ? ici[0].i : ch.length;
    if (ch.some((c, i) => i < premier && !codeDe(c.t) && enFormeValeur(c.t))) orphelin = true;
  });
  /** @type {Record<string, number|null>} */ const cases = {};
  for (const k of codes) {
    if (ou[k].length !== 1 || ill.has(k)) { ill.add(k); continue; }
    const { n, i } = ou[k][0];
    const fin = k === '024' && ou['160'].length === 1 && ou['160'][0].n === n ? ou['160'][0].i : zone[n].length;
    const champs = zone[n].slice(i + 1, fin).map((c) => c.t);
    const type = typeCvae(k);
    if (!champs.length) { cases[k] = type === 'date' ? null : 0; continue; }
    if (champs.length !== 1 || type === 'coche') { ill.add(k); continue; }
    const t = champs[0];
    const val = type === 'date' ? dateLue(t) : type === 'nombre' ? (/^\d+(,\d+)?$/.test(t) ? Number(t.replace(',', '.')) : null) : MONTANT.test(t) ? valeur(t) : null;
    if (val === null) ill.add(k); else cases[k] = val;
  }
  if (orphelin) for (const k of codes) if (cases[k] === 0 || cases[k] === null) ill.add(k);
  for (const k of ill) delete cases[k];
  return { cases, illisibles: [...ill], raison: orphelin ? 'valeur orpheline dans le cadre CVAE' : null };
}

/** @param {string|null} page */
export function juge2033E(page) {
  const att = attendusDe('2033-E');
  if (!page) return { cases: etats('2033-E', att, {}, att, []), controles: [], erreur: 'page 2033-E introuvable ou en double' };
  const r = lireCadreE(page), cv = lireCadreCvae(page, r.ligne117);
  /** @type {Record<string, number|null>} */ const lus = { ...r.cases, ...cv.cases };
  const z1 = /** @type {Record<string, number>} */ (r.cases);
  const ctl = [
    controle(z1, '106 = 108 + 118 + 119', '106', plus(['108', '118', '119'])),
    controle(z1, '144 = Σ autres produits', '144', plus(['115', '143', '113', '111', '153'])),
    controle(z1, '152 = Σ charges', '152', plus(['121', '145', '125', '146', '133', '148', '128', '135', '150'])),
    // libellé imprimé « TOTAL 1 + TOTAL 2 - TOTAL 3 »
    controle(z1, '137 = 106 + 144 − 152', '137', [['106', 1], ['144', 1], ['152', -1]]),
    inegal(z1, '657 ≤ 376 (dont)', ['657', '376'], (a, b) => a <= b), inegal(z1, '651 ≤ 376 (dont)', ['651', '376'], (a, b) => a <= b)];
  // 117 vide alors que la valeur ajoutée 137 est positive : rien ne dit pourquoi (statut mono / multi-établissements non lu)
  const interdits = z1['137'] > 0 ? ['117'] : [];
  const dates = new Set(CODES_2033E_CVAE.filter((k) => typeCvae(k) === 'date'));
  const erreurs = [r.raison, cv.raison].filter(Boolean);
  return { cases: etats('2033-E', att, lus, [...r.illisibles, ...cv.illisibles], ctl, interdits, '117 vide alors que la valeur ajoutée 137 est positive : à vérifier', dates), controles: ctl, erreur: erreurs.length ? `2033-E : ${erreurs.join(' ; ')}` : undefined };
}

/** contrôle « total = Σ » avec deux variantes (avec ou sans la 1re rangée) : l'une égale suffit ; 1re rangée non lue = variante courte seule */
function controleDeux(/** @type {Record<string, number>} */ lus, /** @type {string} */ nom, /** @type {string} */ total, /** @type {string} */ premier, /** @type {string[]} */ reste) {
  const court = controle(lus, nom, total, plus(reste));
  const long = premier in lus ? controle(lus, nom, total, plus([premier, ...reste])) : court;
  return { nom, ok: court.ok || long.ok, cases: [total, premier, ...reste] };
}

/** @param {string|null} page @param {{ b322?: number|null }} [autres] valeur de la case 322 de la 2033-B (null = non lue) */
export function juge2033D(page, autres = {}) {
  const att = attendusDe('2033-D');
  if (!page) return { cases: etats('2033-D', att, {}, att, []), controles: [], erreur: 'page 2033-D introuvable ou en double' };
  const r = lireLignesCodes(page, [...RANGEES_2033D, RANGEE_601]), ib = lireCadreIB(page), d2 = lireCadresII_IV(page);
  const lus = { ...r.cases, ...ib.cases, ...d2.cases };
  const lignesT = RANGEES_2033D.filter((x) => x[0] !== '680');
  const ctl = [...controlesTableau(lus, lignesT, ['680', '682', '684', '686']), controle(lus, 'ligne 680', '686', [['680', 1], ['682', 1], ['684', -1]]),
    controle(lus, 'ligne 601', '607', [['601', 1], ['603', 1], ['605', -1]]),
    controleDeux(lus, '770 = Σ dotations', '770', '681', ['700', '710', '720', '730', '740', '750', '760']),
    controleDeux(lus, '775 = Σ reprises', '775', '683', ['705', '715', '725', '735', '745', '755', '765']),
    // libellés « Amortissements dérogatoires », colonnes dotations / reprises de l'exercice (cadre I-A, ligne 600)
    controle(lus, '770 = 602', '770', [['602', 1]]), controle(lus, '775 = 604', '775', [['604', 1]]),
    // position du libellé « Total des déficits restant à reporter » sous « Déficits reportables » et « Déficits de l'exercice »
    controle(lus, '870 = 984 + 860', '870', plus(['984', '860'])),
    inegal(lus, '325 ≤ 381 (dont)', ['325', '381'], (a, b) => a <= b), inegal(lus, '327 ≤ 381 (dont)', ['327', '381'], (a, b) => a <= b),
    inegal(lus, '692 et 693 pas tous deux non nuls', ['692', '693'], (a, b) => !(a && b))];
  if ('b322' in autres) {
    const d = { ...lus, ...(autres.b322 === null || autres.b322 === undefined ? {} : { '2033-B|322': autres.b322 }) };
    const c = controle(d, '780 = 322 de la 2033-B', '780', [['2033-B|322', 1]]);
    ctl.push({ ...c, cases: ['780'] });
  }
  const raisons = [ib.raison ? `cadres I-B/I-C : ${ib.raison}` : '', d2.raison ? `cadres II-IV : ${d2.raison}` : ''].filter((x) => x);
  return { cases: etats('2033-D', att, lus, [...r.illisibles, ...ib.illisibles, ...d2.illisibles], ctl), controles: ctl, erreur: raisons.length ? raisons.join(' ; ') : undefined };
}

/**
 * Juge des 330 cases des lots C2-2a1, C2-2a2-x1, x2, y et z1 sur le texte de la plaquette (pages séparées par \f).
 * @param {string} texte
 */
export function jugeLiasseA1(texte) {
  const parts = /** @type {[string, (p: string|null) => any][]} */ ([['2033-A', juge2033A], ['2033-B', juge2033B], ['2033-C', juge2033C], ['2033-D', juge2033D], ['2033-E', juge2033E]]);
  /** @type {Record<string, any>} */ const cases = {};
  /** @type {any[]} */ const controles = [];
  /** @type {string[]} */ const erreurs = [];
  /** @type {number|null} */ let b322 = null;
  for (const [f, fn] of parts) {
    const r = f === '2033-D' ? juge2033D(pageDe(texte, ENTETES[f]), { b322 }) : fn(pageDe(texte, ENTETES[f]));
    if (f === '2033-B') { const c = r.cases['2033-B|322']; b322 = c && c.valeur !== null ? c.valeur : null; }
    Object.assign(cases, r.cases);
    for (const c of r.controles) controles.push({ formulaire: f, ...c });
    if (r.erreur) erreurs.push(`${f} : ${r.erreur}`);
  }
  const r2065 = juge2065(pageDe(texte, ENTETES['2065']));
  Object.assign(cases, r2065.cases);
  if (r2065.erreur) erreurs.push(`2065 : ${r2065.erreur}`);
  return { version: VERSION_JUGE_IS, cases, controles, erreurs };
}

/**
 * 2065 cadre C (lot C2-2a3a) : pas de codes, une boîte par libellé imprimé (souvent coupé sur 2-3 lignes, en colonnes). Fragments = texte
 * du formulaire DGFiP tel que la plaquette l'imprime (comparés en NFC, sans espaces, ’ → ') ; un champ porte un fragment s'il lui est égal
 * ou finit par lui ; chaque fragment porté par exactement un champ de la zone, sinon case illisible.
 */
export const FRAGMENTS_2065_C = /** @type {Record<string, string[]>} */ ({
  'C1-normal': ['Bénéfice imposable au taux normal'], 'C1-15': ['Bénéfice imposable à 15%'], 'C1-deficit': ['Déficit'], 'C1-brevets': ['imposable au taux de 10%'],
  'C2-lt15': ['P V à long terme imposables à 15%'], 'C2-lt19': ['P V à long terme imposables à 19%'], 'C2-exo': ['P V exonérées (art. 238 quindecies)'],
  'C2-autres19': ['Autres P V imposables à 19%'], 'C2-lt0': ['P V à long terme imposables à 0%'],
  'C3-44sexies': ['Entreprise nouvelle art. 44 sexies'], 'C3-jei': ['Jeunes entreprises innovantes,', 'art. 44 sexies-0 A'],
  'C3-zfu': ['Zone franche urbaine', 'Territoire entrepreneur', 'art 44 octies A'], 'C3-zrr': ['Zone de revitalisation', 'rurale, art. 44 quindecies'],
  'C3-zrd': ['Zone de restructuration de', 'la défense art 44 terdecies'], 'C3-frr': ['France ruralités revitalisation', 'FRR art. 44 quindecies A'],
  'C3-zfang': ["Zone franche d'activité", 'nouvelle génération', 'art.44 quaterdecies'], 'C3-zdp': ['Zone de développement', 'prioritaire art. 44 septdecies'],
  'C3-ber': ["Bassins d'emploi à", 'redynamiser, art. 44 duodecies'], 'C3-bud': ['Bassins urbains à dynamiser (BUD)', 'art.44 sexdecies'],
  'C3-autres': ['Autres dispositifs'], 'C3-siic-resultat': ['Bénéfice ou déficit exonéré', '(indiquer + ou - selon le cas)'],
  'C3-siic-pv': ['P lus-values exonérées', 'relevant du taux de 15%'],
  'C4-outremer': ["4. O ption pour le cré dit d'impôt outre -me r dans le secteur productif, art. 244 quater W du CGI"],
});
const norm2065 = (/** @type {string} */ t) => t.normalize('NFC').replace(/\s+/g, '').replace(/’/g, "'");

/**
 * Lit le cadre C de la 2065. Zone : après « RÉCAPITULATION DES ÉLÉMENTS » (exclue) jusqu'à la PREMIÈRE « CONTRIBUTION EXCEPTIONNELLE »
 * (exclue). Seule valeur lue : « Déficit » (CHOIX appuyé sur le texte extrait : dernier libellé de la ligne, montant en fin de ligne ;
 * repli illisible). Les 22 autres cases ne sont jamais lues : trouvées et rien d'orphelin = 0. Orphelin = champ sans aucune lettre ou « X »
 * non pris par « Déficit » : les 22 autres et « Déficit » lu 0 deviennent illisibles.
 * @param {string} page
 */
export function lireCadre2065(page) {
  const codes = Object.keys(FRAGMENTS_2065_C);
  const tout = { cases: {}, illisibles: [...codes] };
  const lignes = String(page || '').split('\n').map(champsDe);
  const debut = lignes.map((ch, n) => (ch.some((c) => norm2065(c.t).includes('RÉCAPITULATIONDESÉLÉMENTS')) ? n : -1)).filter((n) => n >= 0);
  if (debut.length !== 1) return { ...tout, raison: 'ancre « RÉCAPITULATION DES ÉLÉMENTS » absente ou en double' };
  const fin = lignes.findIndex((ch, n) => n > debut[0] && ch.some((c) => norm2065(c.t).includes('CONTRIBUTIONEXCEPTIONNELLE')));
  if (fin < 0) return { ...tout, raison: 'fin du cadre C (« CONTRIBUTION EXCEPTIONNELLE ») absente' };
  const zone = lignes.slice(debut[0] + 1, fin);
  const porte = (/** @type {string} */ t, /** @type {string} */ f) => { const a = norm2065(t), b = norm2065(f); return a === b || a.endsWith(b); };
  /** @type {Set<string>} */ const ill = new Set();
  /** @type {Set<string>} */ const pris = new Set(); // « n:i » des champs libellés ou valeurs prises
  /** @type {Record<string, { n: number, i: number }>} */ const deficit = {};
  for (const k of codes) {
    for (const f of FRAGMENTS_2065_C[k]) {
      const ou = zone.flatMap((ch, n) => ch.map((c, i) => ({ n, i, ok: porte(c.t, f) })).filter((x) => x.ok));
      if (ou.length !== 1) { ill.add(k); continue; }
      pris.add(`${ou[0].n}:${ou[0].i}`);
      if (k === 'C1-deficit') deficit.lieu = ou[0];
    }
  }
  const aLettre = (/** @type {string} */ t) => /[A-Za-zÀ-ÿ]/.test(t);
  /** @type {Record<string, number>} */ const cases = {};
  for (const k of codes) if (!ill.has(k)) cases[k] = 0;
  if (!ill.has('C1-deficit') && deficit.lieu) {
    const { n, i } = deficit.lieu;
    const apres = zone[n].slice(i + 1);
    apres.forEach((_, j) => pris.add(`${n}:${i + 1 + j}`));
    if (apres.some((c) => aLettre(c.t))) ill.add('C1-deficit');
    else if (apres.length === 1 && MONTANT.test(apres[0].t) && valeur(apres[0].t) >= 0) cases['C1-deficit'] = valeur(apres[0].t);
    else if (apres.length) ill.add('C1-deficit');
  }
  const orphelin = zone.some((ch, n) => ch.some((c, i) => !pris.has(`${n}:${i}`) && (!aLettre(c.t) || c.t === 'X')));
  if (orphelin) for (const k of codes) if (k !== 'C1-deficit' || cases[k] === 0) ill.add(k);
  for (const k of ill) delete cases[k];
  return { cases, illisibles: [...ill], raison: orphelin ? 'valeur imprimée à une place non sourcée' : null };
}

/** @param {string|null} page */
export function juge2065(page) {
  const att = attendusDe('2065');
  if (!page) return { cases: etats('2065', att, {}, att, []), controles: [], erreur: 'page 2065-SD introuvable ou en double' };
  const r = lireCadre2065(page);
  return { cases: etats('2065', att, r.cases, r.illisibles, []), controles: [], erreur: r.raison || undefined };
}
