// C117 (14/12, MAI4, SEC3) : un seul appel Gemini pour toute l'organisation. Un modèle en 404 n'est essayé qu'une fois en
// 7 jours par TOUS les appelants ; un modèle à court de quota du jour est écarté jusqu'à minuit du Pacifique ; de vrais 429
// sur tous les modèles mettent tous les appelants en pause ; un tri des mails trop lent ne met en pause que le tri ; le repli
// de chacun est inchangé ; l'état « tri-ia:etat » est écrit par fusion, sous verrou, jamais sur une relecture ratée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appelerGemini, ecrireEtat, lireEtat, baseTri, baseMemoire, oublierEtat, ecrituresFinies, minuitPacifique, CLE_ETAT, MODELES, MODELES_LEGERS, PAUSE_MS } from '../api/_gemini.js';
import { essayerGemini, MODELES_TRI } from '../api/_tri_secours.js';
import { appelIA } from '../api/_coeur/juge.js';
import { comprendre } from '../api/_coeur/oral.js';
import { proposerObjectif } from '../api/_coeur/revue.js';
import { resumer, regrouper, _cache } from '../api/_resume.js';

const CLE = 'cle' + '-' + 'essai'; // faux secret, construit par morceaux
const T = Date.parse('2026-12-14T10:00:00Z');
const J = 24 * 3600e3;
const JOUR = '{"error":{"details":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]}}';
function base() {
  const kv = new Map(); const verrous = new Map();
  return { kv,
    async prendreVerrou(k, d, t = Date.now()) { const v = verrous.get(k); if (v != null && t - v < d) return false; verrous.set(k, t); return true; },
    async lacherVerrou(k) { verrous.delete(k); },
    async etats(p) { return Object.fromEntries([...kv].filter(([k]) => k.startsWith(p)).map(([k, v]) => [k.slice(p.length), structuredClone(v)])); },
    async etatEcrire(k, v) { kv.set(k, structuredClone(v)); } };
}
const modele = (u) => String(u).split('/models/')[1].split(':')[0];
// une réponse qui convient à chaque appelant (tableau pour les mails, objet sinon)
const bonne = (o) => {
  const texte = JSON.parse(o.body).contents[0].parts[0].text;
  const t = texte.includes('\n\nMails :') || /^x$/.test(texte) ? '[{"id":"1","type":"info"}]' : texte.includes('Conversations :') ? '[{"id":"0","phrase":"Paul : rien à faire.","afaire":false}]'
    : '{"verdict":"meme","certitude":95,"actions":[{"genre":"tache","titre":"Appeler le plombier"}],"objectif":"Travaux finis"}';
  return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: t }] } }] }) };
};
const refus = (status, corps = '') => ({ ok: false, status, text: async () => corps });
const vider = async () => { await ecrituresFinies(); await baseMemoire.etatEcrire(CLE_ETAT, {}); oublierEtat(); };
async function avec(fe, f) {
  const avant = globalThis.fetch, cle = process.env.GEMINI_API_KEY;
  globalThis.fetch = fe; process.env.GEMINI_API_KEY = CLE;
  await vider();
  try { return await f(); } finally { globalThis.fetch = avant; if (cle === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = cle; await vider(); }
}
const etatMemoire = async () => { await ecrituresFinies(); oublierEtat(); return lireEtat(baseMemoire); };
const groupes = () => regrouper([{ id: 'm1', conv: 'c-' + Math.random(), recu: '2026-12-14T09:00:00Z', de: 'Paul', sujet: 'Devis', apercu: 'Voici le devis.' }]);

test('MAI4 / C117 : une seule liste de modèles, sans gemini-2.5-flash-lite ; appels légers sur les « lite » seulement ; plus aucun appel Gemini en dur (hors compta)', () => {
  assert.ok(!MODELES.includes('gemini-2.5-flash-lite'));
  assert.equal(MODELES_TRI, MODELES, 'le tri lit la même liste');
  assert.ok(MODELES_LEGERS.length && MODELES_LEGERS.every((m) => /lite/.test(m)), 'pas de flash pour les appels légers');
  for (const f of ['api/journal.js', 'api/_tri.js', 'api/_tri_envois.js', 'api/_resume.js', 'api/_tri_secours.js', 'api/_atraiter.js', 'api/_coeur/juge.js', 'api/_coeur/oral.js', 'api/_coeur/revue.js']) {
    const s = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    assert.doesNotMatch(s, /generativelanguage|gemini-\d/, `${f} : appel ou modèle Gemini en dur`);
  }
  for (const f of ['api/journal.js', 'api/_coeur/juge.js', 'api/_coeur/oral.js', 'api/_coeur/revue.js']) assert.match(readFileSync(new URL('../' + f, import.meta.url), 'utf8'), /modeles: MODELES_LEGERS/, f);
});

test('MAI4 / C117 : un modèle en 404 n’est essayé qu’une fois en 7 jours, pour tous les appelants', async () => {
  assert.equal(await baseTri(), baseMemoire, 'tests sans cœur : état partagé en mémoire');
  const appels = [];
  await avec(async (u, o) => { appels.push(modele(u)); return modele(u) === 'gemini-3.5-flash-lite' ? refus(404) : bonne(o); }, async () => {
    assert.equal((await appelIA('A et B ?')).verdict, 'meme', 'juge : réponse du modèle suivant');
    assert.ok((await etatMemoire()).morts['gemini-3.5-flash-lite'], '404 noté dans tri-ia:etat');
    assert.equal((await comprendre('bidule machin chouette')).par, 'ia', 'voix');
    assert.equal(await proposerObjectif({ titre: 'Salle de bain' }), 'Travaux finis', 'objectif de dossier');
    const r = await resumer(groupes(), {}, 3000);
    assert.equal(r.groupes[0].resume, 'Paul : rien à faire.', 'résumé des mails');
    const g = await essayerGemini([{ k: '1', id: 'x', subject: 'S' }], { consigne: 'C', cle: CLE, modeles: ['gemini-3.5-flash-lite', 'gemini-3.8-flash'] }, baseMemoire, Date.now());
    assert.equal(g.model, 'gemini-3.8-flash', 'tri des mails : le modèle écarté est sauté');
  });
  assert.equal(appels.filter((m) => m === 'gemini-3.5-flash-lite').length, 1, 'essayé une seule fois pour 5 appelants');
  assert.ok(!appels.some((m) => /flash$/.test(m) && m !== 'gemini-3.8-flash'), 'appels légers : jamais de flash');
  const b = base(); const vus = [];
  await ecrireEtat(b, { morts: { 'gemini-3.5-flash-lite': new Date(T).toISOString() } }, T);
  const fe = async (u, o) => { vus.push(modele(u)); return bonne(o); };
  await appelerGemini('x', { base: b, cle: CLE, fe, modeles: MODELES_LEGERS, maintenant: T + 6 * J });
  assert.deepEqual(vus, ['gemini-3.1-flash-lite'], 'encore écarté au 6e jour');
  await appelerGemini('x', { base: b, cle: CLE, fe, modeles: MODELES_LEGERS, maintenant: T + 8 * J });
  assert.equal(vus[1], 'gemini-3.5-flash-lite', 'réessayé après 7 jours');
});

test('MAI4 / C117 : vrais 429 sur TOUS les modèles = tous les appelants en pause (courte), chacun garde son repli', async () => {
  const appels = [];
  await avec(async (u) => { appels.push(modele(u)); return refus(429, '{"error":"GenerateRequestsPerMinute"}'); }, async () => {
    assert.equal(await appelIA('A et B ?'), null, 'juge : pas d’avis (repli)');
    assert.equal(appels.length, MODELES_LEGERS.length, 'chaque modèle « lite » essayé une fois');
    let etat = await etatMemoire();
    assert.ok(!etat.pauseJusqua, 'les « lite » seuls : pas de pause commune');
    assert.ok(MODELES_LEGERS.every((m) => Date.parse(etat.epuises[m]) <= Date.now() + PAUSE_MS), '« lite » mis de côté 2 min');
    assert.deepEqual((await comprendre('bidule machin chouette')).actions, [{ genre: 'inconnu', raison: 'compréhension indisponible' }], 'voix : même repli');
    assert.equal(await proposerObjectif({ titre: 'Salle de bain' }), null, 'objectif : même repli');
    assert.equal(appels.length, MODELES_LEGERS.length, 'voix et objectif : « lite » mis de côté, rien appelé');
    const r = await resumer(groupes(), {}, 3000);
    assert.deepEqual([r.groupes[0].resume, r.groupes[0].afaire], ['', true], 'résumé : la ligne reste comptée');
    assert.equal(appels.length, MODELES.length, 'résumé : les « flash » essayés');
    etat = await etatMemoire();
    assert.ok(Date.parse(etat.pauseJusqua) > Date.now() && Date.parse(etat.pauseJusqua) <= Date.now() + PAUSE_MS && !etat.pauseJour, 'plus aucun modèle : pause commune courte');
    const g = await essayerGemini([{ k: '1', id: 'x' }], { consigne: 'C', cle: CLE }, baseMemoire, Date.now());
    assert.match(g.raison, /en pause jusqu'à/, 'tri des mails : en pause aussi');
  });
  assert.equal(appels.length, MODELES.length, 'aucun appel pendant la pause');
  _cache.clear();
});

test('C117 : une rafale d’appels légers en 429 sur les « lite » ne bloque pas le tri, qui lit 10 s après avec un « flash »', async () => {
  const appels = [];
  await avec(async (u, o) => { appels.push(modele(u)); return /lite/.test(modele(u)) ? refus(429) : bonne(o); }, async () => {
    for (let i = 0; i < 3; i++) assert.equal(await appelIA('A et B ?'), null, 'juge : repli');
    assert.equal(appels.length, MODELES_LEGERS.length, 'les « lite » mis de côté après la 1re fois');
    const etat = await etatMemoire();
    assert.ok(!etat.pauseJusqua, 'pas de pause commune');
    const g = await essayerGemini([{ k: '1', id: 'x' }], { consigne: 'C', cle: CLE }, baseMemoire, Date.now() + 10e3);
    assert.equal(g.model, 'gemini-3.8-flash', 'le tri lit avec un « flash »');
  });
});

test('C117 G1 : tri des mails trop lent = pause du tri seulement ; la voix, 1 min après, avec Gemini sain, répond', async () => {
  const garde = setInterval(() => {}, 500); // minuteur « unref » du délai (Node 22)
  try {
    await avec(async (u, o) => bonne(o), async () => {
      const g = await essayerGemini([{ k: '1', id: 'x' }], { consigne: 'C', cle: CLE, modeles: ['gemini-3.8-flash'], budgetMs: 2500, fe: () => new Promise(() => {}) }, baseMemoire, Date.now());
      assert.match(g.raison, /en pause/);
      const etat = await etatMemoire();
      assert.ok(etat.pauseTri && !etat.pauseJusqua, 'pause du tri, pas de pause commune');
      const voix = await comprendre('bidule machin chouette', undefined, { ia: (t, auj) => appelerGemini(t, { leger: true, sansPause: true, modeles: MODELES_LEGERS, maintenant: Date.now() + 60e3, lire: (x) => JSON.parse(x).actions }).then((r) => r.out) });
      assert.equal(voix.par, 'ia', 'la voix répond');
      assert.equal((await comprendre('bidule machin chouette')).par, 'ia', 'la voix (appel réel) répond');
      const t2 = await essayerGemini([{ k: '1', id: 'x' }], { consigne: 'C', cle: CLE }, baseMemoire, Date.now() + 60e3);
      assert.match(t2.raison, /en pause/, 'le tri, lui, reste en pause');
    });
  } finally { clearInterval(garde); }
});

test('C117 G2 : quota du jour d’un modèle = ce modèle écarté jusqu’à minuit du Pacifique ; pause commune seulement si tous sont épuisés', async () => {
  const b = base(); const vus = [];
  const fe = (epuises) => async (u, o) => { vus.push(modele(u)); return epuises.includes(modele(u)) ? refus(429, JOUR) : bonne(o); };
  const g = await appelerGemini('x', { base: b, cle: CLE, maintenant: T, fe: fe(['gemini-3.8-flash']), lire: (t) => JSON.parse(t) });
  assert.equal(g.model, 'gemini-3.6-flash');
  await ecrituresFinies();
  assert.equal(b.kv.get(CLE_ETAT).epuises['gemini-3.8-flash'], new Date(minuitPacifique(T)).toISOString());
  assert.equal(b.kv.get(CLE_ETAT).pauseJusqua, undefined, 'pas de pause commune');
  vus.length = 0;
  await appelerGemini('x', { base: b, cle: CLE, maintenant: T + 60e3, fe: fe([]) });
  assert.deepEqual(vus, ['gemini-3.6-flash'], 'modèle épuisé sauté');
  // les deux « lite » épuisés par un appel léger : pas de pause commune, le tri garde les « flash »
  const b2 = base(); vus.length = 0;
  const l = await appelerGemini('x', { base: b2, cle: CLE, maintenant: T, modeles: MODELES_LEGERS, sansPause: true, fe: fe(MODELES_LEGERS) });
  assert.equal(l.out, null);
  assert.equal(b2.kv.get(CLE_ETAT).pauseJusqua, undefined);
  const t = await essayerGemini([{ k: '1', id: 'x' }], { consigne: 'C', cle: CLE, fe: fe(MODELES_LEGERS) }, b2, T + 60e3);
  assert.equal(t.model, 'gemini-3.8-flash', 'le tri lit encore');
  // tous épuisés : pause commune jusqu'à minuit, gardée même après un succès
  const b3 = base();
  await appelerGemini('x', { base: b3, cle: CLE, maintenant: T, fe: fe(MODELES) });
  assert.equal(b3.kv.get(CLE_ETAT).pauseJusqua, new Date(minuitPacifique(T)).toISOString());
  assert.equal(b3.kv.get(CLE_ETAT).pauseJour, true);
  await ecrireEtat(b3, { succesDepuis: T + 1000 }, T + 2000);
  assert.ok(b3.kv.get(CLE_ETAT).pauseJusqua, 'quota du jour pour tous : un succès ne retire pas la pause');
});

test('C117 F2/F3 : un succès retire une pause courte posée avant lui ; une pause illisible est ignorée et remplacée', async () => {
  const b = base();
  await b.etatEcrire(CLE_ETAT, { pauseJusqua: new Date(T + PAUSE_MS).toISOString(), pauseLe: new Date(T - 1000).toISOString(), morts: {} });
  await ecrireEtat(b, { succesDepuis: T }, T + 500);
  assert.equal(b.kv.get(CLE_ETAT).pauseJusqua, undefined, 'pause courte d’avant le succès retirée');
  await b.etatEcrire(CLE_ETAT, { pauseJusqua: new Date(T + PAUSE_MS).toISOString(), pauseLe: new Date(T + 100).toISOString(), morts: {} });
  await ecrireEtat(b, { succesDepuis: T }, T + 500);
  assert.ok(b.kv.get(CLE_ETAT).pauseJusqua, 'pause posée pendant l’appel réussi : gardée');
  await b.etatEcrire(CLE_ETAT, { pauseJusqua: 'n’importe quoi', morts: {} });
  const vus = [];
  await appelerGemini('x', { base: b, cle: CLE, maintenant: T, fe: async (u) => { vus.push(u); return refus(429); } });
  assert.equal(vus.length, MODELES.length, 'pause illisible ignorée');
  assert.equal(b.kv.get(CLE_ETAT).pauseJusqua, new Date(T + PAUSE_MS).toISOString(), 'et remplacée');
});

test('C117 M2 : relecture ratée = rien écrit (ni pause ni modèle écarté effacés)', async () => {
  const b = base(); let ecrit = 0;
  await b.etatEcrire(CLE_ETAT, { morts: { 'gemini-3.6-flash': new Date(T).toISOString() }, pauseJusqua: new Date(T + 3600e3).toISOString() });
  const ecr = b.etatEcrire.bind(b); b.etatEcrire = async (k, v) => { ecrit++; return ecr(k, v); };
  b.etats = async () => { throw new Error('base en panne'); };
  await assert.rejects(ecrireEtat(b, { morts: { 'gemini-3.8-flash': new Date(T).toISOString() } }, T));
  const g = await appelerGemini('x', { base: b, cle: CLE, maintenant: T, fe: async () => refus(404) });
  assert.equal(g.out, null);
  assert.equal(ecrit, 0, 'rien écrit');
  assert.ok(b.kv.get(CLE_ETAT).pauseJusqua && b.kv.get(CLE_ETAT).morts['gemini-3.6-flash']);
});

test('C117 M3 : base lente = réponse sans attendre (lecture plafonnée, rien écrit) ; succès écrit en arrière-plan ; état gardé 45 s', async () => {
  const lente = base(); let ecrit = 0;
  lente.etats = () => new Promise(() => {}); lente.etatEcrire = async () => { ecrit++; };
  const garde = setInterval(() => {}, 500);
  try {
    let t0 = Date.now();
    const g = await appelerGemini('x', { base: lente, cle: CLE, maintenant: T, fe: async (u) => (modele(u) === 'gemini-3.8-flash' ? refus(404) : bonne({ body: JSON.stringify({ contents: [{ parts: [{ text: 'x' }] }] }) })) });
    assert.ok(g.out);
    assert.ok(Date.now() - t0 < 1500, `réponse en ${Date.now() - t0} ms`);
    assert.equal(ecrit, 0, 'lecture ratée : rien écrit');
    // écriture lente : la réponse n'attend pas
    const b = base(); b.etatEcrire = async (k, v) => { await new Promise((ok) => setTimeout(ok, 1500)); b.kv.set(k, v); };
    t0 = Date.now();
    const g2 = await appelerGemini('x', { base: b, cle: CLE, maintenant: T, fe: async (u, o) => (modele(u) === 'gemini-3.8-flash' ? refus(404) : bonne(o)) });
    assert.ok(g2.out && Date.now() - t0 < 1000, `succès rendu en ${Date.now() - t0} ms, écriture en arrière-plan`);
    await ecrituresFinies();
    assert.ok(b.kv.get(CLE_ETAT).morts['gemini-3.8-flash'], 'écrit ensuite');
  } finally { clearInterval(garde); }
  // base implicite : lue une seule fois en 45 s
  await avec(async (u, o) => bonne(o), async () => {
    const lire = baseMemoire.etats; let lectures = 0;
    baseMemoire.etats = async (p) => { lectures++; return lire.call(baseMemoire, p); };
    try { await appelIA('A ?'); await appelIA('B ?'); await proposerObjectif({ titre: 'X' }); } finally { baseMemoire.etats = lire; }
    assert.equal(lectures, 1, 'état gardé en mémoire de l’instance');
  });
});

test('MAI4 / C117 : quota du jour partout = pause jusqu’à minuit heure du Pacifique ; pause finie retirée au premier succès', async () => {
  const b = base();
  await appelerGemini('x', { base: b, cle: CLE, maintenant: T, sansPause: true, fe: async () => refus(429, JOUR) });
  assert.equal(b.kv.get(CLE_ETAT).pauseJusqua, '2026-12-15T08:00:00.000Z');
  const ok = await appelerGemini('x', { base: b, cle: CLE, maintenant: T + J, fe: async (u, o) => bonne(o) });
  assert.ok(ok.out);
  await ecrituresFinies();
  assert.equal(b.kv.get(CLE_ETAT).pauseJusqua, undefined);
});

test('MAI4 / C117 : délai dépassé ou erreur autre que 429 : jamais de pause pour les appels de l’organisation', async () => {
  const b = base();
  const g = await appelerGemini('x', { base: b, cle: CLE, maintenant: T, sansPause: true, fe: async () => refus(500) });
  assert.equal(g.out, null);
  assert.equal(b.kv.get(CLE_ETAT), undefined, 'rien écrit');
  const sansCle = await appelerGemini('x', { base: b, cle: '', fe: async () => { throw new Error('jamais'); } });
  assert.equal(sansCle.raison, 'Gemini sans clé');
});

test('MAI4 / C117 : écriture fusionnée, deux appels en même temps n’effacent ni la pause ni un modèle écarté', async () => {
  const b = base();
  // l'appel A a lu l'état (pause finie) ; pendant ce temps B écarte un modèle et pose une nouvelle pause
  await b.etatEcrire(CLE_ETAT, { pauseJusqua: new Date(T - 1000).toISOString(), morts: {} });
  const lent = appelerGemini('x', { base: b, cle: CLE, maintenant: T, fe: async (u, o) => { await new Promise((ok) => setTimeout(ok, 30)); return bonne(o); } });
  await new Promise((ok) => setTimeout(ok, 5));
  await ecrireEtat(b, { morts: { 'gemini-3.6-flash': new Date(T).toISOString() }, pauseJusqua: new Date(T + 3600e3).toISOString(), pauseLe: new Date(T).toISOString() }, T);
  assert.ok((await lent).out, 'A a réussi');
  await ecrituresFinies();
  const e = b.kv.get(CLE_ETAT);
  assert.equal(e.pauseJusqua, new Date(T + 3600e3).toISOString(), 'la pause posée par B reste');
  assert.ok(e.morts['gemini-3.6-flash'], 'le modèle écarté par B reste');
  const b2 = base();
  const f404 = (mort) => async (u, o) => (modele(u) === mort ? refus(404) : bonne(o));
  await Promise.all([
    appelerGemini('x', { base: b2, cle: CLE, maintenant: T, modeles: ['gemini-3.8-flash', 'gemini-3.1-flash-lite'], fe: f404('gemini-3.8-flash') }),
    appelerGemini('x', { base: b2, cle: CLE, maintenant: T, modeles: ['gemini-3.6-flash', 'gemini-3.1-flash-lite'], fe: f404('gemini-3.6-flash') })
  ]);
  await ecrituresFinies();
  assert.deepEqual(Object.keys(b2.kv.get(CLE_ETAT).morts).sort(), ['gemini-3.6-flash', 'gemini-3.8-flash']);
  await ecrireEtat(b2, { pauseJusqua: new Date(T + 1000).toISOString(), morts: { vieux: new Date(T - 8 * J).toISOString() } }, T);
  await ecrireEtat(b2, { pauseJusqua: new Date(T + 500).toISOString() }, T);
  assert.equal(b2.kv.get(CLE_ETAT).pauseJusqua, new Date(T + 1000).toISOString(), 'une pause plus courte n’écrase pas une plus longue');
  assert.equal(b2.kv.get(CLE_ETAT).morts.vieux, undefined, 'écarté depuis plus de 7 jours : oublié');
});

test('C164 : au tri, un modèle muet laisse la place au suivant en 15 s au plus ; le dernier garde le reste ; autres appels inchangés', async () => {
  const { delaiModele } = await import('../api/_gemini.js');
  assert.equal(delaiModele({ reste: 35000, tri: true, autres: 3 }), 15000);
  assert.equal(delaiModele({ reste: 20000, tri: true, autres: 2 }), 10000);
  assert.equal(delaiModele({ reste: 10000, tri: true, autres: 1 }), 8000);
  assert.equal(delaiModele({ reste: 3000, tri: true, autres: 1 }), 3000, 'jamais plus que le temps restant');
  assert.equal(delaiModele({ reste: 31000, tri: true, autres: 0 }), 30000, 'dernier modèle');
  assert.equal(delaiModele({ reste: 35000, autres: 3 }), 30000, 'hors tri');
  assert.equal(delaiModele({ reste: 35000, max: 7000, autres: 1 }), 7000);
});

test('C168 : au tri, un modèle resté muet passe après les autres pendant 30 min, sans être écarté ; autres appels inchangés', async () => {
  // l'attente du modèle muet est un minuteur « unref » (api/_gemini.js) : un minuteur gardé tient la boucle d'événements en vie le
  // temps du test, sinon node annule le test (« Promise resolution is still pending ») selon l'ordre des tests (recette 16/12)
  const garde = setInterval(() => {}, 1000);
  try {
  const b = base(), vus = /** @type {string[]} */ ([]); let muet = true;
  const fe = async (u, o) => { vus.push(modele(u)); return muet && modele(u) === MODELES[0] ? new Promise((ok) => setTimeout(() => ok(bonne(o)), 3000)) : bonne(o); }; // minuterie gardée : le test ne s'arrête pas avant le délai
  const appel = (maintenant, o = {}) => appelerGemini('essai', { base: b, cle: CLE, fe, tri: true, delaiMs: 2000, maintenant, lire: () => 'ok', ...o });
  assert.equal((await appel(T)).out, 'ok'); await ecrituresFinies();
  assert.deepEqual(vus.splice(0), MODELES.slice(0, 2), '1er passage : muet, puis le suivant');
  assert.equal((await appel(T + 5 * 60e3)).out, 'ok');
  assert.deepEqual(vus.splice(0), [MODELES[1]], '2e passage : plus d’attente');
  muet = false;
  await appel(T + 5 * 60e3, { tri: false }); assert.deepEqual(vus.splice(0), [MODELES[0]], 'hors tri : même ordre qu’avant');
  await appel(T + 6 * 60e3, { modeles: [MODELES[0]] }); assert.deepEqual(vus.splice(0), [MODELES[0]], 'seul disponible : appelé quand même');
  await appel(T + 31 * 60e3); assert.deepEqual(vus.splice(0), [MODELES[0]], 'après 30 min : de nouveau le premier');
  } finally { clearInterval(garde); }
});

test('C180 (SEC3) : coûts réels lus et notés, 0 € chez Google et Supabase', () => {
  const d = readFileSync(new URL('../docs/DECISIONS-AGENDA.md', import.meta.url), 'utf8').split(/\r?\n/).find((l) => l.startsWith('| C180 |')) || '';
  assert.match(d, /SEC3.*Niveau sans frais.*Free Plan.*0 €/);
});
