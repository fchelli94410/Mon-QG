// Lot EC-1 (23/12/2026) : op=ecarts-constates, lire les écarts des comptes déclarés, enregistrer ou annuler un choix. Base en mémoire ;
// un essai au moins par cas et par panne de docs/lancements/LOT-EC-1.json. Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { CLE_CHOIX, CLE_LISTE, opEcarts } from '../api/_compta_ecarts.js';
import home from '../api/home.js';
import { guard, isLoggedIn, send, setSessionCookie } from '../api/_lib.js';
import { cookieEcran } from '../api/_session_ecran.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_CHOIX, VERSION_LISTE, appliquer, empreinteLigne, lireListe } from '../compta/preuves/ecarts-constates.js';

const QUAND = '2032-02-01T08:00:00.000Z', TARD = '2032-02-02T08:00:00.000Z';
/** écart inventé, sûr et avec réserve */
const L = (/** @type {string} */ id, o = {}) => ({ id, type: 'ecart', entite: 'ZORGLUB', annee: 2031, bien: 'Bien Un', nature: 'oubli', libelle: `Écart ${id}`, montant: 12345, declare: null, sans_erreur: null, effet_resultat: 12345, effet_impot: '0', risque: 'report', etat: 'sure', reserve: 'à confirmer', manque: null, consequence: null, reste: null, delai: 'fin 2034', ...o });
const DOUTE = { etat: 'soupconnee', reserve: null };
const TROIS = [L('A1'), L('B2', DOUTE), L('C3', { reserve: null })];

async function monde(/** @type {any} */ lignes = TROIS) {
  const depot = depotMemoire([]), poser = (/** @type {any} */ v) => depot.etatEcrire(CLE_LISTE, v), charger = (/** @type {any[]} */ ls) => poser({ version: VERSION_LISTE, maj: QUAND, lignes: ls });
  if (lignes) await charger(lignes);
  const appel = async (/** @type {any} */ requete = {}, /** @type {any} */ x = {}) => {
    /** @type {any} */ let r; const dit = /** @type {string[]} */ ([]), garde = [console.log, console.warn]; console.log = console.warn = (...a) => { dit.push(a.join(' ')); };
    try { await opEcarts({ url: '/api/home?op=ecarts-constates', method: 'GET', headers: {}, ...requete }, {}, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => { r = { s, c: JSON.parse(JSON.stringify(c)) }; }, guard: () => true, isLoggedIn: () => true, porte: async () => {}, maintenant: () => QUAND, depot, ...x }); } finally { [console.log, console.warn] = garde; }
    r.dit = dit.join('\n'); return r;
  };
  const vue = async () => { const r = await appel(); assert.equal(r.s, 200); return r.c; };
  const poste = (/** @type {any} */ body, x = {}) => appel({ method: 'POST', body }, x);
  /** demande telle que l'écran l'envoie : ligne et choix affichés */
  const vus = async (/** @type {string} */ id) => { const v = await vue(), l = (v.lignes || []).find((/** @type {any} */ y) => y.ligne.id === id), p = (v.partis || []).find((/** @type {any} */ y) => y.id === id), c = l ? l.choix : p; return { empreinte: l && l.empreinte, vu: c ? { choix: c.choix, le: c.le, empreinte: c.empreinte } : null }; };
  const choisir = async (/** @type {string} */ id, choix = 'valide', o = {}) => ({ id, choix, ...(await vus(id)), ...o });
  const annuler = async (/** @type {string} */ id, o = {}) => ({ id, annuler: true, vu: (await vus(id)).vu, ...o });
  return { depot, poser, charger, appel, vue, poste, choisir, annuler, range: () => depot.etatLire(CLE_CHOIX) };
}
const accepte = async (/** @type {any} */ m, /** @type {any} */ body, deja = false, x = {}) => { const r = await m.poste(body, x); assert.deepEqual([r.s, r.c], [200, { ok: true, code: null, deja }]); };
const refuse = async (/** @type {any} */ m, /** @type {any} */ body, /** @type {number} */ s, /** @type {string} */ code, x = {}) => {
  const avant = structuredClone(await m.range()), r = await m.poste(body, x); assert.deepEqual([r.s, r.c.ok, r.c.code], [s, false, code], JSON.stringify(body)); assert.deepEqual(Object.keys(r.c), ['ok', 'code', 'message']); assert.ok(r.c.message); assert.deepEqual(await m.range(), avant);
};
const ligneDe = (/** @type {any} */ v, /** @type {string} */ id) => v.lignes.find((/** @type {any} */ x) => x.ligne.id === id);

test('vue : sûres d\'abord, boutons permis, comptes de lignes, jamais un total en euros', async () => {
  const m = await monde([L('B2', DOUTE), L('A1'), L('C3', { reserve: null }), L('D4', { ...DOUTE, type: 'choix' }), L('E5', { type: 'corrige' })]), v = await m.vue();
  assert.deepEqual(Object.keys(v), ['code', 'maj', 'illisibles', 'lignes', 'partis', 'comptes', 'majorations']); assert.deepEqual(v.majorations, { bonne_foi: '10 %', deliberee: '40 %' }); assert.deepEqual([v.code, v.maj, v.illisibles, v.partis], [null, QUAND, 0, []]);
  assert.deepEqual(v.lignes.map((/** @type {any} */ x) => [x.ligne.id, x.permis, x.choix]), [['A1', ['valide', 'pas-un-ecart'], null], ['C3', ['valide'], null], ['E5', ['valide'], null], ['B2', ['valide', 'pas-un-ecart'], null], ['D4', ['valide'], null]]);
  assert.deepEqual(v.comptes, { a_voir: 5, validees: 0, pas_un_ecart: 0 }); assert.equal((await m.appel()).dit, 'ecarts-constates a-jour 5 0');
});

test('valeurs absentes, année « 2020-2023 », effet négatif : lisibles et rendues telles quelles', async () => {
  const nue = L('A1', { annee: '2020-2023', bien: null, montant: null, effet_resultat: null, effet_impot: null, delai: null }), moins = L('B2', { effet_resultat: -500, montant: 0 }), m = await monde([nue, moins]), v = await m.vue();
  assert.deepEqual(v.lignes.map((/** @type {any} */ x) => x.ligne), [nue, moins]);
});

test('enregistrer : la ligne de la base est écrite, jamais celle du corps ; aucune autre clé ; journal du serveur sans détail', async () => {
  const m = await monde(), ecrits = /** @type {string[]} */ ([]), depot = Object.assign(Object.create(m.depot), { etatLireMaj: m.depot.etatLireMaj, etatEcrireSi: (/** @type {any[]} */ ...a) => { ecrits.push(a[0]); return m.depot.etatEcrireSi(...a); } });
  for (const k of ['etatEcrire', 'etatEcrirePlusieurs', 'listeEcrire']) depot[k] = async () => { ecrits.push(k); };
  const r = await m.poste(await m.choisir('A1', 'valide', { ligne: L('A1', { montant: 1 }), ligne_vue: 'faux', montant: 1, le: 'hier' }), { depot }); assert.equal(r.s, 200);
  const apres = { choix: 'valide', empreinte: empreinteLigne(TROIS[0]), ligne_vue: TROIS[0], le: QUAND };
  assert.deepEqual(await m.range(), { version: VERSION_CHOIX, choix: { A1: apres }, historique: [{ le: QUAND, id: 'A1', avant: null, apres }] }); assert.deepEqual(ecrits, [CLE_CHOIX]); assert.equal(r.dit, 'ecarts-constates enregistrer ok 1');
  const v = await m.vue(); assert.deepEqual(ligneDe(v, 'A1').choix, { choix: 'valide', le: QUAND, empreinte: apres.empreinte, a_revoir: false }); assert.deepEqual(v.comptes, { a_voir: 2, validees: 1, pas_un_ecart: 0 });
});

test('« pas un écart » : permis à vérifier ou sûr avec réserve ; refusé sur une ligne sûre sans réserve, un simple choix, une erreur corrigée', async () => {
  const m = await monde([...TROIS, L('D4', { ...DOUTE, type: 'choix' }), L('E5', { ...DOUTE, type: 'corrige' })]);
  for (const id of ['A1', 'B2']) await accepte(m, await m.choisir(id, 'pas-un-ecart')); for (const id of ['C3', 'D4', 'E5']) { await refuse(m, await m.choisir(id, 'pas-un-ecart'), 400, 'choix-refuse'); await accepte(m, await m.choisir(id)); }
  assert.deepEqual((await m.vue()).comptes, { a_voir: 0, validees: 3, pas_un_ecart: 2 });
});

test('changer d\'avis, annuler : dernier choix seul, historique complet ; annuler deux fois ou sans choix = rien écrit', async () => {
  const m = await monde(); await accepte(m, await m.annuler('A1'), true); assert.equal(await m.range(), null);
  await accepte(m, await m.choisir('A1')); await accepte(m, await m.choisir('A1', 'pas-un-ecart'), false, { maintenant: () => TARD }); const a = await m.annuler('A1'); await accepte(m, a); await accepte(m, a, true);
  const r = await m.range(); assert.deepEqual(r.choix, {}); assert.deepEqual(r.historique.map((/** @type {any} */ h) => [h.id, h.avant && h.avant.choix, h.apres && h.apres.choix]), [['A1', null, 'valide'], ['A1', 'valide', 'pas-un-ecart'], ['A1', 'pas-un-ecart', null]]); assert.equal((await m.vue()).comptes.a_voir, 3);
});

test('double appui, nouvel envoi : deja, une seule ligne d\'historique ; l\'ordre des clés rendu par la base ne compte pas', async () => {
  const m = await monde(), q = await m.choisir('A1'); await accepte(m, q); await accepte(m, q, true, { maintenant: () => TARD });
  const envers = (/** @type {any} */ v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse().map(([k, w]) => [k, envers(w)])) : Array.isArray(v) ? v.map(envers) : v);
  await m.depot.etatEcrire(CLE_CHOIX, envers(await m.range())); await m.poser(envers(await m.depot.etatLire(CLE_LISTE))); await accepte(m, q, true); assert.equal(ligneDe(await m.vue(), 'A1').choix.a_revoir, false); assert.equal((await m.range()).historique.length, 1);
  const n = await monde(), d = await n.choisir('A1'), rs = await Promise.all([n.poste(d), n.poste(d)]); assert.deepEqual(rs.map((x) => [x.s, x.c.deja]).sort(), [[200, false], [200, true]]); assert.equal((await n.range()).historique.length, 1);
});

test('ligne changée : refusée si l\'écran montrait l\'ancienne ; après un choix, à revoir, puis choix nouveau ou annulé', async () => {
  const m = await monde(), vieux = await m.choisir('B2'); await accepte(m, await m.choisir('A1')); const change = [L('A1', { montant: 999 }), L('B2', { ...DOUTE, manque: 'x' }), TROIS[2]]; await m.charger(change);
  await refuse(m, vieux, 409, 'ligne-changee'); await refuse(m, { ...vieux, empreinte: undefined }, 400, 'demande-illisible');
  const v = await m.vue(); assert.equal(ligneDe(v, 'A1').choix.a_revoir, true); assert.deepEqual(v.comptes, { a_voir: 3, validees: 0, pas_un_ecart: 0 });
  await accepte(m, await m.choisir('A1'), false, { maintenant: () => TARD }); assert.equal((await m.range()).choix.A1.ligne_vue.montant, 999); assert.equal((await m.vue()).comptes.validees, 1);
  await m.charger(TROIS); await accepte(m, await m.annuler('A1')); assert.equal((await m.range()).historique.length, 3);
});

test('ligne partie ou devenue illisible : choix toujours montré et annulable, jamais compté', async () => {
  const m = await monde(); for (const id of ['A1', 'B2']) await accepte(m, await m.choisir(id)); const vieux = await m.choisir('A1', 'pas-un-ecart'); await m.charger([{ ...TROIS[1], etat: '?' }, TROIS[2]]);
  const v = await m.vue(); assert.equal(v.illisibles, 1); assert.deepEqual(v.partis.map((/** @type {any} */ p) => [p.id, p.etat, p.choix, p.ligne.libelle]), [['A1', 'retiree', 'valide', 'Écart A1'], ['B2', 'illisible', 'valide', 'Écart B2']]); assert.deepEqual(v.comptes, { a_voir: 1, validees: 0, pas_un_ecart: 0 });
  await refuse(m, vieux, 409, 'ligne-retiree'); await refuse(m, await m.choisir('B2', 'pas-un-ecart', { empreinte: vieux.empreinte }), 409, 'ligne-retiree');
  for (const id of ['A1', 'B2']) await accepte(m, await m.annuler(id)); assert.deepEqual((await m.vue()).partis, []);
});

test('onglet ancien : ni remplacer ni annuler un choix plus récent', async () => {
  const m = await monde(), avant = await m.choisir('A1'), rien = await m.annuler('A1'); await accepte(m, await m.choisir('A1', 'pas-un-ecart')); await refuse(m, avant, 409, 'choix-change'); await refuse(m, rien, 409, 'choix-change');
  const vieux = await m.annuler('A1'); await accepte(m, await m.choisir('A1'), false, { maintenant: () => TARD }); await refuse(m, vieux, 409, 'choix-change'); await accepte(m, await m.annuler('A1'));
  // l'écran montrait un choix, annulé depuis ailleurs
  await refuse(m, { ...(await m.choisir('A1')), vu: vieux.vu }, 409, 'choix-change');
});

test('corps illisible : 400, rien lu ; « constructor » n\'est jamais un choix', async () => {
  const m = await monde(), bon = await m.choisir('A1'); let lus = 0; const x = { depot: new Proxy({}, { get: () => () => { lus++; return null; } }), porte: async () => { lus++; } }, vu = { choix: 'valide', le: QUAND, empreinte: 'e' };
  for (const b of [{}, [], [bon], null, 5, 'texte', '{', { ...bon, id: 5 }, { ...bon, id: '' }, { ...bon, id: undefined }, { ...bon, choix: 'autre' }, { ...bon, choix: undefined }, { ...bon, annuler: true }, { ...bon, annuler: false }, { ...bon, empreinte: 5 }, { ...bon, vu: undefined }, { ...bon, vu: 'x' }, { ...bon, vu: [] }, { ...bon, vu: { ...vu, le: 5 } }, { id: 'A1', annuler: 'oui', vu: null }, { id: 'A1', annuler: true }]) await refuse(m, b, 400, 'demande-illisible', x);
  assert.equal(lus, 0); for (const id of ['constructor', '__proto__', 'toString', 'Z9']) { await refuse(m, { ...bon, id }, 409, 'ligne-retiree'); await accepte(m, { id, annuler: true, vu: null }, true); }
  await accepte(m, JSON.stringify(bon));
});

test('liste absente, illisible ou vide : trois réponses ; une ligne illisible est comptée ; annuler reste possible', async () => {
  const m = await monde(), q = await m.choisir('B2'); await accepte(m, await m.choisir('A1')); const base = { version: VERSION_LISTE, maj: QUAND, lignes: TROIS };
  for (const [v, code] of /** @type {[any, string][]} */ ([[null, 'liste-absente'], ['x', 'liste-illisible'], [[], 'liste-illisible'], [{ ...base, version: 'autre' }, 'liste-illisible'], [{ ...base, maj: 5 }, 'liste-illisible'], [{ ...base, lignes: {} }, 'liste-illisible'], [{ ...base, lignes: [TROIS[0], L('A1', { montant: 1 })] }, 'liste-illisible'], [{ ...base, lignes: [TROIS[0], { id: 'A1' }] }, 'liste-illisible']])) {
    await m.poser(v); const r = await m.vue(); assert.deepEqual([r.code, r.lignes, r.comptes], [code, null, null]); assert.deepEqual(r.partis.map((/** @type {any} */ p) => [p.id, p.etat]), [['A1', 'liste']]); await refuse(m, q, 409, code); assert.doesNotMatch((await m.poste(q)).c.message, /changé/);
  }
  await accepte(m, await m.annuler('A1')); await m.charger([]); assert.deepEqual([(await m.vue()).code, (await m.vue()).lignes], [null, []]);
  const faux = [null, 5, [], ...[{ id: 5 }, { id: '' }, { type: 'x' }, { entite: '' }, { annee: '2020' }, { annee: 20.5 }, { annee: null }, { bien: 5 }, { bien: '' }, { nature: null }, { libelle: '' }, { montant: -1 }, { montant: 1.5 }, { montant: '1' }, { montant: undefined }, { declare: 'x' }, { sans_erreur: 0.5 }, { effet_resultat: 'x' }, { effet_impot: 0 }, { risque: 'autre' }, { risque: undefined }, { etat: 'x' }, { reserve: '' }, { manque: 5 }, { consequence: {} }, { reste: false }, { delai: undefined }].map((o) => L('Z9', o))];
  for (const f of faux) { const l = lireListe({ ...base, lignes: [TROIS[0], f] }); assert.ok(l.ok, JSON.stringify(f)); assert.deepEqual([l.lignes.length, l.illisibles], [1, 1], JSON.stringify(f)); }
});

test('choix ou historique d\'une autre forme : 500, jamais écrasés, annuler compris ; la vue le dit', async () => {
  const m = await monde(), q = await m.choisir('A1'); await accepte(m, q); const bon = await m.range(), c = bon.choix.A1, h = bon.historique[0], a = await m.annuler('A1');
  for (const x of ['x', [], { ...bon, version: 'autre' }, { ...bon, choix: [] }, { ...bon, choix: { A1: 5 } }, ...[{ choix: '?' }, { empreinte: 5 }, { le: null }, { ligne_vue: 'x' }].map((o) => ({ ...bon, choix: { A1: { ...c, ...o } } })), { ...bon, historique: undefined }, { ...bon, historique: {} }, ...[{ le: 5 }, { id: null }, { avant: 'x' }, { apres: undefined }].map((o) => ({ ...bon, historique: [{ ...h, ...o }] }))]) {
    await m.depot.etatEcrire(CLE_CHOIX, x); for (const b of [q, a]) await refuse(m, b, 500, 'choix-illisibles'); const v = await m.vue(); assert.deepEqual([v.code, v.lignes, v.partis], ['choix-illisibles', null, []]);
  }
});

/** dépôt où un autre appareil écrit avant nos `fois` premières écritures */
const coupe = (/** @type {any} */ depot, /** @type {number} */ fois, /** @type {(n: number) => Promise<any>} */ autre) => { let n = 0; return Object.assign(Object.create(depot), { etatLireMaj: depot.etatLireMaj, etatEcrireSi: async (/** @type {any[]} */ ...a) => { if (n < fois) await autre(++n); return depot.etatEcrireSi(...a); } }); };
/** choix écrit par un autre serveur, hors de notre file */
const ailleurs = async (/** @type {any} */ m, /** @type {any} */ q) => { /** @type {any} */ const r = appliquer({ q, liste: await m.depot.etatLire(CLE_LISTE), choix: await m.range(), le: TARD }); assert.ok(r.valeur); await m.depot.etatEcrire(CLE_CHOIX, r.valeur); };

test('deux appareils : deux lignes = les deux choix ; même ligne = le second est prévenu ; liste changée pendant l\'essai = revue', async () => {
  const m = await monde(), b = await m.choisir('B2'); await accepte(m, await m.choisir('A1'), false, { depot: coupe(m.depot, 1, () => ailleurs(m, b)) }); assert.deepEqual(Object.keys((await m.range()).choix).sort(), ['A1', 'B2']); assert.deepEqual((await m.range()).historique.map((/** @type {any} */ h) => h.id), ['B2', 'A1']);
  const n = await monde(), non = await n.choisir('A1', 'pas-un-ecart'), r = await n.poste(await n.choisir('A1'), { depot: coupe(n.depot, 1, () => ailleurs(n, non)) }); assert.deepEqual([r.s, r.c.code], [409, 'choix-change']); assert.equal((await n.range()).choix.A1.choix, 'pas-un-ecart');
  const p = await monde(), autre = await p.choisir('B2'), s = await p.poste(await p.choisir('A1'), { depot: coupe(p.depot, 1, async () => { await ailleurs(p, autre); await p.charger([TROIS[1]]); }) }); assert.deepEqual([s.s, s.c.code], [409, 'ligne-retiree']);
  const o = await monde(), vide = { version: VERSION_CHOIX, choix: {}, historique: [] }; let vus = 0; const t = await o.poste(await o.choisir('A1'), { depot: coupe(o.depot, 99, async (i) => { vus = i; await o.depot.etatEcrire(CLE_CHOIX, vide); }) }); assert.deepEqual([t.s, t.c.code, vus], [503, 'occupe', 5]); assert.deepEqual(await o.range(), vide);
});

test('base en panne : réponse perdue = enregistré une fois ; vraie panne = 503 ; lecture ratée = 503 ; rien de secret dit', async () => {
  const m = await monde(), panne = async () => { throw new Error('secret interne'); }, avec = (/** @type {any} */ o) => ({ depot: Object.assign(coupe(m.depot, 0, async () => {}), o) }), q = await m.choisir('A1');
  await refuse(m, q, 503, 'ecriture-ratee', avec({ etatEcrireSi: panne })); await refuse(m, q, 503, 'lecture-ratee', avec({ etatLireMaj: panne }));
  await accepte(m, q, false, avec({ etatEcrireSi: async (/** @type {any[]} */ ...a) => { await m.depot.etatEcrireSi(...a); throw new Error('coupée'); } })); assert.equal((await m.range()).historique.length, 1); await accepte(m, q, true);
  const r = await m.appel({}, avec({ etatLireMaj: panne })); assert.equal(r.s, 503); assert.doesNotMatch(r.dit + JSON.stringify(r.c), /secret/);
});

test('sauvegarde trop vieille ou invérifiable : 423, rien lu ni écrit, annuler compris', async () => {
  // la vraie porte quand rien ne la remplace : base muette = 423
  const garde = [globalThis.fetch, process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY]; process.env.SUPABASE_URL = 'https://x.invalid'; process.env.SUPABASE_SERVICE_KEY = 'SUPABASE'.repeat(3); let demandes = 0;
  try { globalThis.fetch = async () => { demandes++; return new Response('[]', { status: 200 }); }; const n = await monde(); await refuse(n, await n.choisir('A1'), 423, 'sauvegarde', { porte: undefined }); assert.ok(demandes); }
  finally { globalThis.fetch = garde[0]; for (const [i, k] of ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY'].entries()) { if (garde[i + 1] === undefined) delete process.env[k]; else process.env[k] = garde[i + 1]; } }
  const m = await monde(), porte = async () => { throw Object.assign(new Error('secret'), { status: 423 }); }; for (const q of [await m.choisir('A1'), await m.annuler('A1')]) { let lus = 0; await refuse(m, q, 423, 'sauvegarde', { porte, depot: new Proxy({}, { get: () => () => { lus++; } }) }); assert.equal(lus, 0); }
});

test('accès : POST par la personne connectée seulement ; GET fermé à la session de lecture ; aiguillage de /api/home', async () => {
  let lus = 0; const compte = new Proxy({}, { get: () => () => { lus++; return null; } }), env = { ...process.env }, reglages = ['APP_PASSWORD', 'NOTION_TOKEN', 'ROBOT_LECTURE', 'CRON_SECRET']; for (const k of reglages) process.env[k] = k.repeat(4);
  try {
    const vrai = async (/** @type {string} */ method, /** @type {any} */ headers) => { /** @type {any} */ const res = { statusCode: 0, setHeader() {}, end() {} }; await opEcarts({ url: '/api/home?op=ecarts-constates', method, headers, query: { op: 'ecarts-constates' }, body: { id: 'A1', annuler: true, vu: null } }, res, { send, guard, isLoggedIn, depot: compte, porte: async () => { lus++; } }); return res.statusCode; };
    const lecture = `qg_lecture=${createHmac('sha256', 'ROBOT_LECTURE'.repeat(4)).update('mon-qg-lecture-v1').digest('hex')}`;
    const ecran = cookieEcran([process.env.NOTION_TOKEN || '', process.env.APP_PASSWORD || '']).split(';')[0];
    for (const h of [{}, { cookie: lecture }, { cookie: ecran }, { authorization: `Bearer ${'CRON_SECRET'.repeat(4)}` }, { authorization: `Bearer ${'APP_PASSWORD'.repeat(4)}` }]) assert.equal(await vrai('POST', h), 401, JSON.stringify(h)); assert.equal(await vrai('GET', {}), 401); for (const c of [lecture, ecran]) assert.equal(await vrai('GET', { cookie: c }), 403); assert.equal(lus, 0);
    let cookie = ''; setSessionCookie({ setHeader: (/** @type {string} */ _n, /** @type {string} */ v) => { cookie = v.split(';')[0]; } });
    for (const [headers, statut] of /** @type {[any, number][]} */ ([[{ cookie }, 400], [{}, 401]])) { let corps = ''; const res = { statusCode: 0, setHeader() {}, end(/** @type {string} */ c) { corps = c; } }; await home({ url: '/api/home?op=ecarts-constates', method: 'POST', headers, query: { op: 'ecarts-constates' }, body: {} }, res); assert.equal(res.statusCode, statut); assert.equal(JSON.parse(corps).code, statut === 400 ? 'demande-illisible' : 'login'); }
  } finally { for (const k of reglages) { if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; } }
  const m = await monde(); assert.equal((await m.appel({ method: 'PUT' })).s, 405);
});
