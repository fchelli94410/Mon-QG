// Lot A77vl1 (étape 77, 24/12/2026) : relevé SG qui n'imprime qu'un total (un seul côté a bougé, cas des livrets) : la colonne dit
// lequel, l'autre vaut 0, et le juge garde le dernier mot. Données inventées (dépôt public).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lireReleve, jugerReleve } from '../compta/preuves/releves.js';
import { faitsReleve } from '../compta/faits/releves.js';

const D = 100, C = 126;
const col = (/** @type {string} */ g, /** @type {string} */ m, /** @type {number} */ fin) => g.padEnd(fin - m.length) + m;
const tete = (/** @type {number} */ d = D, /** @type {number} */ c = C) => col(col('    Date           Valeur           Nature de l\'opération', 'Débit', d), 'Crédit', c);
const debit = col(' 04/07/2025     30/06/2025       VIR EMIS FICTIF', '700,00', D); // inventé
const credit = col(' 05/07/2025     05/07/2025       VIR RECU FICTIF', '30,00', C); // inventé
const T = '                TOTAUX DES MOUVEMENTS';
/** livret fictif : ancien solde de 1 000 euros @param {{ ops?: string[], total?: string[], nouveau?: string, entete?: string[] }} o */ // inventé
const livret = ({ ops = [debit], total = [col(T, '700,00', D)], nouveau = '300,00', entete = [tete()] } = {}) => [ // inventé
  'LIVRET FICTIF'.padEnd(80) + 'du 22/06/2025 au 22/07/2025', ...entete,
  col('                SOLDE PRÉCÉDENT AU 21/06/2025', '1.000,00', C), // inventé
  ...ops, ...total, col('                NOUVEAU SOLDE AU 22/07/2025', '+ ' + nouveau, C)
].join('\n');
const juge = (/** @type {string} */ t) => { const r = lireReleve(t, 'SG'); return { r, j: jugerReleve(r) }; };
const refuse = (/** @type {string} */ t, /** @type {string} */ raison) => { const { j } = juge(t); assert.equal(j.ok, false); assert.ok(j.ecarts.includes(raison), j.ecarts.join(' ; ')); };
const ILLISIBLE = 'totD illisible';

test('A77vl1-1 : un seul total sous Débit : débits lus, crédits 0, relevé accepté', () => {
  const { r, j } = juge(livret());
  assert.deepEqual([r.totD, r.totC, r.ancien, r.nouveau], [70000, 0, 100000, 30000]); assert.deepEqual(j.ecarts, []);
});

test('A77vl1-2 : un seul total sous Crédit : crédits lus, débits 0, relevé accepté', () => {
  const { r, j } = juge(livret({ ops: [credit], total: [col(T, '30,00', C)], nouveau: '1.030,00' })); // inventé
  assert.deepEqual([r.totD, r.totC], [0, 3000]); assert.deepEqual(j.ecarts, []);
});

test('A77vl1-3 : deux totaux : lecture d\'avant', () => {
  const { r, j } = juge(livret({ ops: [debit, credit], total: [col(col(T, '700,00', D), '30,00', C)], nouveau: '330,00' })); // inventé
  assert.deepEqual([r.totD, r.totC, r.ops.length], [70000, 3000, 2]); assert.deepEqual(j.ecarts, []);
});

test('A77vl1-4 : un seul total et une opération de l\'autre côté : refusé', () => {
  refuse(livret({ ops: [debit, credit] }), 'somme des crédits ≠ total imprimé');
});

test('A77vl1-5 : un seul total imprimé sous la mauvaise colonne : refusé', () => {
  refuse(livret({ total: [col(T, '700,00', C)] }), 'soldes imprimés incohérents'); // inventé
});

test('A77vl1-6 : un seul total sans en-tête de colonnes : rien n\'est choisi', () => {
  refuse(livret({ entete: [] }), ILLISIBLE);
});

test('A77vl1-7 : en-tête décalé en deuxième page : le dernier en-tête lu avant le total décide', () => {
  // le montant finit à la colonne Débit de la 2e page, qui est celle du Crédit de la 1re
  const { r, j } = juge(livret({ ops: [debit, '\f' + tete(C, C + 26)], total: [col(T, '700,00', C)] })); // inventé
  assert.deepEqual([r.totD, r.totC], [70000, 0]); assert.deepEqual(j.ecarts, []);
});

test('A77vl1-8 : ligne des totaux sans montant, ou absente (aucun mouvement) : refusé', () => {
  refuse(livret({ total: [T] }), ILLISIBLE);
  refuse(livret({ ops: [], total: [], nouveau: '1.000,00' }), ILLISIBLE); // inventé
});

test('A77vl1-9 : montant à la ligne suivante : lecture d\'avant gardée, le juge refuse', () => {
  const { r, j } = juge(livret({ total: [col(T, '700,00', D), '   30,00 frais fictifs'] })); // inventé
  assert.deepEqual([r.totD, r.totC], [70000, 3000]); assert.equal(j.ok, false);
});

test('A77vl1-10 : second montant mal lu, ou texte après le premier : rien n\'est choisi', () => {
  refuse(livret({ total: [col(T, '700,00', D) + '        3O,OO'] }), ILLISIBLE); // inventé
});

test('A77vl1-11 : montant loin des deux colonnes, ou à égale distance : rien n\'est choisi ; dernier écart admis : pris', () => {
  refuse(livret({ total: [col(T, '700,00', D - 17)] }), ILLISIBLE); // inventé
  refuse(livret({ total: [col(T, '700,00', (D + C) / 2)] }), ILLISIBLE); // inventé
  assert.equal(juge(livret({ total: [col(T, '700,00', D - 16)] })).j.ok, true); // inventé
});

test('A77vl1-12 : une phrase qui contient les mots Débit et Crédit n\'est pas l\'en-tête du total', () => {
  // cette phrase placerait la colonne Crédit sous le total ; elle coupe aussi la lecture des opérations qui la suivent, pas des précédentes
  const { r, j } = juge(livret({ ops: [debit, 'Débit : somme retirée'.padEnd(D - 6) + 'Crédit : somme versée'] }));
  assert.deepEqual([r.totD, r.totC], [70000, 0]); assert.deepEqual(j.ecarts, []);
});

test('A77vl1-13 : fins de ligne de Windows : même lecture', () => {
  const { r, j } = juge(livret().replace(/\n/g, '\r\n'));
  assert.deepEqual([r.totD, r.totC], [70000, 0]); assert.deepEqual(j.ecarts, []);
});

test('A77vl1-14 : faits : un seul total rangé, rien à prouver pour l\'autre, jamais un fait à 0', () => {
  const octetsSha = createHash('sha256').update('livret fictif').digest('hex');
  const f = faitsReleve({ texte: livret(), banque: 'SG', octetsSha, nom: 'fictif.pdf', id: 'x' });
  const totaux = f.faits.map(([, v]) => v).filter((v) => /^total_/.test(String(v.champs?.etiquette)));
  assert.deepEqual(totaux.map((v) => [v.champs.etiquette, v.montant, v.champs.seul]), [['total_debit', 70000, 1]]);
  assert.deepEqual(f.aProuver, []);
  const sans = faitsReleve({ texte: livret({ entete: [] }), banque: 'SG', octetsSha, nom: 'fictif.pdf', id: 'x' });
  assert.deepEqual(sans.aProuver.map((x) => x.cle).filter((c) => c.startsWith('total_')), ['total_debit', 'total_credit']);
});

test('A77vl1-15 : la même ligne sur un relevé d\'une autre banque ne change rien', () => {
  const r = lireReleve(livret(), 'LCL'); assert.equal(r.totD, undefined); assert.equal(r.totC, undefined);
});
