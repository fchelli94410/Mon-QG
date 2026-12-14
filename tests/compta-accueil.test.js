// Écran Compta v4, onglet Accueil (09/12/2026) : rendu sur des extraits de vraies réponses etat_lmnp / etat_gestion.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
// Le dossier est en « type: module » : les fichiers de public/ s'installent sur globalThis (comme dans le navigateur).
require('../public/compta-ui.js');
require('../public/compta-accueil.js');
const ui = globalThis.ComptaUI;
const accueil = globalThis.ComptaVues.accueil;

const lmnp = {
  annee: 2026, calcule_le: '2026-12-09T03:11:19.868Z',
  total: { ok: 232, manque: 14, a_verifier: 0, a_venir: 33, introuvable: 4, a_classer: 10 },
  manquants: [{ bien: 'Relevés bancaires', document: 'Justificatifs de toutes les dépenses', periode: '2026-01' }],
  doublons: [{ fichier: 'a.pdf', statut: 'doublon possible' }, { fichier: 'b.pdf', statut: 'doublon possible' }, { fichier: 'c.pdf', statut: 'doublon' }],
  fiches_pieces: { sans_fiche: 17 },
  banque: { total: 1259, parStatut: { 'justifié': 151, 'décidé': 122, 'sans facture': 896, 'à justifier': 90 },
    comptesManquants: [{ compte: 'Banque A', mois: ['2026-02', '2026-03'] }, { compte: '<b>B</b>', mois: ['2026-01'] }],
    nonLus: [{ compte: 'Banque A' }], etat: 'contrôle impossible', bloquant: true, entrees: { questions: [1, 2, 3] } }
};
const fci = {
  annee: 2026, total: { ok: 77, manque: 12, a_verifier: 7, a_venir: 18, introuvable: 0, a_classer: 5 },
  controle: { le: '2026-12-09T03:18:30.659Z' },
  manquants: [{ document: 'Avis de couponnement' }],
  banque: { etat: 'bloquant', bloquant: true, comptesManquants: [], aJustifier: new Array(51).fill({}), parStatut: { 'à justifier': 51 }, entrees: { questions: new Array(25).fill({}) } }
};
const chelsy = {
  total: { ok: 24, manque: 0, a_verifier: 0, a_venir: 19, introuvable: 0, a_classer: 1 },
  a_classer: ['x.pdf'], doublons: [{ fournisseur: 'X' }],
  banque: { comptesManquants: [{ compte: '512100', mois: ['2026-09', '2026-10'] }], etat: 'contrôle impossible', aJustifier: [['2026-01-06', 249]], entrees: { questions: [[1]] } }
};

test('Location meublée : carte de déclaration, à faire et chiffres lus', () => {
  const h = accueil({ id: 'lmnp', nom: 'Location meublée' }, lmnp, ui);
  assert.match(h, /Déclaration 2026/);
  assert.match(h, /Pas encore prête/);
  assert.match(h, /Ajouter 3 relevés manquants/);
  assert.match(h, /&lt;b&gt;B&lt;\/b&gt;/, 'texte venu de d échappé');
  assert.match(h, /Justifier 90 lignes du relevé/);
  assert.match(h, /3 entrées d’argent/);
  assert.match(h, /14 papiers attendus/);
  assert.match(h, /Ranger 10 papiers reçus pas reconnus/);
  assert.match(h, /2 papiers peut-être en double/);
  assert.match(h, /17 papiers sans fiche/);
  assert.match(h, /chiffres du 09\/12/);
  assert.match(h, /<b style="color:#2E9E62">232<\/b>/);
  assert.match(h, /Ajouter un papier/);
});
test('Société : carte « Comptes », lignes à justifier lues dans aJustifier', () => {
  const h = accueil({ id: 'fci', nom: 'FCI' }, fci, ui);
  assert.match(h, /Comptes 2026/);
  assert.match(h, /Justifier 51 lignes du relevé/);
  assert.match(h, /25 entrées d’argent/);
  assert.match(h, /12 papiers attendus/);
  assert.ok(!/relevés manquants/.test(h));
  assert.match(h, />77</);
});
test('Résumé à listes de tableaux : ne plante pas, nombres justes', () => {
  const h = accueil({ id: 'chelsy', nom: 'C' }, chelsy, ui);
  assert.match(h, /Pas encore prêts/, 'état « contrôle impossible » lu sans bloquant');
  assert.match(h, /Ajouter 2 relevés manquants/);
  assert.match(h, /Justifier 1 ligne du relevé/);
  assert.match(h, /Ranger 1 papier reçu pas reconnu</);
  assert.ok(!/papiers attendus/.test(h));
});
test('d vide : pas d’exception, pas de carte, pas de chiffre inventé', () => {
  const h = accueil({ id: 'perso', nom: 'P' }, {}, ui);
  assert.ok(!/Déclaration|Comptes \d|En chiffres/.test(h));
  assert.match(h, /Aucune tâche trouvée dans l’état reçu : à vérifier/);
  assert.doesNotThrow(() => accueil(null, null, ui));
});

test('relevés : mois entiers et fins de mois (partiels) comptés à part', () => {
  const h = accueil({ id: 'x', nom: 'X' }, { banque: { comptesManquants: [{ compte: 'A', mois: ['2026-02', '2026-03'] }, { compte: 'B', mois: ['2026-10'], partiels: { '2026-10': { manque: [['2026-10-27', '2026-10-31']] } } }] } }, ui);
  assert.match(h, /Ajouter 2 relevés manquants et 1 fin de mois manquante/);
});
