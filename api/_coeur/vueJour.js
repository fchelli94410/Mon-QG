// Cœur de Mon QG — vue « jour » (accueil), sortie de api.js le 14/12/2026 (C118 : « l'appli met 20 secondes à s'ouvrir »).
// Même objet rendu qu'avant (tests/vue-jour-rapide.test.js le compare à un instantané pris avec l'ancien code), mais :
//   - tout ce qui ne dépend de rien part en même temps, dès le début : agenda Outlook, faites, sources (D1, D6), brouillons
//     liés, « Fait seul », état des documents, et les états du cœur (qg_etat) lus plus loin (rangs, « N'oublie pas »,
//     noms et fiches des dossiers, rendez-vous liés, date du dernier tri du guichet) — chacun lu UNE fois (prelu) ;
//   - la file des questions (guichet, QUE5) et le nombre de dossiers partent dès que les données sont lues, en parallèle ;
//   - une ligne « vue jour » dans le journal Vercel donne la durée totale et l'heure de fin de chaque étape (ms depuis le début).
import { ajouterJours } from './dates.js';
import { PRENOM } from '../_config.js';
import { vueAccueil, manqueAccueil } from './accueilVue.js';
import { maJournee, unJourAReproposer, relancesADecider } from './regles.js';
import { lireDonnees, questionsDe, rendezVous, sourcesSures } from './api.js';

// États du cœur lus par la vue : estimations.js (estim:, ordre:), noublie.js, ligneInfos.js (noms_dossiers, fiche:),
// dossiersCoeur.js (fiche:, fiches:import, dossier-fini:), rendez-vous liés, brouillons liés, sources (tri:, robots:), guichet.
export const ETATS = ['estim:', 'ordre:', 'noublie:', 'noms_dossiers', 'fiche:', 'fiches:import', 'dossier-fini:', 'rdv-tache:', 'brouillon:', 'tri:', 'robots:', 'guichet:dernier_tri'];

/**
 * La base, avec ces états demandés tout de suite et gardés le temps d'une vue (une écriture d'une clé les fait relire).
 * @param {any} base @param {string[]} prefixes
 */
export function prelu(base, prefixes) {
  const memo = new Map(prefixes.map((p) => [p, Promise.resolve().then(() => base.etats(p))]));
  for (const p of memo.values()) p.catch(() => {}); // une panne est dite par celui qui lit (chacun son filet, comme avant)
  const b = Object.create(base);
  b.etats = (p) => (memo.has(p) ? /** @type {Promise<any>} */ (memo.get(p)).then((v) => structuredClone(v)) : base.etats(p)); // une copie pour chacun (relecture C118, F4)
  b.etatEcrire = (cle, v) => { for (const p of [...memo.keys()]) if (String(cle).startsWith(p)) memo.delete(p); return base.etatEcrire(cle, v); };
  return b;
}

/** Chrono léger : heure de fin de chaque étape, une ligne dans le journal (jamais pendant les tests). */
export function chrono(nom = 'vue jour') {
  const t0 = performance.now(), fins = /** @type {string[]} */ ([]);
  return {
    /** @template T @param {string} nom @param {Promise<T>} p @returns {Promise<T>} */
    etape: (nom, p) => p.finally(() => { fins.push(`${nom} ${Math.round(performance.now() - t0)}`); }),
    fin: () => { if (!process.env.NODE_TEST_CONTEXT) console.log(nom, Math.round(performance.now() - t0), 'ms |', fins.join(', ')); }
  };
}

/** @param {any} c le cœur @param {string} auj @param {{ synchro?: any, lecture?: boolean }} [o] */
export async function vueJour(c, auj, { synchro = null, lecture = false } = {}) {
  const ch = chrono();
  const base = prelu(c.base, ETATS), cp = { ...c, base };
  // tout de suite, en même temps que les données
  const pDocs = import('./inventaireDocs.js').then((I) => I.etatEnCache()); pDocs.catch(() => {});
  const pRv = ch.etape('agenda', rendezVous(auj, ajouterJours(auj, 7)));
  const pFaites = ch.etape('faites', base.lire('qg_taches', { statut: 'faite' }).catch(() => null));
  const pSources = ch.etape('sources', sourcesSures(cp));
  const pLiens = base.etats('brouillon:').catch(() => null);
  const pLies = base.etats('rdv-tache:').catch(() => ({}));
  const pFaitSeul = ch.etape('fait_seul', import('./faitSeul.js').then((F) => F.faitsSeulsVue(base, auj)).catch(() => [])); // REL2 : lignes « Fait seul » avec Annuler (DC03)
  const [T, N, L, D, S, R] = await Promise.all([import('./texte.js'), import('./noublie.js'), import('./ligneInfos.js'), import('./dossiersCoeur.js'), import('./semaine.js'), import('../_reglages_ecran.js')]);
  const d = await ch.etape('donnees', lireDonnees(cp));
  // dès les données lues : la file des questions (guichet) et le nombre de dossiers
  const pQ = ch.etape('questions', questionsDe(cp, d, { lecture, docs: pDocs }));
  const pDossiers = ch.etape('dossiers', D.nombreEnCours(base, d.taches)); // lot 5 (DOS1, ECR11) : fiches du cœur, jamais Notion ; illisible = null
  pQ.catch(() => {});
  // DOS1 : l'accueil n'affiche aucun dossier (lien « Dossiers » seul, spec É1 ligne 6) : ils ne sont plus lus ici
  // lot 1 (accueil v4) : faites du jour et brouillons liés (Réponses prêtes) ; illisible = null, jamais un faux 0
  const [rv, lies] = await Promise.all([pRv, pLies]);
  // 03/12 (Franck) : un rendez-vous qui dit la même chose qu'une tâche ouverte n'est montré qu'une fois (la tâche, avec l'heure)
  const ouvertesIds = new Set(d.taches.map((t) => t.id));
  const doublonsRdv = new Map();
  for (const e of rv.evenements) {
    const l = lies[e.id];
    const v = l && ouvertesIds.has(l.tache) ? null : T.comparer(e.titre || '', d.taches);
    const tache = l && ouvertesIds.has(l.tache) ? l.tache : (v && v.verdict === 'meme' ? v.element.id : null);
    if (tache) doublonsRdv.set(e.id, tache);
  }
  const j = maJournee({ ...d, evenements: rv.evenements.filter((e) => !doublonsRdv.has(e.id)) }, auj);
  const noublie = N.avecNoublie(base, j.lignes); // ECR7 : le champ « N'oublie pas » des tâches (champ à part : en même temps que les infos)
  const infos = L.avecInfos(j.lignes, d, base); // 08/12 : heure et dossier de chaque ligne (noms retenus, jamais Notion : DOS1)
  for (const [eid, tid] of doublonsRdv) {
    const e = rv.evenements.find((x) => x.id === eid);
    const ligne = j.lignes.find((l) => l.id === tid);
    if (e && ligne && e.debut && e.debut.slice(0, 10) === auj && e.debut.length > 10) ligne.detail = [`à ${e.debut.slice(11, 16).replace(':', ' h ')} (agenda)`, ligne.detail].filter(Boolean).join(' · ');
  }
  await ch.etape('lignes', Promise.all([noublie, infos]));
  const demain = ajouterJours(auj, 1);
  const rdvDemain = rv.evenements.filter((e) => e.debut && e.debut.slice(0, 10) === demain).sort((a, b) => a.debut.localeCompare(b.debut));
  const [faites, sources, liens, dossiersN, faitSeul, q] = await Promise.all([pFaites, pSources, pLiens, pDossiers, pFaitSeul, pQ]);
  const accueil = vueAccueil({ faites, lignes: j.lignes, relances: d.relances, taches: d.taches, liens, prenom: PRENOM }, auj); // ECR8, ECR11
  ch.fin();
  return {
    aujourdhui: auj,
    lignes: j.lignes,
    rendez_vous: j.rendez_vous,
    rendez_vous_demain: rdvDemain,
    // 28/11 : ligne « Cette semaine » sous les compteurs (dates butoirs et rendez-vous des 7 jours, sans ceux de demain déjà affichés)
    semaine: S.semaineAVenir({ ...d, evenements: rv.evenements }, auj, { sansRdvDemain: true }).slice(0, 5).map((x) => x.court),
    synchro,
    agenda: rv.agenda,
    reste: j.reste,
    dossiers_en_cours: dossiersN,
    ...accueil, // faites_jour, fait, en_retard, attends, reponses_pretes, prenom (lot 1)
    a_decider: relancesADecider(d.relances, auj).length,
    un_jour_a_revoir: unJourAReproposer(d.taches, auj).length,
    // DON1 (08/12) : sources qui ne répondent pas (D1 mails, D4 agenda, D6 robots), dites en clair ; MES4 : robots en panne
    manque: [...(rv.agenda !== 'ok' ? [{ source: 'D4', texte: 'Agenda pas lu : les rendez-vous ne sont pas affichés.' }] : []), ...sources.manque, ...manqueAccueil(accueil), ...(dossiersN == null ? [{ source: 'D3', texte: 'Dossiers en cours : illisibles pour l’instant (« ? » à l’écran, jamais un faux 0).' }] : [])], // M6 : un « ? » se dit aussi
    alertes_robots: sources.alertes,
    pannes_robots: sources.pannes ?? null, // D398 : bandeau rouge de l'accueil (robots en panne, depuis quand)
    fait_seul: faitSeul,
    n_oublie_pas: R.nOubliePas(), // ECR7 : un seul réglage (config/organisation.json › ecran)
    ...q
  };
}
