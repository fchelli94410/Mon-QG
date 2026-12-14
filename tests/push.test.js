// Point 34 (V4, 07/12/2026) : résumé du jour en notification sur le téléphone (notification web sans contenu, signée VAPID).
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { jetonVapid, nouvellesCles, notifierTelephones, adresseValide, texteNotification, opPush, CLE_ABONNEMENTS, CLE_VAPID, clesVapid } from '../api/_push.js';
import { nomSecret } from '../api/_secret.js';
import { ligneGardee } from '../api/_garde.js';
import { bilanNuit } from '../api/_bilan_nuit.js';

const memoire = (init = {}) => { const m = new Map(Object.entries(init)); return { m, lire: async (k) => m.get(k) ?? null, ecrire: async (k, v) => { m.set(k, v); } }; };
const APPLE = 'https://web.push.apple.com/QGabc123';

test('jeton VAPID : signé ES256, vérifiable avec la clé publique, audience = service, 12 h', () => {
  const { publique, prive } = nouvellesCles();
  const t = jetonVapid(APPLE, { prive, publique, sujet: 'https://mon-qg.vercel.app', maintenant: Date.parse('2026-12-08T05:00:00Z') });
  const [h, c, s] = t.split('.');
  const corps = JSON.parse(Buffer.from(c, 'base64url').toString());
  assert.equal(corps.aud, 'https://web.push.apple.com');
  assert.equal(corps.exp, Date.parse('2026-12-08T17:00:00Z') / 1000);
  const p = Buffer.from(publique, 'base64url');
  const cle = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: p.subarray(1, 33).toString('base64url'), y: p.subarray(33).toString('base64url') }, format: 'jwk' });
  assert.ok(crypto.verify('sha256', Buffer.from(`${h}.${c}`), { key: cle, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')));
});

test('envoi : sans clés = en attente (rien envoyé) ; 201 = envoyé, 410 = retiré ; adresse inconnue jamais appelée ; aucun contenu', async () => {
  // 14/12 (point 34) : sans clés dans Vercel, le serveur crée sa paire, la garde et la réutilise (jamais montrée)
  const vide = memoire();
  assert.match((await notifierTelephones({ env: {}, ...vide })).attente, /aucun téléphone abonné/);
  const gardee = vide.m.get(CLE_VAPID);
  assert.equal(Buffer.from(gardee.publique, 'base64url').length, 65);
  assert.deepEqual(await clesVapid({ env: {}, ...vide }), { publique: gardee.publique, prive: gardee.prive, source: 'serveur' }, 'même paire au 2e appel');
  assert.equal((await clesVapid({ env: { QG_VAPID_PUBLIC: 'P', QG_VAPID_PRIVE: 'Q' }, ...vide })).source, 'vercel', 'Vercel d’abord');
  assert.equal(nomSecret(CLE_VAPID), true, 'jamais copiée dans la sauvegarde ni l’export (ligneGardee)');
  assert.equal(ligneGardee('qg_etat', { cle: CLE_VAPID }), false);
  await assert.rejects(clesVapid({ env: {}, lire: async () => null, ecrire: async () => {} }), /non gardées/, 'base qui ne garde pas : erreur, jamais une clé jetable');
  const { publique, prive } = nouvellesCles();
  const mem = memoire({ [CLE_ABONNEMENTS]: [{ adresse: APPLE }, { adresse: 'https://fcm.googleapis.com/fcm/send/vieux' }, { adresse: 'https://pirate.example/x' }] });
  const appels = [];
  const r = await notifierTelephones({ env: { QG_VAPID_PUBLIC: publique, QG_VAPID_PRIVE: prive }, ...mem, envoyer: /** @type {any} */ (async (u, o) => { appels.push([u, o]); return { status: u === APPLE ? 201 : 410 }; }) });
  assert.deepEqual([r.ok, r.envoyes, r.retires], [true, 1, 1]);
  assert.deepEqual(appels.map((a) => a[0]), [APPLE, 'https://fcm.googleapis.com/fcm/send/vieux']);
  assert.equal(appels[0][1].body, undefined, 'notification sans contenu');
  assert.match(appels[0][1].headers.Authorization, new RegExp(`^vapid t=[^,]+, k=${publique}$`));
  assert.deepEqual(mem.m.get(CLE_ABONNEMENTS).map((x) => x.adresse), [APPLE]);
  assert.equal(adresseValide('https://web.push.apple.com.pirate.fr/x'), false);
  assert.equal(adresseValide('http://web.push.apple.com/x'), false);
});

test('texte : classé par gravité ; pas de résumé = « à vérifier », jamais « rien à signaler »', () => {
  assert.deepEqual(texteNotification({ bloquantes: ['robot pièces en panne'], mineures: ['a', 'b'] }, '2026-12-08'), { titre: 'Mon QG : 1 alerte bloquante', corps: 'robot pièces en panne · 2 mineures' });
  assert.equal(texteNotification({ bloquantes: [], mineures: [] }, 'x').titre, 'Mon QG : nuit sans alerte bloquante');
  assert.match(texteNotification(null, '2026-12-08').corps, /à vérifier/);
});

test('bilan de nuit : la notification part après l’écriture du résumé ; son échec ne casse pas le bilan', async () => {
  const mem = memoire({ sauvegarde: { quand: new Date().toISOString() } });
  let vu = null;
  const r = await bilanNuit({ ...mem, robotsEnPanne: async () => [], echeancesDuJour: async () => [], archivesImpots: async () => [], alertesAgenda: async () => [], boites: async () => [], controle: async () => ({ controles: [] }), sourcesControle: async () => ({}), notifier: async () => { vu = [...mem.m.keys()].some((k) => k.startsWith('nuit:')); throw new Error('service muet'); } });
  assert.equal(r.ok, true);
  assert.equal(vu, true, 'résumé écrit avant la notification');
  assert.equal(r.notification.ok, false);
});

test('op=push : session obligatoire ; abonnement d’un service connu seulement ; sw.js relit le résumé ; page présente', async () => {
  const avant = process.env.APP_PASSWORD, avantT = process.env.NOTION_TOKEN; process.env.APP_PASSWORD = 'mdp-test'; process.env.NOTION_TOKEN = 'jeton-test';
  const cookie = `qg_session=${crypto.createHmac('sha256', 'mdp-test').update('mon-qg-session-v1').digest('hex')}`;
  const resDe = () => { const r = { statusCode: 0, corps: '', setHeader() {}, end(b) { r.corps = String(b ?? ''); return r; } }; return r; };
  const appel = async (method, body, avecSession = true) => { const res = resDe(); await opPush({ url: '/api/home?op=push', method, body, headers: avecSession ? { cookie } : {} }, res, mem); return res; };
  const mem = memoire();
  try {
    assert.equal((await appel('POST', { adresse: APPLE }, false)).statusCode, 401);
    assert.equal((await appel('POST', { adresse: 'https://pirate.example/x' })).statusCode, 400);
    assert.equal((await appel('POST', { adresse: APPLE })).statusCode, 200);
    assert.deepEqual(mem.m.get(CLE_ABONNEMENTS).map((x) => x.adresse), [APPLE]);
  } finally { if (avant === undefined) delete process.env.APP_PASSWORD; else process.env.APP_PASSWORD = avant; if (avantT === undefined) delete process.env.NOTION_TOKEN; else process.env.NOTION_TOKEN = avantT; }
  const sw = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.match(sw, /addEventListener\('push'/); assert.match(sw, /op=push&quoi=resume/);
  assert.ok(fs.existsSync(new URL('../public/notifications.html', import.meta.url)));
});
