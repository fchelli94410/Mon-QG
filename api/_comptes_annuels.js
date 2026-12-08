// S5 (06/12/2026) : comptes annuels par société (bilan et compte de résultat tirés des écritures, système abrégé : mêmes
// rubriques que la 2033-A et la 2033-B, calculées par liasseIS depuis le FEC) et projet de décision d'approbation des comptes
// et d'affectation du résultat.
//  - Organe qui décide lu dans config/<société>.json › approbation › organe : « associeUnique » (SARL à associé unique),
//    « ago » (assemblée générale ordinaire de SARL), « associes » (société civile : décision des associés).
//  - Affectation : VIDE tant que Franck n'a pas décidé (décision notée dans qg_etat « affectation:<société>:<an> ») ; jamais
//    de montant proposé d'office (affecter() de api/_ecritures.js n'est appelé qu'avec sa décision).
//  - Échéance (approbation au plus tard) et date « prêt » lues dans la configuration (MM-JJ de l'année qui suit).
import { affecter } from './_ecritures.js';
import { PRENOM } from './_config.js';

const ACTIF = [['010', '012', 'Fonds commercial'], ['014', '016', 'Autres immobilisations incorporelles'], ['028', '030', 'Immobilisations corporelles'], ['040', '042', 'Immobilisations financières'],
  ['050', '052', 'Stocks de matières premières'], ['060', '062', 'Stocks de marchandises'], ['064', '066', 'Avances et acomptes versés sur commandes'], ['068', '070', 'Créances clients'],
  ['072', '074', 'Autres créances'], ['080', '082', 'Valeurs mobilières de placement'], ['084', '086', 'Disponibilités'], ['092', '094', 'Charges constatées d’avance']];
const PASSIF = [['120', 'Capital'], ['124', 'Écarts de réévaluation'], ['126', 'Réserve légale'], ['130', 'Réserves réglementées'], ['132', 'Autres réserves'], ['134', 'Report à nouveau'],
  ['136', 'Résultat de l’exercice'], ['137', 'Subventions d’investissement'], ['140', 'Provisions réglementées'], ['154', 'Provisions pour risques et charges'], ['156', 'Emprunts et dettes assimilées'],
  ['164', 'Avances et acomptes reçus'], ['166', 'Fournisseurs et comptes rattachés'], ['172', 'Dettes fiscales et sociales'], ['173', 'Comptes courants d’associés'], ['175', 'Autres dettes'], ['174', 'Produits constatés d’avance']];
const PRODUITS = [['210', 'Ventes de marchandises'], ['214', 'Production vendue (biens)'], ['218', 'Production vendue (services)'], ['222', 'Production stockée'], ['224', 'Production immobilisée'],
  ['226', 'Subventions d’exploitation'], ['230', 'Autres produits'], ['280', 'Produits financiers'], ['290', 'Produits exceptionnels']];
const CHARGES = [['234', 'Achats de marchandises'], ['236', 'Variation de stock (marchandises)'], ['238', 'Achats de matières premières'], ['240', 'Variation de stock (matières)'],
  ['242', 'Autres charges externes'], ['244', 'Impôts, taxes et versements assimilés'], ['250', 'Salaires et traitements'], ['252', 'Charges sociales'], ['254', 'Dotations aux amortissements'],
  ['256', 'Dotations aux provisions'], ['262', 'Autres charges'], ['294', 'Charges financières'], ['300', 'Charges exceptionnelles'], ['306', 'Impôt sur les bénéfices']];

/** contrôles de liasseIS (api/_liasse_is.js) exigés pour des comptes annuels justes @type {[RegExp, string][]} */
export const CONTROLES_REQUIS = [[/^Actif net = passif/, 'Actif net = passif'], [/^Résultat du bilan = résultat du compte de résultat/, 'Résultat du bilan = résultat du compte de résultat'],
  [/^FEC équilibré/, 'FEC équilibré'], [/^Tous les comptes ont une case/, 'Tous les comptes ont une case']];

/**
 * Bilan et compte de résultat (euros) depuis la liasse calculée sur les écritures (liasseSociete de api/_liasse_is.js).
 * @param {any} r
 */
export function comptesAnnuels(r) {
  if (!r || !r.a || !r.b) return { ok: false, raison: (r && r.raison) || 'pas de liasse calculée : écritures, FEC ou balance absents', points: [] };
  const A = r.a.cases, N = r.a.net || {}, B = r.b.cases;
  const actif = ACTIF.filter(([b, a]) => A[b] || A[a]).map(([b, a, rubrique]) => ({ rubrique, brut: A[b] || 0, amortissements: A[a] || 0, net: N[b] ?? (A[b] || 0) - (A[a] || 0) }));
  const passif = PASSIF.filter(([c]) => A[c]).map(([c, rubrique]) => ({ rubrique, montant: A[c] }));
  const produits = PRODUITS.filter(([c]) => B[c]).map(([c, rubrique]) => ({ rubrique, montant: B[c] }));
  const charges = CHARGES.filter(([c]) => B[c]).map(([c, rubrique]) => ({ rubrique, montant: B[c] }));
  const bilan = { actif, passif, totalActifNet: N['110'] ?? (A['110'] || 0) - (A['112'] || 0), totalPassif: A['180'] || 0, resultat: A['136'] || 0 };
  const compteResultat = { produits, charges, totalProduits: (B['232'] || 0) + (B['280'] || 0) + (B['290'] || 0), totalCharges: (B['264'] || 0) + (B['294'] || 0) + (B['300'] || 0) + (B['306'] || 0), resultat: B['310'] || 0 };
  // les 4 contrôles de la liasse sont exigés : un contrôle renommé ou disparu = rouge « contrôle introuvable », jamais un vert vide
  const controles = CONTROLES_REQUIS.map(([re, nom]) => (r.controles || []).find((/** @type {any} */ c) => re.test(String(c.nom))) || { nom, ok: false, detail: 'contrôle introuvable dans la liasse (renommé ou retiré ?) : rien n’est prouvé' });
  const ok = controles.every((/** @type {any} */ c) => c.ok) && !(r.erreurs || []).length;
  return { ok, an: r.an, provisoire: !!r.provisoire, source: r.source || null, bilan, compteResultat, controles, erreurs: r.erreurs || [] };
}

const ORGANES = {
  associeUnique: { titre: 'Décisions de l’associé unique', qui: 'L’associé unique', mot: 'décide' },
  ago: { titre: 'Procès-verbal de l’assemblée générale ordinaire', qui: 'L’assemblée générale ordinaire', mot: 'décide' },
  associes: { titre: 'Procès-verbal des décisions des associés', qui: 'Les associés', mot: 'décident' }
};
const fr = (/** @type {string} */ d) => d.split('-').reverse().join('/');
const eur = (/** @type {number} */ e) => `${Number(e).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
/** comptes du FEC (centimes) → balance en euros pour affecter() @param {Record<string, any>} comptes */
const balanceDe = (comptes) => Object.entries(comptes || {}).map(([num, c]) => ({ num, lib: c.lib || '', solde: ((c.debit || 0) - (c.credit || 0)) / 100 }));

/**
 * Projet de décision d'approbation des comptes et d'affectation du résultat, et état du dossier (prêt ou non).
 * @param {any} cfg config de la société (bloc approbation, nom)
 * @param {number} an exercice clos le 31/12/an
 * @param {{ comptes?: any, balance?: Record<string, any> | null, decision?: any, fecOk?: boolean | null, aujourdhui?: string, nom?: string }} [o]
 */
export function projetDecision(cfg, an, { comptes = null, balance = null, decision = null, fecOk = null, aujourdhui = new Date().toISOString().slice(0, 10), nom = '' } = {}) {
  const ap = cfg && cfg.approbation;
  const organe = ap && /** @type {keyof typeof ORGANES} */ (ap.organe);
  if (!ap || !organe || !ORGANES[organe] || !ap.echeance || !ap.pretAvant) return { ok: false, pret: false, manques: ['bloc « approbation » (organe, echeance, pretAvant) absent ou incomplet dans la configuration'], points: [{ titre: 'Approbation des comptes : règle absente de la configuration', detail: 'organe (associeUnique, ago ou associes), echeance et pretAvant (MM-JJ) à écrire' }] };
  const O = ORGANES[organe];
  const echeance = `${an + 1}-${ap.echeance}`, pretAvant = `${an + 1}-${ap.pretAvant}`;
  const resultat = comptes && comptes.compteResultat ? comptes.compteResultat.resultat : null;
  // affectation : seulement la décision de Franck ; sinon vide
  let affectation = { decidee: false, lignes: /** @type {any[]} */ ([]), points: /** @type {any[]} */ ([]), erreurs: /** @type {string[]} */ ([]) };
  if (decision && balance) {
    const a = affecter(balanceDe(balance), decision);
    affectation = { decidee: true, lignes: a.lignes, points: a.points, erreurs: a.erreurs };
    // 08/12 (S5, rejeu 2025) : décision lue dans le document signé : le résultat qu'il affecte doit être celui des comptes
    if (decision.lue) {
      /** @type {any} */ (affectation).source = decision.source; /** @type {any} */ (affectation).date = decision.date || null;
      if (typeof decision.resultat !== 'number') affectation.erreurs.push(`décision d’affectation ${an} lue sans le résultat qu’elle affecte : à recopier du document (${decision.source})`);
      else if (Math.abs(decision.resultat - a.resultat) > 0.005) affectation.erreurs.push(`décision d’affectation ${an} (${decision.source}) : résultat ${eur(decision.resultat)} ≠ comptes ${eur(a.resultat)}`);
      else affectation.points.push({ titre: `Affectation ${an} décidée le ${decision.date ? fr(decision.date) : '[date à lire]'}`, detail: `Lue dans ${decision.source} : ${a.lignes.map((l) => `${l.libelle} (compte ${l.vers}) ${eur(l.montant)}`).join(' ; ')} ; résultat ${eur(decision.resultat)} = comptes.` });
    }
  }
  const manques = [];
  if (!comptes || !comptes.bilan) manques.push('comptes annuels non calculés');
  else {
    if (comptes.provisoire) manques.push(`comptes ${an} provisoires (exercice pas fini ou opérations estimées)`);
    if (!comptes.ok) manques.push('comptes annuels avec contrôle en échec');
  }
  if (fecOk !== true) manques.push(fecOk === false ? `FEC ${an} non conforme` : `FEC ${an} pas contrôlé`);
  if (!affectation.decidee) manques.push(`affectation du résultat : décision de ${PRENOM} à prendre`);
  if (affectation.erreurs.length) manques.push(...affectation.erreurs);
  const pret = !manques.length;
  const enRetard = !pret && aujourdhui >= pretAvant;
  const texteAff = affectation.decidee
    ? affectation.lignes.map((l) => `- ${l.libelle} (compte ${l.vers}) : ${eur(l.montant)}`).join('\n') || '- aucune somme à affecter'
    : `- [à décider par ${PRENOM} : réserve légale, dividendes, report à nouveau ou autres réserves ; aucun montant proposé]`;
  const texte = [
    `${O.titre} de ${nom || 'la société'}`,
    `Date : [à fixer, au plus tard le ${fr(echeance)}]`,
    '',
    `Première décision : approbation des comptes de l’exercice clos le 31/12/${an}`,
    `${O.qui}, après lecture des comptes annuels (bilan, compte de résultat${organe === 'associes' ? '' : ' et, le cas échéant, annexe'}), les approuve tels qu’ils sont présentés,`,
    `faisant apparaître ${resultat == null ? 'un résultat [non calculé]' : resultat >= 0 ? `un bénéfice de ${eur(resultat)}` : `une perte de ${eur(-resultat)}`}.`,
    '',
    'Deuxième décision : affectation du résultat',
    `${O.qui} ${O.mot} d’affecter le résultat comme suit :`,
    texteAff,
    '',
    'Signature : [gérant / associés]'
  ].join('\n');
  const points = [];
  if (!affectation.decidee) points.push({ titre: `Affectation du résultat ${an} : à décider par ${PRENOM}`, detail: `Rien n’est proposé d’office. Décision à noter (réserve légale, dividendes, destination du reste) avant le ${fr(pretAvant)}.` });
  if (enRetard) points.push({ titre: `Dossier d’approbation ${an} pas prêt au ${fr(pretAvant)}`, detail: `Manque : ${manques.join(' ; ')}. Approbation au plus tard le ${fr(echeance)}.` });
  points.push(...affectation.points);
  return { ok: pret, an, organe, titre: O.titre, echeance, pretAvant, resultat, affectation, pret, enRetard, manques, texte, points, source: ap.source || null };
}
