// D228 : demandes du robot du PC vers « À toi de faire ».
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { causeDe, demandeDuRobot, envoyerDemande, messageDemande } from '../pc/a-toi-qg.mjs';
import { nouvellePaire } from '../pc/cle-pc.mjs';
import { CAUSES, validerDemande, texteDemande } from '../api/_a_toi.js';

const BANQUE = { id: 'banque', nom: 'Ma banque', telephone: true }, SITE = { id: 'site', nom: 'Mon site' }, depuis = '2026-12-15T10:00:00.000Z';

test('D228 : seulement les gestes que l’utilisateur seul peut faire', () => {
  assert.equal(causeDe('code', BANQUE), 'validation_telephone'); assert.equal(causeDe('code', SITE), 'sms'); assert.equal(causeDe('captcha', BANQUE), 'captcha'); assert.equal(causeDe('refuse', BANQUE), 'mot_de_passe_refuse');
  for (const raison of ['page', 'absent', 'temps', '']) assert.equal(demandeDuRobot({ site: SITE, raison, depuis }), null, raison);
});
test('D228 : demande acceptée par les règles de COL24, 3 lignes ; même blocage = même sujet', () => {
  for (const [site, raison] of [[BANQUE, 'code'], [SITE, 'code'], [SITE, 'captcha']]) for (const enDirect of [true, false]) {
    const d = demandeDuRobot({ site, raison, depuis, enDirect });
    assert.deepEqual(validerDemande(d), []); assert.ok(texteDemande(d).split('\n').length <= 3); assert.ok(d.quoi.includes(site.nom)); assert.equal(d.enDirect, enDirect);
  }
  const mdp = demandeDuRobot({ site: SITE, raison: 'refuse', depuis });
  assert.match(mdp.quoi, /mot de passe de Mon site/); assert.equal(validerDemande(mdp).length, CAUSES.includes('mot_de_passe_refuse') ? 0 : 1, 'seul défaut possible : cause pas encore dans la liste du serveur');
  const s = (o) => demandeDuRobot({ site: SITE, raison: 'captcha', depuis, ...o }).sujet;
  assert.equal(s({}), s({})); assert.notEqual(s({}), s({ enDirect: true })); assert.notEqual(s({}), s({ depuis: '2026-12-20T10:00:00.000Z' }));
});
test('D228 : envoi signé, clé jamais envoyée ; refus, panne ou clé absente n’arrêtent jamais le robot', async () => {
  const { prive, publique } = nouvellePaire(), demande = demandeDuRobot({ site: BANQUE, raison: 'code', depuis, enDirect: true });
  let vu = null;
  const rep = (status, b = {}) => async (url, o) => { vu = { url, ...o }; return { ok: status === 200, status, json: async () => b }; };
  assert.deepEqual(await envoyerDemande({ cle: prive, demande, fetch: rep(200) }), { etat: 'envoyée' });
  const corps = JSON.parse(vu.body);
  assert.equal(corps.action, 'demande'); assert.deepEqual(corps.demande, demande); assert.ok(corps.pc.sig && corps.pc.nonce && corps.pc.ts); assert.ok(!vu.body.includes(prive));
  const pub = crypto.createPublicKey({ key: Buffer.from(publique, 'base64'), format: 'der', type: 'spki' });
  const bon = (d) => crypto.verify(null, Buffer.from(messageDemande(d, corps.pc.ts, corps.pc.nonce)), pub, Buffer.from(corps.pc.sig, 'base64url'));
  assert.equal(bon(demande), true);
  for (const k of Object.keys(demande)) assert.equal(bon({ ...demande, [k]: k === 'enDirect' ? false : k === 'voies' ? [] : k === 'minutes' ? 9 : 'changé' }), false, `${k} changé après signature`);
  assert.equal((await envoyerDemande({ cle: prive, demande, fetch: rep(409) })).etat, 'déjà demandée');
  assert.deepEqual(await envoyerDemande({ cle: prive, demande, fetch: rep(401, { erreur: 'non' }) }), { etat: 'pas envoyée', raison: 'non' });
  assert.match((await envoyerDemande({ cle: prive, demande, fetch: async () => { throw new Error('x'); } })).raison, /injoignable/);
  vu = null;
  assert.equal((await envoyerDemande({ cle: null, demande, fetch: rep(200) })).etat, 'pas envoyée');
  assert.equal((await envoyerDemande({ cle: prive, demande: null, fetch: rep(200) })).etat, 'rien à demander');
  assert.equal((await envoyerDemande({ cle: prive, demande: { ...demande, cause: 'autre' }, fetch: rep(200) })).etat, 'pas envoyée');
  assert.equal(vu, null, 'rien envoyé');
});
