// Lot arles-brut-1 (23/12/2026) : loyers bruts d'un bien loué par une conciergerie à facture annuelle, lus sur l'export Airbnb d'un autre
// profil et les récapitulatifs Booking. Écrit d'après docs/lancements/LOT-arles-brut-1.json, un test au moins par cas, sauf la
// réservation non présentée, lue « annulée » (config/intermediaires.json) et comptée à part par le jeu « taxe-tva » (tests/compta-lotA55-56.test.js). Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresAutreProfil } from '../compta/preuves/journal-autre-profil.js';
import { ecrituresPlateformes } from '../compta/preuves/journal-plateformes.js';
import { VERSION_TAXE_TVA } from '../compta/faits/taxe-tva.js';
import { lecteurFacture } from '../compta/faits/factures.js';
import { codesPublics } from '../compta/preuves/journal-message.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';
import { creerFaits, stockageMemoire, cleFait, cleDoc, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig } from '../compta/faits/classement.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { empreinteVerdicts } from '../compta/faits/classement-verdicts.js';
import { VERSION_LIASSE } from '../compta/preuves/liasse.js';
import { signatureFinLmnp } from '../compta/preuves/fin-lmnp.js';
import { VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { ETABLISSEMENTS } from '../compta/preuves/booking-cloture.js';
import { TYPE_BOOKING_MOIS, VERSION_BOOKING_MOIS } from '../compta/faits/booking-mois.js';
import { VERSION_NUITS } from '../compta/faits/nuits.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, PLAN = req('../config/plan-comptable-lmnp.json').recettes, AN = 2031;
const N1 = Object.keys(PLAN)[0], C1 = PLAN[N1].compte, KA = LMNP.intermediaires.airbnb, KB = LMNP.intermediaires['booking-saint-maurice'];
const CONFIG = { taxe: { plateformes: { booking: { jeux: ['fb'], attendu: { type: 'Réservation', statut: 'ok', statut_paiement: 'by_booking' }, delaiBanque: 7, reglesBanque: ['booking'] } }, autresProfils: [{ bien: 'b1', nom: 'autres', releve: 'airbnb-autre-profil', regle: 'airbnb', annonce: '^Annonce', total: { jeu: 'concierge', etiquette: 'percu' } }] },
  lecture: { devise: 'EUR', typesAirbnb: { 'Réservation': { frais: true }, 'Régularisation de la résolution': { frais: false } } } };
const cleA = (n) => `fait:airbnb:${'a'.repeat(64)}:o${n}:v`;
/** versement Airbnb : [date, lignes, montant imprimé] ; ligne : [code, début, fin, brut, frais, champs] */
const PAY = (date, lignes, verse = lignes.reduce((t, l) => t + l[3] - (l[4] || 0), 0)) => [{ date, devise: 'EUR', champs: { type: 'Payout', verse } }, ...lignes.map(([code, debut, fin, brut, frais, x = {}]) => ({ date, devise: 'EUR', reference: code, libelle_imprime: 'Annonce Un', champs: { type: 'Réservation', statut: 'Ancien voyageur', debut, fin, revenus_bruts: brut, frais_service: frais, montant_ligne: brut - (frais || 0), ...x } }))];
const AIR = (...v) => v.flat().map((x, i) => [cleA(i + 1), x]).reverse(); // la base ne rend pas l'ordre du texte
/** ligne Booking : loyer hors taxe et commission donnés ; Montant imprimé = loyer + taxe */
const BK = (reference, arrivee, depart, date, versement, brut, com, x = {}) => { const taxe = x.taxe === undefined ? -300 : x.taxe, frais = -50, montant = brut - (taxe || 0); return { reference, devise: x.devise || 'EUR', date, montant, champs: { type: 'Réservation', statut: 'ok', statut_paiement: 'by_booking', arrivee, depart, versement, taxe, commission: -(com - 50), frais, net: brut - com, ...(x.champs || {}) } }; };
const L = (regle, date, montant, x = {}) => ({ id: `X|${date}|${montant}#0`, compte: 'X', date, montant, regle, type: 'intermediaire', pcg: null, bien: regle === 'booking' ? 'b1' : null, statut: 'classee', journal_ok: true, ...x });
const SA = [PAY('2031-05-15', [['HA1', '2031-05-12', '2031-05-15', 71000, 11000]])], SB = [BK('B1', '2031-06-10', '2031-06-11', '2031-06-20', 'v1', 17300, 3100), BK('B2', '2031-06-14', '2031-06-15', '2031-06-20', 'v1', 17300, 3100)]; // inventé
const NB = lecteurFacture('booking').version;
function E({ air = AIR(...SA), bk = SB, banque, percu, booking = [], x = {}, valeur = {}, conc } = {}) {
  const paye = [...air.map(([, v]) => (v.champs.type !== 'Payout' && v.date.startsWith(`${AN}`) ? v.champs.montant_ligne : 0)), ...bk.map((v) => (v.date.startsWith(`${AN}`) ? v.champs.net : 0))].reduce((a, b) => a + b, 0);
  const jeux = { nuits: { cle: 'jN', valeur: {} }, fb: { cle: 'jF', valeur: { version_code: NB, docs: [], lignes: booking, a_prouver: [] } }, concierge: conc === null ? null : { cle: 'jC', valeur: { revenu: 'percu', lignes: [{ bien: 'b1', montants: { percu: percu ?? paye } }], a_prouver: [], ...conc } } };
  return { an: AN, comptes: LMNP.intermediaires, biensConnus: [{ id: 'b1', nom: N1, type: 'bien' }], config: CONFIG, jeux, airbnbPrincipal: [[cleA(1), PAY('2031-01-05', [['P1', '2031-01-01', '2031-01-04', 999, 9]])[0]]],
    taxeTva: { cle: 'jT', valeur: { version_code: VERSION_TAXE_TVA, cles_jeux: { nuits: 'jN', fb: 'jF', concierge: jeux.concierge ? 'jC' : null }, entrees: { pieces: [] }, taxe_sejour: [{ bien: 'b1', plateforme: 'autres', statut: 'plateforme' }, { bien: 'b1', plateforme: 'booking', statut: 'plateforme' }], ...valeur } },
    pieces: [{ sorte: 'airbnb-autre-profil', bien: 'b1', doc: 'dA', jour: `${AN + 1}-06-01`, illisible: null, faits: air }, { sorte: 'versements-booking', bien: 'b1', doc: 'dB', illisible: null, faits: bk.map((v, i) => [`k${i}`, v]) }],
    liasseFraiche: true, sejoursARecevoir: { an: AN, sejours: [], causes: [] }, od: [], piecesDebits: [], classement: banque || [L('airbnb', '2031-05-17', 60000), L('booking', '2031-06-21', 28400)], ...x };
}
const R = (o) => { const r = ecrituresAutreProfil(E(o)); assert.equal(r.erreur, undefined); for (const w of r.od) assert.equal(w.lignes.reduce((t, l) => t + l.debit - l.credit, 0), 0); return r; };
const de = (r, code) => r.od.filter((o) => o.piece === code), fam = (r, pf) => r.familles.find((f) => f.famille === `${pf}-b1`);
const statut = (r, code) => { const l = de(r, code); assert.equal(l.length, 1, code); return l[0].statut; }, raison = (r, code) => String(de(r, code)[0].lignes[0].raison), ecarte = (r, i = 0) => r.ecartees[i].raison;
const refuse = (r, re) => { assert.equal(r.od.length, 0); assert.deepEqual(r.familles.map((f) => f.etat), ['refusee', 'refusee']); assert.match(r.familles[0].raisons.join(), re); };

test('séjour Airbnb seul dans son versement, crédité deux jours après : trois jambes prouvées, à la date de fin', () => {
  const r = R(), [o] = de(r, 'HA1'); assert.equal(o.date, '2031-05-15');
  assert.deepEqual(o.lignes.map((l) => [l.compte, l.debit, l.credit, l.statut, l.raison]), [[KA, 60000, 0, 'reliee', null], ['622620', 11000, 0, 'reliee', null], [C1, 0, 71000, 'reliee', null]]); // inventé
  const f = fam(r, 'airbnb'); assert.deepEqual([f.etat, f.lignes, f.ecrites, f.prouvees, f.brut_prouve, f.ecartees], ['complete', 1, 1, 1, 71000, 0]); assert.deepEqual(r.ecrits, ['airbnb|HA1', 'booking|B1', 'booking|B2']); // inventé
});

test('deux séjours Booking de mêmes montants dans un versement, un seul crédit : deux écritures prouvées, taxe hors du loyer', () => {
  const r = R(); for (const c of ['B1', 'B2']) { assert.equal(statut(r, c), 'reliee'); assert.deepEqual(de(r, c)[0].lignes.map((l) => [l.compte, l.debit - l.credit]), [[KB, 14200], ['622620', 3100], [C1, -17300]]); } // inventé
  assert.equal(fam(r, 'booking').brut_prouve, 34600); assert.equal(new Set(r.od.map((o) => o.source)).size, 3); // inventé
});

test('fini le 1er janvier ou avant : écarté', () => {
  const s = R({ bk: [BK('B1', '2030-12-30', '2031-01-01', '2031-01-08', 'v1', 21700, 3900)] }); assert.equal(de(s, 'B1').length, 0); assert.match(ecarte(s), /entièrement de l'exercice précédent/); assert.equal(s.ecartees[0].montant, 21700); // inventé
});

test('versé après la clôture ou l\'année d\'avant : écrit, à prouver ; présent au 418 : écarté', () => {
  const apres = BK('B9', '2031-12-20', '2031-12-28', '2032-01-05', 'v9', 9000, 900); let r = R({ bk: [...SB, apres] }); assert.match(raison(r, 'B9'), /hors de l'exercice/); assert.equal(statut(r, 'B1'), 'reliee'); // inventé
  r = R({ bk: [...SB, apres], x: { sejoursARecevoir: { an: AN, causes: [], sejours: [{ plateforme: 'booking', code: 'B9' }] } } }); assert.equal(de(r, 'B9').length, 0); assert.match(ecarte(r), /418/);
  r = R({ air: AIR(...SA, PAY('2030-12-30', [['HA0', '2031-01-02', '2031-01-04', 5000, 500]])) }); assert.match(raison(r, 'HA0'), /hors de l'exercice/); // inventé
});

test('versé avant la clôture et fini après : non écrit, listé ; parti le 1er janvier suivant : raison propre', () => {
  const b2 = [L('airbnb', '2031-05-17', 60000), L('booking', '2031-06-21', 28400)];
  let r = R({ air: AIR(...SA, PAY('2031-12-29', [['HA8', '2031-12-28', '2032-01-03', 5000, 500]])), banque: b2 }); assert.equal(de(r, 'HA8').length, 0); assert.match(ecarte(r), /à cheval sur la clôture/); assert.equal(fam(r, 'airbnb').etat, 'incomplete'); assert.equal(statut(r, 'HA1'), 'reliee'); // inventé
  r = R({ bk: [...SB, BK('B8', '2031-12-29', '2032-01-01', '2032-01-08', 'v8', 5000, 500)] }); assert.match(ecarte(r), /produit entier de l'exercice, non écrit/); assert.equal(r.ecartees[0].montant, 5000); // inventé
  r = R({ bk: [...SB, BK('B8', '2032-01-02', '2032-01-04', '2032-01-08', 'v8', 5000, 500)] }); assert.deepEqual([r.ecartees, fam(r, 'booking').lignes], [[], 2]); // hors exercice des deux côtés : pas compté (inventé)
});

test('taxe Booking absente, illisible ou positive : non écrit ; à zéro : écrit à prouver ; l\'autre séjour du versement reste prouvé', () => {
  for (const taxe of [null, 300]) { const r = R({ bk: [SB[0], BK('B2', '2031-06-14', '2031-06-15', '2031-06-20', 'v1', 17300, 3100, { taxe })] }); assert.equal(de(r, 'B2').length, 0); assert.match(ecarte(r), /taxe de séjour absente/); assert.equal(statut(r, 'B1'), 'reliee'); } // inventé
  const r = R({ bk: [SB[0], BK('B2', '2031-06-14', '2031-06-15', '2031-06-20', 'v1', 17300, 3100, { taxe: 0 })] }); assert.match(raison(r, 'B2'), /imprimée à zéro/); assert.equal(statut(r, 'B1'), 'reliee'); // inventé
});

test('crédit : bien porté par la ligne, jamais le compte de banque ; centime, date, règle, statut, part ou contrôle différents : à prouver', () => {
  const ok = (x) => { const r = R({ banque: [L('airbnb', '2031-05-17', 60000), L('booking', '2031-06-21', 28400, x)] }); return statut(r, 'B1'); }; // inventé
  assert.equal(ok({ compte: 'AUTRE' }), 'reliee');
  for (const x of [{ bien: 'b2' }, { bien: null }, { montant: 28399 }, { date: '2031-06-19' }, { date: '2031-06-28' }, { regle: 'loyer' }, { statut: 'a-prouver' }, { journal_ok: false }, { id: 'X|1#1' }]) assert.equal(ok(x), 'a-prouver', JSON.stringify(x)); // inventé
  const r = R({ banque: [L('airbnb', '2031-05-21', 60000)] }); assert.match(raison(r, 'HA1'), /introuvable au centime/); assert.equal(statut(R({ banque: [L('airbnb', '2031-05-20', 60000)] }), 'HA1'), 'reliee'); // inventé
});

test('ambiguïté : deux crédits égaux, versement égal du profil principal, deux versements pour un crédit, profil principal non lu', () => {
  assert.match(raison(R({ banque: [L('airbnb', '2031-05-17', 60000), L('airbnb', '2031-05-18', 60000)] }), 'HA1'), /ambigu/); // inventé
  const memes = (date) => [[cleA(1), PAY(date, [], 60000)[0]]]; // inventé
  assert.match(raison(R({ x: { airbnbPrincipal: memes('2031-05-14') } }), 'HA1'), /ambigu/); assert.equal(statut(R({ x: { airbnbPrincipal: memes('2031-02-20') } }), 'HA1'), 'reliee');
  const r = R({ bk: [SB[0], BK('B2', '2031-06-14', '2031-06-15', '2031-06-21', 'v2', 17300, 3100)], banque: [L('booking', '2031-06-21', 14200)] }); for (const c of ['B1', 'B2']) assert.match(raison(r, c), /ambigu/); // inventé
  assert.match(raison(R({ x: { airbnbPrincipal: null } }), 'HA1'), /profil principal non lus/);
});

test('crédit égal douteux, versement rival sans date, devise ou date du versement, ligne répétée, signe de commission : à prouver', () => {
  const a = L('airbnb', '2031-05-17', 60000), k = L('booking', '2031-06-21', 28400); // inventé
  assert.match(raison(R({ banque: [a, L('airbnb', '2031-05-18', 60000, { statut: 'a-prouver' })] }), 'HA1'), /ambigu/); assert.match(raison(R({ banque: [k, L('booking', '2031-06-22', 28400, { bien: null })] }), 'B1'), /ambigu/); // inventé
  assert.match(raison(R({ x: { airbnbPrincipal: [[cleA(1), PAY(null, [], 60000)[0]]] } }), 'HA1'), /ambigu/); // inventé
  const [pay, ligne] = SA[0]; for (const v of [[{ ...pay, devise: 'USD' }, ligne], [{ ...pay, date: '2031-05-14' }, ligne]]) assert.match(raison(R({ air: AIR(v) }), 'HA1'), /illisible/);
  const r = R({ air: AIR(...SA, PAY('2031-05-29', [['HA1', '2031-05-12', '2031-05-15', 71000, 11000]])), banque: [a, L('airbnb', '2031-05-30', 60000)] }); assert.equal(r.od.filter((o) => o.piece === 'HA1' && /deux lignes/.test(o.lignes[0].raison)).length, 2); // inventé
  const b2 = (x, y = {}, d = '2031-06-15') => ({ ...BK('B2', '2031-06-14', d, '2031-06-20', 'v1', 17300, 3100), ...x, ...y }), base = b2({}); // inventé
  assert.match(raison(R({ bk: [SB[0], b2({}, {}, '2031-06-13')] }), 'B2'), /inattendus/);
  for (const c of ['commission', 'frais']) { const k = Object.keys(base.champs).find((n) => n.startsWith(c) && base.champs[n] < 0); assert.ok(k, c); assert.match(raison(R({ bk: [SB[0], { ...base, champs: { ...base.champs, [k]: -base.champs[k], net: base.champs.net - 2 * base.champs[k] } }] }), 'B2'), /inattendus/, c); }
  assert.match(raison(R({ bk: [SB[0], { ...base, date: '2031-06-19' }] }), 'B1'), /illisible/);
  for (const l of [['HA1', '2031-05-15', '2031-05-12', 71000, 11000], ['HA1', '2031-05-12', '2031-05-15', 49000, -11000]]) assert.match(raison(R({ air: AIR(PAY('2031-05-15', [l])) }), 'HA1'), /inattendus/); // inventé
  assert.match(raison(R({ x: { airbnbPrincipal: [[cleA(1), { ...PAY('2031-05-16', [], 60000)[0], champs: { type: 'Payout', verse: null } }]] } }), 'HA1'), /ambigu/); // inventé
});

test('versement Airbnb imprimé différent de ses lignes, ligne sans versement : à prouver', () => {
  const b = [L('airbnb', '2031-05-17', 60001)]; assert.match(raison(R({ air: AIR(PAY('2031-05-15', SA[0].slice(1).map(() => ['HA1', '2031-05-12', '2031-05-15', 71000, 11000]), 60001)), banque: b }), 'HA1'), /différent de la somme/); // inventé
  assert.match(raison(R({ air: AIR(SA[0].slice(1)) }), 'HA1'), /versement absent/);
});

test('régularisation ou réservation annulée payée : écrite, à prouver ; le séjour normal du même versement est prouvé', () => {
  // lot A26j-2 : le séjour visé par la reprise est connu (exercice précédent)
  const air = AIR(PAY('2030-03-02', [['HA2', '2030-03-01', '2030-03-02', 9000, 900]]), PAY('2031-05-15', [['HA1', '2031-05-12', '2031-05-15', 71000, 11000], ['HA2', '2031-03-01', '2031-03-02', -4000, null, { type: 'Régularisation de la résolution' }], ['HA3', '2031-03-05', '2031-03-06', 6000, 600, { statut: 'Annulée par le voyageur' }]])); // inventé
  const r = R({ air, banque: [L('airbnb', '2031-05-17', 61400)] }); assert.equal(statut(r, 'HA1'), 'reliee'); for (const c of ['HA2', 'HA3']) assert.match(raison(r, c), /nature non lue/); assert.deepEqual(de(r, 'HA2')[0].lignes.map((l) => [l.compte, l.debit - l.credit]), [[KA, -4000], [C1, 4000]]); // inventé
  const s = R({ air: AIR(...SA, PAY('2032-02-03', [['HA1', '2031-05-12', '2031-05-15', -4000, null, { type: 'Régularisation de la résolution' }]])) }); assert.match(String(s.od.find((o) => o.piece === 'HA1').lignes[0].raison), /somme reprise ensuite/); // lot A26j-2 (inventé)
});

test('même numéro Booking sur deux lignes : aucune écrite ; même réservation sur le profil principal : écartée', () => {
  const r = R({ bk: [SB[0], BK('B1', '2031-06-10', '2031-06-11', '2031-06-30', 'v2', 4000, 400)] }); assert.equal(de(r, 'B1').length, 0); assert.equal(r.ecartees.length, 2); assert.match(ecarte(r, 1), /même numéro/); // inventé
  const s = R({ x: { airbnbPrincipal: AIR(...SA) } }); assert.equal(de(s, 'HA1').length, 0); assert.match(ecarte(s), /profil principal/);
});

test('total perçu différent, facture absente ou à prouver, facture Booking du bien, loyer déjà au 706 : rien d\'écrit', () => {
  refuse(R({ percu: 1 }), /total perçu/); refuse(R({ conc: { a_prouver: [{ doc: 'd' }] } }), /à prouver/); refuse(R({ conc: null }), /conciergerie/);
  refuse(R({ booking: [{ bien: 'b1' }] }), /comptée deux fois/); refuse(R({ banque: [L('loyer', '2031-05-17', 500, { pcg: C1, bien: 'b1' })] }), /706/); // inventé
});

test('couple de taxe à prouver (réservation sans versement) : séjours écrits, à prouver', () => {
  const r = R({ valeur: { taxe_sejour: [{ bien: 'b1', plateforme: 'autres', statut: 'plateforme' }, { bien: 'b1', plateforme: 'booking', statut: 'a-prouver' }] } }); assert.equal(statut(r, 'HA1'), 'reliee'); assert.match(raison(r, 'B1'), /taxe de séjour à prouver/); assert.equal(fam(r, 'booking').etat, 'incomplete');
});

test('pièce d\'une plateforme ou sans vendeur reliée à un débit, pièces non lues : refusé ; facture du jeu Booking ou autre vendeur : non', () => {
  for (const vendeur of ['Booking.com', 'Airbnb Ireland', null]) refuse(R({ x: { piecesDebits: [{ cle: 'p#1', vendeur }] } }), /reliée à un débit/); refuse(R({ x: { piecesDebits: null } }), /non lues/);
  assert.equal(R({ x: { piecesDebits: [{ cle: 'p#1', vendeur: 'Zorglub' }] } }).od.length, 3); const e = E({ x: { piecesDebits: [{ cle: 'id1#1', vendeur: 'Booking.com' }] } }); e.jeux.fb.valeur.docs = [{ id: 'id1' }]; assert.equal(ecrituresAutreProfil(e).od.length, 3);
});

test('pannes : pièce illisible ou vide, jeu absent, d\'une autre version ou périmé, liasse ou 418 absents : rien d\'écrit, jamais une exception', () => {
  for (const o of [{ illisible: 'x' }, { faits: [] }]) { const e = E(); Object.assign(e.pieces[1], o); refuse(ecrituresAutreProfil(e), /illisible|sans aucun fait/); }
  const a = ecrituresAutreProfil(E({ x: { taxeTva: null } })); assert.deepEqual([a.od, a.familles.map((f) => f.etat)], [[], ['absente', 'absente']]);
  refuse(R({ valeur: { version_code: 'vieux' } }), /périmé/); refuse(R({ valeur: { cles_jeux: { nuits: 'ancien', fb: 'jF', concierge: 'jC' } } }), /périmé/);
  for (const x of [{ liasseFraiche: false }, { od: null }, { sejoursARecevoir: null }, { sejoursARecevoir: { an: AN, sejours: [], erreur: 'x' } }]) refuse(R({ x }), /418/); refuse(R({ x: { biensConnus: [] } }), /compte de loyer/);
  assert.ok(ecrituresAutreProfil(/** @type {any} */ (null)).erreur);
});

test('séjour écrit ici : plus « produit manquant » de la famille principale ; codes publics connus', () => {
  const s = (code) => ({ plateforme: 'booking', code, arrivee: '2031-06-10', depart: '2031-06-11' }), e = { an: AN, comptes: LMNP.intermediaires, biensConnus: [], jeux: { 'booking-saint-maurice': { cle: 'j', valeur: { version_code: NB, lignes: [], a_prouver: [], docs: [] } } }, nuits: { cle: 'n', valeur: { biens: [{ bien: 'b1', mois: [{ reservations: [s('B1'), s('B7')] }] }] } }, faits: new Map(), liasseFraiche: true, sejoursARecevoir: null, od: [], classement: [], banque: [], piecesDebits: [], ouvertures: [] };
  const manque = (x) => ecrituresPlateformes(/** @type {any} */ ({ ...e, ...x })).familles[2].produit_manquant.map((y) => y.code); assert.deepEqual(manque({}), ['B1', 'B7']); assert.deepEqual(manque({ ecritsAilleurs: ['booking|B1'] }), ['B7']);
  for (const c of ['en-erreur', 'refusees', 'incompletes']) assert.equal(codesPublics([{ code: `autre-profil-${c}` }])[0].code, `autre-profil-${c}`);
});

// ---------- branchement : base en mémoire ----------
async function base() {
  const depot = depotMemoire([]), faits = creerFaits(stockageMemoire()); depot.faits = faits; const CFGC = { regles: [{ id: 'airbnb', sens: 'credit', categorie: { type: 'intermediaire', source: 'airbnb' } }], prets: [], quotesParts: {} }, MAJ = `${AN}-12-31T01:00:00.000Z`;
  const jeu = async (mot, valeur, le = '2026-01-02') => { const k = cleJeu(mot, AN, valeur); await faits.ajouter([[k, valeur], [cleFin(mot, AN, new Date(`${le}T01:00:00.000Z`)), { jeu: k, version_code: 'x' }]]); return k; };
  const doc = async (type, sha, version, l) => { const d = cleDoc(sha.repeat(64), version); await faits.ajouter([[d, { nom: 'x.csv', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: version, texte_sha: sha.repeat(64) }], ...l.map((v, i) => [cleFait({ type, sha: sha.repeat(64), position: i + 1, version }), { ...v, texte_sha: sha.repeat(64) }])]); return d; };
  const banque = [{ compte: 'BA', releve: 'a'.repeat(64), rang: 1, date: '2031-05-17', montant: 60000, libelle: 'ZORGLUB' }]; // inventé
  await depot.etatEcrire(`base-banque:${AN}`, { maj: MAJ, lignes: [] }); await jeu('classement', { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(CFGC), verdicts_sha: null, lignes: [] });
  await jeu('releves', { complet: true, comptes: [{ compte: 'c', banque: 'BA', solde_ouverture: 0, solde_31_12: 60000, releves: [] }] }); // inventé
  const dA = await doc('airbnb', 'a', VERSION_AIRBNB, AIR(...SA).reverse().map(([, v]) => v)), dP = await doc('airbnb', 'b', VERSION_AIRBNB, PAY('2031-01-05', [['P1', '2031-01-01', '2031-01-04', 999, 9]])); // inventé
  const dB = await doc('versement-booking', 'c', 'versement-booking-v1', SB); await jeu('airbnb', { version_code: VERSION_AIRBNB, lignes: [], a_prouver: [], docs: [{ doc: dP }] });
  const taxe = { version_code: VERSION_TAXE_TVA, cles_jeux: {}, entrees: { pieces: [{ sorte: 'airbnb-autre-profil', bien: 'b1', doc: dA, jour: '2032-06-01', illisible: null }, { sorte: 'versements-booking', bien: 'b1', doc: dB, illisible: null }, { sorte: 'versements-booking', bien: 'b2', doc: dB }] }, taxe_sejour: [] };
  const kT = await jeu('taxe-tva', taxe);
  /** liasse à jour et jeu taxe calculé sur les jeux en cours : le vrai module écrit */
  const complet = async () => {
    const jN = await jeu('nuits', { biens: [], entrees: {} }), jF = await jeu('fb', { lignes: [], a_prouver: [], docs: [] }), jC = await jeu('concierge', { revenu: 'percu', lignes: [{ bien: 'b1', montants: { percu: 88400 } }], a_prouver: [] }); // inventé
    await jeu('taxe-tva', { ...taxe, cles_jeux: { nuits: jN, fb: jF, concierge: jC }, taxe_sejour: ['autres', 'booking'].map((plateforme) => ({ bien: 'b1', plateforme, statut: 'plateforme' })) }, '2026-01-03');
    await jeu('classement', { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(CFGC), verdicts_sha: empreinteVerdicts([]), lignes: [L('airbnb', '2031-05-17', 60000, { id: `BA|${'a'.repeat(64)}|1#0`, compte: 'BA' })] }, '2026-01-03'); // inventé
    const dF = cleDoc('f'.repeat(64), 'fec-1'); await faits.ajouter([[dF, { nom: 'fec.txt', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: 'fec-1', texte_sha: 'f'.repeat(64) }],
      ...[['614000', 700], ['108000', -700]].map(([compte_fec, m], i) => [cleFait({ type: 'fec', sha: 'f'.repeat(64), position: 10 + i, version: 'fec-1' }), { journal_fec: 'HA', date: '2031-03-04', compte_fec, reference: null, libelle_imprime: 'ZORGLUB', montant: Math.abs(m), sens_fec: m > 0 ? 'D' : 'C', champs: { ecriture_num: '1', piece_date: null, debit: Math.max(m, 0), credit: Math.max(-m, 0) }, texte_sha: 'f'.repeat(64) }])]); // inventé
    const jFec = await jeu('fec', { regle: 'r', version_code: 'fec-1', doc: dF, fichier: { id: 'x', modifie: null }, lignes: 2, totaux: {}, docs_sans_fait: 0 });
    await depot.etatEcrire(`base-liens:${AN}`, { maj: MAJ, liens: [] }); await depot.etatEcrire(`base-verdicts:${AN}`, { maj: MAJ, banque_maj: MAJ, version: VERSION_VERDICTS, verdicts: [] });
    await depot.etatEcrire(`base-liasse:${AN}`, { an: AN, version: VERSION_LIASSE, maj: MAJ, banque_maj: MAJ, fec_jeu: jFec, cases: [], juge: null, juge_sha: null, prec_sha: null, accuse_sha: null, prets_sig: null, f2031_jeu: null, interets_courus: { an: AN, statut: 'prouve', complet: true, od: [], total_lu: 0, prets: [], manquants: [], causes: [] },
      fin_lmnp: { sources_sha: await signatureFinLmnp({ fx: faits, an: AN, precA: null }), sejours_a_recevoir: { an: AN, sejours: [], causes: [], a_prouver: [], sans_montant: [], od: [], statut: 'prouve', complet: true } } });
  };
  const lancer = (o = {}) => rangerJournalLmnp(AN, { premiereAnnee: 9999, depot, faits, banque: async () => ({ ok: true, lignes: banque }), porte: async () => {}, maintenant: () => MAJ, cfgClassement: CFGC, cfgTaxe: CONFIG, biensConnus: [{ id: 'b1', nom: N1, type: 'bien' }], cfg: { ...LMNP, comptes: { BA: '512910' }, journaux: { BA: { code: 'BA', lib: 'Banque A' } } }, ...o });
  return { depot, faits, jeu, taxe, kT, complet, lancer, lu: () => depot.etatLire(`base-journal-lmnp:${AN}`) };
}

test('robot : jeux et faits lus en base et passés au module, écritures au journal, séjours retirés de la famille principale, clés dans les sources', async () => {
  const b = await base(); let vu, vuP; const ecriture = { journal: 'OD', date: '2031-05-15', piece: 'HA1', source: 'autre-profil|2031|x', lib: 'x', statut: 'reliee', lignes: [{ compte: KA, debit: 700, credit: 0, statut: 'reliee' }, { compte: C1, debit: 0, credit: 700, statut: 'reliee' }] }; // inventé
  const modules = { ecrituresAutreProfil: (e) => { vu = e; return { od: [ecriture], familles: [], ecartees: [], ecrits: ['booking|B1'] }; }, ecrituresPlateformes: (e) => { vuP = e; return { od: [], familles: [], ecartees: [] }; } };
  const r = await b.lancer({ modules }), j = await b.lu(); assert.equal(r.ok, true, JSON.stringify(r)); assert.deepEqual(vu.pieces.map((p) => [p.sorte, p.faits.length]), [['airbnb-autre-profil', 2], ['versements-booking', 2], ['versements-booking', 2]]); assert.deepEqual(vuP.versementsBooking, vu.pieces); assert.equal(vu.airbnbPrincipal.length, 2); assert.equal(vu.taxeTva.cle, b.kT); assert.equal(vu.od, null);
  assert.deepEqual(vuP.ecritsAilleurs, ['booking|B1']); assert.deepEqual([vuP.airbnbPrincipal.length, vuP.airbnbAutres.map((x) => x.length), vuP.taxeTva.cle, vuP.paypal], [2, [2], b.kT, null]); // lots A26j-2 et A26j-3 (récapitulatifs Booking de tous les biens)
  assert.equal(j.journal.balance[C1].solde, -700); assert.equal(j.journal.balance[C1].statut, 'prouve'); assert.ok(j.sources.autre_profil.includes(b.kT)); assert.deepEqual([j.autre_profil.od, j.autre_profil.ecrits], [1, 1]); // inventé
  assert.equal((await b.lancer({ modules })).deja, true); assert.doesNotMatch(JSON.stringify(r), /HA1|B1|b1/);
});

test('robot, lot export-booking-2026-1 : export Booking de l\'année relu en base, donné bien par bien au journal ; dépôt à part', async () => {
  const b = await base(), L1 = (type, etablissement, net, x = {}) => ({ reference: '9001', devise: 'EUR', date: '2031-06-20', montant: net, champs: { type, etablissement, statut: 'OK', prestataire: 'Booking.com B.V.', arrivee: '2031-06-10', depart: '2031-06-11', versement: `v${etablissement}`, taxe: 0, commission: 0, frais: 0, net, ...x } });
  const d = await b.faits, e = cleDoc('e'.repeat(64), 'export-booking-v1'); await d.ajouter([[e, { nom: 'x.csv', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: 'export-booking-v1', texte_sha: 'e'.repeat(64) }], ...[L1('Réservation', '111', 4000), L1('Dépôt de garantie', '111', 500), L1('Réservation', '222', 700)].map((v, i) => [cleFait({ type: 'export-booking', sha: 'e'.repeat(64), position: i + 1, version: 'export-booking-v1' }), { ...v, texte_sha: 'e'.repeat(64) }])]); // inventé
  await b.jeu('taxe-tva', { ...b.taxe, entrees: { pieces: [b.taxe.entrees.pieces[0], { sorte: 'export-booking', doc: e, illisible: null }] } }, '2026-01-04');
  let vu; const r = await b.lancer({ cfgTaxe: { ...CONFIG, biens: [{ id: 'b1', nuits: { booking: ['111'] } }, { id: 'b2', nuits: { booking: ['222'] } }] }, modules: { ecrituresAutreProfil: (x) => { vu = x; return { od: [], familles: [], ecartees: [], ecrits: [] }; } } });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.deepEqual(vu.pieces.map((p) => [p.sorte, p.bien, p.faits.length, p.hors]), [['airbnb-autre-profil', 'b1', 2, undefined], ['versements-booking', 'b1', 1, [{ type: 'Dépôt de garantie', versement: 'v111', date: '2031-06-20', net: 500 }]], ['versements-booking', 'b2', 1, []]]); // inventé
});

test('robot : liasse absente = familles refusées et dites ; jeu changé pendant le passage ou base muette : rien d\'écrit', async () => {
  const b = await base(), r = await b.lancer(); assert.equal(r.ok, true); assert.ok(r.raisons.some((x) => x.code === 'autre-profil-refusees' && x.nombre === 2)); assert.equal((await b.lu()).autre_profil.od, 0);
  const c = await base(); assert.equal((await c.lancer({ porte: async () => { await c.jeu('taxe-tva', { ...c.taxe, neuf: 1 }, '2026-01-03'); } })).code, 'entrees-changees'); assert.equal(await c.lu(), null);
  const p = await base(); assert.equal((await p.lancer({ porte: async () => { await p.jeu('paypal', { neuf: 1 }, '2026-01-03'); } })).code, 'entrees-changees'); assert.equal(await p.lu(), null); // lot A26j-3
  const d = await base(), vrai = d.faits.jeuActif; d.faits.jeuActif = async (id, an) => { if (id === 'taxe-tva') throw new Error('saturé'); return vrai(id, an); }; assert.equal((await d.lancer()).code, 'lecture-ratee'); assert.equal(await d.lu(), null);
});

test('robot, vrai module, de la base au journal : séjour Airbnb prouvé, séjours Booking sans crédit à prouver ; dette ouverte sans effet ; vraie configuration acceptée', async () => {
  const b = await base(); await b.complet(); const r = await b.lancer(), j = await b.lu(); assert.equal(r.ok, true, JSON.stringify(r)); const p = j.autre_profil; assert.deepEqual([p.erreur, p.od, p.familles.map((f) => [f.ecrites, f.prouvees])], [undefined, 3, [[1, 1], [2, 0]]], JSON.stringify(p));
  const e = j.journal.ecritures.filter((x) => String(x.source).startsWith('autre-profil|')); assert.equal(e.length, 3); assert.equal(j.journal.balance[C1].solde, -105600); assert.equal(e.flatMap((x) => x.lignes).filter((l) => l.compte === C1 && l.statut === 'reliee').reduce((t, l) => t + l.credit, 0), 71000); assert.equal(j.journal.controles.equilibre, true); // inventé
  assert.equal(j.journal.balance[KA].solde, 0); assert.doesNotMatch(JSON.stringify(r), /HA1|71000|60000/); // inventé
  const vrai = await b.lancer({ cfgTaxe: undefined }); assert.equal(vrai.ok, true); assert.equal((await b.lu()).autre_profil.erreur, undefined);
});

test('lot A77n : écritures de l\'autre profil au journal PG, reçues par le journal LMNP sans refus', () => {
  const PG = LMNP.journal_intermediaires, r = R(), e = E();
  assert.ok(r.od.length > 0); for (const o of r.od) assert.deepEqual([o.journal, o.journalLib], [PG.code, PG.lib]);
  const j = journalLmnp({ an: AN, banque: [], classement: e.classement, cfgClassement: req('../config/classement.json'), cfg: LMNP, od: [], odPlateformes: r.od, ouvertures: [], biensConnus: e.biensConnus, pieces: [] });
  assert.equal(j.erreur, undefined); assert.deepEqual(j.listes.refusees, []); assert.equal(j.ecritures.filter((x) => x.journal === PG.code && x.journalLib === PG.lib).length, r.od.length);
});

// Lot sejours-nuits-1 (27/12/2026) : séjour à cheval sur l'ouverture partagé par nuits. Cas : docs/lancements/LOT-sejours-nuits-1.json.
const PART = 'séjour partagé par nuits : la part des nuits d\'avant reste au compte de la plateforme, à prouver', ENTIER = /nuits d'un autre exercice comprises/;
const bA = L('airbnb', '2031-05-17', 60000), bB = L('booking', '2031-06-21', 28400); // inventé
const jambes = (r, code) => de(r, code)[0].lignes.map((l) => [l.compte, l.debit - l.credit, l.statut, l.raison]);
/** séjour Booking à cheval sur l'ouverture, seul dans son versement */
const CH = (depart = '2031-01-02', arrivee = '2030-12-31', brut = 21700, com = 3900, x = {}, date = '2031-01-08') => ({ bk: [BK('B0', arrivee, depart, date, 'v0', brut, com, x)], banque: [bA, L('booking', '2031-01-08', brut - com)] }); // inventé
const juste = (r) => { for (const f of r.familles) { assert.equal(f.brut, f.brut_ecrit + f.brut_ecarte + f.nuits_avant.reduce((t, x) => t + x.brut, 0)); assert.ok(f.brut_a_cheval <= f.brut_ecrit); } return r; };
const entier = (r, code, montant, cheval = montant) => { juste(r); const l = jambes(r, code); assert.equal(l.at(-1)[1], -montant); assert.ok(l.every((y) => y[2] === 'a-prouver' && ENTIER.test(y[3]))); assert.equal(r.familles.reduce((t, y) => t + y.brut_a_cheval, 0), cheval); assert.deepEqual(r.familles.flatMap((y) => y.nuits_avant), []); };

test('partage par nuits : deux nuits, une par année ; loyer et commission reliés, compte de la plateforme à prouver', () => {
  const r = juste(R(CH())), [o] = de(r, 'B0'), f = fam(r, 'booking');
  assert.deepEqual([o.date, o.statut], ['2031-01-02', 'a-prouver']);
  assert.deepEqual(jambes(r, 'B0'), [[KB, 8900, 'a-prouver', PART], ['622620', 1950, 'reliee', null], [C1, -10850, 'reliee', null]]); // inventé
  assert.deepEqual([f.etat, f.raisons, f.brut, f.brut_ecrit, f.ecrites, f.prouvees, f.brut_prouve, f.brut_a_cheval], ['incomplete', [PART], 21700, 10850, 1, 0, 10850, 0]); // inventé
  assert.deepEqual(f.nuits_avant, [{ source: 'k0', brut: 10850, net: 8900, nuits_avant: 1, nuits: 2 }]); assert.deepEqual(fam(r, 'airbnb').nuits_avant, []); // inventé
});

test('partage par nuits : doute de paiement, taxe du couple ou profil principal non lu : partagé, trois lignes à prouver', () => {
  const b = CH(), cas = [[{ ...b, banque: [bA] }, /introuvable au centime/], [{ ...b, valeur: { taxe_sejour: [{ bien: 'b1', plateforme: 'autres', statut: 'plateforme' }, { bien: 'b1', plateforme: 'booking', statut: 'a-prouver' }] } }, /taxe de séjour à prouver/], [{ ...b, banque: [bA, L('booking', '2031-01-08', 17800), L('booking', '2031-01-09', 17800)] }, /ambigu/], [CH('2031-01-02', '2030-12-31', 21700, 3900, {}, '2030-12-31'), /hors de l'exercice/], [CH('2031-01-02', '2030-12-31', 21700, 3900, {}, '2032-01-04'), /hors de l'exercice/]]; // inventé
  for (const [o, re] of cas) { const r = juste(R(o)), l = jambes(r, 'B0'); assert.deepEqual(l.map((y) => y.slice(0, 3)), [[KB, 8900, 'a-prouver'], ['622620', 1950, 'a-prouver'], [C1, -10850, 'a-prouver']]); for (const y of l) { assert.match(y[3], re); assert.doesNotMatch(y[3], ENTIER); assert.equal(y[3].includes(PART), y[0] === KB); } assert.equal(fam(r, 'booking').brut_prouve, 0); } // inventé
  const air = AIR(...SA, PAY('2031-01-04', [['HA5', '2030-12-29', '2031-01-03', 10000, 1000]])), r = juste(R({ air, x: { airbnbPrincipal: null } })); assert.match(raison(r, 'HA5'), /profil principal non lus/); assert.equal(jambes(r, 'HA5').at(-1)[1], -4000); // inventé
});

test('partage par nuits : Airbnb, trois nuits avant et deux après ; montants impairs : les deux années redonnent le total', () => {
  const r = juste(R({ air: AIR(...SA, PAY('2031-01-04', [['HA5', '2030-12-29', '2031-01-03', 10000, 1000]])), banque: [bA, bB, L('airbnb', '2031-01-05', 9000)] })); // inventé
  assert.deepEqual(jambes(r, 'HA5').map((l) => l.slice(0, 3)), [[KA, 3600, 'a-prouver'], ['622620', 400, 'reliee'], [C1, -4000, 'reliee']]); assert.deepEqual([fam(r, 'airbnb').prouvees, fam(r, 'airbnb').brut_prouve], [1, 75000]); // inventé
  for (const [brut, com] of [[21701, 3900], [21700, 3901], [21703, 50], [10001, 9999]]) for (const debut of ['2030-12-31', '2030-12-29']) { // inventé
    const s = juste(R(CH('2031-01-02', debut, brut, com))), n = debut === '2030-12-31' ? [1, 2] : [3, 4], [a] = fam(s, 'booking').nuits_avant, l = Object.fromEntries(jambes(s, 'B0').map((y) => [y[0], y[1]]));
    assert.deepEqual([a.nuits_avant, a.nuits], n); assert.equal(a.brut, Math.round((brut * n[0]) / n[1])); assert.equal(a.net, Math.round(((brut - com) * n[0]) / n[1])); assert.equal(a.brut - l[C1], brut); assert.equal(a.net + (l[KB] || 0), brut - com); assert.ok((l['622620'] || 0) >= 0);
  }
});

test('partage par nuits : arrivée le 1er janvier, clôture, année entière : jamais partagé', () => {
  let r = juste(R({ ...CH('2031-01-03', '2031-01-01'), })); assert.deepEqual(jambes(r, 'B0').map((l) => l.slice(1, 3)), [[17800, 'reliee'], [3900, 'reliee'], [-21700, 'reliee']]); // inventé
  for (const [a, d] of [['2031-12-30', '2032-01-03'], ['2030-12-31', '2032-01-02']]) { r = juste(R({ bk: [...SB, BK('B0', a, d, '2031-12-29', 'v0', 9000, 900)] })); assert.equal(de(r, 'B0').length, 0); assert.match(ecarte(r), /à cheval sur la clôture/); assert.deepEqual(fam(r, 'booking').nuits_avant, []); } // inventé
});

test('pas de partage : Airbnb de 28 nuits, plusieurs lignes du même numéro ; Booking de 28 nuits : partagé', () => {
  const air = (...v) => R({ air: AIR(...SA, ...v) }), P = (date, debut, fin, brut = 10000) => PAY(date, [['HA5', debut, fin, brut, 1000]]); // inventé
  entier(air(P('2031-01-04', '2030-12-15', '2031-01-12')), 'HA5', 10000); assert.equal(fam(juste(air(P('2031-01-04', '2030-12-16', '2031-01-12'))), 'airbnb').nuits_avant[0].nuits, 27); // inventé
  entier(air(P('2031-01-04', '2030-12-29', '2031-01-03'), P('2031-01-14', '2030-12-29', '2031-01-03', 4000)), 'HA5', 10000, 14000); // inventé
  entier(air(P('2030-12-10', '2030-12-01', '2030-12-29'), P('2031-01-04', '2030-12-29', '2031-01-03')), 'HA5', 10000); // ligne d'une autre année (inventé)
  assert.deepEqual(fam(juste(R(CH('2031-01-12', '2030-12-15'))), 'booking').nuits_avant.map((x) => x.nuits), [28]);
});

test('pas de partage : doute de la ligne, numéro absent, net nul ; résolution du même numéro : séjour partagé, résolution entière', () => {
  entier(R(CH('2031-01-02', '2030-12-31', 21700, 3900, { taxe: 0 })), 'B0', 21700); entier(R(CH('2031-01-02', '2030-12-31', 21700, 21700)), 'B0', 21700); entier(R(CH('2031-01-02', '2030-12-31', 21700, 3900, { champs: { statut: 'autre' } })), 'B0', 21700); // inventé
  const sans = CH(); sans.bk[0].reference = null; entier(R(sans), 'k0', 21700); // inventé
  const air = (...l) => R({ air: AIR(...SA, PAY('2031-01-04', l)) }), H = ['HA5', '2030-12-29', '2031-01-03', 10000, 1000]; // inventé
  entier(air([...H, { statut: 'Annulée par le voyageur' }]), 'HA5', 10000); entier(air(H, ['HA5', '2030-12-29', '2031-01-03', -2000, null, { type: 'Régularisation de la résolution' }]), 'HA5', 10000, 8000); // inventé
  const r = juste(air(H, ['HA5', '2030-12-29', '2031-01-03', 2000, null, { type: 'Régularisation de la résolution' }])); assert.deepEqual(de(r, 'HA5').map((o) => o.lignes.at(-1).credit).sort((a, b) => a - b), [2000, 4000]); assert.equal(fam(r, 'airbnb').brut_a_cheval, 2000); // inventé
  const e = E(CH()); e.pieces[1].hors = [{ type: 'd', versement: 'v0', date: '2031-01-08', net: 100 }]; const h = ecrituresAutreProfil(e); assert.match(raison(h, 'B0'), /dépôt de garantie/); entier(h, 'B0', 21700); // inventé
});

test('partage par nuits : l\'autre séjour du versement reste relié ; séjour au 418 ou déjà lu : écarté ; famille refusée : liste vide', () => {
  const o = CH(); let r = juste(R({ bk: [...o.bk, BK('B9', '2031-01-02', '2031-01-04', '2031-01-08', 'v0', 10000, 1000)], banque: [bA, L('booking', '2031-01-08', 26800)] })); // inventé
  assert.ok(jambes(r, 'B9').every((l) => l[2] === 'reliee')); assert.ok(jambes(r, 'B0').filter((l) => l[0] !== KB).every((l) => l[2] === 'reliee')); assert.deepEqual([fam(r, 'booking').prouvees, fam(r, 'booking').brut_prouve], [1, 20850]); // inventé
  r = juste(R({ ...o, x: { sejoursARecevoir: { an: AN, causes: [], sejours: [{ plateforme: 'booking', code: 'B0' }] } } })); assert.equal(de(r, 'B0').length, 0); assert.match(ecarte(r), /418/); assert.deepEqual(fam(r, 'booking').nuits_avant, []);
  r = R({ ...o, percu: 1 }); refuse(r, /total perçu/); assert.deepEqual(r.familles.map((f) => f.nuits_avant), [[], []]);
});

test('robot, lot restes-plateformes-1 : relevé Booking de janvier suivant lu en base : aucun séjour à cheval, clé dans les sources ; changé pendant le passage : rien rangé ; lecture ratée : phrase gardée, journal rangé', async () => {
  const b = await base(), sha = 'd'.repeat(64), d = cleDoc(sha, VERSION_BOOKING_MOIS), resa = (etablissement, arrivee, depart, nuits) => ({ reference: `9${etablissement}`, texte_sha: sha, champs: { etablissement, statut: 'OK', arrivee, depart, nuits, facture: 'F1' } });
  await b.jeu('nuits', { version_code: VERSION_NUITS, biens: [], entrees: {} });
  const ranger = async (l, le) => { const k = cleJeu('nuits', AN + 1, l); await b.faits.ajouter([[k, l], [cleFin('nuits', AN + 1, new Date(`${le}T01:00:00.000Z`)), { jeu: k, version_code: 'x' }]]); return k; };
  await b.faits.ajouter([[d, { nom: 'x.xls', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: VERSION_BOOKING_MOIS, texte_sha: sha }], ...ETABLISSEMENTS.map((e, i) => [cleFait({ type: TYPE_BOOKING_MOIS, sha, position: i + 1, version: VERSION_BOOKING_MOIS }), resa(e, '2032-01-05', '2032-01-08', 3)])]);
  let dit; const modules = { ecrituresPlateformes: (e) => { dit = e.sansBookingACheval; return { od: [], familles: [], ecartees: [], non_calculees: [] }; } };
  assert.equal((await b.lancer({ modules })).ok, true); assert.equal(dit, false, 'jeu suivant absent'); assert.equal('nuits_suivant' in (await b.lu()).sources, false);
  const k = await ranger({ version_code: VERSION_NUITS, biens: [], entrees: { releves_mois: [{ mois: '2032-01', doc: d, illisible: null }] } }, '2026-02-02');
  const vrai = b.faits.jeuActif; let n = 0; b.faits.jeuActif = async (id, an) => { const x = await vrai(id, an); return id === 'nuits' && an === AN + 1 && n++ ? { ...x, cle: 'autre' } : x; };
  assert.equal((await b.lancer({ modules })).code, 'entrees-changees');
  b.faits.jeuActif = vrai;
  assert.equal((await b.lancer({ modules })).deja, false); assert.equal(dit, true); assert.equal((await b.lu()).sources.nuits_suivant, k); assert.equal((await b.lancer({ modules })).deja, true);
  b.faits.jeuActif = async (id, an) => { if (an === AN + 1) throw new Error('saturé'); return vrai(id, an); }; const r = await b.lancer({ modules }); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(dit, false);
  b.faits.jeuActif = vrai; const f = b.faits.faitsDuDoc; b.faits.faitsDuDoc = async (t, ...a) => { if (t === TYPE_BOOKING_MOIS) throw new Error('saturé'); return f(t, ...a); }; assert.equal((await b.lancer({ modules })).ok, true); assert.equal(dit, false);
});
