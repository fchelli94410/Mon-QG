// L6 (07/12/2026) : historique 2019-2025 des amortissements par bien (config/lmnp.json › deduitsHistorique), relevé dans les pièces
// déjà reçues (plaquettes 2020, 2021, 2022, 2024, tableau des dotations 2025, liasse 2025 corrigée). Chargement et contrôles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { historiqueDeduits, suiviAvecConfig, propositionRepartition, questionRepartition, questionsHistorique } from '../api/_suivi_deduits.js';
import { LMNP } from '../api/_config.js';
import { testVraisLmnp } from './aide-reglages-prives.js';

const L = /** @type {any} */ (LMNP);
const copie = () => ({ ...JSON.parse(JSON.stringify(L.deduitsHistorique)), repartitionDecidee: null }); // cas « pas encore décidé »

const REGLAGES = (() => { const w = {}; new Function('window', readFileSync(new URL('../public/reglages.js', import.meta.url), 'utf8'))(w); return w.QG_REGLAGES; })(); // 07/12 (T13) : réglages des écrans
testVraisLmnp('L6 historique : vraies données chargées sans aucun constat (cumuls, totaux de liasse, chaîne 39 C, ouverture 2025)', async () => {
  const s = await suiviAvecConfig(2026, []);
  assert.deepEqual(s.historique.constats, []);
  assert.deepEqual(Object.keys(s.historique.parBien).sort(), ['Arles', 'Courbevoie', 'Le Havre', 'Montévrain', 'Saint-Maurice']);
  const h = s.historique.parBien;
  assert.equal(h.Arles.annees['2025'].cumulFin, 2601721); assert.equal(h.Courbevoie.annees['2025'].calcule, 1863051);
  const total = Object.values(h).reduce((t, b) => t + b.comptabilise, 0);
  assert.equal(total, 15855342); // 158 553,42 € (tableau des dotations 2025, Total)
  assert.equal(s.parBien.Arles.ouverture.deduit, null, 'le calcul du suivi n\'est pas changé : ouverture toujours inconnue');
});

testVraisLmnp('L6 historique : déduit 0 en 2019 (lu sur N-1 de 2020) et 2020 (prouvé) (tout différé), non trouvé ensuite, cumul déduit jamais inventé', () => {
  const { parBien, liasse } = historiqueDeduits(copie(), { ouverture: L.cumulOuverture });
  for (const b of ['Arles', 'Le Havre']) {
    assert.equal(parBien[b].annees['2019'].deduit, 0); assert.equal(parBien[b].annees['2019'].statut, 'deduit', '2019 lu sur N-1 de 2020 : jamais « prouvé »');
    assert.equal(parBien[b].annees['2020'].deduit, 0); assert.equal(parBien[b].annees['2020'].statut, 'prouve');
  }
  assert.equal(parBien.Courbevoie.annees['2020'].deduit, 0);
  for (const b of Object.values(parBien)) {
    assert.equal(b.cumulDeduit, null);
    for (const y of ['2021', '2022', '2023', '2024', '2025']) if (b.annees[y]) { assert.equal(b.annees[y].deduit, null); assert.equal(b.annees[y].statut, 'non_trouve'); assert.ok(b.annees[y].manque); }
  }
  assert.equal(parBien.Arles.deduitConnuJusqua, 2020); assert.equal(parBien.Arles.ardFinConnu, 711800); // différé d'Arles au 31/12/2020
  assert.equal(parBien['Montévrain'].deduitConnuJusqua, null);
  assert.equal(liasse['2019'].deduit, 0); assert.equal(liasse['2020'].deduit, 0);
  assert.equal(liasse['2021'].deduit, 2061700); // 20 938 − 321
  assert.equal(liasse['2024'].deduit, 3172300); // 28 066 + 3 657
});

test('L6 historique : chaque source citée (fichier et page) pour chaque bien et chaque année', () => {
  for (const [nom, ans] of Object.entries(copie().biens)) for (const [y, e] of Object.entries(/** @type {any} */ (ans))) {
    assert.ok(e.source && e.source.fichier && e.source.page, `${nom} ${y} sans source`);
    if (e.deduit != null) assert.ok(e.preuveDeduit, `${nom} ${y} : déduit sans preuve`);
  }
});

test('L6 historique : contrôles (cumul rompu, total ≠ liasse, chaîne 39 C, déduit hors bornes, ouverture ≠, somme des déduits ≠)', () => {
  const codes = (h) => historiqueDeduits(h, { ouverture: L.cumulOuverture }).constats.map((c) => c.code);
  let h = copie(); h.biens.Arles['2022'].cumulFin += 10;
  assert.ok(codes(h).includes('historique_cumul_rompu'));
  assert.ok(codes(h).includes('historique_total_ecart'));
  h = copie(); h.liasse['2022'].B = 17000;
  assert.ok(codes(h).includes('ard_chaine_rompue')); assert.ok(codes(h).includes('historique_39c_faux'));
  h = copie(); h.biens.Arles['2021'].deduit = 5000;
  assert.ok(codes(h).includes('deduit_hors_bornes'));
  h = copie(); h.biens['Saint-Maurice']['2025'].cumulFin = 3000; h.biens['Saint-Maurice']['2025'].calcule = 3000;
  assert.ok(codes(h).includes('historique_ouverture_ecart'));
  h = copie(); h.biens.Arles['2019'].deduit = 100;
  assert.ok(codes(h).includes('historique_deduit_ecart'));
  h = copie(); delete h.biens.Arles['2022'];
  assert.ok(codes(h).includes('historique_trou'));
  assert.deepEqual(historiqueDeduits(null), { parBien: {}, liasse: {}, constats: [], releveLe: null });
});

testVraisLmnp('L6 historique : état 39 C non lu (2019 lu sur N-1 de 2020, 2023 déduit de la chaîne) = statut « déduit », jamais « prouvé »', () => {
  const { liasse } = historiqueDeduits(copie(), { ouverture: L.cumulOuverture });
  assert.equal(liasse['2019'].lu39C, false); assert.equal(liasse['2019'].statut, 'deduit'); assert.match(liasse['2019'].origine, /N-1 de 2020/);
  assert.equal(liasse['2023'].lu39C, false); assert.equal(liasse['2023'].statut, 'deduit'); assert.match(liasse['2023'].origine, /déduit de la chaîne \(plaquette 2023 scannée, sans texte\)/);
  for (const y of ['2020', '2021', '2022', '2024', '2025']) assert.equal(liasse[y].statut, 'lu');
  const h = copie(); h.liasse['2020'].lu39C = false;
  assert.equal(historiqueDeduits(h, {}).parBien.Arles.annees['2020'].statut, 'deduit');
});

testVraisLmnp('L6 historique : proposition au prorata = proposition seulement, sommes justes, question à Franck tant que rien n’est décidé', async () => {
  const hist = historiqueDeduits(copie(), { ouverture: L.cumulOuverture }), p = propositionRepartition(hist);
  assert.equal(p.statut, 'proposition'); assert.equal(p.appliquee, false); assert.equal(p.aDeciderPar, 'Franck');
  assert.deepEqual(Object.keys(p.annees), ['2021', '2022', '2023', '2024', '2025']);
  for (const [y, a] of Object.entries(p.annees)) {
    const s = (k) => Object.values(a).reduce((t, x) => t + x[k], 0);
    assert.equal(s('differeNe'), hist.liasse[y].C, `${y} : C réparti en entier`); assert.equal(s('differeImpute'), hist.liasse[y].G, `${y} : G réparti en entier`);
    for (const x of Object.values(a)) assert.ok(x.ardFin >= 0 && x.differeNe <= x.calcule, `${y} : différé jamais négatif`);
  }
  assert.ok(Math.abs(p.ecartLiasse) <= 200, 'différé fin 2025 des biens = H de la liasse, à l’arrondi près');
  for (const b of Object.values(hist.parBien)) for (const y of Object.keys(p.annees)) if (b.annees[y]) assert.equal(b.annees[y].deduit, null, 'la proposition ne remplit jamais le suivi');
  const q = questionRepartition(copie(), hist, p);
  assert.equal(q.a_decider_par, 'Franck'); assert.match(q.consigne, /ne rien appliquer sans la décision de Franck/);
  assert.equal(questionRepartition({ ...copie(), repartitionDecidee: { methode: 'prorata', date: '2026-12-08' } }, hist, p), null, 'décidé : plus de question');
  // vraies données : répartition retenue le 07/12/2026 (prorata), donc plus de question ; le suivi n'est toujours pas rempli par la proposition
  assert.equal((await questionsHistorique()).length, 0);
  const s = await suiviAvecConfig(2026, []);
  assert.equal(s.historique.proposition.appliquee, false); assert.equal(s.historique.repartitionDecidee.date, '2026-12-07');
  for (const [b, v] of Object.entries(s.historique.repartitionDecidee.differeFin2025)) assert.ok(Math.abs(Math.round(v * 100) - s.historique.proposition.ardFin[b]) <= 1, `${b} : montant retenu = proposition`);
});

test('L6 historique : affichage à l’écran LMNP (fichier à part, esc partout, non trouvé jamais 0, proposition non appliquée)', async () => {
  const window = /** @type {any} */ ({ QG_REGLAGES: REGLAGES }); new Function('window', readFileSync(new URL('../public/lmnp-historique.js', import.meta.url), 'utf8'))(window);
  const s = await suiviAvecConfig(2026, []);
  const html = window.LMNPHistorique(s.historique, { esc: (x) => String(x).replace(/</g, '&lt;'), eur: (c) => `${c / 100} €` });
  assert.match(html, /id="lmnp-historique"/); assert.match(html, /non trouvé/); assert.match(html, /déduit de la chaîne/);
  assert.match(html, /Répartition retenue/);
  const h0 = JSON.parse(JSON.stringify(s.historique)); h0.repartitionDecidee = null;
  assert.match(window.LMNPHistorique(h0, { esc: String, eur: String }), /Proposition, à décider par Franck \(non appliquée\)/);
  const h = JSON.parse(JSON.stringify(s.historique)); h.parBien['<img>'] = h.parBien.Arles;
  assert.ok(!window.LMNPHistorique(h, { esc: (x) => String(x).replace(/</g, '&lt;'), eur: String }).includes('<img>'), 'nom de bien échappé');
  assert.equal(window.LMNPHistorique(null, {}), '');
  assert.match(readFileSync(new URL('../public/lmnp.html', import.meta.url), 'utf8'), /lmnp-historique\.js[^]*lmnp\.js\?/, 'chargé avant lmnp.js');
});
