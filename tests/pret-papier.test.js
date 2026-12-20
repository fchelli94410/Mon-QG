// D78 (09/12/2026) : papiers de prêt de la banque (lettre de pause, tableau d'amortissement après report ou modification)
// lus par l'appli (api/_pret_papier.js) ; textes = extraits mot pour mot des vrais papiers 2025 (tests/donnees/prets/).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lirePapierPret, suspendusDe, numeroPret, memePret, interetsAnnee } from '../api/_pret_papier.js';
import { donnee, testDonnees } from './donnees-lues.js';
const testD = testDonnees('prets/');

const T = (n) => donnee(`prets/${n}`, 'utf8');

testD('D78 lettre de pause (Crédit Agricole) : 6 échéances à 0 de juillet à décembre 2025, reprise en janvier 2026', () => {
  const p = lirePapierPret(T('ca-pause-2512919.txt'));
  assert.equal(p.numero, '00002512919');
  assert.deepEqual(p.suspendus, ['2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12']);
  const jan = p.echeances.find((e) => e.mois === '2026-01');
  assert.equal(jan.centimes, 110244);
  assert.equal(jan.horsAssurance, true);
  assert.equal(p.echeances.filter((e) => e.mois.startsWith('2025')).every((e) => e.centimes === 0), true);
});

testD('D78 tableau LCL après report : juin et juillet 2025 à 0 ; août 2025 400,82 dont 238,53 d’intérêts', () => {
  const p = lirePapierPret(T('lcl-report-lh.txt'));
  assert.equal(p.numero, '500051862HCX11GH');
  assert.deepEqual(p.suspendus, ['2025-06', '2025-07']);
  const aout = p.echeances.find((e) => e.mois === '2025-08');
  assert.deepEqual([aout.centimes, aout.interets, aout.assurance], [40082, 23853, 0]);
  assert.equal(p.echeances.length, 8);
});

testD('D78 tableau LCL : mois avec l’assurance seule (88,33) = échéance attendue, pas une suspension', () => {
  const p = lirePapierPret(T('lcl-report-mtv.txt'));
  assert.equal(p.numero, '50005188AN7X11AH');
  assert.deepEqual(p.suspendus, []);
  const j = p.echeances.find((e) => e.mois === '2025-07');
  assert.deepEqual([j.centimes, j.interets, j.assurance], [8833, 0, 8833]);
  assert.equal(p.echeances.find((e) => e.mois === '2025-09').centimes, 135526);
});

testD('D78 tableau BRED rectificatif : modifié le 09/01/2026, 1re échéance le 05/12/2026 = février à novembre 2026 sans échéance', () => {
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

testD('D78 numéro : zéros de tête et espaces ignorés ; suspendusDe réunit les papiers du même prêt', () => {
  assert.equal(numeroPret(' 0000 2512919 '), '2512919');
  assert.equal(memePret('00002512919', '2512919'), true);
  assert.equal(memePret('06146137', '6146138'), false);
  const papiers = [{ fichier: 'a.pdf', ...lirePapierPret(T('ca-pause-2512919.txt')) }, { fichier: 'b.pdf', ...lirePapierPret(T('lcl-report-lh.txt')) }];
  assert.deepEqual(suspendusDe(papiers, '2512919').map((x) => x.mois), ['2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12']);
  assert.equal(suspendusDe(papiers, '2512919')[0].source, 'a.pdf');
  assert.deepEqual(suspendusDe(papiers, 'X'), []);
  assert.deepEqual(suspendusDe(null, '2512919'), []);
});

// D84 : intérêts de l'année = colonne « intérêts » du tableau de la banque à jour (le papier le plus récent gagne, report compris)
testD('D84 : intérêts 2025 du prêt de Montévrain : tableau de 2022 de janvier à juin, tableau après report de juillet à décembre', () => {
  const a = lirePapierPret(T('lcl-initial-mtv-2022.txt')), b = lirePapierPret(T('lcl-report-mtv.txt'));
  assert.ok(a && b);
  const papiers = [
    { fichier: 'x/2022-07-07 - Tableau amortissement prêt LCL (studio + F2) - Montévrain.pdf', ...a },
    { fichier: 'x/2025-06-12 - Tableau amortissement prêt LCL (studio + F2) - report échéance - Montévrain.pdf', ...b }];
  const r = interetsAnnee(papiers, '50005188AN7X11AH', 2025);
  // 363,85 + 362,72 + 361,59 + 360,46 + 359,32 + 358,19 (2022) + 0 + 0 + 1 071,15 + 356,81 + 355,67 + 354,53 (report)
  assert.equal(r.centimes, 430429); assert.equal(r.complet, true); assert.equal(r.sources.length, 2);
  // part du studio (clé prix d'achat 27,94 %) : 1 202,62 €
  assert.equal(Math.round(r.centimes * 27.94 / 100), 120262);
  // sans le tableau de 2022 : janvier à juin manquants, jamais un 0 supposé
  const s = interetsAnnee([papiers[1]], '50005188AN7X11AH', 2025);
  assert.equal(s.complet, false); assert.deepEqual(s.manquants, ['2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06']);
  // autre numéro de prêt : rien
  assert.equal(interetsAnnee(papiers, '999', 2025).centimes, 0);
});

test('D84 (relecture) : la pause du papier le plus récent passe avant l’échéance d’un tableau plus ancien ; date lue dans le papier', () => {
  const ancien = { fichier: 'x/2020-04-05 - Tableau amortissement prêt.pdf', numero: '42', modifie: null, suspendus: [], echeances: [{ mois: '2025-11', interets: 9900 }, { mois: '2025-12', interets: 9900 }] };
  const rectif = { fichier: 'x/Tableau rectificatif prêt.pdf', numero: '42', modifie: '2026-01', suspendus: ['2025-12'], echeances: [{ mois: '2026-12', interets: 18867 }] };
  const r = interetsAnnee([ancien, rectif], '42', 2025, { debut: '2025-11' });
  assert.equal(r.centimes, 9900, 'novembre de l’ancien tableau, décembre suspendu par le rectificatif (sans date dans le nom : date de modification lue)');
  assert.equal(r.complet, true);
  // année ouverte : les mois après le dernier mois connu ne sont pas comptés
  assert.equal(interetsAnnee([ancien], '42', 2025, { debut: '2025-11', jusqua: '2025-11' }).centimes, 9900);
});
