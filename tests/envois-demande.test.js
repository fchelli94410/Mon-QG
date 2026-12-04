// 04/12 (décision de Franck) : un mail envoyé sans question ni demande ne crée jamais de relance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { demandeDansEnvoi } from '../api/_tri_envois.js';

const m = (bodyPreview, subject = 'Objet') => ({ subject, bodyPreview });

test('info ou merci seuls : pas de demande (pas de relance)', () => {
  assert.equal(demandeDansEnvoi(m('Bonjour Kimberly,\r\nPour info, la fuite du radiateur n’est pas revenue.\r\nBonne journée\r\nFranck')), false);
  assert.equal(demandeDansEnvoi(m('Merci pour la correction, c’est noté.\r\nSincères salutations.')), false);
});

test('question ou vraie demande : demande vue', () => {
  assert.equal(demandeDansEnvoi(m('Bonjour Vanessa,\r\nPouvez-vous me confirmer que le compte 706500 est bien à 23 893,32 € ?')), true);
  assert.equal(demandeDansEnvoi(m('Merci de m’envoyer la facture originale.')), true);
  assert.equal(demandeDansEnvoi(m('Je reste dans l’attente de votre retour.')), true);
  assert.equal(demandeDansEnvoi(m('Voici le document.', 'Devis reçu ?')), true);
});

test('la question du mail cité en dessous ne compte pas', () => {
  assert.equal(demandeDansEnvoi(m('Ok merci, c’est noté.\r\nFranck\r\nDe : Vanessa\r\nEnvoyé : mardi\r\nPouvez-vous me renvoyer le document ?')), false);
});
