// D282 (16/12/2026) : historique des opérations du compte-titres (structure vue sur le site le 16/12/2026, chiffres inventés)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { operationsLues, parAnnee, csvOperations, operationsARanger, prendreTitres } from '../pc/titres-cragr.mjs';

const L = (quoi, date, montant = '- 1\u202f000,50 €') => [`${quoi}\nVALEUR A - FR0000000001`, '10', montant, '-1,50 €', date];
test('D282 : chaque opération est recopiée telle quelle ; une ligne illisible est dite, jamais devinée', () => {
  const r = operationsLues([[], L('ACHAT COMPTANT', '02/03/2026'), L('PAIEMENT DE COUPON', '01/02/2025', '+ 8,07 €')]);
  assert.deepEqual(r.operations[0], { date: '02/03/2026', type: 'ACHAT COMPTANT', valeur: 'VALEUR A - FR0000000001', quantite: '10', montant: '- 1 000,50 €', frais: '-1,50 €' });
  assert.deepEqual([r.operations.length, r.refusees.length], [2, 0]);
  for (const l of [['ACHAT COMPTANT', '10', '1,00 €', '0,00 €', '02/03/2026'], L('ACHAT', 'hier'), L('ACHAT', '02/03/2026', 'n.c.')]) assert.equal(operationsLues([l]).refusees.length, 1);
});
test('D282 : seules l\'année en cours et la précédente, entières sur la page, sont écrites', () => {
  assert.deepEqual(Object.keys(parAnnee([{ date: '20/12/2024' }, { date: '01/02/2025' }, { date: '02/03/2026' }], '2026-12-16')), ['2025', '2026']);
  assert.match(csvOperations(operationsLues([L('VENTE', '02/03/2026')]).operations, { compte: 'C.T.O. "X"', jour: '2026-12-16' }), /^\ufeff"Date".*\n"02\/03\/2026";"VENTE";.*"C\.T\.O\. ""X"""/);
});
test('D282 : rangé chez la société ; jamais remplacé par une liste plus courte', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'titres-')), s = path.join(d, 's'), r = path.join(d, 'r'), sites = [{ id: 'banque', comptetitres: true, rangement: { dossier: 'B/{AAAA}', banque: 'CA', entite: 'SOC' } }];
  fs.mkdirSync(s); fs.writeFileSync(path.join(s, 'banque - Historique des operations compte titres 2026.csv'), 'a\nb\nc\n'); fs.writeFileSync(path.join(s, 'autre - Historique des operations compte titres 2026.csv'), 'a\n');
  const [c, ...plus] = operationsARanger(s, r, sites);
  assert.equal(plus.length, 0); assert.equal(path.relative(r, c.vers).split(path.sep).join('/'), 'B/2026/2026 - CA - Historique des operations compte titres - SOC.csv');
  fs.mkdirSync(path.dirname(c.vers), { recursive: true });
  for (const [contenu, n] of [['a\nb\n', 1], ['a\nb\nc\n', 0], ['a\nb\nc\nd\n', 0]]) { fs.writeFileSync(c.vers, contenu); assert.equal(operationsARanger(s, r, sites).length, n, contenu); }
  assert.deepEqual(operationsARanger(s, r, [{ ...sites[0], comptetitres: false }]), []);
  fs.rmSync(d, { recursive: true, force: true });
});
test('D282 : page inattendue : dit au journal, rien d\'écrit, la prise des documents continue', async () => {
  const dit = [], page = { url: () => 'https://banque.test/', frames: () => [], locator: () => ({ first: () => ({ click: async () => { throw new Error('onglet absent'); } }) }) };
  await prendreTitres(page, { id: 'banque', titulaire: 'SOC' }, { pris: 0, deja: 0 }, Date.now() + 1000, { log: (t) => dit.push(t), pris: {}, jour: '2026-12-16', sortie: '/nulle-part', pause: 0 });
  assert.match(dit[0], /historique pas pris \(onglet absent\)/);
});
