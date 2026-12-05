// Audit 8 du 04/12/2026 : dates complètes dans les noms de fichiers (api/_lmnp_dates.js).
// Cause racine (3e tour de régressions) : une date complète (jour mois année) n'était retirée que pour certains séparateurs
// (tirets, soulignés) ; avec un point, une barre, une espace ou « émis le » devant, ses morceaux restaient aux lecteurs de période :
//  M1. « Appel de fonds 15.12.2025 Q1 2026 » → « 2025 Q1 2026 » lu T1 2025 au lieu de T1 2026.
//  M2. « 2026-02-05 - LCL Relevé du 05 02 2026 » → « 02 2026 » lu février au lieu de janvier (LCL couvrePrecedent).
// Désormais une seule étape (lireDates) reconnaît toute date « jj?mm?aaaa » ou « aaaa?mm?jj » (espace, -, _, ., /), la garde comme
// date (datesCitees → moisCouvert) et la retire avant toute lecture de trimestre, de mois ou d'année.
// Plus un test de propriété : changer le séparateur d'une date complète ne change jamais la période lue. Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
const D = await import('../api/_lmnp_dates.js');
const { periodeDuDocument, dateDuNom, anneeDuNom, anneesDuNom, trimestreCite, datesCitees } = D;

const per = (nom, doc) => {
  const n = dateDuNom(nom), c = n ? null : anneeDuNom(nom);
  return periodeDuDocument(nom, n || c, doc, n ? 'nom' : 'cite');
};
const tri = { freq: 'trimestre' }, mois = { freq: 'mois' };
const lcl = { freq: 'mois', moisSuivant: true, couvrePrecedent: true }, frais = { freq: 'mois', moisSuivant: true }, poulet = { freq: 'mois', moisSuivant: true };
const SEPS = [' ', '-', '_', '.', '/'];

test('M1 — une date complète devant le trimestre ne lui prête pas son année', () => {
  for (const nom of ['Appel de fonds du 15-12-2025 Q1 2026.pdf', 'Citya - Appel de fonds 15.12.2025 Q1 2026.pdf',
    'Appel de fonds émis le 15/12/2025 Q1 2026.pdf', '2025-12-15 - Appel de fonds du 15-12-2025 Q1 2026.pdf',
    'Appel de fonds du 15 12 2025 Q1 2026.pdf', 'Appel de fonds du 15_12_2025 - Q1 2026.pdf', 'Appel de fonds le 2025.12.15 T1 2026.pdf'])
    assert.deepEqual(per(nom, tri), { annee: 2026, trimestre: 1 }, nom);
});

test('M2 — date complète « du jj mm aaaa » : la règle du document (couvrePrecedent / moisSuivant) s’applique', () => {
  for (const s of SEPS) {
    const f = (x) => x.replace(/#/g, s);
    assert.deepEqual(per(f('2026-02-05 - LCL Relevé du 05#02#2026.pdf'), lcl), { annee: 2026, mois: 1 }, s);
    assert.deepEqual(per(f('2026-02-03 - E-relevé des frais bancaires du 03#02#2026.pdf'), frais), { annee: 2026, mois: 1 }, s);
    assert.deepEqual(per(f('2025-12-04 - Relevé de gérance Poulet du 04#12#2025.pdf'), poulet), { annee: 2025, mois: 11 }, s);
    // sans date au début : la date citée passe par la même règle (datée des premiers jours = mois précédent)
    assert.deepEqual(per(f('E-relevé des frais bancaires du 03#02#2026.pdf'), frais), { annee: 2026, mois: 1 }, s);
    assert.deepEqual(per(f('LCL Relevé du 05#02#2026.pdf'), lcl), { annee: 2026, mois: 1 }, s);
    // relevé Crédit Agricole (compte courant, ni moisSuivant ni couvrePrecedent dans config/gestion.json) arrêté au 30/04 = avril
    assert.deepEqual(per(f('Relev  n 004 du 30#04#2025.pdf'), mois), { annee: 2025, mois: 4 }, s);
    assert.deepEqual(per(f('Relevé de gérance Poulet du 30#11#2025.pdf'), poulet), { annee: 2025, mois: 11 }, s);
    assert.deepEqual(datesCitees(f('2026-02-05 - LCL Relevé du 05#02#2026.pdf')), [{ an: 2026, mois: 2, jour: 5 }], s);
  }
});

test('Gardés : plages, numéros de pièce, année seule en tête, mois cités', () => {
  assert.deepEqual(trimestreCite('Appel du 01 10 2025 au 31 12 2025.pdf'), { an: 2025, q: 4 });
  assert.deepEqual(per('2026-01-05 - Relevé du 01 12 2025 au 31 12 2025.pdf', mois), { annee: 2025, mois: 12 });
  assert.deepEqual(dateDuNom('2025 - Relevé n°12 du 31 12 2025.pdf'), { an: 2025, mois: 12, jour: 31 });
  assert.deepEqual(dateDuNom('2025 - Relevé n°12 du 02.01.2026.pdf'), { an: 2025, mois: 12, jour: null });
  assert.deepEqual(datesCitees('Facture 15-12-2025-0045.pdf'), []);
  assert.deepEqual(datesCitees('FCI Facture N° 00406342 13_11_2026.pdf'), [{ an: 2026, mois: 11, jour: 13 }]);
  assert.deepEqual(per('2026-01-05 - Relevé de décembre 2025 du 05.01.2026.pdf', mois), { annee: 2025, mois: 12 });
  assert.equal(anneesDuNom('Bilan clos le 31 12 2025.pdf').cites.length, 0);
});

// Générateur déterministe (pas de hasard d'une exécution à l'autre)
function* noms(n) {
  let x = 20261204;
  const r = (k) => { x = (x * 1103515245 + 12345) % 2147483648; return x % k; };
  const prefixes = ['', '2026-02-05 - ', '2025-12-04 - ', '2026 - ', '2025 - ', 'Citya - ', '2026-01 - '];
  const corps = ['Appel de fonds', 'LCL Relevé', 'E-relevé des frais bancaires', 'Relevé de gérance Poulet', 'Relev  n 004', 'Bilan',
    'Avis de taxe foncière', 'Attestation intérêts', 'Facture Saur', 'PV AGO'];
  const liens = ['du ', 'le ', 'émis le ', 'daté du ', '', 'arrêté au '];
  const suites = ['', ' Q1 2026', ' T4 2025', ' - décembre 2025', ' - exercice 2025', ' 2026', ' (2025)', ' - lot 3', ' - 1 234,56 €',
    ' - revenus 2025', ' 4e trimestre 2025', ' - Saint-Maurice'];
  for (let i = 0; i < n; i++) {
    const j = String(1 + r(28)).padStart(2, '0'), m = String(1 + r(12)).padStart(2, '0'), a = String(2024 + r(4));
    const date = r(3) ? `${j}#${m}#${a}` : `${a}#${m}#${j}`;
    yield `${prefixes[r(prefixes.length)]}${corps[r(corps.length)]} ${liens[r(liens.length)]}${date}${suites[r(suites.length)]}.pdf`;
  }
}
const DOCS = { tri, mois, lcl, frais, an: { freq: 'an' }, ex: { freq: 'an-1' }, exEv: { freq: 'an-1', anneeEvenement: true }, recu: { freq: 'an+1' }, rev: { apres: 6 } };
const lecture = (nom) => JSON.stringify({
  dt: dateDuNom(nom), ad: anneeDuNom(nom), an: anneesDuNom(nom), tq: trimestreCite(nom), dc: datesCitees(nom),
  ...Object.fromEntries(Object.entries(DOCS).map(([k, doc]) => [k, per(nom, doc)]))
});

test('Propriété — remplacer le séparateur d’une date complète ne change jamais la période lue', () => {
  let vus = 0;
  for (const modele of noms(600)) {
    const ref = lecture(modele.replace(/#/g, '-'));
    for (const s of SEPS) assert.equal(lecture(modele.replace(/#/g, s)), ref, `${modele} (séparateur « ${s} »)`);
    // et la date est toujours lue comme date
    assert.equal(datesCitees(modele.replace(/#/g, ' ')).length, 1, modele);
    vus++;
  }
  assert.equal(vus, 600);
});
