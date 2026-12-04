import test from 'node:test';
import assert from 'node:assert/strict';
import { echangesAvec, CONSIGNE_ECHANGES } from '../api/_echanges.js';

const m = (de, a, date, sujet, extrait, extra = {}) => ({ from: { emailAddress: { address: de } }, toRecipients: [{ emailAddress: { address: a } }], receivedDateTime: date, subject: sujet, bodyPreview: extrait, ...extra });

test('brouillon : les échanges passés avec le destinataire sont montrés, la question de Fideliance sur les 240 € en tête', () => {
  const l = echangesAvec([
    m('fchelli@altedis.com', 'v.soubrier@crowe-fideliance.fr', '2026-10-22T13:44:00Z', 'FCI et Chelsy Invest – documents manquants', 'Il me manque quelques documents juridiques'),
    m('v.soubrier@crowe-fideliance.fr', 'fchelli@altedis.com', '2026-04-16T13:41:00Z', 'RE: perso lmnp fci chelsy i', 'où sont passés les 240e de delta pour le notaire svp ?'),
    m('autre@exemple.fr', 'fchelli@altedis.com', '2026-11-01T10:00:00Z', 'Sans rapport', 'x'),
    m('fchelli@altedis.com', 'v.soubrier@crowe-fideliance.fr', '2026-12-04T10:00:00Z', 'Brouillon', 'y', { isDraft: true })
  ], 'V.Soubrier@crowe-fideliance.fr');
  assert.equal(l.length, 2);
  assert.deepEqual(l.map((e) => e.sens), ['envoyé', 'reçu']);
  assert.equal(l[0].date, '2026-10-22');
  assert.match(l[1].extrait, /240e de delta/);
});

test('brouillon : en copie compte aussi, sans adresse rien, extrait court', () => {
  const cc = { ...m('fchelli@altedis.com', 'x@y.fr', '2026-01-01T00:00:00Z', 's', 'z'.repeat(500)), ccRecipients: [{ emailAddress: { address: 'v@f.fr' } }] };
  const l = echangesAvec([cc], 'v@f.fr');
  assert.equal(l.length, 1);
  assert.equal(l[0].extrait.length, 300);
  assert.deepEqual(echangesAvec([cc], ''), []);
});

test('brouillon : la consigne oblige à corriger avant d’en parler à Franck', () => {
  assert.match(CONSIGNE_ECHANGES, /déjà été demandé/);
  assert.match(CONSIGNE_ECHANGES, /destinataire lui-même qui a posé la question/);
});
