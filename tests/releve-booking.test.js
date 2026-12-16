// Lecteur du relevé de versements Booking (preuve des loyers du registre LMNP). Données FICTIVES (2031, noms inventés).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireReleveBooking } from '../api/_compta_releve_booking.js';

const TETE = "Type/Type de transaction,Libellé de relevé,Numéro de référence,Date d'arrivée,Date de départ,Date d'émission,Statut de la réservation,Hébergements,Nuitées,Identifiant de l’établissement,Nom de l'établissement,Identifiant juridique,Dénomination sociale,Pays,Type de versement,Montant brut,Taxe de séjour,Commission,% de commission,Frais de service de paiement,Frais de service de paiement (%),TVA,Taxes,Montant de la transaction,Devise de la transaction,Taux de change,Montant payable,Montant du versement,Devise de versement,Date du versement,Fréquence de versement,Compte bancaire,Prestataire de paiement";
const payout = (ref, etab, montant, date) => `(Payout),${ref},-,-,-,-,-,-,-,${etab},"Gîte Imaginaire",111,"Personne Fictive",France,Net,-,-,-,-,-,-,-,-,-,-,-,${montant},${montant},EUR,${date},Hebdomadaires,*0000,Booking.com B.V.`;
const resa = (ref, num, arr, dep, etab, brut, taxe, com, frais, payable, date, statut = 'OK') => `Réservation,${ref},${num},${arr},${dep},${dep},${statut},1,2,${etab},"Gîte Imaginaire",111,"Personne Fictive",France,Net,${brut},${taxe},${com},17.00%,${frais},1.40%,0.00,0.00,${payable},EUR,1.00,${payable},-,EUR,${date},Hebdomadaires,*0000,Booking.com B.V.`;
const csv = (...l) => [TETE, ...l].join('\n') + '\n';

test('loyer = brut + taxe de séjour, retenues = commission + frais, mois du départ, ref du versement', () => {
  const r = lireReleveBooking(csv(
    payout('REFAAA', '900001', '300.00', '2031-02-03'),
    resa('REFAAA', '7001', '2031-01-29', '2031-02-01', '900001', '380.00', '-20.00', '-55.00', '-5.00', '300.00', '2031-02-03'),
  ), 'fictif.csv');
  assert.deepEqual(r.erreurs, []);
  assert.deepEqual(r.versements, [{ ref: 'REFAAA', date: '2031-02-03', centimes: 30000 }]);
  assert.deepEqual(r.lignes, [{ cleBien: '900001', mois: '2031-02', loyer: 36000, retenues: 6000, ref: 'REFAAA', numero: '7001' }]);
});

test('Σ des réservations d\'un versement = montant du versement (sinon erreur)', () => {
  const lignes = [
    payout('REFBBB', '900002', '250.50', '2031-03-10'),
    resa('REFBBB', '7002', '2031-03-01', '2031-03-03', '900002', '120.00', '-', '-20.40', '-1.68', '97.92', '2031-03-10'),
    resa('REFBBB', '7003', '2031-03-05', '2031-03-08', '900002', '190.00', '-4.00', '-31.62', '-1.80', '152.58', '2031-03-10'),
  ];
  const r = lireReleveBooking(csv(...lignes), 'fictif.csv');
  assert.deepEqual(r.erreurs, []);
  const somme = r.lignes.filter((l) => l.ref === 'REFBBB').reduce((s, l) => s + l.loyer - l.retenues, 0);
  assert.equal(somme, r.versements[0].centimes);
  // Versement faux d'un centime : l'écart est signalé
  const faux = lireReleveBooking(csv(payout('REFBBB', '900002', '250.51', '2031-03-10'), ...lignes.slice(1)), 'fictif.csv');
  assert.equal(faux.erreurs.length, 1);
  assert.match(faux.erreurs[0], /250\.51 € versés, 250\.50 € lus/);
});

test('ajustement de commission et dépôt de garantie : hors loyer, mais comptés pour tomber juste', () => {
  const r = lireReleveBooking(csv(
    payout('REFCCC', '900003', '394.00', '2031-04-02'),
    resa('REFCCC', '7004', '2031-03-28', '2031-03-30', '900003', '120.00', '-', '-20.00', '-1.00', '99.00', '2031-04-02'),
    'Ajustement de la commission,REFCCC,7005,-,-,-,-,-,-,900003,"Gîte Imaginaire",111,"Personne Fictive",France,-,-5.00,-,-,-,-,-,-,-,-5.00,EUR,1.00,-5.00,-,EUR,2031-04-02,Hebdomadaires,*0000,Booking.com B.V.',
    'Dépôt de garantie,REFCCC,7006,2031-03-28,2031-03-30,2031-04-01,OK,1,2,900003,"Gîte Imaginaire",111,"Personne Fictive",France,-,300.00,-,-,-,-,-,0.00,0.00,300.00,EUR,1.00,300.00,-,EUR,2031-04-02,Hebdomadaires,*0000,Booking.com B.V.',
  ), 'fictif.csv');
  assert.deepEqual(r.erreurs, []);
  assert.equal(r.lignes.length, 1);
  assert.deepEqual(r.autres.map((a) => [a.nature, a.centimes]), [['ajustement de commission', -500], ['dépôt de garantie', 30000]]);
});

test('rien deviné : montant illisible, type inconnu, colonne absente → erreurs, aucune ligne inventée', () => {
  const r = lireReleveBooking(csv(
    payout('REFDDD', '900004', '100.00', '2031-05-02'),
    resa('REFDDD', '7007', '2031-04-28', '2031-04-30', '900004', 'douze', '-', '-20.00', '-1.00', '100.00', '2031-05-02'),
    'Bonus mystère,REFDDD,7008,-,-,-,-,-,-,900004,"Gîte",111,"P",France,-,1.00,-,-,-,-,-,-,-,1.00,EUR,1.00,1.00,-,EUR,2031-05-02,Hebdomadaires,*0000,Booking.com B.V.',
  ), 'fictif.csv');
  assert.equal(r.lignes.length, 0);
  assert.ok(r.erreurs.some((e) => /réservation 7007 illisible/.test(e)));
  assert.ok(r.erreurs.some((e) => /type de ligne inconnu « Bonus mystère »/.test(e)));
  const sansCol = lireReleveBooking('Type,Montant\nRéservation,1\n', 'vide.csv');
  assert.match(sansCol.erreurs[0], /colonne\(s\) introuvable\(s\)/);
});
