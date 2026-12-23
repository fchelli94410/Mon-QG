// Lot EC-2 : écran « Écarts constatés » : règles pures, puis l'écran dans Chromium sur trois tailles, branché sur la vraie route
// (api/_compta_ecarts.js) et une liste inventée, base en mémoire. Sans Chromium, sauté ici, refusé en recette.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import '../public/sans-justificatif-regles.js';
import '../public/ecarts-constates-regles.js';
import '../public/compta-mal-lus.js';
import { CLE_CHOIX, CLE_LISTE, opEcarts } from '../api/_compta_ecarts.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_LISTE, vueEcarts } from '../compta/preuves/ecarts-constates.js';

const require = createRequire(import.meta.url), R = /** @type {any} */ (globalThis).EcartsConstates;
let chromium = /** @type {any} */ (null);
try { chromium = require('playwright').chromium; } catch { /* pas de navigateur ici */ }
const saut = { skip: chromium ? false : 'Chromium absent' };

const MAJ = '2032-01-02T08:00:00.000Z', LE = '2032-01-05T10:00:00.000Z';
/** écart inventé, sûr et sans réserve */
const L = (/** @type {string} */ id, o = {}) => ({ id, type: 'ecart', entite: 'ZORG', annee: 2031, bien: 'Bien Un', nature: 'oubli', libelle: `Écart ${id}`, montant: 12345, declare: null, sans_erreur: null, effet_resultat: -12345, effet_impot: '0', risque: 'report', etat: 'sure', reserve: null, manque: null, consequence: null, reste: null, delai: 'fin 2034', ...o });
const DOUTE = { etat: 'soupconnee' }, liste = (/** @type {any[]} */ lignes) => ({ version: VERSION_LISTE, maj: MAJ, lignes });
const vueDe = (/** @type {any[]} */ lignes, choix = null) => JSON.parse(JSON.stringify(vueEcarts(liste(lignes), choix)));

// ——— règles pures
test('valeurs absentes : « Non chiffré » et « non calculé », jamais 0 € ; année « 2020-2023 » telle quelle', () => {
  const l = L('A', { montant: null, effet_resultat: null, effet_impot: null, bien: null, annee: '2020-2023', delai: null });
  assert.equal(R.montant(l), 'Non chiffré'); assert.equal(R.sous(l), 'ZORG, comptes 2020-2023'); assert.deepEqual(R.rangs(l).map((/** @type {any} */ x) => x[1]), ['non calculé', 'non calculé']); assert.deepEqual(R.savoir(l), []);
  const d = R.rangs(L('B', { declare: 100, sans_erreur: 0, effet_resultat: 5000 })); assert.deepEqual(d.map((/** @type {any} */ x) => x[0].slice(0, 8)), ['Déclaré', 'Après co', 'Effet su', 'Effet su']); assert.equal(d[1][1], '0,00\u00a0€'); assert.equal(d[2][1], '+50,00\u00a0€'); assert.equal(d[3][1], '0');
});

test('chaque risque a sa phrase ; un risque inconnu se dit « à vérifier » ; titres et boutons selon le type', () => {
  const p = (/** @type {string} */ risque, o = {}) => R.phrase(L('A', { risque, ...o }), { bonne_foi: '10 %', deliberee: '40 %' });
  assert.equal(p('aucun'), 'La déclaration n’est pas modifiée.'); assert.match(p('rappel'), /10 % pour l’impôt sur le revenu, ou 40 % et plus/); for (const m of [null, {}]) assert.match(R.phrase(L('A', { risque: 'rappel' }), m), /parfois une majoration, plus forte si elle la juge volontaire\.$/); assert.match(p('amende'), /une amende est possible/); assert.match(p('cotisations'), /cotisations sociales/); assert.match(p('report'), /peut être réduit/);
  for (const r of ['nouveau', 'toString', undefined]) assert.match(p(/** @type {any} */ (r)), /Le risque est à vérifier\.$/);
  for (const [o, titre, mot] of /** @type {[any, string, string][]} */ ([[{}, 'Un écart a été constaté', 'Valider malgré l’écart'], [DOUTE, 'Un écart est possible', 'Valider malgré l’écart'], [{ type: 'choix' }, 'Un choix à connaître', 'Valider'], [{ type: 'corrige' }, 'Déjà corrigé', 'Valider']])) assert.deepEqual([R.titre(L('A', o)), R.mot(L('A', o))], [titre, mot]);
  assert.equal(p('rappel', { type: 'corrige' }), 'Une déclaration corrigée a déjà été envoyée. Votre choix n’y change rien.');
  assert.deepEqual([R.savoir(L('A'))[0][0], R.savoir(L('A', { type: 'choix' }))[0][0]], ['Délai de contrôle ou de réclamation', 'Délai']);
});

test('réponse du serveur : une autre forme est refusée, jamais prise pour « aucun écart »', () => {
  const v = vueDe([L('A')]); assert.equal(R.lire(v), v);
  for (const x of [null, [], {}, { ...v, lignes: null }, { ...v, partis: null }, { ...v, illisibles: null }, { ...v, code: 'x' }, { ...v, lignes: [{ ...v.lignes[0], permis: null }] }, { ...v, lignes: [{ ...v.lignes[0], ligne: { ...L('A'), montant: '1' } }] }, { ...v, lignes: [{ ...v.lignes[0], choix: { choix: 'autre', le: LE, empreinte: 'x', a_revoir: false } }] }]) assert.equal(R.lire(x), null, JSON.stringify(x));
  for (const c of [null, { version: 'x' }]) { const w = JSON.parse(JSON.stringify(vueEcarts(c, null))); assert.equal(R.lire(w), w); assert.match(R.etat(w.code), c ? /illisible/ : /pas encore chargée/); }
  assert.match(R.etat('nouveau'), /à vérifier/);
});

test('entité de l’adresse : « zorg » trouve « ZORG » ; inconnue = aucun écart pour elle, jamais tout', () => {
  const v = vueDe([L('A'), L('B', { entite: 'Fizz' })]);
  assert.equal(R.entite(v, 'zorg'), 'ZORG'); assert.equal(R.file(v, new Set(), 'zorg').length, 1); assert.equal(R.file(v, new Set(), '').length, 2); assert.equal(R.file(v, new Set(), 'autre').length, 0);
  assert.equal(R.fin(v, new Set(), 'autre').titre, 'Aucun écart pour cette entité'); assert.equal(R.fin(v, new Set(), 'autre').ailleurs, 2);
  assert.equal(R.retour('ZORG', '2031'), '/compta?e=zorg&o=2&an=2031'); assert.equal(R.retour('zorg', 'x'), '/compta?e=zorg&o=2'); for (const e of ['', '"><b>', 'a b']) assert.equal(R.retour(e, '2031'), '/compta');
});

/** choix rangé comme la route le range */
const range = (/** @type {any} */ l, choix = 'valide', le = LE) => ({ version: 'ecarts-choix-1', historique: [], choix: { [l.id]: { choix, le, empreinte: vueDe([l]).lignes[0].empreinte, ligne_vue: l } } });

test('après un envoi : « enregistré » seulement si la liste relue porte ce choix et cette empreinte ; annulation dans l’autre sens', () => {
  const a = L('A'), a2 = L('A', { montant: 1 }), corps = R.corpsChoix(vueDe([a]).lignes[0], 'valide'), ok = { statut: 200, code: '' }, perdu = null;
  assert.deepEqual(corps.vu, null);
  assert.equal(R.bilan(vueDe([a], range(a)), corps, null).fait, true);
  assert.deepEqual(R.bilan(vueDe([a]), corps, null), { fait: false, titre: 'Enregistrement non confirmé', texte: 'Il peut encore aboutir. Voici l’état actuel.' });
  assert.equal(R.bilan(vueDe([a]), corps, { statut: 503, code: 'ecriture-ratee' }).texte, 'Voici l’état actuel.');
  // validé, changé, validé de nouveau, réponse perdue : l'ancien choix ne compte pas
  const re = R.corpsChoix(vueDe([a2], range(a)).lignes[0], 'valide'); assert.equal(re.vu.choix, 'valide'); assert.equal(R.bilan(vueDe([a2], range(a)), re, perdu).titre, 'Enregistrement non confirmé');
  assert.equal(R.bilan(vueDe([a], range(a, 'pas-un-ecart')), corps, ok).titre, 'Le choix a changé depuis');
  assert.equal(R.bilan(vueDe([a]), corps, { statut: 409, code: 'ligne-changee' }).titre, 'Cet écart a changé');
  for (const code of ['erreur', 'lecture-ratee', 'ecriture-ratee', 'nouveau', '']) assert.equal(R.bilan(vueDe([a]), corps, { statut: 503, code }).titre, 'Enregistrement non confirmé', code);
  const an = R.corpsAnnuler('A', R.choixDe(vueDe([a], range(a)), 'A'));
  assert.equal(R.bilan(vueDe([a]), an, null).titre, 'Annulation enregistrée'); assert.equal(R.bilan(vueDe([a], range(a)), an, null).titre, 'Annulation non confirmée');
  assert.equal(R.bilan(vueDe([], range(a)), an, perdu).titre, 'Annulation non confirmée', 'choix d’un écart parti');
  const illisible = JSON.parse(JSON.stringify(vueEcarts(liste([a]), { version: 'x' }))); for (const recu of [null, perdu, ok]) { const b = R.bilan(illisible, an, recu); assert.equal(b.fait, false); assert.match(b.texte, /illisibles/); }
});

test('fin : « C’est terminé » seulement si rien ne reste, nulle part ; jamais « aucun écart » avec une ligne illisible', () => {
  const a = L('A'), b = L('B', { entite: 'Fizz' }), rien = new Set(), t = (/** @type {any} */ v, p = rien, e = '') => R.fin(v, p, e).titre;
  assert.equal(t(vueDe([])), 'Aucun écart dans la liste'); assert.equal(t(vueDe([{ id: 'X' }])), 'Rien d’autre à choisir'); assert.match(R.fin(vueDe([{ id: 'X' }]), rien, '').textes.join(' '), /1 ligne illisible ne peut pas être montrée/);
  assert.equal(t(vueDe([a], range(a))), 'C’est terminé'); assert.equal(t(vueDe([a], range(a)), rien, 'ZORG'), 'C’est terminé'); assert.equal(t(vueDe([a, b], range(a)), rien, 'ZORG'), 'Terminé pour ZORG'); assert.match(R.fin(vueDe([a, b], range(a)), rien, 'ZORG').textes.join(' '), /Reste 1 écart à voir/);
  const change = R.fin(vueDe([L('A', { montant: 1 })], range(a)), new Set(['A']), '').textes.join(' '); assert.match(change, /^1 choix à revoir/); assert.doesNotMatch(change, /rien n’est enregistré/);
  assert.equal(t(vueDe([a]), new Set(['A'])), 'Rien d’autre à choisir'); assert.equal(t(vueDe([b], range(a))), 'Rien d’autre à choisir', 'choix sans ligne : à revoir'); assert.equal(t(vueDe([a, { id: 'X' }], range(a))), 'Rien d’autre à choisir');
});

test('choix enregistrés : trois groupes ; changé, retiré, illisible, liste absente : à revoir avec la raison ; reste à faire rappelé', () => {
  const a = L('A', { reste: 'Écrire au service' }), g = (/** @type {any} */ v) => R.groupes(v, '2032-01-06').map((/** @type {any} */ x) => [x.titre, x.lignes.map((/** @type {any} */ l) => l.note)]);
  const v = vueDe([a], range(a)); assert.deepEqual(g(v), [['Validés', ['']]]); const l = R.groupes(v, '2032-01-06')[0].lignes[0]; assert.equal(l.reste, 'Reste à faire : Écrire au service'); assert.equal(l.sous, '123,45\u00a0€, ZORG, Bien Un, comptes 2031, validé le 5 janv.');
  assert.deepEqual(g(vueDe([a], range(a, 'pas-un-ecart'))), [['Pas un écart', ['']]]);
  assert.match(g(vueDe([L('A')], range(a)))[0][1][0], /a changé depuis votre choix/); assert.match(g(vueDe([], range(a)))[0][1][0], /n’est plus dans la liste/); assert.match(g(vueDe([{ id: 'A' }], range(a)))[0][1][0], /illisible/);
  assert.match(g(vueEcarts(null, range(a)))[0][1][0], /pas encore chargée/); assert.match(g(vueEcarts({}, range(a)))[0][1][0], /la liste est illisible/);
});

test('onglet Papiers : ligne « Écarts constatés » pour chaque entité, sans nombre ; mots de l’écran professionnels', async () => {
  const V = /** @type {any} */ (globalThis).ComptaVues, ui = { COUL: { gris: ['a', 'b'] }, row: (/** @type {any[]} */ ...a) => a.join('|') };
  assert.match(V.ecartsConstates('soc', 2031, ui), /href="\/ecarts-constates\?e=soc&amp;an=2031"/); assert.match(V.ecartsConstates('lmnp', null, ui), /\?e=lmnp"/); assert.equal(V.ecartsConstates('', 2031, ui), '');
  for (const f of ['ecarts-constates.js', 'ecarts-constates-regles.js', 'ecarts-constates.html']) assert.doesNotMatch(await readFile(new URL('../public/' + f, import.meta.url), 'utf8'), /assume|(?<!\p{L})(ton|tes|tu)(?!\p{L})/iu, f);
});

// ——— l'écran
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' });
/** panne : { avant: [statut, corps] | 'coupe' } au lieu de la route ; { tenir } avant la route ; { perdre } après ; une : une seule fois */
async function scene(/** @type {any[]} */ lignes, /** @type {string} */ suite) {
  const depot = depotMemoire([]), posts = /** @type {any[]} */ ([]), etat = /** @type {any} */ ({ get: null, post: null, lectures: 0 });
  let n = 0;
  const charger = (/** @type {any[]} */ l) => depot.etatEcrire(CLE_LISTE, liste(l));
  const appel = async (/** @type {string} */ method, /** @type {any} */ body) => {
    /** @type {any} */ let r; const garde = [console.log, console.warn]; console.log = console.warn = () => {};
    try { await opEcarts({ url: '/', method, headers: {}, body }, {}, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => { r = { s, c }; }, guard: () => true, isLoggedIn: () => true, porte: async () => {}, depot, maintenant: () => new Date(Date.parse(LE) + 1000 * n++).toISOString() }); } finally { [console.log, console.warn] = garde; }
    return r;
  };
  if (lignes) await charger(lignes);
  const s = http.createServer(async (req, res) => {
    const u = new URL(String(req.url), 'http://x'), rendre = (/** @type {number} */ c, /** @type {any} */ x, t = 'application/json') => { res.writeHead(c, { 'Content-Type': t }); res.end(typeof x === 'string' ? x : JSON.stringify(x)); };
    try {
      if (u.pathname === '/api/home') {
        const poste = req.method === 'POST', cle = poste ? 'post' : 'get', p = etat[cle]; let b = '';
        if (poste) { for await (const x of req) b += x; posts.push(JSON.parse(b)); } else etat.lectures++;
        if (p && p.une) etat[cle] = null;
        if (p && p.avant) return p.avant === 'coupe' ? req.socket.destroy() : rendre(p.avant[0], p.avant[1]);
        if (p && p.tenir) await new Promise((ok) => { p.tenir.push(() => ok(null)); });
        if (p && p.couper) return req.socket.destroy();
        if (p && p.refuser) return rendre(p.refuser[0], p.refuser[1]);
        const r = await appel(String(req.method), poste ? JSON.parse(b) : undefined);
        if (p && p.retenir) await new Promise((ok) => { p.retenir.push(() => ok(null)); });
        return p && p.perdre ? rendre(502, 'passerelle', 'text/plain') : rendre(r.s, r.c);
      }
      const f = u.pathname === '/ecarts-constates' ? '/ecarts-constates.html' : u.pathname;
      if (f === '/' || f === '/compta') return rendre(200, '<p>ailleurs</p>', 'text/html');
      return rendre(200, await readFile(new URL('../public' + f, import.meta.url), 'utf8'), TYPES[f.slice(f.lastIndexOf('.'))]);
    } catch (e) { return rendre(404, String(e), 'text/plain'); }
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(null)));
  return { depot, charger, posts, etat, s, appel, url: `http://127.0.0.1:${/** @type {any} */ (s.address()).port}/ecarts-constates${suite}` };
}
/** @type {any} */ let nav;
before(async () => { if (chromium) nav = await chromium.launch(); });
after(async () => { if (nav) await nav.close(); });

/** ouvre l'écran ; horloge : temps commandé par l'essai */
async function ouvrir(/** @type {any} */ lignes, { taille: [l, h] = [390, 844], horloge = false, suite = '', avant = /** @type {any} */ (null) } = {}) {
  const sc = await scene(lignes, suite), ctx = await nav.newContext({ viewport: { width: l, height: h }, deviceScaleFactor: process.env.CAPTURES ? 2 : 1, isMobile: l < 700, hasTouch: l < 700, locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await ctx.newPage(), erreurs = /** @type {string[]} */ ([]);
  p.setDefaultTimeout(8000); p.on('pageerror', (/** @type {Error} */ e) => erreurs.push(e.message));
  if (horloge) await p.clock.install();
  if (avant) await avant(sc);
  await p.goto(sc.url, { waitUntil: 'domcontentloaded' });
  const attendreVerrou = () => (horloge ? p.clock.fastForward(700) : p.waitForTimeout(650));
  const appuyer = async (/** @type {string | RegExp} */ nom) => { await attendreVerrou(); await p.getByRole('button', { name: nom, exact: true }).click(); };
  const texte = () => p.locator('#app').innerText(), choix = async () => Object.fromEntries(Object.entries(((await sc.depot.etatLire(CLE_CHOIX)) || { choix: {} }).choix).map(([k, v]) => [k, /** @type {any} */ (v).choix]));
  return { ...sc, p, appuyer, texte, choix, attendreVerrou, voir: (/** @type {string | RegExp} */ t) => p.getByText(t).first().waitFor(), muet: async () => { await p.waitForTimeout(200); await p.clock.fastForward(21500); },
    fin: async () => { await ctx.close(); sc.s.closeAllConnections(); sc.s.close(); assert.deepEqual(erreurs, []); } };
}
/** rien ne déborde, ne se recouvre ni n'est coupé */
const verifier = async (/** @type {any} */ p, /** @type {string} */ nom) => {
  const pbs = await p.evaluate(() => {
    const l = [], r = (/** @type {Element} */ e) => e.getBoundingClientRect(), bas = document.querySelector('.bas'), q = document.querySelector('.q,.fin');
    if (document.documentElement.scrollWidth > innerWidth) l.push('déborde en largeur');
    if (bas && (r(bas).bottom > innerHeight + 1 || r(bas).top < 0)) l.push('boutons hors de l’écran');
    if (bas && q && r(q).bottom > r(bas).top + 1) l.push('le bas recouvre le milieu');
    if (q && r(q).height < 120) l.push(`milieu trop petit (${Math.round(r(q).height)})`);
    for (const b of document.querySelectorAll('button')) { if (r(b).height < 44) l.push(`bouton trop petit : ${b.textContent}`); if (b.scrollWidth > b.clientWidth + 1) l.push(`texte coupé : ${b.textContent}`); }
    for (const e of document.querySelectorAll('.carte .n,.o b,.lignes span,.carte .v')) if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 4) l.push(`texte coupé : ${e.textContent}`);
    return l;
  });
  assert.deepEqual(pbs, [], nom);
  if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/${nom}.png` });
};
const MOTS = 'ZORGLUB <b>GRAS</b> & "CIE" <img src=x onerror=window.pirate=1> ', LONG = (MOTS + 'une charge payée en janvier a été comptée dans la mauvaise année et le logement écrit n’est pas le bon '.repeat(3)).slice(0, 250);

for (const [l, h] of [[390, 844], [360, 640], [1440, 900]]) test(`écran ${l} × ${h} : carte, valider, pas un écart, plus tard, liste, annuler, fin`, saut, async () => {
  const x = await ouvrir([L('A', { libelle: LONG, montant: 123456789, reserve: LONG, manque: LONG, effet_impot: LONG, reste: 'Écrire au service', risque: 'rappel' }), L('B', { montant: null, effet_resultat: null, bien: null }), L('C', { ...DOUTE, annee: '2020-2023' }), L('D', { ...DOUTE, type: 'choix' }), L('E', { ...DOUTE, type: 'corrige' })], { taille: [l, h] }), { p, appuyer, voir } = x, t = `${l}x${h}`;
  try {
    await voir('Un écart a été constaté'); await verifier(p, `${t}-1-ecart`); let s = await x.texte();
    assert.match(s, /1 \/ 5/); assert.match(s, /<b>GRAS<\/b>/); assert.equal(await p.evaluate(() => /** @type {any} */ (window).pirate), undefined); assert.match(s, /Montant concerné\s+1\u202f234\u202f567,89/); assert.match(s, /-123,45/); assert.match(s, /ZORG, Bien Un, comptes 2031/); assert.match(s, /40 % et plus/); assert.match(s, /Délai de contrôle ou de réclamation/);
    assert.equal(await p.locator('select').count(), 0, 'une seule entité : pas de filtre'); assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.textContent), 'Un écart a été constaté');
    await x.attendreVerrou(); await p.getByRole('button', { name: 'Valider malgré l’écart' }).dblclick(); await voir('Écart B'); assert.equal(x.posts.length, 1, 'double appui : un seul envoi'); await verifier(p, `${t}-2-suivant`);
    s = await x.texte(); assert.match(s, /2 \/ 5/); assert.match(s, /Non chiffré/); assert.match(s, /non calculé/); assert.doesNotMatch(s, /Montant concerné|0,00|null|undefined/); assert.equal(await p.getByRole('button', { name: 'Pas un écart' }).count(), 0, 'sûr et sans réserve');
    await appuyer('Plus tard'); await voir('Un écart est possible'); await voir(/comptes 2020-2023/); await appuyer('Pas un écart'); await voir('Un choix à connaître'); assert.equal(await p.getByRole('button', { name: 'Pas un écart' }).count(), 0); await appuyer('Valider'); await voir('Déjà corrigé'); await verifier(p, `${t}-3-corrige`); await appuyer('Valider');
    await voir('Rien d’autre à choisir'); await voir('4 choix enregistrés.'); await voir(/les cases concernées restent à prouver/); await verifier(p, `${t}-4-fin`); assert.deepEqual(await x.choix(), { A: 'valide', C: 'pas-un-ecart', D: 'valide', E: 'valide' });
    await appuyer('Choix enregistrés (4)'); await voir('Validés (3)'); await voir('Reste à faire : Écrire au service'); await voir(/pas de total en euros/); await verifier(p, `${t}-5-liste`);
    await appuyer('Annuler : Écart C'); await p.getByRole('button', { name: 'Confirmer l’annulation : Écart C' }).waitFor(); await p.locator('h1').click(); await p.getByRole('button', { name: 'Annuler : Écart C' }).waitFor(); assert.equal(x.posts.length, 4, 'appui ailleurs : désarmé');
    await appuyer('Annuler : Écart C'); await appuyer('Confirmer l’annulation : Écart C'); await voir('Annulation enregistrée'); assert.equal((await x.choix()).C, undefined); await verifier(p, `${t}-6-annule`);
    await appuyer('Retour aux écarts'); await voir('Un écart est possible'); await appuyer('Pas un écart'); await voir('Rien d’autre à choisir'); await appuyer('Revoir l’écart'); await voir('Non chiffré'); await appuyer('Valider malgré l’écart'); await voir('C’est terminé');
  } finally { await x.fin(); }
});

test('annuler par le bandeau : le choix est retiré et l’écart revient', saut, async () => {
  const x = await ouvrir([L('A'), L('B')]);
  try { await x.voir('Écart A'); await x.appuyer('Valider malgré l’écart'); await x.voir('Écart B'); await x.voir('Validé'); await x.p.evaluate(() => { const b = document.querySelector('[data-a=valide]'); if (b instanceof HTMLElement) b.click(); }); await x.p.waitForTimeout(200); assert.equal(x.posts.length, 1, 'appui trop rapide sur l’écart suivant : ignoré'); await x.appuyer('Annuler'); await x.voir('Annulation enregistrée'); await x.voir('Écart A'); assert.match(await x.texte(), /1 \/ 2/); assert.deepEqual(await x.choix(), {}); } finally { await x.fin(); }
});

test('touche Entrée tenue : un seul écart validé', saut, async () => {
  const x = await ouvrir([L('A'), L('B'), L('C')], { taille: [1440, 900] });
  try { await x.voir('Écart A'); await x.attendreVerrou(); await x.p.getByRole('button', { name: 'Valider malgré l’écart' }).focus(); for (let i = 0; i < 6; i++) await x.p.keyboard.down('Enter'); await x.p.keyboard.up('Enter'); await x.voir('Écart B'); await x.p.waitForTimeout(700); assert.equal(x.posts.length, 1);
    await x.appuyer('Choix enregistrés (1)'); await x.attendreVerrou(); await x.p.getByRole('button', { name: 'Annuler : Écart A' }).focus(); for (let i = 0; i < 12; i++) { await x.p.keyboard.down('Enter'); await x.p.waitForTimeout(80); } await x.p.keyboard.up('Enter'); await x.p.getByRole('button', { name: 'Confirmer l’annulation : Écart A' }).waitFor(); assert.equal(x.posts.length, 1, 'touche tenue : jamais confirmé tout seul'); } finally { await x.fin(); }
});

test('autre onglet ou liste changée pendant la visite : dit, état du serveur montré, rien d’écrasé', saut, async () => {
  const x = await ouvrir([L('A', { reserve: 'r' }), L('B')]);
  try {
    await x.voir('Écart A'); const v = (await x.appel('GET', undefined)).c; await x.appel('POST', R.corpsChoix(v.lignes[0], 'pas-un-ecart'));
    await x.appuyer('Valider malgré l’écart'); await x.voir('Le choix a changé depuis'); await x.voir('Écart B'); assert.deepEqual(await x.choix(), { A: 'pas-un-ecart' });
    await x.charger([L('A', { reserve: 'r' }), L('B', { montant: 500 })]); await x.appuyer('Valider malgré l’écart'); await x.voir('Cet écart a changé'); await x.voir(/5,00/); await verifier(x.p, 'liste-changee'); assert.deepEqual(await x.choix(), { A: 'pas-un-ecart' });
    await x.charger([L('A', { reserve: 'r' }), L('C')]); await x.appuyer('Valider malgré l’écart'); await x.voir('Écart retiré'); await x.voir('Écart C');
  } finally { await x.fin(); }
});

test('écart changé après le choix : revient dans la file avec la mention, sous « À revoir », et se valide de nouveau', saut, async () => {
  const a = L('A'), x = await ouvrir([L('A', { montant: 700 }), L('B')], { avant: (/** @type {any} */ sc) => sc.depot.etatEcrire(CLE_CHOIX, range(a)) });
  try {
    await x.voir('Cet écart a changé depuis votre choix'); await x.voir('Votre choix d’avant : validé.'); await x.appuyer('Choix enregistrés (1)'); await x.voir('À revoir (1)'); await x.appuyer('Retour aux écarts'); await x.voir(/7,00/);
    // réponse perdue alors que rien n'est écrit : l'ancien choix ne passe pas pour le nouveau
    x.etat.post = { avant: [502, 'x'], une: true }; await x.appuyer('Valider malgré l’écart'); await x.voir('Enregistrement non confirmé'); await x.voir(/7,00/);
    await x.appuyer('Valider malgré l’écart'); await x.voir('Écart B'); assert.match(await x.texte(), /2 \/ 2/);
  } finally { await x.fin(); }
});

test('écart retiré ou illisible après le choix : gardé sous « À revoir » et annulable ; lignes illisibles comptées', saut, async () => {
  const a = L('A'), x = await ouvrir([{ id: 'A' }, { id: 'Z' }], { avant: (/** @type {any} */ sc) => sc.depot.etatEcrire(CLE_CHOIX, range(a)) });
  try {
    await x.voir('Rien d’autre à choisir'); await x.voir(/2 lignes illisibles ne peuvent pas être montrées/); await verifier(x.p, 'illisibles'); await x.appuyer('Choix enregistrés (1)'); await x.voir(/la ligne de cet écart est illisible/); await x.charger([]); await x.p.reload(); await x.appuyer('Choix enregistrés (1)'); await x.voir(/n’est plus dans la liste/);
    await x.appuyer('Annuler : Écart A'); await x.appuyer('Confirmer l’annulation : Écart A'); await x.voir('Annulation enregistrée'); await x.voir('Aucun choix enregistré.'); await x.appuyer('Retour aux écarts'); await x.voir('Aucun écart dans la liste');
  } finally { await x.fin(); }
});

test('réponse perdue : la liste relue tranche, jamais envoyé deux fois', saut, async () => {
  const x = await ouvrir([L('A'), L('B')]);
  try {
    await x.voir('Écart A'); x.etat.post = { perdre: true, une: true }; await x.appuyer('Valider malgré l’écart'); await x.voir('Écart B'); await x.voir('Validé'); assert.equal(x.posts.length, 1);
    x.etat.post = { avant: [502, 'x'], une: true }; await x.appuyer('Valider malgré l’écart'); await x.voir('Enregistrement non confirmé'); await x.voir(/Il peut encore aboutir/); await x.voir('Écart B'); assert.doesNotMatch(await x.texte(), /pas enregistré/i); await verifier(x.p, 'non-confirme'); assert.deepEqual(await x.choix(), { A: 'valide' });
    x.etat.post = { avant: 'coupe' }; await x.appuyer('Valider malgré l’écart'); await x.voir('Enregistrement non confirmé'); await x.voir(/Il peut encore aboutir/); x.etat.post = null; assert.deepEqual(await x.choix(), { A: 'valide' });
    await x.appuyer('Choix enregistrés (1)'); x.etat.post = { perdre: true, une: true }; await x.appuyer('Annuler : Écart A'); await x.appuyer('Confirmer l’annulation : Écart A'); await x.voir('Annulation enregistrée'); assert.deepEqual(await x.choix(), {});
  } finally { await x.fin(); }
});

test('annulation perdue : choix encore là = « non confirmée » ; choix devenus illisibles = jamais « annulation enregistrée »', saut, async () => {
  const a = L('A'), x = await ouvrir([a, L('B')], { avant: (/** @type {any} */ sc) => sc.depot.etatEcrire(CLE_CHOIX, range(a)) });
  try {
    await x.voir('Écart B'); await x.appuyer('Choix enregistrés (1)'); x.etat.post = { avant: [502, 'x'], une: true }; await x.appuyer('Annuler : Écart A'); await x.appuyer('Confirmer l’annulation : Écart A'); await x.voir('Annulation non confirmée');
    await x.attendreVerrou(); await x.p.getByRole('button', { name: 'Annuler : Écart A' }).click(); await x.depot.etatEcrire(CLE_CHOIX, { version: 'x' }); await x.appuyer('Confirmer l’annulation : Écart A'); await x.voir('Pas enregistré'); await x.voir(/choix enregistrés sont illisibles/); assert.doesNotMatch(await x.texte(), /Annulation enregistrée/);
    await x.appuyer('Retour aux écarts'); await x.voir('Liste indisponible'); await x.p.getByRole('button', { name: 'Retour aux papiers' }).waitFor(); await x.depot.etatEcrire(CLE_CHOIX, range(a)); await x.appuyer('Réessayer'); await x.voir('Écart B');
  } finally { await x.fin(); }
});

test('enregistré, puis changé ailleurs avant la relecture : « Le choix a changé depuis »', saut, async () => {
  const x = await ouvrir([L('A', { reserve: 'r' }), L('B')]), g = /** @type {(() => void)[]} */ ([]);
  try {
    await x.voir('Écart A'); x.etat.post = { retenir: g, une: true }; await x.appuyer('Valider malgré l’écart'); while (!g.length) await x.p.waitForTimeout(50);
    const v = (await x.appel('GET', undefined)).c; await x.appel('POST', R.corpsChoix(v.lignes[0], 'pas-un-ecart')); g[0](); await x.voir('Le choix a changé depuis'); await x.voir('Écart B'); assert.deepEqual(await x.choix(), { A: 'pas-un-ecart' });
  } finally { await x.fin(); }
});

test('envoi muet 21 s : « il peut encore aboutir » ; arrivé après coup : liste relue, message ancien retiré, écran du moment gardé', saut, async () => {
  const x = await ouvrir([L('A'), L('B'), L('C')], { horloge: true }), t = /** @type {(() => void)[]} */ ([]);
  try {
    await x.voir('Écart A'); x.etat.post = { tenir: t, une: true }; await x.appuyer('Valider malgré l’écart'); await x.muet(); await x.voir('Enregistrement non confirmé'); await x.voir(/peut encore aboutir/); await x.voir('Écart A');
    await x.appuyer('Plus tard'); await x.voir('Écart B'); t[0](); await x.p.waitForFunction(() => /Choix enregistrés \(1\)/.test(document.body.innerText)); await x.voir('Écart B'); assert.deepEqual(await x.choix(), { A: 'valide' }); assert.equal(x.posts.length, 1);
    // la réponse tardive porte sur l'écart affiché : dit, puis le suivant
    x.etat.post = { tenir: t, une: true }; await x.appuyer('Valider malgré l’écart'); await x.muet(); await x.voir('Enregistrement non confirmé'); t[1](); await x.voir('Un choix est enregistré pour cet écart.'); await x.voir('Écart C'); assert.doesNotMatch(await x.texte(), /non confirmé/);
  } finally { await x.fin(); }
});

test('réponse arrivée pendant la relecture : la liste est lue de nouveau avant de conclure, pour cet envoi ou pour un autre', saut, async () => {
  const x = await ouvrir([L('A'), L('B'), L('C'), L('D')], { horloge: true }), t = /** @type {(() => void)[]} */ ([]), g = /** @type {(() => void)[]} */ ([]);
  const plein = async (/** @type {number} */ n) => { while (g.length < n) await x.p.waitForTimeout(50); };
  try {
    // la relecture (d'avant l'écriture) est tenue ; l'écriture et sa réponse arrivent ; puis la relecture
    await x.voir('Écart A'); x.etat.post = { tenir: t, une: true }; await x.appuyer('Valider malgré l’écart'); x.etat.get = { retenir: g, une: true }; await x.muet(); await plein(1); t[0](); await x.p.waitForTimeout(400); g[0](); await x.voir('Écart B'); await x.voir('Validé'); assert.doesNotMatch(await x.texte(), /non confirmé/);
    x.etat.post = { tenir: t, une: true }; await x.appuyer('Valider malgré l’écart'); await x.muet(); await x.voir('Enregistrement non confirmé'); await x.appuyer('Plus tard'); await x.voir('Écart C');
    x.etat.get = { retenir: g, une: true }; await x.appuyer('Valider malgré l’écart'); await plein(2); t[1](); await x.p.waitForTimeout(400); g[1](); await x.voir('Écart D'); await x.voir('Choix enregistrés (3)');
  } finally { await x.fin(); }
});

test('réponse tardive : un refus retire l’ancien message ; un choix annulé ailleurs n’est plus proposé à « Annuler »', saut, async () => {
  const x = await ouvrir([L('A'), L('B'), L('C')], { horloge: true }), t = /** @type {(() => void)[]} */ ([]);
  try {
    await x.voir('Écart A'); x.etat.post = { tenir: t, refuser: [423, { ok: false, code: 'sauvegarde' }], une: true }; await x.appuyer('Valider malgré l’écart'); await x.muet(); await x.voir('Enregistrement non confirmé'); const n = x.etat.lectures; t[0](); await x.p.getByText('Enregistrement non confirmé').waitFor({ state: 'detached' }); while (x.etat.lectures === n) await x.p.waitForTimeout(50); await x.voir('Écart A'); assert.doesNotMatch(await x.texte(), /a changé/);
    x.etat.post = { tenir: t, une: true }; await x.appuyer('Valider malgré l’écart'); await x.muet(); await x.voir('Enregistrement non confirmé'); await x.appuyer('Plus tard'); await x.voir('Écart B'); await x.appuyer('Valider malgré l’écart'); await x.voir('Écart C'); await x.p.locator('.ann').waitFor();
    const v = (await x.appel('GET', undefined)).c; await x.appel('POST', R.corpsAnnuler('B', v.lignes[1].choix)); t[1](); await x.p.locator('.ann').waitFor({ state: 'detached' });
  } finally { await x.fin(); }
});

test('envoi muet, puis connexion coupée : le doute reste dit après la relecture ; choix redevenu « à revoir » jamais dit enregistré', saut, async () => {
  const a = L('A'), x = await ouvrir([L('A', { montant: 700 }), L('B')], { horloge: true, avant: (/** @type {any} */ sc) => sc.depot.etatEcrire(CLE_CHOIX, range(a)) }), t = /** @type {(() => void)[]} */ ([]);
  try {
    await x.voir(/7,00/); x.etat.post = { tenir: t, couper: true }; await x.appuyer('Valider malgré l’écart'); await x.muet(); await x.voir('Enregistrement non confirmé'); await x.charger([L('A', { montant: 900 }), L('B')]);
    let n = x.etat.lectures; while (x.etat.lectures === n) { for (const f of t.splice(0)) f(); await x.p.waitForTimeout(50); } await x.voir(/9,00/); await x.voir('La liste a changé'); await x.voir('Votre choix d’avant : validé.'); assert.doesNotMatch(await x.texte(), /Un choix est enregistré/);
    await x.appuyer('Valider malgré l’écart'); await x.muet(); await x.voir('Enregistrement non confirmé'); n = x.etat.lectures; while (x.etat.lectures === n) { for (const f of t.splice(0)) f(); await x.p.waitForTimeout(50); } await x.p.waitForTimeout(300); await x.voir(/peut encore aboutir/);
  } finally { await x.fin(); }
});

test('annulation tardive depuis l’écran de fin : l’écart revient, « C’est terminé » ne reste pas', saut, async () => {
  const x = await ouvrir([L('A')], { horloge: true }), t = /** @type {(() => void)[]} */ ([]);
  try {
    await x.voir('Écart A'); await x.appuyer('Valider malgré l’écart'); await x.voir('C’est terminé'); await x.appuyer('Choix enregistrés (1)'); await x.voir('Validés (1)'); x.etat.post = { tenir: t, une: true }; await x.appuyer('Annuler : Écart A'); await x.appuyer('Confirmer l’annulation : Écart A'); await x.muet(); await x.voir('Annulation non confirmée'); await x.voir(/Elle peut encore aboutir/);
    await x.appuyer('Retour aux écarts'); await x.voir('C’est terminé'); t[0](); await x.voir('Un écart a été constaté'); assert.doesNotMatch(await x.texte(), /C’est terminé/); assert.deepEqual(await x.choix(), {});
  } finally { await x.fin(); }
});

test('« Plus tard » pendant une relecture tardive : l’écart suivant, sans fausse alerte', saut, async () => {
  const x = await ouvrir([L('A'), L('B')], { horloge: true }), t = /** @type {(() => void)[]} */ ([]), g = /** @type {(() => void)[]} */ ([]);
  try {
    await x.voir('Écart A'); x.etat.post = { tenir: t, refuser: [423, { ok: false, code: 'sauvegarde' }], une: true }; await x.appuyer('Valider malgré l’écart'); await x.muet(); await x.voir('Enregistrement non confirmé'); x.etat.get = { retenir: g, une: true }; t[0](); while (!g.length) await x.p.waitForTimeout(50);
    await x.appuyer('Plus tard'); await x.voir('Écart B'); g[0](); await x.p.waitForTimeout(300); await x.voir('Écart B'); assert.doesNotMatch(await x.texte(), /a changé/);
  } finally { await x.fin(); }
});

test('filtre par entité : adresse en minuscules, compteur de l’entité, fin qui dit ce qui reste ailleurs ; entité inconnue dite', saut, async () => {
  const x = await ouvrir([L('A'), L('B', { entite: 'Fizz' }), L('C', { entite: 'Fizz' })], { suite: '?e=fizz&an=2031' });
  try {
    await x.voir('Écart B'); assert.match(await x.texte(), /1 \/ 2/); assert.equal(await x.p.locator('select').inputValue(), 'Fizz'); await verifier(x.p, 'filtre'); for (const s of ['Écart B', 'Écart C']) { await x.voir(s); await x.appuyer('Valider malgré l’écart'); }
    await x.voir('Terminé pour Fizz'); await x.voir('Reste 1 écart à voir pour les autres entités.'); await x.appuyer('Voir les autres entités'); await x.voir('Écart A'); await x.p.locator('select').selectOption('Fizz'); await x.voir('Terminé pour Fizz');
    await x.p.goto(x.url.replace('fizz', 'autre')); await x.voir('Aucun écart pour cette entité'); await verifier(x.p, 'entite-inconnue'); await x.p.locator('select').selectOption('ZORG'); await x.voir('Écart A');
    await x.p.goto(x.url); await x.voir('Terminé pour Fizz'); await x.appuyer('Retour aux papiers'); await x.voir('ailleurs'); assert.match(x.p.url(), /\/compta\?e=fizz&o=2&an=2031$/);
  } finally { await x.fin(); }
});

test('lecture en panne, coupée, illisible ou muette : dit, « Réessayer » reprend, jamais « aucun écart » ; liste pas chargée dite', saut, async () => {
  const x = await ouvrir(null, { horloge: true, suite: '?e=zorg' });
  try {
    await x.voir('La liste des écarts n’est pas encore chargée.'); assert.equal(await x.p.locator('select').count(), 0); await verifier(x.p, 'pas-chargee'); await x.charger([L('A')]);
    for (const p of [[503, { message: 'La base ne répond pas.' }], [200, ''], [200, { code: null }], 'coupe']) { x.etat.get = { avant: p }; await x.p.reload(); await x.voir(/La liste n’a pas pu être lue/); await x.p.getByRole('link', { name: 'Retour aux papiers' }).waitFor(); assert.doesNotMatch(await x.texte(), /Aucun écart/); }
    x.etat.get = { tenir: [] }; await x.p.reload(); await x.muet(); await x.voir(/trop de temps/); x.etat.get = null; await x.p.getByRole('button', { name: 'Réessayer' }).click(); await x.voir('Écart A');
  } finally { await x.fin(); }
});

test('relecture en panne après un envoi : le choix est contrôlé dès que la liste est lue ; sauvegarde en retard : « Pas enregistré »', saut, async () => {
  const x = await ouvrir([L('A'), L('B')]);
  try {
    await x.voir('Écart A'); x.etat.get = { avant: [503, {}] }; await x.appuyer('Valider malgré l’écart'); await x.voir(/sera contrôlé dès que la liste sera lue/); x.etat.get = null; await x.p.getByRole('button', { name: 'Réessayer' }).click(); await x.voir('Écart B'); await x.voir('Validé'); assert.equal(x.posts.length, 1);
    for (const [n, code, mot] of /** @type {[number, string, string][]} */ ([[423, 'sauvegarde', 'Pas enregistré'], [503, 'occupe', 'Pas enregistré'], [503, 'ecriture-ratee', 'Enregistrement non confirmé']])) { x.etat.post = { avant: [n, { ok: false, code }], une: true }; await x.appuyer('Valider malgré l’écart'); await x.voir(mot); await x.voir('Écart B'); }
  } finally { await x.fin(); }
});

test('session finie pendant la visite : « Reconnectez-vous », rien de dit enregistré', saut, async () => {
  const x = await ouvrir([L('A')]);
  try { await x.voir('Écart A'); x.etat.post = x.etat.get = { avant: [401, { code: 'login' }] }; await x.appuyer('Valider malgré l’écart'); await x.voir(/Reconnectez-vous/); assert.doesNotMatch(await x.texte(), /enregistré/i); assert.deepEqual(await x.choix(), {}); } finally { await x.fin(); }
});
