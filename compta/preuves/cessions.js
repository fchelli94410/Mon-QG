// Lot A-5a-1 (21/12/2026, feuille de route LMNP, action 58) : cessions et sorties d'actifs de l'exercice. Fonction pure.
// Règle, motifs et liste FERMÉE des raisons : config/fin-lmnp.json › cessions.
//  - lignes du FEC lues par la lecture stricte compta/preuves/ligne-fec.js › lireLigneFec (lot A-5a-1d2, remplace A-5a-1c2) : toute
//    raison qu'elle rend (journal-illisible, compte-illisible, fec-ligne-non-datee, montant-illisible, ligne-fec-illisible) est
//    reprise, jamais « aucune-cession » ; FEC vide, ou sans aucune ligne datée de l'exercice = « fec-vide » ;
//  - banque : tout crédit de l'exercice dont le libellé (minuscules, sans accents) porte un motif de notaire ou de vente, et tout
//    crédit au-dessus du seuil de config (cessions.seuil_credit_non_classe) quel que soit son libellé, doit être classé par une
//    règle AUTORISÉE en config (cessions.classement_credit : types ou identifiants de règle, chacun ajouté avec sa pièce lue) et
//    dont la catégorie n'attend pas sa pièce ; une règle large non listée (perso, interne, intermédiaire) = « non classé » ;
//    crédit non daté = « banque-ligne-non-datee », montant non entier = « montant-illisible », élément null = « banque-ligne-illisible » ;
//  - complétude : « aucune-cession » exige banqueComplete === true, fourni par l'appelant seulement si le jeu « releves » de
//    l'exercice est complet ; sans cet indicateur = « banque-non-complete » (des lignes [] ne prouvent rien) ;
//  - FEC de l'exercice, TOUTES lignes (à-nouveaux compris, quelle que soit la date) : une ligne sur un compte de sortie
//    (cessions.comptes_sortie : 657, 667, 757, 767 du règlement ANC n° 2022-06, et 675, 775, source en config)
//    ou au crédit d'une immobilisation brute (cessions.comptes_immobilisation moins comptes_immobilisation_exclus 269, 279) = sortie
//    d'actif, qui demande son acte (déclaré en config ; lecteur d'acte à coder avec la 1re pièce réelle) : tant qu'aucun acte n'est
//    lu par programme, toute sortie reste « à prouver » ; dans un journal d'ouverture = « sortie-en-ouverture » ; ligne datée hors
//    exercice = « ligne-hors-exercice », jamais filtrée par sa date ;
//  - « aucune cession » seulement si les deux sources sont lues et complètes, 0 raison, 0 crédit non classé et 0 sortie ; la liasse
//    déposée (renvoi « cédées » de la 2033-A, diminutions de la 2033-C) est une comparaison : si elle imprime une cession, « aucune
//    cession » tombe.
// Lot A-5a-1e (22/12/2026, MOYEN de la relecture du lot A-5a-1d2) : une ligne du FEC de l'exercice sur un compte de créance sur
// cession (cessions.comptes_creance_cession : 462, 465, source en config) = « à prouver », raison « creance-sur-cession », même seule ;
// complétude du FEC : « aucune-cession » exige aussi fecComplet === true, fourni par l'appelant seulement si le FEC de l'exercice
// est prouvé complet (défaut false : « fec-non-complet » ; un FEC d'à-nouveaux seuls ne prouve rien).
// Lot A58c (action 58) : crédits au libellé de notaire ou de vente possible comptés à part (credits_vente, statut_vente) ; statut général inchangé.
import { createRequire } from 'node:module';
import { lireLigneFec, dateOk, codeJournal } from './ligne-fec.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').cessions;
export const VERSION_CESSIONS = CFG.version;
const MOTIFS = /** @type {string[]} */ (CFG.motifs_credit).map((m) => new RegExp(m, 'i'));
const simple = (/** @type {any} */ s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const commence = (/** @type {string} */ c, /** @type {string[]} */ l) => l.some((p) => c.startsWith(p));
// immobilisation brute : classes de config moins les comptes à solde créditeur normal (269, 279 : versements restant à effectuer)
const immo = (/** @type {string} */ c) => commence(c, CFG.comptes_immobilisation) && !commence(c, CFG.comptes_immobilisation_exclus.comptes);
const CREANCES = /** @type {string[]} */ (CFG.comptes_creance_cession.comptes);

/**
 * @param {{ an: number, lignes: any[] | null, fec: any[] | null, journauxOuverture: string[], actes?: any[], banqueComplete?: boolean, fecComplet?: boolean,
 *   juge?: { cedees: number | null, diminutions: Record<string, number | null> } | null, autorises?: { types: string[], regles: string[] },
 *   seuil?: number }} e
 *   lignes : lignes de banque classées (base-banque : id, date, montant, libelle, regle, type, pcg) ; fec : lignes du FEC de
 *   l'exercice ; banqueComplete : true seulement si le jeu « releves » de l'exercice est complet ; fecComplet : true seulement si le
 *   FEC de l'exercice est prouvé complet ; actes : actes de cession déclarés
 *   pour l'exercice ; juge : valeurs lues sur la liasse déposée (null = non lue)
 */
export function cessionsLmnp({ an, lignes, fec, journauxOuverture, actes = [], banqueComplete = false, fecComplet = false, juge = null, autorises = CFG.classement_credit, seuil = CFG.seuil_credit_non_classe.centimes }) {
  const dansAn = (/** @type {any} */ d) => dateOk(d) && String(d).startsWith(`${an}-`);
  /** @type {Set<string>} */ const raisons = new Set();
  if (!Array.isArray(fec)) raisons.add('fec-exercice-absent');
  else if (fecComplet !== true) raisons.add('fec-non-complet');
  if (!Array.isArray(lignes)) raisons.add('banque-absente');
  else if (banqueComplete !== true) raisons.add('banque-non-complete');
  // FEC : lecture commune, aucune ligne filtrée par sa date ni ignorée (illisible = raison, jamais « aucune-cession »)
  const lus = (fec || []).map(lireLigneFec);
  for (const l of lus) for (const r of l.raisons) raisons.add(r);
  const lignesFec = lus.flatMap((l) => (l.ligne ? [l.ligne] : []));
  if (lignesFec.some((l) => l.date !== null && !dansAn(l.date))) raisons.add('ligne-hors-exercice');
  if (Array.isArray(fec) && !lignesFec.some((l) => l.date !== null && dansAn(l.date))) raisons.add('fec-vide');
  const ouv = new Set((journauxOuverture || []).map(codeJournal));
  const banque = Array.isArray(lignes) ? lignes : [];
  const objet = (/** @type {any} */ l) => !!l && typeof l === 'object' && !Array.isArray(l);
  if (banque.some((l) => !objet(l))) raisons.add('banque-ligne-illisible');
  const bl = banque.filter(objet);
  if (bl.some((l) => l.montant > 0 && !dateOk(l.date))) raisons.add('banque-ligne-non-datee');
  const montantBanque = bl.some((l) => !Number.isInteger(l.montant) && (!dateOk(l.date) || dansAn(l.date)));
  if (montantBanque) raisons.add('montant-illisible');
  const sansRegle = (/** @type {any} */ l) => !l.regle || !l.type || l.type === 'piece';
  const credits = bl.filter((l) => dansAn(l.date) && l.montant > 0)
    .map((l) => ({ l, motif: MOTIFS.some((re) => re.test(simple(l.libelle))) ? 'libelle' : l.montant > seuil ? 'seuil' : null }))
    .filter((x) => x.motif)
    .map(({ l, motif }) => {
      const classe = !sansRegle(l) && (autorises.regles.includes(String(l.regle)) || autorises.types.includes(String(l.type)));
      return { id: l.id, date: l.date, regle: l.regle || null, type: l.type || null, pcg: l.pcg || null, motif, statut: classe ? 'classe' : 'non-classe', raison: classe ? null : 'credit-non-classe' };
    });
  const sansActe = actes && actes.length ? 'acte-non-lu' : 'acte-absent';
  const num = (/** @type {any} */ v) => (Number.isInteger(v) ? v : 0); // illisible : déjà « montant-illisible »
  const sorties = lignesFec.filter((l) => l.compte !== null
    && (commence(l.compte, CFG.comptes_sortie) || (immo(l.compte) && num(l.credit) > num(l.debit))))
    .map((l) => ({ cle: l.cle || null, ecriture: l.ecriture ?? null, date: l.date, compte: /** @type {string} */ (l.compte), statut: 'a-prouver', raison: l.journal !== null && ouv.has(l.journal) ? 'sortie-en-ouverture' : sansActe }));
  // lot A-5a-1e : créance sur cession (462, 465), même seule = indice de cession, à prouver
  for (const l of lignesFec) if (l.compte !== null && commence(l.compte, CREANCES)) {
    raisons.add('creance-sur-cession');
    sorties.push({ cle: l.cle || null, ecriture: l.ecriture ?? null, date: l.date, compte: l.compte, statut: 'a-prouver', raison: 'creance-sur-cession' });
  }
  // banque : un crédit classé sur un compte de sortie ou d'immobilisation est aussi une sortie
  for (const c of credits) if (c.statut === 'classe' && c.pcg && (commence(c.pcg, CFG.comptes_sortie) || immo(c.pcg))) sorties.push({ cle: c.id, ecriture: null, date: c.date, compte: c.pcg, statut: 'a-prouver', raison: sansActe });
  const jl = juge ? { lu: true, cedees: juge.cedees ?? null, diminutions: juge.diminutions || {} } : { lu: false, cedees: null, diminutions: {} };
  const imprimee = jl.lu && ((jl.cedees || 0) !== 0 || Object.values(jl.diminutions).some((v) => (v || 0) !== 0));
  if (imprimee && !sorties.length) raisons.add('diminution-lue-sans-sortie');
  const nonClasses = credits.filter((c) => c.statut === 'non-classe').length;
  // lot A58c : la banque seule (le FEC lève le même « montant-illisible » : drapeau à part)
  const vente = credits.filter((c) => c.motif === 'libelle'), venteNc = vente.filter((c) => c.statut === 'non-classe').length;
  const banqueLue = !montantBanque && !['banque-absente', 'banque-non-complete', 'banque-ligne-illisible', 'banque-ligne-non-datee'].some((r) => raisons.has(r));
  const statut = !raisons.size && !nonClasses && !sorties.length ? 'aucune-cession' : 'a-prouver';
  return { version: VERSION_CESSIONS, an, regle: CFG.regle, statut, statut_vente: banqueLue && !vente.length ? 'aucun-credit-de-vente' : 'a-prouver', vente_regle: CFG.vente_regle, raisons: [...raisons], credits, sorties, juge: jl,
    compteurs: { credits_notaire_vente: credits.length, non_classes: nonClasses, sorties: sorties.length, actes: (actes || []).length,
      credits_vente: vente.length, credits_vente_non_classes: venteNc, autres_non_classes: nonClasses - venteNc } };
}
