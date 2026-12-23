// L6 (07/12/2026) : suivi à part des amortissements, par bien et par année, en centimes (api/_suivi_deduits.js). Un test par règle,
// puis un test par scénario des relectures du 07/12 (lignes passées « vérifié » à tort).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anneeDe, suiviDeduits, suiviAvecConfig, preuveValide, motifRefus, montantEuros, rapprocheur } from '../api/_suivi_deduits.js';
import { cumulAvecAnnee } from '../api/_registre39c.js';
import { NON_MASQUABLES, filtrerConstats, empreinte } from '../api/_reglees.js';
import { testVraisLmnp } from './aide-reglages-prives.js';

const AUJ = '2030-01-01', O = { auj: AUJ }; // date du jour figée : les dépôts de 2027-2028 des exemples sont passés
const ligne = (o) => ({ nom: 'Arles', B: 0, C: 0, G: 0, H: 0, dotations: 300000, ...o });
const preuve = (parBien, an = 2026, o = {}) => ({ fichier: `Liasse ${an} déposée.pdf`, page: 'p. 25', depot: `${an + 1}-05-20`, parBien, ...o });
const reg = (an, o) => ({ an, biens: [ligne(o)] });
const ouv = (bien) => ({ au: '2025-12-31', parBien: { Arles: { comptabilise: 26017.21, debutAmortissement: '2019-02-05', ...bien } } });
const srcOk = { fichier: 'Liasse 2025.pdf', page: 'p. 25', depot: '2026-05-29' };
const suivi = (p) => suiviDeduits({ auj: AUJ, ...p });

test('L6 règle 1 : montants en centimes entiers ; un montant non entier = inconnu, jamais arrondi en silence', () => {
  assert.equal(anneeDe(ligne({ dotations: 3000.5 }), null, 'Arles', 2026, O).ligne.statut, 'inconnu');
  assert.equal(anneeDe(ligne({ dotations: 3000.5 }), null, 'Arles', 2026, O).ligne.deduit, null);
  assert.equal(anneeDe(ligne({}), preuve({ Arles: 2999.99 }), 'Arles', 2026, O).ligne.deduit, 299999); // liasse en euros → centimes
});

test('L6 règle 2 : calculé, déduit et ARD distincts ; déduit = calculé − ARD né (C) + ARD imputé (G)', () => {
  const { ligne: l } = anneeDe(ligne({ B: 50000, C: 120000, G: 20000, H: 150000 }), null, 'Arles', 2026, O);
  assert.deepEqual([l.calcule, l.ardNe, l.ardImpute, l.ardStock, l.deduit], [300000, 120000, 20000, 150000, 200000]);
});

test('L6 règle 3 : « vérifié » seulement sur liasse déposée (fichier, page, date de dépôt, montant du bien) ; sinon « non vérifié »', () => {
  assert.equal(anneeDe(ligne({}), null, 'Arles', 2026, O).ligne.statut, 'non_verifie');
  assert.equal(anneeDe(ligne({}), preuve({ Arles: 3000 }, 2026, { depot: '' }), 'Arles', 2026, O).ligne.statut, 'non_verifie');
  assert.equal(anneeDe(ligne({}), preuve({ Courbevoie: 3000 }), 'Arles', 2026, O).ligne.statut, 'non_verifie'); // pas de montant pour ce bien
  const ok = anneeDe(ligne({}), preuve({ Arles: 3000 }), 'Arles', 2026, O);
  assert.equal(ok.ligne.statut, 'verifie'); assert.equal(ok.ligne.source.depot, '2027-05-20'); assert.deepEqual(ok.constats, []);
});

test('L6 règle 4 : année absente = « manquant », cumul inconnu (pas de chiffre inventé)', () => {
  const a = suivi({ an: 2028, registres: [reg(2026, {}), reg(2028, {})], debuts: { Arles: '2026-03-01' } }).parBien.Arles;
  assert.deepEqual(a.manquantes, [2027]); assert.equal(a.parAn[2027].statut, 'manquant');
  assert.equal(a.cumulDeduit, null); assert.equal(a.statut, 'incomplet'); assert.match(a.plusValue.raison, /années manquantes : 2027/);
  assert.equal(suivi({ an: 2026, registres: [reg(2026, {})] }).parBien.Arles.statut, 'debut_inconnu');
});

test('L6 règle 5 : par bien ; cumul d\'ouverture inconnu = incomplet ; ouverture sans liasse déposée = non vérifiée', () => {
  const inc = suivi({ an: 2026, registres: [reg(2026, {})], ouverture: ouv({ deduit: null, source: { fichier: 'f', page: 'p' } }) }).parBien.Arles;
  assert.equal(inc.ouverture.statut, 'inconnu'); assert.equal(inc.ouverture.calcule, 2601721); assert.equal(inc.cumulDeduit, null); assert.equal(inc.statut, 'incomplet');
  const nv = suivi({ an: 2026, registres: [reg(2026, {})], ouverture: ouv({ deduit: 20000, source: { fichier: 'f', page: 'p' } }) }).parBien.Arles;
  assert.equal(nv.ouverture.statut, 'non_verifie'); assert.equal(nv.cumulDeduit, 2000000 + 300000); assert.equal(nv.statut, 'non_verifie');
  assert.equal(nv.cumulCalcule, 2601721 + 300000); assert.match(nv.plusValue.raison, /pas de liasse déposée citée/);
});

test('L6 règle 6 : l\'ARD suit sa chaîne ; ARD au début (B) ≠ ARD restant de l\'an passé (H) = constat', () => {
  const s = suivi({ an: 2027, registres: [reg(2026, { C: 10000, H: 10000 }), reg(2027, { B: 9000, H: 9000 })], debuts: { Arles: '2026-01-01' } });
  assert.deepEqual(s.constats.map((c) => [c.code, c.periode, c.montant]), [['ard_chaine_rompue', '2027', -10]]);
  assert.equal(s.parBien.Arles.ardRestant, 9000);
});

test('L6 règle 7 : plus-value (art. 150 VB III) = cumul déduit, chiffré seulement si tout est vérifié ; l\'ARD restant n\'est jamais compté', () => {
  const regs = [reg(2026, { C: 100000, H: 100000 }), reg(2027, { B: 100000, G: 40000, H: 60000 })];
  const preuves = { 2026: preuve({ Arles: 2000 }), 2027: preuve({ Arles: 3400 }, 2027) };
  const v = suivi({ an: 2027, registres: regs, preuves, debuts: { Arles: '2026-01-01' } }).parBien.Arles;
  assert.equal(v.statut, 'verifie'); assert.equal(v.cumulDeduit, 540000); assert.equal(v.plusValue.minoration, 540000);
  assert.equal(v.ardRestant, 60000); assert.equal(v.cumulCalcule, 600000);
  const nv = suivi({ an: 2027, registres: regs, preuves: { 2026: preuves[2026] }, debuts: { Arles: '2026-01-01' } }).parBien.Arles;
  assert.equal(nv.cumulDeduit, 540000); assert.equal(nv.plusValue.minoration, null); assert.match(nv.plusValue.raison, /non vérifié.*2027/);
  assert.equal(suivi({ an: 2027, registres: regs, preuves, debuts: { Arles: '2026-01-01' }, exclus: ['Arles'] }).parBien.Arles.plusValue.minoration, 0);
});

testVraisLmnp('L6 règle 8 : vraies données (config) : aucun bien « vérifié » tant que Fideliance n\'a pas ventilé le déduit par bien', async () => {
  const s = await suiviAvecConfig(2026, []);
  assert.deepEqual(Object.keys(s.parBien).sort(), ['Arles', 'Courbevoie', 'Le Havre', 'Montévrain', 'Saint-Maurice']);
  for (const b of Object.values(s.parBien)) { assert.notEqual(b.statut, 'verifie'); assert.equal(b.plusValue.minoration, null); assert.equal(b.cumulDeduit, null); }
  assert.equal(s.parBien.Arles.ouverture.calcule, 2601721); assert.deepEqual(s.parBien.Arles.manquantes, [2026]);
  assert.equal(s.parBien.Arles.cumulCalcule, null); // 2026 manquant : même le calculé cumulé reste inconnu
  const x = await cumulAvecAnnee(2026, null, async () => null);
  assert.ok(x.suivi && x.suivi.parBien.Arles);
  const window = /** @type {any} */ ({}); new Function('window', readFileSync(new URL('../public/lmnp-suivi-deduits.js', import.meta.url), 'utf8'))(window);
  const html = window.LMNPSuiviDeduits(s, { esc: String, eur: (c) => `${c / 100} €` });
  assert.match(html, /<td>inconnu<\/td>/); assert.match(html, /non chiffrée/); assert.doesNotMatch(html, />0 €</);
});

// --- 1re relecture du 07/12 : un test par scénario ---
test('L6 relecture 1 : ouverture vérifiée seulement si la liasse déposée porte le même montant ; déduit hors de [0 ; comptabilisé] refusé', () => {
  const s = (bien) => suivi({ an: 2026, registres: [reg(2026, {})], ouverture: ouv(bien), preuves: { 2026: preuve({ Arles: 3000 }) } });
  const trop = s({ deduit: 99999, source: srcOk });
  assert.equal(trop.parBien.Arles.ouverture.statut, 'inconnu'); assert.equal(trop.parBien.Arles.plusValue.minoration, null);
  assert.ok(trop.constats.some((c) => c.code === 'deduit_hors_bornes'));
  assert.equal(s({ deduit: -5, source: srcOk }).parBien.Arles.ouverture.statut, 'inconnu');
  assert.equal(s({ deduit: 20000, source: srcOk }).parBien.Arles.ouverture.statut, 'non_verifie'); // date sans montant de liasse
  const ok = s({ deduit: 20000, source: { ...srcOk, deduitLiasse: 20000 } }).parBien.Arles;
  assert.equal(ok.ouverture.statut, 'verifie'); assert.equal(ok.plusValue.minoration, 2300000);
  const ec = s({ deduit: 20000, source: { ...srcOk, deduitLiasse: 19000 } });
  assert.equal(ec.parBien.Arles.ouverture.statut, 'verifie_ecart'); assert.equal(ec.parBien.Arles.plusValue.minoration, null);
});

test('L6 relecture 2 : liasse ≠ calcul = « vérifié, écart », sans minoration, constat non masquable ; négatif ou 3 décimales refusés', () => {
  const un = anneeDe(ligne({}), preuve({ Arles: 1 }), 'Arles', 2026, O);
  assert.equal(un.ligne.statut, 'verifie_ecart'); assert.equal(un.constats[0].code, 'deduit_liasse_ecart');
  const s = suivi({ an: 2026, registres: [reg(2026, {})], preuves: { 2026: preuve({ Arles: 1 }) }, debuts: { Arles: '2026-01-01' } });
  assert.equal(s.parBien.Arles.statut, 'ecart'); assert.equal(s.parBien.Arles.plusValue.minoration, null); assert.match(s.parBien.Arles.plusValue.raison, /écart/);
  const c = un.constats[0], autre = { ...c, code: 'autre_code' };
  assert.equal(filtrerConstats([autre], [{ id: 't', empreinte: empreinte(autre), statut: 'regle' }]).masques.length, 1); // témoin : masquable
  assert.equal(filtrerConstats([c], [{ id: 'r', empreinte: empreinte(c), statut: 'regle' }]).affiches.length, 1); // l'écart, jamais
  for (const m of [-5, 3000.001]) {
    const r = anneeDe(ligne({}), preuve({ Arles: m }), 'Arles', 2026, O);
    assert.equal(r.ligne.statut, 'non_verifie'); assert.equal(r.constats[0].code, 'montant_liasse_illisible');
  }
  assert.equal(montantEuros(12.34), 1234); assert.equal(montantEuros(-1), null); assert.equal(montantEuros(1.005), null);
});

test('L6 relecture 3 : date de dépôt réelle, après le 31/12 de l\'année ; autre année dans le nom du fichier = preuve refusée', () => {
  assert.equal(preuveValide(preuve({}), 2026, AUJ), true);
  assert.equal(preuveValide(preuve({}, 2026, { depot: '2027-02-31' }), 2026, AUJ), false);
  assert.equal(preuveValide(preuve({}, 2026, { depot: '2026-12-31' }), 2026, AUJ), false);
  assert.equal(preuveValide(preuve({}, 2026, { fichier: 'Liasse 2025.pdf' }), 2026, AUJ), false);
  assert.equal(preuveValide(preuve({}, 2026, { fichier: 'Echanges/2027-05-20 - Liasse 2026.pdf' }), 2026, AUJ), true);
  assert.equal(preuveValide({ fichier: 'x', depot: '2027-05-20' }, 2026, AUJ), false);
  assert.equal(anneeDe(ligne({}), preuve({ Arles: 3000 }, 2025), 'Arles', 2026, O).ligne.statut, 'non_verifie');
});

test('L6 relecture 4 : dotations illisibles + liasse : constat « calcul impossible, liasse seule »', () => {
  const r = anneeDe(ligne({ dotations: null }), preuve({ Arles: 3000 }), 'Arles', 2026, O);
  assert.equal(r.ligne.deduit, 300000); assert.equal(r.constats[0].code, 'calcul_impossible'); assert.match(r.constats[0].detail, /calcul impossible.*liasse seule/);
});

test('L6 relecture 5 : exception travaux (4° du II) : la minoration chiffrée est dite un maximum', () => {
  const v = suivi({ an: 2026, registres: [reg(2026, {})], preuves: { 2026: preuve({ Arles: 3000 }) }, debuts: { Arles: '2026-01-01' } }).parBien.Arles;
  assert.equal(v.plusValue.minoration, 300000); assert.match(v.plusValue.raison, /maximum.*travaux/);
  assert.match(readFileSync(new URL('../api/_suivi_deduits.js', import.meta.url), 'utf8'), /loi n° 2026-103 du 19\/02\/2026 \(art\. 47\)/);
});

test('L6 relecture 6 : ARD restant inconnu dès qu\'une année manque après la dernière connue', () => {
  assert.equal(suivi({ an: 2027, registres: [reg(2026, { C: 10000, H: 10000 })], debuts: { Arles: '2026-01-01' } }).parBien.Arles.ardRestant, null);
});

test('L6 relecture 7 : contrôle B = H impossible (1re année après l\'ouverture, après une année manquante) dit dans la raison', () => {
  const s = suivi({ an: 2028, registres: [reg(2026, {}), reg(2028, {})], ouverture: ouv({ deduit: 20000 }) });
  assert.match(s.parBien.Arles.plusValue.raison, /contrôle ARD \(B = H de l'an passé\) impossible : 2026, 2028/);
});

test('L6 relecture 8 : bien qui commence après l\'année traitée, ouverture ignorée = constat, nomCourt rapproché', () => {
  const tard = suivi({ an: 2026, registres: [], debuts: { Arles: '2028-01-01' }, ouverture: ouv({ deduit: 0, debutAmortissement: '2028-01-01' }) });
  assert.equal(tard.parBien.Arles.statut, 'pas_commence'); assert.match(tard.parBien.Arles.plusValue.raison, /commencé en 2028, après 2026/);
  assert.ok(tard.constats.some((c) => c.code === 'ouverture_ignoree'));
  assert.ok(suivi({ an: 2026, registres: [], ouverture: { au: '31/12/2025', parBien: { Arles: {} } } }).constats.some((c) => c.code === 'ouverture_ignoree'));
  const biens = [{ nom: 'Montévrain (studio)', nomCourt: 'Montévrain' }];
  const s = suivi({ an: 2026, biens, registres: [{ an: 2026, biens: [{ ...ligne({}), nom: 'Montévrain (studio)' }] }], debuts: { 'Montévrain (studio)': '2026-01-01' }, preuves: { 2026: preuve({ Montévrain: 3000 }) } });
  assert.deepEqual(Object.keys(s.parBien), ['Montévrain']); assert.equal(s.parBien.Montévrain.statut, 'verifie');
});

// --- 2e relecture du 07/12 : un test par scénario ---
test('L6 relecture2 1 : noms exacts ou nomCourt ; deux biens sous un même nomCourt = constat non masquable, aucun vérifié, exclusion non propagée', () => {
  const r = (nom) => ({ ...ligne({}), nom });
  const sansCfg = suivi({ an: 2026, registres: [{ an: 2026, biens: [r('Montévrain (studio)'), r('Montévrain (T2)')] }], debuts: { 'Montévrain (studio)': '2026-01-01', 'Montévrain (T2)': '2026-01-01' },
    preuves: { 2026: preuve({ 'Montévrain (studio)': 3000, 'Montévrain (T2)': 3000 }) }, exclus: ['Montévrain (studio)'] });
  assert.deepEqual(Object.keys(sansCfg.parBien).sort(), ['Montévrain (T2)', 'Montévrain (studio)']); // jamais fondus
  assert.equal(sansCfg.parBien['Montévrain (T2)'].plusValue.minoration, 300000); assert.equal(sansCfg.parBien['Montévrain (studio)'].plusValue.minoration, 0);
  const biens = [{ nom: 'Montévrain (studio)', nomCourt: 'Montévrain' }, { nom: 'Montévrain (T2)', nomCourt: 'Montévrain' }];
  assert.equal(rapprocheur(biens).ambigus.has('Montévrain'), true);
  const amb = suivi({ an: 2026, biens, registres: [{ an: 2026, biens: [r('Montévrain (studio)'), r('Montévrain (T2)'), r('Montévrain')] }], debuts: { 'Montévrain (studio)': '2026-01-01', 'Montévrain (T2)': '2026-01-01', Montévrain: '2026-01-01' },
    preuves: { 2026: preuve({ 'Montévrain (studio)': 3000, 'Montévrain (T2)': 3000, Montévrain: 3000 }) }, exclus: ['Montévrain'] });
  for (const b of Object.values(amb.parBien)) { assert.equal(b.statut, 'ambigu'); assert.equal(b.plusValue.minoration, null); }
  const c = amb.constats.find((x) => x.code === 'bien_ambigu'); assert.ok(c); assert.ok(NON_MASQUABLES.has('bien_ambigu'));
});

test('L6 relecture2 2 : calcul impossible + liasse (999 999 €) = « vérifié, écart », sans minoration ; calcul_impossible non masquable', () => {
  const s = suivi({ an: 2026, registres: [reg(2026, { dotations: null })], preuves: { 2026: preuve({ Arles: 999999 }) }, debuts: { Arles: '2026-01-01' } });
  assert.equal(s.parBien.Arles.parAn[2026].statut, 'verifie_ecart'); assert.equal(s.parBien.Arles.statut, 'ecart'); assert.equal(s.parBien.Arles.plusValue.minoration, null);
  assert.ok(NON_MASQUABLES.has('calcul_impossible'));
});

test('L6 relecture2 3 : date en tête du fichier entre le 01/01 qui suit et le dépôt ; dépôt au plus tard aujourd\'hui', () => {
  const p = (fichier, depot = '2025-05-20') => ({ fichier, page: 'p. 1', depot });
  assert.match(String(motifRefus(p('2024-06-01 - liasse.pdf'), 2024, AUJ)), /date en tête/);
  assert.match(String(motifRefus(p('2019-06-01 - liasse.pdf'), 2024, AUJ)), /date en tête/);
  assert.match(String(motifRefus(p('2025-06-01 - liasse.pdf'), 2024, AUJ)), /date en tête/); // rangé après le dépôt
  assert.equal(motifRefus(p('2025-05-20 - liasse.pdf'), 2024, AUJ), null);
  assert.match(String(motifRefus(p('liasse.pdf', '2031-05-20'), 2024, '2026-12-07')), /futur/);
  assert.match(String(motifRefus(p('liasse.pdf', '2031-05-20'), 2024)), /futur/); // date du jour réelle par défaut
});

test('L6 relecture2 4 : 2031, 2033, 2042 suivis d\'une lettre = numéros de formulaires, pas des années', () => {
  const p = (fichier) => ({ fichier, page: 'p. 1', depot: '2025-05-20' });
  assert.equal(motifRefus(p('liasse 2033-C 2024.pdf'), 2024, AUJ), null);
  assert.equal(motifRefus(p('2042 C PRO et 2031 bis 2024.pdf'), 2024, AUJ), null);
  assert.equal(motifRefus(p('liasse 2033-B 2024.pdf'), 2024, AUJ), null);
  assert.match(String(motifRefus(p('liasse 2023 2024.pdf'), 2024, AUJ)), /cite 2023/);
});

test('L6 relecture2 5 : en ouverture, le montant de la liasse suit la borne [0 ; comptabilisé]', () => {
  const s = suivi({ an: 2026, registres: [reg(2026, {})], ouverture: ouv({ deduit: 20000, source: { ...srcOk, deduitLiasse: 99999 } }), preuves: { 2026: preuve({ Arles: 3000 }) } });
  assert.equal(s.parBien.Arles.ouverture.statut, 'non_verifie'); assert.equal(s.parBien.Arles.plusValue.minoration, null);
  assert.ok(s.constats.some((c) => c.code === 'deduit_hors_bornes' && /montant de la liasse/.test(c.detail)));
});

test('L6 relecture2 6 : preuve refusée = constat « preuve_refusee » avec motif ; la raison ne dit plus « pas de liasse »', () => {
  const s = suivi({ an: 2026, registres: [reg(2026, {})], preuves: { 2026: preuve({ Arles: 3000 }, 2026, { depot: '2026-06-01' }) }, debuts: { Arles: '2026-01-01' } });
  const c = s.constats.find((x) => x.code === 'preuve_refusee'); assert.ok(c); assert.match(c.detail, /pas après la fin de 2026/);
  assert.match(s.parBien.Arles.plusValue.raison, /preuve refusée : 2026 \(dépôt du 2026-06-01/); assert.doesNotMatch(s.parBien.Arles.plusValue.raison, /pas de liasse/);
  const o = suivi({ an: 2026, registres: [reg(2026, {})], ouverture: ouv({ deduit: 20000, source: { ...srcOk, depot: '2025-12-01', deduitLiasse: 20000 } }) });
  assert.ok(o.constats.some((x) => x.code === 'preuve_refusee')); assert.match(o.parBien.Arles.plusValue.raison, /cumul au 31\/12\/2025 non vérifié : preuve refusée/);
  assert.doesNotMatch(o.parBien.Arles.plusValue.raison, /31\/12\/2025 non vérifié \(pas de liasse/); // 2026, lui, n'a vraiment pas de liasse
});

test('L6 relecture2 7 : dotations négatives refusées, plafond de montant, ouverture vérifiée par la seule liasse de son année', () => {
  assert.equal(anneeDe(ligne({ dotations: -300000 }), null, 'Arles', 2026, O).ligne.statut, 'inconnu');
  assert.equal(montantEuros(1e13), null); assert.equal(montantEuros(9e15), null); assert.equal(montantEuros(1e12), 1e14);
  const ok = suivi({ an: 2026, registres: [reg(2026, {})], ouverture: ouv({ deduit: 20000, source: { ...srcOk, deduitLiasse: 20000 } }) }).parBien.Arles;
  assert.match(ok.plusValue.raison, /vérifié par la seule liasse de 2025/);
});

// --- 3e relecture du 07/12 : un test par scénario ---
test('L6 relecture3 1 : registre ou liasse avant le début d\'amortissement = constat non masquable, bien incomplet sans minoration', () => {
  const s = suivi({ an: 2024, registres: [reg(2023, { dotations: 100000 }), reg(2024, { dotations: 100000 })], debuts: { Arles: '2024-01-01' }, preuves: { 2024: preuve({ Arles: 1000 }, 2024) } });
  assert.equal(s.parBien.Arles.statut, 'incomplet'); assert.equal(s.parBien.Arles.plusValue.minoration, null);
  assert.ok(s.constats.some((c) => c.code === 'avant_debut' && c.periode === '2023')); assert.ok(NON_MASQUABLES.has('avant_debut'));
  const l = suivi({ an: 2024, registres: [reg(2024, { dotations: 100000 })], debuts: { Arles: '2024-01-01' }, preuves: { 2023: preuve({ Arles: 1000 }, 2023), 2024: preuve({ Arles: 1000 }, 2024) } });
  assert.equal(l.parBien.Arles.statut, 'incomplet'); assert.match(l.parBien.Arles.plusValue.raison, /avant le début d'amortissement.*2023/);
});

test('L6 relecture3 2 : liasse qui cite le même bien sous deux noms (nom complet et nomCourt) = doublon, sans vérification', () => {
  const biens = [{ nom: 'Montévrain (studio)', nomCourt: 'Montévrain' }];
  const s = suivi({ an: 2026, biens, registres: [{ an: 2026, biens: [{ ...ligne({}), nom: 'Montévrain' }] }], debuts: { Montévrain: '2026-01-01' }, preuves: { 2026: preuve({ Montévrain: 3000, 'Montévrain (studio)': 3000 }) } });
  assert.equal(s.parBien.Montévrain.parAn[2026].statut, 'non_verifie'); assert.notEqual(s.parBien.Montévrain.statut, 'verifie');
  assert.ok(s.constats.some((c) => c.code === 'liasse_doublon')); assert.ok(NON_MASQUABLES.has('liasse_doublon'));
});

test('L6 relecture3 3 : deux lignes du même bien, ou deux registres pour la même année = doublon, bien incomplet', () => {
  const p = { 2026: preuve({ Arles: 3000 }) }, d = { Arles: '2026-01-01' };
  const meme = suivi({ an: 2026, registres: [{ an: 2026, biens: [ligne({}), ligne({})] }], preuves: p, debuts: d });
  assert.equal(meme.parBien.Arles.statut, 'incomplet'); assert.equal(meme.parBien.Arles.parAn[2026].statut, 'doublon'); assert.ok(meme.constats.some((c) => c.code === 'registre_doublon'));
  const deux = suivi({ an: 2026, registres: [reg(2026, {}), reg(2026, {})], preuves: p, debuts: d });
  assert.equal(deux.parBien.Arles.statut, 'incomplet'); assert.equal(deux.parBien.Arles.plusValue.minoration, null);
  assert.ok(deux.constats.some((c) => c.code === 'registre_doublon' && c.bien === '')); assert.ok(NON_MASQUABLES.has('registre_doublon'));
});

test('L6 relecture3 4 : montant de liasse rattaché à aucun bien = constat léger (masquable)', () => {
  const s = suivi({ an: 2026, registres: [reg(2026, {})], debuts: { Arles: '2026-01-01' }, preuves: { 2026: preuve({ Arles: 3000, Arlès: 50 }) } });
  const c = s.constats.find((x) => x.code === 'liasse_bien_inconnu'); assert.ok(c); assert.equal(c.bien, 'Arlès'); assert.equal(NON_MASQUABLES.has('liasse_bien_inconnu'), false);
  assert.equal(s.parBien.Arles.statut, 'verifie');
});
