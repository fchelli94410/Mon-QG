// Lot A26e (action 16, 23/12/2026) : tests écrits AVANT le code. Relevé inventé reproduisant la mise en page « pdftotext -layout »
// d'un relevé BRED à poste annexe (montants entiers en centimes, références et noms inventés).
// 1. Le lecteur lit le poste annexe ; une opération du poste principal appariée (même référence après « Virement », même date,
//    montant opposé, unique des deux côtés) reçoit en tête « [poste annexe : <livret>] | ».
// 2. La règle « interne-poste-annexe » (première de config/classement.json) la classe interne, marque « jambe : poste-annexe » ;
//    le juge des virements internes ne lui cherche pas d'autre jambe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireReleve, jugerReleve, VERSION_LECTEUR } from '../compta/preuves/releves.js';
import { classer, jugerClassement } from '../compta/preuves/classement.js';
import { createRequire } from 'node:module';

const CFG = createRequire(import.meta.url)('../config/classement.json');
const H = '  Date                                        Référence                                                     Débit                           Crédit                 Valeur';
const op = (/** @type {string} */ jj, /** @type {string} */ lib, /** @type {string} */ ref, /** @type {string} */ m, /** @type {boolean} */ credit) =>
  `  ${jj}      ${lib.padEnd(66)}${ref.padEnd(8)}${credit ? ' '.repeat(32) + m.padStart(17) + ' 30.05.31' : m.padStart(17) + ' '.repeat(37) + '30.05.31'}`;
const releve = (/** @type {string[]} */ principal, /** @type {string[]} */ annexe) => [
  'Relevé de comptes', '1er juillet 2031', 'Relevé d\'opérations du poste principal', H,
  '  12.05                                                                   Solde précédent                                        100,00',
  ...principal,
  '                                                                     Total des mouvements                              1,00                          1,00',
  '  01.07                                                                    Nouveau solde                                          100,00',
  ...(annexe.length ? ['Relevé d\'opérations poste annexe', H, '             Livret Test', '  31.12                                                                   Solde précédent                                        500,00', ...annexe,
    '                                                                      Total des mouvements                         1,00                          1,00', '  01.07                                                                    Nouveau solde        10,00',
    'Informations complémentaires', '  Livret Test n° 000', '  intérêts depuis le 01.01.2031', '140,86'] : [])
].join('\n');
const lib = (/** @type {any} */ r, /** @type {number} */ i) => r.ops[i].libelle;

test('version du lecteur montée', () => assert.equal(VERSION_LECTEUR, 'releves-3'));

test('crédit venu du livret et débit vers le livret : mention en tête ; virement d\'un tiers : inchangé', () => {
  const r = lireReleve(releve([op('12.06', 'Virement', '1111111', '10,00', true), '              motif un', op('12.06', 'Virement', '2222222', '7,50', false), '              motif deux',
    op('15.06', 'Virement SEPA reçu', '3333333', '10,00', true), '              tiers'], [op('12.06', 'Virement', '1111111', '10,00', false), '              motif un', op('12.06', 'Virement', '2222222', '7,50', true), '              motif deux']), 'BRED');
  assert.equal(r.ops.length, 3);
  assert.equal(lib(r, 0), '[poste annexe : Livret Test] | Virement 1111111 | motif un'); assert.equal(r.ops[0].montant, 1000);
  assert.equal(lib(r, 1), '[poste annexe : Livret Test] | Virement 2222222 | motif deux'); assert.equal(r.ops[1].montant, -750);
  assert.match(lib(r, 2), /^Virement SEPA reçu 3333333/);
});

test('pièges : montant différent, date différente, doublon d\'un côté ou de l\'autre, autre nombre du libellé : aucune mention', () => {
  const r = lireReleve(releve([op('12.06', 'Virement', '1111111', '10,00', true), op('13.06', 'Virement', '2222222', '10,00', true), op('14.06', 'Virement', '4444444', '10,00', true),
    op('14.06', 'Virement', '4444444', '10,00', true), op('16.06', 'Virement', '5555555', '10,00', true), op('17.06', 'Paiement', '6666666', '10,00', true), '              Virement 7777777'],
  [op('12.06', 'Virement', '1111111', '11,00', false), op('12.06', 'Virement', '2222222', '10,00', false), op('14.06', 'Virement', '4444444', '10,00', false),
    op('16.06', 'Virement', '5555555', '10,00', false), op('16.06', 'Virement', '5555555', '10,00', false), op('17.06', 'Virement', '7777777', '10,00', false)]), 'BRED');
  for (const o of r.ops) assert.doesNotMatch(o.libelle, /poste annexe/);
});

test('relevé sans poste annexe : lecture identique ; soldes et totaux du poste principal inchangés', () => {
  const p = [op('12.06', 'Virement', '1111111', '10,00', true)];
  const sans = lireReleve(releve(p, []), 'BRED'), avec = lireReleve(releve(p, [op('12.06', 'Virement', '1111111', '10,00', false)]), 'BRED');
  assert.equal(sans.ops[0].libelle, 'Virement 1111111');
  for (const k of ['ancien', 'nouveau', 'totD', 'totC']) assert.equal(avec[k], sans[k]);
  assert.deepEqual(jugerReleve(avec), jugerReleve(sans));
});

test('nom du livret illisible (aucune ligne de nom) : aucune mention', () => {
  const t = releve([op('12.06', 'Virement', '1111111', '10,00', true)], [op('12.06', 'Virement', '1111111', '10,00', false)]).replace('             Livret Test\n', '');
  assert.doesNotMatch(lireReleve(t, 'BRED').ops[0].libelle, /poste annexe/);
});

test('règle dédiée en premier : interne, jambe poste-annexe ; avec un pied de page aussi', () => {
  assert.equal(CFG.regles[0].id, 'interne-poste-annexe');
  for (const l of ['[poste annexe : Livret Test] | Virement 1111111 | motif', '[poste annexe : Livret Test] | Virement 1111111 | Page 2 / 3']) {
    const c = classer({ compte: 'X', montant: 1000, libelle: l }, CFG);
    assert.equal(c.regle, 'interne-poste-annexe'); assert.equal(c.categorie.type, 'interne'); assert.equal(c.categorie.jambe, 'poste-annexe');
  }
  assert.notEqual(classer({ compte: 'X', montant: 1000, libelle: 'Virement 1111111 | motif' }, CFG).regle, 'interne-poste-annexe');
});

test('juge des virements internes : une ligne « poste-annexe » n\'est jamais une jambe seule ni appariée', () => {
  const u = (/** @type {string} */ id, /** @type {number} */ m, /** @type {string} */ l, c = 'A') => ({ id, part: 1, compte: c, date: '2031-06-12', montant: m, libelle: l });
  const j = jugerClassement({ unites: [u('a', 1000, '[poste annexe : Livret Test] | Virement 1111111'), u('b', -1000, '[poste annexe : Livret Test] | Virement 2222222', 'B')], fec: null, cfg: CFG, an: 2031 });
  const it = j.parCompte.find((/** @type {any} */ x) => x.compte === 'interne');
  assert.equal(it ? it.banqueSeule.length : 0, 0); assert.equal(it ? it.lignes : 0, 0);
});

test('relecture : pied après « Solde précédent » jamais pris pour le livret ; 2e livret sans nom = aucune mention', () => {
  const a = op('12.06', 'Virement', '1111111', '10,00', false), p = op('12.06', 'Virement', '1111111', '10,00', true);
  const pied = releve([p], [a]).replace('Solde précédent                                        500,00', 'Solde précédent                                        500,00\n  Banque Test');
  assert.ok(pied.includes('Banque Test'));
  assert.equal(lireReleve(pied, 'BRED').ops[0].libelle, '[poste annexe : Livret Test] | Virement 1111111');
  const deux = releve([p, op('13.06', 'Virement', '2222222', '5,00', true)], [a]).replace('Informations complémentaires', `  31.12                                                                   Solde précédent        1,00\n${op('13.06', 'Virement', '2222222', '5,00', false)}\nInformations complémentaires`);
  const r = lireReleve(deux, 'BRED');
  assert.match(r.ops[0].libelle, /^\[poste annexe : Livret Test\]/); assert.doesNotMatch(r.ops[1].libelle, /poste annexe/);
});
