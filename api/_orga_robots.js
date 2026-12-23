// Robots de l'organisation et sources de données (08/12/2026, refonte agenda).
//  - MES4 (cahier agenda ; spec technique § 9 ; plan de tests § 4.2) : un robot de l'organisation rouge (tri des mails,
//    robots de nuit, étape « copie » de la sauvegarde) devient une alerte le jour même sur l'accueil. Les étapes compta de
//    sauvegarde.yml ne sont pas jugées : seule l'étape « Copier les tables » (id « copie ») est lue, sans toucher ce fichier.
//  - D6 (lecteur de l'état des robots, cahier § Sources) : lu à chaque passage du tri ; GitHub illisible = « état des robots
//    inconnu » (alerte, DON1).
//  - D1 (DON1) : « mails non lus depuis … » quand le dernier tri réussi est plus vieux que le passage prévu
//    (config/organisation.json › robots, MAI3).
// Aucune écriture hors de qg_etat (clés tri:dernier, tri:nuit, robots:etat) et des alertes existantes (api/_garde.js).
import { createRequire } from 'node:module';
import { DEPOT } from './_config.js';
import { ID as DEPART, SUSPENDUS, lireDeparts, robotsRepris, suivreDeparts, suspendu } from './_departs_robots.js';

const req = createRequire(import.meta.url);
/** Heures prévues des robots (UTC, cron) : config/organisation.json › robots. @type {Record<string, string>} */
export const HEURES = (() => { try { return req('../config/organisation.json').robots || {}; } catch { return {}; } })();
const MIN = 60e3, H = 60 * MIN;

/** Robots suivis (MES4). `alerteIci` : personne d'autre ne prévient (les robots GitHub préviennent eux-mêmes ou par surveillance.yml). */
export const ROBOTS = [
  { id: 'tri', nom: 'Tri des mails', workflow: 'tri-mails.yml' },
  { id: 'memoire', nom: 'Mémoire et robots de nuit', workflow: 'memoire.yml' },
  { id: 'nuit', nom: 'Rangement de nuit des mails', alerteIci: true },
  { id: 'copie', nom: 'Copie de la sauvegarde', workflow: 'sauvegarde.yml', etape: 'copie', etapeNom: 'Copier les tables' }
];
export const ETAT_PERIME_MS = 8 * H; // le tri passe toutes les 3 h, 6 h la nuit (MAI3) : au-delà de 8 h, l'état n'est plus su
export const ETAT_PERIME_SUSPENDU_MS = 26 * H; // tri GitHub suspendu exprès : seul l'horaire interne du matin lit les robots, une fois par jour
export const NUIT_MAX_MS = 26 * H; // rangement de nuit : une fois par nuit (cron Vercel)
export const COPIE_MAX_MS = 30 * H; // sauvegarde : une fois par nuit
export const RETARD_GITHUB_MS = 60 * MIN; // GitHub lance souvent ses robots en retard : 1 h de tolérance
/** C86 (MES4) : la mémoire passe une fois par jour, le soir (C197) ; plus de 30 h sans passage = robot arrêté (GitHub coupe parfois les robots
 *  programmés), rouge et prévenu ici : un robot qui ne tourne plus ne peut pas prévenir lui-même. */
export const MEMOIRE_MAX_MS = 30 * H;
/** Durée permise de la fonction du tri (vercel.json › api/home.js › maxDuration, 300 s), moins 20 s pour finir proprement. */
export const DUREE_TRI_MS = 280e3;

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
export function manqueMails(dernier, maintenant = Date.now(), cron = HEURES['tri-mails.yml']) {
  const ok = dernier && dernier.ok_le ? Date.parse(dernier.ok_le) : NaN;
  if (Number.isNaN(ok)) return { source: 'D1', texte: 'Mails non lus : aucun tri des mails connu. Rien n’est fermé ni créé depuis les mails.' };
  const prevu = passagePrecedent(cron, maintenant - RETARD_GITHUB_MS);
  const limite = prevu != null ? prevu - 5 * MIN : maintenant - 4 * H - RETARD_GITHUB_MS;
  if (ok >= limite) return null;
  return { source: 'D1', texte: `Mails non lus depuis le ${parisCourt(dernier && dernier.ok_le)}. Rien n’est fermé ni créé depuis les mails.` };
}

// ---------- D6 et MES4 : état des robots ----------
const ROUGE = new Set(['failure', 'timed_out', 'startup_failure']);
/** C93 : nom des anciens runs « T6 seul » de memoire.yml (avant C197), encore dans la liste de GitHub ; ils ne lancent pas la mémoire, donc ne disent rien de son état. */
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
// C119 : le détail dit la dernière RÉUSSITE (ok_le) et la vraie raison d'un raté (raison), jamais la date de l'alerte
/** État d'un passage noté par le serveur (tri:dernier, tri:nuit). @param {any} v @param {number} maxMs @param {number} maintenant */
export function etatServeur(v, maxMs, maintenant) {
  if (!v || !v.quand) return { etat: 'inconnu', quand: null };
  const depuis = v.ok_le ? `pas passé depuis le ${parisCourt(v.ok_le)}` : 'jamais passé';
  if (v.statut === 'Raté') return { etat: 'rouge', quand: v.quand, detail: `${depuis} : ${v.raison || 'passage raté'}` };
  if (maintenant - Date.parse(v.ok_le || v.quand) > maxMs) return { etat: 'rouge', quand: v.quand, detail: `pas passé depuis le ${parisCourt(v.ok_le || v.quand)}` };
  return { etat: 'ok', quand: v.quand };
}

/** C119 : temps que le rangement de nuit attend le verrou du tri (un tri du jour le tient 65 s au plus) avant d'abandonner. */
export const ATTENTE_VERROU_NUIT_MS = 90e3;
export const RAISON_VERROU = 'un autre tri tenait le verrou plus de 90 s';
/**
 * C119 : prend un verrou en réessayant (tous les `pasMs`) jusqu'à `attenteMs`. Le 13/12, le rangement de nuit repartait aussitôt
 * si un tri ordinaire tenait le verrou. @param {any} b base @param {string} cle @param {number} dureeMs
 * @param {{ attenteMs?: number, pasMs?: number, dormir?: (ms: number) => Promise<any>, maintenant?: () => number, jusqua?: number }} [o]
 * @returns {Promise<number | false>} l'estampe du verrou posé, ou false
 */
export async function attendreVerrou(b, cle, dureeMs, { attenteMs = ATTENTE_VERROU_NUIT_MS, pasMs = 10e3, dormir = (ms) => new Promise((ok) => setTimeout(ok, ms)), maintenant = Date.now, jusqua = 0 } = {}) {
  const t0 = maintenant();
  for (;;) {
    // jusqua (relecture F1) : verrou gardé jusqu'à cette heure fixe face à un tri qui le prend pour dureeMs (estampe dans le futur)
    const t = maintenant(), estampe = Math.max(t, jusqua - dureeMs);
    if (await b.prendreVerrou(cle, dureeMs + estampe - t, estampe)) return estampe;
    if (maintenant() - t0 + pasMs > attenteMs) return false;
    await dormir(pasMs);
  }
}
/** Verrou du tri (65 s le jour ; la nuit, attendu 90 s au plus et gardé jusqu'à la fin de la fonction, debut + DUREE_TRI_MS).
 *  Renvoie l'estampe du verrou posé (ISO, à rendre à lacherVerrou : seul ce verrou est lâché) ou null. @param {any} b
 * @param {{ nuit?: boolean, debut?: number, o?: any }} p */
export async function prendreVerrouTri(b, { nuit = false, debut = Date.now(), o = {} } = {}) {
  const e = nuit ? await attendreVerrou(b, 'verrou:tri', VERROU_TRI_MS, { jusqua: debut + DUREE_TRI_MS, ...o }) : (await b.prendreVerrou('verrou:tri', VERROU_TRI_MS, debut)) && debut;
  return e ? new Date(e).toISOString() : null;
}
export const VERROU_TRI_MS = 65000;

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
 * @param {{ gh?: (url: string) => Promise<any>, tri?: any, nuit?: any, maintenant?: number, suspendus?: import('./_departs_robots.js').Suspension }} [o] tri, nuit : valeurs tri:dernier et tri:nuit
 * @returns {Promise<{ id: string, nom: string, etat: 'ok'|'rouge'|'inconnu'|'suspendu', quand: string|null, lien?: string|null, detail?: string, arrete?: boolean }[]>} arrete : plus aucun passage (C86)
 */
export async function lireRobots({ gh = ghLire, tri = null, nuit = null, maintenant = Date.now(), suspendus = SUSPENDUS } = {}) {
  const lu = (/** @type {() => Promise<any>} */ p) => Promise.resolve().then(p).then((x) => (x && !x.erreur ? x : null), () => null);
  const runs = async (wf) => { const x = await lu(() => gh(`/actions/workflows/${wf}/runs?per_page=5&status=completed`)); return x && Array.isArray(x.workflow_runs) ? x.workflow_runs : null; };
  return Promise.all(ROBOTS.map(async (r) => {
    /** @type {any} */
    let e;
    if (r.id === 'nuit') e = etatServeur(nuit, NUIT_MAX_MS, maintenant);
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
      // C93 : un run « T6 seul » réussi ne cache jamais une mémoire en échec (il est écarté de l'état de la mémoire)
      e = l ? etatRuns(r.id === 'memoire' ? l.filter((x) => !runT6(x)) : l) : { etat: 'inconnu', quand: null, detail: 'GitHub ne répond pas' };
      // suspendue exprès : seule l'absence de passage est excusée ; un dernier passage en échec reste rouge
      const arret = r.id === 'memoire' && e.etat === 'ok' ? suspendu('memoire.yml', e.quand ? Date.parse(e.quand) : null, maintenant, suspendus) : null;
      if (arret) e = { ...e, etat: 'suspendu', detail: arret };
      if (r.id === 'memoire' && e.etat === 'ok' && e.quand && maintenant - Date.parse(e.quand) > MEMOIRE_MAX_MS) e = { ...e, etat: 'rouge', detail: `pas passé depuis le ${parisCourt(e.quand)}`, arrete: true };
      // le tri lancé par GitHub n'attend pas la fin : le serveur dit si le passage a raté (tri:dernier)
      if (r.id === 'tri' && e.etat !== 'rouge' && tri && tri.statut === 'Raté') e = { etat: 'rouge', quand: tri.quand, detail: 'tri raté sur le serveur' };
    }
    return { id: r.id, nom: r.nom, ...e };
  }));
}

/**
 * MES4, aux passages du tri lancés par un robot (GitHub ou cron, jamais par l'écran) : lit l'état, le garde (robots:etat, avec
 * les robots rouges du jour pour T7) et prévient pour le robot que personne d'autre ne surveille (rangement de nuit).
 * Relecture du 08/12 (GRAVE 1) : alerte et « rétabli » seulement quand l'état de ce robot CHANGE (sinon une ligne de journal
 * à chaque passage) ; un seul passage à la fois (verrou) : deux passages simultanés ne préviennent jamais deux fois.
 * 22/12 : les robots programmés qui ne partent plus sont suivis au même moment (api/_departs_robots.js), à la suite des 4 robots.
 * @param {{ base: any, gh?: (url: string) => Promise<any>, alerter?: (o: { robot: string, lien?: string }) => Promise<any>, retablir?: (o: { robot: string }) => Promise<any>, maintenant?: number, suspendus?: import('./_departs_robots.js').Suspension }} o
 * @returns {Promise<any>} l'état gardé, ou null si un autre passage le lit déjà
 */
export async function surveillerRobots({ base, gh = ghLire, alerter, retablir, maintenant = Date.now(), suspendus = SUSPENDUS }) {
  if (!(await base.prendreVerrou(VERROU_ROBOTS, 30000, maintenant))) return null;
  try {
    const [tri, rob] = await Promise.all([base.etats('tri:'), base.etats('robots:')]);
    const repris = robotsRepris(rob.etat && rob.etat.repris, [], suspendus);
    const arretes = { ...suspendus, robots: (suspendus.robots || []).filter((/** @type {string} */ f) => !repris.robots.includes(f)) };
    const [robots, departs] = await Promise.all([lireRobots({ gh, tri: tri.dernier || null, nuit: tri.nuit || null, maintenant, suspendus: arretes }), lireDeparts({ gh, maintenant, suspendus: arretes })]);
    const jour = jourParisDe(maintenant), avant = rob.etat || null;
    const rouges = [...new Set([...(avant && avant.jour === jour ? avant.rouges_du_jour || [] : []), ...[...robots, ...departs].filter((r) => r.etat === 'rouge').map((r) => r.nom)])];
    const g = alerter && retablir ? null : await import('./_garde.js');
    const avantDe = (/** @type {string} */ id) => (avant && Array.isArray(avant.robots) ? avant.robots : []).find((x) => x.id === id) || {};
    const ancien = (id) => avantDe(id).etat || null;
    // Relecture du 08/12 : si l'alerte n'a pas pu être donnée, l'état « rouge » n'est pas gardé (« inconnu » à la place) :
    // le passage suivant la retente, au lieu de croire qu'elle a déjà été donnée.
    const gardes = [];
    for (const r of robots) {
      const a = ancien(r.id);
      const donner = () => Promise.resolve().then(() => (alerter || /** @type {any} */ (g).alerte)({ robot: r.nom, lien: r.lien || '', ...(r.id === 'nuit' && r.detail ? { detail: r.detail } : {}) })).then((x) => !(x && x.ok === false), () => false);
      // relecture C86 (M1) : « rétabli » raté (base injoignable…) = marque alerte_ici gardée, la fermeture est retentée au passage suivant
      const fermer = () => Promise.resolve().then(() => (retablir || /** @type {any} */ (g).retabli)({ robot: r.nom })).then((x) => !(x && x.ok === false), () => false);
      const ouverte = !!avantDe(r.id).alerte_ici;
      if (!ROBOTS.find((y) => y.id === r.id)?.alerteIci) {
        // C86 (MES4) : un robot GitHub arrêté (plus aucun passage, `arrete`) ne prévient pas lui-même : l'alerte est donnée ici
        // (marque alerte_ici gardée tant qu'elle est ouverte) et fermée ici quand il repasse vert (son propre « rétabli » porte
        // le nom du robot GitHub, pas celui de l'alerte). Alerte pas donnée : « inconnu », retentée au passage suivant.
        if (r.arrete && !ouverte) gardes.push((await donner()) ? { ...r, alerte_ici: true } : { ...r, etat: 'inconnu', detail: 'alerte pas donnée, retentée au prochain passage' });
        else if (ouverte && (r.etat === 'ok' || r.etat === 'suspendu')) gardes.push((await fermer()) ? r : { ...r, alerte_ici: true });
        else gardes.push(ouverte ? { ...r, alerte_ici: true } : r);
        continue;
      }
      if (r.etat === 'rouge' && a !== 'rouge') {
        const ok = await donner();
        gardes.push(ok ? r : { ...r, etat: 'inconnu', detail: 'alerte pas donnée, retentée au prochain passage' });
      } else {
        // C144 : rouge → inconnu → ok laissait la carte « en panne » pour toujours (vu le 15/12) : une carte encore ouverte se ferme aussi
        const reste = r.etat === 'ok' && a !== 'rouge' && !ouverte && await alerteOuverte(base, r.nom);
        if (r.etat === 'ok' && (a === 'rouge' || ouverte || reste)) gardes.push((await fermer()) ? r : { ...r, alerte_ici: true });
        else gardes.push(ouverte && r.etat !== 'ok' ? { ...r, alerte_ici: true } : r);
      }
    }
    const etat = { quand: new Date(maintenant).toISOString(), jour, robots: [...gardes, ...departs], rouges_du_jour: rouges,
      repris: robotsRepris(repris, [...departs.map((d) => /** @type {[string, string|null]} */ ([d.id.slice(DEPART.length), d.quand])), ['memoire.yml', robots.find((r) => r.id === 'memoire')?.quand || null]], suspendus) };
    await base.etatEcrire('robots:etat', etat);
    // après l'état : une alerte lente ou ratée n'empêche pas l'écran de dire la panne ; elle est retentée au passage suivant
    await suivreDeparts({ base, departs, alerter: alerter || /** @type {any} */ (g).alerte, retablir: retablir || /** @type {any} */ (g).retabli }).catch((e) => console.warn('départs des robots', e && e.message));
    return etat;
  } finally { await base.lacherVerrou(VERROU_ROBOTS).catch(() => {}); }
}
/** C144 : reste-t-il une tâche ouverte « Robot … en panne » pour ce robot ? (base illisible : non, revu au passage suivant) */
async function alerteOuverte(b, nom) {
  const { alertesAFermer } = await import('./_garde.js');
  return alertesAFermer(await b.lire('qg_taches', { statut: 'ouverte' }).catch(() => []), nom).length > 0;
}
export const VERROU_ROBOTS = 'verrou:robots-etat';
export const VERROU_TRI_ETAT = 'verrou:tri-etat';

/**
 * DON1 (D6) et MES4 pour l'écran : alertes des robots rouges, et « état des robots inconnu » si l'état n'est pas lu.
 * @param {any} v valeur de qg_etat « robots:etat » @param {number} [maintenant]
 * @returns {{ alertes: { robot: string, texte: string }[], manque: null | { source: 'D6', texte: string } }}
 */
export function lectureRobots(v, maintenant = Date.now()) {
  const triSuspendu = !!v && Array.isArray(v.robots) && v.robots.some((/** @type {any} */ r) => r.id === DEPART + 'tri-mails.yml' && r.etat === 'suspendu');
  if (!v || !v.quand || !Array.isArray(v.robots) || maintenant - Date.parse(v.quand) > (triSuspendu ? ETAT_PERIME_SUSPENDU_MS : ETAT_PERIME_MS)) {
    return { alertes: [], manque: { source: 'D6', texte: `État des robots inconnu${v && v.quand ? ` depuis le ${parisCourt(v.quand)}` : ''} : à faire vérifier par Claude.` } };
  }
  const alertes = v.robots.filter((r) => r.etat === 'rouge').map((r) => ({ robot: r.nom, texte: `Robot « ${r.nom} » en panne${r.detail ? ` (${r.detail})` : ''} : le faire réparer par Claude.` }));
  const inconnu = v.robots.filter((r) => r.etat === 'inconnu'), depart = (r) => String(r.id || '').startsWith(DEPART);
  // un seul appel lit tous les départs : dits une seule fois, pas dix noms
  const inconnus = [...inconnu.filter((r) => !depart(r)).map((r) => r.nom), ...(inconnu.some(depart) ? ['départs des robots programmés'] : [])];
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
 * tri-mails.yml ou par les horaires Vercel, jamais par l'ouverture de l'écran), lit aussi l'état des robots en même temps (D6, au plus 12 s,
 * jamais bloquant), et un passage robot terminé « OK » ferme l'alerte « Tri des mails » si elle est ouverte (le robot GitHub,
 * coupé à 15 s, ne voit presque jamais la fin du tri). Une erreur du tri est notée puis relancée. DC10 : ensuite, la préparation
 * des rendez-vous (AGE6), aux passages robots de jour.
 * @template T
 * @param {() => Promise<T>} trier @param {{ nuit?: boolean, robots?: boolean, base?: any, surveiller?: () => Promise<any>, retablir?: (o: { robot: string }) => Promise<any>, preparer?: (b: any, o: { budgetMs: number }) => Promise<any>, maintenant?: () => number }} [o]
 * @returns {Promise<T>}
 */
export async function passageTri(trier, { nuit = false, robots = false, base = null, surveiller, retablir, preparer, maintenant = Date.now } = {}) {
  const t0 = Date.now(); // DC10 : la préparation n'a que le temps restant de la fonction
  const b = base || await (async () => { const { coeurActif } = await import('./_coeur/robots.js'); return coeurActif() ? (await import('./_coeur/base.js')).baseSupabase() : null; })().catch(() => null);
  const borne = (p) => Promise.race([p, new Promise((ok) => { const t = setTimeout(ok, 12000); t.unref?.(); })]).catch(() => null);
  const veille = nuit || !robots || !b ? null : borne(Promise.resolve().then(surveiller || (() => surveillerRobots({ base: b }))));
  const cle = nuit ? 'tri:nuit' : 'tri:dernier', champ = nuit ? 'nuit' : 'dernier';
  const noter = (statut, raison = '') => (b ? sousVerrouTri(b, async (t) => {
    const quand = new Date(maintenant()).toISOString(), avant = { ...(t[champ] || {}) }; delete avant.raison;
    await b.etatEcrire(cle, { ...avant, quand, statut, ...(statut === 'OK' ? { ok_le: quand } : {}), ...(raison ? { raison } : {}) });
  }).catch(() => null) : null);
  /** @type {any} */
  let r;
  try { r = await trier(); } catch (e) { await noter('Raté'); await veille; throw e; }
  if (r && r.statut) {
    await noter(r.statut === 'OK' ? 'OK' : 'Raté', r.statut === 'OK' ? '' : String(r.resume || '').slice(0, 140));
    if (r.statut === 'OK' && robots && !nuit && b) await fermerAlerteTri(b, retablir).catch(() => false);
  }
  // C119 : la nuit n'a pas eu le verrou après 90 s d'attente : noté « Raté » avec la vraie raison (avant : rien noté, mails non rangés)
  else if (nuit && r && r.raison === 'tri déjà en cours') { console.log('rangement de nuit raté :', RAISON_VERROU); await noter('Raté', RAISON_VERROU); }
  // « trop tôt » : un passage vient d'avoir lieu (alerte d'Outlook à l'arrivée d'un mail) ; il compte comme lecture des mails
  else if (r && r.raison === 'trop tôt' && r.dernier && b) {
    await sousVerrouTri(b, async (t) => {
      const v = t.dernier || {}, d = new Date(r.dernier).toISOString();
      if (v.statut !== 'Raté' && (!v.ok_le || d > v.ok_le)) await b.etatEcrire(cle, { ...v, ok_le: d, quand: v.quand || d, statut: v.statut || 'OK' });
    }).catch(() => null);
  }
  // DC10 (AGE6, G58) : préparation des rendez-vous après le tri, aux passages des robots de jour seulement (au plus 7 par jour,
  // compté dans api/_coeur/rdvPreparation.js). Sans `preparer` donné, seulement en service (base lue ici, jamais un faux).
  const prep = preparer || (base ? null : async (/** @type {any} */ x, /** @type {any} */ o) => (await import('./_coeur/rdvPreparation.js')).passagePreparation({ base: x, ...o }));
  const budgetMs = t0 + DUREE_TRI_MS - Date.now();
  if (prep && robots && !nuit && b) await Promise.resolve().then(() => prep(b, { budgetMs })).then((x) => { if (x) console.log(x); }, (e) => console.warn('préparation des rendez-vous', e.message));
  await veille;
  return r;
}
