// Lot A77L (action 77, 23/12/2026) : factures mensuelles de la conciergerie dans le journal LMNP. Tous les montants, noms et dates sont inventés.
// Cas : docs/lancements/LOT-A77L.json. Branchement de l'op : tests/compta-lotA77d.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresConciergerie, piecesConciergerie, JEUX_CONCIERGERIE } from '../compta/preuves/journal-conciergerie.js';
import { restesIntermediaires, NON_CALCULEES } from '../compta/preuves/journal-plateformes.js';
import { codesPublics } from '../compta/preuves/journal-message.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';

const req = createRequire(import.meta.url), CP = req('../config/journal-entites.json').lmnp.comptes_pieces;
const ID = 'cleerz-courbevoie', C467 = '467010', AN = 2031, REGLE = 'cleerz';
const sha = (n) => String(n).repeat(64).slice(0, 64), doc = (n) => `doc:${sha(n)}:cleerz-v1`;
const facture = (n, mois, ttc, x = {}) => ({ doc: doc(n), faits: [], bien: 'courbevoie', periode: `${AN}-${mois}`, date: `${AN}-${mois}-28`, montants: { ttc, commission: 10, encaisse: 99999 }, montant: 99999, ...x });
const piece = (n, l, x = {}) => ({ cle: `f${n}#1`, empreinte_fichier: sha(n), domaine: 'lmnp', type: 'facture', theme: 'conciergerie', bien: 'courbevoie', bien_du_dossier: 'courbevoie', vendeur: 'CLEERZ', nom: 'x.pdf', remarque: 'conciergerie + ménage', date: l.date, montant: l.montants.ttc, montant_verifie: true, devise: null, periode_du: null, periode_au: null, ...x });
const paie = (rang, date, montant, x = {}) => [{ compte: 'BA', releve: 'r', rang, libelle: 'VIR CLEERZ', date, montant }, { id: `BA|r|${rang}`, date, montant, type: 'intermediaire', statut: 'classee', regle: REGLE, pcg: null, bien: null, ...x }];
const L1 = facture(1, '01', 1100), L2 = facture(2, '02', 2200), L12 = facture(3, '12', 3300); // inventé
/** janvier et février payées, décembre au 401, plus le paiement de décembre précédent */
function base(o = {}) {
  const lignes = o.lignes || [L1, L2, L12], b = o.banque || [paie(1, `${AN}-01-20`, -900), paie(2, `${AN}-02-05`, -1100), paie(3, `${AN}-03-05`, -2200)]; // inventé
  const valeur = { version_code: 'cleerz-v1', lignes, docs: lignes.map((l, i) => ({ id: `f${i + 1}`, doc: l.doc })), a_prouver: [], ...o.jeu };
  return { an: AN, comptes: { [ID]: C467 }, comptesPieces: CP, biensConnus: [{ id: 'courbevoie', nom: 'Courbevoie', type: 'bien' }], biensQuotePart: [], jeux: { [ID]: { cle: 'k', valeur } }, od: [{ source: `dette-${AN}-f3#1`, lignes: [] }],
    classement: b.map((x) => x[1]), banque: b.map((x) => x[0]), pieces: lignes.map((l, i) => piece(i + 1, l)), piecesReliees: [], ouvertures: [], ...o.e };
}
const faire = (o) => { const r = ecrituresConciergerie(base(o)); assert.equal(r.erreur, undefined); return { r, f: r.familles[0], src: r.od.map((x) => x.source), raison: (n) => (r.ecartees.find((x) => x.source === doc(n)) || {}).raison }; };

test('facture payée : honoraires contre le 467, au dernier jour du mois facturé, à prouver ; chiffre « encaissé » jamais écrit', () => {
  const { r, f } = faire(); assert.equal(r.od.length, 2);
  const [a] = r.od; assert.deepEqual([a.date, a.source, a.statut], [`${AN}-01-31`, `conciergerie|${AN}|${doc(1)}`, 'a-prouver']);
  assert.deepEqual(a.lignes.map((x) => [x.compte, x.debit, x.credit, x.statut]), [['622620', 1100, 0, 'a-prouver'], [C467, 0, 1100, 'a-prouver']]); assert.match(a.lignes[0].raison, /mois lu dans le nom du fichier.*ménage, fournitures/);
  const imprime = faire({ jeu: { config: { papier: {} } } }).r.od[0]; assert.equal(imprime.statut, 'a-prouver'); assert.doesNotMatch(imprime.lignes[0].raison, /nom du fichier/); // lot papiers-factures-2026-1 : mois imprimé
  assert.doesNotMatch(JSON.stringify(r), /99999|"70/); assert.deepEqual([f.lignes, f.ecrites, f.ecartees, f.deja_au_401, f.ttc, f.ttc_ecrit, f.ttc_ecarte], [3, 2, 1, 1, 6600, 3300, 3300]); // inventé
});

test('facture déjà au 401 : non écrite, listée, la famille reste complète ; reste attendu = paiement de la facture d\'avant', () => {
  const { r, f, raison } = faire(); assert.match(raison(3), /déjà au 401/); assert.equal(f.etat, 'complete'); assert.deepEqual(f.raisons, []); assert.equal(f.attendu, 900); // inventé
  assert.deepEqual(f.paiements_sans_facture.map((x) => x.montant), [900]); assert.deepEqual(f.factures_sans_paiement, []); assert.ok(f.causes.some((x) => /exercice précédent/.test(x)));
  const solde = 900 + 1100 + 2200 - r.od.reduce((s, o) => s + o.lignes[1].credit, 0), [x] = restesIntermediaires({ [ID]: C467 }, { [C467]: { solde } }, r.familles); assert.deepEqual([x.solde, x.attendu, x.egal, x.biens], [900, 900, true, 1]); // inventé
  assert.equal(restesIntermediaires({ [ID]: C467 }, { [C467]: { solde: 901 } }, r.familles)[0].egal, false); // inventé
});

test('dette 401 sans écriture : facture écrite une fois, réserve « 401 à établir », famille incomplète', () => {
  const { r, f, src } = faire({ e: { od: [] } }); assert.equal(src.filter((x) => x.endsWith(doc(3))).length, 1); assert.equal(f.etat, 'incomplete'); assert.match(r.od.find((x) => x.source.endsWith(doc(3))).lignes[0].raison, /dette fournisseur \(401\) à établir/); assert.equal(f.attendu, 900 - 3300); // inventé
});

test('facture datée après le 31/12 : 408, listée ; date illisible ou avant le mois : listée', () => {
  for (const [date, re] of [[`${AN + 1}-01-03`, /408/], [null, /date de la facture/], [`${AN}-01-31`, /date de la facture/], ['2031-02-30', /date de la facture/]]) {
    const { f, raison } = faire({ lignes: [L1, { ...L2, date }, L12], e: { pieces: [piece(1, L1), piece(2, L2), piece(3, L12)] } }); assert.match(raison(2), re); assert.equal(f.etat, 'incomplete'); assert.equal(f.ecrites, 1);
  }
});

test('deux copies du même PDF : reconnue par son empreinte au 401, dans les pièces reliées et pour le jugement', () => {
  const copie = piece(2, L2, { cle: 'copie#1' }), sansF2 = [piece(1, L1), copie, piece(3, L12)];
  assert.match(faire({ e: { pieces: sansF2, od: [{ source: `dette-${AN}-f3#1` }, { source: `dette-${AN}-copie#1` }] } }).raison(2), /déjà au 401/);
  assert.match(faire({ e: { pieces: sansF2, piecesReliees: ['copie#1'] } }).raison(2), /pièce reliée/);
  assert.equal(faire({ e: { pieces: sansF2 } }).f.ecrites, 2);
  // deux entrées de docs de même empreinte = deux copies, pas un doublon ; mêmes notes = une pièce ; notes différentes = listée
  const docs = [{ id: 'f1', doc: doc(1) }, { id: 'f2', doc: doc(2) }, { id: 'copie', doc: doc(2) }, { id: 'f3', doc: doc(3) }], deux = [...sansF2, piece(2, L2)];
  assert.equal(faire({ jeu: { docs }, e: { pieces: deux } }).f.ecrites, 2);
  assert.match(faire({ jeu: { docs }, e: { pieces: deux.map((p) => (p === copie ? { ...p, remarque: 'avoir' } : p)) } }).raison(2), /notées différemment/);
  // pièce reliée absente des pièces lues : son identifiant suffit
  assert.match(faire({ e: { pieces: [piece(1, L1), piece(3, L12)], piecesReliees: ['f2#1'] } }).raison(2), /pièce reliée/);
});

test('pièce de la conciergerie hors du jeu, même montant, reliée ou au 401 : double compte non exclu', () => {
  const autre = piece(9, L2, { cle: 'z#1' }), pieces = [piece(1, L1), piece(2, L2), piece(3, L12), autre];
  assert.match(faire({ e: { pieces, piecesReliees: ['z#1'] } }).raison(2), /double compte non exclu/); assert.match(faire({ e: { pieces, od: [{ source: `dette-${AN}-f3#1` }, { source: `dette-${AN}-z#1` }] } }).raison(2), /double compte non exclu/);
  assert.match(faire({ e: { pieces: pieces.map((p) => (p === autre ? { ...p, empreinte_fichier: null, vendeur: null, nom: 'Cleerz mars.pdf' } : p)), piecesReliees: ['z#1'] } }).raison(2), /double compte non exclu/);
  const nul = faire({ e: { pieces: pieces.map((p) => (p === autre ? { ...p, montant: null } : p)), piecesReliees: ['z#1'] } }); assert.equal(nul.f.ecrites, 0); assert.ok(nul.f.raisons.some((x) => /montant non lu/.test(x)));
  assert.equal(faire({ e: { pieces } }).f.ecrites, 2); assert.equal(faire({ e: { pieces: pieces.map((p) => (p === autre ? { ...p, vendeur: 'DUPIN' } : p)), piecesReliees: ['z#1'] } }).f.ecrites, 2);
});

test('entrée non lue : famille refusée, rien d\'écrit, « biens » gardé', () => {
  for (const [e, re] of [[{ piecesReliees: null }, /reliées/], [{ pieces: null }, /non lues/], [{ od: null }, /liasse/], [{ classement: null }, /classement/], [{ banque: null }, /classement/], [{ comptes: {} }, /configuration/], [{ comptesPieces: { ...CP, couples: CP.couples.filter((c) => c.nature !== 'conciergerie') } }, /honoraires/]]) {
    const { r, f } = faire({ e }); assert.equal(f.etat, 'refusee'); assert.match(f.raisons[0], re); assert.deepEqual(r.od, []); assert.equal(f.biens.length, 1); assert.equal(f.attendu, null);
  }
  for (const jeu of [{ version_code: 'autre' }, { docs: null }, { a_prouver: null }, { lignes: [null] }, { lignes: [{ doc: doc(1) }] }, { lignes: null }]) assert.equal(faire({ jeu }).f.etat, 'refusee');
  const a = faire({ e: { jeux: { [ID]: null } } }).f; assert.equal(a.etat, 'absente'); assert.equal(restesIntermediaires({ [ID]: C467 }, { [C467]: { solde: 5 } }, [a])[0].egal, null); // inventé
});

test('débit de la conciergerie hors du 467 : charge = famille refusée ; attente = incomplète et même montant non écrit', () => {
  const b = (x) => [paie(1, `${AN}-01-20`, -900), paie(2, `${AN}-02-05`, -1100), paie(3, `${AN}-03-05`, -2200, x)]; // inventé
  assert.equal(faire({ banque: b({ type: 'charge', regle: 'autre', pcg: '622620' }) }).f.etat, 'refusee');
  const { f, raison } = faire({ banque: b({ type: 'charge', regle: 'autre', pcg: null, statut: 'piece-attendue' }) }); assert.match(raison(2), /double compte non exclu/); assert.ok(f.raisons.some((x) => /hors de son compte : 1/.test(x)));
});

test('facture sans pièce notée : écrite avec réserve, famille incomplète ; part privée dite', () => {
  const { r, f } = faire({ e: { pieces: [piece(1, L1), piece(3, L12)], biensQuotePart: ['courbevoie'] } }), x = r.od.find((o) => o.source.endsWith(doc(2))); assert.match(x.lignes[0].raison, /contenu de la facture non lu : avoir, caution.*part privée/); assert.ok(f.raisons.some((y) => /aucune pièce notée/.test(y)));
  assert.match(r.od.find((o) => o.source.endsWith(doc(1))).lignes[0].raison, /part privée/); assert.match(faire({ e: { pieces: [], biensQuotePart: null } }).r.od[0].lignes[0].raison, /quote-part non fournis/);
});

test('jugement de la pièce : contenu, montant, nature, bien, période, plusieurs pièces = listée', () => {
  for (const [x, re] of [[{ remarque: 'avoir de mars' }, /avoir, caution/], [{ montant: 2201 }, /montant de la dette différent/], [{ montant_verifie: false }, /non vérifié/], [{ theme: 'equipement' }, /loué/], [{ theme: 'copro', type: 'appel-fonds' }, /autre que les honoraires/], // inventé
    [{ bien: 'nogent', bien_du_dossier: null }, /bien de la pièce/], [{ periode_du: `${AN}-04-01`, periode_au: `${AN}-04-30` }, /hors du mois/], [{ periode_du: `${AN}-01-01`, periode_au: `${AN}-01-31` }, /hors du mois/]]) {
    const { raison, f } = faire({ e: { biensConnus: [{ id: 'courbevoie', nom: 'Courbevoie', type: 'bien' }, { id: 'nogent', nom: 'Nogent', type: 'bien' }], pieces: [piece(1, L1), piece(2, L2, x), piece(3, L12)] } }); assert.match(raison(2), re); assert.equal(f.ecrites, 1); assert.ok(f.causes.some((y) => /listée/.test(y))); assert.equal(f.attendu, 900 + 2200); // inventé
  }
  assert.equal(faire({ e: { pieces: [piece(1, L1), piece(2, L2, { periode_du: `${AN}-02-01`, periode_au: `${AN}-02-28` }), piece(3, L12)] } }).f.ecrites, 2);
  assert.match(faire({ e: { pieces: [piece(1, L1), piece(2, L2, { date: `${AN}-06-01` }), piece(3, L12)] } }).r.od.find((o) => o.source.endsWith(doc(2))).lignes[0].raison, /date de la pièce différente/);
  assert.match(faire({ e: { pieces: [piece(1, L1), piece(2, L2), piece(2, L2, { cle: 'f2#2' }), piece(3, L12)] } }).raison(2), /plusieurs pièces/);
});

test('mois en double : 2e facture dans a_prouver, ou lignes en double : aucune du mois écrite', () => {
  assert.match(faire({ jeu: { a_prouver: [{ doc: doc(8), periode: `${AN}-02`, raison: 'x' }] } }).raison(2), /en double/); assert.equal(faire({ lignes: [L1, L2, { ...facture(4, '02', 50) }] }).f.ecrites, 1); // inventé
  assert.equal(faire({ lignes: [L1, L1, L2], e: { od: [], pieces: [piece(1, L1), piece(2, L2)] } }).f.ecrites, 1); const { f } = faire({ jeu: { a_prouver: [{ doc: null, periode: `${AN}-05`, raison: 'mois absent' }] } }); assert.equal(f.ecrites, 2); assert.ok(f.raisons.some((x) => /à prouver dans le jeu : 1/.test(x)));
});

test('total ou période illisible, document sans empreinte, autre bien : listée', () => {
  for (const [x, re] of [[{ montants: { ttc: 0 } }, /total/], [{ montants: { ttc: -5 } }, /total/], [{ montants: { ttc: 1.5 } }, /total/], [{ montants: {} }, /total/], [{ periode: '2030-12' }, /mois facturé/], [{ periode: null }, /mois facturé/], [{ bien: 'arles' }, /bien de la facture/]]) assert.match(faire({ lignes: [L1, { ...L2, ...x }, L12] }).raison(2), re); // inventé
  assert.match(faire({ jeu: { docs: [{ id: 'f1', doc: doc(1) }] } }).raison(2), /document de la facture absent/);
  const sans = faire({ lignes: [{ ...L1, doc: 'doc:x' }] }); assert.equal(sans.f.ecrites, 0); assert.match(sans.r.ecartees[0].raison, /document de la facture absent/);
});

test('argent reçu de la conciergerie : factures écrites, famille incomplète', () => {
  const b = [paie(2, `${AN}-02-05`, -1100), paie(3, `${AN}-03-05`, -2200), paie(4, `${AN}-04-05`, 700, { type: 'autre', regle: null })], { f } = faire({ banque: b }); assert.equal(f.ecrites, 2); assert.ok(f.raisons.some((x) => /loyers reversés ou remboursement/.test(x))); assert.equal(f.attendu, 0); // inventé
});

test('rapprochement : avant la facture, au-delà du délai, ou deux factures du même montant = non rapproché, reste attendu juste', () => {
  for (const d of [`${AN}-02-27`, `${AN}-05-30`]) { const { f } = faire({ banque: [paie(2, `${AN}-02-05`, -1100), paie(3, d, -2200)] }); assert.equal(f.factures_sans_paiement.length, 1); assert.equal(f.paiements_sans_facture.length, 1); assert.equal(f.attendu, 0); assert.equal(f.etat, 'incomplete'); } // inventé
  const M = facture(2, '02', 1100), { f } = faire({ lignes: [L1, M, L12], banque: [paie(2, `${AN}-03-01`, -1100), paie(3, `${AN}-03-05`, -1100)] }); assert.equal(f.ecrites, 2); assert.equal(f.attendu, 0); assert.equal(f.factures_sans_paiement.length, 2); // inventé
  const g = faire({ lignes: [L1, M, L12], banque: [paie(2, `${AN}-03-01`, -1100)] }).f; assert.equal(g.factures_sans_paiement.length, 2); assert.equal(g.attendu, 1100 - 2200); // un paiement ne solde jamais deux factures ; inventé
  const h = faire({ banque: [paie(2, `${AN}-02-05`, -1100), paie(3, `${AN}-03-05`, -2200), paie(4, `${AN}-03-06`, -2200)] }).f; assert.equal(h.factures_sans_paiement.length, 1); assert.equal(h.paiements_sans_facture.length, 2); assert.equal(h.attendu, 2200); // inventé
  const k = faire({ banque: [paie(2, `${AN}-02-05`, -1100), paie(3, `${AN}-03-05`, -2200, { statut: 'a-prouver' }), paie(4, `${AN + 1}-01-05`, -700)] }).f; assert.equal(k.paiements, 1); // inventé
});

test('à-nouveaux : absents ou ouverts = dit ; 467 de la conciergerie ouvert = attendu non calculé', () => {
  let f = faire({ e: { ouvertures: null } }).f; assert.equal(f.attendu, null); assert.ok(f.raisons.some((x) => /à-nouveaux absents/.test(x)));
  f = faire({ e: { ouvertures: [{ compte: '401000', debit: 0, credit: 5 }] } }).f; assert.equal(f.etat, 'incomplete'); assert.equal(f.attendu, 900); // inventé
  assert.equal(faire({ e: { ouvertures: [{ compte: '408100', debit: 0, credit: 5 }] } }).f.etat, 'incomplete'); // inventé
  assert.equal(faire({ e: { ouvertures: [{ compte: C467, debit: 0, credit: 5 }] } }).f.attendu, null); assert.equal(faire({ e: { ouvertures: [{ compte: '401000', debit: 5, credit: 5 }] } }).f.etat, 'complete'); // inventé
});

test('pièces à lire : par identifiant, par empreinte ou au nom de la conciergerie ; module jamais en exception ; codes publics', () => {
  const j = [{ valeur: { docs: [{ id: 'f1', doc: doc(1) }] } }, null], ps = [{ cle: 'f1#2' }, { cle: 'q#1', empreinte_fichier: sha(1) }, { cle: 'r#1', nom: 'facture Cleerz.pdf' }, { cle: 's#1', vendeur: 'DUPIN', empreinte_fichier: null }];
  assert.deepEqual(piecesConciergerie(ps, j).map((p) => p.cle), ['f1#2', 'q#1', 'r#1']); assert.deepEqual([...JEUX_CONCIERGERIE], [ID, 'conciergerie-arles']); // lot conciergerie-annuelle-1 : facture annuelle
  assert.ok(ecrituresConciergerie(/** @type {any} */ (null)).erreur); assert.ok(!NON_CALCULEES.some((x) => /encaissé/.test(x)));
  const cs = ['conciergerie-en-erreur', 'conciergerie-refusees', 'conciergerie-incompletes', 'conciergerie-solde-inattendu']; assert.deepEqual(codesPublics(cs.map((code) => ({ code }))).map((x) => x.code), cs);
});

test('lot A77n : factures de la conciergerie au journal PG, reçues par le journal LMNP sans refus', () => {
  const LMNP = req('../config/journal-entites.json').lmnp, PG = LMNP.journal_intermediaires, { r } = faire(), e = base();
  assert.ok(r.od.length > 0); for (const o of r.od) assert.deepEqual([o.journal, o.journalLib], [PG.code, PG.lib]);
  const j = journalLmnp({ an: AN, banque: e.banque, classement: e.classement, cfgClassement: req('../config/classement.json'), cfg: LMNP, od: [], odPlateformes: r.od, ouvertures: [], biensConnus: e.biensConnus, pieces: [] });
  assert.equal(j.erreur, undefined); assert.deepEqual(j.listes.refusees, []); assert.equal(j.ecritures.filter((x) => x.journal === PG.code && x.journalLib === PG.lib).length, r.od.length);
});
