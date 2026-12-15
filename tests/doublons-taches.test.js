// TAC3 et TAC9 (plan de tests § 4.2) : seuil « même tâche » à 0,90 ; tâches ressemblantes de 50 à 90 % : une question par
// paire (rang 4) au passage du soir ; moins de 50 % : deux tâches. Données inventées (mots sans sens), base en mémoire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { similarite, autreMarque, comparer, SEUIL_MEME, SEUIL_DOUTE } from '../api/_coeur/texte.js';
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

test('Relecture G1, puis C85 : « loyer 1 » / « loyer 2 », « SCI A » / « SCI B »… (score 1,000) → 0 réunion, 0 juge, 0 question', async () => {
  const PAIRES = [['Payer loyer 1', 'Payer loyer 2'], ['Appartement 3 : changer serrure', 'Appartement 4 : changer serrure'], ['Déclaration TVA SCI A', 'Déclaration TVA SCI B'], ['Acompte IS n°1', 'Acompte IS n°2']];
  for (const [a, b] of PAIRES) assert.equal(similarite(a, b), 1, `${a} / ${b} : la normalisation retire la différence`);
  const vues = [];
  const c = neuf(async (t, g) => { vues.push([g.titre, t.titre]); throw new Error('juge en panne'); });
  for (const [a, b] of PAIRES) { await c.creerTache({ titre: a, date: JOUR, forcer: true }); await c.creerTache({ titre: b, date: JOUR, forcer: true }); }
  const r = await c.nettoyerDoublons();
  assert.equal(r.reunies.length, 0, '0 réunion directe');
  assert.equal(r.questions, 0, 'juge en panne : rien n’est demandé');
  assert.equal(ouvertes(c).length, 8);
  assert.equal(vues.length, 0, 'C85 : deux choses différentes, jamais montrées au juge');
  // juge qui hésite : C85, aucune question non plus
  const c2 = neuf();
  for (const [a, b] of PAIRES) { await c2.creerTache({ titre: a, date: JOUR, forcer: true }); await c2.creerTache({ titre: b, date: JOUR, forcer: true }); }
  const r2 = await c2.nettoyerDoublons();
  assert.equal(r2.reunies.length, 0);
  assert.equal(r2.questions, 0);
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
  assert.equal(ouvertes(c4).length, 4, 'SCI A : créée, jamais fondue dans SCI B, sans question');
  assert.equal(c4.base.tables.qg_questions.length, 0);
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

// ---------- cahier TAC9 (texte exact, C85, décision du 09/12) ----------
// mêmes mots une fois retirés nombres, dates et lettres isolées, mais pas le même nombre ou la même lettre = deux choses DIFFÉRENTES
const PAIRES_AUTRES = [['Facture EDF 2025', 'Facture EDF 2026'], ['Appeler Martin lot 12', 'Appeler Martin lot 14'], ['Payer loyer 1', 'Payer loyer 2'], ['Déclaration TVA SCI A', 'Déclaration TVA SCI B']];
const sur = async () => ({ verdict: 'meme', raison: 'essai', certitude: 95 });

test('TAC9 (C85) : « Facture EDF 2025 » / « 2026 », « lot 12 » / « lot 14 »… jamais réunies, ni au soir ni à la création, même avec un juge sûr ; 0 question', async () => {
  for (const [a, b] of PAIRES_AUTRES) {
    assert.equal(autreMarque(a, b), true, `${a} / ${b}`);
    let juge = 0;
    const c = neuf(async () => { juge++; return sur(); });
    await c.creerTache({ titre: a, date: JOUR });
    const x = await c.creerTache({ titre: b, date: JOUR });
    assert.equal(x.action, 'cree', `${b} : créée à la création`);
    const s2 = await c.nettoyerDoublons();
    assert.equal(s2.reunies.length, 0);
    assert.equal(s2.questions, 0);
    assert.equal(ouvertes(c).length, 2);
    assert.equal(c.base.tables.qg_questions.length, 0);
    assert.equal(juge, 0, 'le juge n’est jamais appelé');
  }
});

test('TAC9 (C85) : « Payer loyer 1 » à « 6 » → 6 tâches, 0 question ; « loyer 2 » puis « loyer 3 » : aucune perte', async () => {
  const c = neuf(sur);
  for (let i = 1; i <= 6; i++) assert.equal((await c.creerTache({ titre: 'Payer loyer ' + i, date: JOUR })).action, 'cree');
  assert.equal((await c.nettoyerDoublons()).questions, 0);
  assert.equal(c.base.tables.qg_questions.length, 0);
  assert.equal(ouvertes(c).length, 6);
  // M1 : clé de la question « même tâche » = empreinte ET marques de la nouvelle tâche (deux créations jamais confondues)
  const c2 = neuf(sansJuge);
  await c2.creerTache({ titre: 'Appeler Martin pour le devis toiture', date: JOUR, forcer: true });
  const A = 'Appeler Martin devis toiture lot 2 vite', B = 'Appeler Martin devis toiture lot 3 vite';
  assert.equal(autreMarque(A, 'Appeler Martin pour le devis toiture'), false, 'un vrai doute avec la tâche ouverte');
  const q2 = await c2.creerTache({ titre: A, date: JOUR });
  const q3 = await c2.creerTache({ titre: B, date: JOUR });
  assert.deepEqual([q2.action, q3.action], ['question', 'question']);
  const qs = c2.base.tables.qg_questions;
  assert.equal(qs.length, 2, 'deux créations, deux questions (avant : même clé, la 2e perdue)');
  assert.deepEqual(qs.map((q) => q.action.donnees.titre).sort(), [A, B].sort(), 'chaque question garde SA tâche');
  for (const q of qs) await c2.repondre(q.id, 'Non');
  assert.deepEqual(ouvertes(c2).map((t) => t.titre).sort(), ['Appeler Martin pour le devis toiture', A, B].sort(), 'aucune perte');
  const c3 = neuf(sansJuge);
  await c3.creerTache({ titre: 'Payer loyer 2', date: JOUR });
  await c3.creerTache({ titre: 'Payer loyer 3', date: JOUR });
  assert.deepEqual(ouvertes(c3).map((t) => t.titre).sort(), ['Payer loyer 2', 'Payer loyer 3']);
});

test('TAC9 (C85) : « Binance avant le 29/11 » / « avant le 31 décembre » reste au juge ; juge en panne à la création = tâche créée, sans question, revue au soir', async () => {
  const A = 'Vider le compte Binance avant le 29/11', B = 'Retire tes actifs de Binance avant le 31 décembre';
  assert.equal(autreMarque(A, B), false, 'des mots en plus : pas « autre chose » d’office');
  let vus = 0;
  const c = neuf(async () => { vus++; return { verdict: 'meme', raison: 'même compte' }; });
  await c.creerTache({ titre: A, date: JOUR });
  const r = await c.creerTache({ titre: B, date: JOUR });
  assert.equal(r.raison, 'doublon_auto');
  assert.equal(vus, 1, 'le juge a tranché');
  // M2 : juge en panne → la tâche est créée normalement, sans question ; le passage du soir revoit la paire
  let panne = true;
  const c2 = neuf(async () => { if (panne) throw new Error('juge en panne'); return { verdict: 'doute', certitude: 60 }; });
  await c2.creerTache({ titre: A, date: JOUR });
  const r2 = await c2.creerTache({ titre: B, date: JOUR });
  assert.equal(r2.action, 'cree');
  assert.equal(c2.base.tables.qg_questions.length, 0);
  assert.equal(ouvertes(c2).length, 2);
  panne = false;
  assert.equal((await c2.nettoyerDoublons()).questions, 1, 'revue au passage du soir');
});

test('TAC9 (cahier) : seulement après l’avis du juge, une paire par question, à 0,50 oui et à 0,49 non ; juge en panne puis rétabli = question au passage suivant', async () => {
  assert.equal(similarite(P50[0], P50[1]), 0.5);
  assert.ok(similarite(P49[0], P49[1]) < 0.5 && similarite('cyan mint pois', 'cyan mint turquoise') < 0.5, 'sous 0,50 : aucune question');
  let panne = true, appels = 0;
  const c = neuf(async () => { appels++; if (panne) throw new Error('juge en panne'); return { verdict: 'doute', certitude: 60 }; });
  for (const t of [...P50, 'cyan mint pois', 'cyan mint turquoise']) await c.creerTache({ titre: t, date: JOUR, forcer: true });
  assert.equal((await c.nettoyerDoublons()).questions, 0, 'juge en panne : aucune question');
  assert.equal(c.base.tables.qg_questions.length, 0);
  panne = false;
  assert.equal((await c.nettoyerDoublons()).questions, 1, 'retenté au passage suivant : la question arrive après l’avis');
  const q = c.base.tables.qg_questions[0];
  assert.deepEqual([q.action.garder, q.action.retirer].map((id) => c.base.tables.qg_taches.find((t) => t.id === id).titre).sort(), [...P50].sort(), 'une seule paire, celle à 0,50');
  assert.equal((await c.nettoyerDoublons()).questions, 0, 'jamais reposée');
  assert.equal(c.base.tables.qg_questions.length, 1);
  assert.ok(appels >= 2);
});

// ---------- relecture de f4462a2a (C85) : vrai retour du juge en panne ; heures et dates sous une forme commune ----------
test('C85 : juge réel en panne à la création (« doute » sans certitude, juge.js) → tâche créée normalement, aucune question', async () => {
  const { jugerDoublon } = await import('../api/_coeur/juge.js');
  const vrai = (a, b, o) => jugerDoublon(a, b, { ...o, ia: async () => { throw new Error('IA injoignable'); } });
  assert.deepEqual(await vrai({ titre: 'x' }, { titre: 'y' }, { genre: 'tache' }), { verdict: 'doute', raison: 'pas de réponse sûre' }, 'le retour réel, sans erreur levée');
  const c = neuf(vrai);
  await c.creerTache({ titre: 'Appeler Inès pour le bail', date: JOUR });
  const r = await c.creerTache({ titre: 'Envoyer le bail à Inès', date: JOUR });
  assert.equal(r.action, 'cree');
  assert.equal(c.base.tables.qg_questions.length, 0);
  assert.equal(ouvertes(c).length, 2);
  assert.equal((await c.nettoyerDoublons()).questions, 0, 'au soir non plus, tant que le juge ne répond pas');
});

test('C85 : 14h / 14 h / 14h00 / 14:00 et 05/12 / 05/12/2026 / 2026-12-05 = la même tâche ; « 2 photos » / « les photos » passe au juge ; EDF 2025 / 2026, loyer 1 / 2 restent deux', async () => {
  const c = neuf(enPanne);
  assert.equal((await c.creerTache({ titre: 'Garage pour la voiture à 14h', date: JOUR })).action, 'cree');
  for (const t of ['Garage pour la voiture à 14 h', 'Garage pour la voiture à 14h00', 'Garage pour la voiture à 14:00']) assert.equal((await c.creerTache({ titre: t, date: JOUR })).action, 'maj', t);
  assert.equal((await c.creerTache({ titre: 'Rendre le formulaire le 05/12', date: JOUR })).action, 'cree');
  for (const t of ['Rendre le formulaire le 05/12/2026', 'Rendre le formulaire le 2026-12-05']) assert.equal((await c.creerTache({ titre: t, date: JOUR })).action, 'maj', t);
  assert.equal(ouvertes(c).length, 2);
  // un nombre d'un seul côté : le juge décide (ici il hésite : une question)
  let vus = 0;
  const c2 = neuf(async () => { vus++; return { verdict: 'doute', certitude: 60 }; });
  await c2.creerTache({ titre: 'Envoyer les photos', date: JOUR });
  assert.equal((await c2.creerTache({ titre: 'Envoyer 2 photos', date: JOUR })).action, 'question');
  assert.equal(vus, 1);
  for (const [a, b] of [['Facture EDF 2025', 'Facture EDF 2026'], ['Payer loyer 1', 'Payer loyer 2']]) assert.equal(autreMarque(a, b), true, `${a} / ${b}`);
  // api.js (vue jour) : un rendez-vous « … 14 h » se rattache encore à la tâche « … 14h » (comparer « même »)
  assert.equal(comparer('Garage pour la voiture 14 h', [{ titre: 'Garage pour la voiture 14h' }]).verdict, 'meme');
  assert.equal(comparer('Garage pour la voiture 15 h', [{ titre: 'Garage pour la voiture 14h' }]).verdict, 'nouveau', 'une autre heure : un autre rendez-vous');
});

// ---------- relecture de ab566a6c (C85) : formes communes pour la COMPARAISON seulement ; l'année écrite compte ----------
test('C85 : clés et empreintes en base inchangées (identiques à f4462a2a) pour les titres avec heure ou date', async () => {
  const { empreinte, cleTexte } = await import('../api/_coeur/texte.js');
  const AVANT = [ // valeurs calculées avec api/_coeur/texte.js de f4462a2a
    ['Garage pour la voiture à 14h', '14h garage voiture', '14h garage voiture #14h'],
    ['Garage pour la voiture à 14 h', '14 garage voiture', '14 garage voiture #14'],
    ['RDV 14:00 dentiste', '00 14 dentiste rdv', '00 14 dentiste rdv #0 14'],
    ['Rendre le formulaire le 05/12', '05 12 formulaire rendre', '05 12 formulaire rendre #12 5'],
    ['Rendre le formulaire le 05/12/2026', '05 12 2026 formulaire rendre', '05 12 2026 formulaire rendre #12 2026 5'],
    ['Payer CFE avant le 2026-12-15', '2026-12-15 cfe payer', '2026-12-15 cfe payer #12 15 2026'],
    ['Payer loyer 1/2', 'loyer payer', 'loyer payer #1 2']
  ];
  for (const [t, e, k] of AVANT) { assert.equal(empreinte(t), e, t); assert.equal(cleTexte(t), k, t); }
  // la clé « même tâche » d'une création avec heure : celle de f4462a2a (empreinte et marques brutes)
  const c = neuf(sansJuge);
  await c.creerTache({ titre: 'Appeler Martin pour le devis toiture', date: JOUR, forcer: true });
  await c.creerTache({ titre: 'Appeler Martin devis toiture lundi 14 h vite', date: JOUR });
  assert.deepEqual(c.base.tables.qg_questions.map((q) => q.cle.split(':').slice(2).join(':')), [cleTexte('Appeler Martin devis toiture lundi 14 h vite')]);
});

test('C85 : « Payer CFE avant le 15/12/2025 » / « 15/12/2026 » restent deux (création normale et forcée) ; « 05/12 » / « 05/12/2026 » = la même ; « 1/2 » n’est pas une date', async () => {
  const { formesCommunes, marquesEgales } = await import('../api/_coeur/texte.js');
  const A = 'Payer CFE avant le 15/12/2025', B = 'Payer CFE avant le 15/12/2026';
  assert.equal(autreMarque(A, B), true, 'deux années écrites qui diffèrent : deux tâches');
  let vus = 0;
  const c = neuf(async () => { vus++; return { verdict: 'meme', certitude: 95 }; });
  await c.creerTache({ titre: A, date: JOUR });
  assert.equal((await c.creerTache({ titre: B, date: JOUR })).action, 'cree', 'création normale');
  assert.equal(vus, 0, 'jamais montrées au juge');
  const c2 = neuf(sansJuge);
  await c2.creerTache({ titre: A, date: JOUR, source_id: 'essai:cfe:2025', forcer: true });
  assert.equal((await c2.creerTache({ titre: B, date: JOUR, source_id: 'essai:cfe:2026', forcer: true })).action, 'cree', 'création forcée, autre source_id');
  for (const k of [c, c2]) { assert.equal(ouvertes(k).length, 2); assert.equal((await k.nettoyerDoublons()).questions, 0); assert.equal(ouvertes(k).length, 2); }
  // une année d'un seul côté : seulement le jour et le mois
  assert.equal(marquesEgales('Rendre le formulaire le 05/12', 'Rendre le formulaire le 05/12/2026'), true);
  const c3 = neuf(enPanne);
  await c3.creerTache({ titre: 'Rendre le formulaire le 05/12', date: JOUR });
  assert.equal((await c3.creerTache({ titre: 'Rendre le formulaire le 05/12/2026', date: JOUR })).action, 'maj');
  // fraction : « 1/2 » reste « 1/2 » ; « 5/12 » est une date
  assert.match(formesCommunes('Couper 1/2 citron'), /1\/2/);
  assert.match(formesCommunes('Rendre le 5/12'), /5j12/);
  assert.equal(autreMarque('Couper 1/2 citron', 'Couper 1/4 citron'), true, 'deux fractions différentes : deux tâches');
});

test('C150 : deux tâches réunies, le texte ajouté est gardé même quand l’ancien est long', async () => {
  const { joindreDetail, DETAIL_REUNI_MAX } = await import('../api/_coeur/texte.js');
  assert.equal(joindreDetail(null, 'b'), 'b');
  assert.equal(joindreDetail('a'.repeat(1042), 'dossier 4521'), 'a'.repeat(1042) + ' · dossier 4521');
  const r = joindreDetail('a'.repeat(5000), 'dossier 4521');
  assert.ok(r.length <= DETAIL_REUNI_MAX && r.endsWith('… · dossier 4521'));
  assert.ok(joindreDetail('a', 'b'.repeat(5000)).length <= DETAIL_REUNI_MAX);
});
