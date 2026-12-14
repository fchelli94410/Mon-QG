// Lot P9 perso (14/12/2026) : forme d'après la note v3 (audit-forme-perso/note-v3.md), objectif 9,25 sur chaque onglet 2026 et 2025.
// Écrit avant le code (D65). Affichage et libellés seulement : chaque nombre et chaque date sont lus dans d (état de gestion, photo,
// réglages) ; rien n'est additionné ni deviné à l'écran (D72). Données inventées, sans montant de Franck (T13).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { etapesPerso, datesAnneePerso } from '../api/_compta_bilan_perso.js';
import { impotPerso } from '../api/_compta_impot_perso.js';
import { lignesEtatGestion } from '../api/_outils_notes.js';
const require = createRequire(import.meta.url);
const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const charger = () => {
  for (const f of ['compta-ui.js', 'compta-agenda.js', 'compta-papiers.js', 'compta-accueil.js', 'compta-bilan.js', 'compta-comptable.js']) require(`../public/${f}`);
  return { V: globalThis.ComptaVues, ui: globalThis.ComptaUI };
};
const ENT = { id: 'perso', type: 'foyer' };
const AVC = { texte: 'Avis corrigé attendu', detail: 'corrective', corrective: '30/11' };
const DATES = [{ date: '2026-06-03', quoi: 'Déclaration déposée', source: 'déclaration.pdf' }, { date: '2026-11-30', quoi: 'Déclaration corrective déposée', source: 'corrective' }];
const clos = (extra = {}) => ({
  total: { ok: 3, a_verifier: 1, introuvable: 0, a_classer: 5 },
  recus: [{ document: 'Avis d’impôt', periode: '2025' }, { document: 'Relevé', nomEcran: 'Relevé de compte', periode: '2025-01' }, { document: 'Relevé', nomEcran: 'Relevé de compte', periode: '2025-02' }],
  banque: {},
  _annees: [{ an: 2025, close: true }, { an: 2026, close: false }],
  _photo: { type: 'foyer', an: 2025, close: true, agenda: 'ok', rdv: [], calendrier: [], anneeCloturee: 2025, anneeEstimee: 2026, datesAnnee: DATES,
    impot: { an: 2025, statut: 'lu', montant: 1000, source: 'Avis.pdf', ps: { statut: 'aVerifier', montant: null }, aVerifier: [AVC] } },
  ...extra
});
const ouvert = (extra = {}) => ({
  total: { ok: 8, manque: 0, a_verifier: 0, a_classer: 0 },
  documents_impot_a_lire: [{ an: 2021, raison: 'chiffres non vérifiés : à relire avec l’empreinte de la pièce' }, { an: 2023, raison: 'chiffres non vérifiés : à relire avec l’empreinte de la pièce' }, { an: 2025, raison: 'chiffres non vérifiés : à relire avec l’empreinte de la pièce' }],
  banque: { reglesAValider: [{ cle: 'a', regle: 'r1' }, { cle: 'b', regle: 'r1' }, { cle: 'c', regle: 'r2' }] },
  _annees: [{ an: 2025, close: true }, { an: 2026, close: false }],
  _photo: { type: 'foyer', an: 2026, close: false, agenda: 'ok', calendrier: [], anneeCloturee: 2025, anneeEstimee: 2026,
    rdv: [{ titre: 'Point banques', debut: '2099-01-05T09:00' }, { titre: 'Point banques', debut: '2099-02-05T09:00' }],
    impot: { an: 2026, statut: 'estime', montant: 0, source: 'estimation', aVerifier: [], ps: { statut: 'aVerifier', montant: null } } },
  ...extra
});

test('P9-1 (X1) : perso : titre seul sur sa ligne, années dessous, sur les 5 onglets (Agenda compris), autres entités inchangées', () => {
  const js = src('compta.js'), css = src('compta.css');
  assert.match(js, /class="ptete-g\$\{foyerTete \? ' ptete-an' : ''\}"/);
  assert.match(css, /\.ptete-an h1\{flex-basis:100%\}/);
});

test('P9-2 (X7) : pastille « À jour » : en année close, pas de « N retards » rouge (retards des sources d’aujourd’hui) ; sens dit au survol', () => {
  const js = src('compta.js');
  assert.match(js, /aJour\(d\._fraicheur, d\._ajOuvert, ui, close\)/);
  assert.match(js, /function aJour\(f, ouvert, ui, close\)/);
  assert.match(js, /sens = `retards des sources de l’appli \(relevés, robots\), aujourd’hui/); // D133 (P11, C1) : noms des sources en retard ajoutés
  assert.match(js, /title="\$\{ui\.esc\(sens\)\}"/);
  assert.match(js, /const r = close \? 0 : u/); // D134 (P12, C1) : u = retards de l'utilisateur (robots en gris, à part)
});

test('P9-3 (G9, G5, G6) : Agenda 2025 : « Toutes les déclarations 2025 sont faites », avis corrigé suivi dans 2026, dates lues, sans « ses »', () => {
  const { V, ui } = charger();
  const h = V.agenda(ENT, clos(), ui);
  assert.match(h, /Toutes les déclarations 2025 sont faites/);
  assert.doesNotMatch(h, /ses déclarations/);
  assert.doesNotMatch(h, /plus d’échéance/);
  // D132 (P10, G10) : sous-ligne sans « › » (le bouton « Voir l'agenda 2026 » est le seul lien)
  assert.match(h, /Avis corrigé attendu \(corrective du 30\/11\) · suivi dans l’agenda 2026<\/div>/);
  assert.match(h, /Dates de l’année/);
  assert.match(h, /Déclaration déposée<\/span><span class="ag2-dt ag2-dt-l">03\/06\/2026/);
  assert.match(h, /Déclaration corrective déposée<\/span><span class="ag2-dt ag2-dt-l">30\/11\/2026/);
  assert.doesNotMatch(h, /à faire|à vérifier|bloqu/i);
  assert.ok(!/ses déclarations/.test(src('compta-agenda.js')), 'plus de « ses » dans l’Agenda');
});

test('P9-4 (P14, P8, X8, P15) : Papiers 2025 : 14 = papiers attendus reçus (liste par type, même source), 19 = autres fichiers pas reconnus', () => {
  const { V, ui } = charger();
  globalThis.ComptaVues._papOuvert = undefined;
  const h = V.papiers(ENT, clos(), ui);
  assert.match(h, />3<\/b><div class="t">papiers attendus reçus/);
  assert.match(h, /Avis d’impôt/);
  assert.match(h, /Relevé de compte[\s\S]{0,200}2 papiers/);
  assert.match(h, /Archive : 5 autres fichiers des dossiers, jamais reconnus ni rangés/);
  assert.doesNotMatch(h, /papiers reçus jamais rangés/);
  // bandeau, chiffre et liste dans une seule carte (plus de cartes collées)
  assert.match(h, /class="card pad pap-clos"[\s\S]*Année 2025 close[\s\S]*papiers attendus reçus/);
  // liste absente si elle ne colle pas au nombre (même source sinon rien montré)
  const h2 = V.papiers(ENT, clos({ recus: [{ document: 'Avis d’impôt', periode: '2025' }] }), ui);
  assert.doesNotMatch(h2, /Avis d’impôt/);
  // source : les papiers reçus sont les cases « ok » de l'état (même source que total.ok)
  const d = { groupes: [{ id: 'g', nom: 'G', docs: [{ id: 'x', nom: 'Avis', cases: [{ etat: 'ok', periode: '2025' }, { etat: 'manque', periode: '2024' }] }] }] };
  assert.equal(lignesEtatGestion(d, 'ok').length, 1);
  assert.match(readFileSync(new URL('../api/_outils_notes.js', import.meta.url), 'utf8'), /recus: lignes\('ok'\)\.map/);
});

test('P9-5 (P9, P11, P3) : Papiers 2026 perso : plus de section qui répète la tuile des dépenses ; aucune tuile encadrée d’office ; « rien à faire » seul', () => {
  const p = src('compta-papiers.js');
  assert.match(p, /const foyerP = !!\(d\._photo && d\._photo\.type === 'foyer'\)/);
  assert.match(p, /if \(foyerP && k === 'depenses' && L\.depenses\.ailleurs != null\) continue;/);
  assert.match(p, /racine\.ComptaVues\._papOuvert === undefined && !L\.close && !foyerP/);
  assert.match(p, /foyerP && n === 0 \? '' : `<span class="s">\$\{def\}<\/span>`/);
  // l'explication passe dans « Comment faire » de l'Agenda (mêmes mots)
  assert.match(src('compta-agenda.js'), /depenses: \[[^\]]*'Une fois perso, aucun papier à garder\.'/);
});

test('P9-6 (A16, A21, A22, A6, A7) : Accueil 2026 : années lues une à une, mots simples, un seul rendez-vous de même titre', () => {
  const { V, ui } = charger();
  const h = V.accueil(ENT, ouvert(), ui);
  assert.match(h, /Relire 3 papiers d’impôts/);
  assert.match(h, /revenus 2021, 2023 et 2025 · comparer les chiffres au papier/); // D134
  assert.doesNotMatch(h, /2021 à 2025/);
  assert.doesNotMatch(h, /empreinte/);
  assert.match(h, /2 règles couvrent 3 lignes du relevé · à valider une fois chacune, dans la location meublée/);
  assert.equal((h.match(/Point banques/g) || []).length, 1);
  assert.match(h, /impôt du foyer sur les revenus 2026/);
});

test('P9-7 (A13, A19, A20, X6, X8) : Accueil 2025 : bandeau close, parcours, dates de l’année lues, avis corrigé avec sa date', () => {
  const { V, ui } = charger();
  const h = V.accueil(ENT, clos(), ui);
  assert.match(h, /Année 2025 close/);
  assert.match(h, /Voir le parcours de la déclaration 2025/);
  assert.doesNotMatch(h, /onglet Bilan comptable/);
  assert.match(h, /Avis corrigé attendu \(corrective du 30\/11\)/);
  assert.match(h, /Dates de l’année/);
  assert.match(h, /03\/06\/2026/);
  assert.match(h, /30\/11\/2026/);
  assert.doesNotMatch(h, /à faire|bloqu/i);
});

test('P9-8 (A20, A13 source) : date de la corrective et dates de l’année lues dans les réglages, une seule fonction (D72)', () => {
  const cfg = { annee2025: { avis: { impot: 10 }, cases2042: { source: 'x/2026-06-03 - Declaration revenus 2025.pdf', cases: { '1GB': 10 }, corrective: { source: 'Déclaration corrective (le 30/11/2026, à 12:20)', cases: { '7JW': 1 } } } } };
  const D = datesAnneePerso(cfg.annee2025);
  assert.deepEqual(D.map((x) => [x.date, x.quoi]), [['2026-06-03', 'Déclaration déposée'], ['2026-11-30', 'Déclaration corrective déposée']]);
  assert.deepEqual(datesAnneePerso({}), []);
  const I = impotPerso({ an: 2025, perso: cfg, etat: {} });
  assert.equal(I.aVerifier[0].texte, 'Avis corrigé attendu');
  assert.equal(I.aVerifier[0].corrective, '30/11');
});

test('P9-9 (B14, B13, B15) : Bilan perso : étape 2 en mots simples (libellé officiel dans la source), sous-lignes réécrites', () => {
  const cfg = { nomsCases2042: { '1GB': 'Revenus de gérant', '4BA': 'Loyers' },
    annee2025: { avis: { impot: 10 }, cases2042: { source: 'x/2026-06-03 - Declaration revenus 2025.pdf', cases: { '1GB': 10, '4BA': 5 } } }, annee2026: {} };
  const E = etapesPerso({ an: 2025, cfg, e: {}, auj: '2026-12-14' });
  const rev = E.find((x) => x.id === 'revenus');
  assert.equal(rev.detail, 'Repris dans la déclaration : Revenus de gérant (1GB), Loyers (4BA).');
  assert.match(rev.source, /article 62 du CGI/);
  const E6 = etapesPerso({ an: 2026, cfg, e: {}, auj: '2026-12-14' });
  assert.equal(E6.find((x) => x.id === 'papiers').detail, 'Papiers reçus au fil de l’année.');
  assert.equal(E6.find((x) => x.id === 'avis').detail, 'Après le dépôt, quand l’avis arrive.');
});

test('P9-10 (B2, B5, B16, X6) : Bilan 2026 : bouton grisé vers une page existante pour les étapes « plus tard » ; « Tous les papiers » ; feuille 2026', () => {
  const c = src('compta-comptable.js'), b = src('compta-bilan.js');
  assert.match(c, /if \(tard\) return x\.id === 'cases' \? off\('Voir les cases'\) : x\.id === 'controle' \? off\('Voir le contrôle'\) : x\.id === 'depot' \? off\('Ouvrir impots\.gouv'\) : x\.id === 'avis' \? off\('Voir l’avis'\) : '';/);
  assert.match(c, /\[`Feuille de contrôle \$\{A\}`, `après le 31\/12\/\$\{A\}`, ''\]/);
  assert.match(b, /'Tous les papiers'/);
  assert.match(b, /'Retrouver tous les papiers de l’année'/);
  const { V, ui } = charger();
  const h = V.comptable.parcoursPerso({ an: 2025, definitif: true, etapes: [{ id: 'papiers', titre: 'Papiers', etat: 'fait', detail: 'x', source: 's' }] }, ui, 2025, { anneeCloturee: 2025 });
  assert.match(h, /<span class="tagg">Année 2025 close<\/span>/);
});

test('P9-11 (G2, G3) : Agenda : « Déclarer en ligne les revenus 2026 », bouton impots.gouv sur l’avis et le solde (config)', () => {
  const cal = JSON.parse(readFileSync(new URL('../config/calendrier.json', import.meta.url), 'utf8'));
  const E = cal.echeances || [];
  const r = E.find((x) => x.id === 'revenus-2026');
  assert.equal(r.titreEcran, 'Déclarer en ligne les revenus 2026');
  for (const id of ['avis-ir-2026', 'solde-ir-2026']) assert.match(String((E.find((x) => x.id === id).lien || {}).url), /^https:\/\/www\.impots\.gouv\.fr\//);
});

test('P9-12 : ?v= montés (css, compta, accueil, agenda, papiers, bilan, comptable)', () => {
  const h = src('compta.html');
  const v = (f) => Number((new RegExp(`${f}\\?v=(\\d+)`).exec(h) || [])[1]);
  assert.ok(v('compta.css') >= 31);
  assert.ok(v('compta.js') >= 25);
  assert.ok(v('compta-accueil.js') >= 35);
  assert.ok(v('compta-agenda.js') >= 32);
  assert.ok(v('compta-papiers.js') >= 34);
  assert.ok(v('compta-bilan.js') >= 32);
  assert.ok(v('compta-comptable.js') >= 37);
});
