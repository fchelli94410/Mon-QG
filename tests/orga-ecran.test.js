// Refonte « organisation » — accueil É1 lu à partir d'une vue « jour » simulée, sans navigateur
// (ECR1, ECR2, ECR5, ECR6, DON1 à l'écran, SEC2 partie écran). Données inventées, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { maJournee, codeOrdre } from '../api/_coeur/regles.js';
import { accueil, toutVoir, aSavoir, minutesParis, messageErreur, TACHES_ACCUEIL } from '../public/jour.js';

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

test('ECR1 : le matin, l’accueil montre d’abord les 3 premières tâches de la liste, dans l’ordre TAC8', () => {
  const v = pleine();
  const html = accueil(v, { maintenant: MATIN });
  const ids = [...html.matchAll(/data-ligne="tache" class="ligne" data-id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(TACHES_ACCUEIL, 3);
  assert.deepEqual(ids, v.lignes.slice(0, 3).map((l) => l.id), '3 tâches en tête = les 3 premières de la liste');
  assert.deepEqual(ids, ['t3', 't2', 'e1'], 'à la main, le retard, et l’échéance du jour gardée dans les 3 premières (GAR2)');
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

test('ECR2 ligne 5 (relecture G2) : la question et le rendez-vous de moins d’1 h restent toujours à un appui', () => {
  const PRES = new Date('2026-12-08T14:20:00');
  const alerte = { manque: [{ source: 'D4', texte: 'Agenda pas lu : les rendez-vous ne sont pas affichés.' }], alertes_robots: [{ robot: 'tri', texte: 'Robot des mails arrêté' }] };
  // alerte pas encore vue + question : l'alerte d'abord, et sa fenêtre « À savoir » finit par la question (Oui / Non)
  const v = pleine(alerte);
  const l5 = ligneCinq(accueil(v, { maintenant: MATIN }));
  assert.match(l5, /data-alertes[\s\S]*Agenda pas lu[\s\S]*puis ta question/);
  const fenetre = aSavoir(v);
  assert.match(fenetre, /Agenda pas lu[\s\S]*Robot des mails arrêté[\s\S]*data-q="q1"[\s\S]*data-choix="Oui"/, 'la question est dans la fenêtre, à un appui');
  assert.match(fenetre, /outlook-co">Reconnecter Outlook/, 'agenda pas lu (D4) : « Reconnecter Outlook » proposé');
  assert.doesNotMatch(aSavoir(pleine({ alertes_robots: ['Robot arrêté'] })), /Reconnecter Outlook/);
  // alerte déjà montrée aujourd'hui : elle passe derrière la question
  const vues = ['Agenda pas lu : les rendez-vous ne sont pas affichés.', 'Robot des mails arrêté'];
  assert.match(ligneCinq(accueil(v, { maintenant: MATIN, vues })), /data-q="q1"[\s\S]*data-choix="Non"/);
  assert.match(ligneCinq(accueil(pleine({ ...alerte, questions: [] }), { maintenant: MATIN, vues })), /Agenda pas lu/, 'sans question, l’alerte reste');
  // rendez-vous dans moins d'1 h : jamais caché, ni par une alerte ni par la question ; elles restent à un appui en dessous
  const proche = ligneCinq(accueil(v, { maintenant: PRES }));
  assert.match(proche, /Dans 40 min[\s\S]*15 h · Rendez-vous inventé[\s\S]*class="a-aussi" data-alertes>À savoir \(2\) et ta question/);
  assert.match(ligneCinq(accueil(pleine(), { maintenant: PRES })), /Dans 40 min[\s\S]*class="a-aussi" data-ouvrir-q>Une question pour toi/);
  assert.match(ligneCinq(accueil(v, { maintenant: PRES, vues })), /Dans 40 min[\s\S]*Une question pour toi/);
  for (const html of [accueil(v, { maintenant: PRES }), accueil(v, { maintenant: MATIN }), accueil(v, { maintenant: MATIN, vues })]) assert.ok(nbLignes(html) <= 7);
  // l'heure des rendez-vous est celle de Paris, même si l'appareil est à une autre heure (13 h 20 en temps universel = 14 h 20 à Paris)
  assert.match(ligneCinq(accueil(pleine(), { maintenant: new Date('2026-12-08T13:20:00Z') })), /Dans 40 min/);
  assert.equal(minutesParis(new Date('2026-12-08T07:05:00Z')), 8 * 60 + 5);
});

test('ORA2 : le lien « Parler avec Siri » reste, dans « Tout voir »', () => {
  assert.match(toutVoir(pleine()), /<a class="lien-bas" href="\/siri\.html">Parler avec Siri<\/a>/);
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
  const js = lire('public/jour-plus.js') + lire('public/jour.js');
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
  assert.equal(nbLignes(accueil(avec, { maintenant: MATIN })), nbLignes(accueil(sans, { maintenant: MATIN })));
  assert.ok(!/noublie|N’oublie pas/.test(accueil(avec, { maintenant: MATIN })), 'jamais sur l’accueil');
});
