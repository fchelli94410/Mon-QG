// Audit 13 du 05/12/2026 (api/_lmnp_dates.js, api/_lmnp.js › nonReconnus).
//  M1. Appel de fonds (trimestriel) : « exigible au », « date limite », « à payer avant le », « échéance » = 1er jour du trimestre
//      appelé → date PROPRE (« 2025-12-15 - Appel de fonds Citya - exigible au 01.01.2026 » = T1 2026). Réglage doc.exigibilitePropre,
//      par défaut pour les documents trimestriels ; les autres papiers (taxe foncière, factures, relevés) gardent l'ancienne lecture.
//  M2. « valeur au 31.12.2025 » = date d'ARRÊTÉ (relevé de portefeuille, attestation) → date propre.
//  M3. Un nombre après lot / n° / réf / pièce / appt / appartement / bâtiment / porte / numéro n'est pas un jour, en mots comme en
//      chiffres : « Relevé de gérance Lot 3 novembre 2025 » = novembre 2025.
//  m1. Fichier sans période d'un dossier permanent : si l'année de sa modification est close, il ressort dans la 1re année ouverte.
//  m2. Date nue = tête de réception (±1 jour) dans les 7 derniers jours du mois : relevé arrêté reçu le jour même → son mois.
// Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
const { periodeDuDocument, dateDuNom, anneeDuNom, lu } = await import('../api/_lmnp_dates.js');
const L = await import('../api/_lmnp.js');

const per = (nom, doc) => {
  const n = dateDuNom(nom), c = n ? null : anneeDuNom(nom);
  const p = periodeDuDocument(nom, n || c, doc, n ? 'nom' : 'cite');
  return p ? `${p.annee}${p.mois ? '-' + p.mois : ''}${p.trimestre ? '-T' + p.trimestre : ''}` : 'null';
};
const DOCS = {
  trim: { freq: 'trimestre' }, crg: { freq: 'mois', jour: 10, moisSuivant: true }, mois: { freq: 'mois' }, an: { freq: 'an' },
  recu: { freq: 'an+1' }, portefeuille: { freq: 'an', apres: 2 },
};

test('M1 — appel de fonds : la date d\'exigibilité fixe le trimestre', () => {
  for (const nom of ['2025-12-15 - Appel de fonds Citya - exigible au 01.01.2026.pdf', 'Appel de fonds Citya - exigible au 01.01.2026.pdf',
    '2025-12-15 - Appel de fonds Citya - exigible le 1er janvier 2026.pdf', '2025-12-15 - Appel de fonds Citya - à payer avant le 01.01.2026.pdf',
    '2025-12-16 - Appel de fonds Citya - date limite 01.01.2026.pdf', '2025-12-16 - Appel de fonds Citya - échéance du 01.01.2026.pdf',
    '2025-12-15 - Appel de fonds Citya 01.01.2026.pdf']) assert.equal(per(nom, DOCS.trim), '2026-T1', nom);
  assert.equal(per('2025-09-20 - Appel de fonds Citya 01-10-2025.pdf', DOCS.trim), '2025-T4');
  assert.equal(per('2025-12-16 - Appel de fonds Citya T1 2026 exigible au 01.01.2026.pdf', DOCS.trim), '2026-T1');
  // réglage explicite : un document trimestriel peut garder l'ancienne lecture (date de réception)
  assert.equal(per('2025-12-15 - Appel de fonds Citya - exigible au 01.01.2026.pdf', { freq: 'trimestre', exigibilitePropre: false }), '2025-T4');
});

test('M1 — autres papiers : l\'exigibilité reste la date d\'une autre chose', () => {
  assert.equal(per('2026-09-01 - Taxe foncière à payer avant le 15-10-2026.pdf', DOCS.an), '2026');
  assert.equal(per('2025-12-10 - Relevé Poulet - à régler 31.12.2025.pdf', DOCS.crg), '2025-11');
  assert.equal(per('2026-01-05 - Facture SFR - date limite 15.01.2026.pdf', DOCS.mois), '2026-1');
});

test('M2 — « valeur au » = date d\'arrêté', () => {
  assert.equal(per('2026-03-10 - Relevé portefeuille titres valeur au 31.12.2025.pdf', DOCS.portefeuille), '2025');
  assert.equal(per('2026-03-10 - Relevé portefeuille - valeur au 31 décembre 2025.pdf', DOCS.portefeuille), '2025');
  assert.equal(per('2026-03-10 - Relevé portefeuille titres au 31.12.2025.pdf', DOCS.portefeuille), '2025');
  assert.equal(per('2026-08-20 - Attestation intérêts valeur au 31.12.2025.pdf', DOCS.recu), '2025');
});

test('M3 — numéro de lot / pièce / appartement devant un mois : le mois cité reste lisible', () => {
  assert.equal(lu('Relevé de gérance Lot 3 novembre 2025'), 'Relevé de gérance Lot 3 novembre 2025');
  assert.equal(lu('Facture n°12 mars 2026'), 'Facture n°12 mars 2026');
  assert.equal(lu('Bilan du 15 avril 2026'), 'Bilan du 15.04.2026');
  assert.equal(per('Relevé de gérance Lot 3 novembre 2025.pdf', DOCS.crg), '2025-11');
  assert.equal(per('2026-01-05 - Relevé de gérance Lot 3 novembre 2025.pdf', DOCS.crg), '2025-11');
  assert.equal(per('2026-04-20 - Facture Free n°12 mars 2026.pdf', DOCS.mois), '2026-3');
  assert.equal(per('2026-01-06 - Relevé de gérance appt 12 novembre 2025.pdf', DOCS.crg), '2025-11');
  assert.equal(per('Releve gerance appt 12 octobre 2025.pdf', DOCS.crg), '2025-10');
  // même famille en chiffres : « appt 03 12 2025 » n'est pas une date
  assert.equal(per('2026-01-06 - Relevé gérance appartement 03 11 2025 novembre 2025.pdf', DOCS.crg), '2025-11');
});

test('M3 — propriété : « Lot N », « n°N », « appt N », « réf N »… devant un mois cité ne changent jamais la période', () => {
  const prefixes = ['Lot', 'lot', 'n°', 'N°', 'no', 'appt', 'Appt.', 'appartement', 'réf', 'ref', 'référence', 'pièce', 'bâtiment', 'bat', 'porte', 'numéro'];
  const mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const tetes = ['', '2026-01-05 - ', '2026-02-12 - ', '2025-12-31 - '];
  let n = 0;
  for (const [doc, d] of [['crg', DOCS.crg], ['mois', DOCS.mois]]) for (const t of tetes) for (const m of mois.filter((_, i) => i % 2 === 0 || t === '')) {
    const base = per(`${t}Relevé de gérance ${m} 2025.pdf`, d);
    for (const p of prefixes) for (const k of [1, 3, 12, 28, 31]) for (const sep of [' ', '', ' : ', '-']) {
      const nom = `${t}Relevé de gérance ${p}${sep}${k} ${m} 2025.pdf`;
      assert.equal(per(nom, d), base, `${doc} ${nom}`);
      n++;
    }
  }
  assert.ok(n > 5000);
});

test('m1 — dossier permanent : année de modification close → première année ouverte', () => {
  const docs = [{ id: 'gerance', freq: 'mois', moisSuivant: true, jour: 10, mots: /poulet|g[ée]rance/i }];
  const f = [{ id: 'A', nom: 'Relevé de gérance Poulet.pdf', dossier: '01 - Immobilier/11.LMNP/111-Le Havre - Raspail', modifie: '2025-06-03T10:00:00Z' }];
  const closes = { 2025: 'close' };
  assert.deepEqual(L.nonReconnus(docs, f, 2025, {}, { anneesCloses: closes }).map((x) => x.id), []);
  assert.deepEqual(L.nonReconnus(docs, f, 2026, {}, { anneesCloses: closes }).map((x) => x.id), ['A']);
  assert.deepEqual(L.nonReconnus(docs, f, 2027, {}, { anneesCloses: { 2025: 'x', 2026: 'y' } }).map((x) => x.id), ['A']);
  // année ouverte : inchangé (l'année de modification)
  assert.deepEqual(L.nonReconnus(docs, f, 2025, {}, { anneesCloses: {} }).map((x) => x.id), ['A']);
  // un dossier d'année (« LMNP25 ») garde son année, close ou non
  const g = [{ ...f[0], dossier: '01 - Immobilier/11.LMNP/LMNP25' }];
  assert.deepEqual(L.nonReconnus(docs, g, 2026, {}, { anneesCloses: closes }).map((x) => x.id), []);
  // jamais nulle part : la config réelle (2025 close) le montre en 2026
  assert.ok(L.ANNEES_CLOSES[2025]);
  assert.deepEqual(L.nonReconnus(docs, f, 2026, {}).map((x) => x.id), ['A']);
});

test('m2 — relevé arrêté et reçu le jour même : son mois', () => {
  assert.equal(per('2025-11-30 - Relevé gérance Poulet 30.11.2025.pdf', DOCS.crg), '2025-11');
  assert.equal(per('2025-12-01 - Relevé gérance Poulet 30.11.2025.pdf', DOCS.crg), '2025-11');
  assert.equal(per('2025-11-29 - Relevé gérance Poulet 30.11.2025.pdf', DOCS.crg), '2025-11');
  // hors des 7 derniers jours ou plus d'un jour d'écart : règle d'avant
  assert.equal(per('2025-12-10 - Relevé gérance Poulet 10.12.2025.pdf', DOCS.crg), per('2025-12-10 - Relevé gérance Poulet.pdf', DOCS.crg));
  assert.equal(per('2026-01-05 - LCL relevé 15.01.2026.pdf', { freq: 'mois', jour: 5, moisSuivant: true, couvrePrecedent: true }), '2025-12');
});
