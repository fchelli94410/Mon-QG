// Lot A77lg (24/12/2026, étape 77) : lettrage provisoire des comptes 467 d'Airbnb et d'Abritel, rangé à côté du journal.
// Un essai au moins par cas et par panne de docs/lancements/LOT-A77lg.json. Séjours, biens, dates et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { lettrageLmnp, lettreDe } from '../compta/preuves/lettrage-lmnp.js';
import { ecrituresPlateformes } from '../compta/preuves/journal-plateformes.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { VERSION_ABRITEL } from '../compta/faits/abritel.js';
import { VERSION_PAYPAL } from '../compta/faits/paypal.js';

const req = createRequire(import.meta.url), COMPTES = req('../config/journal-entites.json').lmnp.intermediaires, AN = 2031, KA = COMPTES.airbnb, KB = COMPTES.abritel;
const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10), clone = (x) => JSON.parse(JSON.stringify(x));
const cle = (n, d = 'a') => `fait:airbnb:${d.repeat(64)}:o${n}:v`;
/** versement Airbnb : une ligne par net ; faits numérotés dans l'ordre de l'export, le versement d'abord */
const PAY = (date, nets, x = {}) => [{ date, devise: 'EUR', champs: { type: 'Payout', verse: nets.reduce((a, b) => a + b, 0), ...x } }, ...nets.map((net, i) => ({ date, devise: 'EUR', reference: `H${date}${net}${i}`, champs: { type: 'Réservation', statut: 'Ancien voyageur', debut: plus(date, -3), fin: plus(date, -1), revenus_bruts: net + 100, frais_service: 100, montant_ligne: net } }))];
const EXPORT = (v, d) => v.flat().map((x, i) => [cle(i + 1, d), x]);
/** ligne de banque et son classement */
const CR = (rang, date, montant, x = {}) => ({ l: { compte: 'X', releve: 'r', rang, date, montant, libelle: `VIR ${x.regle || 'airbnb'}` }, regle: 'airbnb', bien: null, statut: 'classee', journal_ok: true, ...x });
const PP = (versements, x = {}) => ({ cle: 'jP', valeur: { version_code: VERSION_PAYPAL, complet: true, a_prouver: [], jeu_versements: 'jA', versements, ...x } });
const AB = (n, date, paiement, x = {}) => ({ fait: `f${n}`, bien: 'b1', date, reservation: `R${n}`, brut: paiement + 100, frais: 100, paiement, ...x });
/** journal : [source, montant au 467, compte ?] */
function J(lignes, compte, raisons = []) {
  const ecritures = lignes.map(([source, m, k = compte, origine = 'od']) => ({ source, date: '2031-06-01', piece: source, origine, lignes: [{ compte: k, debit: Math.max(m, 0), credit: Math.max(-m, 0) }, { compte: '999000', debit: Math.max(-m, 0), credit: Math.max(m, 0) }] })), balance = {};
  for (const x of ecritures) for (const y of x.lignes) { const b = balance[y.compte] || (balance[y.compte] = { debit: 0, credit: 0, solde: 0 }); b.debit += y.debit; b.credit += y.credit; b.solde = b.debit - b.credit; }
  return { ecritures, balance, raisons: raisons.map((code) => ({ code })) };
}
const L = (n, m, d) => [`plateforme|${AN}|${cle(n, d)}`, m], B = (rang, m) => [`X|r|${rang}`, -m];
/** entrée complète ; air, abr : jeux ; ecrit : lignes du journal */
function E({ air = null, abr = null, banque = [], paypal = null, autres = [], ecrit = [], raisons = [], jA = {}, jB = {}, x = {} } = {}) {
  return { an: AN, journal: J(ecrit, air ? KA : KB, raisons), comptes: COMPTES, jeux: { airbnb: air && { cle: 'jA', valeur: { version_code: VERSION_AIRBNB, lignes: [], a_prouver: [], ...jA } }, abritel: abr && { cle: 'jB', valeur: { version_code: VERSION_ABRITEL, lignes: abr, a_prouver: [], ...jB } } },
    airbnbPrincipal: air && EXPORT(air), airbnbAutres: autres, paypal, classement: banque.map(({ l, ...c }) => ({ ...c, id: `${l.compte}|${l.releve}|${l.rang}#0`, date: l.date, montant: l.montant })), banque: banque.map((b) => b.l), ...x };
}
const R = (o, k = o.air ? KA : KB) => { const r = lettrageLmnp(E(o)); assert.equal(r.erreur, undefined); return r.comptes.find((c) => c.compte === k); };
const lettres = (c) => c.groupes.map((g) => [g.lettre, g.sources]), dites = (c) => (c.sans_lettre ? c.sans_lettre.raisons : []).map((r) => r.raison).join(' | ');
const sansLettre = (c, re) => { assert.deepEqual(c.groupes, []); assert.match([dites(c), ...c.raisons.map((r) => r.raison)].join(' | '), re); };
const V1 = PAY('2031-05-16', [8500]), C1 = () => CR(1, '2031-05-18', 8500), UN = { air: [V1], banque: [C1()], ecrit: [L(2, 8500), B(1, 8500)] }; // inventé

test('un séjour, un crédit : les deux lignes ensemble, une lettre provisoire, aucune date de lettrage', () => {
  const c = R(UN); assert.deepEqual(lettres(c), [['AA', [L(2)[0], B(1)[0]]]]); assert.deepEqual(c.sans_lettre, { lignes: 0, montant: 0, raisons: [] });
  const r = lettrageLmnp(E(UN)); assert.equal(r.statut, 'provisoire'); assert.match(r.note, /sans date/); assert.deepEqual(Object.keys(c.groupes[0]), ['lettre', 'date_versement', 'sources']);
});

test('plusieurs séjours, un seul crédit : un seul groupe avec toutes ses lignes', () => {
  assert.deepEqual(lettres(R({ air: [PAY('2031-05-16', [5000, 3500])], banque: [C1()], ecrit: [L(2, 5000), L(3, 3500), B(1, 8500)] })), [['AA', [L(2)[0], L(3)[0], B(1)[0]]]]); // inventé
});

test('deux versements du même montant dans les mêmes jours, deux crédits : un seul groupe, aucun appariement choisi', () => {
  const c = R({ air: [V1, PAY('2031-05-17', [8500])], banque: [C1(), CR(2, '2031-05-19', 8500)], ecrit: [L(2, 8500), L(4, 8500), B(1, 8500), B(2, 8500)] }); // inventé
  assert.equal(c.groupes.length, 1); assert.equal(c.groupes[0].sources.length, 4); assert.equal(c.sans_lettre.lignes, 0);
});

test('versement reçu sur PayPal : groupe avec l\'écriture PayPal ; relevé incomplet ou d\'un autre export : pas de lettre', () => {
  const recu = { fait: cle(1), recu: 'r1', date: '2031-05-16', montant: 8500 }, o = { air: [V1], paypal: PP([recu]), ecrit: [L(2, 8500), [`plateforme-paypal|${AN}|r1`, -8500]] }; // inventé
  assert.deepEqual(lettres(R(o)), [['AA', [L(2)[0], `plateforme-paypal|${AN}|r1`]]]);
  for (const x of [{ complet: false }, { jeu_versements: 'autre' }, { version_code: 'x' }]) sansLettre(R({ ...o, paypal: PP([recu], x) }), /introuvable au centime/);
  // trouvé aussi en banque : aucun des deux
  sansLettre(R({ ...o, banque: [C1()], ecrit: [...o.ecrit, B(1, 8500)] }), /sur PayPal et en banque/); // inventé
});

test('ligne du versement écartée du journal : pas de lettre, même si le crédit a le bon montant', () => {
  const c = R({ air: [PAY('2031-05-16', [5000, 3500])], banque: [C1()], ecrit: [L(2, 5000), B(1, 8500)] }); sansLettre(c, /ligne du versement absente du journal/); assert.deepEqual([c.sans_lettre.lignes, c.sans_lettre.montant], [2, -3500]); // inventé
});

test('séjour d\'un autre profil : retrouvé par la clé du fait, seulement sur le même compte ; écrit deux fois : pas de lettre', () => {
  const b = [EXPORT([PAY('2031-06-16', [7000])], 'b')], s = `autre-profil|${AN}|${cle(2, 'b')}`, banque = [C1(), CR(2, '2031-06-18', 7000)], ecrit = (k) => [L(2, 8500), B(1, 8500), [s, 7000, k], B(2, 7000)]; // inventé
  assert.deepEqual(lettres(R({ air: [V1], autres: b, banque, ecrit: ecrit(KA) })).map((g) => g[0]), ['AA', 'AB']);
  const c = R({ air: [V1], autres: b, banque, ecrit: ecrit(KB) }); assert.deepEqual(lettres(c).map((g) => g[0]), ['AA']); assert.match(dites(c), /absente du journal sur ce compte/);
  const d = R({ air: [V1], autres: b, banque, ecrit: [...ecrit(KA), L(2, 7000, 'b')] }); assert.equal(d.groupes.length, 1); assert.match(dites(d), /écrite deux fois/); // inventé
});

test('crédits d\'un centime sans versement et à-nouveau : sans lettre, comptés et sommés ; leur somme est le solde du compte', () => {
  const c = R({ ...UN, banque: [C1(), CR(2, '2031-02-01', 1), CR(3, '2031-02-02', 1)], ecrit: [...UN.ecrit, B(2, 1), B(3, 1), [`ouverture-${AN}`, 40, KA, 'ouverture']] });
  assert.equal(c.groupes.length, 1); assert.deepEqual([c.sans_lettre.lignes, c.sans_lettre.montant], [3, 38]); assert.match(dites(c), /aucun versement imprimé en face \| à-nouveau/);
});

test('versement de fin décembre crédité en janvier : sans lettre dans l\'exercice', () => {
  sansLettre(R({ air: [PAY('2031-12-30', [8500])], banque: [CR(1, '2032-01-02', 8500)], ecrit: [L(2, 8500)] }), /paiement absent du journal/); // inventé
  sansLettre(R({ air: [PAY('2031-12-30', [8500])], ecrit: [L(2, 8500)] }), /introuvable/); // inventé
});

test('même montant sans lien imprimé : jamais lettrées ensemble', () => {
  // crédit hors du délai du versement, puis crédit classé ailleurs
  sansLettre(R({ ...UN, banque: [CR(1, '2031-09-18', 8500)] }), /introuvable au centime/); // inventé
  sansLettre(R({ ...UN, banque: [{ ...C1(), regle: 'autre' }] }), /introuvable au centime/);
  const c = R({ ...UN, ecrit: [...UN.ecrit, ['od-1', 300], ['od-2', -300]] }); assert.equal(c.groupes.length, 1); assert.equal(c.sans_lettre.lignes, 2);
});

test('somme différente de zéro au journal : pas de lettre, raison dite', () => {
  sansLettre(R({ ...UN, ecrit: [L(2, 8400), B(1, 8500)] }), /différente de zéro/); sansLettre(R({ ...UN, ecrit: [L(2, 8500), B(1, 4000)] }), /différente de zéro/); // inventé
});

test('paiement ambigu, rejeté, versement illisible ou différent de ses lignes : la raison de la règle de paiement', () => {
  sansLettre(R({ ...UN, air: [V1, PAY('2031-05-17', [8500])], ecrit: [...UN.ecrit, L(4, 8500)] }), /ambigu/); // inventé
  sansLettre(R({ ...UN, banque: [{ ...C1(), statut: 'a-prouver' }] }), /ambigu/);
  sansLettre(R({ ...UN, banque: [C1(), CR(2, '2031-05-25', -8500)], ecrit: [...UN.ecrit, B(2, -8500)] }), /rejeté/); // inventé
  sansLettre(R({ ...UN, air: [PAY('2031-05-16', [8500], { verse: 8600 })] }), /somme de ses lignes/); sansLettre(R({ ...UN, air: [PAY('2031-05-16', [8500], { illisible: 'montant' })] }), /illisible/); // inventé
});

test('ligne prise par deux groupes ou source en double au journal : aucun des groupes concernés, jamais deux lettres', () => {
  // le même fait dans deux versements d'Abritel
  const abr = [AB(1, '2031-06-01', 500), AB(1, '2031-07-01', 500)], banque = [CR(1, '2031-06-02', 500, { regle: 'abritel', bien: 'b1' }), CR(2, '2031-07-02', 500, { regle: 'abritel', bien: 'b1' })]; // inventé
  sansLettre(R({ abr, banque, ecrit: [['plateforme|2031|f1', 500], B(1, 500), B(2, 500)] }), /prise par deux groupes/);
  sansLettre(R({ ...UN, ecrit: [L(2, 8500), L(2, 8500), B(1, 8500)] }), /en double au journal/); // inventé
});

test('Abritel : crédit de son bien = lettre ; d\'un autre bien ou sans bien lu = pas de lettre', () => {
  const abr = [AB(1, '2031-06-01', 500), AB(2, '2031-06-01', 200)], ecrit = [['plateforme|2031|f1', 500], ['plateforme|2031|f2', 200], B(1, 700)], c = (bien) => R({ abr, ecrit, banque: [CR(1, '2031-06-02', 700, { regle: 'abritel', bien })] });
  assert.deepEqual(lettres(c('b1')), [['AA', ['plateforme|2031|f1', 'plateforme|2031|f2', 'X|r|1']]]);
  sansLettre(c('b2'), /introuvable/); sansLettre(c(null), /ambigu/);
});

test('Abritel : somme reprise dans un versement, sans séjour connu : ce versement reste sans lettre, un autre versement payé garde la sienne', () => {
  const abr = [AB(1, '2031-06-01', 500), AB(2, '2031-06-01', -200, { brut: -200, frais: 0 }), AB(3, '2031-08-01', 900)], b = (r, d, m) => CR(r, d, m, { regle: 'abritel', bien: 'b1' });
  const c = R({ abr, banque: [b(1, '2031-06-02', 300), b(2, '2031-08-02', 900)], ecrit: [['plateforme|2031|f1', 500], B(1, 300), ['plateforme|2031|f3', 900], B(2, 900)] });
  assert.deepEqual(lettres(c), [['AA', ['plateforme|2031|f3', 'X|r|2']]]); assert.match(dites(c), /absente du journal/); assert.equal(c.sans_lettre.montant, 200);
});

test('Abritel : une seule ligne à prouver dans le jeu = aucune lettre, même au montant exact', () => {
  sansLettre(R({ abr: [AB(1, '2031-06-01', 500)], jB: { a_prouver: [{ fait: 'z', raison: 'date de paiement absente' }] }, banque: [CR(1, '2031-06-02', 500, { regle: 'abritel', bien: 'b1' })], ecrit: [['plateforme|2031|f1', 500], B(1, 500)] }), /lignes à prouver dans le jeu/);
});

test('lettres : AA à ZZ, puis trois caractères, sans doublon', () => {
  assert.deepEqual([0, 1, 25, 26, 675, 676, 677, 676 + 17575, 676 + 17576].map(lettreDe), ['AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA', 'AAB', 'ZZZ', 'AAAA']);
  assert.equal(new Set(Array.from({ length: 3000 }, (_, i) => lettreDe(i))).size, 3000);
});

test('autre ordre, autres clés d\'export, deuxième passage : mêmes groupes et mêmes lettres ; entrées non modifiées', () => {
  const air = [PAY('2031-05-16', [8500]), PAY('2031-05-16', [6000]), PAY('2031-03-10', [4000])], banque = [C1(), CR(2, '2031-05-18', 6000), CR(3, '2031-03-11', 4000)], ecrit = (d) => [L(2, 8500, d), L(4, 6000, d), L(6, 4000, d), B(1, 8500), B(2, 6000), B(3, 4000)].map(([s, m], i) => [s, m, KA, i < 3 ? 'od' : 'banque']); // inventé
  const e = E({ air, banque, ecrit: ecrit('a') }), avant = clone(e), r = lettrageLmnp(e); assert.deepEqual(clone(e), avant); assert.deepEqual(lettrageLmnp(e), r);
  const trie = (x) => x.comptes[0].groupes.map((g) => [g.lettre, g.date_versement, [...g.sources].sort()]);
  const z = clone(e); z.journal.ecritures.reverse(); z.banque.reverse(); z.classement.reverse(); assert.deepEqual(trie(lettrageLmnp(z)), trie(r)); assert.equal(trie(r)[0][1], '2031-03-10');
  const n = E({ air, banque, ecrit: ecrit('c') }); n.airbnbPrincipal = EXPORT(air, 'c'); for (const x of n.journal.ecritures) x.piece = x.piece.replace(cle(0, 'c').slice(0, 76), 'P'); const m = clone(e); for (const x of m.journal.ecritures) x.piece = x.piece.replace(cle(0, 'a').slice(0, 76), 'P');
  const credits = (x) => lettrageLmnp(x).comptes[0].groupes.map((g) => [g.lettre, g.sources.at(-1)]); assert.deepEqual(credits(n), credits(m)); assert.equal(credits(n).length, 3);
});

test('autre exercice, autre personne : année et comptes viennent de l\'entrée', () => {
  const texte = JSON.stringify(E(UN)).replaceAll('2031', '2032').replaceAll(KA, '467999'), e = { ...JSON.parse(texte), an: 2032 }, c = lettrageLmnp(e).comptes.find((x) => x.compte === '467999'); assert.equal(c.groupes.length, 1); assert.match(c.groupes[0].sources[0], /^plateforme\|2032\|/);
});

test('banque incomplète, export absent, illisible, d\'une autre version, autre profil non lu : aucun groupe, raison dite, lignes comptées', () => {
  for (const code of ['banque-non-controlee', 'releve-manquant-ou-en-double', 'classement-non-fourni', 'classement-en-double', 'lignes-en-double']) sansLettre(R({ ...UN, raisons: [code] }), /banque de l'exercice incomplète/);
  assert.equal(R({ ...UN, raisons: ['lignes-a-prouver'] }).groupes.length, 1);
  for (const [o, re] of [[{ jA: { version_code: 'x' } }, /autre version/], [{ jA: { lignes: null } }, /illisible/], [{ x: { airbnbPrincipal: null } }, /non lus/], [{ autres: null }, /autre profil/], [{ autres: [[]] }, /autre profil/], [{ x: { classement: null } }, /banque/]]) { const c = R({ ...UN, ...o }); sansLettre(c, re); assert.equal(c.sans_lettre.lignes, 2); }
  const e = E(UN); e.jeux.airbnb = null; sansLettre(lettrageLmnp(e).comptes[0], /aucun document lu/);
});

test('personne sans plateforme : aucun compte, aucune réserve ; gérants : « pas encore lettré » ; conciergerie ou Booking sans facture lue : dit', () => {
  assert.deepEqual(lettrageLmnp(E()).comptes, []); assert.deepEqual(lettrageLmnp({ ...E(), comptes: null }).comptes, []);
  const autres = Object.entries(COMPTES).filter(([f]) => !['airbnb', 'abritel'].includes(f)); assert.ok(autres.length);
  for (const [famille, compte] of autres) { const c = lettrageLmnp(E({ ecrit: [['s1', 500, compte], ['s2', -500, compte]] })).comptes.find((x) => x.compte === compte); assert.deepEqual([c.groupes, c.sans_lettre.lignes], [[], 2]); assert.ok(c.raisons.some((r) => r.famille === famille && r.raison === (/^booking/.test(famille) ? 'aucun document lu' : /^(cleerz|conciergerie)/.test(famille) ? 'factures de la conciergerie non lues' : 'pas encore lettré'))); }
});

test('panne : entrée de forme inattendue = « calcul impossible », jamais une exception', () => {
  assert.equal(lettrageLmnp({}).erreur, 'calcul impossible'); assert.equal(lettrageLmnp({ journal: null }).erreur, 'calcul impossible');
  const c = R({ ...UN, x: { airbnbPrincipal: [[cle(1), null]] } }); assert.deepEqual([c.groupes, c.sans_lettre], [[], null]); assert.match(c.raisons[0].raison, /calcul impossible/);
  const e = E(UN); e.journal.balance[KA].solde += 1; assert.equal(lettrageLmnp(e).comptes[0].raisons[0].raison, 'calcul impossible', 'lignes sans lettre différentes du solde');
});

test('chaîne réelle : le journal écrit par les modules du lot précédent (banque, PayPal) se lettre sans être modifié ; crédit en banque écrit une seule fois', () => {
  const LMNP = req('../config/journal-entites.json').lmnp, nom = Object.keys(req('../config/plan-comptable-lmnp.json').recettes)[0], principal = EXPORT([PAY('2031-05-16', [8500]), PAY('2031-06-16', [6000]), PAY('2031-07-16', [4000])]), lus = principal.filter(([, v]) => v.champs.type !== 'Payout'); // inventé
  const l = { compte: 'A', releve: 'r1', rang: 1, date: '2031-05-18', montant: 8500, libelle: 'VIR AIRBNB' }, id = 'A|r1|1#0', u = { id, compte: 'A', date: l.date, date_achat: null, montant: l.montant, regle: 'airbnb', type: 'intermediaire', pcg: null, bien: null, statut: 'classee', raison: null, journal_ok: true, pieces: [] }; // inventé
  const jeux = { airbnb: { cle: 'jA', valeur: { version_code: VERSION_AIRBNB, a_prouver: [], lignes: lus.map(([fait, v]) => ({ fait, bien: 'b1', date: v.champs.fin, reservation: v.reference, type: 'Réservation', brut: v.champs.revenus_bruts, frais: v.champs.frais_service })) } }, abritel: null };
  const paypal = PP([{ fait: cle(3), recu: 'r2', date: '2031-06-16', montant: 6000 }]), commun = { an: AN, jeux, airbnbPrincipal: principal, airbnbAutres: [], paypal, classement: [u], banque: [l] }; // inventé
  const od = ecrituresPlateformes({ ...commun, comptes: COMPTES, exploitant: LMNP.exploitant, biensConnus: [{ id: 'b1', nom, type: 'bien' }], liasseFraiche: true, sejoursARecevoir: { an: AN, sejours: [], causes: [] }, od: [], piecesDebits: [], ouvertures: [], faits: new Map(principal), taxeTva: null,
    nuits: { cle: 'jN', valeur: { entrees: { airbnb: 'jA', abritel: [] }, biens: [{ bien: 'b1', mois: [{ reservations: lus.map(([, v]) => ({ plateforme: 'airbnb', code: v.reference, arrivee: v.champs.debut, depart: v.champs.fin })) }] }] } } }).od;
  const releves = [{ compte: 'A', banque: 'A', solde_ouverture: 0, solde_31_12: 8500, releves: [] }]; // inventé
  const j = journalLmnp({ an: AN, banque: [l], classement: [u], cfgClassement: { prets: [], quotesParts: {}, regles: [{ id: 'airbnb', sens: 'credit', categorie: { type: 'intermediaire', source: 'airbnb' } }] }, cfg: { ...LMNP, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'A' } } }, verdicts: { ok: true, sha: 'x', parLigne: new Map() }, releves, od: [], odPlateformes: od, biensConnus: [{ id: 'b1', nom, type: 'bien' }], biensQuotePart: [], pieces: [], tableaux: [], lus: {}, ouvertures: [] });
  assert.equal(j.erreur, undefined); const avant = clone(j), sain = { ...j, raisons: j.raisons.filter((r) => !['releves-non-fournis', 'banque-non-controlee', 'releve-manquant-ou-en-double', 'compte-sans-releve'].includes(r.code)) };
  const c = lettrageLmnp({ ...commun, journal: sain, comptes: COMPTES }).comptes.find((x) => x.compte === KA);
  assert.deepEqual(lettres(c), [['AA', [L(2)[0], 'A|r1|1']], ['AB', [L(4)[0], `plateforme-paypal|${AN}|r2`]]]); assert.deepEqual([c.sans_lettre.lignes, c.sans_lettre.montant], [1, 4000]); assert.match(dites(c), /introuvable au centime/); // inventé
  assert.equal(c.sans_lettre.montant, j.balance[KA].solde); assert.deepEqual(clone(j), avant); assert.ok(j.ecritures.every((x) => !('lettre' in x) && x.lignes.every((y) => !('lettre' in y))));
});
