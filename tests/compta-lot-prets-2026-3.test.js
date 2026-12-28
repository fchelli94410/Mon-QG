// Lot prets-2026-3 (28/12/2026, étape 43) : tableaux de prêt déclarés pour 2026, texte repris de l'an dernier à octets égaux, exercice
// sans liasse déposée. Montants, textes et empreintes inventés ; le réglage est le vrai.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { depotMemoire } from '../api/_pieces.js';
import { rangerJugeLiasse, pretsPourLiasse, signaturePrets, LIASSES_DEPOSEES } from '../api/_compta_liasse_juge.js';
import { J, LCL, NUM, T, banque, ep, pret } from './aide-journal-prets.js';

const req = createRequire(import.meta.url), BRUT = req('../config/liasses-deposees.json').lmnp;
const PRETS_2026 = ['arles-ca', 'courbevoie-ca-1', 'courbevoie-ca-2', 'le-havre-lcl', 'montevrain-lcl-nouveau'];
const CHAMPS = ['pret', 'pretDe', 'lecteur', 'item', 'document', 'quotePart', 'periode'];
const octets = Buffer.from('%PDF tableau inventé'), sha = crypto.createHash('sha256').update(octets).digest('hex'), autre = 'b'.repeat(64);

/** OneDrive simulé : rend les octets, compte les appels */
async function avecOneDrive(/** @type {(urls: string[]) => Promise<void>} */ f, /** @type {any} */ rep = { ok: true, status: 200, arrayBuffer: async () => octets }) {
  const avant = globalThis.fetch; /** @type {string[]} */ const urls = [];
  globalThis.fetch = /** @type {any} */ (async (/** @type {string} */ u) => { urls.push(String(u)); return rep; });
  try { await f(urls); } finally { globalThis.fetch = avant; }
}
const doc = (/** @type {any} */ o = {}) => ({ fichier: /** @type {any} */ (LIASSES_DEPOSEES)['2026'].prets[0].item, sha256: sha, texte: 'tableau inventé', le: '2026-01-01T00:00:00Z', ...o });
const depotAvec = (/** @type {any} */ docs25, /** @type {any} */ docs26) => { const d = depotMemoire([]); if (docs25) d.etat.set('base-juge-prets:2025', { docs: docs25, sig: 's25' }); if (docs26) d.etat.set('base-juge-prets:2026', { docs: docs26, sig: signaturePrets(docs26) }); return d; };
const demander = (/** @type {any} */ d, an = 2026, id = PRETS_2026[0]) => rangerJugeLiasse('j', an, {}, d, 'pret', id);

test('P3-1 : réglage 2026 : cinq tableaux, champs en liste fermée, égaux à 2025 ; aucune cause, attestation ni liasse de 2025', () => {
  assert.deepEqual(Object.keys(BRUT['2026']), ['prets']);
  assert.deepEqual(BRUT['2026'].prets.map((/** @type {any} */ t) => t.pret).sort(), PRETS_2026);
  for (const t of BRUT['2026'].prets) {
    assert.deepEqual(Object.keys(t).filter((k) => !CHAMPS.includes(k)), [], t.pret);
    const v = BRUT['2025'].prets.find((/** @type {any} */ x) => x.pret === t.pret);
    for (const k of CHAMPS.filter((x) => x !== 'document')) assert.deepEqual(t[k], v[k], `${t.pret} ${k}`);
    assert.ok(t.item && t.document && !t.lecteur.startsWith('attestation'));
  }
  assert.deepEqual(pretsPourLiasse(2026, null).horsBilan, []);
  assert.equal(pretsPourLiasse(2026, null).tableaux.length, 5);
  assert.deepEqual(pretsPourLiasse(2027, null).tableaux, []);
});

test('P3-2 : exercice sans liasse déposée : plaquette, plaquette de l\'an dernier et accusé absents, aucun appel à OneDrive', async () => {
  await avecOneDrive(async (urls) => {
    const d = depotMemoire([]);
    for (const quoi of ['plaquette', 'precedente', 'accuse']) {
      const r = /** @type {any} */ (await rangerJugeLiasse('j', 2026, {}, d, quoi));
      assert.equal(r.ok, true, quoi); assert.equal(r.absent, true, quoi); assert.ok(r.raison, quoi);
    }
    assert.equal((/** @type {any} */ (await rangerJugeLiasse('j', 2027, {}, d, 'plaquette'))).absent, true);
    assert.deepEqual(urls, []); assert.equal(d.etat.size, 0);
  });
});

test('P3-3 : même document et mêmes octets que l\'an dernier : texte repris, « déjà rangé », rien renvoyé ; deuxième demande : rien d\'écrit', async () => {
  await avecOneDrive(async () => {
    const garde = doc({ fichier: 'autre', texte: 'autre prêt' }), d = depotAvec({ [PRETS_2026[0]]: doc() }, { p9: garde }), avant25 = JSON.stringify(d.etat.get('base-juge-prets:2025'));
    assert.deepEqual(await demander(d), { ok: true, deja: true });
    const v = d.etat.get('base-juge-prets:2026');
    assert.equal(v.docs[PRETS_2026[0]].texte, 'tableau inventé'); assert.equal(v.docs[PRETS_2026[0]].sha256, sha); assert.equal(v.docs[PRETS_2026[0]].fichier, doc().fichier);
    assert.deepEqual(v.docs.p9, garde); assert.equal(v.sig, signaturePrets(v.docs));
    assert.equal(JSON.stringify(d.etat.get('base-juge-prets:2025')), avant25);
    let ecritures = 0; const compte = Object.assign(Object.create(d), { etatEcrire: async (/** @type {any[]} */ ...x) => { ecritures += 1; return d.etatEcrire(...x); } });
    assert.equal((/** @type {any} */ (await demander(compte))).deja, true); assert.equal(ecritures, 0, 'rien réécrit');
  });
});

test('P3-4 : octets, document, texte ou lecteur différents : jamais repris, PDF renvoyé au robot', async () => {
  await avecOneDrive(async () => {
    const cas = { octets: { sha256: autre }, document: { fichier: 'autre' }, vide: { texte: '' }, illisible: { texte: null }, long: { texte: 'x'.repeat(200001) }, attestation: { lecture: 'v1' } };
    for (const [nom, o] of Object.entries(cas)) {
      const d = depotAvec({ [PRETS_2026[0]]: doc(o) }, null), r = /** @type {any} */ (await demander(d));
      assert.equal(r.deja, false, nom); assert.equal(r.empreinte, sha, nom); assert.ok(!d.etat.has('base-juge-prets:2026'), nom);
    }
    for (const d of [depotAvec(null, null), depotAvec({ p9: doc() }, null)]) assert.equal((/** @type {any} */ (await demander(d))).deja, false);
    // tableau d'avenant : son texte vient d'une autre source
    const av = BRUT['2025'].prets.find((/** @type {any} */ t) => t.lecteur === 'lcl-avenant'), d = depotMemoire([]);
    d.etat.set('base-juge-prets:2024', { docs: { [av.pret]: doc({ fichier: av.item }) }, sig: 's' });
    assert.equal((/** @type {any} */ (await demander(d, 2025, av.pret))).deja, false);
  });
});

test('P3-5 : tableau de 2026 déjà rangé avec d\'autres octets : celui de l\'an dernier le remplace seulement s\'il a les octets du jour', async () => {
  await avecOneDrive(async () => {
    const d = depotAvec({ [PRETS_2026[0]]: doc() }, { [PRETS_2026[0]]: doc({ sha256: autre, texte: 'ancien' }) });
    assert.equal((/** @type {any} */ (await demander(d))).deja, true);
    assert.equal(d.etat.get('base-juge-prets:2026').docs[PRETS_2026[0]].texte, 'tableau inventé');
    const e = depotAvec({ [PRETS_2026[0]]: doc({ sha256: autre }) }, { [PRETS_2026[0]]: doc({ sha256: autre, texte: 'ancien' }) });
    assert.equal((/** @type {any} */ (await demander(e))).deja, false);
    assert.equal(e.etat.get('base-juge-prets:2026').docs[PRETS_2026[0]].texte, 'ancien');
  });
});

test('P3-6 : OneDrive en erreur ou écriture perdue : erreur dite, jamais « rangé »', async () => {
  const d = depotAvec({ [PRETS_2026[0]]: doc() }, null);
  await avecOneDrive(async () => { await assert.rejects(demander(d), /OneDrive 503/); }, { ok: false, status: 503 });
  await avecOneDrive(async () => { assert.equal((/** @type {any} */ (await demander(d))).ok, false); }, { ok: false, status: 404 });
  assert.ok(!d.etat.has('base-juge-prets:2026'));
  await avecOneDrive(async () => { await assert.rejects(demander(Object.assign(Object.create(d), { etatEcrire: async () => {} })), /non relu/); });
});

test('P3-7 : dernière échéance sans relevé de banque : débits vus reliés à leur tableau, prêt incomplet avec sa raison', () => {
  const ech = [['2031-10-07', 900, 100], ['2031-11-07', 901, 99], ['2031-12-07', 902, 98], ['2032-01-07', 903, 97]];
  const j = J([['p1', '2031-10-07', -1000], ['p1', '2031-11-07', -1000]], [T('p1')], { p1: LCL(100000, ech) });
  assert.deepEqual([1, 2].map((n) => banque(j, n).statut), ['reliee', 'reliee']);
  assert.equal(pret(j).etat, 'incomplet');
  assert.deepEqual(pret(j).echeances_non_partagees.map((/** @type {any} */ x) => x.date), ['2031-12-07']);
});

test('P3-8 : franchise du nouveau prêt : assurance seule débitée, reliée, partagée avec la part privée ; aucun intérêt inventé', () => {
  const ech = [['2031-01-07', 0, 0, 90], ['2031-02-07', 0, 0, 90], ['2032-01-07', 900, 100, 90]];
  const j = J([['p1', '2031-01-07', -90], ['p1', '2031-02-07', -90]], [T('t1', 'lcl-num', { pretDe: 'p1', quotePart: 'tiers', periode: { du: '2030-12-07' } })], { t1: NUM(100000, '2030-12-06', ech) });
  assert.deepEqual([1, 2].map((n) => banque(j, n).statut), ['reliee', 'reliee']);
  const js = ep(j).flatMap((/** @type {any} */ e) => e.lignes);
  assert.ok(!js.some((/** @type {any} */ x) => String(x.compte).startsWith('661')));
  assert.equal(js.filter((/** @type {any} */ x) => String(x.compte).startsWith('616')).reduce((/** @type {number} */ t, /** @type {any} */ x) => t + x.debit, 0), 60);
  assert.equal(js.filter((/** @type {any} */ x) => x.compte === '108000').reduce((/** @type {number} */ t, /** @type {any} */ x) => t + x.debit, 0), 120);
});
