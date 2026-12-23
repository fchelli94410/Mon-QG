// Lot A23e (action 23) : durée d'amortissement usuelle de chaque achat, avec son texte officiel. Fiche : docs/lancements/LOT-A23e.json.
// Données inventées : aucun montant, nom ni compte réel (dépôt public) ; chaque montant porte la marque « inventé ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { acquisitionsLmnp } from '../compta/preuves/acquisitions.js';
import { dureeUsuelle } from '../compta/preuves/durees-usuelles.js';
import { dotationsJours } from '../compta/preuves/dotations-jours.js';
import { par, b2, c2, fec } from './aide-acquisitions.js';

const FIN = createRequire(import.meta.url)('../config/fin-lmnp.json'), CFG = FIN.acquisitions, TABLE = CFG.durees_usuelles;
/** plan d'un achat au libellé donné, lu par le vrai chemin @param {string} libelle @param {string} [compte] */
const plan = (libelle, compte = '218420') => par(acquisitionsLmnp({ ...b2, fec: fec.map((l) => (l.cle === 'f1' ? { ...l, libelle, compte } : l)) }), 'f1').plan;
const absente = (/** @type {string} */ raison) => ({ statut: 'absente', raison });

test('A23e-1 : nature de chaque libellé réel (objet seul), durée, texte et paragraphe', () => {
  /** @type {[string, string, string, number][]} */ const cas = [['ASPIRATEUR', '218430', 'electromenager', 10], ['CAFETIERE', '218430', 'electromenager', 10], ['PLAQUE DE CUISSON', '218430', 'electromenager', 10],
    ['RADIATEURS', '218420', 'equipement-pose', 10], ['CHAUFFE EAU', '218110', 'equipement-pose', 10], ['PARE DOUCHE', '218410', 'equipement-pose', 10], ['Pare-douche', '218410', 'equipement-pose', 10],
    ['TOITURE', '213400', 'toiture', 25], ['ETANCHEITE', '213400', 'etancheite', 15], ['STRUCTURE GROS ŒUVRE', '213400', 'gros-oeuvre', 50],
    ['INSTALLATIONS ELECTRIQUES', '218140', 'electricite', 25], ['AGENCEMENTS INTERIEURS', '218140', 'agencements', 15]];
  for (const [lib, compte, nature, ans] of cas) {
    const p = plan(`ZORGLUB ${lib}`, compte), u = p.duree_usuelle;
    assert.equal(u.statut, 'usuelle', lib); assert.equal(u.nature, nature, lib); assert.equal(u.ans, ans, lib);
    assert.match(u.texte, /^BOI-BIC-AMT-/); assert.match(u.paragraphe, /§ \d/); assert.ok(u.fourchette);
    assert.ok(p.composant, `${lib} : composant`);
  }
  assert.deepEqual(plan('ZORGLUB LITERIE', '218410').duree_usuelle, absente('duree-sans-texte'));
});

test('A23e-2 : indicative : plan toujours à prouver, durée jamais écrite, interrupteur de la source inchangé ; contrôle conforme', () => {
  const p = plan('ZORGLUB TOITURE');
  assert.equal(p.statut, 'a-prouver'); assert.equal(p.duree_ans, null); assert.equal(p.source_lue, false); assert.ok(p.raisons.includes('duree-source-non-lue'));
  assert.equal(CFG.composants_source.lue, false);
  assert.deepEqual(c2(acquisitionsLmnp(b2)), []);
  const faux = acquisitionsLmnp(b2); par(faux, 'f2').plan.duree_usuelle.ans = 5;
  assert.ok(c2(faux).some((x) => x.startsWith('f2')), 'contrôle : durée changée après coup');
});

test('A23e-3 : deux natures, mot collé, nature inconnue, libellé vide = aucune durée, raison dite', () => {
  for (const lib of ['TOITURE ET ELECTRICITE', 'TOITURES2', 'PARADOUCHE', 'KRONKO MACHIN', 'PLAQUE', 'ELECTRIQUE', 'OEUVRE']) assert.deepEqual(plan(lib).duree_usuelle, absente('duree-nature-inconnue'), lib);
  assert.equal(plan('RADIATEUR ELECTRIQUE').duree_usuelle.nature, 'equipement-pose', '« electrique » seul n\'est pas un motif');
  for (const x of ['', null, undefined, 12]) assert.deepEqual(dureeUsuelle(/** @type {any} */ (x), TABLE), absente('duree-nature-inconnue'), String(x));
});

test('A23e-4 : terrain, crédits et lignes de banque : jamais de durée usuelle', () => {
  const r = acquisitionsLmnp({ ...b2, fec: [...fec, { cle: 'fc', journal: 'OD', date: '2025-09-01', compte: '218400', libelle: 'TOITURE', debit: 0, credit: 1000, ecriture: 'ec' }] }); // inventé
  assert.ok(r.acquisitions.some((/** @type {any} */ a) => a.terrain) && r.acquisitions.some((/** @type {any} */ a) => a.montant < 0));
  for (const a of r.acquisitions) assert.equal('duree_usuelle' in a.plan, a.source === 'fec' && a.montant > 0 && !a.terrain, a.cle);
});

test('A23e-5 : table de la config complète et fermée ; ligne incomplète ignorée', () => {
  const mots = TABLE.natures.flatMap((/** @type {any} */ n) => n.mots);
  assert.equal(new Set(mots).size, mots.length, 'un mot, une nature');
  assert.equal(new Set(TABLE.natures.map((/** @type {any} */ n) => n.id)).size, TABLE.natures.length);
  for (const n of TABLE.natures) for (const m of n.mots) {
    assert.match(m, /^[a-z]+( [a-z]+)*$/, m);
    assert.equal(dureeUsuelle(m, TABLE).statut, n.ans === null ? 'absente' : 'usuelle', m);
  }
  const code = readFileSync(new URL('../compta/preuves/durees-usuelles.js', import.meta.url), 'utf8');
  assert.deepEqual([...new Set([...code.matchAll(/absente\('([a-z-]+)'\)/g)].map((m) => m[1]))].sort(), Object.keys(TABLE.raisons).sort());
  const n = TABLE.natures[0], lib = n.mots[0];
  for (const x of [{ texte: '' }, { paragraphe: null }, { lu_le: null }, { lu_le: 'hier' }, { fourchette: undefined }, { ans: 12.5 }, { ans: 0 }, { ans: '50' }, { ans: undefined }]) assert.deepEqual(dureeUsuelle(lib, { natures: [{ ...n, ...x }] }), absente('duree-nature-inconnue'), JSON.stringify(x));
  for (const t of [null, {}, { natures: null }, { natures: [null, { mots: 'x' }] }]) assert.deepEqual(dureeUsuelle(lib, t), absente('duree-nature-inconnue'));
});

const L = (/** @type {any} */ x) => ({ numero: 'N1', compte: '218400', bien: 'b1', debut: '2025-07-01', designation: 'Zorglub', valeur: 1000, duree: 5, amortDebut: 0, dotation: 100, amortFin: 100, ...x }); // inventé
const U = (/** @type {number} */ ans) => ({ statut: 'a-prouver', duree_ans: null, duree_usuelle: { statut: 'usuelle', nature: 'x', ans, fourchette: 'x', texte: 'x', paragraphe: '§ 1', lu_le: '2026-12-23' } });
const A = (/** @type {any} */ x) => ({ cle: 'f1', source: 'fec', compte: '218400', date: '2025-07-01', montant: 100000, terrain: false, statut: 'a-prouver', raisons: ['paiement-absent'], plan: U(10), ...x }); // inventé
const d = (/** @type {any[]} */ lignes, /** @type {any} */ acq) => dotationsJours({ an: 2025, immos: { au: '2025-12-31', terrains: [], lignes }, acquisitions: acq && { acquisitions: acq, controle: [] }, misesEnService: [] });

test('A23e-6 : durée du cabinet plus courte, plus longue ou égale : dotation usuelle à côté, écart, note', () => {
  const [x] = d([L({})], [A({})]).lignes;
  assert.equal(x.dotation, 10082); assert.equal(x.dotation_usuelle, 5041); assert.equal(x.ecart_usuel, -5041); assert.equal(x.note_duree, 'duree-cabinet-differente'); // 184 jours sur 365, inventé
  const [y] = d([L({ duree: 20, dotation: 25 })], [A({})]).lignes; // inventé
  assert.equal(y.note_duree, 'duree-cabinet-differente'); assert.ok(y.ecart_usuel > 0);
  const [z] = d([L({})], [A({ plan: U(5) })]).lignes;
  assert.equal(z.note_duree, 'duree-usuelle-egale'); assert.equal(z.dotation_usuelle, z.dotation); assert.equal(z.ecart_usuel, 0); assert.equal(z.statut, 'a-prouver');
  assert.ok('duree-cabinet-differente' in FIN.dotations.raisons && 'duree-usuelle-egale' in FIN.dotations.raisons);
});

test('A23e-7 : achat non relié, sans durée usuelle, ou acquisitions en panne : rien de déduit ; bien d\'avant l\'exercice : aucun champ', () => {
  const nul = (/** @type {any} */ x) => { assert.equal(x.dotation_usuelle, null); assert.equal(x.ecart_usuel, null); assert.equal(x.note_duree, null); };
  nul(d([L({})], [A({ montant: 99999 })]).lignes[0]); // inventé
  nul(d([L({}), L({ numero: 'N2' })], [A({})]).lignes[0]);
  nul(d([L({})], [A({ plan: { statut: 'a-prouver', duree_usuelle: absente('duree-sans-texte') } })]).lignes[0]);
  nul(d([L({})], [A({ plan: undefined })]).lignes[0]);
  assert.ok(!('dotation_usuelle' in d([L({})], null).lignes[0]));
  assert.ok(!('dotation_usuelle' in d([L({ debut: '2020-01-01', amortDebut: 500, dotation: 200 })], [A({})]).lignes[0])); // inventé
});

test('A23e-8 : dotations, statuts, raisons et sommes identiques au centime avec et sans durée usuelle', () => {
  const lignes = [L({}), L({ numero: 'N2', debut: '2025-03-01', valeur: 777.77, duree: 3, dotation: 216.05 }), L({ numero: 'A1', debut: '2020-01-01', amortDebut: 500, dotation: 200 })]; // inventé
  const achats = [A({}), A({ cle: 'f2', date: '2025-03-01', montant: 77777 })], sans = achats.map((a) => ({ ...a, plan: { ...a.plan, duree_usuelle: undefined } })); // inventé
  const net = (/** @type {any} */ r) => ({ ...r, lignes: r.lignes.map((/** @type {any} */ { dotation_usuelle, ecart_usuel, note_duree, ...x }) => x) });
  const avec = d(lignes, achats);
  assert.deepEqual(net(avec), net(d(lignes, sans))); assert.ok(avec.lignes.some((/** @type {any} */ x) => x.ecart_usuel));
});
