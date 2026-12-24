// Lot A77lk (24/12/2026, étape 77) : lettrage provisoire du compte 467 de Booking, par facture du mois ou par séjour écrit seul.
// Un essai au moins par cas et par panne de docs/lancements/LOT-A77lk.json. Séjours, biens, dates et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { lettrageLmnp } from '../compta/preuves/lettrage-lmnp.js';
import { jeuFacture, versionsMemesMontants } from '../compta/faits/factures.js';

const req = createRequire(import.meta.url), COMPTES = req('../config/journal-entites.json').lmnp.intermediaires, CFG = req('../config/taxe-tva.json').taxeSejour.plateformes.booking, AN = 2031, BK = CFG.jeux[0], KB = COMPTES[BK];
/** séjour d'un récapitulatif : référence, arrivée, départ, date et numéro du versement, brut hors taxe, retenu */
const V = (reference, arrivee, depart, date, versement, brut, retenu, x = {}, y = {}) => [`f-${reference}-${versement}`, { reference, devise: 'EUR', date, montant: brut + 210, ...y, champs: { versement, arrivee, depart, taxe: -210, commission: -retenu, frais: 0, net: brut - retenu, ...CFG.attendu, ...x } }]; // inventé
let n = 0; const REC = (bien, faits, x = {}) => ({ sorte: 'versements-booking', bien, doc: `doc-${n += 1}`, illisible: null, faits, ...x });
const K = (doc, periode, ventes, commission, bien = 'b1') => ({ doc, bien, periode, montants: { ventes, commission } });
const CR = (rang, date, montant, x = {}) => ({ l: { compte: 'X', releve: 'r', rang, date, montant, libelle: 'VIR booking' }, regle: CFG.reglesBanque[0], bien: 'b1', statut: 'classee', journal_ok: true, ...x });
/** lignes du 467 : facture, séjour écrit seul, crédit */
const LF = (doc, m) => [`plateforme|${AN}|${doc}`, m], LS = (v, m) => [`autre-profil|${AN}|${v[0]}`, m], LB = (rang, m) => [`X|r|${rang}`, -m];
function E({ fact = [], recap = [], banque = [], ecrit = [], raisons = [], jeu = {}, x = {} } = {}) {
  const ecritures = ecrit.map(([source, m]) => ({ source, date: '2031-06-01', piece: source, origine: 'od', lignes: [{ compte: KB, debit: Math.max(m, 0), credit: Math.max(-m, 0) }] })), solde = ecrit.reduce((t, y) => t + y[1], 0);
  return { an: AN, journal: { ecritures, balance: { [KB]: { solde } }, raisons: raisons.map((code) => ({ code })) }, comptes: COMPTES, jeux: { [BK]: { cle: 'jK', valeur: { version_code: versionsMemesMontants('booking')[0], lignes: fact, a_prouver: [], ...jeu } } },
    airbnbPrincipal: null, airbnbAutres: [], paypal: null, versementsBooking: recap, classement: banque.map(({ l, ...c }) => ({ ...c, id: `${l.compte}|${l.releve}|${l.rang}#0`, date: l.date, montant: l.montant })), banque: banque.map((b) => b.l), ...x };
}
const R = (o) => { const r = lettrageLmnp(E(o)); assert.equal(r.erreur, undefined); return r.comptes.find((c) => c.compte === KB); };
const groupes = (c) => c.groupes.map((g) => [...g.sources].sort()), dites = (c) => [...(c.sans_lettre ? c.sans_lettre.raisons : []), ...c.raisons].map((r) => r.raison).join(' | ');
const rien = (c, re) => { assert.deepEqual(c.groupes, []); assert.match(dites(c), re); };
const tout = (o) => { const c = R(o); assert.deepEqual(groupes(c), [o.ecrit.map((y) => y[0]).sort()]); assert.equal(c.sans_lettre.lignes, 0); };
const V1 = V('K1', '2031-06-10', '2031-06-12', '2031-06-13', 'p1', 18000, 2700), V2 = V('K2', '2031-06-20', '2031-06-22', '2031-06-24', 'p2', 12000, 1800); // inventé
const F6 = K('d6', '2031-06', 30000, 4500), B1 = CR(1, '2031-06-14', 15300), B2 = CR(2, '2031-06-25', 10200), ECRIT = [LF('d6', 25500), LB(1, 15300), LB(2, 10200)]; // inventé
const BON = { fact: [F6], recap: [REC('b1', [V1, V2])], banque: [B1, B2], ecrit: ECRIT };
/** facture de juillet et son séjour */
const V7 = V('K7', '2031-07-10', '2031-07-12', '2031-07-14', 'p7', 20000, 3000), F7 = K('d7', '2031-07', 20000, 3000), B7 = CR(7, '2031-07-15', 17000), E7 = [LF('d7', 17000), LB(7, 17000)]; // inventé

test('facture du mois, un versement et un crédit par séjour : un seul groupe, lettre provisoire sans date', () => {
  tout(BON); const r = lettrageLmnp(E(BON)), g = r.comptes[0].groupes[0]; assert.equal(r.statut, 'provisoire'); assert.deepEqual([Object.keys(g), g.lettre, g.date_versement], [['lettre', 'date_versement', 'sources'], 'AA', '2031-06-13']);
  const c = R({ fact: [F6, F7], recap: [REC('b1', [V1, V2, V7])], banque: [B1, B2, B7], ecrit: [...ECRIT, ...E7] }); assert.deepEqual(c.groupes.map((x) => [x.lettre, x.sources.length]), [['AA', 3], ['AB', 2]]);
});

test('bien sans facture : chaque séjour écrit seul est lettré avec son crédit', () => {
  const c = R({ recap: [REC('b1', [V1, V2])], banque: [B1, B2], ecrit: [LS(V1, 15300), LS(V2, 10200), LB(1, 15300), LB(2, 10200)] }); // inventé
  assert.deepEqual(groupes(c), [[LS(V1)[0], LB(1)[0]].sort(), [LS(V2)[0], LB(2)[0]].sort()]);
});

test('commission de la facture différente, même de quelques centimes : rien de lettré, raison dite ; les autres mois le sont', () => {
  const o = { fact: [K('d6', '2031-06', 30000, 4502), F7], recap: [REC('b1', [V1, V2, V7])], banque: [B1, B2, B7], ecrit: [LF('d6', 25498), LB(1, 15300), LB(2, 10200), ...E7] }, c = R(o); // inventé
  assert.deepEqual(groupes(c), [E7.map((y) => y[0]).sort()]); assert.deepEqual([c.sans_lettre.lignes, c.sans_lettre.montant], [3, -2]); assert.match(dites(c), /^commission de la facture différente/);
});

test('ventes et commission fausses qui se compensent dans une facture, ou entre deux factures réunies : pas de lettre', () => {
  rien(R({ ...BON, fact: [K('d6', '2031-06', 30100, 4600)] }), /ventes de la facture différentes/); // inventé
  const j = V('K8', '2031-07-01', '2031-07-03', '2031-06-24', 'p2', 20000, 3000), o = { recap: [REC('b1', [V1, V2, j])], banque: [B1, CR(2, '2031-06-25', 27200)], ecrit: [LF('d6', 25500), LF('d7', 17000), LB(1, 15300), LB(2, 27200)] }; // inventé
  tout({ ...o, fact: [F6, F7] }); // un versement, deux mois : les deux factures et tous leurs crédits ensemble
  rien(R({ ...o, fact: [K('d6', '2031-06', 30000, 4501), K('d7', '2031-07', 20000, 2999)], ecrit: [LF('d6', 25499), LF('d7', 17001), LB(1, 15300), LB(2, 27200)] }), /commission de la facture différente/); // inventé
});

test('versements du même montant dans les mêmes jours : réunis, même entre deux mois ; aucun appariement choisi', () => {
  const a = V('K3', '2031-06-26', '2031-06-29', '2031-06-30', 'p3', 18000, 2700), b = V('K4', '2031-06-29', '2031-07-01', '2031-07-02', 'p4', 18000, 2700); // inventé
  tout({ fact: [K('d6', '2031-06', 18000, 2700), K('d7', '2031-07', 18000, 2700)], recap: [REC('b1', [a, b])], banque: [CR(1, '2031-07-03', 15300), CR(2, '2031-07-04', 15300)], ecrit: [LF('d6', 15300), LF('d7', 15300), LB(1, 15300), LB(2, 15300)] }); // inventé
  tout({ recap: [REC('b1', [a, b])], banque: [CR(1, '2031-07-03', 15300), CR(2, '2031-07-04', 15300)], ecrit: [LS(a, 15300), LS(b, 15300), LB(1, 15300), LB(2, 15300)] }); // inventé
});

test('facture dont un versement n\'est pas payé, ou payé après la clôture : rien de lettré, ni la facture ni les crédits reçus', () => {
  rien(R({ ...BON, banque: [B1], ecrit: [LF('d6', 25500), LB(1, 15300)] }), /introuvable au centime/); // inventé
  const f = K('dD', '2031-12', 30000, 4500), v = [V('D1', '2031-12-05', '2031-12-07', '2031-12-08', 'd1', 18000, 2700), V('D2', '2031-12-28', '2031-12-30', '2032-01-02', 'd2', 12000, 1800)]; // inventé
  const c = R({ fact: [f], recap: [REC('b1', v)], banque: [CR(1, '2031-12-09', 15300), CR(2, '2032-01-03', 10200)], ecrit: [LF('dD', 25500), LB(1, 15300)] }); rien(c, /hors de l'exercice/); assert.equal(c.sans_lettre.lignes, 2); // inventé
  const w = [v[0], V('D2', '2031-12-26', '2031-12-28', '2031-12-30', 'd2', 12000, 1800)]; rien(R({ fact: [f], recap: [REC('b1', w)], banque: [CR(1, '2031-12-09', 15300), CR(2, '2032-01-03', 10200)], ecrit: [LF('dD', 25500), LB(1, 15300)] }), /paiement absent du journal/); // inventé
});

test('séjour de décembre d\'avant versé en janvier, et crédit de début d\'année ambigu : pas de lettre', () => {
  const v = V('A1', '2030-12-27', '2030-12-30', '2031-01-12', 'a1', 18000, 2700); rien(R({ recap: [REC('b1', [v])], banque: [CR(1, '2031-01-14', 15300)], ecrit: [LB(1, 15300)] }), /absente du journal/); // inventé
  const w = V('A2', '2031-01-01', '2031-01-02', '2031-01-03', 'a2', 18000, 2700); rien(R({ fact: [K('d1', '2031-01', 18000, 2700)], recap: [REC('b1', [w])], banque: [CR(1, '2031-01-04', 15300)], ecrit: [LF('d1', 15300), LB(1, 15300)] }), /crédit de début d'année/); // inventé
});

test('récapitulatif absent, illisible, vide, ou mois sans séjour : facture sans lettre, raison dite', () => {
  rien(R({ ...BON, recap: [] }), /aucun récapitulatif/); rien(R({ ...BON, recap: [REC('b1', [V1, V2], { illisible: 'x' })] }), /illisible ou vide/); rien(R({ ...BON, recap: [REC('b1', [V1, V2]), REC('b1', [])] }), /illisible ou vide/);
  rien(R({ fact: [F6], recap: [REC('b1', [V7])], ecrit: [LF('d6', 25500)] }), /aucun séjour parti dans le mois/); // inventé
  rien(R({ ...BON, recap: [REC('b1', [V1, V('K2', '2031-06-20', null, '2031-06-24', 'p2', 12000, 1800)])] }), /dates d'un séjour illisibles/); // inventé
});

test('facture du mois absente du jeu ou écartée du journal : ses séjours et ses crédits restent sans lettre', () => {
  for (const fact of [[], [F6]]) { const c = R({ ...BON, fact, ecrit: ECRIT.slice(1) }); rien(c, /ligne du versement absente du journal/); assert.equal(c.sans_lettre.lignes, 2); }
});

test('séjour douteux : statut, type, devise, taxe, numéro, montant : pas de lettre pour tout son groupe', () => {
  const avec = (x, y) => R({ ...BON, recap: [REC('b1', [V1, V('K2', '2031-06-20', '2031-06-22', '2031-06-24', 'p2', 12000, 1800, x, y)])] }); // inventé
  for (const [x, y, re] of [[{ statut: 'cancelled' }, {}, /hors de la liste/], [{ type: 'Ajustement' }, {}, /hors de la liste/], [{}, { devise: 'USD' }, /hors de la liste/], [{ taxe: null }, {}, /taxe de séjour absente/], [{ taxe: 0 }, {}, /imprimée à zéro/], [{}, { reference: null }, /sans numéro/], [{ net: 10201 }, {}, /net imprimé différent/], [{ commission: 1800 }, {}, /signe de la commission/]]) rien(avec(x, y), re); // inventé
});

test('même réservation sur deux lignes ou sous deux biens, même versement sous deux biens : pas de lettre', () => {
  rien(R({ ...BON, recap: [REC('b1', [V1, V('K1', '2031-06-20', '2031-06-22', '2031-06-24', 'p2', 12000, 1800)])] }), /même numéro de réservation/); // inventé
  rien(R({ ...BON, recap: [...BON.recap, REC('b2', [V('K2', '2031-08-20', '2031-08-22', '2031-08-24', 'p9', 9000, 900)])] }), /même réservation sous deux biens/); // inventé
  rien(R({ ...BON, recap: [...BON.recap, REC('b2', [V('K9', '2031-08-20', '2031-08-22', '2031-08-24', 'p2', 9000, 900)])] }), /même versement sous deux biens/); // inventé
});

test('récapitulatif rangé deux fois : compté une fois ; deux documents au même contenu : pas de lettre', () => {
  const r = REC('b1', [V1, V2]); tout({ ...BON, recap: [r, r] }); rien(R({ ...BON, recap: [r, REC('b1', [V1, V2])] }), /même numéro de réservation/);
});

test('crédit rejeté, pas classé avec certitude, sans bien lu ou d\'un autre bien : pas de lettre', () => {
  rien(R({ ...BON, banque: [B1, B2, { ...CR(3, '2031-06-28', -10200), regle: 'autre' }] }), /peut-être rejeté/); // inventé
  for (const x of [{ statut: 'a-prouver' }, { journal_ok: false }, { bien: null }]) rien(R({ ...BON, banque: [B1, { ...B2, ...x }] }), /rapprochement ambigu/);
  const c = R({ ...BON, banque: [B1, { ...B2, bien: 'b2' }] }); rien(c, /introuvable au centime/);
});

test('séjour écrit deux fois, dans la facture et à part : pas de lettre, raison dite sur les deux', () => {
  const c = R({ ...BON, ecrit: [...ECRIT, LS(V1, 15300)] }); rien(c, /séjour écrit deux fois/); assert.equal(c.sans_lettre.raisons.find((r) => /écrit deux fois/.test(r.raison)).lignes, 4); // inventé
});

test('un mois avec facture, un mois sans : chaque séjour suit sa propre ligne', () => {
  const c = R({ ...BON, recap: [REC('b1', [V1, V2, V7])], banque: [B1, B2, B7], ecrit: [...ECRIT, LS(V7, 17000), LB(7, 17000)] }); assert.deepEqual(groupes(c), [ECRIT.map((y) => y[0]).sort(), [LS(V7)[0], LB(7)[0]].sort()]); // inventé
});

test('deux factures du même bien et du même mois : pas de lettre', () => {
  rien(R({ ...BON, fact: [K('d6', '2031-06', 18000, 2700), K('d6b', '2031-06', 12000, 1800)], ecrit: [LF('d6', 15300), LF('d6b', 10200), LB(1, 15300), LB(2, 10200)] }), /deux factures pour le même mois/); // inventé
  tout({ ...BON, fact: [F6, K('d6b', '2031-06', 500, 50, 'b2')] }); // autre bien : ne gêne pas ; inventé
});

test('deuxième facture du mois mise en attente par le vrai lecteur : pas de lettre pour ce mois, raison dite ; les autres mois le sont', () => {
  const S = req('../config/intermediaires.json').sources.find((s) => s.id === BK), ref = Object.keys(S.proprietes)[0], b = S.proprietes[ref];
  const f = (cle, v) => [`x-${cle}`, { ...v, champs: { etiquette: cle } }], doc = (id, commission) => ({ doc: id, id, modifie: null, nom: `${id}.pdf`, faits: [f('periode', { periode_imprimee: '01/06/2031 - 30/06/2031' }), f('hebergement', { reference: ref }), f('date', { date: '2031-07-03' }), f('ventes', { montant: 30000 }), f('commission', { montant: commission })] }); // inventé
  const j = jeuFacture(AN, [doc('d6', 4500), doc('d6b', 4000)], S, { fec: null, jeuFec: null }, new Date('2032-01-05')).jeu[1]; // inventé
  assert.deepEqual([j.lignes.length, j.a_prouver.filter((x) => x.doc).map((x) => [x.doc, x.periode])], [1, [['d6b', '2031-06']]]);
  const o = { ...BON, recap: [REC(b, [V1, V2])], banque: [B1, B2].map((c) => ({ ...c, bien: b })) };
  rien(R({ ...o, jeu: { lignes: j.lignes, a_prouver: j.a_prouver } }), /facture en attente de décision/);
  tout({ ...o, jeu: { lignes: j.lignes, a_prouver: j.a_prouver.filter((x) => !x.doc) } }); // sans le document en attente : lettré
  const a_prouver = [{ doc: 'dz', periode: '2031-06', raison: 'x' }], deux = { fact: [F6, F7], recap: [REC('b1', [V1, V2, V7])], banque: [B1, B2, B7], ecrit: [...ECRIT, ...E7] };
  assert.deepEqual(groupes(R({ ...deux, jeu: { a_prouver } })), [E7.map((y) => y[0]).sort()]); rien(R({ ...deux, jeu: { a_prouver: [{ doc: 'dz', periode: null, raison: 'x' }] } }), /facture en attente de décision/);
  rien(R({ recap: [REC('b1', [V1, V2])], banque: [B1, B2], ecrit: [LS(V1, 15300), LS(V2, 10200), LB(1, 15300), LB(2, 10200)], jeu: { a_prouver } }), /facture en attente de décision/); // inventé
});

test('versement sans numéro, d\'un autre exercice, nul ou négatif : pas de lettre', () => {
  rien(R({ ...BON, recap: [REC('b1', [V1, V('K2', '2031-06-20', '2031-06-22', '2031-06-24', null, 12000, 1800)])] }), /illisible/); // inventé
  rien(R({ ...BON, recap: [REC('b1', [V1, V('K2', '2031-06-20', '2031-06-22', '2030-06-24', 'p2', 12000, 1800)])] }), /hors de l'exercice/); // inventé
  for (const [b, c, re] of [[1800, 1800, /introuvable/], [-12000, 0, /montant du séjour nul ou négatif/]]) rien(R({ ...BON, fact: [K('d6', '2031-06', 18000 + b, 2700 + c)], recap: [REC('b1', [V1, V('K2', '2031-06-20', '2031-06-22', '2031-06-24', 'p2', b, c)])] }), re); // inventé
});

test('banque incomplète, factures d\'une autre version ou illisibles, récapitulatifs non lus, jeu absent : aucun groupe, raison dite', () => {
  rien(R({ ...BON, raisons: ['banque-non-controlee'] }), /banque de l'exercice incomplète/); rien(R({ ...BON, jeu: { version_code: 'x' } }), /autre version/); rien(R({ ...BON, jeu: { lignes: null } }), /illisible/); rien(R({ ...BON, x: { versementsBooking: null } }), /récapitulatifs de versements non lus/); rien(R({ ...BON, x: { jeux: {} } }), /aucun document lu/);
  const c = R({ ...BON, recap: [REC('b1', [['f', null]])] }); assert.deepEqual([c.groupes, c.raisons.map((r) => r.raison), c.sans_lettre], [[], ['calcul impossible'], null]);
  for (const v of versionsMemesMontants('booking')) tout({ ...BON, jeu: { version_code: v } });
});

test('somme du groupe différente de zéro au journal : pas de lettre', () => { rien(R({ ...BON, ecrit: [LF('d6', 25501), LB(1, 15300), LB(2, 10200)] }), /différente de zéro/); }); // inventé

test('autre exercice, ordre changé : mêmes groupes et mêmes lettres ; entrées non modifiées ; personne sans Booking : aucun compte', () => {
  const o = { fact: [F6, F7], recap: [REC('b1', [V1, V2]), REC('b1', [V7])], banque: [B1, B2, B7], ecrit: [...ECRIT, ...E7] }, e = E(o), avant = JSON.stringify(e), r = lettrageLmnp(e); assert.equal(JSON.stringify(e), avant);
  const envers = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [...v].reverse()])), forme = (x) => x.comptes[0].groupes.map((g) => [g.lettre, g.date_versement, [...g.sources].sort()]); assert.deepEqual(forme(lettrageLmnp(E(envers))), forme(r));
  const an = JSON.parse(avant.replaceAll('2031', '2040')); assert.deepEqual(forme(lettrageLmnp(an)), JSON.parse(JSON.stringify(forme(r)).replaceAll('2031', '2040')));
  assert.deepEqual(lettrageLmnp(E()).comptes, []);
});
