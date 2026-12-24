// Lot A26j-3 (24/12/2026, étape 26) : loyers et commissions Abritel et Booking prouvés par leur versement en banque.
// Un test au moins par cas de docs/lancements/LOT-A26j-3.json. Séjours, biens, dates et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { CONFIG_PLATEFORMES, ecrituresPlateformes } from '../compta/preuves/journal-plateformes.js';
import { exportsAutresProfils } from '../compta/preuves/journal-autre-profil.js';
import { versementsAirbnb } from '../compta/preuves/versements-airbnb.js';
import { jugePaiements, reglesCredits } from '../compta/preuves/versements-banque.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { casesDuJournal } from '../compta/preuves/cases-lmnp.js';
import { VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { VERSION_ABRITEL } from '../compta/faits/abritel.js';
import { depuisRapportTaxe } from '../compta/faits/taxe-releves.js';
import { VERSION_TAXE_TVA } from '../compta/faits/taxe-tva.js';
import { lecteurFacture } from '../compta/faits/factures.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, PLAN = req('../config/plan-comptable-lmnp.json').recettes, AN = 2031, BK = 'booking-saint-maurice';
const DELAI = req('../config/intermediaires.json').sources.find((s) => s.id === 'abritel').banque.apresJours, CFG = req('../config/taxe-tva.json').taxeSejour.plateformes.booking;
const [N1, N2] = Object.keys(PLAN), C1 = PLAN[N1].compte, C2 = PLAN[N2].compte, KA = LMNP.intermediaires.abritel, KB = LMNP.intermediaires[BK];
const jour = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10), MOIS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ');
const long = (d) => (d ? `${+d.slice(8)} ${MOIS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : null);
/** ligne Abritel : fait, code, date de paiement, arrivée, départ, brut, frais, champs du fait et de la ligne */
const A = (fait, code, date, arrivee, depart, brut, frais, x = {}, l = {}) => ({ l: { fait, bien: 'b2', mois: date.slice(0, 7), date, reservation: code, brut, frais, paiement: brut - frais, ...l }, f: { champs: { statut: 'Réservée', arrivee: long(arrivee), depart: long(depart), colonnes_taxe: 'impots_retenus', impots_retenus: null, ...x } }, arrivee, depart });
const CR = (regle, date, montant, bien, x = {}) => ({ id: `X|${regle}|${date}|${montant}#0`, compte: 'X', date, montant, regle, type: 'intermediaire', pcg: null, bien, statut: 'classee', journal_ok: true, ...x });
/** séjour d'un récapitulatif Booking ; brut = hors taxe, retenu = commission et frais */
const V = (reference, arrivee, depart, date, versement, brut, retenu, x = {}) => [`f-${reference}-${versement}`, { reference, devise: 'EUR', date, montant: brut + 210, champs: { versement, arrivee, depart, taxe: -210, commission: -retenu, frais: 0, net: brut - retenu, ...CFG.attendu, ...x } }]; // inventé
const REC = (bien, faits, x = {}) => ({ sorte: 'versements-booking', bien, doc: `doc-${bien}-${faits.length ? faits[0][0] : ''}`, illisible: null, faits, ...x });
const K = (doc, periode, ventes, commission) => ({ doc, bien: 'b1', periode, montants: { ventes, commission } });
const COUPLES = [{ bien: 'b2', plateforme: 'abritel', statut: 'plateforme' }, { bien: 'b1', plateforme: 'abritel', statut: 'plateforme' }, { bien: 'b1', plateforme: 'booking', statut: 'plateforme' }];
function E({ ab = [], fact = [], recap = [], credits = [], banque = [], taxe = {}, aProuver = [], nuits = [], x = {} } = {}) {
  const sejours = [...ab.filter((a) => a.arrivee && a.l.brut > 0).map((a) => ({ bien: a.l.bien, plateforme: 'abritel', code: a.l.reservation, arrivee: a.arrivee, depart: a.depart })), ...nuits];
  return { an: AN, comptes: LMNP.intermediaires, biensConnus: [{ id: 'b1', nom: N1, type: 'bien' }, { id: 'b2', nom: N2, type: 'bien' }], liasseFraiche: true, sejoursARecevoir: { an: AN, sejours: [], causes: [] }, od: [], piecesDebits: [], ouvertures: [],
    jeux: { airbnb: null, abritel: { cle: 'jB', valeur: { version_code: VERSION_ABRITEL, lignes: ab.map((a) => a.l), a_prouver: aProuver } }, [BK]: { cle: 'jK', valeur: { version_code: lecteurFacture('booking').version, lignes: fact, a_prouver: [], docs: fact.map((l) => ({ id: `i-${l.doc}`, doc: l.doc })) } } },
    nuits: { cle: 'jN', valeur: { entrees: { airbnb: null, abritel: ['jB'] }, biens: ['b1', 'b2'].map((bien) => ({ bien, mois: [{ reservations: sejours.filter((s) => s.bien === bien).map(({ bien: _b, ...s }) => s) }] })) } }, faits: new Map(ab.map((a) => [a.l.fait, a.f])),
    classement: credits, banque, taxeTva: { cle: 'jT', valeur: { version_code: VERSION_TAXE_TVA, a_prouver_706: [], taxe_dans_706: [], cles_jeux: { abritel: 'jB', [BK]: 'jK' }, taxe_sejour: COUPLES, ...taxe } }, versementsBooking: recap, ...x };
}
const R = (o) => { const r = ecrituresPlateformes(E(o)); assert.equal(r.erreur, undefined); return r; };
const de = (r, piece) => { const l = r.od.filter((o) => o.piece === piece); assert.equal(l.length, 1, piece); return l[0]; };
const oui = (r, piece) => { const o = de(r, piece); assert.deepEqual([o.statut, ...o.lignes.map((l) => [l.statut, l.raison])], ['reliee', ...o.lignes.map(() => ['reliee', null])]); };
const non = (r, piece, re) => { const o = de(r, piece); assert.equal(o.statut, 'a-prouver'); for (const l of o.lignes) { assert.equal(l.statut, 'a-prouver'); assert.match(String(l.raison), re); } };
const fam = (r, id) => r.familles.find((f) => f.famille === id);

// ---- Abritel
const A1 = A('a1', 'S1', '2031-05-16', '2031-05-12', '2031-05-15', 10000, 1500), A2 = A('a2', 'S2', '2031-05-16', '2031-05-10', '2031-05-12', 6000, 500), c1 = CR('abritel', '2031-05-18', 8500, 'b2'); // inventé
/** régularisation d'un séjour d'un ancien exercice : écartée du journal, comptée dans le versement */
const VIEUX = (fait, code, m) => A(fait, code, '2031-05-16', '2030-07-01', '2030-07-05', m, 0); // exercice précédent : toujours écarté (lot A77rb)

test('Abritel, un paiement, un crédit dans les jours de la configuration : trois jambes reliées ; bornes', () => {
  const r = R({ ab: [A1], credits: [c1] }); oui(r, 'S1'); assert.deepEqual(de(r, 'S1').lignes.map((l) => [l.compte, l.debit, l.credit]), [[KA, 8500, 0], ['622620', 1500, 0], [C2, 0, 10000]]); // inventé
  const f = fam(r, 'abritel'); assert.deepEqual([f.etat, f.ecrites, f.prouvees, f.brut_prouve], ['complete', 1, 1, 10000]); // inventé
  for (const n of [0, DELAI]) oui(R({ ab: [A1], credits: [CR('abritel', jour('2031-05-16', n), 8500, 'b2')] }), 'S1'); for (const n of [-1, DELAI + 1]) non(R({ ab: [A1], credits: [CR('abritel', jour('2031-05-16', n), 8500, 'b2')] }), 'S1', /introuvable au centime/); // inventé
});

test('Abritel, plusieurs lignes payées ensemble : la somme compte les lignes écartées du journal', () => {
  const ab = [A1, VIEUX('a8', 'V1', -700), VIEUX('a9', 'V2', 900)], r = R({ ab, credits: [CR('abritel', '2031-05-17', 8700, 'b2')] }); oui(r, 'S1'); assert.equal(r.od.length, 1); assert.equal(r.ecartees.length, 2); // inventé
  non(R({ ab, credits: [c1] }), 'S1', /introuvable/); const deux = R({ ab: [A1, A2], credits: [CR('abritel', '2031-05-17', 14000, 'b2')] }); oui(deux, 'S1'); oui(deux, 'S2'); // inventé
});

test('Abritel, deux biens payés le même jour : deux versements ; crédit d\'un autre bien ou sans bien : ne prouve rien', () => {
  const b1 = A('a3', 'S3', '2031-05-16', '2031-05-12', '2031-05-15', 10000, 1500, {}, { bien: 'b1' }), o = { ab: [A1, b1] }; // inventé
  let r = R({ ...o, credits: [c1, CR('abritel', '2031-05-18', 8500, 'b1')] }); oui(r, 'S1'); oui(r, 'S3'); r = R({ ...o, credits: [c1] }); oui(r, 'S1'); non(r, 'S3', /introuvable/); // inventé
  non(R({ ab: [A1], credits: [{ ...c1, bien: null }] }), 'S1', /certitude/); non(R({ ...o, credits: [CR('abritel', '2031-05-18', 17000, 'b2')] }), 'S1', /introuvable/); // inventé
});

test('Abritel, crédit absent, en trop, partagé, incertain ou rejeté : à prouver', () => {
  for (const credits of [[], [CR('abritel', '2031-05-18', 8499, 'b2')], [{ ...c1, regle: 'perso' }]]) non(R({ ab: [A1], credits }), 'S1', /introuvable/); non(R({ ab: [A1], credits: [c1, CR('abritel', '2031-05-17', 8500, 'b2')] }), 'S1', /ambigu/); // inventé
  const jumeau = A('a4', 'S4', '2031-05-17', '2031-05-01', '2031-05-03', 9000, 500), r = R({ ab: [A1, jumeau], credits: [c1] }); non(r, 'S1', /ambigu/); non(r, 'S4', /ambigu/); // inventé
  for (const x of [{ statut: 'a-prouver' }, { journal_ok: false }, { id: 'X|r|1#1' }]) non(R({ ab: [A1], credits: [{ ...c1, ...x }] }), 'S1', /certitude/);
  const rejet = (libelle, date = '2031-05-20') => R({ ab: [A1], credits: [c1], banque: [{ compte: 'X', releve: 'r', rang: 3, date, montant: -8500, libelle }] }); non(rejet('REJET ABRITEL'), 'S1', /rejeté/); oui(rejet('ZORGLUB'), 'S1'); oui(rejet('REJET ABRITEL', '2031-05-02'), 'S1'); // inventé
});

test('Abritel, crédit des premiers jours de janvier : à prouver ; après la fenêtre d\'un versement d\'avant : relié', () => {
  const s = (d) => A('a5', 'S5', d, '2031-01-01', '2031-01-02', 10000, 1500), o = (d, c) => R({ ab: [s(d)], credits: [CR('abritel', c, 8500, 'b2')] }); // inventé
  non(o('2031-01-02', jour('2030-12-31', DELAI)), 'S5', /début d'année/); oui(o('2031-01-02', jour('2030-12-31', DELAI + 1)), 'S5');
});

test('Abritel, annulée payée, statut inconnu, déduction négative, brut négatif, dates illisibles, même ligne deux fois : à prouver', () => {
  for (const statut of ['Annulée', 'Zorglub', null]) non(R({ ab: [A('a1', 'S1', '2031-05-16', '2031-05-12', '2031-05-15', 10000, 1500, { statut })], credits: [c1] }), 'S1', /nature non lue/); // inventé
  non(R({ ab: [A('a1', 'S1', '2031-05-16', '2031-05-12', '2031-05-15', 8000, -500)], credits: [c1] }), 'S1', /signe/); non(R({ ab: [A('a1', 'S1', '2031-05-16', '2031-05-12', '2031-05-15', 10000, 1500, { arrivee: 'x' })], credits: [c1] }), 'S1', /signe du montant ou dates/); // inventé
  non(R({ ab: [A('a1', 'S1', '2031-05-16', '2031-05-12', '2031-05-15', -500, 0), A2], credits: [CR('abritel', '2031-05-18', 5000, 'b2')] }), 'S1', /signe/); // inventé
  const r = R({ ab: [A1, A('a6', 'S1', '2031-06-16', '2031-05-12', '2031-05-15', 10000, 1500)], credits: [c1, CR('abritel', '2031-06-17', 8500, 'b2')] }); assert.equal(r.od.length, 2); for (const o of r.od) assert.match(o.lignes[0].raison, /deux lignes/); // inventé
});

test('Abritel, somme reprise : le séjour visé reste à prouver ; sans séjour connu, tous ; séjour d\'un ancien exercice : sans effet', () => {
  const autre = A('a7', 'S7', '2031-07-02', '2031-06-28', '2031-07-01', 7000, 700), rep = (code, x = {}) => A('r1', code, '2031-07-02', '2031-05-12', '2031-05-15', -2000, 0, x), credits = [c1, CR('abritel', '2031-07-03', 4300, 'b2')]; // inventé
  let r = R({ ab: [A1, autre, rep('S1')], credits }); const s1 = r.od.filter((o) => o.piece === 'S1'); assert.equal(s1.length, 2); for (const o of s1) assert.equal(o.statut, 'a-prouver'); assert.ok(s1.some((o) => /^somme reprise ensuite/.test(o.lignes[0].raison))); oui(r, 'S7');
  r = R({ ab: [A1, autre, rep('SX')], credits }); for (const c of ['S1', 'S7']) non(r, c, /séjour visé non lu/); r = R({ ab: [A1, VIEUX('a8', 'V1', -700)], credits: [CR('abritel', '2031-05-17', 7800, 'b2')] }); oui(r, 'S1'); // inventé
  const borne = (depart) => R({ ab: [A1, A('r1', 'SX', '2031-07-02', '2030-12-28', depart, -2000, 0), autre], credits }); oui(borne('2031-01-01'), 'S1'); non(borne('2031-01-02'), 'S1', /séjour visé non lu/); // inventé
  non(R({ ab: [A1, autre, A('r1', 'SX', '2031-07-02', null, null, -2000, 0)], credits }), 'S1', /séjour visé non lu/); // inventé
});

test('Abritel, lignes à prouver dans le jeu : aucune ligne prouvée', () => {
  const r = R({ ab: [A1], credits: [c1], aProuver: [{ fait: 'z', raison: 'propriété inconnue' }] }); non(r, 'S1', /somme de chaque versement non sûre/); assert.equal(fam(r, 'abritel').prouvees, 0);
});

test('Abritel, taxe : couple « plateforme » du même export exigé, même si la colonne est vide ou à zéro', () => {
  const c = COUPLES[0];
  for (const taxe of [{ version_code: 'vieux' }, { cles_jeux: { abritel: 'autre' } }, { cles_jeux: null }, { taxe_sejour: [] }, { taxe_sejour: [c, c] }, { taxe_sejour: [{ ...c, statut: 'a-prouver' }] }, { taxe_sejour: [{ ...c, bien: 'b1' }] }, { a_prouver_706: null }, { taxe_dans_706: [{ bien: 'b2', plateforme: 'abritel', montant: 1 }] }, ...[{ fait: 'a1', raison: 'x' }, { fait: null, raison: 'S1 : non lu' }, { fait: null, raison: 'non lu' }, { fait: 'absent', raison: 'non lu' }].map((x) => ({ a_prouver_706: [{ bien: 'b2', plateforme: 'abritel', ...x }] }))]) non(R({ ab: [A1], credits: [c1], taxe }), 'S1', /^taxe de séjour peut-être comprise/);
  for (const x of [{ fait: null, raison: 'S9 : non lu' }, { fait: 'a1', raison: 'x', bien: 'b1' }, { fait: 'a1', raison: 'x', plateforme: 'airbnb' }]) oui(R({ ab: [A1], credits: [c1], taxe: { a_prouver_706: [{ bien: 'b2', plateforme: 'abritel', ...x }] } }), 'S1');
  non(R({ ab: [A1], credits: [c1], x: { taxeTva: null } }), 'S1', /taxe de séjour/); for (const n of [0, 210]) oui(R({ ab: [A('a1', 'S1', '2031-05-16', '2031-05-12', '2031-05-15', 10000, 1500, { impots_retenus: n })], credits: [c1] }), 'S1'); // inventé
});

test('Abritel, séjour payé en deux fois : la réserve de taxe du vrai jeu « taxe-tva », rangée sur un seul paiement, touche les deux', () => {
  const essai = (ret, versee) => {
    const ab = [A('p1', 'S1', '2031-05-10', '2031-05-12', '2031-05-20', 3000, 300, { impots_retenus: 0 }), A('p2', 'S1', '2031-05-25', '2031-05-12', '2031-05-20', 7000, 700, { impots_retenus: ret }), A('p3', 'S3', '2031-06-10', '2031-06-12', '2031-06-14', 5000, 100)], aProuver = []; // inventé
    const fait = (a) => [a.l.fait, { reference: a.l.reservation, devise: 'EUR', date: a.l.date, champs: { ...a.f.champs, propriete: 'P2', brut: a.l.brut, deductions: a.l.frais, paiement: a.l.paiement } }];
    const sejour = (n, code, arrivee, depart, nuits, t) => [n, { reference: code, devise: 'EUR', champs: { arrivee, depart, nuits, propriete: 'P2', juridiction: 'J', vous_envoyee: 0, vous_versee: 0, devise_locale: 'EUR', envoyee: t, versee: t } }], rapport = (an, faits) => ({ sorte: 'R', doc: `r${an}`, modifie: `${an + 1}-02-01`, illisible: null, faits });
    const ctx = { an: AN, pieces: [rapport(AN, [sejour('x1', 'S1', '2031-05-12', '2031-05-20', 8, versee), sejour('x3', 'S3', '2031-06-12', '2031-06-14', 2, 200)]), rapport(AN - 1, [sejour('x0', 'S0', '2030-05-12', '2030-05-14', 2, 100)])], exports: { abritel: { lignes: ab.map((a) => a.l), a_prouver: [], faits: Object.fromEntries(ab.map(fait)) } }, // inventé
      lecture: { proprietes: { P2: 'b2' }, devise: 'EUR', statutsAbritel: { 'Réservée': 'ok' }, codes_postaux: { Z: 'b2' } }, nuits: [{ sorte: 'annuel', plateforme: 'abritel', faits: [['n', { reference: 'Z', champs: { nuits: 10, sejours: 2 } }]] }], aProuver706: (bien, plateforme, f, raison) => aProuver.push({ bien, plateforme, fait: f, raison }) };
    const couple = depuisRapportTaxe({ id: 'b2' }, 'abritel', { releve: 'R', jeu: 'abritel' }, ctx); assert.equal(couple.statut, 'plateforme', couple.raison); assert.ok(aProuver.some((x) => x.fait === 'p1') && !aProuver.some((x) => x.fait === 'p2'));
    const r = R({ ab: ab.slice(0, 2).concat(A('p4', 'S4', '2031-07-10', '2031-07-12', '2031-07-14', 5000, 1000)), credits: [CR('abritel', '2031-05-12', 2700, 'b2'), CR('abritel', '2031-05-27', 6300, 'b2'), CR('abritel', '2031-07-11', 4000, 'b2')], taxe: { taxe_sejour: [couple], a_prouver_706: aProuver.filter((x) => x.fait === 'p1') } }); // inventé
    const s1 = r.od.filter((o) => o.piece === 'S1'); assert.equal(s1.length, 2); for (const o of s1) assert.match(String(o.lignes[0].raison), /^taxe de séjour peut-être comprise/); oui(r, 'S4');
  };
  essai(0, 200); essai(500, 200); // inventé
});

// ---- Booking
const F6 = K('d6', '2031-06', 30000, 4500), V1 = V('K1', '2031-06-10', '2031-06-12', '2031-06-13', 'p1', 18000, 2700), V2 = V('K2', '2031-06-20', '2031-06-22', '2031-06-24', 'p2', 12000, 1800); // inventé
const B1 = CR('booking', '2031-06-14', 15300, 'b1'), B2 = CR('booking', '2031-06-25', 10200, 'b1'), BON = { fact: [F6], recap: [REC('b1', [V1, V2])], credits: [B1, B2] }; // inventé

test('Booking, facture égale aux séjours partis dans le mois, chaque versement payé : trois jambes reliées', () => {
  const r = R(BON); oui(r, 'd6'); assert.deepEqual(de(r, 'd6').lignes.map((l) => [l.compte, l.debit, l.credit]), [[KB, 25500, 0], ['622620', 4500, 0], [C1, 0, 30000]]); const f = fam(r, BK); assert.deepEqual([f.prouvees, f.brut_prouve, f.etat], [1, 30000, 'incomplete']); // inventé
  oui(R({ ...BON, recap: [REC('b1', [V1]), REC('b1', [V2])] }), 'd6'); // récapitulatifs de plusieurs mois
});

test('Booking, commission différente de quelques centimes : loyer relié, commission et net à prouver ; la case ne compte que le loyer', () => {
  const r = R({ ...BON, fact: [K('d6', '2031-06', 30000, 4502)] }), o = de(r, 'd6'); assert.equal(o.statut, 'a-prouver'); assert.deepEqual(o.lignes.map((l) => l.statut), ['a-prouver', 'a-prouver', 'reliee']); assert.match(o.lignes[1].raison, /^commission de la facture différente/); assert.equal(o.lignes[2].raison, null); // inventé
  const f = fam(r, BK); assert.deepEqual([f.prouvees, f.brut_prouve], [0, 30000]); // inventé
  const j = journalLmnp({ an: AN, banque: [], classement: [], cfgClassement: { prets: [], quotesParts: {}, regles: [] }, cfg: LMNP, verdicts: {}, releves: [], od: [], odPlateformes: r.od, biensQuotePart: [], tableaux: [], lus: {}, pieces: [], biensConnus: [] }); assert.equal(j.erreur, undefined);
  const c = casesDuJournal({ journal: j, regles: req('../config/liasse_is.json').resultat, cases: ['218', '242'], attente: LMNP.attente }).cases; assert.deepEqual([c['218'].total, c['218'].prouve, c['242'].total, c['242'].prouve], [30000, 30000, 4502, 0]); // inventé
});

test('Booking, ventes différentes, séjour en trop ou en moins, aucun récapitulatif, pièce illisible ou vide : rien de prouvé', () => {
  for (const fact of [[K('d6', '2031-06', 30001, 4500)], [K('d6', '2031-06', 30420, 4500)]]) non(R({ ...BON, fact }), 'd6', /ventes de la facture différentes/); non(R({ ...BON, recap: [REC('b1', [V1])] }), 'd6', /ventes de la facture différentes/); // inventé
  for (const recap of [[], null, [REC('b2', [V1, V2])]]) non(R({ ...BON, recap }), 'd6', /aucun récapitulatif/); for (const p of [REC('b1', []), REC('b1', [V('K9', '2031-07-01', '2031-07-02', '2031-07-04', 'p9', 9000, 900)], { illisible: 'x' })]) non(R({ ...BON, recap: [REC('b1', [V1, V2]), p] }), 'd6', /illisible ou vide/); // inventé
  non(R({ ...BON, fact: [K('d7', '2031-07', 30000, 4500)] }), 'd7', /aucun séjour parti/); non(R({ ...BON, recap: [REC('b1', [V1, V2, V('K3', '2031-06-01', null, '2031-06-24', 'p3', 5000, 500)])] }), 'd6', /dates d'un séjour illisibles/); // inventé
});

test('Booking, un versement qui couvre deux mois : payé en entier, chaque séjour dans son mois', () => {
  const v3 = V('K3', '2031-06-28', '2031-07-01', '2031-07-02', 'p3', 9000, 900), v2 = V('K2', '2031-06-28', '2031-06-30', '2031-07-02', 'p3', 12000, 1800), o = { fact: [F6, K('d7', '2031-07', 9000, 900)], recap: [REC('b1', [V1, v2, v3])] }; // inventé
  let r = R({ ...o, credits: [B1, CR('booking', '2031-07-03', 18300, 'b1')] }); oui(r, 'd6'); oui(r, 'd7'); r = R({ ...o, credits: [B1, CR('booking', '2031-07-03', 10200, 'b1')] }); for (const d of ['d6', 'd7']) non(r, d, /introuvable/); // inventé
});

test('Booking, versement introuvable, ambigu, incertain, rejeté ou d\'un autre exercice : la facture entière à prouver', () => {
  non(R({ ...BON, credits: [B1] }), 'd6', /introuvable/); non(R({ ...BON, credits: [B1, B2, CR('booking', '2031-06-26', 10200, 'b1')] }), 'd6', /ambigu/); non(R({ ...BON, credits: [B1, { ...B2, statut: 'a-prouver' }] }), 'd6', /certitude/); // inventé
  non(R({ ...BON, banque: [{ compte: 'X', releve: 'r', rang: 1, date: '2031-06-27', montant: -10200, libelle: 'REJET BOOKING.COM' }] }), 'd6', /rejeté/); // inventé
  non(R({ fact: [K('dD', '2031-12', 18000, 2700)], recap: [REC('b1', [V('KD', '2031-12-28', '2031-12-30', '2032-01-02', 'p1', 18000, 2700)])], credits: [CR('booking', '2032-01-03', 15300, 'b1')] }), 'dD', /hors de l'exercice/); // inventé
});

test('Booking, taxe absente ou à zéro, type ou statut hors liste, réservation deux fois ou sous deux biens, signe, net faux : à prouver', () => {
  const avec = (x, re) => non(R({ ...BON, recap: [REC('b1', [V('K1', '2031-06-10', '2031-06-12', '2031-06-13', 'p1', 18000, 2700, x), V2])] }), 'd6', re); // inventé
  avec({ taxe: null }, /taxe de séjour absente/); avec({ taxe: 0 }, /taxe de séjour imprimée à zéro/); avec({ taxe: 210 }, /positive/); avec({ type: 'Zorglub' }, /hors de la liste/); avec({ statut: 'annulé' }, /hors de la liste/); avec({ statut_paiement: 'x' }, /hors de la liste/); avec({ commission: 2700 }, /signe/); avec({ net: 15200 }, /net imprimé différent/); // inventé
  non(R({ ...BON, recap: [REC('b1', [V(null, '2031-06-10', '2031-06-12', '2031-06-13', 'p1', 18000, 2700), V2])] }), 'd6', /sans numéro/); non(R({ ...BON, recap: [REC('b1', [V1, V2, V('K4', '2031-06-01', '2031-06-02', '2031-06-13', 'p1', 0, 0)])] }), 'd6', /nul ou négatif/); // inventé
  non(R({ ...BON, recap: [REC('b1', [V1, V2, V('K1', '2031-06-10', '2031-06-12', '2031-06-13', 'p5', 100, 10)])] }), 'd6', /même numéro/); non(R({ ...BON, recap: [REC('b1', [V1, V2]), REC('b2', [V('K1', '2031-08-10', '2031-08-12', '2031-08-13', 'p6', 100, 10)])] }), 'd6', /sous deux biens/); // inventé
});

test('Booking, taxe : couple pas « plateforme », jeu absent, périmé ou calculé sur d\'autres factures : à prouver', () => {
  const c = COUPLES[2]; for (const taxe of [{ version_code: 'vieux' }, { cles_jeux: { [BK]: 'autre' } }, { taxe_sejour: [] }, { taxe_sejour: [{ ...c, statut: 'a-prouver' }] }, { taxe_sejour: [c, c] }, { a_prouver_706: [{ bien: 'b1', plateforme: 'booking', fait: 'autre', raison: 'x' }] }]) non(R({ ...BON, taxe }), 'd6', /^taxe non lue sur la facture$/); non(R({ ...BON, x: { taxeTva: null } }), 'd6', /taxe non lue/);
});

test('Booking, séjour à cheval sur l\'exercice d\'avant, vu par le jeu « nuits » ou par le récapitulatif ; crédit de début janvier', () => {
  const f = [K('d1', '2031-01', 18000, 2700)], v = (a, d, p) => [REC('b1', [V('K1', a, d, p, 'p1', 18000, 2700)])], cr = (d) => [CR('booking', d, 15300, 'b1')]; // inventé
  let r = R({ fact: f, recap: v('2030-12-29', '2031-01-02', '2031-01-14'), credits: cr('2031-01-15') }); non(r, 'd1', /^nuits d'un autre exercice/); assert.equal(fam(r, BK).brut_a_cheval, 18000); // inventé
  r = R({ fact: f, recap: v('2031-01-10', '2031-01-12', '2031-01-14'), credits: cr('2031-01-15'), nuits: [{ bien: 'b1', plateforme: 'booking', code: 'K1', arrivee: '2030-12-29', depart: '2031-01-02' }] }); non(r, 'd1', /^nuits d'un autre exercice/);
  non(R({ fact: f, recap: v('2031-01-01', '2031-01-02', '2031-01-03'), credits: cr('2031-01-05') }), 'd1', /début d'année/); oui(R({ fact: f, recap: v('2031-01-10', '2031-01-12', '2031-01-14'), credits: cr('2031-01-15') }), 'd1');
});

test('Booking, crédits d\'un autre bien ignorés ; deux crédits et deux versements du même montant : reliés', () => {
  const v2 = V('K2', '2031-06-13', '2031-06-15', '2031-06-16', 'p2', 18000, 2700), o = { fact: [K('d6', '2031-06', 36000, 5400)], recap: [REC('b1', [V1, v2])] }, b = CR('booking', '2031-06-17', 15300, 'b1'); // inventé
  oui(R({ ...o, credits: [B1, b] }), 'd6'); non(R({ ...o, credits: [B1, { ...b, bien: 'b2' }] }), 'd6', /ambigu|introuvable/); oui(R({ ...BON, credits: [B1, B2, { ...B1, bien: 'b2' }] }), 'd6');
});

// ---- Airbnb : remarques de la relecture du lot A26j-2
test('Airbnb, PayPal et versement jumeau sans paiement : à prouver ; jumeau payé en banque, sur PayPal, loin ou d\'un autre montant : relié', () => {
  const v = (cle, date, montant = 8500) => ({ cle, date, montant, somme: montant, vide: false, illisible: false }), un = v('v1', '2031-05-16'), j = (tous, credits = [], recus = [['v1', 8500]]) => jugePaiements({ an: AN, tous, credits, rejets: [], delai: 5, recus: new Map(recus) })(un); // inventé
  assert.equal(j([un]), null); for (const d of ['2031-05-14', '2031-05-21', null]) assert.match(j([un, v('v2', d)]), /reçu PayPal ambigu/); assert.equal(j([un, v('v2', '2031-05-22')]), null); assert.equal(j([un, v('v2', '2031-05-16', 8400)]), null); // inventé
  assert.equal(j([un, v('v2', '2031-05-17')], [], [['v1', 8500], ['v2', 8500]]), null); assert.equal(j([un, v('v2', '2031-05-20')], [{ date: '2031-05-23', montant: 8500, bien: null, sur: true }]), null); // inventé
});

test('Airbnb, export d\'un autre profil tiré avant la fin de l\'exercice ou trop tôt après : non lu', () => {
  const autres = [{ bien: 'b2', releve: 'rel' }], faits = [['k', { date: '2031-06-20', champs: { type: 'Payout', verse: 100 } }], ['l', { date: '2031-06-20', champs: { type: 'Réservation', debut: '2031-06-15', fin: '2031-06-18' } }]], p = (j) => [{ sorte: 'rel', bien: 'b2', doc: 'd', jour: j, illisible: null, faits }];
  for (const j of ['2031-08-01', '2031-12-31', null, '2032-01-02']) assert.equal(exportsAutresProfils(AN, autres, p(j)), null, String(j)); assert.deepEqual(exportsAutresProfils(AN, autres, p('2032-02-01')), [faits]);
});

test('Airbnb, réservation au net négatif, brut nul ou illisible : somme reprise, le séjour visé reste à prouver', () => {
  const pay = (n, date, verse) => [`fait:airbnb:${'a'.repeat(64)}:o${n}:v`, { date, devise: 'EUR', champs: { type: 'Payout', verse } }], lig = (n, date, ref, brut, net) => [`fait:airbnb:${'a'.repeat(64)}:o${n}:v`, { date, devise: 'EUR', reference: ref, champs: { type: 'Réservation', statut: 'Ancien voyageur', debut: '2031-05-12', fin: '2031-05-15', revenus_bruts: brut, frais_service: 0, montant_ligne: net } }];
  for (const brut of [0, null, -2000]) { const l = versementsAirbnb([pay(1, '2031-05-16', 8500), lig(2, '2031-05-16', 'H1', 8500, 8500), pay(3, '2031-06-16', -2000), lig(4, '2031-06-16', 'H1', brut, -2000)], 'EUR').lignes; assert.ok(l[0].doutes.some((d) => /^somme reprise ensuite/.test(d)), String(brut)); } // inventé
});

// ---- ensemble
test('montants et soldes : le statut change, jamais un montant ; ordre des lignes sans effet ; réglages dans l\'empreinte', () => {
  const o = { ab: [A1, A2], ...BON, credits: [B1, B2, CR('abritel', '2031-05-17', 14000, 'b2')] }, nu = (r) => r.od.map((x) => [x.source, x.date, x.lignes.map((l) => [l.compte, l.debit, l.credit])]), plein = R(o), vide = R({ ...o, credits: [], recap: [] }); // inventé
  assert.deepEqual(nu(plein), nu(vide)); assert.notDeepEqual(plein.od, vide.od); const r = R({ ab: [A2, A1], fact: [F6], recap: [REC('b1', [V2, V1])], credits: [...o.credits].reverse() }); assert.deepEqual(r.od, plein.od); assert.deepEqual(R(o), plein);
  assert.match(JSON.stringify(CONFIG_PLATEFORMES), /by_booking/); for (const id of ['airbnb', 'abritel', BK]) assert.ok(reglesCredits(id).length);
  const e = E(o); e.jeux.airbnb = { cle: 'jA', valeur: { version_code: VERSION_AIRBNB, lignes: [], a_prouver: [] } }; e.nuits.valeur.entrees.airbnb = 'jA'; assert.deepEqual(ecrituresPlateformes(e).od, plein.od);
});
