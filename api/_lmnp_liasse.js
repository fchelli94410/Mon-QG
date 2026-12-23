// Outil LMNP — déclaration (05/12/2026, sorti de _lmnp.js : fichier trop gros). Cases de la liasse 2033-A à D, 2031 et 2031 bis,
// état de suivi des amortissements (art. 39 C) par bien, 2042 C PRO, calculées en centimes à partir des chiffres du registre.
// Aucun réseau (tests/declaration-lmnp.test.js, tests/lmnp.mjs).
import { centimes, immobilisationsDebut, etat39C, postesBilan, capitalOuverture, empruntsFinAnnee } from './_lmnp_calculs.js';
import { classer } from './_liasse_is.js'; // D234 (G2) : comptes du FEC → cases du 2033-A, mêmes règles que les sociétés (config/liasse_is.json)
import { LIASSE_IS, COMMUN, LMNP } from './_config.js';
import { ansReportLmnp } from './_fiscalite.js';
import { controlesAmortissement, controle2042CPro } from './_controles_compta.js'; // 05/12 (lot 2 : L7, P6)
import { recoupementsLMNP, controlesRecoupements } from './_lmnp_recoupements.js'; // 06/12 (L2, L7, L8, L14)
import { fluxExploitant, empruntsFEC } from './_lmnp_exploitant.js'; // D386 : bilan sans compte bancaire propre (méthode du cabinet 2025)

// =====================================================================
// Déclaration : cases de la liasse 2031 / 2033 et de la 2042 C PRO, calculées à partir des chiffres (en centimes).
// Modèle : la liasse 2025 de Fideliance (mêmes numéros de lignes). immobilisations / bilan = onglets du registre (fin N-1, en euros).
// =====================================================================
const CATS_IMMO = ['Terrains', 'Constructions', 'Agencements', 'Mobilier'];
/**
 * @param {any} ch @param {{ immobilisations?: any[], bilan?: any[], bilanN?: any[], cases2042?: Record<string, any> | null, verifs?: any, inventaire?: any }} [o]
 * inventaire (D270) : { papiersPret, fournisseurs, clients, disponibilites, apports, prelevements } passé par chiffresLMNP ; chaque montant { centimes, source } ou null
 * cases2042 : 2042 déclarée (P6) ; verifs : { an, fecPrec, fecAn, grandLivre, close } → recoupements L2, L7, L8, L14 (api/_lmnp_recoupements.js)
 */
export function liasseLMNP(ch, { immobilisations = [], bilan = [], bilanN = [], cases2042 = null, verifs = null, inventaire = null } = {}) {
  const f = ch.fiscal, t = ch.total, L = ch.parLigne;
  const etape = (re) => -((f.etapes.find((e) => re.test(e.libelle)) || { montant: 0 }).montant) || 0;
  const amortDeduit = etape(/de l'année/), ardUtilise = etape(/reportés/), defUtilise = etape(/[Dd]éficits/);
  const l = {};
  l[218] = t.recettes; l[232] = t.recettes;
  l[242] = L[242]; l[244] = L[244]; l[254] = t.amort;
  l[264] = l[242] + l[244] + l[254];
  l[270] = l[232] - l[264];
  l[294] = L[294];
  l[310] = l[270] - l[294];
  l[318] = t.amort - amortDeduit;         // amortissements non déductibles cette année (art. 39 C)
  l[350] = ardUtilise;                    // amortissements des années passées déduits maintenant
  const fiscalAvantDef = l[310] + l[318] - l[350];
  l[352] = Math.max(0, fiscalAvantDef); l[354] = Math.max(0, -fiscalAvantDef);
  l[360] = defUtilise;
  l[370] = Math.max(0, l[352] - l[360]); l[372] = l[354];

  // 2033-C : immobilisations et amortissements par catégorie
  // 04/12 (audit 2, G5) : valeur illisible ou catégorie inconnue = erreur (liasse.erreurs), jamais 0 ni « Constructions »
  const lu = immobilisationsDebut(immobilisations, CATS_IMMO);
  const immo = Object.fromEntries(CATS_IMMO.map((c) => [c, { ...lu.parCategorie[c], augmentations: 0, dotations: ch.dotationsParCategorie[c] || 0 }]));
  for (const a of ch.acquisitions) immo[a.categorie].augmentations += a.montant;
  const c2033 = CATS_IMMO.map((c) => ({ nom: c, ...immo[c], brutFin: immo[c].brutDebut + immo[c].augmentations, amortFin: immo[c].amortDebut + immo[c].dotations }));
  const somme = (k) => c2033.reduce((s, x) => s + x[k], 0);
  const C = { lignes: c2033, brutDebut: somme('brutDebut'), augmentations: somme('augmentations'), brutFin: somme('brutFin'), amortDebut: somme('amortDebut'), dotations: somme('dotations'), amortFin: somme('amortFin') };

  // 2033-A : bilan simplifié. D234 (15/12/2026, audit expert G2) : plus aucun solde de calage. Chaque case vient d'une source
  // (écritures de l'année, sinon inventaire de l'onglet « Bilan N » + capital d'ouverture lu dans les écritures de N-1) et
  // l'égalité actif = passif est VÉRIFIÉE : un écart s'affiche et bloque la liasse (bilanLMNP, plus bas).
  const poste = (re) => { const r = bilan.find((x) => re.test(String(x.Poste || ''))); return r ? centimes(r.Montant) : null; };
  const pN = postesBilan(bilanN);
  const empruntsN1 = poste(/emprunt/i);
  const bA = bilanLMNP({ C, l310: l[310], pN, fecAn: verifs && verifs.fecAn, fecPrec: verifs && verifs.fecPrec, close: !!(verifs && verifs.close), inventaire, cloture: ch.cloture || null, an: Number((verifs && verifs.an) || ch.an) || 0, exploitant: LMNP.bilanExploitant && LMNP.bilanExploitant.sansCompteBancaire && (Number((verifs && verifs.an) || ch.an) || 0) >= (Number(LMNP.bilanExploitant.depuis) || 0) ? { charges: l[242] + l[244] + l[294], produits: l[232] } : null }); // D270 : inventaire prouvé passé par chiffresLMNP
  const A = {
    brut: C.brutFin, amort: C.amortFin, net: C.brutFin - C.amortFin, resultat: l[310],
    cases: bA.cases, source: bA.source, ecart: bA.ecart, capital: bA.capital,
    manque: bA.manque, detailEmprunts: pN.detailEmprunts, detailPrets: bA.detailPrets || [], sources: bA.sources || null,
    empruntsN1, fournisseursN1: poste(/fournisseur/i), capitalN1: poste(/capital/i),
    remboursementCapital: bA.emprunts != null && empruntsN1 != null ? empruntsN1 - bA.emprunts : null
  };

  // 2033-D : déficits reportables ; suivi des amortissements différés
  const D = { 982: f.reportsDebut.deficits, 983: l[360], 860: l[372], 870: f.reportsFin.deficits, perdus: f.deficitsPerdus || 0, ansReport: ansReportLmnp(), // 04/12 (audit 2, M4)
    ard: { debut: f.reportsDebut.ard, utilises: l[350], nouveaux: l[318], fin: f.reportsFin.ard } };

  // 2031 (ligne 7, BIC non professionnels) et 2042 C PRO (résultat avant déficits passés, que les impôts retirent eux-mêmes)
  const d2031 = { benefice: l[352], deficit: l[354] };
  // 05/12 : 2031 bis (modèle de la liasse 2025 de Fideliance) : cadre E, l'exploitant seul (100 %) avec sa quote-part du résultat
  // non professionnel ; cadre I, « Autres locations meublées non professionnelles » et « Locations meublées non professionnelles
  // soumises aux contributions sociales » = résultat avant imputation des déficits antérieurs, à reporter cases 7a / 7b de la 2031.
  const d2031bis = {
    E: { associe: 'L\'exploitant (toi), 100 %', quotePartNonPro: l[352] - l[354] },
    I: { autresLocationsMeublees: { benefice: l[352], deficit: l[354] }, soumisesContributionsSociales: { benefice: l[352], deficit: l[354] } }
  };
  // 05/12 : état de suivi 39 C (amortissements dont la déduction est écartée), total de l'activité et un état par bien
  const e39 = etat39C(ch.biens, { B: f.reportsDebut.ard, C: l[318], G: l[350], ardParBien: ch.ardParBien || {}, sourceArd: ch.ardParBienSource || null, poidsB: ch.poidsReports || null, sourcePoids: ch.sourcePoids || null });
  const d2042 = { '5NA': l[352], '5NY': l[354], deficitsPasses: f.reportsDebut.deficits };

  // Contrôles de cohérence (tous doivent être vrais)
  const sommeBiens = (k) => ch.biens.reduce((s, b) => s + b[k], 0);
  const lignesRec = ch.biens.reduce((s, b) => s + b.lignesRecettes.filter((x) => x.compte).reduce((u, x) => u + x.montant, 0), 0);
  const lignesChg = ch.biens.reduce((s, b) => s + b.lignesCharges.reduce((u, x) => u + x.deductible, 0), 0);
  const controles = [
    ['Les recettes des biens font le total', sommeBiens('recettes') === t.recettes],
    ['Les charges des biens font le total', sommeBiens('charges') === t.charges],
    ['La liste de toutes les recettes fait le même total', lignesRec === t.recettes],
    ['La liste de toutes les dépenses fait le même total', lignesChg === t.charges],
    ['Charges = lignes 242 + 244 + 294', l[242] + l[244] + l[294] === t.charges],
    ['Amortissements des biens = ligne 254 = dotations du 2033-C', sommeBiens('amort') === l[254] && l[254] === C.dotations],
    ['Résultat comptable (310) = recettes − charges − amortissements', l[310] === t.recettes - t.charges - t.amort],
    ['Résultat fiscal (352/354) = 310 + 318 − 350', l[352] - l[354] === l[310] + l[318] - l[350]],
    ['Résultat après déficits (370) = résultat imposable', l[370] === f.imposable],
    ['2033-C : valeur brute fin = début + achats', C.brutFin === C.brutDebut + C.augmentations],
    ['2033-C : amortissements fin = début + dotations', C.amortFin === C.amortDebut + C.dotations],
    [`Déficits fin = début − utilisés + nouveaux − perdus (${ansReportLmnp()} ans)`, D[870] === D[982] - D[983] + D[860] - D.perdus],
    ['Amortissements différés fin = début − utilisés + nouveaux', D.ard.fin === D.ard.debut - D.ard.utilises + D.ard.nouveaux],
    ['État 39 C : restant à déduire (H) = amortissements reportés de fin (2033-D)', e39.total.H === D.ard.fin],
    ['État 39 C : la somme des biens fait le total (B, C, G, H)', ['B', 'C', 'G', 'H'].every((k) => e39.biens.reduce((s, x) => s + x[k], 0) + (e39.nonReparti[k] || 0) === e39.total[k])],
    ['2031 bis : quote-part de l\'exploitant = résultat de la ligne 7 de la 2031', d2031bis.E.quotePartNonPro === d2031.benefice - d2031.deficit],
    ...bA.controles, // D234 (G2) : actif = passif sans calage, résultat, immobilisations, inventaire, bilan d'ouverture
    // 05/12 (L7, CP19, CP20) : terrain jamais amorti ; l'amortissement ne crée pas de déficit (art. 39 C) : bloquants
    ...controlesAmortissement({ dotationsParCategorie: ch.dotationsParCategorie || {}, avant: t.recettes - t.charges, apresAmort: l[352] - l[354], ard: { utilise: l[350] } }).filter((c) => c.bloquant).map((c) => [c.nom, c.ok]),
    // 05/12 (P6, RL16) : la 2042 C PRO déclarée (config/perso.json › anneeAAAA.cases2042, passée par l'appelant) = ligne 7 de la 2031, à l'euro
    ...(cases2042 ? [controle2042CPro(d2031, cases2042)].map((c) => [c.nom, c.ok]) : []),
    ...(pN.erreurs.length ? [['Onglet Bilan N lisible (2033-A)', false]] : []),
    ...(lu.erreurs.length ? [['Onglet Immobilisations lisible (2033-C)', false]] : [])
  ].map(([libelle, ok]) => ({ libelle, ok: !!ok }));
  // Points comptables à trancher avec le comptable (pas des erreurs de calcul)
  const points = [];
  if (f.reportsDebut.ard > 0 && f.reportsDebut.deficits > 0) points.push(`Ordre d'utilisation des reports : l'outil applique la règle du Conseil d'État (15/04/2015) — d'abord les amortissements reportés, ensuite les déficits. Si le cabinet a fait l'inverse l'an passé (déficits d'abord), le total reporté est le même, mais les déficits disparaissent au bout de ${ansReportLmnp()} ans : à confirmer avec le cabinet.`);
  if (ch.acquisitions.some((a) => a.dotation > 0)) points.push(`Achats à amortir : ${ch.acquisitions.filter((a) => a.dotation > 0).map((a) => `${a.objet} (${a.bien}, ${a.duree} ans à partir de ${a.date})`).join(' ; ')}. Durée et date de mise en service à confirmer avec le cabinet.`);
  if (D.perdus) points.push(`Déficits perdus en fin d'année (règle des ${ansReportLmnp()} ans) : ${(D.perdus / 100).toLocaleString('fr-FR')} €, hors du restant à reporter (ligne 870).`);
  if (l[350] > 0) points.push('Ligne 350 : la déduction des amortissements reportés est placée en « déductions diverses » ; à confirmer avec le cabinet.');
  if (e39.prorata && (e39.total.B || e39.total.C)) points.push(`État 39 C par bien : ${e39.decide ? `reports par bien : ${e39.sourceB}` : 'reports anciens répartis au prorata des dotations'} ; amortissements non déduits de l'année au prorata des dotations. Le total (une seule activité) est sûr ; ${e39.decide ? 'seule la part de l\'année (au prorata des dotations) est' : 'la répartition par bien est'} à confirmer avec l'expert qui relit l'année.`);
  if (A.manque.length) points.push(`Bilan 2033-A à compléter dans l'onglet « Bilan N » du registre : ${A.manque.join(' ; ')}.`);
  points.push(...bA.points);
  points.push(...(ch.infos || []));
  // 06/12 (L2, L7, L8, L14) : recoupements de l'année (plaquette, composants, quotes-parts, grand livre ↔ FEC) ; les échecs bloquants
  // s'ajoutent aux contrôles (feuille non signable), « à venir » reste affiché sans bloquer, jamais vert
  const recoupements = verifs ? recoupementsLMNP({ ...verifs, ch, liasse: { a: A, b: l, c: C, d: D, d2031 } }) : null;
  if (recoupements) controles.push(...controlesRecoupements(recoupements));
  if (recoupements) points.push(...recoupements.filter((r) => r.etat === 'a_noter').map((r) => `À noter (non bloquant) : ${r.nom}`));
  return { b: l, c: C, a: A, d: D, d2031, d2031bis, e39, d2042, controles, points, erreurs: [...lu.erreurs, ...pN.erreurs], ...(recoupements ? { recoupements } : {}) };
}



// =====================================================================
// D234 (15/12/2026, audit expert G2) : bilan 2033-A calculé, jamais équilibré par un solde de calage.
// Principe : les postes viennent de l'inventaire ou des écritures ; le bilan d'ouverture = bilan de clôture de N-1
// (C. com. art. L123-12 et L123-19) ; capital (120) = capital d'ouverture + apports − prélèvements de l'année.
// 1. Écritures de l'année lisibles (FEC de N : celui du cabinet jusqu'à la dernière année tenue par lui) : chaque case = solde des
//    comptes de classes 1 à 5 (règles de config/liasse_is.json, comme les sociétés), 120 = comptes 101 et 108, 136 = résultat des
//    écritures. Contrôles : actif = passif, 136 = 310 du registre, immobilisations = 2033-C, inventaire « Bilan N » = écritures,
//    ouverture = clôture de N-1.
// 2. Sinon (année sans écritures complètes) : immobilisations du 2033-C, disponibilités, emprunts et fournisseurs de l'inventaire
//    (onglet « Bilan N »), capital = capital d'ouverture (écritures de N-1) + apports − prélèvements (onglet « Bilan N »).
//    L'écart actif − passif est calculé, affiché et bloquant.
// Un écart en année close (liasse déposée) est affiché « à noter », sans bloquer : la version du cabinet est retenue et l'écart
// registre ↔ cabinet est déjà rapproché et figé (L2, D72). En année ouverte, tout écart bloque.
// Montants en centimes. Retour : { cases | null, source, ecart, capital, manque[], controles[[libellé, ok]], points[] }.
// =====================================================================
const CASES_A = ['028', '030', '044', '048', '068', '084', '092', '096', '110', '112', '120', '136', '142', '156', '166', '174', '176', '180', '182'];
const eur = (c) => `${(c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
// centimes : écart d'arrondi de la liasse toléré (config/commun.json › arrondiLiasse, D70), comme le recoupement L2
const TOL = Number.isFinite(Number(COMMUN && COMMUN.arrondiLiasse && COMMUN.arrondiLiasse.euros)) ? Number(COMMUN.arrondiLiasse.euros) * 100 : 99;

/** @param {{ C: any, l310: number, pN: ReturnType<typeof postesBilan>, fecAn?: any, fecPrec?: any, close?: boolean, inventaire?: any, cloture?: any, biens?: any[], an?: number, exploitant?: { charges: number, produits: number } | null }} o */
export function bilanLMNP({ C, l310, pN, fecAn = null, fecPrec = null, close = false, inventaire = null, cloture = null, biens = /** @type {any[]} */ (LMNP.biens || []), an = 0, exploitant = null }) {
  /** @type {[string, boolean][]} */ const controles = [];
  /** @type {string[]} */ const points = [];
  // écart en année close : « à noter » (non bloquant) ; année ouverte : contrôle bloquant
  const verifier = (/** @type {string} */ lib, /** @type {boolean} */ ok, /** @type {string} */ detail) => {
    if (ok) controles.push([lib, true]);
    else if (close) points.push(`À noter (année close, liasse du cabinet retenue) : ${lib} — ${detail}`);
    else controles.push([`${lib} — ${detail}`, false]);
  };
  const capOuv = capitalOuverture(fecPrec);
  if (fecAn && fecAn.comptes) {
    const k = classer(fecAn.comptes, /** @type {any} */ (LIASSE_IS).bilan, (n) => /^[1-5]/.test(n));
    const Ac = /** @type {Record<string, number>} */ ({ ...k.centimes });
    const v = (/** @type {string[]} */ cs) => cs.reduce((s, x) => s + (Ac[x] || 0), 0);
    const resultat = fecAn.resultatComptable;
    Ac['136'] = (Ac['136'] || 0) + resultat;
    const autres = Object.keys(Ac).filter((x) => !CASES_A.includes(x) && Ac[x]);
    const cases = /** @type {Record<string, number>} */ ({
      '028': v(['028']), '030': v(['030']), '044': v(['010', '014', '028', '040']), '048': v(['012', '016', '030', '042']),
      '068': v(['068']), '084': v(['084']), '092': v(['092']), '096': v(['050', '060', '064', '068', '072', '092', '080', '084']),
      '120': v(['120']), '136': Ac['136'], '142': v(['120', '124', '126', '130', '132', '134', '136', '137', '140']),
      '156': v(['156']), '166': v(['166']), '174': v(['174']), '176': v(['156', '164', '166', '172', '173', '175', '174']), '182': C.augmentations
    });
    cases['110'] = cases['044'] + cases['096']; cases['112'] = cases['048'] + v(['052', '062', '066', '070', '074', '094', '082', '086']);
    cases['180'] = cases['142'] + v(['154']) + cases['176'];
    const ecart = cases['110'] - cases['112'] - cases['180'];
    const source = `écritures ${fecAn.annee || ''} (${fecAn.nom || 'FEC de l\'année'})`.replace(/\s+/g, ' ');
    controles.push([`2033-A calculé depuis les ${source} : actif net (110 − 112) = passif (180), sans solde de calage${ecart ? ` — écart ${eur(ecart)}` : ''}`, ecart === 0 && !!(fecAn.equilibre && fecAn.equilibre.ok)]);
    controles.push([`2033-A : chaque compte de bilan des écritures a sa case${k.nonClasses.length ? ` — sans case : ${k.nonClasses.map((x) => x.num).join(', ')}` : ''}${autres.length ? ` — cases non prévues pour la location meublée : ${autres.join(', ')}` : ''}`, !k.nonClasses.length && !autres.length]);
    verifier('2033-A : résultat des écritures (136) = résultat du registre (2033-B, 310)', Math.abs(cases['136'] - l310) <= TOL, `écritures ${eur(cases['136'])}, registre ${eur(l310)}`);
    verifier('2033-A : immobilisations des écritures = 2033-C du registre (brut et amortissements)', Math.abs(cases['028'] - C.brutFin) <= TOL && Math.abs(cases['030'] - C.amortFin) <= TOL,
      `écritures ${eur(cases['028'])} / ${eur(cases['030'])}, registre ${eur(C.brutFin)} / ${eur(C.amortFin)}`);
    for (const [cle, kase, lib] of /** @type {[('emprunts'|'disponibilites'|'fournisseurs'), string, string][]} */ ([['emprunts', '156', 'emprunts'], ['disponibilites', '084', 'disponibilités'], ['fournisseurs', '166', 'fournisseurs']])) {
      if (pN[cle] === null) continue;
      verifier(`2033-A : inventaire « Bilan N » (${lib}) = écritures`, Math.abs(/** @type {number} */ (pN[cle]) - cases[kase]) <= TOL, `inventaire ${eur(/** @type {number} */ (pN[cle]))}, écritures ${eur(cases[kase])}`);
    }
    if (fecPrec && fecPrec.comptes) {
      const ouv = ouvertureContreCloture(fecAn, fecPrec);
      verifier(`Bilan d'ouverture ${fecAn.annee || ''} = bilan de clôture ${fecPrec.annee || ''} (C. com. art. L123-19)`.replace(/\s+/g, ' '), !ouv.length, ouv.slice(0, 5).map((x) => `compte ${x.compte} : écart ${eur(x.ecart)}`).join(' ; '));
    }
    const emprunts = Object.entries(fecAn.comptes).filter(([n]) => n.startsWith('164') && !n.startsWith('1648')).reduce((t, [, c]) => t + /** @type {any} */ (c).credit - /** @type {any} */ (c).debit, 0);
    return { cases, source, ecart, emprunts, capital: { valeur: cases['120'], calcul: 'soldes des comptes 101 et 108 dans les écritures', ouverture: capOuv }, manque: [], controles, points };
  }
  // 2. Inventaire + capital d'ouverture. D270 : chaque poste vient d'abord de sa source prouvée (inventaire passé par chiffresLMNP :
  // tableaux de prêt, clôture 408/418/486/487/1688, soldes des relevés, virements perso), sinon de l'onglet « Bilan N », sinon « à compléter ».
  const inv = inventaire ? { ...inventaire } : null;
  const lu = (/** @type {string} */ k) => (inv && inv[k] && Number.isInteger(inv[k].centimes) ? { centimes: /** @type {number} */ (inv[k].centimes), source: String(inv[k].source || k) } : null);
  const manque = [], sources = /** @type {Record<string, string>} */ ({});
  /** @param {string} k @param {number|null} saisi @param {string} raison */
  const prendre = (k, saisi, raison) => {
    const x = lu(k);
    if (x) { sources[k] = x.source; return x.centimes; }
    if (saisi !== null) { sources[k] = 'onglet « Bilan N » du registre'; return saisi; }
    if (raison) manque.push(raison); return null;
  };
  // emprunts : tableaux d'amortissement de la banque (capital restant dû), sinon onglet « Bilan N »
  let emprunts = null, differe = 0, detailPrets = /** @type {any[]} */ ([]);
  if (inv && Array.isArray(inv.papiersPret)) {
    const e = empruntsFinAnnee(biens, inv.papiersPret, an);
    detailPrets = e.detail; differe = e.differe;
    if (e.centimes !== null) { emprunts = e.centimes; sources.emprunts = `tableaux d'amortissement de la banque (${e.detail.map((d) => `${d.bien} ${d.numero} : ${eur(d.part)} au ${d.mois}`).join(' ; ')})`; }
    else manque.push(`emprunts restant dus au 31/12 : ${e.manque.join(' ; ')}`);
    if (e.differe) points.push(`Intérêts différés ou franchise restant dus au 31/12 (tableaux de la banque) : ${eur(e.differe)}, hors capital restant dû (case 156) ; rattachement à confirmer à la clôture`);
    if (pN.emprunts !== null && emprunts !== null) verifier('2033-A : onglet « Bilan N » (emprunts) = tableaux de la banque', Math.abs(pN.emprunts - emprunts) <= TOL, `onglet ${eur(pN.emprunts)}, tableaux ${eur(emprunts)}`);
  } else emprunts = prendre('emprunts', pN.emprunts, 'emprunts restant dus au 31/12 (tableaux de prêt non lus)');
  // D386 : location meublée sans compte bancaire propre (config bilanExploitant, méthode du cabinet en 2025, permanence des méthodes) :
  // disponibilités 0, apports et prélèvements = flux de l'année par le compte de l'exploitant (api/_lmnp_exploitant.js), jamais l'onglet
  let exManque = /** @type {string[]} */ ([]);
  if (exploitant && inv) {
    const x401 = lu('fournisseurs401');
    const fx = fluxExploitant({ ...exploitant, effet: cloture && cloture.effet ? { charges: cloture.effet.charges + ((cloture.effetALaMain && cloture.effetALaMain.charges) || 0), recettes: cloture.effet.recettes + ((cloture.effetALaMain && cloture.effetALaMain.recettes) || 0) } : null /* effet porté + lignes de fin d'année écrites à la main (sans argent) */, f401: x401 ? x401.centimes : null, empruntsOuv: empruntsFEC(fecPrec), empruntsFin: emprunts, augmentations: C.augmentations, fecNom: `FEC ${(fecPrec && fecPrec.annee) || "de l'an dernier"}` });
    Object.assign(inv, { disponibilites: fx.disponibilites, apports: fx.apports, prelevements: fx.prelevements });
    exManque = fx.manque.filter((m) => !/\(401\)/.test(m));
    manque.push(...exManque);
    points.push("Bilan sans compte bancaire propre (D386) : les soldes des comptes bancaires ne sont pas au bilan, l'argent passe par le compte de l'exploitant (108), comme dans les comptes du cabinet de l'an dernier");
  }
  const ex = exploitant && inv ? '' : null;
  const dispo = prendre('disponibilites', pN.disponibilites, 'disponibilités au 31/12 (soldes des relevés des comptes propres au LMNP : pas encore calculés)');
  // fournisseurs : charges à payer de la clôture (408) + factures de l'année pas encore payées (401) ; null de la clôture = aucune,
  // seulement si la clôture a tourné (ch.cloture) ; 401 sans source = « à compléter » (jamais 0 supposé)
  const cloOk = !!(cloture && Array.isArray(cloture.ecritures));
  const f408 = lu('fournisseurs') ? prendre('fournisseurs', null, '') : inv && cloOk ? (sources.fournisseurs = 'clôture : aucune charge à payer (408)', 0) : null;
  const f401 = lu('fournisseurs401') ? prendre('fournisseurs401', null, '') : null;
  let fournisseurs = null;
  if (inv) {
    if (f408 === null) manque.push('charges à payer au 31/12 (408) : écritures de clôture pas encore produites');
    if (f401 === null) manque.push("factures de l'année pas encore payées au 31/12 (401) : pas encore listées par la clôture");
    if (f408 !== null && f401 !== null) fournisseurs = f408 + f401;
  } else fournisseurs = prendre('fournisseurs', pN.fournisseurs, 'fournisseurs restant dus au 31/12 (0 si rien à payer)');
  const clients = lu('clients') ? prendre('clients', null, '') : inv && cloOk ? (sources.clients = 'clôture : aucun produit à recevoir (418)', 0) : inv ? (manque.push('produits à recevoir au 31/12 (418) : écritures de clôture pas encore produites'), 0) : 0;
  const apports = prendre('apports', ex === null ? pN.apports : null, ex ?? "apports de l'exploitant dans l'année (virements des comptes perso vers les comptes du LMNP : pas encore lus sur les relevés)");
  const prelevements = prendre('prelevements', ex === null ? pN.prelevements : null, ex ?? "prélèvements de l'exploitant dans l'année (virements des comptes du LMNP vers les comptes perso : pas encore lus sur les relevés)");
  // clôture (ch.cloture, api/_lmnp_cloture.js) : charges constatées d'avance (486, actif), produits constatés d'avance (487) et intérêts courus (1688, avec les emprunts)
  // sens attendu : 486 et 487 en montant négatif (charge ou produit retiré de l'année), 1688 positif ; un autre signe = erreur dite, jamais corrigée en silence
  const clo = (/** @type {string} */ type, /** @type {number} */ signe) => ((cloture && Array.isArray(cloture.ecritures)) ? cloture.ecritures : []).filter((/** @type {any} */ x) => x && x.type === type && !x.extourne && Number.isInteger(x.montant)).reduce((/** @type {number} */ t, /** @type {any} */ x) => {
    if (Math.sign(x.montant) !== signe && x.montant) manque.push(`écriture de clôture ${type} de signe inattendu (${eur(x.montant)}, ${x.piece || x.libelle || 'sans pièce'})`);
    return t + Math.abs(x.montant);
  }, 0);
  const cca = clo('charge_constatee', -1), pca = clo('produit_constate', -1), icne = clo('interets_courus', 1);
  if (capOuv === null) manque.push("capital de l'exploitant au début de l'année (écritures de l'an dernier, FEC de N-1, introuvables)");
  if (pN.inconnus.length) points.push(`Onglet « Bilan N » : poste${pN.inconnus.length > 1 ? 's' : ''} non pris dans le bilan (${pN.inconnus.join(' ; ')}) : postes connus = Emprunts, Disponibilités, Fournisseurs, Apports, Prélèvements ; un autre poste réel fait un écart actif − passif`);
  if (manque.length) return { cases: null, source: 'inventaire', ecart: null, emprunts, detailPrets, sources, capital: null, manque, controles, points };
  const n = (/** @type {number|null} */ x) => /** @type {number} */ (x);
  const capital = n(capOuv) + n(apports) - n(prelevements);
  const c156 = n(emprunts) + icne, dettes = c156 + n(fournisseurs) + pca, circ = n(dispo) + n(clients) + cca;
  const cases = /** @type {Record<string, number>} */ ({
    '028': C.brutFin, '030': C.amortFin, '044': C.brutFin, '048': C.amortFin, '068': n(clients), '084': n(dispo), '092': cca, '096': circ, '110': C.brutFin + circ, '112': C.amortFin,
    '120': capital, '136': l310, '142': capital + l310, '156': c156, '166': n(fournisseurs), '174': pca, '176': dettes, '180': capital + l310 + dettes, '182': C.augmentations
  });
  const ecart = cases['110'] - cases['112'] - cases['180'];
  controles.push([`2033-A : actif net (110 − 112) = passif (180), capital = ouverture ${eur(n(capOuv))} + apports ${eur(n(apports))} − prélèvements ${eur(n(prelevements))}, sans solde de calage${ecart ? ` — écart ${eur(ecart)} : un poste de l'inventaire, un apport ou un prélèvement manque ou est faux${differe ? ` (intérêts différés ou franchise restant dus ${eur(differe)}, hors case 156 : à vérifier)` : ''}` : ''}`, ecart === 0]);
  return { cases, emprunts, detailPrets, sources, source: `inventaire au 31/12 (${Object.entries(sources).map(([k, v]) => `${k} : ${v}`).join(' ; ')}) et capital d'ouverture des écritures de l'an dernier`, ecart, capital: { valeur: capital, calcul: 'capital d\'ouverture + apports − prélèvements', ouverture: capOuv, apports, prelevements }, manque, controles, points };
}

/**
 * D234 : soldes d'ouverture (journal d'à-nouveaux) des écritures de N = soldes de clôture de N-1, compte par compte (classes 1 à 5) ;
 * les comptes 10, 11 et 12 sont comparés ensemble, résultat de N-1 compris (affecté au compte de l'exploitant). → écarts (centimes).
 * @param {any} fecAn @param {any} fecPrec @returns {{ compte: string, ecart: number }[]}
 */
export function ouvertureContreCloture(fecAn, fecPrec) {
  const ouv = /** @type {Record<string, number>} */ ({}), clo = /** @type {Record<string, number>} */ ({});
  const cle = (/** @type {string} */ n) => (/^1[012]/.test(n) ? 'capitaux (10, 11, 12)' : n);
  for (const [n, c] of Object.entries(fecAn.comptes || {})) if (/^[1-5]/.test(n)) { const o = /** @type {any} */ (c).ouverture || { debit: 0, credit: 0 }; ouv[cle(n)] = (ouv[cle(n)] || 0) + o.debit - o.credit; }
  for (const [n, c] of Object.entries(fecPrec.comptes || {})) if (/^[1-5]/.test(n)) clo[cle(n)] = (clo[cle(n)] || 0) + /** @type {any} */ (c).debit - /** @type {any} */ (c).credit;
  clo['capitaux (10, 11, 12)'] = (clo['capitaux (10, 11, 12)'] || 0) - (fecPrec.resultatComptable || 0);
  return [...new Set([...Object.keys(ouv), ...Object.keys(clo)])].sort().map((compte) => ({ compte, ecart: (ouv[compte] || 0) - (clo[compte] || 0) })).filter((x) => x.ecart);
}
