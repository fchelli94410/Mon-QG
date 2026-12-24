// Lots FCI-B2-1a-1 et B2-1a-2 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-1.md relu « pro ») : jeu « inventaire-<entité> »
// = pièces des journaux du cabinet listés en config (inventaire, OD) (compta/faits/inventaire-entite.js), calculé depuis les écritures du grand livre déjà
// rangées en faits (lecteur gl-entite-v2), à chaque rangement du grand livre (op piecesentite, sorte gl), aussi quand il est « déjà
// rangé ». Aucun document relu. Lot B2-1b-1 : intérêts courus prouvés par les ICNE des relevés annuels déjà rangés (icneDe). Lot B2-3-1 : pièces d'achat et de vente de titres prouvées par l'historique du compte-titres (titresDe). Réponse en comptes seulement (journal public du robot).
import { cleJeu, cleFin } from './_faits.js';
import { inventaireEntite, VERSION_INVENTAIRE } from '../compta/faits/inventaire-entite.js';
import { grandsLivresEnDoute } from '../compta/faits/pieces-entite.js';
import { reglesDe } from '../compta/faits/banque-entite.js';
import { empreinteConfig } from '../compta/faits/classement.js';
import { annuelsControles } from './_compta_faits_documents.js';
import { LIASSE_IS } from './_config.js';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const JOURNAL = req('../config/journal-entites.json');

export const nomJeuInventaire = (/** @type {string} */ entite) => `inventaire-${String(entite).toLowerCase()}`;

/**
 * @param {number} an @param {string} entite
 * @param {{ faits: any, lus: { faits: [string, any][] }[], gl: any, maintenant?: Date }} d
 * @returns {Promise<null | { ok: boolean, erreurs: string[], compteurs?: Record<string, number>, ecrites?: number }>} null si l'entité n'a pas de réglage d'inventaire
 */
export async function rangerInventaireEntite(an, entite, d) {
  const cfg = reglesDe(entite);
  if (!cfg || !cfg.inventaire) return null;
  const doute = grandsLivresEnDoute(d.gl); // lot VR-1 : jamais les écritures de deux grands livres additionnées
  if (doute) return { ok: false, erreurs: [doute] };
  /** @type {any[]} */ const ecritures = [];
  let refus = 0;
  for (const { faits } of d.lus) for (const [, v] of faits) {
    if (!v.champs || v.champs.etiquette !== 'ecriture') continue;
    if (v.champs.refus) { refus++; continue; }
    ecritures.push({ compte: v.reference, date: v.date || null, piece: v.champs.piece || null, journal: v.champs.journal || null, libelle: v.libelle_imprime || '', debit: v.champs.debit, credit: v.champs.credit });
  }
  const ec = (d.gl && d.gl.ecritures) || { a_prouver: [] };
  // lot B2-3-1 : relevés annuels contrôlés lus une fois pour toutes les preuves de rubrique (ICNE, titres)
  const annuels = cfg.inventaire.rubriques.some((/** @type {any} */ x) => x.preuve) || (cfg.inventaire.soldes && (cfg.inventaire.soldes.preuve || cfg.inventaire.soldes.plusValue)) ? await annuelsControles(an, entite, d.faits) : [];
  const conventions = conventionsDe(cfg.inventaire, annuels);
  const icne = icneDe(an, cfg.inventaire, annuels);
  const titres = titresDe(an, cfg.inventaire, annuels);
  const cessions = cessionsDe(an, cfg.inventaire, annuels);
  const fecN1 = await fecDe(an - 1, entite, d.faits);
  // lot FCI-32ter-1 : plaquette N-1 du cabinet (jeu liasse-<entité> N-1) si le réglage pieces.<E>.liasse_precedente existe
  const avecLiasse = !!(JOURNAL.pieces && JOURNAL.pieces[entite] && JOURNAL.pieces[entite].liasse_precedente);
  const liasseN1 = avecLiasse ? await d.faits.jeuActif(`liasse-${String(entite).toLowerCase()}`, an - 1) : null;
  const r = inventaireEntite({ an, ecritures, refus, comptesTotalLu: Object.keys((d.gl && d.gl.totaux) || {}),
    ecartsGl: ec.a_prouver.filter((/** @type {string} */ s) => /Σ des écritures ≠ total imprimé/.test(s)).length, cfg: cfg.inventaire, icne, titres, fecN1: fecN1 && fecN1.lignes, ...(avecLiasse ? { liasseN1: liasseN1 ? liasseN1.valeur : null, reglesLiasse: LIASSE_IS } : {}), totauxGl: (d.gl && d.gl.totaux) || null, conventions, cessions });
  if (r.erreurs.length) return { ok: false, erreurs: r.erreurs, compteurs: r.compteurs };
  const nom = nomJeuInventaire(entite);
  // lot VR-1d : gl_docs = grand livre d'où vient l'inventaire ; le journal ne le reprend qu'avec ce grand livre (raisonInventaireEcarte)
  const contenu = {
    regle: 'pièces des journaux du cabinet listés (config › inventaire.journaux : inventaire, OD) lues au grand livre du cabinet (écritures, lecteur gl-entite-v2 puis v3 avec libellés des comptes) : rubrique par compte exact (config › inventaire.rubriques), pièce sans compte listé « hors rubrique : à classer » ; rubrique avec action ouverte de la feuille : raison « traitée aussi en action … » ; pièce du 1er jour de l\'exercice = extourne comparée aux écritures entières du 31/12 N-1 du FEC du cabinet (jeu fec-<entité> N-1 : « conforme » ou « sans écriture d\'origine », jamais prouvée ; FEC absent : « non vérifiée », ou erreur (jeu non rangé, robot rouge) si l\'entité compare ses à-nouveaux) ; à-nouveaux (config inventaire.aNouveaux) comparés au bilan de clôture avant répartition du FEC N-1, PCG art. 112-2 : « conforme » ou raison, jamais prouvés ; « prouvee » seulement par la preuve d\'une rubrique (intérêts courus : ensembles des ICNE imprimés au 31/12 des relevés annuels contrôlés = débits du compte = crédits de la contrepartie, une seule pièce de clôture dans l\'exercice ; titres : une opération de l\'historique contrôlé du compte-titres de même date, type, frais et net par pièce d\'achat ou de vente, prix unitaire et compte de frais non validés, en notes) ; soldes de l\'exigence 32 quater (config inventaire.soldes) : total imprimé contrôlé par Σ des écritures ; compte courant prouvé par le rapport spécial des conventions contrôlé de la société liée (lien lu des deux côtés : mots du libellé du compte dans la dénomination du rapport, une seule phrase de solde au nom de l\'entité, créditeur = solde débiteur de l\'entité, au centime, REFERENCE règle 16), sinon à prouver avec l\'état de sa pièce ; produit de cession de titres (soldes.plusValue) prouvé par le relevé annuel des cessions contrôlé et l\'historique du compte-titres (cession = vente un pour un, coût = un achat de l\'exercice, solde = gains imprimés + frais des opérations cédées, compte titres soldé, pièces du compte titres prouvées) ; intérêts de comptes courants (rubrique à preuve interets-conventions, soldes.interets) prouvés par les intérêts imprimés pour l\'entité dans les rapports des conventions contrôlés (pièce du 31/12, une ligne par société nommée au libellé = intérêts imprimés au centime, aucune autre écriture des deux comptes, solde = Σ des intérêts imprimés, intérêts imprimés sans écriture : à vérifier) ; montants « lu-cabinet », jamais repris pour le journal de l\'appli',
    version_code: VERSION_INVENTAIRE, entite, gl_docs: (d.gl && d.gl.docs) || [], fec_n1: fecN1 ? fecN1.jeu : null, ...(avecLiasse ? { liasse_n1: liasseN1 ? liasseN1.cle : null } : {}), config_sha: empreinteConfig({ inventaire: cfg.inventaire }), pieces: r.pieces, ...(r.aNouveaux ? { a_nouveaux: r.aNouveaux } : {}), ...(r.liasseN1 ? { liasse_n1_cases: r.liasseN1 } : {}), ...(r.soldes ? { soldes: r.soldes } : {}), ...(r.titresAppli ? { titresAppli: r.titresAppli } : {}), ...(r.plusValueAppli ? { plusValueAppli: r.plusValueAppli } : {}), compteurs: r.compteurs,
  };
  const actif = await d.faits.jeuActif(nom, an);
  const jeu = /** @type {[string, any]} */ ([cleJeu(nom, an, contenu), contenu]);
  const ecrites = actif && actif.cle === jeu[0] ? 0 : (await d.faits.ajouter([jeu, [cleFin(nom, an, d.maintenant || new Date()), { jeu: jeu[0], version_code: VERSION_INVENTAIRE, compteurs: r.compteurs }]])).ecrites;
  return { ok: true, erreurs: [], compteurs: r.compteurs, ecrites, ...(r.liasseN1 ? { liasseN1: { lue: r.liasseN1.lue, raison: r.liasseN1.raison } } : {}) };
}

/**
 * Lot VR-1d : l'inventaire rangé vient-il du grand livre employé par le journal ? Un inventaire en échec ne range rien : l'ancien reste
 * actif, et il ne doit pas compléter un autre grand livre.
 * @param {any} inventaire contenu du jeu « inventaire-<e> » @param {any} gl contenu du jeu « gl-<e> »
 * @returns {string | null} raison de ne pas le reprendre, ou null s'il peut être repris
 */
export function raisonInventaireEcarte(inventaire, gl) {
  const seul = (/** @type {any} */ l) => (Array.isArray(l) && l.length === 1 && l[0] && typeof l[0] === 'string' ? l[0] : null);
  const employe = seul(gl && gl.docs), source = seul(inventaire && inventaire.gl_docs);
  if (!employe) return 'inventaire rangé sans grand livre de l\'exercice : pas repris';
  if (!source) return 'inventaire rangé qui ne dit pas de quel grand livre il vient : pas repris';
  return source === employe ? null : 'inventaire rangé tiré d\'un autre grand livre que celui de l\'exercice : pas repris';
}

/**
 * Lot FCI-B2-1b-1 : ICNE imprimés au 31/12 de l'exercice par les relevés annuels CONTRÔLÉS des entrées de la preuve « icne »
 * (api/_compta_faits_documents.js › annuelsControles : un seul document contrôlé de l'exercice, faits déjà rangés, aucune relecture).
 * Entrée sans document contrôlé, contrat sans ICNE ou sans date de fin lue, fin ≠ 31/12 : entrée manquante (bloque la preuve).
 * ICNE imprimé à 0 : exclu (aucune écriture attendue).
 * @param {number} an @param {{ rubriques: any[] }} inv @param {any[]} annuels
 * @returns {null | { valeurs: number[], docs: string[], cles: string[], manquantes: string[] }}
 */
function icneDe(an, inv, annuels) {
  const r = inv.rubriques.find((x) => x.preuve && x.preuve.type === 'icne');
  if (!r) return null;
  const fin = `${an}-12-31`;
  /** @type {number[]} */ const valeurs = []; /** @type {string[]} */ const docs = [], manquantes = [], cles = [];
  for (const id of r.preuve.entrees) {
    const a = annuels.find((x) => x.id === id);
    if (!a || !a.doc || !a.lecture) { manquantes.push(`relevé « ${id} » de l'exercice non lu ou à prouver`); continue; }
    const lus = Array.isArray(a.lecture.contrats) ? a.lecture.contrats : a.lecture.interets ? [a.lecture.interets] : [];
    if (!lus.length || lus.some((/** @type {any} */ c) => !Number.isInteger(c.icne) || c.icneAu !== fin)) { manquantes.push(`relevé « ${id} » : ICNE au 31/12 non lu pour un contrat`); continue; }
    for (const c of lus) if (c.icne) { valeurs.push(c.icne); cles.push(c.cle ? String(c.cle) : `${a.jeu}#${a.doc}`); } // lot 78a-2a-2 : clé du fait ICNE lu (MOYEN de 78a-2a-1)
    docs.push(a.doc);
  }
  return { valeurs, docs, cles, manquantes };
}

/**
 * Lot FCI-B2-3-3a-2 : rapports des conventions CONTRÔLÉS de l'exercice des sociétés liées (entrée soldes.preuve.entree, lecteur à clé :
 * un document par dénomination ; annuelsControles, faits déjà rangés). Aucun : liste vide (les soldes gardent la raison de leur pièce).
 * @param {{ soldes?: any }} inv @param {any[]} annuels
 * @returns {null | { horsControle: number } | { doc: string, denomination: string | null, soldes: any[], interets: any[], interetsAProuver: any[] }[]}
 */
function conventionsDe(inv, annuels) {
  const p = inv.soldes && inv.soldes.preuve;
  if (!p) return null;
  const a = annuels.find((x) => x.id === p.entree);
  if (!a || !Array.isArray(a.docs)) return [];
  // un document du jeu non contrôlé : aucun lien (relecture 1, MOYEN) ; conventions = null → raisons de pièce seulement, compteur à part
  if (a.horsControle) return { horsControle: a.horsControle };
  // lot B2-3-5b : intérêts lus et à prouver (lecteur v3) transmis pour la preuve des intérêts de comptes courants
  return a.docs.filter((/** @type {any} */ x) => x.lecture).map((/** @type {any} */ x) => ({ doc: x.doc, denomination: x.lecture.denomination, soldes: x.lecture.soldes, interets: x.lecture.interets || [], interetsAProuver: x.lecture.interetsAProuver || [] }));
}

/**
 * Lot FCI-B2-3-1 : opérations de l'historique CONTRÔLÉ du compte-titres de l'exercice (entrée « preuve.entree » de la rubrique à preuve
 * « titres » ; annuelsControles : un seul document contrôlé, faits déjà rangés). Absent ou à prouver : entrée manquante (bloque la preuve).
 * @param {number} an @param {{ rubriques: any[] }} inv @param {any[]} annuels
 * @returns {null | { doc: string | null, operations: any[], manquantes: string[] }}
 */
function titresDe(an, inv, annuels) {
  const r = inv.rubriques.find((x) => x.preuve && x.preuve.type === 'titres');
  if (!r) return null;
  const a = annuels.find((x) => x.id === r.preuve.entree);
  if (!a || !a.doc || !a.lecture) return { doc: null, operations: [], manquantes: [`historique « ${r.preuve.entree} » de l'exercice non lu ou à prouver`] };
  return { doc: a.doc, operations: a.lecture.operations.filter((/** @type {any} */ o) => o.date.startsWith(`${an}-`)), manquantes: [] };
}

/**
 * Lot FCI-B2-3-4b : relevé annuel des cessions CONTRÔLÉ de l'exercice (entrée soldes.plusValue.entree ; annuelsControles : un seul
 * document contrôlé qui couvre l'exercice, faits déjà rangés). Absent ou à prouver : entrée manquante (bloque la preuve du solde).
 * @param {number} an @param {any} inv @param {any[]} annuels
 * @returns {null | { doc: string | null, moinsValues: number | null, cessions: any[], manquantes: string[] }}
 */
function cessionsDe(an, inv, annuels) {
  const p = inv.soldes && inv.soldes.plusValue;
  if (!p) return null;
  const a = annuels.find((x) => x.id === p.entree);
  if (!a || !a.doc || !a.lecture) return { doc: null, moinsValues: null, cessions: [], manquantes: [`relevé des cessions « ${p.entree} » de l'exercice non lu ou à prouver`] };
  return { doc: a.doc, moinsValues: a.lecture.moinsValues, cessions: a.lecture.cessions.filter((/** @type {any} */ c) => String(c.date).startsWith(`${an}-`)), manquantes: [] };
}

/**
 * Lot FCI-B2-2-1 : lignes du FEC de l'exercice précédent de l'entité (jeu « fec-<e> », rangé par op=fecfaits, faits déjà en base).
 * Jeu absent ou faits incomplets (nombre ≠ lignes du jeu) : null (les pièces d'ouverture restent « extourne non vérifiée »).
 * Compte = n° auxiliaire s'il est imprimé (comptes auxiliaires du grand livre), sinon n° de compte.
 * @param {number} anN1 @param {string} entite @param {any} faits
 * @returns {Promise<null | { jeu: string, lignes: { cle: string, compte: string, general: string, date: string, journal: string, ecriture: string, solde: number }[] }>}
 */
async function fecDe(anN1, entite, faits) {
  const actif = await faits.jeuActif(`fec-${String(entite).toLowerCase()}`, anN1);
  if (!actif || !actif.valeur || !actif.valeur.doc) return null;
  const l = await faits.faitsDuDoc('fec', actif.valeur.doc);
  if (!l.length || l.length !== actif.valeur.lignes) return null;
  return { jeu: actif.cle, lignes: l.map(([cle, v]) => ({ cle, compte: String((v.champs && v.champs.aux_num) || v.compte_fec || ''), general: String(v.compte_fec || ''), date: String(v.date || ''),
    journal: String(v.journal_fec || ''), ecriture: `${v.journal_fec}|${v.champs && v.champs.ecriture_num}`, solde: v.champs.debit - v.champs.credit })) };
}
