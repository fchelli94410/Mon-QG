// Lot chelsy-qp-preuve-pv-1 (28/12/2026, fiche docs/lancements/LOT-chelsy-qp-preuve-pv-1.json, avis avant code M1 à M4) : le segment
// « preuve du PV » des écritures QP (compta/faits/od-fin.js › segmentPreuvePv, utilisé par preuvePvSci) est un contexte lié
// C-QP-PREUVE-PV, reconnu par un reconnaisseur NOMMÉ et connu du code (aucune regex en config), valant seulement avec
// P-QP-CONTREPARTIE sur la même raison. Statuts, montants et raisons inchangés ; jamais « juste » ni « prouvé ».
// Données, dates et sources inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { idCase } from '../compta/faits/liasse-cases.js';
import { compterEtape38, LIASSE_ATTENTE, verifierAttente, decouperRaison, RECONNAISSEURS } from '../compta/faits/liasse-etape38.js';
import { RAISON_QP_CONTREPARTIE, PAPIER_QP_CONTREPARTIE, segmentPreuvePv, lirePreuvePv, dateIsoStricte } from '../compta/faits/od-fin.js';
import { VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';

const req = createRequire(import.meta.url);
const src = (/** @type {string} */ f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const L = { cases: [{ formulaire: '2033-A', case: '010' }, { formulaire: '2033-A', case: '012' }, { formulaire: '2033-A', case: '014' }, { formulaire: '2033-B', case: '210' }] };
const [A, B, C, D] = L.cases.map((c) => idCase(c.formulaire, c.case));
const ap = (/** @type {string} */ raison) => ({ statut: 'a-prouver', raison });
const ok = { statut: 'juste' };
const e38 = (/** @type {any} */ statuts, /** @type {any} */ ctx = {}) => compterEtape38(statuts, L, ctx);
const etat = (/** @type {any} */ r, /** @type {string} */ id) => (r.bloquantes_ids.includes(id) ? 'bloquante' : r.papiers.some((/** @type {any} */ p) => p.cases_en_attente.includes(id)) ? 'attente' : 'autre');
const papiersDe = (/** @type {any} */ r, /** @type {string} */ id) => r.papiers.filter((/** @type {any} */ p) => p.cases.includes(id)).map((/** @type {any} */ p) => p.id).sort();
const somme = (/** @type {any} */ r) => assert.equal(r.justes + r.en_attente + r.bloquantes, r.total);
const seul = (/** @type {string} */ raison) => e38({ [A]: ap(raison), [B]: ok, [C]: ok, [D]: ok });

// sources inventées, comme le cas réel : parenthèses, guillemets et un « ; » intérieur
const SIG = 'page 3 du PDF (signature « gérant ; associé »)'; // inventé
const STA = 'statuts « article 12 » (version de 2027)'; // inventé
const PV = segmentPreuvePv('2030-05-15', SIG, STA); // inventé
const RR = `${RAISON_QP_CONTREPARTIE} ; ${PV}`;

test('pv-1 : cas réel (QP-sci-2) : raison des QP rendue par la vraie construction : en attente du papier P-QP-CONTREPARTIE, rien hors liste', () => {
  assert.deepEqual(decouperRaison(RR)?.slice(-1), [PV], 'le « ; » intérieur des sources est gardé par le découpage');
  const r = seul(RR);
  assert.equal(etat(r, A), 'attente'); assert.deepEqual(papiersDe(r, A), ['P-QP-CONTREPARTIE']);
  assert.deepEqual(r.segments_hors_liste, []);
  assert.equal(r.justes, 3); assert.equal(r.total, 4); somme(r);
  assert.equal(r.liste, 'liasse-attente-10');
});

test('pv-1b : même cas par la jambe du compte courant (« compte <n> à prouver ») : en attente ; une autre ligne bloquante du compte la garde bloquante (règle du pire)', () => {
  const n = '4550001'; // inventé
  const L1 = { num: 'OD-7', source: 'qp-sci-2', compte: n, montant: 1, raison: RR }; // inventé
  const J = (/** @type {any[]} */ lignes) => ({ balance: { [n]: { statut: 'a-prouver' } }, statuts: [], ecritures: lignes.map((y) => ({ num: y.num, source: y.source, lignes: [{ compte: y.compte, statut: 'a-prouver' }] })), controles: { ok: true, a_prouver: lignes } });
  let r = e38({ [A]: ap(`compte ${n} à prouver`), [B]: ok, [C]: ok, [D]: ok }, { journal: J([L1]) });
  assert.equal(etat(r, A), 'attente'); assert.deepEqual(papiersDe(r, A), ['P-QP-CONTREPARTIE']); assert.deepEqual(r.segments_hors_liste, []);
  r = e38({ [A]: ap(`compte ${n} à prouver`), [B]: ok, [C]: ok, [D]: ok }, { journal: J([L1, { num: 'BQ-3', source: 'b3', compte: n, montant: 1, raison: 'texte libre hors liste' }]) }); // inventé
  assert.equal(etat(r, A), 'bloquante');
});

test('pv-2 : piège QP-sci-1 : preuve reconnue, mais réserve et limite hors liste : bloquante, segments gardés hors liste', () => {
  const r = seul(`${RR} ; réserve : feuille de présence datée autrement ; limite de la lecture : date de signature non imprimée`); // inventé
  assert.equal(etat(r, A), 'bloquante');
  assert.deepEqual(r.segments_hors_liste, ['limite de la lecture : date de signature non imprimée', 'réserve : feuille de présence datée autrement']);
});

test('pv-3 : segments qui ressemblent : échec de preuvePvSci, fin différente, texte ajouté, signature ou statuts manquants ou inversés : bloquants', () => {
  const faux = [
    "PV de l'AG de la SCI : AG hors de l'exercice 2030", // inventé
    PV.replace(' : exercice et montant prouvés (rattachement à la décision d\'AG)', ' : exercice prouvé'),
    `${PV} en partie`,
    `${PV})`,
    PV.replace(`, signature vue (${SIG})`, ''),
    PV.replace(`, statuts lus (${STA})`, ''),
    `PV de l'AG du 2030-05-15 lu (fait enregistré, deux lectures, texte du PDF vérifié), statuts lus (${STA}), signature vue (${SIG}) : exercice et montant prouvés (rattachement à la décision d'AG)`, // inventé
    `x ${PV}`,
    PV.replace('deux lectures', 'une lecture'),
  ];
  for (const s of faux) {
    assert.equal(lirePreuvePv(s), null, s);
    const r = seul(`${RAISON_QP_CONTREPARTIE} ; ${s}`);
    assert.equal(etat(r, A), 'bloquante', s);
    assert.ok(r.segments_hors_liste.length >= 1, s);
  }
});

test('pv-4 : PV absent ou non prouvé (raison aFournirSci, aucune écriture) : inchangé, bloquant', () => {
  const r = seul("quote-part SCI sci-x : aucune écriture (sans PV d'attribution lu et prouvé) : PV de l'AG de la SCI : AG hors de l'exercice 2030 ; à fournir : statuts de la SCI"); // inventé
  assert.equal(etat(r, A), 'bloquante');
});

test('pv-5 : dates mal formées ou irréelles (M2 : aller-retour AAAA-MM-JJ) : bloquantes', () => {
  for (const d of ['2025-1-5', '2025-13-40', '25-06-30', '', '2025-06-30 x', '2025-02-30', '2025-04-31', '2025-00-10', ' 2025-06-30']) {
    assert.equal(dateIsoStricte(d), false, d);
    const s = segmentPreuvePv(d, SIG, STA);
    assert.equal(lirePreuvePv(s), null, d);
    assert.equal(etat(seul(`${RAISON_QP_CONTREPARTIE} ; ${s}`), A), 'bloquante', d);
  }
  for (const d of ['2025-06-30', '2024-02-29', '2025-12-31']) assert.equal(dateIsoStricte(d), true, d);
  assert.equal(dateIsoStricte('2025-02-29'), false);
  assert.equal(dateIsoStricte(/** @type {any} */ (20250630)), false);
});

test('pv-6 : deux segments preuve du PV dans la même raison : bloquant, le second gardé hors liste', () => {
  let r = seul(`${RR} ; ${segmentPreuvePv('2030-06-01', 'p. 1', 'p. 2')}`); // inventé
  assert.equal(etat(r, A), 'bloquante'); assert.equal(r.segments_hors_liste.length, 1);
  r = seul(`${RR} ; ${PV}`);
  assert.equal(etat(r, A), 'bloquante');
});

test('pv-7 : sources vides, blanches, déséquilibrées, trop longues, ou découpage ambigu (M3) : bloquantes', () => {
  const mauvaises = ['', '   ', ' p. 2', 'p. 2 ', 'p. 2)', '(p. 2', ')p. 2(', '« p. 2', 'p. 2 »', '» p. 2 «', 'x'.repeat(301),
    `p. 2), statuts lus (p. 3`, `p. 2), signature vue (p. 3`];
  for (const m of mauvaises) for (const [sg, st] of [[m, STA], [SIG, m]]) {
    const s = segmentPreuvePv('2030-05-15', sg, st);
    assert.equal(lirePreuvePv(s), null, JSON.stringify([sg, st]));
    assert.equal(etat(seul(`${RAISON_QP_CONTREPARTIE} ; ${s}`), A), 'bloquante', JSON.stringify([sg, st]));
  }
  // une « ) » en trop ne fait pas rendre null au découpage : le contrôle d'équilibre des sources est nécessaire
  assert.ok(decouperRaison(`${RAISON_QP_CONTREPARTIE} ; ${segmentPreuvePv('2030-05-15', 'p. 2)', STA)}`));
  // 300 caractères : accepté ; reconstruction exacte par la fonction de od-fin.js
  const long = 'x'.repeat(300), s = segmentPreuvePv('2030-05-15', long, STA);
  assert.deepEqual(lirePreuvePv(s), { date: '2030-05-15', signature: long, statuts: STA });
  assert.deepEqual(lirePreuvePv(PV), { date: '2030-05-15', signature: SIG, statuts: STA });
  assert.equal(lirePreuvePv(/** @type {any} */ (null)), null);
});

test('pv-8 : preuve du PV sans P-QP-CONTREPARTIE sur la même raison (compte courant non décidé) : bloquante', () => {
  for (const devant of ['nature du compte courant à prouver', 'à prouver : contrepartie du produit au compte courant, sans paiement en banque']) {
    const r = seul(`${devant} ; ${PV}`);
    assert.equal(etat(r, A), 'bloquante', devant);
  }
  assert.equal(etat(seul(PV), A), 'bloquante');
});

test('pv-9 : case juste ou de statut autre que « a-prouver » portant le segment : inchangée', () => {
  const r = e38({ [A]: { statut: 'juste', raison: RR }, [B]: { statut: 'ecart', raison: RR }, [C]: { statut: 'illisible', raison: RR }, [D]: ap(RR) });
  assert.equal(r.justes, 1); assert.deepEqual(r.bloquantes_ids.sort(), [B, C].sort()); assert.equal(etat(r, D), 'attente'); somme(r);
});

test('pv-10 (M1) : liste réelle version 6, contexte C-QP-PREUVE-PV à reconnaisseur nommé, aucune regex en config', () => {
  assert.equal(LIASSE_ATTENTE.version, 'liasse-attente-10');
  const brut = req('../config/liasse-attente.json');
  const c = brut.contextes.find((/** @type {any} */ x) => x.id === 'C-QP-PREUVE-PV');
  assert.deepEqual(Object.keys(c).sort(), ['id', 'papiers', 'reconnaisseur', 'source']);
  assert.equal(c.reconnaisseur, 'preuve-pv-sci'); assert.deepEqual(c.papiers, ['P-QP-CONTREPARTIE']); // lot chelsy-cc-sci-3 : papiers permis élargis ; lot chelsy-qp-prouve-1 : P-QP-PAIEMENT retiré (code mort)
  assert.deepEqual(Object.keys(RECONNAISSEURS), ['preuve-pv-sci']); // lot chelsy-cc-sci-3 ; lot chelsy-qp-prouve-1 : « releve-cc-sci » retiré (code mort)
  assert.ok(Object.isFrozen(RECONNAISSEURS));
  for (const x of brut.contextes) assert.ok(!('motifs' in x) && !('motif' in x) && !('regex' in x), x.id);
  // preuvePvSci fabrique son segment par segmentPreuvePv (une seule source du texte)
  assert.match(src('compta/faits/od-fin.js'), /raison: `\$\{segmentPreuvePv\(v\.date_decision, c\.source\.trim\(\), st\.source\.trim\(\)\)\}\$\{reserve\}\$\{limite\}`/);
  assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-44');
});

test('pv-11 (M1) : verifierAttente : reconnaisseur inconnu, sans papier, papier inconnu, mêlé à textes ou forme, clé en plus = erreur ; C-ALTERNATIVE gardé', () => {
  const p = [{ id: 'P-A', papier: 'p', source: 's', motifs: ['^a$'] }];
  const ALT = { id: 'C-ALTERNATIVE', forme: 'compte <n> : <partie du réglage>', source: 's' };
  const bon = { id: 'C-Y', reconnaisseur: 'preuve-pv-sci', papiers: ['P-A'], source: 's' };
  assert.doesNotThrow(() => verifierAttente({ version: 'v', papiers: p, contextes: [ALT, bon] }));
  assert.doesNotThrow(() => verifierAttente({ version: 'v', papiers: p, contextes: [ALT] }));
  const err = (/** @type {any} */ c) => assert.throws(() => verifierAttente({ version: 'v', papiers: p, contextes: [ALT, c] }), /liasse-attente/);
  err({ ...bon, reconnaisseur: 'inconnu' });
  err({ ...bon, reconnaisseur: 'toString' });
  err({ ...bon, reconnaisseur: '^PV .*$' });
  err({ ...bon, papiers: [] });
  err({ id: 'C-Y', reconnaisseur: 'preuve-pv-sci', source: 's' });
  err({ ...bon, papiers: ['P-B'] });
  err({ ...bon, textes: ['a b'] });
  err({ ...bon, forme: 'x' });
  err({ ...bon, motif: '^x$' });
  err({ ...bon, source: '' });
  err({ ...bon, reconnaisseur: 3 });
  assert.throws(() => verifierAttente({ version: 'v', papiers: p, contextes: [bon, { ...bon, id: 'C-Z' }] }), /liasse-attente/); // même reconnaisseur deux fois
  // C-ALTERNATIVE toujours accepté et toujours appliqué (contexte du réglage comptes_a_prouver)
  const r = e38({ [A]: ap('compte 4550001 : classement possible en 1 ; convention non rangée'), [B]: ok, [C]: ok, [D]: ok }, { comptes_a_prouver: { 4550001: 'classement possible en 1 ; convention non rangée' } }); // inventé
  assert.equal(etat(r, A), 'attente');
});
