// Lot 2 de l'audit « outil pro » (17/12/2026, écart A13, D421) : le FEC n'était contrôlé que dans sa forme. Règle d'expert-comptable
// (rapprochement bancaire) : pour chaque compte 512 dont les relevés sont lus, solde du compte au FEC = solde du dernier relevé lu, au
// centime ; et le résultat affiché = produits − charges du même FEC (une seule source). Test écrit AVANT le code (D65), sur les VRAIS
// relevés FCI 2026 (tests/donnees/releves-fci-2026, déjà utilisés par F1). Un écart = erreur de tenue = « panne » (D420), jamais un
// chiffre affiché comme sûr.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { comptaTenue, rapprochement512 } from '../api/_ecritures.js';
import { resultatSociete } from '../api/_compta_tresorerie_societe.js';
import { chiffresSociete } from '../api/_config.js';
import { etatPhoto } from '../api/_chiffres_prets.js';
import { donnee, nomsDonnees, testDonnees } from './donnees-lues.js';
const testD = testDonnees('releves-fci-2026/');

const DOS = 'releves-fci-2026/';
const lit = (/** @type {RegExp} */ re) => nomsDonnees(DOS).filter((n) => re.test(n)).sort().map((n) => ({ nom: n, texte: donnee(DOS + n, 'utf8') }));
const RELEVES = () => ({ '512001': lit(/^2026-/), '512200': lit(/^excedent-/), '512300': lit(/^titres-/) });
const net = (/** @type {any} */ t, /** @type {string} */ c) => { const x = t.fec.comptes[c]; return x ? x.debit - x.credit : 0; };

testD('D421 : FEC FCI 2026 réel : chaque compte 512 lu = solde du dernier relevé, au centime ; aucune erreur de rapprochement', async () => {
  const t = await comptaTenue('fci', 2026, { releves: RELEVES() });
  assert.equal(t.releves.comptes.length, 3);
  for (const c of t.releves.comptes) assert.equal(net(t, c.compte), Math.round(c.solde * 100), `compte ${c.compte}`);
  assert.equal(t.fec.equilibre.ok, true, 'total débit = total crédit');
  assert.ok(!t.erreurs.some((e) => /Rapprochement/.test(String(e))), 'aucune erreur de rapprochement sur les vrais relevés');
});

testD('D421 : résultat 2026 affiché = produits − charges du FEC (hors estimations), une seule source', async () => {
  const t = await comptaTenue('fci', 2026, { releves: RELEVES() });
  const r = resultatSociete({ an: 2026, cfg: chiffresSociete('fci'), tenue: t });
  const lignes = t.texte.trim().split('\n').slice(1).map((l) => l.split('\t'));
  const c = (/** @type {string} */ v) => Math.round(Number(String(v || '0').replace(',', '.')) * 100);
  const res = lignes.filter((x) => x[0] !== 'EST' && /^[67]/.test(x[4])).reduce((a, x) => a + c(x[12]) - c(x[11]), 0);
  assert.equal(r.resultat, res);
});

testD('D421 : opération retirée d’un relevé (soldes imprimés inchangés) = relevé écarté avec erreur de lecture → panne, jamais muet', async () => {
  const rel = RELEVES();
  // on retire une ligne d'opération du relevé d'octobre sans toucher aux soldes imprimés : le FEC n'arrive plus au solde du relevé
  const oct = rel['512001'].at(-1);
  const lignes = oct.texte.split('\n');
  const i = lignes.findIndex((l, k) => k > 5 && /\d{2}[./]\d{2}/.test(l) && /\d+,\d{2}/.test(l) && !/solde/i.test(l));
  assert.ok(i > 0, 'une ligne d’opération trouvée');
  oct.texte = [...lignes.slice(0, i), ...lignes.slice(i + 1)].join('\n');
  const t = await comptaTenue('fci', 2026, { releves: rel });
  const tous = [...t.erreurs.map(String)];
  assert.ok(tous.length > 0, 'l’oubli est vu (enchaînement des soldes ou rapprochement), jamais muet');
  const st = etatPhoto('fci', { type: 'societeIS', an: 2026, close: false, erreursTenue: t.erreurs, tresorerie: { total: { complet: true }, alertes: [], controle: { egal: true } }, resultat: { resultat: 1, aVerifier: [] } });
  assert.equal(st.etat, 'panne');
});

test('D421 : rapprochement512 : égal = rien ; écart d’un centime = erreur dite avec le compte et la date', () => {
  const fec = { '512001': { debit: 100000, credit: 40000 } };
  assert.deepEqual(rapprochement512(fec, [{ compte: '512001', solde: 600, jusquau: '2026-10-31' }]), []);
  const e = rapprochement512(fec, [{ compte: '512001', solde: 600.01, jusquau: '2026-10-31' }]);
  assert.equal(e.length, 1); assert.match(e[0], /Rapprochement 512001 .*2026-10-31/);
  assert.equal(rapprochement512({}, [{ compte: '512200', solde: 1 }]).length, 1, 'compte lu absent du FEC = erreur');
});
