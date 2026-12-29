// Lot C1 (21/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c1.md v3 relu « pro », feuille de route 37 et 79a) :
// journal en partie double d'une entité pour l'exercice, assemblé depuis la base seulement (jamais une relecture de document) :
//   lignes de banque (jeu « classement-<e> ») → écritures du moteur commun (compta/faits/journal.js) ;
//   à-nouveaux = ouverture rangée en base si elle est reçue (e.ouverture, lot ouverture-societes-1), sinon clôture du FEC de N-1
//   (jeu « fec-<e> »), comptes repris selon config (reprise) ;
//   OD de fin d'exercice par les règles communes (compta/faits/od-fin.js) sur des valeurs LUES : extourne des courus d'ouverture,
//   courus du DAT imprimés (jeu « dat-<e> »), courus du compte rémunéré imprimés sur son relevé annuel contrôlé (lot C2-2c5), à défaut
//   part de l'exercice des intérêts payés en N+1 pour une période imprimée ou un « trimestre » imprimé avec sa date de valeur, 408 (fiches des factures lues), don (fiche du reçu lu + débit de banque),
//   quotes-parts de SCI (comptes annuels des SCI lus, jeu « sci-<e> » ; exercice de rattachement à prouver, sinon aucune écriture) ;
//   comparaison compte par compte au grand livre du cabinet (jeu « gl-<e> ») par une table de correspondance fermée en config :
//   égal, ou écart avec cause (explique + article / a-prouver), sinon « sans cause ».
// Fonctions pures ; aucune donnée réelle dans ce fichier.
import { createRequire } from 'node:module';
import { construireJournal, aNouveauxDuFec, controleResultatN1 } from './journal.js';
import { odCa3, garderCa3, relierPaiementsCa3, controleCa3 } from './od-ca3.js'; // lot FCI-78-ca3od-2
import { VERSION_INVENTAIRE } from './inventaire-entite.js';
import { partExercice, regles408, don, quotesPartsLues, motifPerteLue } from './od-fin.js';
import { rapprocherCc, raisonFamille10Lue, PLUSIEURS_CC } from './cc-sci.js'; // lot chelsy-cc-sci-3
import { RAISONS as RAISONS_BANQUE, raisonGenerique, reglesDe, AVEC_RECHERCHE } from './banque-entite.js'; // lot FCI-34-471-causes-1 : texte générique d'une famille (seul calcul)
import { affectationN1 } from './affectation.js';
import { VERSION_ASSUREUR } from './releve-assureur.js';
import { versionPossible } from './ventes-entite.js'; // lot FCI-72a
import { RAISONS_FACTURES } from './facture-emise.js';
import { affectationSurOuverture, fecEgalOuverture, quatreCentHuit, reglementAmbigu, RAISON_408, RAISON_419, RAISON_CHARGE_N1, RAISON_REGLEMENT } from './ouverture-journal.js'; // lot ouverture-societes-1
import { factures408 } from './fnp-tva.js';
import { ecrituresAchats, SOURCE_AC } from './achats-journal.js'; // lot FCI-78-achats-1 ; SOURCE_AC : lot FCI-78-achats-2
import { achatRefus } from './ca3-entite.js'; // lot FCI-78-achats-1 : règle de déduction de la case de TVA (seul calcul)
import { annuler, detailGrandLivre, rattacher408, causeSansDetail, RAISON_AVOIR_AMBIGU, RAISON_AVOIR_ANNULE, RAISON_AVOIR_ICI, RAISON_AVOIR_SEUL, RAISON_NON_RATTACHEE, RAISON_PARTAGE, RAISON_RESTE_408 } from './rattacher-408.js'; // lot detail-408-ouverture-1
import { QUOI_CCA, reprisesCca, RAISON_CCA, RAISON_CCA_FEC } from './cca-ouverture.js';
import { jugerRepriseN1, REPRIS } from '../preuves/reprise-n1.js'; // lot reprise-n1-2
import { RESULTAT_ENTITE } from '../preuves/ouverture-entite.js';
import { preuveTiers, SUIVIS_CONFIG } from './notaire-tiers.js'; // lot chelsy-notaire-tiers-2
import { donParFait, entreeSansFait, RAISONS_DON, PAPIERS_DON, CHOIX_CONFIG, refConfig } from './don-fait.js'; // lot chelsy-don-fait
import { normaliserNom } from './fait-enregistre.js';
import { classerComptesSci, passagesSci } from './compte-sci.js'; // lot chelsy-sci-compte-2
import { banqueSansReleve, statutsSansReleve, causeSansReleve, ligneRecue, joursCabinet, soldeAuJour } from './banque-sans-releve.js'; // lot FCI-78-br-releve-1
import { controleEmprunts } from '../preuves/restant-du-entite.js'; // lot FCI-164-controle-1
const req = createRequire(import.meta.url);
const REGLES_LIASSE = req('../../config/liasse_is.json');
// lot FCI-32-achats-2 : familles de l'entrée « achats » (lecteur facture-recue) de toutes les entités : débit « reliee » à une facture
// d'achat pour la TVA seulement ; aucune écriture AC n'existe encore, le 401 reste « à prouver » (garde à la source)
export const FAMILLES_ACHATS = new Set(Object.values(/** @type {Record<string, any>} */ (req('../../config/classement-entites.json').entites))
  .flatMap((x) => (x.documents || []).filter((/** @type {any} */ d) => d.lecteur === 'facture-recue').flatMap((/** @type {any} */ d) => d.familles || [])));
export const RAISON_ACHAT_SANS_AC = 'écriture AC non écrite : facture d\'achat reliée pour la TVA seulement';
export const RAISON_REPRIS = 'repris des comptes de l\'exercice précédent approuvés, égaux ; jamais une preuve';
const DOC_ASSUREUR = new RegExp(`^doc:[0-9a-f]{64}:${VERSION_ASSUREUR}$`); // lot FCI-B3-33-1c

const date = (/** @type {number} */ an, /** @type {string} */ jjmm) => `${an}-${jjmm.slice(3, 5)}-${jjmm.slice(0, 2)}`;
const veille = (/** @type {string} */ d) => new Date(Date.parse(`${d}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);
const plusJours = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const moinsMois = (/** @type {string} */ d, /** @type {number} */ n) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCMonth(x.getUTCMonth() - n); return x.toISOString().slice(0, 10); };

/**
 * @param {{ an: number, cfg: any,
 *   classement: { colonnes: string[], lignes: any[][], compteurs: { lignes: number } } | null,
 *   fec: { compte_fec: string, date: string, libelle_imprime: string | null, journal_fec: string | null, champs: any }[],
 *   releves: { comptes: { compte: string, releves: { au: string, nouveau: number }[] }[] } | null,
 *   suivants: { id: string, compte: string, date: string, montant: number, libelle: string }[],
 *   fiches: { id: string, type_doc: string | null, fournisseur: string | null, periode: string | null, date_piece: string | null, montant_centimes: number | null, source: string | null }[],
 *   fac?: { factures: { numero: string, date: string, ttc: number, ht: number, taux: string, lignes: { libelle: string, ht: number, cloture: string | null }[] }[], a_prouver: string[] } | null,
 *   not?: { releves: { date: string, solde_debiteur: number, solde_crediteur: number, lignes: { date: string, libelle: string, debit: number, credit: number, fait: string }[], fait: string }[], a_prouver: string[] } | null,
 *   dat: { courus: { montant: number, du: string, au: string } | null } | null,
 *   epargne?: { doc: string | null, icne: number | null, icneAu: string | null } | null,
 *   sci?: { sci: any[], a_prouver: string[] } | null,
 *   jur?: { pv_affectation: any, a_prouver?: string[] } | null,
 *   assureurs?: Record<string, string> | null,
 *   remuneration?: { decision: string | null, declaration: string | null } | null,
 *   ecrituresGl?: { compte: string, journal: string | null, date: string | null, debit: number, credit: number }[] | null,
 *   gl: { totaux: Record<string, { debit: number, credit: number, solde: number }>, a_prouver: string[] } | null,
 *   inventaire?: { version_code: string, pieces: any[] } | null,
 *   ouverture?: { lignes: any[] } | null,
 *   repriseN1?: { liasse: any, plaquette: any, libelles: any },
 *   achatsJournal?: any,
 *   tva?: any,
 *   pvSci?: { cle: string, valeur: any }[], entite?: string, maintenant?: Date }} e lot chelsy-qp-ag : faits « pv-sci » lus par clé exacte, entité, date de calcul ;
 *   repriseN1 (lot reprise-n1-2) : jeu et texte de la plaquette N-1, libellés du FEC N-1, toujours donnés par le serveur quand l'ouverture vient du FEC
 */
const FICHE_IA = 'fiche de la pièce remplie par IA (montant, date, exercice) : non relue par un lecteur par programme';
// lot FCI-71j : ce qui manque pour dater la pièce (compta/preuves/forme-fec.js) ; jamais l'identifiant de la fiche dans le texte
const MANQUE_FACTURE_IA = { cas: 'lecture-ia', papier: 'facture du fournisseur (fiche remplie par IA, non relue par programme)' };
// lot FCI-71i : date de pièce posée seulement si elle est une vraie date du calendrier (AAAA-MM-JJ)
const vraieDate = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d;

/**
 * Lot FCI-B3-78a-2b-1 (plan /mnt/project-files/refaire-zero/fci/plan-B3-78a2b.md v3-v4 ; PCG 221-1 → 213-8, frais en charges sur option ;
 * PCG 6271 frais sur titres) : une écriture OD par opération lue à frais > 0 (débit T.frais / crédit T.compte, date et frais imprimés).
 * « prouve » seulement si UNE ligne de banque « reliee » porte la clé de l'opération comme jeton exact de sa preuve et a pour contrepartie
 * T.compte ; sinon jambes « à prouver ». Contrôle inverse : toute ligne de banque du compte T.banque à contrepartie T.compte ou attente
 * doit être « reliee » à une opération lue (ta.cles), sinon T.frais et T.compte « à prouver ». Historique non lu : statut « à prouver ».
 * @param {{ T: { compte: string, frais: string, banque: string, plusValue?: string }, ta: any, pva: any, lignes: any[], cfg: any, od: any[], statuts: any[], journal: string }} d
 */
function titresDuJournal({ T, ta, pva, lignes, cfg, od, statuts, journal }) {
  const comptes = [String(T.frais), String(T.compte), ...(T.plusValue ? [String(T.plusValue)] : [])];
  const contre = (/** @type {any} */ l) => (l.contre !== undefined && l.contre !== null ? String(l.contre) : l.regle && (cfg.contreparties || {})[l.regle] ? String(cfg.contreparties[l.regle]) : String(cfg.attente));
  const jetons = (/** @type {any} */ l) => String(l.preuve || '').split(' ').filter(Boolean);
  const reliees = lignes.filter((l) => l.statut === 'reliee' && contre(l) === String(T.compte));
  const uneLigne = (/** @type {string} */ cle) => reliees.filter((l) => jetons(l).includes(cle)).length === 1;
  // lot FCI-B3-78a-2b-2 (plan plan-B3-78a2b2.md v2.1, PCG 221-1 → 213-8, compte 767 « Produits nets sur cessions de VMP ») : une OD par
  // paire cession ↔ vente ↔ achat lue, à la date de la cession : D compte titres / C T.plusValue ; « prouve » seulement si la vente ET
  // l'achat ont chacun UNE ligne de banque « reliee » au compte titres portant leur clé comme jeton exact. Hors du retour anticipé ci-dessous.
  if (T.plusValue) {
    if (!pva || !pva.lu) statuts.push({ quoi: 'plus-value sur titres', statut: 'a-prouver', raison: pva ? pva.raison : 'plus-value absente du jeu d\'inventaire', comptes: [String(T.plusValue), String(T.compte)] });
    else for (const [i, p] of pva.paires.entries()) {
      const ok = uneLigne(p.vente) && uneLigne(p.achat);
      const r = ok ? {} : { raison: 'vente ou achat sans une ligne de banque reliée au compte titres' };
      const preuve = `${p.cession} ${p.vente} ${p.achat}`;
      od.push({ journal, date: p.date, pieceDate: p.date, piece: `PV-${p.date}-${i + 1}`, lib: 'Plus-value de cession de titres (relevé des cessions et historique)', source: `plus-value-${p.vente}`, statut: ok ? 'prouve' : 'a-prouver',
        lignes: [{ compte: String(T.compte), debit: p.montant, credit: 0, statut: ok ? 'prouve' : 'a-prouver', preuve, ...r },
          { compte: String(T.plusValue), debit: 0, credit: p.montant, statut: ok ? 'prouve' : 'a-prouver', preuve, ...r }] });
    }
  }
  if (!ta || !ta.lu) { statuts.push({ quoi: 'frais sur titres', statut: 'a-prouver', raison: ta ? `historique du compte-titres : ${ta.raison}` : 'frais sur titres absents du jeu d\'inventaire', comptes }); return; }
  if (ta.autresFrais) statuts.push({ quoi: 'frais sur titres', statut: 'a-prouver', raison: `${ta.autresFrais} opération(s) autre qu'achat ou vente avec frais imprimés : non traitées`, comptes });
  for (const [i, o] of ta.operations.entries()) {
    const ok = uneLigne(String(o.cle));
    od.push({ journal, date: o.date, pieceDate: o.date, piece: `TIT-${o.date}-${i + 1}`, lib: 'Frais sur titres (historique du compte-titres)', source: `titres-${o.cle}`, statut: ok ? 'prouve' : 'a-prouver',
      lignes: [{ compte: String(T.frais), debit: o.frais, credit: 0, statut: ok ? 'prouve' : 'a-prouver', preuve: String(o.cle), ...(ok ? {} : { raison: 'opération sans une ligne de banque reliée au compte titres' }) },
        { compte: String(T.compte), debit: 0, credit: o.frais, statut: ok ? 'prouve' : 'a-prouver', preuve: String(o.cle), ...(ok ? {} : { raison: 'opération sans une ligne de banque reliée au compte titres' }) }] });
  }
  const lues = new Set(ta.cles.map(String));
  const orphelines = lignes.filter((l) => String(l.compte) === String(T.banque) && [String(T.compte), String(cfg.attente)].includes(contre(l)) && !(l.statut === 'reliee' && jetons(l).some((k) => lues.has(k))));
  if (orphelines.length) statuts.push({ quoi: 'frais sur titres', statut: 'a-prouver', raison: `${orphelines.length} ligne(s) de banque du compte titres sans opération lue de l'historique : frais et plus-value possiblement incomplets`, comptes });
}

export function journalEntite(e) {
  // lot chelsy-sci-compte-2 : comptes courants des SCI jugés sur le premier passage (comptes du cabinet), puis journal refait avec le compte
  // choisi (cfgDerive) ; réglage absent (od.sci.regle_compte) ou exercice avant la règle : un seul passage, rien ne change
  const r1 = journalCalcule(e);
  const k = classerComptesSci({ an: e.an, cfg: e.cfg, journal: r1.journal, fec: e.fec || [], fecHisto: e.fecHisto || null, sci: e.sci || null, jur: e.jur || null, choix: e.choix, ouvertureLue: !!e.ouverture });
  if (!k) return r1;
  // 3e relecture (MOYEN 1) : second passage gardé seulement si résultat et soldes des comptes des SCI sont inchangés, sinon R-PASSAGES
  const { r, decisions } = passagesSci({ cfg: e.cfg, k, r1, refaire: (cfg) => journalCalcule({ ...e, cfg }) });
  r.statuts.push(...decisions);
  return { ...r, comptes_sci: decisions.map((/** @type {any} */ d) => d.compte) };
}

/** journal d'une passe (voir journalEntite) @param {Parameters<typeof journalEntite>[0]} e */
function journalCalcule(e) {
  const { an, cfg } = e;
  /** @type {{ quoi: string, statut: string, raison: string | null, cas?: string, comptes?: string[], cases?: string[], lignes?: { compte: string, debit: number, credit: number }[], leve?: string | null, controles?: { ok: boolean, texte: string }[], limite?: string }[]} */ const statuts = [];
  // lignes de banque
  const lignes = e.classement ? e.classement.lignes.map((l) => Object.fromEntries(e.classement ? e.classement.colonnes.map((c, i) => [c, l[i]]) : [])) : [];
  // lot chelsy-regl : raison du classement de chaque ligne, avant toute raison posée par le journal (seules ces lignes sont candidates)
  const raisonsClassement = new Map(lignes.map((l) => [String(l.id), l.raison || null]));
  // lot FCI-32-achats-2 : garde à la source (avant toute autre option) : débit d'une famille d'achats « reliee » → « a-prouver »
  // lot FCI-78-achats-1 (M1) : statut et raison du classement de chaque ligne gardée, repris seulement si le journal des achats la lève
  /** @type {Map<string, { statut: string, raison: string | null }>} */ const gardees = new Map();
  for (const l of lignes) if (l.statut === 'reliee' && FAMILLES_ACHATS.has(Number(l.famille))) { gardees.set(String(l.id), { statut: l.statut, raison: l.raison ?? null }); l.statut = 'a-prouver'; l.raison = RAISON_ACHAT_SANS_AC; }
  if (!e.classement) statuts.push({ quoi: 'lignes de banque', statut: 'a-prouver', raison: 'jeu de classement de l\'exercice absent' });
  // lot FCI-B3-78a-1a (option annulation) : virement rejeté et son annulation (statut « annulee ») → compte de config, prouvé ;
  // aucune autre option (compte par nom, auxiliaire, plan de comptes) ne s'applique à ces lignes
  if (cfg.annulation) for (const l of lignes) if (l.statut === 'annulee') { l.contre = cfg.annulation; l.annulee = true; }
  const libres = lignes.filter((l) => !l.annulee);
  const majuscules = (/** @type {any} */ t) => String(t || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
  // nom entier : bord du texte ou caractère ni lettre ni chiffre avant et après (lot FCI-B3-78a-1b : même règle pour verifier_gl)
  const motEntier = (/** @type {string} */ x) => new RegExp(`(^|[^\\p{L}\\p{N}])${x}($|[^\\p{L}\\p{N}])`, 'u');
  // contrepartie d'une ligne de banque dans le journal (contre, sinon compte de la règle, sinon attente) ; lot chelsy-cc-sci-3 : une seule écriture, don et relevé du compte courant
  const contreDe = (/** @type {any} */ l) => (l.contre !== undefined && l.contre !== null ? String(l.contre) : l.regle && (cfg.contreparties || {})[l.regle] ? String(cfg.contreparties[l.regle]) : String(cfg.attente));
  const aProuverLigne = (/** @type {any} */ l, /** @type {string} */ raison) => { l.statut = 'a-prouver'; l.raison = l.raison && l.raison !== raison ? `${l.raison} ; ${raison}` : raison; };
  // compte auxiliaire d'une ligne de banque : nom de tiers imprimé dans le libellé (table d'alias fermée en config), règles listées ;
  // option obligatoire (lot FCI-B3-78a-1a) : règle listée sans alias lu = ligne « à prouver »
  const A = cfg.aux_libelle || null;
  if (A) for (const l of libres) if ((A.regles || []).includes(l.regle)) {
    const k = aliasTrouves(l.libelle, A.alias)[0]; // lot FCI-B3-78a-3a : même règle que les ventes (fonction commune)
    if (k) l.aux = A.alias[k];
    else if (A.obligatoire === true) aProuverLigne(l, 'auxiliaire du tiers non lu (aucun nom de la table d\'alias dans le libellé)');
  }
  // lot C2-SCI-B : compte de contrepartie d'une ligne choisi par le nom de tiers imprimé dans le libellé (table fermée en config,
  // compte_libelle) ; un seul nom trouvé = son compte ; aucun ou plusieurs = compte d'attente, « à prouver » avec la raison.
  // Lot FCI-B3-78a-1a : objet ou tableau d'objets (une règle dans un seul objet) ; verifier_gl = le libellé du compte choisi au grand
  // livre du cabinet doit contenir le nom trouvé, sinon « à prouver »
  const Ts = cfg.compte_libelle ? (Array.isArray(cfg.compte_libelle) ? cfg.compte_libelle : [cfg.compte_libelle]) : [];
  /** @type {Map<string, string | null>} */ const raisonsAvantAttente = new Map(); // lot FCI-34-attente-cg-2 (a1)
  /** @type {Set<string>} */ const naturesPrises = new Set(); // lot FCI-34-471-2 (M3) : natures dont le compte a été pris par une ligne
  for (const T of Ts) for (const l of libres) if ((T.regles || []).includes(l.regle)) {
    // nom entier : bord du libellé ou caractère ni lettre ni chiffre avant et après (« LES 3 MOULINS » ne vaut pas « LES 3 M »)
    // lot FCI-B3-78a-1b : libellé en majuscules SANS accents (les clés de config n'en ont pas : « INTERETS » lit « Intérêts »)
    const u = majuscules(l.libelle), ks = Object.keys(T.noms).filter((x) => motEntier(x).test(u));
    // lot FCI-B3-33-1c : ligne reliée à UN seul document d'assureur de la version en vigueur (jetons exacts de la preuve) dont le type
    // de contrat imprimé est lu (e.assureurs : doc → type) → compte de ce type (option natures) ; réuni aux comptes trouvés par nom
    // lot FCI-34-471-2 (M2) : ligne d'un contrat lu restée à prouver (preuve « contrat-lu <entrée>|<doc> <doc> » du classement) : même
    // choix du compte par la nature lue, la ligne reste « à prouver » ; un statut par ligne cite aussi les comptes d'autres créances (creances)
    const contratLu = !!T.natures && l.statut === 'a-prouver' && /^contrat-lu /.test(String(l.preuve || ''));
    const docs = T.natures && (l.statut === 'reliee' || contratLu) ? [...new Set(String(l.preuve || '').split(/[\s|]+/).filter((x) => DOC_ASSUREUR.test(x)))] : [];
    const nat = docs.length === 1 && e.assureurs ? e.assureurs[docs[0]] : undefined;
    const parNature = nat && T.natures && T.natures[nat] ? [String(T.natures[nat])] : [];
    const cs = [...new Set([...ks.map((x) => T.noms[x]), ...parNature])];
    if (cs.length === 1) {
      l.contre = cs[0];
      if (parNature.length && cs[0] === parNature[0]) {
        naturesPrises.add(/** @type {string} */ (nat));
        if (contratLu && Array.isArray(T.creances) && T.creances.length) statuts.push({ quoi: `ligne de banque ${l.id} d'un contrat lu, à prouver`, statut: 'a-prouver', raison: `${l.raison || 'à prouver'} ; trop-perçu possible chez l'assureur (autres créances)`, comptes: [cs[0], ...T.creances.map(String)] });
      }
      if (T.verifier_gl === true && ks.length) { // lot FCI-B3-33-1c : un compte trouvé par le type seul n'a pas de nom à vérifier
        const lib = e.gl && e.gl.totaux && e.gl.totaux[(cfg.correspondance || {})[cs[0]] || cs[0]] ? majuscules(/** @type {any} */ (e.gl.totaux[(cfg.correspondance || {})[cs[0]] || cs[0]]).lib) : '';
        if (!ks.some((x) => T.noms[x] === cs[0] && motEntier(x).test(lib))) aProuverLigne(l, 'nom du tiers absent du libellé du compte au grand livre du cabinet');
      }
    } else {
      // lot FCI-34-attente-cg-2 (a1) : raison de la LIGNE lue juste avant l'écrasement (causes du classement, de la garde des achats et
      // d'aux_libelle), gardée à part pour poserPiecesAttente ; la première seule (jamais la raison d'un écrasement précédent)
      if (!raisonsAvantAttente.has(String(l.id))) raisonsAvantAttente.set(String(l.id), l.raison ?? null);
      l.contre = cfg.attente; l.statut = 'a-prouver'; l.raison = cs.length ? `plusieurs tiers dans le libellé (${ks.join(', ')})` : docs.length === 1 ? 'nature du contrat non lue (type de contrat imprimé absent ou hors liste) : compte d\'attente' : RAISON_SANS_TIERS; }
  }
  // lot FCI-34-471-2 (M3, choix comptable de config/decisions-compta.json sur la prévoyance du gérant) : cotisation au compte d'une nature réglée (prévoyance du gérant) : conditions des
  // art. 62 et 39-1-1° du CGI non prouvées tant que la décision de rémunération ET la 2042 ne sont pas deux FAITS lus (clés « fait:… »
  // données par l'appelant, jamais un réglage) : statut sur les cases nommées en config (champ « cases »), jamais global
  const RG = cfg.remuneration_gerant;
  const faitLu = (/** @type {any} */ k) => typeof k === 'string' && /^fait:\S+$/.test(k);
  if (RG && Array.isArray(RG.natures) && RG.natures.some((/** @type {string} */ n) => naturesPrises.has(n)) && !(e.remuneration && faitLu(e.remuneration.decision) && faitLu(e.remuneration.declaration))) {
    statuts.push({ quoi: 'conditions de déduction de la prévoyance du gérant (CGI art. 62 et 39-1-1°)', statut: 'a-prouver', raison: String(RG.raison), cases: RG.cases.map(String) });
  }
  // lot FCI-B3-78a-1a (option plan_comptes) : contrepartie (après correspondance) absente du FEC de N-1 ET du grand livre de N
  // (plan de comptes de la société) = ligne « à prouver »
  if (cfg.plan_comptes === true) {
    const plan = new Set([...(e.fec || []).map((f) => String(f.compte_fec)), ...Object.keys((e.gl && e.gl.totaux) || {})]);
    for (const l of libres) {
      const c = l.contre !== undefined && l.contre !== null ? String(l.contre) : l.regle && (cfg.contreparties || {})[l.regle] ? String(cfg.contreparties[l.regle]) : String(cfg.attente);
      if (c === String(cfg.attente)) continue; // 471 : imputation incertaine, déjà « à prouver » ou sans règle
      if (!plan.has(c) && !plan.has((cfg.correspondance || {})[c] || c)) aProuverLigne(l, 'compte absent du plan de comptes de la société (FEC de l\'exercice précédent et grand livre)');
    }
  }
  // à-nouveaux : clôture du FEC de N-1, comptes repris (config, avec raison)
  const reprise = cfg.reprise || {};
  // lot ouverture-societes-1 : ouverture reçue = seule source des à-nouveaux (comptes déjà repris, lignes « à prouver ») ; l'appelant choisit
  const lue = e.ouverture || null;
  /** @type {any[]} */ const ouv = lue ? lue.lignes : aNouveauxDuFec(e.fec).map((o) => ({ ...o, compte: reprise[o.compte] || o.compte }));
  const fecSur = !lue || fecEgalOuverture(ouv, e.fec, reprise); // le FEC de N-1 est bien celui de l'ouverture
  if (!lue && !e.fec.length) statuts.push({ quoi: 'à-nouveaux', statut: 'a-prouver', raison: 'FEC de l\'exercice précédent non rangé' });
  // lot reprise-n1-2 (règle 7 bis) : chaque à-nouveau tiré du FEC N-1 est repris des comptes approuvés, ou « à prouver » avec sa raison ; seules
  // les banques suivies par relevé gardent « prouve » (leur solde est jugé sur les relevés)
  const juge = !lue && !!e.repriseN1;
  if (juge) reprendreN1(e, ouv, statuts);
  /** @type {any[]} */ const od = [];
  /** @type {{ compte: string, aux: string | null, montant: number }[]} */ const horsJournal = []; // factures connues mais pas écrites : un paiement du même montant est ambigu
  /** @type {{ compte: string, aux: string | null, montant: number }[]} */ const attendues = []; // lot detail-408-ouverture-1 : 408 pas encore soldé, sa facture peut être celle payée
  const C = cfg.od || {};
  // extourne des courus d'ouverture (comptes de config), au 1er jour
  for (const o of ouv.filter((x) => (C.extourne || []).includes(x.compte) && x.debit)) {
    od.push({ journal: 'OD', date: `${an}-01-01`, piece: `EXT-${o.compte}`, lib: 'Extourne des intérêts courus', source: `extourne-${o.compte}`, ...(lue ? { statut: 'a-prouver', raison: `extourne : ${o.raison}` } : juge ? { statut: o.statut, raison: o.statut === 'a-prouver' ? `extourne : ${o.raison}` : o.raison } : { statut: 'prouve' }), lignes: [{ compte: C.produit_interets, debit: o.debit, credit: 0 }, { compte: o.compte, debit: 0, credit: o.debit }] });
  }
  // lot cca-ouverture-1 : charges constatées d'avance (486) d'une ouverture rangée, reprises au 1er jour sur les comptes de charge du grand livre
  // cité ; non reprises : statut sans compte cité, les charges de l'exercice sont incomplètes et les comptes touchés inconnus
  if (lue) {
    const cca = reprisesCca(e.gl486, ouv, { comptes: C.cca || [], reprise, an });
    for (const x of cca.ecritures) od.push({ journal: 'OD', piece: `EXT-486-${x.journal}-${x.piece}`, date: `${an}-01-01`, lib: 'Reprise des charges constatées d\'avance', source: `extourne-486-${x.journal}-${x.piece}`, statut: 'a-prouver', raison: RAISON_CCA, lignes: x.lignes });
    for (const x of cca.causes) statuts.push({ quoi: QUOI_CCA, statut: 'a-prouver', raison: `compte ${x.compte} non repris, charges de l'exercice incomplètes : ${x.cause}` });
  } else if ((C.cca || []).length && e.fec.length) {
    // lot FCI-72c : sans ouverture rangée, même règle (societe-reprise-charges-avance) sur le FEC de N-1 ; une écriture = journal + n° d'écriture,
    // jamais la référence de pièce ; lignes du journal d'ouverture écartées ; exercice civil (dernier jour = 31/12 de N-1, comme reprisesCca)
    const code = String((cfg.ouverture || {}).code || '');
    const lignesFec = e.fec.filter((/** @type {any} */ f) => f.journal_fec !== code).map((/** @type {any} */ f) => ({ compte: String(f.compte_fec || ''), date: f.date || null, debit: f.champs && Number.isSafeInteger(f.champs.debit) ? f.champs.debit : null, credit: f.champs && Number.isSafeInteger(f.champs.credit) ? f.champs.credit : null, piece: f.champs && f.champs.ecriture_num ? String(f.champs.ecriture_num) : null, journal: f.journal_fec || null, refus: false }));
    const cca = reprisesCca(lignesFec, ouv, { comptes: C.cca, reprise, an, papier: 'FEC de l\'exercice précédent' });
    for (const x of cca.ecritures) od.push({ journal: 'OD', piece: `EXT-486-${x.journal}-${x.piece}`, date: `${an}-01-01`, lib: 'Reprise des charges constatées d\'avance', source: `extourne-486-${x.journal}-${x.piece}`, statut: 'a-prouver', raison: RAISON_CCA_FEC, lignes: x.lignes });
    for (const x of cca.causes) statuts.push({ quoi: QUOI_CCA, statut: 'a-prouver', raison: `compte ${x.compte} non repris, charges de l'exercice incomplètes : ${x.cause}` });
  }
  // courus du DAT au 31/12 : montant imprimé par la banque (jeu dat-<e>)
  if (C.courus_dat) {
    const c = e.dat && e.dat.courus;
    if (c && c.au === `${an}-12-31`) od.push({ journal: 'OD', date: `${an}-12-31`, piece: 'DAT-COURUS', lib: 'Intérêts courus du DAT (imprimés)', pieceDate: c.au, source: 'courus-dat', statut: 'prouve', lignes: [{ compte: C.courus_dat, debit: c.montant, credit: 0 }, { compte: C.produit_interets, debit: 0, credit: c.montant }] });
    else statuts.push({ quoi: 'intérêts courus du DAT', statut: 'a-prouver', raison: 'courus au 31/12 non imprimés sur un relevé rangé', comptes: [C.courus_dat, C.produit_interets] });
  }
  // lot C2-2c5 : intérêts courus non échus au 31/12 IMPRIMÉS sur le relevé annuel contrôlé du compte rémunéré (entrée de documents
  // config › interets_suivants.annuel, jeu « documents-<e>-<id> ») : part de l'exercice prouvée, au centime ; à défaut, la part
  // est déduite de la ligne d'intérêts de N+1 (ci-dessous, « à prouver »)
  const ep = e.epargne || null;
  const icneLu = !!(C.interets_suivants && C.interets_suivants.annuel && ep && ep.doc && Number.isInteger(ep.icne) && ep.icne >= 0 && ep.icneAu === `${an}-12-31`);
  if (icneLu && ep && ep.icne > 0) od.push({ journal: 'OD', date: `${an}-12-31`, piece: 'EPARGNE-ICNE', lib: 'Intérêts courus du compte rémunéré (imprimés sur le relevé annuel)', pieceDate: ep.icneAu, source: 'courus-n1-epargne', statut: 'prouve', lignes: [{ compte: C.courus_compte, debit: ep.icne, credit: 0 }, { compte: C.produit_interets, debit: 0, credit: ep.icne }] });
  // intérêts payés en N+1 pour une période imprimée (« trimestre » + date de valeur imprimée en tête du libellé)
  if (C.interets_suivants && !icneLu) {
    const R = new RegExp(C.interets_suivants.libelle, 'i');
    const vus = e.suivants.filter((l) => l.compte === C.interets_suivants.compte && l.montant > 0 && R.test(l.libelle) && l.date.startsWith(`${an + 1}-`));
    const premier = vus.sort((a, b) => a.date.localeCompare(b.date))[0];
    const v = premier && /^(\d\d\.\d\d)\s/.exec(premier.libelle);
    if (premier && v) {
      const valeur = date(an + 1, v[1]), debut = moinsMois(valeur, 3), part = partExercice({ montant: premier.montant, debut, fin: veille(valeur) }, an);
      // la période est déduite (mot « trimestre » + date de valeur), non imprimée : écriture passée, mais « à prouver » (plan M8)
      const raison = 'période des intérêts déduite du mot « trimestre » et de la date de valeur, non imprimée sur le relevé';
      if (part) od.push({ journal: 'OD', date: `${an}-12-31`, piece: premier.id, lib: 'Intérêts courus du compte rémunéré (part de l\'exercice)', source: `courus-n1-${premier.id}`, statut: 'a-prouver', raison, lignes: [{ compte: C.courus_compte, debit: part, credit: 0 }, { compte: C.produit_interets, debit: 0, credit: part }] });
      statuts.push({ quoi: 'intérêts du compte rémunéré payés en N+1', statut: 'a-prouver', raison, comptes: [C.courus_compte, C.produit_interets] });
    } else statuts.push({ quoi: 'intérêts du compte rémunéré payés en N+1', statut: 'a-prouver', raison: 'ligne d\'intérêts du trimestre avec date de valeur non lue dans les relevés de N+1' });
  }
  // 408 : factures lues (fiches), 408 de clôture de N-1 (FEC)
  if (C.fnp) {
    const alias = C.fnp.alias || {};
    const fournisseurDe = (/** @type {string | null} */ t) => { const u = String(t || '').toUpperCase(); const k = Object.keys(alias).find((a) => u.includes(a)); return k ? alias[k] : null; };
    // factures lues par programme (jeu « fac-<e> », lignes avec date de clôture imprimée) : part T.T.C. de chaque exercice clos cité ;
    // à défaut, fiches des pièces (remplies par IA) : écritures passées mais « à prouver »
    const parProgramme = !!(e.fac && Array.isArray(e.fac.factures));
    let manqueLu = false; // une facture de N citant la clôture de N-1 est lue mais refusée
    /** @type {any[]} */ const odFac = [];
    /** @type {{ id: string, fournisseur: string | null, exercice: number, montant: number }[]} */
    const detailFec = e.fec.filter((f) => f.compte_fec === C.fnp.compte && f.date === `${an - 1}-12-31` && f.champs.credit)
      .map((f, i) => ({ id: `fec-408-${i + 1}`, fournisseur: fournisseurDe(f.champs.aux_num || f.libelle_imprime), exercice: an - 1, montant: f.champs.credit }));
    // lot ouverture-societes-1 : 408 de l'ouverture lue ; sans détail sûr, une facture de N-1 datée de N n'est pas écrite (charge comptée deux fois)
    const detailGl = detailGrandLivre(e.gl408 || null, { compte: C.fnp.compte, reprise, an, fournisseurDe });
    const o408 = lue ? quatreCentHuit(ouv, detailFec, { compte: C.fnp.compte, exercice: an - 1, fournisseurDe }, detailGl || undefined) : null;
    const bloque = !!o408 && o408.detail === null, comptes408 = [...new Set([C.fnp.compte, C.fnp.charge, C.fnp.fournisseur, ...(o408 ? o408.comptes : [])])];
    const retenir = (/** @type {number} */ montant) => horsJournal.push({ compte: String(C.fnp.fournisseur), aux: C.fnp.aux_factures || null, montant });
    const pasEcrite = (/** @type {string} */ id, raison = RAISON_408) => statuts.push({ quoi: `facture ${id}`, statut: 'a-prouver', raison, comptes: comptes408 });
    const ouvert = !!o408 && o408.comptes.length > 0; // 408 à l'ouverture rangée : rattachement facture par facture (lot detail-408-ouverture-1)
    if (o408 && o408.detail === null) for (const l of ouv) if (l.compte.startsWith('408') && l.credit) attendues.push({ compte: String(C.fnp.fournisseur), aux: null, montant: l.credit });
    /** @type {{ fournisseur: string | null, ttc: number, date: string, id: string, numero?: string, montant: number, ecrire: (manque: boolean) => void }[]} */ const n1 = [], /** @type {any[]} */ avoirs = []; // factures de N qui citent la clôture de N-1, avoirs de N : décidés ensemble, avant toute écriture
    /** @type {any[]} */ let factures;
    if (parProgramme) {
      // une facture lue = son T.T.C. imprimé, réparti par exercice clos cité (« clôturant au ») au prorata du H.T. ; le reste de la
      // facture (lignes sans clôture, ex. registre) est une charge de l'année de la facture : 401 toujours crédité du T.T.C. entier
      factures = [];
      for (const f of /** @type {any[]} */ (e.fac.factures)) {
        const fAn = Number(String(f.date).slice(0, 4));
        if (fAn !== an && fAn !== an + 1) continue;
        // avoir (toutes les lignes négatives) : accepté s'il ne cite aucune clôture (le 408 n'est jamais diminué par un avoir) ;
        // H.T. nul, signes mêlés ou avoir citant une clôture : « à prouver »
        const avoir = f.ht < 0 && f.lignes.every((/** @type {any} */ x) => x.ht < 0), citeN1 = f.lignes.some((/** @type {any} */ x) => x.cloture === `${an - 1}-12-31`);
        const refuser = (/** @type {string} */ raison) => { statuts.push({ quoi: `facture ${f.numero}`, statut: 'a-prouver', raison, comptes: [C.fnp.compte, C.fnp.charge, C.fnp.fournisseur] }); retenir(f.ttc); };
        const suite = (/** @type {number} */ reste, /** @type {boolean} */ doute) => { if (reste) odFac.push({ journal: 'AC', date: f.date, ...(vraieDate(f.date) && /** @type {any[]} */ (e.fac.factures).filter((/** @type {any} */ g) => g.numero === f.numero).length === 1 ? { pieceDate: f.date } : {}), piece: f.numero, lib: 'Facture de l\'exercice', source: `fac-${f.numero}`, ...(doute ? { statut: 'a-prouver', raison: bloque ? RAISON_408 : RAISON_PARTAGE } : { statut: 'prouve' }),
          lignes: [{ compte: C.fnp.charge, debit: Math.max(reste, 0), credit: Math.max(-reste, 0) }, { compte: C.fnp.fournisseur, aux: C.fnp.aux_factures || null, debit: Math.max(-reste, 0), credit: Math.max(reste, 0), lettrage: f.numero }] }); }; // avoir : sens inversé
        if (ouvert && avoir && fAn === an) { // lot detail-408-ouverture-1 : seul, un avoir diminuerait une charge dont la facture n'est pas écrite
          const autre = f.lignes.some((/** @type {any} */ x) => x.cloture && x.cloture !== `${an - 1}-12-31`);
          avoirs.push({ fournisseur: C.fnp.aux_factures || null, ttc: f.ttc, date: f.date, id: f.numero, ailleurs: autre && !citeN1, cite: f.lignes.some((/** @type {any} */ x) => x.cloture), douteux: f.lignes.some((/** @type {any} */ x) => x.cloture !== `${an - 1}-12-31`), ecrire: (/** @type {boolean} */ manque) => {
            if (f.lignes.some((/** @type {any} */ x) => x.cloture)) refuser('avoir citant une clôture'); else if (manque) { pasEcrite(f.numero, RAISON_AVOIR_SEUL); retenir(f.ttc); } else suite(f.ttc, true);
          } });
          continue;
        }
        if (!(f.ht > 0 && f.lignes.every((/** @type {any} */ x) => x.ht > 0)) && !(avoir && f.lignes.every((/** @type {any} */ x) => !x.cloture))) { refuser(avoir ? 'avoir citant une clôture' : 'montant H.T. nul ou lignes de signes différents'); manqueLu = manqueLu || (fAn === an && citeN1); continue; }
        const cible = fAn === an + 1 ? an : an - 1; // facture de N+1 : clôture de N (cas 1) ; facture de N : clôture de N-1 (cas 2)
        const autres = f.lignes.filter((/** @type {any} */ x) => x.cloture && x.cloture !== `${cible}-12-31` && x.cloture !== `${fAn}-12-31`);
        if (autres.length) { refuser(`ligne(s) d'une clôture hors règles : ${autres.map((/** @type {any} */ x) => x.cloture).join(', ')}`); manqueLu = manqueLu || (fAn === an && citeN1); continue; }
        const htCible = f.lignes.filter((/** @type {any} */ x) => x.cloture === `${cible}-12-31`).reduce((t, /** @type {any} */ x) => t + x.ht, 0);
        const part = !htCible ? 0 : htCible === f.ht ? f.ttc : Math.round((htCible * f.ttc) / f.ht), reste = f.ttc - part;
        if (ouvert && fAn === an && citeN1) { // part de N-1 rattachée au 408 ; le reste est calculé au prorata : « à prouver »
          n1.push({ fournisseur: C.fnp.aux_factures || null, ttc: f.ttc, date: f.date, id: `${f.numero}-${cible}`, numero: f.numero, montant: part, ecrire: (manque) => { if (manque) retenir(f.ttc); else suite(reste, true); } });
          continue;
        }
        if (part) factures.push({ id: `${f.numero}-${cible}`, fournisseur: C.fnp.aux_factures || null, date: f.date, exercice: cible, montant: part });
        if (fAn === an) suite(reste, ouvert && f.lignes.some((/** @type {any} */ x) => !x.cloture)); // prestation peut-être déjà au 408
      }
    } else {
      factures = e.fiches.filter((f) => f.type_doc === C.fnp.type_doc && String(f.source).startsWith('contenu') && Number.isInteger(f.montant_centimes) && f.date_piece)
        .map((f) => ({ id: f.id, fournisseur: fournisseurDe(f.fournisseur), date: /** @type {string} */ (f.date_piece), exercice: /^\d{4}$/.test(String(f.periode)) ? Number(f.periode) : null, montant: /** @type {number} */ (f.montant_centimes) }))
        .filter((f) => f.date.startsWith(`${an}-`) || f.date.startsWith(`${an + 1}-`));
      if (ouvert) factures = factures.filter((f) => { // montant nul ou négatif : jamais rattaché ; hors des règles : connu, donc retenu
        const connu = () => horsJournal.push({ compte: String(C.fnp.fournisseur), aux: f.fournisseur || null, montant: Math.abs(f.montant) });
        if (!f.fournisseur || !f.exercice || !f.date.startsWith(`${an}-`) || f.exercice !== an - 1) { if (!(f.fournisseur && f.date.startsWith(`${an + 1}-`) && f.exercice === an)) connu(); return true; }
        const x = { fournisseur: f.fournisseur, ttc: f.montant, date: f.date, id: f.id };
        if (f.montant > 0) n1.push({ ...x, montant: f.montant, ecrire: (manque) => { if (manque) connu(); } });
        else avoirs.push({ ...x, ecrire: () => { pasEcrite(f.id, 'montant nul ou négatif : jamais rattaché au 408 d\'ouverture'); connu(); } });
        return false;
      });
    }
    if (ouvert) { // chaque facture contre les lignes du 408 de son fournisseur (compta/faits/rattacher-408.js), rien n'est prouvé
      const detail = (o408 && o408.detail) || [], raison = parProgramme ? RAISON_CHARGE_N1 : FICHE_IA;
      const dire = (/** @type {string} */ cle, /** @type {string} */ cas, /** @type {string} */ dit) => statuts.push({ quoi: `408 ${cle}`, statut: 'a-prouver', raison: dit, cas, comptes: comptes408 });
      for (const q of [...new Set([...detail, ...n1, ...avoirs].map((x) => x.fournisseur))].sort()) {
        const du = (/** @type {any[]} */ l) => l.filter((x) => x.fournisseur === q), a = annuler(du(n1), du(avoirs)), cle = `${q}|${an - 1}`;
        // avoir pas écrit et qui n'imprime pas seulement la clôture d'avant : il peut annuler une facture de l'exercice du même T.T.C.
        const douter = (/** @type {any} */ x) => { if (x.douteux) for (const y of odFac) if (y.statut === 'prouve' && y.lignes[1].credit === -x.ttc) { y.statut = 'a-prouver'; y.raison = RAISON_AVOIR_ICI; } };
        for (const x of [...a.annules, ...a.ambigus]) {
          pasEcrite(x.id, a.annules.includes(x) ? RAISON_AVOIR_ANNULE : RAISON_AVOIR_AMBIGU); horsJournal.push({ compte: String(C.fnp.fournisseur), aux: q, montant: Math.abs(x.ttc) });
          douter(x);
        }
        const sans = bloque || !q; // fournisseur pas réglé : rien n'est rattaché, rien n'est écrit
        const s = sans ? { parts: [], pasEcrites: a.factures.map((x) => x.id), restes: [] } : rattacher408(du(detail), a.factures);
        for (const f of a.factures) {
          const p = s.parts.find((x) => x.id === f.id);
          f.ecrire(!p);
          if (!p) { pasEcrite(f.id, sans ? RAISON_408 : RAISON_NON_RATTACHEE); continue; }
          const D = (/** @type {string} */ compte, /** @type {number} */ m, /** @type {any} */ x = {}) => ({ compte, ...x, debit: Math.max(m, 0), credit: Math.max(-m, 0) });
          // lot FCI-71j : date de la facture lue par programme (identifiant unique), sinon ce qui manque (fiche remplie par IA)
          const datePiece = !parProgramme ? { pieceManque: MANQUE_FACTURE_IA } : vraieDate(f.date) && /** @type {any[]} */ (e.fac.factures).filter((/** @type {any} */ g) => g.numero === /** @type {any} */ (f).numero).length === 1 ? { pieceDate: f.date } : {}; // un numéro porté deux fois au jeu fac : aucune date
          od.push({ journal: 'AC', date: f.date, ...datePiece, piece: f.id, lib: p.solde ? 'Facture soldant le 408' : 'Charge non provisionnée en N-1', source: `408-${cle}-${f.id}`, statut: 'a-prouver', raison,
            lignes: [...(p.solde ? [D(C.fnp.compte, p.solde, { aux: /** @type {any} */ (o408).aux })] : []), ...(p.charge ? [D(C.fnp.charge, p.charge)] : []), D(C.fnp.fournisseur, -f.montant, { aux: q, lettrage: f.id })] });
          dire(cle, p.solde ? '2' : '2-sans-408', p.solde ? raison : `charge non provisionnée ; ${raison}`);
        }
        for (const x of s.restes) { dire(cle, '4', RAISON_RESTE_408); attendues.push({ compte: String(C.fnp.fournisseur), aux: q, montant: x.montant }); }
        const attend = manqueLu || s.pasEcrites.length + a.annules.length + a.ambigus.length > 0 || (parProgramme && e.fac.a_prouver.length > 0);
        for (const x of a.avoirs) { if (attend || x.cite) douter(x); x.ecrire(attend); }
      }
    }
    od.push(...odFac);
    if (parProgramme && e.fac.a_prouver.length) statuts.push({ quoi: 'factures du fournisseur', statut: 'a-prouver', raison: e.fac.a_prouver.join(' ; '), comptes: [C.fnp.compte, C.fnp.charge, C.fnp.fournisseur] });
    if (bloque) statuts.push({ quoi: '408 d\'ouverture', statut: 'a-prouver', raison: `408 repris de l'ouverture du cabinet, non soldé : ${causeSansDetail(e.gl408, detailGl, !!o408 && o408.comptes.every((c) => c === C.fnp.compte))}`, comptes: comptes408 });
    const ouverture = o408 ? [] : detailFec; // 408 de l'ouverture rangée : déjà rattaché plus haut
    const r = regles408({ an, factures, ouverture, comptes: { charge: C.fnp.charge, fnp: C.fnp.compte, fournisseur: C.fnp.fournisseur } });
    if (lue && o408) { // aucun 408 à l'ouverture : la charge de N-1 écrite n'est pas prouvée
      for (const x of r.od) if (String(x.source).startsWith('408-')) { x.statut = 'a-prouver'; x.raison = RAISON_CHARGE_N1; }
      for (const s of r.statuts) if (s.statut === 'prouve' && s.cas !== '1') { s.statut = 'a-prouver'; s.raison = RAISON_CHARGE_N1; }
    }
    // les fiches des pièces sont remplies par une IA (montant, exercice, fournisseur) : écritures passées, « à prouver » tant
    // qu'un lecteur par programme ne les a pas relus
    // lot FCI-71i : date de pièce = date de la facture lue par programme (jeu « fac-<e> »), rangée par source exacte à la création ;
    // facture non parvenue (écrite au 31/12) : date de sa facture de N+1 ; 408 soldé : date de la plus récente facture (od-fin.js › regles408) ;
    // fiches remplies par IA : aucune date ; un identifiant de facture porté deux fois : aucune date (jamais une date au hasard)
    /** @type {Map<string, string>} */ const datesFac = new Map();
    if (parProgramme) {
      const n = new Map(); for (const f of factures) n.set(f.id, (n.get(f.id) || 0) + 1);
      for (const f of factures) if (n.get(f.id) === 1 && vraieDate(f.date)) datesFac.set(`fnp-${f.id}`, f.date);
      for (const x of r.od) if (String(x.source).startsWith('408-') && vraieDate(x.date)) datesFac.set(String(x.source), x.date);
    }
    od.push(...(parProgramme ? r.od.map((x) => (datesFac.has(String(x.source)) ? { ...x, pieceDate: datesFac.get(String(x.source)) } : x)) : r.od.map((x) => ({ ...x, statut: 'a-prouver', raison: FICHE_IA, pieceManque: MANQUE_FACTURE_IA }))));
    for (const s of r.statuts) statuts.push({ quoi: `408 ${s.cle}`, statut: parProgramme ? s.statut : 'a-prouver', raison: s.statut === 'prouve' && !parProgramme ? FICHE_IA : s.raison, cas: s.cas, comptes: [C.fnp.compte, C.fnp.charge, C.fnp.fournisseur] });
  }
  if (lue && cfg.fnp_tva) { // lot fnp-tva-1 : factures à recevoir d'une société assujettie à la TVA
    const r = factures408({ an, R: cfg.fnp_tva, reprise, ouverture: ouv, gl: e.glOuverture, achats: e.achats || null });
    od.push(...r.od); statuts.push(...r.statuts); horsJournal.push(...r.horsJournal); attendues.push(...r.attendues);
  }
  // lot FCI-78-achats-1 : journal des achats depuis les factures lues (réglage « achats »), après fnp-tva ; lignes gardées levées ensuite (M1)
  const ac = cfg.achats ? ecrituresAchats({ an, A: cfg.achats, alias: (cfg.aux_libelle || {}).alias || {}, achats: e.achatsJournal || null, lignes: libres, gardees, od, aDeduire: achatRefus, choix: e.choix, raisonGarde: RAISON_ACHAT_SANS_AC, contre: contreDe }) : null;
  if (ac) {
    od.push(...ac.od); statuts.push(...ac.statuts);
    for (const l of libres) { const g = gardees.get(String(l.id)); if (g && ac.levees.has(String(l.id))) { l.statut = g.statut; l.raison = g.raison; } }
  }
  // don : fiche du reçu lu ; paiement de banque (même montant) en N ou N+1. Lot chelsy-don-fait : un fait lu par deux agents (e.dons) remplace
  // la fiche ; jugé juste avant la construction du journal (toutes les autres dettes connues), une seule entrée « don » à sa place
  /** @type {any} */ const donStatut = C.don && e.dons && Array.isArray(e.dons.faits) && (e.dons.faits.length || e.dons.plafond) ? { quoi: 'don', statut: 'a-prouver', raison: null } : null;
  /** @type {any} */ let donEntree = null; // entrée « don » du chemin de la fiche : numéro de l'OD posé après la construction
  if (donStatut) statuts.push(donStatut);
  else if (C.don) {
    const recus = e.fiches.filter((f) => f.type_doc === C.don.type_doc && String(f.source).startsWith('contenu') && Number.isInteger(f.montant_centimes) && f.date_piece && f.date_piece.startsWith(`${an}-`));
    if (recus.length > 1) statuts.push({ quoi: 'don', statut: 'a-prouver', raison: 'plusieurs reçus de l\'exercice : un par un à relier', cas: 'plusieurs-recus' });
    for (const f of recus.slice(0, 1)) {
      const paye = [...libres, ...e.suivants].find((l) => l.montant === -(/** @type {number} */ (f.montant_centimes)) && new RegExp(C.don.libelle, 'i').test(l.libelle) && l.date >= /** @type {string} */ (f.date_piece));
      const r = don({ an, recu: { id: f.id, date: /** @type {string} */ (f.date_piece), montant: /** @type {number} */ (f.montant_centimes) }, comptes: { charge: C.don.charge, dette: C.don.dette, aux: C.don.aux || null }, debite: paye ? paye.date : null });
      const raison = paye ? FICHE_IA : `${FICHE_IA} ; paiement non vu en banque`;
      od.push(...r.od.map((x) => ({ ...x, statut: 'a-prouver', raison, pieceManque: { cas: 'lecture-ia', papier: 'reçu fiscal du don (fiche remplie par IA, non relue par programme)' } })));
      const candidats = [...libres, ...e.suivants].filter((l) => l.montant === -(/** @type {number} */ (f.montant_centimes)) && new RegExp(C.don.libelle, 'i').test(l.libelle)).length;
      donEntree = entreeSansFait({ C: C.don, raison, cas: 'fiche-ia', montant: f.montant_centimes, date: f.date_piece, source: r.od.length ? r.od[0].source : null, paye, candidats, choix: e.choix });
      statuts.push(donEntree);
    }
    if (!recus.length) statuts.push(entreeSansFait({ C: C.don, raison: 'aucun reçu de l\'exercice lu', cas: 'aucun-recu', choix: e.choix }));
  }
  // quotes-parts des SCI (lot C2-SCI-C) : comptes annuels des SCI lus par programme (jeu « sci-<e> »), sinon « à prouver » par SCI
  /** @type {any[]} */ const pertesLues = []; // lot chelsy-pv-sci3-4
  /** @type {any} */ let releveCc = null; // lot chelsy-cc-sci-3 : état du relevé du compte courant chez chaque SCI (contrôle releve_cc)
  if (C.sci) {
    // lot chelsy-qp-ag : option rattachement « decision-ag » (PV de l'AG de la SCI lu, fait « pv-sci ») ; statut d'une SCI = comptes de son sens
    // lot chelsy-cc-sci-3 : relevé du compte courant chez la SCI (jeu « cc-<e> », réglage od.sci.cc) passé seulement s'il est rangé et réglé
    const ccLu = e.cc && C.sci.cc ? { releves: e.cc, reglage: C.sci.cc } : null;
    const r = quotesPartsLues({ an, comptes: { produit: C.sci.produit, charge: C.sci.charge }, sci: C.sci.liste.map((/** @type {any} */ s) => ({ id: s.id, compte_courant: s.compte_courant, siren: s.siren, statuts: s.statuts, pv: s.pv, ...(s.sous_comptes ? { sous_comptes: s.sous_comptes } : {}), ...(s.decide ? { decide: true, compte_cabinet: s.compte_cabinet, alternatives_cabinet: s.alternatives_cabinet || [] } : {}) })), jeu: e.sci || null,
      rattachement: C.sci.rattachement || null, pvSci: e.pvSci || [], entite: String(e.entite || ''), fecN1: fecSur ? e.fec : null, ...(fecSur || !e.fec.length ? {} : { fecEcarte: 'FEC N-1 différent de l\'ouverture rangée : doublon non exclu' }), alternatives: cfg.alternatives || {}, raisonCompte: cfg.comptes_a_prouver || {}, maintenant: e.maintenant || new Date(), ...(ccLu ? { cc: ccLu } : {}) });
    // lot chelsy-cc-sci-3 : ligne de banque famille 10 (raison du classement intacte) dont la contrepartie est le compte courant d'une SCI ou un
    // de ses sous-comptes : même montant en sens opposé au relevé, à N jours au plus ; RAISON seule changée, statut inchangé ; une écriture du
    // relevé déjà prise par une quote-part n'est jamais reprise
    if (ccLu) {
      const R10 = RAISONS_BANQUE[10];
      const cands = libres.filter((l) => Number(l.famille) === 10 && l.statut === 'a-prouver' && typeof l.raison === 'string' && l.raison.startsWith(R10) && raisonsClassement.get(String(l.id)) === l.raison && Number.isInteger(l.montant) && l.montant !== 0);
      const m = rapprocherCc({ an, releves: ccLu.releves, sci: C.sci.liste.map((/** @type {any} */ s) => ({ id: s.id, compte_courant: s.compte_courant, siren: s.siren, pv: s.pv, sous_comptes: s.sous_comptes || {} })), pvSci: e.pvSci || [], entite: String(e.entite || ''), maintenant: e.maintenant || new Date(), reglage: ccLu.reglage, exclues: r.cc ? r.cc.prises : [],
        candidats: cands.map((l) => ({ cle: `bq-${l.id}`, sorte: /** @type {'banque'} */ ('banque'), compte: contreDe(l), date: String(l.date), debit: l.montant < 0 ? -l.montant : 0, credit: l.montant > 0 ? l.montant : 0 })) });
      for (const l of cands) {
        const z = m.resultats[`bq-${l.id}`];
        if (z && z.etat === 'lu' && z.piece) l.raison = raisonFamille10Lue(z.date, z.piece);
        else if (z && z.etat === 'ambigu') l.raison = `${l.raison} ; ${PLUSIEURS_CC}`;
      }
      releveCc = Object.fromEntries(Object.entries(m.releves).map(([k, v]) => [k, { etat: v.etat, raison: v.raison, ...(m.notes.length ? { notes: m.notes } : {}) }]));
    }
    // lot FCI-71i : date de pièce = date de décision du PV de l'AG (lu à deux, citation contrôlée sur le texte du PDF), date de l'écriture
    od.push(...r.od.map((x) => (/^qp-/.test(String(x.source)) && vraieDate(x.date) ? { ...x, pieceDate: x.date } : x)));
    for (const s of r.statuts) statuts.push({ quoi: `quote-part SCI ${s.sci}`, statut: s.statut, raison: s.raison, comptes: s.comptes, ...(s.perte_lue ? { perte_lue: s.perte_lue } : {}) });
    // lot chelsy-pv-sci3-4 : quotes-parts de perte lues au PV rangé (aucune écriture) : motif des lignes de comparaison (comptes de la config)
    for (const s of r.statuts) if (s.perte_lue) {
      const x = C.sci.liste.find((/** @type {any} */ y) => y.id === s.sci) || {}, st = x.statuts || {};
      pertesLues.push({ ...s.perte_lue, cc: [x.compte_courant, ...(x.compte_cabinet ? [x.compte_cabinet] : []), ...(Array.isArray(x.alternatives_cabinet) ? x.alternatives_cabinet : [])].filter(Boolean).map(String), charge: String(C.sci.charge),
        statuts: st.lus === true ? 'lus' : typeof st.recherche === 'string' && st.recherche.trim() ? 'introuvables' : 'non lus' });
    }
  }
  // notaire (lot Chelsy-37e) : lignes de banque de la règle reliées au relevé de compte du notaire lu (jeu « not-<e> »)
  if (C.notaire) notaire(C.notaire, lignes, e.not || null, an, od, statuts, fecSur ? e.fec || [] : null, { jur: e.jur || null, lu: e.tiers, suivis: e.suivis || SUIVIS_CONFIG }); // null : FEC de N-1 différent de l'ouverture lue, jamais cru ; lot chelsy-notaire-tiers-2 : banque du tiers
  // lot FCI-B3-78a-2a-1 : écritures d'inventaire de l'appli (jeu « inventaire-<e> », champ appli : construites depuis les valeurs
  // imprimées lues, jamais depuis les lignes du cabinet) ; toute autre pièce de l'exercice = statut « à prouver » avec ses comptes ;
  // jeu absent ou d'une autre version = statut « à prouver » (aucune OD), jamais vert silencieux
  /** @type {any[]} */ const piecesAff = []; // lot FCI-B3-AFF2
  /** @type {any} */ let pvaCloture = null; // lot FCI-34-portefeuille-1
  if (C.inventaire) {
    const inv = e.inventaire || null;
    if (!inv || inv.version_code !== VERSION_INVENTAIRE || !Array.isArray(inv.pieces)) statuts.push({ quoi: 'écritures d\'inventaire', statut: 'a-prouver', raison: inv ? `jeu d'inventaire d'une autre version (${inv.version_code})` : 'jeu d\'inventaire de l\'exercice absent', comptes: [] });
    else {
    // lot FCI-B3-78a-2b-1 : frais sur titres construits depuis chaque opération lue (option od.inventaire.titres)
    const T = C.inventaire.titres || null;
    const ta = T ? inv.titresAppli || null : null;
    const ecrites = new Set(T && ta && ta.lu ? ta.operations.map((/** @type {any} */ o) => String(o.cle)) : []);
    const pva = T && T.plusValue ? inv.plusValueAppli || null : null;
    pvaCloture = pva; // lot FCI-34-portefeuille-1 : appariement unique rangé, relu par clotureTitres (aucun 2e calcul)
    if (T) titresDuJournal({ T, ta, pva, lignes, cfg, od, statuts, journal: C.inventaire.journal });
    for (const x of inv.pieces) {
      // lot FCI-B3-AFF2 : pièce du cabinet de la seule rubrique d'affectation (od.affectation.rubrique) : jugée après l'écriture de l'appli
      if (C.affectation && C.affectation.rubrique && Array.isArray(x.rubriques) && x.rubriques.length === 1 && x.rubriques[0] === C.affectation.rubrique) { piecesAff.push(x); continue; }
      if (T && x.couverte && x.statut === 'prouvee' && ecrites.has(String(x.couverte))) continue;
      if (T && T.plusValue && pva && pva.lu && pva.paires.length && x.couverte === 'plus-value') continue; // lot 78a-2b-2 : constatation de la plus-value par le cabinet = comparaison seulement (Σ = Σ paires, inventaire-entite.js)
      if (x.appli && x.statut === 'prouvee') od.push({ journal: C.inventaire.journal, date: x.appli.date, piece: `INV-${x.journal}-${x.piece}`, lib: 'Écriture d\'inventaire (valeurs imprimées lues)', source: `inv-${x.journal}-${x.piece}-${x.date}`, statut: 'prouve', lignes: x.appli.lignes.map((/** @type {any} */ y) => ({ compte: y.compte, debit: y.debit, credit: y.credit, statut: 'prouve', preuve: x.appli.preuves.join(' ; ') })) });
      // lot FCI-34-causes-1 : lignes lues de la pièce (compte, débit, crédit) recopiées telles quelles : la liasse juge seule si la pièce est limitable
      else statuts.push({ quoi: `pièce d'inventaire ${x.journal} ${x.piece}`, statut: 'a-prouver', raison: x.statut === 'prouvee' ? 'écriture de l\'appli non construite pour cette rubrique (lot suivant)' : (x.raisons || []).join(' ; ') || 'pièce à prouver', comptes: [...new Set((x.lignes || []).map((/** @type {any} */ y) => String(y.compte)))],
        lignes: (x.lignes || []).map((/** @type {any} */ y) => ({ compte: y.compte, debit: y.debit, credit: y.credit })) });
    }
    }
  }
  // lot FCI-B3-78a-3a : écritures de ventes de l'appli depuis les factures émises lues (option ventes)
  /** @type {any} */ const lettrables = [];
  const compteVentes = cfg.ventes ? ventesDuJournal({ an, cfg, ventes: e.ventes || null, gl: e.gl || null, od, statuts, ouverture: ouv, lignes, fecAbsent: !lue && !e.fec.length, avoirsOuverts: !!lue, lettrables }) : null;
  // lot C2-AFF : affectation du résultat de N-1 depuis le PV d'AG lu (jeu « jur-<e> »), contrôlée contre les à-nouveaux (toutes lignes)
  if (C.affectation) {
    const lu = affectationN1({ an, cfg: C.affectation, jur: e.jur || null, ouverture: soldesParCompte(ouv) });
    const r = lue ? affectationSurOuverture(lu, e.jur && e.jur.pv_affectation) : lu;
    // lot FCI-71i : date de pièce = date de l'AG lue par programme sur le PV (jeu « jur-<e> »)
    const dateAg = e.jur && e.jur.pv_affectation && vraieDate(e.jur.pv_affectation.date_ag) ? e.jur.pv_affectation.date_ag : null;
    od.push(...r.od.map((x) => (x.source === 'affectation-n1' && dateAg && x.date === dateAg ? { ...x, pieceDate: dateAg } : x))); statuts.push(r.statut);
    // lot FCI-B3-AFF2 : la pièce d'affectation du cabinet n'est qu'une comparaison : sans statut si ses jambes (compte, débit, crédit)
    // sont exactement celles de l'écriture de l'appli prouvée par le PV ; sinon « à prouver » avec la raison (jamais d'écriture du cabinet)
    const cle = (/** @type {any} */ l) => `${l.compte}|${l.debit}|${l.credit}`;
    const appli = r.statut.statut === 'prouve' ? r.od.flatMap((/** @type {any} */ x) => x.lignes.map(cle)).sort().join(';') : null;
    let servie = false; // l'appli n'écrit qu'une affectation : une seule pièce du cabinet lui correspond, une 2e identique = doublon
    for (const x of piecesAff) {
      const cab = (x.lignes || []).map(cle).sort().join(';');
      if (appli !== null && cab === appli && !servie) { servie = true; continue; }
      statuts.push({ quoi: `pièce d'inventaire ${x.journal} ${x.piece}`, statut: 'a-prouver', raison: appli === null ? `affectation de l'appli non prouvée : ${r.statut.raison}` : cab === appli ? 'écriture d\'affectation du cabinet en double (l\'appli n\'en écrit qu\'une)' : 'écriture d\'affectation du cabinet ≠ écriture de l\'appli (PV lu)', comptes: [...new Set((x.lignes || []).map((/** @type {any} */ y) => String(y.compte)))] });
    }
  }
  for (const s of C.a_prouver || []) statuts.push({ quoi: s.quoi, statut: 'a-prouver', raison: s.raison, comptes: s.comptes || [] });
  // soldes prouvés : solde au 31/12 du jeu des relevés (règle 7, soldeFinAnnee, compta/faits/releves.js : relevé à cheval sur le 31/12
  // compris) ; à défaut, dernier relevé de chaque compte suivi arrêté au plus tard le 31/12 (contrôle daté de ce relevé)
  /** @type {Record<string, { date: string, solde: number }>} */ const soldes = {};
  for (const c of (e.releves && e.releves.comptes) || []) {
    if (!(cfg.comptes || {})[c.compte]) continue;
    // prouvé = entier ET aucun point « à prouver » ouvert sur ce compte dans le jeu des relevés (même règle que chercher_base, table soldes)
    const ouvert = ((e.releves && e.releves.a_prouver) || []).some((/** @type {any} */ x) => x.compte === c.compte);
    if (Number.isInteger(c.solde_31_12) && !ouvert) { soldes[c.compte] = { date: `${an}-12-31`, solde: c.solde_31_12 }; continue; }
    const r = c.releves.filter((x) => x.au <= `${an}-12-31`).sort((a, b) => a.au.localeCompare(b.au)).slice(-1)[0];
    if (r) soldes[c.compte] = { date: r.au, solde: r.nouveau };
  }
  // lot FCI-B3-34-8 : compte de banque sans relevé, mouvements repris du journal de banque du cabinet (statut « repris-cabinet »)
  // lot FCI-78-br-releve-1 : mode « releve » (critère (a′) de l'étape 78, règle fci-banque-sans-releve) : aucune écriture tirée du grand
  // livre du cabinet ; seules passent les lignes prouvées par un relevé lu du compte ou un virement interne reçu sur un compte suivi
  const modeReleve = !!cfg.banque_cabinet && cfg.banque_cabinet.mode === 'releve' && (cfg.banque_cabinet.exercices || []).includes(an);
  const bc = cfg.banque_cabinet && !modeReleve && (cfg.banque_cabinet.exercices || []).includes(an) ? banqueCabinet({ an, cfg, ecrituresGl: e.ecrituresGl || null, gl: e.gl || null }) : null;
  if (bc) od.push(...bc.od);
  const vi = String(cfg.virement_interne);
  const sr = modeReleve ? banqueSansReleve({ an, cfg, ecrituresGl: e.ecrituresGl || null, gl: e.gl || null, releves: e.relevesCabinet || null,
    candidats: libres.filter((l) => String(l.date || '').startsWith(`${an}-`) && contreDe(l) === vi).map((l) => ({ date: String(l.date), m: -l.montant, ref: String(l.id) })) }) : null;
  if (sr) od.push(...sr.od);
  // lot chelsy-don-fait : don du fait lu, après toutes les OD (une autre dette du même montant au compte de tiers le rend ambigu) ; l'auxiliaire
  // du don n'est posé sur la ligne de banque de N qu'avec toutes les conditions de « prouve » (raison du classement inchangée)
  const donFait = donStatut ? donParFait({ an, C: C.don, entite: String(e.entite || ''), dons: /** @type {any} */ (e.dons), fiches: e.fiches, lignes: libres, suivants: e.suivants || [], choix: e.choix, maintenant: e.maintenant, comptes: Object.keys(cfg.comptes || {}),
    autres: [...ouv.filter((o) => o.credit > 0).map((o) => ({ compte: String(o.compte), montant: o.credit })), ...od.flatMap((x) => (x.lignes || []).filter((/** @type {any} */ y) => y.credit > 0).map((/** @type {any} */ y) => ({ compte: String(y.compte), montant: y.credit }))), ...horsJournal, ...attendues],
    contre: contreDe }) : null;
  if (donFait) {
    od.push(...donFait.od); Object.assign(/** @type {any} */ (donStatut), donFait.statut);
    // auxiliaire posé ici seulement (retiré par finirDon si la ligne n'est pas reliée)
    if (donFait.payeEnN) for (const l of libres) if (String(l.id) === donFait.payeEnN.id && !l.aux) { l.aux = C.don.aux; /** @type {any} */ (donFait).auxPose = true; }
  }
  // lot FCI-78-ca3od-2 : OD de CA3 gardées seulement si la TVA du journal construit sans elles égale au centime les cases du jeu TVA
  const ca3 = C.ca3 ? odCa3({ an, C: C.ca3, tva: e.tva || null }) : null;
  const argsJ = { an, cfg, lignes, ouvertures: ouv, od, soldes, attendu: e.classement ? e.classement.compteurs.lignes : 0 };
  const j0 = construireJournal(argsJ), g = ca3 ? garderCa3(j0, ca3, C.ca3) : null;
  const j = g && g.od.length ? construireJournal({ ...argsJ, od: [...od, ...g.od] }) : j0; // pure : même journal + OD gardées
  if (ca3 && g) statuts.push(...ca3.statuts, ...g.statuts);
  if (ac) j.controles.achats = ac.controle; // lot FCI-78-achats-1 : compte rendu du journal des achats (nombres seulement)
  if (releveCc) j.controles.releve_cc = releveCc; // lot chelsy-cc-sci-3 : état du relevé du compte courant chez chaque SCI (lu, absent, refusé et pourquoi)
  if (juge) { j.controles.repris = 0; recompter(j); } // lot reprise-n1-2 : troisième statut, compté à part (journal.js inchangé)
  // lot chelsy-c1 (79 b′) : Σ7 − Σ6 du FEC de N-1 hors écriture de détermination = 12x lu ; lecture seule, jamais bloquant (controles.ok inchangé)
  const resN1 = ouv.find((o) => o.resultat_n1 && o.statut === 'a-prouver');
  // lot FCI-34-portefeuille-1 : compte titres à clôture réglée gardé dans cette liste (même contrôle qu'avec l'ancien réglage lignes_a_prouver)
  const Tcl = C.inventaire && C.inventaire.titres && C.inventaire.titres.cloture ? C.inventaire.titres : null;
  j.controles.resultat_n1 = controleResultatN1(e.fec || [], { aProuver: [...Object.keys(cfg.comptes_a_prouver || {}), ...Object.keys(cfg.lignes_a_prouver || {}), ...(Tcl && !Object.hasOwn(cfg.lignes_a_prouver || {}, String(Tcl.compte)) ? [String(Tcl.compte)] : [])], reprise, douteux: resN1 ? [`résultat de N-1 : ${resN1.raison}`] : [] });
  if (bc) controlerBanqueCabinet(j, bc, cfg, statuts, e.fec.length > 0, ouv, e.captureBanque || null);
  if (sr) statutsSansReleve(j, sr, cfg, statuts, an); // lot FCI-78-br-releve-1 : jamais controlerBanqueCabinet en mode relevé (aucune cause globale de plus)
  // lot FCI-B3-78a-2c : solde du journal à CHAQUE arrêté de relevé (option « arretes » ; journal.js inchangé)
  if (cfg.arretes === true) arretesDuJournal(j, e.releves, cfg, an, statuts);
  // lot FCI-B3-78a-3c : compte rendu des ventes (nombres seulement), écritures VE comptées dans le journal construit
  if (compteVentes) j.controles.ventes = compteVentes.lu ? { ...compteVentes, ecrites: j.ecritures.filter((/** @type {any} */ x) => String(x.source || '').startsWith('vente-')).length } : { lu: false };
  // lot FCI-B3-78a-1a : jambes « à prouver » par config, au niveau de chaque ligne d'écriture (extourne et à-nouveaux compris)
  const banques = new Set(Object.values(cfg.comptes || {}).map(String));
  // (raison qui cite le FEC : sans objet quand l'ouverture est lue, ses lignes portent déjà leur propre raison)
  if (!lue && cfg.ouverture && cfg.ouverture.a_prouver) marquerAProuver(j, (x, y) => x.origine === 'ouverture' && !banques.has(String(y.compte)), cfg.ouverture.a_prouver);
  // lot FCI-B3-78a-2a-1 : extourne des courus d'ouverture = montant d'un à-nouveau « à prouver » : ses deux jambes « à prouver »
  if (!lue && cfg.ouverture && cfg.ouverture.a_prouver) marquerAProuver(j, (x) => String(x.source).startsWith('extourne-'), `extourne : ${cfg.ouverture.a_prouver}`);
  for (const [c, raison] of Object.entries(cfg.lignes_a_prouver || {})) marquerAProuver(j, (x, y) => String(y.compte) === c, /** @type {string} */ (raison));
  // lot FCI-34-portefeuille-1 : clôture des titres (réglage od.inventaire.titres.cloture) : position de clôture prouvée par le relevé de
  // portefeuille rangé ; sinon les jambes du compte titres passent « à prouver » avec la raison précise ; aucun montant ni écriture changé
  if (Tcl) {
    // avis de règle du 28/12/2026 : règle du journal des choix (garde L123-12, G1) et ouverture lue (ouverture rangée ou FEC de N-1, F1)
    const regle = /** @type {any[]} */ (e.choix || CHOIX_CONFIG).find((c) => c && c.id === Tcl.cloture.regle) || null;
    const r = clotureTitres({ an, T: Tcl, pva: pvaCloture, j, d: e.clotureTitres, regle, ouverture: !!lue || (e.fec || []).length > 0, ...(e.resoudre ? { resoudre: e.resoudre } : {}) });
    statuts.push({ quoi: 'clôture des titres', statut: r.ok ? 'prouve' : 'a-prouver', raison: r.ok ? null : r.raison, comptes: [String(Tcl.compte)], controles: r.controles, ...(r.limite ? { limite: r.limite } : {}) });
    if (!r.ok) marquerAProuver(j, (x, y) => String(y.compte) === String(Tcl.compte), `titres : ${r.raison}`);
  }
  // lot reprise-n1-2 : solde de départ repris d'un compte déclaré « à prouver » par un réglage : à prouver aussi, hors du compte des reprises
  if (juge) for (const [c, raison] of Object.entries(cfg.comptes_a_prouver || {})) if (j.ecritures.some((/** @type {any} */ x) => x.lignes.some((/** @type {any} */ y) => y.compte === c && y.statut === REPRIS))) marquerAProuver(j, (_x, y) => y.compte === c && y.statut === REPRIS, String(raison));
  // lot reprise-n1-2 : à-nouveau repris puis déclaré douteux par un réglage : les deux jambes de son extourne le suivent
  if (juge) for (const y of j.ecritures.filter((/** @type {any} */ x) => x.origine === 'ouverture').flatMap((/** @type {any} */ x) => x.lignes)) if (y.statut === 'a-prouver' && (C.extourne || []).includes(y.compte)) marquerAProuver(j, (x) => x.source === `extourne-${y.compte}`, `extourne : ${y.raison}`);
  // lot chelsy-regl (option reglements) : paiement d'une dette déjà prouvée, après les marquages de config (à-nouveaux à prouver exclus)
  if (cfg.reglements) relierReglements(j, cfg.reglements, raisonsClassement, lue ? (compte, aux, m) => reglementAmbigu(ouv, horsJournal, compte, aux, m, attendues) : undefined);
  // lot entite-achat-paye-1 : AC « prouve » seulement si son paiement est relié en banque ; sans condition, juste après relierReglements
  achatsPayes(j, statuts, ((cfg.od || {}).fnp || {}).fournisseur || (cfg.achats ? cfg.achats.fournisseur : null)); // lot FCI-78-achats-2 : compte fournisseur du réglage « achats » quand od.fnp n'en donne pas
  if (donFait) finirDon(j, /** @type {any} */ (donStatut), donFait);
  else if (donEntree && donEntree.ecriture) { const x = j.ecritures.find((/** @type {any} */ y) => y.source === donEntree.ecriture.source); if (x) donEntree.ecriture.num = x.num; }
  // lot FCI-71f : n° de facture sur les encaissements reliés qui la soldent, après tous les marquages (journal.js inchangé)
  if (cfg.ventes) lettrerVentes(j, String(cfg.ventes.client), lettrables, lettrables.enc || []);
  // mode « a-comparer » : virement interne non soldé au 31/12 = toutes ses jambes « à prouver », aucune cause déduite
  if (cfg.comparaison === 'a-comparer' && j.controles.virement_interne_solde !== 0) marquerAProuver(j, (x, y) => String(y.compte) === String(cfg.virement_interne), 'virement interne non soldé au 31/12');
  // lot FCI-34-attente-cg-1 : pièce nommée de chaque ligne restée au compte d'attente, après tous les marquages (G3 : raison relue en dernier)
  poserPiecesAttente(j, lignes, cfg, an, { origines: raisonsAvantAttente, faits: e.faitsAttente || null, regles: e.reglesClassement || reglesDe(String(e.entite || '')) }); // lot FCI-34-471-causes-1 : règles de classement de l'entité (texte générique)
  if (ca3) j.controles.tva_ca3 = controleCa3(j, ca3, g, C.ca3, relierPaiementsCa3(j, ca3.liens, C.ca3)); // lot FCI-78-ca3od-2 : paiements reliés (raison seulement), contrôle (d′)
  // comptes « à prouver » par décision de config (ex. classement d'un compte selon une convention non rangée)
  for (const [c, raison] of Object.entries(cfg.comptes_a_prouver || {})) if (j.balance[c]) { j.balance[c].statut = 'a-prouver'; j.balance[c].raison = raison; }
  // un statut « à prouver » rend ses comptes « à prouver » (même à solde nul ou absents du journal : comparaison)
  const aProuver = new Set(statuts.filter((s) => s.statut === 'a-prouver').flatMap((s) => s.comptes || []));
  // un compte « à prouver » de l'appli l'est aussi sous son numéro du grand livre (table de correspondance de config)
  for (const c of [...aProuver]) if ((cfg.correspondance || {})[c]) aProuver.add(cfg.correspondance[c]);
  // lot FCI-B3-78a-2b-1 : correspondance inverse : un compte du grand livre « à prouver » marque CHAQUE compte de l'appli qui y correspond
  for (const [app, gl] of Object.entries(cfg.correspondance || {})) if (aProuver.has(String(gl))) aProuver.add(app);
  for (const c of aProuver) if (j.balance[c]) j.balance[c].statut = 'a-prouver';
  // lot FCI-164-controle-1 : restant dû des emprunts (balance finale, tableau lu par annuelsControles) ; lecture seule, absent sans compte 16 ni réglage
  const emprunts = controleEmprunts({ an, balance: j.balance, ecritures: j.ecritures, reglage: cfg.emprunts, emprunts: e.emprunts });
  if (emprunts) j.controles.emprunts = emprunts;
  return { journal: j, statuts, comparaison: comparer(j, e.gl, cfg, aProuver, { an, ...(sr ? { aPart: sr.a_part } : {}), ecrituresGl: e.ecrituresGl || null, fecRange: e.fec.length > 0 && fecSur, anAppli: new Set(ouv.map((o) => String(o.compte))), ...(pertesLues.length ? { pertesLues } : {}), notaire: statuts.find((s) => s.quoi === 'frais du notaire' && s.statut === 'prouve') || null }) }; // lot FCI-B3-33-1d-2 ; notaire : lot chelsy-notaire-v5
}

/** solde d'à-nouveau par compte (débit − crédit, centimes) @param {any[]} ouv @returns {Record<string, number>} */
function soldesParCompte(ouv) {
  /** @type {Record<string, number>} */ const solde = {};
  for (const o of ouv) solde[o.compte] = (solde[o.compte] || 0) + o.debit - o.credit;
  return solde;
}

/**
 * Lot reprise-n1-2 : pose sur chaque ligne d'à-nouveau le statut de jugerRepriseN1. Compte 512 hors des comptes suivis par relevé : « à prouver ».
 * Ligne de la clôture absente du journal ou case 2033-A différente : un point du journal sans compte cité, qui bloque.
 * @param {any} e entrée de journalEntite @param {any[]} ouv lignes modifiées sur place @param {any[]} statuts
 */
function reprendreN1(e, ouv, statuts) {
  const { an, cfg } = e, aff = (cfg.od || {}).affectation, x = e.repriseN1, banques = Object.values(cfg.comptes || {}).map(String);
  const r = jugerRepriseN1({ an, lignes: ouv, fec: e.fec, libelles: x.libelles, reprise: cfg.reprise || {}, banques, liasse: x.liasse, plaquette: x.plaquette, regles: REGLES_LIASSE, resultat: RESULTAT_ENTITE,
    affectation: aff ? affectationN1({ an, cfg: aff, jur: e.jur || null, ouverture: soldesParCompte(ouv) }).statut : null, contredits: (cfg.ouverture || {}).contredits });
  ouv.forEach((o, i) => {
    const s = r.lignes[i];
    if (s.statut === 'non-jugee') return;
    if (/^512/.test(String(o.compte))) { o.statut = 'a-prouver'; o.raison = 'banque sans relevé suivi'; return; }
    o.statut = s.statut; o.raison = s.statut === REPRIS ? RAISON_REPRIS : s.raison;
  });
  const dit = [...(r.manques.length ? [`compte(s) de la clôture sans à-nouveau : ${r.manques.join(', ')}`] : []), ...(r.ecarts.length ? [`case(s) 2033-A différente(s) au bilan approuvé : ${r.ecarts.join(', ')}`] : [])];
  if (dit.length) statuts.push({ quoi: 'à-nouveaux', statut: 'a-prouver', raison: dit.join(' ; ') });
}

/**
 * Lot FCI-B3-34-8 (cas /mnt/project-files/refaire-zero/fci/cas-B3-34-8.md v4, relu « pro » sous conditions) : compte de banque de config
 * (banque_cabinet.compte) dont aucun relevé de l'exercice n'est lu après une date : ses mouvements sont repris, jour par jour, des lignes
 * du journal de banque du cabinet (banque_cabinet.journal) lues au grand livre (faits « ecriture » du texte en vigueur). Statut des
 * jambes « repris-cabinet » : hors PROUVES, donc jamais prouvé ; la validation du cabinet n'est pas une preuve. Un jour repris doit
 * être équilibré, toucher le compte de banque, et chaque jambe doit être un numéro de compte ou un auxiliaire de la table d'alias
 * CLIENT (codes de ventes.produits, compte ventes.client) ; chaque compte du jour doit être « égal » au jeu du grand livre (Σ des
 * écritures lues = total imprimé : ni écriture refusée ni doublon de document) ; sinon le jour n'est pas repris et la raison est
 * écrite. Option bornée aux exercices de banque_cabinet.exercices (appelant). Fonction pure.
 * @param {{ an: number, cfg: any, ecrituresGl: { compte: string, journal: string | null, date: string | null, debit: number, credit: number }[] | null, gl?: any }} o
 */
export function banqueCabinet({ an, cfg, ecrituresGl, gl = null }) {
  const B = cfg.banque_cabinet;
  // lot FCI-78-br-releve-1 : jours et gardes lus par joursCabinet (seul calcul, partagé avec le mode relevé) ; sortie inchangée
  const J = joursCabinet({ an, cfg, ecrituresGl, gl });
  if (!J.lu) return { od: [], refus: J.refus, jours: 0 };
  const od = J.jours.map(({ date, xs, lignes }) => ({ journal: B.journal, date, piece: `${B.journal}-${date}`, lib: 'Mouvements de banque repris du grand livre du cabinet', source: `banque-cabinet-${date}`, statut: 'repris-cabinet',
    pieceManque: { cas: 'releve-non-relie', papier: `relevé du compte de banque du journal ${B.journal} couvrant le ${date} : ligne non reliée à un relevé lu (compte non suivi)` },
    lignes: xs.map((/** @type {any} */ x, /** @type {number} */ i) => ({ ...lignes[i], debit: x.debit, credit: x.credit, statut: 'repris-cabinet', raison: B.mention })) }));
  return { od, refus: J.refus, jours: J.total };
}

/**
 * Lot FCI-B3-34-8 : contrôles de la reprise (conditions du relecteur), écrits dans UN statut sans compte : il reste une cause globale de
 * la liasse (toutes les cases calculées « à prouver », bilan jamais juste). Contrôles : virement interne soldé au centime ; chaque jambe
 * reprise au virement interne égale à une ligne de banque lue (sens inverse) au plus banque_cabinet.delai_jours après ; ouverture lue
 * (FEC de l'exercice précédent rangé) ; compte de banque soldé au 31/12 ; solde lu en cours d'exercice.
 * Lot FCI-34-attente-cg-1 : raison inchangée ; les mêmes contrôles, calculés une seule fois ici, sont aussi rangés en champ structuré
 * « controles » ({ texte, ok } : ok vrai, faux, ou null = non vérifié) lu par la liasse ; « recherche_notee » = preuve de la recherche de la
 * pièce qui lève la cause (banque_cabinet.recherche, forme contrôlée par rechercheNotee). Solde en cours d'exercice (avis M1) : vrai
 * seulement par un FAIT rangé en base (capture : { date, solde en centimes débit − crédit du compte de banque, cle « fait:… » }, donné par
 * l'appelant, jamais un réglage) égal au solde du journal à cette date ; capture différente ou illisible = faux ; aucune capture = null.
 * Aucun jour repris : raison sans la mention (rien n'est « calculé avec des mouvements repris »), contrôles non écrits.
 * @param {any} j @param {{ od: any[], refus: string[] }} bc @param {any} cfg @param {any[]} statuts @param {boolean} fecRange @param {any[]} [ouv]
 * @param {{ date?: unknown, solde?: unknown, cle?: unknown } | null} [capture]
 */
export function controlerBanqueCabinet(j, bc, cfg, statuts, fecRange, ouv = [], capture = null) {
  const B = cfg.banque_cabinet, vi = String(cfg.virement_interne), delai = Number.isInteger(B.delai_jours) ? B.delai_jours : 5;
  const repris = j.ecritures.filter((/** @type {any} */ x) => String(x.source).startsWith('banque-cabinet-'));
  const banque = j.ecritures.filter((/** @type {any} */ x) => x.origine === 'banque');
  const jambesVi = repris.flatMap((/** @type {any} */ x) => x.lignes.filter((/** @type {any} */ y) => String(y.compte) === vi).map((/** @type {any} */ y) => ({ date: x.date, m: y.debit - y.credit })));
  if (!repris.length) { statuts.push({ quoi: 'banque reprise du cabinet', statut: 'a-prouver', raison: `aucun mouvement repris du grand livre du cabinet (${bc.refus.join(', ') || 'aucune ligne du journal de banque du cabinet'}) : compte de banque sans relevé, mouvements inconnus`, leve: texteLeve(B) }); return; }
  // lot FCI-78-br-releve-1 (avis M2) : réception lue par la seule fonction ligneRecue (une ligne de banque reçue ne valide qu'une jambe)
  const candidats = banque.flatMap((/** @type {any} */ x) => x.lignes.filter((/** @type {any} */ y) => String(y.compte) === vi).slice(0, 1).map((/** @type {any} */ y) => ({ date: x.date, m: y.debit - y.credit, ref: x })));
  const recue = ligneRecue(jambesVi, candidats, delai).every(Boolean);
  const anBanque = ouv.filter((/** @type {any} */ o) => String(o.compte) === String(B.compte));
  const soldeBanque = j.balance[String(B.compte)] ? j.balance[String(B.compte)].solde : 0;
  const recueOk = !!(jambesVi.length && recue), soldeOk = soldeBanque === 0;
  /** @type {{ texte: string, ok: boolean | null }[]} */ const ctl = [
    { texte: `jours repris ${repris.length}${bc.refus.length ? `, non repris : ${bc.refus.join(', ')}` : ''}`, ok: !bc.refus.length },
    { texte: `virement interne ${j.controles.virement_interne_solde === 0 ? 'soldé' : 'non soldé'}`, ok: j.controles.virement_interne_solde === 0 },
    { texte: `réception sur le compte suivi ${recueOk ? 'égale' : 'non vérifiée'}`, ok: recueOk },
    { texte: `ouverture ${!fecRange ? 'non lue' : anBanque.length ? 'lue (à-nouveau du compte de banque au FEC de l\'exercice précédent)' : 'lue (aucun à-nouveau du compte de banque au FEC de l\'exercice précédent)'}`, ok: !!fecRange },
    { texte: `compte de banque ${soldeOk ? 'soldé au 31/12' : 'non soldé au 31/12'}`, ok: soldeOk },
    soldeCapture(j, String(B.compte), capture)
  ];
  statuts.push({ quoi: 'banque reprise du cabinet', statut: 'a-prouver', raison: `${B.mention} Contrôles : ${ctl.map((c) => c.texte).join(' ; ')}`, leve: texteLeve(B), controles: ctl, recherche_notee: rechercheNotee(B.recherche), recherche: texteRecherche(B.recherche) });
}

/** lot FCI-34-attente-cg-1 : date AAAA-MM-JJ du calendrier ; un mois ou un jour hors calendrier rend faux, jamais une erreur @param {unknown} d */
const dateReelle = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T12:00:00Z`)) && vraieDate(d);
/** lot FCI-34-attente-cg-1 : texte du contrôle du solde lu en cours d'exercice quand aucune capture n'est rangée en base (contexte lié C-BANQUE-REPRISE) */
export const SOLDE_NON_VERIFIE = 'solde lu en cours d\'exercice non vérifié (capture non rangée en base)';
/**
 * Lot FCI-34-attente-cg-1 (avis M1) : contrôle du solde lu en cours d'exercice : fait rangé (clé « fait:… »), date réelle, solde entier, comparé
 * au solde du journal du compte de banque à cette date (écritures datées jusqu'à elle comprise). @param {any} j @param {string} compte @param {any} capture
 * @returns {{ texte: string, ok: boolean | null }}
 */
function soldeCapture(j, compte, capture) {
  if (capture === null || capture === undefined) return { texte: SOLDE_NON_VERIFIE, ok: null };
  if (typeof capture !== 'object' || !dateReelle(capture.date) || !Number.isInteger(capture.solde) || !(typeof capture.cle === 'string' && /^fait:\S+$/.test(capture.cle))) return { texte: 'solde lu en cours d\'exercice : capture rangée illisible (date, solde ou clé de fait)', ok: false };
  const sj = soldeAuJour(j, compte, capture.date); // lot FCI-78-br-releve-1 : même calcul que les soldes imprimés des relevés du mode relevé
  return sj === capture.solde ? { texte: `solde lu en cours d'exercice égal au journal au ${capture.date}`, ok: true } : { texte: `solde lu en cours d'exercice différent du journal au ${capture.date}`, ok: false };
}

/**
 * Lot FCI-34-attente-cg-1 (avis M5, G1) : preuve de la recherche d'une pièce nommée, contrôlée par sa FORME seulement (la vérité du lieu est
 * vue par le relecteur et par le contrôle en ligne, jamais par le code) : { date AAAA-MM-JJ réelle, ou « fichier » (ref sous
 * /mnt/project-files/) ou « base » (ref « jeu:… »), resultat « non trouvé », candidats_non_lus 0 }. Autre forme, candidats non lus : false.
 * @param {unknown} r @returns {boolean}
 */
export function rechercheNotee(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return false;
  const x = /** @type {any} */ (r);
  if (!dateReelle(x.date) || x.resultat !== 'non trouvé' || x.candidats_non_lus !== 0 || typeof x.ref !== 'string' || /[;{}]/.test(x.ref)) return false;
  // lot FCI-34-attente-cg-2 (d) : couverture écrite : « complète » sans limite, ou « partielle » avec ses limites (sources non vues)
  const lim = (/** @type {any} */ t) => typeof t === 'string' && !!t.trim() && !/[;{}]/.test(t);
  if (!(x.couverture === 'complète' ? x.limites === undefined || (Array.isArray(x.limites) && !x.limites.length)
    : x.couverture === 'partielle' ? Array.isArray(x.limites) && x.limites.length > 0 && x.limites.every(lim) : false)) return false;
  return x.ou === 'fichier' ? /^\/mnt\/project-files\/\S+$/.test(x.ref) : x.ou === 'base' ? /^jeu:\S+$/.test(x.ref) : false;
}

/**
 * Lot FCI-34-attente-cg-2 (d) : texte de la recherche notée, jamais « non trouvé » seul quand la couverture est partielle (ses limites sont
 * nommées comme premier endroit où chercher, avis Q4) ; recherche non notée : null. @param {unknown} r @returns {string | null}
 */
export function texteRecherche(r) {
  if (!rechercheNotee(r)) return null;
  const x = /** @type {any} */ (r);
  return `recherche du ${x.date} (${x.ou} ${x.ref}) : ${x.resultat}, ${x.couverture === 'partielle' ? `recherche partielle, à voir d'abord : ${x.limites.map((/** @type {string} */ t) => t.trim()).join(', ')}` : 'recherche complète'}`;
}

/** lot FCI-34-attente-cg-1 : seule raison d'une jambe au compte d'attente qui n'est pas une autre cause : aucun nom de tiers lu (G3) */
export const RAISON_SANS_TIERS = 'aucun nom de tiers connu dans le libellé (config compte_libelle)';
/** entrée lisible de leve_attente : { exercice, regle, cas, papier[, mots][, recherche] } @param {any} x */
const entreeAttente = (x) => !!x && typeof x === 'object' && !Array.isArray(x) && Number.isInteger(x.exercice) && typeof x.regle === 'string' && !!x.regle.trim()
  && typeof x.cas === 'string' && /^[a-z0-9-]+$/.test(x.cas) && typeof x.papier === 'string' && !!x.papier.trim() && !/[;{}]/.test(x.papier)
  && (x.mots === undefined || (Array.isArray(x.mots) && x.mots.every((/** @type {any} */ m) => typeof m === 'string' && m.trim())))
  // lot FCI-34-attente-cg-2 : raisons admises (a2, textes exacts) et pièce trouvée hors base (c, { quoi, ou }) : lisibles ou entrée refusée
  && (x.raisons_admises === undefined || (Array.isArray(x.raisons_admises) && x.raisons_admises.every((/** @type {any} */ m) => typeof m === 'string' && m.trim())))
  && (x.trouve === undefined || (!!x.trouve && typeof x.trouve === 'object' && [x.trouve.quoi, x.trouve.ou].every((t) => typeof t === 'string' && t.trim() && !/[;{}]/.test(t))));
/**
 * Lot FCI-34-attente-cg-2 (c) : papier et recherche d'une entrée ; pièce trouvée hors base (entrée.trouve) dite « lu » seulement si elle est un
 * FAIT rangé en base (clé « fait:… » donnée par l'appelant pour le cas de l'entrée, jamais un réglage), sinon « trouvé (<où>), à ranger en
 * base » et toujours demandée avec le papier. @param {any} e @param {any} faits @returns {{ papier: string, recherche: string }}
 */
function pieceTrouvee(e, faits) {
  const r = /** @type {string} */ (texteRecherche(e.recherche));
  if (!e.trouve) return { papier: e.papier, recherche: r };
  const k = faits && typeof faits === 'object' ? faits[e.cas] : null, lu = typeof k === 'string' && /^fait:\S+$/.test(k);
  const q = e.trouve.quoi.trim();
  return lu ? { papier: `${e.papier} (${q} lu : ${k})`, recherche: `${r}, ${q} lu : ${k}` }
    : { papier: `${e.papier}, et ${q} trouvé (${e.trouve.ou.trim()}), à ranger en base`, recherche: `${r}, ${q} trouvé (${e.trouve.ou.trim()}), à ranger en base` };
}
/** lot FCI-34-attente-cg-2 (a2) : texte comparé après trim et espaces réduits @param {unknown} t */
const texteNet = (t) => String(t ?? '').trim().replace(/\s+/g, ' ');
/**
 * Lot FCI-34-attente-cg-2 (a2) : raison d'origine « sans autre cause » : vide, texte exact « à prouver », ou texte EXACT d'une raison admise de
 * l'entrée qui attrape la ligne (jamais un motif ni un début de texte) ; une raison admise qui contient un chiffre (n°, montant, date) est
 * ignorée (dépôt public : elle ne s'écrit pas en config, la ligne reste bloquante). @param {string | null} r @param {any} e
 */
/** lot FCI-34-471-causes-1 (avis M3) : familles dont le texte générique peut être admis par une entrée de leve_attente (liste fermée) */
export const FAMILLES_TEXTE_GENERIQUE = [4, 10];
const MOIS_LETTRES = '(?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre)';
/**
 * Lot FCI-34-471-causes-1 (avis M5) : plus récente date (AAAA-MM-JJ) d'un texte de recherche de famille. Toute suite de chiffres en forme de
 * date doit être au gabarit JJ/MM/AAAA et réelle (une plage d'années « AAAA-AAAA » n'est pas une date) ; date sans année, ISO, autre
 * séparateur, mois en lettres collé à un nombre, ou aucune date : null (illisible, rien d'admis). @param {unknown} t @returns {string | null}
 */
export function derniereDateRecherche(t) {
  if (typeof t !== 'string' || new RegExp(`\\d\\s*(?:er\\s+)?${MOIS_LETTRES}|${MOIS_LETTRES}\\s+\\d`, 'i').test(t)) return null;
  let max = null;
  for (const k of t.match(/\d+(?:[/.\-]\d+)*/g) || []) {
    if (!/[/.\-]/.test(k) || /^\d{4}-\d{4}$/.test(k)) continue;
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(k);
    const iso = m ? `${m[3]}-${m[2]}-${m[1]}` : null;
    if (!iso || !dateReelle(iso)) return null;
    if (!max || iso > max) max = iso;
  }
  return max;
}
/**
 * Lot FCI-34-471-causes-1 (C2, avis M2, M3, M5) : raison d'origine admise parce qu'elle est EXACTEMENT le texte générique de sa famille
 * (banque-entite.js › raisonGenerique, avec les règles de classement de l'entité), seulement si : famille 4 ou 10 ; entrée de l'exercice
 * qui porte raison_famille_admise = { autres_preuves (texte sans « ; { } » ni chiffre), recherche notée (rechercheNotee) } ; famille avec
 * recherche de config (4) : recherche de l'entrée notée et strictement plus récente que la plus récente date, lisible, de la recherche de
 * famille. Tout autre cas : false (la raison d'origine reste un segment bloquant).
 * @param {string | null} o @param {any} e @param {number} f @param {any} regles @param {number} an @returns {boolean}
 */
export function raisonFamilleAdmise(o, e, f, regles, an) {
  const d = e && e.raison_famille_admise;
  if (!e || e.exercice !== an || !FAMILLES_TEXTE_GENERIQUE.includes(f) || !d || typeof d !== 'object' || Array.isArray(d)) return false;
  if (typeof d.autres_preuves !== 'string' || !d.autres_preuves.trim() || /[\d;{}]/.test(d.autres_preuves) || !rechercheNotee(d.recherche)) return false;
  if (texteNet(o) !== texteNet(raisonGenerique(f, regles, an))) return false;
  if (!AVEC_RECHERCHE.includes(f)) return true;
  const t = regles && regles.recherches && regles.recherches[String(an)] ? regles.recherches[String(an)][String(f)] : null;
  const m = derniereDateRecherche(t);
  return !!m && rechercheNotee(e.recherche) && String(e.recherche.date) > m;
}
const raisonAdmise = (r, e) => { const t = texteNet(r); return t === '' || t === 'à prouver' || (!!e && (e.raisons_admises || []).some((/** @type {string} */ a) => !/\d/.test(a) && texteNet(a) === t)); };
/**
 * Lot FCI-34-attente-cg-1 (fiche (b), avis G2, G3, M2) : pièce nommée de chaque ligne de banque restée au compte d'attente, lue dans la liste
 * fermée cfg.leve_attente[<compte d'attente>] (entrées de l'exercice ; règle de classement de la ligne, mots entiers du libellé s'il y en a).
 * Pose pieceManque { cas, papier, compte (= compte d'attente visé : seule jambe à qui la pièce vaut, liasse-etape38.js compte()) } sur l'ÉCRITURE
 * de la ligne seulement si : toutes les autres jambes de l'écriture prouvées ou reliées (relecture 1, G1), une seule jambe au compte d'attente, statut « a-prouver », raison
 * égale à RAISON_SANS_TIERS (aucune autre cause, G3), aucune pièce manquante déjà posée (jamais d'écrasement), une seule entrée attrape la
 * ligne et cette entrée n'attrape qu'une ligne de l'exercice (M2), recherche notée (G1, M5). Recherche non notée : raison « pièce qui la lève
 * : <papier> (recherche non notée) » ajoutée, aucune pièce. Réglage absent ou texte unique : rien. Modifie j.
 * @param {any} j @param {any[]} lignes @param {any} cfg @param {number} an
 */
export function poserPiecesAttente(j, lignes, cfg, an, { origines = /** @type {Map<string, string | null> | null} */ (null), faits = /** @type {any} */ (null), regles = /** @type {any} */ (null) } = {}) {
  /** @type {Map<any, string>} */ const parFamille = new Map(); // lot FCI-34-471-causes-1 (FAIBLE F4) : raison d'origine admise par le texte générique, gardée en texte
  const att = String(cfg.attente), E = cfg.leve_attente ? cfg.leve_attente[att] : null;
  if (!Array.isArray(E)) return;
  const entrees = E.filter(entreeAttente).filter((x) => x.exercice === an);
  const parId = new Map(lignes.map((l) => [String(l.id), l]));
  const majuscules = (/** @type {any} */ t) => String(t || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
  const attrape = (/** @type {any} */ x, /** @type {any} */ l) => !!l && l.regle === x.regle && (x.mots || []).every((/** @type {string} */ m) => new RegExp(`(^|[^\\p{L}\\p{N}])${majuscules(m).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'u').test(majuscules(l.libelle)));
  const cands = j.ecritures.filter((/** @type {any} */ x) => x.origine === 'banque' && x.lignes.some((/** @type {any} */ y) => String(y.compte) === att)).map((/** @type {any} */ x) => ({ x, l: parId.get(String(x.source)) }));
  for (const { x, l } of cands) {
    const ys = x.lignes.filter((/** @type {any} */ y) => String(y.compte) === att);
    const es = entrees.filter((e) => attrape(e, l));
    // lot FCI-34-attente-cg-2 (a1 à a3) : ligne attrapée par une entrée dont la raison d'origine (écrasée par « aucun tiers », « plusieurs
    // tiers » ou « nature du contrat non lue ») n'est pas admise : cette raison redevient le premier segment de sa jambe (autre cause, jugée,
    // aucune pièce) ; toute autre ligne garde sa raison octet pour octet
    const id = l ? String(l.id) : null;
    if (es.length && id !== null && origines && origines.has(id)) {
      const o = origines.get(id) ?? null;
      const e1 = es.length === 1 ? es[0] : null;
      if (raisonAdmise(o, e1)) { /* admise comme avant */ } else if (raisonFamilleAdmise(o, e1, Number(l && l.famille), regles, an)) parFamille.set(x, texteNet(o));
      else { for (const y of ys) y.raison = y.raison ? `${texteNet(o)} ; ${y.raison}` : texteNet(o); recompter(j); }
    }
    if (ys.length !== 1 || es.length !== 1 || cands.filter((c) => attrape(es[0], c.l)).length !== 1) continue;
    const y = ys[0], e = es[0];
    if (y.statut !== 'a-prouver' || y.raison !== RAISON_SANS_TIERS || x.pieceManque) continue;
    // relecture 1 (G1) : pièce posée seulement si toutes les autres jambes de l'écriture sont prouvées ou reliées (aucune autre cause avalée)
    const soeursProuvees = x.lignes.every((/** @type {any} */ z) => z === y || z.statut === 'prouve' || z.statut === 'reliee');
    if (rechercheNotee(e.recherche)) { if (soeursProuvees) x.pieceManque = { cas: e.cas, ...pieceTrouvee(e, faits), compte: att, ...(parFamille.has(x) ? { raison_origine: parFamille.get(x) } : {}) }; }
    else marquerAProuver(j, (xx, yy) => xx === x && yy === y, `pièce qui la lève : ${e.papier} (recherche non notée)`);
  }
}

/**
 * Lot FCI-34-causes-1 : pièce qui lève la cause « banque reprise du cabinet », lue en config (banque_cabinet.leve, « {banque} » remplacé par
 * banque_cabinet.banque) ; jamais en dur. Texte absent, vide, nom de banque absent ou accolade restante : null (la liasse dit « non nommée
 * en config », la cause reste globale). @param {any} B @returns {string | null}
 */
export function texteLeve(B) {
  if (!B || typeof B.leve !== 'string' || !B.leve.trim() || typeof B.banque !== 'string' || !B.banque.trim()) return null;
  const t = B.leve.replaceAll('{banque}', B.banque.trim()).trim();
  return /[{};]/.test(t) ? null : t;
}

/**
 * Lot FCI-71h : comptes créés par la config du notaire (od.notaire : compte_associe, natures[].compte, correction ; jamais le compte du
 * notaire lui-même ni compte_cabinet, numéro du cabinet). Seul endroit qui connaît cette structure. Config absente ou mal formée : [].
 * @param {any} cfg @returns {string[]}
 */
export function comptesCreesNotaire(cfg) {
  const N = cfg && typeof cfg === 'object' && cfg.od && typeof cfg.od === 'object' ? cfg.od.notaire : null;
  if (!N || typeof N !== 'object' || Array.isArray(N)) return [];
  const natures = Array.isArray(N.natures) ? N.natures.map((/** @type {any} */ x) => (x && typeof x === 'object' ? x.compte : null)) : [];
  return [...new Set([N.compte_associe, ...natures, N.correction].filter((c) => typeof c === 'string' && /^\d{3,}$/.test(c)))];
}

/**
 * Notaire : un débit de banque de la règle = la somme des crédits « Reçu de » (motif recu) d'une même date du relevé, de la date du
 * débit à delai_jours après ; un crédit de banque = un débit « restitution » de même montant du relevé, de delai_jours avant à la date
 * du crédit. Ligne reliée : statut « reliee », preuve = clés des faits. Somme gardée par le notaire (versements reliés − restitutions
 * reliées) : nulle = 467 soldé (prouvé) ; sinon frais du notaire par nature et par exercice (fraisNotaire, lot chelsy-notaire-v5).
 * Toutes les lignes doivent être reliées. Modifie lignes (statut, preuve), od et statuts.
 * @param {any} N @param {any[]} lignes @param {any} not @param {number} an @param {any[]} od @param {any[]} statuts @param {any[] | null} fecN1
 * @param {{ jur: any, lu: any, suivis: any[] }} [bt] lot chelsy-notaire-tiers-2 : jeu jur, lignes de la banque du tiers lues, comptes suivis
 */
function notaire(N, lignes, not, an, od, statuts, fecN1, bt) {
  const comptes = [N.compte, ...(Array.isArray(N.natures) ? N.natures.map((/** @type {any} */ x) => x && x.compte) : []), N.correction, N.compte_cabinet].filter(Boolean).map(String);
  const nl = lignes.filter((l) => l.regle === N.regle);
  const rel = not && Array.isArray(not.releves) ? not.releves : [];
  if (not && not.a_prouver && not.a_prouver.length) statuts.push({ quoi: 'relevé du notaire', statut: 'a-prouver', raison: not.a_prouver.join(' ; '), comptes });
  if (!rel.length) { if (nl.length) statuts.push({ quoi: 'notaire', statut: 'a-prouver', raison: 'relevé de compte du notaire non lu', comptes }); return; }
  const RR = new RegExp(N.recu, 'i'), RS = new RegExp(N.restitution, 'i');
  // lot chelsy-notaire-v5 : une ligne imprimée dans deux relevés qui se recouvrent (même date, libellé, débit, crédit) = une ligne ;
  // deux lignes identiques d'un même relevé restent deux lignes (on garde, pour chaque ligne, le plus grand nombre vu dans un relevé)
  /** @type {Map<string, any[]>} */ const uniques = new Map();
  for (const r of rel) {
    /** @type {Map<string, any[]>} */ const ici = new Map();
    for (const x of r.lignes) { const k = `${x.date}|${x.libelle}|${x.debit}|${x.credit}`; ici.set(k, [...(ici.get(k) || []), x]); }
    for (const [k, l] of ici) if (l.length > (uniques.get(k) || []).length) uniques.set(k, l);
  }
  /** @type {any[]} */ const toutes = [...uniques.values()].flat();
  /** @type {Set<string>} */ const prises = new Set();
  /** @type {any[]} */ const recus = [];
  /** @type {string[]} */ const libres = [];
  for (const l of [...nl].sort((a, b) => a.date.localeCompare(b.date))) {
    /** @type {any[]} */ let xs = [];
    if (l.montant < 0) {
      const ok = (/** @type {any} */ x) => x.credit > 0 && RR.test(x.libelle) && !prises.has(x.fait) && x.date >= l.date && x.date <= plusJours(l.date, N.delai_jours);
      const d = [...new Set(toutes.filter(ok).map((x) => x.date))].sort().find((d) => toutes.filter((x) => ok(x) && x.date === d).reduce((t, x) => t + x.credit, 0) === -l.montant);
      if (d) xs = toutes.filter((x) => ok(x) && x.date === d);
    } else {
      const x = toutes.find((x) => x.debit === l.montant && RS.test(x.libelle) && !prises.has(x.fait) && x.date <= l.date && x.date >= plusJours(l.date, -N.delai_jours));
      if (x) xs = [x];
    }
    if (!xs.length) { libres.push(`${l.date} ${l.id}`); continue; }
    for (const x of xs) prises.add(x.fait);
    if (l.montant < 0) recus.push(...xs);
    l.statut = 'reliee'; l.preuve = xs.map((x) => x.fait).join(' ');
  }
  if (libres.length) { statuts.push({ quoi: 'notaire', statut: 'a-prouver', raison: `ligne(s) de banque sans ligne du relevé du notaire : ${libres.join(', ')}`, comptes }); return; }
  if (!nl.length) return;
  // gardé par le notaire = versements reliés − restitutions reliées (lignes du relevé) ; 0 = 467 soldé, rien à passer
  const garde = recus.reduce((t, x) => t + x.credit, 0) - toutes.filter((x) => prises.has(x.fait) && x.debit).reduce((t, x) => t + x.debit, 0);
  if (!garde) { statuts.push({ quoi: 'notaire', statut: 'prouve', raison: null, comptes }); return; }
  if (not.a_prouver && not.a_prouver.length) { statuts.push({ quoi: 'frais du notaire', statut: 'a-prouver', raison: 'relevé du notaire refusé : le plus récent n\'est pas sûr', comptes }); return; }
  fraisNotaire(N, rel, toutes, recus, prises, fecN1, an, od, statuts, comptes, bt);
}

/**
 * Lot chelsy-notaire-v5 (24/12/2026, règle refaire-zero/chelsy/notaire-v4.md, expert « pro ») : chaque frais imputé au compte de
 * l'entité sur le relevé du notaire est passé à sa nature et à son exercice (date d'imputation du relevé : choix de l'expert pour ce
 * relevé, limite écrite) ; la provision n'est plus une charge en bloc (OD NOTAIRE-PROV retirée).
 *   frais de l'exercice : compte de la nature unique de config (od.notaire.natures, motif du libellé) ; transférés d'un autre dossier
 *     (od.notaire.transfert) : OD à part « notaire-frais-transfert », réintégrée en 330 (intérêt de l'entité non prouvé, BOI-BIC-CHG-10-20-20 § 10) ;
 *   frais imputés avant l'exercice, absents du FEC N-1 : correction d'erreur (od.notaire.correction, PCG 122-6, ligne 300), réintégrée en
 *     330 ; contrepartie : compte courant d'associé (od.notaire.compte_associe, « à prouver ») pour les versements d'un tiers pour le
 *     compte de l'entité (od.notaire.pour_compte), 467 pour le reste ;
 *   dette au 31/12 = solde débiteur imprimé du dernier relevé, contrôlée : frais − versements tiers − somme gardée.
 * Toute condition manquante : « à prouver » avec la raison, aucune OD.
 * @param {any} N @param {any[]} rel @param {any[]} toutes @param {any[]} recus @param {Set<string>} prises @param {any[] | null} fecN1
 * @param {number} an @param {any[]} od @param {any[]} statuts @param {string[]} comptes
 * @param {{ jur: any, lu: any, suivis: any[] }} [bt] lot chelsy-notaire-tiers-2 : jambe du compte courant d'associé prouvée par la banque
 *   du tiers (compta/faits/notaire-tiers.js › preuveTiers, règle chelsy-notaire-tiers-preuve) ; sinon « à prouver » avec la raison
 */
function fraisNotaire(N, rel, toutes, recus, prises, fecN1, an, od, statuts, comptes, bt) {
  const pas = (/** @type {string} */ raison) => { statuts.push({ quoi: 'frais du notaire', statut: 'a-prouver', raison, comptes }); };
  const natures = Array.isArray(N.natures) && N.natures.length && N.natures.every((/** @type {any} */ x) => x && typeof x.motif === 'string' && /^6\d+$/.test(String(x.compte))) ? N.natures : null;
  if (!natures || !N.transfert || !N.pour_compte || !N.compte_associe || !N.correction || !N.libelle_fec) return pas('natures des frais du notaire non réglées');
  if (rel.some((/** @type {any} */ r) => !Number.isInteger(r.solde_debiteur) || !Number.isInteger(r.solde_crediteur))) return pas('solde imprimé d\'un relevé du notaire absent');
  const debut = `${an}-01-01`, fin = `${an}-12-31`, dernier = rel[rel.length - 1];
  if (!String(dernier.date).startsWith(`${an}-`) || toutes.some((/** @type {any} */ x) => x.date > dernier.date)) return pas('relevé du notaire le plus récent hors de l\'exercice');
  const lignes = toutes; // déjà une ligne par ligne imprimée (notaire)
  const RR = new RegExp(N.recu, 'i'), RS = new RegExp(N.restitution, 'i'), RT = new RegExp(N.transfert, 'i'), RC = new RegExp(N.pour_compte, 'i'), RF = new RegExp(N.libelle_fec, 'i');
  const frais = lignes.filter((x) => x.debit > 0 && !RS.test(x.libelle));
  const ant = frais.filter((x) => x.date < debut), cour = frais.filter((x) => x.date >= debut && x.date <= fin);
  const tiers = lignes.filter((x) => x.credit > 0 && !RR.test(x.libelle));
  // seul le FEC de N-1 est lu : un frais ou un versement d'un tiers daté avant le 01/01 de N-1 ne peut pas être dit « absent » de la comptabilité
  if ([...ant, ...tiers].some((x) => x.date < `${an - 1}-01-01`)) return pas('frais ou versement au notaire daté avant l\'exercice précédent : FEC de cet exercice non lu');
  if (tiers.some((x) => !RC.test(x.libelle))) return pas('versement au notaire d\'un tiers inconnu');
  if (tiers.some((x) => x.date >= debut)) return pas('versement d\'un tiers pour le compte de l\'entité daté de l\'exercice : non géré');
  const somme = (/** @type {any[]} */ l, /** @type {'debit' | 'credit'} */ k) => l.reduce((t, x) => t + x[k], 0);
  const sAnt = somme(ant, 'debit'), sTiers = somme(tiers, 'credit');
  if (sTiers > sAnt) return pas('versements d\'un tiers supérieurs aux frais antérieurs à l\'exercice');
  if (ant.length) {
    if (!fecN1 || !fecN1.length) return pas(`frais antérieurs à l'exercice : FEC de l'exercice précédent ${fecN1 ? 'non rangé' : 'différent de l\'ouverture lue'}`);
    const montants = new Set(tiers.map((x) => x.credit));
    // frais déjà passés sous un autre libellé : débit d'un compte de charge ou d'immobilisation du montant d'un frais antérieur ou de leur somme
    const frais1 = new Set([...ant.map((x) => x.debit), sAnt]);
    const vu = fecN1.find((f) => String(f.compte_fec) === String(N.compte) || RF.test(String(f.libelle_imprime || ''))
      || (String(f.compte_fec) === String(N.compte_associe) && f.champs && (montants.has(f.champs.credit) || montants.has(f.champs.debit)))
      || (/^[26]/.test(String(f.compte_fec)) && f.champs && frais1.has(f.champs.debit)));
    if (vu) return pas('frais antérieurs à l\'exercice peut-être déjà comptés au FEC de l\'exercice précédent');
  }
  /** @type {any[]} */ const courants = [];
  /** @type {any[]} */ const transferts = [];
  for (const x of cour) {
    const n = natures.filter((/** @type {any} */ y) => new RegExp(y.motif, 'i').test(x.libelle));
    if (n.length !== 1) return pas(`frais du notaire sans nature unique : ${x.date} (${n.length} nature(s) de config)`);
    (RT.test(x.libelle) ? transferts : courants).push({ ...x, compte: String(n[0].compte) });
  }
  // dette au 31/12 : frais − versements tiers − somme gardée (versements de l'entité reliés − restitutions reliées) = solde imprimé
  const garde = recus.reduce((t, x) => t + x.credit, 0) - toutes.filter((x) => prises.has(x.fait) && x.debit).reduce((t, x) => t + x.debit, 0);
  const dette = sAnt + somme(cour, 'debit') - sTiers - garde;
  if (dette !== dernier.solde_debiteur - dernier.solde_crediteur) return pas('solde du compte du notaire différent du solde imprimé du dernier relevé');
  const preuve = (/** @type {any[]} */ l) => [...l.map((x) => x.fait), dernier.fait].join(' ');
  const LIMITE = 'exercice = date d\'imputation au relevé du notaire (choix de l\'expert pour ce relevé)';
  if (ant.length) {
    // limites écrites : frais antérieurs sans contrôle de nature (le contrôle du solde imprimé les borne) ; « absent du FEC N-1 » vu par
    // compte du notaire, libellé de config et montants exacts seulement (un frais passé en 401/408 ou par fraction n'y est pas vu)
    /** @type {any[]} */ const l = [{ compte: String(N.correction), debit: sAnt, credit: 0, preuve: preuve(ant), statut: 'prouve', raison: 'frais imputés avant l\'exercice, absents du FEC N-1 (vu par compte du notaire, libellé et montants exacts ; un frais passé en 401/408 ou par fraction n\'y serait pas vu ; nature non contrôlée, montant borné par le solde imprimé)' }];
    if (sTiers) {
      const j = { compte: String(N.compte_associe), debit: 0, credit: sTiers, preuve: preuve(tiers), statut: 'a-prouver', raison: 'versement au notaire par un tiers pour le compte de l\'entité : banque du tiers non lue' };
      // lot chelsy-notaire-tiers-2 : « prouve » seulement si toutes les conditions de la règle tiennent ; sinon la raison exacte
      const p = preuveTiers({ N, tiers, lu: bt ? bt.lu : undefined, jur: bt ? bt.jur : null, suivis: bt ? bt.suivis : undefined });
      j.raison = p.raison;
      if (p.statut === 'prouve') Object.assign(j, { statut: 'prouve', preuve: `${p.preuve} ${j.preuve}` });
      l.push(j);
    }
    if (sAnt - sTiers) l.push({ compte: String(N.compte), debit: 0, credit: sAnt - sTiers, statut: 'prouve' });
    od.push({ journal: 'OD', date: dernier.date, piece: 'NOTAIRE-CORR', lib: `Correction d'erreur : frais du notaire imputés avant ${an}`, pieceDate: dernier.date, source: 'notaire-correction', statut: 'prouve', lignes: l });
  }
  const ecrire = (/** @type {any[]} */ l, /** @type {string} */ piece, /** @type {string} */ source, /** @type {string} */ lib) => {
    if (!l.length) return;
    /** @type {Record<string, any[]>} */ const g = {};
    for (const x of l) (g[x.compte] ||= []).push(x);
    od.push({ journal: 'OD', date: dernier.date, pieceDate: dernier.date, piece, lib, source, statut: 'prouve',
      lignes: [...Object.keys(g).sort().map((c) => ({ compte: c, debit: somme(g[c], 'debit'), credit: 0, preuve: preuve(g[c]), statut: 'prouve', raison: LIMITE })), { compte: String(N.compte), debit: 0, credit: somme(l, 'debit'), statut: 'prouve' }] });
  };
  ecrire(courants, 'NOTAIRE-FRAIS', 'notaire-frais', 'Frais du notaire de l\'exercice');
  ecrire(transferts, 'NOTAIRE-TRANSF', 'notaire-frais-transfert', 'Frais d\'un autre dossier imputés par le notaire');
  // somme gardée et solde imprimé : un seul calcul, relus par comparer (causes garde_exacte et solde_imprime), jamais refaits
  statuts.push({ quoi: 'frais du notaire', statut: 'prouve', raison: null, comptes, garde, solde_imprime: dernier.solde_debiteur - dernier.solde_crediteur });
}

/**
 * Lot FCI-B3-78a-3a : alias de la table fermée (config aux_libelle.alias) contenus dans un texte, en majuscules, par sous-chaîne
 * (règle des lignes de banque, journal-entite.js : la banque prend le premier). @param {any} texte @param {Record<string, string>} alias
 */
export function aliasTrouves(texte, alias) {
  const u = String(texte || '').toUpperCase();
  return Object.keys(alias || {}).filter((x) => u.includes(x));
}

/** Lot FCI-B3-78a-3a : contrôle de l'option ventes (journal.js, interface figée, n'est pas modifié) @param {any} cfg @returns {string[]} */
export function controlerVentes(cfg) {
  const V = cfg && cfg.ventes;
  if (V === undefined) return [];
  const err = [], num = (/** @type {any} */ x) => typeof x === 'string' && /^\d{6,}$/.test(x);
  if (!V || typeof V !== 'object') return ['ventes : objet attendu'];
  if (!/^[A-Z0-9]{2,6}$/.test(String(V.journal || ''))) err.push('ventes.journal : code de journal attendu');
  for (const k of ['client', 'tva_attente', 'tva_collectee']) if (!num(V[k])) err.push(`ventes.${k} : numéro de compte attendu`);
  if (!/^[A-Z0-9]{2,6}$/.test(String(V.journal_tva || ''))) err.push('ventes.journal_tva : code de journal attendu');
  if (!Array.isArray(V.regles) || !V.regles.length) err.push('ventes.regles : au moins une règle attendue');
  for (const r of Array.isArray(V.regles) ? V.regles : []) if (String((cfg.contreparties || {})[r]) !== String(V.client)) err.push(`ventes.regles.${r} : règle dont la contrepartie n'est pas ventes.client`);
  const codes = new Set(Object.values((cfg.aux_libelle && cfg.aux_libelle.alias) || {}));
  if (!V.produits || typeof V.produits !== 'object' || !Object.keys(V.produits).length) err.push('ventes.produits : au moins un client attendu');
  for (const [a, c] of Object.entries(V.produits || {})) {
    if (!codes.has(a)) err.push(`ventes.produits.${a} : auxiliaire absent de aux_libelle.alias`);
    if (!num(c)) err.push(`ventes.produits.${a} : numéro de compte attendu`);
  }
  // lot ventes-tup-1 : nom d'une société absorbée par un client → code de ce client, pour les factures datées de « depuis » ou après
  const dansTable = Object.keys((cfg.aux_libelle && cfg.aux_libelle.alias) || {});
  for (const [n, x] of Object.entries(V.clients_repris || {})) {
    if (n.trim().length < 3 || n !== n.toUpperCase() || dansTable.some((a) => a.includes(n) || n.includes(a))) err.push(`ventes.clients_repris.${n} : nom en majuscules, absent de aux_libelle.alias`);
    if (!x || (V.produits || {})[x.code] === undefined) err.push(`ventes.clients_repris.${n} : code absent de ventes.produits`);
    const d = String((x && x.depuis) || ''), j = new Date(`${d}T00:00:00Z`);
    if (!/^\d{4}-\d\d-\d\d$/.test(d) || Number.isNaN(j.getTime()) || j.toISOString().slice(0, 10) !== d) err.push(`ventes.clients_repris.${n} : date « depuis » attendue`);
  }
  return err;
}

const RAISON_RATTACHEMENT = 'rattachement à la date de facture (achèvement de la prestation non lu)';
// lot FCI-72a : version d'un n° porté par plusieurs factures, désignée par l'encaissement (n° et client imprimés, TTC au centime)
const PREUVE_VERSION = 'version désignée par l\'encaissement (n° et client imprimés sur la ligne, TTC égal au centime)';
const RAISON_VERSION = 'à fournir : avoir, facture rectificative, ou preuve que ce document n\'a jamais été envoyé (numérotation unique, CGI art. 289)';

/**
 * Lot FCI-B3-78a-3a : une écriture VE par facture émise saine de l'exercice : 411 auxiliaire TTC / 706 du client HT / TVA en attente
 * d'encaissement (CGI art. 269-2-c). Facture à prouver ou client non relié (un seul alias client de produits dans le client imprimé) :
 * aucune écriture, statut. Jeu absent, manques du jeu, aucune facture : statut. Libellé du 706 au grand livre sans le nom du client :
 * jambe 706 « à prouver ». Statut fixe sur la TVA collectée (virement de l'attente au lot 78a-3b). Modifie od et statuts.
 * À-nouveau sur un compte 418 (factures à établir de N-1, PCG) : statut sur ce compte et tous les 706 (produit peut-être déjà constaté
 * en N-1 : extourne non vérifiée ici, jamais déduite).
 * Lot FCI-B3-78a-3b : TVA de chaque facture écrite virée de l'attente à la TVA collectée à chaque encaissement relié (CGI art.
 * 269-2-c), montant en cumul arrondi au centime ; statuts (a) ligne non reliée, (b) reliée sans VE, (c) à-nouveau d'attente ou FEC
 * absent, (d) facture non soldée par des lignes reliées, (e) encaissé > TTC.
 * Lot ventes-tup-1 : client imprimé = société absorbée par un client (ventes.clients_repris) : code de ce client ; ventes seulement.
 * @param {{ an: number, cfg: any, ventes: any, gl: any, od: any[], statuts: any[], ouverture?: any[], lignes?: any[], fecAbsent?: boolean, avoirsOuverts?: boolean, lettrables?: any }} o
 */
function ventesDuJournal({ an, cfg, ventes, gl, od, statuts, ouverture = [], lignes = [], fecAbsent = false, avoirsOuverts = false, lettrables = [] }) {
  const err = controlerVentes(cfg);
  const V = cfg.ventes, P = V.produits || {}, tous = [String(V.client), ...Object.values(P).map(String), String(V.tva_attente), String(V.tva_collectee)];
  if (err.length) { statuts.push({ quoi: 'ventes', statut: 'a-prouver', raison: `configuration des ventes invalide : ${err.join(' ; ')}`, comptes: tous }); return { lu: false }; }
  const fae = [...new Set(/** @type {any[]} */ (ouverture).map((x) => String(x.compte)).filter((c) => c.startsWith('418')))];
  if (fae.length) statuts.push({ quoi: 'ventes', statut: 'a-prouver', raison: 'factures à établir d\'ouverture (418) : produit de N-1 peut-être facturé en N, extourne non vérifiée', comptes: [...fae, ...Object.values(P).map(String)] });
  const aae = avoirsOuverts ? [...new Set(/** @type {any[]} */ (ouverture).map((x) => String(x.compte)).filter((c) => c.startsWith('419')))] : []; // lot ouverture-societes-1
  if (aae.length) statuts.push({ quoi: 'ventes', statut: 'a-prouver', raison: RAISON_419, comptes: [...aae, ...Object.values(P).map(String)] });
  const tvaC = [String(V.tva_attente), String(V.tva_collectee)];
  const tvaS = (/** @type {string} */ raison) => statuts.push({ quoi: 'TVA collectée', statut: 'a-prouver', raison, comptes: tvaC });
  // (c) TVA en attente de N-1 (factures N-1 encaissées en N : non lues ici) ou à-nouveaux inconnus
  if (fecAbsent) tvaS('TVA collectée : à-nouveaux inconnus (FEC de l\'exercice précédent absent), TVA en attente d\'ouverture non vérifiée');
  else if (/** @type {any[]} */ (ouverture).some((x) => String(x.compte) === String(V.tva_attente))) tvaS('TVA collectée : TVA en attente à l\'ouverture (factures de N-1 encaissées en N) non virée par l\'appli');
  // lignes d'encaissement des règles de ventes de l'exercice, après les déclassements (alias, plan de comptes), annulées exclues
  const enc = /** @type {any[]} */ (lignes).filter((l) => !l.annulee && (V.regles || []).includes(l.regle) && String(l.date || '').slice(0, 4) === String(an));
  if (!ventes || !ventes.lu) { statuts.push({ quoi: 'ventes', statut: 'a-prouver', raison: 'factures émises de l\'exercice non lues (jeu des factures émises absent ou d\'une autre version)', comptes: tous }); tvaEncaissee([]); return { lu: false }; }
  for (const m of ventes.manques || []) statuts.push({ quoi: 'ventes', statut: 'a-prouver', raison: `factures émises : ${m}`, comptes: tous });
  const alias = (cfg.aux_libelle && cfg.aux_libelle.alias) || {};
  const clients = Object.fromEntries(Object.entries(alias).filter(([, c]) => P[c] !== undefined));
  const fs = /** @type {any[]} */ (ventes.factures || []).filter((f) => String(f.date || f.annee || '').slice(0, 4) === String(an)); // sans date certaine : son année (lot ventes-portee-1)
  if (!fs.some((f) => f.date)) statuts.push({ quoi: 'ventes', statut: 'a-prouver', raison: 'aucune facture émise lue pour l\'exercice', comptes: tous });
  const majuscules = (/** @type {any} */ t) => String(t || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  /** @type {any[]} */ const ecrites = [];
  // lot FCI-72a : version payée d'un n° porté par plusieurs factures, désignée au classement (client et date contrôlés là-bas) ; le journal revérifie : raisons du lecteur
  // toutes « n° en double » ou « doublon possible » (au moins une), date lue, lignes reliées citant sa clé dont la somme égale son TTC
  const paye = (/** @type {any} */ f) => enc.filter((l) => l.statut === 'reliee' && String(l.preuve || '') === String(f.cle)).reduce((t, l) => t + Number(l.montant), 0);
  const retenues = fs.filter((f) => f.aProuver && f.date && versionPossible(f) && Number.isInteger(f.ttc) && paye(f) === f.ttc);
  const memeVente = (/** @type {any} */ a, /** @type {any} */ b) => a.client === b.client && a.date === b.date && a.ttc === b.ttc && a.ht === b.ht && a.tva === b.tva;
  for (const f of fs) {
    if (retenues.length && f.aProuver && !retenues.includes(f)) { // autre version ou jumeau d'une version payée : jamais écrit, jamais en créance
      const r = retenues.find((x) => x.numero === f.numero && x.client === f.client) || retenues.find((x) => memeVente(x, f) && (f.raisons || []).includes(RAISONS_FACTURES.doublon));
      if (r) {
        const raison = r.numero === f.numero && r.client === f.client ? `vente : version non retenue du n° ${f.numero} (version désignée par l'encaissement : ${r.cle}) ; ${RAISON_VERSION}` : `vente : même vente que la facture ${r.numero} payée, comptée une fois ; ${RAISON_VERSION}`;
        statuts.push({ quoi: `facture émise ${f.numero}`, statut: 'a-prouver', raison, comptes: tous });
        tvaS(`TVA collectée : facture ${f.numero} (${r.numero === f.numero && r.client === f.client ? 'version non retenue' : `même vente que ${r.numero}`}) : TVA mentionnée due tant qu'aucun avoir ni facture rectificative ne l'annule (CGI art. 283-3)`);
        continue;
      }
    }
    const dateF = String(f.date || `${f.annee}-01-01`);
    const repris = Object.fromEntries(Object.entries(V.clients_repris || {}).filter(([, x]) => x.depuis <= dateF).map(([n, x]) => [n, x.code]));
    const noms = aliasTrouves(f.client, clients), codes = [...new Set([...noms.map((x) => clients[x]), ...aliasTrouves(f.client, repris).map((x) => repris[x])])];
    if ((f.aProuver && !retenues.includes(f)) || !f.date) { statuts.push({ quoi: `facture émise ${f.numero}`, statut: 'a-prouver', raison: f.aProuver || 'vente : date de la facture non certaine', comptes: codes.length === 1 ? [String(V.client), String(P[codes[0]]), String(V.tva_attente), String(V.tva_collectee)] : tous }); continue; }
    if (codes.length !== 1) { statuts.push({ quoi: `facture émise ${f.numero}`, statut: 'a-prouver', raison: `vente : client non relié (${codes.length ? 'plusieurs clients' : 'aucun client'} de la configuration dans le client imprimé)`, comptes: tous }); continue; }
    if (![f.ttc, f.ht, f.tva].every(Number.isInteger) || f.ht + f.tva !== f.ttc) { statuts.push({ quoi: `facture émise ${f.numero}`, statut: 'a-prouver', raison: 'vente : montants de la facture non lus', comptes: tous }); continue; }
    const aux = codes[0], produit = String(P[aux]);
    const lib = gl && gl.totaux && gl.totaux[produit] ? majuscules(gl.totaux[produit].lib) : '';
    const libOk = noms.some((x) => clients[x] === aux && lib.includes(majuscules(x)));
    const preuve = `${f.cle} ; ${RAISON_RATTACHEMENT}${retenues.includes(f) ? ` ; ${PREUVE_VERSION}` : ''}`;
    ecrites.push(f);
    lettrables.push({ cle: String(f.cle), numero: String(f.numero), ttc: f.ttc, aux });
    od.push({ journal: V.journal, date: f.date, pieceDate: f.date, piece: f.numero, lib: `Facture ${f.numero}`, source: `vente-${f.numero}`, statut: 'prouve',
      lignes: [
        { compte: String(V.client), aux, auxLib: noms.find((x) => clients[x] === aux) || Object.keys(clients).find((x) => clients[x] === aux), debit: f.ttc, credit: 0, statut: 'prouve', preuve, lettrage: f.numero },
        { compte: produit, debit: 0, credit: f.ht, statut: libOk ? 'prouve' : 'a-prouver', ...(libOk ? { preuve } : { raison: 'vente : nom du client absent du libellé du compte au grand livre du cabinet' }) },
        ...(f.tva ? [{ compte: String(V.tva_attente), debit: 0, credit: f.tva, statut: 'prouve', preuve }] : [])
      ] });
  }
  tvaEncaissee(ecrites);
  lettrables.enc = enc; // lot FCI-71f : mêmes encaissements que la TVA à l'encaissement (annulées exclues)
  // lot FCI-B3-78a-3c : nombres seulement (dépôt public) ; a_prouver = factures de l'exercice sans écriture VE (statut ci-dessus)
  return { lu: true, documents: (ventes.copies || 0) + (ventes.sansNumeroDate || 0) + (ventes.factures || []).length, copies: ventes.copies || 0, sans_numero_date: ventes.sansNumeroDate || 0, factures: (ventes.factures || []).length, exercice: fs.length, a_prouver: fs.length - ecrites.length, hors_exercice: (ventes.factures || []).length - fs.length };

  /** @param {any[]} ecr factures écrites en VE */
  function tvaEncaissee(ecr) {
    const parCle = new Map(ecr.map((f) => [String(f.cle), f]));
    /** @type {Map<string, any[]>} */ const parFacture = new Map();
    let nonReliees = 0, sansVe = 0;
    for (const l of enc) {
      if (l.statut !== 'reliee') { nonReliees++; continue; }
      const f = parCle.get(String(l.preuve || ''));
      if (!f) { sansVe++; continue; }
      const t = parFacture.get(f.cle) || []; t.push(l); parFacture.set(f.cle, t);
    }
    if (nonReliees) tvaS(`TVA collectée : ${nonReliees} encaissement(s) de vente non relié(s) à une facture : TVA non virée`);
    if (sansVe) tvaS(`TVA collectée : ${sansVe} encaissement(s) relié(s) à une facture sans écriture de vente de l'appli : TVA non virée`);
    for (const f of ecr) {
      if (!f.tva) continue;
      const ls = (parFacture.get(f.cle) || []).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.id).localeCompare(String(b.id)));
      const total = ls.reduce((t, l) => t + Number(l.montant), 0);
      if (total > f.ttc) { tvaS(`TVA collectée : facture ${f.numero} : encaissements reliés supérieurs au TTC, TVA non virée`); continue; }
      let cumul = 0, vire = 0;
      for (const l of ls) {
        cumul += Number(l.montant);
        // convention écrite : cumul arrondi au centime (moitié vers le haut), aucune source officielle propre au prorata d'un acompte
        const m = Math.floor((cumul * f.tva) / f.ttc + 0.5) - vire;
        vire += m;
        if (m > 0) od.push({ journal: V.journal_tva, date: l.date, ...(vraieDate(f.date) ? { pieceDate: f.date } : {}), piece: f.numero, lib: `TVA exigible à l'encaissement, facture ${f.numero}`, source: `tva-enc-${f.numero}-${l.id}`, statut: 'prouve',
          lignes: [{ compte: String(V.tva_attente), debit: m, credit: 0, statut: 'prouve', preuve: `${f.cle} ${l.id} ; prorata cumulé arrondi au centime` }, { compte: String(V.tva_collectee), debit: 0, credit: m, statut: 'prouve', preuve: `${f.cle} ${l.id} ; prorata cumulé arrondi au centime` }] });
      }
      if (total < f.ttc) tvaS(`TVA collectée : facture ${f.numero} non soldée par des lignes reliées (reste dû ${f.ttc - total} centimes) : créance au 31/12 ou paiement non relié, à prouver`);
    }
  }
}

/**
 * Lot FCI-71f : code de lettrage = n° de la facture écrite en VE sur la jambe client de chaque encaissement relié à cette facture,
 * groupe tout ou rien : toutes les lignes reliées (classement, annulées exclues) encore « reliee » au journal, au crédit du compte
 * client, sur le tiers de la facture, sans code, total = TTC, et aucun autre code identique sur ce compte et ce tiers. Sinon rien.
 * Lettrage = rapprochement facture ↔ règlement soldé ; la date de lettrage est un lot à part (aucun FEC définitif FCI avant).
 * @param {any} j journal construit @param {string} client compte client @param {{ cle: string, numero: string, ttc: number, aux: string }[]} factures
 * @param {any[]} enc lignes d'encaissement des règles de ventes de l'exercice, annulées exclues
 */
export function lettrerVentes(j, client, factures, enc) {
  /** @type {Map<string, string[]>} */ const ids = new Map();
  for (const l of enc) if (l.statut === 'reliee' && l.preuve) ids.set(String(l.preuve), [...(ids.get(String(l.preuve)) || []), String(l.id)]);
  const parSource = new Map(j.ecritures.filter((/** @type {any} */ x) => x.origine === 'banque').map((/** @type {any} */ x) => [String(x.source), x]));
  const parCle = new Map(); for (const f of factures) parCle.set(f.cle, parCle.has(f.cle) ? null : f);
  const deja = (/** @type {string} */ aux, /** @type {string} */ code) => j.ecritures.filter((/** @type {any} */ x) => x.source !== `vente-${code}`).some((/** @type {any} */ x) => x.lignes.some((/** @type {any} */ y) => String(y.compte) === client && y.aux === aux && y.lettrage === code));
  const nums = new Map(); for (const f of factures) nums.set(f.numero, (nums.get(f.numero) || 0) + 1);
  for (const [cle, f] of parCle) {
    if (!f || nums.get(f.numero) !== 1) continue; // n° écrit deux fois : code ambigu
    const vente = j.ecritures.find((/** @type {any} */ x) => x.source === `vente-${f.numero}`);
    if (!vente || !vente.lignes.some((/** @type {any} */ y) => String(y.compte) === client && y.aux === f.aux && y.lettrage === f.numero && y.debit === f.ttc)) continue;
    const ys = (ids.get(cle) || []).map((id) => { const x = parSource.get(id); return x ? x.lignes.find((/** @type {any} */ y) => String(y.compte) === client) : null; });
    if (!ys.length || ys.some((y) => !y || y.statut !== 'reliee' || y.aux !== f.aux || !(y.credit > 0) || y.debit || y.lettrage)) continue;
    if (ys.reduce((t, y) => t + y.credit, 0) !== f.ttc || deja(f.aux, f.numero)) continue;
    for (const y of ys) y.lettrage = f.numero;
  }
}

// lot FCI-B3-78a-2c : raisons du jeu des relevés qui rendent un relevé (ou tout le compte, sans doc) non contrôlable : elles touchent le
// solde imprimé ou les lignes (compta/faits/releves.js) ; les autres (carte différée, numéro illisible, fin d'année) n'écartent pas
const ECARTE_DOC = ['soldes imprimés incohérents', 'relevé absent du journal de banque', 'faits ≠ journal de banque', 'lignes du journal de banque incomplètes', 'relevé en double', 'numéros de relevé non consécutifs', 'non rangé en fait'];
const ECARTE_COMPTE = ['soldes non enchaînés', 'période non continue', 'début d\'année non couvert', 'solde au 31/12 non calculé : lignes du journal de banque absentes'];
/** @param {string} raison @param {string[]} liste */
const touche = (raison, liste) => liste.some((m) => String(raison || '').includes(m));
const jjmmaaaa = (/** @type {string} */ d) => d.split('-').reverse().join('/');

/**
 * Lot FCI-B3-78a-2c : pour chaque compte suivi, chaque relevé arrêté dans l'exercice : journal = jambes d'à-nouveau du compte de banque
 * + jambes des écritures de banque des relevés 1..k (relevé = 2e élément de l'id « compte|relevé|rang », jamais la date) + jambes des
 * autres écritures datées au plus tard à l'arrêté ; comparé au nouveau solde imprimé. Cascade : à partir du premier relevé non
 * contrôlable, lui et les suivants sont « non contrôlés ». Écart = contrôle faux (robot rouge) ; premier arrêté faux = à-nouveau
 * « à prouver ». Compte sans arrêté contrôlé = statut « à prouver ». Modifie j (controles.arretes, ok, jambes) et statuts.
 * @param {any} j @param {any} rl jeu des relevés @param {any} cfg @param {number} an @param {any[]} statuts
 */
export function arretesDuJournal(j, rl, cfg, an, statuts) {
  /** @type {any[]} */ const ecarts = [], nonControles = [];
  let total = 0, controles = 0, egaux = 0;
  const ap = /** @type {any[]} */ ((rl && rl.a_prouver) || []);
  for (const [id, num] of Object.entries(cfg.comptes || {})) {
    const c = ((rl && rl.comptes) || []).find((/** @type {any} */ x) => x.compte === id);
    const tous = c ? /** @type {any[]} */ (c.releves).filter(Boolean) : [];
    const rels = tous.filter((r) => r.au && r.au >= `${an}-01-01` && r.au <= `${an}-12-31`).sort((a, b) => String(a.au).localeCompare(String(b.au)));
    // relevé à date d'arrêté non lue : jamais perdu ; compté et « non contrôlé », et les arrêtés de l'exercice qui suivent ne sont pas sûrs
    const sansAu = tous.filter((r) => !r.au);
    for (const r of sansAu) nonControles.push({ compte: id, date: null, raison: 'date d\'arrêté du relevé non lue' });
    total += rels.length + sansAu.length;
    const sansDoc = ap.find((x) => x.compte === id && !x.doc && touche(x.raison, ECARTE_COMPTE));
    /** @type {string | null} */ let coupe = sansDoc ? String(sansDoc.raison) : sansAu.length ? 'date d\'arrêté d\'un relevé du compte non lue' : null;
    /** @type {Set<string>} */ const vus = new Set();
    let premier = true, controlesCompte = 0;
    for (const r of rels) {
      const h = String(r.doc || '').split(':')[1] || '';
      vus.add(h);
      if (!coupe) {
        const p = ap.find((x) => x.compte === id && x.doc === r.doc && touche(x.raison, ECARTE_DOC));
        if (p) coupe = String(p.raison);
        else if (!Number.isInteger(r.nouveau)) coupe = 'solde imprimé non lu';
        else if (r.equilibre !== true) coupe = 'soldes imprimés incohérents ou non lus';
        else if (r.operations === null || r.operations === undefined) coupe = 'lignes du relevé absentes du journal de banque';
      }
      if (coupe) { nonControles.push({ compte: id, date: r.au, raison: coupe }); continue; }
      let journal = 0;
      for (const x of j.ecritures) {
        const dedans = x.origine === 'ouverture' || (x.origine === 'banque' ? vus.has(String(x.source).split('|')[1] || '') : x.date <= r.au);
        if (dedans) for (const y of x.lignes) if (y.compte === num) journal += y.debit - y.credit;
      }
      controles++; controlesCompte++;
      if (journal === r.nouveau) egaux++;
      else {
        ecarts.push({ compte: id, num, date: r.au, attendu: r.nouveau, journal });
        if (premier) marquerAProuver(j, (x, y) => x.origine === 'ouverture' && y.compte === num, `premier arrêté de relevé faux au ${jjmmaaaa(r.au)}`);
      }
      premier = false;
    }
    if (!controlesCompte) statuts.push({ quoi: `arrêtés du compte ${id}`, statut: 'a-prouver', raison: 'aucun arrêté de relevé contrôlé', comptes: [String(num)] });
  }
  j.controles.arretes = { total, controles, egaux, ecarts, non_controles: nonControles };
  if (ecarts.length) j.controles.ok = false;
}

/** lot FCI-34-portefeuille-1 : raisons de la clôture des titres (phrases fixes, sans montant ni n°) */
export const RAISONS_CLOTURE = {
  reglage: 'réglage de clôture des titres illisible (delai_jours entier de 0 à 366 attendu)',
  nonRange: 'relevé de portefeuille non rangé',
  absent: 'relevé de portefeuille arrêté après la clôture absent',
  document: (/** @type {string[]} */ r) => `relevé de portefeuille à prouver : ${r.join(' ; ')}`,
  loin: (/** @type {number} */ n) => `relevé arrêté trop loin de la clôture (plus de ${n} jours après le 31/12)`,
  nonVide: 'position non vide : cours moyen du dernier mois non lu, dépréciation à juger (PCG art. 222-1 renvoyant à l\'art. 221-6)',
  trou: 'trou entre la clôture et la date d\'arrêté non couvert par un relevé chargé du compte espèces titres',
  mouvement: 'mouvement du compte espèces titres entre la clôture et la date d\'arrêté : position de clôture non déductible du relevé',
  titresSuivant: 'opération titres entre la clôture et la date d\'arrêté (historique de l\'exercice suivant)',
  appariement: (/** @type {string} */ r) => `appariement des achats et ventes non prouvé : ${r}`,
  historique: 'historique du compte-titres de l\'exercice non lu',
  dateOp: 'date d\'une opération appariée non lue',
  methode: 'méthode de sortie des titres fongibles non appliquée (coût moyen pondéré, PCG art. 221-2) : un achat avant la vente du précédent, ou deux paires le même jour (ordre de la journée non imprimé)',
  ouverture: 'quantité d\'ouverture non lue : à-nouveau du compte titres non nul, aucune ligne de position lue au relevé de clôture de l\'exercice précédent',
  solde: (/** @type {string} */ sens) => `solde du compte titres non nul à la clôture (${sens}) alors que le relevé de portefeuille est vide`,
  limite: 'transfert de titres sans espèces non visible au relevé espèces : historique des titres de l\'exercice suivant non rangé ou lu avant la date d\'arrêté',
  // lot FCI-78-titres-garde-1 (remplace la garde L123-12 de l'avis de règle du 28/12/2026, G1) : verdict « pro » puis passage d'inventaire du PCG
  verdict: 'règle de clôture des titres sans verdict « pro » d\'un expert-comptable indépendant : réglage sans effet',
  inventaire: 'texte d\'inventaire (PCG art. 1021-3) absent du passage de la règle : réglage sans effet',
  rattachement: 'rattachement du relevé au compte-titres illisible au réglage (contrat et titulaire { ref, forme } vers le nom de l\'entité en config attendus : jamais par le seul nom du fichier)',
  autreContrat: 'relevé de portefeuille écarté : type de contrat imprimé différent du réglage (autre contrat)',
  autreTitulaire: 'relevé de portefeuille écarté : titulaire imprimé différent du nom de l\'entité du réglage (forme et nom, comparés sans casse, accents ni ponctuation), ou illisible',
  ouvertureAbsente: 'ouverture non lue (ni ouverture rangée ni FEC de l\'exercice précédent) : quantité d\'ouverture non prouvée',
  depreciation: 'dépréciation sans objet : aucun titre détenu à la clôture (PCG art. 222-1 renvoyant à l\'art. 221-6)'
};

/**
 * Lot FCI-34-portefeuille-1 (fiche docs/lancements/LOT-FCI-34-portefeuille-1.json, avis avant code « pro » (a)-(d), M2-M4, M6 ; règle
 * fci-titres-cloture-releve de config/decisions-compta.json ; PCG art. 221-2, 221-6, 222-1) : position des titres à la clôture prouvée par
 * remontée depuis le relevé de portefeuille rangé, SANS aucun calcul de quantité ni de position (M3) : réutilise l'appariement unique
 * pairesCessions déjà rangé (inventaire, plusValueAppli). Prouvée seulement si TOUT est vrai (sinon la 1re raison qui échoue) :
 * 0. (lot FCI-78-titres-garde-1, qui remplace la garde L123-12 de l'avis de règle du 28/12/2026, G1) la règle du journal des choix porte le
 *    verdict « pro » d'un expert-comptable indépendant, puis un passage « PCG art. 1021-3 : « … » » non vide, sans « non vérifié » (texte
 *    dans « passage », donc dans l'empreinte du choix) : sinon le réglage n'a aucun effet ; (M1) réglage contrat et titulaire lisibles
 *    (titulaire = { ref : « <fichier>.json:<chemin> » vers le nom de l'entité déjà en config, forme imprimée }, jamais un nom écrit ;
 *    décision du 29/12/2026 : plus d'empreinte du n° du compte, retrouvable en essayant toutes les valeurs) ;
 * 1. réglage delai_jours lisible ; relevé de l'exercice rangé (le plus proche du 31/12, api/_compta_faits_documents.js portefeuilleControle),
 *    contrôlé, rattaché au compte-titres par deux valeurs lues (type de contrat imprimé = réglage contrat ; titulaire imprimé = forme et nom
 *    de l'entité du réglage après normaliserNom ; sinon écarté avec la raison), arrêté du 31/12/N inclus au 31/12/N + delai_jours inclus, position imprimée vide ;
 * 2. arrêté après le 31/12 : relevés chargés du compte espèces titres qui couvrent sans trou du 01/01/N+1 à la date d'arrêté, et aucune
 *    ligne de ce compte datée dans cette période (date d'opération : la date de valeur n'est pas rangée en base, compta_lignes) ;
 *    historique des titres de N+1 rangé et lu à la date d'arrêté ou après : aucune opération dans la période ; sinon limite écrite ;
 * 3. appariement unique de l'exercice prouvé (chaque vente à UN achat de même valeur et quantité, aucun achat non cédé) et les paires ne se
 *    chevauchent pas (achat d'une paire après la vente de la précédente, dates de l'historique de N ; même jour = ordre non imprimé) ;
 * 4. ouverture lue (ouverture rangée ou FEC de N-1, F1) et aucun à-nouveau non nul du compte titres (quantité d'ouverture nulle) : un
 *    à-nouveau non nul demande une position d'ouverture lue, aucun format de ligne de position n'est lu ;
 * 5. solde du compte titres du journal (toutes jambes) nul au centime.
 * @param {{ an: number, T: { compte: string, cloture: any }, pva: any, j: any, d: any, regle: any, ouverture: boolean, resoudre?: (r: any) => string | null }} x
 * @returns {{ ok: boolean, raison: string | null, controles: { ok: boolean, texte: string }[], limite?: string }}
 */
export function clotureTitres({ an, T, pva, j, d, regle, ouverture, resoudre = refConfig }) {
  /** @type {{ ok: boolean, texte: string }[]} */ const controles = [];
  const non = (/** @type {string} */ raison) => ({ ok: false, raison, controles: [...controles, { ok: false, texte: raison }] });
  const vu = (/** @type {string} */ texte) => controles.push({ ok: true, texte });
  // lot FCI-78-titres-garde-1 : verdict « pro » d'abord (F2 : même raison quel que soit le réglage), puis passage PCG art. 1021-3 recopié,
  // guillemets fermés, non vide, sans « non vérifié » ; le texte est dans « passage », donc dans l'empreinte du choix ; passage_l123_12 n'est plus lu
  if (!regle || regle.verdict !== 'pro') return non(RAISONS_CLOTURE.verdict);
  const inv = typeof regle.passage === 'string' ? /PCG art\. 1021-3 : « ([^«»]*) »/.exec(regle.passage) : null;
  const texteInv = inv ? inv[1].trim() : '';
  if (!texteInv || /non v[ée]rifi[ée]/i.test(texteInv)) return non(RAISONS_CLOTURE.inventaire);
  const C = T.cloture || {}, n = C.delai_jours;
  if (!Number.isInteger(n) || n < 0 || n > 366) return non(RAISONS_CLOTURE.reglage);
  const tit = C.titulaire && typeof C.titulaire === 'object' && typeof C.titulaire.forme === 'string' && C.titulaire.forme.trim() ? resoudre(C.titulaire.ref) : null;
  const titulaire = tit ? normaliserNom(`${C.titulaire.forme} ${tit}`) : '';
  if (typeof C.contrat !== 'string' || !C.contrat || !titulaire) return non(RAISONS_CLOTURE.rattachement);
  const pf = d && d.portefeuille;
  if (!pf || !pf.lu) return non(pf && pf.raison ? String(pf.raison) : RAISONS_CLOTURE.nonRange);
  if (!pf.releve) return non(RAISONS_CLOTURE.absent);
  const r = pf.releve, cloture = `${an}-12-31`, fin = plusJours(cloture, n);
  if (Array.isArray(r.aProuver) && r.aProuver.length) return non(RAISONS_CLOTURE.document(r.aProuver));
  if (r.contrat !== C.contrat) return non(RAISONS_CLOTURE.autreContrat);
  if (typeof r.titulaire !== 'string' || normaliserNom(r.titulaire) !== titulaire) return non(RAISONS_CLOTURE.autreTitulaire);
  if (typeof r.arrete !== 'string' || r.arrete < cloture) return non(RAISONS_CLOTURE.absent);
  if (r.arrete > fin) return non(RAISONS_CLOTURE.loin(n));
  if (r.position !== 'vide') return non(RAISONS_CLOTURE.nonVide);
  vu(`relevé de portefeuille arrêté au ${r.arrete} lu et contrôlé : aucune ligne de position ; type de contrat et titulaire imprimés égaux au réglage${pf.autres && pf.autres.length ? ` (${pf.autres.length} autre(s) relevé(s) plus loin de la clôture listé(s))` : ''}${pf.illisibles && pf.illisibles.length ? ` (${pf.illisibles.length} relevé(s) à date d'arrêté illisible listé(s), jamais choisi(s) : ${pf.illisibles.join(', ')})` : ''}`);
  /** @type {string | undefined} */ let limite;
  if (r.arrete > cloture) {
    const debut = plusJours(cloture, 1), b = d.banque;
    let suivant = debut;
    for (const x of [...((b && b.releves) || [])].filter((y) => y && y.du && y.au).sort((p, q) => String(p.du).localeCompare(String(q.du)))) if (x.du <= suivant && x.au >= suivant) suivant = plusJours(String(x.au), 1);
    if (!b || suivant <= r.arrete) return non(RAISONS_CLOTURE.trou);
    vu(`relevés du compte espèces titres chargés du ${debut} au ${r.arrete} sans trou (dates seulement ; chaîne des soldes jugée par le contrôle des relevés, compta/faits/releves.js jugerChaine, non refaite ici)`);
    // date d'opération seulement : la date de valeur n'est pas rangée en base (limite écrite dans la règle, sans faux « prouvé » : une ligne
    // datée au plus tard le 31/12 appartient à N, couverte par l'historique et l'appariement de N)
    if ((b.lignes || []).some((/** @type {any} */ l) => l && typeof l.date === 'string' && l.date >= debut && l.date <= r.arrete)) return non(RAISONS_CLOTURE.mouvement);
    vu(`aucune ligne du compte espèces titres du ${debut} au ${r.arrete}`);
    const s = d.suivant;
    if (s && s.lu && (s.operations || []).some((/** @type {any} */ o) => typeof o.date === 'string' && o.date >= debut && o.date <= r.arrete)) return non(RAISONS_CLOTURE.titresSuivant);
    if (s && s.lu && typeof s.luLe === 'string' && s.luLe >= r.arrete) vu(`historique des titres de l'exercice suivant lu le ${s.luLe} : aucune opération du ${debut} au ${r.arrete}`);
    else limite = RAISONS_CLOTURE.limite;
  } else vu('relevé arrêté au 31/12 : aucune période entre la clôture et l\'arrêté');
  if (!pva || !pva.lu || !Array.isArray(pva.paires)) return non(RAISONS_CLOTURE.appariement(pva && pva.raison ? String(pva.raison) : 'appariement absent du jeu d\'inventaire'));
  const h = d.historique;
  if (!h || !h.lu) return non(RAISONS_CLOTURE.historique);
  const date = new Map((h.operations || []).map((/** @type {any} */ o) => [String(o.cle), o.date]));
  const p = pva.paires.map((/** @type {any} */ x) => ({ achat: date.get(String(x.achat)), vente: date.get(String(x.vente)) }));
  if (p.some((/** @type {any} */ x) => typeof x.achat !== 'string' || typeof x.vente !== 'string')) return non(RAISONS_CLOTURE.dateOp);
  if (p.some((/** @type {any} */ x, /** @type {number} */ i) => p.some((/** @type {any} */ y, /** @type {number} */ k) => k !== i && x.achat <= y.vente && y.achat <= x.vente))) return non(RAISONS_CLOTURE.methode);
  vu(`${pva.paires.length} vente(s) appariée(s) chacune à un seul achat, aucun achat non cédé, aucune paire chevauchante : coût moyen pondéré et premier entré premier sorti identiques (PCG art. 221-2)`);
  const lignesT = j.ecritures.flatMap((/** @type {any} */ x) => x.lignes.filter((/** @type {any} */ y) => String(y.compte) === String(T.compte)).map((/** @type {any} */ y) => ({ x, y })));
  if (ouverture !== true) return non(RAISONS_CLOTURE.ouvertureAbsente);
  if (lignesT.some(({ x, y }) => x.origine === 'ouverture' && y.debit - y.credit !== 0)) return non(RAISONS_CLOTURE.ouverture);
  vu('ouverture lue (ouverture rangée ou FEC de l\'exercice précédent) : aucun à-nouveau non nul du compte titres, quantité d\'ouverture nulle');
  const solde = lignesT.reduce((t, { y }) => t + y.debit - y.credit, 0);
  if (solde !== 0) return non(RAISONS_CLOTURE.solde(solde > 0 ? 'débiteur' : 'créditeur'));
  vu('solde du compte titres nul au centime à la clôture');
  vu(RAISONS_CLOTURE.depreciation);
  return { ok: true, raison: null, controles, ...(limite ? { limite } : {}) };
}

/**
 * Lot FCI-B3-78a-1a : passe « à prouver » (avec la raison) chaque jambe d'écriture retenue par le filtre, puis recalcule le statut et le
 * compte de jambes « à prouver » de la balance et la liste controles.a_prouver (mêmes règles que construireJournal).
 * @param {any} j @param {(x: any, y: any) => boolean} filtre @param {string} raison
 */
export function marquerAProuver(j, filtre, raison) {
  for (const x of j.ecritures) for (const y of x.lignes) if (filtre(x, y)) {
    if (y.statut === 'prouve' || y.statut === 'reliee' || y.statut === REPRIS) { y.statut = 'a-prouver'; y.raison = raison; } // lot FCI-B3-78a-1b : raison ajoutée à une jambe déjà « à prouver »
    else if (!String(y.raison || '').includes(raison)) y.raison = y.raison ? `${y.raison} ; ${raison}` : raison;
  }
  recompter(j);
}

/** le plus faible de deux statuts de compte : « à prouver » (et tout statut inconnu), puis repris, puis prouvé (lot reprise-n1-2) @param {string} a @param {string} b */
const pire = (a, b) => ([a, b].some((x) => x !== 'prouve' && x !== REPRIS) ? 'a-prouver' : a === REPRIS || b === REPRIS ? REPRIS : 'prouve');
/** jambe ni prouvée ni reprise des comptes approuvés ; lot grand-livre-entite-1 : seul prédicat, lu aussi par le grand livre d'une société (compta/faits/grand-livre.js) @param {any} y */
export const douteuse = (y) => !(y.statut === 'prouve' || y.statut === 'reliee' || y.statut === REPRIS);

/** Statut des comptes de la balance et liste des jambes « à prouver », recomptés après un changement de statut. @param {any} j */
function recompter(j) {
  for (const b of Object.values(j.balance)) { /** @type {any} */ (b).statut = 'prouve'; /** @type {any} */ (b).a_prouver = 0; }
  for (const x of j.ecritures) for (const y of x.lignes) { const b = j.balance[y.compte]; if (douteuse(y)) { b.statut = 'a-prouver'; b.a_prouver++; } else if (y.statut === REPRIS) b.statut = pire(b.statut, REPRIS); }
  j.controles.a_prouver = j.ecritures.flatMap((/** @type {any} */ x) => x.lignes.filter(douteuse).map((/** @type {any} */ y) => ({ num: x.num, source: x.source, compte: y.compte, montant: y.debit - y.credit, raison: y.raison })));
  // soldes de départ repris : lignes d'ouverture seulement, dits à part (jamais prouvés)
  if (j.controles.repris !== undefined) j.controles.repris = j.ecritures.filter((/** @type {any} */ x) => x.origine === 'ouverture').flatMap((/** @type {any} */ x) => x.lignes).filter((/** @type {any} */ y) => y.statut === REPRIS).length;
}

/**
 * Lot chelsy-don-fait : numéro de l'OD du don au journal ; débit de N : la ligne de banque doit être reliée à l'OD par relierReglements (même
 * lettrage des deux côtés), sinon l'OD repasse « à prouver » (une autre dette a pris le paiement).
 * Ligne de banque non reliée : l'auxiliaire du don que journalEntite y a posé (auxPose) est retiré.
 * @param {any} j journal construit @param {any} st entrée « don » des statuts @param {{ od: any[], payeEnN: { id: string } | null, auxPose?: boolean }} d
 */
function finirDon(j, st, d) {
  const x = st.ecriture ? j.ecritures.find((/** @type {any} */ y) => y.source === st.ecriture.source) : null;
  if (x) st.ecriture.num = x.num;
  const paye = d.payeEnN;
  if (!paye || !x) return;
  const b = j.ecritures.find((/** @type {any} */ y) => y.origine === 'banque' && String(y.source) === paye.id);
  if (b && b.lignes[1] && b.lignes[1].statut === 'reliee') return;
  // retour arrière : l'auxiliaire du don posé sur la ligne de banque est retiré (ligne et comptes auxiliaires)
  const y = b && b.lignes[1];
  if (d.auxPose && y && y.aux) {
    const t = j.auxiliaires[y.compte], a = t && t[y.aux];
    if (a) { a.debit -= y.debit; a.credit -= y.credit; a.solde = a.debit - a.credit; if (!a.debit && !a.credit) delete t[y.aux]; }
    y.aux = null; y.auxLib = null;
  }
  for (const y of x.lignes) Object.assign(y, { statut: 'a-prouver', raison: RAISONS_DON.AUTRE, preuve: null });
  // lot chelsy-c1 (fiche, cas réel 2) : don « à prouver » = aucune date de pièce, la pièce bancaire qui manque est portée par l'écriture
  const manque = { cas: 'banque-autre-piece', papier: PAPIERS_DON['banque-autre-piece'] };
  delete x.pieceDate;
  Object.assign(x, { statut: 'a-prouver', raison: RAISONS_DON.AUTRE, pieceManque: { ...manque } });
  Object.assign(st, { statut: 'a-prouver', raison: RAISONS_DON.AUTRE, cas: 'banque-autre-piece', piece_manque: { ...manque } });
  recompter(j);
}

/** Lot entite-achat-paye-1 : raison d'une écriture AC « prouve » dont le paiement n'est pas relié en banque (faits lus seulement) */
export const RAISON_AC_NON_RELIEE = 'facture lue, paiement non relié en banque dans l\'exercice';
/** Lot entite-achat-paye-1 : complément quand le solde LU de l'auxiliaire du fournisseur (j.auxiliaires) est créditeur */
export const RAISON_SOLDE_CREDITEUR = '; solde fournisseur créditeur au 31/12';

/**
 * Lot entite-achat-paye-1 (fiche docs/lancements/LOT-entite-achat-paye-1.json, relue « pro » ; règle 2 de Franck du 28/12/2026 : un chiffre
 * est prouvé par un document ET par le paiement en banque, au centime). SEULE décision « payée ou non » d'une écriture du journal AC ayant
 * une jambe « prouve » : appelée sans condition APRÈS relierReglements (qui exige un crédit déjà prouvé).
 * Payée = chaque jambe au crédit du compte fournisseur (cfg.od.fnp.fournisseur) a SA ligne de banque « reliee » dont la preuve vaut
 * exactement `${num} ${piece}` de l'écriture et dont le débit sur ce compte est égal au centime au crédit ; une ligne ne sert qu'une fois.
 * Sinon (et toujours pour un avoir ou sans compte fournisseur de config) : jambes « prouve » et écriture « à prouver », raison
 * RAISON_AC_NON_RELIEE (+ RAISON_SOLDE_CREDITEUR si le solde lu d'un auxiliaire du fournisseur est négatif), papier nommé (pieceManque),
 * pieceDate gardée ; statut lié « 408 <cle> » (source 408-<cle>) « à prouver » avec la même raison. Aucun montant, date ni compte changé.
 * @param {any} j journal construit @param {any[]} statuts statuts de journalEntite (modifiés sur place)
 * @param {string | null | undefined} fournisseur compte fournisseur de config ; absent : aucune AC n'est payée
 */
export function achatsPayes(j, statuts, fournisseur) {
  const f = fournisseur ? String(fournisseur) : null;
  const banque = j.ecritures.filter((/** @type {any} */ x) => x.origine === 'banque');
  let change = false;
  for (const x of j.ecritures) {
    if (x.journal !== 'AC' || !x.lignes.some((/** @type {any} */ y) => y.statut === 'prouve')) continue;
    const jambes = f ? x.lignes.filter((/** @type {any} */ y) => String(y.compte) === f && y.credit > 0) : [];
    const preuve = `${x.num} ${x.piece}`, prises = new Set();
    // lot FCI-78-achats-2 : écriture du journal des achats (source SOURCE_AC) : sa ligne de banque est aussi celle reliée par le classement
    // à cette SEULE facture (preuve = clé de la facture de la jambe, même auxiliaire) ; même débit au centime, une ligne par jambe
    const parCle = String(x.source || '').startsWith(SOURCE_AC);
    const payee = jambes.length > 0 && jambes.every((/** @type {any} */ y) => {
      const b = banque.flatMap((/** @type {any} */ e) => e.lignes).find((/** @type {any} */ z) => !prises.has(z) && z.statut === 'reliee' && (z.preuve === preuve || (parCle && !!y.preuve && z.preuve === y.preuve && String(z.aux || '') === String(y.aux || ''))) && String(z.compte) === f && z.debit === y.credit);
      if (b) prises.add(b);
      return !!b;
    });
    if (payee) continue;
    const avoir = !jambes.length && !!f && x.lignes.some((/** @type {any} */ y) => String(y.compte) === f && y.debit > 0);
    const auxs = f ? x.lignes.filter((/** @type {any} */ y) => String(y.compte) === f && y.aux) : [];
    const crediteur = auxs.some((/** @type {any} */ y) => { const a = (j.auxiliaires || {})[y.compte], s = a && a[y.aux]; return !!s && typeof s.solde === 'number' && s.solde < 0; });
    const raison = crediteur ? `${RAISON_AC_NON_RELIEE} ${RAISON_SOLDE_CREDITEUR}` : RAISON_AC_NON_RELIEE;
    for (const y of x.lignes) if (y.statut === 'prouve') { y.statut = 'a-prouver'; y.raison = raison; }
    Object.assign(x, { statut: 'a-prouver', raison, pieceManque: { cas: 'paiement-non-relie', papier: avoir
      ? `relevé du remboursement de l'avoir ${x.piece}, ou pièce de son imputation`
      : `relevé de banque du paiement de la facture ${x.piece}, ou preuve du paiement par un tiers` } });
    const src = String(x.source || '');
    if (src.startsWith('408-')) for (const s of statuts) if (s.quoi === `408 ${src.slice(4)}` && s.statut === 'prouve') { s.statut = 'a-prouver'; s.raison = raison; }
    change = true;
  }
  if (change) recompter(j);
}

/**
 * Lot chelsy-regl (fiche docs/lancements/LOT-chelsy-regl.json, relue « pro ») : une ligne de banque « à prouver » qui paie (débit de la
 * contrepartie) un compte de config (reglements.comptes, ex. fournisseurs, État) est reliée à UNE dette déjà prouvée du même compte et
 * du même auxiliaire (obligatoire pour reglements.aux_obligatoire), au centime : à-nouveau du FEC de N-1 ou crédit d'une OD prouvée
 * (factures lues par programme), daté au plus tard le jour du paiement. Candidat unique des deux côtés : un seul crédit et un seul débit
 * de ce compte, auxiliaire et montant dans l'exercice ; sinon la ligne reste « à prouver » avec la raison. Seules les lignes dont la
 * raison est celle du classement sont candidates (une raison posée par le journal n'est jamais écrasée). Jamais d'addition de crédits.
 * Lettrage de la jambe : celui du crédit (OD), sinon « AN-<compte>[-<auxiliaire>] » ; l'à-nouveau n'est pas modifié.
 * @param {any} j journal construit @param {{ comptes?: string[], aux_obligatoire?: string[] }} R @param {Map<string, string | null>} raisons
 * @param {(compte: string, aux: string | null, montant: number) => boolean} [ambigu] lot ouverture-societes-1 : une autre dette, hors du journal, peut-elle être payée ?
 */
export function relierReglements(j, R, raisons, ambigu = () => false) {
  const comptes = new Set((R.comptes || []).map(String)), oblig = new Set((R.aux_obligatoire || []).map(String));
  const MULTI = 'plusieurs crédits ou débits du même montant';
  /** @type {Map<string, any[]>} */ const credits = new Map(), debits = new Map();
  const cle = (/** @type {any} */ y, /** @type {number} */ m) => `${y.compte}|${y.aux || ''}|${m}`;
  const ajouter = (/** @type {Map<string, any[]>} */ t, /** @type {string} */ k, /** @type {any} */ v) => { const l = t.get(k) || []; l.push(v); t.set(k, l); };
  for (const x of j.ecritures) for (const y of x.lignes) if (comptes.has(String(y.compte))) {
    if (y.credit > 0) ajouter(credits, cle(y, y.credit), { x, y });
    if (y.debit > 0) ajouter(debits, cle(y, y.debit), { x, y });
  }
  let change = false;
  for (const x of j.ecritures) {
    if (x.origine !== 'banque' || x.lignes.length !== 2) continue;
    const y = x.lignes[1];
    if (y.statut !== 'a-prouver' || !(y.debit > 0) || y.credit || !comptes.has(String(y.compte))) continue;
    if (y.raison !== (raisons.get(String(x.source)) || 'à prouver')) continue;
    if (oblig.has(String(y.compte)) && !y.aux) continue;
    const cs = credits.get(cle(y, y.debit)) || [], ds = debits.get(cle(y, y.debit)) || [];
    if (!cs.length) continue;
    if (cs.length !== 1 || ds.length !== 1) { y.raison = `${y.raison} ; ${MULTI}`; change = true; continue; }
    const c = cs[0];
    if (!(c.x.origine === 'ouverture' || c.x.origine === 'od') || !(c.y.statut === 'prouve' || (c.x.origine === 'ouverture' && c.y.statut === REPRIS)) || !(c.x.date <= x.date)) continue;
    if (ambigu(String(y.compte), y.aux || null, y.debit)) { y.raison = `${y.raison} ; ${RAISON_REGLEMENT}`; change = true; continue; } // lot ouverture-societes-1
    y.statut = 'reliee'; y.raison = null; y.preuve = `${c.x.num} ${c.x.piece}`;
    y.lettrage = c.y.lettrage || (c.x.origine === 'ouverture' ? `AN-${y.compte}${y.aux ? `-${y.aux}` : ''}` : String(c.x.num));
    change = true;
  }
  if (change) recompter(j);
}

/**
 * Comparaison compte par compte au grand livre du cabinet (le cabinet n'est jamais le juge : il est « à comparer »).
 * @param {any} j journal @param {{ totaux: Record<string, { debit: number, credit: number, solde: number }>, ecritures?: { egaux?: string[] } } | null} gl @param {any} cfg
 * @param {Set<string>} [aProuver] comptes (de l'appli ou du grand livre) rendus « à prouver » par un statut
 */
/**
 * Lot chelsy-pv-sci3-4 : motif d'une ligne de comparaison par une quote-part de perte LUE (opts.pertesLues : { quote_part, date, fait,
 * cc: comptes du compte courant de la SCI en config, charge, statuts }) : ligne du compte courant (écart appli − grand livre = − quote-part)
 * ou de la charge (= quote-part), au centime ; une seule perte lue doit tenir ; sinon null. Aucun montant calculé : valeur imprimée du fait.
 * @param {string} g @param {{ appli: string[], solde: number }} a @param {{ solde: number }} c @param {Record<string, string>} vers @param {any} opts
 */
function motifPerte(g, a, c, vers, opts) {
  const ps = opts && Array.isArray(opts.pertesLues) ? opts.pertesLues : [];
  const nus = a.appli.map((x) => String(x).split('/')[0]);
  const ok = ps.filter((/** @type {any} */ p) => {
    if (!Number.isInteger(p.quote_part) || p.quote_part >= 0) return false;
    const cc = (p.cc || []).map(String), ch = String(p.charge);
    const estCc = cc.includes(g) || nus.some((x) => cc.includes(x)), estCh = g === ch || g === String(vers[ch] || '') || nus.includes(ch);
    if (estCc === estCh) return false;
    return a.solde - c.solde === (estCc ? -p.quote_part : p.quote_part);
  });
  return ok.length === 1 ? motifPerteLue(ok[0]) : null;
}

export function comparer(j, gl, cfg, aProuver = new Set(), /** @type {any} */ opts = null) {
  if (!gl) return { lignes: [], egaux: 0, ecarts: 0, sansCause: 0, absent: true };
  const vers = cfg.correspondance || {}; // compte de l'appli → compte du grand livre (même compte si absent)
  const causes = cfg.causes || {}; // compte du grand livre → { cause, article }
  /** @type {Map<string, { gl: string, appli: string[], debit: number, credit: number, solde: number, statut: string }>} */ const m = new Map();
  for (const [c, b] of Object.entries(j.balance)) {
    const g = vers[c] || c;
    const x = m.get(g) || { gl: g, appli: /** @type {string[]} */ ([]), debit: 0, credit: 0, solde: 0, statut: 'prouve' };
    x.appli.push(c); x.debit += b.debit; x.credit += b.credit; x.solde += b.solde; x.statut = pire(x.statut, b.statut);
    m.set(g, x);
  }
  // auxiliaires de l'appli comparés aux comptes auxiliaires du grand livre (non numériques)
  for (const [c, t] of Object.entries(j.auxiliaires || {})) for (const [a, v] of Object.entries(t)) {
    if (!(cfg.comparer_aux || []).includes(c)) continue; // auxiliaires du grand livre : comptes de tiers listés en config seulement
    const g = (cfg.aux_gl || {})[a] || a;
    const x = m.get(g) || { gl: g, appli: /** @type {string[]} */ ([]), debit: 0, credit: 0, solde: 0, statut: 'prouve' };
    x.statut = pire(x.statut, j.balance[c] ? j.balance[c].statut : 'a-prouver'); // auxiliaire : statut du compte parent
    x.appli.push(`${c}/${a}`); x.debit += /** @type {any} */ (v).debit; x.credit += /** @type {any} */ (v).credit; x.solde += /** @type {any} */ (v).solde;
    m.set(g, x);
  }
  // lot FCI-B3-33-1d-2 (option ouverture.an_solde_nul) : compte de bilan absent de l'appli dont le grand livre n'a QUE des à-nouveaux
  // détaillés (journal d'ouverture réglé, 1er jour de l'exercice) de solde nul, Σ des écritures = total imprimé (compte « égal » du jeu
  // du grand livre : aucune écriture refusée), FEC N-1 rangé et aucun à-nouveau de l'appli (solde de clôture N-1 nul)
  const anSoldeNul = (/** @type {string} */ g, /** @type {any} */ a, /** @type {any} */ c) => {
    if (!opts || !cfg.ouverture || cfg.ouverture.an_solde_nul !== true || !Array.isArray(opts.ecrituresGl) || opts.fecRange !== true) return false;
    if (a.appli.length || c.solde !== 0 || c.debit !== c.credit || !(c.debit > 0) || !/^[1-5]\d/.test(g) || (opts.anAppli && opts.anAppli.has(g))) return false;
    if (!((gl.ecritures && gl.ecritures.egaux) || []).includes(g)) return false;
    const es = opts.ecrituresGl.filter((/** @type {any} */ x) => String(x.compte) === g);
    return es.length > 0 && es.every((/** @type {any} */ x) => x.journal === cfg.ouverture.code && x.date === `${opts.an}-01-01`)
      && es.reduce((s, /** @type {any} */ x) => s + x.debit, 0) === c.debit && es.reduce((s, /** @type {any} */ x) => s + x.credit, 0) === c.credit;
  };
  const reprisCabinet = new Set(j.ecritures.flatMap((/** @type {any} */ x) => x.lignes.filter((/** @type {any} */ y) => y.statut === 'repris-cabinet' && (y.debit || y.credit)).flatMap((/** @type {any} */ y) => y.aux ? [`${y.compte}/${y.aux}`, String(y.compte)] : [String(y.compte)])));
  /** @type {any[]} */ const lignes = [];
  for (const g of [...new Set([...m.keys(), ...Object.keys(gl.totaux)])].sort()) {
    const a = m.get(g) || { gl: g, appli: [], debit: 0, credit: 0, solde: 0, statut: 'prouve' }, c = gl.totaux[g] || { debit: 0, credit: 0, solde: 0 };
    // lot FCI-B3-34-8 : compte touché par des mouvements repris du grand livre du cabinet : l'égalité serait une copie, jamais « égal »
    // (auxiliaire : seulement celui qui a une jambe reprise ; cause « repris-cabinet » seulement à montants égaux, sinon l'écart garde sa cause)
    const repris = a.appli.some((x) => reprisCabinet.has(x));
    const memes = a.debit === c.debit && a.credit === c.credit && a.solde === c.solde;
    const egal = !repris && memes;
    // cause « explique » d'un compte : seulement si l'écart de solde vaut exactement les OD de la règle citée (source qui commence
    // par k.od) sur les comptes de l'appli de ce compte ; sinon la cause ne s'applique pas
    const k = causes[g];
    const odSolde = k && k.od ? j.ecritures.filter((/** @type {any} */ x) => String(x.source).startsWith(k.od)).reduce((t, /** @type {any} */ x) => t + x.lignes.filter((/** @type {any} */ y) => a.appli.includes(y.compte)).reduce((u, /** @type {any} */ y) => u + y.debit - y.credit, 0), 0) : null;
    const odProuve = !!k && !!k.od && j.ecritures.filter((/** @type {any} */ x) => String(x.source).startsWith(k.od)).every((/** @type {any} */ x) => x.lignes.every((/** @type {any} */ y) => y.statut === 'prouve'));
    // lot chelsy-notaire-v5 : conditions en plus d'une cause (toutes celles écrites doivent tenir) : si_od = une OD de l'appli dont la
    // source commence par ce texte existe ; gl_nul = solde du grand livre nul ; garde_exacte = solde du grand livre − solde de l'appli =
    // somme gardée par le notaire (non nulle), au centime ; solde_imprime = solde de l'appli = −(débit − crédit imprimés du dernier
    // relevé), signé ; ces deux montants viennent du seul calcul des frais du notaire (opts.notaire), sinon la cause ne tient pas ;
    // prouve_comptes = seules les lignes des comptes de l'appli de ce compte doivent être prouvées (od)
    const odsDe = (/** @type {string} */ p) => j.ecritures.filter((/** @type {any} */ x) => String(x.source).startsWith(p));
    const nt = opts && opts.notaire && Number.isInteger(opts.notaire.garde) && Number.isInteger(opts.notaire.solde_imprime) ? opts.notaire : null;
    const condOk = !!k && (!k.si_od || odsDe(k.si_od).length > 0) && (!k.gl_nul || c.solde === 0) && (!k.meme_solde || (a.appli.length > 0 && a.solde === c.solde)) // lot chelsy-sci-compte-2 : présentation seulement
      && (!k.garde_exacte || (!!nt && nt.garde !== 0 && c.solde - a.solde === nt.garde))
      && (!k.solde_imprime || (!!nt && a.solde === -nt.solde_imprime));
    const odProuveIci = !!k && !!k.od && odsDe(k.od).every((/** @type {any} */ x) => x.lignes.filter((/** @type {any} */ y) => a.appli.includes(y.compte)).every((/** @type {any} */ y) => y.statut === 'prouve'));
    const kOk = condOk && (k.od ? (k.prouve_comptes ? odProuveIci : odProuve) && odSolde !== 0 && a.solde - c.solde === odSolde : true);
    const ap = a.statut === 'a-prouver' || aProuver.has(g) || a.appli.some((x) => aProuver.has(x.split('/')[0]));
    // solde égal, mouvements différents (le cabinet extourne puis repasse, l'appli solde directement) : règle fixe « solde-egal »,
    // seulement pour un compte prouvé ; la liasse ne reprend que les soldes
    const deuxCotes = a.appli.length > 0 && !!gl.totaux[g]; // un compte absent d'un côté n'est jamais « solde-egal » (flux manquant)
    // lot FCI-78-br-releve-1 (avis M3, M4, M9) : lignes du compte listées à part (mode relevé) : cause « sans-releve-lu » après « explique »,
    // avant « a-prouver », seulement si l'écart vaut au centime ces lignes ; nombre de lignes à part écrit sur la ligne
    const sansReleve = opts && opts.aPart ? causeSansReleve(g, a, c, opts.aPart) : { cause: null, nombre: 0 };
    const cause = egal ? null : repris && memes ? 'repris-cabinet' : kOk ? k.cause : sansReleve.cause ? sansReleve.cause : ap ? 'a-prouver' : deuxCotes && a.solde === c.solde ? 'solde-egal' : anSoldeNul(g, a, c) ? 'an-solde-nul' : null;
    // lot chelsy-pv-sci3-4 : motif LU d'un écart déjà « a-prouver » : quote-part de perte lue au PV rangé (perte_lue du statut de la SCI),
    // égale au centime, signe compris, à l'écart de la ligne du compte courant de la SCI (config) ou de la charge (correspondance comprise)
    const motif = cause === 'a-prouver' ? motifPerte(g, a, c, vers, opts) : null;
    lignes.push({ gl: g, appli: a.appli, appli_debit: a.debit, appli_credit: a.credit, appli_solde: a.solde, gl_debit: c.debit, gl_credit: c.credit, gl_solde: c.solde, egal, cause, article: !egal && kOk ? k.article || null : null, statut: ap ? 'a-prouver' : a.statut, ...(motif ? { motif } : {}), ...(sansReleve.nombre ? { lignes_a_part: sansReleve.nombre } : {}) });
  }
  // résultat AVANT IS (produits − charges des classes 6 et 7, hors 695 et 699) : appli et grand livre (feuille de route 37)
  const avantIs = (/** @type {Record<string, { solde: number }>} */ t) => Object.entries(t).filter(([c]) => /^[67]\d{3,}$/.test(c) && !/^69[59]/.test(c)).reduce((x, [, v]) => x - v.solde, 0);
  const resultat = { appli: avantIs(j.balance), gl: avantIs(gl.totaux) };
  // lot C2-37f : cause de l'écart du résultat avant IS = somme exacte des écarts des comptes de résultat (classes 6 et 7, hors 695 et
  // 699), chacun avec sa cause ; sinon aucune cause (« écart sans cause »). Feuille de route, action 37 : « résultat AVANT IS … égal ou
  // écart avec cause ».
  const ecartsResultat = lignes.filter((l) => /^[67]\d{3,}$/.test(l.gl) && !/^69[59]/.test(l.gl) && !l.egal && l.appli.every((/** @type {string} */ x) => /^[67]\d{3,}$/.test(x) && !/^69[59]/.test(x)))
    .map((l) => ({ compte: l.gl, ecart: -(l.appli_solde - l.gl_solde), cause: l.cause }));
  const sommeEcarts = ecartsResultat.reduce((t, x) => t + x.ecart, 0);
  // un écart sans cause qui touche un compte de résultat (ligne mêlée à une autre classe par correspondance) interdit toute cause
  const resultatTouche = (/** @type {string} */ c) => /^[67]\d{3,}$/.test(c) && !/^69[59]/.test(c);
  const horsSomme = lignes.some((l) => !l.egal && !l.cause && (resultatTouche(l.gl) || l.appli.some((/** @type {string} */ x) => resultatTouche(x.split('/')[0]))));
  const causeResultat = resultat.appli === resultat.gl ? null : !horsSomme && ecartsResultat.length && sommeEcarts === resultat.appli - resultat.gl && ecartsResultat.every((x) => x.cause) ? 'ecarts-des-comptes' : null;
  return { lignes, egaux: lignes.filter((l) => l.egal).length, ecarts: lignes.filter((l) => !l.egal).length, sansCause: lignes.filter((l) => !l.egal && !l.cause).length, resultat_avant_is: { ...resultat, egal: resultat.appli === resultat.gl, cause: causeResultat, ecarts_comptes: resultat.appli === resultat.gl ? [] : ecartsResultat, statut: lignes.filter((l) => /^[67]/.test(l.gl)).reduce((t, l) => pire(t, l.statut), 'prouve') }, absent: false,
    ...(opts && opts.aPart ? { lignes_sans_releve: opts.aPart } : {}) }; // lot FCI-78-br-releve-1 (avis M9) : même liste que le journal, recopiée
}
