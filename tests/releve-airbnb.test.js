// Lecteur de l'export Airbnb « Montant payé » (preuve des loyers du registre LMNP). Données FICTIVES (2031, noms inventés).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireReleveAirbnb } from '../api/_compta_releve_airbnb.js';

const TETE = '﻿Date,Arrivée au plus tard le,Type,Code de confirmation,Statut de la réservation,Date de réservation,Date de début,Date de fin,Nuits,Voyageur,Numéro à contacter,Adultes,Enfants,Bébés,Logement,Détails,Code de référence,Devise,Montant,Versé,Frais de service,Frais de Versement sur carte bancaire,Frais de ménage,Frais pour les animaux,Revenus bruts,Taxes reversées par Airbnb,Année des revenus';
const payout = (date, ref, verse) => `${date},${date},Payout,,,,,,,,,,,,,(retiré),${ref},EUR,,${verse},,,,,,,`;
const resa = (date, code, debut, fin, logement, montant, frais, bruts, type = 'Réservation') => `${date},,${type},${code},Ancien voyageur,01/01/2031,${debut},${fin},2,(retiré),,2,0,0,${logement},,,EUR,${montant},,"${frais}",,50.00,0.00,${bruts},"10,00",2031`;
const csv = (...l) => [TETE, ...l].join('\n') + '\n';
const LOGEMENT = 'Studio Lune / Ville Imaginaire';

test('loyer = Revenus bruts, retenues = frais de service, mois du départ, ref du Payout qui précède', () => {
  const r = lireReleveAirbnb(csv(
    payout('02/02/2031', 'G-FICTIF1', '163.00'),
    resa('02/02/2031', 'HMFICTIF01', '01/30/2031', '02/01/2031', LOGEMENT, '163.00', '37,00', '200.00'),
  ), 'fictif.csv');
  assert.deepEqual(r.erreurs, []);
  assert.deepEqual(r.versements, [{ ref: 'G-FICTIF1', date: '2031-02-02', centimes: 16300 }]);
  assert.deepEqual(r.lignes, [{ cleBien: LOGEMENT, mois: '2031-02', loyer: 20000, retenues: 3700, ref: 'G-FICTIF1' }]);
});

test('Σ des lignes d\'un Payout = montant versé, régularisation comprise (sinon erreur)', () => {
  const lignes = [
    payout('03/10/2031', 'G-FICTIF2', '250.00'),
    resa('03/10/2031', 'HMFICTIF02', '03/08/2031', '03/09/2031', LOGEMENT, '290.00', '60,00', '350.00'),
    `03/10/2031,,Régularisation de la résolution,HMFICTIF03,Ancien voyageur,,02/20/2031,02/22/2031,2,(retiré),,,,,${LOGEMENT},(retiré),,EUR,-40.00,,,,,,-40.00,,2031`,
  ];
  const r = lireReleveAirbnb(csv(...lignes), 'fictif.csv');
  assert.deepEqual(r.erreurs, []);
  const somme = r.lignes.filter((l) => l.ref === 'G-FICTIF2').reduce((s, l) => s + l.loyer - l.retenues, 0);
  assert.equal(somme, r.versements[0].centimes);
  assert.deepEqual(r.lignes[1], { cleBien: LOGEMENT, mois: '2031-02', loyer: -4000, retenues: 0, ref: 'G-FICTIF2' });
  const faux = lireReleveAirbnb(csv(payout('03/10/2031', 'G-FICTIF2', '250.01'), ...lignes.slice(1)), 'fictif.csv');
  assert.equal(faux.erreurs.length, 1);
  assert.match(faux.erreurs[0], /250\.01 € versés, 250\.00 € lus/);
});

test('rien deviné : montant illisible, ligne sans Payout, frais incohérents, colonne absente → erreurs', () => {
  const r = lireReleveAirbnb(csv(
    resa('04/05/2031', 'HMFICTIF04', '04/01/2031', '04/03/2031', LOGEMENT, '100.00', '20,00', '120.00'),
    payout('04/06/2031', 'G-FICTIF3', '100.00'),
    resa('04/06/2031', 'HMFICTIF05', '04/01/2031', '04/03/2031', LOGEMENT, '100.00', '20,00', 'cent'),
    resa('04/06/2031', 'HMFICTIF06', '04/01/2031', '04/03/2031', LOGEMENT, '100.00', '25,00', '120.00'),
  ), 'fictif.csv');
  assert.ok(r.erreurs.some((e) => /HMFICTIF04 sans ligne « Payout »/.test(e)));
  assert.ok(r.erreurs.some((e) => /HMFICTIF05 illisible/.test(e)));
  assert.ok(r.erreurs.some((e) => /HMFICTIF06 : Revenus bruts − frais ≠ Montant/.test(e)));
  assert.ok(r.erreurs.some((e) => /G-FICTIF3 du 2031-04-06 : 100\.00 € versés, 0\.00 € lus/.test(e)));
  assert.deepEqual(r.lignes.map((l) => l.ref), [null]);
  assert.match(lireReleveAirbnb('Date,Type\n', 'vide.csv').erreurs[0], /colonne\(s\) introuvable\(s\)/);
});

test('D348 : export sans « Code de référence » sur les Payout (autre profil) : versement repéré par sa ligne, Σ des lignes = versé', () => {
  const r = lireReleveAirbnb(csv(
    payout('02/02/2031', '', '163.00'),
    resa('02/02/2031', 'HMFICTIF01', '01/30/2031', '02/01/2031', LOGEMENT, '163.00', '37,00', '200.00'),
    payout('01/20/2031', '', '80.00'),
    resa('01/20/2031', 'HMFICTIF05', '01/18/2031', '01/19/2031', LOGEMENT, '80.00', '20,00', '100.00'),
  ), 'fictif.csv');
  assert.deepEqual(r.erreurs, []);
  assert.equal(r.versements.length, 2);
  assert.equal(new Set(r.versements.map((v) => v.ref)).size, 2, 'deux versements distincts');
  assert.deepEqual(r.versements.map((v) => [v.date, v.centimes]), [['2031-02-02', 16300], ['2031-01-20', 8000]]);
  assert.equal(r.lignes[0].ref, r.versements[0].ref); assert.equal(r.lignes[1].ref, r.versements[1].ref);
  const faux = lireReleveAirbnb(csv(payout('02/02/2031', '', '163.01'), resa('02/02/2031', 'HMFICTIF01', '01/30/2031', '02/01/2031', LOGEMENT, '163.00', '37,00', '200.00')), 'fictif.csv');
  assert.equal(faux.erreurs.length, 1, 'somme fausse toujours refusée');
});
