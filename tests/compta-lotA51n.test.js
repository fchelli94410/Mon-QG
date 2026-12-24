// Lot A51n (23/12/2026) : bien déjà au tableau (début avant l'exercice) avec une mise en service déclarée.
// Tests écrits AVANT le code. Données inventées (« Bien Un », exercice 2031, montants inventés, en centimes entiers dans les attendus).
// Choix lmnp-prorata-jours : départ à la mise en service (BOI-BIC-AMT-20-10 § 120, 240) ; cumuls déposés gardés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dotationsJours, VERSION_DOTATIONS } from '../compta/preuves/dotations-jours.js';
import { ecrituresFinAnnee } from '../compta/preuves/journal-fin-annee.js';
// lot A77-b11 : tous les comptes 21 du plan ouverts à l'à-nouveau (les dotations de ces essais ont leur immobilisation au journal)
const IMM = (() => { const P = createRequire(import.meta.url)('../config/plan-comptable-lmnp.json'); const cs = Object.values(P.immobilisations).filter((c) => c && typeof c === 'object').flatMap((c) => Object.values(c)).filter((x) => x && x.compte).map((x) => String(x.compte)); return { achatsEcrits: new Map(), ouvertures: new Set(cs), ouverturesLues: true }; })();

const req = createRequire(import.meta.url);
const CFG = req('../config/fin-lmnp.json').dotations;
const AN = 2031;
// 1 000,00 sur 10 ans, entré au tableau le 01/01/2030, cumul 100,00, dotation du cabinet 100,00 // inventé
const L = (/** @type {any} */ x) => ({ numero: 'U1', compte: '218400', bien: 'Bien Un', debut: '2030-01-01', designation: 'Meuble inventé', valeur: 1000, duree: 10, amortDebut: 100, dotation: 100, amortFin: 200, ...x });
const I = (/** @type {any[]} */ ...lignes) => ({ au: `${AN}-12-31`, terrains: [], lignes });
const MES = (/** @type {any} */ x) => ({ numero: 'U1', date: `${AN}-07-01`, source: 'pièce inventée du 01/07', ...x });
const d = (/** @type {any} */ mes, /** @type {any[]} */ lignes = [L({})]) => dotationsJours({ an: AN, immos: I(...lignes), acquisitions: { acquisitions: [], controle: [] }, misesEnService: mes });
const un = (/** @type {any} */ r) => r.lignes[0];

test('A51n-1 : bien au tableau l’an d’avant, mise en service déclarée et sourcée dans l’exercice : à prouver, sans dotation, cabinet gardé', () => {
  const r = d([MES({})]), x = un(r);
  assert.equal(x.statut, 'a-prouver');
  assert.deepEqual(x.raisons, ['mise-en-service-contredit-tableau']);
  assert.equal(x.dotation, null, 'aucune dotation proposée');
  assert.equal(x.cabinet, 10000, 'montant du cabinet gardé à côté (inventé)');
  assert.equal(x.debut_retenu, null, 'aucun départ retenu : rien n’est calculé');
  assert.equal(x.mise_en_service, `${AN}-07-01`, 'date déclarée rendue telle quelle');
  assert.equal(x.ecart, null); assert.equal(x.cause, null);
  assert.deepEqual(r.sommes, { prouve: 0, egal_cabinet: 0, a_prouver: null, total: null });
  assert.equal(r.cabinet, 10000);
  assert.equal(VERSION_DOTATIONS, 'dotations-4'); assert.equal(CFG.version, VERSION_DOTATIONS);
  assert.ok(typeof CFG.raisons['mise-en-service-contredit-tableau'] === 'string');
});

test('A51n-1b : à côté d’un bien sans déclaration, celui-ci reste égal au cabinet ; écart inexpliqué ajouté s’il y a lieu', () => {
  const r = d([MES({})], [L({}), L({ numero: 'U2' })]);
  assert.deepEqual(r.lignes.map((x) => x.statut), ['a-prouver', 'egal-cabinet']);
  assert.equal(r.lignes[1].dotation, 10000); assert.equal(r.sommes.egal_cabinet, 10000); assert.equal(r.sommes.total, null);
  const e = un(d([MES({})], [L({ dotation: 90 })]));
  assert.deepEqual(e.raisons, ['mise-en-service-contredit-tableau', 'ecart-inexplique']); assert.equal(e.dotation, null); assert.equal(e.cabinet, 9000);
});

test('A51n-1c : aucune écriture proposée au journal de fin d’année pour la ligne sans dotation, écartée avec sa raison', () => {
  const j = ecrituresFinAnnee({ an: AN, dotations: d([MES({})]), biensQuotePart: [], acquisitionsLues: true, immobilisations: IMM });
  assert.ok(!j.erreur, j.erreur);
  assert.ok(!j.od.some((/** @type {any} */ o) => o.source === `dotation-${AN}-U1`), 'aucune écriture');
  const e = j.ecartees.find((/** @type {any} */ x) => x.source === `dotation-${AN}-U1`);
  assert.ok(e); assert.equal(e.montant, null); assert.equal(e.raison, CFG.raisons['mise-en-service-contredit-tableau']);
});

test('A51n-2 (piège) : déclaration sans source, en double ou à date illisible : à prouver, dotation gardée, jamais égal au cabinet', () => {
  for (const mes of [[MES({ source: ' ' })], [MES({ source: undefined })], [MES({}), MES({})], [MES({}), MES({ date: `${AN}-08-01` })], [MES({ date: `${AN}-02-30` })], [MES({ date: null })], [MES({ date: 'bientôt' })]]) {
    const x = un(d(mes));
    assert.equal(x.statut, 'a-prouver', JSON.stringify(mes)); assert.deepEqual(x.raisons, ['mise-en-service-a-prouver'], JSON.stringify(mes));
    assert.equal(x.dotation, 10000); assert.equal(x.cabinet, 10000); assert.equal(x.debut_retenu, '2030-01-01');
  }
});

test('A51n-3 : bien ancien sans aucune déclaration : inchangé, égal au cabinet', () => {
  for (const mes of [[], null, 'x', undefined, [MES({ numero: 'AUTRE' })], [null]]) {
    const r = dotationsJours({ an: AN, immos: I(L({})), acquisitions: { acquisitions: [], controle: [] }, ...(mes === undefined ? {} : { misesEnService: mes }) });
    assert.equal(un(r).statut, 'egal-cabinet'); assert.equal(un(r).dotation, 10000); assert.deepEqual(un(r).raisons, []);
    assert.deepEqual(r.sommes, { prouve: 0, egal_cabinet: 10000, a_prouver: 0, total: 10000 });
  }
});

test('A51n-4 (piège) : mise en service déclarée l’exercice suivant pour un bien déjà au tableau : à prouver, sans dotation', () => {
  const x = un(d([MES({ date: `${AN + 1}-03-01` })]));
  assert.equal(x.statut, 'a-prouver'); assert.deepEqual(x.raisons, ['mise-en-service-contredit-tableau']); assert.equal(x.dotation, null);
  assert.equal(x.mise_en_service, `${AN + 1}-03-01`);
});

test('A51n-5 (piège) : déclaration datée de l’exercice précédent : inchangé, cumul gardé, égal au cabinet', () => {
  for (const date of [`${AN - 1}-06-01`, `${AN - 1}-12-31`]) {
    const x = un(d([MES({ date })]));
    assert.equal(x.statut, 'egal-cabinet'); assert.equal(x.dotation, 10000); assert.deepEqual(x.raisons, []); assert.equal(x.debut_retenu, '2030-01-01');
  }
});
