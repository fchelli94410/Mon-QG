// Lot A-55d (23/12/2026, action 55) : lignes de taxe de séjour prouvées sur pièces. Données INVENTÉES (dépôt public) : biens « b1 », « b2 »,
// n° et montants fictifs. Cas de docs/lancements/LOT-A-55d.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { faitsTaxeAbritel, faitsVersementsBooking, faitsPaiementsAbritel, VERSION_PAIEMENT_ABRITEL } from '../compta/faits/releves-taxe.js';
import { faitsAirbnb } from '../compta/faits/airbnb.js';
import { jeuTaxeTva, messageTaxeTva } from '../compta/faits/taxe-tva.js';
import { rangerTaxeTva, configTaxeTva, comptes, LECTEUR_TAXE } from '../api/_compta_faits_taxe.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const AN = 2025, MAINTENANT = new Date('2026-12-23T00:00:00Z');
const F = (/** @type {string} */ texte, id = 'F1') => ({ octets: Buffer.from(texte), nom: `${id}.csv`, id, modifie: '2026-12-01T00:00:00Z' });
const q = (/** @type {any[]} */ l, sep = ';') => l.map((x) => `"${x}"`).join(sep);
const piece = (/** @type {string} */ sorte, /** @type {any} */ lu, bien = 'b1', plus = {}) => ({ sorte, bien, doc: lu.doc[0], modifie: '2026-12-01T00:00:00Z', illisible: null, faits: lu.faits, ...plus });

const CONFIG = {
  biens: [{ id: 'b1', nuits: { abritel: true, booking: ['111'] } }],
  taxe: { plateformes: { airbnb: { type: 'export', jeu: 'airbnb', lecteur: 'airbnb', champs: { taxes_reversees: { role: 'plateforme', dansBrut: 'controle' } } }, abritel: { type: 'export', jeu: 'abritel', releve: 'taxe-abritel', paiements: 'paiements-abritel', typesPayes: ['Payé'], champs: {} },
    booking: { type: 'facture', jeux: ['fb'], vente: 'ventes', releve: 'versements-booking', attendu: { type: 'Réservation', statut: 'ok', statut_paiement: 'by_booking' }, delaiBanque: 7, reglesBanque: ['booking'] } },
  autresProfils: [{ bien: 'b2', nom: 'autres plateformes', releve: 'airbnb-autre-profil', regle: 'airbnb', annonce: '^Annonce Deux', total: { jeu: 'concierge', etiquette: 'percu' } }], manque: 'aucune source' },
  tva: { seuil: 3, prestations: [], comptes: '^445', biens: { b1: { statut: 'a-prouver', source: 's', raison: 'r' }, b2: { statut: 'a-prouver', source: 's', raison: 'r' } } },
  versions: {}, lecture: { devise: 'EUR', proprietes: { 900: 'b1', 901: 'b2' }, statutsAbritel: { 'Réservée': 'ok', 'Annulée': 'annulee' }, statutsBooking: { OK: 'ok', CANCELLED: 'annulee' }, codes_postaux: { '00001': 'b1' }, typesAirbnb: { 'Réservation': { frais: true } } }
};
const annuel = (/** @type {string} */ plateforme, /** @type {string} */ reference, /** @type {number} */ nuits, /** @type {number} */ sejours) => ({ sorte: 'annuel', plateforme, doc: `doc:${plateforme}`, illisible: null, faits: [['k', { reference, periode_imprimee: null, champs: { nuits, sejours, plateforme } }]] });
const juger = (/** @type {any} */ entrees, bien = 'b1', pl = 'abritel', config = /** @type {any} */ (CONFIG)) => { const j = jeuTaxeTva(AN, entrees, config, MAINTENANT).jeu[1]; return { s: j.taxe_sejour.find((/** @type {any} */ x) => x.bien === bien && x.plateforme === pl), j }; };
const raisons = (/** @type {any} */ j, bien = 'b1', pl = 'abritel') => j.a_prouver_706.filter((/** @type {any} */ x) => !x.couple && x.bien === bien && x.plateforme === pl).map((/** @type {any} */ x) => x.raison);

// ---------- rapport de paiement d'Abritel ----------
const TETE = ['Numéro de réference', ' Identifiant de paiement', 'Numéro de réservation', 'Arrivée ', 'Départ ', 'Nombre de nuits ', 'Site Source', 'Date de Paiement', 'Date de versement', 'Type de Paiement', "Numéro de l'annonce", 'Nom du vacancier', 'Méthode de paiement', 'Taxe', 'Frais de service', 'Devise', 'Paiement du vacancier', 'Vos Revenus', 'Frais de Commission', 'TVA sur Commission', 'Frais de transaction', 'Taxe de séjour (versée par Abritel® - HomeAway™)', 'Taxe de séjour (versée par vous)', 'Caution remboursable', 'Montant à régler', 'Versement'];
const e = (/** @type {number | string | null} */ x) => (x === null ? '' : typeof x === 'string' ? x : `${x.toFixed(2).replace('.', ',')} €`);
/** ligne du rapport : R 100, C −8, F 4, T −6, M 102 (inventé) */
const pay = (/** @type {any} */ o = {}) => { const v = { op: 'op1', n: 'HA-1', a: '6 Jan 2025', d: '9 Jan 2025', type: 'Payé', prop: '900', taxe: 0, devise: 'EUR', R: 100, C: -8, tva: null, F: 4, T: -6, vous: 0, M: 102, ...o };
  return [v.op, 'lot', v.n, v.a, v.d, '3', 'Site', '1 Jan 2025', '', v.type, `=""${v.prop}""`, 'Nomfictif', 'Carte', e(v.taxe), e(12), v.devise, e(112), e(v.R), e(v.C), e(v.tva), e(v.F), e(v.T), e(v.vous), '', e(v.M), e(v.M)].map((x) => `"${x}"`).join(','); }; // inventé
const LOT = [',"lot"', ...Array(6).fill(''), '2 Aug 2025', 'Paiement par lot', ...Array(5).fill(''), 'EUR', ...Array(9).fill(''), '"90,00 €"'].join(',');
const paiements = (/** @type {string[]} */ l, tete = TETE) => '\uFEFF' + [tete.join(','), ...l, LOT].join('\n') + '\n';
const lireP = (/** @type {string[]} */ l, id = 'P1') => faitsPaiementsAbritel(F(paiements(l), id));

test('lecteur : valeurs imprimées, ligne « Paiement par lot » écartée, « Inconnu » = vide, aucun nom gardé ; colonne, date, n° ou montant illisible = fichier refusé', () => {
  const lu = lireP([pay(), pay({ op: '', type: '', R: 'Inconnu', M: 'Inconnu' })]);
  assert.equal(lu.faits.length, 2);
  const [, v] = lu.faits[0], c = v.champs;
  assert.ok(lu.faits[0][0].startsWith('fait:paiement-abritel:') && lu.faits[0][0].endsWith(VERSION_PAIEMENT_ABRITEL));
  assert.deepEqual([v.reference, v.devise, c.operation, c.type, c.propriete, c.arrivee, c.depart, c.revenus, c.commission, c.tva, c.frais, c.taxe, c.vous, c.autre_taxe, c.regler], ['HA-1', 'EUR', 'op1', 'Payé', '900', '2025-01-06', '2025-01-09', 10000, -800, null, 400, -600, 0, 0, 10200]); // inventé
  assert.deepEqual([lu.faits[1][1].champs.revenus, lu.faits[1][1].champs.regler], [null, null]);
  assert.ok(!JSON.stringify(lu).includes('Nomfictif'));
  assert.throws(() => faitsPaiementsAbritel(F(paiements([pay()], TETE.map((x) => (x === 'Vos Revenus' ? 'Revenus' : x))))), /colonnes absentes/);
  assert.throws(() => lireP([pay({ n: '' })]), /vide/);
  assert.throws(() => lireP([pay({ a: '31 Feb 2025' })]), /arrivée illisible/);
  assert.throws(() => lireP([pay({ a: '6 Foo 2025' })]), /arrivée illisible/);
  assert.throws(() => lireP([pay({ R: 'abc' })]), /illisible/);
  assert.throws(() => lireP([pay().split(',').slice(0, 9).join(',')]), /coupée/);
});

const PE = 'Taxes perçues et versées par Abritel | ', PV = 'Taxes perçues et versées par vous | ';
const COL_AB = ['N° de propriété', 'N° de réservation', "Date d'arrivée", 'Date de départ', 'Nombre de nuits', 'Nom de la juridiction', 'Niveau de juridiction', 'Type de taxe', `${PE}Taxes envoyées à Abritel`, `${PE}Devise`, `${PE}Taxes versées par Abritel`, `${PE}Devise locale`, `${PV}Taxes qui vous sont envoyées`, `${PV}Devise`, `${PV}Taxes versées par vous*`, `${PV}Devise locale`];
const lab = (/** @type {any[]} */ [p, n, a, d, nu, t]) => q([p, n, a, d, nu, 'Ville', 'CITY', 'Taxe', t, 'EUR', t, 'EUR', '0.00', 'EUR', '0.00', 'EUR']);
const rapport = (/** @type {string[]} */ l) => faitsTaxeAbritel(F([q(COL_AB), ...l, '"* note"'].join('\r\n') + '\r\n'));
const R1 = ['900', 'HA-1', '6 janvier 2025', '9 janvier 2025', 3, '6.00'];
const AVANT = piece('taxe-abritel', faitsTaxeAbritel(F([q(COL_AB), lab(['900', 'HA-V', '1 mai 2024', '3 mai 2024', 2, '4.00'])].join('\r\n'), 'F24')));
/** export des paiements : brut 100, déductions 12, payé 88 (inventé) */
const jeuAb = (l = /** @type {any[]} */ ([{}])) => ({ jeu: 'jeu:abritel', lignes: l.map((o, i) => ({ fait: `a${i}`, bien: 'b1', brut: o.brut ?? 10000, frais: o.deductions ?? 1200, reservation: o.n || 'HA-1' })), faits: Object.fromEntries(l.map((o, i) => [`a${i}`, { devise: 'EUR', date: '2025-01-08', champs: { propriete: '900', statut: 'Réservée', arrivee: '6 janvier 2025', depart: '9 janvier 2025', brut: 10000, deductions: 1200, paiement: 8800, lodging_tax_remits: 0, impots_retenus: 0, ...o } }])) }); // inventé
const abri = (/** @type {string[] | null} */ p, jeu = jeuAb(), plus = /** @type {any[]} */ ([]), r = R1) => juger({ pieces: [piece('taxe-abritel', rapport([lab(r)])), AVANT, ...(p ? [piece('paiements-abritel', lireP(p))] : []), ...plus], abritel: jeu, nuits: { jeu: 'n', pieces: [annuel('abritel', '00001', 3, 1)] } }).j;

test('Abritel : taxe plus petite que les déductions, prouvée hors du brut par le rapport de paiement ; séjour payé en deux fois', () => {
  assert.equal(raisons(abri(null)).length, 1, 'sans le rapport : comme aujourd\'hui');
  assert.match(raisons(abri(null))[0], /comprise dans les déductions.*rapport de paiement absent/);
  assert.deepEqual(raisons(abri([pay()])), []);
  const deux = [pay({ R: 60, F: 3, M: 63 }), pay({ op: 'op2', R: 40, C: 0, F: 1, T: 0, M: 39 })]; // inventé
  assert.deepEqual(raisons(abri(deux)), []);
  assert.equal(raisons(abri(deux.slice(0, 1))).length, 1, 'une partie manque');
  // même ligne dans deux rapports : une fois
  assert.deepEqual(raisons(abri([pay()], jeuAb(), [piece('paiements-abritel', lireP([pay(), pay({ op: 'x', n: 'HA-X' })], 'P2'), 'b2')])), []);
});

test('Abritel : toute égalité fausse, signe, type, propriété, dates ou devise inattendus = à prouver', () => {
  const cas = /** @type {any[]} */ ([{ R: 106, M: 102 }, { R: 106, M: 108 }, { R: 99, M: 101 }, { C: -7 }, { F: 5, M: 101 }, { T: -5, M: 101 }, { T: 6, M: 90 }, { C: 8 }, { F: -4, M: 110 }, { vous: 1 }, { vous: null }, { taxe: 1 }, { taxe: null }, { tva: -1 }, { tva: 'Inconnu' }, { type: 'Remboursé' }, { type: '' }, { type: 'Nouveau' },
    { R: 'Inconnu' }, { M: null }, { prop: '901' }, { prop: '999' }, { a: '7 Jan 2025' }, { d: '10 Jan 2025' }, { devise: 'USD' }, { op: '' }, { n: 'HA-2' }]); // inventé
  for (const o of cas) assert.equal(raisons(abri([pay(o)])).length, 1, JSON.stringify(o));
  assert.equal(raisons(abri([pay(), pay()])).length, 1, 'ligne en double dans un fichier');
  assert.equal(raisons(abri([pay(), pay({ type: 'Remboursé', R: -100, C: 0, F: -4, T: 6, M: -102 })])).length, 1, 'remboursée'); // inventé
  assert.equal(raisons(abri([pay()], jeuAb(), [piece('paiements-abritel', lireP([pay({ R: 101, M: 103 })], 'P2'))])).length, 1, 'même opération, valeurs différentes'); // inventé
  assert.equal(raisons(abri([pay()], jeuAb(), [{ sorte: 'paiements-abritel', bien: 'b1', doc: null, illisible: 'colonnes absentes', faits: [] }])).length, 1, 'pièce illisible du bien');
  assert.deepEqual(raisons(abri([pay()], jeuAb(), [{ sorte: 'paiements-abritel', bien: 'b2', doc: null, illisible: 'colonnes absentes', faits: [] }])), [], 'pièce illisible d\'un autre bien');
  // séjour absent de l'export : la règle ligne à ligne et les signes sont les seules gardes
  const vide = { jeu: 'j', lignes: [], faits: {} };
  assert.deepEqual(raisons(abri([pay()], vide)), []);
  for (const o of [{ R: 106 }, { F: -4, M: 110 }, { C: 8 }, { taxe: 1 }, { vous: 1 }, { devise: 'USD' }]) assert.equal(raisons(abri([pay(o)], vide)).length, 1, `sans export ${JSON.stringify(o)}`); // inventé
  assert.match(raisons(abri([pay()], vide, [piece('paiements-abritel', lireP([pay({ C: -9 })], 'P2'))]))[0], /contradictoires/); // inventé
  assert.match(raisons(abri([pay()], jeuAb(), [piece('paiements-abritel', lireP([pay({ n: 'HA-Z', R: 50, M: 52 })], 'P2'))]))[0], /deux réservations/); // inventé
  // une seule égalité fausse à la fois
  assert.equal(raisons(abri([pay()], jeuAb([{ brut: 10100, deductions: 1300 }]))).length, 1, 'brut et déductions décalés'); // inventé
  assert.equal(raisons(abri([pay()], jeuAb([{ deductions: 1300 }]))).length, 1, 'déductions seules'); assert.equal(raisons(abri([pay()], jeuAb([{ brut: 10100 }]))).length, 1, 'brut seul'); // inventé
  // séjour jugé au rapport officiel mais de statut inconnu à l'export : le rapport de paiement ne le sauve pas
  assert.match(raisons(abri([pay()], jeuAb([{ statut: 'Nouveau' }])))[0], /déjà en doute/);
  // export : brut, déductions ou paiement différents ; taxe imprimée à l'export
  for (const o of [{ brut: 10100, paiement: 8900 }, { deductions: 1300, paiement: 8700 }, { paiement: 8801 }, { impots_retenus: 1 }, { lodging_tax_remits: 1 }]) assert.ok(raisons(abri([pay()], jeuAb([o]))).length >= 1, JSON.stringify(o)); // inventé
  // deux paiements à l'export : sommes ; brut du rapport pour un seul
  assert.ok(raisons(abri([pay()], jeuAb([{}, {}]))).length >= 1);
});

test('Abritel : séjour sans paiement lu à l\'export, prouvé par le rapport de paiement ; en doute au rapport officiel = pas sauvé', () => {
  const D = ['900', 'HA-9', '31 décembre 2025', '1 janvier 2026', 1, '6.00'], P9 = pay({ n: 'HA-9', a: '31 Dec 2025', d: '1 Jan 2026' });
  const vide = { jeu: 'j', lignes: [], faits: {} };
  assert.match(raisons(abri(null, vide, [], D))[0], /HA-9 : paiement non lu.*rapport de paiement absent/);
  assert.deepEqual(raisons(abri([P9], vide, [], D)), []);
  assert.equal(raisons(abri([pay({ n: 'HA-9', a: '31 Dec 2025', d: '1 Jan 2026', T: -5, M: 101 })], vide, [], D)).length, 1); // inventé
  // absent du rapport officiel de taxe : le rapport de paiement ne prouve pas la taxe versée
  assert.match(raisons(abri([pay()], jeuAb(), [], D)).join('|'), /HA-1 : taxe non prouvée/);
  // séjour d'une année ancienne payé dans l'année
  const vieux = jeuAb([{ n: 'HA-0', arrivee: '1 mars 2021', depart: '2 mars 2021' }]);
  assert.match(raisons(abri([pay({ n: 'HA-0', a: '1 Mar 2021', d: '2 Mar 2021' }), P9], vieux, [], D)).join('|'), /séjour d'une autre année payé dans l'année/);
});

test('Abritel : export voisin et ligne sans date de paiement : toutes les lignes du numéro comptent', () => {
  const doc = (/** @type {string} */ id, /** @type {any[]} */ l) => ({ doc: id, id, modifie: `2026-0${id.length}-01`, faits: l.map((o, i) => [`${id}${i}`, { reference: 'HA-1', devise: 'EUR', date: '2025-01-08', champs: { propriete: '900', statut: 'Réservée', arrivee: '6 janvier 2025', depart: '9 janvier 2025', brut: 10000, deductions: 1200, paiement: 8800, ...o.c }, ...o }]) }); // inventé
  const vide = { jeu: 'j', lignes: [], faits: {} };
  const s = (/** @type {any[]} */ l) => raisons(abri([pay()], /** @type {any} */ ({ ...vide, documents: [doc('x', l)], annees_voisines: [2024, 2026] })));
  assert.deepEqual(s([{ date: null }]), [], 'pas encore payée, brut égal');
  assert.equal(s([{ date: null, c: { brut: 10500, paiement: 9300 } }]).length, 1, 'brut différent'); // inventé
  assert.deepEqual(s([{ date: '2026-01-02' }]), [], 'payée l\'année d\'après');
  assert.deepEqual(s([{ date: '2024-12-30', c: { brut: 6000, deductions: 700, paiement: 5300 } }, { date: '2026-01-02', c: { brut: 4000, deductions: 500, paiement: 3500 } }]), [], 'deux années'); // inventé
  assert.equal(s([{ date: '2024-12-30', c: { brut: 6000, deductions: 700, paiement: 5300 } }]).length, 1, 'une partie manque'); // inventé
});

// ---------- Booking d'un bien dont le loyer est le total perçu de la conciergerie ----------
const COL_BK = ['Type', 'Numéro de réservation', 'Arrivée', 'Checkout', 'Statut de la réservation', 'Devise', 'Taxe de séjour', 'Statut du paiement', 'Montant', 'Commission', 'Frais de service de paiement', 'Net', 'Date du paiement', 'Identifiant du paiement'];
const lbk = (/** @type {string} */ n, /** @type {string} */ a, /** @type {string} */ d, o = /** @type {any} */ ({})) => q(['Réservation', n, a, d, 'ok', 'EUR', o.taxe || '-10.00', 'by_booking', '110.00', '-15.00', '-1.00', o.net || '84.00', '8 août 2025', `V${n}`], ',');
const vers = (/** @type {string[]} */ l, bien = 'b2') => piece('versements-booking', faitsVersementsBooking(F([q(COL_BK, ','), ...l].join('\n') + '\n')), bien);
const V1 = lbk('11', '1 août 2025', '3 août 2025'), V2 = lbk('12', '5 août 2025', '6 août 2025');
const sejours = (/** @type {any[][]} */ l, plus = {}) => ({ sorte: 'sejours', plateforme: 'booking', doc: 'doc:s', modifie: '2026-12-01', illisible: null, faits: l.map(([ref, arrivee, depart, nuits, statut = 'OK', etablissement = '222'], i) => [`s${i}`, { reference: ref, champs: { arrivee, depart, nuits, statut, etablissement } }]), ...plus });
const S1 = ['11', '2025-08-01', '2025-08-03', 2], S2 = ['12', '2025-08-05', '2025-08-06', 1];
const TETE_AI = 'Date,Arrivée au plus tard le,Type,Code de confirmation,Statut de la réservation,Date de réservation,Date de début,Date de fin,Nuits,Voyageur,Numéro à contacter,Adultes,Enfants,Bébés,Logement,Détails,Code de référence,Devise,Montant,Versé,Frais de service,Frais de Versement Express,Frais de ménage,Frais pour animal,Revenus bruts,Taxes reversées par Airbnb,Année de revenus';
const airbnb = () => piece('airbnb-autre-profil', faitsAirbnb(F(`${TETE_AI}\r\n06/01/2025,,Réservation,H1,Ancien voyageur,05/01/2025,05/28/2025,05/30/2025,2,Prénomfictif,,2,0,0,Annonce Deux,,,EUR,97.00,,3.00,,,,100.00,4.40,2025\r\n`, 'AI')), 'b2', { jour: '2026-12-16' }); // inventé
const banque = (/** @type {number} */ n, x = {}) => ({ id: `L${n}`, date: `2025-08-1${n}`, montant: 8400, pcg: null, type: 'intermediaire', statut: 'classee', journal_ok: true, bien: 'b2', regle: 'booking', ...x }); // inventé
const B2 = { ...CONFIG, biens: [{ id: 'b2', nuits: { booking: ['222'], manque: ['autres plateformes'] } }] };
const conc = (/** @type {any} */ o = {}) => { const v = { percu: 26500, revenu: 'percu', aProuver: [], fb: { lignes: [], a_prouver: [{ doc: null, periode: null, raison: 'complétude non prouvée' }] }, vers: [V1, V2], banque: [banque(1), banque(2)], ai: airbnb(), ...o }; // 97,00 + 84,00 + 84,00 (inventé)
  return raisons(juger({ pieces: [vers(v.vers), ...(v.ai ? [v.ai] : [])], nuits: { jeu: 'n', pieces: [sejours([S1, S2]), annuel('booking', '222', 3, 2)] }, classement: { jeu: 'c', lignes: v.banque }, factures: { concierge: { jeu: 'jc', revenu: v.revenu, a_prouver: v.aProuver, lignes: [{ bien: 'b2', montants: { percu: v.percu } }] }, ...(v.fb ? { fb: { jeu: 'jfb', revenu: 'ventes', ...v.fb } } : {}) } }, 'b2', 'booking', v.config || B2).j, 'b2', 'booking'); };

test('Booking, loyer = total perçu de la conciergerie : versements prouvés ; sinon à prouver', () => {
  assert.deepEqual(conc(), []);
  const refus = /** @type {[any, number][]} */ ([
    [{ percu: 26600 }, 2], [{ ai: null }, 2], [{ revenu: 'ttc' }, 2], [{ revenu: null }, 2], [{ aProuver: [{ doc: 'x', periode: '2025' }] }, 2], // inventé
    [{ fb: null }, 2], [{ fb: { lignes: [{ doc: 'd', bien: 'b2', periode: '2025-08', montants: { ventes: 1 } }] } }, 2], [{ fb: { lignes: [{ doc: 'd', bien: null, periode: '2025-02' }] } }, 2], [{ fb: { lignes: [], a_prouver: [{ doc: 'x', periode: '2025-02' }] } }, 2],
    [{ banque: [banque(1)] }, 1], [{ banque: [banque(1), banque(2, { pcg: '706100' })] }, 2], [{ banque: [banque(1), banque(2), banque(3, { pcg: '706100', montant: 5000, regle: 'autre' })] }, 2], [{ fb: { lignes: [{ doc: 'd', bien: 'b2', periode: '2025-08', montants: { ventes: 20000 } }] } }, 2], [{ banque: [banque(1), banque(2, { regle: 'loyer' })] }, 1], [{ banque: [] }, 2]
  ]);
  for (const [o, n] of refus) assert.equal(conc(o).length, n, JSON.stringify(o));
  // une ligne sans taxe retenue : le versement reste à prouver, même si le total tombe juste
  assert.equal(conc({ vers: [V1, lbk('12', '5 août 2025', '6 août 2025', { taxe: '0.00', net: '94.00' })], percu: 27500, banque: [banque(1), banque(2, { montant: 9400 })] }).length, 1); // inventé
  // aucune facture de la plateforme configurée : un virement au 706 double quand même le total perçu
  const sans = { ...B2, taxe: { ...B2.taxe, plateformes: { ...B2.taxe.plateformes, booking: { ...B2.taxe.plateformes.booking, jeux: [] } } } };
  assert.deepEqual(conc({ config: sans }), []); assert.equal(conc({ config: sans, banque: [banque(1), banque(2, { pcg: '706100' })] }).length, 2);
  // facture d'un autre bien : sans effet
  assert.deepEqual(conc({ fb: { lignes: [{ doc: 'd', bien: 'b1', periode: '2025-08', montants: { ventes: 1 } }] } }), []);
});

// ---------- « sans objet » ----------
const DECL = { bien: 'b1', plateforme: 'booking', annee: 2025, piece: 'dossier/rapport.pdf', source: 'rapport annuel lu', du: '2025-01-01', au: '2025-12-31', annonces: [{ re: 'Une$', preuve: 'aucune vente Booking' }, { re: 'Deux$', preuve: 'absente avant 2026' }] };
const so = (/** @type {any} */ o = {}) => {
  const v = { decl: [DECL], resas: [sejours([['13', '2025-08-01', '2025-08-03', 2, 'CANCELLED', '111']])], pieces: [], banque: [], fb: { lignes: [] }, fiscal: [annuel('booking', '999', 3, 2)], annonces: ['Loft Une', 'Loft Deux'], ...o };
  const config = { ...CONFIG, biens: [{ id: 'b1', nuits: { booking: ['111'], conciergerie: v.annonces } }], taxe: { ...CONFIG.taxe, sansObjet: v.decl } };
  return juger({ pieces: v.pieces, nuits: { jeu: 'n', pieces: [...v.resas, ...v.fiscal] }, classement: v.banque && { jeu: 'c', lignes: v.banque }, factures: v.fb ? { fb: { jeu: 'j', revenu: 'ventes', ...v.fb } } : {} }, 'b1', 'booking', config);
};

test('plateforme sans aucun séjour de l\'année : « sans objet » avec sa déclaration, aucune ligne 706, compté à part', () => {
  const { s, j } = so();
  assert.equal(s.statut, 'sans-objet', s.raison); assert.equal(s.annulees, 1); assert.match(s.raison, /dossier\/rapport\.pdf/);
  assert.match(s.raison, /réservations de 2024 et 2026 non rangées/);
  assert.ok(!j.a_prouver_706.some((/** @type {any} */ x) => x.plateforme === 'booking'));
  const c = comptes(j); assert.deepEqual([c.sansObjet, c.plateforme, c.aProuver], [1, 0, 1]); // la conciergerie reste à prouver
  assert.match(messageTaxeTva(c, (x) => x).texte, /1 sans objet/);
  assert.equal(so({ annonces: undefined }).s.statut, 'sans-objet', 'bien sans conciergerie');
});

test('« sans objet » : déclaration incomplète ou contredite par un fait lu = à prouver', () => {
  const d = (/** @type {any} */ x) => ({ decl: [{ ...DECL, ...x }] });
  const cas = /** @type {any[]} */ ([{ decl: undefined }, d({ annee: 2024 }), d({ bien: 'b2' }), d({ plateforme: 'abritel' }), d({ piece: ' ' }), d({ source: undefined }), d({ du: '2025-02-01' }), d({ au: '2025-11-30' }), d({ du: undefined }), d({ annonces: DECL.annonces.slice(0, 1) }), d({ annonces: undefined }), d({ annonces: [{ re: 'Une$', preuve: 'x' }, { re: 'Deux$', preuve: '' }] }),
    { annonces: ['Loft Une', 'Loft Deux', 'Loft Trois'] },
    { resas: [] }, { resas: [sejours([], { illisible: 'x' })] }, { resas: [sejours([['13', '2025-08-01', '2025-08-03', 2, 'CANCELLED', '111']], { modifie: '2025-11-01' })] }, { resas: [sejours([['13', '2025-08-01', '2025-08-03', 2, 'CANCELLED', '111']], { modifie: null })] },
    { resas: [sejours([['13', '2025-08-01', '2025-08-03', 2, 'OK', '111']])] }, { resas: [sejours([['13', '2025-08-01', '2025-08-03', 2, 'NOUVEAU', '111']])] }, { resas: [sejours([['13', '2025-08-01', '2025-08-03', 2, 'CANCELLED', '333']])] },
    { pieces: [vers([V1], 'b1')] }, { pieces: [{ sorte: 'versements-booking', bien: 'b1', doc: null, illisible: 'x', faits: [] }] },
    { fb: null }, { fb: { lignes: [{ doc: 'd', bien: 'b1', periode: '2025-03' }] } }, { fb: { lignes: [{ doc: 'd', bien: null }] } }, { fb: { lignes: [], a_prouver: [{ doc: 'x' }] } },
    { banque: null }, { banque: [banque(1, { bien: 'b1' })] }, { banque: [banque(1, { bien: null })] },
    { fiscal: [] }, { fiscal: [annuel('booking', '111', 2, 1)] }, { fiscal: [{ ...annuel('booking', '999', 1, 1), illisible: 'x' }] }]);
  for (const o of cas) { const { s, j } = so(o); assert.equal(s.statut, 'a-prouver', JSON.stringify(o)); assert.ok(j.a_prouver_706.some((/** @type {any} */ x) => x.plateforme === 'booking'), JSON.stringify(o)); }
  assert.equal(so({ fiscal: [annuel('booking', '111', 0, 0)] }).s.statut, 'sans-objet', 'ligne fiscale à zéro');
  assert.equal(so({ banque: [banque(1, { bien: 'b2' })] }).s.statut, 'sans-objet', 'virement d\'un autre bien');
});

test('rangerTaxeTva : rapport de paiement lu une fois ; 2e passage = rien relu ; vraie config : sorte connue, motif des deux années, déclaration complète', async () => {
  const faits = creerFaits(stockageMemoire()); let telecharges = 0;
  const config = /** @type {any} */ ({ ...CONFIG, biens: [{ id: 'b1', nuits: { abritel: true } }], pieces: { sources: [{ id: 'p', sorte: 'paiements-abritel', plateforme: 'abritel', bien: 'b1', dossier: 'D{aa}', motif: 'csv' }] } });
  const d = { faits, config, at: 'j', maintenant: MAINTENANT, lister: async () => [{ id: 'X', nom: 'p.csv', modifie: '2026-12-01' }], telecharger: async () => { telecharges++; return Buffer.from(paiements([pay()])); } };
  assert.equal((await rangerTaxeTva(AN, d)).deja, false); assert.equal((await rangerTaxeTva(AN, d)).deja, true); assert.equal(telecharges, 1);
  const c = configTaxeTva(), src = /** @type {any} */ (c.pieces).sources.filter((/** @type {any} */ x) => x.sorte === c.taxe.plateformes.abritel.paiements);
  assert.ok(LECTEUR_TAXE.sortes.includes('paiements-abritel'));
  assert.deepEqual(src.map((/** @type {any} */ x) => x.bien).sort(), c.biens.filter((/** @type {any} */ b) => b.nuits && b.nuits.abritel).map((/** @type {any} */ b) => b.id).sort());
  for (const x of src) assert.match(x.motif, /\{an\}\|\{an-1\}/);
  for (const x of c.taxe.sansObjet) { const b = c.biens.find((/** @type {any} */ y) => y.id === x.bien); assert.ok(b && x.piece && x.source && x.du === `${x.annee}-01-01` && x.au === `${x.annee}-12-31`); for (const a of b.nuits.conciergerie || []) assert.equal(x.annonces.filter((/** @type {any} */ y) => new RegExp(y.re).test(a) && y.preuve).length, 1, a); }
});
