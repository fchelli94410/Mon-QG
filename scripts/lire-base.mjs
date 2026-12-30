#!/usr/bin/env node
// Lecture directe de la base par le robot de sauvegarde (22/12/2026, lot sauvegarde-directe), sans passer par Vercel : relais
// Supabase supabase/functions/sauvegarde (jeton GitHub signé, lecture seule). S'appelle comme scripts/lire-qg.sh et rend le même JSON :
//   node scripts/lire-base.mjs --data-urlencode op=garde --data-urlencode quoi=sauvegarde --data-urlencode table=qg_taches --data-urlencode apres=
//   quoi : sauvegarde, export, compte, schema, definitions.
// Les règles restent celles de l'appli (api/_garde.js : pages, masquage, totaux). Les lignes brutes ne quittent jamais la mémoire :
// seul le résultat masqué sort. Journal public : un échec dit la demande et le code HTTP, jamais un texte reçu.
// CASES=<fichier> : cases à forme de secret (table, clé, champ, motif ; jamais la valeur), gardées seulement dans l'archive chiffrée.
// OCTETS=<fichier> : une ligne par réponse, même coupée (demande, octets reçus), pour mesurer la part de l'offre gratuite. GARDE_FOU=<fichier> :
// aucun appel tant que scripts/garde-fou.mjs n'y a pas écrit son accord (24/12/2026). LIRE_PAUSE : secondes entre essais.
import { appendFileSync, existsSync, readFileSync, realpathSync } from 'node:fs';
import https from 'node:https';
import http from 'node:http';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { pageSauvegarde, pageExport, compteTable, schemaEnLigne } from '../api/_garde.js';
import { lireRelus } from '../api/_secret_relu.js';

const lireJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
export const DESTINATAIRE = lireJson('../supabase/functions/sauvegarde/reglages.json').destinataire;
const REGLAGES = lireJson('../config/sauvegarde.json');
const ESSAIS = 6, DELAI = 100_000, ATTENTE_MAX = 120;
// liste des textes relus (lot secrets-justes-1) : confort, jamais une raison de retarder la sauvegarde
export const UN_ESSAI = { LIRE_ESSAIS: '1', LIRE_DELAI: '20000' };

/** Échec dont le texte peut aller au journal public (jamais un contenu reçu). */
export class Echec extends Error {
  /** @param {string} m @param {{ definitif?: boolean, attendre?: number, octets?: number }} [o] octets : reçus avant la coupure */
  constructor(m, { definitif = false, attendre = 0, octets = 0 } = {}) { super(m); this.definitif = definitif; this.attendre = attendre; this.octets = octets; }
}

/** Réponse entière, décompressée, avec le nombre d'octets vraiment reçus (fetch ne le dit pas). @param {string} url @param {Record<string, string>} headers
 * @returns {Promise<{ code: number, entetes: Record<string, any>, texte: string, octets: number }>} */
export function recevoir(url, headers, delai = DELAI) {
  return new Promise((ok, rate) => {
    let recus = 0;
    const non = () => { clearTimeout(t); q.destroy(); rate(new Echec('réponse coupée ou muette', { octets: recus })); };
    const q = (url.startsWith('https:') ? https : http).get(url, { headers: { 'Accept-Encoding': 'gzip, br', ...headers } }, (r) => {
      /** @type {Buffer[]} */ const l = [];
      r.on('data', (x) => { l.push(x); recus += x.length; }); r.on('error', non); r.on('aborted', non);
      r.on('end', () => {
        if (!r.complete) return non();
        clearTimeout(t);
        const brut = Buffer.concat(l), c = r.headers['content-encoding'];
        try { ok({ code: r.statusCode || 0, entetes: r.headers, octets: brut.length, texte: (c === 'gzip' ? zlib.gunzipSync(brut) : c === 'br' ? zlib.brotliDecompressSync(brut) : brut).toString('utf8') }); } catch { non(); }
      });
    });
    const t = setTimeout(non, delai);
    q.on('error', non);
  });
}

/** Jeton signé par GitHub pour ce passage, redemandé à chaque appel. */
async function jeton(/** @type {Record<string, string | undefined>} */ env) {
  const url = env.ACTIONS_ID_TOKEN_REQUEST_URL;
  if (!url) throw new Echec('pas de jeton GitHub (hors du robot)', { definitif: true });
  const r = await recevoir(`${url}&audience=${DESTINATAIRE}`, { Authorization: `bearer ${env.ACTIONS_ID_TOKEN_REQUEST_TOKEN || ''}` }, 15_000);
  let v = null;
  try { v = JSON.parse(r.texte).value; } catch { /* dit dessous, sans le texte */ }
  if (r.code !== 200 || !v) throw new Echec(`jeton GitHub refusé ou illisible (HTTP ${r.code})`);
  return v;
}

/** Demande au relais, avec reprise bornée. @param {Record<string, string>} q @param {any} env */
export async function demander(q, env = process.env, dire = (/** @type {string} */ t) => console.error(t)) {
  const adresse = `${env.QG_RELAIS || REGLAGES.relais}?${new URLSearchParams(q)}`, quoi = [q.quoi, q.table].filter(Boolean).join(' ');
  const pause = Number(env.LIRE_PAUSE ?? 15), essais = Number(env.LIRE_ESSAIS) || ESSAIS, delai = Number(env.LIRE_DELAI) || DELAI;
  let refus = 0;
  const noter = (/** @type {number} */ octets) => { if (env.OCTETS) appendFileSync(env.OCTETS, `${quoi} ${octets}\n`); };
  if (env.GARDE_FOU && !existsSync(env.GARDE_FOU)) { dire(`${quoi} : pas d'accord du garde-fou, appel non fait`); throw new Echec('pas d’accord du garde-fou', { definitif: true }); }
  for (let i = 1; ; i++) {
    try {
      const cle = await jeton(env);
      const r = await recevoir(adresse, { Authorization: `Bearer ${cle}` }, delai).catch((e) => { if (e.octets) noter(e.octets); throw e; });
      noter(r.octets);
      if (r.code !== 200) {
        if (r.code === 401) refus++;
        const attendre = Math.min(Number(r.entetes['retry-after']) || 0, ATTENTE_MAX);
        throw new Echec(`HTTP ${r.code}`, { definitif: [400, 403, 404, 405].includes(r.code) || refus >= 3, attendre });
      }
      let j; try { j = JSON.parse(r.texte); } catch { throw new Echec('réponse illisible (HTTP 200)'); }
      if (!j || typeof j !== 'object') throw new Echec('réponse illisible (HTTP 200)');
      return j;
    } catch (e) {
      const x = e instanceof Echec ? e : new Echec('erreur du robot', { definitif: true });
      dire(`${quoi} : essai ${i} sur ${essais} : ${x.message}`);
      if (x.definitif || i >= essais) throw x;
      await new Promise((ok) => setTimeout(ok, 1000 * (pause && Math.max(pause, x.attendre))));
    }
  }
}

/** Même contrat que lireSupabase (api/_garde.js) : lignes par clé croissante, total à la première page.
 * @param {typeof demander} dem @param {string[]} [videsAdmises] */
export const lecteur = (dem, videsAdmises = REGLAGES.tables_vides_admises) => async (/** @type {string} */ table, /** @type {number} */ _debut, /** @type {number} */ nombre, /** @type {string} */ _select, /** @type {string} */ apres) => {
  const compte = nombre === 1, j = await dem(compte ? { quoi: 'compte', table } : { quoi: 'page', table, ...(apres ? { apres } : {}) });
  if (!compte && !Array.isArray(j.lignes)) throw new Echec(`${table} : page sans lignes`);
  if (!apres && !Number.isInteger(j.total)) throw new Echec(`${table} : total non compté par la base`);
  if (!apres && j.total === 0 && !videsAdmises.includes(table)) throw new Echec(`${table} : 0 ligne dans la base, pas prévu (config/sauvegarde.json)`);
  return Object.assign(compte ? [] : j.lignes, { total: apres ? null : j.total });
};

/** @param {Record<string, string>} q @param {typeof demander} dem */
export async function repondre({ quoi, table = '', apres = '' }, dem = demander) {
  const lire = lecteur(dem);
  if (quoi === 'sauvegarde') return pageSauvegarde(table, apres, lire, null, () => lireRelus((q) => dem(/** @type {any} */ (q), { ...process.env, ...UN_ESSAI }))); // null : le détail des cases n'est pas écrit dans la base
  if (quoi === 'export') return pageExport(table, apres, lire);
  if (quoi === 'compte') return compteTable(table, lire);
  if (quoi === 'schema') return schemaEnLigne(() => dem({ quoi: 'schema' }));
  if (quoi === 'definitions') return dem({ quoi: 'definitions' });
  throw new Echec('demande inconnue');
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const q = Object.fromEntries(process.argv.slice(2).filter((x) => x !== '--data-urlencode').map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)]));
  try {
    const r = /** @type {any} */ (await repondre(/** @type {any} */ (q)));
    if (process.env.CASES && r.cases && r.cases.length) appendFileSync(process.env.CASES, r.cases.map((/** @type {any} */ c) => JSON.stringify(c) + '\n').join(''));
    if (r.relues) console.error(`${q.table} : ${r.relues} case(s) déjà relue(s), sans secret : pas comptées`);
    process.stdout.write(JSON.stringify(r) + '\n');
  } catch (e) {
    console.error(`${q.quoi || '?'} ${q.table || ''} : échec : ${e instanceof Echec ? e.message : 'erreur du robot (détail non montré : journal public)'}`);
    process.exitCode = 1;
  }
}
