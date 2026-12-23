// D124 (lot P2, 14/12/2026) : onglet « Bilan comptable » perso = parcours de la déclaration de revenus en 7 étapes, états LUS
// (déclaration déposée, corrective, avis lu et rejoué, avis corrigé attendu), rien recalculé (etatPerso, D72), rien deviné.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { etapesPerso, etatBilanPerso } from '../api/_compta_bilan_perso.js';
import { testVraisPerso } from './aide-reglages-prives.js';

const ids = ['papiers', 'revenus', 'cases', 'controle', 'depot', 'avis', 'rectification'];
const cfgClose = {
  annee2025: {
    sources: ['31 - Impôts/2026-06-03 - Declaration revenus 2025.pdf', '31 - Impôts/2026 - Avis impot 2026 sur revenus 2025.pdf'],
    avis: { impot: 1143 },
    cases2042: { source: '2026-06-03 - Declaration revenus 2025.pdf', cases: { '1GB': 28765, '4BA': 15, '5NA': 0, '6DE': 163 },
      corrective: { source: 'Déclaration corrective en ligne (30/11/2026)', lueLe: '2026-12-08', cases: { '7JW': 4340 } } },
    points: [{ id: 'pinel', action: 'Corrigé : corrective du 30/11/2026. Reste l’avis d’impôt corrigé, pas encore reçu.' }]
  },
  annee2026: { pinel: 4340 }
};
const etat = {
  annee: 2026, anneeCloturee: 2025,
  anClos: { controleOk: true, rejoue: { impot: 1143, ecarts: [] } },
  avantDepot: [
    { annee: 2026, feu: 'orange', blocs: [{ nom: '2042 : cases', feu: 'orange', points: [{ niveau: 'orange', texte: 'Cases 2026 pas encore préparées : rien à comparer avec 2025.' }] }], limite: { date: '2027-05-20', confirmee: false } },
    { annee: 2025, feu: 'orange', blocs: [{ nom: '2042 : cases', feu: 'vert', points: [] }, { nom: 'DRI : revenus d’indépendant', feu: 'orange', points: [{ niveau: 'orange', texte: 'DRI : DSEC incomplète' }] }], limite: null }
  ]
};

test('P2-1 : 7 étapes dans l’ordre, chacune avec un état, une phrase et une source', () => {
  for (const an of [2025, 2026]) {
    const et = etapesPerso({ an, cfg: cfgClose, e: etat, auj: '2026-12-14' });
    assert.deepEqual(et.map((x) => x.id), ids);
    for (const x of et) { assert.ok(x.titre && x.etat && x.detail && x.source, `${an} ${x.id}`); }
  }
});

test('P2-2 : année close (avis lu) : déclaration déposée et avis vérifié « fait », rien « à faire », avis corrigé attendu', () => {
  const et = etapesPerso({ an: 2025, cfg: cfgClose, e: etat, auj: '2026-12-14' });
  const p = Object.fromEntries(et.map((x) => [x.id, x]));
  assert.equal(p.depot.etat, 'fait');
  assert.match(p.depot.source, /Declaration revenus 2025\.pdf/);
  assert.match(p.depot.detail, /corrective/);
  assert.equal(p.avis.etat, 'fait');
  assert.match(p.avis.detail, /1 143 €/);
  assert.match(p.avis.source, /Avis impot 2026 sur revenus 2025\.pdf/);
  assert.equal(p.rectification.etat, 'attendu');
  assert.match(p.rectification.detail, /corrective du 30\/11/);
  assert.match(p.rectification.detail, /Avis corrigé attendu/);
  assert.match(p.rectification.source, /pas encore reçu/);
  // Relecture D124 : année close déposée = Contrôle « fait » (règle de Franck du 09/12, comme LMNP D88), point DRI gardé en note dans la source
  assert.equal(p.controle.etat, 'fait');
  assert.match(p.controle.detail, /Fait avant le dépôt du 03\/06\/2026/);
  assert.match(p.controle.source, /DRI/);
  assert.ok(!et.some((x) => ['à faire', 'à vérifier', 'bloqué'].includes(x.etat)));
});

test('P2-3 : avis corrigé lu dans les réglages = correction « fait » ; avis rejoué différent = « à vérifier »', () => {
  const cfg = JSON.parse(JSON.stringify(cfgClose));
  cfg.annee2025.avisCorrige = { impot: 0, source: 'Avis corrigé 2025.pdf' };
  assert.equal(etapesPerso({ an: 2025, cfg, e: etat, auj: '2026-12-20' }).find((x) => x.id === 'rectification').etat, 'fait');
  const e2 = { ...etat, anClos: { controleOk: false, rejoue: { impot: 1500, ecarts: ['impôt 1500 € ≠ avis 1143 €'] } } };
  const av = etapesPerso({ an: 2025, cfg: cfgClose, e: e2, auj: '2026-12-14' }).find((x) => x.id === 'avis');
  assert.equal(av.etat, 'à vérifier');
  assert.match(av.source, /1500 € ≠ avis 1143 €/);
});

test('P2-4 : sans corrective : correction « sans objet » ; sans déclaration lue : dépôt « à vérifier » avec ce qu’il faut fournir', () => {
  const cfg = { annee2024: { avis: { impot: 2796 }, sources: ['Avis 2025 sur revenus 2024.pdf'], cases2042: { source: 'Declaration 2024.pdf', cases: { '1GB': 1 } } } };
  const r = etapesPerso({ an: 2024, cfg, e: { ...etat, anneeCloturee: 2025 }, auj: '2026-12-14' });
  assert.equal(r.find((x) => x.id === 'rectification').etat, 'sans objet');
  const sans = etapesPerso({ an: 2024, cfg: { annee2024: { avis: { impot: 2796 } } }, e: etat, auj: '2026-12-14' });
  const d = sans.find((x) => x.id === 'depot');
  assert.equal(d.etat, 'à vérifier');
  assert.match(d.source, /à fournir/);
});

test('P2-5 : année en cours : rien « fait », dépôt « plus tard » avec la date limite estimée lue, pas de chiffre inventé', () => {
  const et = etapesPerso({ an: 2026, cfg: cfgClose, e: etat, auj: '2026-12-14' });
  assert.ok(!et.some((x) => x.etat === 'fait'));
  const d = et.find((x) => x.id === 'depot');
  assert.equal(d.etat, 'plus tard');
  assert.match(d.detail, /20\/05\/2027/);
  assert.match(d.detail, /estimée/);
  assert.equal(et.find((x) => x.id === 'papiers').etat, 'en cours');
  assert.equal(et.find((x) => x.id === 'cases').etat, 'plus tard');
  assert.doesNotMatch(JSON.stringify(et), /\d[\d ]*,\d\d €/);
});

test('P2-6 : année absente des réglages = message, pas d’étapes inventées', () => {
  const r = etapesPerso({ an: 2019, cfg: cfgClose, e: etat, auj: '2026-12-14' });
  assert.equal(r, null);
});

testVraisPerso('P2-7 : vue serveur : type « foyer », année close d’après l’avis, données réelles (config/perso.json) lues sans erreur', async () => {
  const q = new URLSearchParams('an=2025');
  const out = await etatBilanPerso('perso', q, { auj: '2026-12-14' });
  assert.equal(out.type, 'foyer');
  assert.equal(out.close, true);
  assert.equal(out.etapes.length, 7);
  assert.equal(out.etapes.find((x) => x.id === 'avis').etat, 'fait');
  const o26 = await etatBilanPerso('perso', new URLSearchParams('an=2026'), { auj: '2026-12-14' });
  assert.equal(o26.close, false);
  assert.ok(!o26.etapes.some((x) => x.etat === 'fait'));
});

test('P2-8 : branchements : etatBilan renvoie le parcours perso ; l’écran perso le charge et l’affiche (titre « Parcours de la déclaration »)', () => {
  const b = readFileSync(new URL('../api/_compta_bilan.js', import.meta.url), 'utf8');
  assert.match(b, /=== 'foyer'\) return \(await import\('\.\/_compta_bilan_perso\.js'\)\)\.etatBilanPerso/);
  const c = readFileSync(new URL('../public/compta-comptable.js', import.meta.url), 'utf8');
  assert.match(c, /function parcoursPerso/);
  assert.match(c, /Parcours de la déclaration/);
  assert.match(c, /type === 'foyer'/);
  const html = readFileSync(new URL('../public/compta.html', import.meta.url), 'utf8');
  assert.match(html, /compta-comptable\.js\?v=(?:3[2-9]|[4-9]\d)/ );
});

test('P2-9 : rendu : le parcours perso affiche les 7 étapes et leurs états, sources dans un seul dépliant', async () => {
  const require = createRequire(import.meta.url);
  require('../public/compta-ui.js');
  require('../public/compta-comptable.js');
  const ui = /** @type {any} */ (globalThis).ComptaUI, V = /** @type {any} */ (globalThis).ComptaVues.comptable;
  const et = etapesPerso({ an: 2025, cfg: cfgClose, e: etat, auj: '2026-12-14' });
  const h = V.parcoursPerso({ entite: 'perso', type: 'foyer', an: 2025, close: true, etapes: et }, ui, 2025);
  assert.match(h, /Parcours de la déclaration 2025/);
  assert.equal((h.match(/class="bc-et"/g) || []).length, 7);
  assert.match(h, /Avis corrigé attendu/);
  assert.match(h, /<summary>Sources<\/summary>/);
});

test('P2-relecture : année close sans bandeau « points à vérifier » ni bouton de contrôle ; « attendu » en gris avec son bouton', () => {
  const c = readFileSync(new URL('../public/compta-comptable.js', import.meta.url), 'utf8');
  const f = c.slice(c.indexOf('function parcoursPerso'), c.indexOf('function boutonSociete'));
  assert.doesNotMatch(f, /point\$\{nAV/);
  assert.match(f, /if \(definitif\) \{\n      if \(x\.etat !== 'fait'\) return '';/, 'D128 (P6, B6, B10) : année close, aucune action ; étape faite = voir son papier');
  assert.match(c, /'attendu': 'tagv bc-tard'/);
});
