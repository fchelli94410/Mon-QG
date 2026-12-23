// Faille A15 : écran de contrôle avant dépôt. Un feu par déclaration (rouge : à corriger, orange : à vérifier, vert : prête)
// et ce qui a changé depuis l'an dernier. Sur 2025, il aurait mis la 2042 en rouge (Pinel 7JW oublié).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avantDepot } from '../api/_avant_depot.js';
import { etatPerso } from '../api/_perso.js';
import { testVraisPerso } from './aide-reglages-prives.js';

const ok = { erreurs: [], controles: [{ nom: 'x', ok: true }], points: [] };
const etat = (sur) => ({
  comparaisons: [{ annee: 2026, aVoir: [], disparues: [], nouvelles: [{ case: '7UF', apres: 100, explication: null }], variations: [] }],
  d2044: [{ annee: 2026, ...ok }],
  dri3916: [{ annee: 2026, dri: { controles: [], points: [] }, d3916: { controles: [{ nom: 'case 8UU cochée', ok: true }], points: [] } }],
  regles: [], loiFinances: { alertes: [] },
  calendrier: { echeances: [{ id: 'revenus-2026', date: '2027-05-20', jours: 30, etat: 'à venir', confirmee: true }] },
  ...sur
});

test('tout contrôlé : feu vert, changements listés', () => {
  const r = avantDepot(etat({}), 2026);
  assert.equal(r.feu, 'vert');
  assert.deepEqual(r.changements, [{ case: '7UF', quoi: 'nouvelle', avant: null, apres: 100, explication: null }]);
});

test('case disparue sans raison ou contrôle raté : rouge ; règle à revérifier ou date estimée : orange', () => {
  const disp = { case: '7JW', avant: 4340, explication: null };
  assert.equal(avantDepot(etat({ comparaisons: [{ annee: 2026, aVoir: [disp], disparues: [disp], nouvelles: [], variations: [] }] }), 2026).feu, 'rouge');
  assert.equal(avantDepot(etat({ d2044: [{ annee: 2026, erreurs: [], controles: [{ nom: 'case 4BA', ok: false }], points: [] }] }), 2026).feu, 'rouge');
  assert.equal(avantDepot(etat({ regles: [{ regle: 'pfu', raisons: ['jamais contrôlée'] }] }), 2026).feu, 'orange');
  assert.equal(avantDepot(etat({ calendrier: { echeances: [{ id: 'revenus-2026', date: '2027-05-20', jours: 30, etat: 'à venir', confirmee: false }] } }), 2026).feu, 'orange');
  assert.equal(avantDepot(etat({ calendrier: { echeances: [{ id: 'revenus-2026', date: '2026-05-20', jours: -3, etat: 'en retard', confirmee: true }] } }), 2026).feu, 'rouge');
});

test('déclaration pas encore préparée : orange, jamais vert', () => {
  const r = avantDepot(etat({ comparaisons: [], d2044: [], dri3916: [] }), 2026);
  assert.equal(r.feu, 'orange');
  assert.ok(r.blocs.filter((b) => b.feu === 'orange').length >= 4);
});

testVraisPerso('données réelles : 2025 plus en rouge sur la 2042 (corrective du 30/11/2026 lue le 08/12), 2026 jamais vert tant que rien n’est préparé', () => {
  const e = etatPerso();
  const a25 = e.avantDepot.find((x) => x.annee === e.anneeCloturee), a26 = e.avantDepot.find((x) => x.annee === e.annee);
  assert.notEqual(a25.blocs[0].feu, 'rouge');
  assert.ok(!a25.blocs[0].points.some((p) => /Déficit LMNP de 20\d\d/.test(p.texte)), 'déficits 5GE/5GF corrigés en ligne le 30/11/2026');
  assert.ok(!a25.blocs[0].points.some((p) => /Case 5GG/.test(p.texte)), '5GG de 2024 = 5GF de 2025 : plus d’alerte par nom de case');
  assert.ok(!a25.blocs[0].points.some((p) => /7JW|5RO|5RP|0VA/.test(p.texte)), 'causes écrites le 05/12');
  assert.ok(!a25.changements.some((c) => c.case === '7JW' && c.quoi === 'disparue'), '7JW remis par la corrective');
  assert.notEqual(a26.feu, 'vert');
  assert.ok(!a25.blocs.some((b) => b.points.some((p) => /Loi de finances|Étape du/.test(p.texte))), 'la loi 2027 ne concerne pas les revenus 2025');
});

test('avant dépôt : règles nommées en clair et dates en jj/mm/aaaa (pas de clé technique ni de date ISO à l’écran)', () => {
  const x = avantDepot(etat({ regles: [{ regle: 'baremeIR', nom: 'barème de l’impôt', raisons: ['x'] }], calendrier: { echeances: [{ id: 'revenus-2026', date: '2027-05-20', jours: 30, etat: 'à venir', confirmee: false }] } }), 2026);
  const textes = x.blocs.flatMap((b) => b.points.map((p) => p.texte)).join(' | ');
  assert.match(textes, /barème de l’impôt/);
  assert.match(textes, /20\/05\/2027/);
  assert.doesNotMatch(textes, /baremeIR|2027-05-20/);
});

test('06/12 : point « à vérifier » écrit dans la configuration visible en orange (08/12 : celui des déficits 2025 retiré, corrigé en ligne)', () => {
  const e = etatPerso();
  const a25 = e.avantDepot.find((x) => x.annee === 2025);
  assert.ok(!a25.blocs.some((x) => x.nom === 'À vérifier'), 'plus rien à vérifier écrit pour 2025');
  assert.equal(avantDepot({ ...etat({}), aVerifier: [{ annee: 2026, texte: 'x' }] }, 2026).feu, 'orange');
});
