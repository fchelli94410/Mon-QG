// Lot A-19b (22/12/2026) : prêt commun à deux biens (cases 156 et 294).
// (1) part du bien = FRACTION d'entiers lue en config ({ num, den } réduite), calculée en centimes entiers avec un arrondi explicite,
//     en un seul endroit (compta/preuves/quote-part.js) réutilisé par la case 156 et la case 294 ;
// (2) attestation d'intérêts de la banque qui couvre plusieurs prêts : seul le bloc du prêt est lu, en CONTRÔLE (jamais additionnée) ;
//     attestation × part comparée au FEC et aux tableaux ;
// (3) attestation ≠ tableaux de la même banque : on garde les tableaux, « a-prouver », cause chiffrée calculée ; échéances débitées
//     en banque (hors assurance) comparées aux tableaux ; une échéance débitée puis rendue ne compte pas.
// Données fictives : montants en centimes entiers (« // inventé »), textes de pièces fabriqués à partir de ces entiers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { partCentimes, refusPart, partValide, euros } from '../compta/preuves/quote-part.js';
import { controlePrets } from '../compta/preuves/prets-bilan.js';
import { controleInterets, lireAttestationInterets } from '../compta/preuves/prets-interets.js';
import { classer } from '../compta/preuves/classement.js';
import { VERSION_LIASSE } from '../compta/preuves/liasse.js';
const req = createRequire(import.meta.url);

const Q = { num: 2, den: 7 }; // inventé
const lcl = (/** @type {string} */ d, /** @type {number[]} */ c, debut = 'ECH') => `${debut} ${d}   ${c.map((x) => euros(x).padStart(12)).join('    ')}`;
// échéance LCL : [amortissement, intérêts, assurance, frais, échéance, restant, différés, total]
const ech = (/** @type {number} */ k, /** @type {number} */ i, /** @type {number} */ a, /** @type {number} */ crd, dif = 0) => [k, i, a, 0, k + i + a, crd, dif, crd + dif];
const T1 = [
  lcl('07/12/2030', ech(9000, 1000, 500, 1000004)), // inventé
  lcl('07/01/2031', ech(9000, 1000, 500, 991004)), // inventé
  lcl('07/02/2031', ech(9000, 1000, 500, 982004)), // inventé
  lcl('07/03/2031', ech(0, 0, 500, 982004, 1000)), // report : intérêts différés // inventé
  lcl('07/04/2031', ech(9000, 2000, 500, 973004)), // différés payés avec l'échéance // inventé
  lcl('07/05/2031', ech(9000, 1000, 500, 964004)), // hors période (prêt remplacé) // inventé
].join('\n');
const num = (/** @type {string} */ n, /** @type {string} */ d, /** @type {number[]} */ c) => `${n}   ${d}   ${c.map((x) => euros(x).padStart(14)).join('    ')}`;
const T2 = [
  'DATE DE DEPART DU PRET : 30.04.2031', `MONTANT TOTAL DEBLOQUE : EUR ${euros(973004)}`, // inventé
  num('001', '07/05/2031', [0, 0, 400, 0, 400, 973004]), // franchise : assurance seule // inventé
  num('002', '07/01/2032', [0, 0, 400, 0, 400, 973004]), // inventé
].join('\n');
const ATT = (/** @type {number} */ interets) => [
  'Objet : Intérêts sur Prêt(s) Immobilier(s) au 31/12/2031',
  'Prêt immobilier n° : 000AAAZZ1',
  `    . Montant des intérêts payés (déduction faite des éventuels impayés) : ${euros(555)}`, // autre prêt // inventé
  'Prêt immobilier n° : 000BBXM7',
  `    . Montant des intérêts payés (déduction faite des éventuels impayés) : ${euros(interets)}`,
  `    . Cotisations d'assurance emprunteur : ${euros(2400)}`, // inventé
].join('\n');
const TABLEAUX = [
  { pret: 'p-m-1', pretDe: 'p-m', lecteur: 'lcl', item: 'm1', quotePart: 'q', periode: { au: '2031-04-30' } },
  { pret: 'p-m-2', pretDe: 'p-m', lecteur: 'lcl-num', item: 'm2', quotePart: 'q', periode: { du: '2031-05-01' } },
  { pret: 'p-m-att', pretDe: 'p-m', lecteur: 'attestation-interets', item: 'ma', quotePart: 'q', role: 'controle', contradiction: 'a-prouver', banque: 'B',
    libelle_interets: 'int[ée]r[êe]ts pay[ée]s', bloc_debut: 'Pr[êe]t immobilier n°', bloc_pret: 'XM7' },
];
const LUS = (/** @type {number} */ interets) => ({ 'p-m-1': { fichier: 'm1', texte: T1, sha256: '1' }, 'p-m-2': { fichier: 'm2', texte: T2, sha256: '2' }, 'p-m-att': { fichier: 'ma', texte: ATT(interets), sha256: '3' } });
const FEC = [{ cle: 'f1', journal: 'OD', ecriture: '9', date: '2031-12-31', compte: '661100', libelle: 'INTERETS XM7', debit: 2000, credit: 0 }]; // inventé
const REGLES = [{ id: 'pret-m', libelle: 'ECH.*XM7|RBT.*XM7', categorie: { type: 'pret', pret: 'p-m' } }, { id: 'autre', libelle: 'x', categorie: { type: 'perso' } }];
const B = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, regle = 'pret-m') => ({ id, compte: 'L', date, montant, libelle: `ECH XM7 ${id}`, regle, type: 'pret' });
const BANQUE = [
  B('b1', '2031-01-07', -10500), B('b2', '2031-02-07', -10500), // relecture : débit = montant imprimé (assurance lue) // inventé
  B('b3', '2031-03-07', -500), B('b4', '2031-04-07', -11500), // inventé
  B('b5', '2031-05-07', -11500), { ...B('b6', '2031-05-19', 11500), libelle: 'RBT ECHE 07052031 A 07052031 XM7' }, // débitée puis rendue // inventé
  B('b7', '2031-06-07', -11500, 'autre'), // autre règle : ignorée // inventé
];
const E = (/** @type {any} */ x = {}) => ({ an: 2031, prets: [{ id: 'p-m', comptes: ['164990'], refFec: 'XM7' }], tableaux: TABLEAUX, lus: LUS(7000), quotesParts: { q: Q }, fec: FEC, banque: BANQUE, regles: REGLES, ...x }); // inventé

test('A19b-1 : part = fraction d’entiers réduite, arrondi explicite au centime (moitié vers le haut en valeur absolue)', () => {
  assert.equal(partCentimes(7, { num: 1, den: 2 }), 4); assert.equal(partCentimes(-7, { num: 1, den: 2 }), -4); // inventé
  assert.equal(partCentimes(4000, Q), 1143); assert.equal(partCentimes(973004, Q), 278001); assert.equal(partCentimes(0, Q), 0); // inventé
  assert.equal(partCentimes(100, { taux: 0.5 }), 50, 'ancien taux encore lu par la même fonction'); // inventé
  for (const q of [{ num: 2, den: 4 }, { num: 3, den: 2 }, { num: 0, den: 3 }, { num: 1.5, den: 7 }, { num: 1 }, null, { taux: null }]) {
    assert.equal(partValide(q), false, JSON.stringify(q)); assert.ok(refusPart(q));
    assert.throws(() => partCentimes(100, q)); // inventé
  }
  assert.throws(() => partCentimes(1.5, Q), /centimes/);
});

test('A19b-2 : case 156 : restant lu × fraction exacte ; écart d’arrondi à l’euro du cabinet seul = « a-prouver » avec sa raison', () => {
  const t = { pret: 'p-m-2', pretDe: 'p-m', lecteur: 'lcl-num', item: 'm2', quotePart: 'q', periode: { du: '2031-05-01' }, raison_ecart: 'arrondi à l’euro du cabinet', sens_ecart: 'tableau>fec', nature_ecart: 'arrondi' };
  const c = (/** @type {number} */ solde, /** @type {any} */ q = Q) => controlePrets({ an: 2031, prets: [{ id: 'p-m', comptes: ['164990'] }], tableaux: [t], lus: LUS(7000), quotesParts: { q }, soldes: { 164990: solde } })[0];
  const r = c(278000); // inventé
  assert.equal(r.crd, 278001); assert.equal(r.ecart, 1); assert.equal(r.statut, 'a-prouver'); assert.match(r.cause, /arrondi à l’euro du cabinet/); // inventé
  // borne d'une fraction : arrondi à l'euro du cabinet seulement (pas d'arrondi du taux) : 52 centimes = hors borne
  const h = c(277949); assert.equal(h.ecart, 52); assert.doesNotMatch(h.cause, /arrondi à l’euro du cabinet/); // inventé
  assert.equal(c(278001).statut, 'prouvee'); // inventé
  assert.equal(c(278000, { num: 4, den: 14 }).statut, 'a-prouver', 'fraction non réduite : refusée'); // inventé
  assert.match(c(278000, { num: 4, den: 14 }).cause, /non réduite/); // inventé
});

test('A19b-3 : attestation de plusieurs prêts : seul le bloc du prêt déclaré est lu ; bloc absent ou en double = illisible', () => {
  const t = TABLEAUX[2];
  const lu = /** @type {any} */ (lireAttestationInterets({ texte: ATT(7000) }, 2031, t.libelle_interets, '', { debut: t.bloc_debut, pret: t.bloc_pret })); // inventé
  assert.equal(lu.ok, true, lu.raison); assert.equal(lu.interets, 7000); // inventé
  assert.match(/** @type {any} */ (lireAttestationInterets({ texte: ATT(7000) }, 2031, t.libelle_interets)).raison, /plusieurs montants/, 'sans bloc : deux prêts mêlés'); // inventé
  assert.match(/** @type {any} */ (lireAttestationInterets({ texte: ATT(7000).replace('XM7', 'YY8') }, 2031, t.libelle_interets, '', { debut: t.bloc_debut, pret: t.bloc_pret })).raison, /bloc du prêt/); // inventé
  const deux = `${ATT(7000)}\nPrêt immobilier n° : 111BBXM7\n . Montant des intérêts payés : ${euros(7000)}`; // inventé
  assert.match(/** @type {any} */ (lireAttestationInterets({ texte: deux }, 2031, t.libelle_interets, '', { debut: t.bloc_debut, pret: t.bloc_pret })).raison, /bloc du prêt/);
});

test('A19b-4 : attestation ≠ tableaux : tableaux gardés, « a-prouver », cause chiffrée calculée ; attestation × part = FEC', () => {
  const p = controleInterets(E()).prets[0];
  // tableaux : 10,00 + 10,00 + 0 + 20,00 (dont 10,00 différés payés) = 40,00 d'intérêts, 270,00 de capital ; × 2/7 = 11,43 // inventé
  assert.equal(p.interets_banque, 4000); assert.equal(p.tableau, 1143); assert.equal(p.ecart, 1143 - 2000); // inventé
  assert.equal(p.statut, 'a-prouver');
  assert.equal(p.attestation.statut, 'contredit'); assert.equal(p.attestation.verse, 7000); assert.equal(p.attestation.part, 2000); // inventé
  assert.equal(p.attestation.ecart_pret, 3000); assert.equal(p.attestation.part_egale_fec, true); // inventé
  assert.match(p.cause, new RegExp(`deux pièces B se contredisent de ${euros(3000)}`)); // inventé
  assert.match(p.cause, /on garde les tableaux/);
  assert.equal(p.dette_31_12, undefined, 'pas de dette tirée d’une attestation qui contredit');
  // sans « contradiction » déclarée : illisible, comme avant (attestation BRED)
  const sans = controleInterets(E({ tableaux: TABLEAUX.map((t) => (t.pret === 'p-m-att' ? { ...t, contradiction: undefined } : t)) })).prets[0];
  assert.equal(sans.statut, 'illisible');
  // attestation × part ≠ FEC : dit aussi
  const autre = controleInterets(E({ lus: LUS(7700) })).prets[0]; // inventé
  assert.equal(autre.attestation.part_egale_fec, false); assert.equal(autre.statut, 'a-prouver');
  // attestation = tableaux : contrôle tenu, pas de contradiction (comportement des tableaux)
  const egal = controleInterets(E({ lus: LUS(1000) })).prets[0]; // 1re échéance seule versée // inventé
  assert.notEqual(egal.attestation.statut, 'contredit');
});

test('A19b-5 : banque : échéances débitées hors assurance = capital + intérêts des tableaux ; débitée puis rendue = ne compte pas', () => {
  const p = controleInterets(E()).prets[0];
  assert.equal(p.banque.statut, 'confirme', p.banque.cause);
  assert.equal(p.banque.hors_assurance, 31000); assert.equal(p.banque.debits, 4); assert.equal(p.banque.rendues, 1); // inventé
  assert.match(p.cause, /banque/);
  // piège : la même échéance sans son remboursement : débit sans échéance du tableau à ce montant = écart
  const sansRbt = controleInterets(E({ banque: BANQUE.filter((x) => x.id !== 'b6') })).prets[0];
  assert.equal(sansRbt.banque.statut, 'ecart'); assert.equal(sansRbt.statut, 'a-prouver');
  // échéance du tableau non débitée = écart
  assert.equal(controleInterets(E({ banque: BANQUE.filter((x) => x.id !== 'b4') })).prets[0].banque.statut, 'ecart');
  // remboursement sans débit = écart
  assert.equal(controleInterets(E({ banque: [...BANQUE, B('b8', '2031-08-19', 900)] })).prets[0].banque.statut, 'ecart'); // inventé
  // débit plus petit que capital + intérêts = écart
  assert.equal(controleInterets(E({ banque: BANQUE.map((x) => (x.id === 'b1' ? { ...x, montant: -9999 } : x)) })).prets[0].banque.statut, 'ecart'); // inventé
  // banque absente : non contrôlée (null), le statut reste « a-prouver »
  const nb = controleInterets(E({ banque: undefined })).prets[0];
  assert.equal(nb.banque, null); assert.equal(nb.statut, 'a-prouver');
});

test('A19b-6 : config : part de Montévrain en fraction réduite (sans taux), attestation LCL déclarée en contrôle, vraie cause', () => {
  const C = req('../config/classement.json'), L = req('../config/liasses-deposees.json');
  const q = C.quotesParts['montevrain-pret'];
  assert.equal(q.taux, undefined); assert.equal(partValide(q), true); assert.ok(Number.isSafeInteger(q.num) && Number.isSafeInteger(q.den));
  const ps = L.lmnp['2025'].prets.filter((/** @type {any} */ t) => t.pretDe === 'montevrain-lcl');
  assert.ok(ps.every((/** @type {any} */ t) => !/aucune pièce lue ne donne la base/.test(String(t.raison_interets || ''))));
  const a = ps.find((/** @type {any} */ t) => t.lecteur === 'attestation-interets');
  assert.equal(a.role, 'controle'); assert.equal(a.contradiction, 'a-prouver'); assert.equal(a.quotePart, 'montevrain-pret');
  assert.ok(a.bloc_debut && a.bloc_pret && !/\d{7,}/.test(a.bloc_pret), 'référence courte, jamais le numéro complet');
  const n = ps.find((/** @type {any} */ t) => t.pret === 'montevrain-lcl-nouveau');
  assert.equal(n.sens_ecart, 'tableau<fec');
  // classement : une quote-part en fraction est prouvée (jamais « pièce attendue »)
  const r = classer({ compte: 'X', montant: -100, libelle: 'Sdc' }, { regles: [{ id: 'r', libelle: 'Sdc', categorie: { type: 'lmnp', compte: '614000', quotePart: 'f' } }], quotesParts: { f: Q } }); // inventé
  assert.equal(r.categorie.type, 'lmnp');
  assert.equal(VERSION_LIASSE, 'liasse-10');
});
