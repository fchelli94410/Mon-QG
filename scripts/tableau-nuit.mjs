#!/usr/bin/env node
// Action 69 (lot 69-tableau-base, 23/12/2026) : métriques 10 à 14 du tableau « travail pro », mesurées chaque nuit par le robot
// « Sauvegarde de la base » après sa restauration et le juge de l'étape 73. Lecture seule : base LOCALE du robot (PGHOST), API GitHub,
// deux demandes à l'adresse de l'appli. Écrit le tableau dans le résumé du passage et une annotation « tableau-nuit » que
// scripts/tableau-pro.mjs relit. Journal public : nombres et codes seulement (sortieSure), jamais un message d'erreur d'origine.
// Code 1 : base illisible, jeu de forme inconnue ou sortie refusée ; une métrique rouge, elle, ne rend pas le robot rouge.
// Réglages (env) : RESTAURATION, JUGE (résultats des étapes), GH_TOKEN, GITHUB_REPOSITORY, APPLI (adresse), PROJET (état Vercel).
import { appendFileSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { baseLocale, lirePsql, relire } from './juge-restaure.mjs';
import { indexer, mesurer, metrique14, sortieSure, NOMS } from '../compta/preuves/tableau-nuit.js';
import { SUSPENDUS } from '../api/_departs_robots.js';

const config = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../config/${f}`, import.meta.url), 'utf8'));
const attendre = (/** @type {number} */ ms) => new Promise((ok) => { setTimeout(ok, ms); });
const ROBOT = 'sauvegarde.yml', IGNORE = /ignored build step/i;

/** robots à horaire du dépôt et leurs horaires, lus dans leurs fichiers @param {string} dossier */
export function horairesDe(dossier) {
  return readdirSync(dossier).filter((f) => /\.ya?ml$/.test(f)).sort()
    .map((fichier) => ({ fichier, crons: [...readFileSync(`${dossier}/${fichier}`, 'utf8').matchAll(/^\s*- cron: *(['"])(.+?)\1/gm)].map((m) => m[2]) })).filter((x) => x.crons.length);
}

/** trois essais, 20 s chacun ; l'échec dit seulement le code HTTP @param {string} url @param {any} o @param {typeof fetch} f @param {number} pause */
async function demander(url, o, f, pause) {
  let code = 0;
  for (let i = 0; i < 3; i++) {
    if (i) await attendre(pause * i);
    try { const r = await f(url, { ...o, signal: AbortSignal.timeout(20000) }); code = r.status; if (r.ok) return { code, r }; } catch { code = 0; }
  }
  return { code, r: null };
}

/**
 * Métrique 14, côté GitHub. @param {{ depot: string, jeton: string, fetch?: typeof fetch, robots: { fichier: string, crons: string[] }[], projet: string, pause?: number, restauree: string | null }} o
 * restauree : date de la restauration de ce passage si ses deux étapes ont réussi ; sinon cherchée dans les passages d'avant
 */
export async function lireGithub({ depot, jeton, fetch: f = fetch, robots, projet, pause = 5000, restauree }) {
  if (!jeton || !depot) return { robots: robots.map((r) => ({ ...r, erreur: 'pas de jeton' })), deploye: 'inconnu', restauration: restauree ? { quand: restauree } : null };
  const lire = async (/** @type {string} */ chemin) => {
    const { code, r } = await demander(`https://api.github.com/repos/${depot}${chemin}`, { headers: { Authorization: `Bearer ${jeton}`, Accept: 'application/vnd.github+json' } }, f, pause);
    try { return r ? { v: await r.json() } : { erreur: code ? `HTTP ${code}` : 'pas de réponse' }; } catch { return { erreur: 'réponse illisible' }; }
  };
  const passages = async (/** @type {string} */ fichier) => { const x = await lire(`/actions/workflows/${encodeURIComponent(fichier)}/runs?status=completed&branch=main&per_page=20`); return x.erreur ? x : { v: (x.v.workflow_runs || []).filter((/** @type {any} */ r) => !['cancelled', 'skipped'].includes(r.conclusion)) }; };
  const liste = await lire('/actions/workflows?per_page=100'), out = [];
  for (const r of robots) {
    if (liste.erreur) { out.push({ ...r, erreur: liste.erreur }); continue; }
    const w = (liste.v.workflows || []).find((/** @type {any} */ x) => String(x.path).endsWith(`/${r.fichier}`));
    if (!w) { out.push({ ...r, erreur: 'absent de GitHub' }); continue; }
    const p = await passages(r.fichier), der = p.v && p.v[0];
    out.push(p.erreur ? { ...r, erreur: p.erreur } : { ...r, etat: String(w.state), cree: w.created_at, passage: der ? { quand: der.created_at, conclusion: String(der.conclusion) } : null });
  }
  // dernier commit de main que Vercel devait construire : un commit de documents (construction ignorée) ou en attente est remonté
  let deploye = 'inconnu';
  const commits = await lire('/commits?sha=main&per_page=30');
  const liste30 = Array.isArray(commits.v) ? commits.v : [];
  for (const c of liste30) {
    const s = await lire(`/commits/${c.sha}/status`); if (s.erreur) break;
    const e = (s.v.statuses || []).find((/** @type {any} */ x) => x.context === projet);
    if (!e && c === liste30[0]) break; // tête de main sans état Vercel : non lue, jamais l'ancien « ok »
    if (!e || e.state === 'pending' || IGNORE.test(String(e.description))) continue;
    deploye = e.state === 'success' ? 'ok' : 'echec'; break;
  }
  let restauration = restauree ? { quand: restauree } : null;
  if (!restauration) {
    for (const r of ((await passages(ROBOT)).v || []).slice(0, 10)) {
      const j = await lire(`/actions/runs/${r.id}/jobs`), etapes = ((j.v && j.v.jobs) || []).flatMap((/** @type {any} */ x) => x.steps || []);
      if (['Restaurer la sauvegarde', 'Rejouer le juge'].every((n) => etapes.some((/** @type {any} */ s) => String(s.name).startsWith(n) && s.conclusion === 'success'))) { restauration = { quand: r.created_at }; break; }
    }
  }
  return { robots: out, deploye, restauration };
}

/** codes HTTP de la page d'accueil (fichiers) et d'une adresse publique servie par le code ; 0 = pas de réponse */
export async function lireProduction(/** @type {string} */ adresse, /** @type {typeof fetch} */ f = fetch, pause = 5000) {
  if (!adresse) return [];
  const out = [];
  for (const p of ['/', '/.well-known/oauth-protected-resource']) out.push((await demander(adresse + p, {}, f, pause)).code);
  return out;
}

function lireBase() {
  const etat = new Map(lirePsql("select jsonb_build_array(cle, valeur) from qg_etat where cle like 'fin:%' or cle ~ '^jeu:(journal|classement|liasse)' or cle ~ '^base-(banque|verdicts|liens|liasse):[0-9]{4}$'").split('\n').filter(Boolean).map((l) => JSON.parse(l)));
  return { releves: relire('compta_releves'), lignes: relire('compta_lignes'), etat: indexer(etat) };
}

async function main() {
  const env = process.env, maintenant = new Date(), erreur = (/** @type {string} */ t) => console.log(`::error::tableau : ${t}`);
  if (!baseLocale(env)) { erreur('refusé, seule la base restaurée locale est permise'); return 1; }
  let code = 0;
  const non = (/** @type {string} */ t) => ['10', '11', '12', '13'].map((id) => ({ id, vert: false, valeur: t }));
  let ms = non('non lue, restauration ratée');
  if (env.RESTAURATION === 'success') {
    // jamais le message d'origine : il peut citer une ligne de la base
    try {
      const lus = mesurer({ ...lireBase(), comptes: config('comptes-suivis.json').comptes, annees: config('annees-jugees.json').jugees || [], baisses: config('tableau-pro.json').baisses || [], decisions: config('decisions-compta.json').choix || [] });
      for (const m of lus) if (m.illisible) { erreur(`métrique ${m.id} illisible`); code = 1; }
      ms = lus.map(({ id, vert, valeur }) => ({ id, vert, valeur }));
    } catch { erreur('base restaurée illisible'); code = 1; ms = non('non lue, base restaurée illisible'); }
  }
  const restauree = env.RESTAURATION === 'success' && env.JUGE === 'success' ? maintenant.toISOString() : null;
  const g = await lireGithub({ depot: env.GITHUB_REPOSITORY || '', jeton: env.GH_TOKEN || '', robots: horairesDe(fileURLToPath(new URL('../.github/workflows', import.meta.url))), projet: env.PROJET || '', restauree });
  const m14 = metrique14({ robots: g.robots, production: { deploye: g.deploye, pages: await lireProduction(env.APPLI || '') }, restauration: g.restauration }, { maintenant: maintenant.getTime(), suspendus: SUSPENDUS });
  const sortie = { le: maintenant.toISOString(), metriques: [...ms, { id: m14.id, vert: m14.vert, valeur: m14.valeur }] };
  if (!sortieSure(sortie)) { erreur('mesure refusée par le contrôle de sortie, rien publié'); return 1; }
  const t = ['## Tableau « travail pro », métriques 10 à 14', '', '| N° | Métrique | État | Valeur |', '|---|---|---|---|', ...sortie.metriques.map((m) => `| ${m.id} | ${NOMS[m.id].nom} | ${m.vert ? 'vert' : 'rouge'} | ${m.valeur} |`), ''].join('\n');
  console.log(t);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${t}\n`);
  console.log(`::notice title=tableau-nuit::${JSON.stringify(sortie).replaceAll('%', '%25')}`);
  return code;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main().catch(() => { console.log('::error::tableau : erreur du programme'); return 1; });
