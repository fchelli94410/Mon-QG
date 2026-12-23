// Liasse des sociétés à l'impôt sur les sociétés (FCI, Chelsy Invest), régime simplifié : cases 2033-A, B, C, D, F, G et 2065
// à recopier soi-même sur impots.gouv (05/12/2026, failles A01 à A04).
// Source : le FEC de l'année (lu par api/_fec.js) = la comptabilité en partie double tenue par le cabinet.
// Passage des comptes aux cases : config/liasse_is.json (formulaire 2033-SD 2026 et sa notice). Corrections fiscales
// (réintégrations, déductions, pertes d'avant) : config/<société>.json, bloc « liasse », car elles ne sont pas dans le FEC.
// Montants calculés en centimes, cases rendues en euros arrondis. Un compte non classé ou un écart = signalé, jamais un zéro caché.
import { LIASSE_IS, FISCALITE } from './_config.js';
import { eurosFiscaux, millionsFiscaux, nombreFiscal, tauxFiscal, valeurFiscale } from './_fiscalite.js';
import { impotSocietes, reporterDeficits } from './_societe_commun.js';
import { ecartN1Societe } from './_ecart_n1.js'; // 06/12 (DC4) : écart N/N-1

const euros = (c) => Math.round(c / 100);
const commence = (num, pref) => pref.some((p) => num.startsWith(p));
const somme = (o, cles) => cles.reduce((s, k) => s + (o[k] || 0), 0);

// Classe chaque compte du FEC dans une case. → { centimes: {case: c}, details: {case: [{num, lib, montant}]}, nonClasses: [] }
/** @param {Record<string, any>} comptes @param {any[]} regles @param {(num: string) => boolean} garder */
export function classer(comptes, regles, garder) {
  const centimes = {}, details = {}, nonClasses = [];
  for (const [num, c] of Object.entries(comptes).sort(([a], [b]) => a.localeCompare(b))) {
    if (!garder(num)) continue;
    const solde = c.debit - c.credit; // débit moins crédit
    if (!solde) continue;
    const r = regles.find((x) => commence(num, x.p) && (!x.solde || x.solde === 'net' || (x.solde === 'debiteurs' ? solde > 0 : solde < 0)));
    if (!r) { nonClasses.push({ num, lib: c.lib, solde }); continue; }
    const m = r.sens === 'P' ? -solde : solde;
    centimes[r.case] = (centimes[r.case] || 0) + m;
    (details[r.case] || (details[r.case] = [])).push({ num, lib: c.lib, montant: m });
  }
  return { centimes, details, nonClasses };
}

// Tableau 2033-C (immobilisations et amortissements) : début = à-nouveaux, augmentations = débits de l'année, diminutions = crédits.
// Chaque règle donne les 4 codes de cases (début, augmentations, diminutions, fin) ; totaux 490-496 et 570-576.
// Lot C2-2c1 (22/12/2026) : calcul en centimes (centimesAnnexes, source unique, aussi pour liasse-entite) ; les euros arrondis de
// liasseIS sont les mêmes qu'avant (euros(centimes) de la même boucle).
/** ligne d'un compte dans le tableau 2033-C (même priorité que le calcul) @param {string} num @param {any[]} regles */
export function ligneImmobilisation(num, regles) {
  for (const [i, r] of (regles || []).entries()) {
    if (commence(num, r.p) && !/^2[89]/.test(num)) return { i, type: 'brut', cases: r.brut };
    if (r.pa && commence(num, r.pa)) return { i, type: 'amort', cases: /** @type {string[]} */ (r.amort) };
  }
  return null;
}
/** ligne d'un compte dans le cadre I-A de la 2033-D @param {string} num @param {any[]} regles */
export function ligneProvision(num, regles) {
  for (const [i, r] of (regles || []).entries()) if (commence(num, r.p)) return { i, type: 'provision', cases: /** @type {string[]} */ (r.cases) };
  return null;
}
/**
 * Centimes des cases 2033-C cadres I-II et 2033-D cadre I-A. Un compte d'immobilisation est pris par la 1re règle qui le reconnaît,
 * un compte de provision aussi (boucles séparées, comme avant).
 * @param {Record<string, any>} comptes @param {any} regles @returns {{ C: Record<string, number>, D: Record<string, number> }}
 */
export function centimesAnnexes(comptes, regles) {
  /** @type {Record<string, number>} */ const C = {};
  /** @type {Record<string, number>} */ const D = {};
  const ri = regles.immobilisations || [], rp = regles.provisions || [];
  const tb = [0, 0, 0, 0], ta = [0, 0, 0, 0], tp = [0, 0, 0, 0];
  for (const r of ri) { r.brut.forEach((/** @type {string} */ k) => { C[k] = 0; }); if (r.amort) r.amort.forEach((/** @type {string} */ k) => { C[k] = 0; }); }
  for (const r of rp) r.cases.forEach((/** @type {string} */ k) => { D[k] = 0; });
  for (const [num, c] of Object.entries(comptes)) {
    const o = c.ouverture || { debit: 0, credit: 0 };
    const li = ligneImmobilisation(num, ri);
    if (li) {
      const v = li.type === 'brut' ? [o.debit - o.credit, c.debit - o.debit, c.credit - o.credit, c.debit - c.credit] : [o.credit - o.debit, c.credit - o.credit, c.debit - o.debit, c.credit - c.debit];
      v.forEach((x, k) => { C[li.cases[k]] += x; (li.type === 'brut' ? tb : ta)[k] += x; });
    }
    const lp = ligneProvision(num, rp);
    if (lp) {
      const v = [o.credit - o.debit, c.credit - o.credit, c.debit - o.debit, c.credit - c.debit];
      v.forEach((x, k) => { D[lp.cases[k]] += x; tp[k] += x; });
    }
  }
  tb.forEach((v, i) => { C[String(490 + 2 * i)] = v; });
  ta.forEach((v, i) => { C[String(570 + 2 * i)] = v; });
  tp.forEach((v, i) => { D[String(680 + 2 * i)] = v; });
  return { C, D };
}

function immobilisations(comptes, regles) {
  const { C } = centimesAnnexes(comptes, { immobilisations: regles });
  /** @type {Record<string, number>} */ const cases = {}; const mouvements = ['492', '494', '572', '574'];
  for (const r of regles) mouvements.push(r.brut[1], r.brut[2], ...(r.amort ? [r.amort[1], r.amort[2]] : []));
  for (const [k, v] of Object.entries(C)) cases[k] = euros(v);
  return { cases, augmentations: euros(C['492']), mouvements };
}

// 2033-D cadre I (provisions) : même lecture que les amortissements (début, dotations, reprises, fin) ; totaux 680-686.
function provisions(comptes, regles) {
  const { D } = centimesAnnexes(comptes, { provisions: regles || [] });
  /** @type {Record<string, number>} */ const cases = {}; const mouvements = ['682', '684'];
  for (const r of regles || []) mouvements.push(r.cases[1], r.cases[2]);
  for (const [k, v] of Object.entries(D)) cases[k] = euros(v);
  return { cases, mouvements };
}

// Correction fiscale lue dans la configuration : { case, libelle, montant (euros) }. Montant illisible = erreur.
function corrections(liste, nom, erreurs) {
  const parCase = {};
  for (const [i, x] of (liste || []).entries()) {
    if (!x || !/^\d{3}$/.test(String(x.case)) || typeof x.montant !== 'number' || !Number.isFinite(x.montant)) { erreurs.push(`${nom} ligne ${i + 1} illisible (case et montant en euros attendus)`); continue; }
    parCase[x.case] = (parCase[x.case] || 0) + Math.round(x.montant);
  }
  return parCase;
}

// Balance (soldes du grand livre, quand le cabinet n'a pas encore donné le FEC) → même forme que parseFEC.
// lignes : [{ num, lib, ouverture, solde }] en euros, débit positif, crédit négatif. Montant illisible = erreur.
/** @param {any[]} lignes */
export function balanceVersComptes(lignes) {
  const comptes = {}, erreurs = []; let debit = 0, credit = 0;
  for (const [i, l] of (lignes || []).entries()) {
    const num = String(l && l.num || '');
    if (!/^\d{3,}$/.test(num) || typeof l.solde !== 'number' || typeof l.ouverture !== 'number') { erreurs.push(`balance ligne ${i + 1} illisible`); continue; }
    const o = Math.round(l.ouverture * 100), s = Math.round(l.solde * 100);
    const ouv = { debit: Math.max(o, 0), credit: Math.max(-o, 0) };
    const c = { lib: l.lib || '', ouverture: ouv, debit: ouv.debit + Math.max(s - o, 0), credit: ouv.credit + Math.max(o - s, 0) };
    comptes[num] = c; debit += c.debit; credit += c.credit;
  }
  return { comptes, erreurs, equilibre: { debit, credit, ok: debit === credit }, annee: null, depuisBalance: true };
}

const LIGNES_ACTIF = [['010', '012'], ['014', '016'], ['028', '030'], ['040', '042'], ['050', '052'], ['060', '062'], ['064', '066'], ['068', '070'], ['072', '074'], ['092', '094'], ['080', '082'], ['084', '086']];
/**
 * Lot C2-2b1a : montants des cases en CENTIMES (aucun arrondi), source unique pour liasseIS et pour le module de liasse d'une entité (lot 2b1b) :
 * comptes classés (bilan classes 1-5, résultat 6-7, « dont ») et totaux des 2033-A et 2033-B cadre A, 136 = comptes 12 + 310.
 * Un compte à solde nul n'entre dans aucun détail (classer). → { A, B, dontA, dontB, bilan (comptes classés du bilan, avant 136),
 * details: { bilan, resultat, dont, dontResultat }, nonClasses: { bilan, resultat } }
 * @param {Record<string, any>} comptes @param {any} regles
 */
export function centimesIS(comptes, regles) {
  const bil = classer(comptes, regles.bilan, (n) => /^[1-5]/.test(n));
  const res = classer(comptes, regles.resultat, (n) => /^[67]/.test(n));
  const dont = classer(comptes, regles.dont, (n) => /^[1-5]/.test(n));
  const dontR = classer(comptes, regles.dontResultat || [], (n) => /^6/.test(n));
  // 2033-B : compte de résultat. Totaux = total exact en centimes (arrondi par l'appelant).
  /** @type {Record<string, number>} */ const Bc = { ...res.centimes };
  const PROD = ['210', '214', '218', '222', '224', '226', '230'], CHEX = ['234', '236', '238', '240', '242', '244', '250', '252', '254', '256', '262'];
  Bc['232'] = somme(Bc, PROD); Bc['264'] = somme(Bc, CHEX); Bc['270'] = Bc['232'] - Bc['264'];
  Bc['310'] = Bc['232'] + somme(Bc, ['280', '290']) - Bc['264'] - somme(Bc, ['294', '300', '306']);
  // 2033-A : bilan
  /** @type {Record<string, number>} */ const Ac = { ...bil.centimes };
  Ac['136'] = (Ac['136'] || 0) + Bc['310']; // résultat de l'exercice : comptes 12 + produits − charges
  Ac['044'] = somme(Ac, ['010', '014', '028', '040']); Ac['048'] = somme(Ac, ['012', '016', '030', '042']);
  Ac['096'] = somme(Ac, ['050', '060', '064', '068', '072', '092', '080', '084']); Ac['098'] = somme(Ac, ['052', '062', '066', '070', '074', '094', '082', '086']);
  Ac['110'] = Ac['044'] + Ac['096']; Ac['112'] = Ac['048'] + Ac['098'];
  Ac['142'] = somme(Ac, ['120', '124', '126', '130', '132', '134', '136', '137', '140']);
  Ac['176'] = somme(Ac, ['156', '164', '166', '172', '173', '175', '174']);
  Ac['180'] = Ac['142'] + (Ac['154'] || 0) + Ac['176'];
  return { A: Ac, B: Bc, dontA: dont.centimes, dontB: dontR.centimes, bilan: bil.centimes,
    details: { bilan: bil.details, resultat: res.details, dont: dont.details, dontResultat: dontR.details }, nonClasses: { bilan: bil.nonClasses, resultat: res.nonClasses } };
}

/**
 * @param {any} fec résultat de parseFEC (ou de balanceVersComptes) (comptes avec à-nouveaux)
 * @param {{ fiscal?: any, societe?: any, regles?: any }} [opts]
 */
export function liasseIS(fec, { fiscal = null, societe = null, regles = LIASSE_IS } = {}) {
  const erreurs = [], points = [], controles = [];
  if (!fec || !fec.comptes) return { erreurs: ['FEC absent ou illisible'] };
  const comptes = fec.comptes;
  for (const e of fec.erreurs || []) erreurs.push(e);
  const { A: Ac, B: Bc, dontA, dontB, bilan, details, nonClasses } = centimesIS(comptes, regles);
  for (const x of [...nonClasses.bilan, ...nonClasses.resultat]) erreurs.push(`compte ${x.num} « ${x.lib} » (solde ${(x.solde / 100).toFixed(2)} €) : aucune case prévue dans config/liasse_is.json`);
  const bil = { centimes: bilan, details: details.bilan, nonClasses: nonClasses.bilan }, res = { details: details.resultat, nonClasses: nonClasses.resultat }, dont = { centimes: dontA, details: details.dont };
  const PROD = ['210', '214', '218', '222', '224', '226', '230'], CHEX = ['234', '236', '238', '240', '242', '244', '250', '252', '254', '256', '262'];
  const B = {};
  for (const k of [...PROD, '232', ...CHEX, '264', '270', '280', '290', '294', '300', '306', '310']) B[k] = euros(Bc[k] || 0);
  for (const [k, v] of Object.entries(dontB)) B[k] = euros(v);

  // 2033-A : bilan (colonne 1 brut, 2 amortissements, 3 net ; passif en net)
  const PASSIF = ['120', '124', '126', '130', '132', '134', '136', '137', '140', '154', '156', '164', '166', '172', '173', '175', '174'];
  const A = {};
  for (const [b, a] of [...LIGNES_ACTIF, ['044', '048'], ['096', '098'], ['110', '112']]) { A[b] = euros(Ac[b] || 0); A[a] = euros(Ac[a] || 0); }
  for (const k of [...PASSIF, '142', '176', '180']) A[k] = euros(Ac[k] || 0);
  const net = Object.fromEntries([...LIGNES_ACTIF, ['044', '048'], ['096', '098'], ['110', '112']].map(([b, a]) => [b, euros((Ac[b] || 0) - (Ac[a] || 0))]));
  for (const [k, v] of Object.entries(dont.centimes)) A[k] = euros(v);

  // 2033-C : immobilisations
  const C = immobilisations(comptes, regles.immobilisations);
  A['182'] = C.augmentations;

  // 2033-B cadre B : résultat fiscal ; corrections fiscales venues de la configuration
  if (!fiscal) points.push({ titre: 'Corrections fiscales à saisir', detail: 'Aucune réintégration ni déduction saisie (bloc « liasse » de la configuration) : le résultat fiscal ci-dessous est le résultat comptable plus l’impôt sur les sociétés.' });
  const rein = corrections(fiscal && fiscal.reintegrations, 'réintégration', erreurs);
  const ded = corrections(fiscal && fiscal.deductions, 'déduction', erreurs);
  B['312'] = Math.max(0, B['310']); B['314'] = Math.max(0, -B['310']);
  for (const k of ['316', '318', '322', '330']) B[k] = rein[k] || 0;
  // L'impôt sur les sociétés (comptes 695 à 698) n'est pas déductible : réintégré ligne 324 (notice). Les réductions et
  // crédits d'impôt passés en produit (699, ex. mécénat) ne sont pas imposables : déduits ligne 350, comme sur la liasse
  // Chelsy 2025 (« MEC-Réduction d'impôt mécénat 600 » dans les divers à déduire).
  const impotCharge = Object.entries(comptes).filter(([n]) => /^69[5-8]/.test(n)).reduce((t, [, c]) => t + c.debit - c.credit, 0);
  const impotProduit = Object.entries(comptes).filter(([n]) => n.startsWith('699')).reduce((t, [, c]) => t + c.credit - c.debit, 0);
  B['324'] = euros(impotCharge) + (rein['324'] || 0);
  B['342'] = ded['342'] || 0; B['350'] = euros(impotProduit) + (ded['350'] || 0);
  const autoDetail = { 324: euros(impotCharge), 350: euros(impotProduit) };
  const inconnues = [...Object.keys(rein).filter((k) => !['316', '318', '322', '324', '330'].includes(k)), ...Object.keys(ded).filter((k) => !['342', '350'].includes(k))];
  for (const k of inconnues) erreurs.push(`case ${k} : correction fiscale non prise en charge (cases 316, 318, 322, 324, 330, 342, 350)`);
  const fiscalRes = B['310'] + somme(B, ['316', '318', '322', '324', '330']) - somme(B, ['342', '350']);
  B['352'] = Math.max(0, fiscalRes); B['354'] = Math.max(0, -fiscalRes);
  const stock = fiscal && typeof fiscal.deficitsAvant === 'number' ? Math.round(fiscal.deficitsAvant) : null;
  if (stock === null) points.push({ titre: 'Pertes des années d’avant inconnues', detail: 'Saisir « deficitsAvant » (ligne 870 de la 2033-D de l’an dernier) dans le bloc « liasse » : sans elle, aucune perte ancienne n’est déduite.' });
  const rep = reporterDeficits(stock || 0, fiscalRes);
  B['360'] = stock || 0; B['360_imputes'] = rep.imputes;
  B['370'] = rep.imposable; B['372'] = B['354'];
  const P = provisions(comptes, regles.provisions);
  const D = { ...P.cases, 982: stock || 0, 983: rep.imputes, 984: (stock || 0) - rep.imputes, 860: B['354'], 870: rep.fin };

  // 2065 : récapitulation (cadre C) et impôt
  const plafond = FISCALITE.impotSocietes.plafondTauxReduit;
  const d2065 = { beneficeTauxReduit: Math.min(rep.imposable, plafond), beneficeTauxNormal: Math.max(0, rep.imposable - plafond), deficit: B['354'], impot: impotSocietes(rep.imposable) };
  // Relevé de solde 2572 : impôt − réductions et crédits d'impôt (mécénat…, reportables 5 ans) − acomptes versés
  const reds = (fiscal && fiscal.reductions) || [];
  const totalRed = reds.reduce((t, r) => t + (typeof r.montant === 'number' ? Math.round(r.montant) : 0), 0);
  const imputees = Math.min(d2065.impot, totalRed);
  const acomptes = fiscal && typeof fiscal.acomptes === 'number' ? Math.round(fiscal.acomptes) : null;
  if (acomptes === null) points.push({ titre: 'Acomptes d’impôt inconnus', detail: `Saisir « acomptes » (versés dans l’année, 0 si l’impôt de l’an dernier était sous ${eurosFiscaux('acomptesIS', 'seuil')}) : sans eux, le solde à payer n’est pas calculé.` });
  const d2572 = { impot: d2065.impot, reductions: reds, reductionsImputees: imputees, reductionsReportees: totalRed - imputees, acomptes, solde: acomptes === null ? null : d2065.impot - imputees - acomptes };
  const ecartRed = totalRed - euros(impotProduit);
  if (totalRed || impotProduit) controles.push({ nom: 'Réductions d’impôt saisies = compte 699', ok: ecartRed === 0, detail: ecartRed ? `écart ${ecartRed} € entre les réductions saisies et le compte 699` : '' });
  if (rep.imposable > 0) points.push({ titre: `Taux réduit de ${tauxFiscal('impotSocietes', 'tauxReduit')}`, detail: `Pris sur les ${nombreFiscal('impotSocietes', 'plafondTauxReduit')} premiers euros : la société doit être détenue à ${tauxFiscal('impotSocietes', 'partPersonnesPhysiques')} au moins par des personnes physiques et faire moins de ${millionsFiscaux('impotSocietes', 'chiffreAffairesMax')} de chiffre d’affaires.` });

  // 2065 bis : cadre H (SARL : parts de chaque associé et sommes versées au gérant, comptes 644) et cadre G (distributions)
  const remun = euros(Object.entries(comptes).filter(([n]) => n.startsWith('644')).reduce((t, [, c]) => t + c.debit - c.credit, 0));
  const assoc = (societe && societe.capital && societe.capital.associes) || [];
  const d2065bis = { H: assoc.map((x) => ({ nom: x.nom, parts: x.parts, remuneration: x.gerant ? remun : 0 })),
    distributions: fiscal && typeof fiscal.distributions === 'number' ? Math.round(fiscal.distributions) : null };
  if (remun && !assoc.some((x) => x.gerant)) points.push({ titre: '2065 bis : gérant à indiquer', detail: `${remun} € versés au gérant (comptes 644) : marquer l’associé gérant (« gerant »: true) dans la configuration.` });
  if (d2065bis.distributions === null) points.push({ titre: '2065 bis : dividendes', detail: 'Saisir « distributions » (dividendes versés dans l’année, 0 si aucun) dans le bloc « liasse ».' });

  // Contrôles : zéro écart sans cause écrite
  const ecartBilan = Ac['110'] - Ac['112'] - Ac['180']; // en centimes : nul si le FEC est équilibré et tous les comptes classés
  controles.push({ nom: 'Actif net = passif (110 − 112 = 180)', ok: ecartBilan === 0, detail: ecartBilan ? `écart ${(ecartBilan / 100).toFixed(2)} € : compte sans case ou FEC déséquilibré` : '' });
  controles.push({ nom: 'Résultat du bilan = résultat du compte de résultat (136 = 310)', ok: Ac['136'] - (bil.centimes['136'] || 0) === Bc['310'] && A['136'] === B['310'], detail: A['136'] === B['310'] ? '' : `écart ${A['136'] - B['310']} € : comptes 12 non soldés (résultat d’une autre année ?)` });
  controles.push({ nom: 'FEC équilibré', ok: !!(fec.equilibre && fec.equilibre.ok), detail: fec.equilibre && !fec.equilibre.ok ? 'débit ≠ crédit' : '' });
  controles.push({ nom: 'Tous les comptes ont une case', ok: !bil.nonClasses.length && !res.nonClasses.length, detail: `${bil.nonClasses.length + res.nonClasses.length} compte(s) sans case` });
  controles.push({ nom: 'Pertes reportées (2033-D) : 982 − 983 + 860 = 870', ok: D[982] - D[983] + D[860] === D[870], detail: '' });

  // 2033-F (capital) et 2033-G (filiales) : lus dans la configuration de la société
  const F = societe && societe.capital ? societe.capital : null;
  const G = societe && societe.filiales ? societe.filiales : null;
  if (!F) points.push({ titre: '2033-F à compléter', detail: `Associés détenant ${tauxFiscal('formulairesRSI', 'partMinimum')} ou plus du capital : à saisir dans la configuration (bloc « societe.capital »).` });
  if (!G) points.push({ titre: '2033-G à compléter', detail: `Sociétés détenues à ${tauxFiscal('formulairesRSI', 'partMinimum')} ou plus : à saisir dans la configuration (bloc « societe.filiales »).` });

  // 05/12 (audit 10, m1) : une balance ne donne que les soldes (ouverture, fin) : un achat et une cession de la même année
  // se compensent. Augmentations / diminutions (et dotations / reprises) = variations nettes → « à vérifier », jamais à recopier tel quel.
  const aVerifier = fec.depuisBalance ? [...new Set([...C.mouvements, ...P.mouvements, '182'])] : [];
  if (aVerifier.length) points.unshift({ titre: 'Augmentations / diminutions nettes calculées depuis la balance — à vérifier avec le détail des immobilisations', detail: 'La balance ne donne que les soldes de début et de fin : un achat et une vente (ou une dotation et une reprise) de la même année se compensent. Les cases marquées « à vérifier » (2033-C augmentations et diminutions, 2033-D dotations et reprises, case 182) sont à contrôler avec le tableau des immobilisations du cabinet avant de les recopier.' });
  points.push({ titre: 'Totaux arrondis', detail: 'Chaque total est le total exact arrondi à l’euro, comme sur la liasse du cabinet : il peut différer d’1 € de la somme des lignes arrondies.' });
  return { annee: fec.annee || null, corrections: { reintegrations: (fiscal && fiscal.reintegrations) || [], deductions: (fiscal && fiscal.deductions) || [], automatiques: autoDetail }, a: { cases: A, net, details: { ...bil.details, ...dont.details } }, b: { cases: B, details: res.details }, c: C.cases, d: D, f: F, g: G, d2065, d2065bis, d2572,
    controles, points, erreurs, aVerifier };
}

// Liasse d'une société pour une année : le FEC de l'année (OneDrive) s'il est lu et juste ; sinon la balance saisie dans
// la configuration (soldes du grand livre) ; sinon rien, avec la raison. cfg = config/fci.json ou config/chelsy.json.
// 05/12 (audit 10, M2) : fecAnnee rend { nonLu, erreur } quand OneDrive est en panne (ou sans connexion) : jamais « pas de FEC »
// (il existe peut-être) ni « ✅ Tous les contrôles passent » sur la balance prise en silence → nonLu + alerte (bandeau orange).
export const FEC_NON_LU = 'FEC non lu (OneDrive en panne) — rien n’est sûr';
// 05/12 (audit 11, M3) : FEC TROUVÉ mais illisible (format refusé, 4xx, .zip) : même bandeau orange, autre cause, autre conseil
export const FEC_ILLISIBLE = 'FEC trouvé mais illisible — rien n’est sûr';
// 06/12 (DC4) : chaque poste de N comparé à N-1 (api/_ecart_n1.js). N-1 = « precedent » (liasse N-1 déjà calculée, par exemple
// depuis le FEC N-1) sinon la balance N-1 de la configuration. Compte de résultat : écart non expliqué = contrôle rouge ; bilan et
// impôt : points « à vérifier ». Sans N-1 : un point le dit (et pourquoi), jamais un « ✅ » muet. Année en cours : à la clôture.
/** @param {any} r @param {any} cfg @param {number} an @param {{ entite?: string, precedent?: any, explications?: any[], raisonN1?: string | null }} o */
function avecEcartN1(r, cfg, an, { precedent = null, ...o } = {}) {
  if (!r || !r.a) return r;
  const balN1 = cfg && cfg.liasse && cfg.liasse.annees && cfg.liasse.annees[String(an - 1)];
  const avant = precedent && precedent.a ? precedent : balN1 && balN1.balance && !r.provisoire ? liasseIS(balanceVersComptes(balN1.balance), { fiscal: balN1.fiscal, societe: cfg.societe }) : null;
  return ecartN1Societe(r, avant, an, o);
}

/** @param {any} cfg @param {number} an @param {any} fec résultat de fecAnnee (null si absent, { nonLu } si OneDrive en panne) @param {any} [tenue] comptaTenue (api/_ecritures.js) @param {{ entite?: string, precedent?: any, explications?: any[], raisonN1?: string | null, sansN1?: boolean }} [n1] */
export function liasseSociete(cfg, an, fec, tenue = null, n1 = {}) {
  const r = liasseSocieteBrute(cfg, an, fec, tenue);
  const complet = n1.sansN1 ? r : avecEcartN1(r, cfg, an, n1);
  return complet && complet.a ? { ...complet, seuil2033E: valeurFiscale('formulairesRSI', 'seuil2033E') } : complet; // 23/12 (action 53) : seuil écrit à l'écran, lu dans config/fiscalite.json
}
/** @param {any} cfg @param {number} an @param {any} fec @param {any} tenue */
function liasseSocieteBrute(cfg, an, fec, tenue) {
  const annee = (cfg && cfg.liasse && cfg.liasse.annees && cfg.liasse.annees[String(an)]) || null;
  const opts = { fiscal: annee && annee.fiscal, societe: cfg && cfg.societe };
  if (fec && fec.comptes && !fec.rejete && !fec.nonLu) {
    const r = liasseIS(fec, opts);
    // audit 11 (M3) : FEC lu malgré un format non réglementaire (« ; ») : dit en tête et contrôle en échec (jamais « ✅ » muet)
    const rq = fec.remarques || [];
    if (!rq.length) return { an, source: { type: 'fec', nom: fec.nom || `FEC ${an}` }, ...r };
    return { an, source: { type: 'fec', nom: fec.nom || `FEC ${an}` }, ...r, remarques: rq,
      controles: [{ nom: 'FEC au format réglementaire (tabulation ou « | »)', ok: false, detail: rq.join(' ; ') }, ...(r.controles || [])],
      points: [{ titre: 'FEC au format non réglementaire', detail: `${fec.nom || `FEC ${an}`} : ${rq.join(' ; ')}` }, ...(r.points || [])] };
  }
  const panne = !!(fec && fec.nonLu);
  const titre = fec && fec.illisible ? FEC_ILLISIBLE : FEC_NON_LU;
  const alerte = !panne ? null : fec.illisible ? `${fec.erreur} — rien n’est sûr. ${/OneDrive a répondu/.test(fec.erreur) ? 'Ferme le fichier s’il est ouvert ailleurs (ou vérifie son partage), puis relance.' : /format non lu/.test(fec.erreur) ? 'Range le .txt à côté, puis relance.' : `Demande au cabinet le FEC ${an} au format réglementaire (texte, tabulation ou « | »), puis relance.`}`
    : `${FEC_NON_LU} : le FEC ${an} n’a pas pu être lu (${fec.erreur || 'erreur inconnue'}). Réessaie dans une minute.`;
  if (annee && annee.balance) {
    const r = liasseIS(balanceVersComptes(annee.balance), opts);
    const enTete = panne ? [{ titre, detail: `${alerte} Chiffres ci-dessous tirés de la balance de la configuration, à revérifier quand le FEC sera lu.` }]
      : fec && fec.rejete ? [{ titre: 'FEC refusé', detail: `${fec.nom} : ${fec.anomalies.map((x) => x.detail).join(' ; ')}` }] : [];
    return { an, source: { type: 'balance', nom: annee.source || 'balance saisie dans la configuration' }, ...r,
      ...(panne ? { nonLu: true, alerte, titreAlerte: titre, controles: [{ nom: `FEC ${an} lu dans OneDrive`, ok: false, detail: `${fec.illisible ? fec.erreur : 'OneDrive en panne'} : balance de la configuration prise à la place, rien n’est sûr` }, ...(r.controles || [])] } : {}),
      points: [...enTete, ...(r.points || [])] };
  }
  // 05/12 (faille A01, A03) : année en cours sans FEC ni balance : écritures passées par l'outil (à-nouveaux + estimation)
  if (tenue && tenue.fec) {
    const r = liasseIS(tenue.fec, { fiscal: tenue.fiscal, societe: cfg && cfg.societe });
    return { an, source: { type: 'tenue', nom: tenue.fec.nom }, ...r, provisoire: true, fecTexte: tenue.texte, affectation: tenue.affectation, releves: tenue.releves || null, coupure: tenue.coupure || null, // D114 : reprise du 1er janvier, étape 3 du parcours
      erreurs: [...(tenue.erreurs || []), ...(r.erreurs || [])],
      points: [{ titre: 'Provisoire : année en cours', detail: `Écritures passées par Mon QG : à-nouveaux au 1er janvier ${an} (résultat ${an - 1} affecté) et ${tenue.releves ? `opérations réelles des relevés (tous complets jusqu’au ${String(tenue.releves.jusquau).split('-').reverse().join('/')}, compte lu le moins loin), plus amortissements et intérêts courus de l’estimation` : `opérations de l’estimation ${an}`}. À finir avec toute l’année avant de déclarer.${tenue.releves ? ` Résultat de cette liasse = résultat de l’écran Résultats + estimations de l’appli (amortissements, intérêts courus : non comptées à l’écran) ; mêmes écritures sinon, écritures supposées (plus-value sur titres) passées nulle part.` : ''}` }, ...(tenue.points || []), ...(r.points || [])] };
  }
  if (panne) return { an, absent: true, nonLu: true, alerte, titreAlerte: titre, raison: `${alerte} Aucune balance ${an} dans la configuration non plus : rien à montrer tant que le FEC n’est pas lu.` };
  return { an, absent: true, raison: fec && fec.rejete ? `FEC ${an} refusé (${fec.nom}) : ${fec.anomalies.map((x) => x.detail).join(' ; ')}`
    : `Pas de FEC ${an} dans OneDrive ni de balance ${an} dans la configuration : demande le FEC ${an} au cabinet (ou exporte-le de ton logiciel) et range-le dans le dossier « Bilans et impôts » de la société.` };
}

/**
 * Route « Déclaration » de FCI ou Chelsy : FEC de l'année lu sur OneDrive s'il y a un jeton, sinon la balance de la config.
 * @param {string} op identifiant d'une société de config/gestion.json
 * @param {string|null} texteAn année demandée (par défaut l'année dernière)
 * @param {() => Promise<string|null>} jeton
 */
export async function declarationSociete(op, texteAn, jeton) {
  const { anValide } = await import('./_lmnp_dates.js');
  const an = anValide(texteAn) || new Date().getFullYear() - 1;
  const { fecAnnee, fecTrouve } = await import('./_compta.js');
  const { chiffresSociete, societeTenue } = await import('./_config.js'); // 07/12 (T13) : société et chiffres lus dans les réglages
  const soc = societeTenue(op), cfgOp = /** @type {any} */ (chiffresSociete(op));
  if (!soc || !cfgOp) return { erreur: `société inconnue : ${op}` };
  const at = await jeton();
  // 05/12 (audit 10, M2) : sans connexion OneDrive, le FEC n'est pas lu (≠ absent)
  const entite = soc.court;
  const cfgSiren = cfgOp.siren; // 06/12 (S3) : FEC au nom officiel SIRENFEC… trouvés aussi
  // 06/12 (DC4) : FEC N-1 lu en même temps, pour comparer chaque poste à l'an dernier (en panne : balance N-1 de la configuration)
  const [fec, fecN1] = /** @type {any[]} */ (at ? await Promise.all([fecAnnee(at, an, { entite, siren: cfgSiren }), fecAnnee(at, an - 1, { entite, siren: cfgSiren }).catch((e) => ({ nonLu: true, erreur: e.message }))]) : [{ nonLu: true, erreur: 'pas de connexion OneDrive : Réglages > Reconnecter Outlook' }, null]);
  // 05/12 (A01, A03, A17) : année en cours : écritures de l'outil, depuis les relevés réels s'ils sont dans OneDrive
  // 06/12 (S3) : FEC des années d'origine des déficits cherchés en même temps que les relevés (celui de l'année déjà lu n'est pas relu)
  const S = await import('./_societes_suivi.js');
  const [releves, fecPresents] = await Promise.all([
    at && cfgOp.releves ? (await import('./_releves.js')).relevesComptes(at, cfgOp.releves, an) : null,
    // FEC N et N-1 déjà lus : pas relus ; les autres années : présence vérifiée par recherche, sans téléchargement
    at ? S.fecDesDeficits(cfgOp, (a) => fecTrouve(at, a, { entite, siren: cfgSiren }), { [String(an)]: fec, [String(an - 1)]: fecN1 }) : {}
  ]);
  const tenue = await (await import('./_ecritures.js')).comptaTenue(op, an, { releves, ...(at ? { pieces: async (/** @type {any} */ x) => (await import('./_compta_tva_pieces.js')).piecesTVA(at, x) } : {}) }); // null hors année en cours ; G4/G5 : pièces lues pour la TVA et les ventes
  const cfg = cfgOp;
  const precedent = fecN1 && fecN1.comptes && !fecN1.rejete && !fecN1.nonLu ? liasseSociete(cfg, an - 1, fecN1, null, { sansN1: true }) : null;
  const raisonN1 = !fecN1 ? null : fecN1.nonLu ? fecN1.erreur || 'erreur inconnue' : fecN1.rejete ? `refusé : ${(fecN1.anomalies || []).map((x) => x.detail).join(' ; ')}` : null;
  const r = /** @type {any} */ (liasseSociete(cfg, an, fec, tenue, { entite, precedent, raisonN1 }));
  // 05/12 (FC1, FC2) : feuille de contrôle dans l'ordre de saisie (config/efi.json › is) ; pièce source = FEC ou balance lue
  const { EFI } = await import('./_config.js'); const { construireFeuille } = await import('./_feuille.js');
  const feuille = r.a && !r.nonLu && !r.provisoire ? construireFeuille(/** @type {any} */ (EFI).is, { ...r, controles: [...(r.controles || []), ...(r.erreurs || []).map((e) => ({ nom: `erreur : ${e}`, ok: false }))] }, { an, sources: { fec: [{ nom: r.source.nom }] } }) : null;
  // 06/12 (S3, S6, S7) : TVA = balance, années d'origine des déficits et leurs FEC, dossier greffe
  const annee = cfgOp.liasse && cfgOp.liasse.annees && cfgOp.liasse.annees[String(an)];
  const fecA = /** @type {any} */ (fec), tenueA = /** @type {any} */ (tenue);
  const comptes = r.source && r.source.type === 'fec' ? fecA.comptes : r.source && r.source.type === 'tenue' ? tenueA.fec.comptes : annee && annee.balance ? balanceVersComptes(annee.balance).comptes : null;
  // exercice précédent (catégorie micro / petite sur deux exercices) : depuis la balance de la configuration seulement (pas de lecture en plus)
  const avant = cfgOp.liasse && cfgOp.liasse.annees && cfgOp.liasse.annees[String(an - 1)] ? liasseSociete(cfgOp, an - 1, null) : null;
  const suivi = S.suiviSociete(cfgOp, an, { comptes, liasse: r, liasseAvant: avant, fecPresents: at ? fecPresents : null });
  // 06/12 (S1, S5, S7) : FEC conforme (tout échec bloque : erreur et pas de feuille), comptes annuels et projet de décision,
  // déclarations de TVA = balance ; état du serveur lu seulement en ligne (hors ligne : rien de lu, donc rien de vert)
  const lire = at ? (await import('./_souvenirs.js')).etatLire : async () => ({});
  const annuel = await (await import('./_societes_annuel.js')).suiviAnnuel(op, cfgOp, an, { r, comptes, lire });
  if (annuel.bloquants.length) return { ...r, erreurs: [...(r.erreurs || []), ...annuel.bloquants], feuille: null, suivi, annuel, horsLigne: !at };
  return { ...r, feuille, suivi, annuel, horsLigne: !at };
}
