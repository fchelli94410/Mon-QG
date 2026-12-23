// Lot robot-ecran-2 (23/12/2026, étape 49, É-E8, C196) : ouvre une fois chaque écran gardé (robots/ecrans-gardes.mjs) de l'appli EN LIGNE,
// avec les vraies données, en 390 px, sans cliquer. Bon seulement si trois preuves sont là ensemble : page sans erreur JavaScript, chaque
// lecture attendue arrivée juste, repère de contenu à l'écran. Pas bon deux fois de suite = cassé = robot rouge = alerte (surveillance.yml).
// Entrée : jeton signé de GitHub échangé contre une session de lecture de 30 minutes (C195) ; aucun POST ne sort du navigateur.
// Dépôt public (D104) : la console ne dit que des phrases fixes et deux nombres ; adresse, cause et image vont dans captures/, chiffré.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { ECRANS, CASSE, estAppel, defautReponse } from './ecrans-gardes.mjs';

const DOSSIER = 'captures';
const journal = (/** @type {string} */ t) => { fs.mkdirSync(DOSSIER, { recursive: true }); fs.appendFileSync(`${DOSSIER}/ecrans.txt`, t + '\n'); };
const pause = (/** @type {number} */ ms) => new Promise((ok) => setTimeout(ok, ms));
const TECHNIQUE = /\bundefined\b|\bNaN\b|Invalid Date|\[object Object\]/;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
// blocs d'erreur d'une lecture ; jamais .bandeau-rouge (pannes des robots) : l'alerte de ce robot ne se fermerait plus
const ERREUR_ECRAN = ['#attente-max', '.etat[role=alert]', '.attente[role=alert]', 'p.err', 'p.erreur'].map((x) => x + ':visible').join(', ');
export const DELAIS = { reponses: 90000, repere: 10000, entre: 20000, total: 18 * 60000 };

/** Le navigateur du robot bloque les vrais services de notifications : un faux, sans abonnement. */
function fauxService() {
  const reg = { pushManager: { getSubscription: async () => null } };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register: async () => reg, ready: Promise.resolve(reg), getRegistration: async () => reg, controller: null, addEventListener() {} } });
  if (!('PushManager' in window)) Object.defineProperty(window, 'PushManager', { value: class {} });
}

/** Une ouverture d'un écran. @returns {Promise<{ defauts: string[], image: Buffer | null, appels: number }>}
 * @param {any} nav @param {{ base: string, cookie: { name: string, value: string }, ecran: typeof ECRANS[number], casse: boolean, delais: typeof DELAIS, fin: number }} o */
async function ouvrir(nav, { base, cookie, ecran, casse, delais, fin }) {
  const defauts = /** @type {string[]} */ ([]), vus = new Map(), reste = () => Math.max(1, fin - Date.now()); let appels = 0, lu = '';
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris', serviceWorkers: 'block' });
  try {
    await ctx.addCookies([{ ...cookie, url: base }]);
    await ctx.addInitScript(fauxService);
    await ctx.route('**/*', async (/** @type {any} */ route) => {
      const req = route.request(), url = req.url(), u = new URL(url);
      if (u.origin !== new URL(base).origin) return route.abort(); // l'appli ne demande rien ailleurs ; le cookie non plus
      if (req.method() !== 'GET') { journal(`bloqué : ${req.method()} ${u.pathname}`); return route.abort(); }
      if (u.pathname === '/api/tri') return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); // il range les mails : jamais lancé
      if (u.searchParams.get('op') === 'papier-image') return route.fulfill({ status: 200, contentType: 'image/png', body: PNG }); // refusée exprès au robot
      if (casse && ecran.appels.some((a) => estAppel(url, a))) return route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
      if (u.pathname.startsWith('/api/')) appels++;
      return route.continue();
    });
    const p = await ctx.newPage();
    p.on('pageerror', (/** @type {Error} */ e) => defauts.push('erreur JavaScript : ' + e.message));
    p.on('response', async (/** @type {any} */ r) => {
      const url = r.url(), i = ecran.appels.findIndex((a) => estAppel(url, a));
      if (i >= 0) { const corps = r.status() === 200 ? await r.text().catch(() => '') : ''; lu += corps; vus.set(i, defautReponse(r.status(), corps, ecran.appels[i].code)); }
      else if (r.status() >= 500 && url.includes('/api/')) defauts.push(`code ${r.status()} : ${url.replace(base, '')}`);
    });
    const page = await p.goto(base + ecran.adresse, { waitUntil: 'domcontentloaded', timeout: Math.min(30000, reste()) });
    if (!page || page.status() !== 200) defauts.push(`page : code ${page ? page.status() : 'absent'}`);
    const limite = Date.now() + Math.min(delais.reponses, reste());
    while (vus.size < ecran.appels.length && Date.now() < limite) await pause(100);
    ecran.appels.forEach((a, i) => { const nom = `${a.chemin} ${new URLSearchParams(a.avec)}`, d = vus.has(i) ? vus.get(i) : 'jamais arrivé'; if (d) defauts.push(`${nom} : ${d}`); });
    if (ecran.repere) {
      const la = p.locator(ecran.repere, ecran.texte ? { hasText: ecran.texte } : {}).first();
      if (!(await la.waitFor({ state: 'visible', timeout: Math.min(delais.repere, reste()) }).then(() => true, () => false))) defauts.push('repère de contenu absent');
      if (await p.locator(ERREUR_ECRAN).count()) defauts.push('message d’erreur à l’écran');
    } else await pause(Math.min(500, delais.repere)); // refus affiché, une erreur JavaScript a le temps de se voir
    const m = (await p.evaluate(() => document.body.innerText)).match(TECHNIQUE);
    if (m && !lu.includes(m[0])) defauts.push(`texte technique : ${m[0]}`); // un mail ou un fichier peut contenir ce mot : seul celui qu'écrit la page compte
    return { defauts, appels, image: defauts.length ? await p.screenshot({ timeout: 10000 }).catch(() => null) : null };
  } catch (e) { return { defauts: [...defauts, 'ouverture impossible : ' + String(/** @type {Error} */ (e).message).slice(0, 300)], appels, image: null }; } finally { await ctx.close().catch(() => {}); }
}

/** Tous les écrans, l'un après l'autre ; pas bon = rouvert une fois. @param {any} nav
 * @param {{ base: string, cookie: { name: string, value: string }, casse?: boolean, delais?: typeof DELAIS, ecrans?: typeof ECRANS }} o */
export async function passer(nav, { base, cookie, casse = false, delais = DELAIS, ecrans = ECRANS }) {
  const fin = Date.now() + delais.total, casses = /** @type {string[]} */ ([]); let ouverts = 0, appels = 0;
  for (const ecran of ecrans) {
    if (Date.now() >= fin) { journal(`${ecran.fichier} : pas ouvert, temps du passage fini`); continue; }
    const debut = Date.now(), o = { base, cookie, ecran, casse: casse && ecran.fichier === CASSE, delais, fin };
    let r = await ouvrir(nav, o); appels += r.appels;
    if (r.defauts.length && Date.now() + delais.entre < fin) { journal(`${ecran.fichier}, 1re ouverture : ${r.defauts.join(' | ')}`); await pause(delais.entre); r = await ouvrir(nav, o); appels += r.appels; }
    ouverts++;
    journal(`${ecran.fichier} : ${r.defauts.length ? 'CASSÉ : ' + r.defauts.join(' | ') : 'bon'} (${Math.round((Date.now() - debut) / 1000)} s)`);
    if (r.defauts.length) casses.push(ecran.fichier);
    if (r.image) fs.writeFileSync(`${DOSSIER}/${ecran.fichier.replace(/\W+/g, '-')}.png`, r.image);
  }
  journal(`${appels} appels à l'appli`);
  return { total: ecrans.length, ouverts, casses, appels };
}

/** Ce que dit le passage : phrase publique et vert ou rouge. @param {{ total: number, ouverts: number, casses: string[] }} r @param {boolean} casse */
export function bilan(r, casse) {
  const bon = r.total > 0 && r.ouverts === r.total && !r.casses.length;
  return { bon: bon && !casse, vu: !casse || r.casses.includes(CASSE) };
}

/** Session de lecture (C195) contre le jeton signé de GitHub ; refus = exception, jamais un vert. @param {string} base @param {any} [env] */
export async function entrer(base, env = process.env) {
  const r = await fetch(env.ACTIONS_ID_TOKEN_REQUEST_URL + '&audience=mon-qg', { headers: { Authorization: 'bearer ' + env.ACTIONS_ID_TOKEN_REQUEST_TOKEN } });
  const s = await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await r.json()).value }, body: '{"ecran":true}' });
  const m = /(?:^|, )(qg_ecran)=([^;]+)/.exec(s.headers.get('set-cookie') || '');
  if (s.status !== 200 || !m) throw new Error('entrée refusée : code ' + s.status);
  return { name: m[1], value: m[2] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = process.env.QG_URL || 'https://mon-qg.vercel.app', casse = process.env.CASSE === 'oui';
  process.exitCode = 1; // vert seulement à la fin
  const nav = await (await import('playwright')).chromium.launch();
  try {
    const r = await passer(nav, { base, cookie: await entrer(base), casse }), b = bilan(r, casse);
    console.log(`Robot d'écran : ${r.ouverts} écrans ouverts sur ${r.total}, ${r.casses.length} cassés ; détail dans l'artefact chiffré « captures-ecran ».`);
    if (!b.vu) console.log("Robot d'écran : l'écran cassé exprès n'a pas été vu.");
    if (b.bon) process.exitCode = 0;
  } finally { await nav.close(); }
}
