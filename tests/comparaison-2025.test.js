// 06/12 : 2025 comparé aux livres du comptable (Fideliance), au-delà des cases de liasse (tests/liasse-is.test.js,
// tests/liasse-lmnp-2025.test.js). Deux trous fermés :
// 1. le bilan FCI 2025 saisi dans config/fci.json (annee2025, utilisé par l'écran FCI et l'estimation 2026) n'était
//    contrôlé que par son total ; ici chaque ligne est refaite depuis les soldes du grand livre 2025 (même fichier, liasse.annees.2025).
// 2. les chiffres partagés 2025 de la base commune (config/commun.json) n'étaient comparés qu'au bilan saisi ; ici ils sont
//    comparés aux comptes du comptable : grand livre FCI, grand livre Chelsy, FEC LMNP 2025 (tests/donnees/lmnp-fec-2025.txt).
import test from 'node:test';
import { donnee, testDonnees } from './donnees-lues.js';
const testD = testDonnees('lmnp-fec-2025.txt');
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FCI, CHELSY } from '../api/_config.js';
import { BASE, valeur, repartir } from '../api/_commun.js';
import { testVraisSocietes } from './aide-reglages-prives.js';

const soldes = (cfg) => Object.fromEntries(cfg.liasse.annees['2025'].balance.map((x) => [x.num, x.solde]));
const cts = (e) => Math.round(e * 100);

// Fideliance arrondit chaque compte à l'euro, puis additionne (plaquette 2025) : même règle ici.
const LIGNES_FCI = {
  charges: [
    ['Sous-traitance', ['604000']], ['Loyer du bureau', ['613200']], ['Déplacements', ['625200', '625700']],
    ['Honoraires', ['622600', '622601', '622700']], ['Petits achats', ['606300', '606400', '626000']],
    ['Banque, assurance', ['616000', '627500', '627501', '627503']], ['CFE, formation', ['631300', '635110']],
    ['Salaire du gérant', ['644000']], ['Cotisations du gérant', ['637180', '646100', '646200', '646210', '646220']],
    ['Créance douteuse', ['681740']], ['Titres Altedis', ['686650']], ['Intérêts, pénalités, amortissements', ['658200', '661000', '661160', '681120']],
    ['Abandons de comptes courants', ['678800']]
  ],
  produits: [
    ['Missions', ['706000', '706003', '706004', '706005', '706006']], ['Intérêts des avances', ['763800']],
    ['Dépôt à terme, coupons, titres', ['761000', '764000', '767300', '768000']], ['Abandon et divers', ['758000', '778800']]
  ]
};

testVraisSocietes('FCI 2025 : chaque ligne du bilan saisi = comptes du grand livre Fideliance (arrondis à l’euro), aucun compte oublié', () => {
  const s = soldes(FCI), a = FCI.annee2025;
  const vus = [];
  for (const sens of ['charges', 'produits']) {
    assert.equal(LIGNES_FCI[sens].length, a[sens].length, sens);
    LIGNES_FCI[sens].forEach(([nom, comptes], i) => {
      for (const n of comptes) assert.ok(n in s, `${n} absent du grand livre`);
      const gl = comptes.reduce((t, n) => t + Math.round(Math.abs(s[n])), 0);
      assert.equal(a[sens][i].montant, gl, `${nom} : bilan saisi ${a[sens][i].montant}, grand livre ${gl}`);
      vus.push(...comptes);
    });
  }
  const classes67 = Object.keys(s).filter((n) => /^[67]/.test(n)).sort();
  assert.deepEqual([...vus].sort(), classes67, 'chaque compte de charge et de produit est dans une ligne, une seule fois');
  // résultat exact du grand livre (centimes) : perte de 36 655 € une fois arrondie, comme le bilan
  const exact = classes67.reduce((t, n) => t - cts(s[n]), 0);
  assert.equal(Math.round(exact / 100), a.resultat);
});

testD('base commune 2025 = livres du comptable (grand livres FCI et Chelsy, FEC LMNP)', () => {
  const f = soldes(FCI), c = soldes(CHELSY);
  // FEC LMNP 2025 de Fideliance : lignes par compte et libellé (montant au crédit pour les produits, au débit pour les charges)
  const fec = donnee('lmnp-fec-2025.txt', 'latin1').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split('\t'));
  const ligne = (compte, lib) => {
    const t = fec.filter((x) => x[4] === compte && x[10].includes(lib));
    assert.equal(t.length, 1, `${compte} « ${lib} » : une ligne attendue dans le FEC`);
    return cts(Number(t[0][11].replace(',', '.')) - Number(t[0][12].replace(',', '.')));
  };
  // loyer du bureau de Saint-Maurice : charge de FCI et de Chelsy = recette LMNP
  assert.equal(cts(valeur(BASE, 'loyer_bureau_sm_fci', 2025)), cts(f['613200']));
  assert.equal(cts(valeur(BASE, 'loyer_bureau_sm_fci', 2025)), -ligne('706300', 'FCI 2025'));
  assert.equal(cts(valeur(BASE, 'loyer_bureau_sm_chelsy', 2025)), cts(c['613000']));
  assert.equal(cts(valeur(BASE, 'loyer_bureau_sm_chelsy', 2025)), -ligne('706300', 'CHELSY INVEST 2025'));
  // gérant de FCI : salaire (644000), cotisations (646* et CSG déductible 637180) arrondies à l'euro
  assert.equal(valeur(BASE, 'gerant_fci_salaire', 2025), f['644000']);
  const cotis = ['637180', '646100', '646200', '646210', '646220'].reduce((t, n) => t + cts(f[n]), 0);
  assert.equal(valeur(BASE, 'gerant_fci_cotisations', 2025), Math.round(cotis / 100));
  // prêt LCL de Montévrain : part du studio (clé de la base) = écritures LCL_X11AH du FEC LMNP, au centime
  assert.equal(cts(repartir(BASE, 'lcl_montevrain_interets', 2025).studio), ligne('661100', 'LCL_X11AH'));
  assert.equal(cts(repartir(BASE, 'lcl_montevrain_assurance', 2025).studio), ligne('616110', 'LCL_X11AH'));
});
