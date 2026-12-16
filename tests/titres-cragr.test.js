// D282 (16/12/2026) : historique des opérations du compte-titres (structure vue sur le site le 16/12/2026, chiffres inventés)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { operationsLues, parAnnee, csvOperations, operationsARanger, nomOperations, ecrireOperations, prendreTitres } from '../pc/titres-cragr.mjs';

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
test('D282 : année pas finie = « en cours », jamais prise pour l\'historique annuel attendu par l\'appli', () => {
  const re = new RegExp(JSON.parse(fs.readFileSync(new URL('../config/gestion.json', import.meta.url), 'utf8')).societes.fci.groupes.flatMap((g) => g.docs).find((d) => d.id === 'titres').mots.re, 'i');
  assert.equal(nomOperations('banque', '2026', '2026-12-31'), 'banque - Mouvements compte titres en cours 2026.csv');
  assert.equal(nomOperations('banque', '2026', '2027-01-02'), 'banque - Historique des operations compte titres 2026.csv');
  assert.equal(re.test(nomOperations('banque', '2026', '2026-12-31')), false); assert.equal(re.test(nomOperations('banque', '2026', '2027-01-02')), true);
});
test('D282 : rangé chez la société ; ligne changée ou retirée par la banque = à côté, jamais remplacé', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'titres-')), s = path.join(d, 's'), r = path.join(d, 'r'), sites = [{ id: 'banque', comptetitres: true, rangement: { dossier: 'B/{AAAA}', banque: 'CA', entite: 'SOC' } }];
  const csv = (jour, ...montants) => csvOperations(montants.map((m) => ({ date: '02/03/2026', type: 'A', valeur: 'V', quantite: '1', montant: m, frais: '0' })), { compte: 'C', jour });
  fs.mkdirSync(s); for (const n of ['banque', 'autre']) fs.writeFileSync(path.join(s, `${n} - Mouvements compte titres en cours 2026.csv`), csv('2026-12-16', '1', '2', '2'));
  const noms = (l) => l.map((c) => path.relative(r, c.vers).split(path.sep).join('/')), nom = 'B/2026/2026 - CA - Mouvements compte titres en cours - SOC', premier = operationsARanger(s, r, sites);
  assert.deepEqual(noms(premier), [`${nom}.csv`]);
  fs.mkdirSync(path.dirname(premier[0].vers), { recursive: true });
  for (const [range, attendu] of [[['1', '2'], [`${nom}.csv`]], [['1', '2', '2'], []], [['1', '2', '2', '3'], [`${nom} (lu le 2026-12-16).csv`]], [['1', '2', '9'], [`${nom} (lu le 2026-12-16).csv`]]]) { fs.writeFileSync(premier[0].vers, csv('2026-12-01', ...range)); assert.deepEqual(noms(operationsARanger(s, r, sites)), attendu, range.join()); }
  assert.deepEqual(operationsARanger(s, r, [{ ...sites[0], comptetitres: false }]), []);
  fs.rmSync(d, { recursive: true, force: true });
});
test('D282 : mêmes opérations relues après le 31 décembre : l\'historique annuel est écrit', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'titres-')), ops = operationsLues([L('VENTE', '02/03/2026')]).operations, pris = {}, b = { pris: 0, deja: 0 };
  for (const jour of ['2026-12-30', '2026-12-31', '2027-01-05', '2027-01-06']) ecrireOperations(ops, 'C', { id: 'banque' }, b, { jour, pris, sortie: d });
  assert.deepEqual([b, fs.readdirSync(d).sort()], [{ pris: 2, deja: 2 }, ['banque - Historique des operations compte titres 2026.csv', 'banque - Mouvements compte titres en cours 2026.csv']]);
  fs.rmSync(d, { recursive: true, force: true });
});
test('D283 : un site pas encore codé n\'est jamais ouvert (il prendrait la session du compte principal)', () => {
  const conf = JSON.parse(fs.readFileSync(new URL('../pc/sites-factures.json', import.meta.url), 'utf8')).sites;
  assert.equal(conf.find((s) => s.id === 'airbnbarles').pasPret, true);
  assert.match(fs.readFileSync(new URL('../pc/factures.mjs', import.meta.url), 'utf8'), /const LISTE = Object\.values\(SITES\)\.filter\(\(s\) => !s\.pasPret && /);
});
test('D282 : page inattendue : dit au journal, rien d\'écrit, la prise des documents continue', async () => {
  const dit = [], page = { url: () => 'https://banque.test/', frames: () => [], locator: () => ({ first: () => ({ click: async () => { throw new Error('onglet absent'); } }) }) };
  await prendreTitres(page, { id: 'banque', titulaire: 'SOC' }, { pris: 0, deja: 0 }, Date.now() + 1000, { log: (t) => dit.push(t), pris: {}, jour: '2026-12-16', sortie: '/nulle-part', pause: 0 });
  assert.match(dit[0], /historique pas pris \(onglet absent\)/);
});
