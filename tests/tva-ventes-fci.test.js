// G4 et G5 (15/12) : test bloquant sur les VRAIS relevés 2026 de la société tenue (tests/donnees/releves-fci-2026) : TVA séparée
// seulement avec une facture lue au centime, banque inchangée, encaissements clients lettrés sur une facture émise, sinon « à prouver ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { comptaTenue } from '../api/_ecritures.js';
import { donnee, nomsDonnees, testDonnees } from './donnees-lues.js';
const testD = testDonnees('releves-fci-2026/');

const DOS = 'releves-fci-2026/';
const lit = (re) => nomsDonnees(DOS).filter((n) => re.test(n)).sort().map((n) => ({ nom: n, texte: donnee(DOS + n, 'utf8') }));
const RELEVES = { '512001': lit(/^2026-/), '512200': lit(/^excedent-/), '512300': lit(/^titres-/) };
const solde = (t, c) => { const x = t.fec.comptes[c]; return x ? x.debit - x.credit : 0; };

testD('sans pièce lue : rien n’est séparé, tout paiement taxable est « à prouver », la banque ne bouge pas', async () => {
  const t = await comptaTenue('fci', 2026, { releves: RELEVES });
  assert.ok(t.tva, 'bloc TVA rendu pour une société assujettie');
  assert.equal(t.tva.separees, 0);
  assert.ok(!t.reelles.some((o) => o.debit === '445660' && o.journal === 'BQ'), 'aucune TVA déduite sans facture');
  assert.ok(t.tva.aProuver.some((x) => x.quoi === 'TVA' && /SFR/.test(x.libelle)), 'SFR à prouver');
  // assurance : exonérée (règle écrite), jamais à prouver
  assert.ok(!t.tva.aProuver.some((x) => /AXA|Mondiale|antinea/i.test(x.libelle)));
  // encaissements Up My Factory sans facture émise lue : à prouver
  assert.ok(t.tva.aProuver.some((x) => x.quoi === 'vente' && /Up My Factory/i.test(x.libelle)));
  assert.ok(t.points.some((p) => /À prouver/.test(p.titre)));
});

testD('avec la facture lue : HT + TVA séparés, 512 inchangé ; acomptes sur une facture d’avant au reste dû non lu = à prouver', async () => {
  const sans = await comptaTenue('fci', 2026, { releves: RELEVES });
  let vu = null;
  const pieces = async ({ operations }) => {
    vu = operations.length;
    return {
      achats: { '512001|2026-03-24|40.90': { ht: 3408, tva: 682, ttc: 4090, nom: '2026-03 - SFR facture' } },
      ventes: [],
      anterieures: [{ numero: '267', date: '2025-05-10', ht: 324500, tva: 64900, ttc: 389400, nom: '2025-05-10 - Fact 267 - FCI', texte: 'fact 267 up my factory' }],
      illisibles: [], erreurs: [], ventesCompletes: true
    };
  };
  const t = await comptaTenue('fci', 2026, { releves: RELEVES, pieces });
  assert.ok(vu > 0, 'les pièces reçoivent les écritures du relevé');
  assert.equal(t.tva.separees, 1);
  assert.equal(solde(t, '445660') - solde(sans, '445660'), 682);
  assert.equal(solde(t, '626000'), solde(sans, '626000') - 682);
  for (const b of ['512001', '512200', '512300']) assert.equal(solde(t, b), solde(sans, b), `banque ${b} inchangée`);
  // reste dû de la facture 267 au 1er janvier non lu : les 2 acomptes de 1 250 € ne sont pas lettrés au hasard
  assert.equal(t.tva.lettrage.length, 0);
  assert.equal(t.tva.aProuver.filter((x) => x.quoi === 'vente' && /Up My Factory/i.test(x.libelle)).length, 2);
  assert.equal(t.tva.creances.length, 0);
  assert.equal(t.tva.chiffreAffaires, 0); // facture de 2025 : CA déjà compté en 2025
  // résultat : seule la TVA séparée change le résultat (charge HT au lieu de TTC)
  const res = (x) => Object.entries(x.fec.comptes).filter(([c]) => /^[67]/.test(c)).reduce((s, [, v]) => s + v.credit - v.debit, 0);
  assert.equal(res(t) - res(sans), 682);
});

testD('vente de l’année : 411 / 706 / TVA en attente (exigible à l’encaissement) écrits, CA au centime', async () => {
  const pieces = async () => ({ achats: {}, ventes: [{ numero: '268', date: '2026-01-25', ht: 100000, tva: 20000, ttc: 120000, nom: '2026-01-25 - Facture 268 - FCI', texte: 'facture 268 up my factory' }], anterieures: [], illisibles: [], erreurs: [], ventesCompletes: true });
  const sans = await comptaTenue('fci', 2026, { releves: RELEVES });
  const t = await comptaTenue('fci', 2026, { releves: RELEVES, pieces });
  assert.equal(t.tva.chiffreAffaires, 1000);
  assert.equal(solde(t, '706000') - solde(sans, '706000'), -100000);
  assert.equal(solde(t, '445800') - solde(sans, '445800'), -20000);
  // 2 encaissements de 1 250 € = 2 500 > 1 200 € dus : le premier ne tient pas, rien n'est lettré au hasard
  assert.ok(t.tva.aProuver.some((x) => x.quoi === 'vente'));
});

testD('dossier des factures émises pas lu en entier : aucune vente écrite, « incomplètes » dit', async () => {
  const pieces = async () => ({ achats: {}, ventes: [{ numero: '268', date: '2026-01-25', ht: 100000, tva: 20000, ttc: 120000, nom: 'f', texte: 'f' }], anterieures: [], illisibles: [{ nom: 'x.pdf', raison: 'illisible' }], erreurs: [], ventesCompletes: false });
  const t = await comptaTenue('fci', 2026, { releves: RELEVES, pieces });
  assert.equal(t.tva.chiffreAffaires, 0);
  assert.ok(t.points.some((p) => /incomplètes/.test(p.titre)));
});
