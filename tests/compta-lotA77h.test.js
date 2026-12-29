// Lot A77h (action 77, 23/12/2026) : loyers bruts et commissions des plateformes dans le journal LMNP, lus dans les jeux de faits.
// Écrit avant le code ; un test au moins par cas de docs/lancements/LOT-A77h.json. Séjours, biens et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { VERSION_PLATEFORMES, ecrituresPlateformes, restesIntermediaires } from '../compta/preuves/journal-plateformes.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { comparerFec } from '../compta/preuves/fec-comptes.js';
import { VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { VERSION_ABRITEL } from '../compta/faits/abritel.js';
import { VERSION_TAXE_TVA } from '../compta/faits/taxe-tva.js';
import { lecteurFacture } from '../compta/faits/factures.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, PLAN = req('../config/plan-comptable-lmnp.json').recettes, AN = 2031;
const [N1, N2] = Object.keys(PLAN), C1 = PLAN[N1].compte, C2 = PLAN[N2].compte, V_BK = lecteurFacture('booking').version;
const BIENS = [{ id: 'b1', nom: N1, type: 'bien' }, { id: 'b2', nom: N2, type: 'bien' }];
// lignes des jeux : [fait, code, brut, frais, début, fin, x]
const A = (fait, brut, frais, x = {}) => ({ fait, bien: 'b1', mois: '2031-03', date: '2031-03-08', reservation: `R${fait}`, type: 'Réservation', brut, frais, ...x });
const B = (fait, brut, frais, x = {}) => ({ fait, bien: 'b2', mois: '2031-04', date: '2031-04-02', reservation: `R${fait}`, brut, frais, paiement: brut - (frais || 0), ...x });
const K = (doc, ventes, commission, x = {}) => ({ doc, bien: 'b1', periode: '2031-12', date: '2032-01-03', montants: { ventes, commission }, montant: ventes, faits: [], ...x });
const FA = (l, x = {}) => [l.fait, { champs: { montant_ligne: l.brut - (l.frais || 0), colonnes_taxe: 'taxes_sejour', taxes_sejour: null, debut: '2031-03-05', fin: '2031-03-08', ...x } }];
const FB = (l, x = {}) => [l.fait, { champs: { statut: 'Réservée', colonnes_taxe: 'impots_retenus', impots_retenus: 0, arrivee: '1 avril 2031', depart: '4 avril 2031', ...x } }];
const S = (plateforme, code, arrivee, depart, bien = 'b1') => ({ plateforme, code, arrivee, depart, bien });
const sejourDe = (pf) => (l) => S(pf, l.reservation, pf === 'airbnb' ? '2031-03-05' : '2031-04-01', pf === 'airbnb' ? '2031-03-08' : '2031-04-04', l.bien);
/** entrée complète ; o : airbnb, abritel, booking (lignes), sejours, faits, x (champs remplacés) */
function E({ airbnb = [], abritel = [], booking = [], sejours, faits, ...x } = {}) {
  const sj = sejours || [...airbnb.map(sejourDe('airbnb')), ...abritel.map(sejourDe('abritel'))], parBien = [...new Set(sj.map((s) => s.bien))].map((bien) => ({ bien, mois: [{ reservations: sj.filter((s) => s.bien === bien).map(({ bien: _b, ...s }) => s) }] }));
  return { an: AN, comptes: LMNP.intermediaires, biensConnus: BIENS, liasseFraiche: true, sejoursARecevoir: { an: AN, sejours: [], causes: [] }, od: [], classement: [], banque: [], piecesDebits: [], ouvertures: [], taxeTva: { cle: 'jT', valeur: { version_code: VERSION_TAXE_TVA, a_prouver_706: [], taxe_dans_706: [], cles_jeux: { abritel: 'jB' }, taxe_sejour: [{ bien: 'b2', plateforme: 'abritel', statut: 'plateforme' }] } }, // lot A26j-3
    jeux: { airbnb: { cle: 'jA', valeur: { version_code: VERSION_AIRBNB, lignes: airbnb, a_prouver: [] } }, abritel: { cle: 'jB', valeur: { version_code: VERSION_ABRITEL, lignes: abritel, a_prouver: [] } },
      'booking-saint-maurice': { cle: 'jK', valeur: { version_code: V_BK, lignes: booking, a_prouver: [], docs: booking.map((l) => ({ id: `id-${l.doc}`, doc: l.doc })) } } },
    nuits: { cle: 'jN', valeur: { entrees: { airbnb: 'jA', abritel: ['jB'] }, biens: parBien } }, faits: new Map(faits || [...airbnb.map((l) => FA(l)), ...abritel.map((l) => FB(l))]), ...x };
}
const F = (o) => ecrituresPlateformes(E(o));
const fam = (r, id) => { const l = r.familles.filter((f) => f.famille === id); assert.equal(l.length, 1); return l[0]; };
const BK = 'booking-saint-maurice', [kA, kB, kK] = ['airbnb', 'abritel', BK].map((x) => LMNP.intermediaires[x]);
const jambes = (r) => r.od.map((o) => o.lignes.map((l) => [l.compte, l.debit, l.credit]));
const raison = (r) => r.od[0].lignes[0].raison;
const refuse = (r, re) => { assert.equal(r.erreur, undefined); assert.deepEqual(r.od, []); assert.match([...r.ecartees.map((x) => x.raison), ...r.familles.flatMap((f) => f.raisons)].join(' | '), re); };

test('réservation Airbnb : 467 net, 622620 commission, loyer brut du bien, à la fin du séjour, à prouver', () => {
  const r = F({ airbnb: [A('a', 10000, 1500)] }), o = r.od[0]; assert.deepEqual(jambes(r), [[[kA, 8500, 0], ['622620', 1500, 0], [C1, 0, 10000]]]); assert.equal(o.date, '2031-03-08');
  for (const l of o.lignes) assert.equal(l.statut, 'a-prouver'); assert.match(raison(r), /à rapprocher de la banque/); const f = fam(r, 'airbnb'); assert.deepEqual([f.lignes, f.brut, f.ecrites, f.brut_ecrit, f.ecartees, f.brut_ecarte], [1, 10000, 1, 10000, 0, 0]);
});

test('signes : régularisation négative, brut négatif avec frais, frais négatifs, frais supérieurs au brut, brut nul ; tout à zéro : rien', () => {
  const un = (b, f, x) => jambes(F({ airbnb: [A('a', b, f, x)] }))[0];
  assert.deepEqual(un(-6000, null, { type: 'Régularisation de la résolution' }), [[kA, 0, 6000], [C1, 6000, 0]]);
  assert.deepEqual(un(-6000, 900), [[kA, 0, 6900], ['622620', 900, 0], [C1, 6000, 0]]); assert.deepEqual(un(5000, -700), [[kA, 5700, 0], ['622620', 0, 700], [C1, 0, 5000]]);
  assert.deepEqual(un(1000, 1500), [[kA, 0, 500], ['622620', 1500, 0], [C1, 0, 1000]]); assert.deepEqual(un(0, 300), [[kA, 0, 300], ['622620', 300, 0]]);
  assert.deepEqual(un(5000, 5000), [['622620', 5000, 0], [C1, 0, 5000]]); refuse(F({ airbnb: [A('a', 0, 0)] }), /nuls/);
});

test('frais à zéro : pas de commission ; frais absents sur une réservation : écartée', () => {
  assert.deepEqual(jambes(F({ airbnb: [A('a', 9000, 0)] })), [[[kA, 9000, 0], [C1, 0, 9000]]]); refuse(F({ airbnb: [A('a', 9000, null)] }), /frais absents/); refuse(F({ abritel: [B('b', 9000, null)] }), /frais absents/);
});

test('Abritel : date de paiement ; brut moins frais différent du paiement : écartée', () => {
  const r = F({ abritel: [B('b', 8000, 800)] }); assert.deepEqual(jambes(r), [[[kB, 7200, 0], ['622620', 800, 0], [C2, 0, 8000]]]); assert.equal(r.od[0].date, '2031-04-02'); refuse(F({ abritel: [B('b', 8000, 800, { paiement: 7100 })] }), /paiement/);
});

test('Booking : dernier jour du mois de la période, facture de décembre datée de janvier en décembre, réserves, jamais complète', () => {
  const r = F({ booking: [K('d1', 20000, 3000)] }); assert.deepEqual(jambes(r), [[[kK, 17000, 0], ['622620', 3000, 0], [C1, 0, 20000]]]); assert.equal(r.od[0].date, '2031-12-31'); assert.match(raison(r), /retenue.*non prouvée.*taxe non lue/); assert.equal(fam(r, BK).etat, 'incomplete');
  assert.equal(F({ booking: [K('d1', 20000, 3000, { periode: '2031-02' })] }).od[0].date, '2031-02-28');
});

test('Booking : facture reliée à un débit écartée ; pièce Booking reliée ailleurs, pièces non lues : famille refusée ; document non unique : écartée', () => {
  refuse(F({ booking: [K('d1', 200, 30)], piecesDebits: [{ cle: 'id-d1#1', vendeur: 'Booking.com' }] }), /double compte non exclu/); refuse(F({ booking: [K('d1', 200, 30)], piecesDebits: [{ cle: 'autre#1', vendeur: 'BOOKING.COM B.V.' }] }), /reliée à un débit/);
  assert.equal(F({ booking: [K('d1', 200, 30)], piecesDebits: [{ cle: 'autre#1', vendeur: 'Zorglub' }] }).od.length, 1); refuse(F({ booking: [K('d1', 200, 30)], piecesDebits: null }), /pièces reliées non lues/);
  const e = E({ booking: [K('d1', 200, 30)] }); e.jeux[BK].valeur.docs.push({ id: 'copie', doc: 'd1' }); refuse(ecrituresPlateformes(e), /document/); refuse(F({ booking: [K('d1', 200, 30)], piecesDebits: [{ cle: 'autre#1', vendeur: null }] }), /reliée à un débit/);
});

test('418 : le même séjour jamais écrit deux fois ; autre fait de réservation écarté ; régularisation écrite ; 418 non écrit : dit', () => {
  const s = { plateforme: 'airbnb', code: 'Ra', fait: 'a', cle: undefined }, od = [{ source: `regul-418-recevoir-${AN}-airbnb-Ra` }], sejoursARecevoir = { an: AN, sejours: [s] }, l = A('a', 10000, 1500);
  refuse(F({ airbnb: [l], sejoursARecevoir, od }), /déjà au 418/); refuse(F({ airbnb: [l], sejoursARecevoir, od: [] }), /418 .*non écrit/); refuse(F({ airbnb: [{ ...l, fait: 'z' }], sejoursARecevoir, od }), /même réservation/);
  assert.equal(F({ airbnb: [A('z', -500, null, { type: 'Régularisation de la résolution', reservation: 'Ra' })], sejoursARecevoir, od }).od.length, 1);
});

test('origine : jeu « nuits » d\'un autre export, liasse périmée, séjours à recevoir absents : Airbnb et Abritel refusés, Booking écrit', () => {
  const o = { airbnb: [A('a', 10000, 1500)], abritel: [B('b', 8000, 800)], booking: [K('d1', 200, 30)] }, e = E(o); e.nuits.valeur.entrees = { airbnb: 'ancien', abritel: ['ancien'] };
  for (const r of [ecrituresPlateformes(e), F({ ...o, nuits: null }), F({ ...o, liasseFraiche: false }), F({ ...o, od: null }), F({ ...o, sejoursARecevoir: null }), F({ ...o, sejoursARecevoir: { an: AN, sejours: [], causes: [], erreur: 'x' } }), F({ ...o, sejoursARecevoir: { an: 2030, sejours: [] } })]) {
    assert.deepEqual(r.familles.map((f) => [f.famille, f.etat]), [['airbnb', 'refusee'], ['abritel', 'refusee'], [BK, 'incomplete']]); assert.equal(r.od.length, 1);
  }
});

test('séjours à cheval : versé avant et fini après = produit manquant ; début ou fin hors exercice = réserve ; inconnu du jeu nuits = réserve', () => {
  let f = fam(F({ sejours: [S('airbnb', 'X', '2031-12-28', '2032-01-03')] }), 'airbnb'); assert.equal(f.etat, 'incomplete'); assert.deepEqual(f.produit_manquant.map((s) => s.code), ['X']);
  f = fam(F({ sejours: [S('airbnb', 'X', '2031-12-28', '2032-01-03')], sejoursARecevoir: { an: AN, causes: [], sejours: [{ plateforme: 'airbnb', code: 'X', fait: 'x' }] }, od: [{ source: `regul-418-recevoir-${AN}-airbnb-X` }] }), 'airbnb'); assert.deepEqual(f.produit_manquant, []); assert.equal(f.etat, 'complete');
  for (const [a, d] of [['2030-12-30', '2031-01-04'], ['2031-12-30', '2032-01-04']]) { const r = F({ abritel: [B('b', 8000, 800)], sejours: [S('abritel', 'Rb', a, d, 'b2')] }); assert.match(raison(r), /nuits d'un autre exercice/); assert.equal(fam(r, 'abritel').etat, 'incomplete'); assert.equal(fam(r, 'abritel').brut_a_cheval, 8000); }
  const r = F({ airbnb: [A('a', 10000, 1500)], sejours: [] }); assert.match(raison(r), /dates du séjour non lues/); assert.equal(fam(r, 'airbnb').etat, 'incomplete'); assert.equal(fam(F({ airbnb: [A('a', 10000, 1500)] }), 'airbnb').etat, 'complete');
});

test('Booking à cheval : réserve sur la facture du mois de départ ; séjour sans facture : produit manquant', () => {
  const r = F({ booking: [K('d1', 200, 30, { periode: '2031-01' })], sejours: [S('booking', 'Y', '2030-12-31', '2031-01-02'), S('booking', 'Z', '2031-05-01', '2031-05-03')] }); assert.match(raison(r), /nuits d'un autre exercice/); assert.deepEqual(fam(r, BK).produit_manquant.map((s) => s.code), ['Z']);
});

test('séjour entièrement de l\'exercice précédent : écarté ; ligne à prouver du jeu : famille incomplète ; à-nouveaux absents ou créance ouverte : dits', () => {
  refuse(F({ abritel: [B('b', 8000, 800)], sejours: [S('abritel', 'Rb', '2030-12-20', '2030-12-28', 'b2')] }), /exercice précédent/); const l = B('b', 8000, 800); refuse(F({ abritel: [l], sejours: [], faits: [FB(l, { arrivee: '20 décembre 2030', depart: '28 décembre 2030' })] }), /exercice précédent/);
  const l1 = A('a', 1000, 0); refuse(F({ airbnb: [l1], sejours: [], faits: [FA(l1, { debut: '2030-12-30', fin: '2031-01-01' })] }), /exercice précédent/);
  const e = E({ airbnb: [A('a', 1000, 0)] }); e.jeux.airbnb.valeur.a_prouver = [{}, {}]; assert.match(fam(ecrituresPlateformes(e), 'airbnb').raisons.join(), /à prouver.* : 2/); assert.equal(fam(ecrituresPlateformes(e), 'airbnb').etat, 'incomplete');
  for (const ouvertures of [null, ...['411000', '418100', '467050'].map((compte) => [{ compte, debit: 500, credit: 0 }])]) assert.match(fam(F({ airbnb: [A('a', 1000, 0)], ouvertures }), 'airbnb').raisons.join(), /à-nouveaux/);
});

test('jeu absent, d\'une autre version, illisible : famille absente ou refusée, les autres restent ; jamais une exception', () => {
  for (const [j, etat] of [[null, 'absente'], [{ cle: 'jA', valeur: { version_code: 'vieux', lignes: [], a_prouver: [] } }, 'refusee'], [{ cle: 'jA', valeur: { version_code: VERSION_AIRBNB } }, 'refusee'], [{ cle: 'jA', valeur: { version_code: VERSION_AIRBNB, lignes: [null], a_prouver: [] } }, 'refusee'], ['x', 'refusee']]) {
    const e = E({ abritel: [B('b', 8000, 800)] }); e.jeux.airbnb = j; const r = ecrituresPlateformes(e); assert.equal(fam(r, 'airbnb').etat, etat); assert.equal(r.od.length, 1);
  }
  for (const x of [null, {}, { an: AN }, { ...E({ airbnb: [A('a', 1, 0)] }), biensConnus: null, faits: null }]) assert.deepEqual(ecrituresPlateformes(/** @type {any} */ (x)).od, []);
});

test('bien inconnu, montant non entier, date hors exercice, fait en double : écartés ; deux faits différents : deux écritures', () => {
  for (const x of [{ bien: 'b9' }, { bien: null }]) refuse(F({ airbnb: [A('a', 1000, 0, x)] }), /bien sans compte/); refuse(F({ airbnb: [A('a', 10.5, 0)] }), /montant illisible/); refuse(F({ airbnb: [A('a', 1000, 0, { date: '2032-01-02' })] }), /hors de l'exercice/); refuse(F({ booking: [K('d1', 200, 30, { periode: 'x' })] }), /hors de l'exercice/);
  refuse(F({ airbnb: [A('a', 1000, 0), A('a', 1000, 0)] }), /en double/); assert.equal(F({ airbnb: [A('a', 1000, 0, { reservation: 'R' }), A('b', 1000, 0, { reservation: 'R' })], sejours: [S('airbnb', 'R', '2031-03-05', '2031-03-08')] }).od.length, 2);
  const f = fam(F({ airbnb: [A('a', 1000, 0), A('b', 700, 0, { bien: 'b9' })] }), 'airbnb'); assert.deepEqual([f.lignes, f.brut, f.ecrites, f.brut_ecrit, f.ecartees, f.brut_ecarte], [2, 1700, 1, 1000, 1, 700]); assert.equal(f.etat, 'incomplete');
});

test('Airbnb : montant de la ligne différent ou fait introuvable : écartée ; montant non imprimé : réserve', () => {
  const l = A('a', 10000, 1500); refuse(F({ airbnb: [l], faits: [FA(l, { montant_ligne: 8400 })] }), /montant de la ligne/); refuse(F({ airbnb: [l], faits: [] }), /fait introuvable/);
  const r = F({ airbnb: [l], faits: [FA(l, { montant_ligne: null })] }); assert.match(raison(r), /non imprimé/); assert.equal(r.od.length, 1);
});

test('taxe de séjour non nulle ou illisible : réserve, famille incomplète ; versement de résolution : nature non lue', () => {
  const l = A('a', 10000, 1500), b = B('b', 8000, 800); for (const x of [{ taxes_sejour: 250 }, { taxe_illisible: 'taxes_sejour' }]) { const r = F({ airbnb: [l], faits: [FA(l, x)] }); assert.match(raison(r), /taxe de séjour peut-être/); assert.equal(fam(r, 'airbnb').etat, 'incomplete'); }
  for (const n of [90, 0]) assert.match(raison(F({ abritel: [b], faits: [FB(b, { impots_retenus: n })], taxeTva: null })), /taxe de séjour peut-être/); assert.doesNotMatch(raison(F({ airbnb: [l] })), /taxe/); assert.match(raison(F({ airbnb: [A('a', 3000, null, { type: 'Versement de résolution' })] })), /loyer ou indemnité/);
});

test('crédit de plateforme déjà classé en recette 706 : famille refusée', () => {
  const banque = [{ compte: 'A', releve: 'r', rang: 1, date: '2031-03-10', montant: 8500, libelle: 'VIR AIRBNB PAYMENTS' }], u = (pcg) => [{ id: 'A|r|1#0', montant: 8500, pcg }]; // libellé inventé
  refuse(F({ airbnb: [A('a', 10000, 1500)], banque, classement: u('706500') }), /deux fois/); assert.equal(F({ airbnb: [A('a', 10000, 1500)], banque, classement: u(null) }).od.length, 1); assert.equal(F({ abritel: [B('b', 8000, 800)], banque, classement: u('706500') }).od.length, 1);
});

test('A77tx : TVA des commissions : la phrase suit ce que le module de TVA écrit (Booking) et ne juge pas (Airbnb, Abritel) ; partage par nuits reste dit, honoraires de la conciergerie annuelle dits par leur famille (lot conciergerie-annuelle-1) ; mêmes phrases en erreur', () => {
  const a = req('../config/taxe-tva.json').tva.autoliquidation, dites = F().non_calculees; assert.deepEqual(a.non_juges, ['airbnb', 'abritel']); assert.ok(a.factures.every((x) => /booking/i.test(x.jeu)));
  assert.deepEqual(dites, ['partage par nuits : ni pour une facture Booking du mois (séjour commencé avant la clôture et compris dans la facture du mois suivant)']); // lot listes-fixes-1 : TVA dite par tva_commissions, séjour à cheval par produits-constates-avance ; lot conciergerie-annuelle-1 : facture annuelle dite par sa famille (journal-conciergerie.js)
  const x = ecrituresPlateformes(/** @type {any} */ (null)); assert.ok(x.erreur); assert.deepEqual(x.non_calculees, dites); assert.equal(VERSION_PLATEFORMES, 'journal-plateformes-14');
});

test('ce que le lot ne fait pas est dit : partage par nuits Booking ; conciergerie annuelle dite par sa famille (lot conciergerie-annuelle-1) ; TVA des commissions hors de cette liste, dite par sa famille (lot listes-fixes-1)', () => {
  const r = F(); for (const re of [/nuits/, /Booking/]) assert.ok(r.non_calculees.some((x) => re.test(x)), String(re)); assert.ok(!r.non_calculees.some((x) => /conciergerie/.test(x)), 'lot conciergerie-annuelle-1 : facture annuelle dite par sa famille'); assert.ok(!r.non_calculees.some((x) => /TVA/.test(x)), 'lot listes-fixes-1 : TVA dite par tva_commissions'); assert.deepEqual(r.familles.map((f) => f.famille), ['airbnb', 'abritel', BK]);
});

test('journal et FEC : écriture ajoutée à part des écritures de fin d\'année, équilibre, reste du 467, écarts à 0, aucun compte prouvé en plus', () => {
  const CFG = { ...LMNP, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'A' } } }, l = { compte: 'A', releve: 'r1', rang: 1, date: '2031-03-10', montant: 8000, libelle: 'AIRBNB' };
  const cl = [{ id: 'A|r1|1#0', compte: 'A', date: l.date, date_achat: null, montant: 8000, regle: 'p', type: 'intermediaire', pcg: null, bien: null, statut: 'classee', journal_ok: true }], cg = { prets: [], quotesParts: {}, regles: [{ id: 'p', categorie: { type: 'intermediaire', source: 'airbnb' } }] };
  const jr = (odPlateformes, od = []) => journalLmnp({ an: AN, banque: [l], classement: cl, cfgClassement: cg, cfg: CFG, ouvertures: null, biensQuotePart: ['b1'], od, odPlateformes }), od = F({ airbnb: [A('a', 10000, 1500)] }).od, a = jr(od), b = jr([]);
  assert.equal(a.ecritures.length, b.ecritures.length + 1); assert.equal(a.controles.equilibre, true); assert.equal(a.balance[C1].solde, -10000); assert.equal(a.balance[kA].solde, 500); assert.deepEqual(a.balance['512910'], b.balance['512910']);
  assert.ok(jr(od, null).raisons.some((x) => x.code === 'ecritures-de-fin-d-annee-non-fournies')); assert.ok(!a.raisons.some((x) => x.code === 'ecritures-de-fin-d-annee-non-fournies'));
  const fec = [[C1, -8500], ['108000', 8500]].map(([compte, m]) => ({ cle: `H-${compte}`, journal: 'HA', ecriture: '1', date: '2031-12-31', compte, libelle: 'X', debit: Math.max(m, 0), credit: Math.max(-m, 0) }));
  const c = (j) => comparerFec({ an: AN, cfg: CFG, journal: j, fec, causes: null, biensQuotePart: ['b1'] }), x = c(a), y = c(b); assert.equal(x.erreur, undefined); assert.equal(x.comptes.reduce((s, k) => s + k.ecart.solde, 0), 0); assert.ok(x.compteurs.prouves <= y.compteurs.prouves);
});

test('restes des comptes 467 : solde, causes possibles, un compte pour deux biens dit, jamais compensés', () => {
  const r = restesIntermediaires({ airbnb: '467050', abritel: '467060', poulet: '467030' }, { 467050: { solde: -300 }, 467030: { solde: 200 } }, [{ famille: 'airbnb', etat: 'incomplete', biens: ['b1', 'b2'] }, { famille: 'abritel', etat: 'refusee', biens: [] }]);
  assert.deepEqual(r.map((x) => [x.famille, x.solde]), [['airbnb', -300], ['abritel', 0], ['poulet', 200]]); assert.ok(r[0].causes.some((c) => /non suivi/.test(c)) && r[0].causes.some((c) => /sert à 2 biens/.test(c))); assert.deepEqual(r[1].causes, []); assert.match(r[2].causes.join(), /pas encore écrits/);
});

// Relecture du lot (23/12/2026) : chaque constat devient un test
test('séjour versé en plusieurs fois, dont après la clôture (cause du 418) : famille incomplète, dite', () => {
  const cause = { cause: 'séjour versé en plusieurs fois', plateforme: 'abritel', codes: ['Rb'], incomplet: true }, o = { abritel: [B('b', 8000, 800)] };
  const f = (causes) => fam(F({ ...o, sejoursARecevoir: { an: AN, sejours: [], causes } }), 'abritel'); assert.equal(f([]).etat, 'complete'); assert.equal(f([cause]).etat, 'incomplete'); assert.match(f([cause]).raisons.join(), /après la clôture.* : 1/); assert.equal(f([{ ...cause, plateforme: 'airbnb' }]).etat, 'complete'); assert.equal(f([{ ...cause, incomplet: false }]).etat, 'complete');
  // causes sans numéro de séjour, ou sans plateforme : dites aussi ; cause d'un bien seul (autre plateforme, location directe) : pas la famille
  for (const c of [{ cause: 'x', plateforme: 'abritel', incomplet: true }, { cause: 'x', incomplet: true }]) assert.equal(f([c]).etat, 'incomplete'); assert.equal(f([{ cause: 'x', bien: 'b2', incomplet: true }]).etat, 'complete'); assert.equal(f('illisible').etat, 'incomplete'); assert.equal(f([null]).etat, 'complete');
});

test('séjour douteux du jeu nuits, ou même numéro avec d\'autres dates : réserve « dates contradictoires », famille incomplète', () => {
  const l = A('a', 10000, 1500), s = S('airbnb', 'Ra', '2031-01-01', '2031-01-04'); for (const sejours of [[{ ...s, douteux: true }], [s, { ...s, arrivee: '2030-12-29' }], [s, { ...s, depart: '2031-01-05' }], [s, { ...s, bien: 'b2' }]]) { const r = F({ airbnb: [l], sejours }); assert.match(raison(r), /contradictoires/); assert.equal(fam(r, 'airbnb').etat, 'incomplete'); }
});

test('nom d\'un bien écrit de deux façons (tiret, accents) : un seul bien compté', () => {
  const biensConnus = [{ id: 'saintzorg', nom: N1, type: 'bien' }]; assert.deepEqual(fam(F({ airbnb: [A('a', 1000, 0, { bien: 'saint-zorg' })], sejours: [S('airbnb', 'Ra', '2031-03-05', '2031-03-08', 'saintzorg')], biensConnus }), 'airbnb').biens, ['saintzorg']);
});

test('une seule ligne écartée, séjour écrit par une autre ligne : famille quand même incomplète ; une régularisation seule ne couvre pas un séjour', () => {
  const s = [S('airbnb', 'R', '2031-03-05', '2031-03-08')], f = fam(F({ airbnb: [A('a', 1000, 0, { reservation: 'R' }), A('b', 700, null, { reservation: 'R' })], sejours: s }), 'airbnb'); assert.equal(f.etat, 'incomplete'); assert.ok(f.raisons.some((x) => /écartées/.test(x)));
  assert.deepEqual(fam(F({ airbnb: [A('a', -1000, null, { reservation: 'R', type: 'Régularisation de la résolution' })], sejours: s }), 'airbnb').produit_manquant.map((x) => x.code), ['R']);
});

test('crédit reconnu par la règle de classement seule (autre nom de la plateforme) et classé en 706 : famille refusée', () => {
  refuse(F({ abritel: [B('b', 8000, 800)], banque: [{ compte: 'A', releve: 'r', rang: 1, date: '2031-04-02', montant: 7200, libelle: 'VIR VRBO' }], classement: [{ id: 'A|r|1#0', montant: 7200, pcg: '706500' }] }), /deux fois/);
});

test('bornes : départ le 1er janvier suivant = séjour de l\'exercice sans réserve ; séjours d\'une autre année jamais listés ; bien en double dans la configuration : écarté', () => {
  const un = (a, d) => fam(F({ abritel: [B('b', 8000, 800)], sejours: [S('abritel', 'Rb', a, d, 'b2')] }), 'abritel'); assert.equal(un('2031-12-28', '2032-01-01').etat, 'complete'); assert.equal(un('2031-12-28', '2032-01-02').etat, 'incomplete');
  assert.deepEqual(fam(F({ sejours: [S('abritel', 'X', '2030-12-20', '2031-01-01'), S('abritel', 'Y', '2032-01-01', '2032-01-05')] }), 'abritel').produit_manquant, []);
  refuse(F({ airbnb: [A('a', 1000, 0)], biensConnus: [...BIENS, BIENS[0]] }), /bien sans compte/);
});

test('Booking : à cheval sur la clôture = produit manquant ; le séjour d\'un autre bien ne touche pas la facture', () => {
  const o = { booking: [K('d1', 200, 30, { periode: '2031-01' })] }; assert.deepEqual(fam(F({ booking: [K('d1', 200, 30)], sejours: [S('booking', 'Y', '2031-12-28', '2032-01-03')] }), BK).produit_manquant.map((s) => s.code), ['Y']);
  const r = F({ ...o, sejours: [S('booking', 'Y', '2030-12-31', '2031-01-02', 'b2')] }); assert.doesNotMatch(raison(r), /autre exercice/); assert.deepEqual(fam(r, BK).produit_manquant.map((s) => s.code), ['Y']);
});

test('bien à part privée : loyer entier et commission entière', () => { // la clé ne vise que les charges communes
  const CFG = { ...LMNP, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'A' } } }, j = journalLmnp({ an: AN, banque: [], classement: [], cfgClassement: { regles: [], prets: [], quotesParts: { b1: { num: 1, den: 3, source: 'x' } } }, cfg: CFG, ouvertures: null, biensQuotePart: ['b1', N1], od: [], odPlateformes: F({ airbnb: [A('a', 10000, 1500)] }).od });
  assert.equal(j.balance[C1].solde, -10000); assert.equal(j.balance['622620'].solde, 1500);
});

test('séjour absent du jeu nuits : dates du fait lues ; exercice suivant : écarté ; à cheval : réserve et brut à cheval', () => {
  const l = B('b', 8000, 800), avec = (arrivee, depart) => F({ abritel: [l], sejours: [], faits: [FB(l, { arrivee, depart })] }); refuse(avec('10 janvier 2032', '14 janvier 2032'), /exercice suivant/); refuse(avec('1 janvier 2032', '4 janvier 2032'), /exercice suivant/);
  for (const r of [avec('30 décembre 2031', '4 janvier 2032'), avec('30 décembre 2030', '4 janvier 2031')]) { assert.match(raison(r), /nuits d'un autre exercice/); assert.equal(fam(r, 'abritel').brut_a_cheval, 8000); }
  assert.doesNotMatch(raison(avec('1 avril 2031', '4 avril 2031')), /autre exercice/); refuse(F({ abritel: [l], sejours: [S('abritel', 'Rb', '2032-01-02', '2032-01-05', 'b2')] }), /exercice suivant/);
});

test('ligne Abritel négative seule : ne couvre pas le séjour ; séjour douteux vu hors exercice par une version : dit', () => {
  const s = [S('abritel', 'Rb', '2031-04-01', '2031-04-04', 'b2')]; assert.deepEqual(fam(F({ abritel: [B('b', -8000, 0)], sejours: s }), 'abritel').produit_manquant.map((x) => x.code), ['Rb']);
  const f = fam(F({ sejours: [S('abritel', 'X', '2030-12-20', '2030-12-28', 'b2'), S('abritel', 'X', '2030-12-20', '2031-01-04', 'b2')] }), 'abritel'); assert.deepEqual(f.produit_manquant.map((x) => x.code), ['X']); assert.equal(f.etat, 'incomplete');
});
