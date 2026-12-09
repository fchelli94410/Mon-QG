// TAC3 et TAC9 (plan de tests § 4.2) : seuil « même tâche » à 0,90 ; tâches ressemblantes de 50 à 90 % : une question par
// paire (rang 4) au passage du soir ; moins de 50 % : deux tâches. Données inventées (mots sans sens), base en mémoire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { similarite, SEUIL_MEME, SEUIL_DOUTE } from '../api/_coeur/texte.js';
import { pairesRessemblantes, texteRegroupement, RANG_REGROUPEMENT, QUESTIONS_SOIR } from '../api/_coeur/regroupement.js';

const JOUR = '2026-12-08';
const sansJuge = async () => ({ verdict: 'doute', certitude: 60 }); // le juge a répondu mais n'est pas sûr : la décision revient à l'utilisateur
const enPanne = async () => { throw new Error('juge en panne'); };
const sansReponse = async () => ({ verdict: 'doute', raison: 'pas de réponse sûre' }); // juge.js quand l'IA ne répond pas
const neuf = (juge = sansJuge) => coeur({ base: baseMemoire(), aujourdhui: () => JOUR, juge });
const ouvertes = (c) => c.base.tables.qg_taches.filter((t) => t.statut === 'ouverte');
// mots courts (poids 1) : 9 en commun + 1 de plus = 0,90 ; 8 + 1 = 0,89 ; 2 sur 4 = 0,50 ; 2 sur 4,5 = 0,44
const A10 = 'bleu vert rose gris noir brun ocre jade lila';
const P90 = [A10, A10 + ' kaki'];
const P89 = ['bleu vert rose gris noir brun ocre jade', 'bleu vert rose gris noir brun ocre jade kaki'];
const P50 = ['bleu vert rose', 'bleu vert kaki'];
const P49 = ['bleu vert rose', 'bleu vert turquoise'];

test('TAC3 : seuil « même tâche » de api/_coeur/texte.js = 0,90 ; « ressemblante » reste 0,50 ; bornes des paires d’essai', () => {
  assert.equal(SEUIL_MEME, 0.9);
  assert.equal(SEUIL_DOUTE, 0.5);
  assert.equal(similarite(...P90), 0.9);
  assert.ok(similarite(...P89) < 0.9 && similarite(...P89) > 0.88);
  assert.equal(similarite(...P50), 0.5);
  assert.ok(similarite(...P49) < 0.5);
});

test('TAC3 : paire à 0,90 → 1 tâche ; à 0,89 → 2 tâches et une question', async () => {
  const c = neuf();
  await c.creerTache({ titre: P90[0], date: JOUR });
  const b = await c.creerTache({ titre: P90[1], date: JOUR });
  assert.equal(b.action, 'maj');
  assert.equal(ouvertes(c).length, 1);
  const c2 = neuf();
  await c2.creerTache({ titre: P89[0], date: JOUR });
  await c2.creerTache({ titre: P89[1], date: JOUR });
  assert.equal(c2.base.tables.qg_taches.length + c2.base.tables.qg_questions.length, 2, 'la 2e tâche attend la réponse à la question');
  assert.equal(c2.base.tables.qg_questions.length, 1);
});

test('TAC3 : au passage du soir, 0 paire ≥ 90 % reste ouverte (tâches créées de force, réunies sans question)', async () => {
  const c = neuf(async () => { throw new Error('le juge ne doit pas être appelé à 90 %'); });
  await c.creerTache({ titre: P90[0], date: JOUR, forcer: true });
  await c.creerTache({ titre: P90[1], date: JOUR, forcer: true });
  const b = await c.nettoyerDoublons();
  assert.equal(b.reunies.length, 1);
  assert.equal(b.questions, 0);
  assert.equal(ouvertes(c).length, 1);
  assert.equal(pairesRessemblantes(ouvertes(c)).filter((p) => p.score >= SEUIL_MEME).length, 0);
});

test('TAC3 : api/_liens.js (rattachement à un dossier) n’est pas touché', () => {
  let diff = '';
  try { diff = execSync('git diff --name-only claude/refonte-agenda -- api/_liens.js', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { diff = ''; }
  assert.equal(diff.trim(), '');
  assert.ok(readFileSync(new URL('../api/_liens.js', import.meta.url), 'utf8').length > 0);
});

test('TAC9 : paire à 0,50 → une question (rang 4) au passage du soir ; à 0,49 → deux tâches, pas de question', async () => {
  const c = neuf();
  await c.creerTache({ titre: P50[0], date: JOUR, forcer: true });
  await c.creerTache({ titre: P50[1], date: JOUR, forcer: true });
  const b = await c.nettoyerDoublons();
  assert.equal(b.questions, 1);
  const q = c.base.tables.qg_questions[0];
  assert.equal(q.action.type, 'reunir_taches');
  assert.equal(q.contexte.rang, RANG_REGROUPEMENT);
  assert.equal(RANG_REGROUPEMENT, 4);
  assert.equal(q.texte, texteRegroupement(P50[0], P50[1]));
  assert.match(q.texte, /^Ces deux tâches sont la même chose : « .+ » et « .+ » \?$/);
  assert.ok(q.texte.split(/\s+/).length <= 20, '20 mots au plus');
  assert.equal(ouvertes(c).length, 2, 'rien n’est réuni sans réponse');
  // passage suivant : la même paire n'est jamais reposée
  assert.equal((await c.nettoyerDoublons()).questions, 0);
  assert.equal(c.base.tables.qg_questions.length, 1);
  const c2 = neuf();
  await c2.creerTache({ titre: P49[0], date: JOUR, forcer: true });
  await c2.creerTache({ titre: P49[1], date: JOUR, forcer: true });
  const b2 = await c2.nettoyerDoublons();
  assert.equal(b2.questions, 0);
  assert.equal(ouvertes(c2).length, 2);
});

test('TAC9 + relecture G2 : 12 paires de 50 à 90 % : 3 questions au plus par soir, jamais sans le juge, toutes posées en 4 soirs, jamais deux fois', async () => {
  let appels = 0;
  const c = neuf(async () => { appels++; return { verdict: 'doute', certitude: 60 }; });
  // 4 groupes de 3 tâches ressemblantes (3 paires chacun) = 12 paires, avec 5 appels au juge au plus
  const groupes = ['bleu vert', 'cyan mint', 'pois noix', 'chat loup'];
  for (const g of groupes) {
    const [x, y] = g.split(' ');
    for (const z of ['kiwi', 'lime', 'coco']) await c.creerTache({ titre: `${x} ${y} ${z}`, date: JOUR, forcer: true });
  }
  const parSoir = [];
  for (let soir = 0; soir < 6; soir++) parSoir.push((await c.nettoyerDoublons({ max: 5 })).questions);
  assert.deepEqual(parSoir, [3, 3, 3, 3, 0, 0]);
  assert.equal(QUESTIONS_SOIR, 3);
  assert.equal(appels, 12, 'le juge voit chaque paire une fois, jamais une question sans lui');
  const paires = pairesRessemblantes(ouvertes(c)).filter((p) => p.score >= SEUIL_DOUTE && p.score < SEUIL_MEME);
  assert.equal(paires.length, 12);
  const cles = new Set(c.base.tables.qg_questions.map((q) => q.cle));
  const sansQuestion = paires.filter((p) => !cles.has(`reunir:${[p.garder.id, p.retirer.id].sort().join(':')}`));
  assert.equal(sansQuestion.length, 0);
  assert.equal(c.base.tables.qg_questions.length, 12, 'une question par paire, jamais reposée');
  assert.ok(c.base.tables.qg_questions.every((q) => q.choix.length === 2 && q.action.garder && q.action.retirer), 'une paire par question, Oui ou Non');
});

test('TAC9 : le juge sûr tranche seul (même = réunies, différent = deux tâches sans question) ; Oui réunit la paire', async () => {
  const c = neuf(async (a) => (/kiwi/.test(a.titre) ? { verdict: 'meme', raison: 'essai' } : { verdict: 'different' }));
  await c.creerTache({ titre: 'bleu vert rose', date: JOUR, forcer: true });
  await c.creerTache({ titre: 'bleu vert kiwi', date: JOUR, forcer: true });
  await c.creerTache({ titre: 'jaune cyan rose', date: JOUR, forcer: true });
  await c.creerTache({ titre: 'jaune cyan lime', date: JOUR, forcer: true });
  const b = await c.nettoyerDoublons();
  assert.equal(b.reunies.length, 1);
  assert.equal(b.questions, 0);
  assert.equal(ouvertes(c).length, 3);
  // Oui à une question de regroupement : une seule tâche gardée
  const c2 = neuf();
  await c2.creerTache({ titre: P50[0], date: JOUR, forcer: true });
  await c2.creerTache({ titre: P50[1], date: JOUR, forcer: true });
  await c2.nettoyerDoublons();
  await c2.repondre(c2.base.tables.qg_questions[0].id, 'Oui');
  assert.equal(ouvertes(c2).length, 1);
});

test('Relecture G1 : « loyer 1 » / « loyer 2 », « SCI A » / « SCI B »… (score 1,000) → 0 réunion directe ; au mieux un doute passé au juge', async () => {
  const PAIRES = [['Payer loyer 1', 'Payer loyer 2'], ['Appartement 3 : changer serrure', 'Appartement 4 : changer serrure'], ['Déclaration TVA SCI A', 'Déclaration TVA SCI B'], ['Acompte IS n°1', 'Acompte IS n°2']];
  for (const [a, b] of PAIRES) assert.equal(similarite(a, b), 1, `${a} / ${b} : la normalisation retire la différence`);
  const vues = [];
  const c = neuf(async (t, g) => { vues.push([g.titre, t.titre]); throw new Error('juge en panne'); });
  for (const [a, b] of PAIRES) { await c.creerTache({ titre: a, date: JOUR, forcer: true }); await c.creerTache({ titre: b, date: JOUR, forcer: true }); }
  const r = await c.nettoyerDoublons();
  assert.equal(r.reunies.length, 0, '0 réunion directe');
  assert.equal(r.questions, 0, 'juge en panne : rien n’est demandé');
  assert.equal(ouvertes(c).length, 8);
  assert.equal(vues.length, 4, 'chaque paire passe au juge');
  // juge qui hésite : questions (3 au plus ce soir), toujours rien de réuni
  const c2 = neuf();
  for (const [a, b] of PAIRES) { await c2.creerTache({ titre: a, date: JOUR, forcer: true }); await c2.creerTache({ titre: b, date: JOUR, forcer: true }); }
  const r2 = await c2.nettoyerDoublons();
  assert.equal(r2.reunies.length, 0);
  assert.equal(r2.questions, 3);
  assert.equal(ouvertes(c2).length, 8);
  // mêmes numéros : la règle des 90 % réunit toujours seule, sans le juge
  const c3 = neuf(enPanne);
  await c3.creerTache({ titre: 'Lot 1 : ' + A10, date: JOUR, forcer: true });
  await c3.creerTache({ titre: 'Lot 1 : ' + A10 + ' kaki', date: JOUR, forcer: true });
  assert.equal((await c3.nettoyerDoublons()).reunies.length, 1);
  // à la création aussi : « Payer loyer 2 » ne retombe plus sur « Payer loyer 1 » (clé et comparaison)
  const c4 = neuf(enPanne);
  await c4.creerTache({ titre: 'Payer loyer 1', date: JOUR });
  const x = await c4.creerTache({ titre: 'Payer loyer 2', date: JOUR, forcer: true });
  assert.equal(x.action, 'cree');
  const y = await c4.creerTache({ titre: 'Déclaration TVA SCI B', date: JOUR });
  await c4.creerTache({ titre: 'Déclaration TVA SCI A', date: JOUR });
  assert.equal(y.action, 'cree');
  assert.equal(ouvertes(c4).length, 3, 'SCI A : doute (question), jamais fondue en silence dans SCI B');
});

test('Relecture G2 : 10 tâches « Arles » (45 paires) : juge en panne ou sans réponse → 0 question ; juge qui répond → 3 au plus', async () => {
  const MOTS = ['piscine', 'cantine', 'voirie', 'parking', 'cadastre', 'jardin', 'marche', 'musee', 'theatre', 'stade'];
  const remplir = async (c, f) => { for (const m of MOTS) await c.creerTache({ titre: f(m), date: JOUR, forcer: true }); };
  for (const f of [(m) => `Arles : ${m}`, (m) => `Arles : payer taxe ${m}`]) {
    assert.equal(pairesRessemblantes(MOTS.map((m, i) => ({ id: 'x' + i, titre: f(m), cree_le: String(i) }))).length, 45);
    for (const juge of [enPanne, sansReponse]) {
      const c = neuf(juge);
      await remplir(c, f);
      const b = await c.nettoyerDoublons();
      assert.equal(b.questions, 0);
      assert.equal(c.base.tables.qg_questions.length, 0);
      assert.equal(b.reportees, 45, 'rien n’est perdu : retenté au passage suivant');
      assert.equal(Object.keys(await c.base.etats('juge:')).length, 0, 'aucune paire marquée vue');
    }
    const c = neuf();
    await remplir(c, f);
    const b = await c.nettoyerDoublons();
    assert.ok(b.questions <= QUESTIONS_SOIR, `${b.questions} questions`);
    assert.ok(c.base.tables.qg_questions.length <= QUESTIONS_SOIR);
    assert.equal(ouvertes(c).length, 10, 'rien n’est réuni sans un juge sûr');
  }
});

// ---------- cahier TAC9 (texte exact, C85) ----------
test('TAC9 (cahier) : « loyer 1 » / « loyer 2 » jamais la même tâche, même si le juge se dit sûr : 0 fusion, au soir comme à la création ; une question au plus', async () => {
  const sur = async () => ({ verdict: 'meme', raison: 'essai', certitude: 95 });
  const PAIRES = [['Payer loyer 1', 'Payer loyer 2'], ['Déclaration TVA SCI A', 'Déclaration TVA SCI B']];
  // au soir
  const c = neuf(sur);
  for (const [a, b] of PAIRES) { await c.creerTache({ titre: a, date: JOUR, forcer: true }); await c.creerTache({ titre: b, date: JOUR, forcer: true }); }
  const b = await c.nettoyerDoublons();
  assert.equal(b.reunies.length, 0, '0 fusion de titres qui diffèrent par un nombre ou une lettre');
  assert.equal(ouvertes(c).length, 4);
  assert.equal(b.questions, 2, 'une question par paire, le choix revient à l’utilisateur');
  assert.equal((await c.nettoyerDoublons()).questions, 0, 'jamais reposée');
  // à la création
  const c2 = neuf(sur);
  await c2.creerTache({ titre: 'Payer loyer 1', date: JOUR });
  const x = await c2.creerTache({ titre: 'Payer loyer 2', date: JOUR });
  assert.notEqual(x.action, 'maj', 'jamais fondue dans « loyer 1 »');
  assert.ok(!c2.base.tables.qg_taches.some((t) => t.statut !== 'ouverte'), 'rien de fermé');
  // sans marque différente, le juge sûr réunit toujours seul (TAC9 : « le juge sûr tranche seul »)
  const c3 = neuf(sur);
  await c3.creerTache({ titre: P50[0], date: JOUR, forcer: true });
  await c3.creerTache({ titre: P50[1], date: JOUR, forcer: true });
  assert.equal((await c3.nettoyerDoublons()).reunies.length, 1);
});

test('TAC9 (cahier) : seulement après l’avis du juge, une paire par question, à 0,50 oui et à 0,49 non ; juge en panne puis rétabli = question au passage suivant', async () => {
  assert.equal(similarite(P50[0], P50[1]), 0.5);
  assert.ok(similarite(P49[0], P49[1]) < 0.5 && similarite('cyan mint pois', 'cyan mint turquoise') < 0.5, 'sous 0,50 : aucune question');
  let panne = true, appels = 0;
  const c = neuf(async () => { appels++; if (panne) throw new Error('juge en panne'); return { verdict: 'doute', certitude: 60 }; });
  for (const t of [...P50, 'cyan mint pois', 'cyan mint turquoise']) await c.creerTache({ titre: t, date: JOUR, forcer: true });
  const soir1 = await c.nettoyerDoublons();
  assert.equal(soir1.questions, 0, 'juge en panne : aucune question');
  assert.equal(c.base.tables.qg_questions.length, 0);
  panne = false;
  const soir2 = await c.nettoyerDoublons();
  assert.equal(soir2.questions, 1, 'retenté au passage suivant : la question arrive après l’avis');
  const q = c.base.tables.qg_questions[0];
  assert.deepEqual([q.action.garder, q.action.retirer].map((id) => c.base.tables.qg_taches.find((t) => t.id === id).titre).sort(), [...P50].sort(), 'une seule paire, celle à 0,50');
  assert.equal((await c.nettoyerDoublons()).questions, 0, 'jamais reposée');
  assert.equal(c.base.tables.qg_questions.length, 1);
  assert.ok(appels >= 2);
});
