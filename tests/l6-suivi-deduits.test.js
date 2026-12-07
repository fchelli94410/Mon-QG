// L6 (07/12/2026) : suivi à part des amortissements, par bien et par année, en centimes (api/_suivi_deduits.js). Un test par règle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anneeDe, suiviDeduits, suiviAvecConfig, preuveValide } from '../api/_suivi_deduits.js';
import { cumulAvecAnnee } from '../api/_registre39c.js';

const ligne = (o) => ({ nom: 'Arles', B: 0, C: 0, G: 0, H: 0, dotations: 300000, ...o });
const preuve = (parBien, o = {}) => ({ fichier: 'Liasse 2026 déposée.pdf', page: 'p. 25', depot: '2027-05-20', parBien, ...o });
const reg = (an, o) => ({ an, biens: [ligne(o)] });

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
  assert.equal(anneeDe(ligne({}), preuve({ Arles: 3000 }, { depot: '' }), 'Arles', 2026).ligne.statut, 'non_verifie'); // pas de date de dépôt
  assert.equal(anneeDe(ligne({}), preuve({ Courbevoie: 3000 }), 'Arles', 2026).ligne.statut, 'non_verifie'); // pas de montant pour ce bien
  assert.equal(preuveValide(preuve({})), true); assert.equal(preuveValide({ fichier: 'x', depot: '2027-05-20' }), false);
  const ok = anneeDe(ligne({}), preuve({ Arles: 3000 }), 'Arles', 2026);
  assert.equal(ok.ligne.statut, 'verifie'); assert.equal(ok.ligne.source.depot, '2027-05-20'); assert.equal(ok.constat, null);
  const ecart = anneeDe(ligne({}), preuve({ Arles: 2500 }), 'Arles', 2026); // la liasse fait foi, l'écart est signalé
  assert.equal(ecart.ligne.deduit, 250000); assert.equal(ecart.constat.code, 'deduit_liasse_ecart'); assert.equal(ecart.constat.montant, 500);
});

test('L6 règle 4 : année absente = « manquant », cumul inconnu (pas de chiffre inventé)', () => {
  const s = suiviDeduits({ an: 2028, registres: [reg(2026, {}), reg(2028, {})], debuts: { Arles: '2026-03-01' } });
  const a = s.parBien.Arles;
  assert.deepEqual(a.manquantes, [2027]); assert.equal(a.parAn[2027].statut, 'manquant');
  assert.equal(a.cumulDeduit, null); assert.equal(a.statut, 'incomplet'); assert.match(a.plusValue.raison, /années manquantes : 2027/);
  assert.equal(suiviDeduits({ an: 2026, registres: [reg(2026, {})] }).parBien.Arles.statut, 'debut_inconnu'); // début inconnu = jamais un cumul
});

test('L6 règle 5 : par bien ; cumul d\'ouverture inconnu pour un bien = incomplet ; ouverture sans date de dépôt = non vérifiée', () => {
  const ouv = (deduit, source) => ({ au: '2025-12-31', parBien: { Arles: { comptabilise: 26017.21, deduit, debutAmortissement: '2019-02-05', source } } });
  const inc = suiviDeduits({ an: 2026, registres: [reg(2026, {})], ouverture: ouv(null, { fichier: 'f', page: 'p' }) }).parBien.Arles;
  assert.equal(inc.ouverture.statut, 'inconnu'); assert.equal(inc.ouverture.calcule, 2601721); assert.equal(inc.cumulDeduit, null); assert.equal(inc.statut, 'incomplet');
  const nv = suiviDeduits({ an: 2026, registres: [reg(2026, {})], ouverture: ouv(20000, { fichier: 'f', page: 'p' }) }).parBien.Arles;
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
  const preuves = { 2026: preuve({ Arles: 2000 }), 2027: preuve({ Arles: 3400 }, { depot: '2028-05-19' }) };
  const v = suiviDeduits({ an: 2027, registres: regs, preuves, debuts: { Arles: '2026-01-01' } }).parBien.Arles;
  assert.equal(v.statut, 'verifie'); assert.equal(v.cumulDeduit, 540000); assert.equal(v.plusValue.minoration, 540000);
  assert.equal(v.ardRestant, 60000); assert.equal(v.cumulCalcule, 600000); // 6 000 calculés = 5 400 déduits + 600 d'ARD restant, non minorés
  const nv = suiviDeduits({ an: 2027, registres: regs, preuves: { 2026: preuves[2026] }, debuts: { Arles: '2026-01-01' } }).parBien.Arles;
  assert.equal(nv.cumulDeduit, 540000); assert.equal(nv.plusValue.minoration, null); assert.match(nv.plusValue.raison, /non vérifié.*2027/);
  const ex = suiviDeduits({ an: 2027, registres: regs, preuves, debuts: { Arles: '2026-01-01' }, exclus: ['Arles'] }).parBien.Arles;
  assert.equal(ex.plusValue.minoration, 0);
});

test('L6 règle 8 : vraies données (config) : aucun bien « vérifié » tant que Fideliance n\'a pas ventilé le déduit par bien', async () => {
  const s = await suiviAvecConfig(2026, []);
  assert.deepEqual(Object.keys(s.parBien).sort(), ['Arles', 'Courbevoie', 'Le Havre', 'Montévrain', 'Saint-Maurice']);
  for (const b of Object.values(s.parBien)) { assert.notEqual(b.statut, 'verifie'); assert.equal(b.plusValue.minoration, null); assert.equal(b.cumulDeduit, null); }
  assert.equal(s.parBien.Arles.ouverture.calcule, 2601721); assert.deepEqual(s.parBien.Arles.manquantes, [2026]);
  const x = await cumulAvecAnnee(2026, null, async () => null); // branché sur l'écran : suivi rendu avec le cumul
  assert.ok(x.suivi && x.suivi.parBien.Arles);
  // Écran : un montant inconnu s'écrit « inconnu », jamais « 0 € » ; la raison de « non chiffrée » est montrée
  const window = /** @type {any} */ ({}); new Function('window', readFileSync(new URL('../public/lmnp-suivi-deduits.js', import.meta.url), 'utf8'))(window);
  const html = window.LMNPSuiviDeduits(s, { esc: String, eur: (c) => `${c / 100} €` });
  assert.equal(s.parBien.Arles.cumulCalcule, null); // 2026 manquant : même le calculé cumulé reste inconnu
  assert.match(html, /<td>inconnu<\/td>/); assert.match(html, /non chiffrée/); assert.doesNotMatch(html, />0 €</);
});
