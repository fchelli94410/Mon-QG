// D289 : opérations d'un compte BRED lues par le robot du PC, lecture seule, jamais une liste partielle ni une valeur devinée
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { demandeOperations, lireOperations, csvOperations, prendreBred } from '../pc/banque-bred.mjs';

const ms = (j) => Date.parse(`${j}T00:00:00+01:00`);
let no = 0;
const op = (j, montant, plus = {}) => ({ dateOperation: ms(j), dateValeur: ms(j), libelle: 'Virement SEPA reçu', details: 'plateforme ; "test"', montant, intraday: false, id: `op${++no}`, ...plus });
const COMPTES = [{ numero: '00000123456', numeroLong: '4100000123456', postes: [{ codeNature: '023', consultable: true }, { codeNature: '000', consultable: true, solde: { monnaie: { code: 'EUR ' } } }] }];
// fausse page : répond comme le site et garde chaque appel
function fausse(ops, { total = ops.length, comptes = COMPTES, code = '0' } = {}) {
  const appels = [];
  return { appels, waitForTimeout: async () => {}, evaluate: async (f, [u, c]) => { appels.push([u, c]); return c ? { erreur: { code }, content: { total, operations: ops.slice(c.from, c.from + c.size) } } : { erreur: { code: '0' }, content: comptes }; } };
}
const D = { compte: '123456', du: '2026-12-01', au: '2026-12-17' };

test('D289 : demande lue sur la ligne de commande, début par défaut = 1er du mois d’avant, mauvaise demande refusée', () => {
  assert.equal(demandeOperations(['--seul=bred'], '2026-12-17'), null);
  assert.deepEqual(demandeOperations(['--seul=bred', '--operations=123456,2026-12-01'], '2026-12-17'), D);
  assert.equal(demandeOperations(['--seul=bred', '--operations=123456'], '2027-01-05').du, '2026-12-01');
  for (const m of ['', '12a456', '123456,01/12/2026', '123456,2026-02-31', '123456,2026-12-18']) assert.throws(() => demandeOperations(['--seul=bred', `--operations=${m}`], '2026-12-17'));
  for (const a of [['--operations=123456'], ['--seul=bred', '--operations']]) assert.throws(() => demandeOperations(a, '2026-12-17'));
});
test('D289 : toutes les pages sont lues, dates à l’heure de Paris, montants du site tels quels', async () => {
  const p = fausse([op('2026-12-03', 10.5), ...Array.from({ length: 60 }, () => op('2026-12-04', -1))]);
  const l = await lireOperations(p, D);
  assert.equal(l.length, 61); assert.equal(l[0].date, '2026-12-03'); assert.equal(l[0].montant, 10.5); assert.equal(l[0].devise, 'EUR');
  assert.deepEqual(p.appels.filter((a) => a[1]).map((a) => a[1].from), [0, 50]);
});
test('D289 : lecture seule : seulement la liste des comptes et la recherche d’opérations', async () => {
  const p = fausse([op('2026-12-03', 1)]); await lireOperations(p, D);
  assert.deepEqual(p.appels.map((a) => a[0]), ['/transactionnel/services/rest/Account/accounts', '/transactionnel/services/applications/operations/getSearch/']);
  assert.doesNotMatch(fs.readFileSync(new URL('../pc/banque-bred.mjs', import.meta.url), 'utf8'), /confirmVirement|validVirement|updateBeneficiaire/);
});
test('D289 : liste incomplète, compte inconnu, erreur du site, date ou montant illisible = erreur, rien gardé', async () => {
  await assert.rejects(lireOperations(fausse([op('2026-12-03', 1)], { total: 2 }), D), /incomplètes/);
  await assert.rejects(lireOperations(fausse([]), { ...D, compte: '999999' }), /introuvable/);
  await assert.rejects(lireOperations(fausse([], { code: '7' }), D), /illisible/);
  for (const x of [{ montant: null }, { montant: '1,00' }, { dateOperation: null }, { dateOperation: ms('2026-11-30') }, { intraday: undefined }, { dateValeur: 'x' }, { details: { a: 1 } }, { dateOperation: '2026-12-02T23:00:00Z' }]) await assert.rejects(lireOperations(fausse([op('2026-12-03', 1, x)]), D), /rien gardé/);
});
test('D289 : aucune opération = tableau vide, pas une erreur ; texte protégé dans le tableau', async () => {
  assert.deepEqual(await lireOperations(fausse([]), D), []);
  const t = csvOperations(await lireOperations(fausse([op('2026-12-03', 1234.5)]), D));
  assert.match(t, /2026-12-03;2026-12-03;"Virement SEPA reçu";"plateforme ; ""test""";1234,50;EUR;comptabilisée/);
});
test('D289 : le tableau est rangé dans le dossier de la banque, sans ouvrir le coffre des documents', async () => {
  const onedrive = fs.mkdtempSync(path.join(os.tmpdir(), 'bred-')), b = { pris: 0, deja: 0 };
  await prendreBred(fausse([op('2026-12-03', 1)]), { id: 'bred', nom: 'BRED', rangement: { dossier: 'Banques/BRED/{AAAA}' } }, b, Date.now(), { operations: D, onedrive, log: () => {} });
  assert.equal(b.pris, 1);
  assert.deepEqual(fs.readdirSync(path.join(onedrive, 'Banques/BRED/2026')), ['2026-12-17 - Operations BRED compte 123456 (2026-12-01 au 2026-12-17).csv']);
});
test('D289 : page répétée par le site = refusée ; page encore en ouverture = relue ; dossier impossible = numéro de compte jamais dit', async () => {
  const ops = Array.from({ length: 100 }, () => op('2026-12-04', -1)), p = fausse(ops), vrai = p.evaluate;
  p.evaluate = (f, [u, c]) => vrai(f, [u, c && { ...c, from: 0 }]);
  await assert.rejects(lireOperations(p, D), /deux fois/);
  const q = fausse([op('2026-12-03', 1)]), lire = q.evaluate; let n = 0;
  q.evaluate = async (f, a) => { if (n++ < 2) throw new Error('contexte perdu'); return lire(f, a); };
  assert.equal((await lireOperations(q, D)).length, 1);
  const fichier = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bred-')), 'x'), b = { pris: 0 }; fs.writeFileSync(fichier, '');
  await prendreBred(fausse([]), { id: 'bred', nom: 'BRED', rangement: { dossier: 'a/{AAAA}' } }, b, 0, { operations: D, onedrive: fichier, log: () => {} });
  assert.match(b.erreur, /pas écrit/); assert.doesNotMatch(b.erreur, /123456/); assert.equal(b.pris, 0);
});
