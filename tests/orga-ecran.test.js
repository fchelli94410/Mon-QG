// Refonte « organisation » — accueil É1 lu à partir d'une vue « jour » simulée, sans navigateur
// (ECR1, ECR2, ECR5, ECR6, DON1 à l'écran, SEC2 partie écran). Données inventées, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { maJournee } from '../api/_coeur/regles.js';
import { accueil, toutVoir, messageErreur, TACHES_ACCUEIL } from '../public/jour.js';

const lire = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const JOUR = '2026-12-08';
const MATIN = new Date('2026-12-08T09:00:00');
const nbLignes = (html) => (html.match(/data-ligne="/g) || []).length;
const ligneCinq = (html) => /data-ligne="5"[^>]*>([\s\S]*?)<(?:nav|\/section><nav)/.exec(html)?.[0] || '';
const texte = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

// une journée chargée : 6 éléments dans la liste, question, rendez-vous, Fait seul, alertes, semaine
const taches = [
  { id: 't1', statut: 'ouverte', titre: 'Poster le colis inventé', date: JOUR, cree_le: '2026-12-01T08:00:00Z' },
  { id: 't2', statut: 'ouverte', titre: 'Tâche en retard', date: '2026-12-01', cree_le: '2026-11-30T08:00:00Z' },
  { id: 't3', statut: 'ouverte', titre: 'Rangée à la main', date: JOUR, ordre: 1, cree_le: '2026-12-02T08:00:00Z' },
  { id: 't4', statut: 'ouverte', titre: 'Encore une', date: JOUR, cree_le: '2026-12-03T08:00:00Z' }
];
const relances = [
  { id: 'r1', statut: 'ouverte', genre: 'attente', objet: 'Devis inventé', contact: 'Société Exemple', prochaine: '2026-12-05' },
  { id: 'e1', statut: 'ouverte', genre: 'echeance', objet: 'Taxe inventée', prochaine: JOUR }
];
const pleine = (plus = {}) => ({
  aujourdhui: JOUR, lignes: maJournee({ taches, relances }, JOUR).lignes, fait: 2,
  questions: [{ id: 'q1', titre: 'Le mail reçu est-il la réponse attendue ?', qui: 'Exemple' }], questions_en_attente: 3,
  rendez_vous: [{ id: 'v1', titre: 'Rendez-vous inventé', debut: '2026-12-08T15:00' }],
  fait_seul: [{ id: 'f1', titre: 'Attente fermée seule' }, { id: 'f2', titre: 'Autre' }],
  semaine: ['Taxe jeu.', 'Rendez-vous ven. 10 h'], idees: [{ titre: 'Idée secrète inventée' }],
  projets: [{ id: 'p1', titre: 'Dossier en cours inventé' }], ...plus
});

test('ECR1 : le matin, l’accueil montre d’abord les 3 premières tâches de la liste, dans l’ordre TAC8', () => {
  const v = pleine();
  const html = accueil(v, { maintenant: MATIN });
  const ids = [...html.matchAll(/data-ligne="tache" class="ligne" data-id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(TACHES_ACCUEIL, 3);
  assert.deepEqual(ids, v.lignes.slice(0, 3).map((l) => l.id), '3 tâches en tête = les 3 premières de la liste');
  assert.deepEqual(ids, ['t3', 't2', 'r1'], 'à la main, puis les retards (la relance due compte comme une tâche, TAC7)');
  assert.ok(html.indexOf('data-ligne="tache"') < html.indexOf('data-ligne="5"'), 'les tâches viennent avant le reste');
});

test('ECR2 : l’accueil tient en 7 lignes au plus, quels que soient les contenus ; 5 lignes aux tailles « accessibilité »', () => {
  const cas = [pleine(), pleine({ manque: [{ source: 'mails', texte: 'Mails non lus depuis 10 h' }] }), pleine({ questions: [] }), pleine({ lignes: [] }),
    pleine({ alertes_robots: ['Robot des mails arrêté', 'Robot des documents en retard', 'Un troisième'] }), {}];
  for (const v of cas) {
    const html = accueil(v, { maintenant: MATIN });
    assert.ok(nbLignes(html) <= 7, `≤ 7 lignes (vu ${nbLignes(html)})`);
    assert.equal((html.match(/data-ligne="5"/g) || []).length, 1, 'ligne 5 : un seul contenu');
    for (const n of ['1', '6', '7']) assert.equal((html.match(new RegExp(`data-ligne="${n}"`, 'g')) || []).length, 1, `ligne ${n} présente`);
  }
  assert.equal(nbLignes(accueil(pleine(), { maintenant: MATIN })), 7);
  const grand = accueil(pleine(), { maintenant: MATIN, grand: true });
  assert.equal(nbLignes(grand), 5, 'repli : barre, 1 tâche, ligne du moment, liens, Ajouter');
  assert.match(texte(grand), /Tout voir \(6\)/, 'rien n’est caché : le reste est dans « Tout voir »');
  // ce que le navigateur doit respecter (mesure au navigateur : rendu, plus bas)
  const css = lire('public/jour.css');
  assert.match(css, /font: -apple-system-body/, 'le texte suit la taille choisie dans l’iPhone');
  assert.match(css, /body\.v-jour \{[^}]*font-size: 1\.294rem/, 'base 22 pt au cran normal (spec § 2)');
  assert.match(css, /body\.v-jour \.onglets \{ display: none; \}/, 'pas d’onglets sur l’accueil du téléphone');
  for (const sel of ['\\.a-taches \\.rond', '\\.a-question \\.choix button', '\\.a-liens button']) {
    const r = new RegExp(`${sel} \\{[^}]*(?:width|min-height): (\\d+)px`).exec(css);
    assert.ok(r && Number(r[1]) >= 56, `${sel} : 56 pt au moins`);
  }
  assert.match(css, /--fond: #F6F5F1/, 'fond crème');
  assert.doesNotMatch(/body\.v-jour \{[^}]*\}/.exec(css)[0], /#000\b|#111/, 'jamais de noir');
});

test('ECR2 ligne 1 : barre du jour et lien « Fait seul (n) » (REL2 gardé) ; « Rien de prévu aujourd’hui » sinon', () => {
  const html = accueil(pleine(), { maintenant: MATIN });
  assert.match(texte(html), /2 faites sur 8/);
  assert.match(html, /data-vue="faitseul">Fait seul \(2\)</);
  assert.match(texte(accueil({}, { maintenant: MATIN })), /Rien de prévu aujourd’hui/);
  assert.doesNotMatch(accueil({}, { maintenant: MATIN }), /Fait seul/);
  // la liste « Fait seul » avec Annuler reste à l'écran (ouverte par ce lien)
  assert.match(lire('public/jour.js'), /faitseul: \(d\) => faitSeul\(d\.fait_seul/);
});

test('ECR2 ligne 5 : donnée manquante et alertes des robots d’abord, puis rendez-vous proche, question, prochain rendez-vous, « Cette semaine »', () => {
  const avec = (plus, quand = MATIN) => ligneCinq(accueil(pleine(plus), { maintenant: quand }));
  assert.match(avec({ manque: [{ source: 'agenda', texte: 'Agenda pas lu' }] }), /Agenda pas lu/);
  assert.match(avec({ alertes_robots: ['Robot des mails arrêté depuis 2 jours'] }), /Robot des mails arrêté/, 'alertes des robots affichées si présentes');
  assert.match(avec({ alertes_robots: [{ texte: 'Robot en panne' }], manque: [{ source: 'mails' }] }), /mails : pas lu[\s\S]*Robot en panne/, 'les deux, en clair');
  assert.match(avec({}, new Date('2026-12-08T14:20:00')), /Dans 40 min/, 'rendez-vous dans moins d’1 h avant la question');
  assert.match(avec({}), /data-q="q1"[\s\S]*data-choix="Oui"[\s\S]*data-choix="Non"/, 'sinon la question du jour, Oui / Non');
  assert.match(avec({ questions: [] }), /Prochain rendez-vous[\s\S]*15 h/);
  assert.match(avec({ questions: [], rendez_vous: [] }), /Cette semaine[\s\S]*Taxe jeu\./);
  assert.doesNotMatch(accueil(pleine(), { maintenant: MATIN }), /undefined|null/, 'champs absents : rien d’affiché');
});

test('DON1 : une réponse 503 avec « manque » est montrée seule, sans « Pas de réseau : »', () => {
  assert.equal(messageErreur({ message: 'Service indisponible', manque: [{ source: 'base', texte: 'Je n’arrive pas à lire tes données' }] }), 'Je n’arrive pas à lire tes données');
  assert.equal(messageErreur({ message: 'Failed to fetch' }), 'Pas de réseau : Failed to fetch');
  assert.match(lire('public/jour.js'), /manque: j\.manque/, 'api() garde « manque » de la réponse d’erreur');
});

test('ECR5 : 0 idée sur l’accueil ; « Idées » derrière un lien, dans « Tout voir »', () => {
  const html = accueil(pleine(), { maintenant: MATIN });
  assert.doesNotMatch(html, /Idée|data-vue="idees"/);
  assert.doesNotMatch(lire('public/index.html'), /data-vue="idees"/, 'plus d’onglet Idées');
  assert.match(toutVoir(pleine()), /data-vue="idees">Idées</);
});

test('ECR6 : 0 lien « Métriques » à l’écran ; les mesures restent calculées en coulisse (MES2)', async () => {
  for (const html of [accueil(pleine(), { maintenant: MATIN }), toutVoir(pleine()), lire('public/index.html')]) assert.doesNotMatch(html, /Métriques|data-vue="metriques"/);
  assert.doesNotMatch(lire('public/jour.js'), /metriques\(d\)|data-vue="metriques"/, 'plus d’écran Métriques');
  const { metriques } = await import('../api/_coeur/regles.js');
  const m = metriques({ taches: [{ id: 'a', statut: 'ouverte', titre: 'x' }], relances: [], historique: [], questions: [] }, JOUR);
  assert.equal(m.ouvertes, 1, 'le serveur calcule toujours les compteurs');
});

test('DOS1 / ECR5 : aucun dossier ni idée sur l’accueil (lien « Dossiers » seulement)', () => {
  const html = accueil(pleine(), { maintenant: MATIN });
  assert.doesNotMatch(html, /Dossier en cours inventé|Idée secrète/);
  assert.match(html, /data-vue="projets">Dossiers</);
});

test('SEC2 écran : aucun mot de passe, jeton ni clé dans ce que l’accueil et « Tout voir » affichent', () => {
  const secret = { mot_de_passe: 'Motdepasse-Invente-42', mdp: 'Motdepasse-Invente-42', jeton: 'eyJhbGciOiJIUzI1NiJ9.inventé', cle_api: 'sk-ant-inventee0123456789abcdef' };
  const v = pleine({ ...secret, lignes: pleine().lignes.map((l) => ({ ...l, ...secret })), questions: [{ id: 'q', titre: 'Question ?', ...secret }] });
  for (const html of [accueil(v, { maintenant: MATIN }), toutVoir(v)]) {
    assert.doesNotMatch(html, /Motdepasse-Invente|eyJhbGci|sk-ant-|type="password"|password=/i);
  }
});
