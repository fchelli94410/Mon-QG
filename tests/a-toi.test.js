// D225 (15/12/2026, Franck : « tu ne me demandes jamais ce que tu peux faire ; tu passes seulement par l'application, comme
// pour un utilisateur lambda ») : registre des demandes « À toi de faire ». Causes en liste fermée, voies essayées notées,
// jamais deux fois la même demande, alerte tout de suite seulement si un robot attend en direct, sinon une alerte groupée
// par jour, une seule relance le lendemain, compteur du mois.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAUSES, VOIES, validerDemande, ajouterDemande, repondre, alertesDues, compteurMois, texteDemande } from '../api/_a_toi.js';

const voies = VOIES.map((v) => ({ voie: v, resultat: 'rien trouvé' }));
const base = { sujet: 'site:bunq:releve-2026', quoi: 'Valider la connexion bunq', pourquoi: 'bunq demande une validation dans son appli', minutes: 2, lien: '/sites#bunq', voies };

test('D225 : causes en liste fermée, toute autre cause refusée (test bloquant)', () => {
  assert.deepEqual([...CAUSES].sort(), ['approbation_envoi', 'approbation_paiement', 'approbation_suppression', 'captcha', 'info_utilisateur', 'mot_de_passe_refuse', 'sms', 'validation_telephone']);
  assert.deepEqual(validerDemande({ ...base, cause: 'validation_telephone' }), []);
  for (const cause of ['verifier', 'a_confirmer', 'introuvable', 'demander_a_claude', '', undefined]) assert.ok(validerDemande({ ...base, cause }).some((e) => /cause/.test(e)), String(cause));
});

test('D225 : une demande d\'information exige les 5 voies essayées, notées', () => {
  assert.deepEqual(VOIES, ['range', 'mails', 'releves', 'sites_pc', 'regle_expert']);
  assert.deepEqual(validerDemande({ ...base, cause: 'info_utilisateur' }), []);
  const e = validerDemande({ ...base, cause: 'info_utilisateur', voies: voies.slice(0, 4) });
  assert.ok(e.some((x) => /regle_expert/.test(x)));
  // un SMS ou un captcha vient d'un robot en train de se connecter : la voie « sites_pc » suffit
  assert.deepEqual(validerDemande({ ...base, cause: 'sms', voies: [{ voie: 'sites_pc', resultat: 'code demandé par le site' }] }), []);
});

test('D225 : quoi, pourquoi, temps et bouton obligatoires ; 3 lignes au plus', () => {
  assert.ok(validerDemande({ ...base, cause: 'sms', lien: '' }).some((e) => /bouton/.test(e)));
  assert.ok(validerDemande({ ...base, cause: 'sms', minutes: 0 }).some((e) => /temps/.test(e)));
  assert.ok(validerDemande({ ...base, cause: 'sms', lien: 'https://ailleurs.example/x' }).some((e) => /bouton/.test(e)));
  const t = texteDemande({ ...base, cause: 'sms' });
  assert.ok(t.split('\n').length <= 3);
  assert.match(t, /2 min/);
  assert.match(t, /5 voies essayées/);
});

test('D225 : jamais deux fois la même demande, jamais sur une information déjà donnée', () => {
  const t0 = Date.parse('2026-12-15T10:00:00Z');
  let r = ajouterDemande([], { ...base, cause: 'info_utilisateur' }, { maintenant: t0 });
  assert.equal(r.ok, true);
  const l1 = r.liste;
  r = ajouterDemande(l1, { ...base, cause: 'info_utilisateur' }, { maintenant: t0 + 3600e3 });
  assert.equal(r.ok, false); assert.match(r.erreur, /déjà/);
  const rep = repondre(l1, l1[0].id, { reponse: 'fait', maintenant: t0 + 7200e3 });
  r = ajouterDemande(rep, { ...base, cause: 'info_utilisateur' }, { maintenant: t0 + 9e6 });
  assert.equal(r.ok, false, 'demande déjà répondue : jamais redemandée');
  r = ajouterDemande([], { ...base, cause: 'info_utilisateur' }, { maintenant: t0, dejaDonnees: ['site:bunq:releve-2026'] });
  assert.equal(r.ok, false); assert.match(r.erreur, /déjà donnée/);
});

test('D225 : alerte tout de suite si un robot attend en direct, sinon une alerte groupée par jour, une seule relance', () => {
  const t0 = Date.parse('2026-12-15T09:00:00Z');
  let l = ajouterDemande([], { ...base, cause: 'sms', enDirect: true }, { maintenant: t0 }).liste;
  l = ajouterDemande(l, { ...base, sujet: 'x:2', cause: 'info_utilisateur' }, { maintenant: t0 }).liste;
  l = ajouterDemande(l, { ...base, sujet: 'x:3', cause: 'captcha' }, { maintenant: t0 }).liste;
  let a = alertesDues(l, { maintenant: t0 });
  assert.equal(a.immediates.length, 1);
  assert.equal(a.groupee.length, 2, 'une seule alerte pour les 2 autres');
  l = a.liste;
  a = alertesDues(l, { maintenant: t0 + 3600e3 });
  assert.equal(a.immediates.length + a.groupee.length + a.relances.length, 0, 'rien de plus le même jour');
  a = alertesDues(a.liste, { maintenant: t0 + 26 * 3600e3 });
  assert.equal(a.relances.length, 3, 'une relance le lendemain');
  a = alertesDues(a.liste, { maintenant: t0 + 50 * 3600e3 });
  assert.equal(a.relances.length + a.groupee.length + a.immediates.length, 0, 'jamais deux relances');
});

test('D225 : compteur des demandes du mois', () => {
  const t0 = Date.parse('2026-12-15T09:00:00Z');
  let l = ajouterDemande([], { ...base, cause: 'sms' }, { maintenant: t0 }).liste;
  l = ajouterDemande(l, { ...base, sujet: 'b', cause: 'sms' }, { maintenant: Date.parse('2026-11-30T09:00:00Z') }).liste;
  assert.deepEqual(compteurMois(l, '2026-12'), { mois: '2026-12', total: 1, ouvertes: 1, faites: 0 });
});

test('D225 : pas d’alerte groupée la nuit (avant 9 h, heure de Paris), l’alerte en direct part quand même', () => {
  const nuit = Date.parse('2026-12-15T00:30:00Z'); // 1 h 30 à Paris
  let l = ajouterDemande([], { ...base, cause: 'sms', enDirect: true }, { maintenant: nuit }).liste;
  l = ajouterDemande(l, { ...base, sujet: 'x:2', cause: 'captcha' }, { maintenant: nuit }).liste;
  const a = alertesDues(l, { maintenant: nuit });
  assert.equal(a.immediates.length, 1);
  assert.equal(a.groupee.length, 0);
  assert.equal(alertesDues(a.liste, { maintenant: Date.parse('2026-12-15T08:05:00Z') }).groupee.length, 1, 'groupée à 9 h');
});

test('D225 : op a-toi, demande refusée hors liste fermée, acceptée puis jamais deux fois, réponse de l’utilisateur', async () => {
  const { opAToi } = await import('../api/_a_toi_op.js');
  const etat = new Map(), notes = [];
  const d = { lire: async (k) => etat.get(k), ecrire: async (k, v) => { etat.set(k, v); }, notifier: async () => { notes.push(1); return { ok: true, envoyes: 1 }; }, session: () => true, robot: async () => false, maintenant: () => Date.parse('2026-12-15T10:00:00Z') };
  const appel = async (method, corps, url = '/api/home?op=a-toi') => { let st = 0, rep = null; await opAToi({ method, url, body: corps }, { }, { ...d, send: (_r, s, b) => { st = s; rep = b; } }); return { st, rep }; };
  let r = await appel('POST', { demande: { ...base, cause: 'confort' } });
  assert.equal(r.st, 400); assert.match(r.rep.erreur, /refusée/);
  r = await appel('POST', { demande: { ...base, cause: 'sms', enDirect: true } });
  assert.equal(r.st, 200); assert.equal(notes.length, 1, 'robot en direct : alerte tout de suite');
  r = await appel('POST', { demande: { ...base, cause: 'sms', enDirect: true } });
  assert.equal(r.st, 409, 'jamais deux fois');
  r = await appel('GET');
  assert.equal(r.rep.ouvertes.length, 1); assert.equal(r.rep.ouvertes[0].texte.split('\n').length, 3); assert.equal(r.rep.compteur.total, 1);
  r = await appel('POST', { repondre: r.rep.ouvertes[0].id, reponse: 'code donné' });
  assert.equal(r.st, 200);
  assert.equal((await appel('GET')).rep.ouvertes.length, 0);
});

test('D225 : bouton refusé s’il mène hors de l’appli (//site, /\\site)', () => {
  for (const lien of ['//x.com', '/\\x.com', '/a\\b', 'https://x.com']) assert.ok(validerDemande({ ...base, cause: 'sms', lien }).some((e) => /bouton/.test(e)), lien);
});

test('D225 : demande signée par le robot du PC acceptée ; texte changé, rejeu, autre clé ou action « passage » refusés', async () => {
  const crypto = await import('node:crypto');
  const { signerPc } = await import('../api/_cle_pc.js');
  const { opAToi } = await import('../api/_a_toi_op.js');
  const paire = () => crypto.generateKeyPairSync('ed25519');
  const p = paire(), autre = paire();
  const env = { QG_PC_CLE: p.publicKey.export({ format: 'der', type: 'spki' }).toString('base64') };
  const T = Date.parse('2026-12-15T10:00:00Z');
  const etat = new Map();
  const d = { env, lire: async (k) => etat.get(k), ecrire: async (k, v) => { etat.set(k, v); }, notifier: async () => ({ ok: true }), session: () => false, robot: async () => false, maintenant: () => T };
  const appel = async (corps) => { let st = 0, rep = null; await opAToi({ method: 'POST', url: '/api/home?op=a-toi', body: corps }, {}, { ...d, send: (_r, s, b) => { st = s; rep = b; } }); return { st, rep }; };
  const dem = { ...base, cause: 'validation_telephone', enDirect: true };
  const signe = (cle, ts, x = dem, action = 'demande') => signerPc({ action, demande: x }, cle, { maintenant: ts });
  const change = signe(p.privateKey, T - 3000); change.demande = { ...dem, quoi: 'Autre chose' };
  assert.equal((await appel(change)).st, 401, 'texte changé après signature');
  assert.equal((await appel(signe(autre.privateKey, T - 2000))).st, 401, 'autre clé');
  const passage = signerPc({ action: 'passage', connexion: 'x', demande: dem }, p.privateKey, { maintenant: T - 1500 });
  assert.equal((await appel(passage)).st, 403, 'action passage refusée ici');
  const bon = signe(p.privateKey, T - 1000);
  const r = await appel(bon);
  assert.equal(r.st, 200, JSON.stringify(r.rep));
  assert.match(etat.get('atoi:demandes')[0].source, /^robot du PC/);
  assert.equal((await appel(bon)).st, 401, 'rejeu refusé');
  assert.equal((await appel(signe(p.privateKey, T - 500, { ...dem, cause: 'confort' }))).st, 400, 'cause hors liste refusée même signée');
});

test('D225/D228 : une demande signée par pc/a-toi-qg.mjs est acceptée par le serveur (même texte signé) ; mot_de_passe_refuse permis', async () => {
  const crypto = await import('node:crypto');
  const { signerDemande, demandeDuRobot } = await import('../pc/a-toi-qg.mjs');
  const { verifierPc, messagePc } = await import('../api/_cle_pc.js');
  const p = crypto.generateKeyPairSync('ed25519');
  const env = { QG_PC_CLE: p.publicKey.export({ format: 'der', type: 'spki' }).toString('base64') };
  const T = Date.parse('2026-12-15T10:00:00Z');
  const dem = demandeDuRobot({ site: { id: 'bunq', nom: 'bunq', telephone: true }, raison: 'code', depuis: '2026-12-15', enDirect: true });
  const corps = signerDemande(dem, p.privateKey, { maintenant: T });
  assert.ok(messagePc(corps, T, corps.pc.nonce).includes('"demande"'));
  assert.equal(verifierPc(corps, { env, maintenant: T, actions: ['demande'] }).ok, true);
  assert.equal(verifierPc(corps, { env, maintenant: T }).ok, false, 'op=sites : demande refusée');
  assert.deepEqual(validerDemande({ ...base, cause: 'mot_de_passe_refuse' }).length, 0);
  assert.ok(validerDemande({ ...base, cause: 'mot_de_passe_refuse', voies: [] }).some((e) => /sites_pc/.test(e)));
});

test('D225 lot 2 : écran /a-toi branché, sans HTML venu du serveur, alerte groupée appelée par le robot de la mémoire', async () => {
  const fs = await import('node:fs');
  const page = fs.readFileSync(new URL('../public/a-toi.html', import.meta.url), 'utf8');
  assert.match(page, /op=a-toi/); assert.doesNotMatch(page, /innerHTML/);
  const v = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.ok(JSON.stringify(v).includes('"source":"/a-toi","destination":"/a-toi.html"'));
  assert.match(fs.readFileSync(new URL('../.github/workflows/memoire.yml', import.meta.url), 'utf8'), /"action":"alertes".*op=a-toi/);
});

test('D225 lot 3 : le robot du PC ferme seul sa demande quand il voit le geste fait (signé) ; pas celle d’un autre', async () => {
  const crypto = await import('node:crypto');
  const { signerPc } = await import('../api/_cle_pc.js');
  const { opAToi } = await import('../api/_a_toi_op.js');
  const p = crypto.generateKeyPairSync('ed25519');
  const env = { QG_PC_CLE: p.publicKey.export({ format: 'der', type: 'spki' }).toString('base64') };
  const T = Date.parse('2026-12-15T10:00:00Z');
  const etat = new Map([['atoi:demandes', [
    { id: 'a', sujet: 'site:bunq:sms:2026-12-15', statut: 'ouverte', source: 'robot du PC', creeLe: '2026-12-15T09:00:00Z' },
    { id: 'b', sujet: 'autre', statut: 'ouverte', source: 'robot GitHub', creeLe: '2026-12-15T09:00:00Z' }]]]);
  const d = { env, lire: async (k) => etat.get(k), ecrire: async (k, v) => { etat.set(k, v); }, notifier: async () => ({ ok: true }), session: () => false, robot: async () => false, maintenant: () => T };
  const appel = async (corps) => { let st = 0; await opAToi({ method: 'POST', url: '/', body: corps }, {}, { ...d, send: (_r, s) => { st = s; } }); return st; };
  const fait = (sujet, ts) => signerPc({ action: 'fait', sujet }, p.privateKey, { maintenant: ts });
  const change = fait('autre', T - 3000); change.sujet = 'site:bunq:sms:2026-12-15';
  assert.equal(await appel(change), 401, 'sujet changé après signature');
  assert.equal(await appel(fait('autre', T - 2000)), 404, 'demande d’un autre robot : jamais fermée par le PC');
  assert.equal(await appel(fait('site:bunq:sms:2026-12-15', T - 1000)), 200);
  assert.equal(etat.get('atoi:demandes')[0].statut, 'faite');
  assert.equal(etat.get('atoi:demandes')[1].statut, 'ouverte');
});
