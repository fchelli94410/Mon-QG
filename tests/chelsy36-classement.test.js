// Lot Chelsy-36 (21/12/2026, feuille de route action 36) : règles de classement des lignes de banque de l'entité CHELSY
// (config/classement-entites.json › entites.CHELSY), sur le moteur commun du lot FCI-31a (compta/faits/banque-entite.js).
// Test bloquant « 0 ligne classée hors règle » : chaque forme de libellé des relevés CA Chelsy tombe sur la règle attendue (la première qui gagne).
// Données inventées (noms, montants, numéros) : aucune donnée réelle dans le dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classer, controlerConfig } from '../compta/preuves/classement.js';
import { jugerBanqueEntite, reglesDe, RAISONS, STATUTS } from '../compta/faits/banque-entite.js';
import { comptesDe } from '../api/_compta_journal.js';

const CFG = reglesDe('CHELSY');
const C = 'chelsy-ca-courant', E = 'chelsy-ca-excedent';
/** une forme par sorte de ligne lue sur les relevés CA Chelsy 2025 (libellés inventés, même structure) */
const FORMES = [
  [C, -10, '04.01 Prlv Commission de mouvement | Base calcul TRIM4: 1,00 | ¨ | /facture N°1', 'chelsy-frais-banque'],
  [C, -10, '11.01 Prlv ** Frais Virement Sepa permanent | ¨ | Facture N°2', 'chelsy-frais-banque'],
  [C, -10, '11.01 Prlv Tenue de compte professionnel | Facture N°3', 'chelsy-frais-banque'],
  [C, -10, '14.11 Prlv ** Com ann tenue doss administra | ¨ | Facture N°4', 'chelsy-frais-banque'],
  [C, -10, '10.01 Virement Ag Mr Jean Dupont | Dupont Sg Loyer Ci', 'chelsy-loyer-bureau'],
  [C, -10, '07.07 Virement Web Jean Dupont Gs | ¨ | Lyr MselChelsy Invest', 'chelsy-loyer-bureau'],
  [C, -10, '06.08 Virement Web Jean Dupont Gs | Lyr Msel | ¨ | Chelsy Invest', 'chelsy-loyer-bureau'],
  [C, 10, '20.01 Virement De Chelsy Invest', 'chelsy-interne'],
  [C, -10, '13.03 Virement Web Chelsy Invest', 'chelsy-interne'],
  [E, -10, '16.01 Virement Web Chelsy Invest', 'chelsy-interne'],
  [E, 10, '16.03 Virement De Chelsy Invest', 'chelsy-interne'],
  [C, 10, '23.02 Intérêts Dat Prof Revenu 5', 'chelsy-interets'],
  [E, 10, '01.02 Intérêts Du Trimestre 1', 'chelsy-interets'],
  [C, -10, '15.05 Prlv B2B Dgfip | IS1-X | B2B', 'chelsy-impots'],
  [C, -10, '22.01 Virement Web Ddfip Alpha (dupont) | ¨ | (dupont)', 'chelsy-notaire'],
  [C, 10, '07.03 Virement Selarl Alpha Notaires | 1 | N/vrt Restitution Dépôt De Garantie', 'chelsy-notaire'],
  [C, 10, '25.04 Virement Sci Beta | rembccchelsy BetaRembccchelsy Beta', 'chelsy-avances'],
  [C, 10, '27.11 Virement SCI Gamma | rembccassocie', 'chelsy-avances'],
  [C, -10, '24.01 Virement Web Capex Lcl facture capex | facture capex', 'chelsy-fournisseurs'],
  [C, -10, '16.09 Virement Vir Inst vers Capex Lcl', 'chelsy-fournisseurs'],
  [C, -10, '12.01 Chèque 1', 'chelsy-fournisseurs']
];

test('CHELSY36-1 : règles Chelsy valides, comptes = comptes suivis de l\'entité, familles dans la table des raisons, aucun nom ni nombre', () => {
  assert.ok(CFG, 'entité CHELSY sans règles');
  assert.deepEqual(controlerConfig(CFG), []);
  assert.deepEqual([...CFG.comptes].sort(), comptesDe('CHELSY').map((c) => c.id).sort());
  for (const r of CFG.regles) {
    assert.ok(r.source && RAISONS[r.famille], `${r.id} : source et famille connue`);
    assert.doesNotMatch(r.libelle, /chelli|franck|vaucluse|vallis|trident|trois m|\d{3,}/i, r.id);
  }
  assert.ok(RAISONS[16], 'famille 16 notaire');
});

test('CHELSY36-2 (bloquant) : 0 ligne classée hors règle, chaque forme de libellé a SA règle', () => {
  for (const [compte, montant, libelle, regle] of FORMES) assert.equal(classer({ compte, montant, libelle }, CFG).regle, regle, libelle);
  // le nom de la société après un autre tiers ne fait pas un virement interne ; un loyer n'est jamais un crédit
  assert.equal(classer({ compte: C, montant: 10, libelle: '10.01 Virement Ag Mr Jean Dupont | Dupont Sg Loyer Ci' }, CFG).regle, null);
  assert.equal(classer({ compte: C, montant: -10, libelle: '02.02 Virement Web Alpha Chelsy Invest' }, CFG).regle, null);
  assert.equal(classer({ compte: C, montant: -10, libelle: '15.05 Prlv Ddfip Alpha Impot' }, CFG).regle, null, 'prélèvement DDFIP : jamais notaire');
});

test('CHELSY36-3 : virement interne relié par la ligne inverse de l\'autre compte Chelsy ; le reste « à prouver » avec sa raison', () => {
  const lignes = FORMES.map(([compte, montant, libelle], i) => ({ id: `${compte}|x|${String(i).padStart(2, '0')}`, compte, date: '2025-03-13', montant: libelle.includes('Chelsy Invest') && !/Lyr|Loyer/.test(libelle) ? (montant < 0 ? -500 : 500) : montant, libelle }));
  const j = jugerBanqueEntite({ an: 2025, lignes, autres: [], cfg: CFG });
  assert.equal(j.total, FORMES.length); assert.equal(j.sansRegle, 0);
  const rel = j.lignes.filter((l) => l.statut === 'reliee');
  assert.equal(rel.length, 4); assert.ok(rel.every((l) => l.regle === 'chelsy-interne'));
  assert.equal(new Set(rel.map((l) => l.compte)).size, 2, 'une jambe sur chaque compte');
  for (const l of j.lignes) { assert.ok(STATUTS.includes(l.statut)); assert.equal(l.statut === 'a-prouver', !!l.raison); }
  assert.equal(j.lignes.find((l) => l.regle === 'chelsy-notaire').raison, RAISONS[16]);
});
