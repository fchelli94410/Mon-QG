// Lecture de l'état du serveur (06/12/2026, relecture de SUI1) : etatLire (api/_souvenirs.js) rend {} pour une clé absente et
// { 0: …, 1: …, _maj } pour une liste. Avant api/_etat.js, `.filter` sur cette forme plantait (op=feux en 500, noterDefaut),
// une signature absente passait « à resigner » et un exercice pas clos déclenchait une alerte bloquante. Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { listeDe, listeEtat, valeurEtat, existe } from '../api/_etat.js';
import { noterDefaut, feuxEcran } from '../api/_bilan_nuit.js';
import { verifierClotures, cloturer } from '../api/_cloture.js';
import { avecSignature } from '../api/_signature.js';

/** Même forme que etatLire : { ...valeur, _maj } si la clé existe, {} sinon. */
function etatSimule(depart = {}) {
  const kv = new Map(Object.entries(depart));
  return {
    kv,
    lire: async (k) => (kv.has(k) ? { ...kv.get(k), _maj: '2026-12-06T03:00:00Z' } : {}),
    ecrire: async (k, v) => { kv.set(k, v); }
  };
}

test('état : une liste relue garde ses éléments, dans l’ordre, sans _maj ; une clé absente vaut [] ou null', async () => {
  const e = etatSimule({ l: [{ a: 1 }, { a: 2 }] });
  const brut = await e.lire('l');
  assert.equal(Array.isArray(brut), false, 'forme réelle : un objet, pas une liste');
  assert.deepEqual(listeDe(brut), [{ a: 1 }, { a: 2 }]);
  assert.deepEqual(listeDe({ 10: 'k', 2: 'c', _maj: 'x' }), ['c', 'k']);
  assert.deepEqual(await listeEtat('l', e.lire), { lue: true, liste: [{ a: 1 }, { a: 2 }] });
  assert.deepEqual(await listeEtat('absente', e.lire), { lue: false, liste: [] });
  assert.deepEqual(await listeEtat('x', async () => { throw new Error('base en panne'); }), { lue: false, liste: [] });
  assert.equal(valeurEtat({}), null);
  assert.equal(existe({ _maj: 'x' }), true, 'liste vide écrite = lue');
});

test('noterDefaut : la liste relue (forme réelle) s’allonge, plus de TypeError', async () => {
  const e = etatSimule({ 'demandes-defaut': [{ classe: 'défaut', quand: '2026-12-01', cause: 'a' }] });
  assert.equal(await noterDefaut({ quand: '2026-12-06', cause: 'b' }, e), 2);
  assert.equal(await noterDefaut({ quand: '2026-12-06', cause: 'c' }, e), 3);
  assert.deepEqual(e.kv.get('demandes-defaut').map((d) => d.cause), ['a', 'b', 'c']);
});

test('feuxEcran : demandes « défaut » lues dans la forme réelle ; signature absente = null (feuille à signer)', async () => {
  const maintenant = Date.parse('2026-12-06T10:00:00Z');
  const e = etatSimule({ 'demandes-defaut': [{ classe: 'défaut', quand: '2026-12-02', cause: 'recopier un chiffre' }], 'signature:fci:2026': { quand: '2026-12-05', empreinte: 'x' } });
  const r = await feuxEcran({ arrivee: [{ nom: 'LMNP', pct: 100 }], an: 2026, lire: e.lire, ecrire: e.ecrire, maintenant });
  const f3 = r.feux.find((f) => f.id === 'demandes');
  assert.equal(f3.vert, false);
  assert.match(f3.texte, /1 demande « défaut »/);
  assert.equal(r.signatures.lmnp, null);
  assert.equal(r.signatures.fci.quand, '2026-12-05');
  assert.equal(r.feux.find((f) => f.id === 'nuits').texte, 'compteur pas encore lancé');
});

test('clôtures et signatures : une clé absente ({}) n’est ni une clôture ni une signature', async () => {
  assert.deepEqual(await verifierClotures({ lire: async () => ({}), annees: [2025] }), []);
  const feuille = { an: 2026, declaration: 'fci', empreinte: 'abc' };
  assert.equal((await avecSignature(feuille, 'fci', 2026, async () => ({}))).signature.etat, 'non signée');
});

test('clôture : base vide (forme réelle d’etatLire) → clôture écrite, puis 409 au 2e appel', async () => {
  const e = etatSimule({ sauvegarde: { quand: new Date().toISOString() } });
  const r = await cloturer({ op: 'fci', an: 2025, lire: e.lire, ecrire: e.ecrire, maintenant: '2026-12-06T10:00:00Z' });
  assert.equal(r.ok, true);
  assert.ok(e.kv.get('cloture:fci:2025').empreinte, 'clôture gardée');
  await assert.rejects(cloturer({ op: 'fci', an: 2025, lire: e.lire, ecrire: e.ecrire }), (x) => x.status === 409 && /déjà clos/.test(x.message));
  assert.deepEqual(await verifierClotures({ lire: e.lire, annees: [2025] }), [], 'clôture relue = même empreinte');
});
