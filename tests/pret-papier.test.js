// D78 (09/12/2026) : papiers de prêt de la banque (lettre de pause, tableau d'amortissement après report ou modification)
// lus par l'appli (api/_pret_papier.js) ; textes = extraits mot pour mot des vrais papiers 2025 (tests/donnees/prets/).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lirePapierPret, suspendusDe, numeroPret, memePret } from '../api/_pret_papier.js';

const T = (n) => fs.readFileSync(new URL(`./donnees/prets/${n}`, import.meta.url), 'utf8');

test('D78 lettre de pause (Crédit Agricole) : 6 échéances à 0 de juillet à décembre 2025, reprise en janvier 2026', () => {
  const p = lirePapierPret(T('ca-pause-2512919.txt'));
  assert.equal(p.numero, '00002512919');
  assert.deepEqual(p.suspendus, ['2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12']);
  const jan = p.echeances.find((e) => e.mois === '2026-01');
  assert.equal(jan.centimes, 110244);
  assert.equal(jan.horsAssurance, true);
  assert.equal(p.echeances.filter((e) => e.mois.startsWith('2025')).every((e) => e.centimes === 0), true);
});

test('D78 tableau LCL après report : juin et juillet 2025 à 0 ; août 2025 400,82 dont 238,53 d’intérêts', () => {
  const p = lirePapierPret(T('lcl-report-lh.txt'));
  assert.equal(p.numero, '500051862HCX11GH');
  assert.deepEqual(p.suspendus, ['2025-06', '2025-07']);
  const aout = p.echeances.find((e) => e.mois === '2025-08');
  assert.deepEqual([aout.centimes, aout.interets, aout.assurance], [40082, 23853, 0]);
  assert.equal(p.echeances.length, 8);
});

test('D78 tableau LCL : mois avec l’assurance seule (88,33) = échéance attendue, pas une suspension', () => {
  const p = lirePapierPret(T('lcl-report-mtv.txt'));
  assert.equal(p.numero, '50005188AN7X11AH');
  assert.deepEqual(p.suspendus, []);
  const j = p.echeances.find((e) => e.mois === '2025-07');
  assert.deepEqual([j.centimes, j.interets, j.assurance], [8833, 0, 8833]);
  assert.equal(p.echeances.find((e) => e.mois === '2025-09').centimes, 135526);
});

test('D78 tableau BRED rectificatif : modifié le 09/01/2026, 1re échéance le 05/12/2026 = février à novembre 2026 sans échéance', () => {
  const p = lirePapierPret(T('bred-rectif-06146137.txt'));
  assert.equal(p.numero, '06146137');
  assert.equal(p.modifie, '2026-01');
  const d = p.echeances[0];
  assert.deepEqual([d.mois, d.centimes, d.interets, d.assurance], ['2026-12', 175822, 18867, 0]);
  // D82 : tableau daté du 05/11/2025 (avant la modification du 09/01/2026) : pause de décembre 2025 à novembre 2026 (12 mois)
  assert.deepEqual(p.suspendus, ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']);
});

test('D78 papier sans numéro de prêt ou sans échéance lisible : null (rien n’est deviné)', () => {
  assert.equal(lirePapierPret('Constat d’accord de restructuration de Prêt Garanti par l’État\n06691828 PGE 500 000 157 820.69'), null);
  assert.equal(lirePapierPret('N° Prêt : 123\nrien d’autre'), null);
  assert.equal(lirePapierPret(''), null);
});

test('D78 numéro : zéros de tête et espaces ignorés ; suspendusDe réunit les papiers du même prêt', () => {
  assert.equal(numeroPret(' 0000 2512919 '), '2512919');
  assert.equal(memePret('00002512919', '2512919'), true);
  assert.equal(memePret('06146137', '6146138'), false);
  const papiers = [{ fichier: 'a.pdf', ...lirePapierPret(T('ca-pause-2512919.txt')) }, { fichier: 'b.pdf', ...lirePapierPret(T('lcl-report-lh.txt')) }];
  assert.deepEqual(suspendusDe(papiers, '2512919').map((x) => x.mois), ['2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12']);
  assert.equal(suspendusDe(papiers, '2512919')[0].source, 'a.pdf');
  assert.deepEqual(suspendusDe(papiers, 'X'), []);
  assert.deepEqual(suspendusDe(null, '2512919'), []);
});
