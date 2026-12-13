// Outil LMNP — déclaration (05/12/2026, sorti de _lmnp.js : fichier trop gros). Cases de la liasse 2033-A à D, 2031 et 2031 bis,
// état de suivi des amortissements (art. 39 C) par bien, 2042 C PRO, calculées en centimes à partir des chiffres du registre.
// Aucun réseau (tests/declaration-lmnp.test.js, tests/lmnp.mjs).
import { centimes, immobilisationsDebut, etat39C, postesBilan } from './_lmnp_calculs.js';
import { controlesAmortissement, controle2042CPro } from './_controles_compta.js'; // 05/12 (lot 2 : L7, P6)
import { recoupementsLMNP, controlesRecoupements } from './_lmnp_recoupements.js'; // 06/12 (L2, L7, L8, L14)

// =====================================================================
// Déclaration : cases de la liasse 2031 / 2033 et de la 2042 C PRO, calculées à partir des chiffres (en centimes).
// Modèle : la liasse 2025 de Fideliance (mêmes numéros de lignes). immobilisations / bilan = onglets du registre (fin N-1, en euros).
// =====================================================================
const CATS_IMMO = ['Terrains', 'Constructions', 'Agencements', 'Mobilier'];
/**
 * @param {any} ch @param {{ immobilisations?: any[], bilan?: any[], bilanN?: any[], cases2042?: Record<string, any> | null, verifs?: any }} [o]
 * cases2042 : 2042 déclarée (P6) ; verifs : { an, fecPrec, fecAn, grandLivre, close } → recoupements L2, L7, L8, L14 (api/_lmnp_recoupements.js)
 */
export function liasseLMNP(ch, { immobilisations = [], bilan = [], bilanN = [], cases2042 = null, verifs = null } = {}) {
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

  // 2033-A : bilan simplifié (seulement ce que l'outil sait calculer ; le reste est indiqué « à compléter »)
  // 05/12 : bilan complet (formulaire 2033-A-SD 2026, cases lues sur impots.gouv.fr) : actif immobilisé (028/030) et disponibilités
  // (084) ; passif : résultat (136), emprunts restant dus au 31/12 (156) et fournisseurs (166) lus dans l'onglet « Bilan N » du
  // registre ; le capital individuel (120) est le solde (compte de l'exploitant : apports et prélèvements de l'année inclus).
  // Une valeur de fin d'année absente n'est jamais prise pour 0 : le bilan reste « à compléter » et le dit.
  const poste = (re) => { const r = bilan.find((x) => re.test(String(x.Poste || ''))); return r ? centimes(r.Montant) : null; };
  const pN = postesBilan(bilanN);
  const empruntsN1 = poste(/emprunt/i);
  const manque = [['emprunts', 'emprunts restant dus au 31/12 (tableaux de prêt)'], ['disponibilites', 'disponibilités au 31/12 (0 si aucun compte bancaire propre au LMNP)'], ['fournisseurs', 'fournisseurs restant dus au 31/12 (0 si rien à payer)']]
    .filter(([k]) => pN[k] === null).map(([, lib]) => lib);
  const a110 = C.brutFin + (pN.disponibilites || 0), a112 = C.amortFin;
  const dettes = (pN.emprunts || 0) + (pN.fournisseurs || 0);
  const complet = manque.length === 0;
  const A = {
    brut: C.brutFin, amort: C.amortFin, net: C.brutFin - C.amortFin, resultat: l[310],
    cases: complet ? {
      '028': C.brutFin, '030': C.amortFin, '044': C.brutFin, '048': C.amortFin, '084': pN.disponibilites, '096': pN.disponibilites, '110': a110, '112': a112,
      '120': a110 - a112 - l[310] - dettes, '136': l[310], '142': a110 - a112 - dettes, '156': pN.emprunts, '166': pN.fournisseurs, '176': dettes, '180': a110 - a112, '182': C.augmentations
    } : null,
    manque, detailEmprunts: pN.detailEmprunts,
    empruntsN1, fournisseursN1: poste(/fournisseur/i), capitalN1: poste(/capital/i),
    remboursementCapital: pN.emprunts != null && empruntsN1 != null ? empruntsN1 - pN.emprunts : null
  };

  // 2033-D : déficits reportables ; suivi des amortissements différés
  const D = { 982: f.reportsDebut.deficits, 983: l[360], 860: l[372], 870: f.reportsFin.deficits, perdus: f.deficitsPerdus || 0, // 04/12 (audit 2, M4)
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
    ['Déficits fin = début − utilisés + nouveaux − perdus (10 ans)', D[870] === D[982] - D[983] + D[860] - D.perdus],
    ['Amortissements différés fin = début − utilisés + nouveaux', D.ard.fin === D.ard.debut - D.ard.utilises + D.ard.nouveaux],
    ['État 39 C : restant à déduire (H) = amortissements reportés de fin (2033-D)', e39.total.H === D.ard.fin],
    ['État 39 C : la somme des biens fait le total (B, C, G, H)', ['B', 'C', 'G', 'H'].every((k) => e39.biens.reduce((s, x) => s + x[k], 0) + (e39.nonReparti[k] || 0) === e39.total[k])],
    ['2031 bis : quote-part de l\'exploitant = résultat de la ligne 7 de la 2031', d2031bis.E.quotePartNonPro === d2031.benefice - d2031.deficit],
    ...(A.cases ? [['2033-A : total actif net (110 − 112) = total passif (180)', A.cases['110'] - A.cases['112'] === A.cases['142'] + A.cases['176']],
      ['2033-A : résultat (136) = ligne 310 du 2033-B', A.cases['136'] === l[310]]] : []),
    // 05/12 (L7, CP19, CP20) : terrain jamais amorti ; l'amortissement ne crée pas de déficit (art. 39 C) : bloquants
    ...controlesAmortissement({ dotationsParCategorie: ch.dotationsParCategorie || {}, avant: t.recettes - t.charges, apresAmort: l[352] - l[354], ard: { utilise: l[350] } }).filter((c) => c.bloquant).map((c) => [c.nom, c.ok]),
    // 05/12 (P6, RL16) : la 2042 C PRO déclarée (config/perso.json › anneeAAAA.cases2042, passée par l'appelant) = ligne 7 de la 2031, à l'euro
    ...(cases2042 ? [controle2042CPro(d2031, cases2042)].map((c) => [c.nom, c.ok]) : []),
    ...(pN.erreurs.length ? [['Onglet Bilan N lisible (2033-A)', false]] : []),
    ...(lu.erreurs.length ? [['Onglet Immobilisations lisible (2033-C)', false]] : [])
  ].map(([libelle, ok]) => ({ libelle, ok: !!ok }));
  // Points comptables à trancher avec le comptable (pas des erreurs de calcul)
  const points = [];
  if (f.reportsDebut.ard > 0 && f.reportsDebut.deficits > 0) points.push("Ordre d'utilisation des reports : l'outil applique la règle du Conseil d'État (15/04/2015) — d'abord les amortissements reportés, ensuite les déficits. Si le cabinet a fait l'inverse l'an passé (déficits d'abord), le total reporté est le même, mais les déficits disparaissent au bout de 10 ans : à confirmer avec le cabinet.");
  if (ch.acquisitions.some((a) => a.dotation > 0)) points.push(`Achats à amortir : ${ch.acquisitions.filter((a) => a.dotation > 0).map((a) => `${a.objet} (${a.bien}, ${a.duree} ans à partir de ${a.date})`).join(' ; ')}. Durée et date de mise en service à confirmer avec le cabinet.`);
  if (D.perdus) points.push(`Déficits perdus en fin d'année (règle des 10 ans) : ${(D.perdus / 100).toLocaleString('fr-FR')} €, hors du restant à reporter (ligne 870).`);
  if (l[350] > 0) points.push('Ligne 350 : la déduction des amortissements reportés est placée en « déductions diverses » ; à confirmer avec le cabinet.');
  if (e39.prorata && (e39.total.B || e39.total.C)) points.push(`État 39 C par bien : ${e39.decide ? `reports par bien : ${e39.sourceB}` : 'reports anciens répartis au prorata des dotations'} ; amortissements non déduits de l'année au prorata des dotations. Le total (une seule activité) est sûr ; ${e39.decide ? 'seule la part de l\'année (au prorata des dotations) est' : 'la répartition par bien est'} à confirmer avec l'expert qui relit l'année.`);
  if (A.manque.length) points.push(`Bilan 2033-A à compléter dans l'onglet « Bilan N » du registre : ${A.manque.join(' ; ')}.`);
  points.push(...(ch.infos || []));
  // 06/12 (L2, L7, L8, L14) : recoupements de l'année (plaquette, composants, quotes-parts, grand livre ↔ FEC) ; les échecs bloquants
  // s'ajoutent aux contrôles (feuille non signable), « à venir » reste affiché sans bloquer, jamais vert
  const recoupements = verifs ? recoupementsLMNP({ ...verifs, ch, liasse: { a: A, b: l, c: C, d: D, d2031 } }) : null;
  if (recoupements) controles.push(...controlesRecoupements(recoupements));
  if (recoupements) points.push(...recoupements.filter((r) => r.etat === 'a_noter').map((r) => `À noter (non bloquant) : ${r.nom}`));
  return { b: l, c: C, a: A, d: D, d2031, d2031bis, e39, d2042, controles, points, erreurs: [...lu.erreurs, ...pN.erreurs], ...(recoupements ? { recoupements } : {}) };
}


