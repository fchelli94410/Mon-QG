// Lot A77lc (24/12/2026, étape 77) : facture mensuelle de la conciergerie lettrée avec le paiement qui la prouve.
// Un essai au moins par cas et par panne de docs/lancements/LOT-A77lc.json. Montants (centimes), dates, noms et comptes inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresConciergerie } from '../compta/preuves/journal-conciergerie.js';
import { lettrageLmnp } from '../compta/preuves/lettrage-lmnp.js';
import { virementsLettres } from '../compta/preuves/lettrage-statut.js';
import { VERSION_ABRITEL } from '../compta/faits/abritel.js';

const req = createRequire(import.meta.url), CP = req('../config/journal-entites.json').lmnp.comptes_pieces;
const ID = 'cleerz-courbevoie', C467 = '467010', AN = 2031, clone = (x) => JSON.parse(JSON.stringify(x));
const sha = (n) => String(n).repeat(64).slice(0, 64), doc = (n) => `doc:${sha(n)}:cleerz-v1`, SRC = (n) => `conciergerie|${AN}|${doc(n)}`;
const eur = (c) => `${Math.trunc(c / 100)},${String(c % 100).padStart(2, '0')} €`;
/** facture imprimée : un service, et un achat facultatif */
const texte = (service, achat = 0) => { const r = (nom, m) => `  ${nom}      2 unités     ${eur(m / 2)}     ${eur(m)}     Aucune     ${eur(m)}`, t = service + achat, E = '  Services      Base    Montant    Total HT    TVA (%)    Total TTC'; return { texte: ['Détail conciergerie de tête', E, r('Prestations de conciergerie', service), ...(achat ? [r('Lampe', achat)] : []), '\fDétails TVA          Récapitulatif', `Taux   Montant TVA   Base HT     Total HT   ${eur(t)}`, `20%    ${eur(1)}   ${eur(1)}    Total TVA   ${eur(0)}`, `             Total TTC   ${eur(t)}`].join('\n'), complet: true, tronque: false, origine: 'texte' }; };
/** [n, mois, service, achat] */
const F = (n, mois, service, achat = 0) => ({ n, l: { doc: doc(n), faits: [], bien: 'courbevoie', periode: `${AN}-${mois}`, date: `${AN}-${mois}-28`, montants: { ttc: service + achat, commission: 10, encaisse: 99999 }, montant: 99999 }, t: texte(service, achat) }); // inventé
const P = (rang, date, montant, x = {}, id = `BA|r|${rang}`) => [{ compte: 'BA', releve: 'r', rang, libelle: 'VIR CLEERZ', date, montant }, { id, date, montant, type: 'intermediaire', statut: 'classee', regle: 'cleerz', pcg: null, bien: null, ...x }];
const MARS = F(3, '03', 4000), AVRIL = F(4, '04', 2600), PM = P(1, `${AN}-04-05`, -4000), PA = P(2, `${AN}-05-06`, -2600); // inventé
const conc = (fs, ps, x = {}) => ecrituresConciergerie({ an: AN, comptes: { [ID]: C467 }, comptesPieces: CP, biensConnus: [{ id: 'courbevoie', nom: 'Courbevoie', type: 'bien' }], biensQuotePart: [], od: [], classement: ps.map((p) => p[1]), banque: ps.map((p) => p[0]), piecesReliees: [], ouvertures: [],
  jeux: { [ID]: { cle: 'k', valeur: { version_code: 'cleerz-v1', lignes: fs.map((f) => f.l), docs: fs.map((f) => ({ id: `f${f.n}`, doc: f.l.doc })), a_prouver: [] } } }, textes: Object.fromEntries(fs.map((f) => [sha(f.n), f.t])),
  pieces: fs.map((f) => ({ cle: `f${f.n}#1`, empreinte_fichier: sha(f.n), domaine: 'lmnp', type: 'facture', theme: 'conciergerie', bien: 'courbevoie', bien_du_dossier: 'courbevoie', vendeur: 'CLEERZ', nom: 'x.pdf', remarque: 'conciergerie', date: f.l.date, montant: f.l.montants.ttc, montant_verifie: true, devise: null, periode_du: null, periode_au: null })), ...x });
/** journal : écritures de la conciergerie, banque entière, lignes en plus */
function JO(con, ps, plus = [], raisons = []) {
  const ecritures = [...con.od.map((o) => ({ ...o, origine: 'od' })), ...ps.map(([l]) => ({ source: `BA|r|${l.rang}`, date: l.date, piece: 'r', origine: 'banque', lignes: [{ compte: C467, debit: Math.max(-l.montant, 0), credit: Math.max(l.montant, 0), statut: 'a-prouver' }] })), ...plus], balance = {};
  for (const x of ecritures) for (const y of x.lignes) { const b = balance[y.compte] || (balance[y.compte] = { debit: 0, credit: 0, solde: 0 }); b.debit += y.debit; b.credit += y.credit; b.solde = b.debit - b.credit; }
  return { ecritures, balance, raisons: raisons.map((code) => ({ code })) };
}
const lettrer = (con, ps, o = {}) => lettrageLmnp({ an: AN, journal: JO(con, ps, o.plus, o.raisons), comptes: { [ID]: C467, ...o.comptes }, jeux: {}, airbnbPrincipal: null, airbnbAutres: null, paypal: null, classement: ps.map((p) => p[1]), banque: ps.map((p) => p[0]), conciergerie: con.familles, ...o.x });
const compte = (r) => r.comptes.find((c) => c.compte === C467), groupes = (r) => compte(r).groupes.map((g) => g.sources), dites = (r) => (compte(r).sans_lettre || { raisons: [] }).raisons.map((x) => x.raison).join(' | ');
/** une facture, ses paiements : jamais de lettre */
const sans = (fs, ps, x = {}) => { const con = conc(fs, ps, x), r = lettrer(con, ps); assert.deepEqual(groupes(r), []); assert.match(dites(r), /facture à prouver, ou paiement sans facture écrite/); return con; };

test('facture reliée et son paiement : une lettre par facture, ligne de banque à relier ; facture d\'achat aussi, sa charge reste à prouver', () => {
  const con = conc([MARS, AVRIL], [PM, PA]), r = lettrer(con, [PM, PA]); assert.equal(r.erreur, undefined);
  assert.deepEqual(groupes(r), [[SRC(3), 'BA|r|1'], [SRC(4), 'BA|r|2']]); assert.deepEqual(compte(r).groupes.map((g) => [g.lettre, g.date_versement]), [['AA', `${AN}-04-05`], ['AB', `${AN}-05-06`]]); assert.equal(compte(r).sans_lettre.lignes, 0); assert.equal(r.statut, 'provisoire'); assert.deepEqual(Object.keys(compte(r).groupes[0]), ['lettre', 'date_versement', 'sources']);
  assert.deepEqual(virementsLettres(r, JO(con, [PM, PA])), ['BA|r|1', 'BA|r|2']);
  const a = conc([F(3, '03', 3300, 700)], [PM]), ra = lettrer(a, [PM]); assert.deepEqual(groupes(ra), [[SRC(3), 'BA|r|1']]); assert.ok(a.od[0].lignes.some((l) => l.statut === 'a-prouver')); assert.deepEqual(virementsLettres(ra, JO(a, [PM])), ['BA|r|1']); // inventé
});

test('paiement de janvier d\'une facture de l\'an dernier : sans lettre, raison dite ; facture de décembre au 401 : aucun groupe', () => {
  const avant = P(3, `${AN}-01-20`, -900), ps = [avant, PM], r = lettrer(conc([MARS], ps), ps); // inventé
  assert.deepEqual(groupes(r), [[SRC(3), 'BA|r|1']]); assert.deepEqual([compte(r).sans_lettre.lignes, compte(r).sans_lettre.montant], [1, 900]); assert.match(dites(r), /paiement sans facture écrite/); // inventé
  const con = conc([MARS], [PM], { od: [{ source: `dette-${AN}-f3#1`, lignes: [] }] }); assert.deepEqual([con.od, con.familles[0].reglees], [[], []]); assert.deepEqual(groupes(lettrer(con, [PM])), []);
});

test('deux factures du même montant, facture payée deux fois, un paiement pour deux factures, montant différent, hors délai : jamais de lettre', () => {
  sans([MARS, F(4, '04', 4000)], [P(1, `${AN}-05-02`, -4000), P(2, `${AN}-05-03`, -4000)]); // inventé
  sans([MARS, F(4, '04', 4000)], [P(1, `${AN}-05-02`, -4000)]); // inventé
  sans([MARS], [PM, P(2, `${AN}-04-06`, -4000)]); // inventé
  sans([MARS, AVRIL], [P(1, `${AN}-05-05`, -6600)]); // inventé
  sans([MARS], [P(1, `${AN}-04-05`, -4001)]); // inventé
  sans([MARS], [P(1, `${AN}-09-05`, -4000)]); // inventé
});

test('paiement peut-être rendu, somme reçue, dette d\'ouverture du même montant, détail non lu : facture à prouver, jamais lettrée', () => {
  for (const [ps, x] of [[[PM, P(2, `${AN}-04-08`, 4000)], {}], [[PM, P(2, `${AN}-08-08`, 55)], {}], [[PM], { ouvertures: [{ compte: '401000', debit: 0, credit: 4000 }] }], [[PM], { textes: {} }]]) { // inventé
    const con = sans([MARS], ps, x); assert.equal(con.od[0].lignes.at(-1).statut, 'a-prouver'); assert.deepEqual(con.familles[0].reglees, []);
  }
});

test('ligne de banque découpée, absente ou en double au journal, somme différente de zéro : pas de lettre, raison dite', () => {
  const con = conc([MARS], [PM]);
  assert.match(dites(lettrer(con, [])), /paiement absent du journal sur ce compte/);
  assert.match(dites(lettrer(con, [PM, PM])), /ligne du versement écrite deux fois|ligne en double/);
  const autre = [P(1, `${AN}-04-05`, -4001)[0], PM[1]]; assert.match(dites(lettrer(con, [autre])), /différente de zéro/); // inventé
  const part = [P(1, `${AN}-04-05`, -9000)[0], P(1, `${AN}-04-05`, -4000, {}, 'BA|r|1#1')[1]], c2 = conc([MARS], [part]), r = lettrer(c2, [part]); assert.deepEqual(groupes(r), []); // inventé
});

test('même compte qu\'une plateforme : chaque famille garde ses lignes ; ligne prise par deux groupes : pas de lettre', () => {
  const ab = { cle: 'jB', valeur: { version_code: VERSION_ABRITEL, a_prouver: [], lignes: [{ fait: 'f1', bien: 'b1', date: `${AN}-06-10`, reservation: 'R1', brut: 800, frais: 100, paiement: 700 }] } }; // inventé
  const cr = [{ compte: 'BA', releve: 'r', rang: 9, date: `${AN}-06-12`, montant: 700, libelle: 'VIR abritel' }, { id: 'BA|r|9#0', date: `${AN}-06-12`, montant: 700, regle: 'abritel', bien: 'b1', statut: 'classee', journal_ok: true }], sejour = { source: `plateforme|${AN}|f1`, date: `${AN}-06-10`, piece: 'x', origine: 'od', lignes: [{ compte: C467, debit: 700, credit: 0, statut: 'reliee' }] }; // inventé
  const ps = [PM, cr], con = conc([MARS], [PM]), r = lettrer(con, ps, { plus: [sejour], comptes: { abritel: C467 }, x: { jeux: { abritel: ab } } }); assert.deepEqual(groupes(r).map((g) => [...g].sort()), [['BA|r|1', SRC(3)].sort(), ['BA|r|9', sejour.source].sort()]);
  const x = clone(con); x.familles[0].reglees.push({ ...x.familles[0].reglees[0] }); const d = lettrer(x, [PM]); assert.deepEqual(groupes(d), []); assert.match(dites(d), /deux groupes/);
});

test('gérants : pas encore lettrés ; personne sans conciergerie : aucun compte', () => {
  const g = { source: 'g', date: `${AN}-01-01`, piece: 'g', origine: 'od', lignes: [{ compte: '467020', debit: 5, credit: 0 }] }, r = lettrer({ od: [], familles: [] }, [], { plus: [g], comptes: { gerant: '467020' } });
  assert.deepEqual(r.comptes.map((c) => [c.compte, c.raisons[0].raison]), [['467020', 'pas encore lettré']]); assert.deepEqual(lettrer({ od: [], familles: [] }, []).comptes, []);
});

test('pannes : conciergerie absente, refusée, en erreur ou illisible, banque incomplète : aucune lettre, la vraie raison ; entrées non modifiées', () => {
  const con = conc([MARS], [PM]), fam = con.familles[0], avant = clone(con);
  for (const [familles, re] of [[undefined, /non lues/], [null, /non lues/], [[], /non lues/], [[null], /non lues/], [[{ ...fam, etat: 'refusee', raisons: ['jeu de faits illisible'], reglees: [] }], /jeu de faits illisible/], [[{ ...fam, reglees: undefined }], /non lues/]]) {
    const r = lettrer(con, [PM], { x: { conciergerie: familles } }); assert.deepEqual(groupes(r), []); assert.match(compte(r).raisons[0].raison, re); assert.doesNotMatch(JSON.stringify(r), /pas encore lettré/); assert.equal(compte(r).sans_lettre.lignes, 2);
  }
  const b = lettrer(con, [PM], { raisons: ['banque-non-controlee'] }); assert.deepEqual(groupes(b), []); assert.match(compte(b).raisons[0].raison, /banque/);
  assert.equal(compte(lettrer(con, [PM], { x: { conciergerie: [{ ...fam, reglees: [null] }] } })).raisons[0].raison, 'calcul impossible');
  assert.deepEqual(clone(con), avant);
});
