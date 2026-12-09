import test from 'node:test';
import assert from 'node:assert/strict';

// Le dossier est en « type: module » : les fichiers du navigateur s'accrochent à globalThis.
await import('../public/compta-ui.js');
await import('../public/compta-papiers.js');
const ui = globalThis.ComptaUI;
const papiers = globalThis.ComptaVues.papiers;
await import('../public/compta-comptable.js');
const comptable = globalThis.ComptaVues.comptable;

// Extraits minimaux de la forme réelle d'etat_lmnp / etat_gestion (valeurs fictives).
const LMNP = {
  calcule_le: '2026-12-09T03:11:19.868Z',
  total: { ok: 232, manque: 3, a_verifier: 0, a_venir: 33, introuvable: 4, a_classer: 2 },
  manquants: [
    { document: 'Justificatifs des dépenses', periode: '2026-01', libelle: 'janv. (2)', ou: 'factures', debits: [{ montant: 1 }, { montant: 2 }] },
    { document: 'Justificatifs des dépenses', periode: '2026-03', libelle: 'mars (1)', ou: 'factures', debits: [{ montant: 3 }] },
    { document: 'Relevé banque <X>', periode: '2026', libelle: 'à jour au 26/10', ou: 'appli', debits: [] },
  ],
  a_classer: [{ bien: 'Bien A', fichier: 'Facture A.pdf' }, { bien: 'Bien B', fichier: 'Facture B.pdf' }],
  doublons: [{ fichier: 'X.pdf', fournisseur: 'Fourn', montant: '169,25 €', statut: 'doublon possible', doublon_de: { nom: 'Y.pdf' } }, { fichier: 'Z.pdf', statut: 'tranché' }],
  banque: {},
};
const FCI = {
  total: { ok: 77, manque: 12, a_verifier: 7, a_venir: 18, introuvable: 0, a_classer: 5 },
  manquants: [
    ...['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'].map((m) => ({ groupe: 'Factures', document: 'Factures et justificatifs du mois', periode: `2026-${m}`, libelle: 'x', ou: 'factures du mois' })),
    { document: 'Échéancier Urssaf', periode: '2026', libelle: '2026', ou: 'urssaf.fr' },
    { document: 'Avis de couponnement', periode: '2026-10', libelle: 'oct.', ou: 'compte-titres' },
  ],
  a_classer: [{ groupe: 'Banque', fichier: 'Attestation.pdf' }],
  banque: { facturesDevise: [{ fichier: 'Notion.pdf', devise: 'USD', statut: 'manque', raison: 'aucun débit proche' }, { fichier: 'Ok.pdf', statut: 'trouvé' }] },
  fiches_pieces: { an: 2026, lisibles: 309, avec_fiche: 309 },
};
const PERSO = {
  total: { ok: 7, manque: 0, a_verifier: 0, a_venir: 8, introuvable: 0, a_classer: 9 },
  manquants: [], a_classer: [{ groupe: 'Impôts', fichier: 'Axa.pdf' }],
  documents_impot_a_lire: [{ nom: 'a.pdf', an: 2022 }, { nom: 'b.pdf', an: 2025 }, { nom: 'c.pdf', an: 2021 }],
};
const CHELSY = {
  total: { ok: 24, manque: 0, a_verifier: 0, a_venir: 19, introuvable: 0, a_classer: 1 },
  a_classer: ['2026-01-12 - Tarification.pdf'],
  doublons: [{ fournisseur: 'ETHICA', montant: '3877,92 €', date: '2026-09-08', statut: 'doublon possible' }],
  banque: { facturesDevise: [{ fichier: 'Relevé de factures.pdf', devise: 'USD', statut: 'manque' }] },
  fiches_pieces: { lisibles: 238, avec_fiche: 238, sans_fiche: 0 },
};

test('papiers lmnp : recherche, gestes, compteurs, graphique par mois, attendus, à classer, doublons', () => {
  const h = papiers({ id: 'lmnp', nom: 'L' }, LMNP, ui);
  assert.match(h, /<a href="\/pieces\?domaine=lmnp"/);
  assert.match(h, /data-action="scanner"/);
  assert.match(h, /data-action="deposer"/);
  assert.match(h, /au 09\/12/);
  assert.match(h, /<b style="color:#2E9E62">232<\/b><span>reçus/);
  assert.match(h, /introuvables/);
  assert.ok(!h.includes('à vérifier</span>'), 'case à zéro retirée quand il y a 6 cases');
  assert.match(h, /Dépenses à justifier · 3/);
  assert.match(h, /<em>2<\/em>.*janv\./);
  assert.match(h, /Papiers attendus · 3/);
  assert.match(h, /2 mois : janv\., mars/);
  assert.match(h, /à jour au 26\/10/);
  assert.match(h, /Relevé banque &lt;X&gt;/, 'texte échappé');
  assert.match(h, /Facture A/);
  assert.match(h, /Doublon possible · 1/);
  assert.ok(!h.includes('Z<'), 'doublon tranché non montré');
});

test('papiers fci : périodes regroupées, factures en devise, lecture des fiches', () => {
  const h = papiers({ id: 'fci', nom: 'F' }, FCI, ui);
  assert.match(h, /10 mois, janv\. à oct\./);
  assert.match(h, /Papiers attendus · 12/);
  assert.match(h, /à vérifier/);
  assert.ok(!h.includes('introuvables'));
  assert.ok(!h.includes('Dépenses sans justificatif'));
  assert.match(h, /Factures en devise sans débit trouvé · 1/);
  assert.match(h, /Notion/);
  assert.ok(!h.includes('Ok<'));
  assert.match(h, /309 sur 309/);
});

test('papiers perso et chelsy : impôts à relire, à classer en texte, doublon daté', () => {
  const p = papiers({ id: 'perso', nom: 'P' }, PERSO, ui), pc = comptable({ id: 'perso', nom: 'P' }, PERSO, ui); // D57 : impôts dans Bilan comptable
  assert.match(pc, /Papiers d’impôts à relire · 3/);
  assert.match(pc, /revenus 2021 à 2025/);
  assert.doesNotMatch(p, /Papiers d’impôts/);
  assert.ok(!p.includes('Papiers attendus'));
  const c = papiers({ id: 'chelsy', nom: 'C' }, CHELSY, ui);
  assert.match(c, /2026-01-12 - Tarification/);
  assert.match(c, /ETHICA · 3877,92 € · 08\/09\/2026/);
  assert.match(c, /Factures en devise sans débit trouvé · 1/);
});

test('papiers : d vide ou absent ne plante pas et le dit', () => {
  for (const d of [{}, null, undefined, { total: {}, banque: null, manquants: null }]) {
    const h = papiers({ id: 'fci' }, d, ui);
    assert.match(h, /href="\/pieces(\?domaine=[a-z]+)?"/);
    assert.match(h, /à vérifier/);
  }
});

test('lecture des papiers : papiers de locataire et illisibles comptés à part, total recoupé', async () => {
  const h = (await import('node:module')).createRequire(import.meta.url) && globalThis.ComptaVues.papiers({ id: 'x', nom: 'X' }, { fiches_pieces: { lisibles: 972, avec_fiche: 911, sans_fiche: 17, proteges: 43, illisibles: 1 } }, globalThis.ComptaUI);
  const t = h.replace(/<[^>]+>/g, ' ');
  assert.match(t, /911 sur 928/);
  assert.match(t, /17 sans fiche · 43 papiers de locataire \(jamais lus\) · 1 illisible/);
  assert.doesNotMatch(t, /total à vérifier/);
});

test('lecture des papiers : un nombre absent n’est jamais pris pour 0', () => {
  const t = globalThis.ComptaVues.papiers({ id: 'x', nom: 'X' }, { fiches_pieces: { lisibles: 10, avec_fiche: 10 } }, globalThis.ComptaUI).replace(/<[^>]+>/g, ' ');
  assert.doesNotMatch(t, /0 sans fiche/);
  assert.match(t, /à vérifier/);
});
