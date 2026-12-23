// Lot A24a1 (action 24) : intérêts des prêts courus au 31/12 (1648), cas de docs/lancements/LOT-A24a1.json. Montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { interetsCourus, interetsCourusSur } from '../compta/preuves/interets-courus.js';
import { regularisationLmnp } from '../compta/preuves/regularisation.js';
import { dettesPlusUnAn } from '../compta/preuves/prets-plus-un-an.js';
import { empruntsFEC } from '../api/_lmnp_exploitant.js';

const req = createRequire(import.meta.url);
const n = (/** @type {number} */ c) => (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, ' ');
const jj = (/** @type {string} */ d) => d.split('-').reverse().join('/');
/** ligne LCL @param {string} d */
const L = (d, k = 0, i = 0, crd = 0, dif = 0) => `ECH ${jj(d)}   ${[k, i, 0, 0, k + i, crd, dif, crd + dif].map(n).join('     ')}`;
/** tableau LCL au jour donné, intérêts de janvier = 3100 @param {string} j */
const mensuel = (j) => [L(`2025-11-${j}`, 10000, 3300, 990000), L(`2025-12-${j}`, 10000, 3200, 980000), L(`2026-01-${j}`, 10000, 3100, 970000), L(`2026-02-${j}`, 10000, 3000, 960000)].join('\n');
const FEC = [{ cle: 'z1', journal: 'BQ', date: '2025-06-01', compte: '512000', libelle: 'X', debit: 1, credit: 0 }, { cle: 'z2', journal: 'BQ', date: '2025-06-01', compte: '706000', libelle: 'X', debit: 0, credit: 1 }]; // inventé
const calcul = (/** @type {string} */ texte, /** @type {any} */ t = {}, /** @type {any} */ e = {}) => interetsCourus({ an: 2025, fec: FEC, journauxOuverture: ['AN'], prets: [{ id: 'a', bien: 'bxvilla' }],
  tableaux: [{ pret: 'a', lecteur: 'lcl', fichier: 'f', ...t }], lus: { a: { texte, fichier: 'f', sha256: 's' } }, quotesParts: {}, ...e });
const un = (/** @type {any} */ r) => [r.prets[0].montant, r.prets[0].statut];

test('A24a1 : prêt mensuel : intérêts de janvier × jours courus / jours, « à prouver » (échéances le 5 et le 13)', () => {
  const r = calcul(mensuel('05'));
  assert.deepEqual(un(r), [2600, 'a-prouver']); // 3100 × 26 / 31
  assert.deepEqual([r.prets[0].jours, r.prets[0].sur, r.compte, r.total_lu, r.complet, r.statut], [26, 31, '1648', 2600, true, 'a-prouver']);
  assert.match(r.prets[0].cause, /prélèvement/);
  assert.deepEqual(un(calcul(mensuel('13'))), [1800, 'a-prouver']); // 3100 × 18 / 31
});

test('A24a1 : FEC sans intérêts courus = écart avec sa cause ; ancien et nouveau numéro reconnus ; FEC absent dit', () => {
  const r = calcul(mensuel('05'));
  assert.deepEqual([r.fec, r.ecart], [0, 2600]); assert.match(String(r.cause_ecart), /aucun intérêt couru au FEC/);
  for (const compte of ['168800', '168840', '164800']) {
    const x = calcul(mensuel('05'), {}, { fec: [...FEC, { cle: 'i', journal: 'OD', date: '2025-12-31', compte, libelle: 'ICNE', debit: 0, credit: 2600 }] }); // inventé
    assert.deepEqual([x.fec, x.ecart, x.statut], [2600, 0, 'a-prouver'], compte);
  }
  assert.deepEqual([calcul(mensuel('05'), {}, { fec: null }).fec, calcul(mensuel('05'), {}, { fec: null }).ecart], [null, null]);
});

test('A24a1 : pause CA : janvier rembourse des différés : seuls les intérêts du mois comptent, frais possibles dits', () => {
  const ca = ['REALISATION 05/10/2025  1,0000  100 000,00  100 000,00', 'ECHEANCE DIFFEREE  05/11/2025  1,0000  31,00  100 031,00', 'ECHEANCE DIFFEREE  05/12/2025  1,0000  31,00  100 062,00', // inventé
    'ECHEANCE  05/01/2026  1,0000  93,00  93,00  100 000,00', 'ECHEANCE  05/02/2026  1,0000  131,00  100,00  31,00  99 900,00'].join('\n'); // inventé
  const r = calcul(ca, { lecteur: 'ca' });
  assert.equal(r.prets[0].interets, 3100, JSON.stringify(r.prets[0])); assert.deepEqual(un(r), [2600, 'a-prouver']);
  assert.match(r.prets[0].cause, /frais/);
});

test('A24a1 : échéances suspendues à 0 % : 0, rien à courir ; échéance du 31/12 : rien à courir ; prêt soldé : rien à courir', () => {
  const zero = [L('2025-12-07', 0, 0, 990000), L('2026-01-07', 0, 0, 990000), L('2026-02-07', 0, 0, 990000)].join('\n');
  const r = calcul(zero); assert.deepEqual(un(r), [0, 'rien-a-courir']); assert.equal(r.complet, true);
  const le31 = [L('2025-11-30', 10000, 3300, 990000), L('2025-12-31', 10000, 3200, 980000), L('2026-01-31', 10000, 3100, 970000)].join('\n');
  assert.deepEqual(un(calcul(le31)), [0, 'rien-a-courir']);
  const solde = [L('2025-10-05', 10000, 3300, 10000), L('2025-11-05', 10000, 3200, 0)].join('\n');
  assert.deepEqual(un(calcul(solde)), [0, 'rien-a-courir']);
});

test('A24a1 : tableau en vigueur au 31/12 seul lu ; attestation sans période jamais lue comme un tableau', () => {
  const ts = [{ pret: 'att', pretDe: 'a', lecteur: 'attestation-interets', fichier: 'g' }, { pret: 'a1', pretDe: 'a', lecteur: 'lcl', fichier: 'f1', periode: { au: '2025-11-07' } }, { pret: 'a2', pretDe: 'a', lecteur: 'lcl', fichier: 'f2', periode: { du: '2025-11-08' } }];
  const lus = { att: { texte: 'x', fichier: 'g' }, a1: { texte: mensuel('13'), fichier: 'f1' }, a2: { texte: mensuel('05'), fichier: 'f2' } };
  const r = calcul('', {}, { tableaux: ts, lus });
  assert.deepEqual([...un(r), r.prets[0].tableau], [2600, 'a-prouver', 'a2']);
  const seule = calcul('', {}, { tableaux: [ts[0]], lus });
  assert.deepEqual([...un(seule), seule.complet, seule.manquants], [null, 'a-prouver', false, ['a']]);
});

test('A24a1 : part du bien : fraction exacte et un seul arrondi ; part non prouvée ou tableau remplacé = aucun montant, total provisoire', () => {
  const q = { q: { num: 1, den: 3 } };
  assert.deepEqual(un(calcul(mensuel('05'), { quotePart: 'q' }, { quotesParts: q })), [867, 'a-prouver']); // 2600 / 3 = 866,67 // inventé
  const r = calcul(mensuel('05'), { quotePart: 'q', courus_refus: 'tableau remplacé' }, { quotesParts: { q: { taux: null, raison: 'sans pièce' } } });
  assert.deepEqual([...un(r), r.total_lu, r.complet], [null, 'a-prouver', null, false]);
  assert.match(r.prets[0].cause, /quote-part.*tableau remplacé/);
  assert.equal(un(calcul(mensuel('05'), { courus_refus: 'tableau remplacé' }))[0], null);
  assert.equal(un(calcul(mensuel('05'), { quotePart: 'q' }, { quotesParts: { q: { taux: 0.5 } } }))[0], null);
  assert.equal(un(calcul(mensuel('05'), { quotePart: 'q' }, { quotesParts: {} }))[0], null, 'part absente des réglages');
});

test('A24a1 bis : un seul arrondi, après la part : 1000 × 26 / 31 × 1/2 = 419, pas 839 / 2 = 420', () => {
  const t = [L('2025-12-05', 10000, 1000, 980000), L('2026-01-05', 10000, 1000, 970000), L('2026-02-05', 10000, 1000, 960000)].join('\n');
  assert.deepEqual(un(calcul(t)), [839, 'a-prouver']);
  assert.deepEqual(un(calcul(t, { quotePart: 'q' }, { quotesParts: { q: { num: 1, den: 2 } } })), [419, 'a-prouver']);
});

test('A24a1 : deux prêts dont un sans montant : l\'autre reste calculé, le total est dit incomplet', () => {
  const r = calcul(mensuel('05'), {}, { prets: [{ id: 'a', bien: 'bxvilla' }, { id: 'b', bien: 'bxstudio' }] });
  assert.deepEqual([r.total_lu, r.complet, r.manquants, r.prets[1].montant], [2600, false, ['b'], null]);
});

test('A24a1 : différés LCL encore dus au 31/12 : dette à ajouter dite ; même avec une échéance à 0', () => {
  const t = [L('2025-12-05', 0, 0, 990000, 2000), L('2026-01-05', 10000, 3100, 980000, 2000), L('2026-02-05', 10000, 3000, 970000, 2000)].join('\n');
  const r = calcul(t); assert.deepEqual([...un(r), r.prets[0].differes_dus_pret_entier], [2600, 'a-prouver', 2000]); assert.match(r.prets[0].cause, /différés encore dus/);
  const z = [L('2025-12-05', 0, 0, 990000, 2000), L('2026-01-05', 0, 0, 990000, 2000), L('2026-02-05', 10000, 0, 980000, 2000)].join('\n');
  assert.deepEqual(un(calcul(z)), [0, 'a-prouver']);
});

test('A24a1 : tableau tronqué, rythme rompu, illisible, non lu : aucun montant, jamais 0', () => {
  const l = mensuel('05').split('\n');
  assert.deepEqual(un(calcul(l.slice(0, 2).join('\n'))), [null, 'a-prouver']);
  assert.deepEqual(un(calcul([l[1], L('2026-02-05', 10000, 3100, 970000)].join('\n'))), [null, 'a-prouver']);
  assert.deepEqual(un(calcul('rien')), [null, 'illisible']);
  assert.deepEqual(un(calcul('', {}, { lus: {} })), [null, 'illisible']);
  assert.deepEqual(un(calcul(l.slice(2).join('\n'))), [null, 'a-prouver']); // première échéance après le 31/12, sans date de départ
});

test('A24a1 : nouveau prêt : première échéance après le 31/12, départ lu en tête du tableau ; capitalisation sur l\'échéance', () => {
  const t = ['DATE DE DEPART DU PRET : 05.12.2025', 'MONTANT TOTAL DEBLOQUE : EUR 9 900,00', '001 05/01/2026   100,00   31,00   0,00   0,00   131,00   9 800,00', '002 05/02/2026   100,00   30,00   0,00   0,00   130,00   9 700,00'].join('\n'); // inventé
  assert.deepEqual(un(calcul(t, { lecteur: 'lcl-num', periode: { du: '2025-12-06' } })), [2600, 'a-prouver']);
  const cap = ['MONTANT DES INTERETS CAPITALISES AU COURS DE LA FRANCHISE : EUR 62,00', L('2025-11-05', 0, 0, 990000, 0), L('2025-12-05', 0, 0, 990000, 3100), L('2026-01-05', 0, 0, 996200, 0), L('2026-02-05', 10000, 3100, 986200, 0)].join('\n'); // inventé
  const r = calcul(cap); assert.equal(r.prets[0].interets, 3100, JSON.stringify(r.prets[0]));
});

test('A24a1 : écriture au 1648 (168840 avant 2025), panne isolée, config réelle sans montant pour le tableau remplacé', () => {
  const o = calcul(mensuel('05')).od; assert.equal(o.length, 1);
  assert.deepEqual(o[0].lignes.map((/** @type {any} */ x) => [x.compte, x.debit, x.credit, x.statut]), [['164800', 0, 2600, 'a-prouver'], ['661100', 2600, 0, 'a-prouver']]);
  const avant = regularisationLmnp({ an: 2024, fec: null, journauxOuverture: ['AN'], sejours: null, echeances: [{ cle: 'e', pret: 'a', ref: 'a', bien: 'bxvilla', du: '2024-12-05', au: '2025-01-05', interets: 3100 }], prets: ['a'], echeancesCompletes: true, biens: [{ id: 'bxvilla' }], quotePart: [] });
  assert.equal(avant.od[0].lignes[0].compte, '168840');
  const p = interetsCourusSur({ an: 2025, get prets() { throw new Error('panne'); } }); assert.equal(p.erreur, 'panne');
  const vrai = req('../config/liasses-deposees.json').lmnp['2025'].prets.find((/** @type {any} */ x) => x.pret === 'saint-maurice-bred-2022');
  assert.equal(typeof vrai.courus_refus, 'string');
});

test('A24a1 : 1648 jamais compté comme capital (case 195, anciens écrans)', () => {
  const d = dettesPlusUnAn({ an: 2025, prets: [], tableaux: [], lus: {}, soldes: { 164800: 2600, 168800: 2600, 164900: 5 }, quotesParts: {} });
  assert.deepEqual(d.autres, ['164900']);
  assert.equal(empruntsFEC({ comptes: { 164100: { credit: 1000, debit: 0 }, 164800: { credit: 26, debit: 0 } } }), 1000);
});

test('A24a1 relecture : rien de lu = total et écart vides, jamais un faux « égal » ; total partiel = écart provisoire dit', () => {
  const r = calcul('', {}, { lus: {} }); assert.deepEqual([r.total_lu, r.ecart, r.complet], [null, null, false]); assert.match(String(r.cause_ecart), /incomplet/);
  const v = calcul('', {}, { prets: [], tableaux: [] }); assert.deepEqual([v.total_lu, v.ecart, v.complet], [null, null, false]);
  const p = calcul(mensuel('05'), {}, { prets: [{ id: 'a', bien: 'bxvilla' }, { id: 'b', bien: 'bxstudio' }], fec: [...FEC, { cle: 'i', journal: 'OD', date: '2025-12-31', compte: '164800', libelle: 'ICNE', debit: 0, credit: 2600 }] }); // inventé
  assert.equal(p.ecart, 0); assert.match(String(p.cause_ecart), /incomplet.*b/);
  const f = calcul(mensuel('05'), {}, { fec: [...FEC, { cle: 'k', journal: 'OD', date: '2025-12-31', compte: '164800', libelle: 'ICNE', debit: 'x', credit: 0 }] });
  assert.equal(f.ecart, null); assert.match(String(f.cause_ecart), /FEC/);
});

test('A24a1 relecture : franchise dont les intérêts sont capitalisés à la fin (en-tête imprimé), échéance à 0 : aucun montant', () => {
  const t = ['MONTANT DES INTERETS CAPITALISES AU COURS DE LA FRANCHISE : EUR 62,00', L('2025-12-05', 0, 0, 990000), L('2026-01-05', 0, 0, 990000), L('2026-02-05', 0, 0, 990000)].join('\n'); // inventé
  assert.deepEqual(un(calcul(t)), [null, 'a-prouver']);
});

test('A24a1 relecture : déblocage entre les deux échéances = aucun montant ; différés LCL encore dus = total incomplet', () => {
  const ca = ['REALISATION 05/10/2025  1,0000  100 000,00  100 000,00', 'ECHEANCE  05/11/2025  1,0000  131,00  100,00  31,00  99 900,00', 'ECHEANCE  05/12/2025  1,0000  131,00  100,00  31,00  99 800,00', // inventé
    'REALISATION 20/12/2025  1,0000  1 000,00  100 800,00', 'ECHEANCE  05/01/2026  1,0000  131,00  100,00  31,00  100 700,00'].join('\n'); // inventé
  const r = calcul(ca, { lecteur: 'ca' }); assert.deepEqual(un(r), [null, 'a-prouver']); assert.match(r.prets[0].cause, /déblocage/);
  const d = calcul([L('2025-12-05', 0, 0, 990000, 2000), L('2026-01-05', 10000, 3100, 980000, 2000), L('2026-02-05', 10000, 3000, 970000, 2000)].join('\n'));
  assert.equal(d.complet, false);
});
