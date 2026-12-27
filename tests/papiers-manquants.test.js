// Lot papiers-manquants-1 (27/12/2026) : op=papiers-manquants, dire si l'on avance sans un papier introuvable et donner soi-même le chiffre
// provisoire. Base en mémoire ; un essai au moins par cas et par panne de docs/lancements/LOT-papiers-manquants-1.json (l'étanchéité :
// papiers-manquants-etanche.test.js). Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { CLE_CHOIX, CLE_LISTE, opPapiersManquants } from '../api/_compta_papiers_manquants.js';
import home from '../api/home.js';
import { guard, isLoggedIn, send, setSessionCookie } from '../api/_lib.js';
import { cookieEcran } from '../api/_session_ecran.js';
import { depotMemoire } from '../api/_pieces.js';
import { ATTENDUS, SANS_MONTANT, VERSION_CHOIX, VERSION_LISTE, appliquer, empreinteLigne, lireListe, porteMontant } from '../compta/preuves/papiers-manquants.js';

const QUAND = '2032-02-01T08:00:00.000Z', TARD = '2032-02-02T08:00:00.000Z';
/** papier inventé */
const L = (/** @type {string} */ id, o = {}) => ({ id, entite: 'ZORGLUB', annee: 2031, papier: `Facture ${id}`, pour: 'charge de l’année', attendu: 'TTC', cherche: ['OneDrive', 'mails'], trouve: null, ...o });
const TROUVE = { reference: 'Facture retrouvée.pdf', le: '2032-01-15' };
const TROIS = [L('A1'), L('B2', { attendu: 'solde' }), L('C3', { papier: 'Statuts', attendu: SANS_MONTANT })];

async function monde(/** @type {any} */ lignes = TROIS) {
  const depot = depotMemoire([]), poser = (/** @type {any} */ v) => depot.etatEcrire(CLE_LISTE, v), charger = (/** @type {any[]} */ ls) => poser({ version: VERSION_LISTE, maj: QUAND, lignes: ls });
  if (lignes) await charger(lignes);
  const appel = async (/** @type {any} */ requete = {}, /** @type {any} */ x = {}) => {
    /** @type {any} */ let r; const dit = /** @type {string[]} */ ([]), garde = [console.log, console.warn]; console.log = console.warn = (...a) => { dit.push(a.join(' ')); };
    try { await opPapiersManquants({ url: '/api/home?op=papiers-manquants', method: 'GET', headers: {}, ...requete }, {}, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => { r = { s, c: JSON.parse(JSON.stringify(c)) }; }, guard: () => true, isLoggedIn: () => true, porte: async () => {}, maintenant: () => QUAND, depot, ...x }); } finally { [console.log, console.warn] = garde; }
    r.dit = dit.join('\n'); return r;
  };
  const vue = async () => { const r = await appel(); assert.equal(r.s, 200); return r.c; };
  const poste = (/** @type {any} */ body, x = {}) => appel({ method: 'POST', body }, x);
  /** demande telle que l'écran l'envoie : empreinte et choix affichés */
  const vus = async (/** @type {string} */ id) => { const v = await vue(), l = (v.lignes || []).find((/** @type {any} */ y) => y.ligne.id === id), p = v.partis.find((/** @type {any} */ y) => y.id === id); return { empreinte: l && l.empreinte, vu: l ? l.choix : p ? p.choix : null }; };
  const avancer = async (/** @type {string} */ id, /** @type {any} */ montant, o = {}) => ({ id, choix: 'avancer', provisoire: true, ...(montant === undefined ? {} : { montant }), ...(await vus(id)), ...o });
  const attendre = async (/** @type {string} */ id, o = {}) => ({ id, choix: 'attendre', ...(await vus(id)), ...o });
  const annuler = async (/** @type {string} */ id, o = {}) => ({ id, annuler: true, vu: (await vus(id)).vu, ...o });
  return { depot, poser, charger, appel, vue, poste, avancer, attendre, annuler, range: () => depot.etatLire(CLE_CHOIX) };
}
const accepte = async (/** @type {any} */ m, /** @type {any} */ body, deja = false, x = {}) => { const r = await m.poste(body, x); assert.deepEqual([r.s, r.c], [200, { ok: true, code: null, deja }]); return r; };
const refuse = async (/** @type {any} */ m, /** @type {any} */ body, /** @type {number} */ s, /** @type {string} */ code, x = {}) => {
  const avant = structuredClone(await m.range()), r = await m.poste(body, x); assert.deepEqual([r.s, r.c.ok, r.c.code], [s, false, code], JSON.stringify(body)); assert.deepEqual(Object.keys(r.c), ['ok', 'code', 'message']); assert.ok(r.c.message); assert.deepEqual(await m.range(), avant);
};
const etats = (/** @type {any} */ v) => Object.fromEntries(v.lignes.map((/** @type {any} */ x) => [x.ligne.id, x.etat]));
const ZERO = { a_decider: 0, a_redire: 0, provisoires: 0, attendre: 0, remplaces: 0 };

test('papier manquant, rien décidé : ce qui manque, son usage, où il a été cherché ; aucun montant proposé, aucune somme', async () => {
  const m = await monde(), v = await m.vue(); assert.deepEqual(Object.keys(v), ['code', 'maj', 'illisibles', 'lignes', 'partis', 'comptes']); assert.deepEqual([v.code, v.maj, v.illisibles, v.partis], [null, QUAND, 0, []]);
  assert.deepEqual(v.lignes, TROIS.map((ligne) => ({ ligne, empreinte: empreinteLigne(ligne), etat: 'a-decider', choix: null }))); assert.deepEqual(v.comptes, { ...ZERO, a_decider: 3 });
  assert.doesNotMatch(JSON.stringify(v), /"montant"/); assert.equal((await m.appel()).dit, 'papiers-manquants a-jour 3 0');
});

test('avancer : le montant donné, en centimes, dit provisoire ; la ligne écrite est celle de la base ; aucune autre clé ; journal sans montant', async () => {
  const m = await monde(), ecrits = /** @type {string[]} */ ([]), depot = Object.assign(Object.create(m.depot), { etatLireMaj: m.depot.etatLireMaj, etatEcrireSi: (/** @type {any[]} */ ...a) => { ecrits.push(a[0]); return m.depot.etatEcrireSi(...a); } });
  for (const k of ['etatEcrire', 'etatEcrirePlusieurs', 'listeEcrire']) depot[k] = async () => { ecrits.push(k); };
  const r = await accepte(m, await m.avancer('A1', 7654321), false, { depot }), apres = { choix: 'avancer', montant: 7654321, provisoire: true, empreinte: empreinteLigne(TROIS[0]), ligne_vue: TROIS[0], le: QUAND };
  assert.deepEqual(await m.range(), { version: VERSION_CHOIX, choix: { A1: apres }, historique: [{ le: QUAND, id: 'A1', avant: null, apres }] }); assert.deepEqual(ecrits, [CLE_CHOIX]); assert.equal(r.dit, 'papiers-manquants enregistrer ok 1');
  const v = await m.vue(); assert.deepEqual([v.lignes[0].etat, v.lignes[0].choix], ['provisoire', { choix: 'avancer', montant: 7654321, provisoire: true, le: QUAND, empreinte: apres.empreinte }]); assert.deepEqual(v.comptes, { ...ZERO, a_decider: 2, provisoires: 1 });
});

test('attendre : rangé sans montant ; papier sans chiffre : avancer sans montant ; montant en trop ou manquant refusé', async () => {
  const m = await monde(); await accepte(m, await m.attendre('B2')); await accepte(m, await m.avancer('C3')); const { choix } = await m.range();
  assert.deepEqual([choix.B2.choix, choix.B2.montant, choix.B2.provisoire], ['attendre', null, false]); assert.deepEqual([choix.C3.choix, choix.C3.montant, choix.C3.provisoire], ['avancer', null, true]);
  assert.deepEqual(etats(await m.vue()), { A1: 'a-decider', B2: 'attendre', C3: 'provisoire' });
  await refuse(m, await m.avancer('C3', 0), 400, 'montant-en-trop'); await refuse(m, await m.avancer('A1'), 400, 'montant-manquant');
  for (const attendu of ATTENDUS) { const n = await monde([L('A1', { attendu })]); await (attendu === SANS_MONTANT ? refuse(n, await n.avancer('A1', 5), 400, 'montant-en-trop') : accepte(n, await n.avancer('A1', 5))); }
});

test('corps illisible, « provisoire » pas dit, montant douteux, plusieurs papiers, champ en trop : 400, rien lu ; nom piégé jamais un choix', async () => {
  const m = await monde(), bon = await m.avancer('A1', 100), att = await m.attendre('A1'); let lus = 0; const x = { depot: new Proxy({}, { get: () => () => { lus++; return null; } }), porte: async () => { lus++; } }, vu = { choix: 'avancer', montant: 1, provisoire: true, le: QUAND, empreinte: 'e' };
  const { provisoire: _p, ...sansDire } = bon, { vu: _v, ...sansVu } = bon;
  for (const b of [{}, [], [bon], null, 5, 'texte', '{', sansDire, sansVu, ...[false, 'true', 'provisoire', 1, null].map((provisoire) => ({ ...bon, provisoire })), ...[1.5, '100', '', null, NaN, Infinity, 2 ** 53, -(2 ** 53), [], {}, true].map((montant) => ({ ...bon, montant })),
    { ...att, montant: 5 }, { ...att, montant: null }, { ...att, provisoire: true }, { ...att, provisoire: false }, { ...bon, id: 5 }, { ...bon, id: '' }, { ...bon, choix: 'autre' }, { ...bon, choix: undefined }, { ...bon, annuler: true }, { ...bon, annuler: false }, { ...bon, empreinte: 5 }, { ...bon, ligne: TROIS[0] }, { ...bon, le: QUAND }, { lot: [bon] }, { ...bon, lot: [bon] }, { ...bon, id: ['A1', 'B2'] },
    ...[undefined, 'x', [], { ...vu, le: 5 }, { ...vu, montant: 1.5 }, { ...vu, provisoire: 1 }, { ...vu, autre: 1 }].map((w) => ({ ...bon, vu: w })), { id: 'A1', annuler: 'oui', vu: null }, { id: 'A1', annuler: true }, { id: 'A1', annuler: true, vu: null, montant: 5 }]) await refuse(m, b, 400, 'demande-illisible', x);
  assert.equal(lus, 0); for (const id of ['constructor', '__proto__', 'toString', 'Z9']) { await refuse(m, { ...bon, id }, 409, 'ligne-retiree'); await accepte(m, { id, annuler: true, vu: null }, true); }
  for (const [i, montant] of [0, -100, Number.MAX_SAFE_INTEGER, -0].entries()) { await accepte(m, await m.avancer('A1', montant), false, { maintenant: () => `2032-03-0${i + 1}T08:00:00.000Z` }); assert.ok(Object.is((await m.range()).choix.A1.montant, montant + 0)); }
  await accepte(m, JSON.stringify(await m.attendre('B2')));
});

test('le vrai papier trouvé remplace le provisoire sans clic ; plus aucun choix possible ; retiré ensuite : à redire, jamais réappliqué', async () => {
  const m = await monde(), vieux = await m.avancer('A1', 900); await accepte(m, vieux); await m.charger([L('A1', { trouve: TROUVE }), L('B2', { attendu: 'solde', trouve: TROUVE }), TROIS[2]]);
  const v = await m.vue(); assert.deepEqual(etats(v), { A1: 'remplace', B2: 'remplace', C3: 'a-decider' }); assert.deepEqual(v.comptes, { ...ZERO, a_decider: 1, remplaces: 2 }); assert.deepEqual([v.lignes[0].choix.montant, v.lignes[1].choix], [900, null]); assert.equal((await m.range()).historique.length, 1);
  for (const q of [vieux, await m.avancer('A1', 900), await m.avancer('A1', 5), await m.attendre('A1'), await m.avancer('B2', 5)]) await refuse(m, q, 409, 'papier-trouve');
  await m.charger([L('A1', { trouve: { ...TROUVE, retire: '2032-01-20' } }), ...TROIS.slice(1)]); const w = await m.vue(); assert.equal(w.lignes[0].etat, 'a-redire'); assert.deepEqual(w.comptes, { ...ZERO, a_decider: 2, a_redire: 1 });
  await refuse(m, vieux, 409, 'ligne-changee'); await accepte(m, await m.avancer('A1', 900), false, { maintenant: () => TARD }); assert.equal((await m.vue()).lignes[0].etat, 'provisoire');
  // retrouvé, puis retiré une deuxième fois
  await m.charger([L('A1', { trouve: TROUVE })]); assert.equal((await m.vue()).lignes[0].etat, 'remplace'); await m.charger([L('A1', { trouve: { ...TROUVE, retire: '2032-02-20' } })]); assert.equal((await m.vue()).lignes[0].etat, 'a-redire');
});

test('ligne changée après le choix : à redire ; seul l\'endroit cherché change : le choix tient', async () => {
  const m = await monde([L('A1')]); await accepte(m, await m.avancer('A1', 900)); const vieux = await m.avancer('A1', 5);
  await m.charger([L('A1', { cherche: ['Banque'] })]); assert.equal((await m.vue()).lignes[0].etat, 'provisoire');
  for (const o of [{ papier: 'Autre' }, { pour: 'autre usage' }, { annee: 2030 }, { entite: 'PLOUC' }, { attendu: 'HT' }, { attendu: SANS_MONTANT }]) { await m.charger([L('A1', o)]); const v = await m.vue(); assert.equal(v.lignes[0].etat, 'a-redire', JSON.stringify(o)); assert.deepEqual(v.comptes, { ...ZERO, a_redire: 1 }); await refuse(m, vieux, 409, 'ligne-changee'); }
  await m.charger([L('A1', { annee: 2030 })]); await accepte(m, await m.avancer('A1', 900), false, { maintenant: () => TARD }); assert.equal((await m.range()).choix.A1.ligne_vue.annee, 2030);
});

test('ligne partie ou devenue illisible : choix toujours montré à part, avec la ligne vue, et annulable', async () => {
  const m = await monde(); for (const id of ['A1', 'B2']) await accepte(m, await m.avancer(id, 900)); const vieux = await m.avancer('A1', 5); await m.charger([{ ...TROIS[1], annee: '?' }, TROIS[2]]);
  const v = await m.vue(); assert.equal(v.illisibles, 1); assert.deepEqual(v.partis.map((/** @type {any} */ p) => [p.id, p.etat, p.choix.montant, p.choix.provisoire, p.ligne.papier]), [['A1', 'retiree', 900, true, 'Facture A1'], ['B2', 'illisible', 900, true, 'Facture B2']]); assert.deepEqual(v.comptes, { ...ZERO, a_decider: 1 });
  await refuse(m, vieux, 409, 'ligne-retiree'); await refuse(m, await m.avancer('B2', 5, { empreinte: vieux.empreinte }), 409, 'ligne-retiree');
  for (const id of ['A1', 'B2']) await accepte(m, await m.annuler(id)); assert.deepEqual((await m.vue()).partis, []);
});

test('montant corrigé : nouveau choix, jamais « déjà fait » ; même demande deux fois : déjà fait, une seule ligne d\'historique', async () => {
  const m = await monde(), q = await m.avancer('A1', 900); await accepte(m, q); await accepte(m, q, true, { maintenant: () => TARD }); assert.equal((await m.range()).historique.length, 1);
  await accepte(m, await m.avancer('A1', 901), false, { maintenant: () => TARD }); const r = await m.range(); assert.deepEqual(r.historique.map((/** @type {any} */ h) => [h.avant && h.avant.montant, h.apres.montant]), [[null, 900], [900, 901]]);
  const envers = (/** @type {any} */ v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse().map(([k, w]) => [k, envers(w)])) : Array.isArray(v) ? v.map(envers) : v);
  await m.depot.etatEcrire(CLE_CHOIX, envers(r)); await m.poser(envers(await m.depot.etatLire(CLE_LISTE))); await accepte(m, await m.avancer('A1', 901), true); assert.equal((await m.vue()).lignes[0].etat, 'provisoire');
  const n = await monde(), d = await n.avancer('A1', 5), rs = await Promise.all([n.poste(d), n.poste(d)]); assert.deepEqual(rs.map((x) => [x.s, x.c.deja]).sort(), [[200, false], [200, true]]); assert.equal((await n.range()).historique.length, 1);
});

test('changer d\'avis, annuler : dernière décision seule, historique complet ; annuler sans rien de rangé = rien écrit', async () => {
  const m = await monde(); await accepte(m, await m.annuler('A1'), true); assert.equal(await m.range(), null);
  await accepte(m, await m.avancer('A1', 900)); await accepte(m, await m.attendre('A1'), false, { maintenant: () => TARD }); const a = await m.annuler('A1'); await accepte(m, a); await accepte(m, a, true);
  const r = await m.range(); assert.deepEqual(r.choix, {}); assert.deepEqual(r.historique.map((/** @type {any} */ h) => [h.avant && h.avant.choix, h.apres && h.apres.choix]), [[null, 'avancer'], ['avancer', 'attendre'], ['attendre', null]]); assert.deepEqual((await m.vue()).comptes, { ...ZERO, a_decider: 3 });
});

test('onglet ancien : ni remplacer ni annuler un choix plus récent, même quand seul le montant a changé', async () => {
  const m = await monde(), avant = await m.avancer('A1', 5), rien = await m.annuler('A1'); await accepte(m, await m.avancer('A1', 900)); await refuse(m, avant, 409, 'choix-change'); await refuse(m, rien, 409, 'choix-change');
  const vieux = await m.annuler('A1'); await accepte(m, await m.avancer('A1', 901)); await refuse(m, vieux, 409, 'choix-change'); await accepte(m, await m.annuler('A1')); await refuse(m, { ...(await m.avancer('A1', 5)), vu: vieux.vu }, 409, 'choix-change');
});

test('liste absente, illisible ou vide : trois réponses ; une ligne en défaut est comptée, jamais à décider ; annuler reste possible', async () => {
  const m = await monde(), q = await m.avancer('B2', 5); await accepte(m, await m.avancer('A1', 900)); const base = { version: VERSION_LISTE, maj: QUAND, lignes: TROIS };
  for (const [v, code] of /** @type {[any, string][]} */ ([[null, 'liste-absente'], ['x', 'liste-illisible'], [[], 'liste-illisible'], [{ ...base, version: 'autre' }, 'liste-illisible'], [{ ...base, maj: 5 }, 'liste-illisible'], [{ ...base, lignes: {} }, 'liste-illisible'], [{ ...base, lignes: [TROIS[0], L('A1', { annee: 2030 })] }, 'liste-illisible'], [{ ...base, lignes: [TROIS[0], { id: 'A1' }] }, 'liste-illisible']])) {
    await m.poser(v); const r = await m.vue(); assert.deepEqual([r.code, r.lignes, r.comptes], [code, null, null]); assert.deepEqual(r.partis.map((/** @type {any} */ p) => [p.id, p.etat]), [['A1', 'liste']]); await refuse(m, q, 409, code); assert.doesNotMatch((await m.poste(q)).c.message, /changé/);
  }
  await accepte(m, await m.annuler('A1')); await m.charger([]); assert.deepEqual([(await m.vue()).code, (await m.vue()).lignes, (await m.vue()).comptes], [null, [], ZERO]);
  const sans = (/** @type {string} */ k) => { const { [k]: _, ...l } = /** @type {any} */ (L('Z9')); return l; };
  const faux = [null, 5, [], ...Object.keys(L('Z9')).map(sans), ...[{ montant: 5 }, { id: '' }, { entite: '' }, { entite: ' ' }, { annee: '2031' }, { annee: 20.5 }, { annee: 1999 }, { annee: 2101 }, { annee: null }, { papier: '' }, { pour: null }, { attendu: null }, { attendu: 'autre' }, { cherche: [] }, { cherche: 'OneDrive' }, { cherche: [''] }, { trouve: 'x' }, { trouve: {} }, { trouve: { le: TROUVE.le } }, { trouve: { reference: 'x' } }, { trouve: { ...TROUVE, le: '2032-02-30' } }, { trouve: { ...TROUVE, le: 'hier' } }, { trouve: { ...TROUVE, retire: null } }, { trouve: { ...TROUVE, retire: '2031-01-01' } }, { trouve: { ...TROUVE, montant: 5 } }].map((o) => L('Z9', o))];
  for (const f of faux) { const l = lireListe({ ...base, lignes: [TROIS[0], f] }); assert.ok(l.ok, JSON.stringify(f)); assert.deepEqual([l.lignes.length, l.illisibles], [1, 1], JSON.stringify(f)); }
});

test('deux noms pour le même papier et le même usage : les deux illisibles ; autre usage ou autre année : deux lignes', async () => {
  const dit = (/** @type {any[]} */ ...ls) => { const l = lireListe({ version: VERSION_LISTE, maj: QUAND, lignes: ls }); assert.ok(l.ok); return [l.lignes.map((x) => x.id), l.illisibles]; };
  for (const o of [{}, { papier: '  facture  a1 ' }, { entite: 'Zorglub' }, { pour: 'CHARGE DE L’ANNÉE' }, { pour: "charge de l'annee" }, { attendu: 'HT' }, { trouve: TROUVE }, { cherche: [] }]) assert.deepEqual(dit(L('A1'), L('Z9', { papier: 'Facture A1', ...o }), L('B2')), [['B2'], 2], JSON.stringify(o));
  for (const o of [{ pour: 'autre' }, { annee: 2030 }, { entite: 'PLOUC' }]) assert.deepEqual(dit(L('A1'), L('Z9', { papier: 'Facture A1', ...o })), [['A1', 'Z9'], 0], JSON.stringify(o));
});

test('montant écrit dans un texte : ligne illisible, où qu\'il soit ; dates, articles et numéros ne sont pas des montants', async () => {
  for (const t of ['12 €', '€ 12', '1 234,56', 'x 12,50.', '1.234,56 dus', '12 345 euros', '100 EUR', '5 k€', '500 centimes', '1234.56', '1\u202f234,56', '1 500 TTC', '90 HT', 'prêt 200k']) { // inventé
    assert.ok(porteMontant(t), t); for (const o of [{ papier: t }, { pour: t }, { entite: t }, { cherche: ['OneDrive', t] }, { trouve: { ...TROUVE, reference: t } }]) { const l = lireListe({ version: VERSION_LISTE, maj: QUAND, lignes: [L('A1', o)] }); assert.ok(l.ok); assert.equal(l.illisibles, 1, t); } }
  for (const t of ['Avis du 31.12.2031', 'échéance du 05/04/2031', 'article 39-1-1°', 'facture n° 123456', 'version 2.1', 'CA3 T1 à T4', 'compte 486', 'lot 11', 'compte en euros', 'Europe 2031', 'taux de 5,5 %', 'taux 5,55 %', 'compte 486 HTVA']) assert.ok(!porteMontant(t), t); // inventé
});

test('plusieurs sociétés et années : chacune porte les siennes, prises dans la liste, dans l\'ordre de la liste', async () => {
  const m = await monde([L('A1', { entite: 'PLOUC' }), L('B2', { entite: 'Location', annee: 2030 }), L('C3', { entite: 'Foyer', annee: 2029 })]); await accepte(m, await m.avancer('B2', 900));
  assert.deepEqual((await m.vue()).lignes.map((/** @type {any} */ x) => [x.ligne.entite, x.ligne.annee, x.etat]), [['PLOUC', 2031, 'a-decider'], ['Location', 2030, 'provisoire'], ['Foyer', 2029, 'a-decider']]);
});

test('choix ou historique d\'une autre forme : 500, jamais écrasés, annuler compris ; la vue le dit', async () => {
  const m = await monde(), q = await m.avancer('A1', 900); await accepte(m, q); const bon = await m.range(), c = bon.choix.A1, h = bon.historique[0], a = await m.annuler('A1');
  for (const x of ['x', [], { ...bon, version: 'autre' }, { ...bon, choix: [] }, { ...bon, choix: { A1: 5 } }, { ...bon, choix: { B2: c } }, ...[{ choix: '?' }, { choix: 'attendre' }, { montant: null }, { montant: 1.5 }, { montant: '900' }, { provisoire: false }, { provisoire: undefined }, { empreinte: 5 }, { le: null }, { ligne_vue: 'x' }].map((o) => ({ ...bon, choix: { A1: { ...c, ...o } } })), { ...bon, historique: undefined }, { ...bon, historique: {} }, ...[{ le: 5 }, { id: null }, { id: 'B2' }, { avant: 'x' }, { apres: undefined }].map((o) => ({ ...bon, historique: [{ ...h, ...o }] }))]) {
    await m.depot.etatEcrire(CLE_CHOIX, x); for (const b of [q, a]) await refuse(m, b, 500, 'choix-illisibles'); const v = await m.vue(); assert.deepEqual([v.code, v.lignes, v.partis], ['choix-illisibles', null, []], JSON.stringify(x));
  }
});

/** dépôt où un autre appareil écrit avant nos `fois` premières écritures */
const coupe = (/** @type {any} */ depot, /** @type {number} */ fois, /** @type {(n: number) => Promise<any>} */ autre) => { let n = 0; return Object.assign(Object.create(depot), { etatLireMaj: depot.etatLireMaj, etatEcrireSi: async (/** @type {any[]} */ ...a) => { if (n < fois) await autre(++n); return depot.etatEcrireSi(...a); } }); };
/** choix écrit par un autre serveur, hors de notre file */
const ailleurs = async (/** @type {any} */ m, /** @type {any} */ b) => { /** @type {any} */ const r = appliquer({ q: { annuler: false, montant: null, ...b }, liste: await m.depot.etatLire(CLE_LISTE), choix: await m.range(), le: TARD }); assert.ok(r.entrees.length); await m.depot.etatEcrire(CLE_CHOIX, r.valeur); };

test('deux appareils : deux papiers = les deux choix ; même papier = le second est prévenu ; papier trouvé pendant l\'essai = refusé ; cinq essais au plus', async () => {
  const m = await monde(), b = await m.avancer('B2', 5); await accepte(m, await m.avancer('A1', 900), false, { depot: coupe(m.depot, 1, () => ailleurs(m, b)) }); assert.deepEqual(Object.keys((await m.range()).choix).sort(), ['A1', 'B2']);
  const n = await monde(), autre = await n.avancer('A1', 5), r = await n.poste(await n.avancer('A1', 900), { depot: coupe(n.depot, 1, () => ailleurs(n, autre)) }); assert.deepEqual([r.s, r.c.code], [409, 'choix-change']); assert.equal((await n.range()).choix.A1.montant, 5);
  const p = await monde(), b2 = await p.avancer('B2', 5), s = await p.poste(await p.avancer('A1', 900), { depot: coupe(p.depot, 1, async () => { await ailleurs(p, b2); await p.charger([L('A1', { trouve: TROUVE }), TROIS[1]]); }) }); assert.deepEqual([s.s, s.c.code], [409, 'papier-trouve']);
  const o = await monde(), vide = { version: VERSION_CHOIX, choix: {}, historique: [] }; let vus = 0; const t = await o.poste(await o.avancer('A1', 900), { depot: coupe(o.depot, 99, async (i) => { vus = i; await o.depot.etatEcrire(CLE_CHOIX, vide); }) }); assert.deepEqual([t.s, t.c.code, vus], [503, 'occupe', 5]); assert.deepEqual(await o.range(), vide);
});

test('base en panne : réponse perdue = enregistré une fois ; vraie panne et lecture ratée = 503, jamais une liste vide ; sauvegarde en retard = 423 ; rien de secret dit', async () => {
  const m = await monde(), panne = async () => { throw new Error('secret interne'); }, avec = (/** @type {any} */ o) => ({ depot: Object.assign(coupe(m.depot, 0, async () => {}), o) }), q = await m.avancer('A1', 900);
  await refuse(m, q, 503, 'ecriture-ratee', avec({ etatEcrireSi: panne })); await refuse(m, q, 503, 'lecture-ratee', avec({ etatLireMaj: panne }));
  await accepte(m, q, false, avec({ etatEcrireSi: async (/** @type {any[]} */ ...a) => { await m.depot.etatEcrireSi(...a); throw new Error('coupée'); } })); assert.equal((await m.range()).historique.length, 1);
  const r = await m.appel({}, avec({ etatLireMaj: panne })); assert.equal(r.s, 503); assert.equal(r.c.lignes, undefined); assert.doesNotMatch(r.dit + JSON.stringify(r.c), /secret/);
  for (const b of [await m.avancer('B2', 5), await m.annuler('A1')]) { let lus = 0; await refuse(m, b, 423, 'sauvegarde', { porte: panne, depot: new Proxy({}, { get: () => () => { lus++; } }) }); assert.equal(lus, 0); }
});

test('accès : enregistrer par la personne connectée seulement ; liste fermée à la session de lecture et au robot d\'écran ; aiguillage de /api/home', async () => {
  let lus = 0; const compte = new Proxy({}, { get: () => () => { lus++; return null; } }), env = { ...process.env }, reglages = ['APP_PASSWORD', 'NOTION_TOKEN', 'ROBOT_LECTURE', 'CRON_SECRET']; for (const k of reglages) process.env[k] = k.repeat(4);
  try {
    const vrai = async (/** @type {string} */ method, /** @type {any} */ headers) => { /** @type {any} */ const res = { statusCode: 0, setHeader() {}, end() {} }; await opPapiersManquants({ url: '/api/home?op=papiers-manquants', method, headers, query: { op: 'papiers-manquants' }, body: { id: 'A1', annuler: true, vu: null } }, res, { send, guard, isLoggedIn, depot: compte, porte: async () => { lus++; } }); return res.statusCode; };
    const lecture = `qg_lecture=${createHmac('sha256', 'ROBOT_LECTURE'.repeat(4)).update('mon-qg-lecture-v1').digest('hex')}`, ecran = cookieEcran([process.env.NOTION_TOKEN || '', process.env.APP_PASSWORD || '']).split(';')[0];
    for (const h of [{}, { cookie: lecture }, { cookie: ecran }, { authorization: `Bearer ${'CRON_SECRET'.repeat(4)}` }, { authorization: `Bearer ${'APP_PASSWORD'.repeat(4)}` }]) assert.equal(await vrai('POST', h), 401, JSON.stringify(h)); assert.equal(await vrai('GET', {}), 401); for (const c of [lecture, ecran]) assert.equal(await vrai('GET', { cookie: c }), 403); assert.equal(lus, 0);
    let cookie = ''; setSessionCookie({ setHeader: (/** @type {string} */ _n, /** @type {string} */ v) => { cookie = v.split(';')[0]; } });
    for (const [headers, statut] of /** @type {[any, number][]} */ ([[{ cookie }, 400], [{}, 401]])) { let corps = ''; const res = { statusCode: 0, setHeader() {}, end(/** @type {string} */ c) { corps = c; } }; await home({ url: '/api/home?op=papiers-manquants', method: 'POST', headers, query: { op: 'papiers-manquants' }, body: {} }, res); assert.equal(res.statusCode, statut); assert.equal(JSON.parse(corps).code, statut === 400 ? 'demande-illisible' : 'login'); }
  } finally { for (const k of reglages) { if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; } }
  const m = await monde(); assert.equal((await m.appel({ method: 'PUT' })).s, 405);
});
