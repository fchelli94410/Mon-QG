// Écran « Papiers à valider » (action 14, lot scans-2b) : règles pures, puis l'écran dans un vrai navigateur, sur trois tailles.
// Tous les papiers, montants et libellés sont inventés. Sans Chromium, les tests d'écran sont sautés (la recette l'installe).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import '../public/papiers-regles.js';
import '../public/compta-mal-lus.js';

const require = createRequire(import.meta.url), R = /** @type {any} */ (globalThis).PapiersRegles, MalLus = { texte: /** @type {any} */ (globalThis).ComptaVues.malLusTexte };
let chromium = /** @type {any} */ (null);
try { chromium = require('playwright').chromium; } catch { /* pas de navigateur ici */ }

const c = (/** @type {any} */ valeur, /** @type {any} */ cadre = null, intitule = '') => ({ valeur, cadre, intitule });
const papier = (/** @type {any} */ x = {}) => ({ cle: 'k1', vendeur: 'Magasin Essai', nom: 'ticket.pdf', type: 'ticket', avoir: false, note: { montant: 4890, date: '2025-06-12' }, nommees: [0], page: 1, deg: 0, ratio: 0.5, pages: 1, questions: [{ champ: 'montant', choix: [c(4890)] }], reponse: null, ...x });
const BANQUE = [['2025-06-14', -4890, 'CARTE MAGASIN ESSAI'], ['2025-06-13', -4890, 'AUTRE BOUTIQUE'], ['2025-07-01', 4890, 'REMBOURSEMENT'], ['2025-12-30', -8500, 'TRES LOIN']];

test('écriture des montants et des dates', () => {
  assert.deepEqual([R.eur(4890), R.eur(5), R.eur(123456)], ['48,90\u00a0€', '0,05\u00a0€', '1\u202f234,56\u00a0€']); // inventé
  assert.deepEqual([R.dateFr('2025-06-01'), R.dateFr('2025-12-30')], ['1er juin 2025', '30 décembre 2025']);
});

test('question suivante : total puis date ; rien après « je ne sais pas » ou une réponse complète', () => {
  const p = papier({ questions: [{ champ: 'montant', choix: [] }, { champ: 'date', choix: [] }] });
  assert.equal(R.question(p).champ, 'montant');
  assert.equal(R.question({ ...p, reponse: { montant: 1 } }).champ, 'date');
  assert.equal(R.question({ ...p, reponse: { montant: 1, inconnu: true } }), null);
  assert.equal(R.question({ ...p, reponse: { complete: true } }), null);
});

test('banque : la ligne qui nomme le vendeur d’abord, dans la fenêtre du papier ; remboursement pour un avoir ; rien = alerte', () => {
  const p = papier();
  assert.deepEqual(R.noteMontant(p, BANQUE, 4890), { ton: 'oui', gras: '', texte: 'À la banque : 48,90\u00a0€ le 14 juin 2025, «\u00a0CARTE MAGASIN ESSAI\u00a0».' });
  assert.equal(R.noteMontant(papier({ nommees: [] }), BANQUE, 4890).ton, 'info', 'vendeur pas nommé : jamais la coche verte');
  assert.match(R.noteMontant(papier({ nommees: [] }), BANQUE, 4890).texte, /13 juin/, 'la plus proche du papier');
  assert.match(R.noteMontant(papier({ avoir: true, nommees: [] }), BANQUE, 4890).texte, /REMBOURSEMENT/);
  assert.deepEqual(R.noteMontant(p, BANQUE, 8500), { ton: 'alerte', gras: 'Pas de paiement de 85,00\u00a0€ à la banque.', texte: 'Relis bien le papier.' }, 'hors de la fenêtre');
  assert.equal(R.noteMontant(papier({ questions: [{ champ: 'montant', choix: [] }, { champ: 'date', choix: [] }] }), BANQUE, 8500).ton, 'info', 'date encore inconnue : toutes les lignes');
});

test('valeur tapée contraire au papier : toutes les valeurs lues sont citées ; date après le paiement : dite', () => {
  const q = { champ: 'montant', choix: [c(9000), c(12000)] }, p = papier({ questions: [q] });
  assert.deepEqual(R.note(p, BANQUE, q, 8500, true), { ton: 'alerte', gras: 'Lu sur le papier : 90,00\u00a0€ ou 120,00\u00a0€.', texte: 'Pas de paiement de 85,00\u00a0€ à la banque.' });
  assert.equal(R.note(p, BANQUE, q, 4890, true).ton, 'alerte', 'même payée, une valeur que personne n’a lue reste signalée');
  const d = { champ: 'date', choix: [c('2025-06-12')] }, pd = papier({ questions: [d] });
  assert.deepEqual(R.note(pd, BANQUE, d, '2025-06-12', false), { ton: 'info', gras: '', texte: 'La banque ne dit pas la date d’achat : regarde le papier.' });
  assert.deepEqual(R.note(pd, BANQUE, d, '2025-07-05', true), { ton: 'alerte', gras: 'Lu sur le papier : le 12 juin 2025.', texte: 'La banque a payé avant, le 14 juin 2025.' });
  assert.equal(R.payeAvant(papier({ nommees: [] }), BANQUE, '2025-07-05'), null, 'seulement une ligne qui nomme le vendeur');
});

test('saisie : montant et date incomplets ou impossibles = rien à valider ; chiffres en trop sans effet', () => {
  assert.deepEqual(['85', '85,00', '85,5', '', '0', '0,00', '85,'].map(R.lireMontant), [8500, 8500, null, null, null, null, null]);
  assert.equal(['8', '5', ',', '0', '0', '9', ','].reduce(R.taperMontant, ''), '85,00');
  assert.deepEqual([R.taperMontant('', ','), R.taperMontant('0', '5'), R.taperMontant('85', 'effacer')], ['0,', '0', '8']);
  let e = { x: { j: '', m: '', a: '' }, sur: 'j' };
  for (const t of '05072025') e = R.taperDate(e.x, e.sur, t);
  assert.deepEqual(R.lireDate(e.x, '2025-12-20'), { valeur: '2025-07-05' });
  for (let i = 0; i < 5; i++) e = R.taperDate(e.x, e.sur, 'effacer');
  assert.deepEqual(e, { x: { j: '05', m: '0', a: '' }, sur: 'm' }, 'effacer remonte à la case d’avant');
  assert.deepEqual(R.lireDate({ j: '31', m: '02', a: '2025' }, '2025-12-20'), { erreur: 'Cette date n’existe pas.' });
  assert.deepEqual(R.lireDate({ j: '21', m: '12', a: '2025' }, '2025-12-20'), { erreur: 'Cette date n’est pas encore passée.' });
  assert.deepEqual(R.lireDate({ j: '05', m: '07', a: '25' }, '2025-12-20'), {});
});

test('photo : la ligne encadrée est toujours entière dans la partie visible', () => {
  for (const [l, h] of [[350, 318], [350, 106], [700, 850]]) for (const im of [{ l: 1400, h: 1980 }, { l: 800, h: 3000 }, { l: 1400, h: 500 }]) for (const k of [[0.05, 0.02, 0.95, 0.05], [0.6, 0.93, 0.9, 0.98], [0.1, 0.4, 0.4, 0.43]]) for (const [droite, bas] of [[0, 0], h < 300 ? [68, 0] : [0, 68]]) {
    const g = R.cadrage({ l, h }, im, k, droite, bas), x0 = g.x + k[0] * im.l * g.k, x1 = g.x + k[2] * im.l * g.k, y0 = g.y + k[1] * im.h * g.k, y1 = g.y + k[3] * im.h * g.k;
    assert.ok(x0 >= -0.5 && x1 <= l - droite + 0.5 && y0 >= -0.5 && y1 <= h - bas + 0.5, JSON.stringify({ l, h, im, k, droite, bas, g }));
  }
});

test('onglet Papiers : ligne des papiers mal lus, rien quand il n’y a rien', () => {
  assert.equal(MalLus.texte({ attente: 0, sans_reponse: 0, valides: 0 }), null);
  assert.equal(MalLus.texte({ attente: 9, sans_reponse: 1, valides: 0 }).titre, 'Valider 9 papiers mal lus');
  assert.equal(MalLus.texte({ attente: 1, sans_reponse: 0, valides: 0 }).titre, 'Valider 1 papier mal lu');
  assert.equal(MalLus.texte({ attente: 0, sans_reponse: 1, valides: 3 }).faire, true);
  assert.equal(MalLus.texte({ attente: 0, sans_reponse: 0, valides: 3 }).faire, false);
});

// ——— l'écran, dans Chromium
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' });
/** faux ticket droit, 700 × 1400, dessiné ligne à ligne ; rend l'image et la place de chaque ligne */
async function ticket(/** @type {string[]} */ lignes) {
  const { createCanvas } = await import('@napi-rs/canvas'), v = createCanvas(700, 1400), x = v.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 700, 1400); x.fillStyle = '#222'; x.font = '34px sans-serif';
  const cadres = lignes.map((t, i) => { const y = 120 + i * 110; x.fillText(t, 60, y); return [0.07, (y - 36) / 1400, 0.72, (y + 14) / 1400]; });
  return { image: v.toBuffer('image/png'), cadres };
}
/** ce que le vrai serveur garde après un envoi (mêmes règles que repondrePapier, testé dans compta-a-valider.test.js) */
function gardee(/** @type {any} */ p, /** @type {any} */ x) {
  const { complete: _, inconnu: __, ...r } = p.reponse || {};
  if (x.annuler) delete r[x.champ]; else if (x.valeur !== undefined) r[x.champ] = x.valeur;
  if (!x.inconnu && !Object.keys(r).length) return null;
  return { ...r, ...(x.inconnu ? { inconnu: true } : {}), complete: !x.inconnu && p.questions.every((/** @type {any} */ q) => r[q.champ] !== undefined) };
}
async function scene() {
  const t = await ticket(['MAGASIN ESSAI', 'le 12/06/2025', 'article 1', 'article 2', 'TOTAL 48,90', 'NET A PAYER 120,00', 'ACOMPTE 90,00', 'merci']); // inventé
  const k = t.cadres, papiers = [
    papier({ questions: [{ champ: 'montant', choix: [c(4890, k[4], 'TOTAL')] }] }),
    papier({ cle: 'k2', vendeur: 'Garage Essai', nommees: [], questions: [{ champ: 'montant', choix: [c(9000, k[6], 'ACOMPTE'), c(12000, k[5], 'NET A PAYER')] }] }),
    papier({ cle: 'k3', questions: [{ champ: 'date', choix: [c('2025-06-12', k[1])] }] }),
    papier({ cle: 'k4', vendeur: null, page: null, pages: 2, ratio: null, note: { montant: null, date: null }, questions: [{ champ: 'montant', choix: [] }, { champ: 'date', choix: [] }] }),
  ];
  const posts = /** @type {any[]} */ ([]), etat = { panne: 0, refus: 0, lent: 0, sansImage: false };
  const s = http.createServer(async (req, res) => {
    const u = new URL(String(req.url), 'http://x'), json = (/** @type {number} */ n, /** @type {any} */ j) => { res.writeHead(n, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
    try {
      if (u.pathname === '/api/home' && u.searchParams.get('op') === 'papier-image') { if (etat.sansImage) return json(503, { message: 'OneDrive ne répond pas, réessaie.' }); res.writeHead(200, { 'Content-Type': 'image/png', 'X-Pages': u.searchParams.get('cle') === 'k4' ? '2' : '1' }); return res.end(t.image); }
      if (u.pathname === '/api/home' && req.method === 'POST') {
        let b = ''; for await (const x of req) b += x;
        if (etat.panne) { etat.panne--; return json(500, { message: 'serveur en panne' }); }
        if (etat.refus) { etat.refus--; return json(400, { ok: false, erreur: 'papier inconnu' }); }
        if (etat.lent) await new Promise((ok) => setTimeout(ok, etat.lent));
        const x = JSON.parse(b), p = papiers.find((y) => y.cle === x.cle); posts.push(x); if (p) p.reponse = gardee(p, x); return json(200, { ok: true });
      }
      if (u.pathname === '/api/home') return json(200, { an: 2025, papiers, banque: BANQUE });
      const f = u.pathname === '/papiers-a-valider' ? '/papiers-a-valider.html' : u.pathname, data = await readFile(new URL('../public' + f, import.meta.url));
      res.writeHead(200, { 'Content-Type': TYPES[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' }); return res.end(data);
    } catch (e) { res.writeHead(404); return res.end(String(e)); }
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(null)));
  return { s, posts, etat, papiers, cadres: k, url: `http://127.0.0.1:${/** @type {any} */ (s.address()).port}/papiers-a-valider?e=lmnp&an=2025` };
}
/** rien ne sort de l'écran ni ne se recouvre ; le cadre bleu est visible en entier et hors du bouton de la loupe */
const verifierEcran = (/** @type {any} */ p, /** @type {string} */ nom) => p.evaluate((/** @type {string} */ n) => {
  const pbs = [], r = (/** @type {Element} */ e) => e.getBoundingClientRect(), vus = [...document.querySelectorAll('.photo,.q,.bas,.pave')].filter((e) => r(e).height > 0);
  if (document.documentElement.scrollWidth > innerWidth) pbs.push('déborde en largeur');
  for (const e of vus) if (r(e).bottom > innerHeight + 1 || r(e).top < -1) pbs.push(`${e.className} hors de l'écran (${Math.round(r(e).bottom)} / ${innerHeight})`);
  const ph0 = document.querySelector('.photo'); if (ph0 && innerWidth >= 1000 && (r(ph0).width < 600 || r(ph0).height < 700)) pbs.push('photo trop petite sur ordinateur');
  const col = vus.filter((e) => innerWidth < 1000 || !e.classList.contains('photo'));
  for (let i = 1; i < col.length; i++) if (r(col[i]).top < r(col[i - 1]).bottom - 1) pbs.push(`${col[i].className} recouvre ${col[i - 1].className}`);
  const q = document.querySelector('.q'); if (q && q.scrollHeight > q.clientHeight + 1) pbs.push(`question coupée (${q.scrollHeight} / ${q.clientHeight})`);
  for (const b of document.querySelectorAll('button')) if (r(b).height && r(b).height < 44) pbs.push(`bouton trop petit : ${b.textContent}`);
  for (const b of document.querySelectorAll('.b')) if (b.scrollWidth > b.clientWidth + 1) pbs.push(`texte coupé : ${b.textContent}`);
  const c = document.querySelector('.cadre'), ph = document.querySelector('.photo'), l = document.querySelector('.loupe');
  if (c && ph && l) { const a = r(c), b = r(ph), d = r(l); if (a.left < b.left - 3 || a.right > b.right + 3 || a.top < b.top - 3 || a.bottom > b.bottom + 3) pbs.push('cadre hors de la photo'); if (a.right > d.left && a.bottom > d.top && a.left < d.right && a.top < d.bottom) pbs.push('loupe sur le cadre'); }
  return pbs.map((x) => `${n} : ${x}`);
}, nom);

const parcours = async (/** @type {number} */ l, /** @type {number} */ h) => {
  const { s, posts, etat, url } = await scene(), nav = await chromium.launch(), erreurs = /** @type {string[]} */ ([]), pbs = /** @type {string[]} */ ([]);
  try {
    const p = await (await nav.newContext({ viewport: { width: l, height: h }, deviceScaleFactor: process.env.CAPTURES ? 2 : 1, hasTouch: l < 1000, isMobile: l < 1000 })).newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', (/** @type {Error} */ e) => erreurs.push(e.message));
    let n = 0;
    const voir = async (/** @type {string} */ nom) => { await p.waitForFunction(() => !document.querySelector('.photo') || !(/** @type {any} */ (document.querySelector('.feuille')).hidden)); pbs.push(...await verifierEcran(p, nom)); if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/${l}x${h}-${++n}-${nom}.png` }); };
    const clic = async (/** @type {string} */ sel) => { await p.waitForTimeout(650); await p.click(sel); }, taper = async (/** @type {string} */ t) => { if (l < 1000) await p.waitForTimeout(650); for (const x of t) { if (l < 1000) await p.click(`[data-t="${x}"]`); else await p.keyboard.press(x); } };
    const lire = () => p.innerText('#app');
    await p.goto(url); await p.waitForSelector('.v');
    assert.match(await lire(), /Le total est bien\s+48,90\s€ \?[\s\S]*À la banque/);
    await voir('oui');
    assert.equal(await p.locator('.cadre').count(), 1);
    await p.click('[data-a="grand"]', { timeout: 5000 }).catch(() => {}); // verrou : peut être ignoré
    await p.waitForTimeout(650);
    if (!await p.locator('.plein').count()) await p.click('[data-a="grand"]');
    await p.waitForSelector('.plein .cadre'); await voir('grand');
    await p.click('.plein [aria-label="Agrandir"]'); await p.keyboard.press('Escape');
    assert.equal(await p.locator('.plein').count(), 0);
    // un double appui ne valide qu'un papier
    await p.waitForTimeout(650); await p.dblclick('.b.oui');
    await p.waitForSelector('.o'); assert.match(await lire(), /Quel est le bon total/);
    await voir('choix');
    assert.equal(await p.locator('.cadre').count(), 2, 'les deux lectures sont encadrées, aucune n’est choisie');
    assert.equal(await p.locator('[data-a="valider"]').isDisabled(), true, 'deux lectures : rien de choisi');
    assert.equal(await p.locator('[aria-pressed="true"]').count(), 0);
    await clic('.o >> nth=1'); await voir('choisi');
    assert.match(await lire(), /Valider 120,00\s€/);
    assert.equal(await p.locator('.b.oui').count(), 0, 'pas de paiement : bouton blanc');
    await clic('[data-a="ecrire"]'); await voir('ecrire-vide');
    await taper('85'); await voir('ecrire-montant');
    assert.match(await lire(), /Lu sur le papier : 90,00\s€ ou 120,00\s€\./);
    if (l > 1000) { await p.waitForTimeout(650); await p.keyboard.press('Enter'); assert.match(await lire(), /Écris le total/, 'Entrée ne valide jamais une valeur contredite'); }
    await clic('.rv'); await clic('.o >> nth=1'); await clic('[data-a="valider"]');
    await p.waitForSelector('.v'); await voir('date');
    // annuler revient au papier d'avant et retire la réponse
    await clic('[data-a="annuler"]'); await p.waitForSelector('.o'); await clic('[data-a="inconnu"]'); await p.waitForSelector('.v');
    await clic('[data-a="corriger"]'); await clic('[data-a="ecrire"]'); await taper('05072025'); await voir('ecrire-date');
    assert.match(await lire(), /La banque a payé avant, le 14 juin 2025/);
    etat.panne = 1;
    await clic('[data-a="valider"]');
    await p.waitForSelector('.erreur'); assert.match(await p.innerText('.erreur'), /Pas enregistré[\s\S]*serveur en panne/);
    await p.waitForTimeout(700); await p.dblclick('.erreur button'); // le second appui tombe sur le pavé ou « Je ne sais pas » : sans effet (relecture 2b-3)
    await p.waitForSelector('.saisie'); await voir('page-inconnue');
    assert.equal(await p.locator('.cadre').count(), 0);
    await clic('[aria-label="Page d’après"]'); await p.waitForFunction(() => /Page 2 \/ 2/.test(document.body.innerText));
    await taper('12,50'); await clic('[data-a="valider"]'); await p.waitForSelector('.jma'); await taper('01062025'); await clic('[data-a="valider"]');
    await p.waitForSelector('.fin'); await voir('fin');
    assert.match(await lire(), /3 papiers validés\. 1 sans réponse : il n’entre dans aucun total\./);
    await clic('[data-a="liste"]'); await voir('liste'); assert.equal(await p.locator('.liste .o').count(), 3);
    await clic('[data-a="retour"]'); await clic('[data-a="sans"]'); await p.waitForSelector('.o');
    await p.waitForTimeout(300);
    assert.deepEqual(posts, [{ cle: 'k1', champ: 'montant', valeur: 4890 }, { cle: 'k2', champ: 'montant', valeur: 12000 }, { cle: 'k2', champ: 'montant', annuler: true }, { cle: 'k2', inconnu: true },
      { cle: 'k3', champ: 'date', valeur: '2025-07-05' }, { cle: 'k4', champ: 'montant', valeur: 1250 }, { cle: 'k4', champ: 'date', valeur: '2025-06-01' }, { terminer: true }].map((x) => ({ an: 2025, ...x })));
  } finally { await nav.close(); s.close(); }
  assert.deepEqual([erreurs, pbs], [[], []]);
};
test('écran : parcours complet sur téléphone, petit téléphone et ordinateur ; rien ne se recouvre, chaque réponse envoyée', { concurrency: 3, skip: !chromium && 'Chromium absent', timeout: 120000 }, async (t) => {
  await Promise.all([[390, 844], [390, 667], [1440, 900]].map(([l, h]) => t.test(`${l} × ${h}`, () => parcours(l, h))));
});

test('papier rouvert (relecture 2b) : réponse gardée montrée et déjà choisie ; seule la question sans réponse est redemandée', () => {
  const q = [{ champ: 'montant', choix: [c(4890, [0, 0, 1, 1])] }, { champ: 'date', choix: [] }];
  const p = R.rouvrir(papier({ questions: q, reponse: { montant: 8500, date: '2025-06-12', complete: true } }));
  assert.equal(R.question(p).champ, 'montant');
  assert.deepEqual(p.questions[0].choix.map((/** @type {any} */ x) => [x.valeur, x.intitule]), [[8500, 'ta réponse'], [4890, '']]);
  assert.match(R.note(p, BANQUE, p.questions[0], 8500, true).gras, /^Lu sur le papier : 48,90/, 'la réponse gardée n’est pas une valeur lue');
  assert.equal(R.connue(p, 'date'), '2025-06-12');
  const s = R.rouvrir(papier({ questions: q, reponse: { montant: 8500, inconnu: true } }));
  assert.deepEqual([R.question(s).champ, s.reponse], ['date', { montant: 8500 }]);
});

test('écran : papier pas affiché, Entrée sans paiement, page quittée, réponse refusée', { skip: !chromium && 'Chromium absent', timeout: 90000 }, async () => {
  const x = await scene(), { posts, etat, papiers } = x, nav = await chromium.launch(), k = x.cadres;
  papiers.splice(0, 4, papier({ nommees: [], questions: [{ champ: 'montant', choix: [c(12000, k[5], 'NET A PAYER')] }] }), papier({ cle: 'k2', questions: [{ champ: 'montant', choix: [] }] }),
    papier({ cle: 'k5', questions: [{ champ: 'montant', choix: [c(4890, k[4], 'TOTAL')] }] }));
  try {
    const p = await (await nav.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); p.setDefaultTimeout(8000);
    const clic = async (/** @type {string} */ sel) => { await p.waitForTimeout(650); await p.click(sel); }, lire = () => p.innerText('#app'), recus = () => posts.splice(0).map(({ an: _, ...r }) => r);
    etat.sansImage = true;
    await p.goto(x.url); await p.waitForSelector('.etat .b');
    assert.equal(await p.locator('[data-a="valider"]').isDisabled(), true, 'papier pas affiché : rien à valider');
    await p.waitForTimeout(650); await p.keyboard.press('Enter');
    etat.sansImage = false; await p.click('.etat .b'); await p.waitForSelector('.cadre');
    await p.waitForTimeout(650); await p.keyboard.press('Enter');
    assert.match(await lire(), /Le total est bien[\s\S]*Pas de paiement/, 'Entrée ne valide jamais une valeur sans paiement');
    assert.deepEqual(recus(), []);
    await clic('.b.oui'); await p.waitForSelector('.saisie');
    assert.equal(await p.locator('[data-a="annuler"]').count(), 1, 'annulable même si la question suivante est une saisie');
    await p.keyboard.press('4'); assert.equal(await p.locator('[data-a="annuler"]').count(), 0); await p.keyboard.press('Backspace');
    // annuler puis partir aussitôt par le menu, serveur lent : tout est enregistré avant de partir
    etat.lent = 400; await clic('[data-a="annuler"]'); await p.click('.menu a >> nth=2'); await p.waitForURL('**/compta?**'); etat.lent = 0;
    assert.deepEqual(recus(), [{ cle: 'k1', champ: 'montant', valeur: 12000 }, { cle: 'k1', champ: 'montant', annuler: true }, { terminer: true }]);
    papiers.splice(0, 3, papier({ cle: 'k5' })); await p.goto(x.url); await p.waitForSelector('.v');
    // réponse refusée pour de bon : la page se recharge au lieu de réessayer sans fin
    etat.refus = 1; await clic('[data-a="inconnu"]'); await p.waitForSelector('.erreur'); assert.match(await p.innerText('.erreur'), /a changé entre-temps/);
    await Promise.all([p.waitForNavigation(), p.click('.erreur button')]);
    await p.waitForSelector('.v');
  } finally { await nav.close(); x.s.close(); }
});

test('écran : papier validé rouvert, « je ne sais pas », repris, annulé : la réponse gardée n’est jamais remplacée par la première lecture (relecture 2b)', { skip: !chromium && 'Chromium absent', timeout: 90000 }, async () => {
  const x = await scene(), { posts, papiers } = x, nav = await chromium.launch(), k = x.cadres;
  papiers.splice(0, 4, papier({ cle: 'k5', questions: [{ champ: 'montant', choix: [c(4890, k[4], 'TOTAL')] }], reponse: { montant: 8500, complete: true } }),
    papier({ cle: 'k6', questions: [{ champ: 'date', choix: [c('2025-06-12', k[1])] }], reponse: { date: '2025-06-13', complete: true } })); // inventé
  try {
    const p = await (await nav.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true })).newPage(); p.setDefaultTimeout(8000);
    const clic = async (/** @type {string} */ sel) => { await p.waitForTimeout(650); await p.click(sel); }, recus = () => posts.splice(0).map(({ an: _, ...r }) => r), etat = (/** @type {string} */ cle) => papiers.find((y) => y.cle === cle).reponse;
    const pret = () => p.waitForFunction(() => { const b = /** @type {any} */ (document.querySelector('[data-a="valider"]')); return b && !b.disabled; });
    const choisie = () => p.innerText('[aria-pressed="true"]');
    await p.goto(x.url); await p.waitForSelector('.fin'); assert.match(await p.innerText('#app'), /2 papiers validés\./);
    await clic('[data-a="liste"]'); await clic('.liste .o >> nth=0'); await pret();
    assert.match(await choisie(), /85,00\s€\s*Ta réponse/);
    await p.waitForTimeout(650); await p.keyboard.press('Enter'); assert.deepEqual(recus(), []);
    // « je ne sais pas », puis repris : la correction est toujours montrée et choisie
    await clic('[data-a="inconnu"]'); await p.waitForSelector('.fin'); await clic('[data-a="sans"]'); await pret();
    assert.match(await choisie(), /85,00\s€\s*Ta réponse/);
    await p.evaluate(() => { /** @type {any} */ (document.getElementById('app')).scrollTop = 300; });
    await clic('.o >> nth=1'); await clic('[data-a="valider"]'); await p.waitForSelector('.fin');
    assert.equal(await p.evaluate(() => /** @type {any} */ (document.getElementById('app')).scrollTop), 0, 'téléphone couché : l’écran suivant commence en haut');
    await clic('[data-a="annuler"]'); await pret(); await p.waitForTimeout(300);
    assert.match(await choisie(), /85,00/);
    assert.deepEqual(etat('k5'), { montant: 8500, inconnu: true, complete: false }, 'annuler rend exactement ce qui était gardé');
    await clic('[data-a="valider"]'); await p.waitForSelector('.fin'); await p.waitForTimeout(300);
    assert.deepEqual(etat('k5'), { montant: 8500, complete: true });
    // date rouverte, différente de la lecture : la lecture est citée, bouton blanc, jamais « deux lectures »
    await clic('[data-a="liste"]'); await clic('.liste .o >> nth=1'); await pret();
    const t = await p.innerText('#app');
    assert.match(t, /Lu sur le papier : le 12 juin 2025/); assert.doesNotMatch(t, /lectures différentes/); assert.equal(await p.locator('.b.oui').count(), 0);
  } finally { await nav.close(); x.s.close(); }
});

test('écran : papier à deux questions repris après « je ne sais pas » : hors des totaux tant que tout n’est pas revu ; liste lisible si une question s’est ajoutée (relecture 2c)', { skip: !chromium && 'Chromium absent', timeout: 90000 }, async () => {
  const x = await scene(), { papiers } = x, nav = await chromium.launch(), k = x.cadres;
  const deux = [{ champ: 'montant', choix: [c(4890, k[4], 'TOTAL')] }, { champ: 'date', choix: [c('2025-06-12', k[1])] }];
  papiers.splice(0, 4, papier({ cle: 'k7', questions: deux, reponse: { montant: 8500, date: '2025-06-13', inconnu: true, complete: false } }), papier({ cle: 'k8', questions: deux, reponse: { montant: 4890, complete: true } })); // inventé
  try {
    const p = await (await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage(); p.setDefaultTimeout(8000);
    const clic = async (/** @type {string} */ sel) => { await p.waitForTimeout(650); await p.click(sel); await p.waitForTimeout(150); }, etat = () => papiers.find((y) => y.cle === 'k7').reponse;
    const pret = () => p.waitForFunction(() => { const b = /** @type {any} */ (document.querySelector('[data-a="valider"]')); return b && !b.disabled; });
    await p.goto(x.url); await p.waitForSelector('.fin'); await clic('[data-a="liste"]');
    assert.match(await p.innerText('.liste'), /48,90/); assert.doesNotMatch(await p.innerText('.liste'), /NaN|undefined/);
    await clic('[data-a="retour"]'); await clic('[data-a="sans"]'); await pret(); await clic('[data-a="valider"]');
    assert.match(await p.innerText('#app'), /bonne date/);
    assert.deepEqual(etat(), { montant: 8500, date: '2025-06-13', inconnu: true, complete: false }, 'la date en doute n’est pas revenue dans les totaux');
    await clic('[data-a="inconnu"]'); await clic('[data-a="annuler"]');
    assert.equal(etat().inconnu, true);
    await pret(); await clic('.o >> nth=1'); await clic('[data-a="valider"]'); await p.waitForSelector('.fin'); await p.waitForTimeout(200);
    assert.deepEqual(etat(), { montant: 8500, date: '2025-06-12', complete: true });
  } finally { await nav.close(); x.s.close(); }
});
