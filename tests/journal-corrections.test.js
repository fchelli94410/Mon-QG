// Lot journal-corrections-2 (étape 77, e3 ; fiche docs/lancements/LOT-journal-corrections-2.json) : un fait nouveau après la validation
// d'un journal donne des écritures de correction, jamais une réécriture. Journaux, comptes et montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { proposerCorrections, VERSION_CORRECTIONS, RAISONS } from '../compta/preuves/journal-corrections.js';
import { construireJournal } from '../compta/faits/journal.js';
import { comparerJournaux } from '../compta/faits/validation.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { ecrituresRangees } from '../api/_compta_journal_entite.js';

const AN = 2031, FIN = '2031-12-31', JOUR = '2032-02-10';
const BQ = '512010', CH = '606300', CH2 = '615200', CA = '706000', TVA = '445660', FO = '401000', CL = '411000', CAP = '101300', EXP = '108000'; // inventé
const VRAI = { juger: () => ({ validable: true, raisons: [] }) };
const l = (compte, debit, credit, x = {}) => ({ compte, aux: null, debit, credit, statut: 'prouve', raison: null, lettrage: null, preuve: null, ...x });
/** écriture à deux lignes : m au débit de d, au crédit de c */
const e = (source, d, c, m, x = {}) => ({ journal: 'BQ1', date: '2031-03-15', piece: source, lib: `libellé ${source}`, source, origine: 'banque', lignes: [l(d, m, 0), l(c, 0, m)], ...x });
const num = (es) => { const n = {}; return es.map((x) => { n[x.journal] = (n[x.journal] || 0) + 1; return { ...x, num: `${x.journal}-${String(n[x.journal]).padStart(6, '0')}` }; }); };
const val = (es, entite = 'SOCA', an = AN) => ({ entite, an, valeur: { ecritures: num(es) } });
const demande = (v, r, x = {}) => ({ entite: 'SOCA', an: AN, valide: val(v), corrections: [], recalcul: val(r), jour: JOUR, a_jour: true, cloture: 'ouvert', suivantOuvert: false, versions: { valide: 'v1', recalcul: 'v1' }, raisons: [], remplacements: [], voisins: [], ...x });
const P = (v, r, x) => proposerCorrections(demande(v, r, x), VRAI);
const codes = (p) => p.blocages.map((b) => b.code);
const mont = (y) => [y.compte, y.aux ?? null, y.debit, y.credit];
const solde = (es) => { const s = {}; for (const x of es) for (const y of x.lignes) { s[y.compte] = (s[y.compte] || 0) + y.debit - y.credit; if (y.aux) s[`${y.compte}/${y.aux}`] = (s[`${y.compte}/${y.aux}`] || 0) + y.debit - y.credit; } return Object.fromEntries(Object.entries(s).filter(([, n]) => n).sort()); };
/** passages à la suite : chaque recalcul est jugé avec les corrections déjà adoptées */
const suite = (v, passages) => { let corr = []; const vus = []; for (const [r, x] of passages) { const p = P(v, r, { corrections: corr, ...x }); vus.push(p); corr = [...corr, ...p.corrections]; } return { vus, corr }; };
const bloque = (p, code) => { assert.equal(p.etat, 'bloque', JSON.stringify(p.erreur)); assert.ok(codes(p).includes(code), `${code} : ${codes(p)}`); assert.deepEqual(p.corrections, []); };
const erreur = (p, code) => { assert.equal(p.etat, 'erreur'); assert.equal(p.erreur, code); assert.deepEqual(p.corrections, []); };
const rien = (p) => { assert.equal(p.etat, 'rien', JSON.stringify([p.erreur, p.blocages])); assert.deepEqual(p.corrections, []); };

const A = e('a', CH, BQ, 1000), B = e('b', CH, BQ, 700, { date: '2031-05-02' }), OUV = e(`ouverture-${AN}`, BQ, CAP, 9000, { journal: 'AN', date: '2031-01-01', origine: 'ouverture', piece: 'AN2031' }); // inventé
const BASE = [OUV, A, B];

test('mêmes papiers : rien, même renuméroté', () => {
  rien(P(BASE, BASE)); rien(P(BASE, [B, A, OUV]));
  assert.equal(P(BASE, BASE).version, VERSION_CORRECTIONS);
});

test('compte de charge corrigé : inverse entière et juste, datées du dernier jour, vraie date gardée, numéros à la suite, validé intact', () => {
  const v = val(BASE), avant = structuredClone(v), A2 = e('a', CH2, BQ, 1000); // inventé
  const p = proposerCorrections({ ...demande(BASE, [OUV, A2, B]), valide: v }, VRAI);
  assert.equal(p.etat, 'propose'); assert.deepEqual(v, avant);
  const [i, j] = p.corrections; assert.equal(p.corrections.length, 2);
  assert.deepEqual(i.lignes.map(mont), [[CH, null, 0, 1000], [BQ, null, 1000, 0]]); assert.deepEqual(j.lignes.map(mont), [[CH2, null, 1000, 0], [BQ, null, 0, 1000]]); // inventé
  for (const x of [i, j]) { assert.equal(x.date, FIN); assert.equal(x.pieceDate, '2031-03-15'); assert.equal(x.origine, 'correction'); assert.equal(x.journal, 'BQ1'); assert.equal(x.correction.source, 'a'); }
  assert.deepEqual([i.num, j.num], ['BQ1-000003', 'BQ1-000004']); assert.equal(i.correction.num, 'BQ1-000001'); assert.deepEqual([i.correction.type, j.correction.type], ['inverse', 'juste']);
  assert.deepEqual(solde([...num(BASE), ...p.corrections]), solde([OUV, A2, B]));
  assert.equal(p.constate_le, JOUR);
  // au 30 juin, la banque n'est débitée qu'une fois
  const juin = [...num(BASE), ...p.corrections].filter((x) => x.date <= '2031-06-30'); assert.equal(solde(juin)[BQ], 9000 - 1700); // inventé
});

test('le journal change : inverse dans l\'ancien, juste dans le nouveau, chacun sa suite', () => {
  const p = P(BASE, [OUV, { ...A, journal: 'BQ2' }, B]);
  assert.deepEqual(p.corrections.map((x) => [x.journal, x.num]), [['BQ1', 'BQ1-000003'], ['BQ2', 'BQ2-000001']]);
});

test('second passage : rien ; écriture changée deux fois : la dernière est corrigée ; retour à la première valeur', () => {
  const A2 = e('a', CH2, BQ, 1000), A3 = e('a', CH2, BQ, 1200); // inventé
  const { vus, corr } = suite(BASE, [[[OUV, A2, B]], [[OUV, A2, B]], [[OUV, A3, B]], [[OUV, A3, B]], [BASE], [BASE]]);
  assert.deepEqual(vus.map((p) => [p.etat, p.corrections.length]), [['propose', 2], ['rien', 0], ['propose', 2], ['rien', 0], ['propose', 2], ['rien', 0]]);
  assert.equal(vus[2].corrections[0].correction.num, vus[0].corrections[1].num);
  assert.deepEqual(solde([...num(BASE), ...corr]), solde(BASE)); assert.equal(new Set(corr.map((x) => x.num)).size, 6);
});

test('date seule fausse dans l\'exercice : aucune écriture, date à revoir', () => {
  const p = P(BASE, [OUV, { ...A, date: '2031-04-01' }, B]); rien(p); assert.deepEqual(p.ecarts.dates, ['a']);
});

test('mauvais exercice : contre-passée si le voisin ouvert la porte, une seule fois ; sinon bloqué', () => {
  const R = [OUV, B], dit = (source = 'x') => [{ source: 'a', raison: 'autre-exercice', voisin: { an: 2032, source } }];
  const voisin = (x = {}, es = [e('x', CH, BQ, 1000, { date: '2032-01-03' })]) => [{ an: 2032, etat: 'ouvert', ecritures: es, ...x }]; // inventé
  const p = P(BASE, R, { raisons: dit(), voisins: voisin() });
  assert.equal(p.corrections.length, 1); assert.equal(p.corrections[0].correction.raison.code, 'autre-exercice');
  rien(P(BASE, R, { raisons: dit(), voisins: voisin(), corrections: p.corrections }));
  for (const v of [[], voisin({ etat: 'clos' }), voisin({ etat: 'inconnu' }), voisin({}, [e('x', CH, BQ, 999)]), voisin({}, [e('y', CH, BQ, 1000)])]) bloque(P(BASE, R, { raisons: dit(), voisins: v }), 'autre-exercice-non-vu'); // inventé
  // la même écriture du voisin ne justifie pas deux disparues, ni au même passage ni au suivant
  const C = e('c', CH, BQ, 1000), V = [...BASE, C], deux = [...dit(), { source: 'c', raison: 'autre-exercice', voisin: { an: 2032, source: 'x' } }]; // inventé
  bloque(P(V, R, { raisons: deux, voisins: voisin() }), 'autre-exercice-non-vu');
  const un = P(V, [OUV, B, C], { raisons: dit(), voisins: voisin() });
  bloque(P(V, R, { raisons: [deux[1]], voisins: voisin(), corrections: un.corrections }), 'autre-exercice-non-vu');
  // revenue dans l'exercice puis disparue encore : jugée comme neuve, l'écriture du voisin est de nouveau libre
  const { vus, corr } = suite(BASE, [[R, { raisons: dit(), voisins: voisin() }], [BASE], [R, { raisons: dit(), voisins: voisin() }], [R, { raisons: dit(), voisins: voisin() }]]);
  assert.deepEqual(vus.map((x) => [x.etat, x.corrections.length]), [['propose', 1], ['propose', 1], ['propose', 1], ['rien', 0]]); assert.deepEqual(solde([...num(BASE), ...corr]), solde(R));
  // le voisin est un autre exercice, et son écriture est datée de cet exercice
  bloque(P(BASE, R, { raisons: [{ ...dit()[0], voisin: { an: AN, source: 'x' } }], voisins: voisin({ an: AN }, [e('x', CH, BQ, 1000)]) }), 'autre-exercice-non-vu'); // inventé
  bloque(P(BASE, R, { raisons: dit(), voisins: voisin({}, [e('x', CH, BQ, 1000, { date: '1999-01-03' })]) }), 'autre-exercice-non-vu'); // inventé
});

test('disparue sans raison : tout est bloqué, chaque source nommée, écarts rendus', () => {
  const p = P(BASE, [OUV, e('n', CH2, BQ, 5)]); // inventé
  bloque(p, 'disparue-sans-raison'); assert.deepEqual(p.blocages.find((b) => b.code === 'disparue-sans-raison').sources, ['a', 'b']); assert.deepEqual(p.ecarts.nouvelles, ['n']);
});

test('disparue avec raison : inverse seule, une fois ; revenue : nouvelle seule ; disparue de nouveau : jugée comme neuve', () => {
  const R = [OUV, B], ra = [{ source: 'a', raison: 'piece-annulee' }];
  const { vus, corr } = suite(BASE, [[R, { raisons: ra }], [R, { raisons: ra }], [R], [BASE], [R, { raisons: ra }], [R, { raisons: ra }]]);
  assert.deepEqual(vus.map((p) => p.corrections.map((x) => x.correction.type).join('+')), ['inverse', '', '', 'juste', 'inverse', '']);
  assert.deepEqual(solde([...num(BASE), ...corr]), solde(R));
  bloque(P(BASE, R, { corrections: vus[0].corrections, raisons: [{ source: 'a', raison: 'saisie-a-tort', motif: 'mauvaise lecture' }] }), 'raison-deja-appliquee');
  bloque(P(BASE, BASE, { raisons: ra }), 'raison-inutile'); // encore présente dans le recalcul : jamais d'inverse
  bloque(P(BASE, BASE, { raisons: [{ source: 'zz', raison: 'piece-annulee' }] }), 'raison-inutile');
});

test('double : une copie doit rester après toutes les annulations du passage', () => {
  const C = e('c', CH, BQ, 1000), V = [...BASE, C]; // inventé
  const p = P(V, BASE, { raisons: [{ source: 'c', raison: 'double' }] }); assert.equal(p.corrections.length, 1);
  bloque(P(V, [OUV, B], { raisons: [{ source: 'a', raison: 'double' }, { source: 'c', raison: 'double' }] }), 'double-non-vu');
  bloque(P(BASE, [OUV, B], { raisons: [{ source: 'a', raison: 'double' }] }), 'double-non-vu');
});

test('facture retrouvée : une seule écriture, au dernier jour, date de pièce vraie, numérotée à la suite', () => {
  const N = e('n', CH, FO, 300, { journal: 'AC', date: '2031-06-01', pieceDate: '2031-05-28', origine: 'piece' }); // inventé
  const { vus } = suite(BASE, [[[...BASE, N]], [[...BASE, N]]]); const [x] = vus[0].corrections;
  assert.equal(vus[0].corrections.length, 1); assert.deepEqual([x.date, x.pieceDate, x.num, x.correction.type], [FIN, '2031-05-28', 'AC-000001', 'juste']); rien(vus[1]);
});

test('même écriture sous un autre identifiant : listée, sans écriture, à chaque passage ; nombres différents ou autre pièce : bloqué', () => {
  const X = { ...A, source: 'a9', piece: 'a9' }, p = P(BASE, [OUV, X, B]);
  rien(p); assert.deepEqual(p.ecarts.identifiants, [{ ancienne: 'a', nouvelle: 'a9' }]);
  bloque(P(BASE, [OUV, X, { ...X, source: 'a8', piece: 'a8' }, B]), 'identifiants-ambigus');
  bloque(P([OUV, { ...A, piece: 'F1' }, B], [OUV, { ...X, piece: 'F2' }, B]), 'disparue-sans-raison');
  rien(P([OUV, { ...A, piece: 'F1' }, B], [OUV, { ...X, piece: 'F1' }, B]));
  // ajoutée en correction, puis nom changé : toujours rien
  const N = e('n', CH, FO, 300, { date: '2031-06-01' }); // inventé
  const { vus } = suite(BASE, [[[...BASE, N]], [[...BASE, { ...N, source: 'n2', piece: 'n2' }]]]); assert.equal(vus[0].corrections.length, 1); rien(vus[1]);
  // une disparue avec raison ne compte pas dans le nombre
  const C = e('c', CH, BQ, 1000); // inventé
  const q = P([...BASE, C], [OUV, X, B], { raisons: [{ source: 'c', raison: 'piece-annulee' }] }); assert.equal(q.corrections.length, 1); assert.deepEqual(q.ecarts.identifiants, [{ ancienne: 'a', nouvelle: 'a9' }]);
});

test('libellé, libellé de journal, origine ou nom de tiers seuls : listés à revoir', () => {
  for (const x of [{ lib: 'autre' }, { journalLib: 'Banque' }, { origine: 'od' }, { lignes: [{ ...A.lignes[0], auxLib: 'Tiers' }, A.lignes[1]] }]) { const p = P(BASE, [OUV, { ...A, ...x }, B]); rien(p); assert.deepEqual(p.ecarts.libelles, ['a'], JSON.stringify(x)); }
});

test('preuve, raison, statut, lettrage, causes ou emplacement seuls : listés ; preuve perdue comptée', () => {
  const lg = (x) => ({ lignes: [{ ...A.lignes[0], ...x }, A.lignes[1]] });
  for (const x of [lg({ raison: 'r' }), lg({ preuve: { doc: 'd' } }), lg({ lettrage: 'AA' }), lg({ causes: ['c'] }), { piece_ref: { doc: 'd', page: 2 } }, { pieceManque: 'papier' }]) { const p = P(BASE, [OUV, { ...A, ...x }, B]); rien(p); assert.deepEqual([p.ecarts.preuves, p.ecarts.preuves_perdues], [['a'], 0], JSON.stringify(x)); }
  const p = P(BASE, [OUV, { ...A, ...lg({ statut: 'a-prouver', raison: 'papier perdu' }) }, B]); rien(p); assert.equal(p.ecarts.preuves_perdues, 1);
});

test('pièce ou date de pièce trouvée ou changée : listée ; autre document lu : inverse et juste', () => {
  for (const x of [{ piece: 'F12' }, { pieceDate: '2031-03-10' }]) { const p = P(BASE, [OUV, { ...A, ...x }, B]); rien(p); assert.deepEqual(p.ecarts.pieces, ['a']); }
  const d = (doc, page = 1) => ({ ...A, piece_ref: { doc, page } });
  rien(P([OUV, d('d1'), B], [OUV, d('d1', 2), B]));
  const { vus } = suite([OUV, d('d1'), B], [[[OUV, d('d2'), B]], [[OUV, d('d2'), B]]]); assert.equal(vus[0].corrections.length, 2); assert.equal(vus[0].corrections[1].piece_ref.doc, 'd2'); rien(vus[1]);
});

test('à-nouveaux : montant, compte, disparus ou apparus = bloqué ; preuve seule = listée ; solde de passage corrigé', () => {
  const O2 = e(OUV.source, BQ, CAP, 9100, { ...OUV, lignes: undefined }); O2.lignes = [l(BQ, 9100, 0), l(CAP, 0, 9100)]; // inventé
  for (const r of [[O2, A, B], [A, B]]) bloque(P(BASE, r), 'ouverture-changee');
  bloque(P([A, B], BASE), 'ouverture-changee');
  bloque(P(BASE, [A, B], { raisons: [{ source: OUV.source, raison: 'piece-annulee' }] }), 'ouverture-changee');
  const p = P(BASE, [{ ...OUV, lignes: [{ ...OUV.lignes[0], raison: 'r' }, OUV.lignes[1]] }, A, B]); rien(p); assert.deepEqual(p.ecarts.preuves, [OUV.source]);
  const s = (m) => e('passage-ouverture|x', BQ, EXP, m, { journal: 'PS', date: '2031-01-01', origine: 'od' });
  assert.equal(P([...BASE, s(50)], [...BASE, s(60)]).corrections.length, 2); // inventé
});

test('exercice clos : écarts listés, étape 64 ; état inconnu, jour absent ou exercice pas fini : bloqué', () => {
  const R = [OUV, e('a', CH2, BQ, 1000), B]; // inventé
  const c = P(BASE, R, { cloture: 'clos' }); assert.equal(c.etat, 'clos'); assert.deepEqual(c.corrections, []); assert.deepEqual(c.ecarts.comptables, ['a']);
  for (const x of [undefined, null, 'a-prouver']) { const p = P(BASE, R, { cloture: x }); bloque(p, 'cloture-a-prouver'); assert.deepEqual(p.ecarts.comptables, ['a']); }
  for (const x of [undefined, '10/02/2032', '2032-02-31']) bloque(P(BASE, R, { jour: x }), 'jour-absent');
  bloque(P(BASE, R, { jour: FIN }), 'exercice-pas-fini');
});

test('TVA touchée, tiers à lettrer, exercice suivant ouvert : signalés', () => {
  const N = e('n', CH, FO, 1200, { journal: 'AC' }); N.lignes = [l(CH, 1000, 0), l(TVA, 200, 0), l(FO, 0, 1200, { aux: 'F1', lettrage: 'AA' })]; // inventé
  let p = P(BASE, [...BASE, N], { suivantOuvert: true }); assert.deepEqual(p.corrections.map((x) => x.correction.signaux), [['tva-a-revoir']]); assert.ok(p.signaux.includes('ouverture-suivante-a-refaire'));
  p = P([...BASE, N], BASE, { raisons: [{ source: 'n', raison: 'piece-annulee' }] }); assert.deepEqual(p.corrections[0].correction.signaux, ['tva-a-revoir', 'a-lettrer-ensemble']);
  assert.ok(P(BASE, [...BASE, N], { suivantOuvert: undefined }).signaux.includes('exercice-suivant-inconnu'));
  assert.deepEqual(P(BASE, BASE, { suivantOuvert: true }).signaux, []);
});

test('tiers seul changé : inverse et juste, chacune à son tiers ; inverse validée au mauvais tiers : refusée', () => {
  const F = (aux) => { const x = e('f', CH, FO, 400, { journal: 'AC' }); x.lignes[1].aux = aux; x.lignes[1].lettrage = 'AA'; return x; }; // inventé
  const p = P([...BASE, F('F1')], [...BASE, F('F2')]);
  assert.deepEqual(p.corrections.map((x) => x.lignes.map(mont)[1]), [[FO, 'F1', 400, 0], [FO, 'F2', 0, 400]]); assert.equal(p.corrections[0].lignes[1].lettrage, null); // inventé
  assert.deepEqual(solde([...num([...BASE, F('F1')]), ...p.corrections]), solde([...BASE, F('F2')]));
  const c = structuredClone(p.corrections); c[0].lignes[1].aux = 'F2'; erreur(P([...BASE, F('F1')], [...BASE, F('F2')], { corrections: c }), 'corrections-illisibles');
  // la proposition ne partage rien avec l'entrée : la changer ne change pas le recalcul
  const r = val([...BASE, F('F2')]), q = proposerCorrections({ ...demande([...BASE, F('F1')], BASE), recalcul: r }, VRAI); q.corrections[1].lignes[0].debit = 1; assert.equal(r.valeur.ecritures[3].lignes[0].debit, 400); // inventé
});

test('toutes les sources renommées d\'un coup : reconnues, et le temps ne grandit pas au carré', () => {
  const lot = (p, n) => Array.from({ length: n }, (_, i) => e(`${p}${i}`, CH, BQ, 1 + i, { piece: `F${i}` })), temps = (n) => { const a = lot('x', n), b = lot('y', n), t = process.cpuUsage(); const p = P([OUV, ...a], [OUV, ...b]); const u = process.cpuUsage(t); rien(p); assert.equal(p.ecarts.identifiants.length, n); return u.user + u.system; };
  temps(100); const petit = temps(200), grand = temps(1600);
  assert.ok(grand < petit * 30, `huit fois plus d'écritures : ${Math.round(grand / petit)} fois plus de calcul`); // au carré : environ 64 fois
});

test('corrections déjà validées abîmées : refusées', () => {
  const R = [OUV, e('a', CH2, BQ, 1000), B], bon = P(BASE, R).corrections; // inventé
  const casse = (f) => { const c = structuredClone(bon); return f(c) || c; };
  for (const [nom, f] of Object.entries({
    'numéro pris': (c) => { c[0].num = 'BQ1-000001'; }, 'numéro en double': (c) => { c[1].num = c[0].num; }, 'numéro d\'un autre journal': (c) => { c[1].num = 'AC-000009'; },
    'inverse inexacte': (c) => { c[0].lignes[0].credit = 1; c[0].lignes[1].debit = 1; }, 'lien inconnu': (c) => { c[0].correction.num = 'BQ1-000077'; },
    'juste différente de sa cible': (c) => { c[1].lignes[0].compte = CH; }, 'sans lien': (c) => { delete c[0].correction; }, 'inverse seule': (c) => [c[0]], 'juste seule': (c) => [c[1]],
    'contre-passée deux fois': (c) => [c[0], { ...c[0], num: 'BQ1-000009' }], 'autre date': (c) => { c[0].date = '2031-06-01'; }, 'raison inconnue': (c) => { c[0].correction.raison = { code: 'zz' }; return [c[0]]; },
    'cible au mauvais compte': (c) => { c[0].correction.cible.lignes[0].compte = CH2; }, 'cible d\'un autre journal': (c) => { c[0].correction.cible.journal = 'AC'; }, 'juste au numéro inconnu': (c) => { c[1].correction.num = 'ZZ-999999'; },
    'vraie date hors exercice': (c) => { c[1].correction.cible.date = '2099-01-01'; }, 'vraie date absente': (c) => { delete c[1].correction.cible.date; }, 'pas une liste': () => 'x', 'vide': () => [null] })) erreur(P(BASE, R, { corrections: casse(f) }), 'corrections-illisibles', nom);
  rien(P(BASE, R, { corrections: bon }));
});

test('correction abîmée de la même façon dans ses lignes et dans sa cible : refusée ; montant négatif équilibré accepté comme dans le journal validé', () => {
  const R = [OUV, e('a', CH2, BQ, 1000), B], bon = P(BASE, R).corrections; // inventé
  const deux = (f) => { const c = structuredClone(bon); for (const x of [c[1], c[1].correction.cible]) f(x); return c; }, lit = (corrections) => P(BASE, R, { corrections });
  for (const [nom, f] of Object.entries({
    'déséquilibre': (x) => { x.lignes[0].debit = 999; }, 'montant en texte': (x) => { x.lignes[0].debit = '1000'; x.lignes[1].credit = '1000'; }, 'montant à virgule': (x) => { x.lignes[0].debit = 10.5; x.lignes[1].credit = 10.5; }, // inventé
    'montant absent': (x) => { delete x.lignes[0].debit; }, 'liste vide': (x) => { x.lignes = []; }, 'une seule ligne': (x) => { x.lignes = [{ ...x.lignes[0], debit: 0 }]; },
    'compte absent': (x) => { delete x.lignes[0].compte; }, 'compte vide': (x) => { x.lignes[0].compte = ''; }, 'compte illisible': (x) => { x.lignes[0].compte = 'x'; },
    'tiers en objet': (x) => { x.lignes[0].aux = { nom: 'T' }; }, 'tiers en nombre': (x) => { x.lignes[0].aux = 7; }, 'tiers vide': (x) => { x.lignes[0].aux = ''; } })) assert.deepEqual([nom, lit(deux(f)).erreur], [nom, 'corrections-illisibles']);
  const un = (f) => { const c = structuredClone(bon); f(c); return c; };
  erreur(lit(un((c) => { c[1].champInconnu = 1; })), 'corrections-illisibles'); erreur(lit(un((c) => { c[1].source = ''; })), 'corrections-illisibles');
  erreur(lit(un((c) => { c[1].correction.cible.champInconnu = 1; })), 'corrections-illisibles');
  const neg = lit(deux((x) => { x.lignes[0].debit = -1000; x.lignes[1].credit = -1000; })); // inventé
  assert.equal(neg.etat, 'propose', JSON.stringify([neg.erreur, neg.blocages])); assert.equal(neg.corrections.length, 2);
  rien(lit(JSON.parse(JSON.stringify(bon))));
});

test('recalcul d\'une autre entité, d\'une autre année ou refusé en partie : refusé', () => {
  for (const x of [{ recalcul: val(BASE, 'SOCB') }, { recalcul: val(BASE, 'SOCA', 2030) }, { valide: val(BASE, 'SOCB') }]) erreur(P(BASE, BASE, x), 'autre-journal');
  const r = val(BASE); r.valeur.controles = { refusees: [{ source: 'z' }] }; erreur(P(BASE, BASE, { recalcul: r }), 'recalcul-incomplet');
  const r2 = val(BASE); r2.valeur.listes = { refusees: ['z'] }; erreur(P(BASE, BASE, { recalcul: r2 }), 'recalcul-incomplet');
});

test('compte rendu : nombres et raisons, jamais un montant', () => {
  const p = P(BASE, [OUV, e('a', CH2, BQ, 1000), B]); // inventé
  assert.deepEqual(p.compte_rendu, { etat: 'propose', ecritures: 2, inverses: 1, justes: 1, comptables: 1, nouvelles: 0, disparues: 0, dates: 0, libelles: 0, pieces: 0, preuves: 0, preuves_perdues: 0, identifiants: 0, blocages: [], signaux: [], decision_regle: false });
});

test('remplacée par : les deux ensemble, suivie sous son nouveau nom ; redonnée à l\'identique ignorée ; mal visée refusée ; retour', () => {
  const X = e('a9', CH, BQ, 1100), R = [OUV, X, B], rp = [{ ancienne: 'a', nouvelle: 'a9' }], ret = [{ ancienne: 'a9', nouvelle: 'a' }]; // inventé
  const { vus, corr } = suite(BASE, [[R, { remplacements: rp }], [R, { remplacements: rp }], [BASE, { remplacements: ret }], [R, { remplacements: rp }], [R]]);
  assert.deepEqual(vus.map((p) => p.corrections.length), [2, 0, 2, 2, 0]); assert.deepEqual(vus[0].corrections[0].correction.raison, { code: 'remplacee', par: 'a9' });
  assert.deepEqual(solde([...num(BASE), ...corr]), solde(R));
  bloque(P(BASE, R, { remplacements: [{ ancienne: 'a', nouvelle: 'zz' }] }), 'remplacement-mal-vise');
  bloque(P(BASE, [OUV, B], { remplacements: [{ ancienne: 'a', nouvelle: 'b' }] }), 'remplacement-mal-vise');
  bloque(P(BASE, [...BASE, X], { remplacements: rp }), 'remplacement-mal-vise');
  bloque(P(BASE, R, { corrections: vus[0].corrections, remplacements: [{ ancienne: 'a', nouvelle: 'b' }] }), 'raison-deja-appliquee');
  for (const x of [[...rp, { ancienne: 'b', nouvelle: 'a9' }], [...rp, ...rp], [{ ancienne: 'a', nouvelle: 'a' }], [{ ancienne: 'a' }], 'x']) erreur(P(BASE, R, { remplacements: x }), 'raisons-illisibles');
});

test('lot attente-raisons-1 : le blocage « recalcul-non-validable » porte aussi en_attente et pret du jugement', () => {
  const R = [OUV, e('a', CH2, BQ, 1000), B], at = { nombre: 2, montant: 7, par_raison: [{ vu: 'papier attendu', nombre: 2, montant: 7 }] }; // inventé
  const b = (p) => p.blocages.find((x) => x.code === 'recalcul-non-validable');
  const p = proposerCorrections(demande(BASE, R), { juger: () => ({ validable: false, raisons: [], en_attente: at, pret: true }) });
  assert.deepEqual([b(p).raisons, b(p).en_attente, b(p).pret], [[], at, true]);
  const q = proposerCorrections(demande(BASE, R), { juger: () => ({ validable: false, raisons: [] }) });
  assert.deepEqual([b(q).en_attente, b(q).pret], [{ nombre: 0, montant: 0, par_raison: [] }, false], 'jugement sans ces champs : rien en attente, pas prêt');
});

test('recalcul non validable ou pas dit à jour : bloqué avec les raisons ; le vrai jugement est appelé', () => {
  const R = [OUV, e('a', CH2, BQ, 1000), B], ra = [{ ou: 'journal', champ: 'x', exige: 'y', vu: 'z', nombre: 1 }]; // inventé
  let recu; const p = proposerCorrections(demande(BASE, R), { juger: (x) => { recu = x; return { validable: false, raisons: ra }; } });
  bloque(p, 'recalcul-non-validable'); assert.deepEqual(p.blocages.find((b) => b.code === 'recalcul-non-validable').raisons, ra);
  assert.deepEqual([recu.entite, recu.an, recu.jour, recu.a_jour, recu.journal.ecritures.length], ['SOCA', AN, JOUR, true, 3]);
  for (const x of [false, undefined, 'oui']) bloque(P(BASE, R, { a_jour: x }), 'recalcul-pas-a-jour');
  const v = proposerCorrections({ ...demande(BASE, R), entite: 'FCI', valide: val(BASE, 'FCI'), recalcul: val(R, 'FCI') }); bloque(v, 'recalcul-non-validable');
  bloque(proposerCorrections(demande(BASE, R), { juger: () => { throw new Error('x'); } }), 'recalcul-non-validable');
});

test('règle du programme changée ou version absente : décision nécessaire', () => {
  const R = [OUV, e('a', CH2, BQ, 1000), B]; // inventé
  assert.equal(P(BASE, R).decision_regle, false);
  for (const x of [{ valide: 'v1', recalcul: 'v2' }, {}, undefined, { valide: 'v1' }, { valide: null, recalcul: null }]) assert.equal(P(BASE, R, { versions: x }).decision_regle, true);
});

test('calcul sans objet : solde de passage devenu nul accepté sans saisie, liste exacte ; saisie à tort : motif écrit', () => {
  const s = (src) => e(src, EXP, BQ, 40, { journal: 'PS', date: FIN, origine: 'od' }); // inventé
  for (const x of ['passage-cloture|x', 'passage-ouverture|x']) { const p = P([...BASE, s(x)], BASE); assert.equal(p.corrections.length, 1); assert.equal(p.corrections[0].correction.raison.code, 'calcul-sans-objet'); rien(P([...BASE, s(x)], BASE, { corrections: p.corrections })); }
  bloque(P([...BASE, s('passage-clotures|x')], BASE), 'disparue-sans-raison');
  bloque(P(BASE, [OUV, B], { raisons: [{ source: 'a', raison: 'calcul-sans-objet' }] }), 'calcul-non-permis');
  assert.equal(P(BASE, [OUV, B], { raisons: [{ source: 'a', raison: 'saisie-a-tort', motif: 'montant mal lu' }] }).corrections[0].correction.raison.motif, 'montant mal lu');
});

test('listes, journaux ou champs illisibles : erreur nommée, jamais une exception', () => {
  const s = { source: 'a', raison: 'piece-annulee' };
  for (const x of ['x', [null], [{ source: 'a' }], [{ source: 'a', raison: 'zz' }], [{ source: 'a', raison: 'saisie-a-tort', motif: ' ' }], [{ source: 'a', raison: 'autre-exercice' }], [s, s]]) erreur(P(BASE, [OUV, B], { raisons: x }), 'raisons-illisibles');
  erreur(P(BASE, [OUV, B], { raisons: [s], remplacements: [{ ancienne: 'a', nouvelle: 'b' }] }), 'raisons-illisibles');
  erreur(P(BASE, BASE, { voisins: 'x' }), 'raisons-illisibles');
  for (const v of [null, undefined, {}, { entite: 'SOCA', an: AN }, { entite: 'SOCA', an: AN, valeur: { ecritures: 'x' } }]) { erreur(P(BASE, BASE, { valide: v }), 'valide-illisible'); erreur(P(BASE, BASE, { recalcul: v }), 'recalcul-illisible'); }
  for (const x of [{ ...A, inconnu: 1 }, { ...A, source: '' }, { ...B, lignes: B.lignes }, { ...A, lignes: [l(CH, 1, 0)] }, { ...A, date: '2030-12-31' }]) { erreur(P([OUV, x, B], BASE), 'valide-illisible'); erreur(P(BASE, [OUV, x, B]), 'recalcul-illisible'); } // inventé
  const v = val(BASE); v.valeur.ecritures[1].num = v.valeur.ecritures[2].num; erreur(P(BASE, BASE, { valide: v }), 'valide-illisible');
  for (const x of [null, undefined, 3, {}]) assert.equal(proposerCorrections(x).etat, 'erreur');
  assert.deepEqual(RAISONS, ['double', 'piece-annulee', 'autre-exercice', 'calcul-sans-objet', 'saisie-a-tort']);
});

test('formes réelles : moteur commun, forme rangée des sociétés, moteur de la location meublée', () => {
  const cfg = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { b: BQ }, journaux: { b: { code: 'BQ1' } }, contreparties: { ch: CH, ch2: CH2 } }; // inventé
  const an = [{ compte: BQ, debit: 9000, credit: 0 }, { compte: CAP, debit: 0, credit: 9000 }]; // inventé
  const od = (x = {}) => ({ journal: 'OD', date: '2031-06-30', source: 'od1', lib: 'x', piece_ref: { doc: 'd1', page: 1, ligne: 2 }, lignes: [{ compte: CH, debit: 10, credit: 0, statut: 'a-prouver', raison: 'r', causes: ['c1'] }, { compte: FO, debit: 0, credit: 10, aux: 'F1' }], ...x }); // inventé
  const J = (regle, o) => construireJournal({ an: AN, cfg, ouvertures: an, od: [o], lignes: [{ id: 'b1', compte: 'b', date: '2031-02-01', montant: -500, libelle: 'x', regle, statut: 'reliee' }] }).ecritures; // inventé
  const lm = (es) => ({ entite: 'LMNP', an: AN, valeur: { an: AN, journal: { ecritures: es } } });
  const avant = J('ch', od()), apres = J('ch2', od()), autres = J('ch', od({ piece_ref: { doc: 'd1', page: 3 }, lignes: [{ compte: CH, debit: 10, credit: 0, causes: ['c2'] }, { compte: FO, debit: 0, credit: 10, aux: 'F1' }] })); // inventé
  const d = { ...demande(BASE, BASE), entite: 'LMNP', valide: lm(avant) };
  rien(proposerCorrections({ ...d, recalcul: lm(autres) }, VRAI)); assert.equal(comparerJournaux({ ecritures: avant }, { ecritures: autres }).preuve.length, 1);
  const p = proposerCorrections({ ...d, recalcul: lm(apres) }, VRAI); assert.equal(p.corrections.length, 2); rien(proposerCorrections({ ...d, recalcul: lm(apres), corrections: p.corrections }, VRAI));
  // relu depuis la base (JSON) : même résultat
  rien(proposerCorrections(JSON.parse(JSON.stringify({ ...d, recalcul: lm(apres), corrections: p.corrections })), VRAI));
  const so = (es) => ({ entite: 'SOCA', an: AN, valeur: { ecritures: ecrituresRangees(es) } }), q = { ...demande(BASE, BASE), valide: so(avant) };
  const ps = proposerCorrections({ ...q, recalcul: so(apres) }, VRAI); assert.equal(ps.corrections.length, 2); rien(proposerCorrections({ ...q, recalcul: so(apres), corrections: ps.corrections }, VRAI));
  // moteur de la location meublée
  const CC = { prets: [], quotesParts: {}, regles: ['614000', '615000'].map((compte, i) => ({ id: `r${i}`, sens: 'debit', categorie: { type: 'lmnp', compte, bien: 'b1' } })) }; // inventé
  const CJ = { comptes: { A: BQ }, journaux: { A: { code: 'BA', lib: 'Banque A' } }, contreparties: {}, attente: '471000', virement_interne: '580000', ouverture: { code: 'AN', lib: 'À-nouveaux' }, exploitant: EXP, carte: '467900', passage: { code: 'PS', lib: 'Passage' }, journal_carte: { code: 'CB', lib: 'Carte' }, intermediaires: {}, delai_virement_jours: 5, comptes_pieces: createRequire(import.meta.url)('../config/journal-entites.json').lmnp.comptes_pieces, journal_prets: { code: 'EP', lib: 'Prêts' }, interets: '661900', assurance_pret: '616900' }; // inventé
  const bl = { compte: 'A', releve: 'r1', rang: 1, date: '2031-03-10', montant: -100, libelle: 'BANQUE' }; // inventé
  const lmnp = (i) => journalLmnp({ an: AN, banque: [bl], cfgClassement: CC, cfg: CJ, ouvertures: [{ compte: '213000', debit: 5000, credit: 0 }, { compte: EXP, debit: 0, credit: 5000 }], od: [], classement: [{ id: 'A|r1|1#0', compte: 'A', date: bl.date, date_achat: null, montant: -100, regle: `r${i}`, type: 'lmnp', pcg: CC.regles[i].categorie.compte, bien: 'b1', statut: 'classee', journal_ok: true }] }); // inventé
  const j0 = lmnp(0), j1 = lmnp(1); assert.ok(j0.ecritures, JSON.stringify(j0)); assert.ok(j0.ecritures.length >= 2);
  const m = proposerCorrections({ ...d, valide: lm(j0.ecritures), recalcul: lm(j1.ecritures) }, VRAI); assert.equal(m.etat, 'propose', JSON.stringify([m.erreur, m.blocages])); assert.equal(m.corrections.length, 2);
});

test('au hasard, graine fixe : après adoption, comptes et tiers égaux au recalcul, second passage vide, jamais une écriture en cas de blocage', () => {
  let g = 20311224; const h = (n) => { g = (g * 1103515245 + 12345) % 2147483648; return Math.floor(g / 65536) % n; };
  const C = [CH, CH2, CA, FO, CL, TVA], alea = (s) => e(s, C[h(6)], BQ, 1 + h(5000), { journal: ['BQ1', 'AC', 'OD'][h(3)], date: `2031-0${1 + h(9)}-1${h(9)}` });
  let proposes = 0, bloques = 0;
  for (let t = 0; t < 60; t++) {
    const V = [OUV, ...Array.from({ length: 5 }, (_, i) => alea(`s${i}`))]; let corr = [], cour = V, k = 9;
    for (let passe = 0; passe < 6; passe++) {
      const raisons = [], remplacements = [], suivant = [];
      for (const x of cour) {
        const z = x.source === OUV.source ? 9 : h(8);
        if (z === 0) raisons.push({ source: x.source, raison: 'piece-annulee' });
        else if (z === 1) suivant.push({ ...alea(x.source) });
        else if (z === 2) { const n = alea(`s${++k}`); suivant.push(n); remplacements.push({ ancienne: x.source, nouvelle: n.source }); }
        else suivant.push(x);
      }
      if (h(2)) suivant.push(alea(`s${++k}`));
      const revenue = V.find((x) => !suivant.some((y) => y.source === x.source) && !raisons.some((y) => y.source === x.source) && !remplacements.some((y) => y.ancienne === x.source)); if (revenue && h(2)) suivant.push(revenue);
      const p = P(V, suivant, { corrections: corr, raisons, remplacements });
      if (p.etat === 'bloque') { bloques++; assert.deepEqual(p.corrections, []); continue; }
      assert.notEqual(p.etat, 'erreur', p.erreur); if (p.etat === 'propose') proposes++;
      corr = [...corr, ...p.corrections]; cour = suivant;
      assert.deepEqual(solde([...num(V), ...corr]), solde(suivant)); assert.equal(new Set([...num(V), ...corr].map((x) => x.num)).size, V.length + corr.length);
      rien(P(V, suivant, { corrections: corr, raisons, remplacements }));
    }
  }
  assert.ok(proposes > 200, `${proposes} propositions, ${bloques} blocages`);
});
