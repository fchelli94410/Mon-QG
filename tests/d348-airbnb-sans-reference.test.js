// D348 (16/12/2026) : export Airbnb « Montant payé » d'un autre profil (Payout sans « Code de référence ») : chaque versement est lu,
// rattaché au bien par l'annonce (colonne Logement), et le crédit Airbnb du compte qui le reçoit est expliqué au centime dans la fenêtre
// du versement. Rien de deviné : une réservation dont brut − frais ≠ montant reste une erreur. Données FICTIVES (2031).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireReleveAirbnb } from '../api/_compta_releve_airbnb.js';
const { normaliserReleves } = await import('../api/_compta_releves.js');
const { jugerEntreesLMNP } = await import('../api/_lmnp_entrees.js');

const TETE = 'Date,Arrivée au plus tard le,Type,Code de confirmation,Statut de la réservation,Date de réservation,Date de début,Date de fin,Nuits,Voyageur,Numéro à contacter,Adultes,Enfants,Bébés,Logement,Détails,Code de référence,Devise,Montant,Versé,Frais de service,Frais de Versement sur carte bancaire,Frais de ménage,Frais pour le linge de maison,Revenus bruts,Taxes reversées par Airbnb,Année des revenus';
const LOG = 'Loft Imaginaire • Centre';
const payout = (d, v) => `${d},,Payout,,,,,,,,,,,,,"Transfert vers X, IBAN 0000 (EUR)",,EUR,,${v},,,,,,,`;
const resa = (d, code, deb, fin, m, f, b) => `${d},,Réservation,${code},Passé,${deb},${deb},${fin},2,(retiré),,2,0,0,${LOG},,,EUR,${m},,"${f}",,50.00,0.00,${b},"5,00",2031`;
const resol = (d, code, m) => `${d},,Versement de résolution,${code},,,01/27/2031,02/05/2031,,(retiré),,,,,${LOG},Versement concernant la résolution 1,,EUR,${m},,,,,,${m},,2031`;
const csv = [TETE, payout('02/09/2031', '60.00'), resol('02/09/2031', 'HMFICT01', '60.00'), payout('01/23/2031', '287.30'), resa('01/23/2031', 'HMFICT02', '01/22/2031', '01/27/2031', '287.30', '52,70', '340.00')].join('\n') + '\n';
const biens = [{ id: 'arl', nom: 'Arles', nuits: {} }, { id: 'cbv', nom: 'Courbevoie', nuits: { airbnb: ['Autre annonce'] } }];
const regles = { versements: { airbnb: { type: 'logement', biens: { arl: [LOG] } } } }; // annonce rattachée pour les versements seulement (pas les nuits)

test('BLOQUANT D348 : Payout sans référence lu, rattaché au bien par l\'annonce, crédit Airbnb expliqué au centime', () => {
  const r = lireReleveAirbnb(csv, 'arles.csv');
  assert.deepEqual(r.erreurs, []);
  const rel = normaliserReleves({ lus: { airbnb: [{ nom: 'arles.csv', res: r }] }, biens, regles });
  assert.deepEqual(rel.versements.map((v) => v.centimes).sort(), [28730, 6000]);
  assert.ok(rel.lignes.every((l) => l.bien === 'Arles'));
  const e = (date, montant, libelle = 'Virement Airbnb Payments Luxembourg SA / G-FICTIF') => ({ compte: 'Crédit Agricole', date, montant, libelle, sens: 'credit' });
  const j = jugerEntreesLMNP({ entrees: [e('2031-01-26', 287.3), e('2031-02-09', 60)], releves: rel });
  assert.deepEqual(j.lignes.map((l) => l.statut), ['classée', 'classée']);
  assert.notEqual(jugerEntreesLMNP({ entrees: [e('2031-01-26', 287.31)], releves: rel }).lignes[0].statut, 'classée', 'autre montant');
  assert.notEqual(jugerEntreesLMNP({ entrees: [e('2031-02-20', 287.3)], releves: rel }).lignes[0].statut, 'classée', 'hors fenêtre');
});

test('BLOQUANT D348 : brut − frais ≠ montant (2 centimes ; 1 centime = arrondi accepté sous conditions, D360) = erreur, versement non prouvé', () => {
  const r = lireReleveAirbnb([TETE, payout('03/12/2031', '46.46'), resa('03/12/2031', 'HMFICT03', '02/23/2031', '03/20/2031', '46.46', '8,52', '55.00')].join('\n') + '\n', 'arles.csv');
  assert.equal(r.erreurs.length, 2);
});

test('BLOQUANT D348 : même identifiant de transaction bunq (FR/EN) le jour d\'arrêté partagé = une seule opération', async () => {
  const { dedoublonner } = await import('../robots/pointage.mjs');
  const op = (libelle, releve, du, au) => ({ compte: 'bunq Montevrain', date: '2031-10-27', montant: 1469.93, sens: 'credit', libelle, releve, releveDu: du, releveAu: au });
  const r = dedoublonner([
    op('M X Transaction ID: +KVIOFICTIF123TE Loyer / FR76', 'A.pdf', '2031-07-01', '2031-10-27'),
    op('M X ID de transaction : +KVIOFICTIF123TE / FR76', 'B.pdf', '2031-10-27', '2031-12-16'),
  ]);
  assert.equal(r.length, 1);
  const deux = dedoublonner([
    op('M X Transaction ID: +KVIOFICTIF123TE / FR76', 'A.pdf', '2031-07-01', '2031-10-27'),
    op('M X ID de transaction : +KVIOFICTIF999TE / FR76', 'B.pdf', '2031-10-27', '2031-12-16'),
  ]);
  assert.equal(deux.length, 2, 'identifiants différents : deux opérations');
  const sansId = dedoublonner([op('IMMO - BALTARD Transaction ID: / FR76', 'A.pdf', '2031-07-01', '2031-10-27'), op('IMMO - BALTARD ID de transaction : / FR76', 'B.pdf', '2031-10-27', '2031-12-16')]);
  assert.equal(sansId.length, 2, 'sans identifiant lu : jour d\'arrêté partagé, rien fusionné (règle D346)');
});

test('BLOQUANT D348 : relevé cumulé (freq « cumul ») daté par son nom, pas par la période « 2026 » de sa fiche', async () => {
  process.env.ONEDRIVE_ALTEDIS = process.env.ONEDRIVE_ALTEDIS || '/nexistepas';
  const { cases } = await import('../api/_lmnp.js');
  const doc = { id: 'trfaux', nom: 'Relevé Banque Fictive', freq: 'cumul', mots: /banque fictive/i, ou: 'Banque Fictive' };
  const pFiche = { d: { an: 2031 }, p: { annee: 2031 } };
  const f = (j) => ({ nom: `${j} - Releve Banque Fictive compte (2031-01 au ${j}).pdf`, lien: 'x', pour: 'trfaux', parFiche: true, pFiche });
  const c = cases(doc, ['2031-10-26', '2031-11-15', '2031-12-05', '2031-12-13'].map(f), 2031, '2031-12-16')[0];
  assert.equal(c.etat, 'ok'); assert.equal(c.libelle, 'à jour au 13/12');
  assert.match(c.fichiers[0].nom, /^2031-12-13/);
});

test('BLOQUANT D348 (relecture) : le nom réel de l\'export (date devant) est lu par la config ; ref stable d\'un export à l\'autre', async () => {
  const fs = await import('node:fs');
  const cfg = JSON.parse(fs.readFileSync(new URL('../config/lmnp.json', import.meta.url), 'utf8'));
  const v = cfg.nuits.versements.airbnb, re = new RegExp(v.re, 'i');
  assert.ok(re.test('2031-12-16 - Airbnb - Montant payé - toutes dates (profil X) - Arles.csv'));
  assert.ok(re.test('Airbnb - Montant payé - toutes dates (export 2031-12-08).csv'));
  assert.ok(!new RegExp(v.sauf, 'i').test('2031-12-16 - Airbnb - Montant payé - toutes dates (profil X) - Arles.csv'));
  assert.ok(Array.isArray(v.biens.arles) && !cfg.biens.find((b) => b.id === 'arles').nuits.airbnb, 'Arles : versements seulement, compteur de nuits inchangé');
  const ancien = lireReleveAirbnb(csv, 'a.csv');
  const neuf = lireReleveAirbnb([TETE, payout('03/01/2031', '10.00'), resa('03/01/2031', 'HMFICT09', '02/27/2031', '02/28/2031', '10.00', '2,00', '12.00'), ...csv.trim().split('\n').slice(1)].join('\n') + '\n', 'b.csv');
  for (const x of ancien.versements) assert.ok(neuf.versements.some((y) => y.ref === x.ref && y.centimes === x.centimes), `même ref ${x.ref} dans l'export plus récent`);
});
