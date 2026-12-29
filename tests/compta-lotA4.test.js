// Lot A-4 (feuille de route LMNP 2025, actions 18 à 21 ; consigne du coordinateur du 21/12/2026) : intérêts et capital de
// l'exercice lus sur les tableaux d'amortissement (pauses et reports compris), case 294 de la 2033-B contre le FEC, quote-part du
// prêt de Montévrain, Saint-Maurice et assurances de prêt « à prouver ». Données fictives (aucun montant réel : dépôt public).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { lireEcheances, interetsTableau, attribuerInterets, controleInterets } from '../compta/preuves/prets-interets.js';
import { controlePrets, lireCapitalRestant, tableauxDuPret } from '../compta/preuves/prets-bilan.js';
import { partValide } from '../compta/preuves/quote-part.js'; // lot A-19b
import { liasse2033B } from '../compta/preuves/liasse.js';
const req = createRequire(import.meta.url);
const CFG = req('../config/liasse_is.json');

// mises en page fictives au format des banques (colonnes séparées par 2 espaces ou plus)
const ca = (/** @type {string} */ d, /** @type {string} */ m, /** @type {string} */ k, /** @type {string} */ i, /** @type {string} */ r) => `ECHEANCE                         ${d}       1,0000        ${m}    ${k}       ${i}                                          ${r}`;
const caDiff = (/** @type {string} */ d, /** @type {string} */ x, /** @type {string} */ r) => `ECHEANCE DIFFEREE                ${d}       1,0000                                ${x}                           ${r}`;
const caUn = (/** @type {string} */ d, /** @type {string} */ m, /** @type {string} */ r) => `ECHEANCE                         ${d}       1,0000        ${m}               ${m}                                          ${r}`;
const lcl = (/** @type {string} */ d, /** @type {string[]} */ c) => `ECH ${d}   ${c.map((x) => x.padStart(12)).join('    ')}`;
const num = (/** @type {string} */ n, /** @type {string} */ d, /** @type {string[]} */ c) => `${n}  ${d}   ${c.map((x) => x.padStart(12)).join('    ')}`;

const TEXTE_CA = [
  'Evènement  Date  Taux  Montant  Capital  Intérêts  Capital restant dû',
  ca('05/12/2030', '110,00', '100,00', '10,00', '1 000,00'), // inventé
  ca('05/01/2031', '110,00', '100,00', '10,00', '900,00'), // inventé
  ca('05/02/2031', '110,00', '101,00', '9,00', '799,00'), // inventé
  'PAUSE                            05/03/2031     TEMPORAIRE CT                                                        799,00', // inventé
  caDiff('05/03/2031', '8,00', '807,00'), // inventé
  caDiff('05/04/2031', '8,00', '815,00'), // inventé
  caUn('05/05/2031', '20,00', '799,00'), // inventé : intérêts seuls, dont les 16,00 différés remboursés
  ca('05/06/2031', '110,00', '102,00', '8,00', '697,00'), // inventé
  ca('05/01/2032', '110,00', '103,00', '7,00', '594,00'), // inventé
].join('\n');

const TEXTE_LCL = [
  'ECHEANCES  AMORTISSEMENT  INTERETS  ASSURANCE  FRAIS  MONTANT  CAPITAL RESTANT  INTERETS DIFFERES  TOTAL',
  lcl('13/12/2030', ['90,00', '10,00', '0,00', '0,00', '100,00', '500,00', '0,00', '500,00']), // inventé
  lcl('13/10/2031', ['91,00', '9,00', '0,00', '0,00', '100,00', '409,00', '0,00', '409,00']), // inventé
  lcl('13/11/2031', ['0,00', '0,00', '0,00', '0,00', '0,00', '409,00', '8,00', '417,00']), // inventé
  lcl('13/12/2031', ['0,00', '0,00', '0,00', '0,00', '0,00', '409,00', '16,00', '425,00']), // inventé
  lcl('13/01/2032', ['68,00', '32,00', '0,00', '0,00', '100,00', '341,00', '0,00', '341,00']), // inventé
].join('\n');

const TEXTE_NUM = [
  'MONTANT TOTAL DEBLOQUE : EUR 400,00', // inventé
  'DATE DE DEPART DU PRET : 07.11.2031',
  num('001', '07/12/2031', ['0,00', '0,00', '5,00', '0,00', '5,00', '400,00']), // inventé
  num('002', '07/01/2032', ['0,00', '0,00', '5,00', '0,00', '5,00', '400,00']), // inventé
].join('\n');

test('lecture CA : échéance, échéance différée, ligne à une seule colonne tranchée par l’enchaînement du restant', () => {
  const r = lireEcheances(TEXTE_CA, 'ca');
  assert.equal(r.ok, true);
  const l = /** @type {any} */ (r).lignes;
  assert.equal(l.length, 8);
  assert.deepEqual(l[1], { date: '2031-01-05', capital: 10000, interets: 1000, differes: 0, crd: 90000 }); // inventé
  assert.deepEqual(l[3], { date: '2031-03-05', capital: 0, interets: 0, differes: 800, crd: 80700 }); // inventé
  assert.deepEqual(l[5], { date: '2031-05-05', capital: 0, interets: 2000, differes: 0, crd: 79900 }, 'intérêts seuls : remboursent les différés'); // inventé
});

test('lecture CA : montant ≠ capital + intérêts, restant non enchaîné ou baisse sans différé = illisible', () => {
  const faux = TEXTE_CA.replace(ca('05/02/2031', '110,00', '101,00', '9,00', '799,00'), ca('05/02/2031', '111,00', '101,00', '9,00', '799,00')); // inventé
  assert.match(/** @type {any} */ (lireEcheances(faux, 'ca')).raison, /montant ≠ capital \+ intérêts/);
  const saut = TEXTE_CA.replace('799,00\nPAUSE', '700,00\nPAUSE'); // inventé
  assert.equal(lireEcheances(saut, 'ca').ok, false);
  // intérêts seuls sans différé à rembourser : la baisse du restant n'est pas expliquée
  const sans = [ca('05/12/2030', '110,00', '100,00', '10,00', '1 000,00'), caUn('05/01/2031', '20,00', '984,00'), ca('05/01/2032', '110,00', '100,00', '10,00', '884,00')].join('\n'); // inventé
  assert.equal(lireEcheances(sans, 'ca').ok, false);
});

test('lecture LCL et LCL numérotée : contrôles montant = somme, total = restant + différés, restant enchaîné', () => {
  const r = /** @type {any} */ (lireEcheances(TEXTE_LCL, 'lcl'));
  assert.equal(r.ok, true);
  assert.deepEqual(r.lignes[3], { date: '2031-12-13', capital: 0, interets: 0, differes: 1600, crd: 40900, total: 0, assurance: 0, frais: 0 }); // inventé (lot A-19b : montant de l'échéance, assurance et frais imprimés gardés)
  const faux = TEXTE_LCL.replace('425,00', '426,00'); // inventé
  assert.match(/** @type {any} */ (lireEcheances(faux, 'lcl')).raison, /total/);
  const n = /** @type {any} */ (lireEcheances(TEXTE_NUM, 'lcl-num'));
  assert.equal(n.ok, true); assert.equal(n.debloque, 40000); assert.equal(n.lignes[0].crd, 40000); // inventé
  assert.equal(lireEcheances(TEXTE_NUM.replace('EUR 400,00', 'EUR 450,00'), 'lcl-num').ok, false, 'premier restant ≠ montant débloqué'); // inventé
  assert.equal(lireEcheances('rien', 'inconnu').ok, false);
});

test('intérêts de l’exercice : colonne intérêts + différés courus au 31/12 − différés du début ; capital = colonne capital', () => {
  const c = /** @type {any} */ (interetsTableau(TEXTE_CA, 'ca', 2031));
  assert.equal(c.ok, true); assert.equal(c.interets, 4700); assert.equal(c.capital, 30300); assert.equal(c.nb, 6); // inventé
  const l = /** @type {any} */ (interetsTableau(TEXTE_LCL, 'lcl', 2031));
  assert.equal(l.interets, 2500, 'différés de nov.-déc. courus, payés en 2032 : charge de 2031'); assert.equal(l.capital, 9100); // inventé
  // période d'un tableau remplacé en cours d'année
  const p = /** @type {any} */ (interetsTableau(TEXTE_LCL, 'lcl', 2031, { au: '2031-10-31' }));
  assert.equal(p.interets, 900); assert.equal(p.capital, 9100); // inventé
  assert.equal(/** @type {any} */ (interetsTableau(TEXTE_NUM, 'lcl-num', 2031, { du: '2031-11-01' })).interets, 0);
  // tableau arrêté avant le 31/12 alors que sa période y va : illisible
  const court = TEXTE_LCL.split('\n').slice(0, 3).join('\n');
  assert.match(/** @type {any} */ (interetsTableau(court, 'lcl', 2031)).raison, /arrêté avant/);
  assert.match(/** @type {any} */ (interetsTableau(TEXTE_LCL, 'lcl', 2031, { du: '2031-06-01', au: '2031-06-30' })).raison, /aucune échéance/);
});

const FEC = [
  { cle: 'f1', journal: 'OD', ecriture: '1', date: '2031-01-31', compte: '661100', libelle: 'Intérêts des emprunts AAA_X', debit: 4700, credit: 0 }, // inventé
  { cle: 'f2', journal: 'OD', ecriture: '1', date: '2031-01-31', compte: '661100', libelle: 'Intérêts des emprunts BBB', debit: 2400, credit: 0 }, // inventé
  { cle: 'f3', journal: 'OD', ecriture: '1', date: '2031-01-31', compte: '164100', libelle: 'Emprunts échus - Capital AAA_X', debit: 100, credit: 0 }, // inventé
  { cle: 'f4', journal: 'OD', ecriture: '1', date: '2031-01-31', compte: '164120', libelle: 'Emprunts échus - Capital BBB', debit: 100, credit: 0 }, // inventé
  { cle: 'f5', journal: 'OD', ecriture: '2', date: '2031-12-31', compte: '661100', libelle: 'INTERETS SUR EMPRUNT C', debit: 1000, credit: 0 }, // inventé
  { cle: 'f6', journal: 'OD', ecriture: '2', date: '2031-12-31', compte: '164130', libelle: 'INTERETS SUR EMPRUNT C', debit: 0, credit: 1000 }, // inventé
  { cle: 'f7', journal: 'OD', ecriture: '3', date: '2031-12-31', compte: '661100', libelle: 'INTERETS EMPRUNT VILLE D', debit: 300, credit: 0 }, // inventé
  { cle: 'f8', journal: 'OD', ecriture: '3', date: '2031-12-31', compte: '108000', libelle: 'INTERETS EMPRUNT VILLE D', debit: 0, credit: 300 }, // inventé
  { cle: 'f9', journal: 'OD', ecriture: '4', date: '2031-12-31', compte: '661100', libelle: 'Intérêts divers', debit: 50, credit: 0 }, // inventé
  { cle: 'f10', journal: 'OD', ecriture: '5', date: '2030-12-31', compte: '661100', libelle: 'Intérêts des emprunts AAA_X', debit: 70, credit: 0 }, // inventé
];
const PRETS = [{ id: 'p-a', comptes: ['164100'], refFec: 'AAA_X' }, { id: 'p-b', comptes: ['164120'], refFec: 'BBB' }, { id: 'p-c', comptes: ['164130'], refFec: 'EMPRUNT C$' }, { id: 'p-d', comptes: [], refFec: 'VILLE D' }];
const TABLEAUX = [
  { pret: 'p-a', lecteur: 'ca', item: 'ia' },
  { pret: 'p-b', lecteur: 'lcl', item: 'ib', cause_interets: 'le cabinet a ignoré les différés courus', source: 'tableau fictif', sens_interets: 'tableau>fec' },
  { pret: 'p-c-1', pretDe: 'p-c', lecteur: 'lcl', item: 'ic1', quotePart: 'q-c', periode: { au: '2031-11-07' } },
  { pret: 'p-c-2', pretDe: 'p-c', lecteur: 'lcl-num', item: 'ic2', quotePart: 'q-c', periode: { du: '2031-11-08' } },
  { pret: 'p-d', lecteur: null, raison: 'tableau couvrant l’exercice non rangé' },
];
const LUS = { 'p-a': { fichier: 'ia', texte: TEXTE_CA, sha256: 'a' }, 'p-b': { fichier: 'ib', texte: TEXTE_LCL, sha256: 'b' }, 'p-c-1': { fichier: 'ic1', texte: TEXTE_LCL, sha256: 'c' }, 'p-c-2': { fichier: 'ic2', texte: TEXTE_NUM, sha256: 'd' } };
const QP = { 'q-c': { taux: 0.5, source: 'pièce fictive' } };
const E = { an: 2031, prets: PRETS, tableaux: TABLEAUX, lus: LUS, quotesParts: QP, fec: FEC };

test('relecture M2 : écriture 661 attribuée par la seule référence du prêt écrite en config (refFec), jamais par un mot quelconque', () => {
  const a = attribuerInterets(FEC.filter((x) => x.date.startsWith('2031')), PRETS);
  assert.deepEqual(Object.fromEntries(a.parCle), { f1: 'p-a', f2: 'p-b', f5: 'p-c', f7: 'p-d' });
  assert.deepEqual(a.nonAttribuees, ['f9']);
  // deux prêts dans l'écriture et un libellé commun à tous : non attribuée (jamais devinée)
  const b = attribuerInterets([{ ...FEC[0], libelle: 'Intérêts des emprunts' }, FEC[2], FEC[3]], PRETS);
  assert.deepEqual(b.nonAttribuees, ['f1']);
  // seul prêt de l'écriture mais libellé sans sa référence : non attribuée (plus d'attribution par l'écriture seule)
  assert.deepEqual(attribuerInterets([{ ...FEC[4], libelle: 'INTERETS' }, FEC[5]], PRETS).nonAttribuees, ['f5']);
  // un mot commun (nom de banque) ne suffit plus : seule la référence écrite compte
  assert.deepEqual(attribuerInterets([{ ...FEC[0], libelle: 'Intérêts des emprunts Capital' }, FEC[2], FEC[3]], PRETS).nonAttribuees, ['f1']);
  // deux références dans le libellé : non attribuée
  assert.deepEqual(attribuerInterets([{ ...FEC[0], libelle: 'Intérêts AAA_X BBB' }, FEC[2], FEC[3]], PRETS).nonAttribuees, ['f1']);
  // référence d'un prêt alors que l'écriture porte le 164 d'un autre prêt seulement : contradiction, non attribuée
  assert.deepEqual(attribuerInterets([{ ...FEC[1], ecriture: '9' }, { ...FEC[2], ecriture: '9' }], PRETS).nonAttribuees, ['f2']);
  // prêt sans référence en config : jamais attribué
  assert.deepEqual(attribuerInterets([FEC[0], FEC[2]], [{ id: 'p-a', comptes: ['164100'] }]).nonAttribuees, ['f1']);
});

test('contrôle des intérêts par prêt : prouvee, a-corriger (cause + source), quote-part appliquée, a-prouver avec la raison', () => {
  const r = controleInterets(E);
  const p = Object.fromEntries(r.prets.map((/** @type {any} */ x) => [x.pret, x]));
  assert.equal(p['p-a'].statut, 'prouvee'); assert.equal(p['p-a'].tableau, 4700); assert.equal(p['p-a'].fec, 4700); assert.deepEqual(p['p-a'].ecritures, ['f1']); // inventé
  assert.equal(p['p-b'].statut, 'a-corriger'); assert.equal(p['p-b'].ecart, 100); assert.equal(p['p-b'].source, 'tableau fictif'); // inventé
  // p-c : 9,00 (1er tableau jusqu'au 07/11) + 0 (nouveau prêt) × 50 % = 4,50, arrondi une fois sur le total
  assert.equal(p['p-c'].tableau, 450); assert.equal(p['p-c'].fec, 1000); assert.equal(p['p-c'].statut, 'a-prouver'); assert.equal(p['p-c'].docs.length, 2); // inventé
  assert.equal(p['p-d'].statut, 'a-prouver'); assert.match(p['p-d'].cause, /non rangé/); assert.equal(p['p-d'].fec, 300); // inventé
  assert.deepEqual(r.non_attribuees, ['f9']);
  assert.equal(r.tableau_centimes, null, 'un prêt sans tableau lu : total des tableaux inconnu');
});

test('contrôle des intérêts : quote-part absente, périodes qui se chevauchent, tableau non lu ou changé', () => {
  const sansQp = controleInterets({ ...E, quotesParts: {} }).prets.find((/** @type {any} */ x) => x.pret === 'p-c');
  assert.equal(sansQp.statut, 'a-prouver'); assert.match(sansQp.cause, /quote-part/);
  const chev = TABLEAUX.map((t) => (t.pret === 'p-c-2' ? { ...t, periode: { du: '2031-10-01' } } : t));
  assert.match(controleInterets({ ...E, tableaux: chev }).prets.find((/** @type {any} */ x) => x.pret === 'p-c').cause, /chevauchent/);
  const nonLu = controleInterets({ ...E, lus: { ...LUS, 'p-a': undefined } }).prets.find((/** @type {any} */ x) => x.pret === 'p-a');
  assert.equal(nonLu.statut, 'illisible');
  const change = controleInterets({ ...E, lus: { ...LUS, 'p-a': { ...LUS['p-a'], fichier: 'autre' } } }).prets.find((/** @type {any} */ x) => x.pret === 'p-a');
  assert.equal(change.statut, 'illisible');
  const seuls = controleInterets({ ...E, prets: PRETS.slice(0, 2) });
  assert.equal(seuls.tableau_centimes, 7200, 'tous les prêts lus : total des tableaux'); // inventé
});

test('case 156 : tableau dont la période contient le 31/12, restant enchaîné au montant débloqué du nouveau prêt', () => {
  assert.deepEqual(tableauxDuPret(TABLEAUX, 'p-c').map((t) => t.pret), ['p-c-1', 'p-c-2']);
  const r = /** @type {any} */ (lireCapitalRestant(TEXTE_NUM, 'lcl-num', 2031));
  assert.equal(r.ok, true); assert.equal(r.crd, 40000); // inventé
  const c = controlePrets({ an: 2031, prets: PRETS.slice(2, 3), tableaux: TABLEAUX, lus: LUS, soldes: { 164130: 20000 }, quotesParts: QP }); // inventé
  assert.equal(c[0].statut, 'prouvee', '400,00 × 50 % = 200,00'); assert.equal(c[0].crd, 20000); // inventé
});

test('liasse 2033-B : écritures 661 jugées avec leur prêt, case 294 porte le total des tableaux et le détail', () => {
  const lignes = FEC.filter((x) => x.compte === '661100' && x.date.startsWith('2031'));
  const ecarts = { comptes: [], ecarts: lignes.map((x) => ({ cle: x.cle, sens: 'fec', compte: '661100', montant: x.debit, libelle: x.libelle, statut: 'autre-etape', cause: 'compte exclu : intérêts d’emprunt' })) };
  const prets = { prets: PRETS.slice(0, 2), tableaux: TABLEAUX, lus: LUS, quotesParts: QP };
  const r = /** @type {any} */ (liasse2033B({ an: 2031, fec: FEC, ecarts, verdicts: [], lignes: [], pieces: [], acceptes: [], juge: null, journauxOuverture: ['AN'], regles: CFG.resultat, prets }));
  const c294 = r.cases.find((/** @type {any} */ x) => x.case === '294');
  assert.equal(c294.tableau_centimes, 7200); // inventé
  assert.deepEqual(c294.prets.map((/** @type {any} */ x) => [x.pret, x.statut]), [['p-a', 'prouvee'], ['p-b', 'a-corriger']]);
  const parEcriture = Object.fromEntries(c294.causes.filter((/** @type {any} */ x) => x.ecriture).map((/** @type {any} */ x) => [x.ecriture, x.statut]));
  assert.equal(parEcriture.f2, 'a-corriger'); assert.equal(parEcriture.f1, undefined, 'écriture prouvée : aucune cause');
  assert.equal(parEcriture.f9, 'a-prouver'); assert.equal(parEcriture.f5, 'a-prouver', 'prêt hors des prêts fournis : non attribuée');
  // sans prêts fournis : comportement d'avant (compte exclu = à prouver)
  const sans = /** @type {any} */ (liasse2033B({ an: 2031, fec: FEC, ecarts, verdicts: [], lignes: [], pieces: [], acceptes: [], juge: null, journauxOuverture: ['AN'], regles: CFG.resultat }));
  assert.equal(sans.cases.find((/** @type {any} */ x) => x.case === '294').tableau_centimes, null);
});

test('config 2025 : quote-part du prêt de Montévrain prouvée avec sa source, quatre tableaux datés, Saint-Maurice et assurances à prouver', () => {
  const cl = req('../config/classement.json'), lia = req('../config/liasses-deposees.json').lmnp['2025'];
  const q = cl.quotesParts['montevrain-pret'];
  assert.ok(partValide(q) && q.num < q.den && /lot 76/.test(q.source)); // lot A-19b : fraction exacte { num, den }
  const m = tableauxDuPret(lia.prets, 'montevrain-lcl');
  assert.equal(m.length, 5); assert.ok( // lot A-19b : + attestation LCL en contrôle ; lot prets-montevrain-1 : + tableau réédité
    m.every((t) => t.quotePart === 'montevrain-pret' && t.lecteur && (t.fichier || t.item)));
  assert.ok(m.every((t) => !/\d,\d\d/.test(String(t.fichier || '')))); // nom de fichier sans montant (dépôt public)
  // lot A-4b (MOYEN 1) : base d'intérêts du cabinet sans pièce qui prouve la cause : raison écrite (« a-prouver »), plus de cause
  // lot A-19b : base d'intérêts du cabinet trouvée (attestation LCL) : contradiction attestation ↔ tableaux déclarée « a-prouver »
  assert.ok(m.find((t) => t.contradiction === 'a-prouver') && !m.find((t) => t.cause_interets));
  for (const id of ['arles-ca', 'le-havre-lcl']) { const t = lia.prets.find((/** @type {any} */ x) => x.pret === id); assert.ok(t.cause_interets && t.source, id); }
  const sm = lia.prets.find((/** @type {any} */ x) => x.pret === 'saint-maurice-bred');
  // lot A-4b : l'attestation d'intérêts 2025 de la banque est déclarée (lue par le robot) ; la part louée reste à prouver
  assert.ok(sm && sm.lecteur === 'attestation-interets' && /reste à prouver/.test(sm.raison));
  // relecture M2 : chaque prêt porte sa référence propre au FEC (sans numéro complet : dépôt public)
  for (const p of cl.prets) { assert.ok(typeof p.refFec === 'string' && p.refFec, p.id); assert.doesNotMatch(p.refFec, /\d{4,}/, p.id); }
  // relecture M1 : causes d'intérêts d'Arles et du Havre = décalage dû à la pause, de quelques euros ; sens écrit pour chaque cause
  for (const id of ['arles-ca', 'le-havre-lcl']) {
    const t = lia.prets.find((/** @type {any} */ x) => x.pret === id);
    assert.match(t.cause_interets, /décal/); assert.match(t.cause_interets, /quelques euros/); assert.doesNotMatch(t.cause_interets, /manquent/);
  }
  for (const t of lia.prets) {
    if (t.cause_interets) assert.match(String(t.sens_interets), /^tableau[<>]fec$/, t.pret);
    if (t.cause_ecart) assert.match(String(t.sens_ecart), /^tableau[<>]fec$/, t.pret);
  }
  // relecture F2 : la source de la règle CACI ne contredit pas sa raison (aucune lettre ne nomme le prêt)
  assert.doesNotMatch(cl.regles.find((/** @type {any} */ x) => x.id === 'assur-pret-caci').source, /lettre annuelle dit le prêt/);
  assert.match(cl.regles.find((/** @type {any} */ x) => x.id === 'assur-pret-caae').categorie.raison, /en partie facultative.*rien déduit/);
  for (const id of ['assur-pret-caci']) assert.match(cl.regles.find((/** @type {any} */ x) => x.id === id).categorie.raison, /à prouver/);
});
