// D125 (lot P3) : onglet Résultats perso = revenus de l'année par nature et impôt (même source que la carte P1, D72).
// Année close : lignes de revenus recopiées de la déclaration déposée (config/perso.json › anneeAAAA.revenus), revenu imposable lu ;
// année en cours : estimation de etatPerso (provisoire). Comparaison N-1 seulement avec des chiffres lus. Rien deviné.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resultatsPerso } from '../api/_compta_resultats_perso.js';

const P = {
  annee2024: { revenus: [{ libelle: 'Revenus de gérant (case 1GB)', montant: 49071 }], revenuImposable: 43873, avis: { impot: 2796 }, cases2042: { source: '2025-06-04 - Declaration revenus 2024.pdf' } },
  annee2025: { revenus: [{ libelle: 'Revenus de gérant (case 1GB)', montant: 27655 }, { libelle: 'Déduction de 10 %', montant: -2766 }], revenuImposable: 24741, avis: { impot: 1203 }, cases2042: { source: '2026-06-03 - Declaration revenus 2025.pdf' } },
  annee2026: {}
};
const etat = { annee: 2026, anneeCloturee: 2025,
  anEstime: { per: 3688.3, connus: [{ libelle: 'Allocation France Travail', montant: 4787, abattement: true }, { libelle: 'Loyers (estimation)', montant: 5030, abattement: false }],
    sansSalaire: { revenuGerant: 5188.3, revenuImposable: 10688, impotFinal: 0, impotCapitaux: 0, prelevementsSociaux: 865 } } };
const impot = (an) => ({ an, statut: an === 2026 ? 'estime' : 'lu', montant: an === 2026 ? 0 : P[`annee${an}`].avis.impot, aVerifier: an === 2026 ? [{ texte: 'Chiffre définitif sur l’avis d’impôt', detail: 'x' }] : [] });

test('P3-1 année close : lignes lues sur la déclaration, revenu imposable lu, impôt repris de la carte (D72)', () => {
  const r = resultatsPerso({ an: 2025, perso: P, etat, impot: impot(2025) });
  assert.equal(r.statut, 'lu');
  assert.deepEqual(r.lignes.map((x) => x.montant), [27655, -2766]);
  assert.equal(r.revenuImposable, 24741);
  assert.equal(r.impot.montant, 1203);
  assert.match(r.source, /Declaration revenus 2025/);
});

test('P3-2 année close : comparaison avec N-1 seulement sur des chiffres lus', () => {
  const r = resultatsPerso({ an: 2025, perso: P, etat, impot: impot(2025) });
  assert.deepEqual(r.precedente, { an: 2024, revenuImposable: 43873, impot: 2796 });
});

test('P3-3 année en cours : estimation provisoire, lignes de etatPerso, aucune ligne calculée ici', () => {
  const r = resultatsPerso({ an: 2026, perso: P, etat, impot: impot(2026) });
  assert.equal(r.statut, 'estime');
  assert.equal(r.revenuImposable, 10688);
  assert.deepEqual(r.lignes.map((x) => x.montant), [5188, -3688, 4787, 5030]);
  assert.ok(r.aVerifier.length >= 1);
  assert.deepEqual(r.precedente, { an: 2025, revenuImposable: 24741, impot: 1203 });
});

test('P3-4 année sans revenus recopiés ni estimation : à vérifier, aucun chiffre', () => {
  const r = resultatsPerso({ an: 2023, perso: P, etat, impot: { an: 2023, statut: 'aVerifier', montant: null, aVerifier: [] } });
  assert.equal(r.statut, 'aVerifier');
  assert.deepEqual(r.lignes, []);
  assert.equal(r.revenuImposable, null);
  assert.ok(r.aVerifier.some((x) => /à fournir|à vérifier/i.test(x.texte + x.detail)));
});

test('P3-5 écran : Résultats perso branché sur la photo (d._photo.resultats), plus le texte fixe', () => {
  const c = readFileSync(new URL('../public/compta-bilan.js', import.meta.url), 'utf8');
  assert.match(c, /resultatsFoyer/);
  const h = readFileSync(new URL('../public/compta.html', import.meta.url), 'utf8');
  assert.match(h, /compta-bilan\.js\?v=(?:2[89]|[3-9]\d)/ );
  const e = readFileSync(new URL('../api/_compta_etat.js', import.meta.url), 'utf8');
  assert.match(e, /resultatsPerso/);
});

// Relecture D125 (MOYEN) : la déduction de 10 % de l'année en cours est une ligne renvoyée par l'estimation (api/_perso.js), jamais une phrase en dur
test('P3-relecture : déduction de 10 % lue dans l’estimation ; lignes = revenu imposable, sinon « écart à vérifier »', async () => {
  const { estimerAnnee } = await import('../api/_perso.js');
  assert.equal(typeof estimerAnnee(10000).deduction, 'number');
  const S = { ...etat.anEstime.sansSalaire, deduction: 629 };
  const ok = resultatsPerso({ an: 2026, perso: P, etat: { ...etat, anEstime: { ...etat.anEstime, sansSalaire: S } }, impot: impot(2026) });
  assert.ok(ok.lignes.some((x) => /10 %/.test(x.libelle) && x.montant === -629));
  assert.ok(!ok.aVerifier.some((x) => /écart/i.test(x.texte)));
  const ko = resultatsPerso({ an: 2026, perso: P, etat: { ...etat, anEstime: { ...etat.anEstime, sansSalaire: { ...S, deduction: 600 } } }, impot: impot(2026) });
  assert.ok(ko.aVerifier.some((x) => /écart à vérifier/i.test(x.texte)));
  const c = readFileSync(new URL('../public/compta-bilan.js', import.meta.url), 'utf8');
  assert.doesNotMatch(c, /d’où l’écart avec la somme des lignes/);
});

test('P3-relecture : source de l’année close = sources de l’année (déclaration et avis)', () => {
  const r = resultatsPerso({ an: 2025, perso: { ...P, annee2025: { ...P.annee2025, sources: ['x/2026-06-03 - Declaration revenus 2025.pdf', 'x/2026 - Avis impot 2026 sur revenus 2025.pdf'] } }, etat, impot: impot(2025) });
  assert.match(r.source, /Declaration revenus 2025/);
  assert.match(r.source, /Avis impot 2026/);
});
