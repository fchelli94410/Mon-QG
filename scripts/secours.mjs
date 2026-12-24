#!/usr/bin/env node
// 24/12/2026 (lot secours-suit) : l'appli de secours (Render, scripts/serveur-secours.mjs) suit les publications.
// --suivre    : recette.yml, après la publication. Avance la branche « secours » jusqu'à main ; Render ne construit que si on l'y a relié (render.yaml : « off »).
//               Rien ici ne fait échouer la mise en ligne : un doute = la branche ne bouge pas, avertissement au journal.
// --pret      : robots compta lancés à la main « par le secours » (lot passages-secours-1). Refus sauf si le secours a le code du robot ET de main.
// --controler : surveillance.yml. Vercel coupé (402) : le secours est contrôlé à sa place, ses pages seulement. Sinon rien.
import { execFileSync } from 'node:child_process';
import { appendFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { sansEffet } from './cadence.mjs';

// Render gratuit : 500 minutes de construction par mois (render.com/docs/build-pipeline), 38 s en moyenne le 24/12 ; une minute comptée chacune
export const LIMITE = 30, JOURS = 3;
export const ATTENTE_MS = 10 * 60e3, essaisPages = 3;
/** Pages regardées et réponses admises : les routes privées répondent « connexion demandée ». @type {[string, number[]][]} */
export const PAGES = [['/', [200]], ['/jour.js', [200]], ['/jour.css', [200]], ['/manifest.webmanifest', [200]], ['/api/home?op=lmnp', [200, 401, 403]], ['/api/mcp', [200, 401, 405, 406]]];
/** Fichier qui change l'appli de secours : comme pour Vercel, plus son propre serveur. @param {string} f */
export const effetSecours = (f) => ['scripts/serveur-secours.mjs', 'scripts/calcul-a-part.mjs'].includes(f) || !sansEffet(f);

/** @param {{ main: () => string, secours: () => string, contient: (a: string, b: string) => boolean, fichiers: (a: string, b: string) => string[],
 *   avancees: () => { timestamp: string }[], pousser: (sha: string) => void, maintenant: () => number, dormir: (ms: number) => Promise<void>, dire: (t: string) => void }} o
 *   secours : '' = branche absente ; illisible = erreur */
export async function suivre(o) {
  try {
    const main = o.main(), s = o.secours();
    if (s === main || (s && !o.fichiers(s, main).some(effetSecours))) return void o.dire('Secours : rien à construire.');
    if (s && !o.contient(s, main)) return void o.dire('::warning::Secours : sa branche porte un commit absent de main, rien n’est écrasé.');
    const l = o.avancees();
    if (!Array.isArray(l) || (s && !l.length) || l.some((e) => !(Date.parse(e?.timestamp) > 0))) throw new Error('liste des avancées illisible');
    const n = l.filter((e) => Date.parse(e.timestamp) > o.maintenant() - JOURS * 864e5).length;
    if (n >= LIMITE) return void o.dire(`::warning::Secours : ${n} mises à jour en ${JOURS} jours, limite gratuite gardée ; la prochaine recette rattrape.`);
    for (let essai = 1; ; essai++) {
      try { o.pousser(main); break; } catch (e) { if (essai === 3) throw e; await o.dormir(10e3); }
    }
    o.dire(`Secours : ${main.slice(0, 8)} envoyé (${n + 1} sur ${LIMITE} en ${JOURS} jours).`);
  } catch { o.dire('::warning::Secours : GitHub muet ou réponse illisible, il garde sa version ; la prochaine recette rattrape.'); }
}

/** @param {{ vercel: () => Promise<number>, comparer: () => any, page: (chemin: string) => Promise<{ code: number, version: string, texte: string }>,
 *   maintenant: () => number, dormir: (ms: number) => Promise<void>, dire: (t: string) => void, coupe?: () => void }} o
 *   comparer : réponse de GitHub à « compare/secours...main » ; coupe : appelé dès que la coupure est vue
 * @returns {Promise<{ coupe: boolean, ok: boolean }>} */
export async function controler(o) {
  let code = 0; try { code = await o.vercel(); } catch { /* muet : contrôle ordinaire */ }
  if (code !== 402) return { coupe: false, ok: false };
  o.coupe?.();
  const rouge = (/** @type {string} */ t) => { o.dire(`::error::Vercel est coupé et ${t}`); return { coupe: true, ok: false }; };
  let c = null; try { c = o.comparer(); } catch { /* branche absente ou GitHub muet */ }
  const sha = c?.base_commit?.sha;
  if (!sha || !Array.isArray(c.files)) return rouge('le secours ne suit pas encore les publications (branche secours absente ou illisible).');
  if (c.status !== 'identical' && c.status !== 'ahead') return rouge('la branche secours porte un commit absent de main.');
  // GitHub ne rend que 300 fichiers
  if (c.files.length >= 300 || c.files.some((/** @type {any} */ f) => [f.filename, f.previous_filename].some((x) => x && effetSecours(x)))) return rouge('le secours est en retard sur main.');

  const fin = o.maintenant() + ATTENTE_MS; let vue = '';
  for (;;) {
    try { vue = (await o.page('/')).version || 'inconnue'; } catch { vue = vue || 'aucune réponse'; }
    if (vue === sha) break;
    if (o.maintenant() >= fin) return rouge(`le secours n'a pas la dernière version : attendue ${sha.slice(0, 8)}, vue ${vue.slice(0, 14)} (construction ratée, ou minutes gratuites de Render épuisées).`);
    await o.dormir(20e3);
  }
  let rates = /** @type {string[]} */ ([]);
  for (let essai = 1; essai <= essaisPages; essai++) {
    rates = [];
    for (const [p, admis] of PAGES) {
      let r = null; try { r = await o.page(p); } catch { /* muette */ }
      if (!r || !admis.includes(r.code) || (p === '/' && !r.texte.includes('Mon QG'))) rates.push(`${p} (${r ? r.code : 'muette'})`);
    }
    if (!rates.length) { o.dire(`Vercel est coupé : c'est le secours qui est contrôlé, version ${sha.slice(0, 8)}, pages seulement (ni la base ni les calculs).`); return { coupe: true, ok: true }; }
    if (essai < essaisPages) await o.dormir(30e3);
  }
  return rouge(`le secours répond mal : ${rates.join(', ')}.`);
}

export const REVEIL_MS = 3 * 60e3;
/** Le secours répond-il avec le code du robot et de main ? Rend le commit servi, ou '' (phrase fixe dite) ; jamais ce qu'il a répondu.
 * @param {{ version: (ms: number) => Promise<string>, rapporter: (ref: string) => string, fichiers: (a: string, b: string) => string[],
 *   maintenant: () => number, dormir: (ms: number) => Promise<void>, dire: (t: string) => void }} o rapporter : commit rapporté de GitHub */
export async function pret(o) {
  const non = (/** @type {string} */ t) => { o.dire(`::error::Appli de secours : ${t} ; aucun appel des robots compta n’est parti.`); return ''; };
  const fin = o.maintenant() + REVEIL_MS; let servie = '';
  for (;;) {
    try { servie = await o.version(Math.max(1e3, Math.min(60e3, fin - o.maintenant()))); } catch { servie = ''; }
    if (/^[0-9a-f]{40}$/.test(servie)) break;
    if (o.maintenant() >= fin) return non('pas de réponse avec sa version en trois minutes');
    await o.dormir(10e3);
  }
  for (let essai = 1; ; essai++) {
    try {
      const main = o.rapporter('refs/heads/main');
      if (o.rapporter(servie) !== servie) return non('version servie inconnue de GitHub');
      if (o.fichiers(servie, 'HEAD').some(effetSecours)) return non('son code n’est pas celui de ce robot, à mettre à jour d’abord');
      if (o.fichiers(servie, main).some(effetSecours)) return non('son code n’est plus celui de main, à mettre à jour d’abord');
      break;
    } catch { if (essai === 3) return non('version servie impossible à comparer (GitHub muet, ou commit inconnu)'); await o.dormir(5e3); }
  }
  o.dire(`Appli de secours prête, même code que main (version ${servie.slice(0, 8)}) : ce passage lui parle.`);
  return servie;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const depot = process.env.GITHUB_REPOSITORY || '', projet = (depot.split('/')[1] || '').toLowerCase();
  const git = (/** @type {string[]} */ ...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 60e3, maxBuffer: 1 << 26 }).trim();
  const gh = (/** @type {string} */ u) => JSON.parse(execFileSync('gh', ['api', `repos/${depot}/${u}`], { encoding: 'utf8', timeout: 20e3, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 }));
  const commun = { maintenant: () => Date.now(), dormir: (/** @type {number} */ ms) => new Promise((/** @type {(v?: any) => void} */ ok) => setTimeout(ok, ms)), dire: (/** @type {string} */ t) => { console.log(t); const s = process.env.GITHUB_STEP_SUMMARY; if (s) appendFileSync(s, `- ${t.replace(/^::\w+::/, '')}\n`); } };
  const demander = (/** @type {string} */ u, /** @type {number} */ ms) => fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(ms) });
  if (process.argv[2] === '--suivre') {
    await suivre({ ...commun,
      main: () => { git('fetch', '-q', 'origin', 'main'); return git('rev-parse', 'FETCH_HEAD'); },
      secours: () => { if (!git('ls-remote', '--heads', 'origin', 'refs/heads/secours')) return ''; git('fetch', '-q', 'origin', 'secours'); return git('rev-parse', 'FETCH_HEAD'); },
      contient: (a, b) => { try { git('merge-base', '--is-ancestor', a, b); return true; } catch { return false; } },
      fichiers: (a, b) => git('diff', '--name-only', '--no-renames', '-z', a, b, '--').split('\0').filter(Boolean),
      avancees: () => gh('activity?ref=refs/heads/secours&per_page=100'),
      pousser: (sha) => { git('push', '-q', 'origin', `${sha}:refs/heads/secours`); }
    });
  } else if (process.argv[2] === '--controler') {
    const r = await controler({ ...commun,
      vercel: async () => { const x = await demander(`https://${projet}.vercel.app/`, 10e3); await x.body?.cancel(); return x.status; },
      comparer: () => gh('compare/secours...main'),
      page: async (p) => { const x = await demander(`https://${projet}-secours.onrender.com${p}`, 60e3); return { code: x.status, version: x.headers.get('x-version') || '', texte: await x.text() }; },
      coupe: () => { if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'coupe=1\n'); }
    });
    process.exit(r.coupe && !r.ok ? 1 : 0);
  } else if (process.argv[2] === '--pret') {
    const adresse = `https://${projet}-secours.onrender.com`;
    const v = await pret({ ...commun,
      version: async (ms) => { const x = await demander(`${adresse}/`, ms); await x.body?.cancel(); return x.headers.get('x-version') || ''; },
      rapporter: (ref) => { git('fetch', '-q', '--depth', '1', 'origin', ref); return git('rev-parse', 'FETCH_HEAD'); },
      fichiers: (a, b) => git('diff', '--name-only', '--no-renames', '-z', a, b, '--').split('\0').filter(Boolean)
    });
    if (v && process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, `MONQG_URL=${adresse}\nSECOURS_VERSION=${v}\n`);
    process.exit(v ? 0 : 1);
  } else { console.error('Usage : secours.mjs --suivre | --controler | --pret'); process.exit(2); }
}
