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
  for (const [l, h] of [[390, 318], [390, 106], [700, 850]]) for (const im of [{ l: 1400, h: 1980 }, { l: 800, h: 3000 }, { l: 1400, h: 500 }]) for (const k of [[0.05, 0.02, 0.95, 0.05], [0.6, 0.93, 0.9, 0.98], [0.1, 0.4, 0.4, 0.43]]) {
    const g = R.cadrage({ l, h }, im, k), x0 = g.x + k[0] * im.l * g.k, x1 = g.x + k[2] * im.l * g.k, y0 = g.y + k[1] * im.h * g.k, y1 = g.y + k[3] * im.h * g.k;
    assert.ok(x0 >= -0.5 && x1 <= l + 0.5 && y0 >= -0.5 && y1 <= h + 0.5, JSON.stringify({ l, h, im, k, g }));
  }
});

test('photo : aucun bord coupé quand le texte peut tenir  ; barre seulement si du texte dépasse (22/12/2026)', () => {
  const vu = (/** @type {any} */ g, /** @type {number} */ l, /** @type {any} */ im, /** @type {number[]} */ e) => g.x + e[0] * im.l * g.k >= -0.5 && g.x + e[1] * im.l * g.k <= l + 0.5;
  // papier 1 : facture presque pleine page, ligne encadrée large
  for (const l of [375, 458, 657]) { const im = { l: 1400, h: 1980 }, e = [0.02, 0.985], g = R.cadrage({ l, h: 640 }, im, [0.08, 0.6, 0.92, 0.63], e); assert.ok(g.tout && vu(g, l, im, e), JSON.stringify([l, g])); }
  assert.equal(R.cadrage({ l: 375, h: 300 }, { l: 1400, h: 1980 }, [0.1, 0.5, 0.3, 0.52], [0.02, 0.98]).tout, false, 'petite ligne agrandie : le reste se fait défiler');
});

test('légende : quel ticket, quel vendeur, quel numéro ; date d’une autre année et fin de la banque lue : dites', () => {
  assert.deepEqual(R.legende(papier({ tickets: 2, numero: '12-345 (1 chiffre masqué)' })), ['n°\u00a012-345', 'Magasin Essai', 'un des deux tickets de la page']);
  assert.deepEqual(R.legende(papier()), ['date à vérifier\u00a0: 12 juin 2025', 'Magasin Essai']);
  assert.deepEqual(R.legende(papier({ tickets: 2, vendeur: null, note: {} })), ['ticket.pdf', 'un des deux tickets de la page']);
  assert.deepEqual(R.legende(papier({ tickets: 1, place: 'en haut à gauche' })), ['date à vérifier\u00a0: 12 juin 2025', 'Magasin Essai', 'le ticket en haut à gauche de la page']);
  const q = { champ: 'date', choix: [c('2020-06-12')] };
  assert.equal(R.note(papier({ an: 2025, questions: [q] }), BANQUE, q, '2020-06-12', false).gras, 'Cette date n’est pas de 2025.');
  assert.equal(R.note(papier({ an: 2025, questions: [q] }), BANQUE, q, '2025-06-12', false).ton, 'info');
  assert.equal(R.noteMontant(papier({ note: { montant: null, date: '2025-12-23' } }), BANQUE, 700).gras, 'Pas de paiement de 7,00\u00a0€ à la banque jusqu’au 30 décembre 2025.'); // inventé
  assert.match(R.noteMontant(papier(), [], 700).gras, /Banque pas encore lue/);
});

test('photo sans ligne encadrée : le texte prend toute la largeur, les marges blanches non ; fond gris ou page vide = toute la page', () => {
  const l = 100, h = 50, page = (/** @type {number} */ fond, /** @type {number[]} */ noir) => { const d = new Uint8ClampedArray(4 * l * h).fill(fond); for (let y = 10; y < 20; y++) for (let x = noir[0]; x < noir[1]; x++) d.fill(20, 4 * (y * l + x), 4 * (y * l + x) + 3); return d; };
  const e = R.bords(page(255, [12, 88]), l, h);
  assert.deepEqual(e.map((/** @type {number} */ x) => Math.round(x * 100)), [10, 90]);
  assert.deepEqual([R.bords(page(255, [0, 0]), l, h), R.bords(page(200, [12, 88]), l, h)], [[0, 1], [0, 1]]);
  const g = R.cadrage({ l: 400, h: 300 }, { l: 1000, h: 1400 }, null, e);
  assert.ok(Math.abs(g.k - 0.5) < 0.001 && Math.abs(g.x + 50) < 0.5 && g.y === 0, JSON.stringify(g));
  assert.equal(R.cadrage({ l: 400, h: 300 }, { l: 1000, h: 1400 }, null, [0.45, 0.5]).k, 0.6000000000000001, 'jamais plus de 1,5 fois');
  assert.deepEqual(R.cadrage({ l: 400, h: 300 }, { l: 1000, h: 1400 }, null, [0.05, 0.98]), { k: 0.4, x: -0, y: 0, tout: true }, 'marges étroites : page entière, rien de coupé');
  const pale = page(255, [30, 88]); pale.fill(243, 4 * (30 * l + 5), 4 * (30 * l + 5) + 3);
  assert.ok(R.bords(pale, l, h)[0] <= 0.05, 'un logo très pâle n’est jamais coupé');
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
  if (x.champ === 'montant') delete r.sans_montant;
  if (x.sans_montant) { delete r.montant; return { ...r, sans_montant: true, ...(x.inconnu ? { inconnu: true } : {}), complete: !x.inconnu }; }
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
  const posts = /** @type {any[]} */ ([]), etat = { panne: 0, refus: 0, lent: 0, muet: '', listes: 0, sansImage: false, imageMuette: /** @type {(() => void)[] | null} */ (null), images: 0, image: /** @type {any} */ (null) };
  const s = http.createServer(async (req, res) => {
    const u = new URL(String(req.url), 'http://x'), json = (/** @type {number} */ n, /** @type {any} */ j) => { res.writeHead(n, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
    try {
      if (u.pathname === '/api/home' && u.searchParams.get('op') === 'papier-image') { etat.images++; if (etat.imageMuette) await new Promise((ok) => { etat.imageMuette?.push(() => ok(null)); }); if (etat.sansImage) return json(503, { message: 'OneDrive ne répond pas, réessaie.' }); res.writeHead(200, { 'Content-Type': 'image/png', 'X-Pages': u.searchParams.get('cle') === 'k4' ? '2' : '1' }); return res.end(etat.image || t.image); }
      if (u.pathname === '/api/home' && req.method === 'POST') {
        let b = ''; for await (const x of req) b += x;
        if (etat.panne) { etat.panne--; return json(500, { message: 'serveur en panne' }); }
        if (etat.refus) { etat.refus--; return json(400, { ok: false, erreur: 'papier inconnu' }); }
        if (etat.lent) await new Promise((ok) => setTimeout(ok, etat.lent));
        const x = JSON.parse(b), p = papiers.find((y) => y.cle === x.cle); posts.push(x); if (p) p.reponse = gardee(p, x); return json(200, { ok: true });
      }
      if (u.pathname === '/api/home') etat.listes++;
      if (u.pathname === '/api/home' && etat.muet) { if (etat.muet === 'coupe') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.write('{"papiers":['); } else if (etat.muet === '500') return json(500, { message: 'base saturée' }); else if (etat.muet === '401') return json(401, {}); else if (etat.muet === 'autre') return json(200, { papiers: 'x' }); return undefined; }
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
  // le papier se lit sans clic : toute la largeur du téléphone, plus de la moitié d'une fenêtre, et ses boutons ne cachent rien
  const zone = document.querySelector('.photo .defile'), cote = innerWidth >= 700;
  if (zone) {
    const z = r(zone), mini = cote ? innerHeight * 0.75 : document.querySelector('.saisir') ? 100 : document.querySelector('.choix') ? innerHeight * 0.2 : innerHeight * 0.3;
    if (z.height < mini) pbs.push(`papier trop bas (${Math.round(z.height)} / ${Math.round(mini)})`);
    if (z.width < innerWidth * (cote ? 0.45 : 0.99)) pbs.push(`papier trop étroit (${Math.round(z.width)})`);
    if (r(document.querySelector('.feuille')).width < z.width - 20) pbs.push('le papier ne prend pas la largeur');
    if (r(document.querySelector('.outils')).top < z.bottom - 1) pbs.push('boutons sur le papier');
  }
  const col = vus.filter((e) => !cote || !e.classList.contains('photo'));
  for (let i = 1; i < col.length; i++) if (r(col[i]).top < r(col[i - 1]).bottom - 1) pbs.push(`${col[i].className} recouvre ${col[i - 1].className}`);
  const q = document.querySelector('.q'); if (q && q.scrollHeight > q.clientHeight + 1) pbs.push(`question coupée (${q.scrollHeight} / ${q.clientHeight})`);
  for (const b of document.querySelectorAll('button')) if (r(b).height && r(b).height < 44) pbs.push(`bouton trop petit : ${b.textContent}`);
  for (const b of document.querySelectorAll('.b')) if (b.scrollWidth > b.clientWidth + 1) pbs.push(`texte coupé : ${b.textContent}`);
  const c = document.querySelector('.cadre'), ph = document.querySelector('.photo .defile'), l = document.querySelector('.loupe');
  if (c && ph && l) { const a = r(c), b = r(ph), d = r(l); if (a.left < b.left - 3 || a.right > b.right + 3 || a.top < b.top - 3 || a.bottom > b.bottom + 3) pbs.push('cadre hors de la photo'); if (a.right > d.left && a.bottom > d.top && a.left < d.right && a.top < d.bottom) pbs.push('loupe sur le cadre'); }
  return pbs.map((x) => `${n} : ${x}`);
}, nom);

const parcours = async (/** @type {number} */ l, /** @type {number} */ h) => {
  const { s, posts, etat, url } = await scene(), nav = await chromium.launch(), erreurs = /** @type {string[]} */ ([]), pbs = /** @type {string[]} */ ([]);
  try {
    const p = await (await nav.newContext({ viewport: { width: l, height: h }, deviceScaleFactor: process.env.CAPTURES ? 2 : 1, hasTouch: l < 700, isMobile: l < 700 })).newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', (/** @type {Error} */ e) => erreurs.push(e.message));
    let n = 0;
    const voir = async (/** @type {string} */ nom) => { await p.waitForFunction(() => !document.querySelector('.photo') || !(/** @type {any} */ (document.querySelector('.feuille')).hidden)); pbs.push(...await verifierEcran(p, nom)); if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/${l}x${h}-${++n}-${nom}.png` }); };
    const clic = async (/** @type {string} */ sel) => { await p.waitForTimeout(650); await p.click(sel); }, taper = async (/** @type {string} */ t) => { if (l < 700) await p.waitForTimeout(650); for (const x of t) { if (l < 700) await p.click(`[data-t="${x}"]`); else await p.keyboard.press(x); } };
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
    if (l >= 700) { await p.waitForTimeout(650); await p.keyboard.press('Enter'); assert.match(await lire(), /Écris le total/, 'Entrée ne valide jamais une valeur contredite'); }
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
test('écran : parcours complet sur téléphone, petit téléphone, petite fenêtre et ordinateur ; rien ne se recouvre, chaque réponse envoyée', { concurrency: 4, skip: !chromium && 'Chromium absent', timeout: 120000 }, async (t) => {
  await Promise.all([[390, 844], [390, 667], [816, 703], [1440, 900]].map(([l, h]) => t.test(`${l} × ${h}`, () => parcours(l, h))));
});

test('écran : une lettre A4 se lit sans clic, dans une petite fenêtre et sur téléphone ; le papier reste où on l’a fait défiler (22/12/2026)', { skip: !chromium && 'Chromium absent', timeout: 90000 }, async () => {
  const x = await scene(), { papiers } = x, nav = await chromium.launch(), { createCanvas } = await import('@napi-rs/canvas'), v = createCanvas(1654, 2339), d = v.getContext('2d');
  d.fillStyle = '#fff'; d.fillRect(0, 0, 1654, 2339); d.fillStyle = '#222'; d.font = '28px sans-serif'; // 10 points à 200 points par pouce, marges de 2 cm
  for (let y = 200; y < 2150; y += 44) { let t = 'Lettre inventée, ligne ordinaire'; while (d.measureText(`${t} mot`).width < 1330) t += ' mot'; d.fillText(t, 160, y); }
  x.etat.image = v.toBuffer('image/png');
  papiers.splice(0, 4, papier({ cle: 'k4', page: null, pages: 2, ratio: null, questions: [{ champ: 'montant', choix: [c(4890)] }] }));
  try {
    for (const [l, h, mini] of [[816, 703, 7.8], [1024, 700, 9], [1440, 900, 9.5], [844, 390, 7.8], [667, 375, 6], [390, 667, 7.8]]) {
      const tel = h < 500 || l === 390, p = await (await nav.newContext({ viewport: { width: l, height: h }, deviceScaleFactor: 2, isMobile: tel, hasTouch: tel })).newPage(); p.setDefaultTimeout(8000);
      await p.goto(x.url); await p.waitForFunction(() => { const f = /** @type {any} */ (document.querySelector('.feuille')); return f && !f.hidden; });
      if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/lettre-${l}x${h}.png` });
      const m = await p.evaluate(() => { const z = /** @type {any} */ (document.querySelector('.photo .defile')), a = z.getBoundingClientRect(), f = /** @type {any} */ (document.querySelector('.feuille')).getBoundingClientRect(), k = f.width / 1654; return { lettre: 28 * k, gauche: f.left + 160 * k - a.left, droite: a.left + z.clientWidth - (f.left + 1490 * k), haut: f.top - a.top, barre: getComputedStyle(z).overflowX !== 'hidden' && z.scrollWidth > z.clientWidth }; });
      assert.equal(m.barre, false, `${l} × ${h} : pas de barre de défilement horizontale`);
      assert.ok(m.lettre >= mini, `${l} × ${h} : caractères de 10 points affichés à ${m.lettre.toFixed(1)} pixels`);
      assert.ok(m.gauche >= 0 && m.droite >= 0 && m.haut >= 0, `${l} × ${h} : ligne entière visible ${JSON.stringify(m)}`);
      const pos = () => p.evaluate(() => /** @type {any} */ (document.querySelector('.photo .defile')).scrollTop);
      await p.evaluate(() => { /** @type {any} */ (document.querySelector('.photo .defile')).scrollTop = 60; });
      await p.waitForTimeout(650); await p.click('[data-a="corriger"]'); await p.waitForTimeout(650); await p.click('[data-a="ecrire"]'); await p.waitForTimeout(650); await p.keyboard.press('4'); await p.waitForTimeout(100);
      assert.equal(await pos(), 60, `${l} × ${h} : le papier ne bouge pas pendant la frappe`);
      await p.click('[aria-label="Page d’après"]'); await p.waitForFunction(() => /Page 2/.test(document.body.innerText)); assert.equal(await pos(), 0, 'autre page : depuis le haut');
      await p.context().close();
    }
  } finally { await nav.close(); x.s.close(); }
});

test('écran tactile : l’avertissement qui apparaît ne déplace pas le pavé ; deux appuis rapides écrivent deux chiffres ; tout est visible, téléphone couché compris (relecture 2e)', { skip: !chromium && 'Chromium absent', timeout: 90000 }, async () => {
  const x = await scene(), { papiers, posts } = x, nav = await chromium.launch();
  try {
    for (const [l, h] of [[390, 667], [768, 1024], [1024, 768], [1180, 820], [932, 430], [844, 390], [667, 375], [375, 548], [320, 568], [320, 480], [960, 540], [1024, 600], [844, 340], [667, 331], [568, 320]]) {
      const p = await (await nav.newContext({ viewport: { width: l, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage(), nom = `${l} × ${h}`; p.setDefaultTimeout(8000);
      const places = () => p.evaluate(() => [...document.querySelectorAll('.pave button,.bas button')].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }));
      const dedans = (/** @type {string} */ sel) => p.evaluate((/** @type {string} */ s) => { const e = document.querySelector(s), q = document.querySelector('.q'); if (!e || !q) return false; const a = e.getBoundingClientRect(), b = q.getBoundingClientRect(); return a.top >= b.top - 1 && a.bottom <= b.bottom + 1 && a.bottom <= innerHeight; }, sel);
      const ouvrir = async (/** @type {string} */ champ, /** @type {string} */ sel) => { papiers.splice(0, 4, papier({ questions: [{ champ, choix: [] }] })); await p.goto(x.url); await p.waitForSelector(sel); await p.waitForFunction(() => !(/** @type {any} */ (document.querySelector('.feuille')).hidden)); await p.waitForTimeout(700); };
      await ouvrir('montant', '.saisie');
      const avant = await places();
      assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.b')].filter((b) => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1).map((b) => b.textContent)), [], `${nom} : texte entier`);
      if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/vide-${l}x${h}.png` });
      assert.ok(avant.every(([a, b]) => a >= 0 && b <= h), `${nom} : touches hors de l'écran ${JSON.stringify(avant)}`);
      const zone = await p.locator('.photo .defile').boundingBox(); assert.ok(zone.height >= (h > 480 ? 80 : 50) && (l < 480 || zone.height >= h * 0.7), `${nom} : papier trop bas (${zone.height})`);
      const r = await p.locator('[data-t="2"]').boundingBox(), ici = [r.x + r.width / 2, r.y + r.height / 2];
      await p.touchscreen.tap(ici[0], ici[1]); await p.waitForSelector('.note.alerte'); await p.touchscreen.tap(ici[0], ici[1]); await p.waitForTimeout(150);
      if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/pave-${l}x${h}.png` });
      assert.match(await p.innerText('.saisie'), /^22/, `${nom} : le second appui est un chiffre`);
      assert.deepEqual(await places(), avant, `${nom} : rien n’a bougé`);
      assert.ok(await dedans('.saisie') && await dedans('.note'), `${nom} : montant et avertissement visibles`);
      assert.deepEqual(posts.filter((/** @type {any} */ y) => y.valeur !== undefined), [], nom);
      // date la plus longue : le bouton « Valider » garde sa place, son texte entier
      await ouvrir('date', '.jma'); const debut = await places();
      for (const t of '30092025') await p.tap(`[data-t="${t}"]`);
      await p.waitForSelector('.note'); assert.match(await p.innerText('.bas'), /Valider le 30 septembre 2025/);
      if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/date-${l}x${h}.png` });
      assert.deepEqual(await places(), debut, `${nom} : date, rien n’a bougé`); assert.ok(await dedans('.jma') && await dedans('.note'), `${nom} : date et avertissement visibles`);
      assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.b')].filter((b) => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1).map((b) => b.textContent)), [], nom);
      await p.context().close();
    }
  } finally { await nav.close(); x.s.close(); }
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

test('écran : « pas de montant sur ce papier » : un clic, date pas demandée ; annulable ; jamais touché juste après avoir effacé ; papier rouvert, réponse gardée', { skip: !chromium && 'Chromium absent', timeout: 90000 }, async () => {
  const x = await scene(), { posts, papiers } = x, nav = await chromium.launch(), AUCUN = '[data-a="aucun"]';
  papiers.splice(0, 4, papier({ cle: 'k4', questions: [{ champ: 'montant', choix: [] }, { champ: 'date', choix: [] }] }), papier({ cle: 'k5', vendeur: 'Garage Essai', questions: [{ champ: 'montant', choix: [c(4890, x.cadres[4], 'TOTAL')] }] }));
  try {
    const p = await (await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage(); p.setDefaultTimeout(8000);
    const clic = async (/** @type {string} */ sel) => { await p.waitForTimeout(650); await p.click(sel); }, recus = () => posts.splice(0).map(({ an: _, ...r }) => r);
    x.etat.sansImage = true; await p.goto(x.url); await p.waitForSelector('.etat .b');
    assert.equal(await p.locator(AUCUN).isDisabled(), true, 'papier pas affiché : rien à répondre');
    x.etat.sansImage = false; await clic('.etat .b'); await p.waitForFunction(() => !(/** @type {any} */ (document.querySelector('.feuille')).hidden));
    await clic('[data-t="4"]'); assert.equal(await p.locator(AUCUN).count(), 0, 'montant tapé : le bouton redevient « Valider »');
    await p.click('[data-t="effacer"]'); await p.click(AUCUN); assert.deepEqual(recus(), [], 'effacé à l’instant : sans effet');
    await clic(AUCUN); await p.waitForSelector('.v'); assert.match(await p.innerText('#app'), /Garage Essai|48,90/);
    await clic('[data-a="annuler"]'); await p.waitForSelector('.saisie'); await clic(AUCUN); await p.waitForSelector('.v');
    await clic('[data-a="corriger"]'); await clic('[data-a="ecrire"]'); await clic(AUCUN); await p.waitForSelector('.fin');
    assert.match(await p.innerText('#app'), /2 papiers validés\./);
    await p.waitForTimeout(200);
    const sans = (/** @type {string} */ cle) => ({ cle, champ: 'montant', sans_montant: true });
    assert.deepEqual(recus(), [sans('k4'), { cle: 'k4', champ: 'montant', annuler: true }, sans('k4'), sans('k5'), { terminer: true }]);
    // rouvert : répondre un montant puis annuler rend « pas de montant »
    await clic('[data-a="liste"]'); assert.match(await p.innerText('.liste'), /Pas de montant sur ce papier/);
    await clic('.liste .o >> nth=1'); await p.waitForSelector('.saisie'); assert.match(await p.innerText(AUCUN), /Ta réponse : pas de montant/, 'la réponse gardée est montrée, pas la lecture (relecture 2g)');
    await clic('.rv'); await clic('.o >> nth=0'); await clic('[data-a="valider"]'); await p.waitForSelector('.fin'); await clic('[data-a="annuler"]'); await p.waitForSelector('.saisie'); await p.waitForTimeout(200);
    assert.deepEqual(recus().filter((y) => !y.terminer), [{ cle: 'k5', champ: 'montant', valeur: 4890 }, sans('k5')]);
    assert.deepEqual(papiers[1].reponse, { sans_montant: true, complete: true });
  } finally { await nav.close(); x.s.close(); }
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
    await p.evaluate(() => { /** @type {any} */ (document.querySelector('.panneau')).scrollTop = 300; });
    await clic('.o >> nth=1'); await clic('[data-a="valider"]'); await p.waitForSelector('.fin');
    assert.equal(await p.evaluate(() => /** @type {any} */ (document.querySelector('.panneau')).scrollTop), 0, 'téléphone couché : l’écran suivant commence en haut');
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

test('écran : page à deux tickets : le numéro du papier demandé est vraiment visible, partout, jusqu’au plus petit téléphone et en grand ; reçu de don : date du versement', { skip: !chromium && 'Chromium absent', timeout: 120000 }, async () => {
  const x = await scene(), nav = await chromium.launch();
  // seulement les lettres qu'on voit : innerText rend aussi le texte coupé
  const vu = (/** @type {any} */ p, /** @type {string} */ sel) => p.evaluate((/** @type {string} */ q) => {
    const e = /** @type {Element} */ (document.querySelector(q)), b = e.getBoundingClientRect(), bas = b.bottom - parseFloat(getComputedStyle(e).paddingBottom) + 1, w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    let t = '', n; while ((n = w.nextNode())) for (let i = 0; i < /** @type {any} */ (n).length; i++) { const g = document.createRange(); g.setStart(n, i); g.setEnd(n, i + 1); const c = g.getBoundingClientRect(); if (c.width && c.bottom <= bas && c.right <= b.right && c.top >= 0) t += /** @type {any} */ (n).data[i]; }
    return t;
  }, sel);
  try {
    x.papiers.splice(0, x.papiers.length, papier({ cle: 'd1', vendeur: 'Station Essai du Grand Pont', numero: '0456-118-5550456', tickets: 2, questions: [{ champ: 'montant', choix: [c(1200), c(900)] }] }), papier({ cle: 'd2', theme: 'dons 2025', note: { montant: null, date: null }, questions: [{ champ: 'date', choix: [] }] })); // inventé
    for (const [l, h] of [[390, 844], [390, 740], [390, 664], [360, 640], [375, 548], [320, 568], [320, 480], [844, 390], [667, 375], [816, 704], [1440, 900]]) {
      const tel = l < 700 || h < 500, p = await (await nav.newContext({ viewport: { width: l, height: h }, isMobile: tel, hasTouch: tel })).newPage(); p.setDefaultTimeout(8000);
      await p.goto(x.url); await p.waitForSelector('.feuille:not([hidden])');
      assert.match(await vu(p, '.legende'), /^n°.0456-118-5550456/, `${l}x${h}`);
      if (h > 740) assert.match((await vu(p, '.legende')).replace(/\s/g, ''), /StationEssaiduGrandPont·undesdeuxticketsdelapage$/); // toutes les lettres ; l'espace d'un retour à la ligne dépend de la police (recette GitHub, 22/12)
      if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/deux-${l}x${h}.png` });
      await p.waitForTimeout(700); await p.click('[data-a="grand"]'); await p.waitForSelector('.plein .legende');
      assert.match(await vu(p, '.plein .legende'), /^n°.0456-118-5550456/, `en grand ${l}x${h}`);
      // aucune ligne tranchée : ce qui suit la dernière ligne montrée ne dépasse pas dans la marge du bas
      if (h > 480) assert.match(await vu(p, '.plein .legende'), /page$/, `en grand, légende entière ${l}x${h}`);
      if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/deux-${l}x${h}-grand.png` });
      await p.click('.plein .b'); await p.waitForTimeout(700); await p.click('[data-a="ecrire"]'); await p.waitForSelector('.saisie');
      // fenêtre de 320 × 480 : pas la place pendant la saisie, le numéro reste écrit à l'étape d'avant et en grand
      if (l !== 320 || h !== 480) assert.match(await vu(p, '.legende'), /^n°.0456-118-5550456/, `en saisie ${l}x${h}`);
      await p.waitForTimeout(700); await p.click('.rv'); await p.waitForTimeout(700); await p.click('[data-a="inconnu"]'); await p.waitForSelector('.jma');
      if (l !== 320 || h !== 480) assert.match(await vu(p, '.legende'), /^Date du versement/, `${l}x${h}`);
      x.papiers.forEach((y) => { y.reponse = null; });
      await p.close();
    }
  } finally { await nav.close(); x.s.close(); }
});

test('écran : ticket montré seul, sa place dite ; page entière à un clic, sans cadre, et retour au ticket ; du plus petit téléphone à l’ordinateur', { skip: !chromium && 'Chromium absent', timeout: 60000 }, async () => {
  const x = await scene(), nav = await chromium.launch();
  try {
    for (const pages of [1, 2]) for (const [l, h] of [[320, 568], [390, 844], [1440, 900]]) {
      x.papiers.splice(0, x.papiers.length, papier({ cle: 'p1', pages, place: 'en haut à gauche', vue: '200-200-4500-4000', questions: [{ champ: 'montant', choix: [c(4890, [0.07, 0.4, 0.72, 0.43], 'TOTAL')] }] }));
      const p = await (await nav.newContext({ viewport: { width: l, height: h } })).newPage(), vues = /** @type {string[]} */ ([]); p.setDefaultTimeout(8000);
      p.on('request', (/** @type {any} */ r) => { if (/papier-image/.test(r.url())) vues.push(r.url().replace(/.*cle=p1/, '')); });
      await p.goto(x.url); await p.waitForSelector('.feuille:not([hidden])');
      if (h > 700) assert.match((await p.innerText('.legende')).replace(/\s+/g, ' '), /le ticket en haut à gauche de la page/);
      assert.deepEqual([await p.locator('.cadre').count(), await p.locator('.pages').isVisible(), await p.innerText('.entiere')], [1, false, 'Page entière']);
      if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/seul-${l}-${pages}.png` });
      await p.waitForTimeout(700); await p.click('.entiere'); await p.waitForFunction(() => /** @type {any} */ (document.querySelector('.entiere')).innerText === 'Ticket seul' && !/** @type {any} */ (document.querySelector('.feuille')).hidden);
      assert.equal(await p.locator('.cadre').count(), 0);
      const large = await p.evaluate(() => [...document.querySelectorAll('.outils button')].filter((b) => /** @type {any} */ (b).offsetParent).every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height >= 44; }));
      assert.ok(large, `boutons entiers ${l}`);
      if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/entiere-${l}-${pages}.png` });
      await p.waitForTimeout(700); await p.click('.entiere'); await p.waitForSelector('.cadre');
      assert.deepEqual(vues, ['&vue=200-200-4500-4000', '&page=1']);
      await p.close();
    }
  } finally { await nav.close(); x.s.close(); }
});

test('écran : liste qui n’arrive pas : arrêt après 20 s, message et « Réessayer », jamais « aucun papier » ; un seul essai par appui (22/12/2026)', { skip: !chromium && 'Chromium absent', timeout: 60000 }, async () => {
  const x = await scene(), nav = await chromium.launch();
  try {
    for (const muet of ['rien', 'coupe']) {
      const p = await (await nav.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.setDefaultTimeout(8000);
      x.etat.muet = muet; x.etat.listes = 0;
      await p.clock.install(); await p.goto(x.url); await p.waitForTimeout(300);
      await p.clock.fastForward(19000); assert.match(await p.innerText('#app'), /Chargement/, muet);
      await p.clock.fastForward(1500); await p.waitForSelector('.attente button');
      assert.match(await p.innerText('#app'), /met trop de temps à répondre[\s\S]*Réessayer[\s\S]*Retour aux papiers/);
      assert.doesNotMatch(await p.innerText('#app'), /Aucun papier|terminé/);
      if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/attente-${muet}.png` });
      assert.equal(x.etat.listes, 1, 'aucun nouvel essai tout seul');
      x.etat.muet = ''; await p.dblclick('.attente button'); await p.waitForSelector('.feuille:not([hidden])');
      assert.deepEqual([x.etat.listes, await p.innerText('.compte')], [2, '1 / 4']);
      await p.clock.fastForward(30000); assert.equal(await p.locator('.attente').count(), 0, 'la limite s’arrête avec la réponse');
      await p.close();
    }
    const p = await (await nav.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.setDefaultTimeout(8000);
    for (const [muet, m, n] of [['500', /base saturée/, 1], ['autre', /répondu 200/, 1], ['401', /Reconnecte-toi/, 0]]) { x.etat.muet = String(muet); await p.goto(x.url); await p.waitForFunction(() => !/Chargement/.test(document.body.innerText)); assert.match(await p.innerText('#app'), /** @type {RegExp} */ (m)); assert.equal(await p.locator('.attente button').count(), n); }
    // attente dépassée en rouvrant un papier : réponses déjà parties, et une fenêtre redimensionnée ne redessine pas l'ancien écran
    x.etat.muet = ''; x.papiers.splice(0, 4, papier({ reponse: { montant: 4890, complete: true } })); await p.goto(x.url); await p.waitForSelector('.fin'); await p.waitForTimeout(700); await p.click('[data-a="liste"]'); await p.waitForTimeout(700);
    x.etat.muet = '500'; await p.click('[data-a="rouvrir"]'); await p.waitForSelector('.attente button'); await p.setViewportSize({ width: 800, height: 500 }); await p.waitForTimeout(200);
    assert.equal(await p.locator('.attente button').count(), 1);
    x.etat.muet = ''; await p.click('.attente button'); await p.waitForSelector('.fin'); assert.deepEqual(x.papiers[0].reponse, { montant: 4890, complete: true });
  } finally { await nav.close(); x.s.closeAllConnections(); x.s.close(); }
});

test('écran : image d’un papier muette : bandeau à 20 s, « Réessayer » en demande une neuve, l’image tardive s’affiche seule (lot 49-1)', { skip: !chromium && 'Chromium absent', timeout: 60000 }, async () => {
  const x = await scene(), nav = await chromium.launch(), B = '#attente-max[role=alert]';
  x.papiers.splice(1);
  try {
    for (const bouton of [true, false]) {
      const p = await (await nav.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.setDefaultTimeout(8000);
      const attente = x.etat.imageMuette = /** @type {(() => void)[]} */ ([]); x.etat.images = 0;
      await p.clock.install(); await p.goto(x.url); await p.waitForSelector('.photo');
      for (let i = 0; i < 100 && !attente.length; i++) await new Promise((ok) => setTimeout(ok, 50));
      await p.clock.fastForward(19000); assert.equal(await p.locator(B).count(), 0);
      await p.clock.fastForward(1500); await p.waitForSelector(B);
      x.etat.imageMuette = null; const n = x.etat.images;
      if (bouton) { await p.click(`${B} button`); await p.waitForSelector('.cadre'); assert.equal(x.etat.images, n + 1, 'une nouvelle lecture'); } else { for (const f of attente) f(); await p.waitForSelector('.cadre'); assert.equal(x.etat.images, n, 'rien relancé tout seul'); }
      await p.waitForSelector(B, { state: 'detached' });
      for (const f of attente.splice(0)) f();
      await p.close();
    }
    // l'ancienne échoue après « Réessayer », la nouvelle encore en route : la nouvelle décide, sans message d'échec
    const p = await (await nav.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.setDefaultTimeout(8000);
    const attente = x.etat.imageMuette = /** @type {(() => void)[]} */ ([]);
    await p.clock.install(); await p.goto(x.url); await p.waitForSelector('.photo');
    for (let i = 0; i < 100 && !attente.length; i++) await new Promise((ok) => setTimeout(ok, 50));
    await p.clock.fastForward(20500); await p.click(`${B} button`);
    for (let i = 0; i < 100 && attente.length < 2; i++) await new Promise((ok) => setTimeout(ok, 50));
    x.etat.sansImage = true; attente[0](); await p.waitForTimeout(400); assert.equal(await p.locator('.etat .b').count(), 0, 'pas de message d’échec');
    x.etat.sansImage = false; attente[1](); await p.waitForSelector('.cadre');
    await p.clock.fastForward(30000); assert.equal(await p.locator(B).count(), 0);
  } finally { await nav.close(); x.s.closeAllConnections(); x.s.close(); }
});
