// Lot A22c (action 22) : la raison écrite d'une case à prouver est la vraie (ouverture, écritures de l'exercice, autres cases).
// Phrases revues au lot A22d (natures d'écriture : tests/compta-lotA22d.test.js) ; ici, écritures sans numéro = phrase générale.
// Fiche : docs/lancements/LOT-A22c.json. Données INVENTÉES (dépôt public) : aucun montant réel, année inventée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { liasse2033B } from '../compta/preuves/liasse.js';
import { liasseEntiere, fusionnerLiasse } from '../compta/preuves/liasse-entiere.js';
import { raisonsDesCases, causesBilan, causesImmo, COMPOSANTES } from '../compta/preuves/liasse-raisons.js';
import { naturesDuFec } from '../compta/preuves/liasse-natures.js';
const N0 = naturesDuFec([], 2031, ['AN']);
const CFG = createRequire(import.meta.url)('../config/liasse_is.json');

const E = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, journal = 'OD', date = '2031-06-30') => ({ cle: compte + journal, compte, journal, date, debit, credit, libelle: 'X', libelle_compte: compte });
const AN = (/** @type {string} */ c, /** @type {number} */ d, /** @type {number} */ k) => E(c, d, k, 'AN', '2031-01-01');
const FEC = [AN('213000', 900000, 0), AN('281300', 0, 200000), AN('164000', 0, 500000), AN('108000', 0, 200000), AN('401000', 0, 7000), E('401000', 7000, 0), // inventé
  E('213000', 50000, 0), E('218400', 30000, 0), E('281300', 0, 40000), E('281840', 0, 3000), E('681100', 43000, 0), E('606000', 9000, 0), E('706000', 0, 100000), E('408000', 0, 9000), E('164000', 20000, 0), E('108000', 0, 50000)]; // inventé
const lancer = (/** @type {any[]} */ fec = FEC) => {
  const l = liasse2033B({ an: 2031, fec, ecarts: { comptes: [], ecarts: [] }, verdicts: [], lignes: [], pieces: [], acceptes: [], juge: null, journauxOuverture: ['AN'], regles: CFG.resultat, sources: {} });
  const ent = liasseEntiere({ an: 2031, fec, journauxOuverture: ['AN'], regles: CFG, b: l, pages: null, prec39c: null, accuseOk: true });
  return { avant: structuredClone([...l.cases, ...ent.cases]), f: fusionnerLiasse(l, ent, { ok: false }) };
};
const { avant, f } = lancer();
const cas = (/** @type {string} */ fm, /** @type {string} */ k, /** @type {any} */ r = f) => r.cases.find((/** @type {any} */ x) => x.formulaire === fm && x.case === k);
const txt = (/** @type {any} */ x) => x.causes.map((/** @type {any} */ c) => c.cause).join(' | ');

test('A22c-1 : 2033-A : ouverture et écritures de l\'exercice dites à part, avec leurs comptes', () => {
  assert.match(txt(cas('2033-A', '028')), /^valeur d’entrée des immobilisations d’avant l’exercice \(comptes 213000\) : reprise du bilan.* \| écritures de l’exercice au FEC du cabinet \(comptes 213000, 218400\)/);
  assert.match(txt(cas('2033-A', '030')), /\(comptes 281300\).*\(comptes 281300, 281840\)/);
});

test('A22c-2 : 2033-A 166 : facture à recevoir de l\'année : jamais « ouverture », compte soldé non cité', () => {
  assert.equal(txt(cas('2033-A', '166')), 'écritures de l’exercice au FEC du cabinet (comptes 408000) : pièce et paiement à prouver');
});

test('A22c-3 : 156 : raisons des prêts gardées après l\'ouverture et l\'année ; 195 inchangée', () => {
  assert.match(txt(cas('2033-A', '156')), /^ouverture.*\| écritures.*\| prêts non fournis au contrôle : case 156 non contrôlée$/);
  const { statut: _s, ...x } = avant.find((/** @type {any} */ y) => y.case === '195'); assert.deepEqual(cas('2033-A', '195').causes, x.causes);
});

test('A22c-4 : 136, 182 et totaux du bilan : cases dont ils dépendent, contrôles propres gardés', () => {
  assert.match(txt(cas('2033-A', '136')), /\(à prouver : 310 de la 2033-B\)/); assert.doesNotMatch(txt(cas('2033-A', '136')), /ouverture|écritures/);
  assert.match(txt(cas('2033-A', '182')), /\(à prouver : 492 de la 2033-C\)/);
  assert.match(txt(cas('2033-A', '110')), /: 044, 096\)/); assert.match(txt(cas('2033-A', '112')), /: 048, 098\)/); assert.match(txt(cas('2033-A', '180')), /à prouver : 142, 154, 176\)|142, 176/);
  for (const k of ['044', '048', '110', '112', '142', '176', '180']) assert.doesNotMatch(txt(cas('2033-A', k)), /ouverture au 1er/, k);
  const x = { formulaire: '2033-A', case: '180', cabinet: 5, juge: 5, statut: 'controle-different', causes: [{ cause: 'bilan calculé déséquilibré' }], nb_causes: 1 }; // inventé
  const y = raisonsDesCases([x, { formulaire: '2033-A', case: '142', cabinet: 5, juge: 5, statut: 'a-prouver', causes: [{ cause: 'z' }], nb_causes: 1 }])[0]; // inventé
  assert.match(txt(y), /^calculée.*142.*\| bilan calculé déséquilibré$/); assert.equal(y.nb_causes, 2);
  const douze = lancer([...FEC, AN('120000', 0, 1000)]).f; // inventé : résultat de l'an dernier pas encore affecté
  assert.match(txt(cas('2033-A', '136', douze)), /^(case illisible[^|]*\| )?calculée.*\| ouverture au 1er janvier \(comptes 120000\)/);
});

test('A22c-5 : 2033-C : achats, dotations, sorties, début, fin et totaux : chacun sa raison', () => {
  assert.match(txt(cas('2033-C', '432')), /^écritures de l’exercice au FEC du cabinet \(comptes 213000\)/); assert.match(txt(cas('2033-C', '472')), /comptes 218400\)/);
  assert.match(txt(cas('2033-C', '522')), /^écritures de l’exercice.*\(comptes 281300\).*pas de paiement propre$/); assert.doesNotMatch(txt(cas('2033-C', '522')), /facture/);
  assert.match(txt(cas('2033-C', '430')), /immobilisations d’avant l’exercice/);
  assert.match(txt(cas('2033-C', '470')), /0 calculé sur les écritures du cabinet \(comptes 218400, 281840\)|0 calculé sur les écritures du cabinet \(comptes 218400\)/); assert.doesNotMatch(txt(cas('2033-C', '470')), /d’avant l’exercice/);
  assert.match(txt(cas('2033-C', '434')), /^0 calculé/); assert.match(txt(cas('2033-C', '436')), /calculée.*430, 432, 434/);
  assert.match(txt(cas('2033-C', '492')), /calculée.*432.*472/); assert.match(txt(cas('2033-C', '576')), /526.*566/);
  const vendu = lancer([...FEC, E('213000', 0, 10000)]).f; // inventé : sortie
  assert.match(txt(cas('2033-C', '434', vendu)), /^écritures de l’exercice au FEC du cabinet \(comptes 213000\)/);
  const hors = lancer([...FEC, E('216000', 10000, 0)]).f; // inventé : compte sans rangée
  assert.match(txt(cas('2033-C', '492', hors)), /hors de toute rangée : total incomplet/);
});

test('A22c-6 : case à 0 : jamais une raison inventée ; FEC incomplet = « 0 non établi »', () => {
  assert.match(txt(cas('2033-A', '042')), /^0 au FEC du cabinet ; rangée pas lue en entier/);
  const fec = { 401000: { debit: 5, credit: 5, ouverture: { debit: 0, credit: 5 } } }; // inventé
  assert.match(causesBilan({ montant: 0, comptes: [], touches: ['401000'], fec, complet: true, natures: N0 })[0].cause, /^0 calculé.*401000/);
  assert.match(causesBilan({ montant: 0, comptes: [], touches: [], fec, complet: false, natures: N0 })[0].cause, /^0 non établi/);
  assert.match(causesImmo({ montant: 0, colonne: 0, amort: false, touches: [], complet: false, natures: N0 })[0].cause, /^0 non établi/);
  assert.match(causesBilan({ montant: 0, comptes: [], touches: [], fec, complet: true, natures: N0 })[0].cause, /^0 au FEC du cabinet ; rangée pas lue en entier sur la liasse du cabinet$/);
  const vide = lancer([]).f; assert.ok(vide.cases.every((/** @type {any} */ x) => x.statut === 'prouvee' || x.causes.length));
});

test('A22c-7 : état 39 C et 254 : ce qui manque est dit, l\'ancienne raison reste', () => {
  assert.match(txt(cas('39C', '39C-C')), /318 de la 2033-B.*\| amortissements non déduits/); assert.match(txt(cas('39C', '39C-D')), /39C-B, 39C-C.*\| D = B \+ C$/);
  assert.match(txt(cas('39C', '39C-G')), /350 de la 2033-B/); assert.match(txt(cas('39C', '39C-H')), /39C-D, 39C-G/);
  const a = avant.find((/** @type {any} */ x) => x.case === '254'), y = cas('2033-B', '254');
  assert.match(y.causes[0].cause, /sans facture ni paiement propre.*valeur d’entrée/); assert.deepEqual(y.causes.slice(1), a.causes); assert.equal(y.nb_causes, a.nb_causes + 1);
});

test('A22c-8 : montants, ordre et nombre identiques ; aucune case sans raison ni phrase passe-partout ; autres cases intactes', () => {
  const chiffres = (/** @type {any[]} */ xs) => xs.map((x) => [x.formulaire, x.case, x.cabinet, x.juge, x.statut_detail || x.statut]);
  assert.deepEqual(chiffres(f.cases), chiffres(avant));
  for (const x of f.cases) { assert.ok(x.statut === 'prouvee' || x.causes.length, x.case); assert.doesNotMatch(txt(x), /à-nouveaux de l’an dernier|aucune raison écrite/, x.case); }
  for (const [i, x] of f.cases.entries()) if (avant[i].causes.length && !(`${x.formulaire}|${x.case}` in COMPOSANTES) && x.case !== '254') assert.deepEqual(x.causes, avant[i].causes, x.case);
  assert.doesNotMatch(readFileSync(new URL('../compta/preuves/liasse-raisons.js', import.meta.url), 'utf8'), /\b202\d\b/);
  for (const [k, ks] of Object.entries(COMPOSANTES)) for (const c of [k, ...ks]) assert.ok(/^2033-B/.test(c) || f.cases.some((/** @type {any} */ x) => `${x.formulaire}|${x.case}` === c), c);
});
