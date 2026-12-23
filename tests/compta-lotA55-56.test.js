// Lot A-55-56 (22/12/2026, actions 55 et 56) : taxe de séjour jugée séjour par séjour sur les relevés des plateformes, franchise en base
// et TVA autoliquidée. Données INVENTÉES (dépôt public) : biens « b1 », « b2 », n° et montants fictifs. Cas de docs/lancements/LOT-A-55-56.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { faitsTaxeAbritel, faitsVersementsBooking, VERSION_TAXE_ABRITEL, VERSION_VERSEMENT_BOOKING } from '../compta/faits/releves-taxe.js';
import { LECTEURS_FACTURES } from '../compta/faits/factures.js';
import { DIRECTS } from '../compta/faits/taxe-releves.js';
import { jeuTaxeTva, statutTva, controle445, messageTaxeTva } from '../compta/faits/taxe-tva.js';
import { faitsAirbnb, jeuAirbnb } from '../compta/faits/airbnb.js';
import { faitsAbritel, jeuAbritel } from '../compta/faits/abritel.js';
import { memesPieces } from '../api/_compta_pieces_nuits.js';
import { rangerTaxeTva, configTaxeTva, comptes, LECTEUR_TAXE } from '../api/_compta_faits_taxe.js';
import { avecAnnee } from '../api/_compta_pieces_nuits.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { faitsBookingSejours, faitsReleveAnnuel } from '../compta/faits/releves-nuits.js';

const json = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
const AN = 2025, MAINTENANT = new Date('2026-12-22T00:00:00Z');
const VRAIE = json('config/taxe-tva.json');
const F = (/** @type {string} */ texte, id = 'F1') => ({ octets: Buffer.from(texte), nom: `${id}.csv`, id, modifie: '2026-12-01T00:00:00Z' });

// ---------- relevés inventés ----------
const PE = 'Taxes perçues et versées par Abritel | ', PV = 'Taxes perçues et versées par vous | ';
const COL_AB = ['N° de propriété', 'N° de réservation', "Date d'arrivée", 'Date de départ', 'Nombre de nuits', 'Nom de la juridiction', 'Niveau de juridiction', 'Type de taxe', `${PE}Taxes envoyées à Abritel`, `${PE}Devise`, `${PE}Taxes versées par Abritel`, `${PE}Devise locale`,
  `${PV}Taxes qui vous sont envoyées`, `${PV}Devise`, `${PV}Taxes versées par vous*`, `${PV}Devise locale`];
const q = (/** @type {any[]} */ l, sep = ';') => l.map((x) => `"${x}"`).join(sep);
/** ligne du rapport : [propriété, n°, arrivée, départ, nuits, taxe], options */
const lab = (/** @type {any[]} */ [p, n, a, d, nu, t], o = /** @type {any} */ ({})) => q([p, n, a, d, nu, o.lieu || 'Ville', 'CITY', 'Taxe', o.envoyee || t, o.devise || 'EUR', t, 'EUR', o.vous || '0.00', 'EUR', o.vous || '0.00', 'EUR']);
const rapport = (/** @type {string[]} */ l, tete = COL_AB) => '\uFEFF' + [q(tete), ...l, '"* note du rapport"'].join('\r\n') + '\r\n';
const R1 = ['900', 'HA-1', '6 janvier 2025', '9 janvier 2025', 3, '6.00'], R2 = ['900', 'HA-2', '1 août 2025', '3 août 2025', 2, '4.00']; // inventé
const COL_BK = ['Type', 'Numéro de réservation', 'Arrivée', 'Checkout', 'Nom du client', 'Prestataire de paiement', 'Statut de la réservation', 'Devise', 'Taxe de séjour', 'Statut du paiement', 'Montant', 'Commission', 'Frais de service de paiement', 'Net', 'Date du paiement', 'Identifiant du paiement'];
/** ligne de versement : Montant 110, taxe −10, commission −15, frais −1, net 84 (inventé) */
const lbk = (/** @type {string} */ n, /** @type {string} */ a, /** @type {string} */ d, o = /** @type {any} */ ({})) => q([o.type || 'Réservation', n, a, d, 'Nomfictif', 'Booking', o.statut || 'ok', 'EUR', o.taxe || '-10.00', 'by_booking', '110.00', '-15.00', '-1.00', o.net || '84.00', o.le || '8 août 2025', o.id || `V${n}`], ',');
const versements = (/** @type {string[]} */ l, tete = COL_BK) => [q(tete, ','), ...l].join('\n') + '\n';

test('lecteurs : valeurs imprimées en centimes, note « * » écartée, mois abrégés, aucun nom de voyageur gardé', () => {
  const a = faitsTaxeAbritel(F(rapport([lab(R1)])));
  assert.equal(a.faits.length, 1);
  assert.ok(a.faits[0][0].startsWith('fait:taxe-abritel:') && a.faits[0][0].endsWith(VERSION_TAXE_ABRITEL));
  const c = a.faits[0][1].champs;
  assert.deepEqual([a.faits[0][1].reference, c.propriete, c.arrivee, c.depart, c.nuits, c.envoyee, c.versee, c.vous_envoyee, c.vous_versee], ['HA-1', '900', '2025-01-06', '2025-01-09', 3, 600, 600, 0, 0]); // inventé
  const b = faitsVersementsBooking(F(versements([lbk('11', '31 déc. 2024', '2 janv. 2025', { le: '3 févr. 2025' }), lbk('12', '30 juil. 2025', '1 août 2025')])));
  assert.deepEqual(b.faits.map(([, v]) => [v.reference, v.champs.arrivee, v.champs.depart, v.date, v.montant, v.champs.taxe, v.champs.net]), [['11', '2024-12-31', '2025-01-02', '2025-02-03', 11000, -1000, 8400], ['12', '2025-07-30', '2025-08-01', '2025-08-08', 11000, -1000, 8400]]); // inventé
  assert.ok(b.faits[0][0].endsWith(VERSION_VERSEMENT_BOOKING));
  assert.ok(!JSON.stringify([a, b]).includes('Nomfictif'));
});

test('lecteurs : colonne absente ou en double, ligne coupée, date impossible, montant ou nuits illisibles, n° vide = fichier entier refusé', () => {
  assert.throws(() => faitsTaxeAbritel(F(rapport([lab(R1)], COL_AB.map((x) => (x === 'Nombre de nuits' ? 'Nuits' : x))))), /colonnes absentes.*Nombre de nuits/);
  assert.throws(() => faitsTaxeAbritel(F(rapport([lab(R1)], COL_AB.map((x) => (x === 'Type de taxe' ? 'Nombre de nuits' : x))))), /en double/);
  assert.throws(() => faitsTaxeAbritel(F(rapport([lab(R1).split(';').slice(0, 9).join(';')]))), /coupée/);
  assert.throws(() => faitsTaxeAbritel(F(rapport([lab(['900', 'HA-1', '31 février 2025', '2 mars 2025', 2, '1.00'])]))), /arrivée illisible/);
  assert.throws(() => faitsTaxeAbritel(F(rapport([lab(['900', 'HA-1', '1 mars 2025', '2 mars 2025', 1, 'abc'])]))), /taxe illisible/);
  assert.throws(() => faitsTaxeAbritel(F(rapport([lab(['900', 'HA-1', '1 mars 2025', '2 mars 2025', '', '1.00'])]))), /nuits illisibles/);
  assert.throws(() => faitsTaxeAbritel(F(rapport([lab(['900', '', '1 mars 2025', '2 mars 2025', 1, '1.00'])]))), /vide/);
  assert.throws(() => faitsVersementsBooking(F(versements([lbk('1', '1 foo. 2025', '2 août 2025')]))), /arrivée illisible/);
  assert.throws(() => faitsVersementsBooking(F(versements([lbk('1', '1 août 2025', '2 août 2025', { taxe: 'x' })]))), /taxe illisible/);
});

// ---------- configuration inventée ----------
const CONFIG = {
  biens: [{ id: 'b1', nuits: { abritel: true, booking: ['111'] } }, { id: 'b9', nuits: { booking: ['999'] } }],
  taxe: { plateformes: { airbnb: { type: 'export', jeu: 'airbnb', lecteur: 'airbnb', annulees: ['Annulée par le voyageur'], champs: { taxes_reversees: { role: 'plateforme', dansBrut: 'controle' } } }, abritel: { type: 'export', jeu: 'abritel', releve: 'taxe-abritel', champs: {} },
    booking: { type: 'facture', jeux: [], releve: 'versements-booking', attendu: { type: 'Réservation', statut: 'ok', statut_paiement: 'by_booking' }, delaiBanque: 7, reglesBanque: ['booking'] } },
  autresProfils: [{ bien: 'b2', nom: 'autres plateformes', releve: 'airbnb-autre-profil', regle: 'airbnb', annonce: '^Annonce Deux', total: { jeu: 'concierge', etiquette: 'percu' } }], manque: 'aucune source' },
  tva: { seuil: 3, prestations: [], comptes: '^445', biens: { b1: { statut: 'a-prouver', source: 's', raison: 'r' }, b2: { statut: 'a-prouver', source: 's', raison: 'r' } } },
  versions: {}, lecture: { devise: 'EUR', proprietes: { 900: 'b1', 901: 'b2' }, statutsAbritel: { 'Réservée': 'ok', 'Annulée': 'annulee' }, statutsBooking: { OK: 'ok', CANCELLED: 'annulee' }, codes_postaux: { '00001': 'b1' }, typesAirbnb: { 'Réservation': { frais: true } } }
};
const piece = (/** @type {string} */ sorte, /** @type {any} */ lu, bien = 'b1', plus = {}) => ({ sorte, bien, doc: lu.doc[0], modifie: '2026-12-01T00:00:00Z', illisible: null, faits: lu.faits, ...plus });
const annuel = (/** @type {string} */ plateforme, /** @type {string} */ reference, /** @type {number} */ nuits, /** @type {number} */ sejours) => ({ sorte: 'annuel', plateforme, doc: `doc:${plateforme}`, illisible: null, faits: [['k', { reference, periode_imprimee: null, champs: { nuits, sejours, plateforme } }]] });
const sejours = (/** @type {any[][]} */ l) => ({ sorte: 'sejours', plateforme: 'booking', doc: 'doc:s', illisible: null, faits: l.map(([ref, arrivee, depart, nuits, statut = 'OK', etablissement = '111'], i) => [`s${i}`, { reference: ref, champs: { arrivee, depart, nuits, statut, etablissement } }]) });
/** jeu « abritel » : [n°, arrivée, départ, statut, remises] ; brut 100, déductions 10, payé 90 (inventé) */
const jeuAb = (/** @type {any[][]} */ l) => ({ jeu: 'jeu:abritel', lignes: l.map(([reservation], i) => ({ fait: `a${i}`, bien: 'b1', brut: 10000, frais: 1000, reservation })), faits: Object.fromEntries(l.map(([, arrivee, depart, statut = 'Réservée', remis = 0, paye = 9000], i) => [`a${i}`, { montant: paye, champs: { arrivee, depart, statut, lodging_tax_remits: remis } }])) });
const J1 = ['HA-1', '6 janvier 2025', '9 janvier 2025'], J2 = ['HA-2', '1 août 2025', '3 août 2025'];
/** rapport de l'année d'avant, toujours exigé : un séjour de 2024 qui ne touche pas 2025 (inventé) */
const AVANT = piece('taxe-abritel', faitsTaxeAbritel(F(rapport([lab(['900', 'HA-V', '1 mai 2024', '3 mai 2024', 2, '4.00'])]), 'F24')));
const juger = (/** @type {any} */ entrees, bien = 'b1', pl = 'abritel', config = CONFIG) => { const j = jeuTaxeTva(AN, entrees, /** @type {any} */ (config), MAINTENANT).jeu[1]; return { s: j.taxe_sejour.find((/** @type {any} */ x) => x.bien === bien && x.plateforme === pl), j }; };
/** doutes 706 écrits ligne par ligne (sans la ligne générale d'un couple à prouver) */
const doutes706 = (/** @type {any} */ j) => j.a_prouver_706.filter((/** @type {any} */ x) => !x.couple);
const abri = (/** @type {string[]} */ lignes, /** @type {any[][]} */ payes, n = [5, 2], plus = /** @type {any[]} */ ([])) => juger({ pieces: [piece('taxe-abritel', faitsTaxeAbritel(F(rapport(lignes)))), AVANT, ...plus], abritel: jeuAb(payes), nuits: { jeu: 'n', pieces: [annuel('abritel', '00001', n[0], n[1])] } });

test('Abritel : chaque séjour au rapport officiel, versé par Abritel, rien par l\'exploitant = plateforme ; même rapport dans trois dossiers = compté une fois', () => {
  const lu = faitsTaxeAbritel(F(rapport([lab(R1), lab(R2)])));
  const { s, j } = abri([lab(R1), lab(R2)], [J1, J2], [5, 2], [piece('taxe-abritel', lu), piece('taxe-abritel', lu, 'b2')]);
  assert.equal(s.statut, 'plateforme', s.raison);
  assert.deepEqual([s.reservations, s.nuits, s.taxe_plateforme, s.taxe_utilisateur], [2, 5, 1000, 0]); // inventé
  assert.equal(j.taxe_dans_706.length, 0);
  // déductions 10,00 et taxes 6,00 et 4,00 : la taxe pourrait être dans les déductions, donc dans le brut (inventé)
  assert.equal(doutes706(j).length, 2);
});

test('Abritel : séjour à cheval lu au rapport de l\'année d\'avant, séjour de fin d\'année pas encore payé, régularisation d\'un séjour ancien', () => {
  const avant = faitsTaxeAbritel(F(rapport([lab(['900', 'HA-0', '30 décembre 2024', '2 janvier 2025', 3, '6.00'])]), 'F0')); // inventé
  const fin = ['900', 'HA-9', '31 décembre 2025', '2 janvier 2026', 2, '4.00']; // inventé
  const { s } = abri([lab(R1), lab(fin)], [J1, ['HA-ancien', '1 mars 2021', '2 mars 2021']], [5, 2], [piece('taxe-abritel', avant)]);
  assert.equal(s.statut, 'plateforme', s.raison);
  assert.deepEqual([s.reservations, s.hors_annee], [3, 1]);
  // séjour à cheval payé, sans le rapport de l'année d'avant : jamais oublié
  assert.match(abri([lab(R1)], [J1, ['HA-0', '30 décembre 2024', '2 janvier 2025']], [3, 1]).s.raison, /HA-0 \(absente du rapport/);
});

test('Abritel : à prouver — absente du rapport, propriété inconnue, taxe à reverser par l\'exploitant, taxe nulle, dates différentes, ligne en double, statut inconnu', () => {
  const cas = /** @type {[any, RegExp][]} */ ([
    [abri([lab(R1)], [J1, J2]), /HA-2 \(absente du rapport/],
    [abri([lab(R1), lab(['999', 'HA-2', '1 août 2025', '3 août 2025', 2, '4.00'])], [J1]), /propriété inconnue/],
    [abri([lab(R1), lab(R2, { vous: '4.00' })], [J1, J2]), /à reverser par l'exploitant/],
    [abri([lab(R1), lab(['900', 'HA-2', '1 août 2025', '3 août 2025', 2, '0.00'])], [J1, J2]), /absente, nulle ou différente/],
    [abri([lab(R1), lab(R2, { envoyee: '5.00' })], [J1, J2]), /absente, nulle ou différente/],
    [abri([lab(R1), lab(R2, { devise: 'USD' })], [J1, J2]), /absente, nulle ou différente/],
    [abri([lab(R1), lab(R2)], [J1, ['HA-2', '1 août 2025', '4 août 2025']]), /dates différentes/],
    [abri([lab(R1), lab(R2), lab(R2)], [J1, J2]), /en double/],
    [abri([lab(R1), lab(R2), lab(['900', 'HA-2', '1 août 2025', '3 août 2025', 2, '5.00'])], [J1, J2]), /en double ou différentes/],
    [abri([lab(R1), lab(R2)], [J1, [...J2, 'Nouveau']]), /statut inconnu/],
    [abri([lab(R1), lab(R2)], [J1, [...J2, 'Annulée']]), /annulée, mais taxée/],
    [abri([lab(R1), lab(R2)], [J1, [...J2, 'Réservée', 300]]), /remise à l'exploitant/],
    [abri([lab(R1), lab(R2)], [J1, J2], [9, 2]), /plus que ceux jugés/],
    [abri([lab(R1), lab(R2)], [J1, J2], [5, 3]), /plus que ceux jugés/]
  ]);
  for (const [{ s }, re] of cas) { assert.equal(s.statut, 'a-prouver', String(re)); assert.match(s.raison, re); }
  // deux juridictions pour une réservation : permis, additionnées
  const deux = abri([lab(R1), lab(R2), lab(R2, { lieu: 'Région' })], [J1, J2]).s;
  assert.deepEqual([deux.statut, deux.taxe_plateforme], ['plateforme', 1400]); // inventé
});

test('Abritel : ligne « à prouver » du vrai jeu Abritel jamais oubliée (montants, date de paiement, devise, propriété) ; autre bien ou autre année = sans effet', () => {
  const source = { annee: 'paiement', devise: 'EUR', proprietes: { 900: 'b1', 901: 'b2' } };
  const ligne = (/** @type {any} */ o) => ({ date: '2025-08-02', reference: 'HA-2', montant: 9000, devise: 'EUR', ...o, champs: { propriete: '900', statut: 'Réservée', arrivee: '1 août 2025', depart: '3 août 2025', brut: 10000, deductions: 1000, paiement: 9000, lodging_tax_remits: 0, impots_retenus: 0, ...(o.champs || {}) } }); // inventé
  const jeu = (/** @type {any} */ o) => {
    const faits = /** @type {[string, any][]} */ ([['f1', ligne({ reference: 'HA-1', champs: { arrivee: '6 janvier 2025', depart: '9 janvier 2025' } })], ['f2', ligne(o)]]);
    const c = jeuAbritel(AN, [{ doc: 'doc:x', id: 'x', modifie: null, faits }], source, { fec: null, jeuFec: null }, MAINTENANT).jeu[1];
    assert.equal(c.a_prouver.length, 1); return { jeu: 'jeu:abritel', lignes: c.lignes, a_prouver: c.a_prouver, faits: Object.fromEntries(faits) };
  };
  const s = (/** @type {any} */ o) => juger({ pieces: [piece('taxe-abritel', faitsTaxeAbritel(F(rapport([lab(R1)])))), AVANT], abritel: jeu(o), nuits: { jeu: 'n', pieces: [annuel('abritel', '00001', 3, 1)] } }).s;
  for (const o of [{ champs: { brut: 10300 } }, { date: null }, { devise: 'USD' }, { champs: { propriete: '999' } }, { reference: null }, { date: null, champs: { arrivee: 'illisible' } }]) { const r = s(o); assert.equal(r.statut, 'a-prouver', JSON.stringify(o)); assert.match(r.raison, /relevé des paiements à prouver/); } // inventé
  assert.equal(s({ devise: 'USD', champs: { propriete: '901' } }).statut, 'plateforme', 'autre bien');
  assert.equal(s({ devise: 'USD', champs: { arrivee: '1 mars 2021', depart: '2 mars 2021' } }).statut, 'plateforme', 'autre année');
});

test('Abritel : 706 — taxe plus grande que les déductions = hors du brut ; impôts retenus non nuls = 706 à prouver ; remise à l\'exploitant sur une annulée = à prouver', () => {
  const grande = ['900', 'HA-1', '6 janvier 2025', '9 janvier 2025', 3, '10.01']; // inventé (déductions 10,00)
  const { s, j } = abri([lab(grande)], [J1], [3, 1]);
  assert.deepEqual([s.statut, doutes706(j).length], ['plateforme', 0]);
  assert.equal(doutes706(abri([lab(['900', 'HA-1', '6 janvier 2025', '9 janvier 2025', 3, '10.00'])], [J1], [3, 1]).j).length, 1); // inventé
  const jeu = jeuAb([J1]); jeu.faits.a0.champs.impots_retenus = 100; // inventé
  const r = juger({ pieces: [piece('taxe-abritel', faitsTaxeAbritel(F(rapport([lab(grande)])))), AVANT], abritel: jeu, nuits: { jeu: 'n', pieces: [annuel('abritel', '00001', 3, 1)] } });
  assert.equal(doutes706(r.j).length, 1); assert.match(r.j.a_prouver_706[0].raison, /Impôts retenus/);
  assert.match(abri([lab(R1)], [J1, [...J2, 'Annulée', 300]], [3, 1]).s.raison, /remise à l'exploitant/); // inventé
});

test('Abritel : pièce ou jeu absent, pièce illisible, relevé fiscal absent = à prouver avec le nom de la pièce', () => {
  assert.match(juger({}).s.raison, /rapport de taxe de séjour abritel des arrivées 2025 absent/);
  assert.match(juger({ pieces: [{ sorte: 'taxe-abritel', doc: null, illisible: 'colonnes absentes', faits: [] }], abritel: jeuAb([J1]) }).s.raison, /illisible : colonnes absentes/);
  const annee = piece('taxe-abritel', faitsTaxeAbritel(F(rapport([lab(R1)])))), seul = [annee, AVANT];
  assert.match(juger({ pieces: [annee], abritel: jeuAb([J1]) }).s.raison, /des arrivées 2024 absent/);
  assert.match(juger({ pieces: seul }).s.raison, /jeu « abritel » absent/);
  assert.match(juger({ pieces: seul, abritel: jeuAb([J1]) }).s.raison, /relevé fiscal annuel 2025 absent/);
  // rapport de l'année d'avant seul : celui de l'année manque
  assert.match(juger({ pieces: [piece('taxe-abritel', faitsTaxeAbritel(F(rapport([lab(['900', 'HA-0', '30 décembre 2024', '2 janvier 2025', 3, '6.00'])]))))], abritel: jeuAb([]) }).s.raison, /des arrivées 2025 absent/);
});

// ---------- Booking ----------
const S1 = ['11', '2025-08-01', '2025-08-03', 2], S2 = ['12', '2025-08-05', '2025-08-06', 1], S0 = ['10', '2024-12-31', '2025-01-02', 2];
const V1 = lbk('11', '1 août 2025', '3 août 2025'), V2 = lbk('12', '5 août 2025', '6 août 2025'), V0 = lbk('10', '31 déc. 2024', '2 janv. 2025', { le: '9 janv. 2025' });
const book = (/** @type {any[][]} */ s, /** @type {string[]} */ v, n = [3, 2], /** @type {any} */ plus = {}) => juger({ pieces: v.length ? [piece('versements-booking', faitsVersementsBooking(F(versements(v))))] : [], nuits: { jeu: 'n', pieces: [sejours(s), annuel('booking', '111', n[0], n[1])] }, ...plus }, 'b1', 'booking');

test('Booking : chaque séjour OK a sa ligne de versement, taxe retenue, net égal au centime = plateforme ; annulée comptée à part', () => {
  const { s } = book([S1, S2, ['13', '2025-09-01', '2025-09-02', 1, 'CANCELLED']], [V1, V2]);
  assert.equal(s.statut, 'plateforme', s.raison);
  assert.deepEqual([s.reservations, s.annulees, s.nuits, s.taxe_plateforme], [2, 1, 3, 2000]); // inventé
});

test('Booking : séjour à cheval absent du relevé fiscal = plateforme si un SEUL ensemble donne les nuits et le nombre', () => {
  const { s } = book([S0, S1, S2], [V0, V1, V2]);
  assert.equal(s.statut, 'plateforme', s.raison); assert.deepEqual(s.hors_releve_fiscal, ['10']);
  assert.equal(book([S0, S1, S2], [V0, V1, V2], [5, 3]).s.statut, 'plateforme');
  // nuits sans le séjour à cheval mais nombre avec lui : aucun ensemble commun
  for (const n of [[3, 3], [5, 2], [2, 1]]) assert.match(book([S0, S1, S2], [V0, V1, V2], n).s.raison, /relevé fiscal annuel : /);
});

test('Booking : à prouver — mois de versements absent, versement sans séjour, dates, taxe nulle, net faux, statut hors liste, ligne en double', () => {
  const cas = /** @type {[any, RegExp][]} */ ([
    [book([S1, S2], [V1]), /12 \(0 ligne/],
    [book([S1], [V1, V2], [2, 1]), /12 \(versée, sans séjour/],
    [book([S1, S2], [V1, lbk('12', '5 août 2025', '7 août 2025')]), /dates ou nuits différentes/],
    [book([S1, S2], [V1, lbk('12', '5 août 2025', '6 août 2025', { taxe: '0.00', net: '94.00' })]), /aucune taxe retenue/],
    [book([S1, S2], [V1, lbk('12', '5 août 2025', '6 août 2025', { net: '84.01' })]), /≠ net/],
    [book([S1, S2], [V1, lbk('12', '5 août 2025', '6 août 2025', { statut: 'cancelled' })]), /hors de la liste/],
    [book([S1, S2], [V1, V2, V2]), /12 \(2 ligne/],
    [book([S1, S2, ['14', '2025-09-01', '2025-09-02', 1, 'NOUVEAU']], [V1, V2]), /statut inconnu/],
    [book([S1], []), /récapitulatifs des versements booking 2025 absents/],
    [book([['20', '2025-08-01', '2025-08-03', 2, 'OK', '999']], [V1]), /aucun séjour booking lu.*conciergerie/],
    [juger({}, 'b1', 'booking'), /relevé des réservations booking 2025 absent/]
  ]);
  for (const [{ s }, re] of cas) { assert.equal(s.statut, 'a-prouver', String(re)); assert.match(s.raison, re); }
});

test('Booking : la taxe est dans le Montant ; sans facture configurée, hors du 706 seulement si le net versé est, au centime, une ligne de banque classée au 706', () => {
  const l = (/** @type {any} */ x) => ({ classement: { jeu: 'jeu:classement', lignes: [{ id: 'L1', date: '2025-08-11', montant: 16800, pcg: '706300', statut: 'classee', journal_ok: true, bien: 'b1', regle: 'booking', ...x }] } }); // inventé
  const meme = [lbk('11', '1 août 2025', '3 août 2025', { id: 'V' }), lbk('12', '5 août 2025', '6 août 2025', { id: 'V' })];
  const nb = (/** @type {any} */ plus) => doutes706(book([S1, S2], meme, [3, 2], plus).j).length;
  assert.equal(nb(l({})), 0, 'deux séjours, un versement, une ligne');
  assert.equal(nb(l({ montant: 22000 })), 1, 'Montant avec la taxe'); // inventé
  assert.equal(nb(l({ bien: 'b2' })), 1, 'loyer du même montant d\'un autre bien'); assert.equal(nb(l({ bien: null })), 1);
  assert.equal(nb(l({ pcg: null })), 1); assert.equal(nb(l({ date: '2025-08-16' })), 1); assert.equal(nb({}), 1);
  // loyer du même montant, ou versement d'une autre plateforme : ne prouve rien
  assert.equal(nb(l({ regle: 'loyer' })), 1); assert.equal(nb(l({ regle: undefined })), 1);
  // versement payé l'année suivante : nuits de l'année quand même, donc dit
  const suivante = book([['19', '2025-12-30', '2025-12-31', 1]], [lbk('19', '30 déc. 2025', '31 déc. 2025', { le: '2 janv. 2026' })], [1, 1]);
  assert.equal(suivante.s.statut, 'plateforme'); assert.match(doutes706(suivante.j)[0].raison, /versé une autre année/);
  // une ligne de banque ne sert qu'une fois ; jamais une ligne datée avant le versement
  const deux = [lbk('11', '1 août 2025', '3 août 2025'), lbk('12', '5 août 2025', '6 août 2025')], un = l({ montant: 8400 }); // inventé
  assert.equal(doutes706(book([S1, S2], deux, [3, 2], un).j).length, 1); assert.equal(doutes706(book([S1, S2], deux, [3, 2], l({ montant: 8400, date: '2025-08-07' })).j).length, 2); // inventé
  // taxe positive ou nulle dans le net : jamais « hors du 706 », même si la banque a le même net
  for (const [taxe, net] of [['10.00', '104.00'], ['0.00', '94.00']]) { // inventé
    const x = book([S1, S2], [V1, lbk('12', '5 août 2025', '6 août 2025', { taxe, net })], [3, 2], l({ montant: Number(net) * 100 }));
    assert.equal(x.s.statut, 'a-prouver'); assert.ok(doutes706(x.j).some((/** @type {any} */ d) => /n'a pas de taxe retenue/.test(d.raison)));
  }
  // ajustement d'un séjour ancien payé dans l'année : compté
  assert.equal(book([S1, S2], [V1, V2, lbk('5', '1 mai 2024', '2 mai 2024')]).s.hors_annee, 1);
});

// ---------- Lot A-55c : versement en compte intermédiaire, vente = facture du mois du départ ----------
const CFG_VENTE = { ...CONFIG, taxe: { ...CONFIG.taxe, plateformes: { ...CONFIG.taxe.plateformes, booking: { ...CONFIG.taxe.plateformes.booking, jeux: ['fb'], vente: 'ventes' } } } };
/** ligne de banque d'un versement Booking (inventé) */
const lb = (/** @type {number} */ montant, date = '2025-08-11', x = {}) => ({ id: `L${montant}${date}`, date, montant, pcg: null, type: 'intermediaire', statut: 'classee', journal_ok: true, bien: 'b1', regle: 'booking', ...x });
const fac = (/** @type {string} */ periode, /** @type {any} */ ventes, bien = 'b1') => ({ doc: `d${periode}`, bien, periode, montant: ventes, montants: { ventes } });
/** versements, réservations, lignes de banque, factures : raisons 706 rendues */
const vente = (/** @type {string[]} */ vers, /** @type {any[]} */ banque, /** @type {any} */ f, resas = [S1, S2], n = [3, 2]) => {
  const j = juger({ pieces: [piece('versements-booking', faitsVersementsBooking(F(versements(vers))))], nuits: { jeu: 'n', pieces: [sejours(resas), annuel('booking', '111', n[0], n[1])] }, classement: { jeu: 'c', lignes: banque }, factures: f ? { fb: { jeu: 'jeu:fb', a_prouver: [{ doc: null, periode: null, raison: 'complétude non prouvée' }], revenu: 'ventes', ...f } } : {} }, 'b1', 'booking', /** @type {any} */ (CFG_VENTE)).j;
  return doutes706(j).map((/** @type {any} */ x) => x.raison);
};
const PAYES = [lb(8400), lb(8400, '2025-08-12')]; // inventé

test('A-55c : versement en compte intermédiaire et ventes du mois = somme sans taxe → hors du 706 ; toute autre vente → à prouver', () => {
  assert.deepEqual(vente([V1, V2], PAYES, { lignes: [fac('2025-08', 20000)] }), []); // inventé
  const refus = /** @type {[any, RegExp][]} */ ([
    [{ lignes: [fac('2025-08', 22000)] }, /taxe comprise : la taxe est dans la vente/], // inventé
    [{ lignes: [fac('2025-08', 24000)] }, /différentes de la somme des séjours sans la taxe/], // inventé (taxe ajoutée au lieu d'être retirée)
    [{ lignes: [fac('2025-08', 10000)] }, /différentes de la somme/], // inventé
    [{ lignes: [] }, /2025-08 absente pour ce bien/],
    [{ lignes: [fac('2025-07', 20000), fac('2025-08', 20000, 'b2')] }, /2025-08 absente pour ce bien/], // inventé
    [{ lignes: [fac('2025-08', 20000), fac('2025-08', 20000)] }, /2 factures de la plateforme/], // inventé
    [{ lignes: [fac('2025-08', 20000)], a_prouver: [{ doc: 'x', periode: '2025-08' }] }, /à prouver pour 2025-08/], // inventé
    [{ lignes: [fac('2025-08', 20000)], a_prouver: [{ doc: 'x', periode: null }] }, /mois non lu/], // inventé
    [{ lignes: [fac('2025-08', null)] }, /ventes de la facture de 2025-08 non lues/],
    [{ lignes: [fac('2025-08', 200.5)] }, /non lues/], // inventé
    [{ lignes: [fac('2025-08', 20000)], revenu: 'percu' }, /pas l'étiquette contrôlée/], // inventé
    [null, /pas encore rangées/]
  ]);
  for (const [f, re] of refus) { const r = vente([V1, V2], PAYES, f); assert.equal(r.length, 2, String(re)); for (const x of r) assert.match(x, re); }
  assert.deepEqual(vente([V1, V2], PAYES, { lignes: [fac('2025-08', 20000)], a_prouver: [{ doc: 'x', periode: '2025-07' }, { doc: null, periode: '2025-08' }] }), [], 'doute sur un autre mois'); // inventé
});

test('A-55c : le mois est celui du départ ; deux séjours d\'un versement demandent chacun leur mois', () => {
  const T = ['13', '2025-08-29', '2025-08-31', 2], W = lbk('13', '29 août 2025', '31 août 2025', { le: '4 sept. 2025' });
  assert.deepEqual(vente([W], [lb(8400, '2025-09-05')], { lignes: [fac('2025-08', 10000)] }, [T], [2, 1]), []); // inventé
  assert.match(vente([W], [lb(8400, '2025-09-05')], { lignes: [fac('2025-09', 10000)] }, [T], [2, 1])[0], /2025-08 absente/); // inventé
  const U = ['14', '2025-09-01', '2025-09-02', 1], deux = [lbk('13', '29 août 2025', '31 août 2025', { le: '4 sept. 2025', id: 'V' }), lbk('14', '1 sept. 2025', '2 sept. 2025', { le: '4 sept. 2025', id: 'V' })], p = [lb(16800, '2025-09-05')]; // inventé
  assert.deepEqual(vente(deux, p, { lignes: [fac('2025-08', 10000), fac('2025-09', 10000)] }, [T, U]), []); // inventé
  const un = vente(deux, p, { lignes: [fac('2025-08', 10000)] }, [T, U]); assert.equal(un.length, 1); assert.match(un[0], /2025-09 absente/); // inventé
  // parti l'année d'avant, payé cette année : facture de l'autre année, non lue
  const vieux = vente([V1, V2, lbk('9', '28 déc. 2024', '30 déc. 2024', { le: '3 janv. 2025' })], [...PAYES, lb(8400, '2025-01-04')], { lignes: [fac('2025-08', 20000)] }); // inventé
  assert.equal(vieux.length, 1); assert.match(vieux[0], /2024-12 absente/);
  // parti en décembre, payé en janvier suivant : compté dans décembre, lui-même à prouver
  const D1 = ['15', '2025-12-01', '2025-12-03', 2], D2 = ['16', '2025-12-29', '2025-12-30', 1], dec = [lbk('15', '1 déc. 2025', '3 déc. 2025', { le: '4 déc. 2025' }), lbk('16', '29 déc. 2025', '30 déc. 2025', { le: '2 janv. 2026' })];
  const r = vente(dec, [lb(8400, '2025-12-05')], { lignes: [fac('2025-12', 20000)] }, [D1, D2]); assert.equal(r.length, 1); assert.match(r[0], /versé une autre année/); // inventé
  assert.match(vente(dec.slice(0, 1), [lb(8400, '2025-12-05')], { lignes: [fac('2025-12', 20000)] }, [D1, D2])[0], /différentes de la somme/); // inventé
});

test('A-55c : ligne de banque douteuse, d\'une autre règle ou d\'un autre bien ne prouve rien ; une ligne ne sert qu\'une fois', () => {
  const f = { lignes: [fac('2025-08', 20000)] }; // inventé
  for (const x of [{ regle: 'loyer' }, { bien: 'b2' }, { bien: null }, { statut: 'a-prouver' }, { statut: undefined }, { journal_ok: false }, { journal_ok: undefined }, { type: 'tiers' }, { montant: 8401 }, { date: '2025-08-30' }]) { // inventé
    const r = vente([V1, V2], [PAYES[0], lb(8400, '2025-08-12', x)], f); assert.equal(r.length, 1, JSON.stringify(x)); assert.match(r[0], /introuvable au centime/); // inventé
  }
  assert.equal(vente([V1, V2], [], f).length, 2);
  // virement trouvé, mois non prouvé : consommé, l'autre versement du même net reste introuvable
  const r = vente([V1, V2], [PAYES[0]], { lignes: [] }); assert.match(r[0], /absente/); assert.match(r[1], /introuvable/);
  // une ligne du mois sans taxe retenue : tout le mois reste à prouver
  const sans = vente([V1, lbk('12', '5 août 2025', '6 août 2025', { taxe: '0.00', net: '94.00' })], [lb(8400), lb(9400)], f); // inventé
  assert.ok(sans.some((/** @type {string} */ x) => /séjour de 2025-08 sans taxe retenue/.test(x)), sans.join('|'));
  // même séjour dans deux récapitulatifs : jamais dédoublonné en silence
  const dbl = vente([V1, V2, lbk('11', '1 août 2025', '3 août 2025', { id: 'AUTRE', le: '15 août 2025' })], [...PAYES, lb(8400, '2025-08-16')], { lignes: [fac('2025-08', 30000)] }); // inventé
  assert.equal(dbl.length, 3); assert.match(dbl[0], /sur deux lignes de versement/);
});

test('A-55c : virement classé au 706 : la vente est le net ; refusé si une facture du même mois existe ou est douteuse', () => {
  const d = PAYES.map((x) => ({ ...x, type: null, pcg: '706300' }));
  assert.deepEqual(vente([V1, V2], d, { lignes: [] }), []);
  for (const f of [{ lignes: [fac('2025-08', 20000)] }, { lignes: [], a_prouver: [{ doc: 'x', periode: '2025-08' }] }, { lignes: [], a_prouver: [{ doc: 'x', periode: null }] }, null]) { // inventé
    const r = vente([V1, V2], d, f); assert.equal(r.length, 2); assert.match(r[0], /peut-être aussi sur une facture/);
  }
  // facture de juillet-août rangée sous juillet ; séjour parti l'année d'avant : jamais « sans facture »
  assert.equal(vente([V1, V2], d, { lignes: [fac('2025-07', 20000)] }).length, 2); assert.deepEqual(vente([V1, V2], d, { lignes: [fac('2025-07', 20000, 'b2')] }), []); // inventé
  const vieux = vente([V1, V2, lbk('9', '28 déc. 2024', '30 déc. 2024', { le: '3 janv. 2025' })], [...d, { ...d[0], id: 'Z', date: '2025-01-04' }], { lignes: [] });
  assert.equal(vieux.length, 1); assert.match(vieux[0], /d'un autre exercice/);
});

// ---------- Airbnb : annulée, autre profil ----------
const TETE_AI = 'Date,Arrivée au plus tard le,Type,Code de confirmation,Statut de la réservation,Date de réservation,Date de début,Date de fin,Nuits,Voyageur,Numéro à contacter,Adultes,Enfants,Bébés,Logement,Détails,Code de référence,Devise,Montant,Versé,Frais de service,Frais de Versement Express,Frais de ménage,Frais pour animal,Revenus bruts,Taxes reversées par Airbnb,Année de revenus';
/** brut 100, frais 3, montant 97 (inventé) */
const lai = (/** @type {string} */ code, o = /** @type {any} */ ({})) => `${o.le || '06/01/2025'},,Réservation,${code},${o.statut || 'Ancien voyageur'},05/01/2025,05/28/2025,${o.fin || '05/30/2025'},2,Prénomfictif,,2,0,0,${o.annonce || 'Annonce Deux'},,,EUR,97.00,,3.00,,,,100.00,${o.taxe ?? '4.40'},2025`; // inventé
const exp = (/** @type {string[]} */ l) => faitsAirbnb(F([TETE_AI, ...l].join('\r\n') + '\r\n', 'A1'));
const entreeAi = (/** @type {string[]} */ l) => { const { faits } = exp(l); return { jeu: 'jeu:airbnb', lignes: faits.map(([cle, v]) => ({ fait: cle, bien: 'b1', brut: v.champs.revenus_bruts, frais: v.champs.frais_service, reservation: v.reference })), faits: Object.fromEntries(faits) }; };

test('Airbnb : annulée par le voyageur, indemnité, taxe 0 ou vide = pas un séjour, comptée à part ; taxe non nulle comptée ; statut hors liste = à prouver', () => {
  const config = { ...CONFIG, biens: [{ id: 'b1', nuits: { airbnb: ['x'] } }] }, s = (/** @type {string[]} */ l) => juger({ airbnb: entreeAi(l) }, 'b1', 'airbnb', config).s;
  for (const taxe of ['0.00', '']) { const r = s([lai('H1'), lai('H2', { statut: 'Annulée par le voyageur', taxe })]); assert.deepEqual([r.statut, r.reservations, r.annulees], ['plateforme', 1, 1]); }
  const t = s([lai('H1'), lai('H2', { statut: 'Annulée par le voyageur' })]);
  assert.deepEqual([t.statut, t.reservations, t.annulees], ['plateforme', 2, undefined]);
  assert.equal(s([lai('H1'), lai('H2', { statut: 'Annulée par l\'hôte', taxe: '0.00' })]).statut, 'a-prouver');
  assert.equal(s([lai('H1'), lai('H2', { statut: 'Annulée par le voyageur', taxe: 'x' })]).statut, 'a-prouver');
  // ligne mise « à prouver » par le jeu = à prouver, versement compris (il cache peut-être une réservation)
  const e = entreeAi([lai('H1')]), avec = (/** @type {any} */ type) => juger({ airbnb: { ...e, a_prouver: [{ fait: 'z', raison: 'devise inventée' }], faits: { ...e.faits, z: { champs: { type } } } } }, 'b1', 'airbnb', config).s;
  assert.match(avec('Réservation').raison, /1 ligne\(s\) à prouver.*devise inventée/); assert.match(avec('Payout').raison, /1 ligne\(s\) à prouver/);
});

test('autre profil Airbnb d\'une conciergerie : plateforme si Airbnb + Booking payés dans l\'année = total perçu au centime ; sinon à prouver', () => {
  const config = { ...CONFIG, biens: [{ id: 'b2', nuits: { manque: ['autres plateformes'] } }] };
  const s = (/** @type {string[]} */ l, percu = 18100, jour = '2026-12-16', /** @type {any} */ x = {}) => juger({ pieces: [piece('airbnb-autre-profil', exp(l), 'b2', { jour }), piece('versements-booking', faitsVersementsBooking(F(versements([V1, V0.replace('9 janv. 2025', '30 déc. 2024')]))), 'b2')],
    factures: { concierge: { jeu: 'jeu:c', lignes: [{ bien: 'b2', montants: { percu } }] } }, ...x }, 'b2', 'autres plateformes', config).s; // 97,00 + 84,00 ; versement payé en 2024 exclu (inventé)
  const ok = s([lai('H1')]);
  assert.equal(ok.statut, 'plateforme', ok.raison); assert.equal(ok.taxe_plateforme, 440); // inventé
  assert.match(s([lai('H1')], 18101).raison, /≠ total perçu/);
  assert.match(s([lai('H1')], 18100, '2025-12-31').raison, /antérieur à la fin/);
  assert.match(s([lai('H1', { annonce: 'Autre logement' })]).raison, /annonce inconnue/);
  assert.match(s([lai('H1')], 18100, '2026-12-16', { factures: {} }).raison, /total perçu.*non lu/);
  assert.match(juger({}, 'b2', 'autres plateformes', config).s.raison, /absent/);
  // séjour payé l'année d'après : compte dans les séjours (date de fin), pas dans le total perçu ; ligne d'une autre année ignorée
  assert.equal(s([lai('H1'), lai('H2', { fin: '12/31/2025', le: '01/02/2026' }), lai('H3', { fin: '05/30/2024', le: '05/30/2024', annonce: 'Autre logement' })]).reservations, 2);
  assert.match(s([lai('H1', { taxe: '' })]).raison, /à 0 ou vides/);
});

test('séjour payé en direct déclaré = à prouver, et 706 à prouver ; aucun déclaré = pas de ligne', () => {
  const b = (/** @type {any} */ directs) => ({ ...CONFIG, biens: [{ id: 'b1', nuits: { abritel: true, directs } }] });
  const { s, j } = juger({}, 'b1', DIRECTS, b({ 2025: [{ arrivee: '2025-08-19', depart: '2025-08-21', raison: 'raison inventée' }] }));
  assert.equal(s.statut, 'a-prouver'); assert.match(s.raison, /raison inventée/); assert.equal(doutes706(j).length, 1);
  assert.equal(juger({}, 'b1', DIRECTS, b({ 2025: [] })).s, undefined); assert.equal(juger({}, 'b1', DIRECTS, b({ 2024: [{ raison: 'x' }] })).s, undefined);
  assert.equal(juger({}, 'b1', DIRECTS, b({ 2024: [{ arrivee: '2024-12-30', depart: '2025-01-02', raison: 'x' }, { arrivee: '2024-05-01', depart: '2024-05-02', raison: 'y' }], 2025: [] })).s.reservations, 1, 'déclaré sous l\'année d\'avant et à cheval'); // inventé
});

// ---------- relecture 2 : rien n'est écarté sans le dire ----------
test('Airbnb : ligne sans brut positif = à prouver, sauf la régularisation négative et sans taxe d\'une réservation lue ; taxe négative et ligne sans bien = à prouver', () => {
  const config = { ...CONFIG, biens: [{ id: 'b1', nuits: { airbnb: ['x'] } }], lecture: { ...CONFIG.lecture, typesAirbnb: { 'Réservation': { frais: true }, 'Régul': { frais: false } } } };
  const s = (/** @type {any[]} */ plus) => { const e = entreeAi([lai('H1')]); plus.forEach(([l, taxe = 0], i) => { e.lignes.push({ fait: `p${i}`, bien: 'b1', frais: null, reservation: 'H1', type: 'Régul', ...l }); e.faits[`p${i}`] = { champs: { colonnes_taxe: 'taxes_reversees', taxes_reversees: taxe } }; }); return juger({ airbnb: e }, 'b1', 'airbnb', config).s; };
  const ok = s([[{ brut: -500 }], [{ brut: -500 }, null]]); assert.deepEqual([ok.statut, ok.reservations, ok.regularisations], ['plateforme', 1, 2]); // inventé
  for (const l of [[{ brut: null }], [{ brut: 0 }], [{ brut: -500, type: 'Réservation' }], [{ brut: -500, type: 'Inconnu' }], [{ brut: -500, reservation: 'H9' }], [{ brut: -500, reservation: null }], [{ brut: -500 }, -44]]) { const r = s([l]); assert.equal(r.statut, 'a-prouver', JSON.stringify(l)); assert.match(r.raison, /1 ligne\(s\) sans montant brut positif/); } // inventé
  assert.match(s([[{ brut: 500, bien: null }]]).raison, /ligne sans bien/); // inventé
  assert.match(juger({ airbnb: entreeAi([lai('H1'), lai('H2', { taxe: '-4.40' })]) }, 'b1', 'airbnb', config).s.raison, /1 taxe\(s\) négative/); // inventé
});

test('autre profil : réservation de l\'année au brut vide, nul ou négatif, ou sans frais = à prouver, même si le total perçu tombe juste', () => {
  const config = { ...CONFIG, biens: [{ id: 'b2', nuits: { manque: ['autres plateformes'] } }] };
  const s = (/** @type {string} */ l2, percu = 23100) => juger({ pieces: [piece('airbnb-autre-profil', exp([lai('C1'), l2]), 'b2', { jour: '2026-12-16' }), piece('versements-booking', faitsVersementsBooking(F(versements([V1]))), 'b2')],
    factures: { concierge: { jeu: 'jeu:c', lignes: [{ bien: 'b2', montants: { percu } }] } } }, 'b2', 'autres plateformes', config).s; // 97,00 + 50,00 + 84,00 (inventé)
  const c2 = (/** @type {string} */ frais, /** @type {string} */ brut) => lai('C2', { taxe: '' }).replace('EUR,97.00,,3.00,,,,100.00', `EUR,50.00,,${frais},,,,${brut}`); // inventé
  for (const brut of ['', '0.00', '-50.00']) { const r = s(c2('0.00', brut)); assert.equal(r.statut, 'a-prouver', brut); assert.match(r.raison, /C2/); }
  assert.match(s(c2('', '')).raison, /frais de service absents/);
  assert.match(s(c2('', '50.00')).raison, /frais de service absents/);
});

test('Abritel : rapport enregistré avant la fin de l\'année ou sans date = à prouver ; impôts retenus d\'une annulée ou d\'un séjour ancien = 706 à prouver ; déduction rendue jamais « hors du brut »', () => {
  const lu = faitsTaxeAbritel(F(rapport([lab(R1)]))), nuits = { jeu: 'n', pieces: [annuel('abritel', '00001', 3, 1)] };
  const s = (/** @type {any} */ plus, jeu = jeuAb([J1])) => juger({ pieces: [piece('taxe-abritel', lu, 'b1', plus), AVANT], abritel: jeu, nuits });
  assert.equal(s({}).s.statut, 'plateforme');
  for (const modifie of ['2025-12-31T23:00:00Z', null]) assert.match(s({ modifie }).s.raison, /enregistré avant la fin de l'année 2025, ou sans date/);
  for (const autre of [['HA-5', '1 mai 2025', '2 mai 2025', 'Annulée'], ['HA-6', '1 mars 2021', '2 mars 2021']]) { const jeu = jeuAb([J1, autre]); jeu.faits.a1.champs.impots_retenus = 100; const r = s({}, jeu); assert.equal(r.s.statut, 'plateforme', r.s.raison); assert.equal(r.j.a_prouver_706.filter((/** @type {any} */ x) => /sans séjour jugé/.test(x.raison)).length, 1); } // inventé
  const rendu = jeuAb([J1, J1]); rendu.lignes[0].frais = 500; rendu.lignes[1].frais = -500; assert.equal(doutes706(s({}, rendu).j).length, 1); // inventé
  const sans = jeuAb([J1]); /** @type {any} */ (sans.lignes[0]).bien = null; assert.match(s({}, sans).s.raison, /ligne sans bien/);
});

test('Booking : établissement d\'aucun bien = à prouver ; factures sans bien ou taxe non lue = à prouver ; export d\'un bien sans cette plateforme en config = dit', () => {
  assert.match(book([S1, S2, ['30', '2025-03-01', '2025-03-02', 1, 'OK', '555']], [V1, V2]).s.raison, /établissement\(s\) 555 d'aucun bien/);
  const config = { ...CONFIG, biens: [{ id: 'b1', nuits: { conciergerie: ['x'] } }], taxe: { ...CONFIG.taxe, plateformes: { ...CONFIG.taxe.plateformes, conciergerie: { type: 'facture', jeux: ['c'], etiquettes: { sejour: 'plateforme' } } } } };
  const s = (/** @type {any[]} */ lignes) => juger({ factures: { c: { jeu: 'jeu:c', lignes } } }, 'b1', 'conciergerie', config).s;
  const l = { bien: 'b1', montants: { sejour: 300 } }; // inventé
  assert.equal(s([l]).statut, 'plateforme');
  assert.match(s([l, { ...l, bien: null }]).raison, /facture sans bien/); assert.match(s([l, { bien: 'b1', montants: {} }]).raison, /sans la taxe lisible/);
  const x = juger({ airbnb: entreeAi([lai('H1')]) }, 'b1', 'airbnb'); assert.equal(x.s.statut, 'a-prouver'); assert.match(x.s.raison, /absente de sa configuration/);
});

// ---------- relecture 3 : séjours à cheval sur deux années, doutes 706 ----------
const SRC_AI = { annee: 'fin', annonces: { b1: '^Annonce Deux' }, devise: 'EUR', date_export: '^(\\d{4}-\\d\\d-\\d\\d)', types: { 'Réservation': { frais: true } } };
/** entrée du vrai jeu « airbnb », comme api/_compta_faits_taxe.js la lit */
const vraiAi = (/** @type {string[]} */ l, jour = '2026-12-16') => {
  const e = exp(l), c = jeuAirbnb(AN, [{ doc: 'doc:a', id: 'a', nom: `${jour}.csv`, modifie: null, faits: e.faits }], SRC_AI, { fec: null, jeuFec: null }, MAINTENANT).jeu[1];
  return { jeu: 'jeu:airbnb', lignes: c.lignes, a_prouver: c.a_prouver, hors_exercice: c.hors_exercice, faits: Object.fromEntries(e.faits), document: { faits: e.faits, annonces: SRC_AI.annonces, jour } };
};
const deb = (/** @type {string} */ ligne, /** @type {string} */ debut) => ligne.replace('05/28/2025', debut);
const CHEVAL = (o = {}) => deb(lai('H2', { fin: '01/02/2026', le: '12/29/2025', ...o }), '12/28/2025'); // inventé

test('Airbnb : séjour à cheval sur le 31/12 jugé avec le vrai jeu ; sans taxe, illisible ou annonce inconnue = à prouver ; séjour tout entier l\'année suivante sans effet', () => {
  const config = { ...CONFIG, biens: [{ id: 'b1', nuits: { airbnb: ['x'] } }] }, s = (/** @type {any} */ e) => juger({ airbnb: e }, 'b1', 'airbnb', config).s;
  const ok = s(vraiAi([lai('H1'), CHEVAL(), deb(lai('H3', { fin: '01/05/2026', le: '01/04/2026', taxe: '' }), '01/03/2026')]));
  assert.deepEqual([ok.statut, ok.reservations, ok.a_cheval], ['plateforme', 2, 1], ok.raison);
  assert.match(s(vraiAi([lai('H1'), CHEVAL({ taxe: '0.00' })])).raison, /1\/2 réservations/);
  assert.match(s(vraiAi([lai('H1'), CHEVAL({ annonce: 'Autre logement' })])).raison, /à cheval.*annonce inconnue/);
  assert.match(s(vraiAi([lai('H1'), deb(lai('H2', { fin: '01/02/2026' }), 'x')])).raison, /à cheval.*date de début/);
  assert.match(s(vraiAi([lai('H1'), CHEVAL().replace(',EUR,', ',USD,')])).raison, /devise différente/);
  assert.match(s(vraiAi([lai('H1'), CHEVAL().replace(',3.00,', ',,')])).raison, /frais de service absents/);
  assert.match(s(vraiAi([lai('H1'), CHEVAL().replace('Réservation', 'Nouveau')])).raison, /type de ligne/);
  // séjour commencé l'année d'avant et fini dans l'année : dans le jeu, jugé
  assert.match(s(vraiAi([lai('H1'), deb(lai('H0', { fin: '01/02/2025', le: '12/31/2024', taxe: '' }), '12/30/2024')])).raison, /1\/2 réservations/);
  // export non relu alors que des lignes sont hors de l'exercice : jamais « plateforme »
  assert.match(s({ ...vraiAi([lai('H1'), CHEVAL()]), document: undefined }).raison, /séjours à cheval non jugés/);
});

test('Airbnb : export trop tôt après le 31/12 (marge mesurée arrivée → versement) = à prouver', () => {
  const config = { ...CONFIG, biens: [{ id: 'b1', nuits: { airbnb: ['x'] } }] }, s = (/** @type {string} */ jour) => juger({ airbnb: vraiAi([lai('H1', { le: '05/30/2025' })], jour) }, 'b1', 'airbnb', config).s; // arrivée le 28, versée le 30 : marge 3
  assert.match(s('2026-01-02').raison, /trop tôt/); assert.equal(s('2026-01-03').statut, 'plateforme', s('2026-01-03').raison);
});

test('autre profil Airbnb : séjour à cheval jugé ; versements illisibles ou deux exports du même jour = à prouver', () => {
  const config = { ...CONFIG, biens: [{ id: 'b2', nuits: { manque: ['autres plateformes'] } }] };
  const vers = piece('versements-booking', faitsVersementsBooking(F(versements([V1]))), 'b2');
  const s = (/** @type {string[]} */ l, percu = 27800, /** @type {any[]} */ plus = [], v = vers) => juger({ pieces: [piece('airbnb-autre-profil', exp(l), 'b2', { jour: '2026-12-16' }), v, ...plus], factures: { concierge: { jeu: 'jeu:c', lignes: [{ bien: 'b2', montants: { percu } }] } } }, 'b2', 'autres plateformes', config).s; // 97 + 97 + 84 (inventé)
  const ok = s([lai('H1'), CHEVAL()]); assert.deepEqual([ok.statut, ok.reservations, ok.a_cheval], ['plateforme', 2, 1], ok.raison);
  assert.match(s([lai('H1'), CHEVAL({ taxe: '0.00' })]).raison, /1\/2 réservations/);
  assert.match(s([lai('H1')], 18100, [], { ...vers, faits: [], illisible: 'x' }).raison, /versements Booking.*illisibles/); // inventé
  assert.match(s([lai('H1')], 18100, [{ ...piece('airbnb-autre-profil', exp([lai('H8')]), 'b2', { jour: '2026-12-16' }), doc: 'doc:autre' }]).raison, /deux exports/); // inventé
});

test('Abritel : séjour de l\'année payé l\'année d\'avant ou d\'après, absent du rapport = à prouver ; années voisines non rangées = dit ; rapport de l\'année d\'avant enregistré trop tôt = à prouver', () => {
  const v = (/** @type {string} */ reference, /** @type {string} */ date, /** @type {string} */ arrivee, /** @type {string} */ depart, o = {}) => /** @type {[string, any]} */ ([`v${reference}${date}`, { date, reference, montant: 9500, devise: 'EUR', champs: { propriete: '900', statut: 'Réservée', arrivee, depart, brut: 10000, deductions: 500, paiement: 9500, ...o } }]); // inventé
  const s = (/** @type {any[]} */ l, avant = AVANT, annees_voisines = [2024, 2026]) => juger({ pieces: [piece('taxe-abritel', faitsTaxeAbritel(F(rapport([lab(R1), lab(['900', 'HA-9', '31 décembre 2025', '2 janvier 2026', 2, '6.00'])])))), avant], abritel: { ...jeuAb([J1]), annees_voisines, documents: [{ doc: 'd', modifie: null, faits: l }] }, nuits: { jeu: 'n', pieces: [annuel('abritel', '00001', 3, 1)] } }); // inventé
  const HA9 = v('HA-9', '2026-01-02', '31 décembre 2025', '2 janvier 2026'), HA0 = v('HA-0', '2024-12-31', '30 décembre 2024', '4 janvier 2025');
  const vieux = v('HA-V', '2024-05-02', '1 mai 2024', '3 mai 2024');
  const ok = s([HA9, vieux]); assert.equal(ok.s.statut, 'plateforme', ok.s.raison); assert.equal(ok.s.paiements_non_croises, undefined);
  assert.match(s([HA9]).s.raison, /paiements de 2024 non rangés/); assert.deepEqual(s([]).s.paiements_non_croises, [2024, 2026]); assert.deepEqual(s([HA9, vieux], AVANT, [2024]).s.paiements_non_croises, [2026]);
  assert.match(s([HA9, HA0]).s.raison, /HA-0 \(absente du rapport/);
  assert.match(s([HA9, v('HA-10', '2026-01-02', '30 décembre 2025', '1 janvier 2026')]).s.raison, /HA-10 \(absente du rapport/);
  assert.match(s([v('HA-9', '2026-01-02', '31 décembre 2025', '3 janvier 2026')]).s.raison, /dates différentes/);
  for (const o of [{ statut: 'Nouveau' }, { propriete: '999' }, { arrivee: 'illisible' }]) assert.match(s([v('HA-10', '2026-01-02', '30 décembre 2025', '1 janvier 2026', o)]).s.raison, /HA-10 \(payée une autre année/);
  for (const o of [{ statut: 'Annulée' }, { propriete: '901' }]) assert.equal(s([v('HA-10', '2026-01-02', '30 décembre 2025', '1 janvier 2026', o)]).s.statut, 'plateforme');
  assert.match(s([], { ...AVANT, modifie: '2024-11-15T00:00:00Z' }).s.raison, /avant la fin de l'année 2024/);
  // paiement jamais lu : le 706 reste à prouver ; lu, et taxe plus grande que les déductions : rien à dire pour ce séjour
  assert.ok(doutes706(s([]).j).some((/** @type {any} */ d) => /HA-9 : paiement non lu/.test(d.raison))); assert.ok(!doutes706(ok.j).some((/** @type {any} */ d) => /HA-9/.test(d.raison)));
});

test('706 à prouver : chaque séjour payé et mis en doute, taxe versée par l\'exploitant ou remise à lui, et chaque couple à prouver', () => {
  const de = (/** @type {any} */ x) => doutes706(x.j).map((/** @type {any} */ d) => d.raison).join('|');
  assert.match(de(abri([lab(['900', 'HA-1', '6 janvier 2025', '9 janvier 2025', 3, '0.00'], { vous: '6.00' })], [J1], [3, 1])), /HA-1 : taxe non prouvée/); // inventé
  assert.match(de(abri([lab(['900', 'HA-1', '6 janvier 2025', '9 janvier 2025', 3, '12.00'])], [[...J1, 'Réservée', 600]], [3, 1])), /remise à l'exploitant/); // inventé
  assert.match(de(abri([lab(R1)], [J1, J2])), /HA-2 : taxe non prouvée/);
  const j = juger({}).j; for (const x of j.taxe_sejour) assert.ok(j.a_prouver_706.some((/** @type {any} */ d) => d.couple && d.bien === x.bien && d.plateforme === x.plateforme));
});

test('contrôles gardés par un test : nuits imprimées ≠ dates, devise du versement, fait introuvable, période du relevé fiscal, séjours directs non déclarés', () => {
  assert.match(abri([lab(['900', 'HA-1', '6 janvier 2025', '9 janvier 2025', 4, '6.00'])], [J1], [3, 1]).s.raison, /nuits imprimées ≠ dates/); // inventé
  assert.match(book([S1, S2], [V1, V2.replace('"EUR"', '"USD"')]).s.raison, /devise hors de la liste/);
  const jeu = jeuAb([J1]); delete (/** @type {any} */ (jeu.faits)).a0; assert.match(juger({ pieces: [piece('taxe-abritel', faitsTaxeAbritel(F(rapport([lab(R1)])))), AVANT], abritel: jeu }).s.raison, /introuvable en base/);
  const an = annuel('abritel', '00001', 3, 1); /** @type {any} */ (an.faits[0][1]).periode_imprimee = '01/01/2024 - 31/12/2024';
  assert.match(juger({ pieces: [piece('taxe-abritel', faitsTaxeAbritel(F(rapport([lab(R1)])))), AVANT], abritel: jeuAb([J1]), nuits: { jeu: 'n', pieces: [an] } }).s.raison, /0 ligne\(s\) pour ce bien/);
  const b = { ...CONFIG, biens: [{ id: 'b1', nuits: { abritel: true, directs: { 2025: [] } } }, { id: 'b9', nuits: { booking: ['999'] } }] };
  assert.deepEqual(juger({}, 'b1', 'abritel', b).j.directs_non_declares, ['b9']);
});

test('rangerTaxeTva : export Airbnb entier relu en base (séjour à cheval jugé), jeu Abritel voisin nouveau = recalculé', async () => {
  const faits = creerFaits(stockageMemoire()), config = /** @type {any} */ ({ ...CONFIG, pieces: null, biens: [{ id: 'b1', nuits: { airbnb: ['x'], abritel: true } }] });
  const e = exp([lai('H1'), CHEVAL({ taxe: '' })]), docE = { doc: e.doc[0], id: 'a', nom: '2026-12-16.csv', modifie: null, faits: e.faits };
  const ai = jeuAirbnb(AN, [docE], SRC_AI, { fec: null, jeuFec: null }, MAINTENANT);
  await faits.ajouter([e.doc, ...e.faits, ai.jeu, ai.fin]);
  const src = { annee: 'paiement', devise: 'EUR', proprietes: { 900: 'b1' } }, vide = jeuAbritel(AN, [], src, { fec: null, jeuFec: null }, MAINTENANT);
  await faits.ajouter([vide.jeu, vide.fin]);
  const d = { faits, config, maintenant: MAINTENANT }; await rangerTaxeTva(AN, d);
  const v = async () => /** @type {any} */ (await faits.jeuActif('taxe-tva', AN)).valeur;
  const s = (await v()).taxe_sejour.find((/** @type {any} */ x) => x.plateforme === 'airbnb');
  assert.match(s.raison, /1\/2 réservations/); assert.equal(s.a_cheval, 1);
  assert.equal((await rangerTaxeTva(AN, d)).deja, true);
  const suivant = jeuAbritel(AN + 1, [], src, { fec: null, jeuFec: null }, MAINTENANT); await faits.ajouter([suivant.jeu, suivant.fin]);
  await rangerTaxeTva(AN, { ...d, maintenant: new Date(MAINTENANT.getTime() + 6e4) });
  assert.equal((await v()).cles_jeux['abritel:2026'], suivant.jeu[0]);
});

// ---------- relecture 4 : exports voisins, ordre des lignes, plateforme absente de la config ----------
const TETE_REV = ['N° de propriété', 'N° de réservation', 'Statut de réservation', 'Arrivée', 'Départ', 'Nuitées', 'Date de paiement', 'Montant brut de la réservation', 'Déductions', 'Montant du paiement', 'Devise de paiement', 'Impôts retenus', 'Lodging Tax Owner Remits'];
/** ligne de l'export « Revenus » : [n°, arrivée, départ, payée le] ; brut 100, déductions 5, payé 95 (inventé) */
const rev = (/** @type {string[]} */ [n, a, d, le], o = /** @type {any} */ ({})) => q([o.prop || '900', n, o.statut || 'Réservée', a, d, 1, le, o.brut || '100.00', o.deductions || '5.00', o.paye || '95.00', o.devise || 'EUR', o.retenus || '0.00', o.remis || '0.00']);
const REV1 = ['HA-1', '6 janvier 2025', '9 janvier 2025', '8 janvier 2025'];
/** trois exports annuels, vrais lecteurs et vrais jeux « abritel » : l'exercice ne voit que ce que jeuAbritel lui donne */
const troisExports = async (/** @type {{ e24?: string[], e25?: string[], e26?: string[], rap?: string[], biens?: any[] }} */ { e24 = [], e25 = [rev(REV1)], e26 = [], rap = [lab(R1)], biens = [{ id: 'b1', nuits: { abritel: true } }] }) => {
  const faits = creerFaits(stockageMemoire()), config = /** @type {any} */ ({ ...CONFIG, biens, pieces: { sources: [{ id: 's1', sorte: 'taxe-abritel', plateforme: 'abritel', dossier: 'D{aa}', motif: 'csv' }] } });
  const x = [[AN - 1, [rev(['HA-V', '1 mai 2024', '3 mai 2024', '2 mai 2024']), ...e24]], [AN, e25], [AN + 1, [rev(['HA-W', '1 mai 2026', '3 mai 2026', '2 mai 2026']), ...e26]]].map(([an, l]) => ({ an: Number(an), modifie: `${Number(an) + 1}-01-05T00:00:00Z`, ...faitsAbritel(F([q(TETE_REV), .../** @type {string[]} */ (l)].join('\n') + '\n', `E${an}`)) }));
  for (const [i, e] of x.entries()) {
    const E = (/** @type {any} */ y, /** @type {boolean} */ courant) => ({ doc: y.doc[0], id: `E${y.an}`, modifie: y.modifie, faits: y.faits, courant });
    const j = jeuAbritel(e.an, [E(e, true), ...(i ? [E(x[i - 1], false)] : [])], { annee: 'paiement', devise: 'EUR', proprietes: CONFIG.lecture.proprietes }, { fec: null, jeuFec: null }, MAINTENANT);
    await faits.ajouter([e.doc, ...e.faits, j.jeu, j.fin]);
  }
  await rangerTaxeTva(AN, { faits, config, at: 'jeton', maintenant: MAINTENANT, lister: async () => [{ id: 'X', nom: 'x.csv', modifie: '2026-02-01' }, { id: 'Z', nom: 'z.csv', modifie: '2026-02-01' }], telecharger: async (/** @type {any} */ _a, /** @type {string} */ id) => Buffer.from(id === 'X' ? rapport(rap) : rapport([lab(['900', 'HA-V', '1 mai 2024', '3 mai 2024', 2, '4.00'])])) });
  const j = /** @type {any} */ (await faits.jeuActif('taxe-tva', AN)).valeur; return { j, s: j.taxe_sejour.filter((/** @type {any} */ t) => t.plateforme === 'abritel') };
};

test('Abritel de bout en bout : ligne d\'un export voisin sans date de paiement, ou payée dans l\'exercice et absente de son jeu, jamais oubliée', async () => {
  const r = async (/** @type {any} */ o) => (await troisExports(o)).s[0].raison;
  assert.match(await r({}), /relevé fiscal annuel 2025 absent/, 'témoin : tous les séjours jugés'); // aucun jeu « nuits »
  assert.equal((await troisExports({})).s[0].paiements_non_croises, undefined, 'années voisines rangées');
  const X = ['HA-X', '30 décembre 2025', '2 janvier 2026'], Y = ['HA-Y', '30 décembre 2024', '4 janvier 2025'];
  assert.match(await r({ e26: [rev([...X, ''])] }), /HA-X \(absente du rapport/);
  assert.match(await r({ e24: [rev([...Y, ''])] }), /HA-Y \(absente du rapport/);
  assert.match(await r({ e26: [rev([...X, '2 janvier 2026'])] }), /HA-X \(absente du rapport/);
  assert.match(await r({ e26: [rev([...X, '31 décembre 2025'])] }), /HA-X \(payée dans l'année, mais absente du jeu/);
  // au rapport : jugé, et son 706 dit « paiement non lu » tant qu'il n'est pas payé
  const auRapport = await troisExports({ e26: [rev([...X, ''])], rap: [lab(R1), lab([ '900', ...X, 3, '6.00'])] });
  assert.match(auRapport.s[0].raison, /relevé fiscal annuel 2025 absent/); assert.ok(auRapport.j.a_prouver_706.some((/** @type {any} */ d) => /HA-X : paiement non lu/.test(d.raison)));
  // sans date, et payée ailleurs : laissée de côté seulement si l'export qui la paie est plus récent
  assert.match(await r({ e26: [rev([...REV1.slice(0, 3), ''])] }), /relevé fiscal annuel 2025 absent/);
  for (const o of [{ remis: '3.00' }, { remis: '3.00', statut: 'Annulée' }]) assert.match(await r({ e26: [rev([...REV1.slice(0, 3), ''], o)] }), /HA-1 \(taxe remise/); // inventé
  assert.match(await r({ e26: [rev([...X, '2 janvier 2026']), rev([...X, ''], { remis: '3.00' })] }), /HA-X \(taxe remise/); // inventé
  // version plus récente qui contredit le jeu de l'exercice
  for (const [l, o] of /** @type {[string[], any][]} */ ([[REV1, { remis: '3.00' }], [REV1, { statut: 'Annulée' }], [REV1, { retenus: '2.00' }], [['HA-1', '6 janvier 2025', '12 janvier 2025', '8 janvier 2025'], {}], [['HA-1', '6 janvier 2026', '9 janvier 2026', '8 janvier 2025'], {}], [REV1, { prop: '901' }], [REV1, { prop: '999' }]])) assert.match(await r({ e26: [rev(l, o)] }), /HA-1 \(.*export plus récent/); // inventé
  assert.match(await r({ e26: [rev(REV1)] }), /relevé fiscal annuel 2025 absent/, 'même ligne redonnée à l\'identique : sans effet');
  assert.match(await r({ e26: [rev(REV1), rev(REV1)] }), /HA-1 \(payée dans l'année, mais absente du jeu/, 'deux paiements dans l\'export récent, un seul dans le jeu');
  assert.match(await r({ e26: [rev([...X, '2 janvier 2026'], { statut: 'Annulée', prop: '999' })] }), /HA-X \(payée une autre année ou pas encore/);
  // sans date dans l'export d'avant, payée dans l'exercice : la ligne payée la remplace
  assert.match(await r({ e24: [rev(['HA-1', '6 janvier 2025', '10 janvier 2025', ''])] }), /relevé fiscal annuel 2025 absent/);
});

test('Abritel : réservation annulée payée une autre année comptée, et sa taxe remise, retenue ou au rapport dite', async () => {
  const X = ['HA-X', '30 décembre 2025', '2 janvier 2026', '2 janvier 2026'], r = (/** @type {any} */ o, rap = [lab(R1)]) => troisExports({ e26: [rev(X, { statut: 'Annulée', ...o })], rap });
  const nue = await r({}); assert.match(nue.s[0].raison, /relevé fiscal/); assert.equal(nue.s[0].annulees, 1);
  assert.match((await r({ remis: '3.00' })).s[0].raison, /HA-X \(taxe remise à l'exploitant/); // inventé
  assert.ok((await r({ remis: '3.00' })).j.a_prouver_706.some((/** @type {any} */ d) => /taxe remise/.test(d.raison))); // inventé
  assert.ok((await r({ retenus: '2.00' })).j.a_prouver_706.some((/** @type {any} */ d) => /sans séjour jugé/.test(d.raison))); // inventé
  assert.match((await r({}, [lab(R1), lab(['900', ...X.slice(0, 3), 3, '6.00'])])).s[0].raison, /HA-X \(annulée, mais taxée/);
  // séjour gardé, payé l'année d'après : taxe remise = doute ; impôts retenus ou déductions ≥ taxe = 706 à prouver
  const ok = (/** @type {any} */ o, taxe = '6.00') => r({ statut: 'Réservée', ...o }, [lab(R1), lab(['900', ...X.slice(0, 3), 3, taxe])]), de = (/** @type {any} */ x) => x.j.a_prouver_706.filter((/** @type {any} */ d) => d.fait).length;
  assert.match((await ok({ remis: '3.00' })).s[0].raison, /HA-X \(taxe remise/); // inventé
  assert.deepEqual([de(await ok({})), de(await ok({ retenus: '2.00' })), de(await ok({}, '5.00'))], [0, 1, 1]); // inventé
});

test('Abritel : deux paiements du même n° avec des dates différentes = à prouver, quel que soit l\'ordre ; taxe « envoyée à vous » seule = à prouver', () => {
  const autre = ['HA-1', '6 janvier 2025', '12 janvier 2025'];
  for (const l of [[J1, autre], [autre, J1]]) assert.match(abri([lab(R1)], l, [3, 1]).s.raison, /HA-1 \(dates différentes entre deux paiements/);
  const envoyee = lab(R1).split(';'); envoyee[12] = '"6.00"'; // inventé
  assert.match(abri([envoyee.join(';')], [J1], [3, 1]).s.raison, /HA-1 \(taxe à reverser par l'exploitant/);
  const versee = lab(R1).split(';'); versee[14] = '"6.00"'; // inventé
  assert.match(abri([versee.join(';')], [J1], [3, 1]).s.raison, /HA-1 \(taxe à reverser par l'exploitant/);
});

test('séjour lu pour un bien dont la config n\'a pas la plateforme : rapport de taxe, export voisin, séjour Airbnb à cheval, réservations ou versements Booking = dit ; bien inconnu = dit', async () => {
  const dit = (/** @type {any} */ j, /** @type {string} */ bien, /** @type {string} */ pl) => j.taxe_sejour.filter((/** @type {any} */ x) => x.bien === bien && x.plateforme === pl).map((/** @type {any} */ x) => x.raison).join('|');
  const Z = ['901', 'HA-Z', '1 août 2025', '3 août 2025', 2, '0.00'];
  assert.match(dit((await troisExports({ rap: [lab(R1), lab(Z, { vous: '4.00' })] })).j, 'b2', 'abritel'), /absente de sa configuration/); // inventé
  assert.match(dit((await troisExports({ e26: [rev(['HA-Z', '30 décembre 2025', '2 janvier 2026', '2 janvier 2026'], { prop: '901' })] })).j, 'b2', 'abritel'), /absente de sa configuration/);
  assert.equal(dit((await troisExports({ e26: [rev(['HA-Z', '3 mai 2026', '4 mai 2026', '4 mai 2026'], { prop: '901' })] })).j, 'b2', 'abritel'), '', 'autre année : sans effet');
  assert.match(dit((await troisExports({ biens: [{ id: 'b9', nuits: { booking: ['999'] } }], rap: [lab(R1), lab(['999', ...Z.slice(1)])] })).j, 'inconnu', 'abritel'), /ne reconnaît pas/);
  // ligne que le jeu a mise « à prouver » (sans date de paiement) d'un bien sans Abritel en config
  const doute = await troisExports({ e25: [rev(REV1), rev(['HA-Z', '1 août 2025', '3 août 2025', ''], { prop: '901', remis: '4.00' })] }); // inventé
  assert.match(dit(doute.j, 'b2', 'abritel'), /absente de sa configuration/);
  const sans = { ...CONFIG, biens: [{ id: 'b1', nuits: { conciergerie: ['x'] } }] };
  assert.match(dit(juger({ airbnb: vraiAi([CHEVAL({ taxe: '0.00' })]) }, 'b1', 'airbnb', sans).j, 'b1', 'airbnb'), /absente de sa configuration/);
  assert.match(dit(juger({ pieces: [piece('versements-booking', faitsVersementsBooking(F(versements([V1]))))] }, 'b1', 'booking', sans).j, 'b1', 'booking'), /absente de sa configuration/);
  assert.match(dit(juger({ nuits: { jeu: 'n', pieces: [sejours([S1])] } }, 'b1', 'booking', sans).j, 'inconnu', 'booking'), /ne reconnaît pas/);
});

test('Booking : séjour de fin d\'année lu seulement au relevé de l\'année d\'après = jugé ; relevé voisin illisible = à prouver ; non rangé = dit ; pièces illisibles = à prouver', () => {
  const S9 = ['19', '2025-12-30', '2026-01-02', 3], v = (/** @type {number} */ an, /** @type {any[][]} */ l, plus = {}) => ({ an, jeu: `n${an}`, pieces: [{ ...sejours(l), doc: `doc:${an}`, ...plus }] });
  const s = (/** @type {any[]} */ voisines, vers = [V1, V2]) => book([S1, S2], vers, [3, 2], { nuits_voisines: voisines }).s;
  assert.match(s([v(2026, [S9])]).raison, /19 \(0 ligne\(s\) de versement/);
  const ok = s([v(2024, []), v(2026, [S9, S1])], [V1, V2, lbk('19', '30 déc. 2025', '2 janv. 2026', { le: '5 janv. 2026' })]);
  assert.deepEqual([ok.statut, ok.reservations, ok.hors_releve_fiscal, ok.reservations_non_croisees], ['plateforme', 3, ['19'], undefined], ok.raison);
  assert.match(s([v(2026, [['11', '2025-08-01', '2025-08-03', 2, 'CANCELLED']])]).raison, /11 \(statuts, dates ou établissements différents/);
  for (const x of [['11', '2026-03-01', '2026-03-03', 2], ['11', '2026-03-01', '2026-03-03', 2, 'CANCELLED']]) assert.match(s([v(2026, [x])]).raison, /11 \(statuts, dates ou établissements différents/, 'même n° à des dates hors de l\'année');
  assert.match(book([S1, S2], [V1, V2.replace('by_booking', 'autre')]).s.raison, /paiement ou devise hors de la liste/);
  assert.match(s([v(2026, [], { illisible: 'x' })]).raison, /2026 illisible/);
  const rien = s([]); assert.equal(rien.statut, 'plateforme'); assert.deepEqual(rien.reservations_non_croisees, [2024, 2026]); assert.match(rien.raison, /réservations de 2024 et 2026 non rangées/);
  const ill = (/** @type {string} */ quoi) => juger({ pieces: [piece('versements-booking', faitsVersementsBooking(F(versements([V1]))), 'b1', quoi === 'v' ? { illisible: 'cassé' } : {})], nuits: { jeu: 'n', pieces: [{ ...sejours([S1]), ...(quoi === 's' ? { illisible: 'cassé' } : {}) }, { ...annuel('booking', '111', 2, 1), ...(quoi === 'a' ? { illisible: 'cassé' } : {}) }] } }, 'b1', 'booking').s;
  assert.equal(ill('').statut, 'plateforme'); for (const [k, re] of /** @type {[string, RegExp][]} */ ([['v', /versements booking illisible : cassé/], ['s', /réservations booking 2025 illisible/], ['a', /fiscal annuel 2025 illisible/]])) { assert.equal(ill(k).statut, 'a-prouver'); assert.match(ill(k).raison, re); }
  assert.throws(() => faitsVersementsBooking(F(versements([V1.replace('"V11"', '""')]))), /identifiant du paiement vide/);
});

test('rangerTaxeTva : réservations Booking de l\'année d\'après relues en base ; jeu voisin nouveau, version ou config changée = recalculé ; ligne « à prouver » d\'un jeu transmise', async () => {
  const faits = creerFaits(stockageMemoire()), config = /** @type {any} */ ({ ...CONFIG, biens: [{ id: 'b1', nuits: { booking: ['111'] } }], pieces: { sources: [{ id: 's1', sorte: 'versements-booking', plateforme: 'booking', bien: 'b1', dossier: 'V{aa}', motif: 'csv' }] } });
  const resa = (/** @type {string[]} */ l) => faitsBookingSejours(F(['Booking number,Check-in,Check-out,Room nights,Status,Hotel id', ...l].join('\n') + '\n'));
  const jeuNuits = async (/** @type {number} */ an, /** @type {[string, any][]} */ p) => { const c = { entrees: { pieces: p.map(([sorte, x]) => ({ sorte, plateforme: 'booking', doc: x.doc[0], illisible: null })) } }, k = cleJeu('nuits', an, c); await faits.ajouter([...p.flatMap(([, x]) => [x.doc, ...x.faits]), [k, c], [cleFin('nuits', an, MAINTENANT), { jeu: k }]]); return k; };
  const fiscal = faitsReleveAnnuel('booking', F('Property ID,Total booked nights per year,' + [1, 2, 3, 4].map((t) => `Number of paid bookings with check-out date in Q${t}`).join(',') + '\n111,3,0,0,2,0\n', 'A'));
  await jeuNuits(AN, [['sejours', resa(['11,2025-08-01,2025-08-03,2,OK,111', '12,2025-08-05,2025-08-06,1,OK,111'])], ['annuel', fiscal]]);
  let t = 0; const passer = async (cfg = config) => { const r = await rangerTaxeTva(AN, { faits, config: cfg, at: 'j', maintenant: new Date(MAINTENANT.getTime() + 6e4 * t++), lister: async () => [{ id: 'X', nom: 'v.csv', modifie: '2026-02-01' }], telecharger: async () => Buffer.from(versements([V1, V2])) }); return { r, v: /** @type {any} */ (await faits.jeuActif('taxe-tva', AN)).valeur }; };
  assert.match((await passer()).v.taxe_sejour[0].raison, /non rangées/); assert.equal((await passer()).r.deja, true);
  const k = await jeuNuits(AN + 1, [['sejours', resa(['19,2025-12-30,2026-01-02,3,OK,111'])]]), apres = await passer();
  assert.equal(apres.r.deja, false); assert.equal(apres.v.cles_jeux['nuits:2026'], k); assert.match(apres.v.taxe_sejour[0].raison, /19 \(0 ligne/);
  const change = await passer({ ...config, taxe: { ...config.taxe, manque: 'autre texte' } }); assert.equal(change.r.deja, false); assert.equal(change.v.config.taxe.manque, 'autre texte');
  // jeu rangé par une autre version du calcul : refait
  const vieux = { ...change.v, version_code: 'taxe-tva-v0', config: JSON.parse(JSON.stringify(config)) }, kv = cleJeu('taxe-tva', AN, vieux); await faits.ajouter([[kv, vieux], [cleFin('taxe-tva', AN, new Date(MAINTENANT.getTime() + 6e4 * t++)), { jeu: kv }]]);
  assert.equal((await passer()).r.deja, false);
  // ligne « à prouver » du jeu Airbnb : arrive jusqu'au calcul
  const e = exp([lai('H1'), lai('H2', { annonce: 'Autre logement' })]), ai = jeuAirbnb(AN, [{ doc: e.doc[0], id: 'a', nom: '2026-12-16.csv', modifie: null, faits: e.faits }], SRC_AI, { fec: null, jeuFec: null }, MAINTENANT); await faits.ajouter([e.doc, ...e.faits, ai.jeu, ai.fin]);
  assert.match((await passer({ ...config, biens: [{ id: 'b1', nuits: { airbnb: ['x'] } }] })).v.taxe_sejour[0].raison, /1 ligne\(s\) à prouver dans le jeu/);
});

test('A-55c : factures d\'un jeu non déclaré pour la plateforme ignorées ; classement absent = à prouver ; vraie config cohérente avec le lecteur de factures', () => {
  const autre = juger({ pieces: [piece('versements-booking', faitsVersementsBooking(F(versements([V1, V2]))))], nuits: { jeu: 'n', pieces: [sejours([S1, S2]), annuel('booking', '111', 3, 2)] }, classement: { jeu: 'c', lignes: PAYES },
    factures: { fb: { jeu: 'j', lignes: [], a_prouver: [], revenu: 'ventes' }, autre: { jeu: 'k', lignes: [fac('2025-08', 20000)], a_prouver: [], revenu: 'ventes' } } }, 'b1', 'booking', /** @type {any} */ (CFG_VENTE)).j; // inventé
  assert.equal(doutes706(autre).length, 2);
  const sans = juger({ pieces: [piece('versements-booking', faitsVersementsBooking(F(versements([V1]))))], nuits: { jeu: 'n', pieces: [sejours([S1]), annuel('booking', '111', 2, 1)] } }, 'b1', 'booking', /** @type {any} */ (CFG_VENTE)).j;
  assert.match(doutes706(sans)[0].raison, /introuvable au centime/);
  assert.equal(VRAIE.taxeSejour.plateformes.booking.vente, LECTEURS_FACTURES.booking.revenu);
});

test('A-55c : rangerTaxeTva transmet la liste à prouver et le revenu du jeu des factures ; couple à prouver gardé', async () => {
  const faits = creerFaits(stockageMemoire()), config = /** @type {any} */ ({ ...CFG_VENTE, biens: [{ id: 'b1', nuits: { booking: ['111'] } }], pieces: { sources: [{ id: 's1', sorte: 'versements-booking', plateforme: 'booking', bien: 'b1', dossier: 'V{aa}', motif: 'csv' }] } });
  let t = 0; const ranger = async (/** @type {string} */ id, /** @type {any} */ v) => { const k = cleJeu(id, AN, v); await faits.ajouter([[k, v], [cleFin(id, AN, new Date(MAINTENANT.getTime() + t++)), { jeu: k }]]); };
  const resa = faitsBookingSejours(F('Booking number,Check-in,Check-out,Room nights,Status,Hotel id\n11,2025-08-01,2025-08-03,2,OK,111\n12,2025-08-05,2025-08-06,1,OK,111\n')); await faits.ajouter([resa.doc, ...resa.faits]);
  await ranger('nuits', { entrees: { pieces: [{ sorte: 'sejours', plateforme: 'booking', doc: resa.doc[0], illisible: null }] } }); await ranger('classement', { lignes: PAYES });
  const lire = async (/** @type {any} */ f) => { await ranger('fb', f); await rangerTaxeTva(AN, { faits, config, at: 'j', maintenant: new Date(MAINTENANT.getTime() + 1000 * ++t), lister: async () => [{ id: 'X', nom: 'v.csv', modifie: '2026-02-01' }], telecharger: async () => Buffer.from(versements([V1, V2])) }); return /** @type {any} */ (await faits.jeuActif('taxe-tva', AN)).valeur.a_prouver_706; };
  const bon = { lignes: [fac('2025-08', 20000)], revenu: 'ventes', a_prouver: [] }; // inventé
  const a = await lire(bon); assert.equal(a.length, 1); assert.equal(a[0].couple, true, 'relevé fiscal absent : la ligne générale du couple reste');
  assert.match((await lire({ ...bon, a_prouver: [{ doc: 'x', periode: '2025-08', raison: 'double' }] })).filter((/** @type {any} */ x) => !x.couple)[0].raison, /à prouver pour 2025-08/);
  assert.match((await lire({ ...bon, revenu: 'percu' })).filter((/** @type {any} */ x) => !x.couple)[0].raison, /pas l'étiquette contrôlée/);
});

// ---------- TVA ----------
test('franchise : seulement si l\'année, l\'année précédente et l\'absence d\'option ont une pièce ; sinon à prouver avec la raison', () => {
  const p = { piece: 'Dossier/inventé.pdf' }, conditions = { annee_precedente: 'année précédente', annee: 'année', option: 'option' };
  const tva = (/** @type {any} */ a) => ({ seuil: 3, prestations: [], comptes: '^445', franchise: { conditions, annees: { 2025: a } } }), e = { statut: 'franchise', source: 'CGI art. 293 B' };
  assert.equal(statutTva(e, tva({ annee_precedente: p, annee: p, option: p }), 2025).statut, 'franchise');
  const r = statutTva(e, tva({ annee_precedente: { raison: 'lu au cabinet' }, annee: p, option: p }), 2025);
  assert.deepEqual([r.statut, r.vise], ['a-prouver', 'franchise']); assert.match(r.raison, /année précédente \(lu au cabinet\)/);
  assert.equal(statutTva(e, tva({ annee_precedente: p, annee: p, option: p }), 2026).statut, 'a-prouver', 'autre année sans pièce');
  assert.throws(() => statutTva({ ...e, source: 'CGI' }, tva({}), 2025), /293 B/);
  assert.throws(() => statutTva(e, { seuil: 3 }, 2025), /conditions absentes/);
});

test('TVA : 4456 et 4457 bloquants en franchise ou exonéré ; 4452 admis seulement avec règle déclarée, facture rangée et montant exact', () => {
  const p = { piece: 'x.pdf' }, tva = { seuil: 3, prestations: [], comptes: '^445', franchise: { conditions: { annee: 'a' }, annees: { 2025: { annee: p } } }, biens: { b1: { statut: 'franchise', source: '293 B' }, b2: { statut: 'exonere', source: 's', motif: 'm' } },
    autoliquidation: { comptes: '^4452', taux: 20, regles: [{ regle: 'auto', jeu: 'com', etiquette: 'commission' }] } };
  const f = { com: { jeu: 'j', lignes: [{ montants: { commission: 10003 } }] } }; // inventé
  const l = (/** @type {any} */ x) => ({ id: 'L', bien: 'b1', pcg: '445200', regle: 'auto', montant: 2001, ...x }); // inventé
  assert.deepEqual(controle445([l({})], tva, 2025, f), []); assert.deepEqual(controle445([l({ montant: -2001 })], tva, 2025, f), []); // inventé
  assert.equal(controle445([l({}), l({ id: 'L2' })], tva, 2025, f).length, 1, 'une facture ne justifie qu\'une ligne');
  for (const x of [{ pcg: '445710' }, { pcg: '445660' }, { pcg: '445660', bien: 'b2' }, { regle: 'autre' }, { montant: 2000 }]) assert.equal(controle445([l(x)], tva, 2025, f).length, 1, JSON.stringify(x)); // inventé
  assert.equal(controle445([l({})], tva, 2025, {}).length, 1, 'facture absente');
  assert.equal(controle445([l({})], { ...tva, autoliquidation: undefined }, 2025, f).length, 1);
});

test('vraie config : aucune règle d\'autoliquidation, bureaux à part, franchise 2025 jamais prouvée par le cabinet, conciergerie à prouver, autre année sans pièce', () => {
  const c = configTaxeTva();
  assert.deepEqual(c.tva.autoliquidation.regles, []);
  for (const an of [2025, 2026]) {
    const j = jeuTaxeTva(an, {}, c, MAINTENANT).jeu[1];
    assert.ok(j.taxe_sejour.every((/** @type {any} */ x) => x.statut === 'a-prouver' && x.raison));
    assert.ok(j.tva.every((/** @type {any} */ x) => x.statut === 'a-prouver' && x.raison)); assert.equal(comptes(j).tvaFranchise, 0); assert.equal(comptes(j).tvaAutres, 1);
    assert.equal(j.tva.filter((/** @type {any} */ x) => x.vise === 'franchise').length, 3);
  }
  assert.match(messageTaxeTva({ ...comptes(jeuTaxeTva(2025, {}, c, MAINTENANT).jeu[1]) }, String).texte, /0 en franchise, 5 à prouver, 1 autre/);
  for (const s of VRAIE.pieces.sources) { assert.ok(LECTEUR_TAXE.sortes.includes(s.sorte)); new RegExp(avecAnnee(s.motif, 2025)); assert.ok(!/\{/.test(avecAnnee(s.dossier, 2025))); }
  assert.equal(avecAnnee('LMNP{aa-1}/{an+1}/{aa}', 2000), 'LMNP99/2001/00');
});

// ---------- lecture une fois, pannes ----------
test('rangerTaxeTva : relevés lus une fois, 2e passage = rien téléchargé ni écrit, fichier changé = relu ; sans jeton ou OneDrive en panne = erreur, rien d\'écrit ; illisible réessayé', async () => {
  const faits = creerFaits(stockageMemoire());
  const config = /** @type {any} */ ({ ...CONFIG, pieces: { sources: [{ id: 's1', sorte: 'taxe-abritel', plateforme: 'abritel', dossier: 'D{aa}', motif: '^{an} - R.*\\.csv$' }, { id: 's2', sorte: 'versements-booking', plateforme: 'booking', bien: 'b1', dossier: 'V{aa}', motif: '^{an}-\\d\\d ' }] } });
  let lus = 0, modifie = '2026-01-01T00:00:00Z', contenu = rapport([lab(R1)]), panne = false;
  const d = { faits, config, at: 'jeton', maintenant: MAINTENANT, lister: async (/** @type {any} */ _a, /** @type {string} */ dos) => { if (panne) throw new Error('OneDrive en panne'); return dos.endsWith('/D25') ? [{ id: 'X', nom: '2025 - R.csv', modifie }, { id: 'Z', nom: '2024 - R.csv', modifie }] : dos.endsWith('/V25') ? [{ id: 'Y', nom: '2025-08 v.csv', modifie: '2026-01-01T00:00:00Z' }] : []; },
    telecharger: async (/** @type {any} */ _a, /** @type {string} */ id) => { lus++; return Buffer.from(id === 'X' ? contenu : versements([V1])); } };
  await assert.rejects(() => rangerTaxeTva(AN, { ...d, at: undefined }), /jeton OneDrive absent/);
  panne = true; await assert.rejects(() => rangerTaxeTva(AN, d), /panne/); panne = false;
  assert.equal(await faits.jeuActif('taxe-tva', AN), null);
  assert.equal((await rangerTaxeTva(AN, d)).deja, false); assert.equal(lus, 2);
  const j = (await faits.jeuActif('taxe-tva', AN)).valeur;
  assert.deepEqual(j.entrees.pieces.map((/** @type {any} */ x) => [x.id, x.bien ?? null, x.illisible]), [['X', null, null], ['Y', 'b1', null]]);
  const r = await rangerTaxeTva(AN, { ...d, maintenant: new Date('2026-12-22T01:00:00Z') });
  assert.deepEqual([r.deja, r.ecrites, lus], [true, 0, 2]);
  modifie = '2026-02-01T00:00:00Z'; contenu = 'cassé';
  assert.equal((await rangerTaxeTva(AN, { ...d, maintenant: new Date('2026-12-22T02:00:00Z') })).ok, true);
  const k = (await faits.jeuActif('taxe-tva', AN)).valeur;
  assert.match(k.entrees.pieces[0].illisible, /colonnes absentes/); assert.match(k.taxe_sejour[0].raison, /illisible/);
  const avant = lus; await rangerTaxeTva(AN, { ...d, maintenant: new Date('2026-12-22T03:00:00Z') });
  assert.equal(lus, avant + 1, 'seule la pièce illisible est réessayée');
});

// ---------- relecture 6 : argent de l'année d'un séjour d'une autre année, contrôles des lignes payées ailleurs, pièce renommée ----------
test('Abritel : argent de l\'année d\'un séjour ancien : taxe remise, retenue ou illisible dite au 706, d\'où que vienne la ligne', async () => {
  const O = ['HA-O', '10 décembre 2024', '12 décembre 2024', '5 janvier 2025'], sans = (/** @type {any} */ x) => x.j.a_prouver_706.filter((/** @type {any} */ d) => d.fait && /sans séjour jugé/.test(d.raison)).length;
  const lu = async (/** @type {any} */ o) => { const x = await troisExports(o); assert.match(x.s[0].raison, /relevé fiscal annuel 2025 absent/); return [x.s[0].hors_annee, sans(x)]; };
  for (const o of [{ remis: '3.00' }, { retenus: '3.00' }, { remis: 'abc' }, { retenus: 'abc' }]) { // inventé
    assert.deepEqual(await lu({ e25: [rev(REV1), rev(O, o)] }), [1, 1], 'ligne du jeu'); // inventé
    assert.deepEqual(await lu({ e26: [rev(O, o)] }), [1, 1], 'ligne lue seulement dans l\'export d\'après'); // inventé
    assert.deepEqual(await lu({ e25: [rev(REV1), rev(O, { ...o, devise: 'USD' })] }), [1, 1], 'ligne à prouver du jeu'); // inventé
  }
  assert.deepEqual(await lu({ e25: [rev(REV1), rev(O)] }), [1, 0]); assert.deepEqual(await lu({ e26: [rev(O)] }), [1, 0], 'sans taxe : rien à dire'); // inventé
});

test('Abritel : ligne payée une autre année : devise, brut − déductions, déductions égales ou plus grandes que la taxe, taxe retenue avant paiement = dits au 706', async () => {
  const X = ['HA-X', '30 décembre 2025', '2 janvier 2026'], rap = [lab(R1), lab(['900', ...X, 3, '6.00'])];
  const de = async (/** @type {any} */ o, le = '2 janvier 2026') => (await troisExports({ e26: [rev([...X, le], o)], rap })).j.a_prouver_706.map((/** @type {any} */ d) => d.raison).join('|');
  assert.doesNotMatch(await de({}), /HA-X|déductions/);
  for (const o of [{ devise: 'USD' }, { brut: '110.00' }]) assert.match(await de(o), /HA-X : devise différente, ou brut/); // inventé
  assert.match(await de({ deductions: '7.00', paye: '93.00' }), /comprise dans les déductions/); // inventé
  assert.match(await de({ retenus: '2.00' }, ''), /pas encore payée/); // inventé
});

test('Abritel : export plus récent qui change le brut, la devise ou les déductions, ou place le séjour jugé ailleurs = à prouver', async () => {
  const r = async (/** @type {any} */ o) => (await troisExports(o)).s[0].raison;
  for (const o of [{ brut: '101.00' }, { devise: 'USD' }, { deductions: '6.00' }]) assert.match(await r({ e26: [rev(REV1, o)] }), /HA-1 \(valeurs différentes/); // inventé
  assert.match(await r({ e26: [rev(['HA-1', '6 mars 2026', '9 mars 2026', ''])] }), /HA-1 \(autre propriété ou autres dates/);
  assert.match(await r({ e26: [rev([...REV1.slice(0, 3), ''], { prop: '901' })] }), /HA-1 \(autre propriété ou autres dates/);
});

test('Abritel : déduction non lue = la taxe pourrait y être ; taxe imprimée sur une version contradictoire = dites au 706', async () => {
  const jeu = (/** @type {number | null} */ frais) => { const x = jeuAb([J1]); /** @type {any} */ (x.lignes[0]).frais = frais; return x; };
  const comprise = (/** @type {any} */ j) => doutes706(j).filter((/** @type {any} */ d) => /comprise dans les déductions/.test(d.raison)).length, pieces = [piece('taxe-abritel', faitsTaxeAbritel(F(rapport([lab(R1)])))), AVANT];
  assert.deepEqual([comprise(juger({ pieces, abritel: jeu(500) }).j), comprise(juger({ pieces, abritel: jeu(null) }).j)], [0, 1]);
  const voisin = (/** @type {any} */ deductions) => ({ doc: 'd', modifie: null, faits: [['v1', { date: '2026-01-02', reference: 'HA-9', devise: 'EUR', champs: { propriete: '900', statut: 'Réservée', arrivee: '31 décembre 2025', depart: '2 janvier 2026', brut: 10000, deductions, paiement: 9500 } }]] }); // inventé
  const p2 = [piece('taxe-abritel', faitsTaxeAbritel(F(rapport([lab(R1), lab(['900', 'HA-9', '31 décembre 2025', '2 janvier 2026', 2, '6.00'])])))), AVANT], de = (/** @type {any} */ d) => doutes706(juger({ pieces: p2, abritel: { ...jeuAb([J1]), documents: [voisin(d)] } }).j).filter((/** @type {any} */ x) => x.fait === 'v1').length; // inventé
  assert.deepEqual([de(500), de(null)], [0, 1]);
  assert.ok((await troisExports({ e26: [rev(REV1, { retenus: '2.00' })] })).j.a_prouver_706.some((/** @type {any} */ d) => d.fait && /sans séjour jugé/.test(d.raison))); // inventé
});

test('pièce renommée (jour de l\'export lu dans le nom) à date de modification égale : jeu refait', () => {
  const p = { id: 'x', source: 's', sorte: 'a', modifie: 'm', version: 'v', doc: 'd', jour: '2026-01-02' }, f = { id: 'x', source: 's', sorte: 'a', modifie: 'm', version: 'v', nom: 'n', jour: '2026-01-02' };
  assert.ok(memesPieces([f], [p])); assert.ok(!memesPieces([{ ...f, jour: '2026-01-01' }], [p])); assert.ok(memesPieces([f], [{ ...p, jour: undefined }]));
});

test('Abritel : ligne du relevé qui contredit un séjour lu seulement au rapport, ou d\'un bien sans Abritel en config = dite', async () => {
  const S2 = lab(['900', 'HA-2', '1 août 2025', '3 août 2025', 2, '6.00']), r = async (/** @type {any} */ o) => (await troisExports(o)).s[0].raison; // inventé
  const Z = ['HA-2', '1 mars 2026', '3 mars 2026', '5 août 2025'];
  for (const o of [{}, { devise: 'USD' }, { prop: '901' }]) assert.match(await r({ e25: [rev(REV1), rev(Z, o)], rap: [lab(R1), S2] }), /HA-2 \(autre propriété ou autres dates/, JSON.stringify(o));
  const O = ['HA-O', '10 décembre 2024', '12 décembre 2024', '5 janvier 2025'], b2 = async (/** @type {any} */ o) => (await troisExports(o)).j.taxe_sejour.filter((/** @type {any} */ x) => x.bien === 'b2').map((/** @type {any} */ x) => x.raison).join('|');
  assert.match(await b2({ e25: [rev(REV1), rev(O, { prop: '901', devise: 'USD' })] }), /absente de sa configuration/);
  assert.match(await b2({ e26: [rev(O, { prop: '901' })] }), /absente de sa configuration/);
  // au rapport, une part versée par la plateforme et une part par l'exploitant
  const mixte = await troisExports({ e25: [rev(REV1), rev(O)], rap: [lab(R1), lab(['900', ...O.slice(0, 3), 2, '6.00'], { vous: '4.00' })] }); // inventé
  assert.ok(mixte.j.a_prouver_706.some((/** @type {any} */ d) => /HA-O : .*à reverser par l'exploitant/.test(d.raison)));
});

test('Abritel : séjour ancien payé dans l\'année : mêmes contrôles au rapport qu\'un séjour de l\'année, déductions de tous ses paiements additionnées', async () => {
  const O = ['HA-O', '10 décembre 2024', '12 décembre 2024'], le = '5 janvier 2025', bon = (/** @type {string} */ taxe, o = {}) => lab(['900', ...O, 2, taxe], o); // inventé
  const dit = async (/** @type {string[]} */ rap, e = /** @type {any} */ ({ e25: [rev(REV1), rev([...O, le])] })) => (await troisExports({ ...e, rap: [lab(R1), ...rap] })).j.a_prouver_706.filter((/** @type {any} */ d) => /HA-O/.test(d.raison)).map((/** @type {any} */ d) => d.raison).join('|');
  assert.equal(await dit([bon('6.00')]), ''); assert.match(await dit([bon('5.00')]), /comprise dans les déductions/, 'taxe égale aux déductions'); // inventé
  assert.match(await dit([bon('6.00')], { e25: [rev(REV1), rev([...O, le]), rev([...O, '9 janvier 2025'])] }), /comprise dans les déductions/, 'deux paiements dans l\'année');
  assert.match(await dit([bon('6.00')], { e24: [rev([...O, '20 décembre 2024'])], e25: [rev(REV1), rev([...O, le])] }), /comprise dans les déductions/, 'un paiement l\'année d\'avant');
  assert.match(await dit([bon('6.00')], { e25: [rev(REV1), rev([...O, le], { deductions: '-7.00', paye: '107.00' })] }), /comprise dans les déductions/, 'déduction rendue'); // inventé
  assert.match(await dit([bon('6.00'), bon('7.00')]), /en double ou différentes/); assert.match(await dit([bon('6.00'), bon('6.00')]), /en double ou différentes/); // inventé
  assert.match(await dit([bon('6.00'), lab(['900', 'HA-O', '10 décembre 2024', '13 décembre 2024', 3, '1.00'], { lieu: 'Département' })]), /en double ou différentes/, 'deux juridictions, dates différentes'); assert.equal(await dit([bon('6.00'), bon('1.00', { lieu: 'Département' })]), ''); // inventé
  assert.match(await dit([lab(['900', 'HA-O', '1 novembre 2024', '3 novembre 2024', 2, '6.00'])]), /dates différentes/); // inventé
  assert.match(await dit([lab(['901', ...O, 2, '6.00'])]), /autre propriété/); // inventé
  assert.match(await dit([bon('6.00').replaceAll('"EUR"', '"USD"')]), /absente, nulle ou différente/); assert.match(await dit([bon('0.00')]), /absente, nulle ou différente/); // inventé
});

test('Abritel : ligne sans date de paiement placée sur un autre bien que le rapport ; annulée de l\'année taxée au rapport à d\'autres dates = dites', async () => {
  const S2 = lab(['900', 'HA-2', '1 août 2025', '3 août 2025', 2, '6.00']); // inventé
  assert.match((await troisExports({ e25: [rev(REV1), rev(['HA-2', '1 août 2025', '3 août 2025', ''], { prop: '901' })], rap: [lab(R1), S2] })).s[0].raison, /HA-2 \(autre propriété ou autres dates/);
  assert.match((await troisExports({ e25: [rev(REV1), rev(['HA-3', '1 août 2025', '3 août 2025', '5 août 2025'], { statut: 'Annulée' })], rap: [lab(R1), lab(['900', 'HA-3', '1 août 2024', '3 août 2024', 2, '6.00'])] })).s[0].raison, /HA-3 \(annulée, mais taxée/); // inventé
});

test('Abritel : même n° au rapport avec d\'autres dates (même hors de l\'année) ou un autre bien, ou autre paiement contradictoire = dit', async () => {
  const X = ['HA-X', '3 janvier 2025', '5 janvier 2025'], bon = lab(['900', ...X, 2, '6.00']), r = async (/** @type {string[]} */ plus, e = {}) => troisExports({ e25: [rev(REV1), rev([...X, '4 janvier 2025'])], rap: [lab(R1), bon, ...plus], ...e }); // inventé
  assert.match((await r([])).s[0].raison, /relevé fiscal/);
  const D = ['900', 'HA-X', '27 décembre 2024', '29 décembre 2024', 2]; // inventé
  for (const l of [lab([...D, '6.00']), lab([...D, '0.00']), lab([...D, '0.00'], { vous: '20.00' }), lab(['901', ...X, 2, '6.00'])]) assert.match((await r([l])).s[0].raison, /HA-X \(lignes du rapport en double ou différentes/); // inventé
  // séjour ancien : autre paiement du même n° avec une taxe, d'autres dates, un autre bien ou une autre devise
  const O = ['HA-O', '10 décembre 2024', '12 décembre 2024'], le = '20 décembre 2024', dit = async (/** @type {string} */ autre) => (await troisExports({ e24: [autre], e25: [rev(REV1), rev([...O, '5 janvier 2025'], { deductions: '1.00', paye: '99.00' })], rap: [lab(R1), lab(['900', ...O, 2, '9.00'])] })).j.a_prouver_706.filter((/** @type {any} */ d) => d.fait && /HA-O/.test(d.raison)).map((/** @type {any} */ d) => d.raison).join('|'); // inventé
  assert.equal(await dit(rev([...O, le])), '');
  for (const l of [rev([...O, le], { remis: '3.00' }), rev([...O, le], { retenus: '3.00' }), rev([...O, le], { prop: '901' }), rev([...O, le], { devise: 'USD' }), rev(['HA-O', '10 décembre 2024', '13 décembre 2024', le]), rev(['HA-O', '9 décembre 2024', '12 décembre 2024', le])]) assert.match(await dit(l), /autre paiement du même n°/); // inventé
  // annulée ancienne sans taxe nulle part : rien à dire ; annulée payée une autre année mais au rapport à d'autres dates : dite
  assert.equal((await troisExports({ e25: [rev(REV1), rev([...O, '5 janvier 2025'], { statut: 'Annulée' })] })).j.a_prouver_706.filter((/** @type {any} */ d) => d.fait).length, 0); // inventé
  assert.match((await troisExports({ e26: [rev(['HA-Y', '30 décembre 2025', '2 janvier 2026', '3 janvier 2026'], { statut: 'Annulée' })], rap: [lab(R1), lab(['900', 'HA-Y', '1 août 2024', '3 août 2024', 2, '6.00'])] })).s[0].raison, /HA-Y \(annulée, mais taxée/); // inventé
  // devise locale
  const locale = lab(R1).split(';'); locale[11] = '"USD"'; assert.match((await troisExports({ rap: [locale.join(';')] })).s[0].raison, /HA-1 \(taxe versée par la plateforme absente/); // inventé
});

test('autre profil Airbnb : type hors de la liste, devise différente, ligne illisible, ou facture sans bien = à prouver', () => {
  const config = { ...CONFIG, biens: [{ id: 'b2', nuits: { manque: ['autres plateformes'] } }] }, vers = piece('versements-booking', faitsVersementsBooking(F(versements([V1]))), 'b2');
  const s = (/** @type {(c: any) => void} */ casse, /** @type {any[]} */ plus = []) => { const p = piece('airbnb-autre-profil', exp([lai('H1'), lai('H2')]), 'b2', { jour: '2026-12-16' }); casse(p.faits.find((/** @type {any} */ f) => f[1].reference === 'H1')[1]); return juger({ pieces: [p, vers], factures: { concierge: { jeu: 'jeu:c', lignes: [{ bien: 'b2', montants: { percu: 27800 } }, ...plus] } } }, 'b2', 'autres plateformes', config).s; }; // inventé
  assert.equal(s(() => {}).statut, 'plateforme', s(() => {}).raison);
  for (const f of [(/** @type {any} */ v) => { v.champs.type = 'Autre'; }, (/** @type {any} */ v) => { v.devise = 'USD'; }, (/** @type {any} */ v) => { v.champs.illisible = 'x'; }]) assert.match(s(f).raison, /type, devise ou montant/, String(f));
  assert.match(s(() => {}, [{ bien: null, montants: { percu: 1 } }]).raison, /facture sans bien/); // inventé
});

test('bornes et manques : départ le 1er janvier = séjour de l\'année d\'avant ; bien sans statut TVA dans la configuration = listé', async () => {
  const { j, s } = await troisExports({ e25: [rev(REV1), rev(['HA-B', '30 décembre 2024', '1 janvier 2025', '3 janvier 2025'])], rap: [lab(R1), lab(['900', 'HA-B', '30 décembre 2024', '1 janvier 2025', 2, '6.00'])] }); // inventé
  assert.deepEqual([s[0].reservations, s[0].hors_annee], [1, 1]); // inventé
  assert.ok(!j.tva_manquants.includes('b1'));
  assert.deepEqual((await troisExports({ biens: [{ id: 'b1', nuits: { abritel: true } }, { id: 'zz', nuits: {} }] })).j.tva_manquants, ['zz']);
});

test('Abritel, balayage : toute ligne qui touche l\'année par sa date de paiement ou son séjour est jugée ou dite (oracle écrit à part)', async () => {
  const sejours = /** @type {Record<string, [string, string, number]>} */ ({ ancien: ['10 décembre 2024', '12 décembre 2024', 2], annee: ['1 mars 2025', '3 mars 2025', 2], cheval: ['30 décembre 2025', '2 janvier 2026', 3], suivant: ['1 février 2026', '3 février 2026', 2] });
  const payes = { 2024: '20 décembre 2024', 2025: '15 juin 2025', 2026: '10 janvier 2026', vide: '' }, muets = [], bavards = [];
  let n = 0;
  for (const [quand, [a, d, nuits]] of Object.entries(sejours)) for (const [an, le] of Object.entries(payes)) for (const source of ['e24', 'e25', 'e26']) for (const o of [{}, { remis: '3.00' }, { retenus: '3.00' }, { statut: 'Annulée' }, { statut: 'Nouveau' }, { prop: '999' }, { devise: 'USD' }]) for (const rapport of ['bon', 'absent', 'vous', 'petit']) { // inventé
    const X = ['HA-X', a, d], auRapport = { bon: [lab(['900', ...X, nuits, '6.00'])], absent: [], vous: [lab(['900', ...X, nuits, '0.00'], { vous: '6.00' })], petit: [lab(['900', ...X, nuits, '4.00'])] }[rapport]; // inventé
    const e = { e24: [], e25: [rev(REV1)], e26: [] }; /** @type {any} */ (e)[source] = [.../** @type {any} */ (e)[source], rev([...X, le], o)];
    const { j, s } = await troisExports({ ...e, rap: [lab(R1), .../** @type {string[]} */ (auRapport)] }); n++;
    const dit = !/relevé fiscal annuel/.test(s[0].raison) || j.a_prouver_706.some((/** @type {any} */ x) => x.fait || /HA-X/.test(x.raison)) || j.taxe_sejour.some((/** @type {any} */ x) => x.bien === 'inconnu');
    // rien à dire : hors de l'année par l'argent et par le séjour ; ou ligne propre et taxe du rapport hors du brut ; ou annulée sans taxe nulle part
    const dehors = an !== '2025' && !['annee', 'cheval'].includes(quand), propre = !Object.keys(o).length && rapport === 'bon' && le, annulee = o.statut === 'Annulée' && rapport === 'absent';
    const cas = [quand, an, source, JSON.stringify(o), rapport].join(' ');
    if (!dit && !dehors && !propre && !annulee) muets.push(cas);
    if (dit && (propre || (dehors && rapport === 'absent')) && source === `e${String(an).slice(2)}`) bavards.push(cas);
  }
  assert.equal(n, 4 * 4 * 3 * 7 * 4); // inventé
  assert.deepEqual(muets, [], 'cas écartés sans le dire'); assert.deepEqual(bavards, [], 'cas propres mis en doute');
});

// ---------- 10e relecture ----------
test('Abritel : séjour que le rapport de taxe donne seulement à un autre bien, ou que deux rapports impriment autrement = à prouver et dit au 706', async () => {
  const X = ['HA-X', '1 mars 2025', '3 mars 2025'], biens = [{ id: 'b1', nuits: { abritel: true } }, { id: 'b2', nuits: { abritel: true } }];
  const { j, s } = await troisExports({ e25: [rev(REV1), rev([...X, '2 mars 2025'])], rap: [lab(R1), lab(['901', ...X, 2, '20.00'])], biens }); // inventé
  const b1 = s.find((/** @type {any} */ x) => x.bien === 'b1');
  assert.match(b1.raison, /HA-X \(autre propriété au rapport de taxe\)/); assert.equal(b1.taxe_plateforme, 600); // inventé
  assert.ok(j.a_prouver_706.some((/** @type {any} */ d) => d.bien === 'b1' && d.fait && /HA-X/.test(d.raison)));
  // deux lignes du même rapport : autre commune ET autre propriété
  assert.match((await troisExports({ rap: [lab(R1), lab(['901', ...R1.slice(1)], { lieu: 'Autre' })] })).s[0].raison, /HA-1 \(lignes du rapport en double ou différentes/);
  const deux = (/** @type {string[]} */ l2) => abri([lab(R1), lab(R2)], [J1, J2], [5, 2], [piece('taxe-abritel', faitsTaxeAbritel(F(rapport(l2), 'F2')))]).s;
  assert.equal(deux([lab(R1)]).statut, 'plateforme', deux([lab(R1)]).raison);
  assert.match(deux([lab(R1, { lieu: 'Autre nom' })]).raison, /HA-1 \(lignes du rapport en double ou différentes/);
  assert.match(deux([lab(R1), lab(R1, { lieu: 'Département' })]).raison, /HA-1 \(lignes du rapport en double ou différentes/);
});

test('Abritel : annulée payée dans l\'année, taxe ou contradiction sur un autre paiement du même n° = dite au 706 ; sans taxe nulle part = rien', async () => {
  const dit = async (/** @type {any} */ e) => (await troisExports(e)).j.a_prouver_706.filter((/** @type {any} */ d) => d.fait && /autre paiement du même n°/.test(d.raison)).length;
  const A = { statut: 'Annulée' }, O = ['HA-O', '10 décembre 2024', '12 décembre 2024'], N = ['HA-O', '1 mars 2025', '3 mars 2025'];
  for (const S of [O, N]) { // séjour ancien, séjour de l'année
    const e25 = [rev(REV1), rev([...S, '5 janvier 2025'], A)], avant = (/** @type {any} */ o, s = S) => ({ e24: [rev([...s, '20 décembre 2024'], o)], e25 });
    for (const o of [{ remis: '3.00' }, { retenus: '3.00' }, { prop: '901' }, { devise: 'USD' }]) assert.equal(await dit(avant(o)), 1, JSON.stringify([S, o])); // inventé
    assert.equal(await dit(avant({}, ['HA-O', '1 mai 2024', '3 mai 2024'])), 1); // inventé
    assert.equal(await dit(avant(A)), 0); assert.equal(await dit({ e25 }), 0);
  }
  // annulée de l'année, payée une autre année, contredite par un autre paiement : le séjour est mis en doute ; payée deux fois pareil : non
  const raison = async (/** @type {any} */ e) => (await troisExports(e)).s[0].raison, annul = (/** @type {string[]} */ x, o = {}) => rev(x, { ...A, ...o });
  for (const [x, o] of /** @type {[string[], any][]} */ ([[[...N, '10 janvier 2026'], { prop: '901' }], [['HA-O', '1 avril 2025', '3 avril 2025', '10 janvier 2026'], {}], [[...N, '10 janvier 2026'], { devise: 'USD' }]])) {
    for (const e25 of [[rev(REV1)], [rev(REV1), annul([...N, '5 janvier 2025'])]]) assert.match(await raison({ e24: [annul([...N, '20 décembre 2024'])], e25, e26: [annul(x, o)] }), /HA-O \(annulée, mais un autre paiement/, JSON.stringify([x, o])); // inventé
  }
  assert.doesNotMatch(await raison({ e24: [annul([...N, '20 décembre 2024'])], e25: [rev(REV1), annul([...N, '5 janvier 2025'])] }), /HA-O/);
  // annulée payée une autre année : aucun argent de l'année, donc rien au 706
  assert.equal(await dit({ e24: [annul([...N, '20 décembre 2024'])], e26: [rev([...N, '10 janvier 2026'], { retenus: '3.00' })] }), 0); // inventé
  // annulée de l'année lue seulement dans l'export d'après
  assert.equal(await dit({ e24: [rev([...N, '20 décembre 2024'], { remis: '3.00' })], e26: [rev([...N, '5 janvier 2025'], A)] }), 1); // inventé
});

test('Booking : versement du même n° rangé pour un autre bien, ou réservation d\'un autre établissement dans un relevé voisin = à prouver', () => {
  const v = (/** @type {string[]} */ l) => piece('versements-booking', faitsVersementsBooking(F(versements(l), 'V9')), 'b9'), n = { jeu: 'n', pieces: [sejours([S1, S2]), annuel('booking', '111', 3, 2)] };
  const s = (/** @type {any[]} */ plus, voisines = /** @type {any[]} */ ([])) => juger({ pieces: [piece('versements-booking', faitsVersementsBooking(F(versements([V1, V2])))), ...plus], nuits: n, nuits_voisines: voisines }, 'b1', 'booking', { ...CONFIG, biens: [{ id: 'b1', nuits: { booking: ['111'] } }, { id: 'b2', nuits: { booking: ['222'] } }] }).s;
  assert.equal(s([v([lbk('99', '1 août 2025', '3 août 2025')])]).statut, 'plateforme');
  for (const l of [V1, lbk('11', '1 août 2024', '3 août 2024', { taxe: '0.00', net: '94.00', le: '8 août 2024' })]) assert.match(s([v([l])]).raison, /11 \(versement du même n° rangé pour un autre bien/); // inventé
  assert.match(s([], [{ an: AN + 1, jeu: 'n2', pieces: [{ ...sejours([[...S1, 'OK', '222']]), doc: 'doc:s2' }] }]).raison, /11 \(statuts, dates ou établissements différents/);
});

test('Airbnb : même code imprimé à d\'autres dates, même hors de l\'année et sans taxe = à prouver (profil principal et autre profil)', () => {
  const c1 = { ...CONFIG, biens: [{ id: 'b1', nuits: { airbnb: ['x'] } }] }, s = (/** @type {string[]} */ l) => juger({ airbnb: vraiAi(l) }, 'b1', 'airbnb', c1).s;
  const vieux = deb(lai('H1', { fin: '05/30/2024', le: '05/29/2024', taxe: '' }), '05/28/2024'); // inventé
  assert.equal(s([lai('H1'), lai('H1', { le: '06/02/2025' })]).statut, 'plateforme', 'deux versements du même séjour');
  assert.match(s([lai('H1'), vieux]).raison, /dates différentes dans l'export : H1/);
  assert.equal(s([lai('H1'), vieux.replace(',H1,', ',H7,')]).statut, 'plateforme');
  // l'entrée du robot ne porte que les faits du jeu : l'export entier est lu dans « document »
  const e = vraiAi([lai('H1'), vieux]), jeu = { ...e, faits: Object.fromEntries(e.lignes.map((/** @type {any} */ l) => [l.fait, e.faits[l.fait]])) };
  assert.match(juger({ airbnb: jeu }, 'b1', 'airbnb', c1).s.raison, /dates différentes dans l'export : H1/);
  const c2 = { ...CONFIG, biens: [{ id: 'b2', nuits: { manque: ['autres plateformes'] } }] }, facture = { concierge: { jeu: 'jeu:c', lignes: [{ bien: 'b2', montants: { percu: 18100 } }] } }; // 97 + 84 (inventé)
  const p = (/** @type {string[]} */ l) => juger({ pieces: [piece('airbnb-autre-profil', exp(l), 'b2', { jour: '2026-12-16' }), piece('versements-booking', faitsVersementsBooking(F(versements([V1]))), 'b2')], factures: facture }, 'b2', 'autres plateformes', c2).s;
  assert.equal(p([lai('H1')]).statut, 'plateforme', p([lai('H1')]).raison); assert.match(p([lai('H1'), vieux]).raison, /dates différentes dans l'export : H1/);
});
