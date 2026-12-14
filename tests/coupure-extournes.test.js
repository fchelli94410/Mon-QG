// Lot F4 FCI (D111, 14/12/2026) : reprise (extourne) au 1er janvier des écritures de fin d'exercice N-1, écrite AVANT le code (D65).
// Règle d'expert-comptable : au 01/01/N, chaque écriture de coupure du 31/12/N-1 (factures non parvenues 408, avoirs à établir 4198,
// charges constatées d'avance 486, produits à recevoir 4587x, TVA à régulariser 4458x…) est contrepassée vers son compte d'origine,
// LU dans les écritures N-1 (config › liasse › annees › N-1 › coupure, lignes recopiées du grand livre du cabinet avec leur page).
// Un solde de coupure dont l'origine n'est pas lue n'est jamais extourné : « à vérifier ». Montants en centimes.
// Valeurs attendues recopiées à la main du grand livre 2025 FCI (Fideliance, pages 6 à 22), pas recalculées par le module testé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { comptaTenue, extournesCoupure, tenirAnnee } from '../api/_ecritures.js';
import { resultatSociete, PLAN_SOCIETE } from '../api/_compta_tresorerie_societe.js';
import { chiffresSociete } from '../api/_config.js';
import { parseFEC } from '../api/_fec.js';

const CFG = /** @type {any} */ (chiffresSociete('fci'));
const A25 = CFG.liasse.annees['2025'];
const PREFIXES = [...PLAN_SOCIETE.coupure, ...(CFG.coupureAutres.comptes || [])];
const cts = (e) => Math.round(e * 100);

test('F4 : extournes FCI au 01/01/2026 = écritures de fin 2025 du grand livre, contrepassées, au centime', () => {
  const x = extournesCoupure({ an: 2026, balancePrec: A25.balance, comptes: PREFIXES, coupure: A25.coupure });
  assert.deepEqual(x.erreurs, []);
  assert.ok(x.operations.every((o) => o.date === '2026-01-01' && o.journal === 'EXT'), 'journal d’extourne daté du 1er janvier');
  // chaque opération = une ligne d'origine contrepassée (débit ↔ crédit), pièce du cabinet gardée
  const ops = x.operations.map((o) => [o.piece, o.debit, o.credit, cts(o.montant)]);
  assert.deepEqual(ops, [
    ['2512-FAR-000002', '408100', '622601', 105700],
    ['2512-FAR-000002', '408100', '445860', 21140],
    ['2512-FAR-000002', '408100', '622700', 5500],
    ['2512-FAR-000002', '408100', '445860', 1100],
    ['2512-AAE-000001', '419800', '706003', 144000],
    ['2512-AAE-000001', '419800', '445870', 28800],
    ['2512-DK-000004', '637180', '486000', 246600],
    ['2512-DK-000004', '646100', '486000', 533500],
    ['2512-RICC-000001', '763800', '455870', 122789],
    ['2512-RICC-000001', '763800', '455870', 404102],
    ['2512-DK-000003', '445863', '445712', 256804],
    ['2512-OD-000006', '445660', '445863', 4491],
  ]);
  assert.equal(x.operations.reduce((a, o) => a + cts(o.montant), 0), 1874526, 'total des extournes : 18 745,26 €');
  // effet sur le résultat 2026 : +1 112 (honoraires) +1 440 (avoir DATALAB) −7 801 (charges d'avance) −5 268,91 (intérêts) = −10 517,91 €
  assert.equal(x.effetResultat, -1051791);
  // chaque compte de coupure de la balance 2025 retombe à 0 (solde ancien de 0,40 € dit à part, jamais extourné)
  const reste = new Map(A25.balance.map((b) => [b.num, cts(b.solde)]));
  for (const o of x.operations) { const c = cts(o.montant); reste.set(o.debit, (reste.get(o.debit) || 0) + c); reste.set(o.credit, (reste.get(o.credit) || 0) - c); }
  for (const n of ['408100', '419800', '486000', '455870', '445863', '445870']) assert.equal(reste.get(n), 0, `${n} soldé`);
  assert.equal(reste.get('445860'), 40);
  assert.deepEqual(x.repris.map((r) => r.compte).sort(), ['408100', '419800', '445860', '445863', '445870', '455870', '486000']);
  assert.deepEqual(x.nonRepris, []);
  assert.deepEqual(x.anciens.map((a) => [a.compte, a.montant]), [['445860', 40]]);
  assert.match(x.source, /Grand livre comptable - FCI/);
});

test('F4 : origine non lue = solde « à vérifier », jamais extourné ni deviné ; écriture lue déséquilibrée = erreur', () => {
  const bal = [{ num: '408100', lib: 'FNP', solde: -100 }, { num: '486000', lib: 'CCA', solde: 50 }, { num: '512001', solde: 50 }];
  const sans = extournesCoupure({ an: 2026, balancePrec: bal, comptes: PREFIXES, coupure: null });
  assert.deepEqual(sans.operations, []);
  assert.deepEqual(sans.nonRepris.map((r) => [r.compte, r.reste]), [['408100', -10000], ['486000', 5000]]);
  assert.ok(sans.nonRepris.every((r) => /pas lue|à vérifier/.test(r.raison)));
  // une écriture lue qui n'explique qu'une partie du solde : extournée, le reste « à vérifier »
  const part = extournesCoupure({ an: 2026, balancePrec: bal, comptes: PREFIXES, coupure: { source: 's', ecritures: [{ piece: 'P1', date: '2025-12-31', libelle: 'FNP', lignes: [{ compte: '622600', debit: 60 }, { compte: '408100', credit: 60 }] }] } });
  assert.deepEqual(part.operations.map((o) => [o.debit, o.credit, cts(o.montant)]), [['408100', '622600', 6000]]);
  assert.deepEqual(part.nonRepris.map((r) => [r.compte, r.reste]), [['408100', -4000], ['486000', 5000]]);
  const faux = extournesCoupure({ an: 2026, balancePrec: bal, comptes: PREFIXES, coupure: { source: 's', ecritures: [{ piece: 'P2', date: '2025-12-31', libelle: 'x', lignes: [{ compte: '622600', debit: 60 }, { compte: '408100', credit: 59 }] }] } });
  assert.equal(faux.operations.length, 0); assert.match(faux.erreurs.join(), /P2.*déséquilibrée/);
  const date = extournesCoupure({ an: 2026, balancePrec: bal, comptes: PREFIXES, coupure: { source: 's', ecritures: [{ piece: 'P3', date: '2024-12-31', libelle: 'x', lignes: [{ compte: '622600', debit: 60 }, { compte: '408100', credit: 60 }] }] } });
  assert.equal(date.operations.length, 0); assert.match(date.erreurs.join(), /P3.*2025/);
});

test('F4 : le FEC tenu contient les extournes (journal EXT au 01/01), équilibré ; comptes de coupure soldés après à-nouveaux', () => {
  const x = extournesCoupure({ an: 2026, balancePrec: A25.balance, comptes: PREFIXES, coupure: A25.coupure });
  const t = tenirAnnee({ an: 2026, balancePrecedente: A25.balance, decision: CFG.approbation.decisionsLues['2025'], operations: x.operations });
  assert.deepEqual(t.erreurs, []);
  const lignes = t.texte.split(/\r?\n/).filter((l) => /^EXT\t/.test(l));
  assert.equal(lignes.length, 24, '12 extournes, 2 lignes chacune');
  assert.ok(lignes.every((l) => l.split('\t')[3] === '20260101'));
  assert.ok(lignes.some((l) => l.includes('2512-FAR-000002')));
  const f = parseFEC(t.texte);
  for (const n of ['408100', '419800', '486000', '455870', '445863', '445870']) { const c = f.comptes[n]; assert.equal(c.debit - c.credit, 0, `${n} soldé dans le FEC 2026`); }
  const tot = Object.values(f.comptes).reduce((a, c) => [a[0] + c.debit, a[1] + c.credit], [0, 0]);
  assert.equal(tot[0], tot[1], 'FEC équilibré');
});

const DOS = new URL('./donnees/releves-fci-2026/', import.meta.url);
const lit = (re) => readdirSync(DOS).filter((n) => re.test(n)).sort().map((n) => ({ nom: n, texte: readFileSync(new URL(n, DOS), 'utf8') }));
const RELEVES = { '512001': lit(/^2026-/), '512200': lit(/^excedent-/), '512300': lit(/^titres-/) };

test('F4 + GRAVE 1 : résultat FCI 2026 = relevés + extournes, plus-value supposée exclue ; « provisoire » une fois tout repris', async () => {
  const t = await comptaTenue('fci', 2026, { releves: RELEVES });
  assert.ok(t.coupure, 'comptaTenue rend la reprise de la coupure');
  assert.equal(t.coupure.operations.length, 12);
  assert.ok(t.reelles.filter((o) => o.journal === 'EXT').length === 12, 'extournes dans les écritures réelles (lues, pas estimées)');
  const pv = t.reelles.filter((o) => o.suppose);
  assert.equal(pv.length, 1); assert.equal(pv[0].credit, '767000'); assert.equal(cts(pv[0].montant), 57096);
  const r = resultatSociete({ an: 2026, cfg: CFG, tenue: t });
  // avant F4 : −19 060,66 € (dont +570,96 € de plus-value supposée, sans reprise de la coupure) ;
  // après : −19 060,66 − 570,96 − 10 517,91 = −30 149,53 €
  assert.equal(r.resultat, -3014953);
  assert.equal(r.resultat, r.produits - r.charges);
  assert.equal(r.statut, 'provisoire'); assert.equal(r.provisoire, true);
  assert.ok(!r.aVerifier.some((x) => /pas encore reprises|pas toutes reprises/.test(x.texte)), 'coupure entièrement reprise');
  assert.ok(r.aVerifier.some((x) => /Plus-value sur titres non comptée/.test(x.texte) && /suppose tous les titres vendus, à vérifier/.test(x.texte) && /570,96/.test(x.detail)));
  assert.equal(cts(r.extournes.effet / 100), -1051791);
  assert.equal(r.extournes.lignes.length, 12);
  assert.ok(r.points.some((x) => /0,40/.test(x.detail) && /445860/.test(x.detail)), 'solde ancien de 0,40 € dit, pas extourné');
  // un solde de coupure non repris (origine non lue) : statut « à vérifier », dit à l'écran
  const sansCoupure = { ...CFG, liasse: { ...CFG.liasse, annees: { ...CFG.liasse.annees, 2025: { ...A25, coupure: undefined } } } };
  const t2 = { ...t, coupure: extournesCoupure({ an: 2026, balancePrec: A25.balance, comptes: PREFIXES, coupure: null }) };
  const r2 = resultatSociete({ an: 2026, cfg: sansCoupure, tenue: t2 });
  assert.equal(r2.statut, 'à vérifier');
  assert.ok(r2.aVerifier.some((x) => /pas toutes reprises/.test(x.texte) && /486000/.test(x.detail)));
});

test('F4 : Chelsy Invest (même moteur) : 408100 de fin 2025 sans écriture lue = « à vérifier », rien extourné', () => {
  const C = /** @type {any} */ (chiffresSociete('chelsy'));
  const a = C.liasse.annees['2025'];
  const x = extournesCoupure({ an: 2026, balancePrec: a.balance, comptes: [...PLAN_SOCIETE.coupure, ...(((C.coupureAutres || {}).comptes) || [])], coupure: a.coupure || null });
  assert.deepEqual(x.operations, []);
  assert.deepEqual(x.nonRepris.map((r) => [r.compte, r.reste]), [['408100', -158520]]);
});
