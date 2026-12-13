// 04/12 (accord de Franck : robot en lecture seule) : ouvre l'appli EN LIGNE avec les vraies données, comme Franck,
// sans rien modifier, et rend un rapport : erreurs, messages techniques, chargements sans fin, débordements, captures.
// Identité : jeton GitHub (OIDC, branche main) ajouté aux seules lectures /api/lmnp (accès déjà ouvert au point LMNP) ; toute requête autre que GET est bloquée ici,
// et le serveur n'accepte ce jeton que pour lire /api/lmnp.
// Lancé par .github/workflows/ecran.yml. 13/12/2026 (D104) : le dépôt est public, le journal GitHub est lisible par tous : captures,
// textes d'écran, chiffres et défauts vont SEULEMENT dans captures/ (journal.txt, defauts.json, images), envoyé chiffré
// (scripts/verrouiller.sh). Le journal public ne dit que le nombre de défauts.
import { chromium } from 'playwright';
import fs from 'node:fs';
import crypto from 'node:crypto';

const BASE = process.env.QG_URL || 'https://mon-qg.vercel.app';
const DOSSIER = 'captures';
fs.mkdirSync(DOSSIER, { recursive: true });
const journal = (...a) => fs.appendFileSync(`${DOSSIER}/journal.txt`, a.join(' ') + '\n'); // jamais console.log (D104)

let jeton = '', jetonLe = 0;
async function jwt() {
  if (!process.env.ACTIONS_ID_TOKEN_REQUEST_URL) return '';
  if (jeton && Date.now() - jetonLe < 4 * 60000) return jeton;
  const r = await fetch(process.env.ACTIONS_ID_TOKEN_REQUEST_URL + '&audience=mon-qg', { headers: { Authorization: 'bearer ' + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN } });
  jeton = (await r.json()).value; jetonLe = Date.now();
  return jeton;
}

// textes qui ne doivent jamais se voir à l'écran (messages techniques, anglais, valeurs vides)
const INTERDITS = [/Invalid Date/, /\bNaN\b/, /\bundefined\b/, /\bnull\b/, /Cannot read/i, /TypeError/, /is not a function/, /Failed to fetch/i, /\[object Object\]/, /Internal Server Error/i, /Unexpected token/i];
const defauts = [];
const noter = (ecran, quoi) => { defauts.push({ ecran, quoi }); journal(`DÉFAUT · ${ecran} · ${quoi}`); };

async function attendre(p) {
  await p.waitForTimeout(1500); // laisse partir la lecture lancée par le clic
  await p.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  // chargement sans fin : un texte « Lecture… / Chargement… » encore là après 45 s
  const fin = Date.now() + 45000;
  while (Date.now() < fin) {
    const t = await p.evaluate(() => document.body.innerText).catch(() => '');
    // 04/12 : tout message « Chargement… / Lecture de … » compte (« Lecture du rapprochement… » échappait au robot)
    if (!/(Chargement|Lecture[^.\n]{0,40}…|Calcul en cours)/.test(t)) return true;
    await p.waitForTimeout(1000);
  }
  return false;
}

async function examiner(p, ecran, nom) {
  if (!(await attendre(p))) noter(ecran, 'chargement qui tourne encore après 45 s');
  await p.waitForTimeout(600);
  const t = await p.evaluate(() => document.body.innerText);
  for (const re of INTERDITS) { const m = t.match(re); if (m) noter(ecran, `texte technique à l'écran : « ${t.slice(Math.max(0, m.index - 60), m.index + 60).replace(/\s+/g, ' ')} »`); }
  // montants au format anglais (1,234.56) ou dates au format ISO (2026-12-04) visibles
  const iso = t.match(/(?<![\/\w])20\d\d-\d\d-\d\d\b(?! -)/); // les noms de fichiers (« 2025-12-08 - … ») ne comptent pas if (iso) noter(ecran, `date au format AAAA-MM-JJ : « ${t.slice(Math.max(0, iso.index - 40), iso.index + 30).replace(/\s+/g, ' ')} »`);
  // 04/12 : une échéance déjà passée affichée comme à faire (« avant le 30/11/2026 », « visio du 25/11 » passée)
  for (const m of t.matchAll(/avant le (\d\d)\/(\d\d)\/(20\d\d)/g)) { if (`${m[3]}-${m[2]}-${m[1]}` < new Date().toISOString().slice(0, 10)) noter(ecran, `échéance dépassée affichée : « ${m[0]} »`); }
  const en = t.match(/\d{1,3},\d{3}\.\d\d/); if (en) noter(ecran, `montant au format anglais : « ${en[0]} »`);
  const deborde = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
  if (deborde) noter(ecran, 'la page déborde sur le côté (défilement horizontal)');
  // boutons trop petits pour le doigt (téléphone) ou coupés
  const petits = await p.evaluate(() => [...document.querySelectorAll('button, a, [role=button]')].filter((b) => {
    const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 30 || r.width < 30) && b.offsetParent; }).slice(0, 5).map((b) => (b.innerText || b.getAttribute('aria-label') || b.tagName).trim().slice(0, 30)));
  if (petits.length && /390/.test(nom)) noter(ecran, `boutons trop petits pour le doigt : ${petits.join(' | ')}`);
  const fichier = `${DOSSIER}/${nom}.jpg`;
  await p.screenshot({ path: fichier, fullPage: true, type: 'jpeg', quality: 45 });
  journal(`TEXTE ${nom} : ${t.replace(/\s+/g, ' ').slice(0, 3000)}`);
}

const nomFichier = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

async function parcourir(contexte, chemin, taille) {
  const p = await contexte.newPage();
  const erreurs = [];
  p.on('pageerror', (e) => erreurs.push('erreur JavaScript : ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/service worker|sw\.js|status of 40[13]/i.test(m.text())) erreurs.push('console : ' + m.text()); });
  p.on('response', (r) => { if (r.url().includes('/api/') && r.status() >= 400 && !/lmnp-(coffre|collecte|identifiants|robot-bilan)/.test(r.url())) erreurs.push(`appel ${r.status()} : ${r.url().replace(BASE, '')}`); });
  await p.goto(BASE + chemin, { waitUntil: 'domcontentloaded' });
  const base = nomFichier(chemin === '/' ? 'accueil' : chemin) + '-' + taille;
  await examiner(p, chemin, base);
  // tous les boutons de navigation : vues de l'accueil, années, onglets (aucun ne modifie quoi que ce soit)
  for (const sel of ['#onglets [data-vue]', '[data-an]', '[data-o]']) {
    const n = await p.locator(sel).count();
    for (let i = 0; i < n; i++) {
      const b = p.locator(sel).nth(i);
      if (!(await b.isVisible().catch(() => false))) continue;
      const libelle = ((await b.innerText().catch(() => '')) || (await b.getAttribute('data-vue')) || (await b.getAttribute('data-o')) || String(i)).trim();
      await b.click().catch(() => {});
      await examiner(p, `${chemin} › ${libelle}`, `${base}-${nomFichier(libelle)}`);
      // années : refaire les onglets pour chaque année
      if (sel === '[data-an]') {
        const no = await p.locator('[data-o]').count();
        for (let j = 0; j < no; j++) {
          const o = p.locator('[data-o]').nth(j);
          const lo = (await o.innerText().catch(() => String(j))).trim();
          await o.click().catch(() => {});
          await examiner(p, `${chemin} › ${libelle} › ${lo}`, `${base}-${nomFichier(libelle)}-${nomFichier(lo)}`);
        }
      }
    }
  }
  for (const e of [...new Set(erreurs)]) noter(`${chemin} (${taille})`, e);
  await p.close();
}

// Contrôles de calcul lus tels quels (mêmes données que l'écran) : écarts, cohérence avec la base commune, FEC
for (const an of [2025, 2026]) {
  try {
    const r = await fetch(`${BASE}/api/lmnp?vue=chiffres&an=${an}&frais=1`, { headers: { Authorization: 'Bearer ' + (await jwt()) } });
    const c = await r.json();
    for (const a of (c.autocontrole && c.autocontrole.anomalies) || []) noter(`/lmnp › ${an} › calculs`, `écart : ${JSON.stringify(a).slice(0, 600)}`);
    for (const x of (c.coherence || []).filter((x) => !x.ok)) noter(`/lmnp › ${an} › cohérence`, `${x.bien} — ${x.libelle} : base ${x.attendu / 100} € · registre ${x.registre / 100} € · écart ${x.ecart / 100} € (${x.lignes} lignes)`);
    journal(`CHIFFRES ${an} : ${JSON.stringify({ total: c.total, fiscal: c.fiscal, coherence: c.coherence, second_moteur: c.autocontrole && c.autocontrole.second_moteur }).slice(0, 4000)}`);
  } catch (e) { noter(`/lmnp › ${an} › calculs`, 'lecture impossible : ' + e.message); }
}

const navigateur = await chromium.launch();
const TAILLES = { telephone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, pc: { viewport: { width: 1440, height: 900 } }, sombre: { viewport: { width: 390, height: 844 }, colorScheme: 'dark' } };
const PAGES = (process.env.PAGES || '/lmnp').split(',');
for (const [taille, opts] of Object.entries(TAILLES)) {
  const c = await navigateur.newContext({ ...opts, locale: 'fr-FR', timezoneId: 'Europe/Paris', serviceWorkers: 'block' });
  // 04/12 : session lecture seule (secret ROBOT_LECTURE, jamais affiché) pour ouvrir tous les écrans ; le serveur refuse toute écriture
  if (process.env.ROBOT_LECTURE) await c.addCookies([{ name: 'qg_lecture', value: crypto.createHmac('sha256', process.env.ROBOT_LECTURE).update('mon-qg-lecture-v1').digest('hex'), url: BASE }]);
  await c.route('**/*', async (route) => {
    const req = route.request();
    if (!req.url().startsWith(BASE)) return route.continue();
    if (req.method() !== 'GET' && req.method() !== 'HEAD') { journal('bloqué (lecture seule) : ' + req.method() + ' ' + req.url().replace(BASE, '')); return route.abort(); }
    if (!req.url().includes('/api/')) return route.continue();
    // le tri des mails écrit (il range, crée des tâches) : jamais lancé par le robot
    if (/\/api\/tri\b/.test(req.url())) return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    // jeton GitHub seulement pour /api/lmnp, la seule lecture déjà ouverte au robot de Franck (point LMNP) ; rien d'autre
    if (!/\/api\/lmnp(\?|$)/.test(req.url())) return route.continue();
    const j = await jwt(); if (!j) return route.continue();
    return route.continue({ headers: { ...req.headers(), authorization: 'Bearer ' + j } });
  });
  for (const chemin of PAGES) {
    if (taille === 'sombre' && !['/', '/lmnp', '/comptes'].includes(chemin)) continue;
    try { await parcourir(c, chemin, taille); } catch (e) { noter(`${chemin} (${taille})`, 'page impossible à parcourir : ' + e.message.slice(0, 200)); }
  }
  await c.close();
}
await navigateur.close();
fs.writeFileSync(`${DOSSIER}/defauts.json`, JSON.stringify(defauts, null, 1));
journal(`\nBILAN : ${defauts.length} défaut(s)`);
for (const d of defauts) journal(`- ${d.ecran} : ${d.quoi}`);
console.log(`Robot d'écran : ${defauts.length} défaut(s) ; détail dans l'artefact chiffré « captures-ecran ».`); // seule ligne publique (D104)
