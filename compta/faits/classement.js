// Lot base 4b (21/12/2026, plan de la base v4, lot 4, famille F4) : le classement des lignes de banque de l'exercice rangé en
// JEU « classement » (api/_faits.js), en PLUS du JSON base-banque:<an> que d'autres modules lisent (inchangé).
// Le jeu porte ce que les RÈGLES VERSIONNÉES produisent, recalculé ici avec LA fonction du robot (compta/preuves/classement.js ›
// classer, bienDuLibelle) sur chaque ligne envoyée : version des règles (VERSION_CLASSEMENT), empreinte de config/classement.json
// (JSON canonique : Vercel n'embarque pas ses octets) et des n° de propriété (config/intermediaires.json), puis une ligne par
// ligne de banque (id = celui de base-banque : compte|relevé|rang#part, la ligne de compta_lignes et la part de carte) avec sa
// règle, son type, son compte du plan, son bien. Rien n'est saisi à la main, rien n'est deviné :
//   « à prouver » (avec sa raison) : ligne sans règle (règle 2), exception d'une seule ligne (règle 3), classement envoyé par le
//     robot ≠ règles (le jeu garde celui des règles), ligne ≠ journal de banque (montant, libellé, date ; parts d'une carte dont
//     la somme ≠ la ligne), ligne envoyée absente du journal de l'exercice, id en double ;
//   compteur bloquant (§ 7.7) : ligne du journal de banque de l'exercice (compta_lignes) sans aucun classement ;
//   classement_complet = 0 à prouver et 0 ligne sans classement (règles appliquées sans reste) ;
//   statut « piece-attendue » (jamais « classee ») : ligne de type piece, sa catégorie se lit sur la pièce (étape 5, ligne NON
//   finie : étape 4 non tenue tant qu'elle n'est pas tranchée) ; comptée dans pieces_attendues ;
//   complet = classement_complet ET 0 pièce attendue (relecture 1, G1).
//   A-16 : pieces_attendues compte les lignes de TYPE pièce (même reliées, leur catégorie se lit sur la pièce) : complet reste faux tant
//   qu'il en existe une ; pieces_sans_preuve = lignes encore au statut « pièce attendue » après les verdicts (classement-verdicts.js).
// themes / biens : comptes du plan et biens que portent les règles de la config (et les n° de propriété) : un filtre de
// chercher_base hors de ces listes est une erreur dite, jamais 0 ligne en silence (relecture 1, M2).
// Vue à plat (§ 7.5) : « lignes » est déjà un tableau à colonnes fixes (colonnes), trié par id ; une clé « table » à part n'est
// pas une forme permise par api/_faits.js. Fonctions pures : aucune lecture réseau ici (api/_compta_faits_classement.js).
import { createHash } from 'node:crypto';
import { cleJeu, cleFin } from '../../api/_faits.js';
import { classer, bienDuLibelle, sansPied, VERSION_CLASSEMENT } from '../preuves/classement.js';
import { verdictsDuJeu, trancherPieces } from './classement-verdicts.js';

export const VERSION_JEU_CLASSEMENT = 'classement-jeu-4'; // 4 (A-16) : verdicts du juge des pièces lus (classement-verdicts.js) ; 3 (action 16) : repli prudent ; 2 (relecture 1) : statut piece-attendue, classement_complet, themes, biens
export const COLONNES = ['id', 'compte', 'date', 'date_achat', 'montant', 'regle', 'type', 'pcg', 'bien', 'statut', 'raison', 'journal_ok', 'repli', 'verdict', 'pieces', 'entite'];
// Action 16 du plan (ordre de l'utilisateur du 21/12/2026, feuille de route) : aucun jugement sur une ligne non tranchée.
export const REGLE_REPLI = 'repli prudent : ligne de banque de l\'exercice non tranchée par une règle et une pièce (à prouver, pièce attendue, ou ligne du journal sans classement) : dépense = non déduite ; recette = comptée ; chaque ligne listée avec sa raison';
/** repli d'une ligne non tranchée (montant signé, centimes : débit < 0) */
const sensRepli = (/** @type {number} */ m) => (m < 0 ? 'depense-non-deduite' : 'recette-comptee');
const canon = (/** @type {any} */ v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
/** empreinte SHA-256 du JSON canonique (clés triées) */
export const empreinteConfig = (/** @type {any} */ v) => createHash('sha256').update(canon(v)).digest('hex');
/** libellé tel que le robot l'envoie (compta/preuves/classement.mjs › enBase) */
const commeRobot = (/** @type {string} */ l) => sansPied(String(l).normalize('NFC')).slice(0, 500);
const cleLigne = (/** @type {any} */ l) => `${l.compte}|${l.releve}|${l.rang}`;
const bienDe = (/** @type {any} */ k, /** @type {string} */ libelle, /** @type {any[]} */ sources) => k.bien || (k.type === 'intermediaire' ? bienDuLibelle(libelle, sources.find((s) => s.id === k.source)) : null) || null;

/**
 * Ligne envoyée par le robot « Classement » à basebanque (compta/preuves/classement.mjs) : libellé sans pied ni en-tête de page,
 * et bien lu sur CE libellé, comme le serveur (classementDesRegles) : un n° imprimé dans le pied ne donne jamais un bien.
 * @param {any} u unité classée (compta/preuves/classement.js › jugerClassement › classees) @param {any[]} sources
 */
export function ligneEnBase(u, sources) {
  const libelle = sansPied(u.libelle).slice(0, 500), k = u.categorie || {};
  return { id: `${u.id}#${u.part}`, compte: String(u.compte), date: u.date, ...(u.dateAchat ? { date_achat: u.dateAchat } : {}), montant: u.montant,
    libelle, regle: u.regle || null, type: k.type || null, pcg: k.compte || null, bien: u.categorie ? bienDe(k, libelle, sources) : null };
}

/**
 * Classement d'une ligne par les règles (même calcul que le robot) : { regle, type, pcg, bien, raison, exception }.
 * @param {{ compte: string, montant: number, libelle: string }} l @param {any} cfg @param {any[]} sources
 */
export function classementDesRegles(l, cfg, sources) {
  const c = classer(l, cfg);
  if (!c.regle || !c.categorie) return { regle: null, type: null, pcg: null, bien: null, raison: c.raison || 'aucune règle écrite', exception: false };
  const k = c.categorie;
  const bien = bienDe(k, l.libelle, sources);
  return { regle: c.regle, type: k.type, pcg: k.compte || null, bien, raison: typeof k.raison === 'string' ? k.raison : null, exception: !!k.exception };
}

/**
 * Jeu « classement » de l'exercice.
 * @param {number} an
 * @param {{ lignes: any[], journal: { compte: string, releve: string, rang: number, date: string, montant: number, libelle: string }[], cfg: any, sources: any[], verdicts?: any, banqueMaj?: any, liensMaj?: any, biensQuotePart?: string[] }} e
 *   lignes : celles envoyées à basebanque ; journal : lignes du journal de banque (lignesDuJournal), toutes dates ;
 *   A-16 : verdicts = base-verdicts:<an> calculé dans le MÊME passage (banqueMaj = maj de base-banque, liensMaj = maj de base-liens),
 *   absent ou périmé = toutes les lignes « pièce attendue » en repli prudent ; biensQuotePart : noms des biens à quote-part non prouvée
 * @param {Date} maintenant
 */
export function jeuClassement(an, e, maintenant) {
  const journal = new Map(e.journal.filter((l) => String(l.date).startsWith(`${an}-`)).map((l) => [cleLigne(l), l]));
  /** @type {Map<string, any[]>} */ const parLigne = new Map();
  for (const l of e.lignes) { const b = String(l.id).replace(/#\d+$/, ''); parLigne.set(b, [...(parLigne.get(b) || []), l]); }
  const vus = new Set();
  /** @type {{ ligne: string, raison: string }[]} */ const aProuver = [];
  /** @type {{ ligne: string, montant: number, repli: string, raison: string }[]} */ const repli = [];
  /** @type {{ ligne: string, raison: string }[]} */ const aVerifier = [];
  const basesRepli = new Set();
  // Jugé UNE fois par ligne du journal (relectures A-0 G-A, G-1) : envoi juste = un seul « #0 » égal à la ligne, OU des parts toutes
  // numérotées ≥ 1, sans double, de somme = la ligne ; sinon toutes les lignes envoyées sont à prouver et la ligne entre une fois en repli
  /** @type {Map<string, boolean>} */ const juste = new Map();
  const envoiJuste = (/** @type {string} */ base, /** @type {any} */ j) => {
    if (juste.has(base)) return /** @type {boolean} */ (juste.get(base));
    const g = /** @type {any[]} */ (parLigne.get(base)), ids = g.map((x) => String(x.id));
    const ok = new Set(ids).size === ids.length && (g.length === 1 && /#0$/.test(ids[0])
      ? g[0].montant === j.montant && g[0].date === j.date && g[0].libelle === commeRobot(j.libelle) && g[0].compte === j.compte
      : ids.every((i) => /#[1-9]\d*$/.test(i)) && g.reduce((t, x) => t + x.montant, 0) === j.montant && g.every((x) => x.date === j.date && x.compte === j.compte));
    juste.set(base, ok);
    return ok;
  };
  const lignes = [];
  for (const l of [...e.lignes].sort((a, b) => String(a.id).localeCompare(String(b.id)))) {
    /** @type {string[]} */ const raisons = [];
    const double = vus.has(l.id);
    if (double) raisons.push('id en double dans l\'envoi');
    vus.add(l.id);
    const r = classementDesRegles({ compte: l.compte, montant: l.montant, libelle: l.libelle }, e.cfg, e.sources);
    if (!r.regle) raisons.push(r.raison);
    else if (r.exception) raisons.push('exception d\'une seule ligne (règle 3) : pièce à relire');
    if ((l.regle ?? null) !== r.regle || (l.type ?? null) !== r.type || (l.pcg ?? null) !== r.pcg || (l.bien ?? null) !== r.bien) raisons.push('classement envoyé par le robot différent de celui des règles (le jeu garde celui des règles)');
    const base = String(l.id).replace(/#\d+$/, ''), j = journal.get(base), part = /#(\d+)$/.exec(String(l.id));
    let journalOk = false;
    if (!part) raisons.push('id sans numéro de part');
    else if (!j) raisons.push('ligne absente du journal de banque de l\'exercice');
    else {
      journalOk = envoiJuste(base, j);
      if (!journalOk) raisons.push('envoi différent de la ligne du journal de banque : montant, date ou libellé, somme des parts (règle 1), id en double ou sans numéro de part');
    }
    const statut = raisons.length ? 'a-prouver' : r.type === 'piece' ? 'piece-attendue' : 'classee';
    if (raisons.length) aProuver.push({ ligne: l.id, raison: raisons.join(' ; ') });
    // Repli (action 16) : sens et montant LUS sur le journal de banque, jamais sur l'envoi du robot (relecture A-0, G2) : ligne égale
    // au journal (ou part d'une carte dont la somme = la ligne) → son montant ; sinon la ligne du journal, une fois par ligne ; id en
    // double ou absent du journal de l'exercice → ni dépense ni recette, listé « à vérifier » (hors centimes).
    let rp = null;
    if (statut !== 'classee') {
      const raison = statut === 'piece-attendue' ? 'pièce attendue, pas encore reliée' : raisons.join(' ; ');
      if (double || !j) aVerifier.push({ ligne: l.id, raison: double ? 'id en double dans l\'envoi : déjà compté une fois' : 'absente du journal de banque de l\'exercice : ni dépense ni recette' });
      else if (journalOk) { rp = sensRepli(l.montant); repli.push({ ligne: l.id, montant: l.montant, repli: rp, raison }); }
      else {
        rp = sensRepli(j.montant);
        if (!basesRepli.has(base)) { basesRepli.add(base); repli.push({ ligne: base, montant: j.montant, repli: rp, raison: raison + ' (montant lu sur le journal de banque)' }); }
      }
    }
    lignes.push({ id: l.id, compte: l.compte, date: l.date, date_achat: l.date_achat ?? null, montant: l.montant, regle: r.regle, type: r.type, pcg: r.pcg, bien: r.bien, statut,
      raison: raisons.length ? raisons.join(' ; ') : r.raison, journal_ok: journalOk, repli: rp, verdict: null, pieces: null, entite: null });
  }
  // A-16 : lignes « pièce attendue » tranchées d'après leur verdict (seulement des verdicts frais) ; sorties du repli = « sortis »
  const ctx = verdictsDuJeu(e.verdicts, e.banqueMaj, e.liensMaj), tr = trancherPieces(lignes, ctx, e.biensQuotePart || []);
  /** @type {{ ligne: string, montant: number, statut: string, raison: string }[]} */ const sortis = [];
  for (const l of lignes) {
    const t = tr.get(l.id);
    if (!t) continue;
    Object.assign(l, { statut: t.statut, repli: t.repli, raison: t.raison, verdict: t.verdict, pieces: t.pieces, entite: t.entite, ...(t.quotePart ? { quote_part_a_prouver: true } : {}) });
    const i = repli.findIndex((x) => x.ligne === l.id);
    if (i < 0) continue;
    if (t.repli) Object.assign(repli[i], { repli: t.repli, raison: t.raison, ...(t.quotePart ? { quote_part_a_prouver: true } : {}) });
    else { sortis.push({ ligne: l.id, montant: l.montant, statut: t.statut, raison: t.raison }); repli.splice(i, 1); }
  }
  const sansClassement = [...journal.keys()].filter((k) => !parLigne.has(k)).sort();
  for (const k of sansClassement) { const m = /** @type {any} */ (journal.get(k)).montant; repli.push({ ligne: k, montant: m, repli: sensRepli(m), raison: 'ligne du journal de banque sans classement' }); }
  const somme = (/** @type {string} */ sens) => repli.filter((x) => x.repli === sens).reduce((t, x) => t + x.montant, 0);
  const statut = (/** @type {string} */ s) => lignes.filter((l) => l.statut === s).length, sorti = (/** @type {string} */ s) => sortis.filter((x) => x.statut === s).reduce((t, x) => t + x.montant, 0);
  /** @type {Record<string, number>} */ const parType = {};
  for (const l of lignes) { const t = l.type || 'non_classee'; parType[t] = (parType[t] || 0) + 1; }
  const compteurs = { lignes: lignes.length, journal: journal.size, a_prouver: aProuver.length, sans_classement: sansClassement.length, pieces_attendues: parType.piece || 0,
    repli_lignes: repli.length, repli_depenses_non_deduites: repli.filter((x) => x.repli === 'depense-non-deduite').length, repli_recettes_comptees: repli.filter((x) => x.repli === 'recette-comptee').length,
    repli_depenses_centimes: somme('depense-non-deduite'), repli_recettes_centimes: somme('recette-comptee'), repli_a_verifier: aVerifier.length,
    // A-16 : pieces_attendues = lignes de TYPE pièce (catégorie à lire sur la pièce, étape 5, même reliées) ; pieces_sans_preuve = celles
    // encore au statut « pièce attendue » ; à catégoriser = dépenses reliées (part à lire sur la pièce) ; sortis : annulées, perso, hors LMNP
    pieces_sans_preuve: statut('piece-attendue'), reliees: statut('piece-reliee'), a_categoriser: repli.filter((x) => x.repli === 'depense-a-categoriser').length, a_categoriser_centimes: somme('depense-a-categoriser'),
    quote_part_a_prouver: repli.filter((x) => /** @type {any} */ (x).quote_part_a_prouver).length, annulees: statut('annulee'), annulees_centimes: sorti('annulee'), perso: statut('perso'), perso_centimes: sorti('perso'),
    hors_lmnp: statut('hors-lmnp'), hors_lmnp_centimes: sorti('hors-lmnp') };
  const classementComplet = aProuver.length === 0 && sansClassement.length === 0;
  const uniques = (/** @type {any[]} */ xs) => [...new Set(xs.filter((x) => x != null && x !== '').map(String))].sort();
  const cats = (e.cfg.regles || []).map((/** @type {any} */ r) => r.categorie || {});
  const contenu = {
    regle: 'classement : chaque ligne de banque de l\'exercice (ou part d\'une carte ventilée) reçoit la catégorie de la PREMIÈRE règle de config/classement.json qui convient (compte suivi, sens, motif du libellé ; compta/preuves/classement.js › classer), bien du n° de propriété imprimé (config/intermediaires.json › proprietes) ; sans règle ou exception = à prouver ; ligne = journal de banque (compta_lignes) au centime, parts d\'une carte = la ligne ; ligne du journal sans classement = compteur bloquant',
    version_code: VERSION_JEU_CLASSEMENT, regle_version: VERSION_CLASSEMENT, config_version: e.cfg.version ?? null,
    config_sha: empreinteConfig(e.cfg), proprietes_sha: empreinteConfig(e.sources.map((s) => ({ id: s.id, proprietes: s.proprietes || null }))),
    colonnes: COLONNES, lignes, par_type: parType, a_prouver: aProuver, regle_repli: REGLE_REPLI, repli, repli_a_verifier: aVerifier, lignes_sans_classement: sansClassement, compteurs, sortis,
    // A-16 : empreinte des verdicts utilisés (null = aucun : absents ou périmés, raison dans verdicts_note) ; relue par chercher_base
    verdicts_sha: ctx.sha, verdicts_note: ctx.ok ? 'verdicts du juge des pièces de ce passage utilisés' : /** @type {any} */ (ctx).raison,
    themes: uniques(cats.map((/** @type {any} */ k) => k.compte)),
    biens: uniques([...cats.map((/** @type {any} */ k) => k.bien), ...e.sources.flatMap((s) => Object.values(s.proprietes || {}))]),
    classement_complet: classementComplet, complet: classementComplet && compteurs.pieces_attendues === 0
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu('classement', an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin('classement', an, maintenant), { jeu: jeu[0], version_code: VERSION_JEU_CLASSEMENT, ...compteurs }]);
  return { jeu, fin };
}

/**
 * Ligne du journal du robot « Classement » (comptes seulement). null si basebanque a échoué (déjà dit par le robot).
 * @param {any} bb réponse de basebanque @param {(s: string) => string} sansChiffre
 */
export function messageJeu(bb, sansChiffre) {
  if (!bb || !bb.ok) return null;
  if (bb.erreur_jeu || !bb.classement) return { ecart: true, texte: sansChiffre(`ÉCART jeu « classement » non rangé (${bb.erreur_jeu || 'réponse sans jeu'})`) };
  const c = bb.classement;
  return { ecart: false, texte: `jeu « classement » : ${c.ecrites} clé(s) écrite(s)${c.deja ? ' (inchangé)' : ''}, ${c.lignes} lignes, ${c.a_prouver} à prouver, ${c.sans_classement} ligne(s) du journal sans classement, ${c.pieces_attendues ?? '?'} pièce(s) attendue(s), ${c.repli_lignes ?? '?'} ligne(s) en repli prudent (${c.repli_depenses_non_deduites ?? '?'} dépense(s) non déduite(s), ${c.repli_recettes_comptees ?? '?'} recette(s) comptée(s), ${c.repli_a_verifier ?? '?'} envoi(s) à vérifier hors journal ou en double ; ${c.a_categoriser ?? '?'} dépense(s) à catégoriser sur pièce, ${c.annulees ?? '?'} annulée(s), ${c.perso ?? '?'} perso, ${c.hors_lmnp ?? '?'} hors LMNP)${c.complet === true ? ', complet' : ' : incomplet (étape 4 non tenue tant que les pièces attendues ne sont pas tranchées)'}` };
}

/**
 * Lot A-5a-3 (correction G2 de la 1re relecture « non ») : écarts bloquants de la réponse de l'op basebanque pour le robot « Classement ».
 * Base non rangée (ok absent ou faux, réponse absente) = ÉCART ; acquisitions de l'exercice non calculées, non rangées ou non contrôlées
 * (erreur_acquisitions, y compris quand l'étape des écarts ou de la liasse a échoué : FEC absent, exception, relecture ratée) = ÉCART.
 * Textes sans chiffre (sansChiffre du robot). @param {any} bb @param {(m: any) => string} sansChiffre
 * @returns {{ bloquants: number, textes: string[] }}
 */
export function ecartsBase(bb, sansChiffre) {
  if (!bb || typeof bb !== 'object' || bb.ok !== true) return { bloquants: 1, textes: [sansChiffre(`ÉCART base non rangée (${(bb && bb.erreur) || 'réponse absente'})`)] };
  /** @type {string[]} */ const textes = [];
  if (bb.erreur_acquisitions) textes.push(sansChiffre(`ÉCART acquisitions : ${bb.erreur_acquisitions}`));
  return { bloquants: textes.length, textes };
}
