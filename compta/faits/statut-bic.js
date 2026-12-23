// Lot A-5c (22/12/2026, actions 60 et 61 de la feuille de route refaire-zero) : jeu « statutbic » de l'exercice, calculé depuis
// des jeux déjà rangés (avis de l'exercice et de l'an passé, déclaration déposée, plateformes et gérants) et la case 218 de la liasse. Aucun document lu ici.
// Textes : config/fiscalite.json › statutLoueurMeuble (CGI art. 155 IV 2 et 156 I 1° ter ; CSS art. L611-1, 6°).
//  60. Déficits non professionnels par année d'origine : lignes « à reporter » de l'avis de l'an passé, moins l'imputation de
//      l'exercice (5NA déposée et « imputés » de l'avis, égales), les plus anciens d'abord ; périmés après dix ans.
//      Chaque ligne porte sa source ; l'avis de l'exercice qui imprime autre chose est un écart dit, jamais un remplacement.
//  61. Statut : test 1, recettes > seuil ; test 2, recettes > revenus d'activité nets du foyer. Deux mesures lues des recettes : le
//      total déclaré par les plateformes à l'administration, et les recettes des plateformes et des gérants (lot A5c4,
//      compta/faits/statut-recettes.js), qui sont un minimum. Dépassé = les deux au-dessus ; pas dépassé = les deux ET la case 218
//      au plus à la borne ; sinon « à prouver ». La case 218 (journal du cabinet) ne prouve plus un dépassement.
//      Revenus d'activité : salaires nets de l'avis, seulement si l'avis prouve qu'il n'y a aucune autre catégorie (salaires nets +
//      BIC non pro + meublé + fonciers = revenu brut global) et si la déclaration déposée, moins 10 %, donne le même net.
//      Affiliation : recettes de plateformes (clientèle de passage) > seuil OU loueur professionnel (lot A5c3 : les deux cas de l'article).
// Fonctions pures, montants en centimes entiers. Aucun montant ni nom dans ce fichier.
import { cleJeu, cleFin } from '../../api/_faits.js';
import { activiteDeclaree } from './statut-recettes.js';
import { ansEnMots } from '../../api/_fiscalite.js';

export const VERSION_STATUT = 'statutbic-v3';

/** valeur d'un avis imprimée une seule fois et lisible (null sinon) @param {any} l @param {string} k */
const lu = (l, k) => (l && Number.isInteger(l[k]) && (l.fois || {})[k] === 1 && !(l.illisibles || []).some((/** @type {any} */ x) => x.cle === k) ? /** @type {number} */ (l[k]) : null);
const lecture = (/** @type {any} */ j) => (j && j.valeur && j.valeur.lecture) || null;

/**
 * @typedef {{ cle: string, valeur: any } | null} Jeu
 * @typedef {{ avis: Jeu, avisAvant: Jeu, declaration: Jeu, liasse218: { centimes: number, statut: string, maj: string | null } | null,
 *   recettes: import('./statut-recettes.js').RecettesA2 | null,
 *   regle: { seuilRecettes: number, seuilAffiliation: number, ansReport: number, plateformes: string[], declarants: string[][], deduction: number, nonLu?: string }, cases: Record<string, number> }} Entrees
 *   cases = case de la 2042 C PRO → année d'origine (api/_declaration_controles.js › casesDeficitsLMNP(an))
 */

/** Action 60. @param {number} an @param {Entrees} e */
export function deficitsLmnp(an, e) {
  const av = lecture(e.avisAvant), a = lecture(e.avis), d = lecture(e.declaration);
  /** @type {{ sujet: string, raison: string }[]} */ const aProuver = [];
  const ap = (/** @type {string} */ raison) => aProuver.push({ sujet: 'déficits', raison });
  const vide = { lignes: [], imputation: null, total: null, report: null, ecarts: [], aProuver };
  if (!av || !e.avisAvant) { ap(`avis de l'an passé (revenus ${an - 1}) pas rangé : aucune ligne sans source`); return vide; }
  const parAn = av.deficits_lmnp_a_reporter && typeof av.deficits_lmnp_a_reporter === 'object' ? av.deficits_lmnp_a_reporter : null;
  const declares = lu(av, 'deficits_lmnp_declares'), imputesAvant = lu(av, 'deficits_lmnp_imputes');
  if (!parAn) { ap('déficits à reporter absents de l\'avis de l\'an passé'); return vide; }
  const annees = Object.keys(parAn).map(Number).sort((x, y) => x - y);
  const douteuses = annees.filter((y) => !Number.isInteger(y) || !Number.isInteger(parAn[y]) || parAn[y] < 0 || y > an - 1 || (av.fois || {})[`deficits_lmnp_a_reporter ${y}`] !== 1);
  if (douteuses.length || (av.illisibles || []).some((/** @type {any} */ x) => String(x.cle).startsWith('deficits_lmnp_a_reporter'))) { ap('ligne de déficit illisible sur l\'avis de l\'an passé'); return vide; }
  const total = annees.reduce((s, y) => s + parAn[y], 0);
  // recoupement interne de l'avis : déclarés − imputés = à reporter
  if (declares === null || imputesAvant === null || declares - imputesAvant !== total) ap('avis de l\'an passé : déclarés − imputés différent de la somme à reporter');
  // imputation de l'exercice : bénéfice non professionnel déposé (5NA) et montant imputé de l'avis
  const na = d && Number.isInteger(d.cases && d.cases['5NA']) && (d.fois || {})['5NA'] === 1 ? d.cases['5NA'] : null, impute = lu(a, 'deficits_lmnp_imputes');
  let imputation = /** @type {number | null} */ (null);
  if (na === null || impute === null) ap('imputation de l\'exercice : case 5NA déposée ou ligne « imputés » de l\'avis non lue');
  else if (impute > na) ap('imputation de l\'avis supérieure au bénéfice déposé (5NA)');
  else imputation = impute;
  let reste = imputation || 0;
  const lignes = annees.map((y) => {
    const ouverture = parAn[y], perime = y < an - e.regle.ansReport, pris = imputation === null || perime ? 0 : Math.min(ouverture, reste);
    reste -= pris;
    const solde = ouverture - pris, code = Object.keys(e.cases).find((k) => e.cases[k] === y) || null;
    return { origine: y, case: code, ouverture, imputation: imputation === null ? null : pris, reste: imputation === null ? null : solde,
      report: imputation === null ? null : y >= an + 1 - e.regle.ansReport ? solde : 0, derniere_annee: y + e.regle.ansReport,
      source: { jeu: /** @type {{ cle: string }} */ (e.avisAvant).cle, ligne: `deficits_lmnp_a_reporter ${y}` } };
  });
  if (imputation !== null && reste > 0) ap('imputation de l\'avis supérieure aux déficits de l\'an passé');
  // déposé en face : l'avis et la déclaration de l'exercice (cases 5GA à 5GJ)
  /** @type {{ origine: number, calcule: number | null, avis: number | null, declaration: number | null, raison: string }[]} */ const ecarts = [];
  const suite = a && a.deficits_lmnp_a_reporter && typeof a.deficits_lmnp_a_reporter === 'object' ? a.deficits_lmnp_a_reporter : null;
  const depose = (/** @type {string | null} */ k) => (d && k ? (Number.isInteger(d.cases[k]) ? d.cases[k] : 0) : null);
  if (!suite || !d) ap('avis ou déclaration de l\'exercice non lus : report déposé non comparé');
  else {
    const toutes = new Set([...annees, ...Object.keys(suite).map(Number), ...Object.keys(e.cases).filter((k) => k in d.cases).map((k) => e.cases[k])]);
    for (const y of [...toutes].sort((x, z) => x - z)) {
      const l = lignes.find((x) => x.origine === y), code = Object.keys(e.cases).find((k) => e.cases[k] === y) || null;
      const avis = Number.isInteger(suite[y]) ? suite[y] : 0, dec = depose(code);
      const calcule = l ? l.reste : 0;
      if (calcule === null || (calcule === avis && (l ? l.ouverture : 0) === dec)) continue;
      ecarts.push({ origine: y, calcule, avis, declaration: dec, raison: 'déposé pour l\'exercice différent de l\'avis de l\'an passé moins l\'imputation' });
    }
    if (ecarts.length) ap('la déclaration déposée rangée et l\'avis de l\'exercice ne reprennent pas les déficits de l\'an passé : déclaration corrective à ranger');
  }
  return { lignes, imputation, total, report: imputation === null ? null : lignes.reduce((s, l) => s + (l.report || 0), 0), ecarts, aProuver };
}

/** recettes brutes déclarées par les plateformes de location à l'administration (une ligne imprimée deux fois à l'identique = une
 * seule ; une plateforme hors de la liste, vente ou service, n'est pas comptée)
 * @param {any} d lecture de la déclaration @param {string[]} location noms des plateformes de location (config/fiscalite.json)
 * @returns {{ total: number, lignes: number, doubles: number, autres: number } | null} */
export function recettesPlateformes(d, location) {
  const t = d && Array.isArray(d.eco) ? d.eco : null;
  if (!t || !t.length || t.some((/** @type {any} */ x) => !x || !Number.isInteger(x.brut) || x.brut < 0)) return null;
  const l = t.filter((/** @type {any} */ x) => location.some((n) => String(x.raison).toUpperCase().includes(n.toUpperCase())));
  if (!l.length) return null;
  const u = new Map(l.map((/** @type {any} */ x) => [JSON.stringify([x.raison, x.brut, x.commissions, x.transactions]), x.brut]));
  return { total: [...u.values()].reduce((s, x) => s + x, 0), lignes: u.size, doubles: l.length - u.size, autres: t.length - l.length };
}

/** recettes de clientèle de passage au-dessus du seuil : true par les plateformes seules ; false seulement si les plateformes, les
 * recettes A2 ET la liasse sont au plus au seuil ; null = inconnu (un loyer de gérant ne prouve jamais une clientèle de passage).
 * @param {{ total: number } | null} plateformes @param {{ centimes: number } | null} l218 @param {{ total: number } | null} a2
 * @param {number} seuil centimes @returns {boolean | null} */
export function passageSurSeuil(plateformes, l218, a2, seuil) {
  if (!plateformes) return null;
  if (plateformes.total > seuil) return true;
  return l218 && l218.centimes <= seuil && a2 && a2.total <= seuil ? false : null;
}

/** Affiliation aux indépendants, CSS art. L611-1, 6° : deux cas reliés par « ou ». « non » seulement si les deux sont écartés.
 * @param {boolean | null} passage @param {string} statut LMP, LMNP ou « à prouver » */
export function affiliationLoueur(passage, statut) {
  const conditions = [...(passage ? ['clientèle de passage'] : []), ...(statut === 'LMP' ? ['loueur professionnel'] : [])];
  return { reponse: conditions.length ? 'oui' : passage === false && statut === 'LMNP' ? 'non' : 'à prouver', conditions };
}

/** Action 61. @param {number} an @param {Entrees} e */
export function statutLoueur(an, e) {
  const a = lecture(e.avis), d = lecture(e.declaration);
  /** @type {{ sujet: string, raison: string }[]} */ const aProuver = [];
  const seuil = e.regle.seuilRecettes * 100, plateformes = recettesPlateformes(d, e.regle.plateformes), l218 = e.liasse218, a2 = e.recettes;
  // revenus d'activité nets du foyer, complets
  const nets = lu(a, 'salaires_nets'), brutGlobal = lu(a, 'brut_global'), fonciers = lu(a, 'fonciers_nets') ?? 0, meuble = lu(a, 'lmnp_imposables') ?? 0, bic = lu(a, 'bic_np_imposables') ?? 0;
  const complets = nets !== null && brutGlobal !== null && nets + fonciers + meuble + bic === brutGlobal;
  // les BIC non professionnels hors meublé comptent dans les revenus d'activité : non codé, donc jamais tranché
  const seuls = complets && bic === meuble, declaree = activiteDeclaree(d, nets, e.regle), activite = seuls && declaree ? nets : null;
  if (seuls && !declaree) aProuver.push({ sujet: 'statut', raison: 'revenus d\'activité du foyer : la déclaration déposée, moins 10 %, ne donne pas le net de l\'avis (frais réels, déduction plafonnée, case illisible ou absente)' });
  if (!seuls) aProuver.push({ sujet: 'statut', raison: 'revenus d\'activité du foyer : l\'avis ne prouve pas qu\'il n\'y a que des salaires et rémunérations de gérant' });
  if (!plateformes) aProuver.push({ sujet: 'statut', raison: 'recettes déclarées par les plateformes à l\'administration non lues' });
  if (!a2) aProuver.push({ sujet: 'statut', raison: 'recettes des plateformes et des gérants non lues : aucun jeu rangé' });
  /** @param {number | null} borne */
  const test = (borne) => {
    if (borne === null || !plateformes || !a2) return null;
    if (plateformes.total > borne && a2.total > borne) return true;
    return plateformes.total <= borne && a2.total <= borne && l218 && l218.centimes <= borne ? false : null;
  };
  const depasseSeuil = test(seuil), depasseActivite = test(activite);
  for (const [n, t, b] of /** @type {[string, boolean | null, number | null][]} */ ([['seuil de recettes', depasseSeuil, seuil], ['revenus d\'activité', depasseActivite, activite]])) {
    if (t === null && plateformes && a2 && b !== null) aProuver.push({ sujet: 'statut', raison: `${n} : les plateformes, les recettes lues${l218 ? ' et la liasse ne donnent pas la même réponse' : ' (un minimum) et la liasse (absente) ne prouvent pas la réponse'}` });
  }
  const statut = depasseSeuil === false || depasseActivite === false ? 'LMNP' : depasseSeuil && depasseActivite ? 'LMP' : 'à prouver';
  // déposé : résultat de l'année en case non professionnelle (un ancien déficit reporté ne dit rien de l'année)
  const depose = d && d.cases && ['5NA', '5NY', '5NZ'].some((k) => k in d.cases) ? 'LMNP' : 'à prouver';
  const sa = e.regle.seuilAffiliation * 100;
  const affiliation = affiliationLoueur(passageSurSeuil(plateformes, l218, a2, sa), statut);
  if (affiliation.reponse === 'à prouver') aProuver.push({ sujet: 'affiliation', raison: 'recettes de clientèle de passage ou statut professionnel non établis' });
  return { an, statut, article: 'CGI art. 155, IV, 2', depose, ecart: statut !== 'à prouver' && depose !== 'à prouver' && statut !== depose,
    tests: { recettes_sur_seuil: depasseSeuil, recettes_sur_activite: depasseActivite },
    preuves: { plateformes, recettes_a2: a2, liasse_218: l218, activite_nette: activite, activite_declaree: declaree,
      sources: [e.avis && e.avis.cle, e.declaration && e.declaration.cle, ...(a2 ? a2.sources.map((x) => x.jeu) : [])].filter(Boolean) },
    reserves: ['les recettes A2 sont un minimum : bureaux loués sans plateforme ni gérant, dépôts de garantie et indemnités n\'y sont pas', 'taxe de séjour peut-être comprise dans une facture de conciergerie : la seconde mesure, déclarée à l\'administration, tranche', ...(e.regle.nonLu ? [e.regle.nonLu] : [])],
    affiliation: { ...affiliation, article: 'CSS art. L611-1, 6°', case_cochee: !!(d && d.cases && d.cases.DSAE === 'X') }, aProuver };
}

/** Jeu « statutbic » (actions 60 et 61). @param {number} an @param {Entrees} e @param {Date} maintenant */
export function jeuStatutBic(an, e, maintenant) {
  const { aProuver: p60, ...deficits } = deficitsLmnp(an, e), { aProuver: p61, ...statut } = statutLoueur(an, e);
  if (statut.statut === 'LMP' && deficits.imputation) p60.push({ sujet: 'déficits', raison: 'déficits non professionnels imputés pour une année professionnelle (BOI-BIC-CHAMP-40-20 § 250)' });
  const contenu = {
    regle: 'déficits non professionnels par année d\'origine (avis de l\'an passé moins imputation déposée, ' + ansEnMots(e.regle.ansReport) + ') ; statut du loueur : recettes sur le seuil et sur les revenus d\'activité nets du foyer, dépassé si les plateformes déclarées et les recettes lues chez les plateformes et les gérants dépassent toutes deux, non dépassé si la liasse est aussi au plus à la borne ; affiliation : recettes de clientèle de passage sur le seuil, ou loueur professionnel',
    version_code: VERSION_STATUT, regle_fiscale: e.regle, deficits, statut,
    consequence: statut.statut === 'LMP' ? 'année professionnelle : le résultat est professionnel ; les déficits non professionnels antérieurs ne s\'imputent pas sur lui et restent en attente jusqu\'à leur dixième année' : null,
    a_prouver: [...p60, ...p61], compteurs: { deficits: deficits.lignes.length, sans_source: deficits.lignes.filter((x) => !x.source || !x.source.jeu).length, statuts_vides: [statut.statut, statut.affiliation.reponse].filter((x) => !x).length, ecarts: deficits.ecarts.length + (statut.ecart ? 1 : 0), a_prouver: p60.length + p61.length }
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu('statutbic', an, contenu), contenu]);
  return { jeu, fin: /** @type {[string, any]} */ ([cleFin('statutbic', an, maintenant), { jeu: jeu[0], version_code: VERSION_STATUT, a_prouver: contenu.compteurs.a_prouver }]) };
}
