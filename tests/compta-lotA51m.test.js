// Lot A51m (23/12/2026, choix « a-nouveaux-bilan-cloture », PCG art. 112-2 et 1211-12) : l'écriture d'à-nouveaux au 1er janvier
// reprend le bilan de clôture de N-1 AVANT répartition (résultat en 120 / 129) ; l'affectation du résultat est une écriture
// distincte du 1er janvier (journal OD, pièce AFF<N-1>) = soldes après affectation moins soldes avant. Soldes finaux inchangés.
// Données INVENTÉES (dépôt public), exercice 2031 rouvert au 01/01/2032 : aucun montant, nom ni compte réel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { aNouveaux, affecter, tenirAnnee } from '../api/_ecritures.js';
import { ecrituresLMNP, rapprocher } from '../api/_lmnp_pieces.js';

const AN = 2032;
/** soldes en centimes (débit +) d'une liste d'écritures @param {any[]} E */
const soldes = (E) => {
  const m = new Map();
  for (const e of E) for (const l of e.lignes) m.set(l.compte, (m.get(l.compte) || 0) + l.debit - l.credit);
  return Object.fromEntries([...m].filter(([, v]) => v !== 0).sort());
};
/** soldes de l'ancien aNouveaux (= soldes après affectation, rendus par affecter) @param {any[]} b @param {any} d */
const anciens = (b, d) => Object.fromEntries(affecter(b, d).soldes.map((x) => [x.num, Math.round(x.solde * 100)]).sort());
const sommes = (/** @type {any} */ e) => [e.lignes.reduce((s, l) => s + l.debit, 0), e.lignes.reduce((s, l) => s + l.credit, 0)];

// LMNP en perte : 1 000 € de perte 2031 (charges 1 500, recettes 500)
const LMNP_PERTE = [
  { num: '213000', lib: 'CONSTRUCTIONS', solde: 10000 }, // inventé
  { num: '281300', lib: 'AMORT. CONSTRUCTIONS', solde: -2000 }, // inventé
  { num: '108000', lib: "COMPTE DE L'EXPLOITANT", solde: -9000 }, // inventé
  { num: '613000', lib: 'LOCATIONS', solde: 1500 }, // inventé
  { num: '706100', lib: 'LOYERS', solde: -500 } // inventé
];
// LMNP en bénéfice : 1 000 € de bénéfice 2031
const LMNP_BENEF = [
  { num: '213000', lib: 'CONSTRUCTIONS', solde: 10000 }, // inventé
  { num: '281300', lib: 'AMORT. CONSTRUCTIONS', solde: -2000 }, // inventé
  { num: '108000', lib: "COMPTE DE L'EXPLOITANT", solde: -7000 }, // inventé
  { num: '613000', lib: 'LOCATIONS', solde: 500 }, // inventé
  { num: '706100', lib: 'LOYERS', solde: -1500 } // inventé
];
// Société : report à nouveau débiteur de 300 €, bénéfice de 500 € (capital 1 000 €)
const SOC_RAN = [
  { num: '101300', lib: 'Capital', solde: -1000 }, // inventé
  { num: '119000', lib: 'Report à nouveau débiteur', solde: 300 }, // inventé
  { num: '512000', lib: 'Banque', solde: 1200 }, // inventé
  { num: '706000', lib: 'Prestations', solde: -500 } // inventé
];

test('A51m cas 1 : LMNP en perte : à-nouveau avec le 129, puis affectation D108 / C129 au 01/01, soldes finaux = ancien aNouveaux', () => {
  const d = { reste: '108000' };
  const r = aNouveaux(LMNP_PERTE, { an: AN, decision: d });
  assert.deepEqual(r.erreurs, []);
  assert.equal(r.ecriture.journal, 'AN'); assert.equal(r.ecriture.date, '2032-01-01');
  assert.deepEqual(soldes([r.ecriture]), { 108000: -900000, 129000: 100000, 213000: 1000000, 281300: -200000 }); // inventé
  assert.doesNotMatch(r.ecriture.lib, /affecté/);
  const a = r.affectationEcriture;
  assert.ok(a, 'écriture d’affectation rendue');
  assert.equal(a.journal, 'OD'); assert.equal(a.date, '2032-01-01'); assert.equal(a.piece, 'AFF2031');
  assert.deepEqual(a.lignes.map((l) => [l.compte, l.debit, l.credit]).sort(), [['108000', 100000, 0], ['129000', 0, 100000]]); // inventé
  assert.deepEqual(soldes([r.ecriture, a]), anciens(LMNP_PERTE, d), 'soldes finaux identiques à l’ancien aNouveaux');
  // retour existant gardé (chelsy-c1 lit affectation.soldes)
  assert.equal(r.affectation.resultat, -1000); // inventé
  assert.ok(Array.isArray(r.affectation.soldes) && Array.isArray(r.points));
});

test('A51m cas 2 : LMNP en bénéfice : à-nouveau avec le 120 au crédit, puis D120 / C108', () => {
  const d = { reste: '108000' };
  const r = aNouveaux(LMNP_BENEF, { an: AN, decision: d });
  assert.deepEqual(r.erreurs, []);
  assert.deepEqual(soldes([r.ecriture]), { 108000: -700000, 120000: -100000, 213000: 1000000, 281300: -200000 }); // inventé
  assert.deepEqual(r.affectationEcriture.lignes.map((l) => [l.compte, l.debit, l.credit]).sort(), [['108000', 0, 100000], ['120000', 100000, 0]]); // inventé
  assert.deepEqual(soldes([r.ecriture, r.affectationEcriture]), anciens(LMNP_BENEF, d));
});

test('A51m cas 3 (piège) : à-nouveaux du cabinet déjà affectés (pas de compte 12, pas de 6/7) : aucune écriture d’affectation, à-nouveau inchangé', () => {
  const b = [{ num: '213000', solde: 10000 }, { num: '281300', solde: -2000 }, { num: '108000', solde: -8000 }]; // inventé
  const r = aNouveaux(b, { an: AN, decision: { reste: '108000' } });
  assert.deepEqual(r.erreurs, []);
  assert.equal(r.affectationEcriture, null);
  assert.deepEqual(soldes([r.ecriture]), { 108000: -800000, 213000: 1000000, 281300: -200000 }); // inventé
  // un compte 12 déjà présent est gardé tel quel ; à zéro, il n'est pas repris
  const avec12 = aNouveaux([...b.slice(0, 2), { num: '108000', solde: -7500 }, { num: '120000', solde: -500 }, { num: '129000', solde: 0 }], { an: AN, decision: { reste: '108000' } }); // inventé
  assert.deepEqual(soldes([avec12.ecriture]), { 108000: -750000, 120000: -50000, 213000: 1000000, 281300: -200000 }); // inventé
  assert.equal(avec12.ecriture.lignes.some((l) => l.compte === '129000'), false);
  assert.deepEqual(avec12.affectationEcriture.lignes.map((l) => [l.compte, l.debit, l.credit]).sort(), [['108000', 0, 50000], ['120000', 50000, 0]]); // inventé
});

test('A51m cas 4 (piège) : dividendes décidés au-delà du bénéfice : erreur remontée, 12 gardé dans l’à-nouveau équilibré, aucune affectation', () => {
  const b = [{ num: '101300', solde: -1000 }, { num: '512000', solde: 1100 }, { num: '706000', solde: -100 }]; // inventé
  const r = aNouveaux(b, { an: AN, decision: { dividendes: 200, reste: '106800' } }); // inventé
  assert.match(r.erreurs.join(' '), /dépassent le bénéfice/);
  assert.equal(r.affectationEcriture, null);
  assert.deepEqual(soldes([r.ecriture]), { 101300: -100000, 120000: -10000, 512000: 110000 }); // inventé
  const [d, k] = sommes(r.ecriture); assert.equal(d, k);
});

test('A51m cas 5 (piège) : report à nouveau débiteur apuré : l’apurement n’est que dans l’écriture d’affectation', () => {
  const d = { reste: '106800', reserveLegale: 10 }; // inventé
  const r = aNouveaux(SOC_RAN, { an: AN, decision: d });
  assert.deepEqual(r.erreurs, []);
  assert.deepEqual(soldes([r.ecriture]), { 101300: -100000, 119000: 30000, 120000: -50000, 512000: 120000 }); // inventé
  assert.equal(r.ecriture.lignes.some((l) => /^106/.test(l.compte)), false);
  assert.deepEqual(r.affectationEcriture.lignes.map((l) => [l.compte, l.debit, l.credit]).sort(),
    [['106100', 0, 1000], ['106800', 0, 19000], ['119000', 0, 30000], ['120000', 50000, 0]]); // inventé
  assert.deepEqual(soldes([r.ecriture, r.affectationEcriture]), anciens(SOC_RAN, d));
});

test('A51m panne « réponse illisible » : solde illisible ou balance déséquilibrée : erreur, aucune écriture d’affectation', () => {
  const illisible = aNouveaux([{ num: '512000', solde: 'abc' }, { num: '101300', solde: -100 }, { num: '706000', solde: -50 }], { an: AN, decision: { reste: '106800' } }); // inventé
  assert.match(illisible.erreurs.join(' '), /512000 : solde illisible/);
  assert.equal(illisible.affectationEcriture, null);
  const desequilibre = aNouveaux([{ num: '512000', solde: 100 }, { num: '101300', solde: -90 }, { num: '706000', solde: -20 }], { an: AN, decision: { reste: '106800' } }); // inventé
  assert.match(desequilibre.erreurs.join(' '), /déséquilibrés/);
  assert.equal(desequilibre.affectationEcriture, null);
  const douze = aNouveaux([{ num: '512000', solde: 100 }, { num: '101300', solde: -100 }, { num: '120000', solde: 'x' }], { an: AN }); // inventé
  assert.match(douze.erreurs.join(' '), /120000 : solde illisible/);
  assert.equal(douze.affectationEcriture, null);
});

test('A51m panne « donnée absente » : compte de destination du bénéfice absent = erreur dite, pas de 106800 par défaut ; FEC N-1 absent = point « non passés »', () => {
  const b = [{ num: '101300', solde: -1000 }, { num: '512000', solde: 1500 }, { num: '706000', solde: -500 }]; // inventé
  const r = aNouveaux(b, { an: AN, decision: {} });
  assert.match(r.erreurs.join(' '), /compte de destination/);
  assert.equal(r.affectationEcriture, null);
  assert.deepEqual(soldes([r.ecriture]), { 101300: -100000, 120000: -50000, 512000: 150000 }, 'à-nouveau passé quand même, avant répartition'); // inventé
  // perte sans « reste » : report à nouveau débiteur (PCG), écriture passée
  const p = aNouveaux([{ num: '101300', solde: -1000 }, { num: '512000', solde: 500 }, { num: '613000', solde: 500 }], { an: AN }); // inventé
  assert.deepEqual(p.erreurs, []);
  assert.deepEqual(p.affectationEcriture.lignes.map((l) => [l.compte, l.debit, l.credit]).sort(), [['119000', 50000, 0], ['129000', 0, 50000]]); // inventé
  // panne « service saturé » : sans objet (calcul en mémoire, aucun appel)
  const sans = ecrituresLMNP({ ch: { biens: [] }, an: AN, plan: PLAN_MIN });
  assert.match(sans.points.join(' '), /À-nouveaux non passés : FEC 2031/);
  assert.equal(sans.ecritures.length, 0);
});

const PLAN_MIN = { exploitant: { compte: '108000', lib: "COMPTE DE L'EXPLOITANT" }, journaux: { AN: 'A NOUVEAUX', OD: 'OPERATIONS DIVERSES' } };
/** FEC N-1 relu (forme parseFEC) depuis une balance en euros @param {any[]} b */
const fecDe = (b) => ({ comptes: Object.fromEntries(b.map((x) => [x.num, { lib: x.lib, debit: x.solde > 0 ? x.solde * 100 : 0, credit: x.solde < 0 ? -x.solde * 100 : 0 }])) });

test('A51m LMNP branché : ecrituresLMNP passe l’à-nouveau (129) puis l’affectation OD AFF2031 numérotée OD1 ; 108 final = ancien', () => {
  const e = ecrituresLMNP({ ch: { biens: [] }, an: AN, plan: PLAN_MIN, ouverture: fecDe(LMNP_PERTE) });
  assert.deepEqual(e.erreurs, []);
  const an = e.ecritures.find((x) => x.journal === 'AN'), aff = e.ecritures.find((x) => x.piece === 'AFF2031');
  assert.ok(an && aff);
  assert.equal(an.lignes.find((l) => l.compte === '129000').debit, 100000); // inventé
  assert.equal(aff.journal, 'OD'); assert.equal(aff.journalLib, 'OPERATIONS DIVERSES'); assert.equal(aff.num, 'OD1'); assert.equal(aff.date, '2032-01-01');
  assert.deepEqual(soldes(e.ecritures), anciens(LMNP_PERTE, { reste: '108000' }));
  assert.ok(e.controles.every((c) => c.ok));
  // cabinet : AN déjà affecté (journal AN du FEC de l'année) : pas d'affectation
  const ouvAN = { comptes: { 213000: { lib: 'C', ouverture: { debit: 1000000, credit: 0 } }, 108000: { lib: 'E', ouverture: { debit: 0, credit: 1000000 } } } }; // inventé
  const e2 = ecrituresLMNP({ ch: { biens: [] }, an: AN, plan: PLAN_MIN, ouvertureAN: ouvAN });
  assert.equal(e2.ecritures.some((x) => /^AFF/.test(x.piece)), false);
  assert.equal(e2.ecritures.length, 1);
});

test('A51m sociétés branchées : tenirAnnee passe AN + AFF (OD1, avant les OD de l’année), FEC sans trou, soldes finaux = ancien', () => {
  const d = { reste: '106800', reserveLegale: 10 }; // inventé
  const ops = [{ date: '2032-01-01', libelle: 'Frais', montant: 10, debit: '627500', credit: '512000' }, { date: '2032-03-01', libelle: 'Frais', montant: 20, debit: '627500', credit: '512000' }]; // inventé
  const t = tenirAnnee({ an: AN, balancePrecedente: SOC_RAN, decision: d, operations: ops });
  assert.deepEqual(t.erreurs, []);
  const fins = Object.fromEntries(Object.entries(t.fec.comptes).filter(([n]) => /^[1-5]/.test(n) && n !== '512000').map(([n, c]) => [n, c.debit - c.credit]).filter(([, v]) => v !== 0).sort());
  const ref = anciens(SOC_RAN, d); delete ref['512000'];
  assert.deepEqual(fins, ref);
  assert.match(t.texte, /\tOD1\t2032010[1]\t[^\n]*AFF2031/);
  assert.match(t.texte, /\tOD2\t20320101\t/);
  assert.equal(t.affectation.resultat, 500); // inventé
});

test('A51m rapprocher : l’affectation sans pendant au cabinet est écartée comme l’à-nouveau ; avec pendant, appariée', () => {
  const E = [
    { journal: 'AN', piece: 'AN2032', lib: 'AN', lignes: [{ compte: '108000', debit: 0, credit: 900000 }] }, // inventé
    { journal: 'OD', piece: 'AFF2031', lib: 'Affectation', lignes: [{ compte: '108000', debit: 100000, credit: 0 }, { compte: '129000', debit: 0, credit: 100000 }] }, // inventé
    { journal: 'VT', piece: 'REC01', lib: 'Loyer', lignes: [{ compte: '108000', debit: 50000, credit: 0 }] } // inventé
  ];
  assert.deepEqual(rapprocher('108000', E, [{ compte: '108000', journal: 'VT', lib: 'Loyer', debit: 50000, credit: 0 }]), { nous: [], cabinet: [] }); // inventé
  assert.deepEqual(rapprocher('108000', E, [{ compte: '108000', journal: 'VT', lib: 'Loyer', debit: 50000, credit: 0 }, { compte: '108000', journal: 'OD', lib: 'Affectation cabinet', debit: 100000, credit: 0 }]), { nous: [], cabinet: [] }); // inventé
  const r = rapprocher('108000', E, [{ compte: '108000', journal: 'VT', lib: 'Loyer', debit: 50000, credit: 0 }, { compte: '108000', journal: 'AC', lib: 'Autre', debit: 0, credit: 20000 }]); // inventé
  assert.deepEqual(r, { nous: [], cabinet: [{ lib: 'Autre', montant: -20000 }] }); // inventé
});
