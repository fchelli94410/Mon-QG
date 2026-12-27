// Lot A77rb (24/12/2026, étape 77) : régularisations Abritel payées dans l'exercice pour un séjour fini avant l'exercice précédent.
// Un essai au moins par cas et par panne de docs/lancements/LOT-A77rb.json. Séjours, biens, dates et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresPlateformes } from '../compta/preuves/journal-plateformes.js';
import { lettrageLmnp } from '../compta/preuves/lettrage-lmnp.js';
import { VERSION_ABRITEL } from '../compta/faits/abritel.js';
import { VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { VERSION_TAXE_TVA } from '../compta/faits/taxe-tva.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, PLAN = req('../config/plan-comptable-lmnp.json').recettes, AN = 2031, [N1, N2] = Object.keys(PLAN), LOYER = PLAN[N2].compte, KB = LMNP.intermediaires.abritel;
const BIENS = [{ id: 'b1', nom: N1, type: 'bien' }, { id: 'b2', nom: N2, type: 'bien' }];
const B = (fait, brut, frais, x = {}) => ({ fait, bien: 'b2', mois: '2031-04', date: '2031-04-02', reservation: `R${fait}`, brut, frais, paiement: brut - (frais || 0), ...x });
const FB = (l, arrivee, depart, x = {}) => [l.fait, { champs: { statut: 'Réservée', colonnes_taxe: 'impots_retenus', impots_retenus: 0, arrivee, depart, ...x } }];
const V = ['5 mars 2027', '9 mars 2027'], C = ['1 avril 2031', '4 avril 2031']; // séjour ancien, séjour de l'exercice
/** lignes : [ligne, arrivée, départ, champs du fait] ; connus : séjours du jeu « nuits » */
function E(lignes, { connus = [], ...x } = {}) {
  const abritel = lignes.map(([l]) => l);
  return { an: AN, comptes: LMNP.intermediaires, biensConnus: BIENS, liasseFraiche: true, sejoursARecevoir: { an: AN, sejours: [], causes: [] }, od: [], classement: [], banque: [], piecesDebits: [], ouvertures: [{ compte: '408100', debit: 0, credit: 700 }],
    taxeTva: { cle: 'jT', valeur: { version_code: VERSION_TAXE_TVA, a_prouver_706: [], taxe_dans_706: [], cles_jeux: { abritel: 'jB' }, taxe_sejour: [{ bien: 'b2', plateforme: 'abritel', statut: 'plateforme' }] } }, jeux: { airbnb: null, abritel: { cle: 'jB', valeur: { version_code: VERSION_ABRITEL, lignes: abritel, a_prouver: [] } }, 'booking-saint-maurice': null },
    nuits: { cle: 'jN', valeur: { entrees: { airbnb: 'jA', abritel: ['jB'] }, biens: [{ bien: 'b2', mois: [{ reservations: connus }] }] } }, faits: new Map(lignes.map(([l, a, d, y]) => FB(l, a, d, y))), ...x };
}
const F = (lignes, x) => { const r = ecrituresPlateformes(E(lignes, x)); assert.equal(r.erreur, undefined); return r; };
const jambes = (r) => r.od.map((o) => o.lignes.map((l) => [l.compte, l.debit, l.credit])), fam = (r) => r.familles.find((f) => f.famille === 'abritel');
const ecarte = (r, re) => { assert.deepEqual(r.od, []); assert.equal(r.ecartees.length, 1); assert.match(r.ecartees[0].raison, re); };
const PRECEDENT = /^séjour entièrement de l'exercice précédent$/, connu = (l, arrivee, depart, x = {}) => ({ plateforme: 'abritel', code: l.reservation, arrivee, depart, ...x });

test('somme reprise pour un séjour ancien : loyer au débit, 467 au crédit, à la date de paiement ; à prouver avec sa raison', () => {
  const r = F([[B('a', -5000, 0), ...V]]), o = r.od[0]; assert.deepEqual(jambes(r), [[[KB, 0, 5000], [LOYER, 5000, 0]]]); assert.equal(o.date, '2031-04-02'); // inventé
  assert.ok(o.lignes.every((l) => l.statut === 'a-prouver' && /régularisation d'un séjour ancien, motif non lu/.test(l.raison)));
});

test('somme versée pour un séjour ancien : net au 467, commission au 622, loyer brut au crédit ; commission rendue : sens inverse, rien de compensé', () => {
  assert.deepEqual(jambes(F([[B('a', 4000, 400), ...V]])), [[[KB, 3600, 0], ['622620', 400, 0], [LOYER, 0, 4000]]]); // inventé
  assert.deepEqual(jambes(F([[B('a', -4000, -400), ...V]])), [[[KB, 0, 3600], ['622620', 0, 400], [LOYER, 4000, 0]]]); // inventé
});

test('reprise et versement le même jour avec un séjour de l\'exercice : trois écritures ; le 467 est soldé par le crédit et se lettre ; preuve du séjour inchangée ; payée en banque, la régularisation reste à prouver', () => {
  const s = B('c', 9000, 900), t = [[B('a', -5000, 0), ...V], [B('b', 4000, 400), ...V], [s, ...C]], connus = [connu(s, '2031-04-01', '2031-04-04')], net = 6700; // inventé
  const l = { compte: 'X', releve: 'r', rang: 1, date: '2031-04-03', montant: net, libelle: 'VIR abritel' }, classement = [{ id: 'X|r|1#0', compte: 'X', date: l.date, montant: net, regle: 'abritel', type: 'intermediaire', bien: 'b2', statut: 'classee', journal_ok: true }];
  const e = E(t, { connus, classement, banque: [l] }), r = ecrituresPlateformes(e); assert.equal(r.od.length, 3); assert.equal(new Set(r.od.map((o) => o.source)).size, 3);
  assert.equal(r.od.flatMap((o) => o.lignes).filter((y) => y.compte === KB).reduce((x, y) => x + y.debit - y.credit, 0), net);
  const du = (f) => r.od.find((o) => o.source.endsWith(`|${f}`)); assert.deepEqual([du('a').statut, du('b').statut, du('c').statut], ['a-prouver', 'a-prouver', 'reliee']);
  const ecritures = [...r.od, { source: 'X|r|1', date: l.date, piece: 'x', origine: 'banque', lignes: [{ compte: KB, debit: 0, credit: net }] }], c = lettrageLmnp({ ...e, journal: { ecritures, balance: { [KB]: { solde: 0 } }, raisons: [] }, airbnbPrincipal: null, airbnbAutres: [], paypal: null }).comptes.find((x) => x.compte === KB);
  assert.deepEqual([c.groupes.length, c.groupes[0].sources.length, c.sans_lettre.lignes], [1, 4, 0]);
});

test('séjour fini dans l\'exercice précédent : jamais écrit, positif ou négatif ; bornes du 1er janvier et du 2 janvier', () => {
  for (const m of [5000, -5000]) for (const d of ['1 janvier 2031', '20 décembre 2030', '2 janvier 2030']) ecarte(F([[B('a', m, 0), '29 décembre 2029', d]]), PRECEDENT);
  assert.equal(F([[B('a', 5000, 0), '29 décembre 2029', '1 janvier 2030']]).od.length, 1);
});

test('à-nouveaux avec un solde de tiers, ou non lus : ligne écartée avec sa raison ; compte soldé ou autre compte : écrite', () => {
  for (const compte of ['411000', '418100', '419100', '467030', '468700']) for (const [debit, credit] of [[10, 0], [0, 10]]) ecarte(F([[B('a', 4000, 0), ...V]], { ouvertures: [{ compte, debit, credit }] }), /séjour ancien.*dans les à-nouveaux/); // inventé
  for (const ouvertures of [null, undefined, 'x']) ecarte(F([[B('a', 4000, 0), ...V]], { ouvertures }), /séjour ancien.*à-nouveaux non lus/); // inventé
  assert.equal(F([[B('a', 4000, 0), ...V]], { ouvertures: [{ compte: '467030', debit: 10, credit: 10 }, { compte: '164000', debit: 0, credit: 10 }] }).od.length, 1); // inventé
});

test('dates absentes, illisibles, à l\'envers ou contradictoires : jamais une régularisation', () => {
  ecarte(F([[B('a', 4000, 0), null, '9 mars 2027']]), PRECEDENT); ecarte(F([[B('a', 4000, 0), '10 mars 2027', '9 mars 2027']]), PRECEDENT); // inventé
  const l = B('a', 4000, 0), r = F([[l, '5 mars 2027', 'x']]); assert.doesNotMatch(r.od[0].lignes[0].raison, /séjour ancien/); // inventé
  ecarte(F([[l, ...V]], { connus: [connu(l, '2027-03-05', '2027-03-09', { douteux: true })] }), PRECEDENT);
});

test('séjour à cheval sur l\'ouverture : partagé par nuits, jamais une régularisation', () => {
  const l = B('a', 4000, 0), r = F([[l, '29 décembre 2030', '4 janvier 2031']], { connus: [connu(l, '2030-12-29', '2031-01-04')] }); assert.match(r.od[0].lignes[0].raison, /partagé par nuits/); assert.doesNotMatch(r.od[0].lignes[0].raison, /séjour ancien/); assert.deepEqual([fam(r).brut_a_cheval, fam(r).brut_ecrit, fam(r).nuits_avant[0].brut], [0, 2000, 2000]); // inventé
});

test('raisons et totaux : pas de brut à cheval, famille incomplète ; doutes du paiement et de la taxe gardés', () => {
  const r = F([[B('a', 4000, 400), ...V, { taxe_illisible: true }]]), f = fam(r), x = r.od[0].lignes[0].raison; assert.deepEqual([f.brut_a_cheval, f.etat, f.ecrites, f.prouvees, f.brut_prouve], [0, 'incomplete', 1, 0, 0]); // inventé
  assert.ok(f.raisons.includes('régularisation d\'un séjour ancien, motif non lu')); assert.match(x, /à rapprocher de la banque/); assert.match(x, /taxe de séjour peut-être comprise/); assert.doesNotMatch(x, /nuits d'un autre exercice|jeu « nuits »/);
});

test('les refus déjà connus l\'emportent ; fait illisible : écartée, jamais une exception', () => {
  ecarte(F([[B('a', 4000, 400, { paiement: 1 }), ...V]]), /différent du paiement/); ecarte(F([[B('a', 'x', 0), ...V]]), /montant illisible/); ecarte(F([[B('a', 4000, 0, { bien: 'zz' }), ...V]]), /compte de loyer/); // inventé
  const l = B('a', 4000, 0); assert.ok(F([[l, ...V], [l, ...V]]).od.length === 0); ecarte(F([[l, ...V]], { faits: new Map() }), /introuvable/); // inventé
});

test('même réservation reprise puis reversée : une écriture et une source par ligne', () => {
  const r = F([[B('a', -4000, 0, { reservation: 'R' }), ...V], [B('b', 4000, 0, { reservation: 'R' }), ...V]]); assert.deepEqual(r.od.map((o) => o.source), [`plateforme|${AN}|a`, `plateforme|${AN}|b`]); // inventé
});

test('Airbnb, séjour ancien : toujours écarté', () => {
  const l = { fait: 'a', bien: 'b1', mois: '2031-03', date: '2031-03-08', reservation: 'R', type: 'Réservation', brut: 4000, frais: 0 }; // inventé
  const r = F([], { jeux: { airbnb: { cle: 'jA', valeur: { version_code: VERSION_AIRBNB, lignes: [l], a_prouver: [] } }, abritel: null, 'booking-saint-maurice': null }, faits: new Map([['a', { champs: { montant_ligne: 4000, colonnes_taxe: '', debut: '2027-03-05', fin: '2027-03-09' } }]]) }); ecarte(r, PRECEDENT); // inventé
});

test('autre exercice, autre personne : année et comptes de l\'entrée', () => {
  const l = B('a', -4000, 0, { date: '2034-04-02' }), r = ecrituresPlateformes({ ...E([[l, '1 mars 2032', '4 mars 2032']]), an: 2034, sejoursARecevoir: { an: 2034, sejours: [], causes: [] }, comptes: { ...LMNP.intermediaires, abritel: '467999' } }); // inventé
  assert.deepEqual(jambes(r), [[['467999', 0, 4000], [LOYER, 4000, 0]]]); // inventé
});
