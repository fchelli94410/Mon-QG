// Lot P1 perso (14/12/2026) : perso branché comme une entité de /compta (type et années lus en config, calendrier perso dans
// l'Agenda et les échéances de l'Accueil). Le chiffre du haut (impôt sur le revenu, choix de Franck du 14/12 10 h 22) est testé
// dans tests/compta-perso-impot.test.js. Écrit avant le code (D65). Données inventées, sans montant de Franck.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');

test('P1-1 : années du perso lues en config (clés anneeAAAA) jusqu’à l’année en cours ; close = avis d’impôt lu', async () => {
  const { anneesPerso } = await import('../api/_compta_etat.js');
  const P = { annee2023: { avis: { impot: 1 } }, annee2024: { avis: { impot: 2 } }, annee2025: { revenus: {} }, foncier: {} };
  assert.deepEqual(anneesPerso(P, 2026), [{ an: 2026, close: false }, { an: 2025, close: false }, { an: 2024, close: true }, { an: 2023, close: true }]);
  assert.deepEqual(anneesPerso({}, 2026), [{ an: 2026, close: false }], 'rien en config : l’année en cours seule');
  assert.deepEqual(anneesPerso(null, 2026), [{ an: 2026, close: false }]);
  assert.deepEqual(anneesPerso({ annee2030: { avis: {} } }, 2026), [{ an: 2026, close: false }], 'année future ignorée');
});

test('P1-2 : type du perso lu en config (config/perso.json › typeCompta), jamais écrit dans le code', async () => {
  const { typeEntite } = await import('../api/_compta_etat.js');
  assert.equal(await typeEntite('perso', { config: { PERSO: { typeCompta: 'foyer' }, SOCIETES_TENUES: [] } }), 'foyer');
  assert.equal(await typeEntite('perso', { config: { PERSO: {}, SOCIETES_TENUES: [] } }), null);
  const cfg = JSON.parse(readFileSync(new URL('../config/perso.json', import.meta.url), 'utf8'));
  assert.equal(cfg.typeCompta, 'foyer');
});

test('P1-3 : état des lieux du perso = calendrier perso et rendez-vous, année close lue ; aucun chiffre ajouté', async () => {
  const { photo } = await import('../api/_compta_etat.js');
  const gardes = [];
  const ce = { cleCopie: (...a) => a.join('|'), copieLue: async () => ({ copieAbsente: true }), copieGardee: async (k, v) => gardes.push([k, v]) };
  const config = { PERSO: { typeCompta: 'foyer', annee2025: { avis: { impot: 1 } } }, SOCIETES_TENUES: [], PRENOM: 'P', CALENDRIER: { echeances: [] } };
  const calendrier = { echeances: () => ({ echeances: [{ id: 'revenus-2027', date: '2027-05-20', quoi: 'Déclaration des revenus', qui: ['P'], etat: 'à venir' }, { id: 'x', date: '2027-01-01', quoi: 'Autre', qui: ['Q'], etat: 'à venir' }] }) };
  const rendezVous = async () => ({ agenda: 'ok', evenements: [] });
  const r = await photo('perso', new URLSearchParams('an=2026'), null, { ce, config, calendrier, rendezVous, auj: '2026-12-14' });
  assert.equal(r.type, 'foyer'); assert.equal(r.an, 2026); assert.equal(r.close, false);
  assert.deepEqual(r.calendrier.map((x) => x.quoi), ['Déclaration des revenus']);
  for (const k of ['tresorerie', 'resultat', 'biens', 'total', 'cashflow']) assert.ok(!(k in r), `${k} absent`);
  assert.equal(gardes.length, 1, 'copie gardée quand tout est lu');
  const r25 = await photo('perso', new URLSearchParams('an=2025'), null, { ce, config, calendrier, rendezVous, auj: '2026-12-14' });
  assert.equal(r25.close, true, 'avis 2025 lu : année close');
});

test('P1-4 : écran : le perso charge l’état des lieux (type « foyer »), garde son accueil et ajoute les échéances', () => {
  assert.match(src('compta.js'), /e\.type === 'foyer'/);
  const a = src('compta-accueil.js');
  assert.match(a, /d\._photo\.type === 'foyer'/);
  assert.match(a, /function prochaines\(/);
  // Résultats : le perso garde son texte (pas l'écran de la location meublée)
  assert.match(src('compta-bilan.js'), /d\._photo\.type !== 'foyer'/);
});

test('P1-5 : accueil perso : contenu gardé + « Prochaines échéances » lues du calendrier ; « En un coup d’œil » = impôt sur le revenu (choix de Franck du 14/12)', () => {
  require('../public/compta-ui.js');
  require('../public/compta-agenda.js');
  require('../public/compta-accueil.js');
  const V = globalThis.ComptaVues, ui = globalThis.ComptaUI;
  assert.ok(ui && V && V.accueil, 'vues chargées');
  const d = { total: { ok: 8, a_classer: 2 }, banque: {}, _photo: { type: 'foyer', an: 2026, agenda: 'ok', rdv: [], calendrier: [{ date: '2099-05-20', quoi: 'Déclarer tes revenus', confirmee: false }] }, _annees: [{ an: 2099, close: false }] };
  const h = V.accueil({ id: 'perso', type: 'foyer' }, d, ui);
  assert.match(h, /Ranger 2 papiers reçus pas reconnus/);
  assert.match(h, /Prochaines échéances/);
  assert.match(h, /Déclarer tes revenus/);
  assert.match(h, /En un coup d’œil/);
  assert.match(h, /Impôt sur le revenu/);
  assert.match(h, /Impôt non reçu : à vérifier/, 'impôt absent : « à vérifier », jamais un chiffre deviné');
  const lu = V.accueil({ id: 'perso', type: 'foyer' }, { ...d, _photo: { ...d._photo, impot: { an: 2025, statut: 'lu', montant: 1203, source: 'Avis impot.pdf', aVerifier: [{ texte: 'Avis corrigé attendu', detail: 'corrective' }], corrige: { montant: 0, source: 'recalcul' } } } }, ui);
  assert.match(lu, /1 203 €/);
  assert.match(lu, /lu sur l’avis d’impôt · revenus 2025/);
  assert.match(lu, /Avis corrigé attendu/);
  const est = V.accueil({ id: 'perso', type: 'foyer' }, { ...d, _photo: { ...d._photo, impot: { an: 2026, statut: 'estime', montant: 865, detail: { impot: 0, prelevementsSociaux: 865, revenuImposable: 10688 }, source: 'estimation', aVerifier: [] } } }, ui);
  assert.match(est, /865 €.*provisoire/);
  const close = V.accueil({ id: 'perso', type: 'foyer' }, { ...d, _photo: { ...d._photo, close: true } }, ui);
  assert.doesNotMatch(close, /Prochaines échéances/, 'année close : pas d’échéances');
});
