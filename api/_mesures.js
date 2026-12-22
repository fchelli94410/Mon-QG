// Mesures de « terminé » de l'organisation (08/12/2026, refonte agenda).
//  - MES2 (cahier agenda § MES ; cadrage § 5 T1 à T8 ; spec technique § 2 et § 9 ; plan de tests § 4.2) :
//    les 8 compteurs sont calculés chaque nuit (dernier passage de memoire.yml), gardés 30 jours glissants (le 31e jour efface
//    le 1er), lisibles par Claude (outil mon_journal). Rangés dans UNE clé de qg_etat, « mesures:jours » (un jour par date),
//    et non une clé par jour : ainsi rien n'est jamais supprimé de la base (SEC1 ; décision C23 de DECISIONS-AGENDA).
//  - MES3 (cadrage T1) : le 1er du mois, tirage de 10 relances fermées le mois précédent, liste au journal ; Claude les vérifie
//    contre la boîte mail dans une discussion (connecteur Mon QG) et note le résultat (noter_journal, champ « tirage »).
// Règle C10 (docs/DECISIONS-AGENDA.md) : mesuré indépendamment des règles contrôlées (motifs donnés par l’utilisateur, tirage).
// Les motifs (MES1) sont des lignes qg_historique « raison » (spec technique § 2) : apres.raison = un des 5 motifs ou « non classé ».
import { similariteComparee, autreMarque, marquesEgales } from './_coeur/texte.js';
import { maJournee, RELANCES_AVANT_DECISION } from './_coeur/regles.js';
import { relanceDue, doutesOuverts, CLE as CLE_BROUILLON } from './_coeur/relancesDues.js';
import { tacheDeRobot, horsListe, attenteDeClaude } from './_coeur/technique.js';
import { ajouterJours } from './_coeur/dates.js';

export const JOURS_GARDES = 30;
export const TIRAGE_TAILLE = 10;
export { tacheDeRobot }; // la règle vit dans api/_coeur/technique.js (C85 : une seule copie)
/** MES1 (motifs) n'existe pas encore : sans aucune ligne « raison », T1, la partie « effacées » de T2 et T8 ne sont pas mesurés. */
export const SANS_MOTIFS = 'motifs MES1 pas encore notés';
/** Ceux qui créent pour l'utilisateur sans qu'il le dise (T8 : « éléments créés par Mon QG ») ; l'écran, le micro, Siri et Claude non. */
const PAR_UTILISATEUR = new Set(['ecran', 'oral', 'siri', 'claude', 'mcp', 'utilisateur']);
/** Motifs de correction comptés par T8 (cadrage T8) ; « pas claire » compte pour T4. */
export const CORRECTIONS = ['tache_fausse', 'en_double', 'deja_repondu', 'mauvais_dossier'];

const plier = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/** Motif MES1 normalisé : « Déjà répondu » → deja_repondu ; absent → non_classe. @param {any} h ligne qg_historique */
export function raisonDe(h) {
  const r = plier((h && h.apres && (h.apres.raison || h.apres.motif)) || '').replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '');
  if (!r) return 'non_classe';
  if (/double|doublon/.test(r)) return 'en_double';
  if (/deja|regle/.test(r)) return 'deja_repondu';
  if (/fausse|faux/.test(r)) return 'tache_fausse';
  if (/clair/.test(r)) return 'pas_claire';
  if (/dossier/.test(r)) return 'mauvais_dossier';
  return r;
}
/** Jour mesuré par un passage de nuit : jour de Paris de (maintenant − 6 h) ; 00 h 30 à Paris compte pour la veille. */
export const jourMesure = (maintenant) => jourDe(new Date(maintenant - 6 * 3600e3).toISOString());
const jourDe = (iso) => (iso ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(iso)) : '');
const texteQ = (q) => plier(q && q.texte).replace(/\s+/g, ' ');

/** Paires de tâches ouvertes ressemblantes (50 à 90 %), ouvertes depuis plus de 24 h, sur lesquelles aucune question n'a été posée (T2). */
// T2 suit les règles de TAC9 (C85, regroupement.js) : « loyer 1 » / « loyer 2 » ne sont pas un doublon, ni une paire que le juge a dite
// « différente » (clé juge:a:b) ; une paire en attente de sa question (« a-poser ») compte toujours.
export function pairesSansQuestion(taches, questions, maintenant, juges = {}) {
  const vieilles = taches.filter((t) => t.statut === 'ouverte' && t.cree_le && maintenant - Date.parse(t.cree_le) > 24 * 3600e3);
  const textes = (questions || []).map((q) => JSON.stringify([q.action || null, q.contexte || null]));
  let n = 0;
  for (let i = 0; i < vieilles.length; i++) for (let j = i + 1; j < vieilles.length; j++) {
    if (autreMarque(vieilles[i].titre, vieilles[j].titre)) continue;
    const s = similariteComparee(vieilles[i].titre, vieilles[j].titre);
    if (s < 0.5 || (s >= 0.9 && marquesEgales(vieilles[i].titre, vieilles[j].titre))) continue; // relecture : ≥ 0,9 sans mêmes marques passe au juge (regroupement.js), donc compte
    const a = String(vieilles[i].id), b = String(vieilles[j].id);
    const v = juges[[a, b].sort().join(':')];
    if (v && v.verdict === 'different') continue;
    if (!textes.some((x) => x.includes(a) && x.includes(b))) n++;
  }
  return n;
}

/**
 * ECR10 (C172) : clarté des questions ouvertes, telles que l'écran et Claude les montrent (présentation de api.js). Une question est
 * complète si elle dit quoi (sa phrase), sa date, ce que font Oui et Non, et, quand elle parle d'un mail, de qui et quel objet.
 * « cachées » = jugées pas claires, jamais montrées. Causes seulement : aucun texte de question dans les mesures.
 * @param {any[]} questions @param {{ presenter: Function, documentQuestion: Function, taches?: any[], relances?: any[] }} o
 */
export function clarteQuestions(questions, { presenter, documentQuestion, taches = [], relances = [] }) {
  const manques = /** @type {Record<string, number>} */ ({});
  let vues = 0, completes = 0, cachees = 0;
  for (const q of questions.filter((x) => x.statut === 'ouverte')) {
    const p = presenter(q, { taches, relances });
    if (p.pas_claire) cachees++;
    if (p.inutile) continue;
    vues++;
    const d = documentQuestion(q), mail = (d && d.genre === 'mail') || !!(q.action && q.action.mail) || !!(q.contexte && q.contexte.mail_lien && !(d && d.genre === 'fichier'));
    const manque = [!(p.sous || p.titre) && 'quoi', !p.quand && 'date', !p.oui && 'oui', !p.non && 'non', mail && !p.qui && 'qui', mail && !p.objet && 'objet'].filter(Boolean);
    if (!manque.length) completes++;
    for (const m of manque) manques[String(m)] = (manques[String(m)] || 0) + 1;
  }
  return { vues, completes, cachees, manques };
}

/**
 * Les 8 compteurs d'un jour (pur). Chaque compteur : { valeur, ok, detail } ; ok = critère tenu ce jour-là (null = mesuré ailleurs).
 * @param {{ taches?: any[], relances?: any[], questions?: any[], historique?: any[], robots?: any, prepares?: Record<string, any>, t6?: any, juges?: Record<string, any> }} d tables lues (historique : au moins ce jour ; prepares : marques REL6 par id ; juges : avis du juge TAC9 par clé « a:b » ; t6 : mesure d'écran déjà notée ce jour-là)
 * @param {string} jour AAAA-MM-JJ (Paris) @param {{ maintenant?: number }} [o]
 */
export function compteursDuJour({ taches = [], relances = [], questions = [], historique = [], robots = null, prepares = {}, t6 = null, juges = {} }, jour, { maintenant = Date.parse(`${jour}T21:00:00Z`) } = {}) {
  const duJour = historique.filter((h) => jourDe(h.quand) === jour);
  // Faux zéro interdit : tant qu'aucun motif n'a jamais été noté (fenêtre lue), « 0 motif » ne veut rien dire.
  const motifsVus = historique.some((h) => h.action === 'raison');
  const raisons = duJour.filter((h) => h.action === 'raison').map((h) => ({ table: h.table_nom, raison: raisonDe(h) }));
  const nb = (r, table) => raisons.filter((x) => x.raison === r && (!table || x.table === table)).length;
  const ouvertes = taches.filter((t) => t.statut === 'ouverte');
  // T1 : relances fermées à la main avec le motif « déjà répondu » (le tirage du mois est compté à part, MES3)
  const t1 = motifsVus ? nb('deja_repondu', 'qg_relances') : null;
  // T2 : tâches effacées « en double » + paires ressemblantes laissées plus de 24 h sans question
  const effaceesDouble = motifsVus ? nb('en_double', 'qg_taches') : null, paires = pairesSansQuestion(ouvertes, questions, maintenant, juges);
  // T3 : tâches de robot (TAC2) dans la journée de l’utilisateur
  const robotsJour = ouvertes.filter((t) => t.date && t.date <= jour && tacheDeRobot(t)).length;
  // T4 : questions reposées après réponse ; marquées « pas claire » (réponse ou motif)
  const repondues = questions.filter((q) => q.statut === 'repondue' && q.repondu_le && q.repondu_le < jour).map(texteQ);
  const reposees = questions.filter((q) => q.posee_le === jour && repondues.includes(texteQ(q))).length;
  const pasClaires = questions.filter((q) => q.repondu_le === jour && /pas clair/i.test(String(q.reponse || ''))).length + (motifsVus ? nb('pas_claire') : 0);
  // T5 : relance due sans brouillon REL6 pour cette échéance (marque qg_etat « relance-brouillon:<id> » = { prochaine }) ;
  // hors attentes à décider (2 relances faites, REL7) et attentes avec une question de doute ouverte (REL6 attend la réponse).
  const doutes = doutesOuverts(questions);
  const nonPreparees = relances.filter((r) => relanceDue(r, jour) && !attenteDeClaude(r) && (r.nb_relances || 0) < RELANCES_AVANT_DECISION && !doutes.has(String(r.id))
    && !(prepares[r.id] && prepares[r.id].prochaine === r.prochaine)).length;
  const ids = new Set(maJournee({ taches: ouvertes, relances: relances.filter((r) => r.statut === 'ouverte') }, jour).lignes.map((l) => l.id));
  const absentes = ouvertes.filter((t) => t.date && t.date <= jour && !horsListe(t) && !ids.has(t.id)).length
    + relances.filter((r) => r.statut === 'ouverte' && r.genre === 'echeance' && r.prochaine && r.prochaine <= jour && !ids.has(r.id)).length;
  // T7 : robots de l'organisation rouges ce jour-là (api/_orga_robots.js, robots:etat) ; état non lu = inconnu, jamais 0
  const rob = robots && robots.jour === jour ? robots.rouges_du_jour || [] : null;
  // T8 : corrections avec motif pour 100 éléments créés par Mon QG ce jour-là
  const corrections = motifsVus ? raisons.filter((x) => CORRECTIONS.includes(x.raison)).length : null;
  const creees = duJour.filter((h) => h.action === 'creee' && !PAR_UTILISATEUR.has(String(h.par || ''))).length;
  const pour100 = motifsVus && creees ? Math.round((/** @type {number} */ (corrections) / creees) * 1000) / 10 : null;
  const t2ok = effaceesDouble === null ? (paires ? false : null) : effaceesDouble + paires === 0;
  const c = (valeur, ok, detail) => ({ valeur, ok, detail });
  return {
    jour,
    T1: t1 === null ? c(null, null, { mesure: SANS_MOTIFS }) : c(t1, t1 === 0, { deja_repondu: t1 }),
    T2: c((effaceesDouble || 0) + paires, t2ok, { effacees_en_double: effaceesDouble, paires_sans_question: paires, ...(effaceesDouble === null ? { mesure: SANS_MOTIFS } : {}) }),
    T3: c(robotsJour, robotsJour === 0, { taches_robot_dans_la_journee: robotsJour }),
    T4: c(reposees + pasClaires, reposees + pasClaires === 0, { affichees_en_meme_temps_max: 1, reposees, pas_claires: pasClaires, ...(motifsVus ? {} : { mesure: `motif « pas claire » : ${SANS_MOTIFS}` }) }),
    T5: c(nonPreparees + absentes, nonPreparees + absentes === 0, { relances_non_preparees: nonPreparees, dues_absentes: absentes }),
    // T6 : jamais calculé ici (C86 : la vue jour envoie toutes les tâches, « 0 cachée » serait toujours vrai) ; mesuré par le
    // navigateur du robot de nuit (robots/t6.mjs, C93), noté par noterT6 et gardé ici ; sans mesure : non mesuré (ok null), jamais un faux zéro.
    T6: t6 || c(null, null, { mesure: T6_SANS }),
    T7: c(rob ? rob.length : null, rob ? rob.length === 0 : null, rob ? { rouges: rob } : { mesure: 'état des robots non lu ce jour-là' }),
    T8: !motifsVus ? c(null, null, { mesure: SANS_MOTIFS, creees }) : c(pour100, pour100 === null ? corrections === 0 : pour100 <= 1, { corrections, creees })
  };
}

// ---------- T6 : mesure d'écran du robot de nuit (C93) ----------
export const T6_SANS = 'pas de mesure d’écran ce soir-là (robot de nuit, robots/t6.mjs)';
const entier = (n) => Number.isInteger(n) && n >= 0;
/**
 * Compteur T6 d'après le JSON du robot (comptes seulement). Tout ce qui n'est pas une mesure complète du bon jour
 * (absente, illisible, erreur, autre jour, taille manquante, aucune tâche à l'accueil) reste « non mesuré » (ok null).
 * valeur = pire des 3 tailles (tâches cachées + lignes qui sortent de l'écran) ; ok = valeur 0.
 * @param {any} brut texte JSON (paramètre t6 de l'op mesures-nuit) ou objet @param {string} jour AAAA-MM-JJ (Paris)
 */
export function t6DuRobot(brut, jour) {
  const sans = (mesure, plus = {}) => ({ valeur: null, ok: null, detail: { mesure, ...plus } });
  if (brut == null || brut === '') return sans(T6_SANS);
  let r = brut;
  if (typeof brut === 'string') { try { r = JSON.parse(brut); } catch { return sans('mesure d’écran illisible'); } }
  if (!r || typeof r !== 'object') return sans('mesure d’écran illisible');
  if (r.erreur) return sans(String(r.erreur).slice(0, 200));
  if (r.jour !== jour) return sans(`mesure d’écran d’un autre jour (${String(r.jour || '?').slice(0, 10)})`);
  const tailles = ['100', '150', '200'], p = r.par_taille || {};
  const complet = tailles.every((t) => p[t] && ['taches', 'cachees', 'coupees'].every((k) => entier(p[t][k])) && p[t].cachees + p[t].coupees <= p[t].taches);
  if (!complet) return sans('mesure d’écran incomplète (100, 150 et 200 % attendus)');
  const par_taille = Object.fromEntries(tailles.map((t) => [t, { taches: p[t].taches, cachees: p[t].cachees, coupees: p[t].coupees, ...(entier(p[t].titres_replies) ? { titres_replies: p[t].titres_replies } : {}) }]));
  if (tailles.every((t) => p[t].taches === 0)) return sans('aucune tâche à l’accueil ce soir-là : rien à mesurer', { par_taille });
  const valeur = Math.max(...tailles.map((t) => p[t].cachees + p[t].coupees));
  return { valeur, ok: valeur === 0, detail: { mesure: 'navigateur, accueil en ligne, 390 × 844, texte 100/150/200 %', par_taille } };
}

/** T6 déjà mesuré (ok vrai ou faux) d'un jour gardé, sinon null. @param {any} j */
const t6Garde = (j) => (j && j.T6 && j.T6.ok !== null && j.T6.ok !== undefined ? j.T6 : null);
/**
 * Dépôt de la mesure d'écran (op mesures-nuit, job « ecran-t6 » de memoire.yml, APRÈS les compteurs). Le jour est celui que le
 * robot a lu dans la vue (s'il est aujourd'hui ou hier pour le jour mesuré), sinon le jour mesuré. Une mesure (verte ou rouge)
 * déjà notée n'est jamais remplacée par « non mesuré ». Les 7 autres compteurs du jour ne sont pas touchés.
 * @param {{ base: any, brut: any, maintenant?: number }} o
 */
export async function noterT6({ base, brut, maintenant = Date.now() }) {
  const jm = jourMesure(maintenant);
  let r = brut;
  if (typeof brut === 'string') { try { r = JSON.parse(brut); } catch { r = null; } }
  const jr = r && typeof r === 'object' ? String(r.jour || '') : '';
  const jour = /^\d{4}-\d\d-\d\d$/.test(jr) && jr <= jm && jr >= ajouterJours(jm, -1) ? jr : jm;
  const t6 = t6DuRobot(brut, jour);
  const deja = await base.etats('mesures:');
  const avant = (deja.jours && deja.jours.jours) || {};
  const garde = t6Garde(avant[jour]);
  if (t6.ok === null && garde) return { ok: true, jour, garde: true, T6: garde.ok, raison: t6.detail.mesure };
  const jours = garderTrente({ ...avant, [jour]: { ...(avant[jour] || { jour }), T6: t6 } }, jm);
  await base.etatEcrire('mesures:jours', { maj: new Date(maintenant).toISOString(), jours });
  return { ok: true, jour, T6: t6.ok, valeur: t6.valeur, ...(t6.ok === null ? { raison: t6.detail.mesure } : {}) };
}
/** op mesures-nuit (robot GitHub) : la mesure T6 du robot d'écran. @param {any} brut */
export async function noterT6Serveur(brut) {
  const base = await baseServeur();
  return base ? noterT6({ base, brut }) : { ok: false, message: 'base pas branchée' };
}

/** Les 30 derniers jours jusqu'à `jour` compris (le 31e efface le 1er). @param {Record<string, any>} jours @param {string} jour */
export const garderTrente = (jours, jour) => Object.fromEntries(Object.entries(jours || {}).filter(([j]) => /^\d{4}-\d\d-\d\d$/.test(j) && j > ajouterJours(jour, -JOURS_GARDES) && j <= jour).sort(([a], [b]) => a.localeCompare(b)));

/**
 * Résumé sur 30 jours pour Claude : chaque compteur, ses jours ratés, et T8 sur l'ensemble.
 * @param {Record<string, any>} etats jours gardés (clé « mesures:jours »)
 */
export function resumeMesures(etats) {
  const jours = Object.keys(etats).filter((j) => /^\d{4}-\d\d-\d\d$/.test(j)).sort().map((j) => etats[j]);
  const ids = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'];
  const corr = jours.reduce((n, x) => n + ((x.T8 && x.T8.detail && x.T8.detail.corrections) || 0), 0);
  const cree = jours.reduce((n, x) => n + ((x.T8 && x.T8.detail && x.T8.detail.creees) || 0), 0);
  return {
    nb_jours: jours.length,
    premier: jours.length ? jours[0].jour : null,
    dernier: jours.length ? jours[jours.length - 1].jour : null,
    criteres: Object.fromEntries(ids.map((id) => [id, { jours_rates: jours.filter((x) => x[id] && x[id].ok === false).map((x) => x.jour), jours_non_mesures: jours.filter((x) => !x[id] || x[id].ok === null).length }])),
    T8_sur_30_jours: { corrections: corr, creees: cree, pour100: cree ? Math.round((corr / cree) * 1000) / 10 : null },
    jours
  };
}

/**
 * MES2 : calcule les compteurs du jour et les range avec les 29 jours précédents (clé « mesures:jours », jamais de suppression).
 * T6 n'est pas calculé ici : une mesure d'écran déjà notée ce jour-là (noterT6) est gardée, jamais réécrite en « non mesuré ».
 * @param {{ base: any, maintenant?: number }} o
 */
export async function mesuresNuit({ base, maintenant = Date.now() }) {
  const jour = jourMesure(maintenant);
  const depuis = ajouterJours(jour, -31); // T5 : une relance due depuis longtemps a pu être préparée il y a des jours
  const [taches, relances, questions, historique, rob, deja, marques, juges] = await Promise.all([
    base.lire('qg_taches', { statut: 'ouverte' }), base.lire('qg_relances'), base.lire('qg_questions'),
    base.lire('qg_historique', { quand: { gte: depuis } }), base.etats('robots:'), base.etats('mesures:'), base.etats(CLE_BROUILLON), base.etats('juge:').catch(() => ({}))
  ]);
  const prepares = Object.fromEntries(Object.entries(marques || {}).map(([k, v]) => [k.startsWith(CLE_BROUILLON) ? k.slice(CLE_BROUILLON.length) : k, v]));
  const compteurs = compteursDuJour({ taches, relances, questions, historique, robots: rob.etat || null, prepares, juges: juges || {}, t6: t6Garde(((deja.jours && deja.jours.jours) || {})[jour]) }, jour, { maintenant });
  // ECR10 (C172) : à côté des 8 compteurs, sans changer T4 ; panne = non mesuré, jamais un faux 100 %
  const clarte = await import('./_coeur/api.js').then((a) => clarteQuestions(questions, { presenter: a.presenter, documentQuestion: a.documentQuestion, taches, relances: relances.filter((r) => r.statut === 'ouverte') })).catch((e) => ({ mesure: `clarté non mesurée : ${e.message}` }));
  Object.assign(compteurs.T4.detail, { clarte });
  const avant = (deja.jours && deja.jours.jours) || {};
  const jours = garderTrente({ ...avant, [jour]: compteurs }, jour);
  const effaces = Object.keys(avant).filter((j) => !(j in jours));
  await base.etatEcrire('mesures:jours', { maj: new Date(maintenant).toISOString(), jours });
  return { ok: true, jour, compteurs, effaces };
}

// ---------- MES3 : tirage du mois ----------
/** Mois précédent « AAAA-MM ». @param {string} mois */
export const moisAvant = (mois) => { const [a, m] = mois.split('-').map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`; };
/**
 * 10 relances fermées le mois `mois` (attentes, pas les échéances), tirées au hasard mais toujours les mêmes pour ce mois
 * (graine = le mois) : le tirage se refait à l'identique pour le vérifier. @param {any[]} relances @param {string} mois AAAA-MM
 */
export function tirer(relances, mois, n = TIRAGE_TAILLE) {
  const fermees = relances.filter((r) => r.statut === 'fermee' && r.genre !== 'echeance' && String(r.ferme_le || '').startsWith(mois)).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  let g = [...mois].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const alea = () => { g = (g * 1103515245 + 12345) >>> 0; return g / 2 ** 32; };
  for (let i = fermees.length - 1; i > 0; i--) { const j = Math.floor(alea() * (i + 1)); [fermees[i], fermees[j]] = [fermees[j], fermees[i]]; }
  return fermees.slice(0, n).map((r) => ({ id: r.id, objet: r.objet, contact: r.contact || '', envoye_le: r.envoye_le || null, ferme_le: r.ferme_le, ferme_raison: r.ferme_raison || '', ferme_par: r.ferme_par || '', conversation_id: r.conversation_id || null }));
}
/** Texte du journal pour un tirage. */
export function texteTirage(mois, liste) {
  const l = liste.map((r, i) => `${i + 1}. ${r.objet}${r.contact ? ` (${r.contact})` : ''} : fermée le ${r.ferme_le}${r.ferme_raison ? `, ${r.ferme_raison}` : ''} [${r.id}]`);
  return { titre: `Tirage du mois ${mois} : ${liste.length} relance${liste.length > 1 ? 's' : ''} fermée${liste.length > 1 ? 's' : ''} à vérifier par Claude contre la boîte mail`, resume: (l.join('\n') || 'aucune relance fermée ce mois-là').slice(0, 1900) };
}
/**
 * Un tirage par mois : le premier passage du mois tire les relances fermées le mois précédent, écrit tirage:<mois> et la liste au journal.
 * @param {{ base: any, journal?: (o: { type?: string, titre: string, resume: string }) => Promise<any>, maintenant?: number }} o
 */
export async function tirageDuMois({ base, journal, maintenant = Date.now() }) {
  const mois = jourMesure(maintenant).slice(0, 7);
  const deja = (await base.etats('tirage:'))[mois];
  if (deja) return { fait: false, mois, raison: 'tirage du mois déjà fait' };
  const liste = tirer(await base.lire('qg_relances', { statut: 'fermee' }), moisAvant(mois));
  const t = texteTirage(moisAvant(mois), liste);
  await base.etatEcrire(`tirage:${mois}`, { mois_verifie: moisAvant(mois), tire_le: new Date(maintenant).toISOString(), liste, resultat: null });
  const noter = journal || (async (x) => (await import('./_coeur/guichetProd.js')).noterJournal(x));
  await noter({ type: 'Activité', ...t }).catch(() => null);
  return { fait: true, mois, liste };
}
/** Résultat de la vérification par Claude (noter_journal, champ tirage). @param {any} base @param {string} mois @param {string} texte */
export async function noterResultatTirage(base, mois, texte) {
  const v = (await base.etats('tirage:'))[mois];
  if (!v) return { ok: false, message: `aucun tirage pour ${mois}` };
  const ecarts = Number((/(\d+)\s*écart/i.exec(texte) || [])[1] ?? (/(aucun|0) écart/i.test(texte) ? 0 : NaN));
  await base.etatEcrire(`tirage:${mois}`, { ...v, resultat: { quand: new Date().toISOString(), texte: String(texte).slice(0, 1500), ecarts: Number.isNaN(ecarts) ? null : ecarts } });
  return { ok: true };
}

/** Lecture pour Claude (outil mon_journal) : 30 jours de compteurs et le dernier tirage. @param {any} base */
export async function lireMesures(base) {
  const [m, t] = await Promise.all([base.etats('mesures:'), base.etats('tirage:')]);
  const jours = (m.jours && m.jours.jours) || {};
  const mois = Object.keys(t).sort().pop();
  return { ...resumeMesures(jours), tirage: mois ? { mois, ...t[mois] } : null };
}

async function baseServeur() {
  const { coeurActif } = await import('./_coeur/robots.js');
  return coeurActif() ? (await import('./_coeur/base.js')).baseSupabase() : null;
}
/** noter_journal (champ tirage) : résultat de la vérification. @param {string} mois @param {string} texte */
export async function resultatTirageServeur(mois, texte) {
  const base = await baseServeur();
  return base ? noterResultatTirage(base, mois, texte) : { ok: false, message: 'base pas branchée' };
}
/** mon_journal : mesures des 30 jours et dernier tirage (null si la base n'est pas branchée). */
export async function lireMesuresServeur() {
  const base = await baseServeur();
  return base ? lireMesures(base) : null;
}

/** Route op=garde quoi=mesures (robot memoire.yml, dernier passage du jour) : compteurs de la nuit puis tirage du mois. */
export async function mesuresServeur() {
  const { coeurActif } = await import('./_coeur/robots.js');
  if (!coeurActif()) return { ok: false, message: 'base pas branchée' };
  const base = (await import('./_coeur/base.js')).baseSupabase();
  return compteursEtPlace({ mesures: () => mesuresNuit({ base }), tirage: () => tirageDuMois({ base }), taille: async () => (await import('./_taille_base.js')).tailleBase() });
}
/**
 * 22/12 (lot alertes-2) : la place (base, disque) est lue d'abord et rendue même si les compteurs ne peuvent pas s'écrire : base pleine
 * ou en lecture seule, c'est ce jour-là qu'elle sert. Pannes dites par leur code : la réponse va au journal public de GitHub.
 * @param {{ mesures: () => Promise<any>, tirage: () => Promise<any>, taille: () => Promise<any> }} o
 */
export async function compteursEtPlace({ mesures, tirage, taille }) {
  const { codeRefus } = await import('./_ecriture_base.js');
  const panne = (/** @type {unknown} */ e) => ({ ok: false, erreur: codeRefus(e) });
  const place = await Promise.resolve().then(taille).catch(panne);
  /** @type {any} */ let m;
  try { m = await mesures(); } catch (e) { return { ok: false, place, erreur: `compteurs pas gardés (${codeRefus(e)})` }; }
  const t = /** @type {any} */ (await Promise.resolve().then(tirage).catch((e) => ({ fait: false, erreur: codeRefus(e) })));
  return { ok: true, place, jour: m.jour, effaces: m.effaces.length, ratés: Object.entries(m.compteurs).filter(([, v]) => v && typeof v === 'object' && v.ok === false).map(([k]) => k), tirage: t.fait ? t.liste.length : t.raison || t.erreur };
}
