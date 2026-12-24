// Lot 29 : reste de la liasse (2033-A, 2033-C, 2033-D, état de suivi 39 C) calculé depuis le FEC du cabinet (faits « fec », à-nouveaux
// compris) et jugé sur les pages de la liasse déposée lues par compta/preuves/liasse-pages.js. Fonction pure.
// Méthode : /mnt/project-files/cause-profonde/etape-6/methode-liasse-lot29.md (v2.1, 2e relecture « pro »).
//  - valeurs du cabinet : api/_liasse_is.js › liasseIS sur les comptes du FEC (règles config/liasse_is.json : bilan, immobilisations,
//    provisions), totaux arrondis comme la liasse ;
//  - statuts (ordre du lot 28, le pire gagne) : 2033-A « a-prouver » (à-nouveaux de l'an dernier pas reconstruits depuis la banque) ;
//    2033-C et 2033-D « lu-cabinet » ; lot 34 : case à 0 qu'aucune ligne du FEC ne touche = « prouvee » (PCG art. 112-2) ; 39 C : B = H de l'état 39 C de l'an dernier lu sur la plaquette N-1 (« lu-cabinet » au mieux),
//    C et G = 2033-B (statuts de 318 et 350), D = B + C, H = D − G ;
//  - contrôles lus sur le juge (totaux, bilan équilibré, début + augmentations − diminutions = fin, liens entre formulaires) :
//    échec = « illisible » sur le total, ou « controle-different » quand deux formulaires lus se contredisent ;
//  - lot AOUV : colonne « début » de la 2033-C (totaux 490 et 570 compris) jugée sur la case « fin » de la 2033-C de l'an dernier
//    (precN1 = base-juge-liasse-prec rangé) et sur l'ouverture des comptes au FEC (r.c, même ventilation) : compta/preuves/ouverture-n-1.js ;
//  - juge : « illisible » si non lu, « juge-a-verifier » sans accusé de dépôt lu, sinon « correspondance-a-verifier » si différent.
import { liasseIS, ligneImmobilisation } from '../../api/_liasse_is.js';
import { ORDRE_STATUTS } from './liasse.js';
import { raisonsDesCases, compterStatuts, causesBilan, causesImmo, COMPOSANTES, SANS_ECRITURE } from './liasse-raisons.js'; // lots A22b, A22c
import { naturesDuFec, raisonsOuverture, raisonsEmprunts, horsBilan } from './liasse-natures.js'; // lot A22d
import { controlePrets } from './prets-bilan.js';
import { dettesPlusUnAn } from './prets-plus-un-an.js';
import { jugerOuvertureN1, finsN1, RANGEES_DES_TOTAUX } from './ouverture-n-1.js';
import { lireLignesCodes, lireColonnes, lireRenvois, lire39C, lireAccuse, lireAnnexe, RANGEES_ACTIF, RANGEES_2033C, RANGEES_2033D, CODES_PASSIF, CODES_RENVOIS, LIGNES_39C } from './liasse-pages.js';

const pire = (/** @type {string[]} */ ss) => ORDRE_STATUTS.find((s) => ss.includes(s)) || 'prouvee';

/**
 * comptes du FEC de l'exercice au format de parseFEC (débit, crédit et à-nouveaux en centimes)
 * @param {any[]} fec @param {number} an @param {string[]} journauxOuverture
 */
export function comptesDuFec(fec, an, journauxOuverture) {
  const ouv = new Set(journauxOuverture);
  /** @type {Record<string, { lib: string, debit: number, credit: number, lignes: number, ouverture: { debit: number, credit: number } }>} */ const comptes = {};
  for (const l of fec || []) {
    if (!l || !String(l.date || '').startsWith(`${an}-`) || !Number.isInteger(l.debit) || !Number.isInteger(l.credit)) continue;
    const c = comptes[l.compte] || (comptes[l.compte] = { lib: String(l.libelle_compte || ''), debit: 0, credit: 0, lignes: 0, ouverture: { debit: 0, credit: 0 } });
    c.debit += l.debit; c.credit += l.credit; c.lignes++;
    if (ouv.has(l.journal)) { c.ouverture.debit += l.debit; c.ouverture.credit += l.credit; }
  }
  return comptes;
}

/**
 * Lot 34 (règle d'expert-comptable) : cases du bilan et des tableaux qu'aucune écriture de l'exercice ne touche. Le bilan d'ouverture
 * est celui de l'an dernier déposé (PCG art. 112-2, intangibilité) : ses à-nouveaux sont dans le FEC (journaux d'ouverture). Une case
 * dont AUCUN compte (à-nouveaux compris) n'a d'écriture dans l'exercice, sur aucun des préfixes de ses règles, vaut 0 au début et à la
 * fin sans rien à reconstruire : prouvée si le cabinet et le juge lu disent 0. Prudence : un compte qui commence par un préfixe d'une
 * des règles de la case suffit à la dire touchée (même s'il est pris par une autre règle), jamais l'inverse.
 * Relecture lot 34 : touché = au moins une LIGNE (une ligne et sa contre-passation négative soldent à 0 mais touchent la case).
 * @param {Record<string, { debit: number, credit: number, lignes?: number }>} comptesFec @param {string[]} prefixes
 */
export function sansEcriture(comptesFec, prefixes) {
  return !Object.entries(comptesFec).some(([num, c]) => (c.lignes || c.debit || c.credit) && prefixes.some((p) => String(num).startsWith(String(p))));
}
// lot A22a (action 22) : le 0 « sans écriture » ne vient que du FEC du cabinet : « lu-cabinet », jamais « prouvee » (règles 4 et 5 de REFERENCE.md)
// (phrase SANS_ECRITURE : liasse-raisons.js, lot A22c)
// totaux du bilan : composantes (une composante absente des règles compte comme touchée)
const TOTAUX_A = /** @type {Record<string, string[]>} */ ({ '044': ['010', '014', '028', '040'], '048': ['012', '016', '030', '042'],
  '096': ['050', '060', '064', '068', '072', '092', '080', '084'], '098': ['052', '062', '066', '070', '074', '094', '082', '086'],
  '142': ['120', '124', '126', '130', '132', '134', '136', '137', '140'], '176': ['156', '164', '166', '172', '173', '175', '174'] });
TOTAUX_A['110'] = [...TOTAUX_A['044'], ...TOTAUX_A['096']]; TOTAUX_A['112'] = [...TOTAUX_A['048'], ...TOTAUX_A['098']];
TOTAUX_A['180'] = [...TOTAUX_A['142'], '154', ...TOTAUX_A['176']];

/** lot A26j-9 : ce que la liasse lue dit d'une case à 0 : 'montant' (un code de la rangée, ou l'an dernier au passif, non nul ; gagne sur un
 * code illisible), 'non-lue' (un code non lu), 'vide' (tout lu à 0). rangees null = passif, une case avec sa colonne de l'an dernier
 * @param {any} lu @param {string[][]|null} rangees @param {string} k */
export function etatRangee(lu, rangees, k) {
  const rg = rangees ? rangees.find((x) => x.includes(k)) : [k]; if (!rg) return 'non-lue';
  const autres = rangees ? (lu.suites || {})[rg[0]] || [] : [(lu.n1 || {})[k] ?? 0];
  if ([...rg.map((c) => lu.cases[c] ?? 0), ...autres].some((v) => v !== 0)) return 'montant';
  return rg.some((c) => lu.cases[c] === undefined || (lu.illisibles || []).includes(c)) ? 'non-lue' : 'vide';
}

/**
 * @param {{ an: number, fec: any[], journauxOuverture: string[], regles: any, b: any,
 *   pages: Record<string, string>|null, prec39c: string|null, accuseOk: boolean, plusRecentes?: string[], precN1?: any, prets?: { prets: any[], tableaux: any[], lus: Record<string, any>, quotesParts: Record<string, any>, horsBilan?: any, choix?: any } | null }} e
 *   b = résultat de liasse2033B (cases et etat39c) ; pages = textes des pages du juge ('2033-A', '2033-C', '2033-D', '39C') ;
 *   prec39c = page 39 C de la plaquette de l'an dernier (null = non lue) ; precN1 = plaquette de l'an dernier rangée (base-juge-liasse-prec, null = non rangée) ; prets (lot 30) = config des prêts et tableaux lus (case 156)
 */
export function liasseEntiere({ an, fec, journauxOuverture, regles, b, pages, prec39c, accuseOk, plusRecentes = [], precN1 = null, prets = null }) {
  const comptesFec = comptesDuFec(fec, an, journauxOuverture);
  const r = /** @type {any} */ (liasseIS({ comptes: comptesFec, erreurs: [] }, { regles }));
  if (!r.a || !r.c || !r.d) return { cases: [], compte: {}, lus: null, erreurs: (r.erreurs || ['liasse du FEC non calculée']).slice(0, 10) };
  const p = pages || {};
  const jA = lireLignesCodes(p['2033-A'] || '', RANGEES_ACTIF), jP = lireColonnes(p['2033-A'] || '', CODES_PASSIF), jR = lireRenvois(p['2033-A'] || '', CODES_RENVOIS);
  const jC = lireLignesCodes(p['2033-C'] || '', RANGEES_2033C), jD = lireLignesCodes(p['2033-D'] || '', RANGEES_2033D);
  const j39 = lire39C(p['39C'] || ''), j39p = prec39c ? lire39C(prec39c) : null;
  const B = Object.fromEntries((b.cases || []).map((/** @type {any} */ x) => [x.case, x]));
  /** @type {any[]} */ const out = [];
  /**
   * @param {string} formulaire @param {string} code @param {number|null} cab @param {{ cases: Record<string, number>, illisibles: string[] }} lu
   * @param {string[]} st @param {any[]} causes @param {string} [jcode] @param {any} [det] détail joint à la case
   */
  const ajouter = (formulaire, code, cab, lu, st, causes, jcode = code, det = {}) => {
    const j = jcode in lu.cases ? lu.cases[jcode] : null, s = [...st];
    if (j === null || lu.illisibles.includes(jcode)) s.push('illisible');
    else if (!accuseOk || plusRecentes.length) s.push('juge-a-verifier');
    else if (cab !== null && j !== cab) s.push('correspondance-a-verifier');
    out.push({ formulaire, case: code, cabinet: cab, juge: j, statut: pire(s), causes: causes.slice(0, 30), nb_causes: causes.length, ...det });
  };
  const v = (/** @type {Record<string, number>} */ o, /** @type {string} */ k) => o[k] || 0;
  // contrôles des totaux lus (arrondis : 1 € par terme)
  const egal = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ n) => Math.abs(x - y) <= Math.ceil(n / 2);
  /** @param {any} lu @param {string} k @param {number} attendu @param {number} n */
  const ctlLu = (lu, k, attendu, n) => { if (k in lu.cases && !egal(lu.cases[k], attendu, n)) lu.illisibles.push(k); };

  // ---- 2033-A ----
  const A = { ...r.a.cases };
  const a = jA.cases, pa = jP.cases;
  ctlLu(jA, '044', v(a, '010') + v(a, '014') + v(a, '028') + v(a, '040'), 4); ctlLu(jA, '048', v(a, '012') + v(a, '016') + v(a, '030') + v(a, '042'), 4);
  ctlLu(jA, '096', ['050', '060', '064', '068', '072', '092', '080', '084'].reduce((t, k) => t + v(a, k), 0), 8);
  ctlLu(jA, '098', ['052', '062', '066', '070', '074', '094', '082', '086'].reduce((t, k) => t + v(a, k), 0), 8);
  ctlLu(jA, '110', v(a, '044') + v(a, '096'), 2); ctlLu(jA, '112', v(a, '048') + v(a, '098'), 2);
  ctlLu(jP, '142', ['120', '124', '126', '130', '132', '134', '136', '137', '140'].reduce((t, k) => t + v(pa, k), 0), 9);
  ctlLu(jP, '176', ['156', '164', '166', '172', '173', '175', '174'].reduce((t, k) => t + v(pa, k), 0), 7);
  ctlLu(jP, '180', v(pa, '142') + v(pa, '154') + v(pa, '176'), 3);
  ctlLu(jP, '180', v(a, '110') - v(a, '112'), 2);
  const sansCompte51 = !(fec || []).some((l) => /^5[13]/.test(String(l && l.compte)));
  /** @type {Record<string, string[]>} */ const prefA = {};
  for (const x of regles.bilan || []) (prefA[x.case] || (prefA[x.case] = [])).push(...x.p);
  // relecture lot 34 : le résultat (136) n'est jamais « sans écriture » (il vient des comptes 6 et 7) ; passif : colonne N-1 lue à 0 ;
  // un compte de bilan (classes 1 à 5) sans case au FEC empêche toute preuve à 0 sur la 2033-A (actif ou passif non classé)
  // relecture 3 : calculé ici (pas sur le texte des erreurs de liasseIS) et même pour un compte soldé à 0 dans l'exercice
  const prefBilan = (regles.bilan || []).flatMap((/** @type {any} */ x) => x.p.map(String));
  const touches = Object.keys(comptesFec).filter((n) => comptesFec[n].lignes || comptesFec[n].debit || comptesFec[n].credit);
  // relecture 6 : toute erreur de classement de liasseIS (ex. compte 58 créditeur, règle « débiteurs » seule) bloque aussi
  const sansCase = (r.erreurs || []).length > 0 || touches.some((n) => /^[1-5]/.test(n) && !prefBilan.some((q) => n.startsWith(q)));
  // relecture 2 : aucune preuve « sans écriture » si le FEC n'a aucune ligne de l'exercice (source manquante ou exercice décalé),
  // si une ligne de l'exercice n'est pas en centimes entiers (ignorée par comptesDuFec), ou si un compte de bilan est sans case
  const lignesAn = (fec || []).filter((l) => l && String(l.date || '').startsWith(`${an}-`));
  // relecture 3 : une ligne du FEC hors de l'année civile (exercice décalé) = exercice non lu en entier, aucune preuve
  const preuveOk = !sansCase && lignesAn.length > 0 && lignesAn.length === (fec || []).length && lignesAn.every((l) => Number.isInteger(l.debit) && Number.isInteger(l.credit) && /^\d{3,}$/.test(String(l.compte)));
  // actif : la rangée lue ne doit porter aucun montant non nul après ses deux codes (colonnes net N et N-1 du bilan déposé)
  // relecture 5 : et chaque code de la rangée lu à 0 (un montant seul en bout de rangée est rangé dans le 2e code)
  const rangeeNulle = (/** @type {any} */ lu, /** @type {string[][]} */ rangees, /** @type {string} */ k) => {
    const rg = rangees.find((x) => x.includes(k));
    return !rg || (rg.every((c) => lu.cases[c] === 0) && !(lu.suites[rg[0]] || []).some((/** @type {number} */ x) => x !== 0));
  };
  const actifVide = (/** @type {string} */ k) => rangeeNulle(jA, RANGEES_ACTIF, k);
  const n1Zero = (/** @type {string} */ k) => !CODES_PASSIF.includes(k) || (!jP.illisibles.includes(k) && ((jP.n1 || {})[k] ?? 0) === 0); // N-1 vide = 0, comme la colonne N
  const intacte = (/** @type {string} */ k) => k !== '136' && (k in TOTAUX_A ? TOTAUX_A[k].every(intacte) : k in prefA && sansEcriture(comptesFec, prefA[k]) && n1Zero(k) && actifVide(k));
  const soldes = Object.fromEntries(Object.entries(comptesFec).map(([c, x]) => [c, x.credit - x.debit]));
  const natures = naturesDuFec(fec, an, journauxOuverture); // lot A22d : nature de chaque écriture de l'exercice
  // lot A22c : raison tirée des comptes de la case (ouverture et écritures de l'exercice à part) ; case calculée : raisonsDesCases
  const causesA = (/** @type {string} */ k, /** @type {number} */ cab, /** @type {string[]} */ sauf = []) => {
    const comptes = ((r.a.details || {})[k] || []).map((/** @type {any} */ x) => String(x.num)).filter((/** @type {string} */ n) => !sauf.includes(n));
    if (sauf.length && !comptes.length) return [];
    if (`2033-A|${k}` in COMPOSANTES && !(k === '136' && comptes.length)) return [];
    return causesBilan({ montant: cab, comptes, touches: touches.filter((n) => (prefA[k] || []).some((q) => n.startsWith(String(q)))), fec: comptesFec, complet: preuveOk, rangee: CODES_PASSIF.includes(k) ? etatRangee(jP, null, k) : etatRangee(jA, RANGEES_ACTIF, k), natures });
  };
  for (const [k, cab] of Object.entries(A)) {
    if (!/^\d{3}$/.test(k)) continue;
    const vide = preuveOk && cab === 0 && intacte(k);
    // lot 30 : capital restant dû lu sur chaque tableau de prêt contre le solde de ses comptes 164 (le pire statut gagne)
    // lot A22d : un solde contrôlé sur un tableau n'est plus dit « ouverture » ni « écritures » : ses comptes sortent des raisons générales
    const ctl = /** @type {any[]} */ (k === '156' && prets ? controlePrets({ an, ...prets, soldes }) : []), controles = ctl.some((x) => Number.isInteger(x.ecart)) ? ctl.flatMap((x) => x.comptes.map(String)) : [];
    const st = [vide ? 'lu-cabinet' : 'a-prouver'], cs = /** @type {any[]} */ (vide ? [SANS_ECRITURE] : causesA(k, cab, controles));
    if (k === '136' && B['310']) { st.push(B['310'].statut); if (k in pa && B['310'].juge !== null && pa[k] !== B['310'].juge) { st.push('controle-different'); cs.push({ cause: 'résultat du bilan (136) ≠ résultat du compte de résultat (310) lus' }); } }
    if (k === '156') {
      if (!ctl.length && !vide) cs.push({ cause: prets ? 'aucun prêt au classement (config/classement.json › prets) : case 156 non contrôlée' : 'prêts non fournis au contrôle : case 156 non contrôlée' });
      for (const x of ctl) { st.push(x.statut); cs.push(x); }
    }
    if (k === '084' && sansCompte51 && v(a, '084') !== 0) { st.push('controle-different'); cs.push({ cause: 'disponibilités lues alors que le FEC n’a aucun compte de banque (comptes bancaires mixtes)' }); }
    if (k === '180' && Math.abs(v(A, '110') - v(A, '112') - v(A, '180')) > 1) { st.push('controle-different'); cs.push({ cause: 'bilan calculé déséquilibré (110 − 112 ≠ 180)' }); }
    const lu = CODES_PASSIF.includes(k) ? jP : k === '182' ? jR : jA;
    ajouter('2033-A', k, cab, lu, st, cs);
  }
  for (const k of CODES_RENVOIS.filter((x) => x !== '182')) {
    // action 27 : dettes à plus d'un an lues sur les tableaux de prêt ; prouvée seulement si tout est lu et égal à la case déposée
    const d = k === '195' && prets ? dettesPlusUnAn({ an, ...prets, soldes, case156: jP.illisibles.includes('156') ? null : jP.cases['156'] ?? null, fecComplet: preuveOk }) : null, lu195 = '195' in jR.cases ? jR.cases['195'] : null;
    const st = d ? d.prets.map((x) => x.statut).filter((x) => x !== 'hors-bilan') : ['lu-cabinet'], cs0 = /** @type {any[]} */ (d ? [...d.prets] : [{ cause: 'renvoi non calculé depuis le FEC (échéancier ou détail non rangé)' }]);
    let det = {}, cs = cs0;
    if (d) {
      const ecart = lu195 === null ? null : lu195 - Math.round(d.total_lu / 100), ok = d.total !== null && preuveOk;
      if (!ok) { st.push('a-prouver'); cs.push({ cause: d.autres.length ? `échéance non lue pour ${d.autres.join(', ')} (emprunts ou comptes d’associés créditeurs)` : !d.prets.length ? 'aucun prêt au classement : case non contrôlée' : d.total === null ? 'total partiel : au moins un prêt à prouver ; l’écart affiché (en euros) est donc provisoire' : 'FEC de l’exercice incomplet : autres dettes non contrôlées' }); }
      if (ok && ecart) { st.push('controle-different'); cs.push({ cause: 'case déposée ≠ capital à plus d’un an des tableaux de prêt : cause du cabinet à prouver' }); }
      det = { prouve_centimes: ok && ecart === 0 ? d.total : null, total_lu_centimes: d.total_lu, ecart_euros: ecart, complet: ok };
    }
    if (k === '195' && k in jR.cases && '176' in pa && jR.cases[k] > pa['176']) { st.push('controle-different'); cs.push({ cause: 'dettes à plus d’un an (195) supérieures au total des dettes (176) lus sur la liasse déposée' }); }
    if (k === '195' && d) {
      // lot A22d : raisons de l'écart avant les prêts lus ; prêt hors du bilan : même phrase aux cases 156 et 195 ; 156 : synthèse prêt par prêt
      const interets = new Set(((B['294'] || {}).prets || []).filter((/** @type {any} */ x) => (x.ecritures || []).length).map((/** @type {any} */ x) => x.pret));
      cs = [...cs.filter((x) => !x.pret), ...cs.filter((x) => x.pret)].map((x) => (x.statut === 'hors-bilan' ? horsBilan(x, interets.has(x.pret)) : x));
      const x156 = out.find((x) => x.formulaire === '2033-A' && x.case === '156'), hors = cs.filter((x) => x.statut === 'hors-bilan'), r156 = x156 && raisonsEmprunts(x156.causes, hors);
      if (r156) Object.assign(x156, { causes: r156.slice(0, 30), nb_causes: r156.length });
    }
    ajouter('2033-A', k, null, jR, st, cs, k, det);
  }

  // ---- 2033-C ----
  const C = r.c, c = jC.cases;
  const ligneC = (/** @type {string[]} */ q, /** @type {number} */ s) => ctlLu(jC, q[3], v(c, q[0]) + s * (v(c, q[1]) - v(c, q[2])), 3);
  for (const q of RANGEES_2033C) ligneC(q, 1);
  for (let i = 0; i < 4; i++) {
    ctlLu(jC, String(490 + 2 * i), RANGEES_2033C.slice(0, 9).reduce((t, q) => t + v(c, q[i]), 0), 9);
    ctlLu(jC, String(570 + 2 * i), RANGEES_2033C.slice(10, 18).reduce((t, q) => t + v(c, q[i]), 0), 9);
  }
  /** @type {Set<string>} */ const videsC = new Set();
  const rangsC = (regles.immobilisations || []).map((/** @type {any} */ x) => ({ codes: [...x.brut, ...(x.amort || [])], vide: sansEcriture(comptesFec, [...x.p, ...(x.pa || [])]) }));
  // relecture 4 : un compte 20 à 28 touché qu'aucune rangée ne capte (216, 2816…) est forcément dans une rangée de la vraie 2033-C,
  // on ne sait pas laquelle : aucune rangée n'est prouvée
  const capteC = (regles.immobilisations || []).flatMap((/** @type {any} */ x) => [...x.p, ...(x.pa || [])].map(String));
  const horsRangee = touches.some((n) => /^2[0-8]/.test(n) && !capteC.some((q) => n.startsWith(q)));
  if (!horsRangee) for (const x of rangsC) if (x.vide) x.codes.forEach((k) => videsC.add(k));
  // relecture 3 : totaux seulement si AUCUN compte d'immobilisation ou d'amortissement (20 à 28) n'est touché (216, 2816… sans rangée)
  if (rangsC.length && rangsC.every((x) => x.vide) && !touches.some((n) => /^2[0-8]/.test(n))) for (let i = 0; i < 4; i++) { videsC.add(String(490 + 2 * i)); videsC.add(String(570 + 2 * i)); }
  // lot AOUV : colonne début (ouverture = bilan de l'an dernier) ; FEC sans à-nouveaux ou compte 20 à 28 hors rangée : rien d'égal
  const n1 = finsN1(precN1, an), avecAN = (fec || []).some((l) => l && journauxOuverture.includes(l.journal) && String(l.date || '').startsWith(`${an}-`));
  const raisonFec = horsRangee ? 'compte 20 à 28 hors rangée : ouverture du FEC non ventilée par rangée' : !avecAN ? 'FEC de l’exercice sans à-nouveaux (ouverture absente)' : null;
  /** @type {Record<string, string>} */ const finalDebut = {};
  /** lot A22c : raison d'une case de la 2033-C ; colonne de la case, comptes de sa rangée @param {string} k @param {number} cab */
  const causesC = (k, cab) => {
    const q = RANGEES_2033C.find((x) => x.includes(k)) || [], i = q.indexOf(k), amort = Number(q[3]) >= 499, total = ['490', '570'].includes(q[0]);
    const hors = total && horsRangee ? [{ cause: 'compte d’immobilisation ou d’amortissement hors de toute rangée : total incomplet' }] : [];
    if (`2033-C|${k}` in COMPOSANTES) return hors;
    const ns = touches.filter((n) => { const l = ligneImmobilisation(n, regles.immobilisations || []); return total ? !!l && (l.type === 'amort') === amort : !!l && l.cases.includes(k); });
    if (i === 0 && cab) return raisonsOuverture(ns.filter((n) => /** @type {any} */ (comptesFec[n]).ouverture.debit !== /** @type {any} */ (comptesFec[n]).ouverture.credit)); // lot A22d
    const o = (/** @type {string} */ n, /** @type {string} */ sens) => (/** @type {any} */ (comptesFec[n]))[sens] !== (/** @type {any} */ (comptesFec[n].ouverture))[sens];
    return causesImmo({ montant: cab, colonne: i, amort, touches: cab ? ns.filter((n) => o(n, (i === 1) === amort ? 'credit' : 'debit')) : ns, complet: preuveOk, rangee: etatRangee(jC, RANGEES_2033C, k), hors: horsRangee, natures });
  };
  for (const [k, cab] of Object.entries(C)) {
    const vide = preuveOk && cab === 0 && videsC.has(k) && rangeeNulle(jC, RANGEES_2033C, k);
    const st = ['lu-cabinet'], cs = /** @type {any[]} */ (vide ? [SANS_ECRITURE] : causesC(k, cab));
    const o = k in n1.debuts ? jugerOuvertureN1({ debut: k in c && !jC.illisibles.includes(k) ? c[k] : cab, ouverture: cab, finN1: n1.fins[k] ?? null, raisonN1: n1.raison(k), raisonFec, statut: st[0] }) : null;
    if (o) { st[0] = o.statut; if (o.cause) { if (o.statut === 'ouverture-n-1') cs.push(o.cause); else cs.unshift(o.cause); } st.push(...(RANGEES_DES_TOTAUX[k] || []).map((x) => finalDebut[x] || 'a-prouver')); }
    const lien = /** @type {Record<string, [string, number|null|undefined]>} */ ({ 572: ['254', B['254'] && B['254'].juge], 496: ['044', a['044']], 576: ['048', a['048']] })[k];
    if (lien && k in c && lien[1] != null && c[k] !== lien[1]) { st.push('controle-different'); cs.push({ cause: `case ${k} lue ≠ case ${lien[0]} lue (${k === '572' ? '2033-B' : '2033-A'})` }); }
    ajouter('2033-C', k, cab, jC, st, cs, k, o ? { ouverture_n1: o.detail } : {});
    if (o) finalDebut[k] = out[out.length - 1].statut;
  }

  // ---- 2033-D (cadre I) ----
  for (const q of RANGEES_2033D) ctlLu(jD, q[3], v(jD.cases, q[0]) + v(jD.cases, q[1]) - v(jD.cases, q[2]), 3);
  /** @type {Set<string>} */ const videsD = new Set();
  const rangsD = (regles.provisions || []).map((/** @type {any} */ x) => ({ codes: x.cases, vide: sansEcriture(comptesFec, x.p) }));
  for (const x of rangsD) if (x.vide) x.codes.forEach((/** @type {string} */ k) => videsD.add(k));
  if (rangsD.length && rangsD.every((x) => x.vide) && !touches.some((n) => /^(14|15|29|39|49|59)/.test(n))) ['680', '682', '684', '686'].forEach((k) => videsD.add(k));
  for (const k of RANGEES_2033D.flat()) {
    const cab = r.d[k] ?? 0, vide = preuveOk && cab === 0 && videsD.has(k) && rangeeNulle(jD, RANGEES_2033D, k);
    ajouter('2033-D', k, cab, jD, ['lu-cabinet'], [vide ? SANS_ECRITURE : { cause: 'provisions du FEC (comptes 14, 15, 29, 39, 49, 59) ; déficits reportables : régime IR, hors liasse (2042 C PRO)' }]);
  }

  // ---- état de suivi 39 C ----
  const e = b.etat39c || {};
  const hPrec = j39p && 'H' in j39p.cases ? j39p.cases.H : null;
  const bCab = e.b ?? null, cCab = e.c ?? 0, gCab = e.g ?? 0;
  const sB = bCab === null ? 'a-prouver' : e.statut_b || 'lu-cabinet';
  const cB = bCab === null ? [{ cause: 'ligne H de l’état 39 C de l’an dernier non lue (plaquette N-1)' }] : [{ cause: 'amortissements non déduits des années d’avant : repris de la ligne H de l’état 39 C de l’an dernier, papier du cabinet seulement ; à refaire année par année (loyers, charges, dotations)' }];
  // contrôle v2 point 8 : ligne H lue sur la plaquette N-1 = ligne B lue sur la plaquette N
  const bLu = 'B' in j39.cases ? j39.cases.B : null, hDiff = hPrec !== null && bLu !== null && hPrec !== bLu;
  if (hDiff) cB.push({ cause: 'ligne B lue ≠ ligne H lue sur la plaquette de l’an dernier' });
  const d = bCab === null ? null : bCab + cCab;
  const st39 = /** @type {Record<string, [number|null, string[], any[]]>} */ ({
    A: [null, ['lu-cabinet'], [{ cause: 'pourcentage de détention lu sur la liasse déposée seulement : titres de propriété (actes d’achat) à relire' }]],
    B: [bCab, [sB, ...(hDiff ? ['controle-different'] : [])], cB],
    C: [cCab, [e.statut_c || 'a-prouver'], [{ cause: 'amortissements non déduits de l’exercice = case 318 de la 2033-B' }]],
    D: [d, [sB, e.statut_c || 'a-prouver'], [{ cause: 'D = B + C' }]],
    E: [null, ['lu-cabinet'], [{ cause: 'limite propre aux structures bailleresses (art. 39 C, II-2) : non calculée' }]],
    F: [null, ['lu-cabinet'], [{ cause: 'limite propre aux structures bailleresses (art. 39 C, II-2) : non calculée' }]],
    G: [gCab, [e.statut_g || 'a-prouver', sB], [{ cause: 'imputation sur le résultat de l’exercice = case 350 de la 2033-B' }]],
    H: [d === null ? null : d - gCab, [sB, e.statut_c || 'a-prouver', e.statut_g || 'a-prouver'], [{ cause: 'H = D − G' }]],
  });
  for (const L of LIGNES_39C) { const [cab, st, cs] = st39[L]; ajouter('39C', `39C-${L}`, cab, j39, st, cs, L); }

  /** @type {Record<string, number>} */ const compte = Object.fromEntries(ORDRE_STATUTS.map((s) => [s, 0]));
  for (const x of out) compte[x.statut]++;
  return { cases: out, compte, lus: { '2033-A': [...jA.illisibles, ...jP.illisibles, ...jR.illisibles], '2033-C': jC.illisibles, '2033-D': jD.illisibles, '39C': j39.illisibles, '39C-N-1': j39p ? j39p.illisibles : null }, erreurs: (r.erreurs || []).slice(0, 10) };
}

/**
 * Documents du juge rangés en base (base-juge-liasse, base-juge-liasse-prec, base-juge-accuse) → accusé lu (date de dépôt = date du
 * nom de la plaquette jugée), pages du juge, entrées fiscales lues (stock 39 C de l'an dernier, régime, annexes).
 * @param {{ an: number, jg: any, jp: any, ja: any }} e
 */
export function lectureDuJuge({ an, jg, jp, ja }) {
  const nomJuge = jg ? String(jg.fichier || '').split('/').pop() || '' : '', dj = nomJuge.match(/^(\d{4})-(\d\d)-(\d\d)/);
  /** @type {any} */ const acc = ja && typeof ja.texte === 'string' ? { ...lireAccuse(ja.texte, an, dj ? `${dj[3]}/${dj[2]}/${dj[1]}` : null), fichier: ja.fichier, sha256: ja.sha256 }
    : { ok: false, causes: [ja && ja.raison ? String(ja.raison) : 'accusé de dépôt pas encore lu par le robot'] };
  const pages = jg && jg.pages && typeof jg.pages === 'object' ? jg.pages : null;
  const p39 = jp && typeof jp.page === 'string' ? lire39C(jp.page) : null;
  const fiscalLu = { ard: p39 && 'H' in p39.cases ? p39.cases.H : null, regime: acc.ok ? acc.regime : null,
    reintegrer: pages ? lireAnnexe(pages.reintegrer || '', /Divers à réintégrer/).total : null, deduire: pages ? lireAnnexe(pages.deduire || '', /Divers à déduire/).total : null };
  return { acc, pages, fiscalLu };
}

/** lot A22b (action 22) : chaque case non prouvée dit sa raison, chaque case chiffrée non nulle est prouvée ou à prouver ; compteurs refaits.
 * 2033-B (liasse2033B) + reste de la liasse (liasseEntiere) + accusé, dans l'objet de la 2033-B @param {any} l @param {any} ent @param {any} acc */
export function fusionnerLiasse(l, ent, acc) {
  const cases = raisonsDesCases([...l.cases, ...ent.cases], l.etat39c), compte = compterStatuts(cases), compte_2033b = compterStatuts(cases.slice(0, l.cases.length));
  return Object.assign(l, { cases, compte, compte_2033b, pages_illisibles: ent.lus || null, ...(ent.erreurs ? { erreurs_liasse: ent.erreurs } : {}),
    accuse: { ok: acc.ok, ...(acc.ok ? { depot: acc.depot, regime: acc.regime, anomalies: acc.anomalies } : {}), causes: acc.causes || [], fichier: acc.fichier || null } });
}

/**
 * Sources de l'étape 3 (lot 28) : prouvée seulement si son jeu actif en faits est complet (aucune ligne à prouver) et égal au FEC
 * (chaque total). @param {any} fx faits (api/_faits.js) ou null @param {any[]} sources @param {number} an
 * @returns {Promise<Record<string, { prouvee: boolean, raison: string }>>}
 */
export async function etatDesSources(fx, sources, an) {
  /** @type {Record<string, { prouvee: boolean, raison: string }>} */ const etat = {};
  for (const src of sources) {
    const ja = fx ? await fx.jeuActif(src.id, an).catch(() => null) : null, jv = ja && ja.valeur;
    const comp = jv && jv.comparaison && typeof jv.comparaison === 'object' ? Object.values(jv.comparaison) : [];
    etat[src.id] = !jv ? { prouvee: false, raison: 'aucun jeu actif en faits pour cet exercice' }
      : !Array.isArray(jv.a_prouver) || jv.a_prouver.length ? { prouvee: false, raison: 'jeu incomplet (lignes à prouver)' }
        : !comp.length || comp.some((/** @type {any} */ x) => !x || x.ecart !== 0) ? { prouvee: false, raison: 'jeu non égal au FEC de ses comptes (ou sans comparaison)' }
          : { prouvee: true, raison: 'jeu complet, égal au FEC' };
  }
  return etat;
}
