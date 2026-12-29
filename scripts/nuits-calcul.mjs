#!/usr/bin/env node
// Lot nuits-calcul-1 (29/12/2026, étape 50) : nuits de calcul réussies de suite, sur 7. Recalculé à chaque bilan de nuit depuis GitHub, rien n'est gardé :
// un matin raté se rattrape seul. Réglages : config/tableau-pro.json › nuitsCalcul (départ, but, robots, sauvegarde) et plafondsRobots (durées maximales).
// Nuit comptée = chaque robot : tous ses passages PROGRAMMÉS du jour (date UTC) réussis du premier coup, par leur tâche de nuit, sans annotation
// d'erreur, sous leur maximum ; et « justes » de chaque entité (métrique 13, annotation « tableau-nuit ») pas plus bas à la sauvegarde programmée du
// lendemain qu'à celle du jour. Un constat comptable écrit en texte dans un passage vert ne bloque pas. Pas lu = « non lue », jamais réussie ni ratée.
// Il écrit, il ne juge pas le bilan : code 0 toujours. Journal public : robots, dates, minutes, numéros, nombres et phrases fixes.
//   GH_TOKEN=… node scripts/nuits-calcul.mjs        Aucun import hors de scripts/ : le bilan ne copie que scripts/ et config/.
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { minutesDesTaches } from './durees-robots.mjs';

const JOUR = 86400000, BUDGET_MS = 45000, PHRASE = 'nuits de calcul réussies de suite';
const jourUTC = (/** @type {number} */ t) => new Date(t).toISOString().slice(0, 10);
const fr = (/** @type {string} */ d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const mot = (/** @type {any} */ x) => String(x).replace(/[^a-z_]/g, '');
const heure = (/** @type {any} */ x) => { const t = Date.parse(String(x)); if (!Number.isFinite(t)) throw new Error('heure illisible'); return t; };
/** @typedef {{ etat: 'comptee' | 'non' | 'attente' | 'illisible', texte: string }} Nuit */
const non = (/** @type {string} */ texte) => /** @type {Nuit} */ ({ etat: 'non', texte });

/** lecteur GitHub : listes complètes ou erreur @param {{ token: string, depot: string, fetch?: typeof fetch }} o */
function lecteur({ token, depot, fetch: f = fetch }) {
  const lire = async (/** @type {string} */ chemin) => {
    let r; try { r = await f(`https://api.github.com/repos/${depot}/${chemin}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'nuits-calcul' }, signal: AbortSignal.timeout(15000) }); } catch { throw new Error('API GitHub injoignable'); }
    if (!r.ok) throw new Error(`API GitHub ${r.status}`);
    let x; try { x = await r.json(); } catch { /* dit juste après */ }
    if (!x || typeof x !== 'object') throw new Error('API GitHub illisible');
    return x;
  };
  const entiere = (/** @type {any} */ l, /** @type {any} */ n) => { if (!Array.isArray(l) || l.length !== n) throw new Error('réponse incomplète'); return l; };
  /** @type {Map<string, Promise<any[]>>} */ const vus = new Map();
  return {
    /** passages programmés d'un robot, un jour */
    passages: (/** @type {string} */ w, /** @type {string} */ jour) => {
      const k = `${w} ${jour}`;
      if (!vus.has(k)) vus.set(k, lire(`actions/workflows/${encodeURIComponent(w)}/runs?event=schedule&branch=main&created=${jour}&per_page=100`).then((x) => entiere(x.workflow_runs, x.total_count)));
      return /** @type {Promise<any[]>} */ (vus.get(k));
    },
    taches: async (/** @type {any} */ p) => { const x = await lire(`actions/runs/${Number(p.id)}/jobs?per_page=100`); entiere(x.jobs, x.total_count); return x; },
    annotations: async (/** @type {any} */ t) => { const n = (await lire(`check-runs/${Number(t.id)}`)).output?.annotations_count; return entiere(await lire(`check-runs/${Number(t.id)}/annotations?per_page=100`), n); }
  };
}
/** @typedef {ReturnType<typeof lecteur>} Lecteur */

/** « ENTITÉ AAAA : N justes sur T, … » → Map ; justes null = pas à jour (absent, illisible, périmé) @param {string} valeur */
function compteurs(valeur) {
  /** @type {Map<string, { justes: number | null, borne: number | null, perdues: string }>} */ const m = new Map();
  for (const x of String(valeur).split(' ; ')) {
    const e = /^([\p{L}\d-]{1,20} \d{4}) : (.*)$/u.exec(x); if (!e) throw new Error('compteur de forme inconnue');
    const j = /^(\d+) justes sur \d+(?:, (\d+) perdue\(s\) sur \d+ calculs|, rien à comparer)(, périmé .*)?$/.exec(e[2]), n = j ? Number(j[1]) : null;
    m.set(e[1], { justes: j && !j[3] ? n : null, borne: n, perdues: j ? j[2] || '0' : '' });
  }
  return m;
}
/** mesures sûres du compteur, un jour : sauvegardes programmées, réussies du premier coup @param {Lecteur} g @param {any} s @param {string} jour */
async function mesures(g, s, jour) {
  const out = [];
  for (const p of await g.passages(s.workflow, jour)) {
    if (p.status !== 'completed' || p.conclusion !== 'success' || p.run_attempt !== 1) continue;
    const t = (await g.taches(p)).jobs.find((/** @type {any} */ x) => x.name === s.tache); if (!t || t.conclusion !== 'success') continue;
    const a = (await g.annotations(t)).find((x) => x && x.title === 'tableau-nuit'); if (!a) continue;
    let v; try { v = JSON.parse(a.message).metriques.find((/** @type {any} */ x) => x.id === '13').valeur; } catch { throw new Error('mesure du compteur illisible'); }
    out.push({ debut: heure(t.started_at), fin: heure(t.completed_at), valeurs: compteurs(v) });
  }
  return out.sort((a, b) => a.fin - b.fin); // GitHub rend le plus récent d'abord ; la dernière finie est prise
}

/** passages de nuit d'un robot : raison du refus, ou durée et heure de fin @param {Lecteur} g @param {any} p réglage du robot @param {string} jour */
async function robot(g, p, jour) {
  const l = await g.passages(p.workflow, jour);
  if (!l.length) return { refus: `${p.nom} : pas de passage programmé` };
  let fin = 0, enCours = false; const dits = [];
  for (const x of l) {
    const run = Number(x.id);
    if (x.status !== 'completed') { enCours = true; continue; }
    if (x.conclusion !== 'success') return { refus: `${p.nom} : ${mot(x.conclusion)} (run ${run})` };
    if (x.run_attempt !== 1) return { refus: `${p.nom} : relancé (run ${run})` };
    const j = await g.taches(x), t = j.jobs.find((/** @type {any} */ y) => y.name === p.tache_nuit);
    if (!t || t.conclusion !== 'success' || j.jobs.some((/** @type {any} */ y) => y !== t && y.conclusion !== 'skipped')) return { refus: `${p.nom} : tâche de nuit pas faite (run ${run})` };
    const minutes = /** @type {number} */ (minutesDesTaches(j, p.tache_nuit, run));
    if (minutes > p.minutes) return { refus: `${p.nom} : trop long, ${minutes} min sur ${p.minutes} (run ${run})` };
    if ((await g.annotations(t)).some((a) => a.annotation_level === 'failure')) return { refus: `${p.nom} : erreur au journal (run ${run})` };
    fin = Math.max(fin, heure(t.completed_at)); dits.push(`${p.nom} ${minutes} min sur ${p.minutes} (run ${run})`);
  }
  return enCours ? { enCours } : { fin, dit: dits.join(', ') };
}

/** @param {Lecteur} g @param {any} r réglages @param {any[]} robots @param {string} jour @param {string} aujourdhui @returns {Promise<Nuit>} */
async function jugerNuit(g, r, robots, jour, aujourdhui) {
  const lendemain = jourUTC(Date.parse(jour) + JOUR), finie = lendemain < aujourdhui;
  const faits = await Promise.all(robots.map((p) => robot(g, p, jour))), refus = faits.flatMap((x) => x.refus || []);
  if (refus.length) return non(refus.join(', '));
  if (faits.some((x) => x.enCours)) return finie ? { etat: 'illisible', texte: 'passage encore en cours' } : { etat: 'attente', texte: 'passage en cours' };
  /** premier calcul programmé d'un jour ; aucun = pas de borne */
  const premier = async (/** @type {string} */ d) => Math.min(...(await Promise.all(robots.map((p) => g.passages(p.workflow, d)))).flat().map((x) => heure(x.created_at)));
  const debut = await premier(jour), suivant = await premier(lendemain), fin = Math.max(...faits.map((x) => x.fin || 0));
  const avant = (await mesures(g, r.sauvegarde, jour)).filter((x) => x.fin <= debut).pop();
  if (!avant || [...avant.valeurs.values()].some((x) => x.borne === null)) return non('compteur non mesuré la veille');
  const apres = (await mesures(g, r.sauvegarde, lendemain)).filter((x) => x.debut >= fin && x.fin <= suivant).pop();
  if (!apres) return finie ? non('compteur non mesuré le lendemain') : { etat: 'attente', texte: 'sauvegarde du lendemain pas passée' };
  const causes = [], dits = [];
  for (const [e, x] of apres.valeurs) if (x.justes === null) causes.push(`${e} : compteur pas à jour`);
  for (const [e, a] of avant.valeurs) {
    const b = apres.valeurs.get(e);
    if (!b) causes.push(`${e} : compteur disparu`);
    else if (b.justes !== null && b.justes < Number(a.borne)) causes.push(`${e} : ${a.borne} justes la veille, ${b.justes} le matin (entre deux sauvegardes, cause non attribuée à la nuit)`);
  }
  if (causes.length) return non(causes.join(', '));
  for (const [e, b] of apres.valeurs) { const a = avant.valeurs.get(e); dits.push(`${e} ${a ? a.borne : 'nouveau'} puis ${b.justes} (${b.perdues} perdue${Number(b.perdues) > 1 ? 's' : ''})`); }
  return { etat: 'comptee', texte: `${faits.map((x) => x.dit).join(', ')} ; justes, veille puis matin : ${dits.join(', ')}` };
}

const DIT = { comptee: 'comptée ; ', non: 'non comptée, ', attente: 'pas encore jugée (', illisible: 'non lue (' };
/**
 * Une ligne par nuit, de la dernière à celle qui coupe la suite, puis le total.
 * @param {{ regles: any, plafonds: any[] }} config @param {{ token?: string, depot?: string, fetch?: typeof fetch, maintenant?: number, budget?: number, dire?: (l: string) => void }} o
 */
export async function journalNuits({ regles: r, plafonds }, { token, depot, fetch: f, maintenant = Date.now(), budget = BUDGET_MS, dire = console.log }) {
  const robots = r && Array.isArray(r.robots) && Array.isArray(plafonds) ? r.robots.map((/** @type {string} */ w) => plafonds.find((p) => p.workflow === w && p.tache_nuit && p.minutes > 0)) : [];
  if (!robots.length || robots.includes(undefined) || !/^\d{4}-\d\d-\d\d$/.test(String(r.depuis)) || !(r.visees > 0) || !r.sauvegarde) return dire(`${PHRASE} : non mesuré (réglage absent ou illisible)`);
  if (!token || !depot) return dire(`${PHRASE} : non mesuré (jeton GitHub absent)`);
  const g = lecteur({ token, depot, fetch: f }), aujourdhui = jourUTC(maintenant); let n = 0, moins = '';
  /** @type {any} */ let minuterie; const arret = new Promise((ok) => { minuterie = setTimeout(() => ok({ etat: 'illisible', texte: 'temps de lecture dépassé' }), budget); });
  for (let t = Date.parse(aujourdhui) - JOUR; jourUTC(t) >= r.depuis && n < r.visees; t -= JOUR) {
    const jour = jourUTC(t);
    /** @type {Nuit} */ const x = await Promise.race([jugerNuit(g, r, robots, jour, aujourdhui).catch((e) => /** @type {Nuit} */ ({ etat: 'illisible', texte: e.constructor === Error ? e.message : 'réponse de forme inconnue' })), arret]);
    dire(`nuit du ${fr(jour)} : ${DIT[x.etat]}${x.texte}${x.etat === 'attente' || x.etat === 'illisible' ? ')' : ''}`);
    if (x.etat === 'comptee') n++;
    if (x.etat === 'illisible') moins = 'au moins ';
    if (x.etat === 'non' || x.etat === 'illisible') break;
  }
  clearTimeout(minuterie);
  dire(`::notice title=nuits-calcul::${PHRASE} : ${moins}${n} sur ${r.visees}`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  /** @type {any} */ let c = {}; try { c = JSON.parse(readFileSync(new URL('../config/tableau-pro.json', import.meta.url), 'utf8')); } catch { /* dit : réglage absent */ }
  await journalNuits({ regles: c.nuitsCalcul, plafonds: c.plafondsRobots }, { token: process.env.GH_TOKEN, depot: process.env.GITHUB_REPOSITORY }).catch(() => console.log(`${PHRASE} : non mesuré (erreur du programme)`));
  process.exit(0);
}
