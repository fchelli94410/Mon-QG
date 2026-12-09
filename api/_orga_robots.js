// Robots de l'organisation et sources de données (08/12/2026, refonte agenda).
//  - MES4 (cahier agenda ; spec technique § 9 ; plan de tests § 4.2) : un robot de l'organisation rouge (tri des mails,
//    robots de nuit, étape « copie » de la sauvegarde) devient une alerte le jour même sur l'accueil. Les étapes compta de
//    sauvegarde.yml ne sont pas jugées : seule l'étape « Copier les tables » (id « copie ») est lue, sans toucher ce fichier.
//  - D6 (lecteur de l'état des robots, cahier § Sources) : lu à chaque passage du tri ; GitHub illisible = « état des robots
//    inconnu » (alerte, DON1).
//  - D1 (DON1) : « mails non lus depuis … » quand le dernier tri réussi est plus vieux que le passage prévu
//    (config/organisation.json › robots, MAI3).
//  - C96 (09/12, offre gratuite GitHub) : tri et mémoire lancés par les crons Vercel (heures de config/organisation.json ›
//    robots, une entrée par heure dans vercel.json) ; surveillance.yml ne se lance plus à la fin de chaque robot : le dernier
//    passage de CHAQUE robot GitHub est lu ici (robotsGithub), rouge = alerte « en panne » à son nom, vert = alerte fermée.
// Aucune écriture hors de qg_etat (clés tri:dernier, tri:nuit, robots:etat) et des alertes existantes (api/_garde.js).
import { createRequire } from 'node:module';
import { DEPOT } from './_config.js';

const req = createRequire(import.meta.url);
/** Heures prévues des robots (UTC, cron) : config/organisation.json › robots. @type {Record<string, string>} */
export const HEURES = (() => { try { return req('../config/organisation.json').robots || {}; } catch { return {}; } })();
const MIN = 60e3, H = 60 * MIN;

/** Robots suivis (MES4). `alerteIci` : personne d'autre ne prévient (les robots GitHub préviennent eux-mêmes ou par surveillance.yml). */
// C96 (09/12, offre gratuite) : le tri et la mémoire passent par les crons Vercel (vercel.json) ; leur état est celui noté par le
// serveur (tri:dernier, synchro), plus les passages de GitHub (tri-mails.yml et memoire.yml ne sont plus lancés qu'à la main).
export const ROBOTS = [
  { id: 'tri', nom: 'Tri des mails', alerteIci: true },
  { id: 'memoire', nom: 'Mémoire et robots de nuit' },
  { id: 'nuit', nom: 'Rangement de nuit des mails', alerteIci: true },
  { id: 'copie', nom: 'Copie de la sauvegarde', workflow: 'sauvegarde.yml', etape: 'copie', etapeNom: 'Copier les tables' }
];
export const ETAT_PERIME_MS = 8 * H; // le tri passe toutes les 3 h, 6 h la nuit (MAI3) : au-delà de 8 h, l'état n'est plus su
export const NUIT_MAX_MS = 26 * H; // rangement de nuit : une fois par nuit (cron Vercel)
export const COPIE_MAX_MS = 30 * H; // sauvegarde : une fois par nuit
export const RETARD_GITHUB_MS = 60 * MIN; // GitHub lance souvent ses robots en retard : 1 h de tolérance
/** C86 (MES4) : la mémoire passe toutes les 3 h (MAI3) ; plus de 8 h sans passage = robot arrêté (GitHub coupe parfois les robots
 *  programmés), rouge et prévenu ici : un robot qui ne tourne plus ne peut pas prévenir lui-même. */
export const MEMOIRE_MAX_MS = 8 * H;
/** C96 : le tri passe toutes les 3 h (cron Vercel, ± 59 min) : plus de 8 h sans passage réussi = rouge. */
export const TRI_MAX_MS = 8 * H;

// ---------- C96 (09/12) : tous les robots GitHub, lus ici au lieu de surveillance.yml (un job à chaque fin de robot, ~5 000 min/mois) ----------
// Une seule lecture : les passages terminés depuis 2 jours, le dernier de chaque robot. Le nom de l'alerte est le nom du robot
// (« name: » du fichier), comme surveillance.yml : une alerte déjà ouverte par elle se ferme ici. Aucun nom de robot écrit ici.
/** Robots qui préviennent eux-mêmes ou lus à part (pas d'alerte en double). */
export const GITHUB_A_PART = ['.github/workflows/surveillance.yml', '.github/workflows/memoire.yml', '.github/workflows/tri-mails.yml'];
/** @param {any[]} runs passages (API GitHub /actions/runs) @returns {{ id: string, nom: string, etat: 'ok'|'rouge', quand: string|null, lien: string|null }[]} */
export function robotsGithub(runs) {
  const parWf = new Map();
  for (const r of runs || []) {
    if (!r || r.status !== 'completed' || ['cancelled', 'skipped', 'neutral'].includes(r.conclusion) || GITHUB_A_PART.includes(r.path)) continue;
    const k = String(r.workflow_id || r.name);
    const avant = parWf.get(k);
    if (!avant || String(r.created_at) > String(avant.created_at)) parWf.set(k, r);
  }
  return [...parWf.values()].filter((r) => ROUGE.has(r.conclusion) || r.conclusion === 'success').sort((a, b) => String(a.name).localeCompare(String(b.name)))
    .map((r) => ({ id: 'gh:' + (r.workflow_id || r.name), nom: String(r.name || 'robot'), etat: ROUGE.has(r.conclusion) ? 'rouge' : 'ok', quand: r.created_at || null, lien: r.html_url || null, github: true }));
}

/**
 * Passage prévu le plus récent à `t` ou avant, pour un cron « M H1-H2/P * * * » (UTC). null si la forme n'est pas lue.
 * @param {string} cron @param {number} t
 */
export function passagePrecedent(cron, t) {
  const m = /^(\d+) (\d+)-(\d+)\/(\d+) \* \* \*$/.exec(String(cron || '').trim());
  if (!m) return null;
  const [min, de, a, pas] = m.slice(1).map(Number);
  const heures = [];
  for (let h = de; h <= a; h += pas) heures.push(h);
  const d = new Date(t);
  for (let j = 0; j < 2; j++) {
    const jour = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - j);
    for (const h of [...heures].reverse()) { const x = jour + h * H + min * MIN; if (x <= t) return x; }
  }
  return null;
}

const parisCourt = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '?';
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month} à ${Number(p.hour)} h ${p.minute}`;
};
export const jourParisDe = (/** @type {number} */ t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(t));

// ---------- D1 : les mails sont-ils lus ? ----------
/**
 * @param {{ quand?: string, statut?: string, ok_le?: string } | null} dernier valeur de qg_etat « tri:dernier »
 * @param {number} [maintenant] @param {string} [cron] heures prévues du tri
 * @returns {null | { source: 'D1', texte: string }} null = mails lus à temps
 */
export function manqueMails(dernier, maintenant = Date.now(), cron = HEURES.tri) {
  const ok = dernier && dernier.ok_le ? Date.parse(dernier.ok_le) : NaN;
  if (Number.isNaN(ok)) return { source: 'D1', texte: 'Mails non lus : aucun tri des mails connu. Rien n’est fermé ni créé depuis les mails.' };
  const prevu = passagePrecedent(cron, maintenant - RETARD_GITHUB_MS);
  const limite = prevu != null ? prevu - 5 * MIN : maintenant - 4 * H - RETARD_GITHUB_MS;
  if (ok >= limite) return null;
  return { source: 'D1', texte: `Mails non lus depuis le ${parisCourt(dernier && dernier.ok_le)}. Rien n’est fermé ni créé depuis les mails.` };
}

// ---------- D6 et MES4 : état des robots ----------
const ROUGE = new Set(['failure', 'timed_out', 'startup_failure']);
/** C93 : nom des runs « T6 seul » de memoire.yml (run-name) ; ils ne lancent pas la mémoire, donc ne disent rien de son état. */
export const RUN_T6 = 'T6 seul (écran de nuit)';
const runT6 = (x) => !!x && String(x.display_title || '') === RUN_T6;
/** État d'un robot GitHub d'après ses derniers passages terminés (du plus récent au plus ancien). @param {any[]} runs */
export function etatRuns(runs) {
  const r = (runs || []).find((x) => x && x.status === 'completed' && !['cancelled', 'skipped', 'neutral'].includes(x.conclusion));
  if (!r) return { etat: 'inconnu', quand: null };
  return { etat: ROUGE.has(r.conclusion) ? 'rouge' : r.conclusion === 'success' ? 'ok' : 'inconnu', quand: r.created_at || null, lien: r.html_url || null };
}
/** État de l'étape « copie » d'un passage de la sauvegarde (jobs GitHub). Les autres étapes (compta) ne comptent pas. */
export function etatEtape(jobs, etapeNom) {
  for (const j of (jobs && jobs.jobs) || []) {
    const s = (j.steps || []).find((x) => x.name === etapeNom);
    if (s) return { etat: s.conclusion === 'success' ? 'ok' : ROUGE.has(s.conclusion) || s.conclusion === 'failure' ? 'rouge' : 'inconnu', quand: s.completed_at || j.completed_at || null };
  }
  return { etat: 'inconnu', quand: null };
}
/** État d'un passage noté par le serveur (tri:dernier, tri:nuit). @param {any} v @param {number} maxMs @param {number} maintenant */
export function etatServeur(v, maxMs, maintenant) {
  if (!v || !v.quand) return { etat: 'inconnu', quand: null };
  if (v.statut === 'Raté') return { etat: 'rouge', quand: v.quand, detail: 'passage raté' };
  if (maintenant - Date.parse(v.quand) > maxMs) return { etat: 'rouge', quand: v.quand, detail: `pas passé depuis le ${parisCourt(v.quand)}` };
  return { etat: 'ok', quand: v.quand };
}

const ghTok = () => (process.env.GITHUB_DISPATCH_TOKEN || '').trim();
/** Lecture de l'API GitHub (null si pas de clé, { erreur } si refus). @param {string} url */
export async function ghLire(url) {
  if (!ghTok() || !DEPOT) return null;
  const r = await fetch('https://api.github.com/repos/' + DEPOT + url, { headers: { Authorization: 'Bearer ' + ghTok(), Accept: 'application/vnd.github+json', 'User-Agent': 'mon-qg', 'X-GitHub-Api-Version': '2022-11-28' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) return { erreur: r.status };
  return r.json();
}

/**
 * Lit l'état des 4 robots (MES4). Dépendances injectables (tests).
 * @param {{ gh?: (url: string) => Promise<any>, tri?: any, nuit?: any, synchro?: any, maintenant?: number }} [o] tri, nuit : valeurs tri:dernier et tri:nuit ; synchro : dernier passage de la mémoire (C93)
 * @returns {Promise<{ id: string, nom: string, etat: 'ok'|'rouge'|'inconnu', quand: string|null, lien?: string|null, detail?: string, arrete?: boolean, github?: boolean }[]>} arrete : plus aucun passage (C86)
 */
export async function lireRobots({ gh = ghLire, tri = null, nuit = null, synchro = null, maintenant = Date.now() } = {}) {
  const lu = (/** @type {() => Promise<any>} */ p) => Promise.resolve().then(p).then((x) => (x && !x.erreur ? x : null), () => null);
  const runs = async (wf) => { const x = await lu(() => gh(`/actions/workflows/${wf}/runs?per_page=5&status=completed`)); return x && Array.isArray(x.workflow_runs) ? x.workflow_runs : null; };
  // C96 : tous les autres robots GitHub (lecture qui ne coûte aucune minute GitHub), en même temps ; illisible = rien de plus
  // (la copie dit déjà « inconnu » quand GitHub ne répond pas)
  const depuis = new Date(maintenant - 2 * 24 * H).toISOString().slice(0, 10);
  const tousP = lu(() => gh(`/actions/runs?per_page=100&status=completed&created=%3E%3D${depuis}`));
  const fixes = await Promise.all(ROBOTS.map(async (r) => {
    /** @type {any} */
    let e;
    if (r.id === 'nuit') e = etatServeur(nuit, NUIT_MAX_MS, maintenant);
    else if (r.id === 'tri') e = etatServeur(tri, TRI_MAX_MS, maintenant);
    else if (r.id === 'memoire') { e = etatServeur(synchro, MEMOIRE_MAX_MS, maintenant); if (e.etat === 'rouge') e = { ...e, arrete: true }; }
    else if (r.id === 'copie') {
      const l = await runs(/** @type {string} */ (r.workflow));
      const der = l && l.find((x) => x.status === 'completed');
      if (!l) e = { etat: 'inconnu', quand: null, detail: 'GitHub ne répond pas' };
      else if (!der) e = { etat: 'inconnu', quand: null, detail: 'aucun passage' };
      else {
        const jobs = await lu(() => gh(`/actions/runs/${der.id}/jobs`));
        e = jobs ? { ...etatEtape(jobs, r.etapeNom), lien: der.html_url || null } : { etat: 'inconnu', quand: null, detail: 'GitHub ne répond pas' };
        if (e.etat === 'ok' && maintenant - Date.parse(der.created_at) > COPIE_MAX_MS) e = { etat: 'rouge', quand: der.created_at, detail: `pas de copie depuis le ${parisCourt(der.created_at)}`, lien: e.lien, arrete: true };
      }
    } else {
      const l = await runs(/** @type {string} */ (r.workflow));
      e = l ? etatRuns(l) : { etat: 'inconnu', quand: null, detail: 'GitHub ne répond pas' };
    }
    return { id: r.id, nom: r.nom, ...e };
  }));
  const tous = await tousP;
  return [...fixes, ...(tous && Array.isArray(tous.workflow_runs) ? robotsGithub(tous.workflow_runs) : [])];
}

/**
 * MES4, aux passages du tri lancés par un robot (GitHub ou cron, jamais par l'écran) : lit l'état, le garde (robots:etat, avec
 * les robots rouges du jour pour T7) et prévient pour le robot que personne d'autre ne surveille (rangement de nuit).
 * Relecture du 08/12 (GRAVE 1) : alerte et « rétabli » seulement quand l'état de ce robot CHANGE (sinon une ligne de journal
 * à chaque passage) ; un seul passage à la fois (verrou) : deux passages simultanés ne préviennent jamais deux fois.
 * @param {{ base: any, gh?: (url: string) => Promise<any>, alerter?: (o: { robot: string, lien?: string }) => Promise<any>, retablir?: (o: { robot: string }) => Promise<any>, maintenant?: number }} o
 * @returns {Promise<any>} l'état gardé, ou null si un autre passage le lit déjà
 */
export async function surveillerRobots({ base, gh = ghLire, alerter, retablir, maintenant = Date.now() }) {
  if (!(await base.prendreVerrou(VERROU_ROBOTS, 30000, maintenant))) return null;
  try {
    const [tri, rob, syn] = await Promise.all([base.etats('tri:'), base.etats('robots:'), base.etats('synchro').catch(() => ({}))]);
    const robots = await lireRobots({ gh, tri: tri.dernier || null, nuit: tri.nuit || null, synchro: syn[''] || null, maintenant });
    const jour = jourParisDe(maintenant), avant = rob.etat || null;
    const rouges = [...new Set([...(avant && avant.jour === jour ? avant.rouges_du_jour || [] : []), ...robots.filter((r) => r.etat === 'rouge').map((r) => r.nom)])];
    const g = alerter || retablir ? null : await import('./_garde.js');
    const avantDe = (/** @type {string} */ id) => (avant && Array.isArray(avant.robots) ? avant.robots : []).find((x) => x.id === id) || {};
    const ancien = (id) => avantDe(id).etat || null;
    // Relecture du 08/12 : si l'alerte n'a pas pu être donnée, l'état « rouge » n'est pas gardé (« inconnu » à la place) :
    // le passage suivant la retente, au lieu de croire qu'elle a déjà été donnée.
    const gardes = [];
    for (const r of robots) {
      const a = ancien(r.id);
      const donner = () => Promise.resolve().then(() => (alerter || /** @type {any} */ (g).alerte)({ robot: r.nom, lien: r.lien || '' })).then((x) => !(x && x.ok === false), () => false);
      // relecture C86 (M1) : « rétabli » raté (base injoignable…) = marque alerte_ici gardée, la fermeture est retentée au passage suivant
      const fermer = () => Promise.resolve().then(() => (retablir || /** @type {any} */ (g).retabli)({ robot: r.nom })).then((x) => !(x && x.ok === false), () => false);
      const ouverte = !!avantDe(r.id).alerte_ici;
      if (!r.github && !ROBOTS.find((y) => y.id === r.id)?.alerteIci) {
        // C86 (MES4) : un robot GitHub arrêté (plus aucun passage, `arrete`) ne prévient pas lui-même : l'alerte est donnée ici
        // (marque alerte_ici gardée tant qu'elle est ouverte) et fermée ici quand il repasse vert (son propre « rétabli » porte
        // le nom du robot GitHub, pas celui de l'alerte). Alerte pas donnée : « inconnu », retentée au passage suivant.
        if (r.arrete && !ouverte) gardes.push((await donner()) ? { ...r, alerte_ici: true } : { ...r, etat: 'inconnu', detail: 'alerte pas donnée, retentée au prochain passage' });
        else if (ouverte && r.etat === 'ok') gardes.push((await fermer()) ? r : { ...r, alerte_ici: true });
        else gardes.push(ouverte ? { ...r, alerte_ici: true } : r);
        continue;
      }
      if (r.etat === 'rouge' && a !== 'rouge') {
        const ok = await donner();
        gardes.push(ok ? r : { ...r, etat: 'inconnu', detail: 'alerte pas donnée, retentée au prochain passage' });
      } else {
        // C96 : un robot GitHub vu pour la première fois vert ferme l'alerte que surveillance.yml avait pu ouvrir
        if (r.etat === 'ok' && (a === 'rouge' || ouverte || (r.github && a === null))) gardes.push((await fermer()) ? r : { ...r, alerte_ici: true });
        else gardes.push(ouverte && r.etat !== 'ok' ? { ...r, alerte_ici: true } : r);
      }
    }
    const etat = { quand: new Date(maintenant).toISOString(), jour, robots: gardes, rouges_du_jour: rouges };
    await base.etatEcrire('robots:etat', etat);
    return etat;
  } finally { await base.lacherVerrou(VERROU_ROBOTS).catch(() => {}); }
}
export const VERROU_ROBOTS = 'verrou:robots-etat';
export const VERROU_TRI_ETAT = 'verrou:tri-etat';

/**
 * DON1 (D6) et MES4 pour l'écran : alertes des robots rouges, et « état des robots inconnu » si l'état n'est pas lu.
 * @param {any} v valeur de qg_etat « robots:etat » @param {number} [maintenant]
 * @returns {{ alertes: { robot: string, texte: string }[], manque: null | { source: 'D6', texte: string } }}
 */
export function lectureRobots(v, maintenant = Date.now()) {
  if (!v || !v.quand || !Array.isArray(v.robots) || maintenant - Date.parse(v.quand) > ETAT_PERIME_MS) {
    return { alertes: [], manque: { source: 'D6', texte: `État des robots inconnu${v && v.quand ? ` depuis le ${parisCourt(v.quand)}` : ''} : à faire vérifier par Claude.` } };
  }
  const alertes = v.robots.filter((r) => r.etat === 'rouge').map((r) => ({ robot: r.nom, texte: `Robot « ${r.nom} » en panne${r.detail ? ` (${r.detail})` : ''} : le faire réparer par Claude.` }));
  const inconnus = v.robots.filter((r) => r.etat === 'inconnu').map((r) => r.nom);
  return { alertes, manque: inconnus.length ? { source: 'D6', texte: `État des robots inconnu (${inconnus.join(', ')}) : à faire vérifier par Claude.` } : null };
}

/** Robots GitHub supprimés : plus aucun passage réussi ne fermera leur alerte « en panne » ; le passage du tri la ferme (RET1, C81 ; RET5, C89). */
export const ROBOTS_RETIRES = ['Secours Gemini (brief du matin)', 'Regroupement des dossiers mails', 'Méthode de recherche'];

/**
 * Ferme l'alerte du robot du tri, et celle d'un robot retiré (tâche « en panne » ou ligne du journal technique), si elle est
 * ouverte ; rien sinon. Mêmes deux lectures qu'avant, quel que soit le nombre de robots.
 * @param {any} b base @param {(o: { robot: string }) => Promise<any>} [retablir] @returns {Promise<boolean>} au moins une fermée
 */
export async function fermerAlerteTri(b, retablir) {
  const noms = [/** @type {any} */ (ROBOTS.find((r) => r.id === 'tri')).nom, ...ROBOTS_RETIRES];
  const g = await import('./_garde.js');
  const ouvertes = await b.lire('qg_taches', { statut: 'ouverte' }).catch(() => []);
  const techniques = await (await import('./_coeur/technique.js')).ouvertesTechniques(b).catch(() => []);
  let ferme = false;
  for (const nom of noms) {
    const titre = g.texteAlerte({ robot: nom, lien: '', quand: '' }).titre;
    if (!g.alertesAFermer(ouvertes, nom).length && !techniques.some((l) => l.titre === titre)) continue;
    await (retablir || g.retabli)({ robot: nom });
    ferme = true;
  }
  return ferme;
}

/** Lecture-écriture de tri:dernier / tri:nuit sous verrou (deux passages du tri en même temps ne s'écrasent pas). */
async function sousVerrouTri(b, fn) {
  for (let i = 0; i < 5; i++) {
    if (await b.prendreVerrou(VERROU_TRI_ETAT, 5000)) {
      try { return await fn(await b.etats('tri:').catch(() => ({}))); } finally { await b.lacherVerrou(VERROU_TRI_ETAT).catch(() => {}); }
    }
    await new Promise((ok) => setTimeout(ok, 200));
  }
  return null; // un autre passage écrit déjà : il dit la même chose
}

/**
 * Passage du tri (route /api/tri) : note tri:dernier / tri:nuit (D1, MES4). Si `robots` (passage lancé par le robot GitHub
 * tri-mails.yml ou par le cron, jamais par l'ouverture de l'écran), lit aussi l'état des robots en même temps (D6, au plus 12 s,
 * jamais bloquant), et un passage robot terminé « OK » ferme l'alerte « Tri des mails » si elle est ouverte (le robot GitHub,
 * coupé à 15 s, ne voit presque jamais la fin du tri). Une erreur du tri est notée puis relancée.
 * @template T
 * @param {() => Promise<T>} trier @param {{ nuit?: boolean, robots?: boolean, base?: any, surveiller?: () => Promise<any>, retablir?: (o: { robot: string }) => Promise<any>, maintenant?: () => number }} [o]
 * @returns {Promise<T>}
 */
export async function passageTri(trier, { nuit = false, robots = false, base = null, surveiller, retablir, maintenant = Date.now } = {}) {
  const b = base || await (async () => { const { coeurActif } = await import('./_coeur/robots.js'); return coeurActif() ? (await import('./_coeur/base.js')).baseSupabase() : null; })().catch(() => null);
  const borne = (p) => Promise.race([p, new Promise((ok) => { const t = setTimeout(ok, 12000); t.unref?.(); })]).catch(() => null);
  const veille = nuit || !robots || !b ? null : borne(Promise.resolve().then(surveiller || (() => surveillerRobots({ base: b }))));
  const cle = nuit ? 'tri:nuit' : 'tri:dernier', champ = nuit ? 'nuit' : 'dernier';
  const noter = (statut) => (b ? sousVerrouTri(b, async (t) => {
    const quand = new Date(maintenant()).toISOString();
    await b.etatEcrire(cle, { ...(t[champ] || {}), quand, statut, ...(statut === 'OK' ? { ok_le: quand } : {}) });
  }).catch(() => null) : null);
  /** @type {any} */
  let r;
  try { r = await trier(); } catch (e) { await noter('Raté'); await veille; throw e; }
  if (r && r.statut) {
    await noter(r.statut === 'OK' ? 'OK' : 'Raté');
    if (r.statut === 'OK' && robots && !nuit && b) await fermerAlerteTri(b, retablir).catch(() => false);
  }
  // « trop tôt » : un passage vient d'avoir lieu (alerte d'Outlook à l'arrivée d'un mail) ; il compte comme lecture des mails
  else if (r && r.raison === 'trop tôt' && r.dernier && b) {
    await sousVerrouTri(b, async (t) => {
      const v = t.dernier || {}, d = new Date(r.dernier).toISOString();
      if (v.statut !== 'Raté' && (!v.ok_le || d > v.ok_le)) await b.etatEcrire(cle, { ...v, ok_le: d, quand: v.quand || d, statut: v.statut || 'OK' });
    }).catch(() => null);
  }
  await veille;
  return r;
}
