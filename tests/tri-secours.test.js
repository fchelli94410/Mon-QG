// MAI4 (décision du 09/12) : lecture des mails par l'IA avec secours. Gemini : 404 mis de côté, 429 partout = pause ;
// Gemini saturé = secours Claude déclenché une seule fois par heure ; réponse de Claude appliquée comme celle de Gemini ;
// alerte « À savoir » au-delà d'1 h ; rien n'est appelé sans nouveau mail.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lireMails, deposerSecours, listeSecours, opSecours, hMail, alerteRetard, plusAncienNonLu, noterRetard, minuitPacifique, finPause, MODELES_TRI, QUESTION_A_VERIFIER, mailsDejaLus, sansDejaLus, relireAVerifier } from '../api/_tri_secours.js';
import { opRobot } from '../api/_home_ops.js';
import { ecrituresFinies } from '../api/_gemini.js';

const CLE = 'cle' + '-' + 'essai'; // faux secret, construit par morceaux
function base() {
  const kv = new Map(); const verrous = new Map();
  return { kv,
    async etats(p) { return Object.fromEntries([...kv].filter(([k]) => k.startsWith(p)).map(([k, v]) => [k.slice(p.length), structuredClone(v)])); },
    async etatEcrire(k, v) { kv.set(k, structuredClone(v)); },
    async prendreVerrou(k, d, t = Date.now()) { const v = verrous.get(k); if (v != null && t - v < d) return false; verrous.set(k, t); return true; },
    async lacherVerrou(k) { verrous.delete(k); } };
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
  await ecrituresFinies(); // C117 : après un succès, l'état s'écrit en arrière-plan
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

test('MAI4 : 429 à la minute = pause courte (C117 : 2 min) ; minuit du Pacifique bien calculé', () => {
  assert.equal(finPause(['trop de requêtes par minute'], T), T + 2 * 60e3);
  assert.equal(new Date(minuitPacifique(T)).toISOString(), '2026-12-09T08:00:00.000Z'); // 18 h 20 à Los Angeles le 08/12
});

test('MAI4 : réponse de Claude appliquée mail par mail (un mail sans réponse ne bloque pas les suivants), texte des mails effacé', async () => {
  const b = base();
  await lireMails(mails, { consigne: 'C', base: b, fe: async () => reponse(429), cle: CLE, maintenant: T, declencher: async () => 'réveillé' });
  assert.equal((await listeSecours({ base: b })).mails, 2);
  const [h1, h2] = mails.map(hMail);
  const r = await deposerSecours({ resultats: [{ id: h2, type: 'action', question: 'Répondre ?', limite: '2026-12-15' }, { id: 'inconnu', type: 'action' }, { id: h1, type: 'bizarre' }] }, { base: b, maintenant: T + 30e3 });
  assert.deepEqual(r, { ok: true, gardes: 1, attendus: 2 });
  assert.equal(b.kv.get('tri-ia:demande').texte, '', 'texte des mails effacé après dépôt');
  assert.equal((await listeSecours({ base: b })).mails, 0);
  let gemini = 0;
  const fe = async () => { gemini++; return reponse(200); };
  const c = await lireMails(mails, { consigne: 'C', base: b, fe, cle: CLE, maintenant: T + 60e3 });
  assert.equal(gemini, 0, 'réponse de Claude utilisée ; Gemini en pause (429 à T, pause courte de 2 min, C117)');
  assert.equal(c.model, 'Claude (secours)');
  assert.deepEqual(c.out.map((x) => [x.id, x.type, x.limite]), [['2', 'action', '2026-12-15']], 'le 2e mail est appliqué même si le 1er attend');
  assert.equal(c.jusqua, new Date(Date.parse(mails[0].receivedDateTime) - 1).toISOString(), 'reprise avant le 1er mail pas lu');
  assert.equal(plusAncienNonLu(mails, c), mails[0].receivedDateTime);
  await c.appliquer([mails[1]]);
  // passage suivant : le 2e mail n'est plus réappliqué, le 1er seul va à Gemini
  const c2 = await lireMails(mails, { consigne: 'C', base: b, fe: async (u, o2) => { assert.doesNotMatch(JSON.parse(o2.body).contents[0].parts[0].text, /objet : Info/); return reponse(200); }, cle: CLE, maintenant: T + 3 * 60e3 }); // après la pause courte
  assert.equal(c2.premierNonLu, null);
});

test('MAI4 : « à vérifier » seulement après 2 VRAIES réponses de Claude sans le mail ; sa tâche le rend lu ; gardé « à relire »', async () => {
  const m1 = { ...mails[0], internetMessageId: '<devis-1@exemple.fr>' };
  const m3 = { id: 'CCC3', k: '3', receivedDateTime: '2026-12-09T01:20:00Z', subject: 'Autre', from: { emailAddress: { name: 'X', address: 'x@exemple.fr' } }, bodyPreview: 'z' };
  const trois = [m1, mails[1], m3];
  const b = base(); const fe = async () => reponse(429);
  const o = { consigne: 'C', base: b, fe, cle: CLE, declencher: async () => 'réveillé' };
  const [h1, h2, h3] = trois.map(hMail);
  await lireMails(trois, { ...o, maintenant: T });
  await deposerSecours({ resultats: [{ id: h2, type: 'info', question: '' }] }, { base: b, maintenant: T + 60e3 }); // Claude rend sans le 1er : 1
  const c = await lireMails(trois, { ...o, maintenant: T + 2 * 60e3 });
  await c.appliquer([trois[1]]);
  assert.deepEqual(b.kv.get('tri-ia:demande').hs, [h1, h3], '2e secours (verrou lâché par le dépôt)');
  await deposerSecours({ resultats: [{ id: h3, type: 'info', question: '' }] }, { base: b, maintenant: T + 3 * 60e3 }); // encore sans le 1er : 2
  assert.equal(b.kv.get('tri-ia:depot').manques[h1], 2);
  // Gemini toujours essayé d'abord : en pause ici, donc « à vérifier » (tâche forcée)
  const e = await lireMails(sansDejaLus(trois, await mailsDejaLus(b)), { ...o, maintenant: T + 4 * 60e3 });
  assert.deepEqual(e.out.map((x) => [x.id, x.type, x.question, x.a_verifier || false]).sort(), [['1', 'action', QUESTION_A_VERIFIER, true], ['3', 'info', '', false]]);
  assert.equal(e.premierNonLu, null, 'sa tâche existe : il compte comme lu (F-2)');
  await e.appliquer([trois[0], trois[2]]);
  assert.equal(b.kv.get('tri-ia:appliques')[h1].verif, true);
  assert.deepEqual(Object.keys(b.kv.get('tri-ia:arelire')), ['<devis-1@exemple.fr>'], 'gardé « à relire » par internetMessageId');
  assert.equal(sansDejaLus(trois, await mailsDejaLus(b)).length, 0, 'plus jamais repris dans les 25');
});

test('MAI4 : un « à vérifier » relu plus tard (Gemini revenu) complète sa tâche et crée l’échéance une seule fois', async () => {
  const b = base();
  b.kv.set('tri-ia:arelire', { '<devis-1@exemple.fr>': { id: 'ID-ORIGINE', recu: mails[0].receivedDateTime, le: 'x', essais: 0 } });
  const taches = new Set(['outlook:ID-ORIGINE']); const echeances = new Map();
  // même logique que tacheDuMail : même source = pas de 2e tâche ; échéance par source_id, retrouvée au 2e appel
  const completer = async (m, question, limite) => {
    if (!taches.has('outlook:' + m.id)) taches.add('outlook:' + m.id);
    if (limite && !echeances.has('echeance:outlook:' + m.id)) echeances.set('echeance:outlook:' + m.id, { limite, question });
    return { deja: true };
  };
  const chercher = async (imid) => (imid === '<devis-1@exemple.fr>' ? { ...mails[0], id: 'ID-DANS-A-TRAITER' } : null);
  const geminiOk = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '[{"id":"1","type":"action","question":"Payer le devis","limite":"2026-12-20"}]' }] } }] }) });
  const r = await relireAVerifier({ consigne: 'C', base: b, chercher, completer, fe: geminiOk, cle: CLE, maintenant: T });
  assert.deepEqual(r, { relus: 1, restent: 0 });
  assert.deepEqual([...taches], ['outlook:ID-ORIGINE'], 'tâche d’origine complétée, pas de 2e tâche');
  assert.deepEqual([...echeances.entries()], [['echeance:outlook:ID-ORIGINE', { limite: '2026-12-20', question: 'Payer le devis' }]]);
  assert.deepEqual((await relireAVerifier({ consigne: 'C', base: b, chercher, completer, fe: geminiOk, cle: CLE, maintenant: T })), { relus: 0 }, 'relu une seule fois');
  assert.equal(echeances.size, 1);
  // tacheDuMail crée l'échéance même quand la tâche existe déjà (meme_source), une seule fois (source_id)
  const mt = readFileSync(new URL('../api/_mailtache.js', import.meta.url), 'utf8');
  const corps = mt.slice(mt.indexOf('export async function tacheDuMail'), mt.indexOf('async function copieNotionDuMail'));
  assert.ok(corps.indexOf("source_id: 'echeance:outlook:' + m.id") < corps.indexOf("if (r.raison === 'meme_source')"), 'échéance créée avant le retour « même source »');
  const tri = readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(tri, /relireAVerifier\(\{[\s\S]*internetMessageId eq/);
});

test('MAI4 : relecture des « à vérifier » : 2 au plus, jamais pendant la pause, absent ou erreur = un essai, retiré après 3 essais ou 7 jours', async () => {
  const b = base();
  const entree = (id, le = new Date(T).toISOString()) => ({ id, recu: mails[0].receivedDateTime, le, essais: 0 });
  b.kv.set('tri-ia:arelire', { '<a>': entree('A'), '<b>': entree('B'), '<c>': entree('C') });
  const chercher = async (imid) => ({ ...mails[0], id: 'N' + imid });
  const vus = []; let erreur = true;
  const completer = async (m) => { vus.push(m.id); if (m.id === 'B' && erreur) throw new Error('écriture refusée'); };
  // Gemini ne répond que pour le 1er mail (le 2e est absent de la réponse)
  const fe = async (u, o2) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify([{ id: '1', type: 'action', question: 'q' }]) }] } }] }) });
  const r = await relireAVerifier({ consigne: 'C', base: b, chercher, completer, fe, cle: CLE, maintenant: T });
  assert.deepEqual(r, { relus: 1, restent: 2 }, '2 au plus par passage');
  assert.deepEqual(vus, ['A']);
  assert.equal(b.kv.get('tri-ia:arelire')['<b>'].essais, 1, 'absent de la réponse = un essai');
  // erreur pour un mail : seul ce mail compte un essai, l'autre est bien relu
  const fe2 = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify([{ id: '1', type: 'action', question: 'q' }, { id: '2', type: 'action', question: 'q' }]) }] } }] }) });
  const r2 = await relireAVerifier({ consigne: 'C', base: b, chercher, completer, fe: fe2, cle: CLE, maintenant: T });
  assert.deepEqual(r2, { relus: 1, restent: 1 }); assert.equal(b.kv.get('tri-ia:arelire')['<b>'].essais, 2);
  await relireAVerifier({ consigne: 'C', base: b, chercher, completer, fe: fe2, cle: CLE, maintenant: T });
  assert.deepEqual(b.kv.get('tri-ia:arelire'), {}, '3e essai raté : retiré (la tâche « à vérifier » reste)');
  // 7 jours : retiré au premier essai raté ; pendant la pause : rien n'est cherché
  b.kv.set('tri-ia:arelire', { '<d>': entree('D', new Date(T - 8 * 86400e3).toISOString()) });
  b.kv.set('tri-ia:etat', { morts: {}, pauseJusqua: new Date(T + 3600e3).toISOString() });
  let cherches = 0;
  assert.equal((await relireAVerifier({ consigne: 'C', base: b, chercher: async () => { cherches++; return null; }, completer, fe, cle: CLE, maintenant: T })).raison, 'Gemini en pause');
  assert.equal(cherches, 0);
  b.kv.set('tri-ia:etat', { morts: {} });
  await relireAVerifier({ consigne: 'C', base: b, chercher: async () => null, completer, fe, cle: CLE, maintenant: T });
  assert.deepEqual(b.kv.get('tri-ia:arelire'), {}, 'plus de 7 jours : retiré');
  // drapeau geminiOk et relecture aussi sans nouveau mail, bornée par le temps qui reste
  const c = await lireMails(mails, { consigne: 'C', base: base(), fe: async () => reponse(200), cle: CLE, maintenant: T });
  assert.equal(c.geminiOk, true);
  const src = readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(src, /\} else await noterRetard\(null\)[^\n]*\n(?:\s*\/\/[^\n]*\n)*\s*await etape\('relire à vérifier', 30000,/, 'relecture hors du bloc des nouveaux mails, marge 30 s');
  assert.match(src, /budgetMs: Math\.min\(geminiOk \? 15000 : 8000, 35000 - \(Date\.now\(\) - debut\)\)/);
});

test('MAI4 : relecture à budget court : un délai dépassé ne met jamais Gemini en pause, un vrai 429 si', async () => {
  const b = base();
  b.kv.set('tri-ia:arelire', { '<a>': { id: 'A', recu: mails[0].receivedDateTime, le: new Date(T).toISOString(), essais: 0 } });
  const o = { consigne: 'C', base: b, chercher: async () => ({ ...mails[0] }), completer: async () => {}, cle: CLE, maintenant: T, modeles: ['m1', 'm2'] };
  const garde = setInterval(() => {}, 500); // le délai de appelGemini est un minuteur « unref » : sans ce minuteur, Node 22 (recette) arrête le test faute de travail en attente
  try { await relireAVerifier({ ...o, fe: () => new Promise(() => {}), budgetMs: 2500 }); } finally { clearInterval(garde); }
  assert.ok(!(b.kv.get('tri-ia:etat') || {}).pauseJusqua, 'délai / budget épuisé : pas de pause');
  await relireAVerifier({ ...o, fe: async () => reponse(429) });
  assert.ok(b.kv.get('tri-ia:etat').epuises.m1 && b.kv.get('tri-ia:etat').epuises.m2, 'vrai 429 : modèles mis de côté (C117 : pas de pause commune tant que d’autres modèles restent)');
});

test('MAI4 : une fenêtre pleine de mails déjà appliqués laisse passer les récents (F-1)', async () => {
  const b = base();
  const vieux = Array.from({ length: 30 }, (_, i) => ({ id: 'V' + i, receivedDateTime: `2026-12-08T10:${String(i).padStart(2, '0')}:00Z` }));
  const recents = [{ id: 'R1', receivedDateTime: '2026-12-09T01:00:00Z' }, { id: 'R2', receivedDateTime: '2026-12-09T01:05:00Z' }];
  b.kv.set('tri-ia:appliques', Object.fromEntries(vieux.map((m) => [hMail(m), { le: new Date(T).toISOString(), verif: false }])));
  const { aClasserCePassage } = await import('../api/_tri.js');
  const boite = [...recents, ...vieux].sort((x, y) => y.receivedDateTime.localeCompare(x.receivedDateTime));
  assert.ok(!aClasserCePassage(boite, new Date('2026-12-08T00:00:00Z')).some((m) => m.id.startsWith('R')), 'sans filtre : les récents attendent');
  const choisis = aClasserCePassage(sansDejaLus(boite, await mailsDejaLus(b)), new Date('2026-12-08T00:00:00Z'));
  assert.deepEqual(choisis.map((m) => m.id), ['R1', 'R2']);
});

test('MAI4 : compteurs des mails appliqués depuis plus de 7 jours effacés (F-3)', async () => {
  const b = base();
  b.kv.set('tri-ia:appliques', { vieux1: { le: new Date(T - 8 * 86400e3).toISOString(), verif: false } });
  b.kv.set('tri-ia:depot', { resultats: { vieux1: { type: 'info', le: 'x' } }, manques: { vieux1: 2, autre: 1 } });
  await lireMails(mails, { consigne: 'C', base: b, fe: async () => reponse(200), cle: CLE, maintenant: T }).then((c) => c.appliquer([mails[0]]));
  assert.deepEqual(Object.keys(b.kv.get('tri-ia:appliques')), [hMail(mails[0])]);
  assert.deepEqual(b.kv.get('tri-ia:depot').manques, { autre: 1 });
  assert.deepEqual(b.kv.get('tri-ia:depot').resultats, {});
});

test('MAI4 : robot muet (aucune réponse) : jamais « à vérifier » ; après 20 min l’alerte passe en « à faire vérifier par Claude »', async () => {
  const b = base(); let declenches = 0;
  const o = { consigne: 'C', base: b, fe: async () => reponse(429), cle: CLE, declencher: async () => { declenches++; return 'réveillé'; } };
  const a = await lireMails(mails, { ...o, maintenant: T });
  assert.equal(a.secoursRate, false);
  assert.equal((await lireMails(mails, { ...o, maintenant: T + 10 * 60e3 })).secoursRate, false, '10 min : on attend le robot');
  const c = await lireMails(mails, { ...o, maintenant: T + 25 * 60e3 });
  assert.equal(c.secoursRate, true, 'réveillé mais muet depuis plus de 20 min');
  for (const dt of [61, 125, 190, 260]) { const x = await lireMails(mails, { ...o, maintenant: T + dt * 60e3 }); assert.equal(x.out, null, `${dt} min : aucun « à vérifier »`); }
  assert.equal(declenches, 5, 'relancé chaque heure');
  assert.ok(!b.kv.get('tri-ia:depot'), 'aucun manque compté sans vraie réponse');
  await noterRetard(c.premierNonLu, { base: b, rate: c.secoursRate });
  assert.match(alerteRetard(b.kv.get('tri:retard'), T + 70 * 60e3).texte, /à faire vérifier par Claude/);
});

test('MAI4 : un « à vérifier » d’un expéditeur automatique crée quand même une tâche (TAC1 ne s’applique pas)', () => {
  const src = readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(src, /if \(x\.type === 'action' && !x\.a_verifier && !expediteurPersonne\(m, \{ masse \}\)\)/);
  assert.match(src, /if \(x\.type === 'action' && TACHES_PAR_IA && !deja\.some\(/,'puis la tâche est créée par le code habituel, si l’interrupteur TACHES_PAR_IA est rallumé (coupé le 09/12 : MAI5)');
});

test('MAI4 : une partie prête (Claude) n’empêche pas Gemini de lire le reste', async () => {
  const b = base();
  await lireMails(mails, { consigne: 'C', base: b, fe: async () => reponse(429), cle: CLE, maintenant: T, declencher: async () => 'réveillé' });
  await deposerSecours({ resultats: [{ id: hMail(mails[0]), type: 'info', question: '' }] }, { base: b, maintenant: T + 60e3 });
  const c = await lireMails(mails, { consigne: 'C', base: b, fe: async () => reponse(200), cle: CLE, maintenant: T + 61 * 60e3 });
  assert.deepEqual(c.out.map((x) => x.id), ['1', '2']); assert.match(c.model, /\+ Claude/); assert.equal(c.premierNonLu, null);
});

test('MAI4 : dépôt vide, faux, en double ou après une nouvelle demande : rien écrit ; POST seulement ; verrou lâché à la réponse', async () => {
  const b = base();
  await lireMails(mails, { consigne: 'C', base: b, fe: async () => reponse(429), cle: CLE, maintenant: T, declencher: async () => 'réveillé' });
  const avant = JSON.stringify([...b.kv]);
  assert.equal((await deposerSecours({ resultats: [] }, { base: b })).ok, false);
  assert.equal((await deposerSecours({ resultats: [{ id: 'faux', type: 'info' }] }, { base: b })).ok, false);
  assert.equal(JSON.stringify([...b.kv]), avant, 'rien écrit');
  assert.equal((await opSecours('tri-secours-depot', { method: 'GET', body: {} }, { base: b })).statut, 405);
  // demande remplacée pendant la lecture de Claude (F4)
  const etats = b.etats.bind(b); let n = 0;
  b.etats = async (p) => { const r = await etats(p); if (p === 'tri-ia:' && ++n === 2) r.demande = { ...r.demande, le: 'autre' }; return r; };
  assert.match((await deposerSecours({ resultats: [{ id: hMail(mails[0]), type: 'info' }] }, { base: b })).message, /remplacée/);
  b.etats = etats;
  let declenches = 0;
  const o = { consigne: 'C', base: b, fe: async () => reponse(429), cle: CLE, declencher: async () => { declenches++; return 'réveillé'; } };
  await lireMails(mails, { ...o, maintenant: T + 60e3 });
  assert.equal(declenches, 0, 'verrou tenu tant que Claude n’a pas répondu');
  const r = await deposerSecours({ resultats: [{ id: hMail(mails[0]), type: 'info' }] }, { base: b, maintenant: T + 2 * 60e3 });
  assert.equal(r.ok, true);
  assert.equal((await deposerSecours({ resultats: [{ id: hMail(mails[0]), type: 'info' }] }, { base: b })).ok, false, 'demande déjà rendue');
  await lireMails([mails[1]], { ...o, maintenant: T + 3 * 60e3 });
  assert.equal(declenches, 1, 'verrou lâché dès la réponse de Claude');
});

test('MAI4 : lancement du robot raté = verrou lâché, alerte « à faire vérifier par Claude » ; sans cœur = secours impossible', async () => {
  const b = base(); let declenches = 0;
  const o = { consigne: 'C', base: b, fe: async () => reponse(429), cle: CLE, declencher: async () => { declenches++; return 'raté 401'; } };
  const c = await lireMails(mails, { ...o, maintenant: T });
  assert.equal(c.secoursRate, true);
  await lireMails(mails, { ...o, maintenant: T + 10 * 60e3 });
  assert.equal(declenches, 2, 'réessayé au passage suivant');
  assert.deepEqual(alerteRetard({ depuis: '2026-12-09T00:49:00Z', secoursRate: true }, T), { texte: 'Mails pas lus depuis 01 h 49 : à faire vérifier par Claude.' });
  const { baseTri } = await import('../api/_tri_secours.js');
  const bm = await baseTri();
  const s = await lireMails(mails, { consigne: 'C', base: bm, fe: async () => reponse(429), cle: CLE, maintenant: T, declencher: async () => { throw new Error('jamais'); } });
  assert.match(s.raison, /secours impossible sans cœur/);
});

test('MAI4 : Gemini a 35 s en tout ; un délai dépassé compte comme un 429 (pause)', async () => {
  const b = base();
  const garde = setInterval(() => {}, 500); // minuteur « unref » du délai : voir plus haut (Node 22)
  const c = await lireMails(mails, { consigne: 'C', base: b, fe: () => new Promise(() => {}), cle: CLE, maintenant: T, modeles: ['m-lent'], budgetMs: 2500, declencher: async () => 'réveillé' }).finally(() => clearInterval(garde));
  assert.equal(c.out, null);
  assert.ok(b.kv.get('tri-ia:etat').pauseTri, 'délai = pause du tri (C117 : jamais la pause commune)');
  assert.equal(b.kv.get('tri-ia:etat').pauseJusqua, undefined);
});

test('MAI4 : les deux actions du robot refusent un appel sans jeton GitHub (401)', async () => {
  for (const op of ['tri-secours-liste', 'tri-secours-depot']) {
    let code = 0; let touche = false;
    await opRobot(op, { url: '/api/home?op=' + op, method: 'POST', headers: {} }, {}, { vientDeGithub: async () => false, send: (_res, c) => { code = c; }, triSecours: { opSecours: async () => { touche = true; return {}; } } });
    assert.equal(code, 401, op); assert.equal(touche, false, op + ' : rien lu ni écrit');
  }
  const { vientDeGithub } = await import('../api/_direct.js');
  assert.equal(await vientDeGithub({ headers: {} }), false, 'sans jeton : refusé');
});

test('MAI4 : op de dépôt (robot) puis tri lancé ; op inconnue de la demande refusée', async () => {
  const b = base();
  assert.equal((await opSecours('tri-secours-depot', { method: 'POST', body: { resultats: [] } }, { base: b })).message, 'aucune demande en cours');
  await lireMails(mails, { consigne: 'C', base: b, fe: async () => reponse(429), cle: CLE, maintenant: T, declencher: async () => 'réveillé' });
  let tri = 0;
  const r = await opSecours('tri-secours-depot', { method: 'POST', body: { resultats: mails.map((m) => ({ id: hMail(m), type: 'info', question: '' })) } }, { base: b, trier: async () => { tri++; return { resume: 'Devis de Artisan' }; } });
  assert.deepEqual(r, { ok: true, gardes: 2, attendus: 2 }, 'réponse sans expéditeur ni objet'); assert.equal(tri, 1);
  assert.match(readFileSync(new URL('../.github/workflows/tri-claude.yml', import.meta.url), 'utf8'), /public\.sh '\{ok: \(\.ok \| sur\), gardes: \(\.gardes \| sur\), attendus: \(\.attendus \| sur\)\}'/);
  const ops = readFileSync(new URL('../api/_home_ops.js', import.meta.url), 'utf8');
  assert.match(ops, /'tri-secours-liste', 'tri-secours-depot'/, 'actions dans une route existante (jeton GitHub vérifié)');
  const wf = readFileSync(new URL('../.github/workflows/tri-claude.yml', import.meta.url), 'utf8');
  assert.match(wf, /op=tri-secours-liste/); assert.match(wf, /op=tri-secours-depot/); assert.match(wf, /CLAUDE_CODE_OAUTH_TOKEN/);
});

test('MAI4 : alerte « À savoir » seulement au-delà d’1 h, effacée quand tout est lu', async () => {
  assert.equal(alerteRetard({ depuis: '2026-12-09T01:30:00Z' }, T), null, '50 min : rien');
  assert.deepEqual(alerteRetard({ depuis: '2026-12-08T23:49:00Z' }, T), { texte: 'Mails pas encore lus depuis 00 h 49 : la lecture reprend seule.' });
  assert.equal(alerteRetard({ depuis: '2026-12-08T22:00:00Z' }, T).texte, 'Mails pas lus depuis le 08/12 à 23 h 00 : à faire vérifier par Claude.', 'au-delà de 3 h');
  assert.equal(alerteRetard({ depuis: null }, T), null);
  assert.equal(plusAncienNonLu(mails, null), mails[0].receivedDateTime);
  assert.equal(plusAncienNonLu(mails, { out: [], premierNonLu: null }), null);
  assert.equal(plusAncienNonLu([], null), null);
  const b = base();
  await noterRetard(mails[0].receivedDateTime, { base: b });
  assert.equal(b.kv.get('tri:retard').depuis, mails[0].receivedDateTime);
  let ecrit = 0; const ecr = b.etatEcrire.bind(b); b.etatEcrire = async (k, v) => { ecrit++; return ecr(k, v); };
  await noterRetard(mails[0].receivedDateTime, { base: b });
  assert.equal(ecrit, 0, 'pas réécrit s’il ne change pas dans qg_etat');
  // M3 : comparé à qg_etat, jamais à une copie : effacé même si une autre copie le croyait déjà effacé
  await noterRetard(null, { base: b });
  assert.equal(b.kv.get('tri:retard').depuis, null);
  b.kv.set('tri:retard', { depuis: mails[0].receivedDateTime });
  await noterRetard(null, { base: b });
  assert.equal(b.kv.get('tri:retard').depuis, null, 'alerte effacée de qg_etat');
  const api = readFileSync(new URL('../api/_coeur/api.js', import.meta.url), 'utf8');
  assert.match(api, /alerteRetard\(tri\.retard/, 'lu par la vue « jour » (À savoir)');
});

test('MAI4 : rien n’est appelé sans nouveau mail (ni Gemini ni Claude)', async () => {
  const src = readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(src, /async function classer\(mails\) \{\n {2}if \(!mails\.length\) return null;/);
  assert.match(src, /if \(nouveaux\.length\) \{[\s\S]*classer\(nouveaux\)[\s\S]*\} else await noterRetard\(null\)/);
});
