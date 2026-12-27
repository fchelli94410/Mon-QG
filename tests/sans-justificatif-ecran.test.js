// Lot SJ-3 : écran « Justificatifs manquants » : règles pures, puis l'écran dans Chromium sur trois tailles, branché sur la vraie route
// (api/_compta_sans_justificatif.js) et un monde inventé (tests/monde-sans-justificatif.js). Sans Chromium, sauté ici, refusé en recette.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import '../public/sans-justificatif-regles.js';
import '../public/compta-mal-lus.js';
import { CLES } from '../api/_compta_journal_lmnp.js';
import { papiersAttendus } from '../compta/preuves/papiers-attendus.js';
import { TOTAUX_NON_SURS } from '../compta/preuves/sans-justificatif-liste.js';
import { AN, BIENS, CFG, D, IMPOT, LE, P, PLAFOND, SANS_PLAFOND, TOUTES, idDe, immeubles, monde } from './monde-sans-justificatif.js';

const require = createRequire(import.meta.url), R = /** @type {any} */ (globalThis).SansJustificatif;
let chromium = /** @type {any} */ (null);
try { chromium = require('playwright').chromium; } catch { /* pas de navigateur ici */ }
const saut = { skip: chromium ? false : 'Chromium absent' };
const lire = (/** @type {string} */ f) => readFile(new URL('../' + f, import.meta.url), 'utf8');

const NB = '\u00a0', RIEN = { le: LE, mails: 'rien', documents: 'rien' };
const dep = (/** @type {any} */ o = {}) => ({ id: 'x', date: '2031-03-10', date_achat: null, montant: -3490, libelle: 'ZORGLUB', bien: null, logement_id: null, code: null, refus_compter: null, natures: TOUTES, recherche: RIEN, ...o });
const vueDe = (/** @type {any} */ o = {}) => ({ an: AN, a_jour: true, code: null, limites: [], reserves: [], depenses: [dep()], decisions: [], charges: { prouve: 1000, sans_justificatif: 3490, a_prouver: 500, total: 4990 }, attente: null,
  biens: [{ id: 'b1', nom: 'Bien Un' }, { id: 'b2', nom: 'Bien Deux' }], natures: CFG.sans_justificatif.natures.map((/** @type {any} */ n) => ({ id: n.id, lib: n.lib })), papiers_attendus: [], ...o });

test('montants, dates et réponse lisible : une forme inattendue n’est jamais « rien à valider »', () => {
  assert.deepEqual([R.eur(3490), R.eur(-5), R.eur(123456)], [`34,90${NB}€`, `-0,05${NB}€`, `1\u202f234,56${NB}€`]);
  assert.equal(R.dateFr('2031-02-01'), '1er février 2031');
  assert.deepEqual([R.dateCourte('2031-12-23T23:30:00Z', '2031-12-25'), R.dateCourte('2031-12-23T01:00:00Z', '2032-01-02'), R.dateCourte(null, '2031-01-01'), R.dateCourte('zz', '')], ['24 déc.', '23 déc. 2031', '', ''], 'jour de Paris');
  assert.ok(R.lire(vueDe(), AN));
  for (const j of [null, [], {}, '', vueDe({ an: AN + 1 }), vueDe({ depenses: undefined }), vueDe({ depenses: null }), vueDe({ depenses: 'x' }), vueDe({ depenses: [{}] }), vueDe({ depenses: [dep({ montant: '3' })] }), vueDe({ depenses: [dep({ recherche: null })] }), vueDe({ biens: null }), vueDe({ decisions: undefined })]) assert.equal(R.lire(j, AN), null, JSON.stringify(j));
  assert.ok(R.lire(vueDe({ a_jour: false, code: 'pas-calcule', depenses: null, charges: null }), AN));
});

test('toutes les raisons du serveur ont leurs mots ; un code nouveau se dit « à vérifier », jamais tel quel', async () => {
  const juge = await lire('compta/preuves/sans-justificatif.js'), ecran = await lire('compta/preuves/sans-justificatif-liste.js'), journal = await lire('compta/preuves/journal-lmnp.js');
  const codes = new Set([...juge.matchAll(/return '([a-z-]+)'/g), ...juge.matchAll(/\? '([a-z-]+)' : (?:null|douteux)/g), ...juge.matchAll(/code: '([a-z-]+)'/g), ...ecran.slice(ecran.indexOf('function composerDecision')).matchAll(/code: '([a-z-]+)'/g)].map((m) => m[1]).filter((c) => !['a-recalculer', 'totaux-non-surs'].includes(c)));
  assert.ok(codes.size > 15, [...codes].join(' '));
  assert.deepEqual([...codes].filter((c) => R.raison(c) === 'à vérifier'), []);
  const etats = [...ecran.slice(ecran.indexOf('function etatDuJournal'), ecran.indexOf('résultat rangé par le robot')).matchAll(/non\('([a-z-]+)'/g)].map((m) => m[1]);
  assert.ok(etats.length > 7); assert.deepEqual(etats.filter((c) => !Object.hasOwn(R.ETATS, c)), []);
  const reserves = [...journal.matchAll(/\bsi\([^;]*?, '([a-z-]+)'/g)].map((m) => m[1]).filter((c) => !TOTAUX_NON_SURS.includes(c) && c !== 'sans-justificatif');
  assert.ok(reserves.length > 8); assert.deepEqual(reserves.filter((c) => !Object.hasOwn(R.RESERVES, c)), []);
  assert.equal(R.raison('zz-nouveau'), 'à vérifier'); assert.equal(R.raison('constructor'), 'à vérifier'); assert.match(R.etat('zz-nouveau'), /à vérifier/);
  assert.deepEqual(R.reserves([{ code: 'zz' }, { code: 'yy' }, { code: 'sans-justificatif' }]), ['un autre point est à vérifier']);
  for (const t of [...Object.values(R.RAISONS), ...Object.values(R.ETATS), ...Object.values(R.RESERVES)]) assert.doesNotMatch(t, /(?<![a-zà-ÿ])(tu|ton|ta|tes|toi)(?![a-zà-ÿ])|j’assume|demain/i);
});

test('file, recherche et logement : rien de deviné', () => {
  const v = vueDe({ depenses: [dep(), dep({ id: 'y' }), dep({ id: 'z', code: 'papier-possible' })] });
  assert.deepEqual([R.file(v, new Set(['x'])).map((/** @type {any} */ d) => d.id), R.aVerifier(v).map((/** @type {any} */ d) => d.id)], [['y'], ['z']]);
  const dits = (/** @type {any} */ r) => R.recherche(dep({ recherche: { ...RIEN, ...r } }), '2031-12-31').slice(0, 2).map((/** @type {any} */ x) => x[1]);
  assert.deepEqual(dits({}), ['rien, le 31 déc.', 'rien, le 31 déc.']);
  assert.deepEqual(dits({ documents: 'possible', mails: 'montant-trouve' }), ['un document possible, le 31 déc.', 'un mail au même montant, le 31 déc.']);
  assert.deepEqual(dits({ documents: 'pas-tous-lus', mails: 'pas-finie' }), ['pas tous lus, le 31 déc.', 'pas finie, le 31 déc.']);
  assert.deepEqual(dits({ le: null, documents: 'pas-faite', mails: 'pas-faite' }), ['pas encore faite', 'pas encore faite']);
  assert.deepEqual(dits({ documents: 'nouveau', mails: 'zz' }), ['à vérifier, le 31 déc.', 'à vérifier, le 31 déc.']);
  assert.equal(R.sous(v, dep()), 'Payé le 10 mars 2031');
  assert.equal(R.sous(v, dep({ date_achat: '2031-02-28', bien: 'bien-un', logement_id: 'b1' })), 'Achat du 28 février 2031, payé le 10 mars 2031, Bien Un');
  assert.equal(R.libelle({ libelle: ' ' }), 'Paiement sans libellé');
});

test('questions : logement connu choisi, un seul logement jamais coché, non reconnu ou aucun = pas de validation ; natures du serveur', () => {
  const v = vueDe(), q = (/** @type {any} */ o, w = v) => R.questions(w, dep(o));
  assert.deepEqual([q({}).biens.length, q({}).choisi, q({}).refus], [2, null, null]);
  assert.deepEqual([q({ bien: 'le-b-1', logement_id: 'b1' }).biens.map((/** @type {any} */ b) => b.id), q({ bien: 'le-b-1', logement_id: 'b1' }).choisi], [['b1'], 'b1']);
  assert.match(q({ bien: 'parti' }).refus, /non reconnu/); assert.match(q({ bien: 'Commun', logement_id: 'commun' }).refus, /non reconnu/);
  assert.equal(q({}, vueDe({ biens: [v.biens[0]] })).choisi, null); assert.match(q({}, vueDe({ biens: [] })).refus, /Aucun logement/);
  assert.deepEqual(q({ natures: SANS_PLAFOND }).natures.map((/** @type {any} */ n) => n.id), SANS_PLAFOND);
  const s = { bien: 'b1', nature: 'internet', annee: 'ouverte' };
  assert.equal(R.pret(v, dep(), s), true);
  for (const x of [{ bien: null }, { nature: null }, { nature: 'meuble' }, { annee: null }, { annee: 'autre' }, { bien: 'commun' }]) assert.equal(R.pret(v, dep(), { ...s, ...x }), false, JSON.stringify(x));
  assert.deepEqual([R.manque(v, dep(), { bien: null, nature: null, annee: null }), R.manque(v, dep(), { ...s, annee: 'autre' })], [['le logement', 'la nature', 'l’année'], []]);
  assert.equal(R.pret(v, dep({ bien: 'parti' }), s), false); assert.equal(R.pret(v, dep({ refus_compter: 'part-privee' }), s), false);
  assert.match(R.refusValider(dep({ recherche: { ...RIEN, mails: 'pas-faite' } })), /pas encore faite/); assert.equal(R.refusValider(dep({ recherche: { ...RIEN, mails: 'pas-finie', documents: 'pas-tous-lus' } })), null);
  assert.deepEqual(R.corpsChoix(AN, dep(), s), { an: AN, ligne: 'x', choix: 'compter', bien: 'b1', nature: 'internet', annee_charge: AN, vu: RIEN });
  assert.deepEqual(R.corpsChoix(AN, dep({ recherche: { le: null, mails: 'pas-faite', documents: 'possible' } }), null), { an: AN, ligne: 'x', choix: 'ne-pas-compter', vu: { le: null, mails: 'pas-faite', documents: 'possible' } });
  assert.deepEqual(R.corpsAnnuler(AN, 'x'), { an: AN, ligne: 'x', annuler: true });
});

test('totaux : trois chiffres seulement à jour ; sinon une phrase, jamais 0 ; groupes et mentions', () => {
  const dec = (/** @type {string} */ id, /** @type {any} */ o = {}) => ({ id, libelle: id, montant: -3490, choix: 'compter', bien: 'b1', nature: 'internet', le: LE, recherche: RIEN, recherche_du_jour: RIEN, etat: 'comptee', code: null, ...o });
  const v = vueDe({ decisions: [dec('a'), dec('b', { recherche_du_jour: { ...RIEN, mails: 'montant-trouve' } }), dec('c', { etat: 'pas-comptee', choix: 'ne-pas-compter', bien: null, nature: null }), dec('d', { etat: 'pas-calculee' }), dec('e', { etat: 'refusee', code: 'papier-retrouve' }), dec('f', { etat: 'zz' })] });
  assert.deepEqual(R.totaux(v), { phrase: null, nombre: 2, sans: 3490, prouve: 1000, deux: 4490, reste: 500 });
  assert.equal(R.totaux(vueDe({ charges: { prouve: -200, sans_justificatif: 100, a_prouver: 0, total: -100 } })).deux, -100);
  assert.match(R.totaux(vueDe({ charges: null })).phrase, /à vérifier/);
  for (const [code, mot] of [['choix-a-calculer', /ils seront refaits au prochain calcul/], ['appli-mise-a-jour', /mise à jour.*refaits au prochain calcul/], ['totaux-non-surs', /d’autres points des comptes/], ['pas-calcule', /pas encore calculés/], ['a-recalculer', /recalculés/], ['journal-en-erreur', /échoué/]]) assert.match(R.totaux(vueDe({ a_jour: false, code, charges: null })).phrase, mot);
  assert.doesNotMatch(R.etat('totaux-non-surs'), /prochain calcul/);
  const g = R.groupes(v, '2031-12-31');
  assert.deepEqual(g.map((/** @type {any} */ x) => [x.titre, x.lignes.length]), [['Compté, sans justificatif', 2], ['Pas encore calculé', 1], ['Pas compté', 1], ['À revoir', 2]]);
  assert.equal(g[0].lignes[0].sous, 'Bien Un, Internet, téléphone, validé le 31 déc.'); assert.match(g[0].lignes[1].note, /trouvé depuis/); assert.equal(R.trouveDepuis({ recherche: { ...RIEN, mails: 'montant-trouve' }, recherche_du_jour: { ...RIEN, mails: 'montant-trouve' } }), false, 'déjà vu au moment du choix'); assert.equal(g[0].lignes[0].note, '');
  assert.match(g[1].lignes[0].sous, /^à compter/); assert.equal(g[2].lignes[0].sous, 'noté le 31 déc.');
  assert.deepEqual(g[3].lignes.map((/** @type {any} */ l) => l.note), ['À revoir : un justificatif a été trouvé.', 'À revoir : à vérifier.']);
});

test('réponse à un envoi : enregistré, refusé, pas enregistré, ou non confirmé ; jamais l’un pour l’autre', () => {
  const t = (/** @type {number} */ s, /** @type {any} */ j) => R.reponse(s, j);
  assert.equal(t(200, { ok: true, deja: true }).type, 'ok'); assert.equal(t(200, {}).type, 'incertain'); assert.equal(t(200, null).type, 'incertain');
  assert.equal(t(401, {}).type, 'login'); assert.equal(t(0, null).type, 'incertain'); assert.equal(t(502, null).type, 'incertain'); assert.equal(t(503, null).type, 'incertain', 'passerelle, pas notre route');
  for (const [n, code] of /** @type {[number, string][]} */ ([[503, 'lecture-ratee'], [503, 'ecriture-ratee'], [500, 'erreur'], [503, 'zz']])) assert.equal(t(n, { ok: false, code, message: 'rien n’est enregistré' }).type, 'incertain', `${code} : la base a pu écrire`);
  assert.equal(t(503, { ok: false, code: 'occupe', message: 'M' }).texte, 'M'); assert.equal(t(423, { code: 'sauvegarde', message: 'S' }).titre, 'Pas enregistré');
  assert.equal(t(400, { code: 'a-regarder' }).titre, 'La liste a changé'); assert.equal(t(409, { code: 'a-recalculer' }).titre, 'La liste a changé'); assert.equal(t(400, { code: 'part-privee' }).titre, 'Choix refusé'); assert.equal(t(400, null).type, 'incertain');
  assert.equal(R.douter(t(200, { ok: true })).type, 'ok');
  for (const r of [t(423, { code: 'sauvegarde', message: 'rien n’est enregistré' }), t(400, { code: 'a-regarder' }), t(401, {}), t(0, null)]) { const d = R.douter(r); assert.equal(d.type, 'incertain'); assert.doesNotMatch(d.titre + d.texte, /rien n’est|pas enregistré|refusé/i); }
});

test('le serveur dit quel logement des réglages nomme la ligne, écrit autrement ou non ; inconnu = null', async () => {
  const m = await monde({ lignes: [P(1, -3490, { bien: 'BIEN-UN' }), P(2, -3491, { bien: 'bien un studio' }), P(3, -3492), P(4, -3493, { bien: 'parti' })] }), v = await m.vue(), de = (/** @type {number} */ r) => v.depenses.find((/** @type {any} */ d) => d.id === idDe(r));
  assert.deepEqual([1, 2, 3, 4].map((r) => [de(r).logement_id, de(r).bien]), [['b1', 'BIEN-UN'], ['b1', 'bien un studio'], [null, null], [null, 'parti']]);
  assert.equal(de(4).refus_compter, 'logement-a-dire');
});

test('onglet Papiers : ligne d’entrée avec l’année, sans nombre ; absente pour une société ou sans année', async () => {
  const V = /** @type {any} */ (globalThis).ComptaVues, ui = { COUL: { gris: ['a', 'b'] }, row: (/** @type {any[]} */ ...a) => a.join('|') };
  assert.match(V.sansJustificatif(AN, ui), new RegExp(`href="/sans-justificatif\\?an=${AN}".*Justificatifs manquants ${AN}`)); assert.equal(V.sansJustificatif('', ui), ''); assert.equal(V.sansJustificatif('"><i>', ui), '');
  assert.match(await lire('public/compta-papiers.js'), /ent\.id === 'lmnp' && racine\.ComptaVues\.sansJustificatif/);
});

// ——— l'écran, dans Chromium
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' });
/** serveur local : vrais fichiers, vraie route ; etat : pannes à jouer */
async function scene(/** @type {any} */ o = {}) {
  const m = await monde(o), posts = /** @type {any[]} */ ([]), etat = /** @type {any} */ ({ get: null, post: null, lectures: 0 });
  const s = http.createServer(async (req, res) => {
    const u = new URL(String(req.url), 'http://x'), rendre = (/** @type {number} */ n, /** @type {any} */ c, type = 'application/json') => { res.writeHead(n, { 'Content-Type': type }); res.end(typeof c === 'string' ? c : JSON.stringify(c)); };
    try {
      if (u.pathname === '/api/home') {
        const poste = req.method === 'POST', panne = poste ? etat.post : etat.get; let b = '';
        if (poste) { for await (const x of req) b += x; posts.push(JSON.parse(b)); } else etat.lectures++;
        if (panne && panne.avant) { const p = panne.avant; if (panne.une) { if (poste) etat.post = null; else etat.get = null; } if (p === 'coupe') return req.socket.destroy(); return rendre(p[0], p[1], p[2]); }
        if (panne && panne.tenir) { if (panne.une) { if (poste) etat.post = null; else etat.get = null; } await new Promise((ok) => { panne.tenir.push(() => ok(null)); }); } // retenue AVANT la route
        const requete = { url: req.url, method: req.method, headers: {}, ...(poste ? { body: JSON.parse(b) } : {}) };
        const r = await m.appel(requete, { isLoggedIn: () => true, porte: async () => {}, maintenant: () => '2032-01-05T10:00:00.000Z', ...(o.reglages || {}) });
        if (panne && panne.retenir) await new Promise((ok) => { panne.retenir.push(() => ok(null)); });
        if (panne && panne.perdre) { if (panne.une) etat.post = null; return req.socket.destroy(); }
        return rendre(r.s, r.c);
      }
      const f = u.pathname === '/sans-justificatif' ? '/sans-justificatif.html' : u.pathname;
      if (f === '/' || f === '/compta') return rendre(200, '<p>ailleurs</p>', 'text/html');
      return rendre(200, await readFile(new URL('../public' + f, import.meta.url), 'utf8'), TYPES[f.slice(f.lastIndexOf('.'))]);
    } catch (e) { return rendre(404, String(e), 'text/plain'); }
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(null)));
  return { m, s, posts, etat, url: `http://127.0.0.1:${/** @type {any} */ (s.address()).port}/sans-justificatif?an=${AN}` };
}
/** @type {any} */ let nav;
before(async () => { if (chromium) nav = await chromium.launch(); });
after(async () => { if (nav) await nav.close(); });

/** ouvre l'écran ; horloge : true = temps commandé par le test */
async function ouvrir(/** @type {any} */ o = {}, [l, h] = [390, 844], horloge = false) {
  const sc = await scene(o), ctx = await nav.newContext({ viewport: { width: l, height: h }, deviceScaleFactor: process.env.CAPTURES ? 2 : 1, isMobile: l < 700, hasTouch: l < 700, locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await ctx.newPage(), erreurs = /** @type {string[]} */ ([]);
  p.setDefaultTimeout(8000); p.on('pageerror', (/** @type {Error} */ e) => erreurs.push(e.message));
  if (horloge) await p.clock.install();
  if (o.avant) o.avant(sc);
  await p.goto(sc.url, { waitUntil: 'domcontentloaded' });
  const attendreVerrou = () => (horloge ? p.clock.fastForward(700) : p.waitForTimeout(650));
  const appuyer = async (/** @type {string} */ nom, exact = true) => { await attendreVerrou(); await p.getByRole('button', { name: nom, exact }).click(); };
  const voir = (/** @type {string | RegExp} */ t) => p.getByText(t).first().waitFor();
  return { ...sc, p, appuyer, voir, attendreVerrou, texte: () => p.locator('#app').innerText(), fin: async () => { await ctx.close(); sc.s.closeAllConnections(); sc.s.close(); assert.deepEqual(erreurs, []); } };
}
/** rien ne déborde ni ne se recouvre ; boutons entiers, assez grands et visibles */
const verifier = async (/** @type {any} */ p, /** @type {string} */ nom) => {
  const pbs = await p.evaluate(() => {
    const l = [], r = (/** @type {Element} */ e) => e.getBoundingClientRect(), bas = document.querySelector('.bas'), q = document.querySelector('.q,.fin');
    if (document.documentElement.scrollWidth > innerWidth) l.push('déborde en largeur');
    if (bas && (r(bas).bottom > innerHeight + 1 || r(bas).top < 0)) l.push('boutons du bas hors de l’écran');
    if (bas && q && r(q).bottom > r(bas).top + 1) l.push('le bas recouvre le milieu');
    if (q && r(q).height < 120) l.push(`milieu trop petit (${Math.round(r(q).height)})`);
    for (const b of document.querySelectorAll('button')) { if (r(b).height < 44) l.push(`bouton trop petit : ${b.textContent}`); if (b.scrollWidth > b.clientWidth + 1) l.push(`texte coupé : ${b.textContent}`); }
    for (const e of document.querySelectorAll('.bas button')) for (const f of document.querySelectorAll('.bas button')) if (e !== f && r(e).left < r(f).right - 1 && r(f).left < r(e).right - 1 && r(e).top < r(f).bottom - 1 && r(f).top < r(e).bottom - 1) l.push(`${e.textContent} recouvre ${f.textContent}`);
    return l;
  });
  assert.deepEqual(pbs, [], nom);
  if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/${nom}.png` });
};
const LONG = 'ZORGLUB <b>GRAS</b> & "CIE" <img src=x onerror=window.pirate=1> PAIEMENT TRÈS LONG AVEC BEAUCOUP DE MOTS POUR DEUX LIGNES AU PLUS';

for (const [l, h] of [[390, 844], [360, 640], [1440, 900]]) test(`écran ${l} × ${h} : carte, choix, liste, plus tard, calcul de la nuit, annulation`, saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -9900, { libelle: LONG }), P(2, -3490, { bien: 'bien-un' }), P(3, -1250), P(4, -800, { regle: IMPOT }), P(5, -700, { verdict: { pieces: ['p'] } })] }, [l, h]), { p, appuyer, voir, posts, m } = x, t = `${l}x${h}`;
  try {
    await voir('Justificatif disponible ?'); await verifier(p, `${t}-1-depense`);
    let s = await x.texte();
    assert.match(s, /1 \/ 3/); assert.match(s, /99,00/); assert.match(s, /<b>GRAS<\/b>/); assert.match(s, /Payé le 10 mars 2031/); assert.match(s, /Mails\s+rien, le 31 déc/); assert.match(s, /l’administration fiscale peut la refuser/);
    assert.equal(await p.evaluate(() => /** @type {any} */ (window).pirate), undefined);
    await appuyer('Valider sans justificatif'); await voir('Logement concerné'); await verifier(p, `${t}-2-choix`);
    assert.equal(await p.locator('.puce[aria-pressed=true]').count(), 0, 'rien de coché d’avance');
    const valider = p.getByRole('button', { name: 'Valider sans justificatif' });
    assert.equal(await valider.isDisabled(), true);
    for (const b of ['Bien Deux', 'Internet, téléphone']) await appuyer(b);
    assert.equal(await valider.isDisabled(), true, 'l’année manque'); await voir('À préciser : l’année.');
    await appuyer('Une autre année'); await voir(`Seule une dépense de ${AN} peut être validée ici.`); assert.equal(await valider.isDisabled(), true);
    await appuyer(String(AN)); assert.equal(await valider.isDisabled(), false); await p.locator('.bas .aide').getByText('En cas de contrôle').waitFor(); await verifier(p, `${t}-3-pret`);
    await x.attendreVerrou(); await valider.dblclick(); // double appui : un seul envoi
    await voir('34,90'); await verifier(p, `${t}-4-suivante`);
    assert.equal(posts.length, 1); assert.deepEqual([posts[0].ligne, posts[0].bien, posts[0].nature, posts[0].annee_charge, posts[0].vu], [idDe(1), 'b2', 'internet', AN, RIEN]);
    s = await x.texte(); assert.match(s, /2 \/ 3/); assert.match(s, /Sans justificatif\s+ZORGLUB/); assert.match(s, /Bien Un/);
    await appuyer('Valider sans justificatif'); await voir('Logement concerné');
    assert.deepEqual(await p.locator('.puce[data-c=bien]').allInnerTexts(), ['Bien Un'], 'logement de la ligne seul'); assert.equal(await p.locator('.puce[data-c=bien]').getAttribute('aria-pressed'), 'true');
    await appuyer('Perso ou inconnu'); await voir('12,50'); assert.equal(posts[1].choix, 'ne-pas-compter'); assert.equal(posts[1].bien, undefined);
    await appuyer('Plus tard'); await voir('1 autre dépense ne peut pas être validée sans justificatif.'); await verifier(p, `${t}-5-fin-et-autres`); await appuyer('Autres dépenses (1)'); await voir('8,00'); assert.match(await x.texte(), /1 \/ 1/); await voir('Validation sans justificatif impossible'); assert.equal(await p.getByRole('button', { name: 'Valider sans justificatif' }).count(), 0); await verifier(p, `${t}-5-impot`);
    await appuyer('À vérifier d’abord (1)'); await voir('un justificatif possible est à relier'); await verifier(p, `${t}-6-verifier`); await appuyer('Retour à la liste'); await voir('8,00');
    await appuyer('Sans justificatif'); await voir('ils seront refaits au prochain calcul'); await verifier(p, `${t}-7-liste`);
    s = await x.texte(); assert.match(s, /Pas encore calculé/); assert.doesNotMatch(s, /Prouvé|0,00/);
    await appuyer('Retour à la liste'); await voir('8,00'); await appuyer('Plus tard'); await voir('Rien d’autre à choisir'); assert.equal(posts.length, 2, '« Plus tard » n’enregistre rien'); await verifier(p, `${t}-8-fin`);
    await appuyer('Dépenses à valider (1)'); await voir('Revoir la dépense'); await appuyer('Revoir la dépense'); await voir('12,50');
    // calcul de la nuit, puis la page rouverte
    await m.calculer(); await p.reload(); await voir('12,50'); await appuyer('Sans justificatif'); await voir(`Sans justificatif en ${AN}, 1 paiement`); await verifier(p, `${t}-9-totaux`);
    s = await x.texte(); assert.match(s, /99,00/); assert.match(s, /Total avec les deux\s+99,00/); assert.match(s, /Compté, sans justificatif/); assert.match(s, /Pas compté/); assert.match(s, /Totaux du dernier calcul/);
    const annuler = p.getByRole('button', { name: /^Annuler : ZORGLUB <b>/ });
    await x.attendreVerrou(); await annuler.click(); await p.getByRole('button', { name: /^Confirmer l’annulation/ }).waitFor(); assert.equal(posts.length, 2);
    await p.locator('h1').click(); await annuler.waitFor(); assert.equal(posts.length, 2, 'appui ailleurs : rien d’annulé');
    await x.attendreVerrou(); await annuler.click(); await x.attendreVerrou(); await p.getByRole('button', { name: /^Confirmer l’annulation/ }).click();
    await voir('ils seront refaits au prochain calcul'); assert.deepEqual(posts[2], { an: AN, ligne: idDe(1), annuler: true }); assert.doesNotMatch(await x.texte(), /99,00/);
    await appuyer('Retour à la liste'); await voir('12,50'); await verifier(p, `${t}-10-retour`);
  } finally { await x.fin(); }
});

test('annuler depuis le bandeau : retirée au serveur, la dépense revient aussitôt, compteur reculé', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250)] });
  try {
    await x.voir('34,90'); await x.appuyer('Ne pas compter'); await x.voir('12,50'); await x.appuyer('Annuler'); await x.voir('34,90');
    assert.deepEqual(x.posts[1], { an: AN, ligne: idDe(1), annuler: true }); assert.match(await x.texte(), /1 \/ 2/); assert.equal((await x.m.vue()).decisions.length, 0);
  } finally { await x.fin(); }
});

test('touche Entrée tenue : un seul choix', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250), P(3, -990)] }, [1440, 900]);
  try {
    await x.voir('34,90'); await x.attendreVerrou(); await x.p.getByRole('button', { name: 'Ne pas compter' }).focus();
    for (let i = 0; i < 6; i++) await x.p.keyboard.down('Enter');
    await x.p.keyboard.up('Enter'); await x.voir('12,50'); await x.attendreVerrou(); assert.equal(x.posts.length, 1);
  } finally { await x.fin(); }
});

test('recherche refaite pendant que la page est ouverte : « La liste a changé », dépense remontrée avec la recherche du jour, puis acceptée', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250)] });
  try {
    await x.voir('34,90');
    const cle = `recherche-papier:${AN}`, r = await x.m.depot.etatLire(cle); await x.m.depot.etatEcrire(cle, { ...r, lignes: r.lignes.map((/** @type {any} */ y) => ({ ...y, etat: 'montant-dans-un-mail', complet: false, avec: 1 })) });
    await x.appuyer('Ne pas compter'); await x.voir('La liste a changé'); const s = await x.texte(); assert.match(s, /un mail au même montant/); assert.match(s, /34,90/); await verifier(x.p, 'refus');
    await x.appuyer('Ne pas compter'); await x.voir('12,50'); assert.equal(x.posts[1].vu.mails, 'montant-trouve');
  } finally { await x.fin(); }
});

test('même refus deux fois : remise à plus tard, dit, la suivante s’affiche', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250)] });
  try {
    await x.voir('34,90'); x.etat.post = { avant: [400, { ok: false, code: 'part-privee', message: 'M' }] };
    await x.appuyer('Ne pas compter'); await x.voir('Choix refusé'); await x.voir('34,90'); await x.appuyer('Ne pas compter'); await x.voir('remise à plus tard'); await x.voir('12,50'); await x.voir('ZORGLUB 1, 34,90 €, 10 mars 2031'); assert.match(await x.texte(), /2 \/ 2/);
  } finally { await x.fin(); }
});

test('pas enregistré : 423, 500, 503 et 401 le disent ; Réessayer renvoie le même corps ; Fermer rend la main', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250)] });
  try {
    await x.voir('34,90');
    for (const [n, corps, mot] of /** @type {[number, any, string][]} */ ([[423, { ok: false, code: 'sauvegarde', message: 'La sauvegarde n’est pas à jour.' }, 'La sauvegarde n’est pas à jour.'], [500, { ok: false, code: 'decisions-illisibles', message: 'E5' }, 'E5'], [503, { ok: false, code: 'occupe', message: 'O5' }, 'O5'], [401, { ok: false, code: 'login' }, 'Reconnectez-vous']])) {
      x.etat.post = { avant: [n, corps] }; await x.appuyer('Ne pas compter'); await x.voir('Pas enregistré'); await x.voir(mot); await verifier(x.p, `panne-${n}`);
      await x.p.getByRole('button', { name: 'Fermer' }).click(); await x.voir('Justificatif disponible ?'); assert.match(await x.texte(), /34,90/);
    }
    await x.appuyer('Ne pas compter'); await x.voir('Pas enregistré'); x.etat.post = null; await x.p.getByRole('button', { name: 'Réessayer' }).click(); await x.voir('12,50');
    assert.deepEqual(x.posts.at(-1), x.posts.at(-2)); assert.equal((await x.m.vue()).decisions.length, 1);
  } finally { await x.fin(); }
});

test('réponse perdue après l’écriture : « non confirmé » ; Réessayer = enregistré une fois ; Fermer = la liste dit vrai', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250), P(3, -990)] });
  try {
    await x.voir('34,90'); x.etat.post = { perdre: true }; await x.appuyer('Ne pas compter'); await x.voir('Enregistrement non confirmé'); assert.doesNotMatch(await x.p.locator('body').innerText(), /Pas enregistré/);
    x.etat.post = null; await x.p.getByRole('button', { name: 'Réessayer' }).click(); await x.voir('12,50'); assert.equal((await x.m.vue()).decisions.length, 1);
    x.etat.post = { perdre: true }; await x.appuyer('Ne pas compter'); await x.voir('Enregistrement non confirmé'); x.etat.post = null; await x.p.getByRole('button', { name: 'Fermer' }).click(); await x.voir('9,90'); assert.match(await x.texte(), /Choix enregistré\nZORGLUB 2/);
    x.etat.post = { avant: [502, '<html>passerelle</html>', 'text/html'] }; await x.appuyer('Ne pas compter'); await x.voir('Enregistrement non confirmé');
  } finally { await x.fin(); }
});

test('envoi muet 21 s : jamais coupé ; Fermer dit qu’il peut aboutir ; sa réponse tardive fait relire la liste', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250)] }, [390, 844], true);
  try {
    // la vraie route n'écrit qu'à la fin : la première lecture après « Fermer » montre encore la dépense
    await x.voir('34,90'); let laisser = () => {}; const attente = new Promise((ok) => { laisser = () => ok(null); }), lireVrai = x.m.depot.etatLireMaj; x.m.depot.etatLireMaj = async (/** @type {any[]} */ ...a) => { await attente; return lireVrai.apply(x.m.depot, a); };
    await x.appuyer('Ne pas compter'); await x.p.waitForTimeout(200); await x.p.clock.fastForward(19000); assert.equal(await x.p.locator('.erreur').count(), 0); await x.p.clock.fastForward(2000); await x.voir('Enregistrement non confirmé');
    await x.p.getByRole('button', { name: 'Fermer' }).click(); await x.voir('L’enregistrement peut encore aboutir'); assert.match(await x.texte(), /34,90/);
    laisser(); await x.voir('12,50'); assert.match(await x.texte(), /2 \/ 2/); assert.equal(x.posts.length, 1);
  } finally { await x.fin(); }
});

/** état du serveur : [libellé, choix] */
const auServeur = async (/** @type {any} */ x) => (await x.m.vue()).decisions.map((/** @type {any} */ d) => [d.libelle, d.choix]);
const muet = async (/** @type {any} */ x) => { await x.p.waitForTimeout(200); await x.p.clock.fastForward(21500); await x.voir('Enregistrement non confirmé'); };
const bandeau = (/** @type {any} */ x, /** @type {string} */ nom) => x.p.locator('.erreur').getByRole('button', { name: nom }).click();

test('écrit mais réponse perdue, puis « Réessayer » reçoit 423, 401 ou un refus : jamais « pas enregistré »', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250)] });
  try {
    await x.voir('34,90'); x.etat.post = { perdre: true }; await x.appuyer('Ne pas compter'); await x.voir('Enregistrement non confirmé');
    for (const p of [[423, { ok: false, code: 'sauvegarde', message: 'rien n’est enregistré' }], [401, { code: 'login' }], [400, { ok: false, code: 'a-regarder', message: 'M' }]]) {
      x.etat.post = { avant: p }; const n = x.posts.length; await bandeau(x, 'Réessayer'); await x.p.waitForFunction(() => document.querySelector('.erreur')); assert.equal(x.posts.length, n + 1);
      assert.doesNotMatch(await x.p.locator('body').innerText(), /pas enregistré|rien n’est|refusé/i);
    }
    await bandeau(x, 'Fermer'); await x.voir('12,50'); assert.deepEqual(await auServeur(x), [['ZORGLUB 1', 'ne-pas-compter']]); assert.match(await x.texte(), /2 \/ 2/);
  } finally { await x.fin(); }
});

test('envoi muet doublé, puis annulé : quand le premier aboutit enfin, l’écran le dit', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250)] }, [390, 844], true), t = /** @type {(() => void)[]} */ ([]);
  try {
    await x.voir('34,90'); x.etat.post = { tenir: t, une: true }; await x.appuyer('Ne pas compter'); await muet(x); await bandeau(x, 'Réessayer'); await x.voir('12,50'); await x.appuyer('Annuler'); await x.voir('34,90');
    t[0](); await x.voir('Un choix est enregistré pour cette dépense.'); await x.voir('12,50'); await x.appuyer('Plus tard'); await x.voir('1 choix enregistré.'); assert.match(await x.texte(), /1 dépense remise à plus tard/); assert.equal((await auServeur(x)).length, 1);
  } finally { await x.fin(); }
});

test('envoi muet, « Fermer », écrit puis réponse coupée : la liste est relue, aucun ancien total', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250), P(3, -990)], decisions: { [idDe(3)]: D(P(3, -990)) } }, [390, 844], true), t = /** @type {(() => void)[]} */ ([]);
  try {
    await x.voir('34,90'); x.etat.post = { tenir: t, perdre: true }; await x.appuyer('Ne pas compter'); await muet(x); await bandeau(x, 'Fermer'); await x.voir('peut encore aboutir'); assert.match(await x.texte(), /34,90/);
    x.etat.post = { perdre: true }; /* Chromium rejoue une fois une connexion coupée */ t[0](); await x.voir('12,50'); await x.appuyer('Sans justificatif'); await x.voir('ils seront refaits au prochain calcul'); const s = await x.texte(); assert.match(s, /34,90/); assert.doesNotMatch(s, /Prouvé/);
  } finally { await x.fin(); }
});

test('envoi muet, « Fermer », écrit plus tard sans que la réponse arrive : la liste est relue avant de s’ouvrir', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250), P(3, -990)], decisions: { [idDe(3)]: D(P(3, -990)) } }, [390, 844], true), t = /** @type {(() => void)[]} */ ([]), g = /** @type {(() => void)[]} */ ([]);
  try {
    await x.voir('34,90'); x.etat.post = { tenir: t, retenir: g }; await x.appuyer('Ne pas compter'); await muet(x); await bandeau(x, 'Fermer'); await x.voir('peut encore aboutir');
    t[0](); while (!g.length) await x.p.waitForTimeout(50);
    await x.appuyer('Sans justificatif'); await x.voir('ils seront refaits au prochain calcul'); assert.match(await x.texte(), /34,90/); g[0]();
  } finally { await x.fin(); }
});

test('dernière dépense, envoi muet écrit sans réponse, « Plus tard » : l’écran de fin compte le vrai état', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490)] }, [390, 844], true), t = /** @type {(() => void)[]} */ ([]), g = /** @type {(() => void)[]} */ ([]);
  try {
    await x.voir('34,90'); x.etat.post = { tenir: t, retenir: g }; await x.appuyer('Ne pas compter'); await muet(x); await bandeau(x, 'Fermer'); await x.voir('peut encore aboutir');
    t[0](); while (!g.length) await x.p.waitForTimeout(50);
    await x.appuyer('Plus tard'); await x.voir('1 choix enregistré.'); assert.doesNotMatch(await x.texte(), /plus tard/i); g[0]();
  } finally { await x.fin(); }
});

test('annulation muette, « Fermer », sa réponse arrive pendant un autre envoi : la dépense annulée revient dans la file', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250), P(3, -990)] }, [390, 844], true), t = /** @type {(() => void)[]} */ ([]), u = /** @type {(() => void)[]} */ ([]);
  try {
    await x.voir('34,90'); await x.appuyer('Ne pas compter'); await x.voir('12,50'); x.etat.post = { tenir: t, une: true }; await x.appuyer('Annuler'); await muet(x); await bandeau(x, 'Fermer'); await x.voir('12,50');
    x.etat.post = { tenir: u, une: true }; await x.appuyer('Ne pas compter'); await x.p.waitForTimeout(300); t[0](); await x.p.waitForTimeout(400); u[0]();
    await x.voir('34,90'); assert.match(await x.texte(), /2 \/ 3/); assert.deepEqual(await auServeur(x), [['ZORGLUB 2', 'ne-pas-compter']]);
  } finally { await x.fin(); }
});

test('« Valider » muet, « Fermer », puis « Ne pas compter » sur la même dépense ; le premier aboutit après : plus de bandeau faux, la liste dit le vrai choix', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490, { bien: 'b1' }), P(2, -1250)] }, [390, 844], true), t = /** @type {(() => void)[]} */ ([]);
  try {
    await x.voir('34,90'); x.etat.post = { tenir: t, une: true }; await x.appuyer('Valider sans justificatif'); for (const b of ['Internet, téléphone', String(AN), 'Valider sans justificatif']) await x.appuyer(b);
    await muet(x); await bandeau(x, 'Fermer'); await x.voir('peut encore aboutir'); await x.appuyer('Ne pas compter'); await x.voir('12,50'); await x.voir('Pas compté'); const n = x.etat.lectures;
    t[0](); while (x.etat.lectures === n) await x.p.waitForTimeout(50); await x.p.locator('.ann').waitFor({ state: 'detached' });
    assert.deepEqual(await auServeur(x), [['ZORGLUB 1', 'compter']]); await x.appuyer('Sans justificatif'); await x.voir('à compter, Bien Un');
  } finally { await x.fin(); }
});

test('lecture partie avant un envoi : ignorée, la dépense tranchée ne revient pas', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250), P(3, -990)] }, [390, 844], true), t = /** @type {(() => void)[]} */ ([]), g = /** @type {(() => void)[]} */ ([]), u = /** @type {(() => void)[]} */ ([]);
  try {
    // relecture de fond (réponse tardive) retenue après la route : elle porte l'état d'avant l'envoi suivant
    await x.voir('34,90'); x.etat.post = { tenir: t, une: true }; await x.appuyer('Ne pas compter'); await muet(x); await bandeau(x, 'Réessayer'); await x.voir('12,50');
    x.etat.get = { retenir: g }; t[0](); while (!g.length) await x.p.waitForTimeout(50);
    x.etat.get = null; x.etat.post = { tenir: u, une: true }; await x.appuyer('Ne pas compter'); while (!u.length) await x.p.waitForTimeout(50);
    const n = x.etat.lectures; g[0](); await x.p.waitForTimeout(500); u[0](); await x.voir('9,90'); assert.equal(x.etat.lectures, n + 1, 'la lecture d’avant ne compte pas : relu après l’envoi');
    const s = await x.texte(); assert.match(s, /3 \/ 3/); assert.match(s, /9,90/); assert.doesNotMatch(s, /12,50/);
  } finally { await x.fin(); }
});

test('clavier : le titre de chaque écran reçoit le focus, listes comprises', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -700, { verdict: { pieces: ['p'] } }), P(3, -990)], decisions: { [idDe(3)]: D(P(3, -990)) } }, [1440, 900]), actif = () => x.p.evaluate(() => document.activeElement && document.activeElement.textContent);
  try {
    await x.voir('34,90'); assert.equal(await actif(), 'Justificatif disponible ?'); await x.appuyer('Sans justificatif'); await x.voir('Compté, sans justificatif'); assert.equal(await actif(), 'Sans justificatif');
    await x.appuyer('Retour à la liste'); await x.voir('34,90'); await x.appuyer('À vérifier d’abord (1)'); await x.voir('à relier'); assert.equal(await actif(), 'À vérifier d’abord');
  } finally { await x.fin(); }
});

test('réponse tardive refusée : jamais « enregistré » si aucun choix n’est au serveur', saut, async () => {
  for (const cas of ['a-recalculer', 'papier-possible']) {
    const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250)] }, [390, 844], true), t = /** @type {(() => void)[]} */ ([]);
    try {
      await x.voir('34,90'); x.etat.post = { tenir: t, une: true }; await x.appuyer('Ne pas compter'); await muet(x); await bandeau(x, 'Fermer'); await x.voir('peut encore aboutir');
      if (cas === 'a-recalculer') await x.m.ranger('2032-01-01T01:00:00.000Z', [P(1, -3490), P(2, -1250), P(3, -100)]); // la banque a été relue entre-temps
      else { const v = await x.m.vue(); x.etat.get = { avant: [200, { ...v, depenses: v.depenses.map((/** @type {any} */ d) => (d.id === idDe(1) ? { ...d, code: 'papier-possible' } : d)) }] }; }
      if (cas === 'papier-possible') x.m.depot.etatEcrireSi = async () => { throw new Error('x'); };
      t[0](); await x.voir('La liste a changé'); assert.doesNotMatch(await x.texte(), /enregistré/i, cas); assert.deepEqual(await auServeur(x), []);
    } finally { await x.fin(); }
  }
});

test('choix fait dans un autre onglet, puis calcul refait : la liste et l’écran de fin sont relus, jamais un ancien total', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250), P(3, -990)], decisions: { [idDe(3)]: D(P(3, -990)) } });
  try {
    await x.voir('34,90'); const d = (await x.m.vue()).depenses[0], autre = { isLoggedIn: () => true, porte: async () => {} };
    assert.equal((await x.m.appel({ method: 'POST', body: { an: AN, ligne: d.id, choix: 'compter', bien: 'b1', nature: 'internet', annee_charge: AN, vu: d.recherche } }, autre)).s, 200);
    await x.appuyer('Sans justificatif'); await x.voir('ils seront refaits au prochain calcul'); assert.match(await x.texte(), /34,90/); assert.doesNotMatch(await x.texte(), /Prouvé/);
    await x.appuyer('Retour à la liste'); await x.voir('12,50'); await x.m.calculer(); await x.appuyer('Sans justificatif'); await x.voir('Totaux du dernier calcul.'); const s = await x.texte(); assert.match(s, /2 paiements/); assert.match(s, /44,80/);
    await x.appuyer('Retour à la liste'); await x.voir('12,50'); const e = (await x.m.vue()).depenses[0]; assert.equal((await x.m.appel({ method: 'POST', body: { an: AN, ligne: e.id, choix: 'ne-pas-compter', vu: e.recherche } }, autre)).s, 200);
    await x.appuyer('Plus tard'); await x.voir('C’est terminé'); assert.doesNotMatch(await x.texte(), /plus tard/i);
  } finally { await x.fin(); }
});

test('la base écrit, puis ne répond plus : « non confirmé », jamais « pas enregistré »', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250)] }), b = x.m.depot, ecrire = b.etatEcrireSi, relire = b.etatLireMaj; let ko = false;
  try {
    b.etatEcrireSi = async (/** @type {any[]} */ ...a) => { await ecrire.apply(b, a); ko = true; throw new Error('x'); };
    b.etatLireMaj = async (/** @type {any[]} */ ...a) => { if (ko) { ko = false; throw new Error('y'); } return relire.apply(b, a); };
    await x.voir('34,90'); await x.appuyer('Ne pas compter'); await x.voir('Enregistrement non confirmé'); assert.doesNotMatch(await x.p.locator('body').innerText(), /pas enregistré|rien n’est|n’a pas pu/i);
    assert.deepEqual(await auServeur(x), [['ZORGLUB 1', 'ne-pas-compter']]); await bandeau(x, 'Fermer'); await x.voir('12,50');
  } finally { await x.fin(); }
});

test('dépense remise à plus tard puis sortie de la liste : elle n’est plus comptée', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250), P(3, -990)] });
  try {
    await x.voir('34,90'); await x.appuyer('Plus tard'); await x.voir('12,50'); await x.appuyer('Plus tard'); await x.voir('9,90'); const v = await x.m.vue(); v.depenses = v.depenses.filter((/** @type {any} */ d) => d.id !== idDe(1)); x.etat.get = { avant: [200, v] };
    await x.appuyer('Plus tard'); await x.voir('2 dépenses remises à plus tard'); await x.appuyer('Revoir les 2 dépenses'); await x.voir('1 / 2');
  } finally { await x.fin(); }
});

test('refus affiché sur une dépense : la réponse tardive d’une autre ne l’efface pas', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250), P(3, -990)] }, [390, 844], true), t = /** @type {(() => void)[]} */ ([]);
  try {
    await x.voir('34,90'); x.etat.post = { tenir: t, une: true }; await x.appuyer('Ne pas compter'); await muet(x); await bandeau(x, 'Fermer'); await x.voir('peut encore aboutir'); await x.appuyer('Plus tard'); await x.voir('12,50');
    x.etat.post = { avant: [400, { ok: false, code: 'part-privee', message: 'M' }], une: true }; await x.appuyer('Ne pas compter'); await x.voir('Choix refusé'); const n = x.etat.lectures;
    t[0](); while (x.etat.lectures === n) await x.p.waitForTimeout(50); await x.p.waitForTimeout(400); const s = await x.texte(); assert.match(s, /Choix refusé/); assert.match(s, /12,50/); assert.match(s, /2 \/ 3/);
  } finally { await x.fin(); }
});

test('refus d’une dépense sortie de la liste : le message la nomme au-dessus de la suivante ; nommée seulement si ce n’est pas celle affichée', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250)] });
  try {
    await x.voir('34,90'); const v = await x.m.vue(); x.etat.post = { avant: [400, { ok: false, code: 'papier-possible', message: 'M' }], une: true }; x.etat.get = { avant: [200, { ...v, depenses: v.depenses.map((/** @type {any} */ d) => (d.id === idDe(1) ? { ...d, code: 'papier-possible' } : d)) }] };
    await x.appuyer('Ne pas compter'); await x.voir('12,50'); assert.match(await x.p.locator('.alerte').innerText(), /Choix refusé\nZORGLUB 1, 34,90\s€, 10 mars 2031\nRaison :/);
    x.etat.post = { avant: [400, { ok: false, code: 'part-privee', message: 'M' }], une: true }; await x.appuyer('Ne pas compter'); await x.p.getByText(/^Choix refusé/).waitFor(); assert.doesNotMatch(await x.p.locator('.alerte').innerText(), /ZORGLUB/);
  } finally { await x.fin(); }
});

test('choix que le calcul n’a pas suivi : l’écran de fin et le lien le disent, jamais « C’est terminé »', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490)], decisions: { [idDe(1)]: D(P(1, -3490), { montant: -3400 }) } }, [360, 640]);
  try {
    await x.voir('Rien d’autre à choisir'); await x.voir('1 choix à revoir dans « Sans justificatif » : pas pris en compte.'); await verifier(x.p, 'a-revoir'); await x.appuyer('Sans justificatif (1 à revoir)'); await x.voir('À revoir : ');
  } finally { await x.fin(); }
});

test('choix à revoir, puis autre dépense tranchée : il reste signalé à la fin, dans la liste et après rechargement ; annulé, il ne l’est plus', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250)], decisions: { [idDe(1)]: D(P(1, -3490), { montant: -3400, le: '2020-01-02T10:00:00.000Z' }) } });
  try {
    await x.voir('12,50'); await x.voir('Sans justificatif (1 à revoir)'); await x.appuyer('Ne pas compter'); await x.voir('Rien d’autre à choisir'); assert.match(await x.texte(), /1 choix enregistré\.[^]*prochain calcul[^]*1 choix à revoir/);
    await x.p.reload(); await x.voir('Rien d’autre à choisir'); await x.appuyer('Sans justificatif (1 à revoir)'); await x.voir('À revoir : '); await x.voir('ils seront refaits au prochain calcul');
    await x.attendreVerrou(); await x.p.getByRole('button', { name: /^Annuler : ZORGLUB 1/ }).click(); await x.attendreVerrou(); await x.p.getByRole('button', { name: /^Confirmer/ }).click(); await x.p.getByText('ZORGLUB 1').waitFor({ state: 'detached' }); await x.voir('Pas encore calculé'); assert.doesNotMatch(await x.texte(), /À revoir|ZORGLUB 1/);
  } finally { await x.fin(); }
});

test('réponse perdue, choix écrit, « Fermer » : l’écran dit que le choix est enregistré', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250)] });
  try {
    await x.voir('34,90'); x.etat.post = { perdre: true }; await x.appuyer('Ne pas compter'); await x.voir('Enregistrement non confirmé'); await bandeau(x, 'Fermer'); await x.voir('Choix enregistré'); await x.voir('12,50'); assert.match(await x.p.locator('.alerte').innerText(), /ZORGLUB 1/); assert.doesNotMatch(await x.texte(), /non confirmé/);
  } finally { await x.fin(); }
});

test('écran de fin : « Aucun justificatif manquant » seulement s’il n’y a ni choix ni dépense à vérifier', saut, async () => {
  const cas = /** @type {[any, RegExp, RegExp][]} */ ([[{ avant: (/** @type {any} */ sc) => { sc.etat.get = { avant: [200, vueDe({ depenses: [] })] }; } }, /Aucun justificatif manquant/, /Rien d’autre/], [{ lignes: [P(1, -700, { verdict: { pieces: ['p'] } })] }, /1 dépense à vérifier d’abord/, /Aucun justificatif manquant|C’est terminé/], [{ lignes: [P(3, -990)], decisions: { [idDe(3)]: D(P(3, -990)) } }, /C’est terminé/, /Aucun justificatif manquant/]]);
  for (const [o, oui, non] of cas) { const x = await ouvrir(o); try { await x.voir(oui); assert.doesNotMatch(await x.texte(), non); } finally { await x.fin(); } }
});

test('lecture : muette, en panne, coupée, illisible ou session finie = dit, jamais « rien à valider »', saut, async () => {
  for (const [get, mot] of /** @type {[any, RegExp][]} */ ([[{ avant: [503, { message: 'La base ne répond pas.' }] }, /La base ne répond pas/], [{ avant: [200, '{"an":'] }, /illisible/], [{ avant: [200, '<html></html>', 'text/html'] }, /illisible/], [{ avant: [200, { an: AN }] }, /illisible/], [{ avant: 'coupe' }, /n’a pas pu être lue/], [{ avant: [401, {}] }, /Reconnectez-vous/]])) {
    const x = await ouvrir({ avant: (/** @type {any} */ sc) => { sc.etat.get = get; } });
    try {
      await x.voir(mot); assert.doesNotMatch(await x.texte(), /Aucun justificatif/);
      if (!/Reconnectez/.test(String(mot))) { x.etat.get = null; await x.p.getByRole('button', { name: 'Réessayer' }).click(); await x.voir('34,90'); }
    } finally { await x.fin(); }
  }
});

test('comptes non calculés, en erreur, choix illisibles, rien à trancher : la raison est dite ; choix toujours annulables', saut, async () => {
  const cas = /** @type {[any, RegExp, RegExp][]} */ ([
    [{ sansCalcul: true }, /pas encore calculés/, /Aucun justificatif|C’est terminé/],
    [{ sansCalcul: true, decisions: { [idDe(1)]: D(P(1, -3490)) } }, /pas encore calculés/, /Aucun justificatif/],
    [{ decisions: { [idDe(1)]: { choix: 'zz' } }, arret: true }, /Les choix enregistrés sont illisibles/, /Aucun justificatif/],
    [{ lignes: [P(1, 3490, { regle: 'recette' })] }, /Aucun justificatif manquant/, /indisponible/]]);
  for (const [o, oui, non] of cas) {
    const x = await ouvrir(o);
    try {
      await x.voir(oui); const s = await x.texte(); assert.doesNotMatch(s, non); await verifier(x.p, `etat-${cas.findIndex((c) => c[0] === o)}`);
      if (o.sansCalcul && o.decisions) { await x.appuyer('Sans justificatif'); await x.voir('Pas encore calculé'); await x.attendreVerrou(); await x.p.getByRole('button', { name: /^Annuler : / }).click(); await x.attendreVerrou(); await x.p.getByRole('button', { name: /^Confirmer/ }).click(); await x.voir('Aucun choix enregistré.'); }
    } finally { await x.fin(); }
  }
});

test('petit téléphone, cinq natures et sept logements : le milieu défile, les boutons restent ; plafond : fournitures absentes', saut, async () => {
  const biensConnus = [...BIENS, ...[3, 4, 5, 6, 7].map((n) => ({ id: `b${n}`, nom: `Appartement au nom assez long ${n}`, nomCourt: `Appartement assez long ${n}`, type: 'bien' }))];
  for (const [l, h] of [[320, 568], [360, 640], [844, 390]]) {
    const x = await ouvrir({ lignes: [P(1, -3490)], reglages: { biensConnus } }, [l, h]);
    try {
      // journal calculé avec d'autres réglages : la route le dirait périmé ; la page est ouverte avec les mêmes
      await x.m.calculer({ biensConnus }); await x.p.reload(); await x.voir('34,90'); await x.appuyer('Valider sans justificatif'); await x.voir('Logement concerné'); assert.equal(await x.p.locator('.puce[data-c=bien]').count(), 7); assert.equal(await x.p.locator('.puce[data-c=nature]').count(), 5);
      if (h > 480) await verifier(x.p, `petit-${l}`); else assert.equal(await x.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await x.appuyer('Appartement assez long 7'); await x.appuyer('Eau, électricité, gaz'); await x.appuyer(String(AN)); await x.appuyer('Valider sans justificatif'); await x.voir('C’est terminé');
    } finally { await x.fin(); }
  }
  const y = await ouvrir({ lignes: [P(1, -(PLAFOND + 1))] });
  try { await y.appuyer('Valider sans justificatif'); await y.voir('Meuble, travaux importants ou autre'); assert.equal(await y.p.locator('.puce[data-c=nature]').count(), 3); } finally { await y.fin(); }
});

// ——— lot A58q : papiers que le contrôle des immeubles attend encore
const aProuver = (/** @type {string} */ bien, /** @type {string[]} */ raisons, preuves = /** @type {any} */ ({})) => ({ bien, statut: 'a-prouver', raisons, preuves });
const SANS_INVENTAIRE = { statut: 'a-prouver', raison: 'inventaire-absent' };

test('papiers attendus : une ligne par raison, le logement nommé par les réglages, rien de caché ni de deviné', () => {
  const dits = (/** @type {any} */ o, an = AN, biens = BIENS) => papiersAttendus(an, { immeubles: immeubles(o) }, biens), prouve = immeubles().immeubles;
  const deux = dits({ immeubles: [prouve[0], aProuver('b2', ['sans-copropriete'], { copropriete_debut: null, copropriete_suivante: null })], meubles: SANS_INVENTAIRE });
  assert.deepEqual((deux || []).map((x) => [x.papier, x.pour]), [[`Preuve de propriété après ${AN}`, 'Bien Deux'], [`Inventaire des meubles au 31 décembre ${AN}`, 'Tous les logements']]);
  assert.match((deux || [])[0].detail, /^Aucun appel du syndic retenu/); assert.doesNotMatch(JSON.stringify(deux), /pas rangé|Bien Un/);
  assert.deepEqual(dits({}), [], 'tout prouvé');
  assert.deepEqual(dits({ immeubles: [], meubles: SANS_INVENTAIRE }), [], 'aucun logement');
  // un seul appel : celui qui manque, jamais « aucun appel »
  for (const [preuves, papier] of [[{ copropriete_debut: 'e' }, `Appel du syndic émis après ${AN}`], [{ copropriete_suivante: 'e' }, `Appel du syndic de début ${AN}`]]) {
    const l = dits({ immeubles: [prouve[0], aProuver('b2', ['sans-copropriete'], preuves)] }) || [];
    assert.deepEqual(l.map((x) => x.papier), [papier]); assert.doesNotMatch(l[0].detail, /aucun appel/i);
  }
  assert.equal((dits({ immeubles: [prouve[0], aProuver('b2', ['sans-copropriete'], null)] }) || []).length, 1, 'preuves absentes : la ligne reste');
  // raisons qui ne sont pas un papier absent, raison inconnue, aucune raison
  const l = dits({ immeubles: [prouve[0], aProuver('b2', ['avis-exercice-absent', 'lot-absent', 'zz-nouveau', 'constructor'])] }) || [];
  assert.deepEqual(l.map((x) => [x.papier, x.pour]), [[`Avis de taxe foncière ${AN}`, 'Bien Deux'], ...[1, 2, 3].map(() => ['Preuve à contrôler', 'Bien Deux'])]);
  assert.equal(l[0].detail, 'Pas reconnu parmi les papiers lus.'); assert.match(l[1].detail, /^Un lot du début/); assert.deepEqual([l[2].detail, l[3].detail], ['À vérifier.', 'À vérifier.']);
  assert.deepEqual((dits({ immeubles: [prouve[0], aProuver('b2', [])] }) || []).map((x) => x.detail), ['À vérifier.']);
  // raison commune : une seule ligne si elle touche tous les logements
  assert.deepEqual((dits({ immeubles: [aProuver('b1', ['preuves-non-declarees', 'lot-absent']), aProuver('b2', ['preuves-non-declarees'])] }) || []).map((x) => x.pour), ['Tous les logements', 'Bien Un']);
  // plusieurs logements non reconnus : une ligne chacun, l'identifiant n'est pas montré
  const partis = dits({ immeubles: [aProuver('parti-1', ['lot-absent']), aProuver('parti-2', ['lot-absent']), prouve[0]] }) || [];
  assert.deepEqual(partis.map((x) => x.pour), ['Logement non reconnu', 'Logement non reconnu']); assert.doesNotMatch(JSON.stringify(partis), /parti-/);
  // pas contrôlé = null, jamais une liste vide
  for (const f of [null, undefined, {}, { immeubles: null }, { immeubles: { erreur: 'panne' } }, ...[{ an: AN + 1 }, { version: 'autre' }, { immeubles: null }, { immeubles: [null] }, { immeubles: [{ bien: 'b1', statut: 'zz', raisons: [] }] }, { immeubles: [{ bien: 'b1', statut: 'a-prouver' }] }, { meubles: null }, { meubles: { statut: 'zz' } }].map((o) => ({ immeubles: immeubles(o) }))]) assert.equal(papiersAttendus(AN, f, BIENS), null, JSON.stringify(f));
});

test('papiers attendus : réponse ancienne ou de forme inattendue = pas encore contrôlés, la liste des dépenses reste lue', () => {
  for (const p of [undefined, null, 'x', {}, [null], [{}], [{ papier: 'a', detail: 'b' }], [{ papier: 'a', detail: '', pour: 'c' }]]) { const v = R.lire(vueDe({ papiers_attendus: p }), AN); assert.ok(v); assert.equal(R.papiers(v), null); assert.match(R.papiersDits(v), /pas encore contrôlés/); }
  const un = { papier: 'a', detail: 'b', pour: 'c' };
  assert.deepEqual([[], [un], [un, un]].map((p) => R.papiersDits(vueDe({ papiers_attendus: p }))), ['', '1 papier attendu.', '2 papiers attendus.']);
});

test('papiers attendus : donnés par la lecture seule ; un choix ne lit pas la liasse ; base muette = 503', async () => {
  const m = await monde({ immeubles: immeubles({ meubles: SANS_INVENTAIRE }) });
  assert.deepEqual((await m.vue()).papiers_attendus.map((/** @type {any} */ x) => x.papier), [`Inventaire des meubles au 31 décembre ${AN}`]);
  assert.equal((await (await monde({ immeubles: null })).vue()).papiers_attendus, null); assert.equal((await (await monde({ sans: ['liasse'], sansCalcul: true })).vue()).papiers_attendus, null);
  const lues = /** @type {string[]} */ ([]), espion = new Proxy(m.depot, { get: (t, k) => (typeof t[k] === 'function' ? (/** @type {any[]} */ ...a) => { lues.push(JSON.stringify(a)); return t[k](...a); } : t[k]) });
  const v = await m.vue(), d = v.depenses[0], poste = await m.appel({ method: 'POST', body: { an: AN, ligne: d.id, choix: 'ne-pas-compter', vu: d.recherche } }, { depot: espion, isLoggedIn: () => true, porte: async () => {} });
  assert.equal(poste.s, 200); assert.ok(lues.length); assert.doesNotMatch(lues.join(), /base-liasse/); assert.equal(poste.c.papiers_attendus, undefined);
  const muette = new Proxy(m.depot, { get: (t, k) => (typeof t[k] === 'function' ? async () => { throw new Error('muette'); } : t[k]) });
  assert.equal((await m.appel({}, { depot: muette })).s, 503);
});

test('papiers attendus à l’écran : bouton sur la dépense, liste, écran de fin, sans calcul, pas contrôlés', saut, async () => {
  const biensConnus = [BIENS[0], { ...BIENS[1], nomCourt: 'Bien <b>Deux</b> & fils' }, BIENS[2]], manque = immeubles({ immeubles: [immeubles().immeubles[0], aProuver('b2', ['sans-copropriete', 'texte-non-lu'])], meubles: SANS_INVENTAIRE });
  for (const [l, h] of [[390, 844], [320, 568], [1440, 900]]) {
    const x = await ouvrir({ immeubles: manque, lignes: [P(1, -3490), P(2, -700, { verdict: { pieces: ['p'] } }), P(3, -990)], decisions: { [idDe(3)]: D(P(3, -990)) } }, [l, h]);
    try {
      await x.voir('34,90'); assert.match(await x.texte(), /1 \/ 1/); await verifier(x.p, `papiers-${l}-1-depense`);
      await x.appuyer('Papiers attendus (3)'); await x.voir(`Preuve de propriété après ${AN}`); await verifier(x.p, `papiers-${l}-2-liste`);
      const s = await x.texte(); assert.match(s, /Liste du dernier calcul/); assert.match(s, /Texte d'une pièce absent/); assert.match(s, /Inventaire des meubles au 31 décembre/); assert.doesNotMatch(s, /Bien Un/);
      assert.equal(await x.p.evaluate(() => document.activeElement && document.activeElement.textContent), 'Papiers attendus');
      await x.appuyer('Retour à la liste'); await x.voir('34,90'); await x.appuyer('Plus tard'); await x.voir('3 papiers attendus.'); await verifier(x.p, `papiers-${l}-3-fin`);
    } finally { await x.fin(); }
  }
  const cas = /** @type {[any, RegExp, string | null][]} */ ([
    [{ immeubles: manque, lignes: [P(1, 3490, { regle: 'recette' })], reglages: { biensConnus }, sansCalcul: true }, /Liste indisponible/, 'Papiers attendus (3)'],
    [{ immeubles: manque, lignes: [P(1, 3490, { regle: 'recette' })] }, /Rien d’autre à choisir/, 'Papiers attendus (3)'],
    [{ immeubles: null, lignes: [P(1, 3490, { regle: 'recette' })] }, /pas encore contrôlés/, 'Papiers attendus'],
    [{ lignes: [P(1, 3490, { regle: 'recette' })] }, /Aucun justificatif manquant/, null]]);
  for (const [o, oui, bouton] of cas) {
    const x = await ouvrir(o);
    try {
      await x.voir(oui); if (bouton) assert.doesNotMatch(await x.texte(), /Aucun justificatif manquant|C’est terminé/); else { assert.equal(await x.p.getByRole('button', { name: /Papiers attendus/ }).count(), 0); continue; }
      await x.appuyer(bouton); await x.voir(o.immeubles ? 'Encore à prouver' : `Les papiers de ${AN} ne sont pas encore contrôlés.`);
      if (o.reglages) assert.match(await x.texte(), /Bien <b>Deux<\/b> & fils/, 'nom échappé');
      await x.appuyer('Retour à la liste'); await x.voir(oui);
    } finally { await x.fin(); }
  }
});

// ——— lot SJ-5 : les dépenses validables d'abord, les autres derrière un lien. Cas : docs/lancements/LOT-SJ-5.json. Tout est inventé.
const IMP = (/** @type {number} */ r, /** @type {number} */ m) => P(r, m, { regle: IMPOT });
const compteur = (/** @type {any} */ x) => x.p.locator('.compte').innerText();

test('deux groupes : validables ou autres, décidé par la raison du refus déjà affichée ; sans groupe demandé, tout', () => {
  const v = vueDe({ depenses: [dep({ id: 'a', refus_compter: 'beneficiaire-inconnu' }), dep({ id: 'b' }), dep({ id: 'c', recherche: { ...RIEN, mails: 'pas-faite' } }), dep({ id: 'd', natures: [] }), dep({ id: 'e', code: 'papier-possible' })] }), ids = (/** @type {any[]} */ l) => l.map((d) => d.id).join('');
  assert.deepEqual([ids(R.file(v, new Set(), 'valider')), ids(R.file(v, new Set(), 'autres')), ids(R.file(v, new Set(['c']), 'autres')), ids(R.file(v, new Set())), ids(R.aVerifier(v))], ['b', 'acd', 'ad', 'abcd', 'e']);
  for (const d of v.depenses.slice(0, 4)) assert.equal(R.partie(d), R.refusValider(d) ? 'autres' : 'valider');
});

for (const [l, h] of [[390, 844], [360, 640], [1440, 900]]) test(`SJ-5, ${l} × ${h} : la première montrée est validable ; autres derrière le lien, retour par la flèche et par le lien`, saut, async () => {
  const x = await ouvrir({ lignes: [IMP(1, -8100), IMP(2, -8000), P(3, -3490), P(4, -1250)] }, [l, h]), { p, appuyer, voir } = x, t = `sj5-${l}x${h}`;
  try {
    await voir('34,90'); assert.equal(await compteur(x), '1 / 2'); await verifier(p, `${t}-1`);
    await appuyer('Plus tard'); await voir('12,50'); assert.equal(await compteur(x), '2 / 2');
    await appuyer('Autres dépenses (2)'); await voir('81,00'); await voir('Validation sans justificatif impossible'); assert.equal(await compteur(x), '1 / 2'); assert.equal(await p.locator('h1').innerText(), 'Autres dépenses'); assert.equal(await p.getByRole('button', { name: 'Valider sans justificatif' }).count(), 0); await verifier(p, `${t}-2`);
    await appuyer('Retour'); await voir('12,50'); assert.equal(await compteur(x), '2 / 2', 'compte du groupe gardé'); assert.match(p.url(), /sans-justificatif/);
    await appuyer('Autres dépenses (2)'); await voir('81,00'); await appuyer('Ne pas compter'); await voir('80,00'); assert.equal(await compteur(x), '2 / 2'); assert.deepEqual([x.posts.length, x.posts[0].ligne, x.posts[0].choix], [1, idDe(1), 'ne-pas-compter']);
    await appuyer('Annuler'); await voir('81,00'); assert.equal(await compteur(x), '1 / 2'); assert.equal((await x.m.vue()).decisions.length, 0);
    await appuyer('Dépenses à valider (2)'); await voir('12,50'); assert.equal(await p.locator('h1').innerText(), 'Justificatifs manquants'); assert.equal(await p.locator('.ann').count(), 0);
  } finally { await x.fin(); }
});

test('SJ-5 : fin d’un groupe, l’autre reste dit ; plus tard compris dans le nombre ; « Revoir » n’ouvre que son groupe', saut, async () => {
  const x = await ouvrir({ lignes: [IMP(1, -8100), P(2, -3490)] }), { appuyer, voir } = x;
  try {
    await voir('34,90'); await appuyer('Autres dépenses (1)'); await voir('81,00'); await appuyer('Plus tard'); await voir('1 dépense peut être validée sans justificatif.'); assert.doesNotMatch(await x.texte(), /C’est terminé|Aucun justificatif/);
    await appuyer('Dépenses à valider (1)'); await voir('34,90'); assert.equal(await compteur(x), '1 / 1'); await x.p.getByRole('button', { name: 'Autres dépenses (1)' }).waitFor();
    await appuyer('Ne pas compter'); await voir('Rien d’autre à choisir'); await voir('1 autre dépense ne peut pas être validée sans justificatif.'); assert.equal(await x.p.getByRole('button', { name: /^Revoir/ }).count(), 0);
    await appuyer('Autres dépenses (1)'); await voir('1 dépense remise à plus tard'); await appuyer('Revoir la dépense'); await voir('81,00'); await appuyer('Retour'); await voir('Rien d’autre à choisir');
  } finally { await x.fin(); }
});

test('SJ-5 : aucune dépense validable = écran de fin avec le lien ; aucune autre = pas de lien', saut, async () => {
  let x = await ouvrir({ lignes: [IMP(1, -8100), IMP(2, -8000)] });
  try { await x.voir('Rien d’autre à choisir'); await x.voir('2 autres dépenses ne peuvent pas être validées sans justificatif.'); assert.doesNotMatch(await x.texte(), /C’est terminé|Aucun justificatif/); await verifier(x.p, 'sj5-rien-a-valider'); await x.appuyer('Autres dépenses (2)'); await x.voir('81,00'); } finally { await x.fin(); }
  x = await ouvrir({ lignes: [P(1, -3490)] });
  try { await x.voir('34,90'); assert.equal(await x.p.getByRole('button', { name: /^Autres dépenses/ }).count(), 0); } finally { await x.fin(); }
});

test('SJ-5 : dépense refusée au moment de valider, puis à la relecture : dite dans les autres, comptée une fois ; l’inverse aussi', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -3490), P(2, -1250)] }), { appuyer, voir } = x;
  try {
    await voir('34,90'); const v = await x.m.vue(), avec = (/** @type {string | null} */ code) => ({ ...v, depenses: v.depenses.map((/** @type {any} */ d) => (d.id === idDe(1) ? { ...d, refus_compter: code } : d)) }), refus = { avant: [400, { ok: false, code: 'part-privee', message: 'M' }], une: true };
    x.etat.post = refus; await appuyer('Ne pas compter'); await voir('Choix refusé'); await voir('34,90'); // premier refus, liste inchangée
    x.etat.post = { ...refus }; x.etat.get = { avant: [200, avec('part-privee')] }; await appuyer('Ne pas compter'); await voir('12,50');
    const dit = await x.p.locator('.alerte').innerText(); assert.match(dit, /ZORGLUB 1, 34,90/); assert.match(dit, /Elle est maintenant dans « Autres dépenses »\./); assert.doesNotMatch(dit, /plus tard|plus à choisir/); assert.equal(await compteur(x), '1 / 1');
    await appuyer('Autres dépenses (1)'); await voir('34,90'); assert.equal(await compteur(x), '1 / 1', 'pas cachée à plus tard');
    x.etat.post = { ...refus, avant: [400, { ok: false, code: 'a-regarder', message: 'M' }] }; x.etat.get = { avant: [200, avec(null)] }; await appuyer('Ne pas compter'); await voir('Elle est maintenant dans « Dépenses à valider ».'); await appuyer('Dépenses à valider (2)'); await voir('34,90'); assert.equal(await compteur(x), '1 / 2');
  } finally { await x.fin(); }
});

test('SJ-5 : envoi muet, « Fermer », changement de groupe, puis la réponse arrive : le groupe reste, les nombres sont refaits', saut, async () => {
  const x = await ouvrir({ lignes: [IMP(1, -8100), P(2, -3490), P(3, -1250)] }, [390, 844], true);
  try {
    await x.voir('34,90'); const tenir = /** @type {any[]} */ ([]); x.etat.post = { tenir, une: true }; await x.appuyer('Ne pas compter'); await x.p.waitForTimeout(200); await x.p.clock.fastForward(21500); await x.voir('Enregistrement non confirmé');
    await x.p.getByRole('button', { name: 'Fermer' }).click(); await x.voir('34,90'); await x.appuyer('Autres dépenses (1)'); await x.voir('81,00'); await x.p.getByRole('button', { name: 'Dépenses à valider (2)' }).waitFor();
    tenir[0](); await x.p.getByRole('button', { name: 'Dépenses à valider (1)' }).waitFor(); assert.match(await x.texte(), /81,00/); assert.equal(await x.p.locator('h1').innerText(), 'Autres dépenses'); assert.equal(await compteur(x), '1 / 1');
  } finally { await x.fin(); }
});

test('SJ-5 : une liste ouverte depuis les autres y revient ; une autre dépense annulée depuis la liste rejoint son groupe ; panne au changement de groupe', saut, async () => {
  const x = await ouvrir({ lignes: [IMP(1, -8100), P(2, -3490), IMP(3, -8300)], decisions: { [idDe(3)]: D(IMP(3, -8300), { choix: 'ne-pas-compter', bien: undefined, nature: undefined }) } }), { p, appuyer, voir } = x;
  try {
    await voir('34,90'); x.etat.get = { avant: [503, { message: 'La base ne répond pas.' }] }; await appuyer('Autres dépenses (1)'); await voir('La base ne répond pas'); x.etat.get = null; await p.getByRole('button', { name: 'Réessayer' }).click(); await voir('81,00');
    await appuyer('Sans justificatif'); await voir('Pas compté'); await x.attendreVerrou(); await p.getByRole('button', { name: /^Annuler : ZORGLUB 3/ }).click(); await x.attendreVerrou(); await p.getByRole('button', { name: /^Confirmer/ }).click(); await voir('Aucun choix enregistré');
    await appuyer('Retour à la liste'); await voir('81,00'); assert.equal(await compteur(x), '1 / 2'); assert.equal(await p.locator('h1').innerText(), 'Autres dépenses');
  } finally { await x.fin(); }
});

test('appli mise à jour : la liste reste ouverte ; à la fin, jamais « C’est terminé » ni « Aucun justificatif manquant »', saut, async () => {
  const perimer = async (/** @type {any} */ m) => { const cle = CLES(AN)[0], v = structuredClone(await m.depot.etatLire(cle)); v.sources.versions[0] += '-ancienne'; await m.depot.etatEcrire(cle, v); };
  for (const [l, h] of [[320, 568], [390, 844], [1440, 900]]) {
    const x = await ouvrir({}, [l, h], true);
    try {
      await x.voir('34,90'); await perimer(x.m); await x.p.reload(); await x.voir('34,90'); await x.appuyer('Ne pas compter'); await x.voir('Rien d’autre à choisir'); await x.voir('La liste et les comptes seront refaits au prochain calcul.');
      assert.doesNotMatch(await x.texte(), /C’est terminé|Aucun justificatif manquant/); assert.equal(Object.keys(await auServeur(x)).length, 1); await verifier(x.p, `maj-fin-${l}`);
      await x.appuyer('Sans justificatif'); await x.voir('Totaux non affichés : l’application a été mise à jour'); assert.doesNotMatch(await x.texte(), /Prouvé/); await verifier(x.p, `maj-liste-${l}`);
    } finally { await x.fin(); }
  }
  const x = await ouvrir({ avant: (/** @type {any} */ sc) => { sc.etat.get = { avant: [200, vueDe({ depenses: [], decisions: [], a_jour: false, code: 'appli-mise-a-jour', charges: null, attente: null })] }; } });
  try { await x.voir('Rien d’autre à choisir'); await x.voir('La liste et les comptes seront refaits au prochain calcul.'); assert.doesNotMatch(await x.texte(), /C’est terminé|Aucun justificatif manquant/); } finally { await x.fin(); }
});
