// D228 : demandes du robot du PC vers « À toi de faire ».
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { causeDe, demandeDuRobot, envoyerDemande, messageDemande, preveneur, cloreDemande } from '../pc/a-toi-qg.mjs';
import { attente, validationTelephone } from '../pc/seance.mjs';
import { opAToi } from '../api/_a_toi_op.js';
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
  assert.match(mdp.quoi, /mot de passe de Mon site/); assert.equal(validerDemande(mdp).length, 0); assert.ok(CAUSES.includes('mot_de_passe_refuse'));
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
test('D228 : le serveur accepte la demande du robot, l’alerte part si geste en direct, refuse une copie', async () => {
  const { prive, publique } = nouvellePaire(), base = new Map(), alertes = [];
  const route = async (url, o) => {
    let r = null;
    await opAToi({ method: 'POST', headers: {}, body: JSON.parse(o.body) }, {}, { send: (_, status, b) => { r = { status, b }; }, lire: async (k) => base.get(k) ?? null, ecrire: async (k, v) => { base.set(k, v); },
      env: { QG_PC_CLE: publique }, session: () => false, notifier: async () => { alertes.push(1); return { ok: true }; } });
    return { ok: r.status === 200, status: r.status, json: async () => r.b, o };
  };
  let copie = null;
  const fetch = async (u, o) => { copie = o; return route(u, o); };
  const demande = demandeDuRobot({ site: BANQUE, raison: 'telephone', depuis, enDirect: true });
  assert.deepEqual(await envoyerDemande({ cle: prive, demande, fetch }), { etat: 'envoyée' }); assert.equal(alertes.length, 1);
  assert.equal((await route('', copie)).status, 401, 'rejeu refusé');
  assert.equal((await envoyerDemande({ cle: nouvellePaire().prive, demande, fetch })).etat, 'pas envoyée', 'autre clé refusée');
  // D280 : geste fait = demande close ; inconnue ou déjà close = 404 ; autre clé refusée
  const plusTard = Date.now() + 1000;
  assert.equal((await cloreDemande({ cle: nouvellePaire().prive, sujet: demande.sujet, fetch, maintenant: plusTard })).etat, 'pas close');
  assert.equal((await cloreDemande({ cle: prive, sujet: demande.sujet, fetch, maintenant: plusTard })).etat, 'close');
  assert.equal(base.get('atoi:demandes')[0].statut, 'faite');
  assert.equal((await cloreDemande({ cle: prive, sujet: demande.sujet, fetch, maintenant: plusTard + 1 })).etat, 'déjà close');
});
test('D228 : geste déjà demandé en direct pas redemandé à l’arrêt ; attente du téléphone = demande, sans la retarder', async () => {
  const envois = [], journal = [], fichier = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'atoi-')), 'o.json');
  const prevenir = preveneur({ cle: 'x', site: BANQUE, log: (t) => journal.push(t), fichier, envoyer: async ({ demande }) => { envois.push(demande); return { etat: demande ? 'envoyée' : 'rien à demander' }; } });
  attente.prevenir = prevenir;
  const page = { waitForTimeout: async () => {} };
  assert.equal(await validationTelephone(page, async () => true, Date.now() + 1000), true); assert.equal(envois.length, 0, 'déjà connecté : rien demandé');
  let n = 0;
  assert.equal(await validationTelephone(page, async () => ++n > 3, Date.now() + 1000), true);
  attente.prevenir = null;
  assert.equal(envois.length, 1); assert.equal(envois[0].enDirect, true); assert.equal(envois[0].cause, 'validation_telephone');
  await prevenir('code', { depuis }); assert.equal(envois.length, 1);
  await prevenir('refuse', { depuis }); assert.equal(envois.length, 2); assert.equal(envois[1].cause, 'mot_de_passe_refuse');
  assert.match(journal.join(), /À toi de faire : demande envoyée/);
});
test('D280 : sujets gardés jusqu’à la clôture ; panne = rattrapée à la connexion suivante ; demande en cours attendue avant', async () => {
  const fichier = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'atoi-')), 'o.json'), ordre = [];
  let etat = 'pas close';
  const o = { cle: 'x', log: () => {}, fichier, envoyer: async () => { await new Promise((r) => setTimeout(r, 20)); ordre.push('demande'); return { etat: 'envoyée' }; }, fermer: async ({ sujet }) => { ordre.push(sujet); return { etat }; } };
  const lu = () => JSON.parse(fs.readFileSync(fichier, 'utf8'));
  const p = preveneur({ ...o, site: BANQUE }); p('telephone', { enDirect: true, depuis }); await preveneur({ ...o, site: SITE })('captcha', { depuis });
  ordre.length = 0; await p.clore();
  const sujet = 'site:banque:validation_telephone:2026-12-15:direct';
  assert.equal(ordre.at(-1), sujet); assert.deepEqual(lu().banque, [sujet], 'panne : gardé');
  etat = 'close'; await preveneur({ ...o, site: BANQUE }).clore();
  assert.equal(lu().banque, undefined); assert.equal(lu().site.length, 1, 'autre site pas touché');
});
