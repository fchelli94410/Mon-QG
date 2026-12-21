// D97 / L19 (point 6, Franck 13/12/2026) : plan d'amortissement par appartement, en PDF.
// Tests écrits avant l'écran (D65) : la config reprend le tableau du cabinet au centime, et la règle de calcul
// (linéaire, prorata 360 jours) redonne chaque dotation du cabinet ; le plan finit exactement à la valeur.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LMNP } from '../api/_config.js';
import { prorata, dotationTheorique, planLigne, planBien, lignesPlan, pdfPlan } from '../api/_compta_plan_amortissement.js';

const I = LMNP.immobilisations;
const c = (x) => Math.round(x * 100);

test('L19 : tableau du cabinet recopié, source et totaux au centime', () => {
  assert.ok(I && I.source && I.source.fichier && I.au, 'source et date du tableau');
  const s = (k) => I.lignes.reduce((t, l) => t + c(l[k]), 0);
  const terr = I.terrains.reduce((t, x) => t + c(x.valeur), 0);
  assert.equal(s('valeur') + terr, c(I.total.valeur), 'composants + terrains = total du tableau');
  assert.equal(s('dotation'), c(I.total.dotation));
  assert.equal(s('amortFin'), c(I.total.amortFin));
  for (const l of I.lignes) assert.equal(c(l.amortDebut) + c(l.dotation), c(l.amortFin), `ligne ${l.numero} : début + dotation = fin`);
  for (const [compte, st] of Object.entries(I.sousTotaux || {})) {
    const ls = I.lignes.filter((l) => l.compte === compte);
    for (const k of ['valeur', 'dotation', 'amortFin']) assert.equal(ls.reduce((t, l) => t + c(l[k]), 0), c(st[k]), `sous-total ${compte} ${k}`);
  }
  const biens = new Set(LMNP.biens.map((b) => b.id));
  for (const l of I.lignes) assert.ok(biens.has(l.bien), `bien connu ${l.bien}`);
  for (const t of I.terrains) assert.ok(biens.has(t.bien), `terrain ${t.bien}`);
});

test('L19 + lot 25 : la règle (annuité arrondie au centime, puis 360 jours, jour de début compris) redonne chaque dotation du cabinet AU CENTIME', () => {
  const an = Number(I.au.slice(0, 4));
  const ecarts = [];
  for (const l of I.lignes) {
    const lu = c(l.dotation), calc = Math.min(dotationTheorique(l, an), c(l.valeur) - c(l.amortDebut));
    if (lu !== calc) ecarts.push(`${l.numero} lu ${lu} calc ${calc}`);
  }
  assert.deepEqual(ecarts, []);
});

test('L19 : prorata', () => {
  assert.equal(prorata('2025-01-01', 2025), 1);
  assert.equal(prorata('2025-07-01', 2025), 0.5);
  assert.equal(prorata('2025-12-31', 2025), 1 / 360);
  assert.equal(prorata('2020-03-15', 2026), 1);
  assert.equal(prorata('2027-01-01', 2026), 0);
  assert.equal(prorata('n/a', 2026), null);
});

test('L19 : chaque ligne finit exactement à sa valeur, sans dépasser', () => {
  const an = Number(I.au.slice(0, 4));
  for (const l of I.lignes) {
    const p = planLigne(l, an);
    assert.ok(p.ok);
    const der = p.annees[p.annees.length - 1];
    assert.equal(der.cumul, c(l.valeur), `ligne ${l.numero}`);
    assert.ok(p.annees.every((a) => a.dotation >= 0 && a.vnc >= 0));
    assert.ok(p.finiAvant || p.fin >= an);
  }
});

test('L19 : ligne illisible écartée et nommée, jamais devinée', () => {
  const p = planLigne({ numero: 'X1', valeur: 100, duree: 0, debut: '2020-01-01', dotation: 0, amortFin: 0 }, 2025);
  assert.equal(p.ok, false);
  assert.match(p.raison, /X1/);
});

test('L19 : plan par bien = somme des composants, terrain à part, total des biens = tableau', () => {
  let tot = 0, dot = 0, terr = 0;
  for (const b of LMNP.biens) {
    const P = planBien(I, b.id, LMNP.biens);
    if (!P.composants.length) continue;
    assert.deepEqual(P.erreurs, []);
    tot += P.valeur; terr += P.terrain;
    const a0 = P.annees.find((a) => a.an === P.anTableau);
    dot += a0.dotation;
    assert.equal(a0.cumul, P.composants.reduce((s, x) => s + x.amortFin, 0));
    assert.equal(P.annees[P.annees.length - 1].vnc, 0);
    assert.equal(P.parNature.construction + P.parNature.agencements + P.parNature.mobilier, P.valeur);
    assert.equal(P.terrain, I.terrains.filter((t) => t.bien === b.id).reduce((s, t) => s + c(t.valeur), 0));
  }
  assert.equal(tot + terr, c(I.total.valeur));
  assert.equal(dot, c(I.total.dotation));
});

test('L19 : bien sans immobilisation = dit, pas de faux plan', () => {
  const P = planBien(I, 'inconnu', LMNP.biens);
  assert.equal(P.composants.length, 0);
  assert.equal(P.erreurs.length, 1);
});

test('L19 : PDF lisible avec source, règle, terrain non amorti et achats après le tableau', () => {
  const b = LMNP.biens.find((x) => I.lignes.some((l) => l.bien === x.id));
  const P = planBien(I, b.id, LMNP.biens);
  const t = lignesPlan(P, '2026-12-13').join('\n');
  for (const m of ['PLAN D’AMORTISSEMENT', 'Source', '360 jours', 'jamais amorti', 'Total amortissable', 'Plan par année', 'Détail par composant', 'pas encore dans ce plan']) assert.ok(t.includes(m), m);
  const pdf = pdfPlan(P, '2026-12-13');
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
});

test('L19 : aucune valeur de l’utilisateur dans le code du plan', () => {
  const src = fs.readFileSync(new URL('../api/_compta_plan_amortissement.js', import.meta.url), 'utf8');
  for (const b of LMNP.biens) assert.ok(!src.toLowerCase().includes(String(b.id).toLowerCase()), `bien ${b.id}`);
  assert.ok(!/20(1|2)\d/.test(src.replace(/\/\/.*$/gm, '')), 'aucune année en dur');
});

test('L19 : téléchargement du PDF (sans OneDrive), appartement inconnu refusé', async () => {
  const { opPiece } = await import('../api/_lmnp_pieces.js');
  const b = LMNP.biens.find((x) => I.lignes.some((l) => l.bien === x.id));
  const res = { h: {}, statusCode: 0, corps: null, setHeader(k, v) { this.h[k] = v; }, end(x) { this.corps = x; } };
  const envoye = [];
  const send = (r, code, o) => { envoye.push([code, o]); return o; };
  const deps = { at: null, auj: '2026-12-13', lmnp: { aujourdhuiParis: () => '2026-12-13' } };
  await opPiece('lmnp', new URLSearchParams(`doc=planamort&bien=${b.id}`), res, send, deps);
  assert.equal(res.statusCode, 200);
  assert.equal(res.h['Content-Type'], 'application/pdf');
  assert.match(decodeURIComponent(res.h['Content-Disposition']), /Plan d'amortissement .+\.pdf/);
  assert.equal(Buffer.from(res.corps).subarray(0, 5).toString(), '%PDF-');
  await opPiece('lmnp', new URLSearchParams('doc=planamort&bien=nimporte'), res, send, deps);
  assert.equal(envoye[0][0], 400);
});

test('L19 : Bilan comptable montre le tableau et le lien PDF par appartement ; absent = à vérifier', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  require('../public/compta-ui.js');
  require('../public/compta-comptable.js');
  const ui = globalThis.ComptaUI, parcours = globalThis.ComptaVues.comptable.parcours;
  const { resumePlans } = await import('../api/_compta_plan_amortissement.js');
  const PL = resumePlans(I, LMNP.biens);
  assert.ok(PL.lignes.length >= 1);
  for (const l of PL.lignes) { assert.ok(l.fin >= 2025); assert.equal(l.vnc, l.valeur - l.cumul); }
  const h = parcours({ an: 2025, etapes: [], documents: { docs: [] }, plans: PL }, ui);
  assert.match(h, /Plan d’amortissement par appartement/);
  assert.match(h, /doc=planamort&amp;bien=/);
  assert.match(h, /Terrain \(non amorti\)/);
  const vide = parcours({ an: 2025, etapes: [], documents: { docs: [] }, plans: null }, ui);
  assert.match(vide, /tableau des amortissements du cabinet absent/);
});

test('L19 (relecture) : composant fini avant le tableau = « fini avant », jamais une année inventée', () => {
  const an = Number(I.au.slice(0, 4));
  const finis = I.lignes.filter((l) => c(l.amortDebut) === c(l.valeur));
  assert.ok(finis.length > 0);
  for (const l of finis) { const p = planLigne(l, an); assert.equal(p.finiAvant, true); assert.equal(p.fin, null); }
  const P = planBien(I, finis[0].bien, LMNP.biens);
  assert.match(lignesPlan(P, '2026-12-13').join('\n'), new RegExp(`< ${an}`));
});

test('L19 (relecture) : composant qui commence après le tableau, amortissements incohérents écartés', () => {
  const p = planLigne({ numero: 'N1', valeur: 3600, duree: 10, debut: '2026-07-01', dotation: 0, amortFin: 0 }, 2025);
  assert.equal(p.annees[1].an, 2026); assert.equal(p.annees[1].dotation, 18000); // 360 € × 1/2
  assert.equal(p.annees[p.annees.length - 1].cumul, 360000); assert.equal(p.fin, 2036);
  const x = planLigne({ numero: 'N2', valeur: 100, duree: 5, debut: '2020-01-01', dotation: 20, amortFin: 150 }, 2025);
  assert.equal(x.ok, false); assert.match(x.raison, /N2/);
});

test('L19 (relecture) : restes par appartement + terrains = valeur nette du tableau (même chiffre que le bilan)', async () => {
  const { resumePlans } = await import('../api/_compta_plan_amortissement.js');
  const PL = resumePlans(I, LMNP.biens);
  const somme = PL.lignes.reduce((t, l) => t + l.vnc + l.terrain, 0);
  assert.equal(somme, c(I.total.valeur) - c(I.total.amortFin));
});
