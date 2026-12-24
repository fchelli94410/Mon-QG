// Lot A77se (24/12/2026, étape 77) : somme due au 31/12 par Airbnb et Abritel, lue sur leurs versements imprimés, à côté du solde du 467.
// Un essai au moins par cas et par panne de docs/lancements/LOT-A77se.json. Séjours, biens, dates et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { avecSommesDues, soldesDifferents } from '../compta/preuves/somme-due-plateformes.js';
import { restesIntermediaires } from '../compta/preuves/journal-plateformes.js';
import { RAISONS } from '../compta/preuves/journal-message.js';
import { VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { VERSION_ABRITEL } from '../compta/faits/abritel.js';
import { REGLES_PAYPAL, VERSION_PAYPAL, jeuPaypal } from '../compta/faits/paypal.js';

const req = createRequire(import.meta.url), COMPTES = req('../config/journal-entites.json').lmnp.intermediaires, SOURCES = req('../config/intermediaires.json').sources, AN = 2031, BK = 'booking-saint-maurice';
const delaiDe = (id) => SOURCES.find((s) => s.id === id).banque.apresJours, plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const cle = (n, d = 'a') => `fait:airbnb:${d.repeat(64)}:o${n}:v`;
/** versement Airbnb d'un séjour, net imprimé */
const PAY = (date, net, x = {}) => [{ date, devise: 'EUR', champs: { type: 'Payout', verse: net, ...x } }, { date, devise: 'EUR', reference: `H${date}${net}`, champs: { type: 'Réservation', statut: 'Ancien voyageur', debut: plus(`${date}`.length === 10 ? date : '2031-05-05', -3), fin: date, revenus_bruts: net + 100, frais_service: 100, montant_ligne: net } }];
const EXPORT = (v, d) => v.flat().map((x, i) => [cle(i + 1, d), x]);
let rang = 0;
/** ligne de banque et son classement ; regle null = classée ailleurs */
const CR = (date, montant, regle = 'airbnb', libelle = regle ? `VIR ${regle}` : 'VIR ZORGLUB', bien = null) => ({ bien, l: { compte: 'X', releve: 'r', rang: ++rang, date, montant, libelle }, regle });
const PP = (versements, x = {}) => ({ cle: 'jP', valeur: { version_code: VERSION_PAYPAL, complet: true, a_prouver: [], jeu_versements: 'jA', versements, ...x } });
const RECU = (n, montant, date) => ({ fait: cle(n), recu: `r${n}`, date, montant });
const MAI = PAY('2031-05-16', 8500), CMAI = () => CR('2031-05-18', 8500), DEC = PAY('2031-12-29', 6000); // inventé
const AB = (date, paiement, x = {}) => ({ fait: `f${date}${paiement}`, bien: 'b1', date, reservation: `R${date}`, brut: paiement + 100, frais: 100, paiement, ...x });
function E({ air = [MAI], abr = null, banque = [CMAI()], paypal = PP([]), autres = [], raisons = [], x = {}, jA = {}, jB = {}, sejoursDe = null } = {}) {
  return { an: AN, journal: { raisons: raisons.map((code) => ({ code })) }, jeux: { airbnb: air && { cle: 'jA', valeur: { version_code: VERSION_AIRBNB, lignes: [], a_prouver: [], ...jA } }, abritel: abr && { cle: 'jB', valeur: { version_code: VERSION_ABRITEL, a_prouver: [], docs: [{ modifie: '2032-02-01T00:00:00Z' }], lignes: abr, ...jB } }, [BK]: sejoursDe },
    airbnbPrincipal: air && EXPORT(air), airbnbAutres: autres, paypal, classement: banque.map(({ l, regle, bien }) => ({ id: `${l.compte}|${l.releve}|${l.rang}#0`, date: l.date, montant: l.montant, regle: regle || 'autre', bien, statut: 'classee', journal_ok: true })), banque: banque.map((b) => b.l), ...x };
}
const TOUS = (o, soldes = {}) => avecSommesDues(restesIntermediaires(COMPTES, Object.fromEntries(Object.entries(soldes).map(([f, solde]) => [COMPTES[f], { solde }])), []), E(o));
const R = (o, solde = 0, f = 'airbnb') => TOUS(o, { [f]: solde }).find((r) => r.famille === f);
const inconnue = (r, re) => { assert.deepEqual([r.du, r.ecart, r.du_statut, r.du_attente], [null, null, 'inconnue', []]); assert.match(r.du_raisons.join(' | '), re); assert.equal(r.du_dit, 'somme due inconnue'); };
const abritel = (o, solde = 0) => R({ air: null, ...o }, solde, 'abritel');

test('tous les versements payés, en banque ou sur PayPal : 0, dit « aucun versement imprimé en attente », écart = solde', () => {
  let r = R({}, 4); assert.deepEqual([r.du, r.ecart, r.du_statut, r.du_raisons, r.du_attente], [0, 4, 'lue', [], []]); assert.match(r.du_dit, /^aucun versement imprimé en attente ; /); assert.equal(r.solde, 4);
  r = R({ banque: [], paypal: PP([RECU(1, 8500, '2031-05-16')]) }); assert.deepEqual([r.du, r.ecart, r.du_statut], [0, 0, 'lue']); // inventé
});

test('versement de fin décembre que rien ne paie, délai au-delà de la clôture : dans la somme due, à prouver, date et montant listés', () => {
  const r = R({ air: [MAI, DEC] }, 6000); assert.deepEqual([r.du, r.ecart, r.du_statut, r.du_attente], [6000, 0, 'a-prouver', [{ date: '2031-12-29', montant: 6000 }]]); // inventé
  assert.match(r.du_raisons.join(), /réception en janvier non lue/); assert.doesNotMatch(r.du_raisons.join(), /aucun relevé PayPal/); assert.match(r.du_dit, /^versements imprimés et pas arrivés au 31\/12 : 1/);
  assert.match(R({ air: [MAI, DEC], paypal: null }).du_raisons.join(), /aucun relevé PayPal lu/);
  // le délai vient de la configuration : le dernier jour couvert avant la clôture n'est plus une attente
  const d = delaiDe('airbnb'); inconnue(R({ air: [MAI, PAY(plus('2031-12-31', -d), 6000)] }), /délai de banque fini avant la clôture \(1\)/); assert.equal(R({ air: [MAI, PAY(plus('2031-12-31', 1 - d), 6000)] }).du, 6000); // inventé
});

test('crédit de la plateforme d\'un autre montant, sans versement en face, dans le délai : inconnue ; nom lu au libellé ou au classement', () => {
  for (const c of [CR('2031-12-30', 5998), CR('2031-12-30', 5998, null, 'VIR AIRBNB PAYMENTS'), CR('2031-12-31', 9000, 'airbnb', 'SANS NOM')]) inconnue(R({ air: [MAI, DEC], banque: [CMAI(), c] }), /d'un autre montant existe en banque/); // inventé
  // le crédit d'un autre versement reçu ne gêne pas ; un crédit étranger d'un autre montant non plus
  assert.equal(R({ air: [MAI, DEC, PAY('2031-12-29', 7000)], banque: [CMAI(), CR('2031-12-30', 7000), CR('2031-12-30', 123, null)] }).du, 6000); // inventé
  // deux crédits pour un seul versement reçu : le deuxième reste sans versement
  inconnue(R({ air: [MAI, DEC, PAY('2031-12-29', 7000)], banque: [CMAI(), CR('2031-12-30', 7000), CR('2031-12-31', 7000, null, 'AIRBNB')] }), /d'un autre montant/); // inventé
});

test('crédit de la plateforme sans versement en face, sans attente : somme donnée mais à prouver ; premiers jours de l\'exercice exclus', () => {
  let r = R({ banque: [CMAI(), CR('2031-08-02', 700)] }); assert.deepEqual([r.du, r.du_statut], [0, 'a-prouver']); assert.match(r.du_raisons.join(), /sans versement en face \(1\)/); // inventé
  r = R({ banque: [CMAI(), CR('2031-01-02', 700)] }); assert.equal(r.du_statut, 'lue'); // inventé
});

test('export sans aucun versement de l\'exercice, principal ou autre profil : inconnue, jamais 0', () => {
  inconnue(R({ air: [PAY('2030-05-16', 8500)], banque: [] }), /aucun versement de l'exercice lu/); // inventé
  inconnue(R({ autres: [EXPORT([PAY('2030-05-16', 100)], 'b')] }), /aucun versement de l'exercice lu/);
  inconnue(abritel({ abr: [], banque: [] }), /aucun versement de l'exercice lu/); inconnue(abritel({ abr: [AB('2030-06-01', 500)], banque: [] }), /aucun versement de l'exercice lu/);
});

test('crédité en janvier : toujours en attente au 31/12', () => { assert.equal(R({ air: [MAI, DEC], banque: [CMAI(), CR('2032-01-02', 6000)] }).du, 6000); assert.equal(abritel({ abr: [AB('2031-12-30', 500)], banque: [CR('2032-01-02', 500, 'abritel')] }).du, 500); }); // inventé

test('crédité avant le 31/12 : reçu, pas dans la somme due', () => { const r = R({ air: [MAI, DEC], banque: [CMAI(), CR('2031-12-31', 6000)] }); assert.deepEqual([r.du, r.du_statut, r.du_attente], [0, 'lue', []]); }); // inventé

test('introuvable alors que son délai est fini : non expliqué, somme inconnue, nombre dit, même avec une vraie attente', () => {
  inconnue(R({ banque: [] }), /délai de banque fini avant la clôture \(1\)/); inconnue(R({ air: [MAI, PAY('2031-06-16', 300), DEC], banque: [] }), /\(2\)/); // inventé
});

test('deux versements du même montant fin décembre, un seul crédit : inconnue, aucun choisi', () => inconnue(R({ air: [MAI, DEC, PAY('2031-12-30', 6000)], banque: [CMAI(), CR('2031-12-31', 6000)] }), /ambigu/)); // inventé

test('crédit peut-être rejeté, versement différent de ses lignes, sans date ou illisible : inconnue', () => {
  inconnue(R({ banque: [CMAI(), CR('2031-05-25', -8500, null, 'REJET AIRBNB')] }), /rejeté/); inconnue(R({ air: [MAI, PAY('2031-12-29', 6000, { verse: 6100 })] }), /somme de ses lignes/); // inventé
  inconnue(R({ air: [MAI, PAY(null, 6000)] }), /sans date ou illisible/); inconnue(R({ air: [MAI, PAY('2031-12-29', 6000, { illisible: 'montant' })] }), /illisible/); // inventé
  inconnue(abritel({ abr: [AB('2031-06-01', 500), AB('2031-12-30', null)], banque: [CR('2031-06-02', 500, 'abritel')] }), /illisible/);
});

test('versement négatif ou nul : inconnue, jamais déduit en silence', () => {
  for (const n of [-900, 0]) inconnue(R({ air: [MAI, DEC, PAY('2031-12-30', n)] }), /négatif ou nul/); // inventé
  inconnue(abritel({ abr: [AB('2031-12-30', 500), AB('2031-12-31', -200)], banque: [] }), /négatif ou nul/); // inventé
});

test('ligne de l\'export sans versement en face, ou reprise pas encore retenue : inconnue', () => {
  inconnue(R({ air: [[MAI[1]], MAI] }), /ligne de l'export sans versement/);
  const reprise = { date: '2031-12-30', devise: 'EUR', reference: 'H9', champs: { type: 'Ajustement', revenus_bruts: -300, montant_ligne: -300 } }; inconnue(R({ air: [[reprise], MAI] }), /ligne de l'export sans versement/); // inventé
});

test('séjour fini avant le 31/12 et versé en janvier : pas dans la somme due, le 418 est dit ; versements d\'un autre exercice ignorés', () => {
  const r = R({ air: [PAY('2030-12-20', 4000), MAI, PAY('2032-01-02', 6000)] }); assert.deepEqual([r.du, r.du_statut], [0, 'lue']); assert.match(r.du_dit, /compté au 418, pas ici.*exercice d'avant jamais arrivé/); // inventé
});

test('versement de fin décembre d\'avant, crédité en janvier : il explique ce crédit, qui ne prouve aucun versement de l\'exercice', () => {
  const r = R({ air: [PAY('2030-12-30', 4000), MAI], banque: [CR('2031-01-02', 4000), CMAI()] }); assert.deepEqual([r.du, r.du_statut], [0, 'lue']); // inventé
});

test('export absent, autre version, illisible, incomplet ou versements à prouver : inconnue ; une ligne à prouver qui ne touche pas les versements ne gêne pas', () => {
  inconnue(R({ jA: { version_code: 'x' } }), /autre version/); inconnue(R({ jA: { lignes: null } }), /illisible/); inconnue(R({ x: { airbnbPrincipal: null } }), /non lus/);
  for (const y of [{ fait: null, raison: 'export antérieur à la fin de l\'exercice' }, { fait: 'z', raison: 'versement à date vide' }]) inconnue(R({ jA: { a_prouver: [y] } }), /à prouver dans l'export/);
  assert.equal(R({ jA: { a_prouver: [{ fait: 'z', raison: 'annonce inconnue' }] } }).du, 0);
  const abr = [AB('2031-06-01', 500)], banque = [CR('2031-06-02', 500, 'abritel')];
  inconnue(abritel({ abr, banque, jB: { version_code: 'x' } }), /autre version/); inconnue(abritel({ abr, banque, jB: { a_prouver: [{ fait: 'z', raison: 'date de paiement absente' }] } }), /lignes à prouver/);
});

test('Abritel : date de tirage non imprimée = à prouver ; fichier daté d\'avant la fin de l\'exercice, sans date ou sans ligne = inconnue, un autre export récent n\'y change rien', () => {
  const abr = [AB('2031-06-01', 500), AB('2031-06-01', 200, { reservation: 'R2' }), AB('2031-06-01', 900, { bien: 'b2' }), AB('2031-12-30', 300)], banque = [CR('2031-06-02', 700, 'abritel'), CR('2031-06-03', 900, 'abritel')]; // inventé
  const r = abritel({ abr, banque }, 50); assert.deepEqual([r.du, r.ecart, r.du_statut, r.du_attente], [300, -250, 'a-prouver', [{ date: '2031-12-30', montant: 300 }]]); assert.match(r.du_raisons.join(), /date de tirage de l'export non imprimée/); // inventé
  const z = abritel({ abr: abr.slice(0, 3), banque }); assert.deepEqual([z.du, z.du_statut], [0, 'a-prouver']);
  for (const docs of [[{ modifie: '2031-12-31T20:00:00Z' }], [{ modifie: '2031-01-20T00:00:00Z' }, { modifie: '2031-10-01T00:00:00Z' }], [{ modifie: null }], [], [{ modifie: '2032-01-15T00:00:00Z' }, { modifie: '2031-12-10T00:00:00Z' }]]) inconnue(abritel({ abr, banque, jB: { docs } }), /avant la fin de l'exercice, ou sans date/);
  assert.equal(abritel({ abr, banque, jB: { docs: [{ modifie: '2032-01-15T00:00:00Z' }, { modifie: '2032-01-01T00:00:00Z' }] } }).du, 300); inconnue(abritel({ abr, banque, jB: { docs_sans_fait: 1 } }), /sans aucune ligne lue/); // inventé
  inconnue(abritel({ abr: [AB('2031-01-02', 500)], banque: [CR('2031-01-03', 500, 'abritel')] }), /exercice d'avant, non lu/);
});

test('Abritel, plusieurs biens : le crédit d\'un autre bien ne paie jamais le versement ; crédit sans bien réclamé par deux biens = inconnue ; sans bien lu, dit', () => {
  const abr = [AB('2031-06-01', 900), AB('2031-12-29', 500)], c = (date, montant, bien) => CR(date, montant, 'abritel', 'VIR abritel', bien); // inventé
  inconnue(abritel({ abr, banque: [c('2031-06-02', 900, 'b1'), c('2031-12-30', 500, 'b2')] }), /crédit du même montant existe en banque/); // inventé
  let r = abritel({ abr, banque: [c('2031-06-02', 900, 'b1'), c('2031-12-30', 500, 'b1')] }); assert.equal(r.du, 0); assert.doesNotMatch(r.du_raisons.join(), /sans bien lu/); // inventé
  r = abritel({ abr, banque: [c('2031-06-02', 900, 'b1'), c('2031-12-30', 500, null)] }); assert.deepEqual([r.du, r.du_statut], [0, 'a-prouver']); assert.match(r.du_raisons.join(), /sans bien lu/); // inventé
  // même montant, même jour, deux biens, chacun son crédit : payés tous les deux
  assert.equal(abritel({ abr: [...abr, AB('2031-12-29', 500, { bien: 'b2' })], banque: [c('2031-06-02', 900, 'b1'), c('2031-12-30', 500, 'b1'), c('2031-12-30', 500, 'b2')] }).du, 0); // inventé
  inconnue(abritel({ abr: [...abr, AB('2031-12-29', 500, { bien: 'b2' })], banque: [c('2031-06-02', 900, 'b1'), c('2031-12-30', 500, null)] }), /ambigu/); // inventé
});

test('deux profils Airbnb : versements contrôlés ensemble, attentes additionnées ; un profil non lu = inconnue', () => {
  const b = EXPORT([PAY('2031-06-16', 7000), PAY('2031-12-30', 2500)], 'b'), banque = [CMAI(), CR('2031-06-18', 7000)]; // inventé
  assert.equal(R({ air: [MAI, DEC], autres: [b], banque }).du, 8500); // inventé
  for (const autres of [null, [null], [b, []]]) inconnue(R({ autres, banque }), /autre profil/);
  // un crédit réclamé par les deux profils n'est donné à aucun
  inconnue(R({ autres: [EXPORT([PAY('2031-05-17', 8500)], 'b')] }), /ambigu/); // inventé
  inconnue(R({ autres: [EXPORT([PAY('2031-06-16', 7000), PAY(null, 100)], 'b')], banque }), /sans date/); // inventé
});

test('relevé PayPal avec un vrai trou et versement introuvable : inconnue ; sans versement introuvable, le trou ne gêne pas', () => {
  const air = [MAI, DEC], trou = (x) => PP([], { complet: false, ...x });
  const cas = [trou({ a_prouver: [{ fait: null, raison: 'relevé partiel : du … au …' }] }), trou({ a_prouver: [{ fait: 'r', raison: 'aucun versement Airbnb du même montant à cette date' }] }), trou({}), PP([], { version_code: 'x' }), PP([], { jeu_versements: 'autre' }), { cle: 'jP', valeur: null }, PP([RECU(1, 8500, null)]), PP([RECU(1, 8500, '2031-05-16'), RECU(1, 8500, '2031-05-17')])]; // inventé
  for (const paypal of cas) { inconnue(R({ air, paypal }), /introuvable en banque, et re[lç]/); assert.equal(R({ paypal }).du, 0); }
});

test('« pas retrouvé sur PayPal », écrit par le vrai jeu, n\'est pas un trou : l\'autre versement y est reçu, celui de fin décembre reste en attente', () => {
  const air = [MAI, DEC], v = EXPORT(air).filter(([, x]) => x.champs.type === 'Payout').map(([fait, x]) => ({ fait, date: x.date, montant: x.champs.verse }));
  const lu = { doc: ['doc:x', {}], faits: [['fait:paypal:1', { date: '2031-05-16', montant: 8500, devise: REGLES_PAYPAL.devise, reference: 'T1', champs: { etat: REGLES_PAYPAL.etat_versement, frais: 0, total: 8500 } }]], nombres: { operations: 1, hors_loyer: 0, illisibles: 0, ruptures: 0, hors_periode: 0, entrees_autres: 0, sorties: 0 } }; // inventé
  const { jeu } = jeuPaypal(AN, lu, { id: 'x', nom: 'x', modifie: null, du: '2031-01-01', au: '2031-12-31', tire: '2032-02-01' }, { cle: 'jA', valeur: { version_code: VERSION_AIRBNB, versements: v, a_prouver: [] } }, new Date('2032-02-02T00:00:00Z'));
  assert.equal(jeu[1].complet, false); assert.match(jeu[1].a_prouver[0].raison, /^pas retrouvé sur PayPal/);
  const r = R({ air, banque: [], paypal: { cle: jeu[0], valeur: jeu[1] } }); assert.deepEqual([r.du, r.du_statut, r.du_attente.length], [6000, 'a-prouver', 1]); // inventé
  // reçu sur PayPal en décembre : payé
  assert.equal(R({ air, banque: [], paypal: PP([RECU(1, 8500, '2031-05-16'), RECU(3, 6000, '2031-12-30')]) }).du, 0); // inventé
});

test('solde différent de la somme due, ou solde nul et somme due positive : écart affiché et compté, sans montant', () => {
  const nul = R({ air: [MAI, DEC] }, 0); assert.deepEqual([nul.solde, nul.du, nul.ecart], [0, 6000, -6000]); // inventé
  assert.equal(soldesDifferents(TOUS({ air: [MAI, DEC] }, {})), 1); assert.equal(soldesDifferents(TOUS({ air: [MAI, DEC] }, { airbnb: 6000 })), 0); assert.equal(soldesDifferents(TOUS({ banque: [] }, { airbnb: 5 })), 0); assert.ok(RAISONS.includes('plateformes-solde-different')); // inventé
});

test('banque incomplète ou classement absent : inconnue pour chaque plateforme, rien n\'est dit reçu ni en attente ; une autre réserve ne gêne pas', () => {
  for (const c of ['releve-manquant-ou-en-double', 'banque-non-controlee', 'lignes-illisibles', 'lignes-en-double', 'classement-en-double', 'classement-non-fourni', 'aucune-ligne-de-banque']) { assert.ok(RAISONS.includes(c)); const t = TOUS({ raisons: [c], abr: [AB('2031-06-01', 500)] }); for (const f of ['airbnb', 'abritel']) inconnue(t.find((r) => r.famille === f), /banque de l'exercice incomplète/); }
  assert.equal(R({ raisons: ['achats-de-decembre-non-lus'] }).du, 0); for (const x of [{ classement: null }, { banque: null }, { journal: null }]) inconnue(R({ x }), /banque/);
});

test('crédit du même montant classé ailleurs dans le délai : inconnue ; au-delà ou avant, l\'attente reste', () => {
  inconnue(R({ air: [MAI, DEC], banque: [CMAI(), CR('2031-12-30', 6000, null)] }), /peut-être mal classé/); // inventé
  assert.equal(R({ air: [MAI, DEC], banque: [CMAI(), CR('2031-12-28', 6000, null), CR('2032-01-02', 6000, null)] }).du, 6000); // inventé
});

test('sans cette plateforme : « aucun document lu », aucun code ; Booking : pas encore calculée, même avec un jeu ; gérants et conciergerie inchangés', () => {
  const t = TOUS({ air: null, sejoursDe: { cle: 'jK', valeur: { lignes: [], a_prouver: [] } } }, { [BK]: 700 }), avant = restesIntermediaires(COMPTES, { [COMPTES[BK]]: { solde: 700 } }, []); // inventé
  for (const f of ['airbnb', 'abritel']) inconnue(t.find((r) => r.famille === f), /^aucun document lu$/); inconnue(t.find((r) => r.famille === BK), /^pas encore calculée pour cette plateforme$/); assert.equal(soldesDifferents(t), 0);
  assert.equal(t.length, avant.length); t.forEach((r, i) => { for (const k of Object.keys(avant[i])) assert.deepEqual(r[k], avant[i][k]); assert.equal(Object.hasOwn(r, 'du'), ['airbnb', 'abritel', BK].includes(r.famille)); });
});

test('autre ordre, autre exercice : même résultat', () => {
  const o = () => E({ air: [MAI, DEC, PAY('2031-12-30', 2500)], abr: [AB('2031-06-01', 500), AB('2031-12-30', 300)], banque: [CMAI(), CR('2031-06-02', 500, 'abritel')] }), restes = restesIntermediaires(COMPTES, {}, []), a = o(), attendu = avecSommesDues(restes, a); // inventé
  const b = { ...a, airbnbPrincipal: [...a.airbnbPrincipal].reverse(), classement: [...a.classement].reverse(), banque: [...a.banque].reverse(), jeux: { ...a.jeux, abritel: { ...a.jeux.abritel, valeur: { ...a.jeux.abritel.valeur, lignes: [...a.jeux.abritel.valeur.lignes].reverse() } } } };
  assert.equal(attendu.find((r) => r.famille === 'airbnb').du, 8500); assert.deepEqual(avecSommesDues(restes, b), attendu); // inventé
  const c = JSON.parse(JSON.stringify(a).replaceAll('2032-', '2040-').replaceAll('2031-', '2039-')), d = avecSommesDues(restes, { ...c, an: 2039 }); assert.deepEqual(d.map((r) => [r.famille, r.du]), attendu.map((r) => [r.famille, r.du]));
});

test('le journal reçu n\'est pas modifié par ce calcul : écritures, soldes et réserves intacts', () => {
  const journal = { raisons: [{ code: 'achats-de-decembre-non-lus' }], ecritures: [{ source: 'x', lignes: [{ compte: COMPTES.airbnb, debit: 500, credit: 0 }] }], balance: { [COMPTES.airbnb]: { solde: 500 } } }, copie = JSON.parse(JSON.stringify(journal)); // inventé
  assert.equal(R({ air: [MAI, DEC], x: { journal } }, 500).ecart, -5500); assert.deepEqual(journal, copie); // inventé
});

test('panne : entrée de forme inattendue = « calcul impossible » pour cette plateforme, jamais une exception', () => {
  inconnue(R({ x: { airbnbPrincipal: [null] } }), /^calcul impossible$/); inconnue(abritel({ abr: [null] }), /^calcul impossible$/);
});
