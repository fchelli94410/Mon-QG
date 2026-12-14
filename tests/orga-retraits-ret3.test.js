// RET3 (cahier des charges agenda l.248, source G54 ; décision C91) : l'organisation quitte Notion en deux temps.
// Temps 1 (réglage par défaut, config/organisation.json › notion.copie = true) : toutes les LECTURES de l'organisation passent par
// le cœur (critère « lectures Notion restantes = 0 ») ; la copie vers Notion (écritures, et la relecture de la fiche que _cascade
// écrit) continue, parce que la compta lit encore les bases Notion « Liste » et « Relances ».
// Temps 2 (copie = false, quand la compta lira le cœur) : plus aucun appel aux bases Liste et Relances.
// Ce fichier le prouve dans les deux modes, sur les outils de Claude, la recherche, les idées, la synchro et la fermeture des
// attentes (G3 de la relecture) ; le tri des mails (G2) est prouvé dans tests/orga-retraits-ret3-tri.test.js.
// Faux Notion en mémoire (tests/faux.js) et base en mémoire : aucune vraie donnée, aucun réseau.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { creerMonde, installer, ajouterItem, ajouterRelance, LISTE, RELANCES, JOURNAL } from './faux.js';

process.env.NOTION_TOKEN = 'x';
process.env.APP_PASSWORD = 'mdp';
process.env.NOTION_DATA_SOURCE_ID = LISTE;
process.env.NOTION_RELANCES_ID = RELANCES;
process.env.NOTION_JOURNAL_ID = JOURNAL;

const M = creerMonde();
installer(M);
// pile d'appel gardée pour chaque appel Notion : une lecture faite par la copie (_cascade, miroir, création de la copie) se reconnaît
const fauxNotion = global.fetch;
const piles = new Map();
global.fetch = /** @type {any} */ (async (url, o) => { const r = fauxNotion(url, o); piles.set(M.appels[M.appels.length - 1], String(new Error().stack)); return r; });
const lire = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const C = await import('../api/_coeur/copieNotion.js');
const { baseMemoire } = await import('../api/_coeur/base.js');
const QG = await import('../api/_coeur/claude.js');
const pont = await import('../api/_coeur/pont.js');
const Fiches = await import('../api/_coeur/fiches.js');
const { OUTILS: JOURNEE } = await import('../api/_outils_journee.js');
const { OUTILS: DOSSIERS } = await import('../api/_outils_dossiers.js');
const outil = (n) => [...JOURNEE, ...DOSSIERS].find((o) => o.name === n);

// Une ancienne fiche Notion de chaque base : si un code relit Notion, il la trouve (et le test le voit).
ajouterItem(M, { title: 'Tâche Notion inventée chaudière', type: 'Tâche', date: '2026-12-09' });
ajouterRelance(M, { dossier: 'Attente Notion inventée chaudière', contact: 'Société Exemple', envoye_le: '2026-12-01', statut: 'En attente' });

const clean = (s) => String(s || '').replace(/-/g, '').toLowerCase();
function baseVisee(a) {
  const u = a.url.replace('https://api.notion.com/v1/', '');
  let m;
  if ((m = u.match(/^data_sources\/([0-9a-f-]+)/i))) return clean(m[1]);
  if (u === 'pages' && a.corps && a.corps.parent) return clean(a.corps.parent.data_source_id);
  if ((m = u.match(/^(?:pages|blocks)\/([0-9a-f-]+)/i))) { const p = M.pages.get(clean(m[1])); return p ? clean(p.parent.data_source_id) : null; }
  return null;
}
const notionOrga = () => M.appels.filter((a) => a.url.startsWith('https://api.notion.com/') && [clean(LISTE), clean(RELANCES)].includes(baseVisee(a)));
const estLecture = (a) => a.method === 'GET' || /\/query$/.test(a.url) || a.url.endsWith('/search');
// la copie vers Notion (temps 1) : _cascade relit la fiche qu'il écrit (et ses dominos) ; miroir et création de la copie
const COPIE = /_cascade\.js|miroir\.js|at (async )?(copieNotion|creer|pageNotion|creerRelance|assurerNoublie|copieNotionDuMail) /;
const lecturesOrga = () => notionOrga().filter(estLecture).filter((a) => !COPIE.test(piles.get(a) || ''));

const base = baseMemoire();
await base.etatEcrire('fiches:import', { le: '2026-12-04', importees: 0 }); // reprise unique des fiches déjà faite (comme en service depuis le 04/12)
await base.etatEcrire('references:import', { le: '2026-12-09', reprises: 0 }); // reprise unique des références faite (prouvée à part, G2)
QG.brancherBase(base); pont.brancherBase(base); Fiches.brancher({ base });
after(() => { C.imposerCopie(null); C.imposerLecture(null); QG.brancherBase(null); pont.brancherBase(null); Fiches.brancher(); });
const mode = (copie) => { C.imposerCopie(copie); C.imposerLecture(true); M.appels.length = 0; };

test('RET3 : réglage par défaut = temps 1 (copie gardée, lectures dans le cœur) ; COPIE_NOTION et COEUR_SANS_PONT (M3)', () => {
  const cfg = JSON.parse(lire('config/organisation.json'));
  assert.equal(cfg.notion.copie, true, 'temps 1 : la compta lit encore Notion, la copie continue');
  assert.equal(JSON.parse(lire('config/organisation.exemple.json')).notion.copie, true);
  C.imposerCopie(null); C.imposerLecture(null);
  const env = (o, fn) => { const v = Object.fromEntries(Object.keys(o).map((k) => [k, process.env[k]])); Object.assign(process.env, o); for (const [k, x] of Object.entries(o)) if (x === undefined) delete process.env[k]; try { return fn(); } finally { for (const [k, x] of Object.entries(v)) { if (x === undefined) delete process.env[k]; else process.env[k] = x; } } };
  assert.equal(C.copieNotion(cfg.notion), true);
  assert.equal(C.copieNotion({ copie: false }), false, 'temps 2 : copie = false');
  env({ COPIE_NOTION: '0' }, () => assert.equal(C.copieNotion(cfg.notion), false, 'COPIE_NOTION=0 coupe'));
  env({ COPIE_NOTION: '1' }, () => assert.equal(C.copieNotion({ copie: false }), true, 'COPIE_NOTION=1 : secours'));
  const cle = 'cle-' + 'inventee';
  env({ SUPABASE_URL: 'https://faux.supabase.local', SUPABASE_SERVICE_KEY: cle, COPIE_NOTION: undefined, COEUR_SANS_PONT: undefined }, () => {
    assert.equal(C.lectureCoeur(), true, 'cœur branché : lectures dans le cœur');
    assert.equal(C.sansNotion(), false, 'temps 1 : écritures copiées');
    env({ COPIE_NOTION: '0' }, () => assert.equal(C.sansNotion(), true, 'temps 2 : écritures coupées'));
    env({ COEUR_SANS_PONT: '1', COPIE_NOTION: '0' }, () => { assert.equal(C.lectureCoeur(), false, 'pont arrêté : Notion reste la source'); assert.equal(C.sansNotion(), false, 'pont arrêté : jamais coupé'); });
  });
  env({ SUPABASE_URL: undefined, SUPABASE_SERVICE_KEY: undefined }, () => { assert.equal(C.lectureCoeur(), false, 'sans cœur : comme avant'); assert.equal(C.sansNotion(), false); });
});

test('RET3 temps 2 : la seule porte des écritures Notion (_cascade) s’arrête d’elle-même', async () => {
  mode(false);
  const { modifierItem, changerRelance } = await import('../api/_cascade.js');
  assert.equal((await modifierItem('id-inventé', { done: true })).coupe, C.COUPEE);
  assert.equal((await changerRelance('id-inventé', 'recu')).coupe, C.COUPEE);
  assert.equal(M.appels.length, 0, 'aucun appel Notion');
});

for (const copie of [true, false]) {
  const nom = copie ? 'temps 1 (copie gardée)' : 'temps 2 (copie coupée)';
  test(`RET3 ${nom} : lectures Notion restantes = 0 pour les outils de Claude (tâches, attentes, dossiers)`, async () => {
    mode(copie);
    const n0 = base.tables.qg_taches.length, r0 = base.tables.qg_relances.length;
    const titre = 'Appeler le plombier inventé ' + (copie ? 'un' : 'deux');
    const t = await outil('ajouter_tache').run({ titre, detail: 'Le plombier inventé doit passer pour la fuite de la cuisine.', date: '2026-12-09' });
    assert.ok(t.id, 'tâche créée dans le cœur');
    assert.equal(base.tables.qg_taches.length, n0 + 1);
    const neuve = base.tables.qg_taches[n0];
    assert.equal(!!neuve.notion_id, copie, copie ? 'copiée dans Notion (la compta la voit)' : 'aucune copie Notion');
    const j = await outil('ma_journee').run({ jour: '2026-12-09' });
    const vues = [...j.du_jour, ...j.en_retard].map((x) => x.titre);
    assert.ok(vues.includes(titre));
    assert.ok(!vues.includes('Tâche Notion inventée chaudière'), 'l’ancienne fiche Notion n’est pas relue');
    assert.equal((await outil('modifier_tache').run({ id: t.id, fait: true })).modifie, true);
    assert.equal((await outil('modifier_tache').run({ id: 'id-inconnu', fait: true })).modifie, false, 'inconnue du cœur : jamais cherchée dans Notion');
    const d = await outil('maj_dossier').run({ nouveau: true, titre: copie ? 'Changer la chaudière inventée' : 'Réparer le portail du jardin', objectif: 'Chaudière posée', note: 'Devis demandé' });
    assert.ok(d.ok && d.id, JSON.stringify(d));
    assert.equal(!!d.lien, copie, copie ? 'fiche copiée dans Notion' : 'fiche née dans le cœur, sans page Notion');
    const md = await outil('mes_dossiers').run({});
    assert.ok(md.dossiers.some((x) => x.id === d.id), 'dossiers lus dans le cœur');
    const un = await outil('mon_dossier').run({ id: d.id });
    assert.equal(un.id, d.id);
    assert.equal(un.titre, d.titre, 'fiche relue dans le cœur');
    await outil('ajouter_relance').run({ dossier: copie ? 'Devis chaudière inventé' : 'Devis portail du jardin', contact: 'Chauffage Exemple' });
    assert.equal(base.tables.qg_relances.length, r0 + 1);
    const mr = await outil('mes_relances').run({});
    const toutes = [...mr.a_relancer, ...mr.en_attente].map((x) => x.dossier || x.objet || '');
    assert.ok(toutes.some((x) => /Devis (chaudière inventé|portail du jardin)/.test(x)), 'attente du cœur');
    assert.ok(!toutes.some((x) => /Attente Notion inventée/.test(x)), 'l’ancienne attente Notion n’est pas relue');
    const rid = base.tables.qg_relances[r0].id;
    assert.equal(!!base.tables.qg_relances[r0].notion_id, copie);
    assert.equal((await outil('modifier_relance').run({ id: rid, action: 'relance' })).modifie, true);
    assert.equal((await outil('modifier_relance').run({ id: rid, action: 'repondu' })).modifie, true);
    assert.equal((await outil('modifier_relance').run({ id: 'id-inconnu', action: 'clos' })).modifie, false, 'inconnue du cœur : jamais relue dans Notion');
    if (process.env.DBG) for (const a of lecturesOrga()) console.error(a.url, piles.get(a));
    assert.deepEqual(lecturesOrga().map((a) => a.method + ' ' + a.url), [], 'aucune lecture des bases Liste et Relances hors de la copie');
    if (copie) assert.ok(notionOrga().some((a) => a.method !== 'GET' && !/\/query$/.test(a.url)), 'temps 1 : la copie est bien écrite');
    else assert.deepEqual(notionOrga().map((a) => a.method + ' ' + a.url), [], 'temps 2 : aucun appel du tout');
  });
}

test('RET3 : idées dans le cœur ; une seule reprise des idées de Notion (marque posée après lecture complète), puis 0 lecture', async () => {
  mode(true);
  ajouterItem(M, { title: 'Idée Notion inventée', type: 'Idée' });
  const N = await import('../api/_coeur/notion.js');
  const avant = await N.lireIdees();
  assert.deepEqual(avant.map((i) => i.titre), ['Idée Notion inventée'], 'reprise unique des idées encore dans Notion');
  assert.equal(notionOrga().filter(estLecture).length, 1, 'une seule lecture (la reprise)');
  for (const copie of [true, false]) {
    mode(copie);
    await Fiches.creerIdee({ titre: 'Idée inventée ' + copie, detail: 'à creuser' });
    assert.ok((await N.lireIdees()).some((i) => i.titre === 'Idée inventée ' + copie));
    assert.deepEqual(lecturesOrga(), [], 'ensuite : 0 lecture Notion');
    assert.equal(notionOrga().length > 0, copie, copie ? 'temps 1 : idée copiée dans Notion' : 'temps 2 : rien dans Notion');
  }
});

test('RET3 (G1 de la 2e relecture) : synchro Notion → cœur comme avant en temps 1 (dominos ramenés), arrêtée en temps 2 seulement', async () => {
  const N = await import('../api/_coeur/notion.js');
  mode(true);
  const lu = await N.lireNotionPourTransfert();
  assert.ok(lu.items.length > 0 && lu.relances.length > 0, 'temps 1 : Liste et Relances lues pour la synchro (preuve complète : orga-retraits-ret3-dominos.test.js)');
  mode(false);
  await assert.rejects(() => N.lireNotionPourTransfert(), /Synchro Notion → cœur arrêtée/);
  assert.deepEqual(notionOrga(), [], 'temps 2 : 0 appel');
});

test('RET3 (M5) : chercher_document = tâches, attentes et dossiers du cœur + pages Notion hors bases Liste et Relances ; dossiers illisibles = erreur claire', async () => {
  mode(true);
  const pid = ajouterItem(M, { title: 'Mode d’emploi chaudière inventé' }); // page d'une autre base de Notion
  const pageAutre = M.pages.get(clean(pid));
  pageAutre.parent.data_source_id = JOURNAL; pageAutre.properties['Élément'].type = 'title';
  await base.inserer('qg_relances', { objet: 'Facture chaudière inventée', contact: 'Chauffage Exemple', statut: 'ouverte', genre: 'attente', cree_le: '2026-12-09' });
  const { chercherDocument } = await import('../api/_chercher.js');
  const r = await chercherDocument('chaudière');
  const no = r.sources.find((s) => /^Notion/.test(s.source));
  const titres = (no.resultats || []).map((x) => x.titre);
  assert.ok(titres.some((t) => /^Dossier : Changer la chaudière inventée/.test(t)), 'dossier du cœur ' + JSON.stringify(no));
  assert.ok(titres.some((t) => /^Attente : Facture chaudière inventée/.test(t)), 'attente du cœur');
  assert.ok(titres.includes('Mode d’emploi chaudière inventé'), 'pages Notion hors Liste et Relances gardées (contrat)');
  assert.ok(!titres.some((t) => /Notion inventée chaudière/.test(t)), 'lignes des bases Liste et Relances (copies) écartées');
  const Fsave = await Fiches.liste();
  Fiches.brancher({ base: { ...base, etats: async () => { throw new Error('base en panne inventée'); } } });
  try {
    const r2 = await chercherDocument('chaudière');
    const no2 = r2.sources.find((s) => /^Notion/.test(s.source));
    assert.match(String(no2.erreur || ''), /dossiers de Mon QG illisibles/, 'erreur claire, jamais une liste vide ' + JSON.stringify(no2));
  } finally { Fiches.brancher({ base }); }
  assert.ok(Fsave.length > 0);
});

test('RET3 (G3, M2) : attente née dans le cœur : élément coché gardé, fil gardé ; pas de drapeau = pas migré', async () => {
  const e2 = await import('../api/_coeur/ecrire2.js');
  const F = await import('../api/_fermeture.js');
  const rc = { id: 'rc-1', notion_id: null, objet: 'Notaire Exemple : acte et facture', contact: 'Notaire Exemple', statut: 'ouverte', genre: 'attente', envoye_le: '2026-12-01', cree_le: '2026-12-01T10:00:00Z', conversation_id: 'fil-xyz',
    elements: [{ libelle: 'acte', mots: ['acte'], type: 'document', etat: 'coche', preuve: 'confirmé à la question', le: '2026-12-05' }, { libelle: 'facture', mots: ['facture'], type: 'document', etat: 'ouvert' }] };
  for (const r of [rc, { ...rc, notion_id: 'n-1' }]) {
    const [l] = e2.attentesAVoir([r].map(e2.ligneDuCoeur), [r], { le: '2026-12-08' });
    assert.equal(l.rc_id, 'rc-1');
    assert.equal(l.conversation_id, 'fil-xyz', 'fil gardé');
    const v = F.evaluerAttente(l, { aujourdhui: '2026-12-09' });
    assert.deepEqual(v.elements.map((x) => [x.libelle, x.etat]), [['acte', 'coche'], ['facture', 'ouvert']], 'ce que Franck a coché reste coché');
  }
  assert.deepEqual(e2.attentesAVoir([{ ...rc, elements: [] }].map(e2.ligneDuCoeur), [{ ...rc, elements: [] }], null), [], 'pas de drapeau : une attente sans éléments est sautée (jamais « migrée » par défaut)');
  assert.equal(e2.migre(null), false);
});

test('RET3 (M1) : tâches et attentes du cœur indexées dans la mémoire avec leur statut à jour', async () => {
  const Mc = await import('../api/_memoire_coeur.js');
  const t = Mc.ligneTache({ id: 't1', notion_id: 'n1', titre: 'Appeler inventé', statut: 'faite', fait_le: '2026-12-09T10:00:00Z', cree_le: '2026-12-01' });
  assert.equal(t.id, 'notion:n1', 'même ligne que celle tirée de Notion (mise à jour, pas doublée)');
  assert.equal(t.meta.statut, 'faite'); assert.equal(t.meta.clos, true);
  const r = Mc.ligneRelance({ id: 'r1', objet: 'Devis inventé', statut: 'fermee', ferme_raison: 'reponse', cree_le: '2026-12-01' });
  assert.equal(r.id, 'coeur:r1'); assert.equal(r.meta.statut, 'Répondu'); assert.equal(r.meta.clos, true);
  assert.equal(Mc.ligneRelance({ id: 'r2', objet: 'x', statut: 'ouverte', nb_relances: 1 }).meta.statut, 'Relancé');
  // 2e relecture : projet = NOM du dossier (jamais son id) ; id_outlook rempli pour une tâche née d'un mail
  const noms = new Map([['dos-1', 'Chaudière inventée']]);
  assert.equal(Mc.ligneRelance({ id: 'r3', objet: 'Devis', statut: 'ouverte', dossier_id: 'dos-1' }, noms).meta.projet, 'Chaudière inventée');
  assert.equal(Mc.ligneRelance({ id: 'r4', objet: 'Devis', statut: 'ouverte', dossier_id: 'dos-inconnu' }, noms).meta.projet, null);
  assert.equal(Mc.ligneTache({ id: 't2', titre: 'Répondre', statut: 'ouverte', source_id: 'outlook:AAMk-invente' }).meta.id_outlook, 'AAMk-invente');
  assert.equal(Mc.ligneTache({ id: 't3', titre: 'Répondre', statut: 'ouverte', source_id: 'oral:1' }).meta.id_outlook, undefined);
  assert.equal(Mc.ligneTache({ id: 't4', titre: 'Répondre', statut: 'ouverte', source_id: 'outlook:AAMkAGsss_tests==' }).meta.id_outlook, 'AAMkAGsss_tests==', 'un id qui contient des « s » reste entier (F1 de la 3e relecture)');
  mode(true);
  assert.equal(Mc.garderSource('journal'), true); assert.equal(Mc.garderSource('liste'), false); assert.equal(Mc.garderSource('relance'), false);
});

// Inventaire (M4) : chaque appel qui LIT les bases Notion encore présent dans le code de l'organisation, avec sa raison. Un
// nouvel appel (ou un appel retiré) change le compte : le test échoue tant que ce tableau et la décision C91 ne sont pas revus.
const LECTURES = {
  'api/home.js': [4, 'gelé (C89) : ancien GET sans op et op=coeur-transfert, sans appelant (coeur-transfert répond l’erreur de RET3)'],
  'api/_cascade.js': [2, 'copie (temps 1) : relit la fiche qu’il écrit ; coupé en temps 2'],
  'api/_chercher.js': [1, 'recherche Notion : pages hors Liste et Relances (contrat de chercher_document)'],
  'api/_dossiers.js': [1, 'sans cœur seulement (erreur claire sinon)'],
  'api/_fermeture.js': [1, 'sans cœur seulement (liste du cœur sinon)'],
  'api/_mailtache.js': [4, 'copie (doublon de la copie) ou sans cœur seulement'],
  'api/_outils_aides.js': [4, 'allItems (définition), Journal « Mail à valider », sans cœur seulement (×2) ; corps des pages = reprise unique des références (G2)'],
  'api/_outils_dossiers.js': [4, 'sans cœur seulement'],
  'api/_outils_journee.js': [6, 'Journal (×2), sans cœur seulement (×4)'],
  'api/_outils_notes.js': [1, 'Journal (noter_bilan)'],
  'api/_relances.js': [3, 'openRelances (compta), projetsListe sans cœur, doublon de la copie'],
  'api/_souvenirs.js': [1, 'Journal seulement quand l’organisation est lue dans le cœur'],
  'api/_tri.js': [2, 'Journal (règles) ; code coupé depuis le 08/11 (if false)'],
  'api/_tri_boite.js': [1, 'Journal (ligne d’état)'],
  'api/_tri_envois.js': [2, 'sans cœur seulement'],
  'api/_coeur/api.js': [1, 'synchro Notion → cœur : temps 1 (ramène les dominos écrits dans Notion, G1 de la 2e relecture) ; arrêtée en temps 2'],
  'api/_coeur/fiches.js': [1, 'reprise unique (fiches, idées), marque posée après lecture complète'],
  'api/_coeur/guichetProd.js': [2, 'Journal'],
  'api/_coeur/notion.js': [1, 'lecteur de la synchro (temps 1) et sans cœur ; arrêté en temps 2'],
  'api/_coeur/transfert.js': [2, 'synchro (temps 1, filet depuis C121) : confirmerNotion relit la fiche avant toute fermeture ; arrêtée en temps 2']
};
test('RET3 (M4) : inventaire des lectures Notion restantes dans le code de l’organisation, chacune justifiée', () => {
  const RE = /openRelances\(|allItems\(|getRelance\(|lireNotionPourTransfert\(|data_sources\/\$\{[^}]*\}\/query|notion\('search'|confirmer\('(?:tache|relance)'/g; // C121 : confirmerNotion (transfert.js) compté
  const COMPTA = /_lmnp|_gestion|_compta|_banque|_sites|_pieces|_agenda_societes|_societes_modules|_echeanciers|_fci/;
  const fichiers = [...fs.readdirSync(new URL('../api', import.meta.url)).map((f) => 'api/' + f), ...fs.readdirSync(new URL('../api/_coeur', import.meta.url)).map((f) => 'api/_coeur/' + f)].filter((f) => f.endsWith('.js') && !COMPTA.test(f));
  const vu = {};
  for (const f of fichiers) {
    const n = lire(f).split('\n').filter((x) => !/^\s*(export )?(async )?function /.test(x) && !/^\s*\/\//.test(x)).reduce((a, x) => a + (x.match(RE) || []).length, 0);
    if (n) vu[f] = n;
  }
  assert.deepEqual(vu, Object.fromEntries(Object.entries(LECTURES).map(([f, [n]]) => [f, n])));
  const dec = lire('docs/DECISIONS-AGENDA.md');
  const c91 = dec.slice(dec.indexOf('| C91 |'));
  assert.ok(dec.includes('| C91 |'), 'décision C91 écrite');
  for (const mot of ['Journal', 'compta', 'home.js', 'temps 2', 'partiel']) assert.match(c91, new RegExp(mot), '« ' + mot + ' » dans C91');
});

test('RET3 (M-a de la 2e relecture) : migration des éléments permise en temps 1 (Notion encore écrit), refusée en temps 2 seulement', async () => {
  const R = await import('../api/_coeur/robots.js');
  const { migrationServeur } = await import('../api/_coeur/ecrire2.js');
  R.brancherBase(base);
  try {
    mode(true);
    await assert.rejects(() => migrationServeur({ mode: 'mode-de-test' }), /mode inconnu/, 'temps 1 : la garde RET3 laisse passer');
    mode(false);
    const r = await migrationServeur({ mode: 'essai' });
    assert.equal(r.ok, false);
    assert.match(r.message, /temps 2/);
  } finally { R.brancherBase(null); }
});

test('RET3 (G2 de la 2e relecture) : références du corps des pages Notion reprises UNE fois dans le cœur ; ratée = erreur claire, jamais du vide', async () => {
  const A = await import('../api/_outils_aides.js');
  mode(true);
  await base.etatEcrire('references:import', null); // reprise pas encore faite
  const pid = ajouterItem(M, { title: 'Dossier ancien inventé', type: 'Projet' });
  M.blocs = M.blocs || new Map();
  M.blocs.set(clean(pid), [{ type: 'paragraph', paragraph: { rich_text: [{ plain_text: 'N° client inventé : 4242' }] } }]);
  // fiche recopiée dans le cœur avant le 04/12, sans ses références (elles ne sont que dans le corps de la page Notion)
  await base.etatEcrire('fiche:' + pid, { id: pid, url: 'https://www.notion.so/invente', properties: { Type: { select: { name: 'Projet' } }, 'Élément': { title: [{ plain_text: 'Dossier ancien inventé' }] } } });
  // 1. Notion ne répond pas : erreur claire, marque pas posée
  const vrai = global.fetch;
  global.fetch = /** @type {any} */ (async (u, o) => (String(u).includes('/blocks/') ? new Response(JSON.stringify({ message: 'panne inventée' }), { status: 400 }) : vrai(u, o)));
  try { await assert.rejects(() => A.referencesDe(pid), /pas encore reprises de Notion/); } finally { global.fetch = vrai; }
  assert.ok(!(await base.etats('references:import'))[''], 'reprise ratée : pas de marque');
  // 2. reprise réussie : les références sont dans le cœur, la marque est posée
  assert.match(await A.referencesDe(pid), /4242/);
  assert.ok((await base.etats('references:import'))[''], 'marque posée après la reprise réussie');
  // 3. ensuite : lues dans le cœur, plus jamais dans Notion
  M.appels.length = 0;
  assert.match(await A.referencesDe(pid), /4242/);
  assert.deepEqual(M.appels.filter((a) => a.url.includes('/blocks/')), []);
  await assert.rejects(() => A.referencesDe('11111111-2222-4333-8444-555555555555'), /introuvable/, 'fiche absente : erreur claire');
  // F2 : versDossier(null) = erreur claire
  const { versDossier } = await import('../api/_dossiers.js');
  assert.throws(() => versDossier(null), /introuvable dans Mon QG/);
});

test('RET3 (F4 de la 2e relecture) : écran Dossiers ou Idées illisible = « Cœur : … » en lecture du cœur, « Notion : … » sinon', async () => {
  const { lireVue, lecteurs } = await import('../api/_coeur/api.js');
  const { coeur } = await import('../api/_coeur/index.js');
  const k = coeur({ qui: 'test', base });
  const avant = { projets: lecteurs.projets, idees: lecteurs.idees };
  lecteurs.projets = async () => { throw new Error('illisible inventé'); };
  lecteurs.idees = lecteurs.projets;
  try {
    mode(true);
    assert.equal((await lireVue('dossiers', {}, k)).erreur, 'Cœur : illisible inventé');
    assert.equal((await lireVue('idees', {}, k)).erreur, 'Cœur : illisible inventé');
    C.imposerCopie(null); C.imposerLecture(false);
    assert.equal((await lireVue('idees', {}, k)).erreur, 'Notion : illisible inventé');
  } finally { Object.assign(lecteurs, avant); }
});

test('RET3 (3e relecture) : une page Notion disparue (404) ne bloque pas les références des autres dossiers ; 429 = un seul nouvel essai', async () => {
  const A = await import('../api/_outils_aides.js');
  mode(true);
  await base.etatEcrire('references:import', null);
  const fiche = (id, t) => base.etatEcrire('fiche:' + id, { id, url: 'https://www.notion.so/invente', properties: { Type: { select: { name: 'Projet' } }, 'Élément': { title: [{ plain_text: t }] } } });
  const vivant = ajouterItem(M, { title: 'Dossier vivant inventé', type: 'Projet' });
  M.blocs = M.blocs || new Map();
  M.blocs.set(clean(vivant), [{ type: 'paragraph', paragraph: { rich_text: [{ plain_text: 'Contrat inventé : 777' }] } }]);
  await fiche(vivant, 'Dossier vivant inventé');
  const supprime = '11111111-2222-4333-8444-666666666666'; // page supprimée dans Notion : 404 object_not_found
  await fiche(supprime, 'Dossier supprimé dans Notion inventé');
  const lent = ajouterItem(M, { title: 'Dossier lent inventé', type: 'Projet' });
  M.blocs.set(clean(lent), [{ type: 'paragraph', paragraph: { rich_text: [{ plain_text: 'Téléphone inventé : 01' }] } }]);
  await fiche(lent, 'Dossier lent inventé');
  const vrai = global.fetch;
  let refus429 = 0;
  global.fetch = /** @type {any} */ (async (u, o) => {
    if (String(u).includes('/blocks/' + supprime)) return new Response(JSON.stringify({ object: 'error', code: 'object_not_found', message: 'Could not find block' }), { status: 404 });
    if (String(u).includes('/blocks/' + lent) && refus429++ === 0) return new Response(JSON.stringify({ code: 'rate_limited', message: 'ralentir' }), { status: 429, headers: { 'Retry-After': '0' } });
    return vrai(u, o);
  });
  try {
    assert.match(await A.referencesDe(vivant), /777/);
  } finally { global.fetch = vrai; }
  assert.ok((await base.etats('references:import'))[''], 'marque posée malgré la page disparue');
  assert.equal(await Fiches.references(supprime), '', 'page disparue = aucune référence');
  assert.equal(refus429, 2, '429 : un seul nouvel essai');
  assert.match(await Fiches.references(lent), /01/);
  const r = await outil('maj_dossier').run({ id: vivant, references: 'N° client inventé : 99' });
  assert.ok(!r.references_avertissement, JSON.stringify(r));
  assert.match(await Fiches.references(vivant), /777[\s\S]*99/, 'maj_dossier enregistre, anciennes références gardées');
  // une vraie panne (5xx) garde l'échec : marque pas posée
  await base.etatEcrire('references:import', null);
  const autre = ajouterItem(M, { title: 'Dossier en panne inventé', type: 'Projet' });
  await fiche(autre, 'Dossier en panne inventé');
  global.fetch = /** @type {any} */ (async (u, o) => (String(u).includes('/blocks/' + autre) ? new Response('{}', { status: 503 }) : vrai(u, o)));
  try { await assert.rejects(() => A.referencesDe(vivant), /pas encore reprises/); } finally { global.fetch = vrai; }
  assert.ok(!(await base.etats('references:import'))['']);
});

test('RET3 (4e relecture) : toutes les pages en 404 (accès Notion perdu) = erreur claire, pas de marque, références gardées ; un 400 n’est jamais « disparue »', async () => {
  const A = await import('../api/_outils_aides.js');
  mode(true);
  await base.etatEcrire('references:import', null);
  const ids = ['21111111-2222-4333-8444-000000000001', '21111111-2222-4333-8444-000000000002', '21111111-2222-4333-8444-000000000003'];
  for (const id of ids) await base.etatEcrire('fiche:' + id, { id, url: 'https://www.notion.so/invente', properties: { Type: { select: { name: 'Projet' } }, 'Élément': { title: [{ plain_text: 'Dossier inventé ' + id.slice(-1) }] } } });
  const garde = '21111111-2222-4333-8444-000000000009'; // fiche déjà reprise : ses références ne bougent pas
  await base.etatEcrire('fiche:' + garde, { id: garde, url: 'https://www.notion.so/invente', references: 'Ancienne référence inventée', properties: { Type: { select: { name: 'Projet' } }, 'Élément': { title: [{ plain_text: 'Dossier gardé inventé' }] } } });
  const vrai = global.fetch;
  global.fetch = /** @type {any} */ (async (u, o) => (String(u).includes('/blocks/') ? new Response(JSON.stringify({ object: 'error', code: 'object_not_found', message: 'Could not find block' }), { status: 404 }) : vrai(u, o)));
  try { await assert.rejects(() => A.referencesDe(garde), /accès Notion perdu/); } finally { global.fetch = vrai; }
  assert.ok(!(await base.etats('references:import'))[''], 'pas de marque');
  for (const id of ids) assert.equal(await Fiches.references(id), null, 'rien écrit pour les pages en 404');
  assert.equal(await Fiches.references(garde), 'Ancienne référence inventée');
  // un 400 qui parle d'archive est une vraie panne, pas une page disparue
  global.fetch = /** @type {any} */ (async (u, o) => (String(u).includes('/blocks/') ? new Response(JSON.stringify({ code: 'validation_error', message: 'block is archived' }), { status: 400 }) : vrai(u, o)));
  try { await assert.rejects(() => A.referencesDe(garde), /pas encore reprises/); } finally { global.fetch = vrai; }
  assert.ok(!(await base.etats('references:import'))['']);
  for (const id of ids) await base.etatEcrire('fiche:' + id, null); // hors des tests suivants
});
