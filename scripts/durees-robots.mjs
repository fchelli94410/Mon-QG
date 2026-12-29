#!/usr/bin/env node
// Durée de chaque robot, lue chez GitHub, à côté de son maximum (config/tableau-pro.json › plafondsRobots). Partagé par le tableau « travail pro »
// (métrique 17, scripts/tableau-pro.mjs) et par le bilan de nuit (lot durees-nuit-1, 28/12/2026), qui l'écrit chaque nuit dans son journal :
//   GH_TOKEN=… node scripts/durees-robots.mjs
// Il écrit, il ne juge pas : code 0 dans tous les cas. Journal public : noms de robots, minutes, dates, numéros de passage et phrases fixes.
// Aucun import hors de Node : le bilan ne copie que scripts/ et config/.
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const JOUR = 86400000;
/** la tâche qui a fait le travail : l'ordinaire, ou celle de la nuit quand l'ordinaire est sautée (lot nuit-legere-1) ; un ancien passage n'a pas de tâche de nuit
 * @param {any[]} l @param {string} tache @param {string} [nuit] */
const vraieTache = (l, tache, nuit) => { const v = l.find((x) => x.name === tache), n = nuit && l.find((x) => x.name === nuit); return n && n.conclusion !== 'skipped' && (!v || v.conclusion === 'skipped') ? n : v; };
/** durée (minutes, arrondie au-dessus) des tâches exécutées, du début de la première à la fin de la dernière ; null = vraie tâche sautée
 * @param {any} j réponse « jobs » de l'API @param {string} tache @param {number} run @param {string} [nuit] */
export function minutesDesTaches(j, tache, run, nuit) {
  const non = new Error(`durée non lue (run ${run})`), l = j && j.jobs;
  if (!Array.isArray(l) || !l.length || l.length !== j.total_count) throw non;
  const vraie = vraieTache(l, tache, nuit);
  if (!vraie) throw new Error(`tâche « ${tache} » absente (run ${run})`);
  if (vraie.conclusion === 'skipped') return null;
  const heures = l.filter((x) => x.conclusion !== 'skipped').map((x) => [Date.parse(x.started_at), Date.parse(x.completed_at)]);
  if (heures.some(([d, f]) => !(f >= d))) throw non;
  return Math.ceil((Math.max(...heures.map((h) => h[1])) - Math.min(...heures.map((h) => h[0]))) / 60000);
}
/** passage annulé : durée (ms) de sa seule vraie tâche (l'attente en file n'est pas du travail) ; null = jamais démarrée @param {any} j @param {string} tache @param {number} run @param {string} [nuit] */
function dureeAnnule(j, tache, run, nuit) {
  if (!j || !Array.isArray(j.jobs)) throw new Error(`durée non lue (run ${run})`);
  const x = vraieTache(j.jobs, tache, nuit);
  if (!x || !x.runner_id || !(x.steps || []).length) return null;
  const ms = Date.parse(x.completed_at) - Date.parse(x.started_at);
  if (!(ms >= 0)) throw new Error(`durée non lue (run ${run})`);
  return ms;
}
/**
 * Durée de chaque robot sur main, lue par l'API GitHub : le plus LONG des passages réussis des 24 h avant le dernier (lot 50c : un
 * passage court du matin ne cache plus une nuit longue). Dernier passage échoué, ou une seule lecture manquante = erreur dite.
 * Passage annulé alors qu'il avait déjà tourné au moins son plafond (coupé par sa limite de temps) = compté ; les autres annulés, écartés.
 * La durée vient des tâches : `updated_at` change après coup, et l'attente en file n'est pas du travail du robot.
 * @param {{ workflow: string, tache: string, tache_nuit?: string, minutes?: number }[]} plafonds @param {{ token: string, depot: string, fetch?: typeof fetch }} o
 * @param {{ maintenant: number, dit: (p: any, m: any) => void }} [nuit] bilan de nuit : passage de plus de 26 h = pas mesuré ; date ajoutée ; chaque robot dit dès qu'il est lu
 */
export async function dureesRobots(plafonds, { token, depot, fetch: f = fetch }, nuit) {
  /** @type {Map<string, { minutes: number, run: number, quand?: string, coupe?: boolean } | { erreur: string }>} */ const out = new Map();
  const lire = async (/** @type {string} */ chemin) => {
    let r; try { r = await f(`https://api.github.com/repos/${depot}/actions/${chemin}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'tableau-pro' }, ...(nuit ? { signal: AbortSignal.timeout(15000) } : {}) }); } catch { throw new Error('API GitHub injoignable'); }
    if (!r.ok) throw new Error(`API GitHub ${r.status}`);
    let x; try { x = await r.json(); } catch { /* dit juste après */ }
    if (!x || typeof x !== 'object') throw new Error('API GitHub illisible');
    return x;
  };
  for (const p of plafonds) {
    try {
      const liste = `workflows/${encodeURIComponent(p.workflow)}/runs?status=completed&branch=main&per_page=100`;
      const mesurer = async (/** @type {any} */ x) => {
        const run = Number(x.id), j = await lire(`runs/${run}/jobs?per_page=100`);
        if (x.conclusion !== 'cancelled') return { run, minutes: minutesDesTaches(j, p.tache, run, p.tache_nuit), coupe: false };
        const ms = dureeAnnule(j, p.tache, run, p.tache_nuit);
        return { run, minutes: ms !== null && p.minutes && ms >= p.minutes * 60000 ? Math.ceil(ms / 60000) : null, coupe: true };
      };
      const recus = (await lire(liste)).workflow_runs, tous = (Array.isArray(recus) ? recus : []).filter((/** @type {any} */ x) => x.conclusion !== 'skipped');
      // annulés plus récents que le dernier passage : le premier qui a atteint son plafond est le dernier passage (une nuit coupée ne se cache pas)
      let dernier = null;
      for (const x of tous) if (x.conclusion !== 'cancelled' || (await mesurer(x)).minutes !== null) { dernier = x; break; }
      if (!dernier) throw new Error('aucun passage réussi');
      if (!['success', 'cancelled'].includes(dernier.conclusion)) throw new Error(`dernier passage terminé en « ${String(dernier.conclusion).replace(/[^a-z_]/g, '')} » (run ${Number(dernier.id)})`);
      const fin = Date.parse(dernier.created_at), iso = (/** @type {number} */ t) => new Date(t).toISOString().replace('.000Z', 'Z');
      if (!Number.isFinite(fin)) throw new Error(`durée non lue (run ${Number(dernier.id)})`);
      const heures = nuit ? (nuit.maintenant - fin) / 3600000 : 0;
      if (heures > 26) throw new Error(`aucun passage terminé depuis ${Math.floor(heures)} heures`);
      /** @type {Map<number, any>} */ const vus = new Map();
      for (let page = 1, total = 1; vus.size < total; page++) {
        const x = await lire(`${liste}&created=${iso(fin - JOUR)}..${iso(fin)}&page=${page}`);
        const avant = vus.size;
        for (const w of Array.isArray(x.workflow_runs) ? x.workflow_runs : []) vus.set(Number(w.id), w);
        // page qui n'apporte aucun passage nouveau, ou total absent : la fenêtre n'est pas lue en entier
        if (vus.size === avant || !(x.total_count > 0)) throw new Error('liste des passages incomplète');
        total = x.total_count;
      }
      const lus = [...vus.values()].filter((x) => x.conclusion === 'success' || x.conclusion === 'cancelled');
      /** @type {{ minutes: number, run: number, coupe: boolean } | null} */ let long = null;
      for (let i = 0; i < lus.length; i += 10) for (const { run, minutes, coupe } of await Promise.all(lus.slice(i, i + 10).map(mesurer))) if (minutes !== null && (!long || minutes > long.minutes)) long = { minutes, run, coupe };
      if (!long) throw new Error(`aucun passage avec sa tâche « ${p.tache} » en 24 h`);
      const quand = String(vus.get(long.run).created_at);
      if (nuit && !Number.isFinite(Date.parse(quand))) throw new Error(`durée non lue (run ${long.run})`);
      out.set(p.workflow, { minutes: long.minutes, run: long.run, ...(long.coupe ? { coupe: true } : {}), ...(nuit ? { quand } : {}) });
    } catch (e) { out.set(p.workflow, { erreur: /** @type {Error} */ (e).message }); }
    if (nuit) nuit.dit(p, out.get(p.workflow));
  }
  return out;
}

const BUDGET_MS = 40000;
/** ligne du journal pour un robot @param {{ nom: string, minutes: number }} p @param {any} d */
export function ligneDuree(p, d) {
  if (!d || 'erreur' in d) return `${p.nom} : non mesurée (${d ? d.erreur : 'temps de lecture dépassé'}), maximum ${p.minutes} min`;
  const quand = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(d.quand)), v = (/** @type {string} */ t) => quand.find((x) => x.type === t)?.value;
  return `${d.coupe || d.minutes > p.minutes ? '::warning::TROP LONG, ' : ''}${p.nom} : ${d.minutes} min, maximum ${p.minutes} min, passage du ${v('day')}/${v('month')} à ${v('hour')} h ${v('minute')} (run ${d.run}${d.coupe ? ', annulé après son maximum' : ''})`;
}
/**
 * Une ligne par robot, toujours : ceux que le temps ne permet pas de lire sont dits « non mesurée ».
 * @param {any[]} plafonds @param {{ token?: string, depot?: string, fetch?: typeof fetch, maintenant?: number, budget?: number, dire?: (l: string) => void }} o
 */
export async function journalDurees(plafonds, { token, depot, fetch: f, maintenant = Date.now(), budget = BUDGET_MS, dire = console.log }) {
  if (!Array.isArray(plafonds) || !plafonds.length) return dire('durée des robots : non mesurée (aucun maximum écrit)');
  const dits = new Set(), dit = (/** @type {any} */ p, /** @type {any} */ d) => { if (!dits.has(p.workflow)) { dits.add(p.workflow); dire(ligneDuree(p, d)); } };
  /** @type {any} */ let minuterie;
  if (token && depot) await Promise.race([dureesRobots(plafonds, { token, depot, fetch: f }, { maintenant, dit }), new Promise((ok) => { minuterie = setTimeout(ok, budget); })]).finally(() => clearTimeout(minuterie));
  for (const p of plafonds) dit(p, token && depot ? null : { erreur: 'jeton GitHub absent' });
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  /** @type {any} */ let l = null; try { l = JSON.parse(readFileSync(new URL('../config/tableau-pro.json', import.meta.url), 'utf8')).plafondsRobots; } catch { /* dit plus bas : aucun maximum */ }
  await journalDurees(l, { token: process.env.GH_TOKEN, depot: process.env.GITHUB_REPOSITORY });
  process.exit(0);
}
