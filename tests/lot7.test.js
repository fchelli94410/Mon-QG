// Lot 7 de la refonte : revue des idées une fois par mois (IDE1, décision C76 du 09/12 ; api/_coeur/ideesRevue.js,
// public/idees.js), « Annuler » réglable à 4, 8 ou 12 s (MES1) et page Réglages (ECR20 ; public/reglages-ecran.js).
// Base en mémoire, faux _cascade (aucun appel à Notion), faux stockage de l'appareil ; données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { jourParis, ajouterJours } from '../api/_coeur/dates.js';
import { agir, lireVue, lecteurs } from '../api/_coeur/api.js';
import { deciderIdee, ordreRevue as ordreServeur, CHOIX_IDEE } from '../api/_coeur/ideesRevue.js';
import { pageIdees, revueDue, ordreRevue, age, carteRevue, lireRevue, ecrireRevue, JOURS_ENTRE_REVUES, PAS_MAINTENANT_MS } from '../public/idees.js';
import { tailleProche, pageReglages, dureeAnnuler, lireReglages, ecrireReglages, sonPermis, DELAIS_ANNULER } from '../public/reglages-ecran.js';
import { PAGES7 } from '../public/pages7.js';
import { accueil } from '../public/accueil.js';
import { toutVoir } from '../public/tout.js';

const lire = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const AUJ = jourParis();
const ID = '11111111-2222-3333-4444-555555555555';
const ID2 = '66666666-7777-8888-9999-000000000000';
const memoire = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const fauxCascade = (item = { title: 'Vendre des glaces inventées en hiver', detail: 'Idée notée en passant' }) => {
  const appels = [];
  return { appels, fn: async (id, corps) => { appels.push([id, corps]); return { item: { id, ...item }, effets: [] }; } };
};
const fiches = { [ID]: { type: 'Idée', title: 'Vendre des glaces inventées en hiver', detail: 'Idée notée en passant' }, [ID2]: { type: 'Idée business', title: 'Autre idée inventée' } };
const fiche = async (id) => fiches[id] || null;
const monde = () => { const base = baseMemoire({ qg_taches: [], qg_relances: [], qg_historique: [] }); return { base, c: coeur({ base, qui: 'test', juge: async () => ({ verdict: 'different' }), choisir: async () => null }) }; };

// ---------- Serveur : les 4 choix ----------
test('IDE1 serveur : « J’en fais une tâche » = fiche Notion passée en Tâche sans date par _cascade, tâche du cœur dans « Un jour » (même notion_id)', async () => {
  const { base, c } = monde(); const k = fauxCascade();
  const r = await deciderIdee(c, { id: ID, choix: 'tache' }, { modifier: k.fn, lire: fiche });
  assert.equal(r.ok, true);
  assert.deepEqual(k.appels, [[ID, { type: 'Tâche', date: null }]], 'une seule écriture Notion, par _cascade');
  const t = await base.lire('qg_taches', {});
  assert.equal(t.length, 1);
  assert.equal(t[0].notion_id, ID); assert.equal(t[0].date, null); assert.equal(t[0].un_jour_depuis, AUJ); assert.equal(t[0].statut, 'ouverte');
  assert.equal(t[0].titre, 'Vendre des glaces inventées en hiver'); assert.equal(t[0].source, 'idee');
  // deux appuis, ou un envoi refait au retour du réseau : jamais deux tâches
  const r2 = await deciderIdee(c, { id: ID, choix: 'tache' }, { modifier: k.fn, lire: fiche });
  assert.equal(r2.ok, true); assert.equal((await base.lire('qg_taches', {})).length, 1); assert.equal(k.appels.length, 1);
  assert.equal((await base.lire('qg_historique', { action: 'idee' })).length, 1, 'le choix est gardé dans l’historique');
});

test('IDE1 serveur : « J’en fais un dossier » = Projet « À lancer » ; « Plus utile » = Archivé (sans « Fait le » ni effacement) ; « Je la garde » = rien d’écrit', async () => {
  const { base, c } = monde(); const k = fauxCascade();
  assert.equal((await deciderIdee(c, { id: ID, choix: 'dossier' }, { modifier: k.fn, lire: fiche })).ok, true);
  assert.equal((await deciderIdee(c, { id: ID2, choix: 'plus' }, { modifier: k.fn, lire: fiche })).ok, true);
  const g = await deciderIdee(c, { id: ID, choix: 'garde' }, { modifier: k.fn, lire: fiche });
  assert.equal(g.ok, true); assert.match(g.message, /un mois/);
  assert.deepEqual(k.appels, [[ID, { type: 'Projet', projState: 'À lancer' }], [ID2, { archived: true }]]);
  assert.ok(!k.appels.some(([, x]) => 'effacer' in x || 'faitLe' in x), 'rien n’est effacé ni marqué fait');
  assert.equal((await base.lire('qg_taches', {})).length, 0);
  assert.deepEqual(CHOIX_IDEE, ['tache', 'dossier', 'garde', 'plus']);
});

test('IDE1 serveur : choix inconnu ou id qui n’est pas une fiche Notion = refus, rien d’écrit', async () => {
  const { c } = monde(); const k = fauxCascade();
  assert.equal((await deciderIdee(c, { id: ID, choix: 'supprimer' }, { modifier: k.fn, lire: fiche })).ok, false);
  assert.equal((await deciderIdee(c, { id: '../pages', choix: 'plus' }, { modifier: k.fn, lire: fiche })).ok, false);
  assert.equal((await deciderIdee(c, {}, { modifier: k.fn, lire: fiche })).ok, false);
  assert.equal(k.appels.length, 0);
});

test('IDE1 api.js : action « idee_decider » par la route existante, _cascade remplaçable ; vue « reglages » sans lecture de la base ; aucun PATCH direct', async () => {
  const { base, c } = monde(); const k = fauxCascade(); const avant = lecteurs.cascade;
  lecteurs.cascade = k.fn; const avantFiche = lecteurs.fiche; lecteurs.fiche = fiche;
  try {
    const r = await agir({ action: 'idee_decider', id: ID, choix: 'tache' }, c);
    assert.equal(r.ok, true); assert.equal((await base.lire('qg_taches', {})).length, 1);
  } finally { lecteurs.cascade = avant; lecteurs.fiche = avantFiche; }
  const v = await lireVue('reglages', {}, /** @type {any} */ ({ base: { lire: () => { throw new Error('ne doit pas lire'); } } }));
  assert.deepEqual(v, { aujourdhui: AUJ });
  const src = lire('api/_coeur/ideesRevue.js');
  assert.doesNotMatch(src, /'PATCH'|'POST'/, 'jamais d’écriture Notion directe (la fiche est seulement relue)');
  assert.match(src, /_cascade\.js/);
  assert.match(lire('api/_coeur/api.js'), /case 'idee_decider': return \(await import\('\.\/ideesRevue\.js'\)\)\.deciderIdee\(c, a, \{ modifier: lecteurs\.cascade, lire: lecteurs\.fiche \}\)/);
});

test('IDE1 : ordre de la revue = la plus ancienne d’abord (serveur et écran)', () => {
  const l = [{ id: 'b', cree: '2026-11-02T10:00:00Z' }, { id: 'a', cree: '2026-09-01T10:00:00Z' }, { id: 'c' }, null];
  assert.deepEqual(ordreRevue(l).map((x) => x.id), ['a', 'b', 'c']);
  assert.deepEqual(ordreServeur(l).map((x) => x.id), ['a', 'b', 'c']);
});

test('IDE1 serveur (relecture) : seule une fiche encore « Idée » est changée ; Tâche, Projet, archivée ou introuvable = refus, rien d’écrit', async () => {
  const { base, c } = monde(); const k = fauxCascade();
  for (const f of [{ type: 'Tâche', title: 'x' }, { type: 'Projet', title: 'x' }, { type: 'Idée', title: 'x', archived: true }, null]) {
    for (const choix of ['tache', 'dossier', 'plus']) {
      if (choix === 'plus' && f && f.archived) continue; // déjà archivée : envoi rejoué (test suivant)
      const r = await deciderIdee(c, { id: ID, choix }, { modifier: k.fn, lire: async () => f });
      assert.equal(r.ok, false, (f && f.type) + ' ' + choix);
    }
  }
  // 2e relecture (FAIBLE A) : envoi rejoué, la fiche est déjà dans l'état demandé = ok sans rien écrire, jamais une fausse erreur
  const deja = [[{ type: 'Projet', projState: 'À lancer' }, 'dossier'], [{ type: 'Idée', archived: true }, 'plus']];
  for (const [f, choix] of deja) {
    const r = await deciderIdee(c, { id: ID, choix }, { modifier: k.fn, lire: async () => f });
    assert.equal(r.ok, true, choix); assert.equal(r.deja, true, choix);
  }
  const { c: c2, base: b2 } = monde(); const k2 = fauxCascade();
  await deciderIdee(c2, { id: ID, choix: 'tache' }, { modifier: k2.fn, lire: fiche });
  const rejoue = await deciderIdee(c2, { id: ID, choix: 'tache' }, { modifier: k2.fn, lire: async () => ({ type: 'Tâche', title: 'x' }) });
  assert.equal(rejoue.ok, true); assert.equal((await b2.lire('qg_taches', {})).length, 1); assert.equal(k2.appels.length, 1);
  const panne = await deciderIdee(c, { id: ID, choix: 'plus' }, { modifier: k.fn, lire: async () => { throw new Error('Notion'); } });
  assert.equal(panne.ok, false);
  assert.equal(k.appels.length, 0); assert.equal((await base.lire('qg_taches', {})).length, 0);
});

// ---------- Écran : une fois par mois, Pas maintenant = 3 jours ----------
test('IDE1 écran : due jamais faite ou après 30 jours ; « Pas maintenant » repousse de 3 jours', () => {
  const t = Date.parse(AUJ + 'T10:00:00Z');
  assert.equal(revueDue({}, AUJ, t), true);
  assert.equal(revueDue({ fait: ajouterJours(AUJ, -29) }, AUJ, t), false);
  assert.equal(revueDue({ fait: ajouterJours(AUJ, -JOURS_ENTRE_REVUES) }, AUJ, t), true);
  assert.equal(revueDue({ revient: t + PAS_MAINTENANT_MS }, AUJ, t), false);
  assert.equal(revueDue({ revient: t + PAS_MAINTENANT_MS }, AUJ, t + PAS_MAINTENANT_MS + 1), true);
  assert.equal(PAS_MAINTENANT_MS, 3 * 86400000);
  const m = memoire(); ecrireRevue({ fait: AUJ }, m); ecrireRevue({ revient: 5 }, m);
  assert.deepEqual(lireRevue(m), { fait: AUJ, revient: 5 });
  assert.deepEqual(lireRevue(memoire({ qg_idees: '{pas du json' })), {});
  // relecture : une date de revue illisible compte comme « jamais faite »
  assert.equal(revueDue({ fait: 'hier' }, AUJ, t), true); assert.equal(revueDue({ fait: 12 }, AUJ, t), true);
});

test('IDE1 écran : page Idées = invitation du mois quand due (On y va / Pas maintenant), sinon le lien ; liste la plus ancienne d’abord', () => {
  const d = { aujourdhui: AUJ, idees: [{ id: ID, titre: 'Idée récente inventée', cree: ajouterJours(AUJ, -2) + 'T09:00:00Z' }, { id: ID2, titre: 'Idée ancienne inventée', genre: 'Idée business', cree: ajouterJours(AUJ, -70) + 'T09:00:00Z' }] };
  const due = pageIdees(d, memoire());
  assert.match(due, /On revoit tes <b>2 idées<\/b>/); assert.match(due, /data-id7-commencer>On y va/); assert.match(due, /data-id7-pas>Pas maintenant/);
  assert.ok(due.indexOf('Idée ancienne inventée') < due.indexOf('Idée récente inventée'));
  assert.match(due, /Idée business · Notée il y a 2 mois/);
  assert.match(due, /class="a4 p6 p7 idees7"/); assert.match(due, /data-retour/);
  const pasDue = pageIdees(d, memoire({ qg_idees: JSON.stringify({ fait: AUJ }) }));
  assert.doesNotMatch(pasDue, /On y va/); assert.match(pasDue, /Revoir mes idées une par une/);
  // DON1 : illisible = phrase et « ? », jamais une liste vide ni un 0
  const ko = pageIdees({ aujourdhui: AUJ, idees: null, erreur: 'Notion : délai' }, memoire());
  assert.match(ko, /Je n’arrive pas à lire tes idées/); assert.match(ko, /data-compteur[^>]*>\?</);
  assert.match(pageIdees({ aujourdhui: AUJ, idees: [] }, memoire()), /Aucune idée notée/);
});

test('IDE1 écran : une idée à la fois, en grand, avec les 4 gros boutons et « Arrêter » ; « Notée il y a … »', () => {
  const h = carteRevue({ id: ID, titre: 'Idée <inventée>', detail: 'détail', cree: ajouterJours(AUJ, -21) + 'T08:00:00Z', lien: 'https://www.notion.so/x' }, 3, AUJ);
  assert.deepEqual([...h.matchAll(/data-choix="(\w+)">([^<]+)</g)].map((m) => [m[1], m[2]]), [['tache', 'J’en fais une tâche'], ['dossier', 'J’en fais un dossier'], ['garde', 'Je la garde'], ['plus', 'Plus utile']]);
  assert.match(h, /3 idées à revoir/); assert.match(h, /Idée &lt;inventée&gt;/); assert.match(h, /Notée il y a 3 semaines/); assert.match(h, /data-id7-stop/);
  assert.doesNotMatch(carteRevue({ id: ID, titre: 'x', lien: 'javascript:alert(1)' }, 1, AUJ), /javascript:/, 'lien non https refusé');
  assert.equal(age(AUJ + 'T01:00:00Z', AUJ), 'Notée aujourd’hui.');
  assert.equal(age(ajouterJours(AUJ, -1), AUJ), 'Notée il y a 1 jour.');
});

test('ECR5 tenu : 0 idée sur l’accueil ; Idées derrière le lien de Tout voir ; Réglages aussi derrière un lien', () => {
  const d = { aujourdhui: AUJ, lignes: [], faites_jour: [], compteurs: {}, idees: [{ titre: 'Idée secrète inventée' }], rendez_vous: [], questions: [] };
  const a = accueil(d);
  assert.doesNotMatch(a, /Idée|data-vue="idees"|data-vue="reglages"|Réglages/);
  const t = toutVoir({ aujourdhui: AUJ, total: 0, sections: [], ailleurs: {} });
  assert.match(t, /data-vue="idees">[\s\S]*?Idées/); assert.match(t, /data-vue="reglages">[\s\S]*?Réglages/);
  assert.deepEqual(Object.keys(PAGES7).sort(), ['idees', 'plus', 'reglages', 'unjour']); // C123 : « Plus » et « Un jour » du téléphone (seulement sur iPhone)
  assert.equal(PAGES7.idees.source, 'idees'); assert.equal(PAGES7.reglages.source, 'reglages');
});

// ---------- MES1 et ECR20 ----------
test('MES1 : « Annuler » 4 s par défaut, réglable à 8 ou 12 s ; valeur fausse ou mémoire illisible = 4 s', () => {
  assert.deepEqual(DELAIS_ANNULER, [4, 8, 12]);
  assert.equal(dureeAnnuler(memoire()), 4000);
  assert.equal(dureeAnnuler(memoire({ qg_reglages: '{"annuler":8}' })), 8000);
  assert.equal(dureeAnnuler(memoire({ qg_reglages: '{"annuler":12}' })), 12000);
  assert.equal(dureeAnnuler(memoire({ qg_reglages: '{"annuler":30}' })), 4000);
  assert.equal(dureeAnnuler(memoire({ qg_reglages: 'cassé' })), 4000);
});

test('MES1 : jour.js lit le réglage à chaque page et le donne aux autres écrans (carte, fiche, J’attends, Dossiers, Réponses prêtes, Idées)', () => {
  const js = lire('public/jour.js');
  assert.match(js, /let DUREE_ANNULER = dureeAnnuler\(\);/);
  assert.match(js, /etat\.vue = vue;\n  DUREE_ANNULER = dureeAnnuler\(\);/);
  assert.match(js, /get DUREE_ANNULER\(\) \{ return DUREE_ANNULER; \}/);
  assert.match(js, /proposerRevue\(outils\)\.catch\(\(\) => \{\}\); \}, DUREE_ANNULER \+ 500\)/, 'la revue n’est proposée qu’après le bandeau Annuler');
  assert.match(js, /if \(!annule && etat\.vue === 'jour'/, 'pas de revue proposée si « Annuler » a été touché');
  assert.match(js, /reveillerSon\(\); \/\/ iOS/, 'son réveillé dans le geste');
  for (const f of ['public/fiche.js', 'public/dossiers.js']) assert.match(lire(f), /o\.reveillerSon\?\.\(\)[\s\S]*o\.sonFait\?\.\(\)/, f + ' : son à la validation');
  assert.match(js, /reglagesChanges: \(\) => \{ DUREE_ANNULER = dureeAnnuler\(\); \}/);
  for (const f of ['public/attente.js', 'public/dossiers.js', 'public/reponses.js', 'public/carte.js', 'public/fiche.js', 'public/idees.js']) {
    assert.match(lire(f), /o\.DUREE_ANNULER/, `${f} lit la durée donnée par jour.js`);
    assert.doesNotMatch(lire(f), /\b4000\b/, `${f} : pas de 4 s écrit en dur`);
  }
});

test('ECR20 : page Réglages = 6 réglages, la valeur gardée est marquée ; mémoire effacée = valeurs par défaut', () => {
  const vide = pageReglages({ aujourdhui: AUJ }, memoire());
  const choisis = (h) => [...h.matchAll(/data-rg="(\w+)" data-val="[^"]*" aria-pressed="true">([^<]+)</g)].map((m) => `${m[1]}=${m[2]}`);
  assert.deepEqual(choisis(vide), ['apparence=Auto', 'contraste=Normal', 'taille=100 %', 'anim=Normales', 'annuler=4 s', 'son=Oui']);
  const regle = pageReglages({ aujourdhui: AUJ }, memoire({ qg_reglages: JSON.stringify({ apparence: 'sombre', contraste: true, taille: 200, anim: 'reduites', annuler: 12, son: false }) }));
  assert.deepEqual(choisis(regle), ['apparence=Sombre', 'contraste=Renforcé', 'taille=200 %', 'anim=Réduites', 'annuler=12 s', 'son=Non']);
  assert.match(vide, /Remettre les réglages d’origine/); assert.match(vide, /class="a4 p6 p7 reglages7"/);
  assert.equal((vide.match(/role="group"/g) || []).length, 6);
  // relecture : une taille hors des 3 crans est montrée au cran le plus proche
  assert.deepEqual([120, 130, 170, 180, 260, 'x', 0].map(tailleProche), [100, 150, 150, 200, 200, 100, 100]);
  assert.match(pageReglages({}, memoire({ qg_reglages: '{"taille":180}' })), /data-rg="taille" data-val="200" aria-pressed="true"/);
  // 2e relecture (FAIBLE B) : l'accueil applique le même cran ; ouvrir Réglages ne réécrit rien
  assert.match(lire('public/accueil.js'), /const cran = tailleCran\(reg\.taille\)/);
  assert.doesNotMatch(lire('public/reglages-ecran.js').split('export function brancherReglages')[1].split('racine.addEventListener')[0], /ecrireReglages/);
});

test('ECR20 : écrire un réglage garde les autres ; null remet la valeur par défaut ; son oui par défaut', () => {
  const m = memoire({ qg_reglages: JSON.stringify({ taille: 150 }) });
  ecrireReglages({ annuler: 8 }, m); ecrireReglages({ son: false }, m);
  assert.deepEqual(lireReglages(m), { taille: 150, annuler: 8, son: false });
  assert.equal(sonPermis(m), false);
  ecrireReglages({ son: null, taille: null }, m);
  assert.deepEqual(lireReglages(m), { annuler: 8 });
  assert.equal(sonPermis(m), true);
  // les clés sont celles que lit public/accueil.js (une seule mémoire qg_reglages)
  assert.match(lire('public/accueil.js'), /r\.apparence === 'sombre'[\s\S]*r\.anim === 'reduites'/);
});

test('X-7 : branchements minimes dans jour.js, accueil inchangé, fichiers du lot sous 700 lignes, aucun fichier compta, aucune nouvelle route', () => {
  const js = lire('public/jour.js');
  assert.match(js, /import \{ PAGES6 \} from '\.\/pages6\.js\?v=\d+'/);
  assert.match(js, /Object\.assign\(PAGES6, PAGES7\)/);
  assert.doesNotMatch(js, /\n  idees\(d\) \{/, 'l’ancien écran Idées est remplacé par public/idees.js');
  for (const f of ['api/_coeur/ideesRevue.js', 'public/idees.js', 'public/reglages-ecran.js', 'public/pages7.js', 'public/pages7.css', 'public/jour.js', 'public/tout.js', 'api/_coeur/api.js']) {
    const n = lire(f).split('\n').length;
    assert.ok(n <= 700, `${f} : ${n} lignes`);
  }
  assert.doesNotMatch(lire('public/idees.js') + lire('public/reglages-ecran.js') + lire('api/_coeur/ideesRevue.js'), /Franck|Chelli|LMNP|lmnp|compta/, 'aucune valeur propre à l’utilisateur, rien de compta');
  assert.equal(fs.readdirSync(new URL('../api/', import.meta.url)).filter((f) => f.endsWith('.js') && !f.startsWith('_')).length <= 12, true, '12 fonctions au plus');
});
