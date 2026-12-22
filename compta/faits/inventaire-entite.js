// Lots FCI-B2-1a-1 et B2-1a-2 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-1.md v5, relu « pro ») : écritures d'inventaire du
// cabinet (action 32 bis). Entrée = écritures du grand livre du cabinet déjà rangées en faits (lecteur gl-entite-v2, étiquette
// « ecriture ») ; aucune pièce relue. Chaque PIÈCE du journal d'inventaire du cabinet (code en config) reçoit un statut et ses raisons.
// « prouvee » seulement par une preuve de rubrique (lot B2-1b-1 : intérêts courus par les ICNE imprimés, preuveIcne) ; les montants sont ceux
// du grand livre du cabinet (« lu-cabinet »), jamais repris pour construire le journal de l'appli.
import { centimesIS } from '../../api/_liasse_is.js';
import { arrondiEuro } from '../preuves/liasse.js';
import { contexteInterets, preuveInterets, soldeInterets, interetsImprimes } from './interets-entite.js';
export const VERSION_INVENTAIRE = 'inventaire-entite-17'; // lot FCI-32ter-1 : à-nouveaux comparés au bilan 2033-A N-1 du cabinet ; // lot FCI-B3-78a-2b-2 : plus-value de l'appli (plusValueAppli) ; avant : lots FCI-B3-78a-2a-1/-2 : écriture de l'appli (appli) des pièces ICNE et intérêts CC prouvées

export const RAISONS_INVENTAIRE = {
  horsRubrique: 'pièce hors rubrique : à classer (action 32 ter à vérifier)',
  ouverture: 'pièce d\'ouverture : extourne non vérifiée (écriture d\'origine de l\'exercice précédent non lue ligne à ligne, action 32 ter)',
  aSourcer: 'règle à sourcer',
  totalRefuse: 'total du compte refusé au grand livre du cabinet',
  pieceNonLue: (/** @type {string} */ p) => `pièce attendue : ${p}, non lue (lot B2-1b)`,
  action: (/** @type {string} */ a) => `traitée aussi en action ${a} de la feuille de route`,
  // lot B2-1b-1 : preuve des intérêts courus par les ICNE imprimés des relevés annuels déjà rangés
  icneEcart: 'ICNE imprimés des relevés ≠ écritures du cabinet (nombre ou valeurs)',
  icneForme: 'pièce de clôture des intérêts courus : lignes hors compte de la rubrique ou de sa contrepartie, ou sens inattendu',
  // lot B2-2-1 (action 32 ter) : extourne d'ouverture comparée aux écritures du 31/12 N-1 du FEC du cabinet (conformité, jamais une preuve)
  ouvertureConforme: 'pièce d\'ouverture : extourne conforme au FEC de l\'exercice précédent (écriture d\'origine du cabinet ; sa pièce reste à prouver, action 32 bis)',
  ouvertureSansOrigine: 'pièce d\'ouverture : aucune écriture du 31/12 de l\'exercice précédent au FEC qui l\'annule (à prouver, action 32 ter)',
  // lot B2-2-2 (action 32 ter) : à-nouveaux comparés au bilan de clôture du FEC N-1 (PCG art. 112-2), conformité seulement
  anConforme: 'à-nouveau conforme au bilan de clôture du FEC de l\'exercice précédent (solde reporté à prouver par sa pièce ou la liasse, action 32 ter)',
  anEcart: 'à-nouveau ≠ solde de clôture du FEC de l\'exercice précédent',
  anManquant: 'solde de clôture du FEC de l\'exercice précédent sans à-nouveau',
  anHorsFec: 'à-nouveau sur un compte absent du FEC de l\'exercice précédent',
  anGestion: 'à-nouveau sur un compte de gestion (classe 6 ou 7)',
  anSpecial: 'compte spécial (classe 8 ou 9) soldé au FEC de l\'exercice précédent',
  anDate: 'à-nouveau hors du 1er jour de l\'exercice',
  anClasse: 'compte du FEC de l\'exercice précédent sans compte général lisible',
  anAuxDeux: 'compte auxiliaire rattaché à deux comptes généraux au FEC de l\'exercice précédent',
  // lot B2-3-1 (action 32 quater) : pièce d'achat ou de vente de titres prouvée par une opération de l'historique contrôlé
  titresForme: 'pièce de titres : forme inattendue (attendu : 3 lignes, titres au débit et au crédit, frais au débit, pièce équilibrée)',
  titresOperation: 'pièce de titres : aucune ou plusieurs opérations de l\'historique du compte-titres de même date, type, frais et net',
  titresPrix: 'prix unitaire non imprimé à l\'historique : prix brut = net ∓ frais par l\'équilibre de la pièce',
  titresFraisCompte: (/** @type {string} */ c, /** @type {string} */ r) => `frais au compte ${c} du cabinet ; règle du journal de l'appli : ${r}`,
  // lot B2-3-2 (action 32 quater) : statut de chaque solde de l'exigence, jamais prouvé dans ce lot
  soldeTotal: 'total imprimé du grand livre absent ou refusé : solde non retenu',
  soldeEcart: 'Σ des écritures ≠ total imprimé du grand livre : solde non retenu',
  soldeSansPiece: 'compte sans pièce configurée (à chercher, action 32 quater)',
  soldePiece: (/** @type {string} */ etat, /** @type {string} */ piece, /** @type {string} */ fouille) => etat === 'trouvee'
    ? `pièce trouvée, non lue (preuve du solde à faire, action 32 quater) : ${piece}`
    : etat === 'lue' ? `pièce lue, solde non encore prouvé (action 32 quater) : ${piece}`
    : etat === 'a-verifier' ? `pièce à vérifier (fouille du ${fouille || 'date non notée'}) : ${piece}`
    : etat === 'introuvable' ? `pièce introuvable (fouille du ${fouille || 'date non notée'}) : ${piece}`
    : `état de pièce « ${etat} » non reconnu dans le réglage (lot B2-3-2c : jamais lu comme « introuvable »)`,
  // lot B2-3-3a-2 : solde de compte courant prouvé par le rapport spécial des conventions de la société liée (REFERENCE règle 16)
  soldeConventionEcart: 'solde ≠ solde imprimé au rapport spécial des conventions de la société liée',
  soldeConventionAmbigu: 'rapport des conventions rattaché à plusieurs comptes, ou compte rattaché à plusieurs rapports : lien non retenu',
  soldeConventionNonControle: 'un rapport des conventions de l\'exercice est à prouver (non lu ou hors format) : aucun lien par nom retenu',
  soldeConventionTitulaire: 'rapport des conventions de la société liée : aucune ou plusieurs phrases de solde au nom de l\'entité',
  icnePlusieurs: 'intérêts courus passés dans plusieurs pièces de l\'exercice',
  // lot B2-3-4b (action 32 quater) : produit de cession de titres prouvé par le relevé annuel des cessions et l'historique du compte-titres
  plusValueDocs: 'plus-value : relevé annuel des cessions ou historique du compte-titres de l\'exercice non lu ou à prouver',
  plusValueVente: 'plus-value : cessions du relevé et ventes de l\'historique non appariées une pour une (date, ISIN, prix brut = net + frais)',
  plusValueAchat: 'plus-value : coût d\'une cession ≠ un achat de l\'exercice de même valeur et quantité (position d\'ouverture ou coût moyen), ou achat non cédé',
  plusValueCompte: 'plus-value : compte titres avec à-nouveau ou non soldé au 31/12',
  plusValuePerte: 'plus-value : moins-values imprimées non nulles (format non lu)',
  plusValueEcart: 'plus-value : solde ≠ gains imprimés + frais des achats et ventes cédés',
  plusValueMontant: 'plus-value : montant d\'une cession nul ou négatif (moins-value : charge, format non traité)',
  plusValuePieces: 'plus-value : pièce d\'inventaire du compte titres à prouver, opération sans pièce prouvée, ou pièce de constatation absente ou multiple',
};

/**
 * @typedef {{ compte: string, date: string | null, piece: string | null, journal: string | null, libelle: string, debit: number, credit: number }} Ecriture
 * @typedef {{ id: string, objet: string, comptes: string[], regle: string, source: string | null, piece: string, action?: string, preuve?: { type: string, entrees?: string[], contrepartie?: string, entree?: string, compte?: string, frais?: string, fraisRegle?: string } }} Rubrique
 * @typedef {{ valeurs: number[], docs: string[], cles?: string[], manquantes: string[] }} Icne
 * @typedef {{ doc: string, denomination: string | null, soldes: { cle: string, titulaire: string, sens: string, montant: number }[] }} Convention
 * @typedef {{ doc: string | null, operations: { cle: string, date: string, type: string, montant: number, frais: number, valeur?: string, quantite?: string }[], manquantes: string[] }} Titres
 * @typedef {{ doc: string | null, moinsValues: number | null, cessions: { cle: string, date: string | null, isin: string, brut: number, gain: number }[], manquantes: string[] }} Cessions
 * @typedef {{ cle: string, compte: string, general: string, date: string, journal: string, ecriture: string, solde: number }} LigneFec
 * @param {{ an: number, ecritures: Ecriture[], refus: number, comptesTotalLu: string[], ecartsGl: number, icne?: Icne | null, titres?: Titres | null, fecN1?: LigneFec[] | null, liasseN1?: any, reglesLiasse?: any, totauxGl?: Record<string, { debit: number, credit: number, solde: number, lib?: string }> | null, conventions?: Convention[] | { horsControle: number } | null, cessions?: Cessions | null,
 *   cfg: { journaux: string[], rubriques: Rubrique[], aNouveaux?: { journal: string, resultat: { benefice: string, perte: string }, source: string } } }} d
 */
export function inventaireEntite({ an, ecritures, refus, comptesTotalLu, ecartsGl, cfg, icne = null, titres = null, fecN1 = null, totauxGl = null, conventions = null, cessions = null, liasseN1 = undefined, reglesLiasse = null }) {
  /** @type {string[]} */ const erreurs = [];
  if (refus) erreurs.push(`${refus} écriture(s) du grand livre refusée(s) par le lecteur`);
  if (ecartsGl) erreurs.push(`${ecartsGl} compte(s) du grand livre : Σ des écritures ≠ total imprimé`);
  const sansJournal = ecritures.filter((e) => !e.journal).length;
  if (sansJournal) erreurs.push(`${sansJournal} écriture(s) sans journal lu`);
  // lot B2-1a-2 : plusieurs journaux du cabinet (inventaire DK, OD) ; l'ancienne clé « journal » seule est refusée
  const journaux = Array.isArray(cfg.journaux) ? cfg.journaux : [];
  if (!journaux.length) erreurs.push('réglage d\'inventaire sans journaux');
  /** @type {Map<string, Rubrique>} */ const parCompte = new Map();
  for (const r of cfg.rubriques) for (const c of r.comptes) {
    if (parCompte.has(c)) erreurs.push(`compte ${c} dans deux rubriques`);
    parCompte.set(c, r);
  }
  const lu = new Set(comptesTotalLu);
  /** @type {Map<string, Ecriture[]>} */ const pieces = new Map();
  for (const e of ecritures) if (e.journal && journaux.includes(e.journal)) {
    const k = `${e.journal}|${e.piece}|${e.date}`;
    pieces.set(k, [...(pieces.get(k) || []), e]);
  }
  /** @type {Record<string, number>} */ const parJournal = Object.fromEntries(journaux.map((j) => [j, 0]));
  for (const [k] of pieces) parJournal[k.split('|')[0]]++;
  const vides = journaux.filter((j) => !parJournal[j]).length;
  if (vides) erreurs.push(`${vides} journal(aux) du cabinet sans pièce lue`);
  const ouverture = `${an}-01-01`;
  let desequilibrees = 0;
  const conformite = fecN1 ? conformiteN1(an, pieces, ouverture, fecN1, journaux) : null;
  // relecture code 1 : sortie indépendante de l'ordre des faits relus (1er passage = ordre du texte, ensuite ordre des clés)
  const ordre = (/** @type {Ecriture} */ x) => `${x.compte}|${String(x.debit).padStart(15, '0')}|${String(x.credit).padStart(15, '0')}|${x.libelle}`;
  for (const [k, l] of pieces) pieces.set(k, [...l].sort((a, b) => ordre(a).localeCompare(ordre(b))));
  /** @type {Set<string>} */ const utilisees = new Set();
  // lot B2-3-5b : intérêts de comptes courants (rubrique à preuve « interets-conventions »), contexte de l'exercice calculé une fois
  const rubInt = /** @type {any} */ (cfg.rubriques.find((r) => r.preuve && r.preuve.type === 'interets-conventions'));
  const titEntite = /** @type {any} */ (cfg).soldes && /** @type {any} */ (cfg).soldes.preuve ? String(/** @type {any} */ (cfg).soldes.preuve.titulaire || '') : '';
  if (rubInt && !titEntite) erreurs.push('réglage : intérêts de comptes courants sans titulaire de l\'entité (soldes.preuve.titulaire)');
  const ctxInt = rubInt && titEntite ? contexteInterets({ an, ecritures, journaux, journalAn: /** @type {any} */ (cfg).aNouveaux ? /** @type {any} */ (cfg).aNouveaux.journal : null, preuve: rubInt.preuve, titulaire: titEntite, conventions }) : null;
  if (ctxInt && ctxInt.erreur) erreurs.push(ctxInt.erreur);
  const sortie = [...pieces.values()].sort((a, b) => `${a[0].date}|${a[0].piece}|${a[0].journal}`.localeCompare(`${b[0].date}|${b[0].piece}|${b[0].journal}`)).map((lignes) => {
    const { journal, piece, date } = lignes[0];
    const deb = lignes.reduce((s, l) => s + l.debit, 0), cre = lignes.reduce((s, l) => s + l.credit, 0);
    if (deb !== cre) desequilibrees++;
    const rubriques = [...new Set(lignes.map((l) => parCompte.get(l.compte)).filter(Boolean))];
    /** @type {string[]} */ const raisons = [];
    if (!rubriques.length) raisons.push(RAISONS_INVENTAIRE.horsRubrique);
    else {
      if (date === ouverture) {
        const c = conformite && conformite.get(`${journal}|${piece}|${date}`);
        raisons.push(!conformite ? RAISONS_INVENTAIRE.ouverture : c && c.conforme ? RAISONS_INVENTAIRE.ouvertureConforme : RAISONS_INVENTAIRE.ouvertureSansOrigine);
      }
      for (const r of rubriques) {
        raisons.push(RAISONS_INVENTAIRE.pieceNonLue(/** @type {Rubrique} */ (r).piece));
        if (!/** @type {Rubrique} */ (r).source) raisons.push(RAISONS_INVENTAIRE.aSourcer);
        if (/** @type {Rubrique} */ (r).action) raisons.push(RAISONS_INVENTAIRE.action(/** @type {string} */ (/** @type {Rubrique} */ (r).action)));
      }
      const contreparties = new Set(rubriques.map((r) => /** @type {Rubrique} */ (r).preuve && /** @type {any} */ (r).preuve.contrepartie).filter(Boolean));
      if (lignes.some((l) => (parCompte.has(l.compte) || contreparties.has(l.compte)) && !lu.has(l.compte))) raisons.push(RAISONS_INVENTAIRE.totalRefuse);
    }
    const type = rubriques.length === 1 && /** @type {Rubrique} */ (rubriques[0]).preuve ? /** @type {any} */ (rubriques[0]).preuve.type : null;
    const r0 = /** @type {Rubrique} */ (rubriques[0]);
    const preuve = type === 'interets-conventions' ? (ctxInt ? preuveInterets({ lignes, raisons, permises: [RAISONS_INVENTAIRE.pieceNonLue(r0.piece), ...(r0.action ? [RAISONS_INVENTAIRE.action(r0.action)] : [])], ctx: ctxInt }) : { ok: false, raisons: [], docs: [] })
      : type === 'titres' ? preuveTitres({ an, date, lignes, rubrique: /** @type {Rubrique} */ (rubriques[0]), raisons, titres, ouverture, utilisees })
      : preuveIcne({ an, date, lignes, rubriques: /** @type {Rubrique[]} */ (rubriques), raisons, ecritures, icne, ouverture });
    return { journal, piece, date, rubriques: rubriques.map((r) => /** @type {Rubrique} */ (r).id), statut: preuve.ok ? 'prouvee' : 'a-prouver', raisons: preuve.ok ? [] : [...new Set([...raisons, ...preuve.raisons])], preuves: preuve.ok ? preuve.docs : [],
      ...(preuve.ok && preuve.notes && preuve.notes.length ? { notes: preuve.notes } : {}),
      ...(conformite && date === ouverture ? { fecN1: conformite.get(`${journal}|${piece}|${date}`) } : {}),
      ...(preuve.ok ? appliDe(an, type, r0, icne, /** @type {any} */ (preuve).faits) : {}),
      // lot FCI-B3-78a-2b-1 : pièce titres du cabinet appariée à UNE opération : comparaison seulement (l'écriture vient de l'opération)
      ...(preuve.ok && type === 'titres' && /** @type {any} */ (preuve).op ? { couverte: String(/** @type {any} */ (preuve).op.cle) } : {}),
      lignes: lignes.map((l) => ({ compte: l.compte, libelle: l.libelle, debit: l.debit, credit: l.credit, valeur: 'lu-cabinet' })) };
  });
  if (desequilibrees) erreurs.push(`${desequilibrees} pièce(s) du cabinet déséquilibrée(s)`);
  /** @type {any} */ const cfgAn = /** @type {any} */ (cfg).aNouveaux;
  // lot FCI-32ter-1 : bilan 2033-A N-1 du cabinet comparé (liasseN1 undefined = réglage absent, pas de comparaison)
  const liasse = cfgAn && liasseN1 !== undefined ? liasseN1Entite(fecN1, liasseN1, reglesLiasse, cfgAn) : null;
  const aNouveaux = cfgAn ? aNouveauxEntite(an, ecritures, fecN1, cfgAn, lu, liasse) : null;
  if (aNouveaux && aNouveaux.erreur) erreurs.push(aNouveaux.erreur);
  /** @type {any} */ const cfgSoldes = /** @type {any} */ (cfg).soldes;
  const rubTitres = /** @type {any} */ (cfg.rubriques.find((r) => r.preuve && r.preuve.type === 'titres'));
  const soldes = cfgSoldes ? soldesEntite(ecritures, totauxGl, cfgSoldes, conventions, { an, sortie, titres, cessions, compteTitres: rubTitres ? rubTitres.preuve.compte : null, journalAn: cfgAn ? cfgAn.journal : null }, ctxInt ? { ctx: ctxInt, sortie, rubriqueId: rubInt.id } : null) : null;
  const compteurs = {
    pieces: sortie.length, ...Object.fromEntries(Object.entries(parJournal).map(([j, n]) => [`journal_${j}`, n])), lignes: sortie.reduce((s, p) => s + p.lignes.length, 0),
    prouvees: sortie.filter((p) => p.statut === 'prouvee').length, aProuver: sortie.filter((p) => p.statut === 'a-prouver').length, sansStatut: sortie.filter((p) => !p.statut).length,
    horsRubrique: sortie.filter((p) => !p.rubriques.length).length, ouverture: sortie.filter((p) => p.rubriques.length && p.date === ouverture).length,
    ouvertureConformes: sortie.filter((p) => p.rubriques.length && p.date === ouverture && p.fecN1 && p.fecN1.conforme).length,
    ...(aNouveaux ? { aNouveaux: aNouveaux.comptes.length, aNouveauxConformes: aNouveaux.comptes.filter((c) => c.conforme).length } : {}),
    ...(liasse ? { liasseN1: liasse.lue ? 1 : 0, ...Object.fromEntries(Object.entries(/** @type {Record<string, number>} */ (liasse.compteurs)).map(([k, v]) => [`liasse${k[0].toUpperCase()}${k.slice(1)}`, v])) } : {}),
    ...(soldes ? { soldes: soldes.length, soldesProuves: soldes.filter((x) => x.statut === 'prouvee').length, soldesNonRetenus: soldes.filter((x) => x.solde === null).length, soldesSansStatut: soldes.filter((x) => !x.statut).length } : {}),
  };
  const titresAppli = rubTitres && rubTitres.preuve.fraisAppli ? titresAppliDe(an, titres) : null;
  // lot FCI-B3-78a-2b-2 : plus-value de l'appli (paires lues) ; pièce de constatation du cabinet = comparaison seulement
  const cPv = cfgSoldes && cfgSoldes.plusValue ? String(cfgSoldes.plusValue.compte) : null;
  const plusValueAppli = titresAppli && cPv ? plusValueAppliDe(an, titres, cessions) : null;
  if (plusValueAppli && plusValueAppli.lu && plusValueAppli.paires.length) {
    const cT = String(rubTitres.preuve.compte);
    const constat = sortie.filter((p) => p.date !== ouverture && !p.couverte && p.lignes.length === 2
      && p.lignes.some((l) => String(l.compte) === cT && l.debit > 0 && !l.credit) && p.lignes.some((l) => String(l.compte) === cPv && l.credit > 0 && !l.debit)
      && p.lignes[0].debit + p.lignes[1].debit === p.lignes[0].credit + p.lignes[1].credit);
    const total = plusValueAppli.paires.reduce((s, x) => s + x.montant, 0);
    if (constat.length && constat.reduce((s, p) => s + p.lignes.reduce((t, l) => t + l.debit, 0), 0) === total) for (const p of constat) /** @type {any} */ (p).couverte = 'plus-value';
  }
  return { pieces: sortie, compteurs, erreurs, ...(aNouveaux ? { aNouveaux: aNouveaux.comptes } : {}), ...(liasse ? { liasseN1: { lue: liasse.lue, raison: liasse.raison, cases: liasse.cases, non_classes: liasse.nonClasses || [] } } : {}), ...(soldes ? { soldes } : {}), ...(titresAppli ? { titresAppli } : {}), ...(plusValueAppli ? { plusValueAppli } : {}) };
}

/**
 * Lot FCI-B3-78a-2b-2 : paires cession ↔ vente ↔ achat lues (pairesCessions) pour l'écriture de plus-value de l'appli.
 * @param {number} an @param {any} titres @param {any} cessions
 * @returns {{ lu: true, paires: { date: string, cession: string, vente: string, achat: string, montant: number }[] } | { lu: false, raison: string }}
 */
function plusValueAppliDe(an, titres, cessions) {
  const pc = pairesCessions(an, titres, cessions);
  return pc.ok ? { lu: true, paires: pc.paires } : { lu: false, raison: pc.raison };
}

/**
 * Lot FCI-B3-78a-2b-1 (plan /mnt/project-files/refaire-zero/fci/plan-B3-78a2b.md v3-v4) : frais sur titres de l'appli construits depuis
 * CHAQUE opération ACHAT COMPTANT / VENTE COMPTANT de l'historique contrôlé du compte-titres datée dans l'exercice, au frais IMPRIMÉ
 * (entier > 0 ; frais 0 : aucune écriture), jamais depuis les pièces du cabinet (comparaison seulement). `cles` = toutes les opérations
 * de l'exercice (frais 0 et coupons compris) : contrôle inverse du journal (toute ligne de banque titres reliée à une opération lue).
 * Historique absent, à prouver ou incomplet : lu = false avec la raison.
 * @param {number} an @param {Titres | null} titres
 * @returns {{ lu: true, operations: { cle: string, date: string, frais: number }[], cles: string[], autresFrais: number } | { lu: false, raison: string }}
 */
function titresAppliDe(an, titres) {
  if (!titres || !titres.doc || titres.manquantes.length) return { lu: false, raison: titres && titres.manquantes.length ? titres.manquantes.join(' ; ') : 'historique du compte-titres de l\'exercice non lu' };
  const ops = titres.operations.filter((o) => typeof o.date === 'string' && o.date.startsWith(`${an}-`));
  const autres = ops.filter((o) => o.type !== 'ACHAT COMPTANT' && o.type !== 'VENTE COMPTANT' && o.frais !== 0).length; // frais d'une autre opération (coupon…) : non traités, à prouver
  return { lu: true, cles: ops.map((o) => String(o.cle)), autresFrais: autres, operations: ops.filter((o) => (o.type === 'ACHAT COMPTANT' || o.type === 'VENTE COMPTANT') && Number.isInteger(o.frais) && o.frais > 0).map((o) => ({ cle: String(o.cle), date: o.date, frais: o.frais })) };
}

/**
 * Lot FCI-B3-78a-2a-1 (plan /mnt/project-files/refaire-zero/fci/plan-B3-78a2.md § 6-7) : écriture de l'appli d'une pièce d'inventaire
 * PROUVÉE, construite depuis les valeurs imprimées lues et la config, JAMAIS depuis les lignes du cabinet (celles-ci ne servent qu'à
 * dire quelle pièce comparer : l'écriture n'existe que si la pièce du cabinet concorde au centime).
 * ICNE (rubrique à preuve « icne », un seul compte en config) : une paire par ICNE imprimé au 31/12 des relevés contrôlés : débit compte
 * de la rubrique / crédit preuve.contrepartie, au 31/12 de l'exercice (date d'arrêté imprimée et contrôlée, icneAu ; PCG art. 112-3 :
 * produits acquis à la clôture). Autres rubriques : aucune écriture de l'appli (lots suivants).
 * @param {number} an @param {string | null} type @param {Rubrique} r0 @param {Icne | null} icne @param {{ cle: string, montant: number }[]} [faits]
 * @returns {{ appli?: { date: string, lignes: { compte: string, debit: number, credit: number }[], preuves: string[] } }}
 */
function appliDe(an, type, r0, icne, faits) {
  const p = /** @type {any} */ (r0 && r0.preuve);
  // lot FCI-B3-78a-2a-2 : intérêts de comptes courants : une paire par fait créditeur retenu par la preuve de CETTE pièce
  // (rapport des conventions, montant imprimé) : débit preuve.compte (PCG 4558, intérêts courus des comptes courants d'associés) /
  // crédit preuve.produit, au 31/12 de l'exercice (date d'inventaire, PCG art. 112-3 ; exercice = celui du rapport contrôlé)
  if (p && p.type === 'interets-conventions' && type === 'interets-conventions') {
    if (!Array.isArray(faits) || !faits.length || faits.some((f) => !Number.isInteger(f.montant) || f.montant <= 0 || !f.cle) || !p.compte || !p.produit) return {};
    return { appli: { date: `${an}-12-31`, preuves: faits.map((f) => f.cle), lignes: faits.flatMap((f) => [{ compte: String(p.compte), debit: f.montant, credit: 0 }, { compte: String(p.produit), debit: 0, credit: f.montant }]) } };
  }
  if (!p || p.type !== 'icne' || type !== 'icne' || !icne || !icne.valeurs.length || r0.comptes.length !== 1) return {};
  return { appli: { date: `${an}-12-31`, preuves: [...(icne.cles || icne.docs)], lignes: icne.valeurs.flatMap((v) => [{ compte: r0.comptes[0], debit: v, credit: 0 }, { compte: String(p.contrepartie), debit: 0, credit: v }]) } };
}

/**
 * Lot FCI-B2-1b-1 (plan plan-B2-1.md B2-1b-1 v2) : preuve d'une pièce de clôture des intérêts courus par les ICNE imprimés des relevés
 * annuels CONTRÔLÉS de l'exercice. Preuve de la pièce entière, jamais d'un lien ligne ↔ contrat : pièce du 31/12, seule rubrique à
 * preuve « icne », seulement des débits sur ses comptes et des crédits sur sa contrepartie, ensembles débits = crédits = ICNE au centime,
 * aucun autre débit de ces comptes dans l'exercice hors ouverture, aucune entrée manquante, seule raison restante « pièce non lue ».
 * @param {{ an: number, date: string | null, lignes: Ecriture[], rubriques: Rubrique[], raisons: string[], ecritures: Ecriture[], icne: Icne | null, ouverture: string }} d
 * @returns {{ ok: boolean, raisons: string[], docs: string[], notes?: string[] }}
 */
function preuveIcne({ an, date, lignes, rubriques, raisons, ecritures, icne, ouverture }) {
  const non = (/** @type {string[]} */ r) => ({ ok: false, raisons: r, docs: [] });
  if (rubriques.length !== 1 || !rubriques[0].preuve || rubriques[0].preuve.type !== 'icne') return non([]);
  const r = rubriques[0], p = /** @type {{ type: string, entrees: string[], contrepartie: string }} */ (r.preuve);
  if (date !== `${an}-12-31`) return non([]);
  if (!icne) return non([]);
  if (icne.manquantes.length) return non(icne.manquantes);
  const bloquantes = raisons.filter((x) => x !== RAISONS_INVENTAIRE.pieceNonLue(r.piece));
  if (bloquantes.length) return non([]);
  const forme = lignes.every((l) => (r.comptes.includes(l.compte) && l.debit > 0 && !l.credit) || (l.compte === p.contrepartie && l.credit > 0 && !l.debit));
  if (!forme) return non([RAISONS_INVENTAIRE.icneForme]);
  const tri = (/** @type {number[]} */ a) => [...a].sort((x, y) => x - y).join(',');
  const debits = lignes.filter((l) => r.comptes.includes(l.compte)).map((l) => l.debit), credits = lignes.filter((l) => l.compte === p.contrepartie).map((l) => l.credit);
  const exercice = ecritures.filter((e) => r.comptes.includes(e.compte) && e.debit > 0 && e.date !== ouverture);
  if (exercice.length !== debits.length) return non([RAISONS_INVENTAIRE.icnePlusieurs]);
  if (tri(debits) !== tri(credits) || tri(debits) !== tri(icne.valeurs)) return non([RAISONS_INVENTAIRE.icneEcart]);
  return { ok: true, raisons: [], docs: icne.docs };
}

/**
 * Lot FCI-B2-3-2 (plan plan-B2-3.md B2-3-2 v2 relu « pro », REFERENCE règle 16) : statut de chaque solde de l'exigence 32 quater. Comptes =
 * comptes du grand livre (total imprimé ou écritures) commençant par une racine ou égaux à un compte exact de la config. Solde = solde du
 * total imprimé (débit − crédit déjà contrôlé), retenu seulement s'il est égal à Σ des écritures rangées ; sinon null avec raison. Statut
 * toujours « a-prouver » : raison = état de la pièce (lue, trouvée non lue, à vérifier, introuvable) ou compte sans pièce configurée.
 * @param {Ecriture[]} ecritures @param {Record<string, { debit: number, credit: number, solde: number, lib?: string }> | null} totaux
 * Lot B2-3-3a-2 : compte de la racine de c.preuve rattaché à UN rapport des conventions contrôlé de l'exercice d'une société liée quand
 * tous les mots de son libellé lu au grand livre (sans « C/C » ni forme juridique) sont dans la dénomination lue du rapport, et que ce
 * rapport ne se rattache à aucun autre compte ; une seule phrase de solde au nom de l'entité (motif c.preuve.titulaire) ; attendu =
 * +montant si « créditeur » chez la société (créance de l'entité, débit − crédit positif), −montant si « débiteur » ; égal au solde
 * retenu → « prouvee » (preuves : rapport, phrase). Jamais de preuve sans solde retenu.
 * @param {{ racines: string[], comptes: string[], fouille: string, pieces: Record<string, { etat: string, piece: string }>, preuve?: { entree: string, racine: string, titulaire: string }, plusValue?: { compte: string, entree: string }, interets?: { compte: string } }} c
 * @param {Convention[] | { horsControle: number } | null} [conventions] (horsControle : un document de l'entrée non contrôlé, aucun lien)
 * @param {{ an: number, sortie: any[], titres: Titres | null, cessions: Cessions | null, compteTitres: string | null, journalAn: string | null } | null} [pv] (lot B2-3-4b)
 * @param {{ ctx: any, sortie: any[], rubriqueId: string } | null} [it] (lot B2-3-5b : intérêts de comptes courants)
 * @returns {{ compte: string, solde: number | null, statut: string, raisons: string[], preuves?: string[], notes?: string[] }[]}
 */
function soldesEntite(ecritures, totaux, c, conventions = null, pv = null, it = null) {
  const pris = (/** @type {string} */ x) => (c.racines || []).some((r) => x.startsWith(r)) || (c.comptes || []).includes(x);
  /** @type {Map<string, number>} */ const somme = new Map();
  for (const e of ecritures) if (pris(e.compte)) somme.set(e.compte, (somme.get(e.compte) || 0) + e.debit - e.credit);
  // lot B2-3-5b : compte d'intérêts (soldes.interets, facultatif) hors du lien par nom ; ajouté s'il est absent mais imprimé dans un rapport
  const cInt = c.interets && it ? String(c.interets.compte) : null;
  const presents = [...new Set([...somme.keys(), ...Object.keys(totaux || {}).filter(pris)])];
  const ajoute = !!cInt && !presents.includes(cInt) && interetsImprimes(it && it.ctx);
  const comptes = [...presents, ...(ajoute && cInt ? [cInt] : [])].sort();
  const liens = c.preuve && conventions ? liensConventions(comptes.filter((x) => x !== cInt), totaux, conventions, c.preuve.racine) : new Map();
  /** solde retenu : total imprimé entier = Σ des écritures lues, sinon null avec sa raison */
  const soldeDe = (/** @type {string} */ x) => {
    const t = totaux && totaux[x];
    if (!t || !Number.isInteger(t.solde)) return { solde: null, raison: RAISONS_INVENTAIRE.soldeTotal };
    if (t.solde !== (somme.get(x) || 0)) return { solde: null, raison: RAISONS_INVENTAIRE.soldeEcart };
    return { solde: t.solde, raison: null };
  };
  // lot B2-3-4b : produit de cession de titres (config soldes.plusValue.compte), calculé une fois
  const pvRes = c.plusValue && pv ? preuvePlusValue({ ...pv, ecritures, totaux, compte: c.plusValue.compte, solde: soldeDe(c.plusValue.compte).solde }) : null;
  return comptes.map((x) => {
    /** @type {string[]} */ const raisons = [];
    if (ajoute && x === cInt && it) {
      const r = soldeInterets({ ecritures, solde: null, sortie: it.sortie, rubriqueId: it.rubriqueId, ctx: it.ctx });
      return { compte: x, solde: null, statut: 'a-prouver', raisons: r.ok ? [] : r.raisons };
    }
    const { solde, raison } = soldeDe(x);
    if (raison) raisons.push(raison);
    if (cInt && x === cInt && it) {
      const r = soldeInterets({ ecritures, solde, sortie: it.sortie, rubriqueId: it.rubriqueId, ctx: it.ctx });
      if (r.ok && solde !== null) return { compte: x, solde, statut: 'prouvee', raisons: [], preuves: r.preuves, notes: r.notes };
      return { compte: x, solde, statut: 'a-prouver', raisons: [...raisons, ...(r.ok ? [] : r.raisons)] };
    }
    const p = c.pieces && c.pieces[x];
    if (pvRes && c.plusValue && x === c.plusValue.compte) {
      if (pvRes.ok) return { compte: x, solde, statut: 'prouvee', raisons: [], preuves: pvRes.preuves };
      raisons.push(pvRes.raison);
    }
    const lien = c.preuve && x.startsWith(c.preuve.racine) ? liens.get(x) : undefined;
    if (lien && lien.raison) raisons.push(lien.raison);
    else if (lien && lien.doc) {
      const ph = lien.doc.soldes.filter((s) => new RegExp(/** @type {any} */ (c.preuve).titulaire).test(s.titulaire));
      if (ph.length !== 1) raisons.push(RAISONS_INVENTAIRE.soldeConventionTitulaire);
      else if (solde !== null && solde === (ph[0].sens === 'crediteur' ? ph[0].montant : -ph[0].montant)) return { compte: x, solde, statut: 'prouvee', raisons: [], preuves: [lien.doc.doc, ph[0].cle] };
      else if (solde !== null) raisons.push(RAISONS_INVENTAIRE.soldeConventionEcart);
    }
    raisons.push(p ? RAISONS_INVENTAIRE.soldePiece(p.etat, p.piece, c.fouille) : RAISONS_INVENTAIRE.soldeSansPiece);
    return { compte: x, solde, statut: 'a-prouver', raisons };
  });
}

/** ISIN valide (ISO 6166 : 2 lettres, 9 alphanumériques, chiffre de contrôle de Luhn sur les lettres converties en nombres) */
export const isinValide = (/** @type {string} */ x) => {
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(x)) return false;
  const ch = x.split('').map((c) => (/\d/.test(c) ? c : String(c.charCodeAt(0) - 55))).join('');
  let s = 0; for (let i = 0; i < ch.length; i++) { let d = Number(ch[ch.length - 1 - i]); if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; } s += d; }
  return s % 10 === 0;
};
/** même ISIN : égalité brute avec clé juste, sinon formes où la lettre O des caractères 3 à 12 devient 0 (lecture OCR), clé juste */
export const memeIsin = (/** @type {string} */ a, /** @type {string} */ b) => {
  if (a === b) return isinValide(a);
  const n = (/** @type {string} */ x) => x.slice(0, 2) + x.slice(2).replace(/O/g, '0');
  return n(a) === n(b) && isinValide(n(a));
};

/**
 * Lot FCI-B3-78a-2b-2 (plan plan-B3-78a2b2.md v2.1 « pro ») : appariement UNIQUE cession ↔ vente ↔ achat, côté documents seulement
 * (relevé annuel des cessions + historique du compte-titres contrôlés), utilisé par la preuve du solde du cabinet (preuvePlusValue)
 * ET par l'écriture de l'appli. Gardes : documents complets ; moins-values imprimées = 0 ; ventes de l'année = cessions ; chaque
 * cession datée ; une seule vente (date, ISIN, brut = net + frais) ; UN SEUL achat candidat (même ISIN et quantité, coût = brut − frais
 * de vente − gain, daté au plus tard le jour de la cession ; plusieurs = « à prouver », jamais un choix) ; aucun achat de l'année non
 * cédé ; montant > 0. Montant de la paire = gain imprimé + frais de vente + frais d'achat (PCG 221-1 → 213-8 : frais en charges, produit
 * 767 = brut de cession − brut d'achat). Limite : lots du même titre à prix différents cédés en partie = « à prouver » (ni PEPS ni CMP).
 * Année sans vente ni cession lue : paires vides.
 * @param {number} an @param {any} titres @param {any} cessions
 * @returns {{ ok: true, paires: { date: string, cession: string, vente: string, achat: string, montant: number }[] } | { ok: false, raison: string }}
 */
export function pairesCessions(an, titres, cessions) {
  const non = (/** @type {string} */ raison) => /** @type {{ ok: false, raison: string }} */ ({ ok: false, raison });
  if (!titres || !cessions || titres.manquantes.length || cessions.manquantes.length || !titres.doc || !cessions.doc) return non(RAISONS_INVENTAIRE.plusValueDocs);
  if (cessions.moinsValues !== 0) return non(RAISONS_INVENTAIRE.plusValuePerte);
  const isin = (/** @type {any} */ o) => { const m = / - ([A-Z0-9]{12})$/.exec(String(o.valeur || '')); return m ? m[1] : ''; };
  const ops = titres.operations.filter((/** @type {any} */ o) => typeof o.date === 'string' && o.date.startsWith(`${an}-`));
  const ventes = ops.filter((/** @type {any} */ o) => o.type === 'VENTE COMPTANT'), achats = ops.filter((/** @type {any} */ o) => o.type === 'ACHAT COMPTANT');
  if (ventes.length !== cessions.cessions.length || cessions.cessions.some((/** @type {any} */ c) => !c.date)) return non(RAISONS_INVENTAIRE.plusValueVente);
  /** @type {Set<string>} */ const pris = new Set();
  /** @type {{ date: string, cession: string, vente: string, achat: string, montant: number }[]} */ const paires = [];
  for (const c of [...cessions.cessions].sort((x, y) => String(x.date).localeCompare(String(y.date)))) {
    const v = ventes.filter((/** @type {any} */ o) => !pris.has(o.cle) && o.date === c.date && memeIsin(isin(o), c.isin) && o.montant + o.frais === c.brut);
    if (v.length !== 1) return non(RAISONS_INVENTAIRE.plusValueVente);
    pris.add(v[0].cle);
    const cout = c.brut - v[0].frais - c.gain;
    const a = achats.filter((/** @type {any} */ o) => !pris.has(o.cle) && o.date <= String(c.date) && memeIsin(isin(o), c.isin) && o.quantite !== '' && o.quantite === v[0].quantite && -o.montant === cout);
    if (a.length !== 1) return non(RAISONS_INVENTAIRE.plusValueAchat);
    pris.add(a[0].cle);
    const montant = c.gain + v[0].frais + a[0].frais;
    if (!Number.isInteger(montant) || montant <= 0) return non(RAISONS_INVENTAIRE.plusValueMontant);
    paires.push({ date: String(c.date), cession: String(c.cle), vente: String(v[0].cle), achat: String(a[0].cle), montant });
  }
  if (achats.some((/** @type {any} */ o) => !pris.has(o.cle))) return non(RAISONS_INVENTAIRE.plusValueAchat);
  return { ok: true, paires };
}

/**
 * Lot FCI-B2-3-4b (plan plan-B2-3-4.md v2.1 relu « pro » ; PCG art. 222-1, 221-1 → 213-8, frais en charges ; compte 767 du plan de
 * comptes) : solde du compte de produit de cession prouvé si TOUT est vrai (sinon la 1re raison qui échoue) :
 * a. relevé annuel des cessions et historique du compte-titres de l'exercice contrôlés ;
 * b. cession ↔ VENTE COMPTANT un pour un : même date, même ISIN (memeIsin, ISIN = fin « - ISIN » de la valeur imprimée), brut = net + frais ;
 * c. par cession : brut − frais de la vente − gain = |net| d'UN ACHAT COMPTANT non utilisé, même ISIN, même quantité, daté au plus tard
 *    le jour de la vente ; tous les achats de l'exercice utilisés ;
 * d. compte titres sans écriture du journal d'à-nouveaux ni du 1er jour de l'exercice, Σ des écritures = 0 et total imprimé = 0 ;
 * e. moins-values imprimées = 0 ; solde (débit − crédit) = −(Σ gains + Σ frais des achats et ventes utilisés) ;
 * f. pièces d'inventaire touchant le compte titres toutes « prouvee » sauf UNE de constatation (2 lignes : compte titres et compte du
 *    produit, montant = |solde|) ; chaque opération utilisée citée dans les preuves d'une pièce « prouvee » (frais passés en charges).
 * @param {{ an: number, sortie: any[], titres: Titres | null, cessions: Cessions | null, compteTitres: string | null, journalAn: string | null, ecritures: Ecriture[], totaux: Record<string, { solde: number }> | null, compte: string, solde: number | null }} d
 * @returns {{ ok: true, preuves: string[] } | { ok: false, raison: string }}
 */
function preuvePlusValue({ an, sortie, titres, cessions, compteTitres, journalAn, ecritures, totaux, compte, solde }) {
  const non = (/** @type {string} */ raison) => /** @type {{ ok: false, raison: string }} */ ({ ok: false, raison });
  if (!compteTitres) return non(RAISONS_INVENTAIRE.plusValueDocs);
  const pc = pairesCessions(an, titres, cessions);
  if (!pc.ok) return non(pc.raison);
  if (!pc.paires.length) return non(RAISONS_INVENTAIRE.plusValueVente); // lot B2-3-4b : solde prouvé seulement avec au moins une cession
  const pris = new Set(pc.paires.flatMap((p) => [p.vente, p.achat]));
  const attendu = pc.paires.reduce((s, p) => s + p.montant, 0);
  const surTitres = ecritures.filter((e) => e.compte === compteTitres);
  const t = totaux && totaux[compteTitres];
  if (surTitres.some((e) => (journalAn && e.journal === journalAn) || e.date === `${an}-01-01`) || surTitres.reduce((s, e) => s + e.debit - e.credit, 0) !== 0 || !t || t.solde !== 0) return non(RAISONS_INVENTAIRE.plusValueCompte);
  if (solde === null || solde !== -attendu) return non(RAISONS_INVENTAIRE.plusValueEcart);
  const touchent = sortie.filter((p) => p.lignes.some((/** @type {any} */ l) => l.compte === compteTitres));
  const constat = touchent.filter((p) => p.lignes.length === 2 && p.lignes.some((/** @type {any} */ l) => l.compte === compteTitres && l.debit === -solde && !l.credit)
    && p.lignes.some((/** @type {any} */ l) => l.compte === compte && l.credit === -solde && !l.debit));
  if (constat.length !== 1 || touchent.some((p) => p !== constat[0] && p.statut !== 'prouvee')) return non(RAISONS_INVENTAIRE.plusValuePieces);
  const cites = new Set(sortie.filter((p) => p.statut === 'prouvee').flatMap((p) => p.preuves || []));
  if ([...pris].some((k) => !cites.has(k))) return non(RAISONS_INVENTAIRE.plusValuePieces);
  return { ok: true, preuves: [String(/** @type {any} */ (cessions).doc), String(/** @type {any} */ (titres).doc)] };
}

/** mots d'un nom imprimé : « C/C » retiré (la chaîne seule, jamais une lettre isolée), majuscules sans accents, ponctuation et formes juridiques abrégées retirées */
const STOP = new Set(['SCI', 'SC', 'SAS', 'SASU', 'SARL', 'SARLU', 'EURL', 'SA']);
const mots = (/** @type {string | null | undefined} */ l) => String(l || '').replace(/\bC\s*\/\s*C\b/gi, ' ').replace(/\./g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z0-9]+/).filter((m) => m && !STOP.has(m));

/**
 * Lot B2-3-3a-2 : lien compte ↔ rapport des conventions, lu des deux côtés (libellé du compte au grand livre, dénomination du rapport).
 * @param {string[]} comptes @param {Record<string, { lib?: string }> | null} totaux @param {Convention[] | { horsControle: number }} conventions @param {string} racine
 * @returns {Map<string, { doc?: Convention, raison?: string }>}
 */
function liensConventions(comptes, totaux, conventions, racine) {
  /** @type {Map<string, { doc?: Convention, raison?: string }>} */ const out = new Map();
  const libs = new Map(comptes.filter((x) => x.startsWith(racine)).map((x) => [x, mots(totaux && totaux[x] && totaux[x].lib)]));
  if (!Array.isArray(conventions)) { for (const x of libs.keys()) out.set(x, { raison: RAISONS_INVENTAIRE.soldeConventionNonControle }); return out; }
  const va = (/** @type {string[]} */ m, /** @type {Convention} */ d) => { const dn = new Set(mots(d.denomination)); return m.length > 0 && m.every((w) => dn.has(w)); };
  for (const [x, m] of libs) {
    const docs = conventions.filter((d) => va(m, d));
    if (!docs.length) continue;
    const autres = docs.length === 1 ? [...libs].filter(([y, my]) => y !== x && va(my, docs[0])).length : 0;
    out.set(x, docs.length === 1 && !autres ? { doc: docs[0] } : { raison: RAISONS_INVENTAIRE.soldeConventionAmbigu });
  }
  return out;
}

/**
 * Lot FCI-B2-3-1 (plan plan-B2-3.md v2 relu « pro », PCG art. 222-1 et 221-1 → 213-8) : pièce d'achat ou de vente de titres prouvée par
 * UNE opération de l'historique CONTRÔLÉ du compte-titres de l'exercice : pièce de l'exercice (hors ouverture), seule rubrique à preuve
 * « titres », exactement 3 lignes (compte titres au débit, compte titres au crédit, compte de frais au débit), équilibrée ; opération de même
 * date, de type ACHAT COMPTANT (net négatif, |net| = crédit titres) ou VENTE COMPTANT (net = débit titres), frais imprimés = débit des
 * frais ; une seule candidate non déjà utilisée par une pièce précédente. Pièce sans ligne de frais (plus-value, coupon) : pas de preuve.
 * Raisons restantes permises : « pièce non lue » et « traitée aussi en action … » de la rubrique. La preuve ne valide ni le prix unitaire
 * (non imprimé) ni le compte de frais du cabinet : notes.
 * @param {{ an: number, date: string | null, lignes: Ecriture[], rubrique: Rubrique, raisons: string[], titres: Titres | null, ouverture: string, utilisees: Set<string> }} d
 * @returns {{ ok: boolean, raisons: string[], docs: string[], notes?: string[], op?: { cle: string, date: string, frais: number } }}
 */
function preuveTitres({ an, date, lignes, rubrique: r, raisons, titres, ouverture, utilisees }) {
  const non = (/** @type {string[]} */ x) => ({ ok: false, raisons: x, docs: [] });
  const p = /** @type {any} */ (r.preuve);
  if (!date || !date.startsWith(`${an}-`) || date === ouverture) return non([]);
  if (!lignes.some((l) => l.compte === p.frais)) return non([]);
  if (!titres) return non([]);
  if (titres.manquantes.length || !titres.doc) return non(titres.manquantes);
  const permises = [RAISONS_INVENTAIRE.pieceNonLue(r.piece), ...(r.action ? [RAISONS_INVENTAIRE.action(r.action)] : [])];
  if (raisons.some((x) => !permises.includes(x))) return non([]);
  const debT = lignes.filter((l) => l.compte === p.compte && l.debit > 0 && !l.credit), creT = lignes.filter((l) => l.compte === p.compte && l.credit > 0 && !l.debit);
  const frais = lignes.filter((l) => l.compte === p.frais && l.debit > 0 && !l.credit);
  const deb = lignes.reduce((s, l) => s + l.debit, 0), cre = lignes.reduce((s, l) => s + l.credit, 0);
  if (lignes.length !== 3 || debT.length !== 1 || creT.length !== 1 || frais.length !== 1 || deb !== cre) return non([RAISONS_INVENTAIRE.titresForme]);
  const f = frais[0].debit, d = debT[0].debit, c = creT[0].credit;
  const candidates = titres.operations.filter((o) => !utilisees.has(o.cle) && o.date === date && o.frais === f
    && ((o.type === 'ACHAT COMPTANT' && o.montant === -c) || (o.type === 'VENTE COMPTANT' && o.montant === d)));
  if (candidates.length !== 1) return non([RAISONS_INVENTAIRE.titresOperation]);
  utilisees.add(candidates[0].cle);
  const notes = [RAISONS_INVENTAIRE.titresPrix, ...(p.fraisRegle && p.fraisRegle !== p.frais ? [RAISONS_INVENTAIRE.titresFraisCompte(p.frais, p.fraisRegle)] : [])];
  return { ok: true, raisons: [], docs: [titres.doc, candidates[0].cle], notes, op: candidates[0] };
}

/**
 * Lot FCI-B2-2-1 (plan plan-B2-2.md v2 relu « pro ») : conformité de chaque pièce d'ouverture au FEC N-1 du cabinet. S = écritures
 * entières (journal + EcritureNum) du 31/12 N-1, journal listé, dont toutes les lignes sont sur des comptes de la pièce ; conforme si S
 * non vide, Σ par compte de la pièce = − Σ de S, et chaque écriture de S ne sert qu'à une seule pièce. Contrôle par ensemble fermé
 * d'écritures entières (somme par compte, une extourne pouvant regrouper plusieurs écritures) ; jamais une preuve de l'écriture d'origine.
 * @param {number} an @param {Map<string, Ecriture[]>} pieces @param {string} ouverture @param {LigneFec[]} fec @param {string[]} journaux
 * @returns {Map<string, { conforme: boolean, ecritures: string[] }>}
 */
function conformiteN1(an, pieces, ouverture, fec, journaux) {
  /** @type {Map<string, LigneFec[]>} */ const ecr = new Map();
  for (const f of fec) if (f.date === `${an - 1}-12-31` && journaux.includes(f.journal)) ecr.set(f.ecriture, [...(ecr.get(f.ecriture) || []), f]);
  /** @type {Map<string, { conforme: boolean, ecritures: string[] }>} */ const out = new Map();
  /** @type {Map<string, number>} */ const usage = new Map();
  for (const [k, lignes] of pieces) {
    if (lignes[0].date !== ouverture) continue;
    const comptes = new Set(lignes.map((l) => l.compte));
    const S = [...ecr.entries()].filter(([, ls]) => ls.every((f) => comptes.has(f.compte))).map(([e]) => e).sort();
    /** @type {Record<string, number>} */ const sp = {}, sf = {};
    for (const l of lignes) sp[l.compte] = (sp[l.compte] || 0) + l.debit - l.credit;
    for (const e of S) for (const f of /** @type {LigneFec[]} */ (ecr.get(e))) sf[f.compte] = (sf[f.compte] || 0) + f.solde;
    const conforme = S.length > 0 && [...comptes].every((c) => sp[c] === -(sf[c] || 0));
    if (conforme) for (const e of S) usage.set(e, (usage.get(e) || 0) + 1);
    out.set(k, { conforme, ecritures: conforme ? S : [] });
  }
  for (const [k, v] of out) if (v.conforme && v.ecritures.some((e) => /** @type {number} */ (usage.get(e)) > 1)) out.set(k, { conforme: false, ecritures: [] });
  return out;
}

/**
 * Lot FCI-B2-2-2 (plan plan-B2-2.md B2-2-2 v2 relu « pro ») : à-nouveaux de l'exercice (journal cfg.journal du grand livre du cabinet)
 * comparés au bilan de clôture avant répartition du FEC N-1 (PCG art. 112-2). Compte = n° auxiliaire sinon n° de compte ; classe = celle du
 * compte général. Résultat N-1 R = −Σ classes 6 et 7 : porté sur resultat.benefice (R > 0) ou resultat.perte (R < 0), toujours listé.
 * Jamais « prouvee » : « conforme » ou une raison fermée. FEC absent, ou aucun à-nouveau lu alors que le FEC a des soldes : erreur (robot rouge).
 * @param {number} an @param {Ecriture[]} ecritures @param {LigneFec[] | null} fec @param {{ journal: string, resultat: { benefice: string, perte: string } }} cfg @param {Set<string> | null} [lus] comptes au total lu
 * @returns {{ erreur?: string, comptes: { compte: string, statut: string, conforme: boolean, raisons: string[] }[] }}
 */
/** @param {number} an @param {any[]} ecritures @param {any} fec @param {any} cfg @param {Set<string> | null} [lus] @param {any} [liasse] */
function aNouveauxEntite(an, ecritures, fec, cfg, lus = null, liasse = null) {
  if (!fec) return { erreur: 'FEC de l\'exercice précédent absent ou incomplet : à-nouveaux non comparés', comptes: [] };
  const lignesAn = ecritures.filter((e) => e.journal === cfg.journal);
  /** @type {Map<string, number>} */ const solde = new Map(), lu = new Map();
  /** @type {Map<string, Set<string>>} */ const generaux = new Map();
  let res = 0;
  for (const f of fec) {
    solde.set(f.compte, (solde.get(f.compte) || 0) + f.solde);
    generaux.set(f.compte, new Set([...(generaux.get(f.compte) || []), f.general]));
    if (/^[67]/.test(f.general)) res += f.solde;
  }
  const R = -res, rc = R > 0 ? cfg.resultat.benefice : R < 0 ? cfg.resultat.perte : null;
  const classe = (/** @type {string} */ c) => { const g = generaux.get(c); return g ? (g.size === 1 && /^\d/.test([...g][0]) ? [...g][0][0] : null) : /^\d/.test(c) ? c[0] : null; };
  // relecture code 1 (GRAVE) : tout solde non nul hors gestion (classe 6 ou 7 connue) est listé, classe inconnue comprise
  const avecSolde = [...solde.entries()].filter(([c, v]) => v !== 0 && !['6', '7'].includes(String(classe(c)))).map(([c]) => c);
  if (!lignesAn.length && avecSolde.length) return { erreur: 'aucun à-nouveau lu au grand livre alors que le FEC de l\'exercice précédent a des soldes', comptes: [] };
  for (const l of lignesAn) lu.set(l.compte, (lu.get(l.compte) || 0) + l.debit - l.credit);
  const tous = [...new Set([...lu.keys(), ...avecSolde, ...(rc ? [rc] : [])])].sort();
  const comptes = tous.map((c) => {
    /** @type {string[]} */ const raisons = [];
    const k = classe(c), attendu = (solde.get(c) || 0) - (c === rc ? R : 0), aAn = lu.has(c);
    if ((generaux.get(c) || new Set()).size > 1) raisons.push(RAISONS_INVENTAIRE.anAuxDeux);
    else if (solde.has(c) && k === null) raisons.push(RAISONS_INVENTAIRE.anClasse);
    if (aAn && lus && !lus.has(c)) raisons.push(RAISONS_INVENTAIRE.totalRefuse);
    if (aAn && (k === '6' || k === '7')) raisons.push(RAISONS_INVENTAIRE.anGestion);
    if ((k === '8' || k === '9') && solde.get(c)) raisons.push(RAISONS_INVENTAIRE.anSpecial);
    if (lignesAn.some((l) => l.compte === c && l.date !== `${an}-01-01`)) raisons.push(RAISONS_INVENTAIRE.anDate);
    if (aAn && !solde.has(c) && c !== rc) raisons.push(RAISONS_INVENTAIRE.anHorsFec);
    if (!aAn && attendu !== 0) raisons.push(RAISONS_INVENTAIRE.anManquant);
    else if (aAn && lu.get(c) !== attendu) raisons.push(RAISONS_INVENTAIRE.anEcart);
    const conforme = !raisons.length;
    return { compte: c, statut: 'a-prouver', conforme, raisons: conforme ? [RAISONS_INVENTAIRE.anConforme] : raisons };
  });
  // lot FCI-32ter-1 : raison « liasse N-1 » ; plusieurs à-nouveaux dans une même case = « jugé par la case »
  if (liasse) {
    const cas = comptes.map((x) => caseLiasse(liasse, x.compte === rc ? '__resultat__' : [...(generaux.get(x.compte) || new Set([x.compte]))]));
    /** @type {Record<string, number>} */ const n = {};
    for (const k of cas) if (k.case) n[k.case] = (n[k.case] || 0) + 1;
    comptes.forEach((x, i) => { /** @type {any} */ (x).liasse = raisonLiasse(liasse, cas[i], n); });
  }
  return { comptes };
}

// Lot FCI-32ter-1 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-32ter-1.md v2 § 3 d et § 6) : bilan 2033-A N-1 de
// l'appli = clôture avant répartition du FEC N-1 (tous les comptes généraux, résultat compris par 6/7 → case 136) passée aux cases par
// api/_liasse_is.js › centimesIS (source unique du module de liasse), arrondie à l'euro (compta/preuves/liasse.js › arrondiEuro),
// comparée case par case aux cases 2033-A lues de la plaquette N-1 du cabinet (jeu liasse-<entité> N-1). Comparaison à un papier du
// cabinet : aucune preuve (statuts inchangés). PCG art. 112-2. Liste fermée des états de case : egale, zero, ecart, non-lue, non-comparee.
const BLOQUE_2033A = [/plaquette de l'exercice absente/, /deux plaquettes rangées/, /faits de la plaquette incomplets/, /formulaire 2033-A :/, /aucune valeur imprimée lue/, /total du bilan non lu sur 2033-A/];
const DONT_2033A = ['169', '199']; // cases « dont » de la 2033-A : comparées aux « dont » de centimesIS (dontA)
// cases lues que centimesIS ne calcule pas (relecture du plan v2, MOYEN 1) : jamais un écart, « non comparée »
const HORS_CALCUL_2033A = ['131', '182', '184', '193', '195', '197'];

/** @param {any[] | null} fec lignes du FEC N-1 @param {any} liasse jeu liasse-<entité> N-1 (valeur) ou null @param {any} regles config/liasse_is.json @param {any} cfgAn */
export function liasseN1Entite(fec, liasse, regles, cfgAn) {
  if (!fec) return { lue: false, raison: 'FEC de l\'exercice précédent absent', cases: [], parGeneral: {}, compteurs: {} };
  if (!liasse) return { lue: false, raison: 'plaquette de l\'exercice précédent non rangée', cases: [], parGeneral: {}, compteurs: {} };
  const bloque = (liasse.a_prouver || []).filter((/** @type {string} */ r) => BLOQUE_2033A.some((re) => re.test(r)));
  if (bloque.length) return { lue: false, raison: bloque.join(' ; '), cases: [], parGeneral: {}, compteurs: {} };
  /** @type {Record<string, { debit: number, credit: number, lib: string }>} */ const comptes = {};
  for (const f of fec) { const g = String(f.general); comptes[g] = comptes[g] || { debit: 0, credit: 0, lib: '' }; comptes[g].debit += f.solde; }
  const r = centimesIS(comptes, regles);
  /** @type {Record<string, string>} */ const parGeneral = {};
  for (const [k, l] of Object.entries(r.details.bilan)) for (const x of /** @type {any[]} */ (l)) parGeneral[x.num] = k;
  // relecture code (MOYEN 1) : compte général soldé au FEC N-1 (auxiliaires non nuls) : case trouvée par un solde fictif débiteur puis
  // créditeur (même règles) ; une seule case possible = cette case, sinon aucune (raison « aucune case unique »)
  for (const g of Object.keys(comptes)) {
    if (parGeneral[g] || comptes[g].debit) continue;
    const ks = new Set([1, -1].map((x) => Object.keys(centimesIS({ [g]: { debit: x, credit: 0, lib: '' } }, regles).bilan)[0]).filter(Boolean));
    if (ks.size === 1) parGeneral[g] = /** @type {string} */ ([...ks][0]);
  }
  for (const k of [cfgAn.resultat.benefice, cfgAn.resultat.perte]) if (!parGeneral[k]) parGeneral[k] = '136';
  // relecture code (FAIBLE) : case sans règle ni total dans centimesIS (ex. 066, 086, 094) = « non comparée », jamais 0 supposé
  const calculees = new Set([...(regles.bilan || []).map((/** @type {any} */ x) => String(x.case)), ...Object.keys(r.A)]);
  /** @type {any[]} */ const cases = [];
  const vus = new Set();
  for (const [ref, c] of Object.entries(liasse.cases || {})) {
    if (!ref.startsWith('2033-A|') || c.type !== 'montant') continue;
    const k = ref.slice(7); vus.add(k);
    if (HORS_CALCUL_2033A.includes(k) || (!DONT_2033A.includes(k) && !calculees.has(k))) { cases.push({ case: k, etat: 'non-comparee', liasse: c.etat === 'imprime' && Number.isInteger(c.centimes) ? arrondiEuro(c.centimes) : null, appli: null }); continue; }
    const appliC = DONT_2033A.includes(k) ? r.dontA[k] : r.A[k];
    const app = arrondiEuro(appliC || 0);
    if (c.etat !== 'imprime' && c.etat !== 'vide-ancre') { cases.push({ case: k, etat: 'non-lue', liasse: null, appli: app }); continue; }
    const lu = c.etat === 'imprime' && Number.isInteger(c.centimes) ? arrondiEuro(c.centimes) : c.etat === 'vide-ancre' ? 0 : null;
    if (lu === null) { cases.push({ case: k, etat: 'non-lue', liasse: null, appli: app }); continue; }
    cases.push({ case: k, etat: lu !== app ? 'ecart' : app === 0 ? 'zero' : 'egale', liasse: lu, appli: app });
  }
  for (const [k, v] of Object.entries(r.A)) if (!vus.has(k) && v) cases.push({ case: k, etat: 'non-comparee', liasse: null, appli: arrondiEuro(v) });
  const n = (/** @type {string} */ e) => cases.filter((x) => x.etat === e).length;
  return { lue: true, raison: null, cases, parGeneral, nonClasses: r.nonClasses.bilan.map((/** @type {any} */ x) => x.num),
    compteurs: { egales: n('egale'), zero: n('zero'), ecarts: n('ecart'), nonLues: n('non-lue'), nonComparees: n('non-comparee') } };
}

/** case 2033-A d'un à-nouveau (ou raison sans case) @param {any} liasse @param {string[] | '__resultat__'} generaux */
function caseLiasse(liasse, generaux) {
  if (!liasse.lue) return { case: null, raison: `liasse N-1 non lue : ${liasse.raison}` };
  const ks = generaux === '__resultat__' ? ['136'] : [...new Set(generaux.map((g) => liasse.parGeneral[g]).filter(Boolean))];
  if (ks.length === 1) return { case: ks[0], raison: null };
  return { case: null, raison: generaux !== '__resultat__' && generaux.some((g) => (liasse.nonClasses || []).includes(g)) ? 'liasse N-1 : compte non classé dans une case du bilan' : 'liasse N-1 : aucune case unique pour ce compte (solde nul au FEC N-1 ou plusieurs cases)' };
}

/** raison « liasse N-1 » d'un à-nouveau @param {any} liasse @param {{ case: string | null, raison: string | null }} k @param {Record<string, number>} n à-nouveaux par case */
function raisonLiasse(liasse, k, n) {
  if (!k.case) return /** @type {string} */ (k.raison);
  const c = liasse.cases.find((/** @type {any} */ x) => x.case === k.case);
  if (!c) return `liasse N-1 : case ${k.case} absente de la plaquette lue`;
  const par = (n[k.case] || 0) > 1 ? ` (jugé par la case, ${n[k.case]} comptes)` : '';
  return c.etat === 'egale' || c.etat === 'zero' ? `liasse N-1 : case ${k.case} égale à l'euro${par}` : c.etat === 'ecart' ? `liasse N-1 : écart sur la case ${k.case}${par}` : `liasse N-1 : case ${k.case} ${c.etat === 'non-lue' ? 'non lue' : 'non comparée'}`;
}
