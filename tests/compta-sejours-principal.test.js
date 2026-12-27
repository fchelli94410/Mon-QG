// Lot sejours-principal-1 (27/12/2026) : séjour du profil principal (Airbnb, Abritel) commencé avant le 1er janvier et fini dans l'exercice,
// partagé par nuits (choix lmnp-sejours-a-cheval). Cas : docs/lancements/LOT-sejours-principal-1.json. Séjours, biens et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresPlateformes, restesIntermediaires } from '../compta/preuves/journal-plateformes.js';
import { lettrageLmnp } from '../compta/preuves/lettrage-lmnp.js';
import { avecSommesDues } from '../compta/preuves/somme-due-plateformes.js';
import { VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { VERSION_ABRITEL } from '../compta/faits/abritel.js';
import { VERSION_TAXE_TVA } from '../compta/faits/taxe-tva.js';
import { lecteurFacture } from '../compta/faits/factures.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, PLAN = req('../config/plan-comptable-lmnp.json').recettes, AN = 2031;
const [N1, N2] = Object.keys(PLAN), C1 = PLAN[N1].compte, C2 = PLAN[N2].compte, BK = 'booking-saint-maurice', { airbnb: KA, abritel: KB } = LMNP.intermediaires, REPRISE = 'Régularisation de la résolution';
const PART = 'séjour partagé par nuits : la part des nuits d\'avant reste au compte de la plateforme, à prouver', PAYE_AVANT = 'séjour partagé par nuits, versement daté d\'avant l\'exercice : la part d\'avant ou celle de l\'exercice reste au compte de la plateforme, selon la date du crédit en banque, à prouver';
const AUTRES = 'séjour partagé par nuits : autre versement d\'un exercice précédent non lu', ENTIER = /nuits d'un autre exercice comprises/;
const PAY = (date, lignes) => [{ date, devise: 'EUR', champs: { type: 'Payout', verse: lignes.reduce((t, l) => t + l[3] - (l[4] || 0), 0) } }, ...lignes.map(([code, debut, fin, brut, frais, x = {}]) => ({ date, devise: 'EUR', reference: code, champs: { type: 'Réservation', statut: 'Ancien voyageur', debut, fin, revenus_bruts: brut, frais_service: frais, montant_ligne: brut - (frais || 0), colonnes_taxe: 'taxes_reversees', taxes_reversees: 120, ...x } }))]; // inventé
const EXPORT = (v) => v.flat().map((x, i) => [`fait:airbnb:${'a'.repeat(64)}:o${i + 1}:v`, x]).reverse(); // la base ne rend pas l'ordre du texte
const CR = (date, montant, regle = 'airbnb') => ({ id: `X|${date}|${montant}#0`, compte: 'X', date, montant, regle, type: 'intermediaire', pcg: null, bien: null, statut: 'classee', journal_ok: true });
/** ligne Abritel : [code, date de paiement, arrivée, départ, brut, frais, champs] ; dates du séjour en toutes lettres dans l'export */
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'], lettres = (d) => `${Number(d.slice(8))} ${MOIS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
const SEJ = (plateforme, code, arrivee, depart, bien, x = {}) => ({ bien, s: { plateforme, code, arrivee, depart, ...x } });
/** entrée complète ; nuits : séjours du jeu « nuits » à la place de ceux des lignes */
function E({ air = [], abritel = [], booking = [], banque = [], nuits, taxe = {}, x = {} } = {}) {
  const principal = EXPORT(air), lus = principal.filter(([, v]) => v.champs.type !== 'Payout' && String(v.champs.fin).startsWith(`${AN}`));
  const lA = lus.map(([fait, v]) => ({ fait, bien: 'b1', date: v.champs.fin, reservation: v.reference, type: v.champs.type, brut: v.champs.revenus_bruts, frais: v.champs.frais_service }));
  const lB = abritel.map(([reservation, date, , , brut, frais], i) => ({ fait: `ab${i}`, bien: 'b2', date, reservation, brut, frais, paiement: brut - (frais || 0) }));
  const fB = abritel.map(([, , arrivee, depart, , , c = {}], i) => [`ab${i}`, { champs: { statut: 'Réservée', colonnes_taxe: 'impots_retenus', impots_retenus: 0, arrivee: lettres(arrivee), depart: lettres(depart), ...c } }]);
  const connus = nuits || [...lus.filter(([, v]) => v.champs.type === 'Réservation').map(([, v]) => SEJ('airbnb', v.reference, v.champs.debut, v.champs.fin, 'b1')), ...abritel.map(([c, , a, d]) => SEJ('abritel', c, a, d, 'b2'))];
  return { an: AN, comptes: LMNP.intermediaires, biensConnus: [{ id: 'b1', nom: N1, type: 'bien' }, { id: 'b2', nom: N2, type: 'bien' }], liasseFraiche: true, sejoursARecevoir: { an: AN, sejours: [], causes: [] }, od: [], piecesDebits: [], ouvertures: [],
    jeux: { airbnb: { cle: 'jA', valeur: { version_code: VERSION_AIRBNB, lignes: lA, a_prouver: [] } }, abritel: { cle: 'jB', valeur: { version_code: VERSION_ABRITEL, lignes: lB, a_prouver: [] } }, [BK]: { cle: 'jK', valeur: { version_code: lecteurFacture('booking').version, lignes: booking, a_prouver: [], docs: booking.map((l) => ({ id: `id-${l.doc}`, doc: l.doc })) } } },
    nuits: { cle: 'jN', valeur: { entrees: { airbnb: 'jA', abritel: ['jB'] }, biens: connus.map((c) => ({ bien: c.bien, mois: [{ reservations: [c.s] }] })) } }, faits: new Map([...principal, ...fB]),
    classement: banque, banque: [], airbnbPrincipal: principal, airbnbAutres: [], paypal: null,
    taxeTva: { cle: 'jT', valeur: { version_code: VERSION_TAXE_TVA, a_prouver_706: [], taxe_dans_706: [], cles_jeux: { airbnb: 'jA', abritel: 'jB' }, taxe_sejour: [{ bien: 'b1', plateforme: 'airbnb', statut: 'plateforme' }, { bien: 'b2', plateforme: 'abritel', statut: 'plateforme' }], ...taxe } }, ...x };
}
const fam = (r, id = 'airbnb') => r.familles.find((f) => f.famille === id), de = (r, code) => r.od.filter((o) => o.piece === code);
/** toujours vrai : écritures équilibrées, rien de perdu entre l'écrit, l'écarté et la part d'avant */
const R = (o) => {
  const r = ecrituresPlateformes(E(o)); assert.equal(r.erreur, undefined);
  for (const w of r.od) assert.equal(w.lignes.reduce((t, l) => t + l.debit - l.credit, 0), 0);
  for (const f of r.familles) assert.equal(f.brut, f.brut_ecrit + f.brut_ecarte + f.nuits_avant.reduce((t, x) => t + x.brut, 0));
  return r;
};
const jambes = (r, code, i = 0) => de(r, code)[i].lignes.map((l) => [l.compte, l.debit - l.credit, l.statut, l.raison]);
const montants = (r, code) => jambes(r, code).map((l) => l[1]);
/** séjour écrit en entier, à prouver, avec la réserve d'aujourd'hui */
const entier = (r, code, brut, id = 'airbnb', cheval = brut) => { const l = jambes(r, code); assert.equal(l.at(-1)[1], -brut); assert.ok(l.every((y) => y[2] === 'a-prouver' && ENTIER.test(y[3]) && !/partagé/.test(y[3]))); assert.deepEqual([fam(r, id).nuits_avant, fam(r, id).brut_a_cheval], [[], cheval]); };
const HA = (debut = '2030-12-29', fin = '2031-01-03', brut = 10000, frais = 1000, x = {}) => ['HA', debut, fin, brut, frais, x]; // inventé
const OK = { air: [PAY('2031-01-04', [HA()])], banque: [CR('2031-01-05', 9000)] }; // inventé
const AB = (arrivee = '2030-12-29', depart = '2031-01-03', brut = 10000, frais = 1000, c = {}, date = '2031-01-04') => ['AB', date, arrivee, depart, brut, frais, c]; // inventé

test('Airbnb : trois nuits avant, deux après, versement en banque : part de l\'exercice reliée, compte de la plateforme à prouver', () => {
  const r = R(OK), [o] = de(r, 'HA'), f = fam(r); assert.deepEqual([o.date, o.statut, o.source.startsWith(`plateforme|${AN}|fait:airbnb:`)], ['2031-01-03', 'a-prouver', true]);
  assert.deepEqual(jambes(r, 'HA'), [[KA, 3600, 'a-prouver', PART], ['622620', 400, 'reliee', null], [C1, -4000, 'reliee', null]]); // inventé
  assert.deepEqual([f.etat, f.raisons, f.brut, f.brut_ecrit, f.ecrites, f.prouvees, f.brut_prouve, f.brut_a_cheval, f.produit_manquant], ['incomplete', [PART], 10000, 4000, 1, 0, 4000, 0, []]); // inventé
  assert.deepEqual(f.nuits_avant, [{ source: r.od[0].source.split('|')[2], brut: 6000, net: 5400, nuits_avant: 3, nuits: 5 }]); assert.deepEqual(fam(r, 'abritel').nuits_avant, []); // inventé
});

test('doute sur le seul paiement : partagé, trois lignes à prouver ; versement daté d\'avant l\'exercice : la raison ne dit pas laquelle des deux parts reste', () => {
  const cas = [[{ banque: [] }, /introuvable/, PART], [{ banque: [CR('2031-01-05', 9000), CR('2031-01-06', 9000)] }, /ambigu|plusieurs/, PART], [{ x: { airbnbAutres: null } }, /autre profil non lus/, PART], [{ air: [PAY('2030-12-30', [HA()])] }, /hors de l'exercice/, PAYE_AVANT]]; // inventé
  for (const [o, re, fin] of cas) { const r = R({ ...OK, ...o }), l = jambes(r, 'HA'); assert.deepEqual(l.map((y) => y.slice(0, 3)), [[KA, 3600, 'a-prouver'], ['622620', 400, 'a-prouver'], [C1, -4000, 'a-prouver']]); for (const y of l) { assert.match(y[3], re); assert.doesNotMatch(y[3], ENTIER); assert.equal(y[3].endsWith(fin), y[0] === KA); } assert.equal(fam(r).brut_prouve, 0); assert.ok(fam(r).raisons.includes(fin)); } // inventé
});

test('centimes impairs : les deux années redonnent le total imprimé, Airbnb et Abritel', () => {
  for (const [brut, frais] of [[10001, 1000], [10003, 1001], [9999, 1], [7, 3], [10000, 0]]) for (const debut of ['2030-12-31', '2030-12-29']) { // inventé
    const n = debut === '2030-12-31' ? [1, 3] : [3, 5], attendu = [Math.round((brut * n[0]) / n[1]), Math.round(((brut - frais) * n[0]) / n[1])];
    for (const [r, id, code] of [[R({ air: [PAY('2031-01-04', [HA(debut, '2031-01-03', brut, frais)])] }), 'airbnb', 'HA'], [R({ abritel: [AB(debut, '2031-01-03', brut, frais)] }), 'abritel', 'AB']]) {
      const [a] = fam(r, id).nuits_avant, l = Object.fromEntries(jambes(r, code).map((y) => [y[0], y[1]])); assert.deepEqual([a.brut, a.net, a.nuits_avant, a.nuits], [...attendu, ...n]);
      assert.equal(a.brut - l[id === 'airbnb' ? C1 : C2], brut); assert.equal(a.net + (l[id === 'airbnb' ? KA : KB] || 0), brut - frais); assert.ok((l['622620'] || 0) >= 0);
    }
  }
});

test('part de l\'exercice nulle : écrit en entier, jamais une écriture sans loyer', () => {
  entier(R({ air: [PAY('2031-01-04', [HA('2030-12-29', '2031-01-03', 1, 0)])] }), 'HA', 1); // inventé
});

test('bornes : arrivée le 1er janvier, séjour dans l\'exercice : inchangé ; départ le 1er janvier : écarté ; à cheval sur la clôture ou couvrant l\'année : jamais partagé', () => {
  let r = R({ air: [PAY('2031-01-04', [HA('2031-01-01')])], banque: OK.banque }); assert.deepEqual(jambes(r, 'HA').map((l) => l.slice(1)), [[9000, 'reliee', null], [1000, 'reliee', null], [-10000, 'reliee', null]]); assert.equal(fam(r).etat, 'complete'); // inventé
  r = R({ air: [PAY('2031-01-04', [HA('2030-12-29', '2031-01-01')])] }); assert.equal(r.od.length, 0); assert.match(r.ecartees[0].raison, /entièrement de l'exercice précédent/);
  for (const [a, d] of [['2031-12-30', '2032-01-04'], ['2030-12-20', '2032-01-04']]) entier(R({ abritel: [AB(a, d, 10000, 1000, {}, '2031-12-29')] }), 'AB', 10000, 'abritel'); // inventé
  r = R({ abritel: [AB('2030-12-29', '2032-01-01', 10000, 1000)] }); assert.deepEqual(fam(r, 'abritel').nuits_avant.map((x) => [x.nuits_avant, x.nuits]), [[3, 368]]); // inventé
});

test('Airbnb : 28 nuits ou plus, ou même numéro sur une autre ligne de séjour de tout l\'export : écrit en entier', () => {
  const air = (...v) => R({ air: v }); entier(air(PAY('2031-01-04', [HA('2030-12-15', '2031-01-12')])), 'HA', 10000); assert.equal(fam(air(PAY('2031-01-04', [HA('2030-12-16', '2031-01-12')]))).nuits_avant[0].nuits, 27); // inventé
  entier(air(PAY('2031-01-04', [HA()]), PAY('2031-01-14', [HA('2030-12-29', '2031-01-03', 4000, 400)])), 'HA', 10000, 'airbnb', 14000); // inventé
  const r = R({ air: [PAY('2030-12-10', [HA('2030-12-01', '2030-12-29')]), PAY('2031-01-04', [HA()])], nuits: [SEJ('airbnb', 'HA', '2030-12-29', '2031-01-03', 'b1')] }); entier(r, 'HA', 10000); // ligne d'une autre année (inventé)
});

test('Airbnb : doute propre à la ligne : écrit en entier ; somme positive du même numéro : séjour partagé, elle en entier', () => {
  const air = (h, ...l) => R({ air: [PAY('2031-01-04', [h, ...l])], banque: [] });
  for (const x of [{ statut: 'Annulée par le voyageur' }, { taxe_illisible: 'taxes_reversees' }]) entier(air(HA(undefined, undefined, 10000, 1000, x)), 'HA', 10000); // inventé
  entier(air(HA(undefined, undefined, 10000, 10000)), 'HA', 10000); entier(air(HA(undefined, undefined, 10000, -500)), 'HA', 10000); entier(air(HA(), ['HA', '2030-12-29', '2031-01-03', -2000, null, { type: REPRISE }]), 'HA', 10000, 'airbnb', 8000); // inventé
  entier(R({ ...OK, taxe: { taxe_sejour: [] } }), 'HA', 10000); entier(air(HA(undefined, undefined, 10000, 1000, { montant_ligne: null })), 'HA', 10000); // inventé
  const r = air(HA(), ['HA', '2030-12-29', '2031-01-03', 2000, null, { type: REPRISE }]); assert.deepEqual(de(r, 'HA').map((o) => o.lignes.at(-1).credit).sort((a, b) => a - b), [2000, 4000]); assert.equal(fam(r).brut_a_cheval, 2000); // inventé
  entier(R({ air: [PAY('2031-01-04', [HA(), ['HA', '2030-12-29', '2031-01-03', -2000, null, { type: REPRISE }]])], x: { airbnbAutres: null } }), 'HA', 10000, 'airbnb', 8000); // export d'un autre profil non lu : doute lu dans l'export principal (inventé)
  const seule = R({ air: [PAY('2031-01-04', [['HA', '2030-12-29', '2031-01-03', 2000, null, { type: REPRISE }]])], nuits: [SEJ('airbnb', 'HA', '2030-12-29', '2031-01-03', 'b1')] }); assert.deepEqual([fam(seule).nuits_avant, fam(seule).brut_ecrit], [[], 2000]); // inventé
});

test('dates : absentes, contradictoires ou différentes de la ligne : écrit en entier ; export non lu : jamais partagé', () => {
  const S = (a, d, x) => SEJ('airbnb', 'HA', a, d, 'b1', x); entier(R({ ...OK, nuits: [] }), 'HA', 10000); entier(R({ ...OK, nuits: [S('2030-12-29', '2031-01-03', { douteux: true })] }), 'HA', 10000); for (const [a, d] of [['2030-12-30', '2031-01-03'], ['2030-12-29', '2031-01-04']]) entier(R({ ...OK, nuits: [S(a, d)] }), 'HA', 10000); // inventé
  for (const principal of [null, []]) entier(R({ ...OK, x: { airbnbPrincipal: principal } }), 'HA', 10000); const sans = { ...OK, air: [PAY('2031-01-04', [HA()])] }; sans.air[0][1].reference = null; const r = R(sans); assert.deepEqual(fam(r).nuits_avant, []); assert.match(r.od[0].lignes[0].raison, ENTIER); // inventé
  entier(R({ abritel: [AB()], nuits: [SEJ('abritel', 'AB', '2030-12-30', '2031-01-03', 'b2')] }), 'AB', 10000, 'abritel'); // inventé
});

test('Abritel : partagé, toujours à prouver en entier : un versement d\'un exercice précédent n\'est pas dans le jeu', () => {
  const r = R({ abritel: [AB()], banque: [CR('2031-01-05', 9000, 'abritel')] }), f = fam(r, 'abritel'); assert.deepEqual(jambes(r, 'AB').map((l) => l.slice(0, 3)), [[KB, 3600, 'a-prouver'], ['622620', 400, 'a-prouver'], [C2, -4000, 'a-prouver']]); // inventé
  const l = jambes(r, 'AB'); assert.ok(l.every((y) => y[3].includes(AUTRES) && !ENTIER.test(y[3]))); assert.deepEqual(l.map((y) => y[3].endsWith(PART)), [true, false, false]);
  assert.deepEqual([de(r, 'AB')[0].date, f.etat, f.prouvees, f.brut_prouve, f.brut_a_cheval, f.brut_ecrit, f.nuits_avant], ['2031-01-04', 'incomplete', 0, 0, 0, 4000, [{ source: 'ab0', brut: 6000, net: 5400, nuits_avant: 3, nuits: 5 }]]); assert.ok(f.raisons.includes(PART) && f.raisons.includes(AUTRES)); // inventé
  assert.equal(fam(R({ abritel: [AB('2030-12-15', '2031-01-12')] }), 'abritel').nuits_avant[0].nuits, 28); // seuil propre à Airbnb
});

test('Abritel : plusieurs lignes du même numéro, statut inconnu, taxe à prouver ou somme reprise : écrit en entier ; payé avant l\'exercice : absent du jeu, séjour listé', () => {
  entier(R({ abritel: [AB(), AB(undefined, undefined, 4000, 400)] }), 'AB', 10000, 'abritel', 14000); entier(R({ abritel: [AB(undefined, undefined, 10000, 1000, { statut: 'autre' })] }), 'AB', 10000, 'abritel'); // inventé
  entier(R({ abritel: [AB()], taxe: { taxe_sejour: [] } }), 'AB', 10000, 'abritel'); entier(R({ abritel: [AB(), ['ZZ', '2031-02-01', '2031-01-20', '2031-01-22', -500, 0]] }), 'AB', 10000, 'abritel'); // inventé
  const r = R({ nuits: [SEJ('abritel', 'AB', '2030-12-29', '2031-01-03', 'b2')] }); assert.equal(r.od.length, 0); assert.deepEqual(fam(r, 'abritel').produit_manquant.map((s) => s.code), ['AB']);
  const ancien = R({ abritel: [AB('2029-12-29', '2030-01-01', 10000, 1000)] }); assert.deepEqual([fam(ancien, 'abritel').nuits_avant, montants(ancien, 'AB')], [[], [9000, 1000, -10000]]); assert.match(jambes(ancien, 'AB')[0][3], /séjour ancien/); // inventé
});

test('facture Booking du mois : jamais partagée ; l\'autre séjour du versement reste relié ; séjour au 418 ou famille refusée : aucune part ; créance ouverte : dite', () => {
  const b = R({ booking: [{ doc: 'd1', bien: 'b1', periode: '2031-01', montants: { ventes: 20000, commission: 3000 } }], nuits: [SEJ('booking', 'Y', '2030-12-31', '2031-01-02', 'b1')] }); assert.match(b.od[0].lignes[0].raison, ENTIER); assert.deepEqual([fam(b, BK).nuits_avant, fam(b, BK).brut_ecrit], [[], 20000]); // inventé
  let r = R({ air: [PAY('2031-01-04', [HA(), ['H9', '2031-01-02', '2031-01-04', 5000, 500]])], banque: [CR('2031-01-05', 13500)] }); assert.ok(jambes(r, 'H9').every((l) => l[2] === 'reliee')); assert.deepEqual([fam(r).prouvees, fam(r).brut_prouve], [1, 9000]); // inventé
  r = R({ ...OK, x: { sejoursARecevoir: { an: AN, causes: [], sejours: [{ plateforme: 'airbnb', code: 'HA', fait: r.od[0].source.split('|')[2] }] } } }); assert.equal(r.od.length, 0); assert.deepEqual(fam(r).nuits_avant, []);
  r = R({ ...OK, x: { liasseFraiche: false } }); assert.deepEqual([fam(r).etat, fam(r).nuits_avant], ['refusee', []]);
  r = R({ ...OK, x: { ouvertures: [{ compte: '418100', debit: 5400, credit: 0 }] } }); assert.deepEqual(montants(r, 'HA'), [3600, 400, -4000]); assert.ok(fam(r).raisons.some((x) => /créance ouverte/.test(x))); // inventé
});

test('lettre et somme due : crédit en banque dans l\'exercice, l\'écart est la part nette d\'avant, même si le versement est daté d\'avant ; crédit d\'avant, la part nette de l\'exercice ; l\'autre versement garde sa lettre', () => {
  const autre = PAY('2031-05-16', [['H1', '2031-05-12', '2031-05-15', 5000, 500]]), ligne = (rang, date, montant) => ({ compte: 'X', releve: 'r', rang, date, montant, libelle: 'VIR airbnb' }); // inventé
  for (const [paye, lignes, ecart] of [['2031-01-04', [ligne(1, '2031-01-05', 9000), ligne(2, '2031-05-17', 4500)], -5400], ['2030-12-31', [ligne(1, '2031-01-02', 9000), ligne(2, '2031-05-17', 4500)], -5400], ['2030-12-30', [ligne(2, '2031-05-17', 4500)], 3600]]) { // inventé
    const e = E({ air: [PAY(paye, [HA()]), autre], x: { banque: lignes } }); e.classement = lignes.map((l) => ({ ...CR(l.date, l.montant), id: `X|r|${l.rang}#0` }));
    const od = ecrituresPlateformes(e).od, banque = lignes.map((l) => ({ source: `X|r|${l.rang}`, date: l.date, piece: '', origine: 'banque', lignes: [{ compte: KA, debit: 0, credit: l.montant }] }));
    const ecritures = [...od, ...banque], solde = ecritures.flatMap((x) => x.lignes).filter((l) => l.compte === KA).reduce((t, l) => t + l.debit - l.credit, 0), balance = { [KA]: { solde } }, journal = { ecritures, balance, raisons: [] };
    const t = lettrageLmnp({ ...e, comptes: { airbnb: KA }, journal }); assert.equal(t.erreur, undefined); assert.deepEqual(t.comptes[0].groupes.map((g) => g.sources), [[od.find((o) => o.piece === 'H1').source, 'X|r|2']]);
    const [d] = avecSommesDues(restesIntermediaires({ airbnb: KA }, balance, []), { ...e, journal }); assert.deepEqual([d.du, d.ecart], [0, ecart]); assert.match(od.find((o) => o.piece === 'HA').lignes[0].raison, paye < '2031' ? /selon la date du crédit en banque/ : /la part des nuits d'avant reste/); // inventé
  }
});
