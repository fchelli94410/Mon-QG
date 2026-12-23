// 26/11 : adresse de rangement (api/_boite.js) : où va chaque document que Franck s'envoie
import test from 'node:test';
import assert from 'node:assert/strict';
import { destination, nomDoc, objetDe, dateDoc, commentaireDe, ADRESSE_RE } from '../api/_boite.js';
import { MOI, RANGER, alias } from './aide-adresses.js';

const J = '2026-11-23';
test('adresses reconnues', () => {
  assert.ok(ADRESSE_RE.test(RANGER));
  assert.ok(ADRESSE_RE.test(alias('justif').toUpperCase().replace('+JUSTIF', '+justif')));
  assert.ok(!ADRESSE_RE.test(MOI));
});
test('« LMNP Saint-Maurice » : ticket IKEA → LMNP26/Saint-Maurice', () => {
  const d = destination('LMNP Saint-Maurice', 'IKEA ticket de caisse', J);
  assert.equal(d.entite, 'Saint-Maurice');
  assert.match(d.dossier, /LMNP26\/Saint-Maurice$/);
});
test('« Repas S. Mirault - Panda Services FCI » → frais FCI du mois (FRAIS 2026/1126)', () => {
  const d = destination('Repas S. Mirault - Panda Services FCI', 'Le Set Gourmand addition', J);
  assert.equal(d.entite, 'FCI');
  assert.match(d.dossier, /FRAIS 2026\/1126$/);
});
test('« lettre BRED perso » → Perso, Banque et crédits', () => {
  assert.match(destination('lettre BRED perso', 'BRED Banque Populaire', J).dossier, /32 - Banque et crédits$/);
});
test('lettre de la banque de FCI → 215 - Banque ; courrier Chelsy → 225 - Correspondances', () => {
  assert.match(destination('fci courrier banque', '', J).dossier, /215 - Banque$/);
  assert.match(destination('chelsy', 'convocation assemblée', J).dossier, /225 - Correspondances$/);
});
test('rien dans le commentaire mais « FCI » dans le document → FCI ; rien du tout → À classer', () => {
  assert.equal(destination('', 'Facture SARL FCI 144 rue Maréchal Leclerc', J).entite, 'FCI');
  const d = destination('', 'Facture boulangerie', J);
  assert.equal(d.entite, null);
  assert.equal(d.dossier, '00 - Claude/À classer');
});
test('société en contrôle → son dossier Administratif', () => {
  assert.match(destination('othenys', '', J).dossier, /131\.Othenys \(SAS\)\/Administratif$/);
});
test('nom selon la règle : date - émetteur - objet - montant - entité', () => {
  const objet = objetDe('LMNP Saint-Maurice - four et micro-ondes', {});
  assert.equal(objet, 'Four et micro-ondes');
  assert.equal(nomDoc({ jour: J, emetteur: 'IKEA', objet, montant: '349.90', entite: 'Saint-Maurice', ext: '.jpg' }), '2026-11-23 - IKEA - Four et micro-ondes - 349,90 EUR - Saint-Maurice.jpg'); // 06/12 (COL19) : « 12,34 EUR », nom unique
});
test('date lue dans le document, sinon jour d’envoi', () => {
  assert.equal(dateDoc({ date: '21/11/2026' }, '2026-11-26T10:00:00Z'), '2026-11-21');
  assert.equal(dateDoc({}, '2026-11-26T10:00:00Z'), '2026-11-26');
});
test('mot de Franck sans signature ni transfert (essai du 26/11)', () => {
  assert.equal(commentaireDe('TR: ikea saint maurice', 'Sincères Salutations. Franck CHELLI De : Franck Chelli Envoyé : jeudi'), 'ikea saint maurice');
  assert.equal(commentaireDe('[Scan] 2026-11-26 14:30', 'LMNP Arles facture plombier -- Envoyé avec Genius Scan'), 'LMNP Arles facture plombier');
});
