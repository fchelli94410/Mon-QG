// Lot choix-groupe-2 : écran « Justificatifs », un choix par groupe : règles pures, puis l'écran dans Chromium sur trois tailles, branché sur
// la vraie route (api/_compta_sans_justificatif.js) et un monde inventé (tests/monde-sans-justificatif.js). Sans Chromium, sauté ici, refusé
// en recette. Cas : docs/lancements/LOT-choix-groupe-2.json.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import '../public/sans-justificatif-regles.js';
import '../public/justificatifs-regles.js';
import { LOT_MAX } from '../compta/preuves/groupes-depenses.js';
import { AN, D, IMPOT, LE, P, PLAFOND, SANS_PLAFOND, TOUTES, idDe, monde } from './monde-sans-justificatif.js';

const require = createRequire(import.meta.url), G = /** @type {any} */ (globalThis).Justificatifs;
let chromium = /** @type {any} */ (null);
try { chromium = require('playwright').chromium; } catch { /* pas de navigateur ici */ }
const saut = { skip: chromium ? false : 'Chromium absent' };

const NB = '\u00a0', RIEN = { le: LE, mails: 'rien', documents: 'rien' };
const V = 'virement|zorglubplouc||n', M = 'marchand|poulpe||v';
/** dépense telle que le serveur la rend */
const dep = (/** @type {string} */ id, /** @type {any} */ o = {}) => ({ id, date: '2031-03-10', date_achat: null, montant: -1000, libelle: 'POULPE', bien: null, logement_id: null, code: null, refus_compter: null, natures: TOUTES, recherche: RIEN, nom: 'POULPE', moyen: 'carte', motif: null, banque: 'Banque A', tri: 'cocher', seul: false, groupe: { cle: M, titre: 'POULPE', genre: 'marchand' }, ...o });
const vir = (/** @type {string} */ id, /** @type {any} */ o = {}) => dep(id, { refus_compter: 'beneficiaire-inconnu', natures: [], moyen: 'virement', libelle: 'VIR', groupe: { cle: V, titre: 'ZORGLUB PLOUC', genre: 'virement' }, ...o });
const dec = (/** @type {string} */ id, /** @type {any} */ o = {}) => ({ id, libelle: id, montant: -1000, choix: 'ne-pas-compter', bien: null, nature: null, le: LE, recherche: RIEN, recherche_du_jour: RIEN, etat: 'pas-calculee', code: null, groupe: { cle: V, titre: 'ZORGLUB PLOUC' }, ...o });
const vueDe = (/** @type {any} */ o = {}) => ({ an: AN, a_jour: true, code: null, limites: [], reserves: [], depenses: [], decisions: [], charges: null, attente: null, biens: [{ id: 'b1', nom: 'Bien Un' }, { id: 'b2', nom: 'Bien Deux' }], natures: TOUTES.map((id) => ({ id, lib: id })), papiers_attendus: [], ...o });
const ids = (/** @type {any} */ l) => [...l].map((/** @type {any} */ x) => x.id ?? x);

test('réponse lisible : sans groupe, sans tri ou d’une autre forme = illisible, jamais une liste vide', () => {
  assert.ok(G.lire(vueDe({ depenses: [dep('a')], decisions: [dec('b'), dec('c', { groupe: null })] }), AN)); assert.ok(G.lire(vueDe({ a_jour: false, code: 'pas-calcule', depenses: null }), AN));
  for (const o of [{ groupe: undefined }, { groupe: null }, { groupe: { cle: 'x' } }, { tri: undefined }, { tri: 'zz' }, { seul: undefined }]) assert.equal(G.lire(vueDe({ depenses: [dep('a', o)] }), AN), null, JSON.stringify(o));
  for (const j of [null, {}, vueDe({ an: AN + 1 }), vueDe({ depenses: null }), vueDe({ decisions: [dec('b', { groupe: undefined })] }), vueDe({ decisions: [dec('b', { groupe: 'x' })] })]) assert.equal(G.lire(j, AN), null);
  assert.equal(G.LOT_MAX, LOT_MAX);
});

test('groupes : gros total d’abord, lignes par date ; à trier + à prouver = toutes les dépenses ; titres identiques distingués', () => {
  const v = vueDe({ depenses: [dep('a'), vir('b', { date: '2031-05-01', montant: -6000 }), vir('c', { date: '2031-01-12' }), dep('l', { tri: 'lire' }), dep('p', { tri: 'prouver', code: 'papier-possible', groupe: { cle: 'reglage|p||n', titre: 'Prêts' } }), dep('q', { tri: 'prouver', refus_compter: 'nature-contraire', groupe: { cle: 'reglage|i||n', titre: 'Impôts' } })] }), g = G.groupes(v);
  assert.deepEqual(g.map((/** @type {any} */ x) => [G.nomEnListe(x), x.sous, x.total, x.valider, ids(x.lignes)]), [['ZORGLUB PLOUC, virements', '2 paiements', 7000, false, ['c', 'b']], ['POULPE', '2 paiements', 2000, true, ['a', 'l']]]);
  assert.deepEqual([G.compte(v), G.aProuver(v).length, G.carteProuver(v)], [{ tries: 0, groupes: 2, reste: 4 }, 2, { titre: 'Prêts, Impôts', sous: '2 paiements, justificatif à fournir' }]);
  assert.equal(G.carteProuver(vueDe({ depenses: [dep('p', { tri: 'prouver', recherche: { ...RIEN, mails: 'pas-finie' } })] })).sous, '1 paiement, recherche en cours'); assert.equal(G.carteProuver(vueDe()), null);
  assert.equal(G.carteProuver(vueDe({ depenses: ['A', 'B', 'C', 'D'].map((t) => dep(t, { tri: 'prouver', groupe: { cle: t, titre: t } })) })).titre, 'A, B, C et 1 autre');
  assert.deepEqual([G.raison(v.depenses[4]), G.raison(v.depenses[5])], ['un justificatif possible est à relier', 'impôt, amende ou prêt : le justificatif est nécessaire']);
  const d = G.groupes(vueDe({ depenses: [dep('a'), dep('b', { bien: 'bien-un', logement_id: 'b1', groupe: { cle: 'marchand|poulpe|bienun|v', titre: 'POULPE' } }), dep('c', { refus_compter: 'marchand-a-rembourse', natures: [], groupe: { cle: 'marchand|poulpe||n', titre: 'POULPE' } })] }));
  assert.deepEqual(d.map((/** @type {any} */ x) => x.sous).sort(), ['1 paiement', '1 paiement, Bien Un', '1 paiement, validation impossible']);
  assert.equal(G.nomTrie({ cle: 'virement|||n', titre: 'Virements sans nom' }), 'Virements sans nom');
});

test('coches : motif ou bénéficiaire pas dit jamais cochés, rien dans un groupe déjà trié ; relecture : ligne nouvelle décochée ; 200 au plus', () => {
  const v = vueDe({ depenses: [vir('a'), vir('b', { motif: 'peinture', seul: true }), vir('c', { tri: 'lire' }), vir('d')] }), [g] = G.groupes(v);
  assert.deepEqual(ids(G.cocheesDavance(v, g)), ['a', 'd']); assert.deepEqual(ids(G.cocheesDavance({ ...v, decisions: [dec('z')] }, g)), [], 'ce qui reste a été décoché');
  assert.deepEqual(ids(G.cocheesDavance({ ...v, decisions: [dec('z', { groupe: { cle: V.replace(/n$/, 'v'), titre: 'X' } })] }, g)), [], 'même groupe devenu validable depuis'); assert.deepEqual(ids(G.cocheesDavance(v, g, new Set(['a']))), ['d'], 'décochée à la main');
  assert.deepEqual(ids(G.garder(g, new Set(['a', 'c', 'parti']))), ['a']);
  const w = vueDe({ depenses: Array.from({ length: LOT_MAX + 5 }, (_, i) => vir(String(i))) }), [h] = G.groupes(w); assert.equal(G.cocheesDavance(w, h).size, LOT_MAX); assert.equal(G.corpsAnnuler(AN, h.lignes.map((/** @type {any} */ x) => ({ id: x.id, le: LE }))).lot.length, LOT_MAX);
});

test('logement et nature : ceux du serveur, natures communes aux lignes cochées ; corps envoyé', () => {
  const v = vueDe({ depenses: [dep('a'), dep('b', { natures: SANS_PLAFOND, date: '2031-04-01' })] }), [g] = G.groupes(v), n = (/** @type {string[]} */ c) => G.questions(v, g, new Set(c)).natures.map((/** @type {any} */ x) => x.id);
  assert.deepEqual([n(['a']), n(['a', 'b']), n(['b'])], [TOUTES, SANS_PLAFOND, SANS_PLAFOND]);
  const q = G.questions(v, g, new Set(['a'])); assert.deepEqual([G.manque(q, { bien: null, nature: null }), G.pret(q, { bien: 'b1', nature: 'internet' }), G.pret(q, { bien: 'zz', nature: 'internet' })], [['le logement', 'la nature'], true, false]);
  const w = vueDe({ depenses: [dep('a', { bien: 'parti' })] }), k = G.questions(w, G.groupes(w)[0], new Set(['a'])); assert.match(k.refus, /non reconnu/); assert.equal(G.pret(k, { bien: 'b1', nature: 'internet' }), false);
  assert.deepEqual(G.corpsChoix(AN, g.lignes, { bien: 'b1', nature: 'internet' }), { an: AN, choix: 'compter', bien: 'b1', nature: 'internet', annee_charge: AN, lot: [{ ligne: 'a', vu: RIEN }, { ligne: 'b', vu: RIEN }] });
  assert.deepEqual(G.corpsChoix(AN, [g.lignes[0]], null), { an: AN, choix: 'ne-pas-compter', lot: [{ ligne: 'a', vu: RIEN }] });
});

test('lignes : date sans l’année en cours, motif, date d’achat, papier à lire ; libellé écrit dès que les lignes d’un groupe ne disent pas la même chose', () => {
  const l = (/** @type {any} */ d, autres = [d]) => G.ligne(d, G.groupes(vueDe({ depenses: autres }))[0], AN);
  assert.deepEqual(l(dep('a', { date: '2031-01-12' })), { date: '12 janvier', detail: 'Carte, Banque A', libelle: '', avant: '' });
  assert.equal(l(dep('a', { date: '2030-12-30' })).date, '30 décembre 2030'); assert.equal(l(dep('a', { date_achat: '2031-03-08' })).detail, 'Carte, Banque A, achat du 8 mars'); assert.equal(l(dep('a', { moyen: null, banque: null })).detail, 'Paiement');
  const sans = vir('s', { libelle: 'VIREMENT EMIS WEB ZORGLUB', groupe: { cle: 'virement|||n', titre: 'Virements sans nom' } }); assert.equal(l(sans).libelle, sans.libelle); assert.equal(l(vir('b')).libelle, '');
  assert.equal(l(vir('b', { motif: 'peinture' })).detail, 'Virement, motif : peinture');
  assert.equal(l(dep('a', { tri: 'lire', recherche: { ...RIEN, mails: 'montant-trouve' } })).avant, 'Un mail à lire avant'); assert.equal(l(dep('a', { tri: 'lire', recherche: { ...RIEN, documents: 'possible' } })).avant, 'Un document à lire avant');
  const a = dep('a', { libelle: 'CARTE 10/03 DUPLO 12 MENUISERIE' }), b = dep('b', { libelle: 'CARTE 11/03 DUPLO 14 PLOMBERIE' }), c = dep('c', { libelle: 'CARTE 12/03 DUPLO 12 MENUISERIE' });
  assert.equal(l(a, [a, b]).libelle, a.libelle); assert.equal(l(a, [a, c]).libelle, ''); assert.equal(l(dep('x', { moyen: 'cheque', libelle: 'CHEQUE 12', groupe: { cle: 'cheque|||n', titre: 'Chèques' } })).libelle, 'CHEQUE 12');
});

test('envoi en doute : « enregistré » seulement si le même choix est dans la liste pour toutes ses lignes', () => {
  const c = G.corpsChoix(AN, [dep('a'), dep('b')], { bien: 'b1', nature: 'internet' }), o = { choix: 'compter', bien: 'b1', nature: 'internet' }, vu = (/** @type {any[]} */ l, corps = c) => G.abouti(vueDe({ decisions: l }), corps);
  assert.deepEqual([vu([dec('a', o), dec('b', o)]), vu([dec('a', o)]), vu([dec('a', o), dec('b')]), vu([dec('a', o), dec('b', { ...o, bien: 'b2' })])], [true, false, false, false]);
  const r = G.corpsAnnuler(AN, [{ id: 'a', le: LE }]); assert.deepEqual([vu([], r), vu([dec('a')], r), vu([dec('a', { le: 'plus tard' })], r)], [true, false, true]);
});

test('ordre et compteurs : groupe entamé = trié, ses lignes restent à trier ; suivant saute choix et « Plus tard »', () => {
  const v = vueDe({ depenses: [vir('a'), dep('b'), dep('c', { montant: -9, groupe: { cle: 'x', titre: 'X' } })], decisions: [dec('d'), dec('e', { groupe: { cle: 'vieux', titre: 'VIEUX' } }), dec('f', { groupe: null })] }), o = G.ordre([], v);
  assert.deepEqual(G.compte(v), { tries: 2, groupes: 4, reste: 3 }); assert.deepEqual(o, [V, 'vieux', M, 'x']); assert.deepEqual(G.ordre(['x', 'parti', M], v), ['x', M, V, 'vieux']);
  assert.equal(G.suivant(v, o, new Set()), M); assert.equal(G.suivant(v, o, new Set([M])), 'x'); assert.equal(G.suivant(v, o, new Set([M, 'x'])), null);
});

test('choix enregistrés : un rang par groupe et par choix ; choix seul à son nom ; refusé ou inconnu = « À revoir » ; état des comptes en mots', () => {
  const c = G.choix(vueDe({ decisions: [dec('a'), dec('b'), dec('c', { choix: 'compter', bien: 'b1', nature: 'internet', etat: 'comptee' }), dec('d', { groupe: null, recherche_du_jour: { ...RIEN, mails: 'montant-trouve' } }), dec('e', { etat: 'refusee', code: 'papier-retrouve' }), dec('f', { etat: 'zz' })] }));
  assert.deepEqual(c.map((/** @type {any} */ s) => [s.titre, s.rangs.map((/** @type {any} */ x) => [x.nom, x.sous, x.detail, x.note])]), [
    ['À revoir', [['Virements à ZORGLUB PLOUC', `1 paiement, 10,00${NB}€`, '', 'Pas pris en compte : un justificatif a été trouvé.'], ['Virements à ZORGLUB PLOUC', `1 paiement, 10,00${NB}€`, '', 'Pas pris en compte : à vérifier.']]],
    ['Pas compté', [['Virements à ZORGLUB PLOUC', `2 paiements, 20,00${NB}€`, '', ''], ['d', `1 paiement, 10,00${NB}€`, '', 'Un justificatif possible a été trouvé depuis.']]],
    ['Compté, sans justificatif', [['Virements à ZORGLUB PLOUC', `1 paiement, 10,00${NB}€`, 'Bien Un, internet', '']]]]);
  assert.deepEqual(['choix-a-calculer', 'appli-mise-a-jour', 'pas-calcule'].map((code) => G.etat(vueDe({ a_jour: false, code }))), ['Les comptes seront refaits au prochain calcul.', 'Les comptes seront refaits au prochain calcul.', 'Les comptes de cette année ne sont pas encore calculés.']); assert.equal(G.etat(vueDe()), '');
});

// ——— l'écran, dans Chromium
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' });
/** serveur local : vrais fichiers, vraie route ; etat.get, etat.post : panne à jouer { avant: [statut, corps] | 'coupe', perdre, retenir } */
async function scene(/** @type {any} */ o = {}) {
  const m = await monde(o), posts = /** @type {any[]} */ ([]), etat = /** @type {any} */ ({ get: null, post: null, heure: 0 });
  const s = http.createServer(async (req, res) => {
    const u = new URL(String(req.url), 'http://x'), rendre = (/** @type {number} */ n, /** @type {any} */ c, type = 'application/json') => { res.writeHead(n, { 'Content-Type': type }); res.end(typeof c === 'string' ? c : JSON.stringify(c)); };
    try {
      if (u.pathname === '/api/home') {
        const poste = req.method === 'POST', panne = poste ? etat.post : etat.get; let b = '';
        if (poste) { for await (const x of req) b += x; posts.push(JSON.parse(b)); }
        if (panne && panne.avant) return panne.avant === 'coupe' ? req.socket.destroy() : rendre(panne.avant[0], panne.avant[1]);
        const r = await m.appel({ url: req.url, method: req.method, headers: {}, ...(poste ? { body: JSON.parse(b) } : {}) }, { isLoggedIn: () => true, porte: async () => {}, maintenant: () => new Date(Date.UTC(2032, 0, 5, 10, etat.heure++)).toISOString() });
        if (panne && panne.retenir) await new Promise((ok) => { panne.retenir.push(() => ok(null)); });
        return panne && panne.perdre ? req.socket.destroy() : rendre(r.s, r.c);
      }
      const f = ['/justificatifs', '/sans-justificatif'].includes(u.pathname) ? `${u.pathname}.html` : u.pathname;
      if (f === '/' || f === '/compta') return rendre(200, '<p>ailleurs</p>', 'text/html');
      return rendre(200, await readFile(new URL('../public' + f, import.meta.url), 'utf8'), TYPES[f.slice(f.lastIndexOf('.'))]);
    } catch (e) { return rendre(404, String(e), 'text/plain'); }
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(null)));
  return { m, s, posts, etat, base: `http://127.0.0.1:${/** @type {any} */ (s.address()).port}` };
}
/** @type {any} */ let nav;
before(async () => { if (chromium) nav = await chromium.launch(); });
after(async () => { if (nav) await nav.close(); });

async function ouvrir(/** @type {any} */ o = {}, [l, h] = [390, 844], horloge = false) {
  const sc = await scene(o), ctx = await nav.newContext({ viewport: { width: l, height: h }, deviceScaleFactor: process.env.CAPTURES ? 2 : 1, isMobile: l < 700, hasTouch: l < 700, locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await ctx.newPage(), erreurs = /** @type {string[]} */ ([]);
  p.setDefaultTimeout(8000); p.on('pageerror', (/** @type {Error} */ e) => erreurs.push(e.message));
  if (horloge) await p.clock.install();
  if (o.avant) o.avant(sc);
  await p.goto(`${sc.base}${o.adresse || `/justificatifs?an=${AN}`}`, { waitUntil: 'domcontentloaded' });
  const verrou = () => (horloge ? p.clock.fastForward(700) : p.waitForTimeout(650)), bouton = (/** @type {string | RegExp} */ nom) => p.getByRole('button', { name: nom, exact: true });
  const appuyer = async (/** @type {string | RegExp} */ nom) => { await verrou(); await bouton(nom).click(); }, titre = (/** @type {string} */ t) => p.getByRole('heading', { name: t, exact: true }).waitFor();
  /** coche ou décoche la ligne de ce rang */
  const cocher = async (rang = 0) => { await verrou(); await p.getByRole('checkbox').nth(rang).click(); };
  const cases = () => p.getByRole('checkbox').evaluateAll((/** @type {Element[]} */ x) => x.map((e) => e.getAttribute('aria-checked') === 'true'));
  return { ...sc, p, verrou, bouton, appuyer, titre, cocher, cases, voir: (/** @type {string | RegExp} */ t) => p.getByText(t).first().waitFor(), texte: () => p.locator('#app').innerText(), choix: async () => (await sc.m.vue()).decisions.map((/** @type {any} */ d) => [d.id, d.choix]).sort(),
    fin: async () => { await ctx.close(); sc.s.closeAllConnections(); sc.s.close(); assert.deepEqual(erreurs, []); } };
}
/** rien ne déborde ni ne se recouvre ; boutons entiers, assez grands et visibles */
const verifier = async (/** @type {any} */ p, /** @type {string} */ nom) => {
  const pbs = await p.evaluate(() => {
    const l = [], r = (/** @type {Element} */ e) => e.getBoundingClientRect(), bas = document.querySelector('.bas'), q = document.querySelector('.q');
    if (document.documentElement.scrollWidth > innerWidth || (q && q.scrollWidth > q.clientWidth)) l.push('déborde en largeur');
    if (bas && (r(bas).bottom > innerHeight + 1 || r(bas).top < 0)) l.push('boutons du bas hors de l’écran');
    if (bas && q && r(q).bottom > r(bas).top + 1) l.push('le bas recouvre le milieu');
    if (q && r(q).height < 120) l.push(`milieu trop petit (${Math.round(r(q).height)})`);
    for (const b of document.querySelectorAll('button')) { if (r(b).height < 44) l.push(`bouton trop petit : ${b.textContent}`); if (b.scrollWidth > b.clientWidth + 1) l.push(`texte coupé : ${b.textContent}`); }
    return l;
  });
  assert.deepEqual(pbs, [], nom);
  if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/${nom}.png` });
};
const VIR = 'VIR INSTANTANE EMIS WERO | POUR: ZORGLUB PLOUC', PERSONNE = /^ZORGLUB PLOUC, virements/;
const virement = (/** @type {number} */ r, /** @type {string} */ date, montant = -6000, motif = '') => P(r, montant, { date, libelle: VIR + (motif ? ` | MOTIF: ${motif}` : '') });
const achat = (/** @type {number} */ r, /** @type {string} */ date, /** @type {number} */ montant, o = {}) => P(r, montant, { date, libelle: 'CARTE X1 09/03 POULPE', ...o });
/** le monde de la maquette : cinq virements dont un avec motif, trois achats dont un avec un mail, un impôt */
const MAQUETTE = { lignes: [virement(1, '2031-01-12'), virement(2, '2031-02-09'), virement(3, '2031-03-03', -5000, 'peinture'), virement(4, '2031-04-14'), virement(5, '2031-05-11'), achat(6, '2031-02-06', -720), achat(7, '2031-03-18', -830), achat(8, '2031-06-09', -850), P(9, -900, { regle: IMPOT })],
  recherche: { 8: { etat: 'montant-dans-un-mail', complet: false, avec: 1 } } };

for (const [l, h] of [[390, 844], [360, 640], [1440, 900]]) test(`parcours ${l} × ${h} : les quatre écrans, choix par groupe, totaux du calcul, annulation`, saut, async () => {
  const x = await ouvrir(MAQUETTE, [l, h]), { p, appuyer, titre, bouton, posts } = x, t = `${l}x${h}`;
  try {
    await titre(`Justificatifs ${AN}`); let s = await x.texte(); await verifier(p, `${t}-1-groupes`);
    assert.match(s, /À trier\s+8\s+À prouver\s+1/); assert.match(s, /À trier, 2 groupes/); assert.match(s, /ZORGLUB PLOUC, virements\s+5 paiements\s+290,00/); assert.match(s, /POULPE\s+3 paiements\s+24,00/); assert.match(s, /À prouver, rien à trier\s+Impôts et amendes\s+1 paiement, justificatif à fournir/);
    await appuyer(PERSONNE); await titre('Virements'); await verifier(p, `${t}-2-virements`); s = await x.texte();
    assert.match(s, /1 \/ 2/); assert.match(s, /240,00.*\s+4 paiements cochés sur 5/); assert.match(s, /3 mars\s+Virement, motif : peinture/); assert.deepEqual(await x.cases(), [true, true, false, true, true]); assert.equal(await p.getByText('Valider').count(), 0);
    await x.cocher(0); await x.voir('180,00'); assert.equal(await p.locator('#dit').innerText(), `3 paiements cochés sur 5, 180,00${NB}€`); await x.cocher(0); await x.voir('240,00'); assert.equal(posts.length, 0);
    await x.verrou(); await bouton('Ne pas compter les 4').dblclick(); await titre('Choix enregistrés'); s = await x.texte(); assert.equal(posts.length, 1, 'double appui : un seul envoi'); assert.deepEqual(posts[0].lot.map((/** @type {any} */ y) => y.ligne), [1, 2, 4, 5].map(idDe)); assert.match(s, /1 sur 2\s+Reste à trier\s+4/); assert.match(s, /Pas compté\s+Virements à ZORGLUB PLOUC\s+4 paiements, 240,00/); await x.voir('Les comptes seront refaits au prochain calcul.');
    await appuyer('Groupe suivant'); await titre('Dépenses à valider'); s = await x.texte(); assert.match(s, /2 \/ 2/); assert.match(s, /2 paiements cochés sur 3\s+15,50/); assert.match(s, /9 juin\s+Un mail à lire avant/); assert.deepEqual(await x.cases(), [true, true]);
    assert.equal(await bouton('Valider les 2 sans justificatif').isDisabled(), true); await x.voir('À préciser : le logement, la nature.'); assert.equal(await bouton('Ne pas compter').isDisabled(), false); assert.equal(await p.locator('.puce[aria-pressed=true]').count(), 0, 'rien de choisi d’avance');
    await appuyer('Bien Un'); await x.voir('À préciser : la nature.'); await appuyer('Internet, téléphone'); await x.voir('En cas de contrôle, l’administration fiscale peut les refuser.'); await verifier(p, `${t}-3-valider`);
    await appuyer('Valider les 2 sans justificatif'); await titre('Choix enregistrés'); await x.voir('Compté, sans justificatif'); await verifier(p, `${t}-4-choix`); s = await x.texte(); assert.match(s, /2 sur 2\s+Reste à trier\s+2/); assert.match(s, /POULPE\s+2 paiements, 15,50.*\s+Bien Un, Internet, téléphone/);
    assert.deepEqual([posts[1].choix, posts[1].bien, posts[1].nature, posts[1].annee_charge, posts[1].lot.length], ['compter', 'b1', 'internet', AN, 2]); assert.equal(await bouton('Groupe suivant').count(), 0); assert.equal((await x.choix()).length, 6);
    // le calcul de la nuit suit les choix ; les deux lignes laissées restent, décochées
    await x.m.calculer(); assert.equal((await x.m.vue()).charges.sans_justificatif, 1550); await appuyer('Retour aux groupes'); await titre(`Justificatifs ${AN}`); assert.match(await x.texte(), /À trier\s+2/);
    await appuyer(PERSONNE); await titre('Virements'); assert.deepEqual(await x.cases(), [false]); await x.voir('Aucun paiement coché.'); assert.equal(await bouton('Ne pas compter').isDisabled(), true); await appuyer('Retour'); await titre(`Justificatifs ${AN}`);
    await appuyer('Choix enregistrés (6)'); await titre('Choix enregistrés'); const annuler = 'Annuler : Virements à ZORGLUB PLOUC';
    await appuyer(annuler); await bouton(/^Confirmer l’annulation/).waitFor(); await p.locator('h1').click(); await bouton(annuler).waitFor(); assert.equal(posts.length, 2, 'appui ailleurs : rien d’annulé');
    await appuyer(annuler); await appuyer(/^Confirmer l’annulation/); await x.voir('1 sur 2'); assert.equal(posts[2].annuler, true); assert.equal((await x.choix()).length, 2); assert.equal(await bouton('Groupe suivant').count(), 1, 'le groupe annulé est de nouveau à trier'); await appuyer('Retour'); await x.voir('5 paiements');
  } finally { await x.fin(); }
});

test('« Plus tard » : rien d’enregistré, groupe suivant, puis l’accueil ; retour du navigateur ; appui au même endroit sans effet', saut, async () => {
  const x = await ouvrir(MAQUETTE);
  try {
    await x.appuyer(PERSONNE); await x.titre('Virements'); await x.p.getByRole('button', { name: 'Plus tard' }).click({ delay: 0 }); await x.p.waitForTimeout(50); await x.titre('Virements'); // encore verrouillé
    await x.appuyer('Plus tard'); await x.titre('Dépenses à valider'); await x.p.goBack(); await x.titre('Virements'); await x.p.goForward(); await x.titre('Dépenses à valider');
    await x.appuyer('Plus tard'); await x.titre(`Justificatifs ${AN}`); assert.match(await x.texte(), /À trier\s+8/); assert.equal(x.posts.length, 0); await x.appuyer('Retour'); await x.voir('ailleurs');
  } finally { await x.fin(); }
});

test('rechargement, retour et « Plus tard » : une ligne décochée ne revient jamais cochée', saut, async () => {
  const x = await ouvrir(MAQUETTE);
  try {
    await x.appuyer(PERSONNE); await x.titre('Virements'); await x.cocher(0); await x.voir('3 paiements cochés sur 5'); await x.p.reload(); await x.titre('Virements'); assert.deepEqual(await x.cases(), [false, true, false, true, true]);
    await x.appuyer('Plus tard'); await x.titre('Dépenses à valider'); await x.appuyer(/^9 juin/); await x.voir('un mail au même montant'); await x.appuyer('Plus tard'); await x.titre('Dépenses à valider'); await x.p.goBack(); await x.titre('Virements'); assert.deepEqual(await x.cases(), [false, true, false, true, true]);
    await x.appuyer('Ne pas compter les 3'); await x.titre('Choix enregistrés'); assert.deepEqual(x.posts[0].lot.map((/** @type {any} */ y) => y.ligne), [2, 4, 5].map(idDe)); await x.appuyer(/^Annuler/); await x.appuyer(/^Confirmer/); await x.voir('0 sur 2'); await x.appuyer('Retour'); await x.appuyer(PERSONNE); assert.deepEqual(await x.cases(), [false, true, false, true, true]);
  } finally { await x.fin(); }
});

test('liste devenue indisponible sur « À prouver » : dit, jamais « rien » ; groupe fait seulement d’un mail à lire ; dépense ouverte avec un papier possible : raison dite', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -900, { regle: IMPOT }), achat(2, '2031-02-06', -720), P(3, -700, { verdict: { pieces: ['p'] } })], recherche: { 2: { etat: 'montant-dans-un-mail', complet: false, avec: 1 } } });
  try {
    await x.appuyer(/^POULPE/); await x.titre('Dépenses à valider'); assert.deepEqual([await x.cases(), await x.p.locator('.puce').count(), await x.bouton('Ne pas compter').count()], [[], 0, 0]); await x.appuyer('Plus tard');
    await x.appuyer(/^Impôts/); await x.titre('À prouver'); x.etat.get = { avant: [200, { an: AN, a_jour: false, code: 'a-recalculer', depenses: null, decisions: [], charges: null, biens: [], natures: [] }] }; await x.p.reload(); await x.voir('Les comptes ont changé, ils doivent être recalculés.'); assert.doesNotMatch(await x.texte(), /[Rr]ien à/);
    await x.p.goto(`${x.base}/sans-justificatif?an=${AN}&d=${encodeURIComponent(idDe(3))}`); x.etat.get = null; await x.p.reload(); await x.voir('Choix impossible pour cette dépense : un justificatif possible est à relier.');
  } finally { await x.fin(); }
});

test('refus parce que les comptes ont changé : la vraie raison, jamais « à vérifier »', saut, async () => {
  const x = await ouvrir(MAQUETTE);
  try {
    await x.appuyer(PERSONNE); await x.titre('Virements'); x.etat.post = { avant: [409, { ok: false, code: 'a-recalculer' }] }; await x.appuyer('Ne pas compter les 4'); await x.voir('Rien n’est enregistré'); await x.voir('Les comptes ont changé, ils doivent être recalculés.'); assert.doesNotMatch(await x.texte(), /à vérifier/);
  } finally { await x.fin(); }
});

test('mail à lire : la dépense s’ouvre seule, son choix fait on revient au groupe, lignes décochées gardées ; déjà tranchée : dit', saut, async () => {
  const x = await ouvrir(MAQUETTE);
  try {
    await x.appuyer(/^POULPE/); await x.titre('Dépenses à valider'); await x.cocher(1); await x.voir('1 paiement coché sur 3'); await x.appuyer('Bien Deux');
    await x.appuyer(/^9 juin/); await x.voir('un mail au même montant'); let s = await x.texte(); assert.match(s, /8,50/); assert.doesNotMatch(s, /1 \/ /); await verifier(x.p, 'une-depense');
    await x.appuyer('Plus tard'); await x.titre('Dépenses à valider'); assert.deepEqual(await x.cases(), [true, false]); await x.appuyer(/^9 juin/); await x.voir('un mail au même montant');
    await x.appuyer('Ne pas compter'); await x.titre('Dépenses à valider'); s = await x.texte(); assert.match(s, /1 paiement coché sur 2/); assert.deepEqual(await x.cases(), [true, false]); assert.equal(await x.bouton('Bien Deux').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await x.choix(), [[idDe(8), 'ne-pas-compter']]); await x.p.goto(`${x.base}/sans-justificatif?an=${AN}&d=${encodeURIComponent(idDe(8))}`); await x.voir('Un choix est déjà enregistré pour cette dépense.'); assert.doesNotMatch(await x.texte(), /60,00/);
    await x.appuyer('Retour aux groupes'); await x.titre(`Justificatifs ${AN}`);
  } finally { await x.fin(); }
});

test('à prouver : raison dite ; sans papier possible, la dépense s’ouvre ; avec un papier, aucun choix', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -900, { regle: IMPOT }), P(2, -700, { verdict: { pieces: ['p'] } })] });
  try {
    await x.voir('Rien à trier'); await x.appuyer(/^Impôts et amendes, ZORGLUB 2/); await x.titre('À prouver'); const s = await x.texte(); assert.match(s, /Raison : impôt, amende ou prêt/); assert.match(s, /Raison : un justificatif possible est à relier/); await verifier(x.p, 'a-prouver');
    assert.equal(await x.p.locator('button.rang').count(), 1); await x.appuyer(/^ZORGLUB 1/); await x.voir('Validation sans justificatif impossible'); await x.appuyer('Ne pas compter'); await x.titre('À prouver'); assert.deepEqual(await x.choix(), [[idDe(1), 'ne-pas-compter']]);
  } finally { await x.fin(); }
});

test('natures communes seulement ; nature devenue interdite retirée ; logement de la ligne choisi d’avance ; logement non reconnu dit', saut, async () => {
  const x = await ouvrir({ lignes: [achat(1, '2031-01-05', -1000), achat(2, '2031-02-05', -(PLAFOND + 100)), P(3, -500, { bien: 'bien-un', libelle: 'CARTE X1 09/03 CALMAR' }), P(4, -400, { bien: 'parti', libelle: 'CARTE X1 09/03 SEICHE' })] });
  try {
    await x.appuyer(/^POULPE/); await x.titre('Dépenses à valider'); assert.equal(await x.bouton('Petites fournitures').count(), 0); await x.cocher(1); await x.appuyer('Bien Un'); await x.appuyer('Petites fournitures'); assert.equal(await x.bouton('Valider sans justificatif').isDisabled(), false);
    await x.cocher(1); await x.voir('À préciser : la nature.'); assert.equal(await x.bouton('Valider les 2 sans justificatif').isDisabled(), true); await x.cocher(1); await x.voir('1 paiement coché sur 2'); assert.equal(await x.bouton('Petites fournitures').getAttribute('aria-pressed'), 'false', 'retirée : à redire');
    await x.appuyer('Plus tard'); await x.titre('Dépenses à valider'); assert.deepEqual(await x.p.locator('.puce[data-c=bien]').allInnerTexts(), ['Bien Un']); assert.equal(await x.bouton('Bien Un').getAttribute('aria-pressed'), 'true');
    await x.appuyer('Plus tard'); await x.titre(`Justificatifs ${AN}`); await x.appuyer(/^SEICHE/); await x.titre('À prouver'); await x.voir('le logement n’est pas reconnu dans les réglages'); assert.equal(await x.p.getByText('Valider').count(), 0);
  } finally { await x.fin(); }
});

test('chèques et paiements sans nom : rien de coché, numéro lisible ; recherche pas faite : dit', saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -900, { libelle: 'CHEQUE 12' }), P(2, -800, { libelle: 'CHEQUE 13' }), achat(3, '2031-01-05', -700)], recherche: { 3: { ligne: 'autre' } } });
  try {
    await x.appuyer(/^Chèques/); await x.titre('Chèques'); assert.deepEqual(await x.cases(), [false, false]); await x.voir('CHEQUE 12'); assert.equal(await x.bouton('Ne pas compter').isDisabled(), true); await x.appuyer('Plus tard');
    await x.titre('Dépenses à trier'); await x.voir('la recherche du justificatif n’est pas encore faite'); assert.equal(await x.bouton('Ne pas compter').isDisabled(), false);
  } finally { await x.fin(); }
});

test('refus : rien d’enregistré, dépense nommée et décochée, les autres coches gardées ; ligne nouvelle décochée', saut, async () => {
  const x = await ouvrir({ lignes: [virement(1, '2031-01-12'), virement(2, '2031-02-09'), virement(3, '2031-03-09')] });
  try {
    await x.appuyer(PERSONNE); await x.titre('Virements'); await x.m.appel({ method: 'POST', body: { an: AN, ligne: idDe(2), choix: 'ne-pas-compter' } }, { isLoggedIn: () => true, porte: async () => {}, maintenant: () => LE }); // un autre onglet, autrement
    const cle = `sans-justificatif:${AN}`, e = await x.m.depot.etatLire(cle); await x.m.depot.etatEcrire(cle, { ...e, decisions: { [idDe(2)]: { ...e.decisions[idDe(2)], choix: 'compter', bien: 'b1', nature: 'internet', annee_charge: AN } } });
    await x.appuyer('Ne pas compter les 3'); await x.voir('Rien n’est enregistré'); const s = await x.texte(); assert.match(s, /POUR: ZORGLUB PLOUC, 60,00.*, 9 février 2031/); assert.match(s, /un autre choix est déjà enregistré pour cette dépense\. Ce paiement est décoché/); assert.deepEqual(await x.cases(), [true, true]); assert.equal((await x.choix()).length, 1); await verifier(x.p, 'refus');
    await x.appuyer('Ne pas compter les 2'); await x.titre('Choix enregistrés'); assert.equal((await x.choix()).length, 3);
  } finally { await x.fin(); }
});

test('mails trouvés entre-temps pour deux lignes cochées : les deux perdent leur case ; refus d’une ligne encore à cocher : décochée ; doute gardé après un second essai refusé', saut, async () => {
  const x = await ouvrir({ lignes: [1, 2, 3, 4].map((r) => virement(r, `2031-0${r}-10`)) });
  try {
    await x.appuyer(PERSONNE); await x.titre('Virements'); const cle = `recherche-papier:${AN}`, r = await x.m.depot.etatLire(cle); await x.m.depot.etatEcrire(cle, { ...r, lignes: r.lignes.map((/** @type {any} */ y, /** @type {number} */ i) => (i < 2 ? { ...y, etat: 'montant-dans-un-mail', complet: false, avec: 1 } : y)) });
    await x.appuyer('Ne pas compter les 4'); await x.voir('la recherche du justificatif a changé'); await x.voir('2 paiements cochés sur 4'); assert.deepEqual(await x.cases(), [true, true]); assert.equal(await x.p.getByText('Un mail à lire avant').count(), 2);
    x.etat.post = { avant: [400, { ok: false, code: 'groupe-change', ligne: idDe(3) }] }; await x.appuyer('Ne pas compter les 2'); await x.voir('la dépense a changé de groupe'); await x.voir('Ce paiement est décoché.'); assert.deepEqual(await x.cases(), [false, true]);
    x.etat.post = { perdre: true }; await x.appuyer('Ne pas compter'); await x.voir('Enregistrement non confirmé'); x.etat.post = { avant: [423, { ok: false, code: 'sauvegarde', message: 'rien n’est enregistré' }] }; await x.bouton('Réessayer').click(); await x.voir('L’envoi a peut-être été enregistré'); assert.doesNotMatch(await x.p.locator('body').innerText(), /[Pp]as enregistré|rien n’est/);
    await x.bouton('Fermer').click(); await x.voir('Choix enregistré'); assert.deepEqual(await x.choix(), [[idDe(4), 'ne-pas-compter']]);
  } finally { await x.fin(); }
});

test('réponse perdue après l’écriture : « non confirmé », Réessayer n’écrit rien en double ; Fermer montre le vrai état', saut, async () => {
  const x = await ouvrir(MAQUETTE);
  try {
    await x.appuyer(PERSONNE); await x.titre('Virements'); x.etat.post = { perdre: true }; await x.appuyer('Ne pas compter les 4'); await x.voir('Enregistrement non confirmé'); assert.doesNotMatch(await x.p.locator('body').innerText(), /[Pp]as enregistré|[Rr]ien n’est/);
    x.etat.post = null; await x.bouton('Réessayer').click(); await x.titre('Choix enregistrés'); assert.equal((await x.m.depot.etatLire(`sans-justificatif:${AN}`)).historique.length, 4); assert.deepEqual(x.posts.at(-1), x.posts[0]);
    await x.appuyer('Groupe suivant'); await x.appuyer('Bien Un'); await x.appuyer('Internet, téléphone'); x.etat.post = { perdre: true }; await x.appuyer('Valider les 2 sans justificatif'); await x.voir('Enregistrement non confirmé'); await x.bouton('Fermer').click(); await x.voir('Choix enregistré'); assert.match(await x.texte(), /POULPE, 2 paiements|Choix enregistré/);
    for (const [n, corps, mot] of /** @type {[number, any, string][]} */ ([[423, { ok: false, code: 'sauvegarde', message: 'La sauvegarde n’est pas à jour.' }, 'La sauvegarde n’est pas à jour.'], [401, { code: 'login' }, 'Reconnectez-vous']])) { x.etat.post = { avant: [n, corps] }; await x.appuyer('Retour'); await x.appuyer(PERSONNE); await x.titre('Virements'); if (!(await x.cases())[0]) await x.cocher(); await x.appuyer('Ne pas compter'); await x.voir('Pas enregistré'); await x.voir(mot); await x.bouton('Fermer').click(); await x.titre('Virements'); }
  } finally { await x.fin(); }
});

test('envoi muet 21 s : jamais coupé ; Fermer dit qu’il peut aboutir ; sa réponse tardive fait relire la liste', saut, async () => {
  const x = await ouvrir(MAQUETTE, [390, 844], true), t = /** @type {(() => void)[]} */ ([]);
  try {
    await x.appuyer(PERSONNE); await x.titre('Virements'); x.etat.post = { retenir: t }; await x.appuyer('Ne pas compter les 4'); while (!t.length) await x.p.waitForTimeout(20); await x.p.clock.fastForward(21500); await x.voir('Enregistrement non confirmé');
    await x.bouton('Fermer').click(); await x.voir('Choix enregistré'); t[0](); await x.p.waitForTimeout(200); assert.equal(x.posts.length, 1); assert.equal((await x.choix()).length, 4);
  } finally { await x.fin(); }
});

test('lecture : pas calculée, illisible, coupée, session fermée, comptes à refaire : dits, jamais « rien à trier » ni 0', saut, async () => {
  const x = await ouvrir({ lignes: MAQUETTE.lignes, sansCalcul: true });
  try {
    await x.voir('Les comptes de cette année ne sont pas encore calculés.'); assert.doesNotMatch(await x.texte(), /Rien à trier|\b0\b/); await verifier(x.p, 'pas-calculee');
    for (const [panne, mot] of /** @type {[any, string][]} */ ([[[200, { an: AN }], 'la réponse est illisible.'], ['coupe', 'La liste n’a pas pu être lue'], [[503, { message: 'M5' }], 'M5']])) { x.etat.get = { avant: panne }; await x.p.reload(); await x.voir(mot); assert.doesNotMatch(await x.texte(), /Rien à trier/); }
    x.etat.get = null; await x.m.calculer(); await x.bouton('Réessayer').click(); await x.voir('À trier, 2 groupes'); x.etat.get = { avant: [401, {}] }; await x.p.reload(); await x.voir('Reconnectez-vous');
  } finally { await x.fin(); }
});

const LONG = 'CARTE X1 09/03 ZORGLUB <b>GRAS</b> & "CIE" <img src=x onerror=window.pirate=1> AVEC BEAUCOUP DE MOTS POUR UN NOM TRÈS TRÈS LONG';
for (const [l, h] of [[360, 640], [1440, 900]]) test(`textes hostiles, montants longs et quarante lignes, ${l} × ${h} : tels quels, rien ne déborde`, saut, async () => {
  const x = await ouvrir({ lignes: [P(1, -123456789, { libelle: LONG }), ...Array.from({ length: 40 }, (_, i) => virement(i + 2, `2031-03-${String((i % 28) + 1).padStart(2, '0')}`))] }, [l, h]);
  try {
    await x.voir('À trier, 2 groupes'); assert.match(await x.texte(), /<b>GRAS<\/b>/); await verifier(x.p, `long-${l}-groupes`); await x.appuyer(/^ZORGLUB <b>/); await x.titre('Dépenses à valider'); await verifier(x.p, `long-${l}-valider`); await x.appuyer('Plus tard'); await x.titre('Virements'); await verifier(x.p, `long-${l}-virements`); assert.equal((await x.cases()).length, 40);
    assert.equal(await x.p.evaluate(() => /** @type {any} */ (window).pirate), undefined);
    await x.verrou(); await x.p.getByRole('checkbox').first().focus(); await x.p.keyboard.press('Space'); await x.voir('39 paiements cochés sur 40'); await x.verrou(); await x.bouton('Ne pas compter les 39').focus(); for (let i = 0; i < 5; i++) await x.p.keyboard.down('Enter'); await x.p.keyboard.up('Enter'); await x.titre('Choix enregistrés'); assert.equal(x.posts.length, 1);
    await x.p.setViewportSize({ width: 844, height: 390 }); await x.appuyer('Retour aux groupes'); await x.appuyer(/^ZORGLUB <b>/); await x.titre('Dépenses à valider'); await x.appuyer('Plus tard');
  } finally { await x.fin(); }
});

test('choix fait dépense par dépense avant ce lot : montré à son nom, annulable ; deux choix différents dans un groupe : deux rangs', saut, async () => {
  const l = MAQUETTE.lignes, x = await ouvrir({ ...MAQUETTE, decisions: { [idDe(6)]: D(l[5], { choix: 'ne-pas-compter', bien: null, nature: null, annee_charge: null }) } });
  try {
    await x.appuyer(/^POULPE/); await x.titre('Dépenses à valider'); await x.appuyer('Ne pas compter'); await x.titre('Choix enregistrés'); assert.match(await x.texte(), /CARTE X1 09\/03 POULPE\s+1 paiement, 7,20/); assert.match(await x.texte(), /1 sur 2/);
    await x.appuyer(/^Annuler : CARTE X1/); await x.appuyer(/^Confirmer/); await x.p.waitForFunction(() => !/CARTE X1/.test(document.body.innerText)); assert.deepEqual(await x.choix(), [[idDe(7), 'ne-pas-compter']]);
    await x.appuyer('Retour'); await x.appuyer(/^POULPE/); await x.cocher(); await x.appuyer('Bien Un'); await x.appuyer('Internet, téléphone'); await x.appuyer('Valider sans justificatif'); await x.titre('Choix enregistrés'); const s = await x.texte(); assert.match(s, /Pas compté\s+POULPE\s+1 paiement, 8,30/); assert.match(s, /Compté, sans justificatif\s+POULPE\s+1 paiement, 7,20/);
  } finally { await x.fin(); }
});
