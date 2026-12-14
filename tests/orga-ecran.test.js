// Refonte « organisation » — accueil v4 (maquette du 08/12) lu à partir d'une vue « jour » simulée, sans navigateur
// (ECR1, ECR2, ECR5, ECR6, DON1 à l'écran, SEC2 partie écran). Données inventées, aucun réseau. Le détail de l'accueil v4
// (anneau, phrases, teinte, « ? », tailles, couleurs) est dans tests/accueil-v4.test.js ; la mesure au navigateur dans tests/ecrans-v4.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { maJournee, codeOrdre } from '../api/_coeur/regles.js';
import { messageErreur } from '../public/jour.js';
import { aSavoir } from '../public/asavoir.js'; // lot 6 : « À savoir » devient une page (public/asavoir.js), même contenu
import { toutVoir } from '../public/tout.js'; // lot 2 : « Tout voir » sort de jour.js (public/tout.js)
import { accueil } from '../public/accueil.js';
const lire = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const JOUR = '2026-12-08';
const MATIN = new Date('2026-12-08T09:00:00');

// une journée chargée : 6 éléments dans la liste, question, rendez-vous, Fait seul, alertes, semaine
const taches = [
  { id: 't1', statut: 'ouverte', titre: 'Poster le colis inventé', date: JOUR, cree_le: '2026-12-01T08:00:00Z' },
  { id: 't2', statut: 'ouverte', titre: 'Tâche en retard', date: '2026-12-01', cree_le: '2026-11-30T08:00:00Z' },
  { id: 't3', statut: 'ouverte', titre: 'Rangée à la main', date: JOUR, ordre: codeOrdre(JOUR, 0), cree_le: '2026-12-02T08:00:00Z' },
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

test('ECR1 : l’accueil montre toutes les tâches du jour, dans l’ordre TAC8 du serveur (les 3 premières en tête)', () => {
  const v = pleine();
  const html = accueil(v, { maintenant: MATIN });
  const ids = [...html.matchAll(/<li class="ligne tache" data-id="([^"]+)"/g)].map((m) => m[1]);
  // 08/12 (modèle Things) : « En retard (n) » d'abord, puis le reste ; l'ordre TAC8 du serveur est gardé dans chaque groupe
  const retard = (l) => Number(l.retard) > 0;
  assert.deepEqual(ids, [...v.lignes.filter(retard), ...v.lignes.filter((l) => !retard(l))].map((l) => l.id), 'toute la liste, ordre du serveur dans chaque groupe');
  assert.deepEqual(ids.filter((id) => !v.lignes.find((l) => l.id === id && retard(l))).slice(0, 2), ['t3', 'e1'], 'à la main, puis l’échéance du jour gardée en tête (GAR2)');
  assert.ok(html.indexOf('class="journee') < html.indexOf('afaire-liste'), 'la carte de la journée, puis les tâches');
  assert.ok(html.includes('afaire-liste') && !html.includes('data-q="q1"'), 'C130 : plus de question à l’écran');
});

test('ECR2 : l’accueil défile (maquette v4) : en-tête, carte de la journée, rendez-vous, « À faire », « Faites », question, accès, +', () => {
  for (const v of [pleine(), pleine({ manque: [{ source: 'mails', texte: 'Mails non lus depuis 10 h' }] }), pleine({ questions: [] }), pleine({ lignes: [] }), {}]) {
    const html = accueil(v, { maintenant: MATIN });
    for (const morceau of ['class="titre', 'class="journee', 'afaire-liste', 'class="carte acces', 'class="plus" data-ajouter']) assert.ok(html.includes(morceau), morceau);
    assert.doesNotMatch(html, /undefined|null|NaN/, 'champs absents : rien d’affiché');
  }
  const css = lire('public/v4.css');
  assert.match(css, /html:has\(body\.v4\) \{[^}]*font-size: 17px/, '08/12 (décision de l’utilisateur) : base fixe 17 px ; le grand texte vient du réglage de l’appli');
  assert.match(css, /@media \(max-width: 1099px\) \{ body\.v4\.v-jour \.onglets \{ display: none; \} \}/, 'pas d’onglets sur l’accueil du téléphone');
  assert.doesNotMatch(css, /body\.v4 \.onglets \{ display: none/, 'C96 (ECR16) : les autres pages du téléphone gardent les onglets');
  assert.match(lire('public/jour.css'), /body\.v-jour \.onglets \{ display: none; \}/);
  for (const sel of ['\\.a4 \\.a-ligne', '\\.a4 \\.ligne-bleue', '\\.a4 \\.plus-info']) {
    const r = new RegExp(`${sel} \\{[^}]*min-height: (\\d+)px`).exec(css);
    assert.ok(r && Number(r[1]) >= 44, `${sel} : 44 pt au moins`);
  }
  assert.match(css, /--fond: #F8F5EF/, 'fond crème de la maquette');
});

test('ECR18 : « Fait seul (n) » dans les accès si n ≥ 1 (REL2 gardé) ; la page garde « Annuler »', () => {
  const html = accueil(pleine(), { maintenant: MATIN });
  assert.match(html, /data-vue="faitseul">.*<span class="nom">Fait seul<\/span><span class="nb">2<\/span>/);
  assert.doesNotMatch(accueil(pleine({ fait_seul: [] }), { maintenant: MATIN }), /Fait seul/);
  assert.match(lire('public/pages6.js'), /faitseul: \{[^}]*page: pageFaitSeul/); // lot 6 : la page « Fait tout seul » (public/faitseul.js)
  assert.match(lire('public/jour.js'), /\.\.\.Object\.fromEntries\(Object\.entries\(PAGES6\)/);
});

test('ECR17, DON1, MES4 : alertes derrière « À savoir (n) », qui finit par la question et propose « Reconnecter Outlook »', () => {
  const alerte = { manque: [{ source: 'D4', texte: 'Agenda pas lu : les rendez-vous ne sont pas affichés.' }], alertes_robots: [{ robot: 'tri', texte: 'Robot des mails arrêté' }] };
  const v = pleine(alerte);
  assert.match(accueil(v, { maintenant: MATIN }), /data-alertes>.*À savoir \(2\)/);
  assert.match(accueil(pleine({ alertes_robots: [{ texte: 'Robot en panne' }], manque: [{ source: 'mails' }] })), /À savoir \(2\)/, 'les deux comptées');
  const fenetre = aSavoir(v);
  assert.match(fenetre, /Agenda pas lu[\s\S]*Robot des mails arrêté/); assert.doesNotMatch(fenetre, /data-q="q1"/, 'C130 : plus de question dans « À savoir »');
  assert.match(fenetre, /outlook-co">Reconnecter Outlook/, 'agenda pas lu (D4) : « Reconnecter Outlook » proposé');
  assert.doesNotMatch(aSavoir(pleine({ alertes_robots: ['Robot arrêté'] })), /Reconnecter Outlook/);
  // la question et le rendez-vous à venir restent toujours sur l'accueil, même avec des alertes
  const html = accueil(v, { maintenant: new Date('2026-12-08T13:20:00Z') });
  assert.match(html, /data-vue="rdv" aria-label="Prochain rendez-vous : Rendez-vous inventé, à 15:00, dans 40 min"/, 'heure de Paris');
  assert.doesNotMatch(html, /data-q="q1"/, 'C130 : plus de question à l’écran');
});

test('ORA2 : le lien « Parler avec Siri » reste, dans « Tout voir »', () => {
  assert.match(toutVoir(pleine()), /<a class="a-ligne lien-bas" href="\/siri\.html">[\s\S]*?<span class="nom">Parler avec Siri<\/span>/);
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
  assert.match(toutVoir(pleine()), /data-vue="idees">[\s\S]*?<span class="nom">Idées</);
});

test('ECR6 : 0 lien « Métriques » à l’écran ; les mesures restent calculées en coulisse (MES2)', async () => {
  for (const html of [accueil(pleine(), { maintenant: MATIN }), toutVoir(pleine()), lire('public/index.html')]) assert.doesNotMatch(html, /Métriques|data-vue="metriques"/);
  assert.doesNotMatch(lire('public/jour.js'), /metriques\(d\)|data-vue="metriques"/, 'plus d’écran Métriques');
  const { metriques } = await import('../api/_coeur/regles.js');
  const m = metriques({ taches: [{ id: 'a', statut: 'ouverte', titre: 'x' }], relances: [], historique: [], questions: [] }, JOUR);
  assert.equal(m.ouvertes, 1, 'le serveur calcule toujours les compteurs');
});

test('DOS1 / ECR5 : aucun dossier ni idée sur l’accueil (lien « Dossiers » seulement, sans nombre jusqu’au lot 5)', () => {
  const html = accueil(pleine(), { maintenant: MATIN });
  assert.doesNotMatch(html, /Dossier en cours inventé|Idée secrète/);
  assert.match(html, /data-vue="projets">.*?<span class="nom">Dossiers<\/span><svg/);
});

test('SEC2 écran : aucun mot de passe, jeton ni clé dans ce que l’accueil et « Tout voir » affichent', () => {
  // faux secrets fabriqués morceau par morceau (aucun motif de secret écrit en clair dans le dépôt)
  const mdp = ['Motde', 'passe', '-Invente-42'].join('');
  const jeton = ['ey', 'J', 'hbGciOiJIUzI1NiJ9', '.invente'].join('');
  const cle = ['sk', 'ant', 'inventee0123456789abcdef'].join('-');
  const secret = { mot_de_passe: mdp, mdp, jeton, cle_api: cle };
  const v = pleine({ ...secret, lignes: pleine().lignes.map((l) => ({ ...l, ...secret })), questions: [{ id: 'q', titre: 'Question ?', ...secret }], alertes_robots: [{ robot: 'tri', texte: 'Robot arrêté', ...secret }] });
  for (const html of [accueil(v, { maintenant: MATIN }), toutVoir(v), aSavoir(v)]) {
    for (const s of [mdp, jeton.slice(0, 8), cle.slice(0, 7), 'type="password"', 'pass' + 'word=']) assert.ok(!html.includes(s), 'rien de secret à l’écran');
  }
});

// ---------- ECR4 et ECR7 (agent ecran2) ----------
import { nOubliePas as reglageNOubliePas } from '../api/_reglages_ecran.js';
import { nOubliePas, avancerJour } from '../public/jour-plus.js';

test('ECR4 : animations douces sous 1 s, coupées si l’appareil demande moins de mouvement, aucun son', () => {
  const css = lire('public/jour.css');
  const plus = css.slice(css.indexOf('.d-barre'));
  const durees = [...plus.matchAll(/(?:animation|transition)\s*:[^;]*?(\d*\.?\d+)(m?s)\b/g)].map((m) => (m[2] === 'ms' ? Number(m[1]) / 1000 : Number(m[1])));
  assert.ok(durees.length >= 3, 'barre du dossier, barre du jour, mot de fin');
  assert.ok(durees.every((d) => d > 0 && d < 1), `durées : ${durees.join(', ')} s`);
  assert.match(css, /prefers-reduced-motion: reduce\)\s*\{[^}]*\.d-barre i, \.mot-fin \{ animation: none/);
  const js = lire('public/jour-plus.js') + lire('public/jour.js') + lire('public/accueil.js');
  assert.ok(!/new Audio|AudioContext|\.play\(|speechSynthesis\.speak\(.*(fini|Journée)/i.test(lire('public/jour-plus.js')), 'aucun son dans les animations');
  assert.match(js, /motFin\('Dossier fini'\)/);
  assert.match(js, /journeeFinie\(j\)/);
  // la barre du jour avance après un Fait (sans navigateur : un faux morceau de page)
  const b = { textContent: '2' }, i = { style: {} }, t = { textContent: '2 faites sur 3', set innerHTML(h) { this.h = h; } };
  const racine = { querySelector: (s) => ({ '.a-prog b': b, '.a-jauge i': i, '.a-prog': t }[s]) };
  assert.equal(avancerJour(racine), true, '3 sur 3 : journée finie');
  assert.equal(i.style.width, '100%');
});

test('ECR7 : « N’oublie pas » (champ noublie) dans la fiche d’une tâche ; jamais le détail ; un seul réglage l’éteint ; rien de plus sur l’accueil', async () => {
  assert.equal(reglageNOubliePas({ nOubliePas: false }), false);
  assert.equal(reglageNOubliePas({}), true, 'allumé par défaut (à l’essai)');
  const cfg = JSON.parse(lire('config/organisation.json'));
  assert.equal(typeof cfg.ecran.nOubliePas, 'boolean');
  const l = { genre: 'tache', detail: 'Détail long qui ne doit pas sortir', noublie: 'Prendre le dossier bleu (paul@exemple.test) et la clé' };
  assert.equal(nOubliePas(l, true), '<p class="noublie"><b>N’oublie pas :</b> Prendre le dossier bleu et la clé</p>', 'sans adresse');
  assert.equal(nOubliePas(l, false), '', 'éteint par le réglage');
  assert.equal(nOubliePas({ genre: 'attente', detail: 'x' }, true), '', 'tâches seulement');
  assert.equal(nOubliePas({ genre: 'tache', detail: 'Seulement un détail' }, true), '', 'sans champ noublie : rien (pas le détail)');
  // le cœur garde le champ (qg_etat noublie:<id>) et la vue le pose sur les tâches
  const { noterNoublie, avecNoublie } = await import('../api/_coeur/noublie.js');
  const { baseMemoire } = await import('../api/_coeur/base.js');
  const base = baseMemoire();
  await noterNoublie(base, 't1', '  Les photos  d’identité ');
  const items = [{ genre: 'tache', id: 't1' }, { genre: 'tache', id: 't2' }, { genre: 'relance', id: 't1' }];
  await avecNoublie(base, items);
  assert.deepEqual(items.map((x) => x.noublie), ['Les photos d’identité', undefined, undefined]);
  await noterNoublie(base, 't1', '');
  assert.equal((await avecNoublie(base, [{ genre: 'tache', id: 't1' }]))[0].noublie, undefined, 'vide = effacé');
  const avec = pleine({ n_oublie_pas: true, lignes: maJournee({ taches: taches.map((x) => ({ ...x, detail: 'Penser au carnet', noublie: 'Le carnet' })), relances }, JOUR).lignes });
  const sans = pleine({ n_oublie_pas: false });
  const nb = (html) => (html.match(/class="ligne tache"/g) || []).length;
  assert.equal(nb(accueil(avec, { maintenant: MATIN })), nb(accueil(sans, { maintenant: MATIN })), 'autant de lignes, rien de plus sur l’accueil');
  assert.ok(!/noublie|N’oublie pas/.test(accueil(avec, { maintenant: MATIN })), 'jamais sur l’accueil');
});
