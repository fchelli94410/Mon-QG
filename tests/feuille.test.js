// Feuille de contrôle (FC1, FC2, lot 2, 05/12/2026 ; docs/SPECIFICATIONS-COMPTA.md § 3) : une ligne par case dans l'ordre de
// saisie EFI (config/efi.json), montant, pièce source, contrôles ; empreinte de la version ; signature refusée si un contrôle
// bloquant est rouge ; un chiffre changé après signature annule la signature.
import test from 'node:test';
import assert from 'node:assert/strict';
import { construireFeuille, signer, etatSignature, casesCalculees } from '../api/_feuille.js';
import { EFI } from '../api/_config.js';

// Liasse LMNP minimale (centimes), même forme que liasseLMNP (api/_lmnp_liasse.js)
const liasse = (r = 1328500) => ({
  b: { 218: 9612600, 232: 9612600, 242: 3302600, 244: 283200, 254: 3157500, 264: 6743300, 270: 2869300, 294: 1540800, 310: r, 318: 0, 350: 0, 352: r, 354: 0, 360: r, 370: 0, 372: 0 },
  a: { cases: { '028': 1, '030': 1, '044': 1, '048': 1, '084': 0, '096': 0, '110': 1, '112': 1, '120': 1, '136': r, '142': 1, '156': 1, '166': 1, '176': 1, '180': 5566400, '182': 1 } },
  c: { brutDebut: 1, augmentations: 1, brutFin: 1, amortDebut: 1, dotations: 1, amortFin: 1 },
  d: { 982: 2166200, 983: r, 860: 0, 870: 837700 },
  d2031: { benefice: r, deficit: 0 },
  d2042: { '5NA': r, '5NY': 0, deficitsPasses: 2166200 },
  controles: [{ libelle: 'Résultat comptable (310) = recettes − charges − amortissements', ok: true }, { libelle: 'Terrain jamais amorti', ok: true }]
});
const SOURCES = { bilan: [{ nom: 'Registre 2025 › Bilan N', lien: 'https://x/1' }], resultat: [{ nom: 'Registre 2025 › Recettes, Charges', lien: 'https://x/2' }], immobilisations: [{ nom: 'Registre 2025 › Immobilisations', lien: 'https://x/3' }], reports: [{ nom: 'Registre 2025 › Reports', lien: 'https://x/4' }] };
const feuille = (l = liasse(), o = {}) => construireFeuille(EFI.lmnp, l, { an: 2025, sources: SOURCES, ...o });

test('FC2 : lignes dans l’ordre de config/efi.json, annexes 2033 avant la 2031 et la 2042 C PRO ; numérotées 1, 2, 3…', () => {
  const f = feuille();
  assert.equal(f.lignes.length, EFI.lmnp.lignes.length);
  assert.deepEqual(f.lignes.map((x) => x.n), f.lignes.map((_, i) => i + 1));
  const ordre = [...new Set(f.lignes.map((x) => x.formulaire))];
  assert.deepEqual(ordre, ['2033-A', '2033-B', '2033-C', '2033-D', '2031', '2042 C PRO']);
});

test('FC2 : chaque case calculée par la liasse est dans config/efi.json (sinon test rouge)', () => {
  const chemins = new Set(EFI.lmnp.lignes.map((x) => x.valeur));
  const manquent = casesCalculees(liasse()).filter((c) => !chemins.has(c));
  assert.deepEqual(manquent, []);
  assert.deepEqual(casesCalculees({ b: { 999: 1 } }), ['b.999'], 'une case nouvelle est vue');
});

test('FC1 : montant en euros arrondi, numéro officiel, mots simples, pièce source, contrôles qui touchent la case', () => {
  const f = feuille();
  const l310 = f.lignes.find((x) => x.formulaire === '2033-B' && x.case === '310');
  assert.equal(l310.montant, 13285);
  assert.match(l310.clair, /[Rr]ésultat/);
  assert.equal(l310.sources[0].lien, 'https://x/2');
  assert.deepEqual(l310.controles.map((c) => c.ok), [true]);
  assert.equal(f.lignes.find((x) => x.case === '5NA').montant, 13285);
  assert.deepEqual(f.totaux.map((t) => t.montant), [55664, 13285, 13285]);
  assert.equal(f.existe, true);
});

test('FCR1 : une case sans pièce source → la feuille n’existe pas et dit lesquelles', () => {
  const f = feuille(liasse(), { sources: { ...SOURCES, reports: [] } });
  assert.equal(f.existe, false);
  assert.deepEqual([...new Set(f.sansSource.map((x) => x.formulaire))], ['2033-D']);
});

test('FCR2 : un contrôle bloquant rouge empêche la signature, raison donnée', () => {
  const l = liasse(); l.controles.push({ libelle: '2042 C PRO 0,00 € ≠ 2031 ligne 7 13 285,00 €', ok: false }); // inventé
  const f = feuille(l);
  assert.equal(f.signable, false);
  assert.match(f.raisons.join(' '), /2042 C PRO/);
  assert.throws(() => signer(f, { qui: 'Franck', quand: '2026-12-05T18:00:00Z' }), /signature refusée/);
  const rouge = f.lignes.find((x) => x.case === '5NA').controles;
  assert.equal(rouge.some((c) => !c.ok), true, 'le ✖ est sur la ligne de la case');
});

test('FCR3, FCR4 : signature = qui, quand, empreinte ; un chiffre changé change l’empreinte et annule la signature', () => {
  const f = feuille();
  assert.match(f.empreinte, /^[0-9a-f]{64}$/);
  assert.equal(feuille().empreinte, f.empreinte, 'même chiffres = même empreinte');
  const s = signer(f, { qui: 'Franck', quand: '2026-12-05T18:00:00Z' });
  assert.deepEqual(s, { declaration: 'lmnp', an: 2025, qui: 'Franck', quand: '2026-12-05T18:00:00Z', empreinte: f.empreinte });
  assert.equal(etatSignature(f, s), 'signée');
  const f2 = feuille(liasse(1328600));
  assert.notEqual(f2.empreinte, f.empreinte);
  assert.equal(etatSignature(f2, s), 'à resigner');
  assert.equal(etatSignature(f, null), 'non signée');
});

test('N-1 : montant de l’an dernier et écart signalé au-delà de 20 % et 500 € (seuil unique, config/commun.json › seuilsEcartN1)', () => {
  const f = feuille(liasse(), { n1: liasse(1100000) });
  const l310 = f.lignes.find((x) => x.case === '310' && x.formulaire === '2033-B');
  assert.equal(l310.n1, 11000);
  assert.equal(l310.ecartN1, true, '+3 096 € et +28 %');
  // 06/12 (DC4) : même seuil que le contrôle des liasses : +2 096 € mais +17,5 % = pas signalé
  assert.equal(feuille(liasse(), { n1: liasse(1200000) }).lignes.find((x) => x.case === '310' && x.formulaire === '2033-B').ecartN1, false);
  assert.equal(f.lignes.find((x) => x.case === '218').ecartN1, false);
});
