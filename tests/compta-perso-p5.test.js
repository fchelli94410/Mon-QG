// Lot P5 perso (14/12/2026) : forme de l'écran Perso d'après la note de forme v1 (audit-forme-perso/note-v1.md). Affichage seul,
// aucun chiffre calculé. Règle de Franck (09/12, comme LMNP D88) : année close déposée = rien « à faire », « à vérifier »,
// « bloqué » ni « pas encore prêts ». Écrit avant le code (D65). Données inventées, sans montant de Franck.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');

const charger = () => {
  for (const f of ['compta-ui.js', 'compta-agenda.js', 'compta-papiers.js', 'compta-accueil.js', 'compta-bilan.js', 'compta-comptable.js']) require(`../public/${f}`);
  return { V: globalThis.ComptaVues, ui: globalThis.ComptaUI };
};
const ENT = { id: 'perso', type: 'foyer' };
const base = (photo) => ({
  total: { ok: 14, manque: 3, a_verifier: 1, a_classer: 19 },
  a_classer: Array.from({ length: 19 }, (_, i) => ({ nom: `p${i}.pdf` })),
  banque: { etat: 'contrôle impossible', bloquant: true, comptesManquants: [{ compte: 'Banque X', mois: ['2025-01', '2025-02'] }], nonLus: 1 },
  _photo: { type: 'foyer', agenda: 'ok', rdv: [], calendrier: [], ...photo }
});

test('P5-1 : Accueil année close : ni « pas encore prêts », ni « À faire », ni « à vérifier » ; déclaration déposée dite', () => {
  const { V, ui } = charger();
  const d = base({ an: 2025, close: true, impot: { an: 2025, statut: 'lu', montant: 1000, source: 'Avis.pdf', ps: { statut: 'aVerifier', montant: null }, aVerifier: [{ texte: 'Avis corrigé attendu', detail: 'corrective du 30/11' }] } });
  const h = V.accueil(ENT, d, ui);
  assert.match(h, /1 000 €/);
  for (const mot of [/Pas encore prêts/, /À faire/, /à vérifier/i, /bloquant/, /contrôle impossible/, /relevés? manquants?/, /Ranger/, /En chiffres/]) assert.doesNotMatch(h, mot, `année close : ${mot} absent`);
  assert.match(h, /Avis corrigé attendu/, 'l’avis corrigé reste dit, comme information');
  assert.doesNotMatch(h, /Prélèvements sociaux/, 'prélèvements sociaux pas recopiés de l’avis : ligne retirée en année close');
  assert.match(h, /Déclaration déposée et avis d’impôt lu/);
});

test('P5-2 : Accueil année en cours : 2 cartes (impôt, prélèvements sociaux) ; plus de carte « Pas encore prêts » dans le coup d’œil', () => {
  const { V, ui } = charger();
  const d = base({ an: 2026, close: false, impot: { an: 2026, statut: 'estime', montant: 0, ps: { statut: 'estime', montant: 500 }, detail: { impot: 0, impotCapitaux: 0, revenuImposable: 9000 }, source: 'estimation', aVerifier: [] } });
  const h = V.accueil(ENT, d, ui);
  assert.match(h, /cf-duo/);
  assert.match(h, /Prélèvements sociaux<\/div>/, '2e carte titrée « Prélèvements sociaux »');
  assert.match(h, /500 €/);
  assert.doesNotMatch(h, /Pas encore prêts/);
  assert.doesNotMatch(h, /Contrôle des relevés/, 'D128 (P6, A14) : plus d’état vague ; ses causes lues sont des lignes avec verbe et nombre');
  assert.match(h, /Ajouter 2 relevés manquants/);
  assert.match(h, /Ranger 19 papiers reçus pas reconnus/);
  assert.doesNotMatch(h, /En chiffres/, 'bloc qui répétait « À faire » retiré (A5) et sa 2e date (X2)');
});

test('P5-3 : « Tout voir » ne compte plus les échéances (le nombre vient de l’Agenda, rien additionné)', () => {
  assert.match(src('compta-accueil.js'), /foyerP \? 'toutes les échéances dans l’agenda'/);
});

test('P5-4 : Papiers année close du perso : vue d’archive (aucune tuile à faire), même règle que les autres entités', () => {
  const { V, ui } = charger();
  const h = V.papiers(ENT, base({ an: 2025, close: true }), ui);
  assert.match(h, /Année 2025 close/);
  assert.match(h, /Déclaration déposée : plus rien à déposer ni à trancher ici/);
  assert.doesNotMatch(h, /À faire sur cette page/);
  assert.doesNotMatch(h, /Ranger/);
});

test('P5-5 : Papiers perso : dépenses réglées avec la location meublée = une seule consigne (tuile et ligne d’accord)', () => {
  const c = src('compta-papiers.js');
  assert.match(c, /à trancher dans la location meublée/); // D129 (P7) : « à trancher » remplace « se règlent avec »
  assert.match(c, /L\.depenses\.ailleurs != null \? 'à trancher dans la location meublée'/);
});

test('P5-6 : Résultats perso : cartes du haut reprises de l’Accueil (même fonction), impôt de l’avis dit « avis », libellés courts', () => {
  const { V, ui } = charger();
  const R = { statut: 'lu', revenuImposable: 9000, lignes: [{ libelle: 'Revenus de gérant (case 1GB)', montant: 10000 }, { libelle: 'Déduction de 10 %', montant: -1000 }], impot: { statut: 'lu', montant: 1000 }, source: 'déclaration et avis' };
  const d = base({ an: 2025, close: true, resultats: R, impot: { an: 2025, statut: 'lu', montant: 1000, source: 'Avis.pdf', ps: { statut: 'aVerifier', montant: null }, aVerifier: [] } });
  const h = V.bilan(ENT, d, ui);
  assert.match(h, /Impôt sur le revenu<\/div>/, 'carte du haut');
  assert.doesNotMatch(h, /Impôt sur le revenu \(avis\)/, 'relecture : impôt pas répété sous la carte du haut');
  assert.match(h, /lus sur la déclaration déposée et l’avis d’impôt/);
  assert.match(h, />Revenus de gérant</, 'libellé court');
  assert.match(h, /case 1GB/, 'précision gardée en petit');
  assert.doesNotMatch(h, /▸ Sources/);
});

test('P5-7 : Bilan perso : plus de « Années passées » ni de « Papiers d’impôts à relire » ; liens d’année avec l’année écrite', () => {
  const c = src('compta-comptable.js');
  assert.match(c, /if \(V\.impotsALire && !foyer\)/);
  assert.match(c, /if \(V\.anneesPassees && !foyer\)/);
  assert.doesNotMatch(c, /'Année à clôturer', 'Déclaration de revenus en préparation'/);
});

test('P5-8 : Bilan perso : étape « revenus » avec un bouton vers Résultats ; cases à 0 pas citées comme revenus repris', async () => {
  const c = src('compta-comptable.js');
  assert.match(c, /x\.id === 'revenus'\) return b\('data-onglet="1"', 'Voir les revenus'\)/);
  const a = readFileSync(new URL('../api/_compta_bilan_perso.js', import.meta.url), 'utf8');
  assert.match(a, /Number\(cases\[k\]\) !== 0/);
});

test('P5-9 : versions montées dans compta.html (?v=)', () => {
  const h = src('compta.html');
  for (const [f, v] of [['accueil', 31], ['papiers', 29], ['bilan', 29], ['comptable', 33]]) {
    const m = h.match(new RegExp(`compta-${f}\\.js\\?v=(\\d+)`));
    assert.ok(m && Number(m[1]) >= v, f);
  }
});

test('P5-R1 (relecture) : Bilan perso : titres des liens vers /perso sans année devinée depuis l’année affichée', () => {
  const c = src('compta-comptable.js');
  assert.doesNotMatch(c, /Déclaration \$\{an \? Number\(an\)/, 'plus d’année tirée de l’année affichée');
  assert.match(c, /Déclaration en préparation/);
  assert.match(c, /Dernière déclaration et avis/);
});

test('P5-R2 (relecture) : papiers d’impôts à relire gardés visibles dans l’Accueil de l’année en cours', () => {
  const { V, ui } = charger();
  const d = { ...base({ an: 2026, close: false, impot: { an: 2026, statut: 'estime', montant: 0, source: 'estimation', aVerifier: [] } }), documents_impot_a_lire: [{ an: 2023 }, { an: 2024 }] };
  const h = V.accueil(ENT, d, ui);
  assert.match(h, /Relire 2 papiers d’impôts/);
  assert.match(h, /revenus 2023 et 2024/); // D131 (P9, A16) : chaque année lue écrite
  const hc = V.accueil(ENT, { ...d, _photo: { ...d._photo, an: 2025, close: true } }, ui);
  assert.doesNotMatch(hc, /Relire/, 'année close : rien à faire');
});

test('P5-R3 (relecture) : Papiers année close : tâches encore vraies dites en archive grise (rien caché, rien « à faire »)', () => {
  const { V, ui } = charger();
  const d = base({ an: 2025, close: true });
  const h = V.papiers(ENT, d, ui);
  assert.match(h, /Archive : 2 relevés Banque X 2025 jamais reçus/);
  assert.match(h, /Archive : 19 autres fichiers des dossiers, jamais reconnus ni rangés/); // D131 (P9, P14) : ce que compte la source
  assert.doesNotMatch(h, /Ajouter|à faire/i);
});

test('P5-R4 (relecture) : Accueil : mêmes mots que la tuile de Papiers ; Résultats : impôt une seule fois quand la carte est en haut', () => {
  const a = src('compta-accueil.js');
  assert.match(a, /'dépense à trancher', 'dépenses à trancher'\), 'pro ou perso/); // D129 (P7) : mêmes mots que Papiers
  const b = src('compta-bilan.js');
  assert.match(b, /if \(I && !carte\)/);
});
