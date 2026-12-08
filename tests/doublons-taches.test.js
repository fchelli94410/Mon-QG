// TAC3 et TAC9 (plan de tests § 4.2) : seuil « même tâche » à 0,90 ; tâches ressemblantes de 50 à 90 % : une question par
// paire (rang 4) au passage du soir ; moins de 50 % : deux tâches. Données inventées (mots sans sens), base en mémoire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { similarite, SEUIL_MEME, SEUIL_DOUTE } from '../api/_coeur/texte.js';
import { pairesRessemblantes, texteRegroupement, RANG_REGROUPEMENT } from '../api/_coeur/regroupement.js';

const JOUR = '2026-12-08';
const sansJuge = async () => ({ verdict: 'doute' }); // le juge n'est pas sûr : la décision revient à l'utilisateur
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

test('TAC9 : paires de 50 à 90 % ouvertes plus de 24 h sans question = 0, même au-delà du nombre d’appels au juge ; une question par paire', async () => {
  let appels = 0;
  const c = neuf(async () => { appels++; return { verdict: 'doute' }; });
  // 4 groupes de 3 tâches ressemblantes (3 paires chacun) = 12 paires, avec 5 appels au juge au plus
  const groupes = ['bleu vert', 'cyan mint', 'pois noix', 'chat loup'];
  for (const g of groupes) {
    const [x, y] = g.split(' ');
    for (const z of ['kiwi', 'lime', 'coco']) await c.creerTache({ titre: `${x} ${y} ${z}`, date: JOUR, forcer: true });
  }
  const b = await c.nettoyerDoublons({ max: 5 });
  assert.equal(appels, 5);
  const paires = pairesRessemblantes(ouvertes(c)).filter((p) => p.score >= SEUIL_DOUTE && p.score < SEUIL_MEME);
  assert.equal(paires.length, 12);
  const cles = new Set(c.base.tables.qg_questions.map((q) => q.cle));
  const sansQuestion = paires.filter((p) => !cles.has(`reunir:${[p.garder.id, p.retirer.id].sort().join(':')}`));
  assert.equal(sansQuestion.length, 0);
  assert.equal(b.questions, 12);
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
