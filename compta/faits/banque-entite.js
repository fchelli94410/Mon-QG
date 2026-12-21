// Lot FCI-31a (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-action-31.md relu « pro », feuille de route action 31) :
// statut de CHAQUE ligne de banque de l'exercice d'une entité autre que LMNP (FCI…), rangé en JEU « classement-<entité> »
// (api/_faits.js). Population = lignes du journal de banque (compta_lignes) des relevés du jeu « releves-<entité> », datées de
// l'exercice. Une ligne = une entrée, un seul statut dans une liste fermée :
//   « reliee »     : preuve au centime dans la base (virement entre deux comptes de l'entité, les deux jambes lues) ;
//   « annulee »    : virement rejeté et son annulation (même compte, montants opposés, ≤ VIREMENT_J jours, même objet imprimé nommant un destinataire, ou mot du tiers commun sur la 1re ligne) ;
//   « a-prouver »  : tout le reste, avec sa raison (table RAISONS, fermée, par famille de preuve du plan).
// Règles : config/classement-entites.json (LA fonction classer de compta/preuves/classement.js, première règle qui gagne).
// Appariements : LA fonction apparierVirements, appelée une fois par famille, dans l'ordre 9 → 8 → 6/10/11 (une ligne prise par
// une famille n'est plus candidate). Les familles 6/10/11 restent « nature non prouvée » même avec une jambe en face dans un
// autre compte suivi (nécessaire, pas suffisant) : la jambe est seulement notée. Fonctions pures, aucune lecture réseau.
import { createRequire } from 'node:module';
import { cleJeu, cleFin } from '../../api/_faits.js';
import { classer, apparierVirements, sansPied, VIREMENT_J } from '../preuves/classement.js';
import { empreinteConfig } from './classement.js';

const req = createRequire(import.meta.url);
/** @type {{ entites: Record<string, any> }} */
const REGLES = req('../../config/classement-entites.json');

export const VERSION_BANQUE_ENTITE = 'banque-entite-1';
export const STATUTS = ['reliee', 'annulee', 'a-prouver'];
export const COLONNES = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];

/** raison « à prouver » de chaque famille de preuve (plan action 31) ; une famille hors table = erreur de config (test) */
export const RAISONS = {
  1: 'échéance de prêt : tableau d\'amortissement non lu (lot 31b)',
  2: 'frais bancaires : e-relevé de factures non relié (lot 31b)',
  3: 'Urssaf : échéancier ou avis non relié (lot 31e)',
  4: 'prévoyance ou retraite : appel de cotisation non relié (lot 31e)',
  5: 'impôt : avis ou déclaration non relié (lot 31e)',
  6: 'nature non prouvée : loyer du bureau, convention et quittance à relier (lot 31b)',
  7: 'note de frais : justificatifs du mois non reliés (lot 31c)',
  8: 'virement entre comptes de l\'entité sans jambe en face au centime',
  9: 'annulation sans virement rejeté en face au centime',
  10: 'nature non prouvée : avance entre sociétés, convention ou reconnaissance à relier (lot 31e)',
  11: 'nature non prouvée : virement au gérant, décision ou compte courant à relier (lot 31e)',
  12: 'vente : facture émise non reliée (lot 31d)',
  13: 'intérêts : avis de crédit non relié (lot 31b)',
  14: 'titres : avis d\'opéré non relié (lot 31b)',
  15: 'fournisseur ou chèque : facture non reliée (lot 31e)'
};
const SANS_REGLE = 'aucune règle écrite ne couvre ce libellé (rien par défaut)';
/** mots qui ne désignent pas un tiers : jamais « mot commun » d'une annulation */
const VIDES = new Set(['annul', 'virement', 'vir', 'inst', 'vers', 'web', 'rejet', 'prlv', 'sepa', 'avis', 'fact', 'sas', 'sarl', 'eurl', 'sasu', 'sci', 'ste', 'societe', 'des', 'les', 'pour']);
const mots = (/** @type {string} */ l, /** @type {Set<string>} */ hors = new Set()) => new Set(sansPied(String(l)).split('|')[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter((m) => m.length >= 3 && !VIDES.has(m) && !hors.has(m) && !/^\d+$/.test(m)));

/** objet imprimé d'un virement sans date de valeur, « Annul. » ni « Virement » : « Annul. Vir Inst vers X » = « Virement Vir Inst vers X » */
const objet = (/** @type {string} */ l) => sansPied(String(l)).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^\d\d\.\d\d\s+/, '').replace(/^annul\.?\s*/, '').replace(/^virement\s+/, '')
  .split('|').map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => /[a-z]/.test(x)).join(' | ');
/** l'objet désigne un destinataire : au moins un mot hors mots génériques (VIDES) ; le nom de l'entité compte (virement vers elle-même) */
const objetNomme = (/** @type {string} */ o) => mots(o).size > 0;

/** règles de l'entité (null si l'entité n'a pas de règles) @param {string} entite */
export const reglesDe = (entite) => REGLES.entites[entite] || null;
/** nom du jeu d'une entité (MOT de api/_faits.js) @param {string} entite */
export const nomJeuClassement = (entite) => `classement-${String(entite).toLowerCase()}`;

/**
 * Statut de chaque ligne de l'exercice.
 * @param {{ an: number, lignes: { id: string, compte: string, date: string, montant: number, libelle: string }[],
 *   autres?: { id: string, compte: string, date: string, montant: number, libelle: string }[], cfg: { regles: any[] } }} e
 *   lignes : journal de banque des comptes de l'entité (dates hors exercice permises : jambes d'un virement à cheval) ;
 *   autres : lignes de l'exercice des AUTRES comptes suivis (jambes en face des familles 6/10/11, jamais une preuve)
 */
export function jugerBanqueEntite({ an, lignes, autres = [], cfg }) {
  const hors = new Set((/** @type {any} */ (cfg).motsNonTiers || []).map((/** @type {string} */ m) => m.toLowerCase().replace(/[^a-z0-9]/g, '')));
  const it = lignes.map((l) => {
    const k = classer(l, cfg);
    const r = k.regle ? cfg.regles.find((x) => x.id === k.regle) : null;
    return { id: l.id, compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, annee: String(l.date).startsWith(`${an}`), regle: k.regle, type: k.categorie ? k.categorie.type : null, famille: r ? r.famille : null };
  });
  const pris = new Set(), statut = new Map(), enFace = new Map();
  // famille 9 : annulation ↔ virement rejeté, même compte, et soit même objet imprimé (libellé entier sans pied, au moins un mot
  // qui nomme le destinataire), soit un mot du tiers commun sur la 1re ligne (hors mots génériques et nom de l'entité, config motsNonTiers) ; débits ET crédits de l'exercice partent
  const p9 = apparierVirements(it, { predicat: (x, y) => x.compte === y.compte && (x.famille === 9) !== (y.famille === 9) && ((objet(x.libelle) === objet(y.libelle) && objetNomme(objet(x.libelle))) || [...mots(x.libelle, hors)].some((m) => mots(y.libelle, hors).has(m))), depart: 'tous', ordre: 'paires', pris });
  for (const [i, k] of p9) { statut.set(i, 'annulee'); statut.set(k, 'annulee'); }
  // famille 8 : deux jambes de type interne sur deux comptes de l'entité
  const p8 = apparierVirements(it, { predicat: (x, y) => x.famille === 8 && y.famille === 8 && x.compte !== y.compte, depart: 'debits', ordre: 'paires', pris });
  for (const [i, k] of p8) { statut.set(i, 'reliee'); statut.set(k, 'reliee'); }
  // familles 6/10/11 : jambe en face dans un autre compte suivi (notée, jamais une preuve de la nature)
  const n = it.length;
  const tous = [...it, ...autres.map((a) => ({ id: a.id, compte: a.compte, date: a.date, montant: a.montant, libelle: a.libelle, annee: false, famille: null, autre: true }))];
  const p6 = apparierVirements(tous, { predicat: (x, y) => [6, 10, 11].includes(x.famille) && !x.autre && !!y.autre, depart: 'tous', ordre: 'paires', pris });
  for (const [i, k] of p6) if (i < n) enFace.set(i, tous[k].compte);
  const out = [];
  for (const [i, x] of it.entries()) {
    if (!x.annee) continue;
    const s = statut.get(i) || 'a-prouver';
    let raison = null;
    if (s === 'a-prouver') {
      raison = x.famille === null ? SANS_REGLE : /** @type {Record<number, string>} */ (RAISONS)[x.famille];
      if (x.famille === 8 && x.montant > 0) raison += ' (seuls les débits de l\'exercice cherchent leur jambe : un débit hors exercice reste à prouver)';
      if ([6, 10, 11].includes(/** @type {number} */ (x.famille))) raison += enFace.has(i) ? ` ; ligne de montant opposé trouvée (${enFace.get(i)}), candidate non prouvée` : ' ; aucune ligne de montant opposé lue dans les autres comptes suivis (relevés de ces comptes non jugés ici)';
    }
    out.push({ id: x.id, compte: x.compte, date: x.date, montant: x.montant, libelle: String(x.libelle).slice(0, 200), regle: x.regle, type: x.type, famille: x.famille, statut: s, raison, en_face: enFace.get(i) || null });
  }
  out.sort((a, b) => a.id.localeCompare(b.id));
  /** @type {Record<string, { lignes: number, montant: number }>} */ const parStatut = Object.fromEntries(STATUTS.map((s) => [s, { lignes: 0, montant: 0 }]));
  for (const l of out) { parStatut[l.statut].lignes++; parStatut[l.statut].montant += l.montant; }
  return { lignes: out, parStatut, total: out.length, sansRegle: out.filter((l) => l.regle === null).length };
}

/**
 * Jeu « classement-<entité> » de l'exercice (et sa fin), calculé sur les lignes du journal de banque.
 * @param {string} entite @param {number} an @param {{ lignes: any[], autres?: any[], releves: string }} e releves = clé du jeu « releves-<entité> » lu
 * @param {Date} maintenant
 */
export function jeuBanqueEntite(entite, an, e, maintenant) {
  const cfg = reglesDe(entite);
  if (!cfg) throw new Error('entité sans règles de classement');
  const j = jugerBanqueEntite({ an, lignes: e.lignes, autres: e.autres || [], cfg });
  const nom = nomJeuClassement(entite);
  const contenu = {
    regle: `classement des lignes de banque d'une entité : règles de config/classement-entites.json (première qui gagne) ; appariement au centime à ${VIREMENT_J} jours au plus par apparierVirements, une fois par famille dans l'ordre 9 (annulation, même compte, même objet imprimé nommant un destinataire ou mot du tiers commun sur la 1re ligne) → 8 (deux comptes de l'entité) → 6/10/11 (jambe en face dans un autre compte suivi, notée seulement) ; statut fermé reliee / annulee / a-prouver + raison de la famille`,
    version_code: VERSION_BANQUE_ENTITE,
    entite, config_sha: empreinteConfig(cfg), releves: e.releves,
    colonnes: COLONNES, lignes: j.lignes.map((l) => COLONNES.map((c) => /** @type {any} */ (l)[c] ?? null)),
    compteurs: { lignes: j.total, sans_regle: j.sansRegle, ...Object.fromEntries(STATUTS.map((s) => [s, j.parStatut[s].lignes])) },
    montants: Object.fromEntries(STATUTS.map((s) => [s, j.parStatut[s].montant])),
    complet: j.parStatut['a-prouver'].lignes === 0
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu(nom, an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin(nom, an, maintenant), { jeu: jeu[0], version_code: VERSION_BANQUE_ENTITE, lignes: j.total, a_prouver: j.parStatut['a-prouver'].lignes }]);
  return { jeu, fin, juge: j };
}
