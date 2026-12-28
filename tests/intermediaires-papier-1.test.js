// Lot intermediaires-papier-1 (étape 77, point 2, 28/12/2026) : solde du compte d'un gérant comparé à ses comptes rendus (règle
// lmnp-gerant-solde-papier). Un test au moins par cas et par panne de docs/lancements/LOT-intermediaires-papier-1.json.
// Libellés de forme réelle ; montants (centimes), dates et noms inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { AN, BIENS, GERANT, K, X, annee } from './aide-gerant-solde.js';
import { ecrituresGerants } from '../compta/preuves/journal-gerants.js';
import { REGLAGES, jugerJournal } from '../compta/preuves/journal-validable.js';
import { attenduDe } from '../compta/preuves/forme-journaux.js';
import { JEUX_PLATEFORMES, restesIntermediaires } from '../compta/preuves/journal-plateformes.js';
import { VERSION_GERANT } from '../compta/faits/gerant.js';
import { copie, juste, sansLimite } from './monde-journaux-justes.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, S = 'c'.repeat(64);
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const ecrit = (/** @type {number} */ m) => `${Math.floor(m / 100)},${String(m % 100).padStart(2, '0')}`;
/** texte gardé du compte rendu, comme le lot d6-ouverture-havre-1 */
function documenter(/** @type {any} */ b) {
  let texte = '';
  for (const l of b.jeu.lignes) {
    if (!Number.isSafeInteger(l.montant)) { texte += `${l.libelle}\n`; continue; }
    texte += `${l.libelle}   `; const pos = texte.length; texte += `${ecrit(l.montant)}\n`;
    l.fait = `fait:gerant:${S}:o${pos}:${VERSION_GERANT}`;
  }
  b.jeu.docs = [{ id: 'CR', doc: `doc:${S}:${VERSION_GERANT}`, texte_sha: sha(texte) }]; b.textes = { [S]: { texte } };
  return b;
}
const monde = (/** @type {any} */ o = {}) => documenter(annee({ debut: 12300, ...o })); // inventé
const gerants = (/** @type {any} */ b, x = {}) => ecrituresGerants({ an: AN, comptes: LMNP.intermediaires, exploitant: X, biensConnus: BIENS, biensQuotePart: [], jeux: { [GERANT]: { cle: 'jH', valeur: b.jeu } }, od: [], classement: b.classement, banque: b.banque, lignesAvecPiece: [], ouvertures: [], textes: b.textes || {}, ...x });
const fam = (/** @type {any} */ g) => g.familles.find((/** @type {any} */ f) => f.famille === GERANT);

test('fait rangé « ouverture_reprise » : écriture d\'ouverture passée, début 0, à-nouveaux non nuls = vrai ; à-nouveaux nuls, non lus, ouverture non passée = faux', () => {
  assert.equal(fam(gerants(monde())).ouverture_reprise, true, 'cas réel : écriture d\'ouverture du gérant passée');
  assert.equal(fam(gerants(monde({ debut: 0 }))).ouverture_reprise, true, 'début imprimé à 0');
  assert.equal(fam(gerants(monde(), { ouvertures: [{ compte: K, debit: 12300, credit: 0 }] })).ouverture_reprise, true, 'à-nouveaux du 467'); // inventé
  assert.equal(fam(gerants(monde(), { ouvertures: [{ compte: K, debit: 4000, credit: 0 }] })).ouverture_reprise, true, 'à-nouveaux d\'un autre montant : reprise (l\'écart se voit à l\'égalité)'); // inventé
  assert.equal(fam(gerants(monde(), { ouvertures: [{ compte: K, debit: 500, credit: 500 }] })).ouverture_reprise, false, 'à-nouveaux à débit égal au crédit'); // inventé
  assert.equal(fam(gerants(monde(), { ouvertures: null })).ouverture_reprise, false, 'à-nouveaux non lus');
  assert.equal(fam(gerants(monde(), { exploitant: '' })).ouverture_reprise, false, 'écriture d\'ouverture non passée');
  assert.equal(fam(gerants(monde(), { jeux: { [GERANT]: null } })).ouverture_reprise, false, 'famille absente');
});

test('le solde attendu ne change pas avec ce lot (à-nouveaux à débit égal au crédit : comportement d\'avant gardé, dit dans la fiche)', () => {
  const b = monde(), avec = fam(gerants(b, { ouvertures: [{ compte: K, debit: 500, credit: 500 }] })); // inventé
  assert.equal(typeof avec.attendu, 'number'); assert.ok(!avec.causes.includes('ouverture à reprendre des à-nouveaux'));
});

// ---------- juge du journal ----------
const CALCUL = 'c'.repeat(64), APRES = `${AN + 1}-01-01`, FIN = `${AN}-12-31`;

const RG = copie(REGLAGES); RG.journaux.lmnp.intermediaires = Object.fromEntries(Object.entries(RG.journaux.lmnp.intermediaires).filter(([f]) => JEUX_PLATEFORMES.includes(f) || f === GERANT));
const RUBRIQUES = ['dotations', 'interets-courus', 'sejours-a-recevoir', 'charges-d-avance', 'dettes-fournisseurs', 'sorties', 'produits-constates-avance', 'versements-en-transit', 'part-privee'];
const vide = () => ({ debit: 0, credit: 0, solde: 0, statut: 'prouve', a_prouver: 0 });
const SOLDE = 52500; // inventé
/** famille de gérant rapprochée : 12 mois suivis, fin lue, ouverture reprise, virements rapprochés */
const gerant = (/** @type {any} */ x = {}) => ({ famille: GERANT, gerant: true, etat: 'complete', biens: ['x'], soldes: { debut: 100, fin: 9900, mois: 12, controle: 'egal', ecarts: [] }, attendu: SOLDE, ouverture_reprise: true, virements: { absents_de_la_banque: 0, non_imprimes: 0 }, causes: [], ...x }); // inventé
/** location meublée juste dont le seul intermédiaire non plateforme est ce gérant */
function meuble(/** @type {any} */ f = gerant(), R = RG, solde = SOLDE) {
  const v = juste('lmnp', { ...attenduDe('LMNP', AN, R.journaux), calcul: CALCUL }), cfg = R.journaux.lmnp;
  v.calcul = CALCUL;
  v.journal.ecritures = [{ date: `${AN}-05-04`, origine: 'banque', lignes: [{ compte: '512010', aux: null, debit: 700, credit: 0, statut: 'reliee', raison: null }, { compte: '706000', aux: null, debit: 0, credit: 700, statut: 'reliee', raison: null }] }]; // inventé
  v.journal.prets = R.prets.filter((/** @type {any} */ p) => p.comptes.length).map((/** @type {any} */ p) => ({ pret: p.id, compte: p.comptes[0], etat: 'partage', complet: true, ecart_restant_du: 0 }));
  v.journal.balance = Object.fromEntries(['512010', '706000', ...R.prets.flatMap((/** @type {any} */ p) => [...p.comptes, ...(p.compte_differes ? [p.compte_differes] : [])]), '164800', '168840'].map((c) => [c, vide()])); // inventé
  v.journal.balance[K] = { ...vide(), solde };
  v.journal.controles_banque.soldes = Object.entries(cfg.comptes).map(([compte, num]) => ({ compte, num, date: FIN, attendu: 5, journal: 5, egal: true })); // inventé
  v.journal.controles_banque.releves = Object.keys(cfg.comptes).map((compte) => ({ compte, releve: 'r', etat: 'juste', fin: FIN }));
  v.fin_annee.familles = RUBRIQUES.map((famille) => ({ famille, etat: 'complete' }));
  v.plateformes.familles = Object.keys(cfg.intermediaires).filter((x) => JEUX_PLATEFORMES.includes(x)).map((famille) => ({ famille, etat: 'complete', biens: ['x'] }));
  v.gerants.familles = f ? [f] : []; v.conciergerie.familles = [];
  v.plateformes.restes = restesIntermediaires(cfg.intermediaires, v.journal.balance, [...v.plateformes.familles, ...v.gerants.familles]).map((r) => (JEUX_PLATEFORMES.includes(r.famille) ? { ...r, du: 0, ecart: 0, du_statut: 'lue', du_raisons: [], du_attente: [], du_dit: 'x' } : r));
  return v;
}
const M = (/** @type {any} */ v, R = RG) => sansLimite(jugerJournal({ entite: 'LMNP', an: AN, jour: APRES, a_jour: true, journal: v, comparaison: (() => { const c = juste('fec-lmnp', { an: AN, calcul: CALCUL }); c.calcul = CALCUL; return c; })() }, R)); // lot hors-suivis-a-prouver-1 : limite jugée à part
/** sans la raison « à trancher » du solde imprimé, gardée comme avant pour un gérant non comparé (testée à part) */
const sans = (/** @type {string[]} */ x) => x.filter((y) => !y.startsWith('.plateformes.restes[].imprime='));
const dit = (/** @type {any} */ r) => r.raisons.map((/** @type {any} */ x) => `${x.champ}=${x.vu}(${x.nombre})${x.permanent ? '!' : ''}`);
const PAS = '.plateformes.restes[].egal=solde pas comparé au papier de l\'intermédiaire(1)!', ECART = '.plateformes.restes[].egal=écart entre le solde du compte et le papier du gérant(1)';

test('cas réel : gérant rapproché de ses 12 comptes rendus, ouverture reprise, virements rapprochés, 467 égal : plus de raison, journal validable', () => {
  assert.deepEqual(dit(M(meuble())), []); assert.equal(M(meuble()).validable, true);
});

test('467 différent d\'un centime : raison « écart », bloquante, non permanente', () => {
  const r = M(meuble(gerant(), RG, SOLDE + 1)); assert.deepEqual(dit(r), [ECART]); assert.equal(r.validable, false); // inventé
});

test('chaque condition manquante seule : raison permanente d\'avant', () => {
  const formes = {
    'ouverture non reprise': { ouverture_reprise: false }, 'champ d\'ouverture absent (journal d\'avant ce lot)': { ouverture_reprise: undefined },
    '11 mois lus': { soldes: { debut: 100, fin: 9900, mois: 11, controle: 'egal', ecarts: [] } }, 'soldes qui ne se suivent pas': { soldes: { debut: 100, fin: 9900, mois: 12, controle: 'ecart', ecarts: [] } }, // inventé
    'fin non lue': { soldes: { debut: 100, fin: null, mois: 12, controle: 'egal', ecarts: [] } }, 'fin en texte': { soldes: { debut: 100, fin: '9900', mois: 12, controle: 'egal', ecarts: [] } }, // inventé
    'soldes absents': { soldes: null }, 'mois non entier': { soldes: { debut: 100, fin: 9900, mois: '12', controle: 'egal', ecarts: [] } }, // inventé
    'virement imprimé absent de la banque (en route en fin d\'année)': { virements: { absents_de_la_banque: 1, non_imprimes: 0 } }, 'virement de banque non imprimé (début d\'année)': { virements: { absents_de_la_banque: 0, non_imprimes: 1 } },
    'virements absents': { virements: undefined }, 'attendu non calculé (libellés inconnus, soldes non suivis)': { attendu: null }, 'pas un gérant': { gerant: undefined },
  };
  for (const [nom, x] of Object.entries(formes)) assert.deepEqual(dit(M(meuble(gerant(x)))).filter((y) => !y.startsWith('.plateformes.restes[].imprime=')), [PAS], nom);
});

test('gérant à autres lots : comparé seulement si l\'ouverture est reprise ou le début à 0 et l\'attendu calculé', () => {
  const lots = { autres_lots: { recapitulatifs: 12, rapproches: 12, restes: [], chaine: [] }, virements: undefined };
  assert.deepEqual(dit(M(meuble(gerant({ ...lots, soldes: { debut: 0, fin: 0, mois: 12, controle: 'egal', ecarts: [] } })))), [], 'début 0, attendu calculé, égal');
  assert.deepEqual(sans(dit(M(meuble(gerant({ ...lots, ouverture_reprise: false }))))), [PAS], 'cas réel : début différent de 0, non repris');
  assert.deepEqual(sans(dit(M(meuble(gerant({ ...lots, soldes: { debut: 0, fin: 0, mois: 12, controle: 'egal', ecarts: [] }, attendu: null }))))), [PAS], 'attendu non calculé (mois non rapprochés)');
});

test('compte absent de la balance (solde pris à 0) avec un attendu de 0 : permanente, jamais égal par défaut', () => {
  const v = meuble(gerant({ attendu: 0 }), RG, 0); delete v.journal.balance[K];
  v.plateformes.restes = v.plateformes.restes.map((/** @type {any} */ r) => (r.famille === GERANT ? { ...r, solde: 0, attendu: 0, egal: true } : r));
  assert.deepEqual(sans(dit(M(v))), [PAS]);
});

test('même compte réglé pour deux intermédiaires : permanente pour ce compte', () => {
  const R = copie(RG); R.journaux.lmnp.intermediaires.zorglub = K; const v = meuble(gerant(), R);
  assert.ok(dit(M(v, R)).includes(PAS.replace('(1)', '(2)')), JSON.stringify(dit(M(v, R)))); // le gérant et l'autre intermédiaire
});

test('deux familles du même nom, famille absente, famille inconnue : permanente', () => {
  assert.deepEqual(dit(M(meuble(null))).filter((x) => x.startsWith('.plateformes.restes[].egal')), [PAS]);
  const v = meuble(); v.gerants.familles.push(gerant()); assert.ok(dit(M(v)).includes(PAS));
  const w = meuble(); w.plateformes.restes.find((/** @type {any} */ r) => r.famille === GERANT).famille = 'zorglub'; assert.ok(dit(M(w)).some((x) => x.startsWith('.plateformes.restes[].egal=solde pas comparé')));
});

test('conciergerie et gérant non rapproché des vrais réglages : permanente inchangée ; plateforme jugée par la somme due seulement', () => {
  const v = meuble(gerant(), REGLAGES), autres = Object.keys(REGLAGES.journaux.lmnp.intermediaires).filter((x) => !JEUX_PLATEFORMES.includes(x) && x !== GERANT).length;
  const r = dit(M(v, REGLAGES)).filter((x) => x.startsWith('.plateformes.restes[].egal'));
  assert.deepEqual(r, [`.plateformes.restes[].egal=solde pas comparé au papier de l'intermédiaire(${autres})!`]);
  const p = meuble(); const pf = p.plateformes.restes.find((/** @type {any} */ x) => JEUX_PLATEFORMES.includes(x.famille)); pf.imprime = 9900; // inventé
  assert.deepEqual(dit(M(p)), ['.plateformes.restes[].imprime=à trancher(1)'], 'solde imprimé sur une plateforme : à trancher comme avant');
  const g = meuble(gerant({ ouverture_reprise: false })); assert.deepEqual(dit(M(g)), [PAS, '.plateformes.restes[].imprime=à trancher(1)'], 'gérant non comparé : comme avant');
});

test('réserve d\'ouverture et famille incomplète : la raison de la famille bloque à part', () => {
  const v = meuble(gerant({ etat: 'incomplete', raisons: ['x'], causes: ['ouverture du compte du gérant : réserve'] }));
  const r = dit(M(v)); assert.ok(!r.includes(PAS)); assert.ok(r.some((x) => x.startsWith('.gerants.familles[].etat=incomplete')), JSON.stringify(r)); assert.equal(M(v).validable, false);
});

test('pannes : valeurs illisibles jamais en exception', () => {
  for (const x of [{ soldes: 'x' }, { virements: 'x' }, { attendu: 'x' }, { ouverture_reprise: 'oui' }, { autres_lots: 'x', virements: undefined }]) assert.doesNotThrow(() => assert.deepEqual(sans(dit(M(meuble(gerant(x))))).filter((y) => !/champ inconnu|\.gerants\./.test(y)), [PAS], JSON.stringify(x)));
  const v = meuble(); v.gerants.familles = 'x'; assert.doesNotThrow(() => M(v));
  for (const egal of [undefined, null, 'oui']) { const w = meuble(); w.plateformes.restes.find((/** @type {any} */ r) => r.famille === GERANT).egal = egal; assert.ok(dit(M(w)).includes(PAS), String(egal)); }
});
