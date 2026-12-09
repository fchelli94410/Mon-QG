// IND1 (C88, relecture du 09/12) : non-régression des motifs sortis du code vers config/ (boites.json › rangement,
// tri.json › sitesReponse). Avec les réglages RÉELS de config/, la nature d'une pièce, sa destination et le site d'un
// organisme donnent exactement le même résultat que l'ancien code (valeurs attendues relevées en lançant l'ancien code du
// commit 67d0d3ff sur chaque cas, le 09/12). Cas né de la relecture : « \b » écrit seul en JSON devenait un retour arrière,
// « SG » n'était plus une banque.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nature, destination, motifReglage } from '../api/_boite.js';
import { SITES, siteDeMail, siteDeAttente, ordreSites } from '../api/_coeur/sites.js';

const NATURES = [['Courrier SG', 'banque'], ['releve SG', 'banque'], ['lettre BRED perso', 'banque'], ['prélèvement LCL', 'banque'],
  ['Crédit Agricole échéance', 'banque'], ['Société Générale', 'banque'], ['relevé N26', 'banque'], ['bunq', 'banque'],
  ['avis Urssaf majoration', 'impots'], ['attestation AXA', 'assurance'], ['AG2R La Mondiale', 'assurance'], ['ticket Uber', 'frais'],
  ['course Bolt', 'frais'], ['billet SNCF', 'frais'], ['IKEA', 'frais'], ['commande Amazon', 'frais'], ['Leroy Merlin', 'frais'],
  ['Brico Dépôt', 'frais'], ['RIB', 'banque'], ['prêt immobilier', 'banque'], ['taxe foncière', 'impots'], ['mutuelle santé', 'assurance'],
  ['repas client', 'frais'], ['lettre de la mairie', 'courrier'], ['Sgt Pepper', 'courrier'], ['VSG audit', 'courrier'], ['urssaf facture', 'impots']];
const DESTINATIONS = [['airbnb juin', 'LMNP'], ['Booking', 'LMNP'], ['location été', 'LMNP'], ['lmnp', 'LMNP'], ['facture plombier', null]];
const MAILS = [['x@ag2rlamondiale.fr', 'AG2R'], ['no-reply@urssaf.fr', 'l’Urssaf'], ['info@caf.fr', 'la CAF'],
  ['ne-pas-repondre@dgfip.finances.gouv.fr', 'impots.gouv'], ['robot@antai.gouv.fr', 'l’ANTAI'], ['ami@gmail.com', null]];
const ATTENTES = [[{ contact: 'AG2R', objet: 'remboursement CAF' }, 'AG2R'], [{ contact: 'Urssaf', objet: 'majoration' }, 'l’Urssaf'],
  [{ contact: 'Urssaf', objet: 'majoration taxe' }, 'impots.gouv'], [{ contact: '', objet: 'amende antai urssaf' }, 'l’Urssaf'],
  [{ contact: 'CAF', objet: 'ag2r' }, 'AG2R'], [{ destinataires: ['a@urssaf.fr'], contact: '', objet: 'caf' }, 'la CAF'], [{ contact: 'Mme X', objet: 'devis' }, null]];

test('IND1 non-régression : nature d’une pièce identique à l’ancien code (réglages réels, 27 cas)', () => {
  assert.deepEqual(NATURES.map(([t]) => [t, nature(t)]), NATURES);
});

test('IND1 non-régression : destination « location » identique à l’ancien code (plateformes du réglage)', () => {
  assert.deepEqual(DESTINATIONS.map(([t]) => [t, (destination(t, '', '2026-03-01') || {}).entite ?? null]), DESTINATIONS);
});

test('IND1 non-régression : sites des organismes, même ordre et mêmes réponses que l’ancien code (13 cas)', () => {
  assert.deepEqual(SITES.map((s) => s.nom), ['impots.gouv', 'Ameli', 'AG2R', 'la CAF', 'l’Urssaf', 'l’ANTAI']);
  assert.deepEqual(MAILS.map(([m]) => [m, (siteDeMail(m) || {}).nom || null]), MAILS);
  assert.deepEqual(ATTENTES.map(([a]) => [a, (siteDeAttente(a) || {}).nom || null]), ATTENTES);
});

test('IND1 : organisme du réglage sans « avant » : placé avant les organismes communs', () => {
  const c = [{ nom: 'A', url: 'u', adr: /a/, mots: /a/ }, { nom: 'B', url: 'u', adr: /b/, mots: /b/ }];
  const r = [{ nom: 'X', url: 'u', adr: /x/, mots: /x/ }, { nom: 'Y', avant: 'B', url: 'u', adr: /y/, mots: /y/ }, { nom: 'Z', url: 'u', adr: 'pas une expression', mots: /z/ }];
  assert.deepEqual(ordreSites(c, r).map((s) => s.nom), ['X', 'A', 'Y', 'B']);
  assert.ok(ordreSites(c, r).every((s) => !('avant' in s)));
});

test('IND1 : motif illisible du réglage écarté avec un avertissement sans sa valeur ; casse ignorée', (t) => {
  const avert = t.mock.method(console, 'warn', () => {});
  assert.equal(motifReglage('ab(c', 'motsLocation'), null);
  assert.equal(avert.mock.callCount(), 1);
  assert.ok(!String(avert.mock.calls[0].arguments[0]).includes('ab(c'), 'la valeur n’est pas affichée');
  assert.equal(motifReglage('', 'x'), null);
  assert.equal(motifReglage('a|b', 'x'), 'a|b');
  assert.equal(nature('COURRIER SG'), 'banque', 'majuscules');
});
