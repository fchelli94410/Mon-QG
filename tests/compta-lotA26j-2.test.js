// Lot A26j-2 (24/12/2026, étape 26) : loyers et commissions Airbnb du profil principal prouvés par leur versement, en banque ou sur PayPal.
// Un test au moins par cas de docs/lancements/LOT-A26j-2.json. Séjours, biens, dates et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresPlateformes } from '../compta/preuves/journal-plateformes.js';
import { exportsAutresProfils } from '../compta/preuves/journal-autre-profil.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { casesDuJournal } from '../compta/preuves/cases-lmnp.js';
import { VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { VERSION_ABRITEL } from '../compta/faits/abritel.js';
import { VERSION_PAYPAL } from '../compta/faits/paypal.js';
import { VERSION_TAXE_TVA } from '../compta/faits/taxe-tva.js';
import { lecteurFacture } from '../compta/faits/factures.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, PLAN = req('../config/plan-comptable-lmnp.json').recettes, AN = 2031;
const DELAI = req('../config/intermediaires.json').sources.find((s) => s.id === 'airbnb').banque.apresJours;
const [N1, N2] = Object.keys(PLAN), C1 = PLAN[N1].compte, KA = LMNP.intermediaires.airbnb, REPRISE = 'Régularisation de la résolution', BK = 'booking-saint-maurice';
const cle = (n, d = 'a') => `fait:airbnb:${d.repeat(64)}:o${n}:v`, jour = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** versement : [date, lignes, montant imprimé] ; ligne : [code, début, fin, brut, frais, champs] */
const PAY = (date, lignes, verse = lignes.reduce((t, l) => t + l[3] - (l[4] || 0), 0)) => [{ date, devise: 'EUR', champs: { type: 'Payout', verse } }, ...lignes.map(([code, debut, fin, brut, frais, x = {}]) => ({ date, devise: 'EUR', reference: code, champs: { type: 'Réservation', statut: 'Ancien voyageur', debut, fin, revenus_bruts: brut, frais_service: frais, montant_ligne: brut - (frais || 0), colonnes_taxe: 'taxes_reversees', taxes_reversees: 120, ...x } }))];
const EXPORT = (v, d) => v.flat().map((x, i) => [cle(i + 1, d), x]).reverse(); // la base ne rend pas l'ordre du texte
const CR = (date, montant, x = {}) => ({ id: `X|${date}|${montant}#0`, compte: 'X', date, montant, regle: 'airbnb', type: 'intermediaire', pcg: null, bien: null, statut: 'classee', journal_ok: true, ...x });
const S1 = ['H1', '2031-05-12', '2031-05-15', 10000, 1500], S2 = ['H2', '2031-05-15', '2031-05-17', 7000, 1000], P1 = PAY('2031-05-16', [S1]), B1 = CR('2031-05-18', 8500); // inventé
/** entrée complète ; le jeu « airbnb » reprend les lignes de l'export finies dans l'exercice, comme compta/faits/airbnb.js */
function E({ air = [P1], banque = [B1], autres = [], paypal = null, taxe = {}, douteux = [], x = {} } = {}) {
  const principal = EXPORT(air), lus = principal.filter(([, v]) => v.champs.type !== 'Payout' && String(v.champs.fin).startsWith(`${AN}`) && Number.isInteger(v.champs.revenus_bruts));
  const lignes = lus.map(([fait, v]) => ({ fait, bien: 'b1', date: v.champs.fin, reservation: v.reference, type: v.champs.type, brut: v.champs.revenus_bruts, frais: v.champs.frais_service }));
  const sejours = lus.filter(([, v]) => v.champs.type === 'Réservation').map(([, v]) => ({ plateforme: 'airbnb', code: v.reference, arrivee: v.champs.debut, depart: v.champs.fin, douteux: douteux.includes(v.reference) }));
  return { an: AN, comptes: LMNP.intermediaires, biensConnus: [{ id: 'b1', nom: N1, type: 'bien' }, { id: 'b2', nom: N2, type: 'bien' }], liasseFraiche: true, sejoursARecevoir: { an: AN, sejours: [], causes: [] }, od: [], piecesDebits: [], ouvertures: [],
    jeux: { airbnb: { cle: 'jA', valeur: { version_code: VERSION_AIRBNB, lignes, a_prouver: [] } }, abritel: null, [BK]: null }, nuits: { cle: 'jN', valeur: { entrees: { airbnb: 'jA', abritel: [] }, biens: [{ bien: 'b1', mois: [{ reservations: sejours }] }] } }, faits: new Map(principal),
    classement: banque, banque: [], airbnbPrincipal: principal, airbnbAutres: autres, paypal, taxeTva: { cle: 'jT', valeur: { version_code: VERSION_TAXE_TVA, a_prouver_706: [], taxe_dans_706: [], cles_jeux: { airbnb: 'jA' }, taxe_sejour: [{ bien: 'b1', plateforme: 'airbnb', statut: 'plateforme' }], ...taxe } }, ...x };
}
const R = (o) => { const r = ecrituresPlateformes(E(o)); assert.equal(r.erreur, undefined); return r; };
const de = (r, code) => { const l = r.od.filter((o) => o.piece === code); assert.equal(l.length, 1, code); assert.equal(new Set([l[0].statut, ...l[0].lignes.map((y) => y.statut)]).size, 1); return l[0]; };
const statut = (r, code) => de(r, code).statut, raison = (r, code) => String(de(r, code).lignes[0].raison), fam = (r, id = 'airbnb') => r.familles.find((f) => f.famille === id);
const non = (r, code, re) => { assert.equal(statut(r, code), 'a-prouver'); assert.match(raison(r, code), re); };
const PP = (versements, x = {}) => ({ cle: 'jP', valeur: { version_code: VERSION_PAYPAL, complet: true, a_prouver: [], jeu_versements: 'jA', versements, ...x } });
const RECU = (n, montant) => ({ fait: cle(n), recu: `r${n}`, date: '2031-05-16', montant });

test('un versement, un crédit dans les jours de la configuration : trois jambes reliées, sans raison ; bornes de la fenêtre', () => {
  const r = R(); assert.deepEqual(de(r, 'H1').lignes.map((l) => [l.compte, l.debit, l.credit, l.statut, l.raison]), [[KA, 8500, 0, 'reliee', null], ['622620', 1500, 0, 'reliee', null], [C1, 0, 10000, 'reliee', null]]); // inventé
  const f = fam(r); assert.deepEqual([f.etat, f.lignes, f.ecrites, f.prouvees, f.brut_prouve], ['complete', 1, 1, 1, 10000]); // inventé
  for (const n of [0, DELAI]) assert.equal(statut(R({ banque: [CR(jour('2031-05-16', n), 8500)] }), 'H1'), 'reliee'); for (const n of [-1, DELAI + 1]) non(R({ banque: [CR(jour('2031-05-16', n), 8500)] }), 'H1', /introuvable au centime/); // inventé
  for (const m of [8499, 8501]) non(R({ banque: [CR('2031-05-18', m)] }), 'H1', /à rapprocher de la banque : versement introuvable/); // inventé
});

test('versement de plusieurs lignes : toutes reliées ; différent de la somme, vide, sans date, illisible, ligne sans versement : à prouver', () => {
  const r = R({ air: [PAY('2031-05-16', [S1, S2])], banque: [CR('2031-05-18', 14500)] }); for (const c of ['H1', 'H2']) assert.equal(statut(r, c), 'reliee'); assert.equal(fam(r).brut_prouve, 17000); // inventé
  non(R({ air: [PAY('2031-05-16', [S1], 8400)], banque: [CR('2031-05-18', 8400)] }), 'H1', /différent de la somme/); // inventé
  const [p, l] = P1; for (const y of [{ ...p, date: null }, { ...p, champs: { type: 'Payout', verse: null } }, { ...p, devise: 'USD' }, { ...p, champs: { ...p.champs, illisible: 'montant' } }]) non(R({ air: [[y, l]] }), 'H1', /absent, sans date ou illisible/);
  non(R({ air: [[l], PAY('2031-06-01', [S2])] }), 'H1', /versement absent/);
});

test('PayPal : jeu complet sur le même export, lignes reliées ; absent, incomplet, autre version, autre export, autre montant : à prouver', () => {
  const o = (paypal) => ({ air: [PAY('2031-05-16', [S1, S2])], banque: [], paypal }), bon = R(o(PP([RECU(1, 14500)]))); for (const c of ['H1', 'H2']) assert.equal(statut(bon, c), 'reliee'); // inventé
  for (const p of [null, { cle: 'x', valeur: null }, PP([RECU(1, 14500)], { complet: false }), PP([RECU(1, 14500)], { version_code: 'vieux' }), PP([RECU(1, 14500)], { jeu_versements: 'autre' }), PP('illisible'), PP([null, RECU(9, 14500)])]) non(R(o(p)), 'H1', /introuvable au centime/); // inventé
  non(R(o(PP([RECU(1, 14400)]))), 'H1', /différent du versement/); // inventé
});

test('PayPal et banque à la fois : à prouver, et l\'autre versement du même montant aussi', () => {
  non(R({ paypal: PP([RECU(1, 8500)]) }), 'H1', /PayPal et en banque/); // inventé
  const r = R({ air: [P1, PAY('2031-05-17', [['H3', '2031-05-15', '2031-05-17', 10000, 1500]])], paypal: PP([RECU(1, 8500)]) }); non(r, 'H1', /PayPal et en banque/); non(r, 'H3', /ambigu/); // inventé
  non(R({ air: [P1, PAY('2031-05-17', [['H3', '2031-05-15', '2031-05-17', 10000, 1500]])], banque: [B1, CR('2031-05-19', 8500)], paypal: PP([RECU(1, 8500)]) }), 'H3', /ambigu/); // inventé
});

const JUMEAU = (code, date) => PAY(date, [[code, '2031-05-10', '2031-05-12', 10000, 1500]]); // inventé
test('mêmes montants : autant de crédits que de versements, chacun à sa place : reliés ; sinon ambigu', () => {
  const air = [P1, JUMEAU('H3', '2031-05-19')]; let r = R({ air, banque: [CR('2031-05-20', 8500), CR('2031-05-19', 8500)] }); for (const c of ['H1', 'H3']) assert.equal(statut(r, c), 'reliee'); // inventé
  for (const banque of [[CR('2031-05-20', 8500)], [CR('2031-05-19', 8500), CR('2031-05-20', 8500), CR('2031-05-21', 8500)]]) { r = R({ air, banque }); for (const c of ['H1', 'H3']) non(r, c, /ambigu/); } // inventé
  non(R({ banque: [B1, CR('2031-05-19', 8500)] }), 'H1', /ambigu/); // inventé
  // deux crédits avant le deuxième versement : pas d'appariement possible pour lui
  r = R({ air, banque: [CR('2031-05-17', 8500), CR('2031-05-18', 8500), CR('2031-05-20', 8500)] }); non(r, 'H1', /ambigu/); r = R({ air, banque: [CR('2031-05-17', 8500), CR('2031-05-18', 8500)] }); non(r, 'H1', /ambigu/); non(r, 'H3', /introuvable/); // inventé
  // de proche en proche : trois versements, trois crédits ; il en manque un : aucun
  const trois = [P1, JUMEAU('H3', '2031-05-20'), JUMEAU('H4', '2031-05-24')], b3 = [CR('2031-05-21', 8500), CR('2031-05-25', 8500), CR('2031-05-29', 8500)]; r = R({ air: trois, banque: b3 }); for (const c of ['H1', 'H3', 'H4']) assert.equal(statut(r, c), 'reliee'); // inventé
  r = R({ air: trois, banque: b3.slice(0, 2) }); for (const c of ['H1', 'H3', 'H4']) non(r, c, /ambigu/);
});

test('autre profil : son versement du même montant compte ; déclaré et non lu : à prouver ; aucun déclaré : profil principal seul', () => {
  const lui = (date) => EXPORT([PAY(date, [['Z1', '2031-05-12', '2031-05-14', 9500, 1000]])], 'b'); non(R({ autres: [lui('2031-05-17')] }), 'H1', /ambigu/); assert.equal(statut(R({ autres: [lui('2031-05-01')] }), 'H1'), 'reliee'); // inventé
  assert.equal(statut(R({ autres: [lui('2031-05-17')], banque: [B1, CR('2031-05-19', 8500)] }), 'H1'), 'reliee'); // inventé
  const r = R({ air: [P1, JUMEAU('H3', '2031-05-17')], autres: [lui('2031-05-17')], banque: [B1, CR('2031-05-19', 8500)] }); for (const c of ['H1', 'H3']) non(r, c, /ambigu/); // inventé
  for (const autres of [null, [[]], [null]]) non(R({ x: { airbnbAutres: autres } }), 'H1', /autre profil non lus/); non(R({ x: { airbnbPrincipal: null } }), 'H1', /export non lus/);
});

test('exports des autres profils : le plus récent de chacun ; absent, illisible, vide ou deux du même jour : null', () => {
  const autres = [{ bien: 'b2', releve: 'rel' }], p = (doc, j, x = {}) => ({ sorte: 'rel', bien: 'b2', doc, jour: j, illisible: null, faits: FX(doc), ...x }), FX = (doc) => [[doc, { date: '2031-05-16', champs: { type: 'Réservation', debut: '2031-05-12' } }]]; // lot A26j-3 : export à lire assez tard
  assert.deepEqual(exportsAutresProfils(AN, autres, [p('d1', '2032-01-20'), p('d2', '2032-02-01'), p('d3', '2032-03-01', { sorte: 'autre' })]), [FX('d2')]); assert.deepEqual(exportsAutresProfils(AN, [], []), []); assert.equal(exportsAutresProfils(AN, autres, [p('d1', '2032-01-20'), p('d1', '2032-01-20')]).length, 1);
  for (const l of [[], [p('d1', '2032-01-20', { illisible: 'x' })], [p('d1', '2032-01-20', { faits: [] })], [p('d1', '2032-01-20'), p('d2', '2032-01-20')]]) assert.equal(exportsAutresProfils(AN, autres, l), null);
});

test('payé après la clôture ou versement d\'un autre exercice : à prouver', () => {
  const s = ['H9', '2031-12-26', '2031-12-29', 10000, 1500]; non(R({ air: [PAY('2031-12-30', [s])], banque: [] }), 'H9', /introuvable/); non(R({ air: [PAY('2032-01-02', [s])], banque: [CR('2032-01-03', 8500)] }), 'H9', /hors de l'exercice/); // inventé
});

test('crédit pas classé avec certitude, découpé, classé ailleurs ou rejeté : à prouver ; crédit d\'un centime : ignoré', () => {
  for (const x of [{ statut: 'a-prouver' }, { journal_ok: false }, { id: 'X|r|1#1' }]) non(R({ banque: [CR('2031-05-18', 8500, x)] }), 'H1', /certitude/); non(R({ banque: [CR('2031-05-18', 8500, { regle: 'perso' })] }), 'H1', /introuvable/); // inventé
  const rejet = (date, montant, libelle = 'REJET AIRBNB PAYMENTS') => R({ x: { banque: [{ compte: 'X', releve: 'r', rang: 9, date, montant, libelle }] } }); // inventé
  non(rejet('2031-05-25', -8500), 'H1', /rejeté/); for (const a of [['2031-05-10', -8500], ['2031-05-25', -8400], ['2031-05-25', -8500, 'ZORGLUB']]) assert.equal(statut(rejet(...a), 'H1'), 'reliee'); // inventé
  assert.equal(statut(R({ banque: [B1, CR('2031-05-17', 1)] }), 'H1'), 'reliee');
});

test('autre versement illisible : même montant sans date, ou montant illisible près du crédit : à prouver', () => {
  const p = (date, verse) => [{ date, devise: 'EUR', champs: { type: 'Payout', verse } }]; for (const y of [p(null, 8500), p('2031-05-15', null), p(null, null)]) non(R({ air: [P1, y] }), 'H1', /ambigu/); // inventé
  for (const y of [p(null, 8400), p('2031-02-15', null)]) assert.equal(statut(R({ air: [P1, y] }), 'H1'), 'reliee'); // inventé
});

test('taxe de séjour : levée seulement par le jeu « taxe-tva » du même export, couple unique « plateforme »', () => {
  const c = { bien: 'b1', plateforme: 'airbnb', statut: 'plateforme' };
  for (const taxe of [{ version_code: 'vieux' }, { cles_jeux: { airbnb: 'autre' } }, { cles_jeux: null }, { taxe_sejour: [] }, { taxe_sejour: null }, { taxe_sejour: [c, c] }, { taxe_sejour: [{ ...c, statut: 'a-prouver' }] }, { taxe_sejour: [{ ...c, bien: 'b2' }] }, { taxe_sejour: [{ ...c, plateforme: 'abritel' }] }]) { const r = R({ taxe }); non(r, 'H1', /^taxe de séjour peut-être/); assert.equal(fam(r).etat, 'incomplete'); }
  non(R({ x: { taxeTva: null } }), 'H1', /taxe de séjour/); non(R({ air: [PAY('2031-05-16', [[...S1, { taxe_illisible: 'taxes_reversees' }]])] }), 'H1', /taxe de séjour/);
});

test('séjour annulé, dates contradictoires, à cheval, inconnu du jeu nuits : jamais levés par le paiement', () => {
  non(R({ air: [PAY('2031-05-16', [[...S1, { statut: 'Annulée par le voyageur' }]])] }), 'H1', /^nature non lue/); non(R({ douteux: ['H1'] }), 'H1', /^dates du séjour contradictoires/);
  non(R({ air: [PAY('2031-01-03', [['H1', '2030-12-05', '2031-01-03', 10000, 1500]])], banque: [CR('2031-01-05', 8500)] }), 'H1', /^nuits d'un autre exercice/); // 29 nuits : jamais partagé (inventé)
  const e = E(); e.nuits.valeur.biens = []; const r = ecrituresPlateformes(e); non(r, 'H1', /^séjour annulé ou dates/);
});

test('somme reprise : à prouver, et le séjour de même numéro aussi, même dans un autre versement ou exercice, montant illisible compris', () => {
  const rep = (code, date = '2031-05-16', x = {}) => [code, S1[1], S1[2], -2000, null, { type: REPRISE, ...x }]; // inventé
  let r = R({ air: [PAY('2031-05-16', [S1, S2]), PAY('2031-05-28', [['H5', '2031-05-20', '2031-05-22', 6000, 500], rep('H1')])], banque: [CR('2031-05-18', 14500), CR('2031-05-29', 3500)] }); // inventé
  const h1 = r.od.filter((o) => o.piece === 'H1'); assert.equal(h1.length, 2); for (const o of h1) assert.equal(o.statut, 'a-prouver'); assert.ok(h1.some((o) => /^somme reprise ensuite/.test(o.lignes[0].raison))); assert.ok(h1.some((o) => /^nature non lue/.test(o.lignes[0].raison)));
  for (const c of ['H2', 'H5']) assert.equal(statut(r, c), 'reliee'); assert.equal(fam(r).brut_prouve, 13000); // inventé
  for (const x of [{}, { montant_ligne: null, revenus_bruts: null }, { type: 'Type nouveau' }, { type: 'Réservation' }]) { r = R({ air: [P1, PAY('2032-02-03', [['H1', S1[1], '2032-02-01', -2000, null, { type: REPRISE, ...x }]])] }); non(r, 'H1', /^somme reprise ensuite/); } // inventé
  for (const code of [null, 'HX']) non(R({ air: [P1, PAY('2032-02-03', [[code, S1[1], '2032-02-01', -2000, null, { type: REPRISE }]])] }), 'H1', /^somme reprise par la plateforme, séjour visé non lu/); // inventé
});

test('signe ou dates inattendus, résolution positive, ligne en double, montant de ligne absent : à prouver', () => {
  for (const [s, m] of [[['H1', S1[1], S1[2], 5000, -700], 5700], [['H1', S1[2], S1[2], 10000, 1500], 8500]]) non(R({ air: [PAY('2031-05-16', [s])], banque: [CR('2031-05-18', m)] }), 'H1', /signe de la commission ou dates/); // inventé
  non(R({ air: [PAY('2031-05-16', [['H1', S1[1], S1[2], 0, 300], S2])], banque: [CR('2031-05-18', 5700)] }), 'H1', /signe/); non(R({ air: [PAY('2031-05-16', [[S1[0], S1[1], S1[2], 3000, null, { type: 'Versement de résolution' }]])], banque: [CR('2031-05-18', 3000)] }), 'H1', /loyer ou indemnité/); // inventé
  const r = R({ air: [P1, PAY('2031-06-16', [S1])], banque: [B1, CR('2031-06-17', 8500)] }); assert.equal(r.od.length, 2); for (const o of r.od) assert.match(o.lignes[0].raison, /deux lignes/); // inventé
  non(R({ air: [PAY('2031-05-16', [[...S1, { montant_ligne: null }]])] }), 'H1', /illisible.*non imprimé/);
});

test('Abritel et Booking : sans dates ni récapitulatif lus : à prouver, avec la raison', () => {
  const l = { fait: 'b', bien: 'b2', date: '2031-04-02', reservation: 'RB', brut: 8000, frais: 800, paiement: 7200 }, e = E(); // inventé
  e.jeux.abritel = { cle: 'jB', valeur: { version_code: VERSION_ABRITEL, lignes: [l], a_prouver: [] } }; e.nuits.valeur.entrees.abritel = ['jB']; e.nuits.valeur.biens.push({ bien: 'b2', mois: [{ reservations: [{ plateforme: 'abritel', code: 'RB', arrivee: '2031-04-01', depart: '2031-04-04' }] }] }); e.faits.set('b', { champs: { colonnes_taxe: 'impots_retenus', impots_retenus: 90 } });
  e.jeux[BK] = { cle: 'jK', valeur: { version_code: lecteurFacture('booking').version, lignes: [{ doc: 'd1', bien: 'b1', periode: '2031-12', montants: { ventes: 20000, commission: 3000 } }], a_prouver: [], docs: [{ id: 'i1', doc: 'd1' }] } }; e.classement.push(CR('2031-04-02', 7200, { regle: 'abritel' })); // inventé
  const r = ecrituresPlateformes(e); non(r, 'RB', /^relevé de la plateforme, versement à rapprocher de la banque : .*nature non lue.*taxe de séjour peut-être comprise dans le brut$/); assert.equal(raison(r, 'd1'), 'relevé de la plateforme, versement à rapprocher de la banque : aucun récapitulatif de versements lu pour ce bien ; somme retenue par la plateforme non prouvée égale à la commission ; taxe non lue sur la facture'); // lot A26j-3
  assert.equal(statut(r, 'H1'), 'reliee'); for (const f of ['abritel', BK]) assert.deepEqual([fam(r, f).prouvees, fam(r, f).brut_prouve], [0, 0]);
});

test('mêmes entrées dans un autre ordre : même résultat', () => {
  const o = { air: [P1, JUMEAU('H3', '2031-05-19')], banque: [CR('2031-05-20', 8500), CR('2031-05-19', 8500)] }, a = E(o), b = E(o); b.classement.reverse(); b.airbnbPrincipal.reverse(); b.jeux.airbnb.valeur.lignes.reverse(); assert.deepEqual(ecrituresPlateformes(b).od, ecrituresPlateformes(a).od); // inventé
});

test('du module aux cases : loyer et commission prouvés comptés dans 218 et 242, le reste à prouver, mêmes soldes qu\'avant', () => {
  const od = R({ air: [P1, PAY('2031-06-20', [S2])] }).od, l = { compte: 'A', releve: 'r1', rang: 1, date: '2031-05-18', montant: 8500, libelle: 'AIRBNB' }, cfg = { ...LMNP, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'A' } } }; // inventé
  const j = journalLmnp({ an: AN, banque: [l], classement: [{ ...CR(l.date, 8500), id: 'A|r1|1#0', compte: 'A', regle: 'p', date_achat: null }], cfgClassement: { prets: [], quotesParts: {}, regles: [{ id: 'p', categorie: { type: 'intermediaire', source: 'airbnb' } }] }, cfg, ouvertures: null, biensQuotePart: [], od: [], odPlateformes: od }); // inventé
  assert.equal(j.controles.equilibre, true); assert.equal(j.balance[C1].solde, -17000); const c = casesDuJournal({ journal: j, regles: req('../config/liasse_is.json').resultat, cases: LMNP.cases_journal, attente: LMNP.attente }).cases; // inventé
  assert.deepEqual([c['218'].total, c['218'].prouve], [17000, 10000]); assert.deepEqual([c['242'].total, c['242'].prouve], [2500, 1500]); // inventé
});
