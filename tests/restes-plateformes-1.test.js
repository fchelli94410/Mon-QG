// Lot restes-plateformes-1 (28/12/2026, étape 77) : somme due de Booking, écart expliqué, séjour à cheval, conciergeries refaites.
// Un essai au moins par cas et par panne de docs/lancements/LOT-restes-plateformes-1.json. Séjours, biens, dates et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ETABLISSEMENTS, aucunSejourACheval } from '../compta/preuves/booking-cloture.js';
import { attenduDe } from '../compta/preuves/forme-journaux.js';
import { REGLAGES, jugerJournal } from '../compta/preuves/journal-validable.js';
import { JEUX_PLATEFORMES, NON_CALCULEES, ecrituresPlateformes, restesIntermediaires } from '../compta/preuves/journal-plateformes.js';
import { PART_PAYEE_AVANT } from '../compta/preuves/partage-nuits.js';
import { avecSommesDues, nuitsAvant, soldesDifferents } from '../compta/preuves/somme-due-plateformes.js';
import { versionsMemesMontants } from '../compta/faits/factures.js';
import { VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { VERSION_NUITS } from '../compta/faits/nuits.js';
import { VERSION_TAXE_TVA } from '../compta/faits/taxe-tva.js';
import { copie, juste, sansLimite } from './monde-journaux-justes.js';

const req = createRequire(import.meta.url), COMPTES = req('../config/journal-entites.json').lmnp.intermediaires, ATTENDU = req('../config/taxe-tva.json').taxeSejour.plateformes.booking.attendu;
const AN = 2031, BK = 'booking-saint-maurice';

// ---------- Booking : monde lu ----------
let n = 0;
/** séjour imprimé sur un récapitulatif : brut hors taxe, commission, versement */
const S = (depart, date, brut = 10000, x = {}) => { n += 1; const v = { taxe: -300, commission: -1500, frais: 0, versement: `v${n}`, arrivee: `${depart.slice(0, 7)}-01`, depart, ...x }; return [`k${n}`, { reference: x.reference || `9${n}`, devise: 'EUR', date, montant: brut - v.taxe, champs: { ...ATTENDU, ...v, net: x.net ?? brut + v.commission + v.frais } }]; }; // inventé
const REC = (bien, faits, x = {}) => ({ sorte: 'versements-booking', bien, doc: `d${bien}${++n}`, illisible: null, faits, ...x });
const FACT = (bien, periode, ventes, commission) => ({ bien, periode, montants: { ventes, commission } });
const CR = (date, montant, bien = 'b1', x = {}) => ({ regle: 'booking', libelle: 'VIR BOOKING.COM', date, montant, bien, rang: ++n, ...x });
const COMPLETUDE = { doc: null, periode: null, raison: 'complétude non prouvée' };
/** mars : 100 € bruts, 15 € de commission, 85 € versés ; tout est reçu */
function E(o = {}) {
  const s = o.sejours || [S('2031-03-10', '2031-03-12')], banque = o.banque || [CR('2031-03-14', 8500)]; // inventé
  return { an: AN, journal: { raisons: [] }, jeux: { [BK]: { cle: 'jK', valeur: { version_code: versionsMemesMontants('booking')[0], lignes: o.factures || [FACT('b1', '2031-03', 10000, 1500)], a_prouver: [COMPLETUDE], ...o.jeu } }, airbnb: null, abritel: null }, // inventé
    taxeTva: { cle: 't', valeur: { version_code: VERSION_TAXE_TVA, cles_jeux: { [BK]: 'jK' }, ...o.taxe } }, versementsBooking: o.pieces || [REC('b1', s)], familles: o.familles || [],
    airbnbPrincipal: null, airbnbAutres: [], paypal: null, classement: banque.map((l) => ({ id: `X|r|${l.rang}#0`, date: l.date, montant: l.montant, regle: l.regle, bien: l.bien, statut: 'classee', journal_ok: true })), banque: banque.map((l) => ({ compte: 'X', releve: 'r', rang: l.rang, date: l.date, montant: l.montant, libelle: l.libelle })), ...o.x };
}
const R = (o = {}, solde = 0, f = BK) => avecSommesDues(restesIntermediaires(COMPTES, { [COMPTES[f]]: { solde } }, []), E(o)).find((r) => r.famille === f);
const inconnue = (r, re) => { assert.deepEqual([r.du, r.ecart, r.du_statut, r.du_codes, r.ecart_causes], [null, null, 'inconnue', [], null]); assert.match(r.du_raisons.join(' | '), re); };
const NUITS = (net, x = {}) => [{ famille: 'booking-arles', nuits_avant: [{ net }], raisons: [], ...x }];

test('Booking : factures égales à leurs séjours, versements reçus : somme due 0, à prouver pour la seule complétude, aucun écart', () => {
  const r = R(); assert.deepEqual([r.du, r.ecart, r.du_statut, r.du_codes, r.ecart_causes], [0, 0, 'a-prouver', ['completude'], []]); assert.match(r.du_raisons.join(), /liste des mois attendus/);
  assert.equal(R({ jeu: { a_prouver: [] } }).du_statut, 'lue');
});

test('Booking : écart refait au centime par les nuits d\'avant et l\'arrondi de la commission ; un centime de plus : non expliqué', () => {
  const o = { factures: [FACT('b1', '2031-03', 10000, 1499)], familles: NUITS(700) }; // inventé
  const r = R(o, -699); // inventé
  assert.deepEqual([r.du, r.ecart, r.ecart_causes], [0, -699, [{ cause: 'nuits-avant', montant: -700, nombre: 1 }, { cause: 'commission-facture', montant: 1, nombre: 1 }]]); // inventé
  assert.equal(soldesDifferents([r]), 0); const autre = R(o, -698); assert.equal(autre.ecart_causes, null); assert.equal(soldesDifferents([autre]), 1); // inventé
  // les nuits d'avant d'une autre plateforme ne comptent pas
  assert.equal(R({ familles: NUITS(700, { famille: 'airbnb' }) }, -700).ecart_causes, null); // inventé
});

test('Booking : commission d\'une facture à plus d\'un centime par séjour : pas une cause, écart non expliqué', () => {
  for (const [c, ecart] of [[1498, 2], [1200, 300]]) { const r = R({ factures: [FACT('b1', '2031-03', 10000, c)] }, ecart); assert.equal(r.ecart, ecart); assert.equal(r.ecart_causes, null); } // inventé
  const deux = { sejours: [S('2031-03-10', '2031-03-12'), S('2031-03-20', '2031-03-22', 20000)], banque: [CR('2031-03-14', 8500), CR('2031-03-24', 18500)], factures: [FACT('b1', '2031-03', 30000, 2998)] }; // inventé
  assert.deepEqual(R(deux, 2).ecart_causes, [{ cause: 'commission-facture', montant: 2, nombre: 2 }], 'un centime par séjour'); // inventé
});

test('Booking : séjour parti fin décembre et versé en janvier : compté pour son net, versement en attente dit', () => {
  const o = { sejours: [S('2031-03-10', '2031-03-12'), S('2031-12-30', '2032-01-03', 20000)], factures: [FACT('b1', '2031-03', 10000, 1500), FACT('b1', '2031-12', 20000, 1500)] }; // inventé
  const r = R(o, 18500); assert.deepEqual([r.du, r.ecart, r.du_attente], [18500, 0, [{ date: '2032-01-03', montant: 18500 }]]); assert.ok(r.du_codes.includes('versement-en-attente')); // inventé
});

test('Booking : ventes d\'une facture différentes de ses séjours, même d\'un centime : inconnue', () => {
  inconnue(R({ factures: [FACT('b1', '2031-03', 10001, 1500)] }), /ventes d'une facture différentes/); inconnue(R({ factures: [FACT('b1', '2031-04', 10000, 1500)] }), /ventes d'une facture différentes/); // inventé
});

test('Booking : versement introuvable en banque, délai fini : inconnue', () => inconnue(R({ banque: [] }), /délai de banque fini avant la clôture \(1\)/));

test('Booking : séjour fini avant l\'exercice et versé en janvier de l\'exercice : inconnue', () => inconnue(R({ sejours: [S('2031-03-10', '2031-03-12'), S('2030-12-29', '2031-01-04')] }), /séjour fini avant, ou parti après/));

test('Booking : même versement sous deux biens, dépôt de garantie, même réservation : inconnue', () => {
  const a = S('2031-03-10', '2031-03-12'), b = S('2031-03-11', '2031-03-12', 10000, { versement: a[1].champs.versement }), fs = [FACT('b1', '2031-03', 10000, 1500), FACT('b2', '2031-03', 10000, 1500)]; // inventé
  inconnue(R({ pieces: [REC('b1', [a]), REC('b2', [b])], factures: fs }), /même versement sous deux biens/);
  inconnue(R({ pieces: [REC('b1', [a]), REC('b2', [S('2031-03-11', '2031-03-12', 10000, { reference: a[1].reference })])], factures: fs }), /même réservation sous deux biens/); // inventé
  inconnue(R({ pieces: [REC('b1', [a], { hors: [{ type: 'Dépôt de garantie', versement: a[1].champs.versement, date: '2031-03-12', net: 500 }] })] }), /dépôt de garantie/); // inventé
});

test('panne donnée absente : jeu taxe-tva absent, d\'une autre version ou d\'autres factures, récapitulatifs non lus, facture à prouver : inconnue', () => {
  inconnue(R({ x: { taxeTva: null } }), /jeu « taxe-tva » à refaire/); inconnue(R({ taxe: { version_code: 'zorglub' } }), /à refaire/); inconnue(R({ taxe: { cles_jeux: { [BK]: 'autre' } } }), /à refaire/);
  inconnue(R({ x: { versementsBooking: null } }), /non lus/); inconnue(R({ pieces: [] }), /absent, illisible ou vide/); inconnue(R({ jeu: { version_code: 'zorglub' } }), /autre version du lecteur/);
  inconnue(R({ jeu: { a_prouver: [COMPLETUDE, { doc: 'd', periode: null, raison: 'x' }] } }), /facture à prouver/); inconnue(R({ x: { jeux: {} } }), /aucun document lu/);
});

test('panne réponse illisible : récapitulatif illisible, dates, montants, forme inattendue : inconnue, jamais une exception', () => {
  inconnue(R({ pieces: [REC('b1', [], { illisible: 'x' })] }), /absent, illisible ou vide/); inconnue(R({ sejours: [S('2031-03-10', '2031-03-12', 10000, { arrivee: 'zorglub' })] }), /illisibles|inattendus/); // inventé
  inconnue(R({ factures: [FACT('b1', '2031-03', '10000', 1500)] }), /illisible/); inconnue(R({ pieces: [{ sorte: 'versements-booking', bien: 'b1', faits: [null] }] }), /calcul impossible/); // inventé
});

test('Airbnb : crédits d\'un centime sans versement imprimé : cause de l\'écart ; crédit des premiers jours de janvier : non expliqué', () => {
  const p = [['a', { date: '2031-05-16', devise: 'EUR', champs: { type: 'Payout', verse: 8500 } }], ['b', { date: '2031-05-16', devise: 'EUR', reference: 'H1', champs: { type: 'Réservation', statut: 'Ancien voyageur', debut: '2031-05-10', fin: '2031-05-16', revenus_bruts: 8600, frais_service: 100, montant_ligne: 8500 } }]].map(([, v], i) => [`fait:airbnb:${'a'.repeat(64)}:o${i + 1}:v`, v]); // inventé
  const air = { regle: 'airbnb', libelle: 'VIR AIRBNB' }, o = (d) => ({ banque: [CR('2031-05-18', 8500, null, air), CR(d, 1, null, air)], x: { airbnbPrincipal: p, jeux: { airbnb: { cle: 'jA', valeur: { version_code: VERSION_AIRBNB, lignes: [], a_prouver: [] } } } } }); // inventé
  const r = R(o('2031-08-02'), -1, 'airbnb'); assert.deepEqual([r.du, r.du_codes, r.ecart_causes], [0, ['credits-sans-versement'], [{ cause: 'credits-sans-versement', montant: -1, nombre: 1 }]]);
  const j = R(o('2031-01-02'), -1, 'airbnb'); assert.equal(j.ecart, -1); assert.equal(j.ecart_causes, null);
});

test('écart nul par compensation : crédit sans versement, commission contradictoire ou nuits d\'avant qui devraient rester au compte : non expliqué, compté', () => {
  for (const [r, nom] of [[R({ factures: [FACT('b1', '2031-03', 10000, 1200)] }, 0), 'commission'], [R({ familles: NUITS(700) }, 0), 'nuits d\'avant'], [R({ banque: [CR('2031-03-14', 8500), CR('2031-08-02', 50000)] }, 0), 'crédit sans versement']]) { assert.deepEqual([r.ecart, r.ecart_causes], [0, null], nom); assert.equal(soldesDifferents([r]), 1, nom); } // inventé
  // deux causes connues qui s'annulent : rangées, écart nul refait
  const r = R({ factures: [FACT('b1', '2031-03', 10000, 1499)], familles: NUITS(1) }, 0); assert.deepEqual(r.ecart_causes, [{ cause: 'nuits-avant', montant: -1, nombre: 1 }, { cause: 'commission-facture', montant: 1, nombre: 1 }]); assert.equal(soldesDifferents([r]), 0); // inventé
});

test('nuits d\'avant : séjour partagé dont le versement est daté d\'avant l\'exercice : pas calculée ; net illisible aussi', () => {
  assert.deepEqual(nuitsAvant(BK, NUITS(700)), { montant: -700, nombre: 1 }); assert.equal(nuitsAvant(BK, NUITS(700, { raisons: [PART_PAYEE_AVANT] })), null); assert.equal(nuitsAvant(BK, NUITS('700')), null); // inventé
  assert.equal(R({ familles: NUITS(700, { raisons: [PART_PAYEE_AVANT] }) }, -700).ecart_causes, null); // inventé
});

// ---------- séjour à cheval ----------
const [E1, E2] = ['11', '22'], JEU = (l = [], v = VERSION_NUITS) => ({ version_code: v, biens: [{ bien: 'b1', mois: [{ reservations: l }] }] });
const RESA = (etablissement, arrivee, depart, x = {}) => [`m${++n}`, { reference: `7${n}`, champs: { etablissement, statut: 'ok', arrivee, depart, nuits: Math.round((Date.parse(depart) - Date.parse(arrivee)) / 864e5), facture: 'F1', ...x } }];
const MOIS = (mois, faits, x = {}) => ({ mois, doc: `r${mois}`, illisible: null, faits, ...x });
const JANV = () => [RESA(E1, '2032-01-05', '2032-01-08'), RESA(E2, '2032-01-10', '2032-01-12')], COURT = [{ plateforme: 'booking', arrivee: '2031-06-01', depart: '2031-06-04' }];
const cheval = (o = {}) => aucunSejourACheval({ an: AN, nuits: JEU(COURT), suivant: JEU(), releves: [MOIS('2032-01', JANV())], ...o }, [E1, E2]);

test('aucun séjour à cheval : prouvé par le relevé de janvier facturé des deux établissements ; la phrase n\'est plus rangée', () => {
  assert.equal(cheval(), true); assert.ok(ETABLISSEMENTS.length >= 1);
  const e = { an: AN, comptes: {}, biensConnus: [], jeux: {}, nuits: null, faits: new Map(), liasseFraiche: true, sejoursARecevoir: null, od: [], piecesDebits: [], classement: [], banque: [] };
  assert.deepEqual(ecrituresPlateformes({ ...e, sansBookingACheval: true }).non_calculees, []);
  for (const x of [undefined, false, 'oui']) assert.deepEqual(ecrituresPlateformes({ ...e, sansBookingACheval: x }).non_calculees, NON_CALCULEES);
});

test('PIÈGE : séjour arrivé en décembre et parti le 1er janvier : la phrase reste ; annulé : il ne compte pas', () => {
  assert.equal(cheval({ releves: [MOIS('2032-01', [...JANV(), RESA(E1, '2031-12-30', '2032-01-01')])] }), false);
  assert.equal(cheval({ releves: [MOIS('2032-01', [...JANV(), RESA(E1, '2031-12-30', '2032-01-01', { statut: 'CANCELLED' })])] }), true);
});

test('PIÈGE : relevé de janvier sans un établissement, pas facturé, en deux versions, illisible ou sans mois : la phrase reste', () => {
  const j = JANV(); for (const releves of [[MOIS('2032-01', j.slice(0, 1))], [MOIS('2032-01', [j[0], RESA(E2, '2032-01-10', '2032-01-12', { facture: null })])], [MOIS('2032-01', j), MOIS('2032-01', j.slice(0, 1), { doc: 'z' })], [MOIS('2032-01', [], { illisible: 'x' })], [MOIS('2032-01', j), MOIS(null, [])], [], null, [MOIS('2032-02', [RESA(E1, '2032-02-05', '2032-02-08'), RESA(E2, '2032-02-05', '2032-02-08')])]]) assert.equal(cheval({ releves }), false);
});

test('PIÈGE : plus long séjour lu de 45 nuits : février requis, avec chaque établissement', () => {
  const long = JEU([{ plateforme: 'booking', arrivee: '2031-05-01', depart: '2031-06-15' }]), f = [RESA(E1, '2032-02-05', '2032-02-08'), RESA(E2, '2032-02-05', '2032-02-08')], jan = MOIS('2032-01', JANV());
  assert.equal(cheval({ nuits: long }), false); assert.equal(cheval({ nuits: long, releves: [jan, MOIS('2032-02', f)] }), true); assert.equal(cheval({ nuits: long, releves: [jan, MOIS('2032-02', f.slice(0, 1))] }), false);
  assert.equal(cheval({ nuits: long, releves: [MOIS('2032-01', JANV().slice(0, 1)), MOIS('2032-02', f)] }), false, 'un établissement présent en février seulement');
});

test('panne donnée absente : jeu des nuits absent ou d\'une autre version : la phrase reste', () => {
  for (const x of [{ suivant: null }, { nuits: null }, { suivant: JEU([], 'zorglub') }, { nuits: JEU([], 'zorglub') }, { suivant: {} }]) assert.equal(cheval(x), false);
  assert.equal(aucunSejourACheval({ an: AN, nuits: JEU(COURT), suivant: JEU(), releves: [MOIS('2032-01', JANV())] }, []), false, 'aucun établissement réglé');
});

// ---------- juge du journal ----------
const CALCUL = 'c'.repeat(64), FIN = `${AN}-12-31`, CL = 'cleerz-courbevoie', KC = COMPTES[CL];
const RG = copie(REGLAGES); RG.journaux.lmnp.intermediaires = Object.fromEntries(Object.entries(RG.journaux.lmnp.intermediaires).filter(([f]) => JEUX_PLATEFORMES.includes(f) || f === CL));
const RUBRIQUES = ['dotations', 'interets-courus', 'sejours-a-recevoir', 'charges-d-avance', 'dettes-fournisseurs', 'sorties', 'produits-constates-avance', 'versements-en-transit', 'part-privee'];
const vide = () => ({ debit: 0, credit: 0, solde: 0, statut: 'prouve', a_prouver: 0 });
/** conciergerie au mois : un paiement sans facture de l'exercice, toutes les factures payées */
const AUMOIS = (x = {}) => ({ famille: CL, conciergerie: true, etat: 'complete', biens: ['x'], attendu: 700, paiements_sans_facture: [{ date: `${AN}-01-20`, montant: 700 }], factures_sans_paiement: [], raisons: [], causes: [], ...x }); // inventé
const ANNUELLE = (x = {}) => ({ famille: CL, conciergerie: true, etat: 'complete', biens: ['x'], annuelle: true, attendu: null, lignes: 1, ecrites: 1, ecartees: 0, paiements: 0, autres_mouvements: 0, ttc_ecrit: 4400, paiements_sans_facture: [], factures_sans_paiement: [], raisons: [], causes: ['x'], ...x }); // inventé
/** location meublée juste ; pf = champs de la somme due de Booking */
function meuble(/** @type {any} */ pf = {}, con = ANNUELLE(), solde = -4400, familles = {}) { // inventé
  const v = juste('lmnp', { ...attenduDe('LMNP', AN, RG.journaux), calcul: CALCUL }), cfg = RG.journaux.lmnp; v.calcul = CALCUL;
  v.journal.ecritures = [{ date: `${AN}-05-04`, origine: 'banque', lignes: [{ compte: '512010', aux: null, debit: 700, credit: 0, statut: 'reliee', raison: null }, { compte: '706000', aux: null, debit: 0, credit: 700, statut: 'reliee', raison: null }] }]; // inventé
  v.journal.prets = RG.prets.filter((p) => p.comptes.length).map((p) => ({ pret: p.id, compte: p.comptes[0], etat: 'partage', complet: true, ecart_restant_du: 0 }));
  v.journal.balance = Object.fromEntries(['512010', '706000', ...RG.prets.flatMap((p) => [...p.comptes, ...(p.compte_differes ? [p.compte_differes] : [])]), '164800', '168840'].map((c) => [c, vide()])); // inventé
  v.journal.balance[KC] = { ...vide(), solde };
  v.journal.controles_banque.soldes = Object.entries(cfg.comptes).map(([compte, num]) => ({ compte, num, date: FIN, attendu: 5, journal: 5, egal: true })); // inventé
  v.journal.controles_banque.releves = Object.keys(cfg.comptes).map((compte) => ({ compte, releve: 'r', etat: 'juste', fin: FIN }));
  v.fin_annee.familles = RUBRIQUES.map((famille) => ({ famille, etat: 'complete' }));
  v.plateformes.familles = Object.keys(cfg.intermediaires).filter((x) => JEUX_PLATEFORMES.includes(x)).map((famille) => ({ famille, etat: 'complete', biens: ['x'], ...(famille === BK ? familles : {}) }));
  v.gerants.familles = []; v.conciergerie.familles = con ? [con].flat() : [];
  v.plateformes.restes = restesIntermediaires(cfg.intermediaires, v.journal.balance, [...v.plateformes.familles, ...v.conciergerie.familles]).map((r) => (JEUX_PLATEFORMES.includes(r.famille) ? { ...r, du: 0, ecart: 0, du_statut: 'lue', du_raisons: [], du_attente: [], du_dit: 'x', du_codes: [], ecart_causes: [], ...(r.famille === BK ? pf : {}) } : r));
  return v;
}
const M = (v) => sansLimite(jugerJournal({ entite: 'LMNP', an: AN, jour: `${AN + 1}-01-01`, a_jour: true, journal: v, comparaison: (() => { const c = juste('fec-lmnp', { an: AN, calcul: CALCUL }); c.calcul = CALCUL; return c; })() }, RG));
const dit = (r) => r.raisons.map((x) => `${x.champ}=${x.vu}(${x.nombre})${x.permanent ? '!' : ''}`), attente = (r) => (r.en_attente ? r.en_attente.par_raison : []).map((x) => [x.vu, x.nombre, x.mesure]);
const MOIS_ATT = ['compte de la conciergerie refait depuis ses factures : relevé ou confirmation à fournir', 1, false], AN_ATT = ['compte de la conciergerie, facture annuelle seule : relevé des loyers encaissés et du net reversé à fournir', 1, false];
const STATUT = '.plateformes.restes[].du_statut=a-prouver(1)', ECART = '.plateformes.restes[].ecart=différent(1)', PAS = '.plateformes.restes[].egal=solde pas comparé au papier de l\'intermédiaire(1)!', ECARTC = '.plateformes.restes[].egal=écart entre le solde du compte et les factures de la conciergerie(1)';

test('juge : conciergerie refaite depuis ses factures : en attente une fois, plus de raison, jamais validable ; solde ou reste différent : bloque', () => {
  const SANS = '.conciergerie.familles[].paiements_sans_facture=pas vide(1)', r = M(meuble({}, AUMOIS(), 700)); assert.deepEqual(dit(r), [SANS], 'la raison du paiement sans facture reste'); assert.deepEqual(attente(r), [MOIS_ATT]); assert.equal(r.validable, false); // inventé
  const p = M(meuble({}, AUMOIS({ paiements_sans_facture: [], attendu: 0 }), 0)); assert.deepEqual(dit(p), []); assert.deepEqual(attente(p), [MOIS_ATT]); assert.deepEqual([p.validable, p.pret], [false, true]);
  assert.ok(dit(M(meuble({}, AUMOIS(), 701))).includes(ECARTC)); // inventé
  for (const x of [{ attendu: 701 }, { attendu: null }, { factures_sans_paiement: [{ montant: 1 }] }, { paiements_sans_facture: 'x' }, { paiements_sans_facture: [null] }, { conciergerie: undefined }, { etat: 'refusee' }]) assert.ok(dit(M(meuble({}, AUMOIS(x), 700))).includes(PAS), JSON.stringify(x)); // inventé
  assert.ok(dit(M(meuble({}, null))).includes(PAS)); assert.ok(dit(M(meuble({}, [AUMOIS(), AUMOIS()], 700))).includes(PAS), 'deux familles du même nom');
});

test('juge : conciergerie à facture annuelle : solde = moins son total : en attente ; solde différent, paiement, autre mouvement, deux factures, facture écartée, ouverture : bloque', () => {
  const r = M(meuble({}, ANNUELLE(), -4400)); assert.deepEqual(dit(r), []); assert.deepEqual(attente(r), [AN_ATT]); assert.equal(r.validable, false); // inventé
  assert.ok(dit(M(meuble({}, ANNUELLE(), -4399))).includes(ECARTC)); // inventé
  for (const x of [{ paiements: 1 }, { autres_mouvements: 1 }, { autres_mouvements: undefined }, { lignes: 2, ecrites: 2 }, { ecartees: 1 }, { annuelle: undefined }, { ttc_ecrit: 0 }]) assert.ok(dit(M(meuble({}, ANNUELLE(x), -4400))).includes(PAS), JSON.stringify(x)); // inventé
});

const DU = { completude: 'liste des mois facturés', 'tirage-non-imprime': 'date de tirage de l\'export', 'credits-sans-bien': 'bien du crédit', 'credits-sans-versement': 'versement imprimé d\'un crédit reçu' };
test('juge : somme due à prouver pour des papiers manquants : chacun en attente une fois, jamais validable ; versement en attente ou code absent : bloque', () => {
  for (const [c, lib] of Object.entries(DU)) { const cr = c === 'credits-sans-versement', r = M(meuble({ du_statut: 'a-prouver', du_codes: [c], ...(cr ? { solde: -1, ecart: -1, ecart_causes: [CV(-1)] } : {}) })); assert.deepEqual(dit(r), [], c); assert.deepEqual(attente(r).filter(([x]) => x !== AN_ATT[0] && !/^écart/.test(x)), [[`somme due par la plateforme, papier manquant : ${lib}`, 1, false]]); assert.equal(r.validable, false); }
  for (const du_codes of [['versement-en-attente'], ['completude', 'versement-en-attente'], ['completude', 'completude'], ['zorglub'], [], undefined, 'completude']) assert.ok(dit(M(meuble({ du_statut: 'a-prouver', du_codes }))).includes(STATUT), JSON.stringify(du_codes));
  assert.ok(dit(M(meuble({ du_statut: 'inconnue', du: null, ecart: null, du_codes: ['completude'], ecart_causes: null }))).includes('.plateformes.restes[].du_statut=inconnue(1)'), 'somme inconnue : bloque');
});

const NA = (montant) => ({ cause: 'nuits-avant', montant, nombre: 1 }), CO = (montant, nombre = 1) => ({ cause: 'commission-facture', montant, nombre }), CV = (montant) => ({ cause: 'credits-sans-versement', montant, nombre: 1 });
test('juge : écart refait par ses causes : en attente, chacune une fois ; le juge refait les nuits d\'avant depuis les familles', () => {
  const o = (ecart_causes, ecart, x = {}) => ({ solde: ecart, ecart, ecart_causes, du_statut: 'a-prouver', du_codes: ['completude'], ...x }), f = { nuits_avant: [{ net: 700 }], raisons: [] }; // inventé
  const r = M(meuble(o([NA(-700), CO(-1)], -701), ANNUELLE(), -4400, f)); assert.deepEqual(dit(r), []); assert.equal(r.validable, false); // inventé
  assert.deepEqual(attente(r).map(([x]) => x).filter((x) => /^écart/.test(x)).sort(), ['écart du compte de la plateforme, expliqué, à prouver : arrondi des commissions facturées', 'écart du compte de la plateforme, expliqué, à prouver : part des nuits de l\'année d\'avant']);
  const c = M(meuble(o([CV(-1)], -1, { du_codes: ['credits-sans-versement'] }))); assert.deepEqual(dit(c), []); assert.ok(attente(c).some(([x]) => x === 'écart du compte de la plateforme, expliqué, à prouver : crédits sans versement imprimé')); assert.equal(c.validable, false);
  const non = { 'un centime de plus': o([NA(-700)], -701), 'nuits rangées différentes, compensées': o([NA(-699), CO(-1)], -700), 'nuits non dites': o([CO(-1)], -1), 'cause inconnue': o([NA(-700), { cause: 'zorglub', montant: -1, nombre: 1 }], -701), 'montant non entier': o([NA(-700), CO('-1')], -701), 'cause en double': o([NA(-350), NA(-350)], -700), 'écart rangé faux': o([NA(-700)], -700, { solde: -701 }), 'commission à deux centimes pour un séjour': o([NA(-700), CO(-2)], -702), 'crédit sans son code': o([NA(-700), CV(-1)], -701), 'causes absentes': o(undefined, -700), 'causes nulles': o(null, -700) }; // inventé
  for (const [nom, x] of Object.entries(non)) assert.ok(dit(M(meuble(x, ANNUELLE(), -4400, f))).includes(ECART), nom); // inventé
});

test('juge : écart nul par compensation : bloque ; causes connues qui s\'annulent : en attente', () => {
  const o = (ecart_causes) => ({ solde: 0, ecart: 0, ecart_causes, du_statut: 'a-prouver', du_codes: ['completude'] }), f = (net) => ({ nuits_avant: [{ net }], raisons: [] }), NUL = '.plateformes.restes[].ecart=écart nul par compensation, causes non expliquées(1)';
  assert.ok(dit(M(meuble(o(null)))).includes(NUL), 'causes non trouvées'); assert.ok(dit(M(meuble(o([]), ANNUELLE(), -4400, f(700)))).includes(NUL), 'nuits d\'avant non dites'); assert.ok(dit(M(meuble({ ecart_causes: null }))).includes(NUL), 'somme due lue'); // inventé
  assert.ok(dit(M(meuble(o([CO(1)])))).includes(NUL), 'somme des causes différente de l\'écart');
  const r = M(meuble(o([NA(-1), CO(1)]), ANNUELLE(), -4400, f(1))); assert.deepEqual(dit(r), []); assert.equal(attente(r).filter(([x]) => /^écart/.test(x)).length, 2); // inventé
});

test('juge : journal rangé avant ce lot, sans code ni cause : bloque comme avant', () => {
  const v = meuble({ solde: -700, ecart: -700, du_statut: 'a-prouver' }); for (const r of v.plateformes.restes) { delete r.du_codes; delete r.ecart_causes; } // inventé
  const d = dit(M(v)); assert.ok(d.includes(STATUT) && d.includes(ECART));
});
