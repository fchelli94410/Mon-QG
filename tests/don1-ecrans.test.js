// DON1 (cahier agenda, l. 258 ; décision C90) : si une source D1, D3, D4 ou D6 ne répond pas, l'écran le dit en clair ; jamais
// une liste vide ni un faux zéro. Critères : 4 pannes simulées → 4 messages justes dans « À savoir » ; n = pannes + alertes ;
// 0 rouge pour une alerte ; 503 qui porte le message montré seul ; D3 entièrement illisible = « Je n'arrive pas à lire tes
// données » avec « Réessayer ». Base en mémoire, données inventées, aucun réseau (sans Outlook, l'agenda D4 n'est jamais lu).
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { jourParis, ajouterJours } from '../api/_coeur/dates.js';
import { lireVue, lecteurs, avertissementSources } from '../api/_coeur/api.js';
import { readFileSync } from 'node:fs';
import { accueil, etatErreur, esc, CLE_ALERTES_VUES } from '../public/accueil.js';
import { aSavoir, infosDe, garderVues } from '../public/asavoir.js';

import { toutVoir } from '../public/tout.js';
import { pageAttends } from '../public/attends.js';
import { messageErreur } from '../public/jour.js';

const H = 3600e3;
const AUJ = jourParis();
const NOMS = ['Tri des mails', 'Mémoire et robots de nuit', 'Rangement de nuit des mails', 'Copie de la sauvegarde'];
const robots = (etats, quand = new Date().toISOString()) => ({ quand, jour: quand.slice(0, 10), robots: NOMS.map((nom, i) => ({ nom, etat: etats[i] || 'ok', quand, ...(etats[i] === 'rouge' ? { detail: 'passage raté' } : {}) })), rouges_du_jour: [] });
const triVieux = () => { const v = new Date(Date.now() - 2 * 24 * H).toISOString(); return { quand: v, statut: 'OK', ok_le: v }; };
const triFrais = () => { const n = new Date().toISOString(); return { quand: n, statut: 'OK', ok_le: n }; };
/** Lecture d'une vue avec les lecteurs Notion (dossiers, idées) remplacés : aucun réseau. */
async function vue(nom, base, params = {}) {
  const { projets, idees } = lecteurs;
  lecteurs.projets = async () => []; lecteurs.idees = async () => [];
  try { return await lireVue(nom, params, coeur({ base, qui: 'ecran' })); } finally { lecteurs.projets = projets; lecteurs.idees = idees; }
}
const sources = (v) => v.manque.map((m) => m.source).filter(Boolean).sort();

test('DON1 critère 1 : 4 pannes simulées (D1, D3, D4, D6) + 1 robot rouge → 4 messages justes dans « À savoir », n = pannes + alertes', async () => {
  const base = baseMemoire({ qg_taches: [{ id: 't1', cle: 'a', titre: 'Tâche inventée', statut: 'ouverte', date: AUJ }] });
  base.kv.set('tri:dernier', triVieux()); // D1 : tri pas passé depuis 2 jours
  base.kv.set('robots:etat', robots(['ok', 'ok', 'rouge', 'inconnu'])); // D6 : un robot inconnu ; MES4 : un robot rouge
  // D3 en partie : fiches des dossiers jamais copiées (« Dossiers ? ») ; D4 : pas d'Outlook dans les tests
  const v = await vue('jour', base);
  assert.deepEqual([...new Set(sources(v))], ['D1', 'D3', 'D4', 'D6']);
  assert.match(v.manque.find((m) => m.source === 'D1').texte, /^Mails non lus depuis le /);
  assert.match(v.manque.find((m) => m.source === 'D3').texte, /^Dossiers en cours : illisibles/);
  assert.equal(v.manque.find((m) => m.source === 'D4').texte, 'Agenda pas lu : les rendez-vous ne sont pas affichés.');
  assert.match(v.manque.find((m) => m.source === 'D6').texte, /^État des robots inconnu \(Copie de la sauvegarde\)/);
  assert.equal(v.alertes_robots.length, 1);
  const n = v.manque.length + v.alertes_robots.length;
  const page = aSavoir(v);
  assert.equal(infosDe(v).length, n, 'une ligne par information dans « À savoir »');
  for (const m of [...v.manque, ...v.alertes_robots]) assert.ok(page.includes(esc(m.texte)), `message dit : ${m.texte}`);
  const html = accueil(v);
  assert.match(html, new RegExp(`À savoir \\(${n}\\)`), 'n = pannes + alertes sur l’accueil');
  const bouton = html.match(/<button class="([^"]*)"[^>]*data-alertes>/);
  assert.ok(bouton && /\bligne-bleue\b/.test(bouton[1]), 'ligne bleue');
  assert.doesNotMatch(bouton[1], /rouge|retard|corail/, '0 rouge pour une alerte');
});

test('DON1 critère 2 : Tout voir dit les mêmes pannes communes que l’accueil (D1, D6, robot rouge), jamais une liste « à jour » muette', async () => {
  const base = baseMemoire({ qg_taches: [{ id: 't1', cle: 'a', titre: 'Tâche inventée', statut: 'ouverte', date: AUJ }] });
  base.kv.set('tri:dernier', triVieux());
  base.kv.set('robots:etat', robots(['rouge', 'ok', 'ok', 'inconnu']));
  const v = await vue('tout', base);
  assert.deepEqual(sources(v), ['D1', 'D6']);
  assert.equal(v.alertes_robots.length, 1);
  assert.match(toutVoir(v), new RegExp(`data-alertes>.*À savoir \\(${v.manque.length + 1}\\)`));
  // sources à jour : rien de plus que les lignes propres à Tout voir
  const ok = baseMemoire({ qg_taches: [] });
  ok.kv.set('tri:dernier', triFrais()); ok.kv.set('robots:etat', robots([]));
  const w = await vue('tout', ok);
  assert.deepEqual(w.manque, []); assert.deepEqual(w.alertes_robots, []);
  assert.doesNotMatch(toutVoir(w), /À savoir/);
});

test('DON1 critère 3 : J’attends dit « Mails non lus depuis … » quand le tri ne passe plus (aucune attente fermée seule) ; pas les autres robots', async () => {
  const base = baseMemoire({ qg_taches: [], qg_relances: [{ id: 'a', objet: 'Devis inventé', genre: 'attente', statut: 'ouverte', envoye_le: ajouterJours(AUJ, -3), prochaine: ajouterJours(AUJ, 3), version: 1, cree_le: `${AUJ}T08:00:00Z` }] });
  base.kv.set('tri:dernier', triVieux());
  base.kv.set('robots:etat', robots(['ok', 'ok', 'ok', 'inconnu']));
  const v = await vue('attente', base);
  assert.deepEqual(sources(v), ['D1']);
  assert.deepEqual(v.attentes.map((x) => x.id), ['a'], 'la liste reste montrée');
  assert.match(pageAttends(v), /class="ligne-info">.*Mails non lus depuis le /);
  // la fiche d'une attente ne change pas
  const f = await vue('attente', base, { id: 'a' });
  assert.ok(!(f.manque || []).some((m) => m.source === 'D1'));
  // tri à jour : pas de ligne
  base.kv.set('tri:dernier', triFrais());
  assert.deepEqual((await vue('attente', base)).manque, []);
});

test('DON1 critère 4 : D3 entièrement illisible sur chaque page v4 → 503 « Je n’arrive pas à lire tes données » avec Réessayer, jamais une liste vide', async () => {
  for (const nom of ['jour', 'tout', 'attente', 'agenda', 'dossiers4', 'reponses', 'faitseul']) {
    const base = baseMemoire();
    base.lire = async () => { throw new Error('base 503'); };
    const e = await vue(nom, base).then(() => null, (x) => x);
    assert.ok(e && Array.isArray(e.manque), `${nom} : erreur avec manque`);
    assert.deepEqual(e.manque.map((m) => m.source), ['D3'], nom);
    const ecran = etatErreur(messageErreur({ ...e, status: 503 }));
    assert.match(ecran, /role="alert"/);
    assert.match(ecran, /Je n’arrive pas à lire tes données/);
    assert.match(ecran, /data-reessayer>.*Réessayer/);
    assert.doesNotMatch(ecran, /Pas de réseau/, `${nom} : le message de panne est montré seul`);
  }
});

test('DON1 critère 3 bis (C90, M1) : J’attends dit l’alerte et l’état inconnu du robot Mémoire (il ferme les attentes), pas ceux des autres robots', async () => {
  const base = baseMemoire({ qg_taches: [], qg_relances: [] });
  base.kv.set('tri:dernier', triFrais());
  base.kv.set('robots:etat', robots(['ok', 'rouge', 'rouge', 'ok']));
  const v = await vue('attente', base);
  assert.deepEqual(v.alertes_robots.map((a) => a.robot), ['Mémoire et robots de nuit']);
  assert.match(pageAttends(v), /Robot « Mémoire et robots de nuit » en panne/);
  assert.doesNotMatch(pageAttends(v), /Rangement de nuit/);
  base.kv.set('robots:etat', robots(['ok', 'inconnu', 'ok', 'inconnu']));
  assert.deepEqual((await vue('attente', base)).manque.map((m) => m.texte), ['État des robots inconnu (Mémoire et robots de nuit, Copie de la sauvegarde) : à faire vérifier par Claude.']);
  base.kv.delete('robots:etat'); // état jamais lu : inconnu pour tous, donc dit
  assert.deepEqual(sources(await vue('attente', base)), ['D6']);
});

test('C90 (F3, F-b) : état des robots abîmé → la vue s’affiche quand même, robots dits inconnus, mails jamais dits « non lus » pour autant', async () => {
  const base = baseMemoire({ qg_taches: [{ id: 't1', cle: 'a', titre: 'Tâche inventée', statut: 'ouverte', date: AUJ }] });
  base.kv.set('tri:dernier', triFrais());
  base.kv.set('robots:etat', { quand: new Date().toISOString(), robots: [null] }); // valeur abîmée : la lecture plante
  for (const nom of ['tout', 'attente', 'jour']) {
    const v = await vue(nom, base);
    assert.ok(sources(v).includes('D6'), nom + ' : robots dits inconnus');
    assert.ok(!sources(v).includes('D1'), nom + ' : tri à jour, mails pas dits « non lus » (F-b)');
  }
});

test('C90 (M2) : ma_journee et mes_relances avertissent Claude quand D1 ou D6 est en panne, jamais une liste présentée à jour', async () => {
  const base = baseMemoire();
  base.kv.set('tri:dernier', triVieux()); base.kv.set('robots:etat', robots(['ok', 'rouge', 'ok', 'rouge']));
  const c = coeur({ base, qui: 'claude' });
  for (const pour of /** @type {const} */ (['jour', 'attente'])) {
    const t = await avertissementSources(pour, c);
    assert.match(t, /^Attention, cette liste n’est peut-être pas à jour : Mails non lus depuis le .*Mémoire et robots de nuit.* Dis-le en clair avant la liste\.$/, pour);
    assert.doesNotMatch(t, /Copie de la sauvegarde/, pour + ' (F-a) : la copie de la sauvegarde ne rend pas la liste fausse');
  }
  // F-a : seule la copie de la sauvegarde en panne → aucun avertissement
  base.kv.set('tri:dernier', triFrais()); base.kv.set('robots:etat', robots(['ok', 'ok', 'ok', 'rouge']));
  assert.equal(await avertissementSources('jour', c), null);
  base.kv.set('tri:dernier', triFrais()); base.kv.set('robots:etat', robots([]));
  assert.equal(await avertissementSources('jour', c), null, 'tout va bien : aucun avertissement');
  const outils = readFileSync(new URL('../api/_outils_journee.js', import.meta.url), 'utf8') + readFileSync(new URL('../api/_outils_dossiers.js', import.meta.url), 'utf8');
  assert.ok(outils.includes("Promise.all([dossiersOuverts().catch(() => []), QG.journee(day), avertirSources('jour')])"), 'ma_journee : lu en parallèle');
  assert.ok(outils.includes("Promise.all([QG.relancesOuvertes(today), avertirSources('attente')])"), 'mes_relances : lu en parallèle');
  assert.equal(outils.split('...(avert ? { avertissement: avert } : {})').length - 1, 2, 'renvoyé par les deux outils');
});

test('C90 (F1) : liste vide avec une panne → jamais « Tout est à jour », une phrase neutre', () => {
  const panne = { aujourdhui: AUJ, lignes: [], fait: 0, faites_jour: [], manque: [{ source: 'D1', texte: 'Mails non lus depuis le 01/01 à 9 h 00.' }], alertes_robots: [], agenda: 'ok', rendez_vous: [] };
  for (const html of [accueil(panne), toutVoir({ ...panne, sections: [{ cle: 'retard', lignes: [] }, { cle: 'jour', lignes: [] }, { cle: 'demain', lignes: [] }, { cle: 'semaine', lignes: [] }], total: 0, ailleurs: {} })]) {
    assert.doesNotMatch(html, /Tout est à jour/);
    assert.ok(html.includes('Rien à faire ici pour l’instant.'));
  }
  assert.match(accueil({ ...panne, manque: [] }), /Tout est à jour/, 'sans panne : inchangé');
});

test('C90 (F2) : « À savoir » lit la vue de la page qui l’ouvre : même nombre que sa ligne bleue (Tout voir)', async () => {
  const base = baseMemoire({ qg_taches: [] });
  base.kv.set('tri:dernier', triVieux()); base.kv.set('robots:etat', robots(['rouge']));
  const v = await vue('tout', base);
  const n = Number((toutVoir(v).match(/À savoir \((\d+)\)/) || [])[1]);
  assert.ok(n >= 2, 'D1 + robot rouge');
  assert.equal(infosDe(v).length, n);
  assert.match(aSavoir(v), new RegExp(`${n} infos`));
  const jour = readFileSync(new URL('../public/jour.js', import.meta.url), 'utf8');
  assert.ok(jour.includes("const de = vue === 'asavoir' ? etat.asavoirDe : null;"));
  assert.ok(jour.includes('const source = de ? de.source : '));
  assert.ok(jour.includes("api('&vue=' + source + extra)"));
  assert.ok(jour.includes("if (etat.vue !== 'asavoir') etat.asavoirDe = etat.lu || null; charger('asavoir');"));
});

test('C90 (M-a, ECR17) : « À savoir » ouverte depuis une autre page finit aussi par la question du jour (vue « questions », même guichet)', async () => {
  const question = () => [{ id: 'q1', cle: 'essai:q1', statut: 'ouverte', posee_le: AUJ, cree_le: `${AUJ}T08:00:00Z`, choix: ['Oui', 'Non'], texte: 'Question inventée pour le test ?', contexte: {} }];
  const base = baseMemoire({ qg_taches: [], qg_questions: question() });
  base.kv.set('tri:dernier', triVieux()); base.kv.set('robots:etat', robots([]));
  const q = await vue('questions', base);
  const j = await vue('jour', baseMemoire({ qg_taches: [], qg_questions: question() }));
  assert.equal(q.questions.length, 1);
  assert.deepEqual(q.questions.map((x) => x.id), j.questions.map((x) => x.id), 'même question que l’accueil');
  assert.equal(q.lignes, undefined, 'lecture légère : pas la vue jour entière');
  const html = aSavoir({ ...(await vue('tout', base)), questions: q.questions });
  assert.match(html, /J’ai tout vu/); assert.doesNotMatch(html, /data-q="q1"/, 'C130 : plus de question à l’écran (Claude y répond)');
  const jour = readFileSync(new URL('../public/jour.js', import.meta.url), 'utf8');
  assert.ok(jour.includes("de && de.source !== 'jour' ? api('&vue=questions').catch(() => null) : null"));
  assert.ok(jour.includes('questions: q0.questions, questions_en_attente: q0.questions_en_attente'));
});

test('C90 (F-c) : « J’ai tout vu » complète les alertes déjà vues du jour, sans les écraser', () => {
  const m = new Map(); const stock = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  garderVues(['Alerte A'], stock, AUJ);
  garderVues(['Alerte B'], stock, AUJ);
  assert.deepEqual(JSON.parse(m.get(CLE_ALERTES_VUES)).textes.sort(), ['Alerte A', 'Alerte B']);
  garderVues(['Alerte C'], stock, ajouterJours(AUJ, 1));
  assert.deepEqual(JSON.parse(m.get(CLE_ALERTES_VUES)).textes, ['Alerte C'], 'un autre jour repart de zéro');
});
