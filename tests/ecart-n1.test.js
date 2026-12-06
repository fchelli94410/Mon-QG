// Contrôle d'écart N / N-1 (06/12/2026, DC4) : chaque poste de N comparé à N-1, plus de 20 % et 500 € sans cause écrite = alerte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { comparerAnnees, controlesEcartN1, postesLiasseIS, postesLiasseLMNP, postesResultatFEC } from '../api/_ecart_n1.js';
import { liasseSociete, balanceVersComptes } from '../api/_liasse_is.js';
import { FCI, COMMUN } from '../api/_config.js';

const N1 = { Loyer: 9588, 'Sous-traitance': 13500, Honoraires: 2224, Fournitures: 300 };

test('poste doublé : détecté (+100 %)', () => {
  const a = comparerAnnees({ ...N1, Loyer: 19176 }, N1);
  assert.equal(a.length, 1);
  assert.deepEqual(a[0], { poste: 'Loyer', n: 19176, n1: 9588, ecart: 9588, pct: 100, type: 'ecart' });
  // une même ligne saisie deux fois dans une liste : les deux s'additionnent, donc le doublon se voit
  const l = comparerAnnees([{ libelle: 'Loyer', montant: 9588 }, { libelle: 'Loyer', montant: 9588 }], [{ libelle: 'Loyer', montant: 9588 }]);
  assert.equal(l[0].type, 'ecart');
});

test('poste disparu : détecté', () => {
  const { 'Sous-traitance': _, ...sans } = N1;
  const a = comparerAnnees(sans, N1);
  assert.deepEqual(a.map((x) => [x.poste, x.type, x.n, x.n1, x.pct]), [['Sous-traitance', 'disparu', 0, 13500, -100]]);
});

test('poste nouveau : détecté', () => {
  const a = comparerAnnees({ ...N1, 'Créance douteuse': 19575 }, N1);
  assert.deepEqual(a.map((x) => [x.poste, x.type, x.pct]), [['Créance douteuse', 'nouveau', null]]);
});

test('petit écart ignoré : moins de 500 € (même à +100 %), ou moins de 20 %', () => {
  assert.deepEqual(comparerAnnees({ ...N1, Fournitures: 600 }, N1), []); // +300 € (+100 %) : sous 500 €
  assert.deepEqual(comparerAnnees({ ...N1, 'Petit nouveau': 499 }, N1), []); // nouveau sous 500 €
  assert.deepEqual(comparerAnnees({ ...N1, 'Sous-traitance': 16000 }, N1), []); // +2 500 € mais +18,5 %
  assert.equal(comparerAnnees({ ...N1, 'Sous-traitance': 16300 }, N1).length, 1); // +2 800 € et +20,7 %
});

test('écart expliqué ignoré (config/commun.json › ecartsExpliques : même libellé, même année, même écart en centimes)', () => {
  const expl = [{ libelle: 'Loyer', an: 2026, ecart: 958800, cause: 'deuxième bureau loué' }];
  assert.deepEqual(comparerAnnees({ ...N1, Loyer: 19176 }, N1, expl, { an: 2026 }), []);
  assert.equal(comparerAnnees({ ...N1, Loyer: 19176 }, N1, expl, { an: 2027 }).length, 1, 'autre année : pas expliqué');
  assert.equal(comparerAnnees({ ...N1, Loyer: 19300 }, N1, expl, { an: 2026 }).length, 1, 'autre montant : pas expliqué');
  // le format des écarts expliqués existants est accepté tel quel
  assert.ok(Array.isArray(/** @type {any} */ (COMMUN).ecartsExpliques));
  assert.deepEqual(comparerAnnees(N1, N1, /** @type {any} */ (COMMUN).ecartsExpliques, { an: 2025 }), []);
});

test('alerte → contrôle rouge bloquant (format des liasses)', () => {
  const c = controlesEcartN1(comparerAnnees({ ...N1, Loyer: 19176 }, N1));
  assert.equal(c.length, 1);
  assert.equal(c[0].ok, false); assert.equal(c[0].bloquant, true);
  assert.match(c[0].nom, /Loyer 19\s176 € contre 9\s588 €/);
});

test('vraies données FCI 2025 contre elles-mêmes : 0 alerte', () => {
  const r = liasseSociete(FCI, 2025, null, null, { sansN1: true });
  const postes = postesLiasseIS(r);
  assert.ok(Object.keys(postes).length > 10, 'postes lus');
  assert.ok(postes['2033-B 242 (autres charges externes)'] > 0);
  assert.deepEqual(comparerAnnees(postes, postes, /** @type {any} */ (COMMUN).ecartsExpliques, { an: 2025 }), []);
  // le résumé du bilan 2025 (annee2025 : charges et produits) aussi
  const resume = [...FCI.annee2025.charges, ...FCI.annee2025.produits];
  assert.deepEqual(comparerAnnees(resume, resume), []);
});

test('branché dans la liasse : un poste doublé en N rend la liasse non signable ; N = N-1 reste vert', () => {
  const bal25 = FCI.liasse.annees['2025'];
  const double = bal25.balance.map((l) => (l.num === '604000' ? { ...l, solde: l.solde * 2 } : l));
  const cfg = { ...FCI, liasse: { annees: { 2025: bal25, 2026: { ...bal25, balance: double } } } };
  const r = /** @type {any} */ (liasseSociete(cfg, 2026, null, null, { entite: 'FCI' }));
  const rouges = r.controles.filter((c) => !c.ok && c.code === 'ecart_n1');
  assert.ok(rouges.some((c) => /FCI — 2033-B 242 .*autres charges externes/.test(c.nom)), JSON.stringify(rouges.map((c) => c.nom)));
  const meme = /** @type {any} */ (liasseSociete({ ...cfg, liasse: { annees: { 2025: bal25, 2026: bal25 } } }, 2026, null));
  assert.deepEqual(meme.ecartsN1, []);
  assert.ok(meme.controles.some((c) => /Écarts N\/N-1/.test(c.nom) && c.ok));
  // sans N-1 : un point le dit, aucune alerte inventée
  const seul = /** @type {any} */ (liasseSociete(FCI, 2025, null));
  assert.ok(seul.points.some((p) => /Comparaison avec 2024 impossible/.test(p.titre)));
});

test('LMNP : mêmes libellés depuis la liasse (centimes) et depuis le FEC N-1', () => {
  const b = { 218: 1200000, 242: 300000, 244: 80000, 254: 400000, 294: 150000, 232: 1200000 };
  const fec = balanceVersComptes([
    { num: '706000', lib: 'Loyers', ouverture: 0, solde: -12000 }, { num: '615000', lib: 'Entretien', ouverture: 0, solde: 3000 },
    { num: '635000', lib: 'Taxe foncière', ouverture: 0, solde: 800 }, { num: '681100', lib: 'Dotations', ouverture: 0, solde: 4000 },
    { num: '661000', lib: 'Intérêts', ouverture: 0, solde: 1500 }]);
  assert.deepEqual(comparerAnnees(postesLiasseLMNP(b, 'LMNP — '), postesResultatFEC(fec, 'LMNP — ')), []);
  const a = comparerAnnees(postesLiasseLMNP({ ...b, 242: 600000 }, 'LMNP — '), postesResultatFEC(fec, 'LMNP — '));
  assert.deepEqual(a.map((x) => x.poste), ['LMNP — 2033-B 242 (autres charges externes)']);
});

test('LMNP : FEC N-1 sans recette (partiel) = pas comparable, un point le dit ; FEC complet avec poste doublé = contrôle rouge', async () => {
  const { ecartN1LMNP } = await import('../api/_ecart_n1.js');
  const b = { 218: 1200000, 242: 300000 };
  const partiel = balanceVersComptes([{ num: '615000', lib: 'Entretien', ouverture: 0, solde: 480 }]);
  const l1 = { b, controles: [], points: [] };
  assert.deepEqual(ecartN1LMNP(l1, partiel, 2026), []);
  assert.match(l1.points[0], /Comparaison avec 2025 impossible/);
  const complet = balanceVersComptes([{ num: '706000', lib: 'Loyers', ouverture: 0, solde: -12000 }, { num: '615000', lib: 'Entretien', ouverture: 0, solde: 1500 }]);
  const l2 = { b, controles: [], points: [] };
  const an = ecartN1LMNP(l2, complet, 2026);
  assert.equal(an.length, 1); assert.equal(an[0].code, 'ecart_n1');
  assert.equal(l2.controles[0].ok, false);
});
