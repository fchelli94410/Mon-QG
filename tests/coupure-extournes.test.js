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
import { liasseSociete } from '../api/_liasse_is.js';
import { geranceDepuisTenue } from '../api/_signature.js';
import { parseFEC } from '../api/_fec.js';
import { donnee, nomsDonnees, testDonnees } from './donnees-lues.js';
import { testVraisSocietes } from './aide-reglages-prives.js';
const testD = testDonnees('releves-fci-2026/');

const CFG = /** @type {any} */ (chiffresSociete('fci'));
const A25 = CFG.liasse.annees['2025'];
const PREFIXES = [...PLAN_SOCIETE.coupure, ...(CFG.coupureAutres.comptes || [])];
const cts = (e) => Math.round(e * 100);

testVraisSocietes('F4 : extournes FCI au 01/01/2026 = écritures de fin 2025 du grand livre, contrepassées, au centime', () => {
  const x = extournesCoupure({ an: 2026, balancePrec: A25.balance, comptes: PREFIXES, coupure: A25.coupure });
  assert.deepEqual(x.erreurs, []);
  assert.ok(x.operations.every((o) => o.date === '2026-01-01' && o.journal === 'EXT'), 'journal d’extourne daté du 1er janvier');
  // chaque opération = une ligne d'origine contrepassée (débit ↔ crédit), pièce du cabinet gardée
  const ops = x.operations.map((o) => [o.piece, o.debit, o.credit, cts(o.montant)]);
  assert.deepEqual(ops, [
    ['EXT-2512-FAR-000002', '408100', '622601', 105700],
    ['EXT-2512-FAR-000002', '408100', '445860', 21140],
    ['EXT-2512-FAR-000002', '408100', '622700', 5500],
    ['EXT-2512-FAR-000002', '408100', '445860', 1100],
    ['EXT-2512-AAE-000001', '419800', '706003', 144000],
    ['EXT-2512-AAE-000001', '419800', '445870', 28800],
    ['EXT-2512-DK-000004', '637180', '486000', 246600],
    ['EXT-2512-DK-000004', '646100', '486000', 533500],
    ['EXT-2512-RICC-000001', '763800', '455870', 122789],
    ['EXT-2512-RICC-000001', '763800', '455870', 404102],
    ['EXT-2512-DK-000003', '445863', '445712', 256804],
    ['EXT-2512-OD-000006', '445660', '445863', 4491],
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

testD('F4 : le FEC tenu contient les extournes (journal EXT au 01/01), équilibré ; comptes de coupure soldés après à-nouveaux', () => {
  const x = extournesCoupure({ an: 2026, balancePrec: A25.balance, comptes: PREFIXES, coupure: A25.coupure });
  const t = tenirAnnee({ an: 2026, balancePrecedente: A25.balance, decision: CFG.approbation.decisionsLues['2025'], operations: x.operations });
  assert.deepEqual(t.erreurs, []);
  const lignes = t.texte.split(/\r?\n/).filter((l) => /^EXT\t/.test(l));
  assert.equal(lignes.length, 24, '12 extournes, 2 lignes chacune');
  assert.ok(lignes.every((l) => l.split('\t')[3] === '20260101'));
  // FAIBLE 6 : PieceRef d'une extourne = EXT-<pièce d'origine> (la pièce 2025 n'est pas datée du 01/01/2026)
  assert.ok(lignes.some((l) => l.split('\t')[8] === 'EXT-2512-FAR-000002'));
  const f = parseFEC(t.texte);
  for (const n of ['408100', '419800', '486000', '455870', '445863', '445870']) { const c = f.comptes[n]; assert.equal(c.debit - c.credit, 0, `${n} soldé dans le FEC 2026`); }
  const tot = Object.values(f.comptes).reduce((a, c) => [a[0] + c.debit, a[1] + c.credit], [0, 0]);
  assert.equal(tot[0], tot[1], 'FEC équilibré');
});

const DOS = 'releves-fci-2026/';
const lit = (re) => nomsDonnees(DOS).filter((n) => re.test(n)).sort().map((n) => ({ nom: n, texte: donnee(DOS + n, 'utf8') }));
const RELEVES = { '512001': lit(/^2026-/), '512200': lit(/^excedent-/), '512300': lit(/^titres-/) };

testD('F4 + GRAVE 1 : résultat FCI 2026 = relevés + extournes, plus-value supposée exclue ; « provisoire » une fois tout repris', async () => {
  const t = await comptaTenue('fci', 2026, { releves: RELEVES });
  assert.ok(t.coupure, 'comptaTenue rend la reprise de la coupure');
  assert.equal(t.coupure.operations.length, 12);
  // GRAVE 1 (relecture F1+F4) : reelles = relevés seulement, sans EXT ni EST ; MOYEN 4 : la plus-value supposée n'est pas passée
  assert.equal(t.reelles.filter((o) => o.journal === 'EXT' || o.journal === 'EST').length, 0, 'ni extourne ni estimation dans les opérations réelles');
  assert.equal(t.reelles.filter((o) => o.suppose).length, 0);
  const pv = t.supposees;
  assert.equal(pv.length, 1); assert.equal(pv[0].credit, '767000'); assert.equal(cts(pv[0].montant), 57096);
  const r = resultatSociete({ an: 2026, cfg: CFG, tenue: t });
  // avant F4 : −19 060,66 € (dont +570,96 € de plus-value supposée, sans reprise de la coupure) ;
  // après : −19 060,66 − 570,96 − 10 517,91 = −30 149,53 €
  assert.equal(r.resultat, -3014953);
  assert.equal(r.resultat, r.produits - r.charges);
  assert.equal(r.statut, 'à vérifier', 'MOYEN 3 : plus-value supposée non passée = à vérifier'); assert.equal(r.provisoire, true);
  // relecture 881368eb M1/F1 : contrôle absent, compte 503200 pas lu, 580000 lu d'un seul côté = autant de raisons
  assert.deepEqual(r.raisons, ['Plus-value sur les titres : pas encore comptée', 'Contrôle des relevés impossible : solde de départ absent', 'Relevés bancaires pas tous lus', 'Virements entre comptes vus d’un seul côté']);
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

testD('F4 : Chelsy Invest (même moteur) : 408100 de fin 2025 sans écriture lue = « à vérifier », rien extourné', () => {
  const C = /** @type {any} */ (chiffresSociete('chelsy'));
  // D118 (C1, 14/12) : l'écriture de Chelsy est désormais lue (tests/chelsy-c1.test.js) ; la règle reste testée sans elle
  const a = { ...C.liasse.annees['2025'], coupure: undefined };
  const x = extournesCoupure({ an: 2026, balancePrec: a.balance, comptes: [...PLAN_SOCIETE.coupure, ...(((C.coupureAutres || {}).comptes) || [])], coupure: a.coupure || null });
  assert.deepEqual(x.operations, []);
  assert.deepEqual(x.nonRepris.map((r) => [r.compte, r.reste]), [['408100', -158520]]);
});

// ——— Relecture indépendante du lot F1+F4 (14/12/2026), tests écrits AVANT le code (D65) ———
let tenue26 = null;
const T26 = async () => (tenue26 ||= await comptaTenue('fci', 2026, { releves: RELEVES }));

testD('Relecture GRAVE 1 : cotisations de gérant FCI 2026 de la déclaration perso = relevés seulement (11 223 €), sans les extournes 646100 / 637180', async () => {
  const t = await T26();
  const C = { remuneration: ['644'], cotisations: ['646', '63718'] };
  // relevés de test : compte « autres » de la config pas lu → erreur dite, jamais un chiffre tiré de comptes incomplets
  assert.match(geranceDepuisTenue(t, C).erreur, /pas tous lus/);
  const g = geranceDepuisTenue({ ...t, points: t.points.filter((x) => x.titre !== 'Comptes pas encore lus') }, C);
  // 11 222,67 € lus sur les relevés ; avec les extournes de fin 2025 (646100 5 335 € + 637180 2 466 €) on aurait 19 024 € (faux)
  assert.equal(g.cotisations, 11223); assert.equal(g.remuneration, 0); assert.equal(g.erreur, undefined);
  assert.equal(g.jusquau, '31/01/2026', 'date = relevés lus jusqu’au plus tôt des comptes');
});

testD('Relecture MOYEN 3 : statut « à vérifier » et une raison courte par cause ; estimations seules = « provisoire »', async () => {
  const t = await T26();
  const propre = { ...t, supposees: [], points: [] };
  const C = { egal: true };
  const ok = resultatSociete({ an: 2026, cfg: CFG, tenue: propre, estimations: [{ compte: '681120', lib: 'Dotations', montant: 11500 }], controle: { egal: true } });
  assert.equal(ok.statut, 'provisoire', 'estimations EST seules non comptées : provisoire'); assert.deepEqual(ok.raisons, []);
  const cl = resultatSociete({ an: 2026, cfg: CFG, tenue: { ...propre, releves: { ...t.releves, aClasser: [{}, {}] } }, controle: C });
  assert.equal(cl.statut, 'à vérifier'); assert.deepEqual(cl.raisons, ['2 opérations à ranger']);
  const er = resultatSociete({ an: 2026, cfg: CFG, tenue: { ...propre, erreurs: ['x'] }, controle: C });
  assert.equal(er.statut, 'à vérifier'); assert.deepEqual(er.raisons, ['Erreur dans la tenue des comptes']);
  const ec = resultatSociete({ an: 2026, cfg: CFG, tenue: propre, controle: { egal: false } });
  assert.equal(ec.statut, 'à vérifier'); assert.deepEqual(ec.raisons, ['Écart entre les relevés et leurs soldes']);
  const nr = resultatSociete({ an: 2026, cfg: CFG, tenue: { ...propre, coupure: undefined }, controle: C });
  assert.deepEqual(nr.raisons, ['Écritures de fin 2025 pas toutes reprises']);
  // relecture 881368eb M1/F1
  const sc = resultatSociete({ an: 2026, cfg: CFG, tenue: propre });
  assert.deepEqual(sc.raisons, ['Contrôle des relevés impossible : solde de départ absent']);
  const pl = resultatSociete({ an: 2026, cfg: CFG, tenue: { ...propre, points: [{ titre: 'Comptes pas encore lus' }] }, controle: C });
  assert.deepEqual(pl.raisons, ['Relevés bancaires pas tous lus']);
  const vi = resultatSociete({ an: 2026, cfg: CFG, tenue: { ...propre, points: [{ titre: 'Virements internes non soldés (580000)' }] }, controle: C });
  assert.deepEqual(vi.raisons, ['Virements entre comptes vus d’un seul côté']);
});

testD('Relecture MOYEN 4 : plus-value supposée hors du FEC ; liasse provisoire = résultat de l’écran + estimations de l’appli (seul écart, dit à l’écran de la liasse)', async () => {
  const t = await T26();
  assert.equal(t.fec.comptes['767000'], undefined, 'aucune écriture supposée dans le FEC');
  assert.ok(!/Plus-value de cession/.test(t.texte));
  assert.ok(t.points.some((p) => /Plus-value sur titres 503128/.test(p.titre) && /non passée/.test(p.titre)));
  const r = resultatSociete({ an: 2026, cfg: CFG, tenue: t });
  const l = /** @type {any} */ (liasseSociete(CFG, 2026, null, t));
  const est = (parseFEC(t.texte, { details: true }).detail || []).filter((x) => x.journal === 'EST' && /^[67]/.test(x.compte)).reduce((a, x) => a + x.credit - x.debit, 0);
  assert.equal(est, 515400, 'estimations de l’appli (journal EST) : +5 154 € au résultat de la liasse');
  // −30 149,53 € (écran) + 5 154 € (EST) = −24 995,53 € → case 310 de la 2033-B arrondie à l'euro
  assert.equal(l.b.cases['310'], Math.round((r.resultat + est) / 100));
  assert.equal(l.b.cases['310'], -24996);
  assert.ok(l.points.some((p) => /écran Résultats/.test(p.detail) && /estimations/.test(p.detail)), 'écart entre liasse et écran dit à l’écran de la liasse');
  // relecture 881368eb M2 : 503128 reste créditeur de 570,96 € (plus-value non passée) : porté en autres dettes (case 175), et dit
  assert.ok(t.fec.comptes['503128'] && t.fec.comptes['503128'].credit - t.fec.comptes['503128'].debit >= 57096);
  assert.ok(l.a.cases['175'] >= 571, 'le solde créditeur des titres part en autres dettes');
  assert.ok(t.points.some((p) => /Plus-value sur titres 503128/.test(p.titre) && /créditeur de 570\.96 € .*case 175/.test(p.detail)));
});

testD('Relecture MOYEN 5 : résultat tiré du FEC produit (hors EST) ; une opération refusée par « passer » n’est pas comptée et met « à vérifier »', async () => {
  const t = await T26();
  const refusee = { date: '2025-06-30', libelle: 'Honoraires hors exercice', montant: 1000, debit: '622600', credit: '512001', journal: 'BQ', piece: 'x' };
  const ops = [...t.reelles, refusee];
  const t2 = tenirAnnee({ an: 2026, balancePrecedente: A25.balance, decision: CFG.approbation.decisionsLues['2025'], operations: [...t.coupure.operations, ...ops] });
  assert.ok(t2.erreurs.some((e) => /hors exercice 2026/.test(e)));
  const r = resultatSociete({ an: 2026, cfg: CFG, tenue: { ...t, reelles: ops, texte: t2.texte, fec: t2.fec, erreurs: t2.erreurs } });
  const r0 = resultatSociete({ an: 2026, cfg: CFG, tenue: t });
  assert.equal(r.resultat, r0.resultat, 'l’opération refusée (absente du FEC) n’est pas comptée');
  assert.equal(r.statut, 'à vérifier'); assert.ok(r.raisons.includes('Erreur dans la tenue des comptes'));
});

test('Relecture FAIBLE 7 : 4098 (fournisseurs, avoirs à recevoir) dans les comptes de coupure', () => {
  assert.ok(PLAN_SOCIETE.coupure.includes('4098'));
});

testD('Relecture FAIBLE 9 : année 2025 (close) sans double reprise ; année suivante sans balance N-1 : rien repris, rien inventé', async () => {
  // 2025 : le cabinet a déjà extourné au 01/01/2025 ; l'appli ne tient pas 2025 et n'extourne jamais une 2e fois
  assert.equal(await comptaTenue('fci', 2025, { releves: RELEVES }), null);
  const x25 = extournesCoupure({ an: 2025, balancePrec: (CFG.liasse.annees['2024'] || {}).balance || [], comptes: PREFIXES, coupure: A25.coupure });
  assert.deepEqual(x25.operations, [], 'écritures de fin 2025 jamais reprises en 2025');
  const r25 = resultatSociete({ an: 2025, cfg: CFG });
  assert.equal(r25.resultat, -4142175); assert.equal(r25.extournes, undefined);
  // 2027 : pas de balance 2026 lue : rien repris, rien « à vérifier » inventé, aucun chiffre
  assert.equal(await comptaTenue('fci', 2027, { releves: RELEVES }), null);
  const x27 = extournesCoupure({ an: 2027, balancePrec: undefined, comptes: PREFIXES, coupure: undefined });
  assert.deepEqual([x27.operations, x27.repris, x27.nonRepris, x27.anciens, x27.erreurs, x27.effetResultat], [[], [], [], [], [], 0]);
  const r27 = resultatSociete({ an: 2027, cfg: CFG, tenue: null });
  assert.equal(r27.resultat, null); assert.equal(r27.statut, 'à vérifier');
});
