// Lot chelsy-dat (23/12/2026, fiche docs/lancements/LOT-chelsy-dat.json) : relevé annuel du dépôt à terme de Chelsy (entrée « dat »
// de config/classement-entites.json, lecteur commun releve-dat-ca) : lignes « Intérêts Dat » du compte courant reliées par le total
// annuel imprimé. Données inventées : aucune donnée réelle dans le dépôt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jugerBanqueEntite, reglesDe, PAR_TOTAL } from '../compta/faits/banque-entite.js';
import { entreesDe } from '../api/_compta_faits_documents.js';

const CFG = reglesDe('CHELSY');
const C = (designation, souscrit, nets) => ({ cle: `fait:${designation}:${souscrit}`, designation, souscrit, nets, bruts: nets });
const DAT = { id: 'dat', lecteur: 'releve-dat-ca', compte: 'chelsy-ca-courant', familles: [13], doc: 'doc:dat', lecture: { contrats: [C('DAT PROF REVENU 7', '2027-11-09', 4000)] } }; // inventé
const INT = (id, date, m) => ({ id, compte: 'chelsy-ca-courant', date, montant: m, libelle: `${date.slice(8, 10)}.${date.slice(5, 7)} Intérêts Dat Prof Revenu 7` });
const LIG = [INT('d1', '2029-02-09', 1000), INT('d2', '2029-05-09', 900), INT('d3', '2029-08-09', 1050), INT('d4', '2029-11-09', 1050)]; // inventé
const juge = (lignes, annuels) => Object.fromEntries(jugerBanqueEntite({ an: 2029, lignes, cfg: CFG, annuels }).lignes.map((l) => [l.id, l]));

test('DAT-1 : config CHELSY : entrée « dat » = modèle FCI, motif du compte suivi, copies hors motif', () => {
  const e = entreesDe('CHELSY').find((x) => x.id === 'dat');
  assert.deepEqual([e.lecteur, e.compte, e.familles, e.couverture], ['releve-dat-ca', 'chelsy-ca-courant', [13], 'annuelle']);
  const r = new RegExp(e.motif);
  assert.ok(r.test('2030-01-13 - Relevé DAT 123 - Chelsy Invest.pdf'));
  assert.ok(!r.test('2030-01-13 - CA DAT 123 - Releve au - Chelsy Invest.pdf'), 'copie du compte suivi');
  const suivi = JSON.parse(readFileSync(new URL('../config/comptes-suivis.json', import.meta.url), 'utf8')).comptes.find((x) => x.id === 'chelsy-ca-dat');
  const fin = (/\\d\*(\d+) - /.exec(suivi.motif) || [])[1]; // fin du n° lue dans la config du compte suivi, jamais écrite ici
  assert.ok(fin, 'motif du compte suivi lisible');
  const nom = `2030-01-13 - Relevé DAT ${fin} - Chelsy Invest.pdf`;
  assert.ok(new RegExp(suivi.motif).test(nom) && r.test(nom));
  assert.ok(!/\d{6,}/.test(e.motif), 'aucun n° de contrat dans le motif');
  assert.ok(entreesDe('FCI').some((x) => x.id === 'dat' && x.compte === 'fci-ca-courant'), 'FCI inchangé');
});

test('DAT-2 : lignes du jour de souscription, Σ = intérêts nets imprimés → reliées par total', () => {
  const s = juge(LIG, [DAT]);
  for (const k of ['d1', 'd2', 'd3', 'd4']) { assert.equal(s[k].statut, 'reliee'); assert.equal(s[k].raison, PAR_TOTAL); }
});

test('DAT-3 (pièges) : un centime d\'écart, autre jour que la souscription, aucun relevé lu → à prouver', () => {
  assert.match(juge([...LIG.slice(0, 3), INT('d4', '2029-11-09', 1049)], [DAT]).d1.raison, /somme des lignes différente/);
  assert.ok(Object.values(juge([...LIG.slice(0, 3), INT('d4', '2029-11-10', 1050)], [DAT])).every((l) => l.statut === 'a-prouver' && /répartition par contrat/.test(l.raison)));
  assert.match(juge(LIG, [{ ...DAT, doc: null, lecture: null }]).d1.raison, /aucun relevé annuel du dépôt à terme/);
});
