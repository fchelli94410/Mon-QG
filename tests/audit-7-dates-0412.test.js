// Audit 7 du 04/12/2026 : lecture des dates dans les noms (api/_lmnp_dates.js) et des lignes « RÉGLÉ » (api/_reglees.js).
//  M1. Trimestre : l'année COLLÉE au trimestre (avant ou après) gagne sur une année isolée plus loin (« 2025-Q4 - 2026-01-08 »,
//      « 2025 T4 - 2026 », « 2025T4 2026 » → T4 2025). Cause racine : l'ordre des remplacements ; désormais une seule lecture
//      (lireTrimestres) qui repère tous les jetons trimestre avec leurs années adjacentes, puis tranche.
//  m1. « Relev  n 004 du 30 04 2025 » (vrai nom Crédit Agricole) : une date « jj mm aaaa » après « du » est une date → avril 2025.
//  m2. « RÉGLÉ 15/11/25 » : année sur 2 chiffres → 2025-11-15.
// Plus un test de propriété : trimestre à année collée avant/après × année parasite avant/après × séparateurs. Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
const D = await import('../api/_lmnp_dates.js');
const R = await import('../api/_reglees.js');
const { periodeDuDocument, dateDuNom, anneeDuNom, trimestreCite } = D;

const per = (nom, doc) => {
  const n = dateDuNom(nom), c = n ? null : anneeDuNom(nom);
  return periodeDuDocument(nom, n || c, doc, n ? 'nom' : 'cite');
};
const tri = { freq: 'trimestre' }, mois = { freq: 'mois' };

test('M1 — l’année collée au trimestre gagne sur une année isolée plus loin', () => {
  for (const nom of ['Appel de fonds 2025-Q4 - 2026-01-08.pdf', '2026-01-08 - Appel de fonds 2025 T4 - 2026.pdf',
    'Citya - Appel de fonds 2025-Q4 2026.pdf', '2026-01-08 - Appel 2025T4 2026.pdf', '2026 - Appel de fonds 2025 Q4 2026.pdf',
    '2026-01-08 - Appel de fonds 2025-Q4 - 2026.pdf', 'Appel de fonds 2025-Q4 (2026).pdf'])
    assert.deepEqual(per(nom, tri), { annee: 2025, trimestre: 4 }, nom);
});

test('M1 — cas du tour 6 gardés', () => {
  assert.deepEqual(trimestreCite('Appel de fonds solde 2025 - T1 2026.pdf'), { an: 2026, q: 1 });
  assert.deepEqual(trimestreCite('Appel T2-2026 T1 2026.pdf'), { an: 2026, q: 2 });
  assert.deepEqual(trimestreCite('2026-Q1 - Appel de fonds.pdf'), { an: 2026, q: 1 });
  assert.deepEqual(per('2026-01-08 - Citya appel de fonds régul 2025 T1 2026.pdf', tri), { annee: 2026, trimestre: 1 });
  for (const [nom, q] of [['Appel 4T2025.pdf', 4], ['Appel 4e trimestre 2025.pdf', 4], ['Appel quatrième trim. 2025.pdf', 4],
    ['Appel T4-2025.pdf', 4], ['Appel Q3 2025.pdf', 3], ['Appel du 01-10-2025 au 31-12-2025.pdf', 4]])
    assert.deepEqual(trimestreCite(nom), { an: 2025, q }, nom);
  assert.equal(trimestreCite('Appel de fonds Q3.pdf'), null);
});

test('M1 — propriété : année collée avant/après × année parasite avant/après × séparateurs', () => {
  const colles = ['', '-', '_', ' '];
  const parasites = [' - 2026', ' - 2026-01-08', ' (2026)', ' - reçu 2026', ' - exercice 2026'];
  const parasitesAvant = ['2026 - ', 'reçu 2026 - ', '2026 (envoi) '];
  const prefixes = ['', '2026-01-08 - ', '2026 - '];
  let n = 0;
  for (const p of prefixes) for (const lettre of ['T', 'Q']) for (const c of colles) {
    const formes = [`2025${c}${lettre}4`, c === '' && lettre === 'T' ? null : `${lettre}4${c}2025`].filter(Boolean);
    for (const f of formes) {
      const noms = [`${p}Appel de fonds ${f}.pdf`, ...parasites.map((x) => `${p}Appel de fonds ${f}${x}.pdf`),
        ...parasitesAvant.map((x) => `${p}Appel de fonds ${x}${f}.pdf`),
        ...parasitesAvant.flatMap((x) => parasites.map((y) => `${p}Appel de fonds ${x}${f}${y}.pdf`))];
      for (const nom of noms) {
        assert.deepEqual(trimestreCite(nom), { an: 2025, q: 4 }, nom);
        assert.deepEqual(per(nom, tri), { annee: 2025, trimestre: 4 }, nom);
        n++;
      }
    }
  }
  assert.ok(n > 300);
});

test('m1 — « du jj mm aaaa » est une date, pas un numéro', () => {
  assert.deepEqual(per('Relev  n 004 du 30 04 2025.pdf', mois), { annee: 2025, mois: 4 });
  assert.deepEqual(per('Relev  n 001 du 31 01 2025.pdf', mois), { annee: 2025, mois: 1 });
  // le garde-fou du tour 6 reste : un numéro avant un mois n'est pas un mois
  assert.equal(per('Relevé lot 03 2026.pdf', mois), null);
});

test('m2 — ligne RÉGLÉ avec une année sur 2 chiffres', () => {
  assert.equal(R.dateReglee('RÉGLÉ 15/11/25 : taxe foncière 1 234,56 €', 2026, '2026-12-05'), '2025-11-15');
  assert.equal(R.dateReglee('RÉGLÉ 26/12 : honoraires', 2026, '2026-12-05'), '2025-12-26');
  assert.equal(R.dateReglee('RÉGLÉ 03/12/2026 : x', 2026, '2026-12-05'), '2026-12-03');
  assert.equal(R.dateReglee('RÉGLÉ 31/02/25 : x', 2026, '2026-12-05'), null);
  assert.equal(R.dateReglee('RÉGLÉ fin 12/2025 : x', 2026, '2026-12-05'), null);
  const e = R.entreesDepuisFiches([{ titre: 'LMNP Arles', fiche: { ou: 'RÉGLÉ 15/11/25 : taxe foncière 1 234,56 € remboursée' } }], { annee: 2026, aujourdhui: '2026-12-05' });
  assert.deepEqual(e.map((x) => x.date), ['2025-11-15']);
});
