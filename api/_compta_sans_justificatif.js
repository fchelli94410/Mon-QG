// /api/home?op=sans-justificatif, pour l'écran « Valider sans justificatif » (compta/preuves/sans-justificatif-liste.js).
// GET &an=AAAA (lot SJ-2c) : lit les clés rangées de l'exercice et le jeu « classement », rien d'écrit ; lecture ratée = 503, jamais une
// liste vide ; papiers_attendus (lot A58q) : ce que le contrôle des immeubles attend encore, null = pas contrôlé. POST (lot SJ-2d) : enregistre ou annule UN choix de l'utilisateur connecté, dans une seule clé, sans-justificatif:<an>
// = { version, decisions, historique }, historique jamais raccourci ; aucun calcul lancé : le journal le compte à son prochain calcul.
// Aucun robot n'écrit cette clé. Journal du serveur : codes et nombres seulement.
import { createRequire } from 'node:module';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { depotSupabase } from './_pieces.js';
import { enFile, porteEcriture } from './_porte.js';
import { readBody } from './_lib.js';
import { lireGroupe } from './_compta_base.js';
import { CLES, CLE_DECISIONS, biensAPart, libellesDe, sourcesComparees } from './_compta_journal_lmnp.js';
import { CLE_RECHERCHE } from './_compta_recherche.js';
import { verdictsDeLaListe } from '../compta/faits/classement-verdicts.js';
import { BIENS_LMNP } from '../compta/preuves/config-lmnp.js';
import { CHOIX, VERSION_DECISIONS, lireDecisions } from '../compta/preuves/sans-justificatif.js';
import { papiersAttendus } from '../compta/preuves/papiers-attendus.js';
import { composerDecision, vueSansJustificatif } from '../compta/preuves/sans-justificatif-liste.js';

const req = createRequire(import.meta.url);
const CLASSEMENT = req('../config/classement.json');
const JOURNAL = req('../config/journal-entites.json').lmnp;
const JUGE = req('../config/pieces-juge.json');

const ESSAIS = 5;
const ECRITURE_RATEE = 'Le choix n’a pas pu être enregistré, réessayez.';
/** messages de l'écran, en mots fixes, par statut */
const MESSAGES = /** @type {Record<number, string>} */ ({ 400: 'Choix refusé, rien n’est enregistré.', 409: 'Les comptes doivent d’abord être recalculés, rien n’est enregistré.', 423: 'La sauvegarde n’est pas à jour, rien n’est enregistré.', 500: 'Les choix rangés sont illisibles, rien n’est enregistré.', 503: ECRITURE_RATEE });

const ERREUR = 'Le choix n’a pas pu être préparé, rien n’est enregistré.';
/** une lecture de la base en échec se distingue d'une erreur du programme @template T @param {Promise<T>} p @returns {Promise<T>} */
const lecture = (p) => p.catch(() => { throw Object.assign(new Error('lecture'), { lecture: true }); });

/** @param {any} v @returns {number | null} */
const anneeLue = (v) => (/^\d{4}$/.test(String(v)) && Number(v) >= 2000 && Number(v) <= 2100 ? Number(v) : null);
/** JSON à clés triées : la base peut rendre les clés d'un objet dans un autre ordre @param {any} v */
const trie = (v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const depotDe = (/** @type {any} */ o) => o.depot || depotSupabase();

/** entrées de la vue ; une lecture ratée lève @param {number} an @param {any} o @param {any} [choixLu] décisions déjà lues avec leur date */
async function lireEntrees(an, o, choixLu) {
  const depot = depotDe(o), faits = o.faits || depot.faits || creerFaits(stockageQgEtat());
  const cles = [CLES(an)[0], `base-banque:${an}`, `base-liens:${an}`, `base-verdicts:${an}`, CLE_RECHERCHE + an, ...(choixLu === undefined ? [CLE_DECISIONS(an), `base-liasse:${an}`] : [])];
  const [m, cl] = await Promise.all([lireGroupe(depot, cles), faits.jeuActif('classement', an)]), [journal, banque, liens, bruts, rangee, lus, liasse] = cles.map((c) => m.get(c) ?? null);
  return { journal, banque, liens, bruts, rangee, cl, choix: choixLu === undefined ? lus : choixLu, liasse };
}

/** @param {number} an @param {Awaited<ReturnType<typeof lireEntrees>>} l @param {any} o réglages remplacés par les tests */
function entreesDeVue(an, { journal, banque, liens, bruts, rangee, cl, choix }, o) {
  const cfgClassement = o.cfgClassement || CLASSEMENT, cfg = o.cfg || JOURNAL, biensConnus = o.biensConnus || BIENS_LMNP;
  const verdicts = verdictsDeLaListe(bruts, banque ? banque.maj ?? null : null, liens ? liens.maj ?? null : null), libelles = libellesDe(banque && Array.isArray(banque.lignes) ? banque.lignes : []);
  return { an, journal, tete: sourcesComparees({ cl, verdicts, choix, libelles, cfgClassement, cfg, biensConnus }), jeu: cl ? cl.valeur : null, banque, verdicts, decisions: lireDecisions(choix), rangee, juge: JUGE, cfg, biens: biensConnus, aPart: biensAPart(cfgClassement.quotesParts) };
}

/** demande lisible, ou null @param {any} b */
function demandeLue(b) {
  const an = b && typeof b === 'object' && !Array.isArray(b) ? anneeLue(b.an) : null;
  if (!an || typeof b.ligne !== 'string' || !b.ligne || !(b.annuler === undefined ? CHOIX.includes(b.choix) : b.annuler === true && b.choix === undefined)) return null;
  return { an, ligne: b.ligne, annuler: b.annuler === true, choix: b.choix, bien: b.bien, nature: b.nature, annee_charge: b.annee_charge, vu: b.vu };
}

/** Enregistre ou annule un choix : tout est relu et recontrôlé à chaque essai @param {any} q demandeLue @param {any} o
 * @returns {Promise<{ statut: number, code: string | null, deja?: boolean, essais: number }>} */
async function ranger(q, o) {
  const { an, ligne } = q, cle = CLE_DECISIONS(an), depot = depotDe(o), sansLe = (/** @type {any} */ d) => trie({ ...d, le: null, recherche: { ...d.recherche, le: null } });
  for (let essais = 1; essais <= ESSAIS; essais++) {
    const lu = await lecture(depot.etatLireMaj(cle)), lues = lireDecisions(lu ? lu.valeur : null);
    if (!lues.ok) return { statut: 500, code: 'decisions-illisibles', essais };
    const avant = Object.hasOwn(lues.decisions, ligne) ? lues.decisions[ligne] : null, le = (o.maintenant || (() => new Date().toISOString()))();
    /** @type {any} */ let apres = null;
    if (!q.annuler) {
      const e = entreesDeVue(an, await lecture(lireEntrees(an, o, lu ? lu.valeur : null)), o), vue = vueSansJustificatif(e, { toutes: true });
      if (!vue.depenses) return { statut: 409, code: vue.code, essais };
      const r = composerDecision({ demande: q, an, depenses: vue.depenses, jeu: e.jeu, biens: e.biens, proposes: vue.biens, le });
      if (r.code !== undefined) return { statut: 400, code: r.code, essais };
      apres = r.decision;
    }
    if (apres ? avant && sansLe(avant) === sansLe(apres) : !avant) return { statut: 200, code: null, deja: true, essais };
    const { [ligne]: _avant, ...autres } = lues.decisions, entree = { le, ligne, avant, apres };
    const valeur = { version: VERSION_DECISIONS, decisions: apres ? { ...autres, [ligne]: apres } : autres, historique: [...(lu?.valeur?.historique || []), entree] };
    let ecrit;
    try { ecrit = await depot.etatEcrireSi(cle, valeur, lu ? lu.maj : null); } catch { // réponse perdue ? notre changement est dans l'historique, ou rien n'est dit enregistré
      const relu = await lecture(depot.etatLireMaj(cle));
      ecrit = !!relu && Array.isArray(relu.valeur?.historique) && relu.valeur.historique.some((/** @type {any} */ x) => trie(x) === trie(entree));
      if (!ecrit) return { statut: 503, code: 'ecriture-ratee', essais };
    }
    if (ecrit) return { statut: 200, code: null, deja: false, essais };
  }
  return { statut: 503, code: 'occupe', essais: ESSAIS };
}

/** @param {any} requete @param {any} res @param {any} d */
async function enregistrer(requete, res, { send, isLoggedIn, ...o }) {
  if (typeof isLoggedIn !== 'function' || !isLoggedIn(requete)) return send(res, 401, { ok: false, code: 'login', message: 'Seule la personne connectée peut choisir.' });
  /** @type {any} */ let b = null;
  try { b = await readBody(requete); } catch { b = null; }
  const q = demandeLue(b);
  if (!q) return send(res, 400, { ok: false, code: 'demande-illisible', message: MESSAGES[400] });
  /** @type {any} */ let r;
  try { await (o.porte || porteEcriture)(); } catch { r = { statut: 423, code: 'sauvegarde', essais: 0 }; }
  if (!r) try { r = await enFile(CLE_DECISIONS(q.an), () => ranger(q, o)); } catch (e) { r = /** @type {any} */ (e)?.lecture ? { statut: 503, code: 'lecture-ratee', essais: 0 } : { statut: 500, code: 'erreur', essais: 0 }; }
  console.log('sans-justificatif', q.an, q.annuler ? 'annuler' : 'enregistrer', r.code || (r.deja ? 'deja' : 'ok'), r.essais);
  return send(res, r.statut, r.statut === 200 ? { ok: true, code: null, deja: r.deja } : { ok: false, code: r.code, message: r.code === 'erreur' ? ERREUR : MESSAGES[r.statut] });
}

/**
 * @param {any} requete @param {any} res
 * @param {{ send: (res: any, statut: number, corps: any) => any, guard: (req: any, res: any) => boolean, isLoggedIn?: (req: any) => boolean, depot?: any, faits?: any, porte?: () => Promise<any>, maintenant?: () => string, cfgClassement?: any, cfg?: any, biensConnus?: any[] }} d depot, faits, porte, date et réglages : remplacés par les tests seulement
 */
export async function opSansJustificatif(requete, res, { send, guard, isLoggedIn, ...o }) {
  if (requete.method === 'POST') return enregistrer(requete, res, { send, isLoggedIn, ...o });
  if (!guard(requete, res)) return undefined;
  if (requete.method !== 'GET') return send(res, 405, { error: 'methode', message: 'GET ou POST seulement' });
  const annees = new URL(requete.url, 'http://x').searchParams.getAll('an'), an = annees.length === 1 ? anneeLue(annees[0]) : null;
  if (!an) return send(res, 400, { error: 'annee', message: 'Année illisible' });
  /** @type {any} */ let lu;
  try { lu = await lireEntrees(an, o); } catch { console.warn('sans-justificatif', an, 'lecture-ratee'); return send(res, 503, { error: 'base', message: 'La base ne répond pas, réessayez.' }); }
  try {
    const r = { ...vueSansJustificatif(entreesDeVue(an, lu, o)), papiers_attendus: papiersAttendus(an, lu.liasse && lu.liasse.fin_lmnp, o.biensConnus || BIENS_LMNP) };
    console.log('sans-justificatif', an, r.code || 'a-jour', r.depenses ? r.depenses.length : '-', r.decisions ? r.decisions.length : '-');
    return send(res, 200, r);
  } catch { console.warn('sans-justificatif', an, 'erreur'); return send(res, 500, { error: 'serveur', message: 'La liste n’a pas pu être préparée.' }); }
}
