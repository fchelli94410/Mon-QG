// Lot FCI-164-controle-1 (29/12/2026, fiche docs/lancements/LOT-FCI-164-controle-1.json, avis avant code « pro ») : contrôle du restant dû
// des emprunts d'une société (controles.emprunts) : solde de chaque compte 16 (hors 165) au 31/12 comparé au capital restant dû lu sur le
// tableau du prêt (faits rangés, annuelsControles, aucune relecture) ; lien compte ↔ prêt en réglage (config/journal-entites.json ›
// entites.<E>.emprunts). Lecture seule : aucun statut, montant ni écriture changé. Données de test inventées (dépôt public), aucun numéro
// de prêt réel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import * as RD from '../compta/preuves/restant-du-entite.js';
import * as JE from '../compta/faits/journal-entite.js';
import * as API from '../api/_compta_journal_entite.js';
import { VERSION_JOURNAL } from '../compta/faits/journal.js';
import { lireCapitalRestant } from '../compta/preuves/prets-bilan.js';
import { controlesSociete } from '../compta/preuves/valider-annee.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const req = createRequire(import.meta.url);
const fn = (/** @type {any} */ m, /** @type {string} */ n) => { assert.equal(typeof m[n], 'function', `export ${n} absent`); return m[n]; };
const controle = (/** @type {any} */ o) => fn(RD, 'controleEmprunts')(o);
const restant = (/** @type {any[]} */ e, /** @type {number} */ an) => fn(RD, 'restantAu31')(e, an);

const AN = 2030; // inventé
const SHA_A = 'a'.repeat(64), SHA_B = 'b'.repeat(64); // inventé
const DOC_A = `doc:${SHA_A}:tableau-pret-x-v1`, DOC_B = `doc:${SHA_B}:tableau-pret-x-v1`; // inventé
/** échéances inventées : dates mensuelles au jour 4 à partir de du (AAAA-MM), restants donnés (centimes) */
const ech = (/** @type {string} */ du, /** @type {number[]} */ crds, sha = SHA_A) => crds.map((crd, i) => {
  const t = Number(du.slice(0, 4)) * 12 + Number(du.slice(5, 7)) - 1 + i;
  return { cle: `fait:tableau-pret:${sha}:o${i + 1}:tableau-pret-x-v1`, rang: i + 1, date: `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}-04`, echeance: 110, capital: 100, interets: 10, commission: 0, crd };
}); // inventé
const lecture = (/** @type {any[]} */ e) => ({ du: e.length && e[0] ? e[0].date : null, au: e.length && e[e.length - 1] ? e[e.length - 1].date : null, refFin: '0000', echeances: e }); // inventé
const tab = (/** @type {string} */ id, /** @type {any[] | null} */ e, doc = DOC_A) => ({ id, couverture: 'contrat', jeu: `jeu:documents-x-${id}:${AN}:${'c'.repeat(64)}`, doc: e ? doc : null, lecture: e ? lecture(e) : null }); // inventé
const B = (/** @type {Record<string, number>} */ soldes) => Object.fromEntries(Object.entries(soldes).map(([c, s]) => [c, { debit: Math.max(s, 0), credit: Math.max(-s, 0), solde: s, statut: 'prouve', a_prouver: 0 }])); // inventé
const R1 = [{ pret: 'p-un', compte: '164100', entree: 't-un' }]; // inventé
const NORMAL = ech('2030-10', [500, 400, 300, 200]); // inventé : 04/10 500, 04/11 400, 04/12 300, 04/01/2031 200
const base = (/** @type {any} */ o = {}) => ({ an: AN, balance: B({ '164100': -300 }), ecritures: [], reglage: R1, emprunts: { prets: ['p-un', 'p-deux'], tableaux: [tab('t-un', NORMAL)] }, ...o }); // inventé
const entree = (/** @type {any} */ r, /** @type {string} */ c) => r.comptes.find((/** @type {any} */ x) => x.compte === c);

test('164-0 exports, versions journal-16 et restant-du-entite-1', () => {
  for (const x of ['controleEmprunts', 'restantAu31']) fn(RD, x);
  fn(API, 'empruntsLus');
  assert.equal(RD.VERSION_RESTANT_DU, 'restant-du-entite-1');
  assert.equal(VERSION_JOURNAL, 'journal-17');
});

test('164-1 un prêt, un 164, tableau lu, restant au 31/12 = solde : egal, écart 0, document cité, statut global egal', () => {
  const r = controle(base());
  assert.deepEqual(r, { version: 'restant-du-entite-1', statut: 'egal', refus: [], comptes: [{ compte: '164100', solde: 300, restant_du: 300, ecart: 0, statut: 'egal', raison: null,
    prets: [{ pret: 'p-un', entree: 't-un', doc: DOC_A, date: '2030-12-04', restant_du: 300 }] }] });
});

test('164-2 restant lu différent du solde d\'un centime : ecart, jamais egal ; statut global non-egal', () => {
  const r = controle(base({ balance: B({ '164100': -301 }) })); // inventé
  assert.equal(entree(r, '164100').statut, 'ecart'); assert.equal(entree(r, '164100').ecart, 1); assert.equal(r.statut, 'non-egal');
  const r2 = controle(base({ balance: B({ '164100': -299 }) })); // inventé
  assert.equal(entree(r2, '164100').ecart, -1); assert.equal(r2.statut, 'non-egal');
});

test('164-3 prêt remboursé dans l\'année (restant 0 avant le 31/12, aucune échéance après), 164 à zéro : egal', () => {
  const e = ech('2030-04', [200, 100, 0]); // inventé
  const r = controle(base({ balance: B({ '164100': 0 }), emprunts: { prets: ['p-un'], tableaux: [tab('t-un', e)] } }));
  assert.equal(entree(r, '164100').statut, 'egal'); assert.equal(entree(r, '164100').restant_du, 0); assert.equal(r.statut, 'egal');
});

test('164-4 prêt remboursé par anticipation : restant positif au 31/12, 164 à zéro : ecart', () => {
  const r = controle(base({ balance: B({ '164100': 0 }) }));
  assert.equal(entree(r, '164100').statut, 'ecart'); assert.equal(entree(r, '164100').ecart, -300); assert.equal(r.statut, 'non-egal');
});

test('164-5 deux prêts sur deux comptes 164 différents : deux entrées triées, chacune jugée seule', () => {
  const r = controle(base({ balance: B({ '164200': -700, '164100': -300 }), reglage: [...R1, { pret: 'p-deux', compte: '164200', entree: 't-deux' }], // inventé
    emprunts: { prets: ['p-un', 'p-deux'], tableaux: [tab('t-un', NORMAL), tab('t-deux', ech('2030-11', [900, 800, 600], SHA_B), DOC_B)] } })); // inventé
  assert.deepEqual(r.comptes.map((/** @type {any} */ x) => [x.compte, x.statut, x.ecart]), [['164100', 'egal', 0], ['164200', 'ecart', -100]]);
  assert.equal(r.statut, 'non-egal');
});

test('164-6 deux prêts sur le même compte : somme des restants ; un seul tableau lu : tableau-non-lu pour le compte, jamais une comparaison partielle', () => {
  const regl = [...R1, { pret: 'p-deux', compte: '164100', entree: 't-deux' }]; // inventé
  const deux = tab('t-deux', ech('2030-11', [90, 80, 70], SHA_B), DOC_B); // inventé : 04/12 = 80
  const ok = controle(base({ balance: B({ '164100': -380 }), reglage: regl, emprunts: { prets: ['p-un', 'p-deux'], tableaux: [tab('t-un', NORMAL), deux] } }));
  assert.equal(entree(ok, '164100').statut, 'egal'); assert.equal(entree(ok, '164100').restant_du, 380); assert.equal(entree(ok, '164100').prets.length, 2);
  const nl = controle(base({ balance: B({ '164100': -300 }), reglage: regl, emprunts: { prets: ['p-un', 'p-deux'], tableaux: [tab('t-un', NORMAL), tab('t-deux', null)] } }));
  const x = entree(nl, '164100');
  assert.equal(x.statut, 'tableau-non-lu'); assert.equal(x.restant_du, null); assert.equal(x.ecart, null); assert.match(x.raison, /non rangé ou non contrôlé/);
  assert.equal(nl.statut, 'non-egal');
});

test('164-7 tableau d\'un autre exercice seulement : tableau-non-lu avec la raison (rendu sans document par annuelsControles, ou sans échéance de l\'exercice)', () => {
  const a = controle(base({ emprunts: { prets: ['p-un'], tableaux: [tab('t-un', null)] } }));
  assert.equal(entree(a, '164100').statut, 'tableau-non-lu'); assert.match(entree(a, '164100').raison, /tableau de l'exercice non rangé ou non contrôlé/);
  const b = controle(base({ emprunts: { prets: ['p-un'], tableaux: [tab('t-un', ech('2031-02', [300, 200, 100, 0]))] } })); // inventé
  assert.equal(entree(b, '164100').statut, 'tableau-non-lu'); assert.match(entree(b, '164100').raison, /aucune échéance de l’exercice ou d’avant sur le tableau/);
});

test('164-8 tableau arrêté avant le 31/12 avec un restant non nul : tableau-non-lu', () => {
  const r = controle(base({ emprunts: { prets: ['p-un'], tableaux: [tab('t-un', ech('2030-08', [500, 400, 300]))] } })); // inventé : dernière 04/10, restant 300
  assert.equal(entree(r, '164100').statut, 'tableau-non-lu'); assert.match(entree(r, '164100').raison, /tableau arrêté avant la fin de l’exercice/);
});

test('164-9 seule échéance ≤ 31/12 = la première du tableau : tableau-non-lu (restant non contrôlé par la chaîne)', () => {
  const r = controle(base({ emprunts: { prets: ['p-un'], tableaux: [tab('t-un', ech('2030-12', [300, 200, 100, 0]))] } })); // inventé
  assert.equal(entree(r, '164100').statut, 'tableau-non-lu'); assert.match(entree(r, '164100').raison, /aucune échéance avant celle retenue : restant non contrôlable/);
});

test('164-10 compte 165 (dépôts reçus) : ignoré, aucune entrée ; société avec un 165 seul et sans réglage : contrôle absent', () => {
  const r = controle(base({ balance: B({ '164100': -300, '165000': -500 }) })); // inventé
  assert.deepEqual(r.comptes.map((/** @type {any} */ x) => x.compte), ['164100']);
  assert.equal(controle({ an: AN, balance: B({ '165000': -500, '512000': 500 }), ecritures: [], reglage: undefined, emprunts: undefined }), null); // inventé
});

test('164-11 compte 1688 (intérêts courus) : entrée tableau-non-lu « intérêts courus », bloquant (statut global non-egal), même déclaré au réglage', () => {
  const r = controle(base({ balance: B({ '164100': -300, '168800': -20 }) })); // inventé
  assert.equal(entree(r, '164100').statut, 'egal');
  assert.equal(entree(r, '168800').statut, 'tableau-non-lu'); assert.match(entree(r, '168800').raison, /intérêts courus : pas un capital restant dû/);
  assert.equal(r.statut, 'non-egal');
});

test('164-12 compte 16 autre que 164 et 165 (166, 167, 168x hors 1688) sans réglage : tableau-non-lu « aucun prêt déclaré »', () => {
  const r = controle(base({ balance: B({ '164100': -300, '166000': -10, '167000': -10, '168100': -10 }) })); // inventé
  for (const c of ['166000', '167000', '168100']) { assert.equal(entree(r, c).statut, 'tableau-non-lu', c); assert.match(entree(r, c).raison, /aucun prêt déclaré pour ce compte/); }
  assert.equal(r.statut, 'non-egal');
});

test('164-13 compte 164 du réglage absent de la balance : solde 0 comparé au restant lu (egal si 0, sinon ecart)', () => {
  const zero = controle(base({ balance: B({ '512000': 10 }), emprunts: { prets: ['p-un'], tableaux: [tab('t-un', ech('2030-04', [200, 100, 0]))] } })); // inventé
  assert.deepEqual([entree(zero, '164100').solde, entree(zero, '164100').statut], [0, 'egal']);
  const non = controle(base({ balance: B({ '512000': 10 }) })); // inventé
  assert.deepEqual([entree(non, '164100').solde, entree(non, '164100').statut, entree(non, '164100').ecart], [0, 'ecart', -300]);
});

test('164-14 compte 164 dans la balance sans prêt au réglage (réglage absent, ou autre compte) : tableau-non-lu « aucun prêt déclaré »', () => {
  for (const o of [{ reglage: undefined, emprunts: undefined }, { reglage: [], emprunts: undefined }, { balance: B({ '164100': -300, '164900': -5 }) }]) { // inventé
    const r = controle(base(o)), c = o.balance ? '164900' : '164100';
    assert.equal(entree(r, c).statut, 'tableau-non-lu'); assert.match(entree(r, c).raison, /aucun prêt déclaré pour ce compte/); assert.equal(r.statut, 'non-egal');
  }
});

test('164-15 solde débiteur du 164 : comparé tel quel (solde négatif), ecart, jamais egal', () => {
  const r = controle(base({ balance: B({ '164100': 300 }) })); // inventé
  assert.deepEqual([entree(r, '164100').solde, entree(r, '164100').statut, entree(r, '164100').ecart], [-300, 'ecart', -600]);
});

test('164-16 ligne du 164 reliée à un autre tableau que celui du réglage : tableau-non-lu ; reliée au bon tableau ou à-nouveau : rien', () => {
  const ligne = (/** @type {string} */ preuve, origine = 'banque') => ({ origine, lignes: [{ compte: '164100', debit: 100, credit: 0, statut: 'reliee', preuve }] }); // inventé
  const bon = controle(base({ ecritures: [ligne(`${NORMAL[2].cle}:capital ${DOC_A}`), ligne(null, 'ouverture')] }));
  assert.equal(entree(bon, '164100').statut, 'egal');
  const autre = controle(base({ ecritures: [ligne(`fait:tableau-pret:${SHA_B}:o3:tableau-pret-x-v1:capital ${DOC_B}`)] })); // inventé
  assert.equal(entree(autre, '164100').statut, 'tableau-non-lu'); assert.match(entree(autre, '164100').raison, /ligne du compte reliée à un autre tableau/);
});

test('164-17 réglage illisible (prêt inconnu, entrée hors tableau à couverture contrat, compte 165 ou 1688, prêt en double) : refus écrit, compte tableau-non-lu, statut non-egal, aucune exception', () => {
  /** @type {[any[], any, RegExp][]} */ const cas = [
    [[{ pret: 'p-inconnu', compte: '164100', entree: 't-un' }], null, /prêt inconnu/],
    [[{ pret: 'p-un', compte: '164100', entree: 't-annuel' }], { prets: ['p-un'], tableaux: [{ ...tab('t-annuel', NORMAL), couverture: 'annuelle' }] }, /couverture contrat/],
    [[{ pret: 'p-un', compte: '165000', entree: 't-un' }], null, /compte d'emprunt 16/],
    [[{ pret: 'p-un', compte: '168800', entree: 't-un' }], null, /compte d'emprunt 16/],
    [[...R1, { pret: 'p-un', compte: '164100', entree: 't-un' }], null, /prêt en double/],
    [[{ pret: 'p-un' }], null, /illisible/],
    [/** @type {any} */ ('pas une liste'), null, /illisible/]
  ]; // inventé
  for (const [reglage, emp, motif] of cas) {
    const r = controle(base({ reglage, ...(emp ? { emprunts: emp } : {}) }));
    assert.equal(r.statut, 'non-egal', JSON.stringify(reglage)); assert.ok(r.refus.some((/** @type {string} */ x) => motif.test(x)), `${JSON.stringify(reglage)} : ${JSON.stringify(r.refus)}`);
    assert.notEqual(entree(r, '164100').statut, 'egal', JSON.stringify(reglage));
  }
});

test('164-18 société sans compte 16 ni réglage (Chelsy) : contrôle absent (null)', () => {
  assert.equal(controle({ an: AN, balance: B({ '512000': 10, '455000': -10 }), ecritures: [], reglage: undefined, emprunts: undefined }), null); // inventé
  assert.equal(controle({ an: AN, balance: B({ '512000': 10 }), ecritures: [], reglage: [], emprunts: undefined }), null); // inventé
});

test('164-19 montant non entier, restant négatif ou date d\'échéance absente dans la lecture : tableau-non-lu, aucune exception', () => {
  /** @type {any[][]} */ const mauvais = [
    NORMAL.map((x, i) => (i === 2 ? { ...x, crd: 300.5 } : x)), NORMAL.map((x, i) => (i === 2 ? { ...x, crd: '300' } : x)), NORMAL.map((x, i) => (i === 2 ? { ...x, crd: -1 } : x)),
    NORMAL.map((x, i) => (i === 1 ? { ...x, date: null } : x)), NORMAL.map((x, i) => (i === 1 ? { ...x, date: '2030-12-04' } : x)), [null, ...NORMAL]
  ]; // inventé
  for (const e of mauvais) {
    const r = controle(base({ emprunts: { prets: ['p-un'], tableaux: [{ ...tab('t-un', NORMAL), lecture: lecture(e) }] } }));
    assert.equal(entree(r, '164100').statut, 'tableau-non-lu', JSON.stringify(e)); assert.equal(r.statut, 'non-egal');
  }
  const sans = controle(base({ emprunts: { prets: ['p-un'], tableaux: [{ ...tab('t-un', NORMAL), lecture: { echeances: null } }] } }));
  assert.equal(entree(sans, '164100').statut, 'tableau-non-lu');
  const solde = controle(base({ balance: { '164100': { solde: 1.5 } } })); // inventé
  assert.equal(entree(solde, '164100').statut, 'tableau-non-lu');
});

test('164-20 échéance datée du 31/12 mais prélevée en janvier (F4) : le solde garde la dette, le tableau dit le restant après l\'échéance : ecart, jamais egal', () => {
  const e = [{ ...NORMAL[0], date: '2030-11-30' }, { ...NORMAL[1], date: '2030-12-31', crd: 300 }, { ...NORMAL[2], date: '2031-01-31', crd: 200 }]; // inventé
  const r = controle(base({ balance: B({ '164100': -400 }), emprunts: { prets: ['p-un'], tableaux: [{ ...tab('t-un', NORMAL), lecture: lecture(e) }] } })); // inventé : prélèvement de décembre en janvier
  assert.equal(entree(r, '164100').statut, 'ecart'); assert.equal(entree(r, '164100').ecart, 100);
});

// ---------- M1 : mêmes refus que prets-bilan.js › lireCapitalRestant, rejoués sur les mêmes échéances inventées ----------
const lcl = (/** @type {string} */ d, /** @type {string} */ reste) => `ECH ${d}  ${['90,00', '10,00', '0,00', '0,00', '100,00', reste, '0,00', reste].map((x) => x.padStart(12)).join('  ')}`; // inventé (forme de tests/compta-lot30.test.js)
const fr = (/** @type {number} */ c) => `${Math.floor(c / 100)},${String(c % 100).padStart(2, '0')}`;
test('164-M1 concordance avec lireCapitalRestant : mêmes restants retenus et mêmes refus sur les mêmes échéances (normal, soldé, aucune avant, arrêté, première seule)', () => {
  /** @type {[string, number[]][]} */ const series = [['2030-10', [27000, 18000, 9000, 0]], ['2030-11', [27000, 18000, 9000]], ['2030-09', [18000, 9000, 0]], ['2031-01', [18000, 9000, 0]], ['2030-08', [27000, 18000, 9000]], ['2030-12', [18000, 9000, 0]]]; // inventé
  for (const [du, crds] of series) {
    const e = ech(du, crds), texte = e.map((x) => lcl(`${x.date.slice(8, 10)}/${x.date.slice(5, 7)}/${x.date.slice(0, 4)}`, fr(x.crd))).join('\n');
    const lu = /** @type {any} */ (lireCapitalRestant(texte, 'lcl', AN)), nous = restant(e, AN);
    assert.deepEqual(nous.ok ? { ok: true, crd: nous.crd, date: nous.date } : { ok: false, raison: nous.raison }, lu.ok ? { ok: true, crd: lu.crd, date: lu.date } : { ok: false, raison: lu.raison }, `${du} ${crds}`);
  }
});

// ---------- branchement dans le journal (journal-entite.js) : lecture seule ----------
const CFG0 = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { k0: '512000' }, journaux: { k0: { code: 'BQ' } }, contreparties: { 'r-pret': '164100', 'r-frais': '627500' }, od: {} }; // inventé
const CFG = { ...CFG0, emprunts: R1 }; // inventé
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const cl = (/** @type {any[]} */ ls) => ({ colonnes: COL, compteurs: { lignes: ls.length }, lignes: ls.map((l) => COL.map((c) => l[c] ?? null)) });
let k = 0;
const L = (/** @type {string} */ date, /** @type {number} */ m, /** @type {string} */ r, /** @type {any} */ o = {}) => { k++; return { id: `k0|j|${k}`, compte: 'k0', date: `${AN}-${date}`, montant: m, libelle: `LIGNE ${r}`, regle: r, type: 'x', famille: 3, statut: 'a-prouver', raison: 'raison du classement inventée', preuve: null, ...o }; }; // inventé
const lignesPret = () => { k = 0; return [L('09-20', 500, 'r-pret'), L('11-04', -100, 'r-pret', { famille: 1, statut: 'reliee', preuve: `${NORMAL[1].cle}:capital ${DOC_A}` }), L('12-04', -100, 'r-pret', { famille: 1, statut: 'reliee', preuve: `${NORMAL[2].cle}:capital ${DOC_A}` }), L('12-10', -7, 'r-frais')]; }; // inventé
const journal = (/** @type {any} */ cfg, /** @type {any[]} */ ls, /** @type {any} */ plus = {}) => JE.journalEntite(/** @type {any} */ ({ an: AN, cfg, entite: 'X', classement: cl(ls), fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, ...plus }));
const EMP = { prets: ['p-un'], tableaux: [tab('t-un', NORMAL)] }; // inventé

test('164-J1 journal : controles.emprunts rangé (egal) ; écritures, balance, statuts, comparaison et autres contrôles identiques au journal sans le contrôle', () => {
  const avec = journal(CFG, lignesPret(), { emprunts: EMP }), sans = journal(CFG0, lignesPret());
  const e = avec.journal.controles.emprunts;
  assert.equal(e.statut, 'egal', JSON.stringify(e)); assert.deepEqual(e.comptes.map((/** @type {any} */ x) => [x.compte, x.solde, x.restant_du, x.statut]), [['164100', 300, 300, 'egal']]);
  assert.deepEqual(avec.journal.ecritures, sans.journal.ecritures); assert.deepEqual(avec.journal.balance, sans.journal.balance);
  assert.deepEqual(avec.statuts, sans.statuts); assert.deepEqual(avec.comparaison, sans.comparaison);
  const { emprunts: _a, ...ka } = avec.journal.controles, { emprunts: _s, ...ks } = sans.journal.controles;
  assert.deepEqual(ka, ks);
  assert.equal(sans.journal.controles.emprunts.statut, 'non-egal', 'sans réglage, le 164 de la balance est dit : aucun prêt déclaré');
});

test('164-J2 journal : le statut des lignes du 164 (dont un à-nouveau repris) ne change pas ; contrôle relancé = même résultat', () => {
  const avec = journal(CFG, lignesPret(), { emprunts: EMP }), b = journal(CFG, lignesPret(), { emprunts: EMP });
  assert.deepEqual(avec.journal.controles.emprunts, b.journal.controles.emprunts);
  const ls = (/** @type {any} */ r) => r.journal.ecritures.flatMap((/** @type {any} */ x) => x.lignes).filter((/** @type {any} */ y) => y.compte === '164100').map((/** @type {any} */ y) => [y.statut, y.raison]);
  assert.deepEqual(ls(avec), ls(journal(CFG0, lignesPret())));
  const bal = { '164100': { debit: 200, credit: 500, solde: -300, statut: 'repris-n-1', a_prouver: 0 } }; // inventé : statut repris de N-1
  const r = controle(base({ balance: bal }));
  assert.equal(r.statut, 'egal'); assert.equal(bal['164100'].statut, 'repris-n-1', 'balance jamais modifiée');
});

test('164-J3 journal sans compte 16 ni réglage (Chelsy) : aucun champ controles.emprunts, journal identique à celui de la base (version mise à null)', () => {
  k = 0;
  const r = journal(CFG0, [L('05-10', 900, 'r-frais'), L('06-10', -7, 'r-frais')]); // inventé
  assert.equal('emprunts' in r.journal.controles, false);
  assert.equal(createHash('sha256').update(JSON.stringify({ ...r, journal: { ...r.journal, version: null } })).digest('hex').slice(0, 16), EMPREINTE_SANS_16, 'journal sans compte 16 changé');
  const J = req('../config/journal-entites.json');
  assert.ok(!J.entites.CHELSY.emprunts, 'CHELSY sans réglage emprunts'); assert.ok(!(J.lmnp && J.lmnp.emprunts), 'location meublée sans réglage');
});
const EMPREINTE_SANS_16 = 'e8402c324b1048fe'; // calculée sur la base b4e6ac13 (avant le lot), version du journal mise à null

test('164-J4 lecteur de l\'écran inchangé par ce lot : controlesSociete dit toujours null avec un compte 16 dans la balance, même avec controles.emprunts « egal »', () => {
  const v = { controles: { equilibre: true, soldes_banque: [{ egal: true, date: `${AN}-12-31` }], emprunts: { version: 'restant-du-entite-1', statut: 'egal', comptes: [] } }, balance: { '164100': {} }, comparaison: { sansCause: 0, lignes: [{ egal: true }], resultat_avant_is: { egal: true } } }; // inventé
  assert.equal(controlesSociete(v, AN), null);
});

// ---------- réglage réel ----------
test('164-C réglage réel : FCI seul a emprunts, prêt du classement, entrée de documents du tableau à couverture contrat, compte = compte « CAPITAL » des échéances, source écrite', () => {
  const J = req('../config/journal-entites.json'), C = req('../config/classement-entites.json');
  const E = J.entites.FCI.emprunts;
  assert.ok(Array.isArray(E) && E.length === 1, 'un prêt déclaré');
  const p = E[0];
  assert.ok(C.entites.FCI.prets.some((/** @type {any} */ x) => x.id === p.pret), 'prêt du classement');
  const d = C.entites.FCI.documents.find((/** @type {any} */ x) => x.id === p.entree);
  assert.ok(d && d.couverture === 'contrat' && d.lecteur === 'tableau-pret-ca', 'entrée du tableau du prêt');
  assert.ok(J.entites.FCI.compte_libelle.some((/** @type {any} */ x) => (x.regles || []).includes('fci-pret') && x.noms && x.noms.CAPITAL === p.compte), 'compte lu dans le réglage des échéances (« CAPITAL »)');
  assert.match(J.entites.FCI._emprunts, /FCI-164-controle-1/);
  for (const [n, c] of Object.entries(/** @type {Record<string, any>} */ (J.entites))) if (n !== 'FCI') assert.ok(!c.emprunts, `${n} sans réglage emprunts`);
  const r = controle({ an: AN, balance: B({ [p.compte]: -300 }), ecritures: [], reglage: E, emprunts: { prets: C.entites.FCI.prets.map((/** @type {any} */ x) => x.id), tableaux: [{ ...tab(p.entree, NORMAL) }] } }); // inventé
  assert.equal(r.statut, 'egal', JSON.stringify(r));
});

// ---------- route : tableau pris par annuelsControles (aucune relecture) ; panne de la base (M5) ----------
const m = new Date('2026-01-01T00:00:00Z');
test('164-R1 route : FCI : le calcul reçoit les prêts du classement et le tableau rendu par annuelsControles ; jeu rangé avec controles.emprunts ; CHELSY : rien', async () => {
  /** @type {any[]} */ const vus = [];
  const calcul = (/** @type {any} */ x) => { vus.push(x); return JE.journalEntite(x); };
  const faits = creerFaits(stockageMemoire());
  const r = await API.rangerJournalEntite(2030, 'FCI', { premiereAnnee: 2040, faits, base: async () => [], maintenant: m, calcul });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  const x = vus[0].emprunts;
  assert.ok(x && x.prets.includes('fci-pret-ca'), JSON.stringify(x));
  const t = x.tableaux.find((/** @type {any} */ y) => y.id === 'pret-pge');
  assert.ok(t && t.couverture === 'contrat' && t.doc === null && t.lecture === null, JSON.stringify(t));
  const jeu = (await faits.jeuActif('journal-fci', 2030)).valeur;
  assert.equal(jeu.controles.emprunts.statut, 'non-egal'); assert.equal(jeu.controles.emprunts.comptes[0].statut, 'tableau-non-lu');
  const vus2 = /** @type {any[]} */ ([]);
  await API.rangerJournalEntite(2030, 'CHELSY', { premiereAnnee: 2040, faits: creerFaits(stockageMemoire()), base: async () => [], maintenant: m, calcul: (/** @type {any} */ y) => { vus2.push(y); return JE.journalEntite(y); } });
  assert.equal('emprunts' in vus2[0], false);
});

test('164-R2 panne « service saturé » (M5) : faits.jeuActif rejette pendant annuelsControles ⇒ la route rejette, aucun jeu rangé', async () => {
  const faits = creerFaits(stockageMemoire());
  const muet = { ...faits, jeuActif: async (/** @type {string} */ nom, /** @type {number} */ an) => { if (String(nom).startsWith('documents-fci-pret-pge')) throw new Error('base muette'); return faits.jeuActif(nom, an); } };
  await assert.rejects(API.rangerJournalEntite(2030, 'FCI', { premiereAnnee: 2040, faits: /** @type {any} */ (muet), base: async () => [], maintenant: m }), /base muette/);
  assert.equal(await faits.jeuActif('journal-fci', 2030), null);
});

test('164-R3 empruntsLus : couverture de chaque entrée de documents, tableau et document tels que rendus par annuelsControles', () => {
  const a = [{ id: 'pret-pge', jeu: 'jeu:x', doc: DOC_A, lecture: lecture(NORMAL) }, { id: 'conventions', jeu: null, doc: null, lecture: null }]; // inventé
  const r = API.empruntsLus('FCI', a);
  assert.ok(r.prets.includes('fci-pret-ca'));
  assert.deepEqual(r.tableaux.find((/** @type {any} */ x) => x.id === 'pret-pge'), { id: 'pret-pge', couverture: 'contrat', jeu: 'jeu:x', doc: DOC_A, lecture: lecture(NORMAL) });
});

// ---------- forme des journaux ----------
test('164-F forme des journaux : chaque champ de controles.emprunts est connu de config/forme-journaux.json', () => {
  const r = journal(CFG, lignesPret(), { emprunts: EMP });
  const v = { ...r.journal.controles.emprunts, refus: ['refus inventé'] }; // inventé : la liste des refus aussi
  const F = req('../config/forme-journaux.json').journaux.societe, connus = new Set([...F.donnees, ...Object.keys(F.exigences)]);
  /** @type {string[]} */ const champs = [];
  const parcourir = (/** @type {any} */ x, /** @type {string} */ c) => { champs.push(c); if (Array.isArray(x)) x.forEach((y) => parcourir(y, `${c}[]`)); else if (x && typeof x === 'object') for (const [kk, y] of Object.entries(x)) parcourir(y, `${c}.${kk}`); };
  parcourir(v, '.controles.emprunts');
  assert.deepEqual([...new Set(champs)].filter((c) => !connus.has(c)), []);
});
