// L6 (07/12/2026) : suivi à part des amortissements, par bien et par année, en centimes (api/_suivi_deduits.js). Un test par règle,
// puis un test par scénario de la relecture du 07/12 (lignes passées « vérifié » à tort).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anneeDe, suiviDeduits, suiviAvecConfig, preuveValide, montantEuros, cleBien } from '../api/_suivi_deduits.js';
import { cumulAvecAnnee } from '../api/_registre39c.js';
import { NON_MASQUABLES, filtrerConstats, empreinte } from '../api/_reglees.js';

const ligne = (o) => ({ nom: 'Arles', B: 0, C: 0, G: 0, H: 0, dotations: 300000, ...o });
const preuve = (parBien, an = 2026, o = {}) => ({ fichier: `Liasse ${an} déposée.pdf`, page: 'p. 25', depot: `${an + 1}-05-20`, parBien, ...o });
const reg = (an, o) => ({ an, biens: [ligne(o)] });
const ouv = (bien) => ({ au: '2025-12-31', parBien: { Arles: { comptabilise: 26017.21, debutAmortissement: '2019-02-05', ...bien } } });
const srcOk = { fichier: 'Liasse 2025.pdf', page: 'p. 25', depot: '2026-05-29' };

test('L6 règle 1 : montants en centimes entiers ; un montant non entier = inconnu, jamais arrondi en silence', () => {
  assert.equal(anneeDe(ligne({ dotations: 3000.5 }), null, 'Arles', 2026).ligne.statut, 'inconnu');
  assert.equal(anneeDe(ligne({ dotations: 3000.5 }), null, 'Arles', 2026).ligne.deduit, null);
  assert.equal(anneeDe(ligne({}), preuve({ Arles: 2999.99 }), 'Arles', 2026).ligne.deduit, 299999); // liasse en euros → centimes
});

test('L6 règle 2 : calculé, déduit et ARD distincts ; déduit = calculé − ARD né (C) + ARD imputé (G)', () => {
  const { ligne: l } = anneeDe(ligne({ B: 50000, C: 120000, G: 20000, H: 150000 }), null, 'Arles', 2026);
  assert.deepEqual([l.calcule, l.ardNe, l.ardImpute, l.ardStock, l.deduit], [300000, 120000, 20000, 150000, 200000]);
});

test('L6 règle 3 : « vérifié » seulement sur liasse déposée (fichier, page, date de dépôt, montant du bien) ; sinon « non vérifié »', () => {
  assert.equal(anneeDe(ligne({}), null, 'Arles', 2026).ligne.statut, 'non_verifie');
  assert.equal(anneeDe(ligne({}), preuve({ Arles: 3000 }, 2026, { depot: '' }), 'Arles', 2026).ligne.statut, 'non_verifie');
  assert.equal(anneeDe(ligne({}), preuve({ Courbevoie: 3000 }), 'Arles', 2026).ligne.statut, 'non_verifie'); // pas de montant pour ce bien
  const ok = anneeDe(ligne({}), preuve({ Arles: 3000 }), 'Arles', 2026);
  assert.equal(ok.ligne.statut, 'verifie'); assert.equal(ok.ligne.source.depot, '2027-05-20'); assert.deepEqual(ok.constats, []);
});

test('L6 règle 4 : année absente = « manquant », cumul inconnu (pas de chiffre inventé)', () => {
  const s = suiviDeduits({ an: 2028, registres: [reg(2026, {}), reg(2028, {})], debuts: { Arles: '2026-03-01' } });
  const a = s.parBien.Arles;
  assert.deepEqual(a.manquantes, [2027]); assert.equal(a.parAn[2027].statut, 'manquant');
  assert.equal(a.cumulDeduit, null); assert.equal(a.statut, 'incomplet'); assert.match(a.plusValue.raison, /années manquantes : 2027/);
  assert.equal(suiviDeduits({ an: 2026, registres: [reg(2026, {})] }).parBien.Arles.statut, 'debut_inconnu');
});

test('L6 règle 5 : par bien ; cumul d\'ouverture inconnu = incomplet ; ouverture sans liasse déposée = non vérifiée', () => {
  const inc = suiviDeduits({ an: 2026, registres: [reg(2026, {})], ouverture: ouv({ deduit: null, source: { fichier: 'f', page: 'p' } }) }).parBien.Arles;
  assert.equal(inc.ouverture.statut, 'inconnu'); assert.equal(inc.ouverture.calcule, 2601721); assert.equal(inc.cumulDeduit, null); assert.equal(inc.statut, 'incomplet');
  const nv = suiviDeduits({ an: 2026, registres: [reg(2026, {})], ouverture: ouv({ deduit: 20000, source: { fichier: 'f', page: 'p' } }) }).parBien.Arles;
  assert.equal(nv.ouverture.statut, 'non_verifie'); assert.equal(nv.cumulDeduit, 2000000 + 300000); assert.equal(nv.statut, 'non_verifie');
  assert.equal(nv.cumulCalcule, 2601721 + 300000);
});

test('L6 règle 6 : l\'ARD suit sa chaîne ; ARD au début (B) ≠ ARD restant de l\'an passé (H) = constat', () => {
  const s = suiviDeduits({ an: 2027, registres: [reg(2026, { C: 10000, H: 10000 }), reg(2027, { B: 9000, H: 9000 })], debuts: { Arles: '2026-01-01' } });
  assert.deepEqual(s.constats.map((c) => [c.code, c.periode, c.montant]), [['ard_chaine_rompue', '2027', -10]]);
  assert.equal(s.parBien.Arles.ardRestant, 9000);
});

test('L6 règle 7 : plus-value (art. 150 VB III) = cumul déduit, chiffré seulement si tout est vérifié ; l\'ARD restant n\'est jamais compté', () => {
  const regs = [reg(2026, { C: 100000, H: 100000 }), reg(2027, { B: 100000, G: 40000, H: 60000 })];
  const preuves = { 2026: preuve({ Arles: 2000 }), 2027: preuve({ Arles: 3400 }, 2027) };
  const v = suiviDeduits({ an: 2027, registres: regs, preuves, debuts: { Arles: '2026-01-01' } }).parBien.Arles;
  assert.equal(v.statut, 'verifie'); assert.equal(v.cumulDeduit, 540000); assert.equal(v.plusValue.minoration, 540000);
  assert.equal(v.ardRestant, 60000); assert.equal(v.cumulCalcule, 600000);
  const nv = suiviDeduits({ an: 2027, registres: regs, preuves: { 2026: preuves[2026] }, debuts: { Arles: '2026-01-01' } }).parBien.Arles;
  assert.equal(nv.cumulDeduit, 540000); assert.equal(nv.plusValue.minoration, null); assert.match(nv.plusValue.raison, /non vérifié.*2027/);
  assert.equal(suiviDeduits({ an: 2027, registres: regs, preuves, debuts: { Arles: '2026-01-01' }, exclus: ['Arles'] }).parBien.Arles.plusValue.minoration, 0);
});

test('L6 règle 8 : vraies données (config) : aucun bien « vérifié » tant que Fideliance n\'a pas ventilé le déduit par bien', async () => {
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

// --- Relecture du 07/12 : un test par scénario ---
test('L6 relecture 1 : ouverture vérifiée seulement si la liasse déposée porte le même montant ; déduit hors de [0 ; comptabilisé] refusé', () => {
  const s = (bien) => suiviDeduits({ an: 2026, registres: [reg(2026, {})], ouverture: ouv(bien), preuves: { 2026: preuve({ Arles: 3000 }) } });
  const trop = s({ deduit: 99999, source: srcOk }); // 99 999 € déduits pour 26 017,21 € comptabilisés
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
  const un = anneeDe(ligne({}), preuve({ Arles: 1 }), 'Arles', 2026); // 1 € contre 3 000 € calculés
  assert.equal(un.ligne.statut, 'verifie_ecart'); assert.equal(un.constats[0].code, 'deduit_liasse_ecart');
  const s = suiviDeduits({ an: 2026, registres: [reg(2026, {})], preuves: { 2026: preuve({ Arles: 1 }) }, debuts: { Arles: '2026-01-01' } });
  assert.equal(s.parBien.Arles.statut, 'ecart'); assert.equal(s.parBien.Arles.plusValue.minoration, null); assert.match(s.parBien.Arles.plusValue.raison, /écart/);
  assert.ok(NON_MASQUABLES.has('deduit_liasse_ecart'));
  const c = un.constats[0], autre = { ...c, code: 'autre_code' };
  assert.equal(filtrerConstats([autre], [{ id: 't', empreinte: empreinte(autre), statut: 'regle' }]).masques.length, 1); // témoin : masquable
  assert.equal(filtrerConstats([c], [{ id: 'r', empreinte: empreinte(c), statut: 'regle' }]).affiches.length, 1); // l'écart, jamais
  for (const m of [-5, 3000.001]) {
    const r = anneeDe(ligne({}), preuve({ Arles: m }), 'Arles', 2026);
    assert.equal(r.ligne.statut, 'non_verifie'); assert.equal(r.constats[0].code, 'montant_liasse_illisible');
  }
  assert.equal(montantEuros(12.34), 1234); assert.equal(montantEuros(-1), null); assert.equal(montantEuros(1.005), null);
});

test('L6 relecture 3 : date de dépôt réelle, après le 31/12 de l\'année ; autre année dans le nom du fichier = preuve refusée', () => {
  assert.equal(preuveValide(preuve({}), 2026), true);
  assert.equal(preuveValide(preuve({}, 2026, { depot: '2027-02-31' }), 2026), false); // pas une vraie date
  assert.equal(preuveValide(preuve({}, 2026, { depot: '2026-12-31' }), 2026), false); // pas après la fin de l'année
  assert.equal(preuveValide(preuve({}, 2026, { fichier: 'Liasse 2025.pdf' }), 2026), false); // autre année
  assert.equal(preuveValide(preuve({}, 2026, { fichier: 'Echanges/2027-05-20 - Liasse 2026.pdf' }), 2026), true); // date de rangement en tête mise à part
  assert.equal(preuveValide({ fichier: 'x', depot: '2027-05-20' }, 2026), false);
  assert.equal(anneeDe(ligne({}), preuve({ Arles: 3000 }, 2025), 'Arles', 2026).ligne.statut, 'non_verifie'); // liasse 2025 citée pour 2026
});

test('L6 relecture 4 : dotations illisibles + liasse = « vérifié » avec constat « calcul impossible, liasse seule »', () => {
  const r = anneeDe(ligne({ dotations: null }), preuve({ Arles: 3000 }), 'Arles', 2026);
  assert.equal(r.ligne.statut, 'verifie'); assert.equal(r.ligne.deduit, 300000);
  assert.equal(r.constats[0].code, 'calcul_impossible'); assert.match(r.constats[0].detail, /calcul impossible.*liasse seule/);
});

test('L6 relecture 5 : exception travaux (4° du II) : la minoration chiffrée est dite un maximum', () => {
  const v = suiviDeduits({ an: 2026, registres: [reg(2026, {})], preuves: { 2026: preuve({ Arles: 3000 }) }, debuts: { Arles: '2026-01-01' } }).parBien.Arles;
  assert.equal(v.plusValue.minoration, 300000); assert.match(v.plusValue.raison, /maximum.*travaux/);
  assert.match(readFileSync(new URL('../api/_suivi_deduits.js', import.meta.url), 'utf8'), /loi n° 2026-103 du 19\/02\/2026 \(art\. 47\)/);
});

test('L6 relecture 6 : ARD restant inconnu dès qu\'une année manque après la dernière connue', () => {
  const s = suiviDeduits({ an: 2027, registres: [reg(2026, { C: 10000, H: 10000 })], debuts: { Arles: '2026-01-01' } });
  assert.equal(s.parBien.Arles.ardRestant, null);
});

test('L6 relecture 7 : contrôle B = H impossible (1re année après l\'ouverture, après une année manquante) dit dans la raison', () => {
  const s = suiviDeduits({ an: 2028, registres: [reg(2026, {}), reg(2028, {})], ouverture: ouv({ deduit: 20000 }) });
  assert.match(s.parBien.Arles.plusValue.raison, /contrôle ARD \(B = H de l'an passé\) impossible : 2026, 2028/);
});

test('L6 relecture 8 : bien qui commence après l\'année traitée, noms rapprochés par une seule fonction, ouverture ignorée = constat', () => {
  const tard = suiviDeduits({ an: 2026, registres: [], debuts: { Arles: '2028-01-01' }, ouverture: ouv({ deduit: 0, debutAmortissement: '2028-01-01' }) });
  assert.equal(tard.parBien.Arles.statut, 'pas_commence'); assert.match(tard.parBien.Arles.plusValue.raison, /commencé en 2028, après 2026/);
  assert.ok(tard.constats.some((c) => c.code === 'ouverture_ignoree'));
  assert.ok(suiviDeduits({ an: 2026, registres: [], ouverture: { au: '31/12/2025', parBien: { Arles: {} } } }).constats.some((c) => c.code === 'ouverture_ignoree'));
  assert.equal(cleBien('Montévrain (studio)'), cleBien('Montévrain'));
  const s = suiviDeduits({ an: 2026, registres: [{ an: 2026, biens: [{ ...ligne({}), nom: 'Montévrain (studio)' }] }], debuts: { Montevrain: '2026-01-01' }, preuves: { 2026: preuve({ 'MONTÉVRAIN': 3000 }) } });
  assert.deepEqual(Object.keys(s.parBien), ['Montévrain (studio)']); assert.equal(s.parBien['Montévrain (studio)'].statut, 'verifie');
});
