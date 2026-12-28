// Ouverture rapide de l'accueil (Franck, 13/12 : « l'ouverture prend au moins 20 secondes ») et question du jour lisible (ECR10,
// capture de Franck). Lu sans navigateur ; adresses, noms et tâches inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { nomLisible, phraseQuestion, questionDuJour, avecGestes, noteDuGeste, noterGeste, oublierGeste, oublierGestesAvant, gestesNotes, journeeGardeeDuJour, garderJour, jourAppareil, accueil } from '../public/accueil.js';
import { pageQuestion } from '../public/question.js';

const lire = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const memoire = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const texte = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

test('ECR10 : un nom, jamais une adresse mail (personne, société, messagerie, domaine public)', () => {
  assert.equal(nomLisible('jean.dupont@gmail.com'), 'Jean Dupont', 'messagerie : la partie avant @');
  assert.equal(nomLisible('contact-serris@agence-inventee.fr'), 'Agence Inventee Serris', 'adresse générique : la société, puis ce qui reste');
  assert.equal(nomLisible('contact@agence-inventee.fr'), 'Agence Inventee');
  assert.equal(nomLisible('noreply@impots.gouv.fr'), 'Impots');
  assert.equal(nomLisible('factures@abc.fr'), 'ABC', 'nom court en capitales');
  assert.equal(nomLisible('Paul Inventé <paul@exemple.fr>'), 'Paul Inventé', 'le nom affiché d’abord');
  assert.equal(nomLisible('Société Exemple'), 'Société Exemple');
  assert.equal(nomLisible(''), '');
});

test('ECR10 : la question entière en une phrase (qui, quand, quoi + la question), noms à la place des adresses', () => {
  const q = { id: 'q1', titre: 'Mail de contact-serris@agence-inventee.fr le 10/12', sous: 'Est-ce la réponse que tu attendais pour « devis inventé » ?', qui: 'contact-serris@agence-inventee.fr', objet: 'Votre devis', oui: 'c’est réglé, je ne surveille plus ce dossier', non: 'je continue de surveiller', choix: ['Oui', 'Non'] };
  assert.equal(phraseQuestion(q), 'Mail d’Agence Inventee Serris le 10/12 : est-ce la réponse que tu attendais pour « devis inventé » ?');
  assert.equal(phraseQuestion({ ...q, sous: 'Ce mail de contact-serris@agence-inventee.fr du 10/12 est la réponse pour « devis inventé » ?' }),
    'Ce mail d’Agence Inventee Serris du 10/12 est la réponse pour « devis inventé » ?', 'la question dit déjà qui et quand : seule');
  assert.equal(phraseQuestion({ titre: 'Appeler le plombier inventé', sous: 'Tu as déjà la tâche « Plombier ». C’est la même chose ?' }), '« Appeler le plombier inventé » : tu as déjà la tâche « Plombier ». C’est la même chose ?');
  assert.equal(phraseQuestion({ titre: 'Fichier reçu le 10/12', objet: 'devis-invente.pdf', sous: 'Tu as déjà reçu « devis » de Paul ?' }), 'Fichier reçu le 10/12 (« devis-invente.pdf ») : tu as déjà reçu « devis » de Paul ?');
  assert.equal(phraseQuestion({ titre: 'Question seule inventée ?' }), 'Question seule inventée ?');

  const html = questionDuJour(q);
  assert.doesNotMatch(html, /@/, 'aucune adresse à lire');
  assert.match(html, /<p class="q-de">Agence Inventee Serris · «\u00a0Votre devis\u00a0»<\/p><p class="q-texte">Mail d’Agence Inventee Serris le 10\/12 : est-ce la réponse que tu attendais pour « devis inventé » \?<\/p>/);
  assert.match(html, /<button class="btn-plein" data-choix="Oui">Oui<\/button><small class="q-dit">C’est réglé, je ne surveille plus ce dossier<\/small>/, 'sous Oui : ce qu’il fait');
  assert.match(html, /<button class="btn-texte" data-choix="Non">Non<\/button><small class="q-dit">Je continue de surveiller<\/small>/, 'sous Non : ce qu’il fait');
  // la vue en grand dit la même phrase et le même nom
  const grand = pageQuestion(q);
  assert.match(grand, /<h1 class="q-grand" id="question-titre" tabindex="-1">Mail d’Agence Inventee Serris le 10\/12 : est-ce la réponse/);
  assert.match(grand, /<small>De<\/small><span>Agence Inventee Serris<\/span>/);
  assert.doesNotMatch(grand, /@/);
  // style : la question en grand, deux gros boutons côte à côte, le petit texte dessous
  const css = lire('public/v4.css');
  assert.match(css, /\.a4 \.q-texte \{[^}]*font-size: 1\.294rem/);
  assert.match(css, /\.a4 \.question \.choix \{[^}]*grid-template-columns: 1fr 1fr/);
  assert.match(css, /\.a4 \.question \.choix button \{[^}]*height: 56px/);
  assert.match(css, /\.a4 \.question \.q-dit \{[^}]*color: var\(--gris\)/, 'petit texte gris doux, jamais noir');
});

const AUJ = '2026-12-13';
const vueJour = (x = {}) => ({ aujourdhui: AUJ, fait: 1, en_retard: 1, faites_jour: [{ id: 'f0', titre: 'Faite inventée' }], attends: 0,
  lignes: [{ id: 't1', titre: 'Poster le colis inventé', retard: 0 }, { id: 't2', titre: 'Appeler le notaire inventé', retard: 2 }, { id: 't3', titre: 'Arroser la plante inventée', retard: 0 }], ...x });

test('Ouverture rapide : la journée gardée s’affiche seulement si elle est d’aujourd’hui (jour de l’appareil)', () => {
  const st = memoire(), midi = new Date(2026, 11, 13, 12, 0);
  assert.equal(jourAppareil(midi), AUJ);
  assert.equal(journeeGardeeDuJour(st, midi), null, 'rien de gardé : squelette');
  garderJour(vueJour(), st, new Date(2026, 11, 13, 8, 0));
  const x = journeeGardeeDuJour(st, midi);
  assert.equal(x.d.lignes.length, 3);
  assert.equal(x.lu, new Date(2026, 11, 13, 8, 0).toISOString(), 'heure de lecture : « Lu le … » sur la vue');
  assert.equal(journeeGardeeDuJour(st, new Date(2026, 11, 14, 7, 0)), null, 'journée de la veille : squelette');
  assert.match(accueil(x.d, { luLe: x.lu }), /class="a4 vue-gardee"/, 'la bande « Lu le … · mise à jour… » est celle de la vue gardée');
});

test('Ouverture rapide : les gestes faits pendant la lecture restent justes (jamais une ligne cochée qui revient)', () => {
  const st = memoire();
  noterGeste('t1', true, st, 1000);
  noterGeste('t2', false, st, 2000);
  const d = avecGestes(vueJour(), gestesNotes(st), 500);
  assert.deepEqual(d.lignes.map((l) => l.id), ['t3']);
  assert.equal(d.fait, 2, 'Fait : compte dans « faites »');
  assert.equal(d.en_retard, 0, 'la ligne en retard partie (Plus tard) : compteur juste');
  assert.deepEqual(d.faites_jour.map((l) => l.id), ['f0', 't1']);
  assert.deepEqual(avecGestes(vueJour(), gestesNotes(st), 1500).lignes.map((l) => l.id), ['t1', 't3'], 'une lecture partie après le geste le contient déjà');
  oublierGeste('t2', st);
  assert.deepEqual(gestesNotes(st).map((g) => g.id), ['t1'], 'Annuler : la ligne revient');
  oublierGestesAvant(1001, st);
  assert.deepEqual(gestesNotes(st), [], 'lecture réussie après le geste : note oubliée');
  assert.equal(avecGestes(vueJour(), [], 0).lignes.length, 3);
  // quel geste note quoi
  assert.deepEqual(noteDuGeste({ action: 'faite', id: 't1' }, AUJ), { fait: true });
  assert.deepEqual(noteDuGeste({ action: 'deplacer', id: 't1', date: '2026-12-14' }, AUJ), { fait: false });
  assert.equal(noteDuGeste({ action: 'deplacer', id: 't1', date: AUJ }, AUJ), null, 'remise à aujourd’hui : elle reste');
  assert.deepEqual(noteDuGeste({ action: 'relance_reponse', id: 'r1' }, AUJ), { fait: false });
  assert.equal(noteDuGeste({ action: 'annuler', id: 't1' }, AUJ), 'oublier');
  assert.equal(noteDuGeste({ action: 'note', id: 't1', texte: 'x' }, AUJ), null);
  assert.equal(noteDuGeste({ action: 'ajouter', texte: 'x' }, AUJ), null);
});

test('Ouverture rapide : jour.js montre la journée gardée avant la lecture, relit en arrière-plan sans faire sauter l’écran', () => {
  const src = lire('public/jour.js');
  const i = src.indexOf('journeeGardeeDuJour()'), j = src.indexOf("api('&vue=' + source + extra)");
  assert.ok(i > 0 && i < j, 'la journée gardée avant la lecture du serveur');
  assert.match(src, /n !== lectures/, 'une lecture plus ancienne n’écrase jamais une plus récente');
  assert.match(src, /while \(enVol > 0\)/, 'un geste en route : sa note d’abord');
  assert.match(src, /calme && occupe\(\)/, 'jamais pendant une saisie ni une carte ouverte');
  assert.match(src, /const y = window\.scrollY;[\s\S]*if \(calme\) window\.scrollTo\(0, y\)/, 'même défilement');
  assert.match(src, /noterGeste\(corps\.id, n\.fait\)/, 'chaque geste réussi est noté');
  assert.match(lire('public/v4.css'), /\.a4\.sans-entree \.arrive[^{]*\{ animation: none; \}/, 'rien ne remonte à la relecture');
  assert.match(lire('public/accueil.js'), /classList\.contains\('sans-entree'\)/, 'les chiffres ne recomptent pas');
});
