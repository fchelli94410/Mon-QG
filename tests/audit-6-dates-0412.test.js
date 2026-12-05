// Audit 6 du 04/12/2026 : lecture des dates dans les noms (api/_lmnp_dates.js), corrigée par famille.
//  A. « année de l'événement » (PV AGO, greffe) AVANT « année seule en tête = exercice » : « 2026 - PV AGO » = exercice 2025 ;
//  B. normaliserPeriodes : le motif « année puis T/Q » ne vole plus l'année d'une autre mention (« solde 2025 - T1 2026 ») ;
//  C. « 2026-Q1 - Appel de fonds » : le préfixe de date ne mange plus l'année du trimestre ;
//  D. un numéro (« lot 03 2026 », « ref 0045 01 2025 », « n°12 2025 », « 11-2025-0045 ») n'est pas un mois.
// Plus un test de propriété : préfixes × écritures de période × mentions parasites. Fonctions pures, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
const D = await import('../api/_lmnp_dates.js');
const { periodeDuDocument, dateDuNom, anneeDuNom } = D;

const per = (nom, doc) => {
  const n = dateDuNom(nom), c = n ? null : anneeDuNom(nom);
  return periodeDuDocument(nom, n || c, doc, n ? 'nom' : 'cite');
};
const tri = { freq: 'trimestre' }, mois = { freq: 'mois' };
const evt = { freq: 'an-1', anneeEvenement: true, cloture: true, exerciceVu: true };

test('A — année de l’événement avant année seule en tête', () => {
  for (const nom of ['2026 - PV AGO.pdf', '2026 - Certificat de dépôt greffe.pdf', 'PV AGO 2026.pdf', '2026-06 - PV AGO.pdf',
    '2026-06-20 - PV AGO 2026.pdf', '2026 - PV AGO 2026.pdf', '2026-09-15 - Certificat de dépôt greffe.pdf'])
    assert.deepEqual(per(nom, evt), { annee: 2025 }, nom);
  // une autre année citée reste l'exercice ; un papier qui n'est pas de l'événement garde l'année en tête
  assert.deepEqual(per('2026 - PV AGO 2025.pdf', evt), { annee: 2025 });
  assert.deepEqual(per('2025 - Bilan.pdf', { freq: 'an-1' }), { annee: 2025 });
});

test('B — une année d’une autre mention n’est jamais volée par un trimestre', () => {
  assert.deepEqual(per('2026-01-08 - Appel de fonds solde 2025 - T1 2026.pdf', tri), { annee: 2026, trimestre: 1 });
  assert.deepEqual(per('2026-01-08 - Citya appel de fonds régul 2025 T1 2026.pdf', tri), { annee: 2026, trimestre: 1 });
  // deux trimestres cités : la première mention complète, jamais un mélange
  assert.deepEqual(per('2026-04-03 - Appel de fonds T2-2026 T1 2026 régul.pdf', tri), { annee: 2026, trimestre: 2 });
  assert.deepEqual(per('2026-04-03 - Appel de fonds 2026 T2.pdf', tri), { annee: 2026, trimestre: 2 });
  assert.deepEqual(per('2026-04-03 - Appel 2025-Q4.pdf', tri), { annee: 2025, trimestre: 4 });
});

test('C — « AAAA-Qn » en tête du nom', () => {
  assert.deepEqual(per('2026-Q1 - Appel de fonds.pdf', tri), { annee: 2026, trimestre: 1 });
  assert.deepEqual(per('2025-Q4 - Appel de fonds.pdf', tri), { annee: 2025, trimestre: 4 });
  assert.deepEqual(per('2026_T2 - Appel de fonds.pdf', tri), { annee: 2026, trimestre: 2 });
  assert.deepEqual(dateDuNom('2026-01-05 - T1 2026.pdf'), { an: 2026, mois: 1, jour: 5 });
});

test('D — numéros pris pour un mois', () => {
  for (const nom of ['2026-02-05 - Relevé gérance lot 03 2026.pdf', '2026-02-05 - Gérance ref 0045 01 2025.pdf',
    '2026-02-05 - Relevé n°12 2025.pdf', '2026-02-05 - Relevé réf. 07 2025.pdf', '2026-02-05 - Facture 11-2025-0045.pdf'])
    assert.deepEqual(per(nom, mois), { annee: 2026, mois: 2 }, nom);
  assert.deepEqual(per('2026-02-05 - Facture-11-2025.pdf', mois), { annee: 2025, mois: 11 });
  assert.deepEqual(per('2026-02-05 - Facture 11-2025.pdf', mois), { annee: 2025, mois: 11 });
  assert.deepEqual(per('2026-02-05 - Relevé 12/2025.pdf', mois), { annee: 2025, mois: 12 });
  assert.deepEqual(per('2026-02-05 - Releve_11_2025.pdf', mois), { annee: 2025, mois: 11 });
});

// ---------- Propriété : la période écrite l'emporte toujours, quels que soient préfixe et parasites ----------
const PREFIXES = [['2027-02-10 - ', { an: 2027, mois: 2 }], ['2027-02 - ', { an: 2027, mois: 2 }], ['2027 - ', { an: 2027 }], ['', null]];
const TRIMESTRES = (q, a) => [`T${q} ${a}`, `Q${q} ${a}`, `${a}-Q${q}`, `${a} T${q}`, `${q}T${a}`, `${q}e trimestre ${a}`, `T${q}-${a}`];
const MOIS_TXT = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS = (m, a) => [`${MOIS_TXT[m - 1]} ${a}`, `${a}-${String(m).padStart(2, '0')}`, `${String(m).padStart(2, '0')}-${a}`, `${String(m).padStart(2, '0')}/${a}`];
const PARASITES = ['', 'solde 2024', 'régul 2023', 'lot 03 2026', 'ref 0045 01 2022', 'n°12 2023', 'facture 11-2022-0045', '1 250,00 €', 'liasse 2072'];

test('propriété — trimestre écrit (préfixes × écritures × parasites)', () => {
  let n = 0;
  for (const [pre] of PREFIXES) for (const [q, a] of [[1, 2026], [4, 2025], [3, 2027]]) for (const ecr of TRIMESTRES(q, a)) for (const par of PARASITES) {
    for (const nom of [`${pre}Appel de fonds ${par} - ${ecr}.pdf`, `${pre}Appel de fonds ${ecr} ${par}.pdf`]) {
      assert.deepEqual(per(nom.replace(/\s+/g, ' '), tri), { annee: a, trimestre: q }, nom); n++;
    }
  }
  assert.ok(n > 1000);
});

test('propriété — mois écrit (préfixes × écritures × parasites)', () => {
  for (const [pre] of PREFIXES) for (const [m, a] of [[1, 2026], [11, 2025], [12, 2024]]) for (const ecr of MOIS(m, a)) for (const par of PARASITES) {
    for (const nom of [`${pre}Relevé gérance ${par} - ${ecr}.pdf`, `${pre}Relevé gérance ${ecr} ${par}.pdf`])
      assert.deepEqual(per(nom.replace(/\s+/g, ' '), mois), { annee: a, mois: m }, nom);
  }
});

test('propriété — sans période écrite, seuls la date et jamais un parasite décident', () => {
  for (const [pre, d] of PREFIXES) for (const par of PARASITES) {
    const nom = `${pre}Relevé gérance ${par}.pdf`.replace(/\s+/g, ' ');
    const p = per(nom, mois);
    if (d && d.mois) assert.deepEqual(p, { annee: d.an, mois: d.mois }, nom);
    else assert.equal(p, null, nom);
    const t = per(nom.replace('Relevé gérance', 'Appel de fonds'), tri);
    if (d && d.mois) assert.deepEqual(t, { annee: d.an, trimestre: 1 }, nom);
    else assert.equal(t, null, nom);
  }
  // PV AGO : préfixe daté, année seule, sans date → toujours l'exercice d'avant l'année de l'événement
  for (const nom of ['2027-06-20 - PV AGO.pdf', '2027-06 - PV AGO.pdf', '2027 - PV AGO.pdf', 'PV AGO 2027.pdf', '2027 - PV AGO 2027 lot 03 2026.pdf'])
    assert.deepEqual(per(nom, evt), { annee: 2026 }, nom);
});
