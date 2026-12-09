// MAI4 (décision du 09/12) : lecture des mails par l'IA avec secours. Gemini : 404 mis de côté, 429 partout = pause ;
// Gemini saturé = secours Claude déclenché une seule fois par heure ; réponse de Claude appliquée comme celle de Gemini ;
// alerte « À savoir » au-delà d'1 h ; rien n'est appelé sans nouveau mail.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lireMails, deposerSecours, listeSecours, opSecours, hMail, alerteRetard, plusAncienNonLu, noterRetard, minuitPacifique, finPause, MODELES_TRI } from '../api/_tri_secours.js';

const CLE = 'cle' + '-' + 'essai'; // faux secret, construit par morceaux
function base() {
  const kv = new Map(); const verrous = new Map();
  return { kv,
    async etats(p) { return Object.fromEntries([...kv].filter(([k]) => k.startsWith(p)).map(([k, v]) => [k.slice(p.length), structuredClone(v)])); },
    async etatEcrire(k, v) { kv.set(k, structuredClone(v)); },
    async prendreVerrou(k, d, t = Date.now()) { const v = verrous.get(k); if (v != null && t - v < d) return false; verrous.set(k, t); return true; } };
}
const mails = [
  { id: 'AAA1', k: '1', receivedDateTime: '2026-12-09T00:49:00Z', subject: 'Devis', from: { emailAddress: { name: 'Artisan', address: 'a@exemple.fr' } }, bodyPreview: 'Voici le devis' },
  { id: 'BBB2', k: '2', receivedDateTime: '2026-12-09T01:10:00Z', subject: 'Info', from: { emailAddress: { name: 'Banque', address: 'b@exemple.fr' } }, bodyPreview: 'Relevé dispo' }
];
const T = Date.parse('2026-12-09T02:20:00Z');
const reponse = (status, corps = '') => ({ ok: status === 200, status, text: async () => corps, json: async () => ({ candidates: [{ content: { parts: [{ text: '[{"id":"1","type":"action","question":"Répondre au devis ?"},{"id":"2","type":"info"}]' }] } }] }) });

test('MAI4 : liste des modèles vérifiée, sans le modèle retiré (404)', () => {
  assert.ok(!MODELES_TRI.includes('gemini-2.5-flash-lite'));
  assert.ok(MODELES_TRI.includes('gemini-3.8-flash'));
  assert.doesNotMatch(readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8'), /gemini-2\.5-flash-lite/);
});

test('MAI4 : un modèle en 404 est mis de côté et n’est plus appelé au passage suivant', async () => {
  delete process.env.GEMINI_TRI_MODEL;
  const b = base(); const appels = [];
  const fe = async (url) => { appels.push(url); return url.includes('gemini-3.8-flash') ? reponse(404) : reponse(200); };
  const c = await lireMails(mails, { consigne: 'C', base: b, fe, cle: CLE, maintenant: T, declencher: async () => 'non' });
  assert.equal(c.model, 'gemini-3.6-flash');
  assert.equal(c.out.length, 2);
  assert.ok(b.kv.get('tri-ia:etat').morts['gemini-3.8-flash'], '404 noté');
  appels.length = 0;
  await lireMails(mails, { consigne: 'C', base: b, fe, cle: CLE, maintenant: T + 60e3, declencher: async () => 'non' });
  assert.ok(!appels.some((u) => u.includes('gemini-3.8-flash')), 'modèle retiré plus appelé');
  appels.length = 0;
  await lireMails(mails, { consigne: 'C', base: b, fe, cle: CLE, maintenant: T + 8 * 86400e3, declencher: async () => 'non' });
  assert.ok(appels.some((u) => u.includes('gemini-3.8-flash')), 'réessayé après 7 jours');
});

test('MAI4 : 429 sur tous les modèles = pause (quota du jour : minuit du Pacifique), secours Claude déclenché une seule fois', async () => {
  const b = base(); let appels = 0; let declenches = 0;
  const fe = async () => { appels++; return reponse(429, '{"error":{"details":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]}}'); };
  const declencher = async () => { declenches++; return 'réveillé'; };
  const c = await lireMails(mails, { consigne: 'CONSIGNE', base: b, fe, cle: CLE, maintenant: T, declencher });
  assert.equal(c.out, null);
  assert.equal(appels, MODELES_TRI.length);
  assert.match(c.raison, /pause jusqu'à/);
  assert.equal(b.kv.get('tri-ia:etat').pauseJusqua, new Date(minuitPacifique(T)).toISOString());
  assert.equal(declenches, 1);
  const d = b.kv.get('tri-ia:demande');
  assert.deepEqual(d.hs, mails.map(hMail));
  assert.match(d.texte, /^CONSIGNE\n\nMails :\n- id=[0-9a-f]{12} \|/);
  // passages suivants pendant la pause : aucun appel à Gemini, aucun 2e déclenchement dans l'heure
  for (const dt of [60e3, 10 * 60e3, 30 * 60e3]) {
    const c2 = await lireMails(mails, { consigne: 'CONSIGNE', base: b, fe, cle: CLE, maintenant: T + dt, declencher });
    assert.match(c2.raison, /déjà demandé/);
  }
  assert.equal(appels, MODELES_TRI.length, 'Gemini plus appelé pendant la pause');
  assert.equal(declenches, 1, 'un seul déclenchement par heure');
  await lireMails(mails, { consigne: 'CONSIGNE', base: b, fe, cle: CLE, maintenant: T + 61 * 60e3, declencher });
  assert.equal(declenches, 2, 'nouveau secours après 1 h');
});

test('MAI4 : 429 à la minute = pause d’1 h ; minuit du Pacifique bien calculé', () => {
  assert.equal(finPause(['trop de requêtes par minute'], T), T + 3600e3);
  assert.equal(new Date(minuitPacifique(T)).toISOString(), '2026-12-09T08:00:00.000Z'); // 18 h 20 à Los Angeles le 08/12
});

test('MAI4 : réponse de Claude gardée puis appliquée comme celle de Gemini (mêmes ids que le tri), texte des mails effacé', async () => {
  const b = base();
  await lireMails(mails, { consigne: 'C', base: b, fe: async () => reponse(429), cle: CLE, maintenant: T, declencher: async () => 'réveillé' });
  const l = await listeSecours({ base: b });
  assert.equal(l.mails, 2);
  const [h1, h2] = mails.map(hMail);
  const r = await deposerSecours({ resultats: [{ id: h1, type: 'action', question: 'Répondre ?', limite: '2026-12-15' }, { id: 'inconnu', type: 'action' }, { id: h2, type: 'bizarre' }] }, { base: b, maintenant: T + 5 * 60e3 });
  assert.deepEqual(r, { ok: true, gardes: 1, attendus: 2 });
  assert.equal(b.kv.get('tri-ia:demande').texte, '', 'texte des mails effacé après dépôt');
  assert.equal((await listeSecours({ base: b })).mails, 0);
  let gemini = 0;
  const c = await lireMails(mails, { consigne: 'C', base: b, fe: async () => { gemini++; return reponse(200); }, cle: CLE, maintenant: T + 6 * 60e3 });
  assert.equal(gemini, 0, 'réponse de Claude utilisée, Gemini pas appelé');
  assert.equal(c.model, 'Claude (secours)');
  assert.deepEqual(c.out.map((x) => [x.id, x.type, x.limite]), [['1', 'action', '2026-12-15']]);
  assert.equal(c.jusqua, mails[0].receivedDateTime, 'le 2e mail attend le passage suivant');
  assert.equal(plusAncienNonLu(mails, c), mails[1].receivedDateTime);
});

test('MAI4 : op de dépôt (robot) puis tri lancé ; op inconnue de la demande refusée', async () => {
  const b = base();
  assert.deepEqual(await opSecours('tri-secours-depot', { body: { resultats: [] } }, { base: b }), { ok: false, gardes: 0, message: 'aucune demande en cours' });
  await lireMails(mails, { consigne: 'C', base: b, fe: async () => reponse(429), cle: CLE, maintenant: T, declencher: async () => 'réveillé' });
  let tri = 0;
  const r = await opSecours('tri-secours-depot', { body: { resultats: mails.map((m) => ({ id: hMail(m), type: 'info', question: '' })) } }, { base: b, trier: async () => { tri++; return { resume: 'trié' }; } });
  assert.equal(r.gardes, 2); assert.equal(tri, 1); assert.equal(r.tri, 'trié');
  const ops = readFileSync(new URL('../api/_home_ops.js', import.meta.url), 'utf8');
  assert.match(ops, /'tri-secours-liste', 'tri-secours-depot'/, 'actions dans une route existante (jeton GitHub vérifié)');
  const wf = readFileSync(new URL('../.github/workflows/tri-claude.yml', import.meta.url), 'utf8');
  assert.match(wf, /op=tri-secours-liste/); assert.match(wf, /op=tri-secours-depot/); assert.match(wf, /CLAUDE_CODE_OAUTH_TOKEN/);
});

test('MAI4 : alerte « À savoir » seulement au-delà d’1 h, effacée quand tout est lu', async () => {
  assert.equal(alerteRetard({ depuis: '2026-12-09T01:30:00Z' }, T), null, '50 min : rien');
  assert.deepEqual(alerteRetard({ depuis: '2026-12-08T23:49:00Z' }, T), { texte: 'Mails pas encore lus depuis 00 h 49 : la lecture reprend seule.' });
  assert.match(alerteRetard({ depuis: '2026-12-07T10:00:00Z' }, T).texte, /depuis le 07\/12 à 11 h 00/);
  assert.equal(alerteRetard({ depuis: null }, T), null);
  assert.equal(plusAncienNonLu(mails, null), mails[0].receivedDateTime);
  assert.equal(plusAncienNonLu(mails, { out: [], jusqua: null }), null);
  assert.equal(plusAncienNonLu([], null), null);
  const b = base(); const etat = {};
  await noterRetard(etat, mails[0].receivedDateTime, b);
  assert.equal(b.kv.get('tri:retard').depuis, mails[0].receivedDateTime);
  b.kv.clear(); await noterRetard(etat, mails[0].receivedDateTime, b);
  assert.equal(b.kv.size, 0, 'pas réécrit s’il ne change pas');
  await noterRetard(etat, null, b);
  assert.equal(b.kv.get('tri:retard').depuis, null);
  const api = readFileSync(new URL('../api/_coeur/api.js', import.meta.url), 'utf8');
  assert.match(api, /alerteRetard\(tri\.retard/, 'lu par la vue « jour » (À savoir)');
});

test('MAI4 : rien n’est appelé sans nouveau mail (ni Gemini ni Claude)', async () => {
  const src = readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(src, /async function classer\(mails\) \{\n {2}if \(!mails\.length\) return null;/);
  assert.match(src, /if \(nouveaux\.length\) \{[\s\S]*classer\(nouveaux\)[\s\S]*\} else await noterRetard\(L\.etat, null\)/);
});
