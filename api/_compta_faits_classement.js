// Lot base 4b (21/12/2026, plan de la base v4, lot 4, F4) : jeu « classement » de l'exercice (compta/faits/classement.js) rangé
// par api/_faits.js, appelé par rangerBanque (api/_compta_base.js, op basebanque du robot « Classement ») APRÈS l'écriture de
// base-banque:<an>, dans la même requête. Le serveur relit le journal de banque de l'exercice (compta_lignes, lecture seule) et
// recalcule chaque classement avec les règles du dépôt (config/classement.json). Clé du jeu = empreinte du contenu : un passage
// identique (même jeu que le jeu actif) n'écrit RIEN ; une fin seulement si le jeu change. Ne lève jamais : une erreur est
// rendue dans erreur_jeu (le robot l'affiche comme ÉCART, sans chiffre), base-banque reste rangé.
// chercher_base, table « classement » : lignes du jeu actif (aucun calcul ici), filtrables par type, bien, mois, q, theme (compte).
// Relecture 1 (21/12/2026) : montant vérifié = ligne classée par une règle ET égale au journal (jamais à prouver ni pièce
// attendue : la somme ne porte que les lignes classées) ; filtre inconnu (type, theme, bien, mois hors exercice) = erreur dite ;
// jeu rangé par une ancienne version du code = erreur (relancer le robot), jamais lu comme sûr.
import { createRequire } from 'node:module';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { jeuClassement, VERSION_JEU_CLASSEMENT } from '../compta/faits/classement.js';
import { verdictsDuJeu } from '../compta/faits/classement-verdicts.js';
import { BIENS_LMNP, QUOTE_PART_A_PROUVER, biensAQuotePart } from '../compta/preuves/config-lmnp.js';

const req = createRequire(import.meta.url);
const CFG = req('../config/classement.json');
const SOURCES = req('../config/intermediaires.json').sources || [];
/** règles et sources du dépôt (lot recalcul-base : api/_compta_recalcul.js reclasse avec les mêmes) */
export const REGLES = { cfg: CFG, sources: SOURCES };
const msg = (/** @type {any} */ e) => String((e && e.message) || e).slice(0, 120);
/** A-16 : noms (id, nom, nom court) des biens à quote-part non prouvée (config/intermediaires.json, config/lmnp.json) */
const QP = (() => { const ids = biensAQuotePart(BIENS_LMNP, QUOTE_PART_A_PROUVER); return BIENS_LMNP.filter((/** @type {any} */ b) => ids.includes(b.id)).flatMap((/** @type {any} */ b) => [b.id, b.nom, b.nomCourt]).filter(Boolean).map(String); })();

/**
 * @param {number} an @param {any[]} lignes lignes envoyées à basebanque (déjà contrôlées par rangerBanque)
 * @param {{ faits?: ReturnType<typeof creerFaits> | null, journal?: (an: number) => Promise<{ ok: boolean, lignes: any[], erreur?: string }>, cfg?: any, sources?: any[], maintenant?: Date, verdicts?: any, banqueMaj?: any, liensMaj?: any, biensQuotePart?: string[] }} [d]
 *   A-16 : verdicts = base-verdicts:<an> de CE passage (rangerBanque les calcule avant), banqueMaj / liensMaj = maj de base-banque et base-liens
 */
export async function rangerClassement(an, lignes, d = {}) {
  try {
    const faits = d.faits === undefined ? creerFaits(stockageQgEtat()) : d.faits;
    if (!faits) return { erreur_jeu: 'base des faits pas branchée' };
    const lire = d.journal || (async (/** @type {number} */ a) => (await import('./_compta_intermediaires.js')).lignesDuJournal(a));
    const [actif, journal] = /** @type {[any, any]} */ (await Promise.all([faits.jeuActif('classement', an), lire(an)]));
    if (!journal || !journal.ok || !Array.isArray(journal.lignes)) return { erreur_jeu: `journal de banque illisible${journal && journal.erreur ? ` (${journal.erreur})` : ''}` };
    const { jeu, fin } = jeuClassement(an, { lignes, journal: journal.lignes, cfg: d.cfg || CFG, sources: d.sources || SOURCES, verdicts: d.verdicts ?? null, banqueMaj: d.banqueMaj, liensMaj: d.liensMaj, biensQuotePart: d.biensQuotePart || QP }, d.maintenant || new Date());
    const c = jeu[1].compteurs, resume = { lignes: c.lignes, a_prouver: c.a_prouver, sans_classement: c.sans_classement, pieces_attendues: c.pieces_attendues, repli_lignes: c.repli_lignes, repli_depenses_non_deduites: c.repli_depenses_non_deduites, repli_recettes_comptees: c.repli_recettes_comptees, repli_a_verifier: c.repli_a_verifier, a_categoriser: c.a_categoriser, annulees: c.annulees, perso: c.perso, hors_lmnp: c.hors_lmnp, verdicts_utilises: jeu[1].verdicts_sha !== null, classement_complet: jeu[1].classement_complet, complet: jeu[1].complet };
    if (actif && actif.cle === jeu[0]) return { classement: { deja: true, ecrites: 0, ...resume } };
    const r = await faits.ajouter([jeu, fin]);
    return { classement: { deja: false, ecrites: r.ecrites, ...resume } };
  } catch (e) { return { erreur_jeu: msg(e) }; }
}

const simple = (/** @type {any} */ x) => String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const memeBien = (/** @type {any} */ x, /** @type {any} */ y) => x != null && simple(x).replace(/[^a-z0-9]/g, '') === simple(y).replace(/[^a-z0-9]/g, '');

/**
 * chercher_base, table « classement ». Libellé de la ligne joint depuis base-banque:<an> (lecture seule, pour q et l'affichage).
 * @param {number} an @param {any} a filtres de chercher_base @param {string} q q déjà simplifié @param {any} faits @param {any} depot
 */
export async function chercherClassement(an, a, q, faits, depot) {
  if (!faits) return { erreur: 'base des faits pas branchée' };
  const [actif, b, vs, li] = await Promise.all([faits.jeuActif('classement', an), depot.etatLire(`base-banque:${an}`), depot.etatLire(`base-verdicts:${an}`), depot.etatLire(`base-liens:${an}`)]);
  const ignores = ['domaine', 'verdict', 'statut'].filter((k) => a[k]);
  const enPlus = /** @type {Record<string, any>} */ ({ ...(ignores.length ? { filtres_ignores: ignores } : {}) });
  if (!actif) return { lignes: [], enPlus: { ...enPlus, jeu: null, complet: false, note: 'aucun passage du robot « Classement » n\'a rangé de jeu pour cet exercice' } };
  const j = actif.valeur, lib = new Map((b && Array.isArray(b.lignes) ? b.lignes : []).map((/** @type {any} */ l) => [l.id, l.libelle]));
  if (j.version_code !== VERSION_JEU_CLASSEMENT) return { erreur: `jeu « classement » rangé par une ancienne version du code (${j.version_code}, attendu ${VERSION_JEU_CLASSEMENT}) : relancer le robot « Classement »` };
  const types = [...new Set([...Object.keys(j.par_type || {}), 'non_classee'])].sort();
  if (a.type && !types.includes(String(a.type))) return { erreur: `type inconnu : ${a.type} (types : ${types.join(', ')})` };
  if (a.theme && !j.themes.includes(String(a.theme)) && !j.lignes.some((/** @type {any} */ l) => l.pcg === String(a.theme))) return { erreur: `theme inconnu : ${a.theme} n'est le compte du plan d'aucune règle de config/classement.json (comptes : ${j.themes.join(', ')})` };
  const biens = [...new Set([...j.biens, ...j.lignes.map((/** @type {any} */ l) => l.bien).filter(Boolean)])];
  if (a.bien && !biens.some((x) => memeBien(x, a.bien))) return { erreur: `bien inconnu : ${a.bien} (biens : ${biens.join(', ')})` };
  if (a.mois && !String(a.mois).startsWith(`${an}-`)) return { erreur: `mois ${a.mois} hors de l'exercice ${an}` };
  // A-16 : verdicts actuels (frais pour la banque et les liens rangés) ≠ ceux du jeu = jeu périmé (noter_pieces, réponses aux pièces
  // et scans recalculent les verdicts sans refaire le jeu) : aucune ligne n'est tranchée d'après lui, vue prudente rendue
  const cv = verdictsDuJeu(vs, b ? b.maj : null, li ? li.maj : null), perime = (j.compteurs.pieces_attendues || 0) > 0 && (cv.sha ?? null) !== (j.verdicts_sha ?? null); // sans ligne de type pièce, aucun verdict ne la touche
  const PERIME = 'jeu périmé : verdicts du juge changés depuis son rangement (robot « Classement » à relancer) ; repli prudent, hors somme';
  /** @type {Record<string, string>} */ const MESSAGES = { 'piece-attendue': 'pièce attendue : catégorie à lire sur la pièce (étape 5), hors somme', 'a-prouver': 'à prouver, hors somme',
    'piece-reliee': 'pièce reliée : part déductible à lire sur la pièce (étape 5), hors somme', annulee: 'annulée par sa contrepartie : solde nul, hors somme',
    perso: 'remboursement d\'une dépense perso : hors LMNP, hors somme', 'hors-lmnp': 'pièce d\'une autre entité : hors LMNP, hors somme' };
  const raisonNonVerifie = (/** @type {any} */ l) => (l.journal_ok !== true && l.statut === 'classee' ? 'ligne différente du journal de banque, hors somme' : MESSAGES[l.statut] || 'statut inconnu, hors somme');
  const prudent = (/** @type {any} */ l) => (perime && l.type === 'piece' && l.statut !== 'a-prouver' ? { statut: 'piece-attendue', repli: l.montant < 0 ? 'depense-non-deduite' : 'recette-comptee', verification: PERIME } : {});
  const lignes = j.lignes.map((/** @type {any} */ l) => { const v = l.journal_ok === true && l.statut === 'classee'; return { ...l, libelle: lib.get(l.id) ?? null, montant_verifie: v, ...(v ? {} : { verification: raisonNonVerifie(l) }), ...prudent(l) }; })
    .filter((/** @type {any} */ l) => (!a.type || l.type === a.type || (a.type === 'non_classee' && !l.type)) && (!a.bien || memeBien(l.bien, a.bien)) && (!a.theme || l.pcg === a.theme)
      && (!a.mois || String(l.date).startsWith(String(a.mois))) && (!q || q.split(/\s+/).filter(Boolean).every((m) => simple([l.libelle, l.regle, l.type, l.pcg, l.bien, l.compte].join(' ')).includes(m))))
    .sort((/** @type {any} */ x, /** @type {any} */ y) => String(x.date).localeCompare(String(y.date)) || String(x.id).localeCompare(String(y.id)));
  Object.assign(enPlus, { perime, ...(perime ? { note_perime: PERIME } : {}), verdicts_note: j.verdicts_note ?? null, jeu: actif.cle, complet: j.complet && !perime, classement_complet: j.classement_complet, compteurs: j.compteurs, par_type: j.par_type, regle_version: j.regle_version, config_sha: j.config_sha, colonnes: j.colonnes,
    a_prouver: j.a_prouver.slice(0, 50), lignes_sans_classement: j.lignes_sans_classement.slice(0, 50),
    montant_est: 'montant signé de la ligne de banque (centimes, débit < 0) ; somme = lignes classées par une règle ET égales au journal de banque seulement (montant_verifie) ; lignes à prouver et pièces attendues dans somme_non_verifiee ; libellé joint depuis base-banque',
    ...(j.complet ? {} : { incomplet: `${j.compteurs.a_prouver} à prouver, ${j.compteurs.sans_classement} ligne(s) du journal sans classement, ${j.compteurs.pieces_attendues} ligne(s) « pièce attendue » (catégorie à lire sur la pièce, étape 5 : étape 4 non tenue tant qu'elles ne sont pas tranchées)` }) });
  return { lignes, enPlus };
}
