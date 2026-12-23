// Faille A13 : la copie de test du registre 2026 doit être celle du vrai registre. Son empreinte est écrite dans la configuration ;
// l'outil compare le vrai registre à chaque lecture et signale « copie de test périmée » au moindre écart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { empreinteRegistre, ecartsCopieTest } from '../api/_copie_test.js';
import { LMNP } from '../api/_config.js';
import { testVraisLmnp } from './aide-reglages-prives.js';
import { registreEssai, essaiVraiRegistre } from './aide-registre.js';

const REG = registreEssai();
const ONGLETS = ['Charges', 'Recettes', 'Amortissements', 'Reports', 'Immobilisations', 'Bilan N-1'];
const onglets = (r) => Object.fromEntries(ONGLETS.map((o) => [o, r[o]]));

essaiVraiRegistre(testVraisLmnp)('l’empreinte écrite dans config/lmnp.json est celle de la copie (copie changée = empreinte et date à refaire)', () => {
  assert.deepEqual(empreinteRegistre(onglets(REG)), LMNP.copieTest.empreinte);
  assert.match(LMNP.copieTest.extraiteLe, /^\d{4}-\d{2}-\d{2}$/);
});

essaiVraiRegistre(testVraisLmnp)('copie à jour : aucun écart', () => {
  assert.deepEqual(ecartsCopieTest(empreinteRegistre(onglets(REG)), LMNP.copieTest), []);
});

essaiVraiRegistre(testVraisLmnp)('vrai registre avec une ligne de plus ou un montant changé : copie signalée périmée', () => {
  const r = structuredClone(REG);
  r.Charges.push(['2026-12-01', 'Arles', 'Énergie', 'EDF', 'x', 10, 10, 'Charge', '', '']);
  r.Reports[3][1] = 13292;
  const e = ecartsCopieTest(empreinteRegistre(onglets(r)), LMNP.copieTest);
  assert.deepEqual(e.map((x) => x.onglet), ['Charges', 'Reports']);
  assert.match(e[1].detail, /copie du 2026-12-05/);
});

test('montants écrits en texte à la française comptés pareil ; lignes vides ignorées', () => {
  const a = empreinteRegistre({ X: [['Montant'], [296.11], ['', '']] });
  const b = empreinteRegistre({ X: [['Montant'], ['296,11']] });
  assert.deepEqual(a, b);
});

test('la copie ne garde aucun report « PROVISOIRE » (liasse 2025 corrigée reçue)', () => {
  for (const l of REG.Reports.slice(1)) assert.doesNotMatch(String(l[2]), /PROVISOIRE/);
});

essaiVraiRegistre(testVraisLmnp)('outil : vrai registre différent de la copie → autocontrole.entretien « copie_test_perimee », chiffres et fiabilité inchangés', async () => {
  const L = await import('../api/_lmnp.js');
  const REG2 = structuredClone(REG);
  REG2.Reports[3][1] = 13292;
  const avant = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = decodeURIComponent(String(url));
    const m = /worksheets\('([^']+)'\)\/usedRange/.exec(u);
    const rep = (status, body) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0), headers: { get: () => null } });
    return m && REG2[m[1]] ? rep(200, { values: REG2[m[1]] }) : rep(404, {});
  };
  const w = console.warn; console.warn = () => {};
  try {
    const d = await L.chiffresLMNP('t', { an: 2026, frais: true });
    assert.equal(d.autocontrole.entretien.length, 1);
    assert.equal(d.autocontrole.entretien[0].code, 'copie_test_perimee');
    assert.match(d.autocontrole.entretien[0].detail, /Reports/);
    assert.ok(!d.autocontrole.anomalies.some((a) => a.code === 'copie_test_perimee'));
  } finally { globalThis.fetch = avant; console.warn = w; }
});
