// Lot valider-societe-2 (étape 48, cas : docs/lancements/LOT-valider-societe-2.json) : journal d'une société, un papier manquant nommé par la
// liste de l'étape 38 (config/liasse-attente.json) est mis en attente et ne bloque pas. Société, comptes et montants inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { REGLAGES, jugerJournal } from '../compta/preuves/journal-validable.js';
import { attenduDe } from '../compta/preuves/forme-journaux.js';
import { lectureValider } from '../compta/preuves/valider-annee.js';
import { compterEtape38, LIASSE_ATTENTE } from '../compta/faits/liasse-etape38.js';
import { RAISON_SANS_TIERS } from '../compta/faits/journal-entite.js';
import { proposerCorrections } from '../compta/preuves/journal-corrections.js';
import '../public/sans-justificatif-regles.js';
import '../public/grand-livre-regles.js';
import '../public/valider-annee-regles.js';
import { copie, juste } from './monde-journaux-justes.js';

const req = createRequire(import.meta.url), AN = 2031, FIN = `${AN}-12-31`;
const NOTAIRE = 'notaire ou dépôt au Trésor : acte, décompte ou reçu non relié', CONV = 'convention non rangée', DAT = 'convention du DAT non rangée', PV = "à fournir : PV d'attribution de l'AG 2031 sur les comptes 2030";
const papier = (/** @type {string} */ id) => /** @type {any} */ (LIASSE_ATTENTE.papiers.find((p) => p.id === id)).papier, dit = (/** @type {string[]} */ ...ids) => `papier attendu : ${ids.map(papier).join(' ; ')}`;
const cfg = (/** @type {any} */ plus = {}) => ({ comptes: { 'zor-courant': '512000', 'zor-dat': '512200' }, attente: '471000', virement_interne: '580000', arretes: true, correspondance: { 467500: '455500', 512200: '503000' }, ...plus });
const reglages = (/** @type {any} */ plus = {}) => { const R = copie(REGLAGES); R.journaux.entites = { ZORGLUB: cfg(plus) }; return R; };
const l = (/** @type {string} */ compte, /** @type {number} */ m, /** @type {string | null} */ raison = null, statut = raison === null ? 'prouve' : 'a-prouver') => ({ compte, aux: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, statut, raison });
const e = (/** @type {string} */ source, /** @type {any[]} */ lignes, /** @type {any} */ plus = {}) => ({ num: `BQ-${source}`, source, date: `${AN}-05-04`, origine: 'banque', lignes, ...plus });
const douteuse = (/** @type {any} */ y) => !['prouve', 'reliee', 'repris-n-1'].includes(y.statut);

/** journal d'une société, juste partout sauf ce que portent ses écritures ; balance et liste rangée recalculées comme le moteur */
function journal(/** @type {any[]} */ ecritures, { statuts = [], raisons = {}, comparaison = null } = /** @type {any} */ ({}), R = reglages()) {
  const v = juste('societe', { ...attenduDe('ZORGLUB', AN, R.journaux) });
  v.ecritures = [e('b0', [l('512000', 700), l('706000', -700)]), ...ecritures]; v.statuts = statuts; v.balance = {};
  for (const x of v.ecritures) for (const y of x.lignes) { const b = v.balance[y.compte] || (v.balance[y.compte] = { debit: 0, credit: 0, solde: 0, statut: 'prouve', a_prouver: 0 }); b.debit += y.debit; b.credit += y.credit; b.solde += y.debit - y.credit; if (douteuse(y)) { b.statut = 'a-prouver'; b.a_prouver++; } }
  for (const [c, r] of Object.entries(raisons)) Object.assign(v.balance[c] || (v.balance[c] = { debit: 0, credit: 0, solde: 0, a_prouver: 0 }), { statut: 'a-prouver', raison: r });
  for (const s of statuts) if (s.statut === 'a-prouver') for (const c of s.comptes || []) if (v.balance[c]) v.balance[c].statut = 'a-prouver';
  v.controles.a_prouver = v.ecritures.flatMap((/** @type {any} */ x) => x.lignes.filter(douteuse).map((/** @type {any} */ y) => ({ num: x.num, source: x.source, compte: y.compte, montant: y.debit - y.credit, raison: y.raison })));
  v.controles.soldes_banque = Object.entries(cfg().comptes).map(([compte, num]) => ({ compte, num, date: FIN, attendu: 5, journal: 5, egal: true }));
  v.controles.arretes = { total: 12, controles: 12, egaux: 12, ecarts: [], non_controles: [] };
  if (comparaison) Object.assign(v.comparaison, comparaison);
  return v;
}
const juge = (/** @type {any} */ v, R = reglages(), /** @type {any} */ plus = {}) => jugerJournal({ entite: 'ZORGLUB', an: AN, jour: `${AN + 1}-01-01`, a_jour: true, journal: v, ...plus }, R);
const reste = (/** @type {any} */ r) => Object.fromEntries(r.raisons.map((/** @type {any} */ x) => [`${x.champ}=${x.vu}`, x.nombre]));
const att = (/** @type {any} */ r) => { const p = r.en_attente.par_raison; assert.equal(r.en_attente.nombre, p.reduce((/** @type {number} */ t, /** @type {any} */ x) => t + x.nombre, 0)); assert.equal(r.en_attente.montant, p.reduce((/** @type {number} */ t, /** @type {any} */ x) => t + x.montant, 0)); if (r.en_attente.nombre) assert.equal(r.validable, false); return p.map((/** @type {any} */ x) => [x.vu, x.nombre, x.mesure === false ? null : x.montant]); };
const LIGNE = '.ecritures[].lignes[].statut=a-prouver', BAL = '.balance.*.statut=a-prouver', LISTE = '.controles.a_prouver=pas vide', POINT = '.statuts[].statut=a-prouver', EN_FACE = '.ecritures[].lignes[].compte=compte d\'attente, référence de la ligne en face non rangée';
const paire = (/** @type {string} */ s, /** @type {number} */ m, /** @type {string} */ compte, /** @type {string} */ raison, /** @type {any} */ plus = {}) => e(s, [l('512000', -m), l(compte, m, raison)], plus);
/** rien de levé : les mêmes raisons qu'avant ce lot */
const bloque = (/** @type {any} */ r, /** @type {any} */ attendu) => { assert.deepEqual(att(r), []); assert.deepEqual(reste(r), attendu); };

test('VS2-1 : raison entièrement dans la liste : ligne en attente avec le nom du papier et son montant ; jamais « validable »', () => {
  const v = journal([paire('b1', 900, '622000', NOTAIRE)]), avant = copie(v), r = juge(v);
  assert.deepEqual(att(r), [[dit('P-NOTAIRE'), 1, 900]]); assert.deepEqual(r.raisons, []); assert.equal(r.validable, false); assert.equal(r.pret, true);
  assert.deepEqual(v, avant, 'la ligne reste à prouver au journal');
  assert.deepEqual(att(juge(journal([paire('b1', 900, '622000', `${NOTAIRE} ; ${CONV}`)]))), [[dit('P-CONV-CC', 'P-NOTAIRE'), 1, 900]], 'deux papiers : une ligne, les deux noms');
});
test('VS2-2 : raison à moitié dans la liste, hors liste, vide ou illisible : bloque', () => {
  for (const raison of [`${NOTAIRE} ; faute inconnue`, `${NOTAIRE} ; réserve : lecture partielle`, 'nature non prouvée : avance entre sociétés (pièce à fournir : convention)', 'note de frais : aucun document du mois rangé', '', /** @type {any} */ (12)])
    bloque(juge(journal([paire('b1', 900, '622000', raison)])), { [LIGNE]: 1, [BAL]: 1, [LISTE]: 1 });
  bloque(juge(journal([e('b1', [l('512000', -900), l('622000', 900, null, 'a-prouver')])])), { [LIGNE]: 1, [BAL]: 1, [LISTE]: 1 });
});
test('VS2-3 : pièce nommée par un cas de la liste : seulement avec la raison sans tiers, sa source unique et son compte', () => {
  const manque = { cas: 'attente-appel-assureur', compte: '471000', papier: 'x' }, f = (/** @type {string} */ raison, m = /** @type {any} */ (manque), autres = /** @type {any[]} */ ([])) => juge(journal([paire('b1', 900, '471000', raison, { pieceManque: m }), ...autres]));
  assert.deepEqual(att(f(RAISON_SANS_TIERS)), [[dit('P-APPEL-ASSUREUR'), 1, 900]]); assert.deepEqual(reste(f(RAISON_SANS_TIERS)), {}, 'compte d\'attente levé aussi');
  const B = { [LIGNE]: 1, [BAL]: 1, [LISTE]: 1, [EN_FACE]: 1 };
  bloque(f('faute inconnue'), B); bloque(f(RAISON_SANS_TIERS, { ...manque, cas: 'releve-non-relie' }), B); bloque(f(RAISON_SANS_TIERS, { ...manque, compte: '622000' }), B); bloque(f(RAISON_SANS_TIERS, { cas: manque.cas }), B);
  bloque(f(RAISON_SANS_TIERS, manque, [e('b1', [l('512000', 5), l('706000', -5)], { num: 'BQ-autre' })]), B);
});
test('VS2-4 : nombres restants : ce qui est levé est retiré, le reste bloque ; liste rangée retirée seulement si tout est levé', () => {
  const r = juge(journal([paire('b1', 900, '622000', NOTAIRE), paire('b2', 30, '622000', 'faute inconnue'), paire('b3', 40, '471000', NOTAIRE), paire('b4', 50, '471000', 'faute inconnue'), paire('b5', 60, '623000', NOTAIRE)]));
  assert.deepEqual(att(r), [[dit('P-NOTAIRE'), 3, 1000]]); assert.deepEqual(reste(r), { [LIGNE]: 2, [BAL]: 2, [LISTE]: 1, [EN_FACE]: 1 }, 'comptes 622000 et 471000 gardent une cause bloquante');
});
test('VS2-5 : compte à prouver par son réglage, banque suivie comprise ; une jambe de banque à prouver le bloque', () => {
  const R = reglages({ comptes_a_prouver: { 512200: `dépôt à terme : 512 ou 508 ; ${DAT}` } }), raisons = { 512200: `dépôt à terme : 512 ou 508 ; ${DAT}` };
  const v = journal([e('b1', [l('512000', -900), l('512200', 900)])], { raisons }, R);
  assert.deepEqual(att(juge(v, R)), [[dit('P-CONV-DAT'), 1, null]]); assert.deepEqual(reste(juge(v, R)), {});
  bloque(juge(v), { [BAL]: 1 }); // l'alternative n'est un contexte que par le réglage reçu
  bloque(juge(journal([paire('b1', 900, '512200', DAT)], { raisons }, R), R), { [LIGNE]: 1, [BAL]: 1, [LISTE]: 1 });
  // même papier, mesuré par une jambe et non mesuré par le réglage : deux motifs
  const R2 = reglages({ comptes_a_prouver: { 455100: CONV } }), w = journal([paire('b1', 900, '455100', CONV)], { raisons: { 455100: CONV } }, R2);
  assert.deepEqual(att(juge(w, R2)), [[dit('P-CONV-CC'), 1, 900], [dit('P-CONV-CC'), 1, null]]);
});
test('VS2-6 : point à prouver : « quoi : raison » dans la liste = en attente sans montant ; sinon bloque', () => {
  const p = (/** @type {any} */ plus) => ({ quoi: 'affectation du résultat de N-1', statut: 'a-prouver', raison: 'PV non lu (PV : PV approuvant les comptes de N-1 non rangé)', ...plus });
  assert.deepEqual(att(juge(journal([], { statuts: [p({})] }))), [[dit('P-PV-APPROB'), 1, null]]);
  bloque(juge(journal([], { statuts: [p({ raison: 'PV non lu' })] })), { [POINT]: 1 }); bloque(juge(journal([], { statuts: [p({ quoi: 'autre' })] })), { [POINT]: 1 });
  const deux = juge(journal([], { statuts: [p({}), p({ raison: 'x' }), { quoi: 'y', statut: 'prouve' }] })); assert.equal(deux.en_attente.nombre, 1); assert.deepEqual(reste(deux), { [POINT]: 1 });
});
test('VS2-7 : compte levé seulement si chaque point qui le cite, sous un numéro de même correspondance, est en attente', () => {
  const R = reglages({ comptes_a_prouver: { 512200: DAT } }), raisons = { 512200: DAT }, base = [e('b1', [l('512000', -900), l('512200', 900)])];
  const faute = (/** @type {string} */ c) => juge(journal(base, { raisons, statuts: [{ quoi: 'x', statut: 'a-prouver', raison: 'faute inconnue', comptes: [c] }] }, R), R);
  for (const c of ['512200', '503000']) bloque(faute(c), { [BAL]: 1, [POINT]: 1 });
  assert.deepEqual(att(faute('606000')), [[dit('P-CONV-DAT'), 1, null]], 'point d\'un autre compte');
  // à prouver seulement par correspondance, sans cause : bloque
  const v = journal([e('b1', [l('512000', -9), l('467500', 9)])]); v.balance['467500'].statut = 'a-prouver'; bloque(juge(v), { [BAL]: 1 });
});
test('VS2-8 : comparaison : égale et comptes levés = levée ; écart, sans cause, « explique », compte inconnu ou liste vide = bloque', () => {
  const C = '.comparaison.lignes[].statut=a-prouver', RES = '.comparaison.resultat_avant_is.statut=a-prouver', ES = [paire('b1', 900, '622000', NOTAIRE), paire('b2', 5, '623000', 'faute inconnue')];
  const cmp = (/** @type {any} */ x) => reste(juge(journal(ES, { comparaison: { lignes: [{ gl: '622000', appli: ['622000'], egal: true, cause: null, statut: 'a-prouver', ...x }], resultat_avant_is: { egal: true, cause: null, statut: 'a-prouver' } } })));
  assert.equal(cmp({})[C], undefined); assert.equal(cmp({})[RES], undefined); assert.equal(cmp({ appli: ['622000/F1', '706000'] })[C], undefined);
  for (const x of [{ egal: false }, { egal: false, cause: 'a-prouver' }, { egal: false, cause: 'explique' }, { appli: [] }, { appli: ['699999'] }, { appli: ['622000', '623000'] }, { appli: ['706000'] }, { appli: null }]) { assert.equal(cmp(x)[C], 1, JSON.stringify(x)); assert.equal(cmp(x)[RES], 1); }
  assert.equal(cmp({ egal: false, cause: 'a-prouver' })['.comparaison.lignes[].cause=a-prouver'], 1);
  const hors = juge(journal(ES, { comparaison: { lignes: [{ gl: '44', appli: ['622000'], egal: true, cause: null, statut: 'a-prouver' }], resultat_avant_is: { egal: true, cause: null, statut: 'a-prouver' } } })); assert.equal(reste(hors)[RES], 1, 'aucune ligne 6 ou 7 levée'); assert.equal(hors.en_attente.nombre, 1, 'jamais comptée deux fois');
});
test('VS2-9 : banque, carte, virement interne, repris du cabinet : jamais levés ; reprise de N-1 ne bloque pas', () => {
  for (const c of ['512000', '512900', '580000', '581000', '531500', '455900']) {
    const R = reglages({ carte: '531500', banque_cabinet: { compte: '455900' } }), r = juge(journal([e('b1', [l(c, 9, NOTAIRE), l('706000', -9)])], {}, R), R);
    assert.deepEqual(att(r), [], c); assert.equal(reste(r)[LIGNE], 1, c); assert.equal(reste(r)[BAL], 1, c);
  }
  const r = juge(journal([paire('b1', 900, '622000', NOTAIRE), e('b2', [l('512000', -5), l('627000', 5, NOTAIRE, 'repris-cabinet')]), e('b3', [l('512000', -5), l('261000', 5, 'repris', 'repris-n-1')]), e('b4', [l('512000', -5), l('628000', 5, NOTAIRE, 'zut')])]));
  assert.deepEqual(att(r), [[dit('P-NOTAIRE'), 1, 900]]); assert.deepEqual(reste(r), { '.ecritures[].lignes[].statut=repris-cabinet': 1, '.ecritures[].lignes[].statut=hors liste': 1, [BAL]: 2, [LISTE]: 1 });
});
test('VS2-10 : montants : une fois par écriture ; papiers différents = non mesuré ; à-nouveaux de sens contraire additionnés', () => {
  const f = (/** @type {any[]} */ lignes, /** @type {any} */ plus = {}) => att(juge(journal([e('b1', lignes, plus)])));
  assert.deepEqual(f([l('622000', 900, NOTAIRE), l('401000', -900, NOTAIRE)]), [[dit('P-NOTAIRE'), 2, 900]]);
  assert.deepEqual(f([l('622000', 700, NOTAIRE), l('623000', 200, NOTAIRE), l('401000', -900, NOTAIRE)]), [[dit('P-NOTAIRE'), 3, 900]]);
  assert.deepEqual(f([l('622000', 900, NOTAIRE), l('455100', -900, CONV)]), [[dit('P-NOTAIRE'), 1, null], [dit('P-CONV-CC'), 1, null]]);
  const O = { origine: 'ouverture' }; assert.deepEqual(f([l('455100', 900, CONV), l('455200', -400, CONV), l('467100', -500, NOTAIRE)], O), [[dit('P-NOTAIRE'), 1, 500], [dit('P-CONV-CC'), 2, 1300]]);
});
test('VS2-11 : liste rangée différente des jambes, ou forme inconnue : rien n\'est levé, jamais une exception', () => {
  const v = () => journal([paire('b1', 900, '622000', NOTAIRE)]);
  for (const f of /** @type {((v: any) => void)[]} */ ([(x) => { x.controles.a_prouver[0].montant = 901; }, (x) => { x.controles.a_prouver[0].raison = 'x'; }, (x) => { x.controles.a_prouver[0].compte = '623000'; }, (x) => { x.controles.a_prouver[0].num = 'z'; }, (x) => { x.controles.a_prouver.push(x.controles.a_prouver[0]); }, (x) => { x.controles.a_prouver = []; }, (x) => { delete x.controles.a_prouver; }, (x) => { x.controles.a_prouver = 'x'; }, (x) => { x.controles.a_prouver = [null]; }, (x) => { x.controles = null; },
    (x) => { x.statuts = {}; }, (x) => { x.statuts = [null]; }, (x) => { x.statuts = [{ statut: 'a-prouver', comptes: 'x' }]; }, (x) => { x.ecritures.push(null); }, (x) => { x.ecritures[1].lignes = {}; }, (x) => { x.ecritures[1].lignes.push(null); }, (x) => { x.ecritures[1].lignes[1].debit = '900'; }, (x) => { x.ecritures[1].lignes[1].debit = -900; }, (x) => { x.ecritures[1].lignes[1].compte = null; }, (x) => { x.balance = null; }, (x) => { x.balance['622000'] = null; }, (x) => { x.balance = []; }])) {
    const x = v(); f(x); const r = juge(x); assert.deepEqual(att(r), [], String(f)); assert.ok(r.raisons.length, String(f));
  }
  for (const y of [null, 'x', { lignes: 'x' }, { lignes: [null] }]) { const x = v(); x.comparaison = y; assert.equal(juge(x).en_attente.nombre, 1); }
});
test('VS2-12 : les autres contrôles bloquent toujours, sur leur nombre', () => {
  const R = reglages({ ventes: { client: '411000' } }), v = journal([paire('b1', 900, '622000', NOTAIRE)], {}, R); v.controles.ventes = { lu: true, ecrites: 1, exercice: 1, a_prouver: 7, sans_numero_date: 0 }; v.controles.soldes_banque[0].egal = false; v.controles.arretes.non_controles = [{}]; v.comparaison.sansCause = 1;
  assert.deepEqual(Object.keys(reste(juge(v, R))).sort(), ['.comparaison.sansCause=différent', '.controles.arretes.non_controles=pas vide', '.controles.soldes_banque[].egal=false', '.controles.ventes.a_prouver=différent']);
});
test('VS2-13 : écran d\'une société : papiers comptés, « au moins » s\'il reste des lignes à prouver, jamais « prêt »', () => {
  const lu = (/** @type {any} */ v, R = reglages()) => lectureValider({ entite: 'ZORGLUB', an: AN, gl: { maj: null, entite: 'ZORGLUB', lignes: 0, a_prouver: 0, comptes: [] }, jugement: juge(v, R), controle_le: 'x' });
  const tout = lu(journal([paire('b1', 900, '622000', NOTAIRE)], { statuts: [{ quoi: 'x', statut: 'a-prouver', raison: PV }].slice(1) }));
  assert.deepEqual([tout.etat, tout.papiers.mesure, tout.papiers.nombre, tout.papiers.montant], ['bloque', 'mesure', 1, 900]); assert.deepEqual(tout.groupes.flatMap((g) => g.raisons.map((/** @type {any} */ x) => x.vu)), ['controle-non-lu']);
  for (const x of [journal([paire('b1', 900, '622000', NOTAIRE), paire('b2', 5, '623000', 'faute')]), journal([e('b2', [l('512000', -5), l('627000', 5, 'x', 'repris-cabinet')])]), journal([e('b2', [l('580000', 5, 'x'), l('706000', -5)])])]) assert.equal(lu(x).papiers.mesure, 'au-moins');
  const R = reglages({ comptes_a_prouver: { 512200: DAT } }), d = lu(journal([e('b1', [l('512000', -900), l('512200', 900)])], { raisons: { 512200: DAT } }, R), R).papiers;
  assert.deepEqual([d.nombre, d.motifs, d.non_mesures], [0, [], [{ vu: dit('P-CONV-DAT'), nombre: 1, dit: 'montant non mesuré' }]]);
  const l0 = lectureValider({ entite: 'LMNP', an: AN, gl: { maj: null, lignes: 0, a_prouver: 0, comptes: [] }, jugement: juge(journal([])), rechercheLue: false }); assert.equal(l0.papiers.phrase, 'Pas mesuré.', 'location meublée inchangée');
  const jambes = juge(journal([paire('b1', 900, '622000', 'x')])); assert.equal(lectureValider({ entite: 'LMNP', an: AN, gl: { maj: null, lignes: 0, a_prouver: 0, comptes: [] }, jugement: jambes, rechercheLue: true }).papiers.mesure, 'mesure', 'règle « au moins » de la location meublée inchangée');
});
test('VS2-14 : ce qui sort ne porte ni société, ni compte, ni texte libre ; réglages vides : aucune erreur', () => {
  for (const p of LIASSE_ATTENTE.papiers) assert.ok(!/Franck|\d{5}/.test(p.papier), p.id);
  const r = juge(journal([paire('zorglub-512|x', 900, '622000', NOTAIRE)])); assert.ok(!/zorglub|622000/i.test(JSON.stringify(r)));
  for (const x of [undefined, null, 'x', [], { 512200: 12 }]) { const R = reglages({ comptes_a_prouver: x, correspondance: x }); assert.equal(juge(journal([paire('b1', 900, '622000', NOTAIRE)], {}, R), R).en_attente.nombre, 1); }
  for (const E of Object.keys(REGLAGES.journaux.entites)) { const v = juste('societe', { ...attenduDe(E, AN, REGLAGES.journaux) }); assert.doesNotThrow(() => jugerJournal({ entite: E, an: AN, jour: `${AN + 1}-01-01`, a_jour: true, journal: v })); }
});
/** compteur de l'étape 38 sur un journal inventé : empreinte prise sur le code d'avant ce lot */
export function compteur38() {
  const L = { cases: ['1', '2', '3', '4', '5', '6'].map((c) => ({ formulaire: 'F', case: c })) }, R = reglages({ comptes_a_prouver: { 512200: `x ; ${DAT}` } });
  const j = journal([paire('b1', 900, '622000', NOTAIRE), paire('b2', 9, '623000', 'faute 12'), paire('b3', 9, '471000', RAISON_SANS_TIERS, { pieceManque: { cas: 'attente-decompte-dette', compte: '471000' } }), e('b4', [l('512000', -9), l('512200', 9)])], { raisons: { 512200: `x ; ${DAT}` }, statuts: [{ quoi: 'q', statut: 'a-prouver', raison: CONV, comptes: ['706000'] }] }, R);
  const ap = (/** @type {string} */ raison) => ({ statut: 'a-prouver', raison });
  return compterEtape38({ 'F|1': ap('compte 622000 à prouver'), 'F|2': ap('compte 623000 à prouver'), 'F|3': ap('compte 471000 à prouver ; compte 512200 à prouver'), 'F|4': ap('dépend de F|1 à prouver'), 'F|5': { statut: 'juste' }, 'F|6': ap('compte 706000 à prouver') }, /** @type {any} */ (L), { journal: j, comptes_a_prouver: { 512200: `x ; ${DAT}` } });
}
test('VS2-15 : compteur de l\'étape 38 : même sortie qu\'avant ce lot', () => {
  const r = compteur38(); assert.deepEqual([r.justes, r.en_attente, r.bloquantes], [1, 3, 2]);
  const { liste, ...x } = r; assert.equal(liste, req('../config/liasse-attente.json').version); assert.equal(createHash('sha256').update(JSON.stringify({ ...x, papiers: x.papiers.map((p) => ({ ...p, papier: null })) })).digest('hex'), 'c162221aab61cedd45b0d20bd450f950a419518098865a5e41a57415bfbf5dd2');
});
test('VS2-16 : la page montre les papiers en attente d\'une société, mesurés ou non ; aucun bouton', () => {
  const P = /** @type {any} */ (globalThis).ValiderAnnee, R = reglages({ comptes_a_prouver: { 512200: DAT } });
  const v = journal([paire('b1', 900, '622000', NOTAIRE), e('b2', [l('512000', -9), l('512200', 9)])], { raisons: { 512200: DAT } }, R);
  const r = P.lire(JSON.parse(JSON.stringify(lectureValider({ entite: 'ZORGLUB', an: AN, gl: { maj: `${AN + 1}-01-01T00:00:00.000Z`, entite: 'ZORGLUB', lignes: 0, a_prouver: 0, comptes: [] }, jugement: juge(v, R), controle_le: `${AN + 1}-01-01T00:00:00.000Z` }))), { entite: 'ZORGLUB', an: AN });
  assert.ok(r); assert.equal(P.demande(r, { entite: 'ZORGLUB', an: AN }), null); const p = P.papiers(r); assert.match(p.tete, /^1 ligne · 9,00/); assert.deepEqual(p.motifs.map((/** @type {any} */ x) => x.texte), [dit('P-NOTAIRE'), dit('P-CONV-DAT')]);
});
test('VS2-17 : corrections d\'une année validée : un recalcul avec des papiers en attente reste « non validable »', () => {
  const R = reglages(), v = journal([paire('b1', 900, '622000', NOTAIRE)]);
  v.ecritures.forEach((/** @type {any} */ x, /** @type {number} */ i) => Object.assign(x, { num: `BQ-00000${i + 1}`, journal: 'BQ', lib: 'x', piece: `p${i}` })); v.controles.a_prouver[0].num = 'BQ-000002';
  const val = { entite: 'ZORGLUB', an: AN, valeur: v };
  const r = /** @type {any} */ (proposerCorrections({ entite: 'ZORGLUB', an: AN, valide: val, corrections: [], recalcul: val, jour: `${AN + 1}-01-01`, a_jour: true, cloture: 'ouvert', versions: { valide: 'a', recalcul: 'a' } }, { juger: (x) => jugerJournal(x, R) }));
  assert.equal(r.etat, 'bloque', JSON.stringify(r)); assert.deepEqual(r.blocages.map((/** @type {any} */ x) => [x.code, x.raisons, x.en_attente.nombre]), [['recalcul-non-validable', [], 1]]);
});
test('VS2-18 : gardes une par une : résultat, compte frère, numéro du cabinet cité, statut du point, jambe au débit et au crédit, ventes seules', () => {
  const C = '.comparaison.lignes[].statut=a-prouver', RES = '.comparaison.resultat_avant_is.statut=a-prouver', ES = [paire('b1', 900, '622000', NOTAIRE), paire('b2', 5, '623000', 'faute inconnue')];
  const lg = (/** @type {string} */ gl, appli = [gl]) => ({ gl, appli, egal: true, cause: null, statut: 'a-prouver' }), cmp = (/** @type {any[]} */ lignes) => ({ lignes, resultat_avant_is: { egal: true, cause: null, statut: 'a-prouver' } });
  const deux = reste(juge(journal(ES, { comparaison: cmp([lg('622000'), lg('623000')]) }))); assert.equal(deux[C], 1); assert.equal(deux[RES], 1, 'une ligne 6 levée, l\'autre bloque : le résultat bloque');
  const cite = { quoi: 'x', statut: 'a-prouver', raison: 'faute inconnue', comptes: ['622'] }, un = (/** @type {any[]} */ statuts) => reste(juge(journal([ES[0]], { statuts, comparaison: cmp([lg('622', ['622000'])]) })));
  assert.equal(un([])[C], undefined); assert.equal(un([cite])[C], 1, 'numéro du cabinet cité par un point bloquant');
  // deux comptes réglés vers le même numéro : le point cite l'un, l'autre bloque aussi
  const R = reglages({ comptes_a_prouver: { 512200: DAT }, correspondance: { 512200: '503000', 508100: '503000' } }), faute = (/** @type {string} */ c) => att(juge(journal([e('b1', [l('512000', -900), l('512200', 900)])], { raisons: { 512200: DAT }, statuts: [{ ...cite, comptes: [c] }] }, R), R));
  assert.deepEqual(faute('508100'), []); assert.deepEqual(faute('508200'), [[dit('P-CONV-DAT'), 1, null]]);
  for (const statut of ['repris-cabinet', 'zut']) { const r = juge(journal([], { statuts: [{ quoi: 'affectation du résultat de N-1', statut, raison: 'PV non lu (PV : PV approuvant les comptes de N-1 non rangé)' }] })); assert.deepEqual(att(r), [], statut); assert.ok(r.raisons.length, statut); }
  assert.deepEqual(att(juge(journal([e('b1', [{ ...l('622000', 900, NOTAIRE), credit: 5 }, l('512000', -895)])]))), []);
  const V = reglages({ ventes: { client: '411000' } }), v = journal([], {}, V); v.controles.ventes = { lu: true, ecrites: 1, exercice: 1, a_prouver: 7, sans_numero_date: 0 };
  assert.equal(lectureValider({ entite: 'ZORGLUB', an: AN, gl: { maj: null, entite: 'ZORGLUB', lignes: 0, a_prouver: 0, comptes: [] }, jugement: juge(v, V), controle_le: 'x' }).papiers.mesure, 'au-moins');
});
