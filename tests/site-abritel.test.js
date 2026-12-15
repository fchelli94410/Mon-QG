// D217 : versements Abritel lus dans le tableau affiché (structure relevée le 15/12/2026, noms inventés)
import test from 'node:test';
import assert from 'node:assert/strict';
import { versementsLus, csvVersements } from '../pc/site-abritel.mjs';
import { lienPermis } from '../pc/sites.mjs';

const LIGNES = [
  ['', '', 'Date de versement', 'Numéro de référence', 'Nom de compte', 'Montant du dépôt de garantie', ''],
  ['', '', '6 avr. 2026', 'ref-1', '****1111', '1\u202f049,53 €', ''],
  ['N° de l’hébergement Numéro de la réservation 111 HA-AAA Alice 1 049,53 €'],
  ['', 'N° de l’hébergement', 'Numéro de la réservation', 'Nom du voyageur', 'Montant du dépôt de garantie', ''],
  ['', '111', 'HA-AAA', 'Alice', '1\u202f049,53 €', ''],
  ['', '', '1 janv. 2026', 'ref-2', 'BANQUE 2222', '300,00 €', ''],
  ['', '222', 'HA-BBB', 'Bob "B"', '100,00 €', ''],
  ['', '222', 'HA-CCC', 'Carla', '200,00 €', ''],
];
test('D217 : chaque réservation est rattachée à SON versement, montants recopiés tels quels', () => {
  const v = versementsLus(LIGNES);
  assert.deepEqual(v.map((x) => [x.date, x.reservation, x.montant, x.total, x.compte]), [['6 avr. 2026', 'HA-AAA', '1 049,53 €', '1 049,53 €', '****1111'], ['1 janv. 2026', 'HA-BBB', '100,00 €', '300,00 €', 'BANQUE 2222'], ['1 janv. 2026', 'HA-CCC', '200,00 €', '300,00 €', 'BANQUE 2222']]);
  const t = csvVersements(v);
  assert.equal(t.trim().split('\n').length, 4); assert.match(t, /"Bob ""B"""/);
  assert.deepEqual(versementsLus([['', '222', 'HA-CCC', 'Carla', '200,00 €']]), [], 'réservation sans versement : jamais devinée');
});
test('D217 : ni impression ni CSV cliqués par la collecte ; « Télécharger le fichier » oui', () => {
  for (const t of ['Print PDF', 'Imprimer', 'Download CSV']) assert.equal(lienPermis({ texte: t }), false, t);
  assert.equal(lienPermis({ texte: 'Télécharger le fichier', href: '/p/opr/incomereports/x/regulatory-report-2025.pdf' }), true);
});
