// Lot 4 de la refonte : vue « agenda » (api/_coeur/agendaVue.js) et rendus de public/agenda.js — AGE3, AGE5, DON1, G17, C59.
// Base en mémoire, faux Outlook (lecteursAgenda.rdv), aucune vraie donnée : titres neutres, dates calculées depuis le jour de Paris.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { jourParis, ajouterJours, jourSemaine } from '../api/_coeur/dates.js';
import { vueAgenda, lecteursAgenda, lundiDe, nomDuJour, lienCalendrier, formeRdv, dateLongue } from '../api/_coeur/agendaVue.js';
import { lireVue } from '../api/_coeur/api.js';
import { pageAgenda, pageDate, squeletteAgenda, dureeLisible, lienExterne, carteRdv, paramsAgenda, choix } from '../public/agenda.js';

const AUJ = jourParis();
const t = (id, titre, date, plus = {}) => ({ id, titre, date, statut: 'ouverte', version: 1, cree_le: `${AUJ}T08:00:00Z`, ...plus });
const ev = (id, titre, debut, fin = null, plus = {}) => ({ id, titre, debut, fin, journee: debut.length <= 10, ...plus });
const monde = (tables = {}) => { const c = coeur({ base: baseMemoire({ qg_taches: [], qg_relances: [], ...tables }), qui: 'ecran' }); return c; };
const lire = async (c) => ({ taches: await c.base.lire('qg_taches', { statut: 'ouverte' }), relances: await c.base.lire('qg_relances', { statut: 'ouverte' }) });
const faux = (evenements, agenda = 'ok') => { const appels = []; return { appels, rdv: async (debut, fin) => { appels.push([debut, fin]); return { evenements, agenda }; } }; };

test('AG-U1 AGE3 : la semaine part d’aujourd’hui et montre demain, même un dimanche ; 0 oubli sur 5 rendez-vous', async () => {
  const dim = ajouterJours(lundiDe(AUJ), 6), lun = ajouterJours(dim, 1);
  const f = faux([ev('a', 'Rendez-vous A', `${dim}T09:00`, `${dim}T10:00`), ev('b', 'Rendez-vous B', `${lun}T08:30`, `${lun}T09:00`), ev('c', 'Rendez-vous C', `${dim}T18:00`),
    ev('d', 'Journée D', dim), ev('e', 'Rendez-vous E', `${ajouterJours(dim, -1)}T11:00`)]);
  const v = await vueAgenda(monde(), { taches: [], relances: [] }, dim, { rdv: f.rdv });
  assert.equal(v.mode, 'semaine');
  assert.deepEqual(v.jours.map((j) => j.titre), ['Aujourd’hui', 'Demain'], 'samedi passé hors liste, lundi (demain) dedans');
  assert.deepEqual(v.jours[0].rendez_vous.map((e) => e.id), ['d', 'a', 'c'], 'journée entière d’abord, puis par heure');
  assert.equal(v.total, 4);
  assert.equal(v.semaine.length, 7);
  assert.equal(v.semaine[6].date, dim);
  assert.equal(v.semaine[6].auj, true);
  assert.equal(v.semaine[5].rdv, 1, 'le point du samedi compte son rendez-vous');
  assert.ok(f.appels[0][1] >= lun, 'Outlook lu jusqu’à demain');
});

test('AG-U2 DON1 : agenda illisible = null et une ligne « manque », jamais 0', async () => {
  const v = await vueAgenda(monde(), { taches: [], relances: [] }, AUJ, { rdv: async () => ({ evenements: [], agenda: 'erreur' }) });
  assert.equal(v.jours, null);
  assert.equal(v.total, null);
  assert.ok(v.semaine.every((j) => j.rdv === null));
  assert.equal(v.manque[0].source, 'D4');
  const panne = await vueAgenda(monde(), { taches: [], relances: [] }, AUJ, { rdv: async () => { throw new Error('réseau'); } });
  assert.equal(panne.total, null);
  const html = pageAgenda(v);
  assert.match(html, /Agenda pas lu/);
  assert.match(html, /Reconnecter Outlook/);
  assert.doesNotMatch(html, /0 rendez-vous/);
});

test('AG-U3 « Une date » : ses rendez-vous, puis ses tâches ; un rendez-vous posé pour une tâche n’est montré qu’une fois', async () => {
  const j = ajouterJours(AUJ, 2);
  const c = monde({ qg_taches: [t('t1', 'Tâche du jour choisi', j), t('t2', 'Autre jour', ajouterJours(AUJ, 3)), t('t3', 'Tâche liée', j)] });
  const etats = c.base.etats.bind(c.base);
  c.base.etats = async (p) => (p === 'rdv-tache:' ? { lie: { tache: 't3' } } : etats(p));
  const f = faux([ev('r1', 'Rendez-vous du jour', `${j}T14:00`, `${j}T14:45`, { lieu: 'Salle inventée' }), ev('lie', 'Tâche liée', `${j}T10:00`), ev('r2', 'Le lendemain', `${ajouterJours(j, 1)}T09:00`)]);
  const v = await vueAgenda(c, await lire(c), AUJ, { params: { jour: j }, rdv: f.rdv });
  assert.equal(v.mode, 'date');
  assert.equal(v.titre, dateLongue(j));
  assert.deepEqual(v.rendez_vous.map((e) => e.id), ['r1']);
  assert.deepEqual(v.taches.map((x) => x.id).sort(), ['t1', 't3']);
  assert.equal(v.rendez_vous[0].duree, 45);
  assert.equal(v.rendez_vous[0].lieu, 'Salle inventée');
  assert.ok(v.semaine.find((x) => x.date === j).choisi);
  const html = pageDate(v);
  assert.match(html, /Rendez-vous du jour/);
  assert.match(html, /1 rendez-vous · 2 tâches/);
  assert.doesNotMatch(pageAgenda({ ...v, mode: 'semaine', total: 3, jours: [] }), /rendez-vouss/);
  assert.match(html, /class="liste afaire-liste date-liste"/, 'les tâches se cochent comme sur l’accueil');
  assert.match(html, /data-retour-agenda/);
});

test('AG-U4 « Une date » d’aujourd’hui : même ordre que l’accueil, sans le retard', async () => {
  const c = monde({ qg_taches: [t('a', 'Tâche A', AUJ), t('b', 'Tâche B', AUJ), t('r', 'En retard', ajouterJours(AUJ, -3))] });
  const v = await vueAgenda(c, await lire(c), AUJ, { params: { jour: AUJ }, rdv: faux([]).rdv });
  assert.deepEqual(v.taches.map((x) => x.id), ['a', 'b']);
  assert.equal(v.nom, 'Aujourd’hui');
});

test('AG-U5 semaine choisie (lundi) : semaine passée entière, semaine à venir entière ; paramètre faux ignoré', async () => {
  const lundiProchain = ajouterJours(lundiDe(AUJ), 7);
  const f = faux([ev('x', 'Plus tard', `${ajouterJours(lundiProchain, 2)}T09:00`)]);
  const v = await vueAgenda(monde(), { taches: [], relances: [] }, AUJ, { params: { lundi: ajouterJours(lundiProchain, 3) }, rdv: f.rdv });
  assert.equal(v.lundi, lundiProchain, 'n’importe quel jour donne le lundi de sa semaine');
  assert.deepEqual(f.appels[0], [lundiProchain, ajouterJours(lundiProchain, 6)]);
  assert.equal(v.jours[0].rendez_vous[0].id, 'x');
  const mauvais = await vueAgenda(monde(), { taches: [], relances: [] }, AUJ, { params: { lundi: '2026-13-45', jour: '<script>' }, rdv: faux([]).rdv });
  assert.equal(mauvais.mode, 'semaine');
  assert.equal(mauvais.lundi, lundiDe(AUJ));
});

test('AG-U6 noms des jours et durées', () => {
  assert.equal(nomDuJour(AUJ, AUJ), 'Aujourd’hui');
  assert.equal(nomDuJour(ajouterJours(AUJ, 1), AUJ), 'Demain');
  assert.match(nomDuJour(ajouterJours(AUJ, 3), AUJ), /^(Lundi|Mardi|Mercredi|Jeudi|Vendredi|Samedi|Dimanche)$/);
  assert.match(nomDuJour(ajouterJours(AUJ, 20), AUJ), /^\S+ \d{1,2} \S+$/);
  assert.equal(dureeLisible(45), '45 min');
  assert.equal(dureeLisible(60), '1 h');
  assert.equal(dureeLisible(90), '1 h 30');
  assert.equal(dureeLisible(null), '');
  const e = formeRdv(ev('r', 'R', `${AUJ}T23:30`, `${ajouterJours(AUJ, 1)}T00:30`));
  assert.equal(e.duree, null, 'sur deux jours : pas de durée inventée');
  assert.equal(jourSemaine(lundiDe(AUJ)), 0);
});

test('AG-U7 G17/AGE5 : Calendrier de l’iPhone sur l’heure de Paris (hiver et été), Outlook du bureau sur l’ordinateur', () => {
  // 1er janvier 2001 00:00 UTC = 01:00 à Paris : calshow:0
  assert.equal(lienCalendrier('2001-01-01T01:00'), 'calshow:0');
  // en été (UTC+2) : 1er juillet 2001 02:00 à Paris = 00:00 UTC = 181 jours après la référence
  assert.equal(lienCalendrier('2001-07-01T02:00'), `calshow:${181 * 86400}`);
  assert.equal(lienCalendrier('rien'), null);
  const e = { calendrier: 'calshow:1', bureau: 'outlook:ABC' };
  assert.equal(lienExterne(e, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)').href, 'calshow:1');
  assert.equal(lienExterne(e, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)').href, 'outlook:ABC');
  assert.deepEqual(lienExterne({ calendrier: 'calshow:1', bureau: null }, 'Mozilla/5.0 (Windows NT 10.0)'), { href: 'outlook:calendar', texte: 'Ouvrir Outlook' }, 'AGE3 (C92) : sans lien précis, le gros bouton « Ouvrir Outlook » du bureau ; jamais Outlook web');
  assert.equal(lienExterne(e, 'Mozilla/5.0 (Linux; Android 14)'), null);
});

test('AG-U8 C59 : la carte d’un rendez-vous ne propose rien qui écrive dans Outlook', () => {
  const e = formeRdv(ev('ms_inconnu', 'Rendez-vous', `${AUJ}T10:00`, `${AUJ}T11:00`));
  const html = carteRdv(e, 'iPhone');
  assert.doesNotMatch(html, /data-p=|Supprimer|Effacer|Annuler|Archiver|Déplacer/);
  assert.match(html, /Ouvrir dans Calendrier/);
  const src = fs.readFileSync(new URL('../api/_coeur/agendaVue.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /method:\s*'(DELETE|PATCH|POST)'|api\.notion\.com|graph\.microsoft\.com/);
});

test('AG-U9 rendus : échappement, squelette sans chiffre, paramètres de la vue', () => {
  const v = { mode: 'semaine', aujourdhui: AUJ, lundi: lundiDe(AUJ), mois: 'décembre 2026', semaine: [], total: 1, jours: [{ date: AUJ, titre: 'Aujourd’hui', rendez_vous: [formeRdv(ev('x', '<img src=x onerror=alert(1)>', `${AUJ}T09:00`))] }] };
  const html = pageAgenda(v);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /1 rendez-vous/);
  assert.doesNotMatch(squeletteAgenda().replace(/<[^>]*>/g, ''), /\d/, 'aucun chiffre affiché');
  choix.lundi = null; choix.jour = null;
  assert.equal(paramsAgenda('rdv'), '');
  choix.jour = AUJ;
  assert.equal(paramsAgenda('date'), `&jour=${AUJ}`);
  choix.jour = null; choix.lundi = AUJ;
  assert.equal(paramsAgenda('rdv'), `&lundi=${AUJ}`);
  choix.lundi = null;
});

test('AG-U10 la route existante sert la vue (?op=coeur&vue=agenda), sans file de questions', async () => {
  const c = monde({ qg_taches: [t('a', 'Tâche A', AUJ)] });
  lecteursAgenda.rdv = faux([ev('r', 'Rendez-vous', `${AUJ}T23:59`)]).rdv;
  try {
    const v = await lireVue('agenda', { jour: AUJ }, c);
    assert.equal(v.mode, 'date');
    assert.equal(v.questions, undefined);
    assert.deepEqual(v.taches.map((x) => x.id), ['a']);
  } finally { lecteursAgenda.rdv = null; }
});

test('AG-X plafonds de lignes du lot 4 (700 ; index.js 820) et api/home.js inchangé depuis le départ du lot', async (tt) => {
  const { execFileSync } = await import('node:child_process');
  const RACINE = new URL('../', import.meta.url);
  const lignes = (f) => fs.readFileSync(new URL(f, RACINE), 'utf8').split('\n').length;
  const fichiers = ['public/agenda.js', 'public/agenda.css', 'api/_coeur/agendaVue.js', 'api/_coeur/api.js', 'public/jour.js', 'api/_ms.js', 'tests/ecrans-lot4.mjs'];
  assert.deepEqual(fichiers.filter((f) => lignes(f) > 700).map((f) => `${f} : ${lignes(f)}`), []);
  assert.ok(lignes('api/_coeur/index.js') <= 820);
  const git = (...a) => execFileSync('git', a, { cwd: new URL('.', RACINE), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  let avant;
  try { avant = git('rev-parse', '117a27e5:api/home.js'); } catch { tt.skip('git ou le commit de départ absent'); return; } // 28/12 : op=valider-annee (lot valider-lecture-2) ; 28/12 : op=grand-livre-entite (lot grand-livre-entite-1) ; 24/12 : op=attestation-hors-suivis (lot A77g5) ; op=fec-causes (lot 63h) ; 23/12 : un commentaire sans nom (lot 52b) ; 23/12 : lien de l'écran Dépenses (lot 72h) ; 23/12 : op=ecarts-constates (lot EC-1) ; 23/12 : op=sans-justificatif (lot SJ-2c) ; 23/12 : seuil de recouvrement (action 53) ; 22/12 : D7 op=tri ; 22/12 : D479 op garde quoi=robots-pc ; 22/12 : op=papiers-a-valider et op=papier-image (action 14) ; 17/12 : D420 op garde quoi=chiffres-prets ; 15/12 : D241 op=registre-ligne ; D225 op=a-toi ; D216 routes des boutons des points ; D208 entrées de la revue unique ; 09/12 : home.js changé hors lot (copie datée des écrans, D43 ; aiguillage /compta, D47)
  assert.equal(git('hash-object', 'api/home.js'), avant);
});
