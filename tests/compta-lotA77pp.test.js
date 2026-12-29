// Lot A77pp (24/12/2026, étape 77) : versements Airbnb reçus sur le compte PayPal de l'exploitant, une écriture par reçu (108 contre 467).
// Un essai au moins par cas de docs/lancements/LOT-A77pp.json. Séjours, biens, dates et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresPlateformes } from '../compta/preuves/journal-plateformes.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { VERSION_PAYPAL } from '../compta/faits/paypal.js';
import { VERSION_TAXE_TVA } from '../compta/faits/taxe-tva.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, PLAN = req('../config/plan-comptable-lmnp.json'), AN = 2031;
const N1 = Object.keys(PLAN.recettes)[0], KA = LMNP.intermediaires.airbnb, X = LMNP.exploitant, BK = 'booking-saint-maurice';
const DELAI = req('../config/intermediaires.json').sources.find((s) => s.id === 'airbnb').banque.apresJours;
const cle = (n, d = 'a') => `fait:airbnb:${d.repeat(64)}:o${n}:v`;
/** versement et ses lignes ; ligne : [code, début, fin, brut, frais] */
const PAY = (date, lignes, verse = lignes.reduce((t, l) => t + l[3] - l[4], 0)) => [{ date, devise: 'EUR', champs: { type: 'Payout', verse } }, ...lignes.map(([code, debut, fin, brut, frais]) => ({ date, devise: 'EUR', reference: code, champs: { type: 'Réservation', statut: 'Ancien voyageur', debut, fin, revenus_bruts: brut, frais_service: frais, montant_ligne: brut - frais } }))];
const EXPORT = (v, d) => v.flat().map((x, i) => [cle(i + 1, d), x]);
const CR = (date, montant, x = {}) => ({ id: `X|${date}|${montant}#0`, compte: 'X', date, montant, regle: 'airbnb', type: 'intermediaire', pcg: null, bien: null, statut: 'classee', journal_ok: true, ...x });
const H1 = ['H1', '2031-05-12', '2031-05-15', 10000, 1500], H2 = ['H2', '2031-06-12', '2031-06-15', 7000, 1000]; // inventé
const P1 = PAY('2031-05-16', [H1]), P2 = PAY('2031-06-16', [H2]); // faits 1-2 et 3-4 de l'export
const RECU = (n, montant, date = '2031-05-16', recu = `r${n}`) => ({ fait: cle(n), recu, date, montant });
const PP = (versements, x = {}) => ({ cle: 'jP', valeur: { version_code: VERSION_PAYPAL, complet: true, a_prouver: [], jeu_versements: 'jA', versements, ...x } });
const R1 = RECU(1, 8500), R2 = RECU(3, 6000, '2031-06-17'); // inventé
function E({ air = [P1, P2], banque = [], paypal = PP([R1, R2]), autres = [], x = {} } = {}) {
  const principal = EXPORT(air), lus = principal.filter(([, v]) => v.champs.type !== 'Payout');
  const lignes = lus.map(([fait, v]) => ({ fait, bien: 'b1', date: v.champs.fin, reservation: v.reference, type: v.champs.type, brut: v.champs.revenus_bruts, frais: v.champs.frais_service }));
  const sejours = lus.map(([, v]) => ({ plateforme: 'airbnb', code: v.reference, arrivee: v.champs.debut, depart: v.champs.fin }));
  return { an: AN, comptes: LMNP.intermediaires, exploitant: X, biensConnus: [{ id: 'b1', nom: N1, type: 'bien' }], liasseFraiche: true, sejoursARecevoir: { an: AN, sejours: [], causes: [] }, od: [], piecesDebits: [], ouvertures: [],
    jeux: { airbnb: { cle: 'jA', valeur: { version_code: VERSION_AIRBNB, lignes, a_prouver: [] } }, abritel: null, [BK]: null }, nuits: { cle: 'jN', valeur: { entrees: { airbnb: 'jA', abritel: [] }, biens: [{ bien: 'b1', mois: [{ reservations: sejours }] }] } }, faits: new Map(principal),
    classement: banque, banque: [], airbnbPrincipal: principal, airbnbAutres: autres, paypal, taxeTva: { cle: 'jT', valeur: { version_code: VERSION_TAXE_TVA, a_prouver_706: [], taxe_dans_706: [], cles_jeux: { airbnb: 'jA' }, taxe_sejour: [{ bien: 'b1', plateforme: 'airbnb', statut: 'plateforme' }] } }, ...x };
}
const R = (o) => { const r = ecrituresPlateformes(E(o)); assert.equal(r.erreur, undefined); return r; };
const recus = (r) => r.od.filter((o) => o.source.startsWith('plateforme-paypal|')), fam = (r) => r.familles.find((f) => f.famille === 'airbnb');
const reste = (r) => r.od.flatMap((o) => o.lignes).filter((l) => l.compte === KA).reduce((t, l) => t + l.debit - l.credit, 0);
const rien = (r, re) => { assert.equal(recus(r).length, 0); assert.equal(fam(r).etat, 'incomplete'); assert.match(fam(r).raisons.join(' | '), re); };
const ecarte = (r, source) => r.ecartees.filter((e) => e.source === source).map((e) => e.raison).join(' | ');
const loyers = (r) => r.od.filter((o) => o.source.startsWith('plateforme|')).length;

test('un reçu relié et contrôlé : 108 au débit, 467 au crédit, à la date et pour le montant du reçu ; le 467 est soldé, loyers inchangés', () => {
  const r = R(), [a, b] = recus(r);
  assert.deepEqual(a.lignes, [{ compte: X, debit: 8500, credit: 0, statut: 'reliee', raison: null }, { compte: KA, debit: 0, credit: 8500, statut: 'reliee', raison: null }]); // inventé
  assert.deepEqual([a.date, a.piece, a.source, a.statut], ['2031-05-16', 'r1', `plateforme-paypal|${AN}|r1`, 'reliee']); assert.equal(b.date, '2031-06-17'); assert.deepEqual([a.pieceDate, b.pieceDate], ['2031-05-16', '2031-06-17']); /* lot dates-papiers-2 : date imprimée du reçu */
  assert.equal(reste(r), 0); assert.equal(fam(r).etat, 'complete'); assert.equal(loyers(r), 2);
  assert.deepEqual(fam(r).paypal, { recus: 2, montant: 14500, relies: 2, ecartes: 0, a_prouver: 0 }); // inventé
  assert.ok(r.od.filter((o) => /^plateforme-paypal/.test(o.source)).every((o) => o.lignes.every((l) => !/^[67]/.test(l.compte))));
});

test('autre personne, autre exercice : comptes et année viennent de l\'entrée, jamais du code', () => {
  const an = AN + 1, plus = (x) => JSON.parse(JSON.stringify(x).replaceAll(`${AN}-`, `${an}-`)), e = E(), r = ecrituresPlateformes({ ...plus({ ...e, faits: null }), an, faits: new Map(plus([...e.faits])), sejoursARecevoir: { an, sejours: [], causes: [] }, comptes: { ...LMNP.intermediaires, airbnb: '467999' }, exploitant: '101999' });
  assert.deepEqual(recus(r).map((o) => [o.date, o.source, o.lignes[0].compte, o.lignes[1].compte, o.statut]), [[`${an}-05-16`, `plateforme-paypal|${an}|r1`, '101999', '467999', 'reliee'], [`${an}-06-17`, `plateforme-paypal|${an}|r3`, '101999', '467999', 'reliee']]);
});

test('une écriture par reçu, jamais une somme : deux jumeaux du même jour donnent deux écritures, acceptées par le journal', () => {
  const air = [P1, PAY('2031-05-16', [['H3', '2031-05-10', '2031-05-12', 10000, 1500]])], r = R({ air, paypal: PP([R1, RECU(3, 8500)]) }); // inventé
  assert.deepEqual(recus(r).map((o) => [o.source, o.lignes[1].credit]), [[`plateforme-paypal|${AN}|r1`, 8500], [`plateforme-paypal|${AN}|r3`, 8500]]); // inventé
  const j = journalLmnp({ an: AN, banque: [], classement: [], cfgClassement: { prets: [], quotesParts: {}, regles: [] }, cfg: { ...LMNP, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'Banque A' } } }, verdicts: {}, releves: [], od: [], odPlateformes: r.od, biensQuotePart: [], tableaux: [], lus: {}, ouvertures: [] });
  assert.equal(j.erreur, undefined); assert.deepEqual(j.listes.refusees, []); assert.equal(j.balance[KA].solde, 0); assert.equal(j.balance[X].solde, 17000); // inventé
  assert.deepEqual([...new Set(recus(r).map((o) => [o.journal, o.journalLib].join(' ')))], [[LMNP.journal_intermediaires.code, LMNP.journal_intermediaires.lib].join(' ')]); // lot A77n : reçus PayPal au journal des intermédiaires
});

test('versement trouvé aussi en banque : jamais écrit une deuxième fois, quel que soit l\'autre doute', () => {
  const banque = [CR('2031-05-18', 8500)], double = /sur PayPal et en banque/; // inventé
  let r = R({ banque }); assert.deepEqual(recus(r).map((o) => o.piece), ['r3']); assert.match(ecarte(r, 'r1'), double); assert.equal(fam(r).etat, 'incomplete'); assert.equal(reste(r), 8500); // inventé
  // crédit pas classé avec certitude : il compte quand même
  r = R({ banque: [CR('2031-05-18', 8500, { statut: 'a-prouver', journal_ok: false })] }); assert.match(ecarte(r, 'r1'), double); // inventé
  r = R({ banque, paypal: PP([R1, R2], { complet: false }) }); assert.match(ecarte(r, 'r1'), double);
  r = R({ banque, air: [PAY('2031-05-16', [H1, ['H4', '2031-05-10', '2031-05-11', 300, 0]], 8500), PAY('2031-06-16', [H2])], paypal: PP([R1, RECU(4, 6000, '2031-06-17')]) }); assert.match(ecarte(r, 'r1'), double); assert.deepEqual(recus(r).map((o) => o.piece), ['r4']); // inventé
  r = R({ banque, air: [[P1[0]], P2], paypal: PP([R1]) }); assert.match(ecarte(r, 'r1'), double);
  const illisible = PAY('2031-05-16', [H1]); illisible[0].champs.illisible = 'devise'; r = R({ banque, air: [illisible], paypal: PP([R1]) }); assert.match(ecarte(r, 'r1'), double); assert.equal(recus(r).length, 0);
  // jumeau que rien ne paie : le crédit de banque peut payer l'un ou l'autre, rien n'est écrit
  r = R({ banque, air: [P1, PAY('2031-05-17', [['H3', '2031-05-10', '2031-05-12', 10000, 1500]])], paypal: PP([R1]) }); assert.match(ecarte(r, 'r1'), double); assert.equal(recus(r).length, 0); // inventé
  for (const [n, oui] of [[0, true], [DELAI, true], [DELAI + 1, false]]) { const d = new Date(Date.parse('2031-05-16') + n * 864e5).toISOString().slice(0, 10); assert.equal(double.test(ecarte(R({ banque: [CR(d, 8500)] }), 'r1')), oui); } // inventé
});

test('virement de PayPal vers la banque, classé comme virement ou opération privée : le 467 n\'est crédité qu\'une fois', () => {
  assert.ok(req('../config/classement.json').regles.some((x) => x.id === 'paypal-compte' && !(x.categorie && x.categorie.source === 'airbnb')));
  const r = R({ banque: [CR('2031-05-18', 8500, { regle: 'paypal-compte', type: 'piece', statut: 'piece-attendue' })] }); assert.equal(recus(r).length, 2); assert.equal(reste(r), 0); // inventé
});

test('reçu ou versement non relié : pas écrit, compté, famille incomplète ; les reliés restent « à prouver »', () => {
  const r = R({ paypal: PP([R1], { complet: false, a_prouver: [{ fait: 'r9', raison: 'aucun versement Airbnb du même montant à cette date' }, { fait: cle(3), raison: 'pas retrouvé' }] }) });
  assert.deepEqual(recus(r).map((o) => o.piece), ['r1']); assert.match(fam(r).raisons.join(' | '), /à prouver dans le relevé PayPal : 2/); assert.equal(fam(r).paypal.a_prouver, 2); assert.equal(reste(r), 6000); // inventé
});

test('relevé PayPal incomplet : écritures « à prouver » avec la raison, jamais reliées', () => {
  const r = R({ paypal: PP([R1, R2], { complet: false, a_prouver: [{ fait: null, raison: 'relevé partiel' }] }) }); assert.equal(recus(r).length, 2);
  for (const o of recus(r)) { assert.equal(o.statut, 'a-prouver'); for (const l of o.lignes) { assert.equal(l.statut, 'a-prouver'); assert.equal(l.raison, 'relevé PayPal incomplet'); } } assert.equal(fam(r).paypal.relies, 0);
});

test('montant du reçu différent du versement : pas écrit, listé', () => {
  const r = R({ paypal: PP([RECU(1, 8499), R2]) }); assert.deepEqual(recus(r).map((o) => o.piece), ['r3']); assert.match(ecarte(r, 'r1'), /différent du versement/); assert.equal(fam(r).etat, 'incomplete'); // inventé
});

test('versement différent de la somme de ses lignes, jumeau impayé ou versement de l\'exercice d\'avant : argent arrivé, écrit, « à prouver »', () => {
  let r = R({ air: [PAY('2031-05-16', [H1], 8400)], paypal: PP([RECU(1, 8400)]) }); assert.equal(recus(r)[0].statut, 'a-prouver'); assert.match(recus(r)[0].lignes[0].raison, /somme de ses lignes/); // inventé
  r = R({ air: [P1, PAY('2031-05-17', [['H3', '2031-05-10', '2031-05-12', 10000, 1500]])], paypal: PP([R1]) }); assert.equal(recus(r)[0].statut, 'a-prouver'); assert.match(recus(r)[0].lignes[1].raison, /ambigu/); // inventé
  r = R({ air: [PAY('2030-12-30', [['H0', '2030-12-20', '2030-12-22', 10000, 1500]])], paypal: PP([RECU(1, 8500, '2031-01-02')]) }); assert.equal(recus(r)[0].statut, 'a-prouver'); assert.match(recus(r)[0].lignes[1].raison, /hors de l'exercice/); // inventé
});

test('double, versement inconnu, sans référence, sans date, autre année, avant le versement, après le délai : pas écrits, listés ; les autres écrits', () => {
  const cas = [[[R1, { ...R1, recu: 'r7' }], /en double/], [[R1, { ...RECU(3, 6000, '2031-06-17'), recu: 'r1' }], /en double/], [[RECU(99, 8500)], /absent de l'export/, 'r99'], [[{ ...R1, recu: null }], /sans référence/, cle(1)], [[null], /sans référence/, '?'], // inventé
    [[{ ...R1, date: null }], /sans date ou d'un autre exercice/], [[{ ...R1, date: '2032-01-02' }], /sans date ou d'un autre exercice/], [[{ ...R1, date: '2031-05-15' }], /hors du délai/], [[{ ...R1, date: '2031-06-30' }], /hors du délai/]];
  for (const [versements, re, source = 'r1'] of cas) { const r = R({ paypal: PP(versements) }); assert.equal(recus(r).length, 0); assert.match(ecarte(r, source), re); assert.equal(loyers(r), 2); const avec = R({ paypal: PP([...versements.filter((v) => !v || v.fait !== cle(3)), R2]) }); if (!versements.some((v) => v && v.fait === cle(3))) assert.deepEqual(recus(avec).map((o) => o.piece), ['r3']); }
  const flou = PAY('2031-05-16', [H1]); flou[0] = { ...flou[0], date: null }; assert.match(ecarte(R({ air: [flou], paypal: PP([R1]) }), 'r1'), /banque non contrôlée/);
});

test('versement avec une ligne écartée : reçu écrit en entier, le montant écarté reste visible au 467', () => {
  const r = R({ air: [PAY('2031-05-16', [H1, ['H0', '2030-12-20', '2031-01-01', 3000, 0]])], paypal: PP([RECU(1, 11500)]) }); // inventé
  assert.equal(recus(r)[0].lignes[1].credit, 11500); assert.equal(reste(r), -3000); assert.match(ecarte(r, cle(3)), /exercice précédent/); // inventé
});

test('pas de relevé PayPal : même journal qu\'avant, aucune réserve nouvelle', () => {
  const r = R({ paypal: null }); assert.equal(recus(r).length, 0); assert.equal('paypal' in fam(r), false); assert.equal(fam(r).etat, 'complete'); assert.deepEqual(fam(r).raisons, []);
});

test('relevé d\'une autre version, d\'un autre export ou illisible : rien d\'écrit, raison dite, loyers gardés', () => {
  for (const [p, re] of [[PP([R1], { version_code: 'vieux' }), /autre version/], [PP([R1], { jeu_versements: 'autre' }), /autre export/], [PP('x'), /illisible/], [PP([R1], { a_prouver: null }), /illisible/], [{ cle: 'jP', valeur: null }, /illisible/], [{}, /illisible/]]) { const r = R({ paypal: p }); rien(r, re); assert.equal(loyers(r), 2); }
  const x = { ...R1 }; Object.defineProperty(x, 'recu', { get: () => { throw new Error('panne'); } }); const r = R({ paypal: PP([x]) }); rien(r, /illisible/); assert.equal(loyers(r), 2);
});

test('famille refusée, export principal ou autre profil non lu, compte de l\'exploitant absent : aucun reçu écrit', () => {
  const r = R({ x: { liasseFraiche: false } }); assert.equal(r.od.length, 0); assert.equal(fam(r).etat, 'refusee');
  rien(R({ x: { airbnbPrincipal: null } }), /non lus/); rien(R({ x: { airbnbPrincipal: [] } }), /non lus/); rien(R({ autres: null }), /autre profil non lus/); rien(R({ autres: [null] }), /autre profil non lus/);
  for (const exploitant of [undefined, null, '', '108?']) rien(R({ x: { exploitant } }), /exploitant absent/);
});

test('dépense sans justificatif tranchée par l\'utilisateur, du même montant qu\'un reçu : gardée « à trancher », jamais une charge en double', () => {
  const l = { compte: 'A', releve: 'r1', rang: 1, date: '2031-07-01', montant: -8500, libelle: 'ARTISAN' }, cfg = { ...LMNP, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'A' } } }, id = 'A|r1|1#0'; // inventé
  const u = { id, compte: 'A', date: l.date, date_achat: null, montant: l.montant, regle: 'piece', type: 'piece', pcg: null, bien: null, statut: 'piece-attendue', raison: 'pièce attendue : aucune', journal_ok: true, pieces: [] };
  const decision = { compte: 'A', date: l.date, date_achat: null, montant: l.montant, libelle: 'ARTISAN', choix: 'compter', bien: 'b1', nature: 'fournitures', annee_charge: AN, le: '2032-01-02T10:00:00.000Z' };
  const j = (odPlateformes) => journalLmnp({ an: AN, banque: [l], classement: [u], cfgClassement: { prets: [], quotesParts: {}, regles: [{ id: 'piece', sens: 'debit', categorie: { type: 'piece' } }] }, cfg, verdicts: { ok: true, sha: 'x', parLigne: new Map([[id, [{ ligne: id, verdict: 'a-prouver', raison: 'aucune pièce', pieces: [] }]]]) }, releves: [],
    od: [], odPlateformes, biensConnus: [{ id: 'b1', nom: N1, type: 'bien' }], biensQuotePart: [], pieces: [], tableaux: [], lus: {}, ouvertures: [{ compte: '213000', debit: 5000, credit: 0 }, { compte: X, debit: 0, credit: 5000 }], decisions: { [id]: decision }, libelles: { [id]: 'ARTISAN' } }); // inventé
  const od = R().od, avec = j(od), sans = j(od.filter((o) => !o.source.startsWith('plateforme-paypal|')));
  assert.equal(sans.balance['606300'].solde, 8500); assert.deepEqual(sans.sans_justificatif.refusees, []); // inventé
  assert.deepEqual(avec.sans_justificatif.refusees, [{ ligne: id, code: 'deja-en-charge-possible' }]); assert.equal(avec.balance[cfg.attente].solde, 8500); assert.equal(avec.balance['606300'], undefined); // inventé
});

test('compte 626200 : intitulé général, sans nom de bien ; numéro et classement inchangés', () => {
  const l = PLAN.charges.regles.filter((x) => x.compte === '626200'); assert.equal(l.length, 1); assert.equal(l[0].lib, 'INTERNET, TELEPHONE'); assert.equal(l[0].categorie, 'Internet');
});
