// Lot d7-abritel-rapports-2 (étape 77, d7) : séjours des rapports de paiement Abritel (pièces « paiements-abritel » du jeu « taxe-tva »)
// au 418, absents de l'export « Revenus ». Un test au moins par cas réel de docs/lancements/LOT-d7-abritel-rapports-2.json.
// Montants, n° de réservation, n° d'annonce, biens et libellés INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sejoursARecevoir, VERSION_SEJOURS_A_RECEVOIR } from '../compta/preuves/sejours-a-recevoir.js';
import { lignesDuRapport } from '../compta/faits/taxe-releves.js';

const FEC = [{ cle: 'z1', journal: 'BQ', date: '2025-06-01', compte: '512000', libelle: 'X', debit: 1, credit: 0 }, { cle: 'z2', journal: 'BQ', date: '2025-06-01', compte: '706000', libelle: 'X', debit: 0, credit: 1 }]; // inventé
const SHA = 'c'.repeat(64);
// source abritel inventée : 7001 = b-sud, 7002 = b-nord (jugés au FEC), 7003 = bien avec gérant, 7004 = ni jugé ni dit
const AB = { id: 'abritel', plateforme: true, proprietes: { 7001: 'b-sud', 7002: 'b-nord', 7003: 'b-gere', 7004: 'b-autre' }, devise: 'EUR', // inventé
  banque: { libelle: 'abritel', apresJours: 5, paypal: 'paypal' }, fec: { totaux: { 'brut:b-sud': {}, 'frais:b-sud': {}, 'brut:b-nord': {} } }, nonJuges: { 'brut:b-gere': 'loyers passés par un gérant' } };
const SRC = [{ id: 'airbnb', banque: { libelle: 'airbnb', apresJours: 5 }, devise: 'EUR', nuits: { sejour: ['Réservation'] } }, AB, { id: 'conciergerie-x', bien: 'b-sud', faits: { bien: 'b-sud' } }];
let n = 0;
/** ligne du rapport de paiement : revenus − taxe − frais = à régler ; net = revenus − frais + commission @param {string} ref @param {any} [o] */
const P = (ref, o = {}) => { n += 1; const { date, devise = 'EUR', ...c } = o; return /** @type {[string, any]} */ ([`fait:paiement-abritel:${SHA}:o${n}:pa-v1`, { reference: ref, devise, ...(date ? { date } : {}), champs: { operation: `op${n}`, type: 'Payé', propriete: '7001', arrivee: '2025-12-31', depart: '2026-01-01', autre_taxe: 0, revenus: 9000, commission: -500, tva: null, frais: 300, taxe: -600, vous: 0, regler: 9300, inconnus: '', ...c } }]); }; // inventé
/** seconde ligne payée du même séjour : net 7400 (inventé) */
const P2 = (ref, o = {}) => P(ref, { revenus: 8000, commission: -400, frais: 200, taxe: -500, regler: 8300, ...o }); // inventé
const piece = (faits, bien = 'b-sud', o = {}) => ({ sorte: 'paiements-abritel', bien, doc: `d-${bien}`, illisible: null, faits, ...o });
const toutes = (faits) => [piece(faits), piece([], 'b-nord'), piece([], 'b-gere'), piece([], 'b-autre')];
const L = (montant, date = '2026-01-02', libelle = 'VIR ABRITEL 7001 VILLE', id = `${montant}-${date}`, compte = 'BQ') => ({ id, compte, montant, date, libelle }); // inventé
const S = (code, arrivee, depart, plateforme = 'abritel') => ({ plateforme, code, arrivee, depart, douteux: false, sources: [`fait:${plateforme}:${SHA}:o1:${plateforme}-v2`] });
const bien = (id, resas = [], plateformes = ['airbnb']) => ({ bien: id, plateformes, nuits_a_prouver: 0, preuves_annuelles: plateformes.map((p) => ({ plateforme: p, prouvee: true })), mois: [{ reservations: resas }] });
const NUITS = (biens = [bien('bsud'), bien('bnord')]) => ({ biens, a_prouver: [], couverture: { airbnb: { export_le: '2026-12-08', marge: 6 }, abritel: { paiement_max: '2026-02-01' } } });
/** cas courant : deux lignes « Payé » (nets 8200 + 7400 = 15600), versement en banque le 2 janvier (inventé) */
const calcul = (e = {}) => sejoursARecevoir({ an: 2025, fec: FEC, journauxOuverture: ['AN'], nuits: NUITS(), faits: { airbnb: [], abritel: [] }, lignes: [], banqueComplete: true,
  suivantes: [L(15600)], sources: SRC, rapportsAbritel: { pieces: toutes([P('HA-X'), P2('HA-X')]), numeros: [] }, ...e }); // inventé
const rap = (faits, e = {}) => calcul({ rapportsAbritel: { pieces: toutes(faits), numeros: [] }, ...e });
const dit = (r, re) => r.causes.filter((x) => re.test(x.cause));
const rien = (r) => assert.deepEqual([r.sejours.length, r.od.length], [0, 0]);
const bloque = (r, re) => { rien(r); const c = dit(r, re); assert.ok(c.length >= 1, `cause ${re} attendue : ${JSON.stringify(r.causes.map((x) => x.cause))}`); assert.ok(c.every((x) => x.incomplet && x.plateforme === 'abritel')); assert.equal(r.complet, false); return c; };

test('d7 cas 1 : séjour d’une nuit, deux lignes « Payé » sans date, crédit du 2 janvier : au 418, brut = revenus, frais = transaction − commission, net = banque', () => {
  const r = calcul(), s = r.sejours[0];
  assert.equal(VERSION_SEJOURS_A_RECEVOIR, 'sejours-a-recevoir-3');
  assert.deepEqual([r.sejours.length, s.plateforme, s.bien, s.code, s.arrivee, s.depart], [1, 'abritel', 'bsud', 'HA-X', '2025-12-31', '2026-01-01']);
  assert.deepEqual([s.brut, s.net, s.brut - s.net, s.verse_le, s.banque, s.statut, s.cause], [17000, 15600, 1400, '2026-01-02', '15600-2026-01-02', 'prouve', null]); // inventé : 500 + 900
  assert.deepEqual([s.montant, s.produit, s.commission, s.nuits_passees, s.nuits_total], [15600, 17000, 1400, 1, 1]); // inventé
  assert.equal(s.fait.length, 2); assert.ok(s.fait.every((k) => k.startsWith('fait:paiement-abritel:')));
  assert.equal(r.total_lu, 15600); assert.equal(r.complet, true); assert.deepEqual(r.causes, []); // inventé
  assert.equal(r.od.length, 1); assert.equal(r.od[0].source, 'regul-418-recevoir-2025-abritel-HA-X');
});

test('d7 cas 1 : libellé avec le motif PayPal de la config : au 418, cause non bloquante (résultat inchangé)', () => {
  const r = calcul({ suivantes: [L(15600, '2026-01-02', 'PRLV PAYPAL EUROPE VRBO abritel,7001,Vi')] }); // inventé
  assert.equal(r.sejours.length, 1); assert.equal(r.total_lu, 15600); assert.equal(r.complet, true); // inventé
  const c = dit(r, /PayPal/); assert.equal(c.length, 1); assert.equal(c[0].incomplet, false); assert.match(c[0].cause, /lmnp-plateforme-recu-exploitant/);
});

test('d7 cas 1 et 13 : n° d’annonce cherché comme nombre entier ; libellé tronqué juste après le n° : trouvé ; sans le n° : non retenu', () => {
  assert.equal(calcul({ suivantes: [L(15600, '2026-01-02', 'VIR ABRITEL 7001')] }).sejours.length, 1); // inventé
  for (const lib of ['VIR ABRITEL 170012', 'VIR ABRITEL 70011 X', 'VIR ABRITEL 17001', 'VIR ABRITEL VILLE']) bloque(calcul({ suivantes: [L(15600, '2026-01-02', lib)] }), /non trouvé dans la banque lue/); // inventé
  bloque(calcul({ suivantes: [L(15600, '2026-01-02', 'VIR 7001 VILLE')] }), /non trouvé/); // inventé : motif de la config absent
});

test('d7 cas 2 : net jamais lu sur « à régler » ; règle partagée par ligne ; taxe hors du brut et des frais', () => {
  const r = calcul(); assert.equal(r.sejours[0].net, 15600); assert.equal(r.sejours[0].brut, 17000); // inventé : Σ à régler = 17600
  bloque(rap([P('HA-X', { regler: 9301 }), P2('HA-X')]), /montant à régler/); // inventé
  bloque(rap([P('HA-X', { taxe: 600, regler: 8100 }), P2('HA-X')]), /montant à régler/); // inventé : taxe positive
  bloque(rap([P('HA-X', { commission: 500 }), P2('HA-X')]), /montant à régler/); // inventé : commission positive
  bloque(rap([P('HA-X', { frais: -300, regler: 9900 }), P2('HA-X')]), /montant à régler/); // inventé : frais négatifs
});

test('d7 cas 3 : ligne de fidélité qui répète une ligne payée : écartée, loyer compté une fois ; qui ne répète rien : séjour non pris', () => {
  const fid = (revenus) => P('HA-X', { operation: '', type: '', commission: 0, frais: 0, taxe: 0, regler: null, inconnus: 'regler', revenus });
  const r = rap([P('HA-X'), fid(9000), P2('HA-X')]); assert.equal(r.sejours[0].brut, 17000); assert.equal(r.sejours[0].fait.length, 2); // inventé
  bloque(rap([P('HA-X'), fid(4321), P2('HA-X')]), /ne répète aucune ligne payée/); // inventé
});

test('d7 cas 4 : payé puis remboursé : jamais au 418 ; symétrique = rien de dit ; commission non rendue = cause ; signes inversés contrôlés', () => {
  const remb = (o = {}) => P('HA-R', { type: 'Remboursé', revenus: -9000, commission: 500, frais: -300, taxe: 600, regler: -9300, ...o }); // inventé
  const payes = [P('HA-R'), remb()], lignes = [L(8200, '2025-07-12', 'VIR ABRITEL 7001')]; // inventé
  const sym = rap(payes, { lignes, suivantes: [L(8200, '2026-01-02')] }); // inventé
  rien(sym); assert.deepEqual(sym.causes, []);
  bloque(rap([P('HA-R'), remb({ commission: 0 })], { suivantes: [L(8200, '2026-01-02')] }), /remboursement partiel ou indemnité/); // inventé
  bloque(rap([P('HA-R'), remb({ taxe: -600, regler: -8100 })]), /montant à régler/); // inventé : taxe négative sur une ligne remboursée
  // arrivée en juillet de l'exercice, remboursée : même règle
  rien(rap([P('HA-R', { arrivee: '2025-07-06', depart: '2025-07-12' }), remb({ arrivee: '2025-07-06', depart: '2025-07-12' })]));
});

test('d7 cas 5 et 6 : arrivée avant le 1er janvier ou après le 31/12 : jamais candidat, rien de dit', () => {
  for (const [arrivee, depart, date] of [['2024-12-28', '2026-01-02', '2024-12-20'], ['2026-07-10', '2026-07-14', '2025-12-18']]) { // inventé
    const r = rap([P('HA-Y', { arrivee, depart, date })]); rien(r); assert.deepEqual(r.causes, []);
  }
});

test('d7 cas 7 : n° du jeu « nuits » ou de l’export : jamais repris ; réexport dédoublonné par opération ; même opération, montants différents : cause', () => {
  const r1 = calcul({ nuits: NUITS([bien('bsud', [S('HA-X', '2025-12-31', '2026-01-01')], ['abritel']), bien('bnord')]), faits: { airbnb: [], abritel: [] } });
  assert.ok(!r1.sejours.some((s) => s.fait && Array.isArray(s.fait))); assert.equal(dit(r1, /rapport/).length, 0);
  bloque(calcul({ rapportsAbritel: { pieces: toutes([P('HA-X'), P2('HA-X')]), numeros: ['HA-X'] } }), /export « Revenus ».*absente du jeu « nuits »/);
  const a = P('HA-X'), b = P2('HA-X'), autre = [b[0].replace(':o', ':p'), b[1]];
  const re = calcul({ rapportsAbritel: { pieces: [...toutes([a, b]), piece([a, autre], 'b-sud', { doc: 'd-sud-2' })], numeros: [] } });
  assert.equal(re.sejours.length, 1); assert.equal(re.sejours[0].brut, 17000); // inventé
  const diff = [a[0].replace(':o', ':q'), { ...a[1], champs: { ...a[1].champs, revenus: 9001, regler: 9301 } }]; // inventé
  bloque(calcul({ rapportsAbritel: { pieces: [...toutes([a, b]), piece([diff], 'b-sud', { doc: 'd-sud-3' })], numeros: [] } }), /contradictoires/);
});

test('d7 cas 8 : versement trouvé dans la banque de l’exercice (prises comprises), ligne datée dans l’exercice, ou avance : cause, rien au 418', () => {
  for (const d of ['2025-01-03', '2025-06-02', '2025-12-31']) bloque(calcul({ lignes: [L(15600, d)] }), /payé dans l’exercice, absent de l’export « Revenus »/); // inventé
  bloque(rap([P('HA-X', { date: '2025-12-20' }), P2('HA-X')]), /payé dans l’exercice, absent de l’export « Revenus »/);
  bloque(rap([P('HA-X', { date: '2024-12-20' }), P2('HA-X')]), /avant le 1er janvier de l’exercice/);
  bloque(rap([P('HA-X', { date: '31/12' }), P2('HA-X')]), /date de versement illisible/);
});

test('d7 cas 9 : banque de l’exercice non prouvée complète : aucun séjour des rapports, cause', () => {
  for (const banqueComplete of [false, undefined, null]) bloque(calcul({ banqueComplete }), /banque de l’exercice non prouvée complète : versement dans l’exercice non exclu/);
});

test('d7 cas 10 : aucune ligne au montant (lot, banque non lue, lue trop tôt, après le délai) : rien au 418, cause avec bien, n° et date de lecture', () => {
  const c = bloque(calcul({ suivantes: [L(99000, '2026-01-02'), L(5000, '2026-01-03', 'AUTRE')] }), /non trouvé dans la banque lue jusqu’au 03\/01\/2026/); // inventé
  assert.deepEqual([c[0].bien, c[0].codes], ['bsud', ['HA-X']]);
  bloque(calcul({ suivantes: null }), /banque de l’année suivante non lue/);
  bloque(calcul({ suivantes: [] }), /aucune ligne lue dans la banque de l’année suivante/);
  bloque(calcul({ suivantes: [L(15600, '2026-01-06')] }), /non trouvé/); // inventé : arrivée + 6 jours
  bloque(calcul({ suivantes: [L(15600, '2025-12-31')] }), /non trouvé/); // inventé : ligne de l'exercice
});

test('d7 cas 11 : deux lignes identiques, deux lignes distinctes, ou une ligne pour deux séjours : « ambigu », aucun au 418', () => {
  bloque(calcul({ suivantes: [L(15600, '2026-01-02', undefined, 'x1'), L(15600, '2026-01-02', undefined, 'x2')] }), /ambigu/); // inventé
  bloque(calcul({ suivantes: [L(15600, '2026-01-02'), L(15600, '2026-01-03')] }), /ambigu/); // inventé
  bloque(calcul({ suivantes: [L(15600, '2026-01-02', undefined, 'y1', 'BQ'), L(15600, '2026-01-02', undefined, 'y2', 'BQ2')] }), /ambigu/); // inventé
  const deux = bloque(rap([P('HA-X'), P2('HA-X'), P('HA-Z', { arrivee: '2025-12-30' }), P2('HA-Z', { arrivee: '2025-12-30' })]), /ambigu/);
  assert.deepEqual(deux.map((x) => x.codes[0]).sort(), ['HA-X', 'HA-Z']);
});

test('d7 cas 12 : ligne de janvier déjà prise par un séjour du jeu « nuits » (A77s) ou par un versement en transit : jamais reprise', () => {
  const ab = (ref, date, arrivee, depart) => [`fait:abritel:${SHA}:o${(n += 1)}:abritel-v2`, { date, reference: ref, devise: 'EUR', champs: { propriete: '7001', arrivee, depart, brut: 17000, deductions: 1400, paiement: 15600 } }]; // inventé
  const avec = (s, f) => calcul({ nuits: NUITS([bien('bsud', [s], ['abritel']), bien('bnord')]), faits: { airbnb: [], abritel: [[f]] } });
  const a77 = avec(S('HA-N', '2025-12-30', '2026-01-01'), ab('HA-N', '2026-01-01', '30 décembre 2025', '1 janvier 2026'));
  assert.deepEqual(a77.sejours.map((s) => [s.code, s.banque]), [['HA-N', '15600-2026-01-02']]);
  assert.equal(a77.causes.filter((x) => (x.codes || []).includes('HA-X') && /non trouvé/.test(x.cause)).length, 1);
  const tr = avec(S('HA-T', '2025-12-26', '2025-12-28'), ab('HA-T', '2025-12-30', '26 décembre 2025', '28 décembre 2025'));
  assert.deepEqual([tr.en_transit[0].statut, tr.sejours.length], ['prouve', 0]);
  assert.equal(tr.causes.filter((x) => (x.codes || []).includes('HA-X') && /non trouvé/.test(x.cause)).length, 1);
});

test('d7 cas 14 : TVA sur commission, taxe versée par vous, colonne « Taxe », autre devise, montant « Inconnu » : séjour non pris', () => {
  for (const [o, re] of [[{ tva: 50 }, /TVA/], [{ vous: 100 }, /taxe à reverser/], [{ autre_taxe: 100 }, /autre taxe/], [{ devise: 'USD' }, /autre devise/], [{ inconnus: 'revenus', revenus: null }, /montant vide ou inconnu/]]) bloque(rap([P('HA-X', o), P2('HA-X')]), re); // inventé
});

test('d7 cas 15 : annonce absente de la config, deux annonces, ou bien du dossier différent : « annonce sans bien unique »', () => {
  bloque(rap([P('HA-X', { propriete: '9999' }), P2('HA-X', { propriete: '9999' })]), /annonce sans bien unique/); // inventé
  bloque(rap([P('HA-X'), P2('HA-X', { propriete: '7002' })]), /annonce sans bien unique/); // inventé
  bloque(calcul({ rapportsAbritel: { pieces: [piece([P('HA-X'), P2('HA-X')], 'b-nord'), piece([], 'b-sud'), piece([], 'b-gere'), piece([], 'b-autre')], numeros: [] } }), /annonce sans bien unique/);
});

test('d7 cas 16 et 17 : à cheval partagé par nuits par regularisation.js ; séjour fini avant le 31/12 payé en janvier : même traitement', () => {
  const ch = rap([P('HA-X', { arrivee: '2025-12-30', depart: '2026-01-03' }), P2('HA-X', { arrivee: '2025-12-30', depart: '2026-01-03' })], { suivantes: [L(15600, '2026-01-03')] }); // inventé
  assert.deepEqual([ch.sejours[0].nuits_passees, ch.sejours[0].nuits_total, ch.sejours[0].montant, ch.sejours[0].produit], [2, 4, 7800, 8500]); // inventé
  const fini = rap([P('HA-X', { arrivee: '2025-12-28', depart: '2025-12-30' }), P2('HA-X', { arrivee: '2025-12-28', depart: '2025-12-30' })], { suivantes: [L(15600, '2026-01-02')] }); // inventé
  assert.deepEqual([fini.sejours[0].montant, fini.sejours[0].nuits_passees, fini.sejours[0].nuits_total], [15600, 2, 2]); // inventé
  bloque(rap([P('HA-X', { arrivee: '2025-12-20', depart: '2025-12-22' }), P2('HA-X', { arrivee: '2025-12-20', depart: '2025-12-22' })]), /non trouvé/); // inventé : janvier hors du délai
});

test('d7 cas 18 : élément reconnu par journal-plateformes (clé), causes nouvelles marquées abritel, cause de couverture inchangée', () => {
  const r = calcul({ nuits: { ...NUITS([bien('bsud', [], ['abritel']), bien('bnord')]), couverture: { airbnb: { export_le: '2026-12-08', marge: 6 }, abritel: {} } } });
  assert.equal(r.od[0].source, 'regul-418-recevoir-2025-abritel-HA-X');
  assert.equal(dit(r, /Abritel : aucun versement lu, rien après le 31\/12/).length, 1);
  const k = calcul({ suivantes: [] }); assert.ok(k.causes.every((x) => x.plateforme === 'abritel'));
});

test('d7 cas 20 : bien avec gérant (nonJuges), ou ni jugé ni dit : séjour non pris ; conciergerie hors nonJuges : n’exclut pas ; config illisible : cause', () => {
  for (const [annonce, b] of [['7003', 'b-gere'], ['7004', 'b-autre']]) { // inventé
    const pieces = [piece([], 'b-sud'), piece([], 'b-nord'), piece([], b === 'b-gere' ? 'b-autre' : 'b-gere'), piece([P('HA-X', { propriete: annonce }), P2('HA-X', { propriete: annonce })], b)];
    bloque(calcul({ rapportsAbritel: { pieces, numeros: [] } }), /bien avec gérant : double compte non exclu/);
  }
  assert.equal(calcul().sejours.length, 1); // conciergerie-x (b-sud) n'est pas dans les nonJuges
  for (const ab of [{ ...AB, proprietes: null }, { ...AB, banque: { apresJours: 5 } }, { ...AB, nonJuges: 'x' }, { ...AB, banque: { ...AB.banque, paypal: 3 } }]) {
    bloque(calcul({ sources: [SRC[0], ab] }), /configuration de la source abritel illisible/);
  }
});

test('d7 pannes : base en panne, jeu « taxe-tva » absent, bien sans rapport, pièce illisible, jeu « abritel » absent ; ancien appel sans rapports inchangé', () => {
  bloque(calcul({ rapportsAbritel: { erreur: 'non-lu' } }), /rapports de paiement Abritel non lus/);
  bloque(calcul({ rapportsAbritel: null }), /rapports de paiement Abritel non lus/);
  bloque(calcul({ rapportsAbritel: { pieces: null, numeros: [] } }), /rapports de paiement Abritel absents/);
  const sans = calcul({ rapportsAbritel: { pieces: [piece([P('HA-X'), P2('HA-X')])], numeros: [] } });
  assert.equal(sans.sejours.length, 1); assert.deepEqual(dit(sans, /rapports de paiement Abritel absents/).map((x) => x.bien).sort(), ['b-autre', 'b-gere', 'b-nord']);
  bloque(calcul({ rapportsAbritel: { pieces: [...toutes([P('HA-X'), P2('HA-X')]), piece([], 'b-sud', { doc: null, illisible: 'colonnes absentes' })], numeros: [] } }), /rapport de paiement Abritel illisible/);
  bloque(calcul({ rapportsAbritel: { pieces: toutes([P('HA-X'), P2('HA-X')]), numeros: null } }), /jeu « abritel » absent/);
  const avant = calcul({ rapportsAbritel: undefined }); assert.deepEqual([avant.sejours.length, avant.causes, avant.complet], [0, [], true]);
});

test('d7 : lignesDuRapport rend les clés des lignes ; « Remboursé » refusé sans le type remboursé de la config (preuvePaiement inchangé)', () => {
  const o = { bien: 'b-sud', proprietes: AB.proprietes, devise: 'EUR', typesPayes: ['Payé'] }, s = { reference: 'HA-X', arrivee: '2025-12-31', depart: '2026-01-01' };
  const a = P('HA-X'), r = P('HA-X', { type: 'Remboursé', revenus: -9000, commission: 500, frais: -300, taxe: 600, regler: -9300 }); // inventé
  assert.deepEqual(lignesDuRapport([piece([a])], s, o).lignes.map((x) => x.cle), [a[0]]);
  assert.match(String(lignesDuRapport([piece([a, r])], s, o).raison), /remboursée ou de type hors de la liste/);
  assert.equal(lignesDuRapport([piece([a, r])], s, { ...o, rembourse: 'Remboursé' }).lignes.length, 2);
  assert.match(String(lignesDuRapport([piece([P('HA-X', { type: 'Remboursé' })])], s, { ...o, rembourse: 'Remboursé' }).raison), /montant à régler/);
});

test('d7 fin d’année : pièces du jeu « taxe-tva » et faits du jeu « abritel » relus en base ; clés des deux jeux dans les sources et la signature ; panne = « non-lu », le reste calculé', async () => {
  const { finLmnpBase, signatureFinLmnp } = await import('../compta/preuves/fin-lmnp.js');
  const jeuN = NUITS(), lus = /** @type {string[]} */ ([]);
  const jeux = (t = 'jeu:taxe-tva:2025:t1') => ({ nuits: { cle: 'jeu:nuits:2025:x', valeur: jeuN }, 'taxe-tva': { cle: t, valeur: { entrees: { pieces: [{ sorte: 'paiements-abritel', bien: 'b-sud', doc: 'dp1', illisible: null }, { sorte: 'taxe-abritel', doc: 'dt1' }] } } },
    abritel: { cle: 'jeu:abritel:2025:a1', valeur: { docs: [{ doc: 'da1' }] } } });
  const fx = (/** @type {any} */ j, panne = false) => ({ jeuActif: async (/** @type {string} */ r) => j[r] || null,
    faitsDuDoc: async (/** @type {string} */ type, /** @type {string} */ doc) => { lus.push(`${type}|${doc}`); if (panne && type !== 'airbnb') throw new Error('base en panne'); return type === 'abritel' ? [['k', { reference: 'HA-E' }]] : type === 'paiement-abritel' ? [P('HA-X'), P2('HA-X')] : []; } });
  const calculer = (/** @type {any} */ f) => finLmnpBase({ fx: f, an: 2025, fec: FEC, lignes: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], biens: {}, biensLmnp: [], quotePartLmnp: [] });
  const ok = /** @type {any} */ (await calculer(fx(jeux())));
  assert.deepEqual([ok.sources.rapports_abritel, ok.sources.abritel_jeu], [(await import('../compta/preuves/fin-lmnp.js')).empreinteRapportsAbritel(jeux()['taxe-tva']), 'jeu:abritel:2025:a1']); // lot liasse-apres-taxe-1 : empreinte des pièces « paiements-abritel »
  assert.ok(lus.includes('paiement-abritel|dp1') && lus.includes('abritel|da1') && !lus.some((x) => x.endsWith('|dt1')));
  assert.equal(ok.sejours_a_recevoir.version, 'sejours-a-recevoir-3'); assert.equal(dit(ok.sejours_a_recevoir, /non lus/).length, 0);
  assert.equal(await signatureFinLmnp({ fx: fx(jeux()), an: 2025, precA: null }), ok.sources_sha);
  assert.equal(await signatureFinLmnp({ fx: fx(jeux('jeu:taxe-tva:2025:t2')), an: 2025, precA: null }), ok.sources_sha); // lot liasse-apres-taxe-1 : jeu refait, mêmes pièces = même signature
  const sans = /** @type {any} */ (await calculer(fx({ nuits: jeux().nuits })));
  assert.deepEqual([sans.sources.rapports_abritel, sans.sources.abritel_jeu], [null, null]); assert.equal(dit(sans.sejours_a_recevoir, /rapports de paiement Abritel absents \(jeu « taxe-tva » absent\)/).length, 1);
  const ko = /** @type {any} */ (await calculer(fx(jeux(), true)));
  assert.deepEqual([ko.sources.rapports_abritel, ko.sources.abritel_jeu], ['non-lu', 'non-lu']); assert.ok(ko.erreurs.includes('rapports de paiement Abritel non lus'));
  assert.equal(dit(ko.sejours_a_recevoir, /rapports de paiement Abritel non lus/).length, 1); assert.ok(Array.isArray(ko.sejours_a_recevoir.sejours));
});
