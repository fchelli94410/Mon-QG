// Lot dates-autre-profil-1 (29/12/2026) : date de papier des écritures de l'autre profil. Écrit d'après docs/lancements/LOT-dates-autre-profil-1.json ;
// harnais recopié de tests/compta-lot-arles-brut-1.test.js. Tout est inventé.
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

test('Airbnb : date de papier = colonne « Date » du fait de l\'export ; date d\'écriture = fin du séjour, inchangée', () => {
  const r = R({ air: AIR(PAY('2031-05-20', [['HA1', '2031-05-12', '2031-05-15', 71000, 11000]])), banque: [L('airbnb', '2031-05-21', 60000), L('booking', '2031-06-21', 28400)] }), [o] = de(r, 'HA1');
  assert.equal(o.date, '2031-05-15'); assert.equal(o.pieceDate, '2031-05-20');
});

test('Booking : récapitulatif sans date d\'émission : aucune date de papier, ni paiement, ni départ, ni fin du mois', () => {
  const r = R(); for (const c of ['B1', 'B2']) { const [o] = de(r, c); assert.ok(o); assert.equal('pieceDate' in o, false, c); }
});

test('Airbnb : « Date » avant l\'arrivée ou plus de 31 jours après : aucune date de papier', () => {
  let r = R({ air: AIR(...SA, PAY('2030-12-30', [['HA0', '2031-01-02', '2031-01-04', 5000, 500]])) }); assert.equal('pieceDate' in de(r, 'HA0')[0], false); // inventé
  r = R({ air: AIR(...SA, PAY('2031-08-20', [['HA2', '2031-07-01', '2031-07-04', 5000, 500]])) }); assert.equal('pieceDate' in de(r, 'HA2')[0], false); // inventé
  assert.equal(de(r, 'HA1')[0].pieceDate, '2031-05-15');
});

test('Airbnb : 31 jours pile après l\'arrivée = gardée ; 32 = rien', () => {
  let r = R({ air: AIR(...SA, PAY('2031-08-01', [['HA3', '2031-07-01', '2031-07-04', 5000, 500]])) }); assert.equal(de(r, 'HA3')[0].pieceDate, '2031-08-01'); // inventé
  r = R({ air: AIR(...SA, PAY('2031-08-02', [['HA3', '2031-07-01', '2031-07-04', 5000, 500]])) }); assert.equal('pieceDate' in de(r, 'HA3')[0], false); // inventé
});

test('Airbnb : séjour commencé en décembre d\'avant, payé avant le 1er janvier : date de papier gardée hors de l\'exercice', () => {
  const r = R({ air: AIR(...SA, PAY('2030-12-31', [['HA4', '2030-12-30', '2031-01-03', 8000, 800]])) }), o = de(r, 'HA4')[0]; // inventé
  assert.ok(o); assert.equal(o.pieceDate, '2030-12-31'); assert.equal(o.date, '2031-01-03');
});

test('Airbnb : date impossible dans le fait : jamais prise ni corrigée, aucune exception', () => {
  const r = ecrituresAutreProfil(E({ air: AIR(...SA, PAY('2031-02-30', [['HA5', '2031-02-01', '2031-02-04', 5000, 500]])) })); // inventé
  assert.equal(r.erreur, undefined); assert.ok(r.od.every((o) => o.piece !== 'HA5' || !('pieceDate' in o)));
});

test('seule la date de papier s\'ajoute : écritures, ordre, sources, pièces, lignes et familles comme sans elle', () => {
  const r = R({ air: AIR(...SA, PAY('2031-08-02', [['HA3', '2031-07-01', '2031-07-04', 5000, 500]])) }), sans = r.od.map(({ pieceDate, ...o }) => o);
  assert.deepEqual(sans.map((o) => [o.source, o.piece, o.date, o.statut]), r.od.map((o) => [o.source, o.piece, o.date, o.statut]));
  assert.deepEqual(r.od.map((o) => Object.keys(o).filter((k) => k !== 'pieceDate')), r.od.map(() => ['journal', 'journalLib', 'date', 'piece', 'source', 'lib', 'statut', 'lignes']));
});

test('version du module augmentée', async () => {
  const { VERSION_AUTRE_PROFIL } = await import('../compta/preuves/journal-autre-profil.js'); assert.equal(VERSION_AUTRE_PROFIL, 'journal-autre-profil-6');
});
