// FC1, FC2 (étape 6, 05/12/2026) : feuilles de contrôle FCI, Chelsy et perso ; « Je signe » enregistré (FCR3, FCR4).
import test from 'node:test';
import assert from 'node:assert/strict';
import { liasseSociete } from '../api/_liasse_is.js';
import { FCI, CHELSY, PERSO, EFI } from '../api/_config.js';
import { construireFeuille, casesCalculeesIS } from '../api/_feuille.js';
import { signerDeclaration, avecSignature, feuillePerso } from '../api/_signature.js';
import { testVraisSocietes, testVraisPerso } from './aide-reglages-prives.js';

const efi = /** @type {any} */ (EFI);
const feuilleIS = (cfg, an) => { const r = liasseSociete(cfg, an, null); return { r, f: construireFeuille(efi.is, r, { an, sources: { fec: [{ nom: r.source.nom }] } }) }; };

test('FC2 : toute case calculée par la liasse IS est dans l’ordre de saisie (config/efi.json › is)', () => {
  for (const cfg of [FCI, CHELSY]) {
    const { r } = feuilleIS(cfg, 2025);
    assert.deepEqual(casesCalculeesIS(r).filter((p) => !efi.is.lignes.some((x) => x.valeur === p)), []);
  }
  const ordre = efi.is.lignes.map((x) => x.formulaire);
  assert.deepEqual([...new Set(ordre)], ['2033-A', '2033-B', '2033-C', '2033-D', '2065', '2572'], 'annexes 2033 d’abord');
});

testVraisSocietes('FC1 : feuilles FCI et Chelsy 2025 sur les vrais chiffres : cases non nulles, pièce source, totaux = liasse', () => {
  for (const cfg of [FCI, CHELSY]) {
    const { r, f } = feuilleIS(cfg, 2025);
    assert.ok(f.lignes.length > 10);
    assert.ok(f.lignes.every((l) => l.montant !== 0 && l.sources.length), 'cases à zéro masquées, chaque case a sa pièce');
    assert.equal(f.totaux[0].montant, r.a.cases['180']);
    assert.equal(f.signable, true, f.raisons.join(' ; '));
  }
});

testVraisPerso('FC2 : toute case 2042 préparée dans config/perso.json est dans l’ordre de saisie (efi › perso)', async () => {
  const cases = new Set(Object.values(/** @type {any} */ (PERSO)).flatMap((a) => (a && a.cases2042 ? Object.keys(a.cases2042.cases || {}) : [])));
  assert.deepEqual([...cases].filter((c) => !efi.perso.lignes.some((x) => x.case === c)), []);
  const f = await feuillePerso(2025);
  assert.ok(f && f.lignes.some((l) => l.case === '1GB' && l.montant === 27655));
  // 08/12 : année pas encore déposée = feuille préparée par Mon QG ; sans liasse LMNP ni chiffres fournis, cases « manquantes »
  const f26 = await feuillePerso(2026);
  assert.ok(f26 && f26.preparee, 'feuille 2026 préparée');
  assert.equal(await feuillePerso(2021), null, 'année déposée sans cases relues : pas de feuille préparée'); assert.equal(await feuillePerso(2023), null);
  assert.equal(f26.signable, false, 'incomplète : pas signable');
  assert.ok(f26.manquants.some((m) => m.case === '1GB') && f26.manquants.some((m) => m.case === '5NA'));
  assert.ok(f26.lignes.some((l) => l.case === '7JW' && l.montant === 4340 && l.sources.length), 'Pinel : calculé malgré les manquants');
});

test('FCR3, FCR4 : « Je signe » enregistre qui, quand, empreinte et H4 ; refusé si rouge ou sans sauvegarde ; chiffre changé = à resigner', async () => {
  const m = new Map([['sauvegarde', { quand: new Date().toISOString() }]]);
  const lire = async (k) => m.get(k) ?? null, ecrire = async (k, v) => { m.set(k, v); }, journal = [];
  const { f } = feuilleIS(FCI, 2025);
  const r = await signerDeclaration({ decl: 'fci', an: 2025, feuille: f, lire, ecrire, journal: async (l) => journal.push(l), jeton: async () => null });
  assert.equal(r.signature.empreinte, f.empreinte);
  assert.ok(m.get(`feuille:fci:2025:${f.empreinte.slice(0, 12)}`));
  assert.match(journal[0].titre, /^H4 : feuille/);
  assert.equal((await avecSignature(f, 'fci', 2025, lire)).signature.etat, 'signée');
  const change = { ...f, empreinte: 'autre' };
  assert.equal((await avecSignature(change, 'fci', 2025, lire)).signature.etat, 'à resigner');
  await assert.rejects(signerDeclaration({ decl: 'fci', an: 2025, feuille: { ...f, signable: false, raisons: ['contrôle rouge : x'] }, lire, ecrire, journal: async () => {}, jeton: async () => null }), (e) => e.status === 409);
  m.set('sauvegarde', { quand: '2020-01-01T00:00:00Z' });
  await assert.rejects(signerDeclaration({ decl: 'fci', an: 2025, feuille: f, lire, ecrire, journal: async () => {}, jeton: async () => null }), (e) => e.status === 423);
});
