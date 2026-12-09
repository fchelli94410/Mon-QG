// Refonte « organisation » — DOS1 : seulement les dossiers en cours sur l'accueil. L'accueil v4 n'a qu'un accès « Dossiers »
// avec le nombre de dossiers en cours (lot 5, lu dans les fiches du cœur) : aucun dossier n'y est affiché, et la vue « jour » ne
// lit jamais les dossiers dans Notion. Données inventées, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { jourParis } from '../api/_coeur/dates.js';
import { accueil } from '../public/accueil.js';

test('DOS1 : 0 dossier en attente ou pas commencé sur l’accueil ; les dossiers ne sont même plus lus pour l’accueil', async () => {
  const api = await import('../api/_coeur/api.js');
  const lecteur = api.lecteurs.projets;
  let lus = 0;
  api.lecteurs.projets = async () => { lus++; return [{ id: 'p1', titre: 'Dossier en attente inventé' }, { id: 'p2', titre: 'Dossier pas commencé inventé' }]; };
  try {
    const auj = jourParis();
    const base = baseMemoire({
      qg_taches: [{ id: 't1', statut: 'ouverte', titre: 'Étape à faire', date: auj, dossier_id: 'p3' }],
      qg_relances: [{ id: 'r1', statut: 'ouverte', genre: 'attente', objet: 'Réponse attendue', contact: 'Société Exemple', prochaine: '2099-01-01', dossier_id: 'p1' }]
    });
    const v = await api.lireVue('jour', {}, coeur({ base, qui: 'ecran' }));
    assert.equal(lus, 0, 'la vue jour ne relit plus les dossiers à chaque ouverture');
    assert.equal(v.projets, undefined);
    const html = accueil(v);
    for (const t of ['en attente inventé', 'pas commencé inventé']) assert.ok(!html.includes(t), `« ${t} » absent de l’accueil`);
    assert.equal((html.match(/data-vue="projets"/g) || []).length, 1, 'un seul lien vers la page Dossiers');
    assert.equal(v.dossiers_en_cours, null, 'fiches pas copiées dans le cœur : inconnu');
    assert.match(html, /<span class="nom">Dossiers<\/span><span class="nb">\?<\/span>/, '« ? » (jamais un faux 0) ; lot 5 : nombre lu dans le cœur');
  } finally { api.lecteurs.projets = lecteur; }
});

// ---------- DOS2 à DOS5 (agent ecran2) ----------
import { grouperDossiers, etapesDossier, barre, dossiersSansEtape, poserQuestionsEtape, dossierFini } from '../api/_coeur/dossiersVue.js';
import { pageDossiers } from '../public/jour-plus.js';
import { ajouterJours } from '../api/_coeur/dates.js';
import { renommerOutils, nomOutil, FIN_ALIAS } from '../api/_outils_noms.js';
import { OUTILS as JOURNEE } from '../api/_outils_journee.js';
import { OUTILS as NOTES } from '../api/_outils_notes.js';
import { OUTILS as DOSSIERS } from '../api/_outils_dossiers.js';

const J = '2026-12-08';
const dos = (id, titre, plus = {}) => ({ id, titre, lien: 'https://www.notion.so/' + id, ...plus });

test('DOS2 : 3 groupes, chaque dossier dans un seul ; une tâche + une attente = « En cours »', () => {
  const projets = [dos('a-1', 'Dossier tâche et attente'), dos('b-2', 'Dossier qui attend'), dos('c-3', 'Dossier vide')];
  const taches = [{ id: 't1', statut: 'ouverte', titre: 'Appeler le notaire inventé', dossier_id: 'a1' }];
  const relances = [{ id: 'r1', statut: 'ouverte', contact: 'Société Exemple', envoye_le: '2026-12-03', dossier_id: 'A-1' },
    { id: 'r2', statut: 'ouverte', contact: 'Paul Exemple <paul@exemple.test>', envoye_le: '2026-12-05', dossier_id: 'b-2' }];
  const g = grouperDossiers(projets, taches, relances, J);
  assert.deepEqual(Object.fromEntries(Object.entries(g).map(([k, l]) => [k, l.map((p) => p.id)])), { en_cours: ['a-1'], en_attente: ['b-2'], pas_commences: ['c-3'] });
  assert.equal(g.en_cours[0].prochaine, 'Appeler le notaire inventé');
  assert.equal(g.en_attente[0].prochaine, 'Attend Paul Exemple depuis 3 jours');
  const html = pageDossiers({ groupes: g });
  assert.deepEqual([...html.matchAll(/class="g-t">([^<]+)</g)].map((m) => m[1]), ['En cours', 'En attente', 'Pas commencés']);
  assert.equal((html.match(/<details[^>]* open>/g) || []).length, 1, 'seul « En cours » est déplié');
  assert.equal((html.match(/data-dossier="/g) || []).length, 3, 'chaque dossier une seule fois');
});

test('DOS3 : la barre = étapes faites / étapes prévues (0, 1 sur 3, 1 sur 2, tout fait)', () => {
  const t = (id, statut, d) => ({ id, statut, titre: id, dossier_id: d, fait_le: statut === 'faite' ? '2026-12-01T10:00:00Z' : null });
  const r = (id, statut, d, raison) => ({ id, statut, dossier_id: d, ferme_raison: raison, ferme_le: statut === 'fermee' ? '2026-12-02T10:00:00Z' : null });
  const taches = [t('x1', 'faite', 'd1'), t('x2', 'ouverte', 'd1'), t('x3', 'faite', 'd2'), t('x4', 'faite', 'd3'), t('x5', 'supprimee', 'd2')];
  const relances = [r('y1', 'ouverte', 'd1'), r('y2', 'ouverte', 'd2'), r('y3', 'fermee', 'd3', 'recu'), r('y4', 'fermee', 'd2', 'abandon')];
  const b = (d) => barre(etapesDossier(d, taches, relances));
  assert.deepEqual(b('d0'), { faites: 0, total: 0, pct: 0 });
  assert.deepEqual(b('d1'), { faites: 1, total: 3, pct: 33 });
  assert.deepEqual(b('d2'), { faites: 1, total: 2, pct: 50 }, 'tâche effacée et attente abandonnée ne comptent pas');
  assert.deepEqual(b('d3'), { faites: 2, total: 2, pct: 100 });
  assert.match(pageDossiers({ groupes: { en_cours: [{ id: 'd1', titre: 'D', barre: b('d1') }], en_attente: [], pas_commences: [] } }), /aria-valuenow="33"[\s\S]*1 sur 3/);
  assert.deepEqual(dossierFini('d3', taches, relances), { id: 'd3', barre: b('d3') });
  assert.equal(dossierFini('d1', taches, relances), null);
});

test('DOS4 : sans étape, question le 8e jour (pas le 7e), une seule fois ; Oui = « Choisir la prochaine action »', async () => {
  const fini = { id: 'f1', statut: 'faite', titre: 'Étape finie', dossier_id: 'p9', fait_le: ajouterJours(J, -7) + 'T10:00:00Z' };
  const projets = [dos('p9', 'Dossier inventé immobile')];
  assert.deepEqual(dossiersSansEtape(projets, [fini], [], ajouterJours(J, -1)), [], '7e jour : rien');
  assert.equal(dossiersSansEtape(projets, [fini], [], J).length, 1, '8e jour : oui');
  assert.equal(dossiersSansEtape([dos('p8', 'Créé', { cree: ajouterJours(J, -7) + 'T08:00:00Z' })], [], [], J).length, 1, 'départ = création');
  assert.equal(dossiersSansEtape([dos('p7', '· Habitudes')], [], [], J).length, 0);
  const base = baseMemoire({ qg_taches: [fini] });
  const c = coeur({ base, aujourdhui: () => J });
  const lire = async () => projets;
  assert.equal((await poserQuestionsEtape(c, { projets: lire, aujourdhui: J })).posees, 1);
  assert.deepEqual(await poserQuestionsEtape(c, { projets: lire, aujourdhui: J }), { deja: true }, 'une fois par jour');
  assert.equal((await poserQuestionsEtape(c, { projets: lire, aujourdhui: ajouterJours(J, 1), forcer: true })).posees, 0, 'jamais reposée');
  const q = base.tables.qg_questions.filter((x) => x.cle === 'etape:p9');
  assert.equal(q.length, 1);
  assert.match(q[0].texte, /On ajoute une étape au dossier « Dossier inventé immobile » \?/);
  const { agir } = await import('../api/_coeur/api.js');
  assert.equal((await agir({ action: 'repondre', id: q[0].id, choix: 'Oui' }, c)).ok, true);
  assert.ok(base.tables.qg_taches.some((t) => t.statut === 'ouverte' && /^Choisir la prochaine action : Dossier inventé immobile/.test(t.titre) && t.dossier_id === 'p9'));
});

test('DOS5 : « dossier » partout dans les outils de Claude ; ancien nom et ancien champ acceptés jusqu’au 10/01/2027', async () => {
  const outils = renommerOutils([...JOURNEE, ...NOTES, ...DOSSIERS]);
  for (const t of outils) {
    const champs = Object.keys((t.inputSchema && t.inputSchema.properties) || {});
    assert.ok(!/projet/i.test(t.name + ' ' + (t.title || '') + ' ' + champs.join(' ')), `pas de « projet » dans ${t.name}`);
    assert.ok(!/projet/i.test(JSON.stringify(t.inputSchema || {}) + (t.description || '')), `pas de « projet » dans la description de ${t.name}`);
    // « sujet » reste seulement là où il ne veut pas dire dossier : l'objet d'un mail, les mots-clés d'une discussion, un point de compta
    const sujets = champs.filter((k) => /sujet/i.test(k)).map((k) => t.name + '.' + k);
    for (const s of sujets) assert.ok(['brouillon_mail.sujet', 'retenir.sujets', 'point_regle.sujet'].includes(s), s);
  }
  assert.ok(outils.some((t) => t.name === 'mes_dossiers' && t.title === 'Mes dossiers'));
  assert.equal(FIN_ALIAS, '2027-01-10');
  assert.equal(nomOutil('mes_projets', '2027-01-10'), 'mes_dossiers');
  assert.equal(nomOutil('mes_projets', '2027-01-11'), 'mes_projets', 'après le 10/01/2027 : l’ancien nom n’existe plus');
  // le champ « dans_dossier » est passé au code sous l'ancien nom ; « projet » seul marche encore
  const vu = [];
  const [t] = renommerOutils([{ name: 'essai', inputSchema: { type: 'object', properties: { titre: { type: 'string' }, projet: { type: 'string', description: 'Le projet parent' } } }, run: async (a) => { vu.push(a); return { ok: true, projet: a.projet }; } }]);
  assert.deepEqual(Object.keys(t.inputSchema.properties), ['titre', 'dans_dossier']);
  assert.equal(t.inputSchema.properties.dans_dossier.description, 'Le dossier parent');
  assert.deepEqual(await t.run({ titre: 'x', dans_dossier: 'Maison' }), { ok: true, dans_dossier: 'Maison' });
  await t.run({ titre: 'y', projet: 'Ancien' });
  assert.deepEqual(vu, [{ titre: 'x', projet: 'Maison' }, { titre: 'y', projet: 'Ancien' }]);
  // à l'écran non plus : ni « projet » ni « sujet » dans la page Dossiers
  const page = pageDossiers({ groupes: grouperDossiers([dos('a', 'Maison')], [], [], J) }).replace(/<[^>]+>/g, ' ');
  assert.ok(!/projet|sujet/i.test(page));
});

// ---------- relecture de 78d564a7 (08/12) ----------
test('DOS4 : au plus 3 nouvelles questions par jour ; une ancienne question « etape:<id>:<semaine> » ouverte bloque la nouvelle', async () => {
  const { MAX_ETAPES_JOUR } = await import('../api/_coeur/dossiersVue.js');
  assert.equal(MAX_ETAPES_JOUR, 3);
  const vieux = ajouterJours(J, -20) + 'T08:00:00Z';
  const projets = ['d1', 'd2', 'd3', 'd4', 'd5'].map((id) => dos(id, 'Dossier ' + id, { cree: vieux }));
  const base = baseMemoire({ qg_questions: [{ id: 'q0', cle: 'etape:d1:2026-48', statut: 'ouverte', texte: 'Ancienne question', action: { type: 'etape_dossier', dossier: 'd1' }, contexte: {} }] });
  const c = coeur({ base, aujourdhui: () => J });
  assert.equal((await poserQuestionsEtape(c, { projets: async () => projets, aujourdhui: J })).posees, 3);
  const cles = base.tables.qg_questions.map((q) => q.cle);
  assert.ok(!cles.includes('etape:d1'), 'd1 a déjà sa question ouverte');
  assert.deepEqual(cles.filter((k) => /^etape:d\d$/.test(k)), ['etape:d2', 'etape:d3', 'etape:d4']);
  assert.equal((await poserQuestionsEtape(c, { projets: async () => projets, aujourdhui: ajouterJours(J, 1) })).posees, 1, 'le lendemain : d5');
});

test('ECR4 : « Dossier fini » même si les tâches écrivent l’id du dossier avec ou sans tirets', async () => {
  const { agir } = await import('../api/_coeur/api.js');
  const ID = '0123456789abcdef0123456789abcdef';
  const AVEC = '01234567-89ab-cdef-0123-456789abcdef';
  const base = baseMemoire();
  const c = coeur({ base, qui: 'ecran' });
  const a = (await c.creerTache({ titre: 'Étape une inventée', dossier_id: AVEC, forcer: true })).tache;
  const b = (await c.creerTache({ titre: 'Étape deux inventée', dossier_id: ID, forcer: true })).tache;
  assert.equal((await agir({ action: 'faite', id: a.id }, c)).dossier_fini, undefined, 'il reste l’étape deux');
  assert.equal((await agir({ action: 'faite', id: b.id }, c)).dossier_fini, true);
});

// ---------- GAR7 (G45, C85) : un dossier sans objectif de fin est une tâche ----------
test('GAR7 : 2 cas → 2 bons : sans objectif de fin (ou « · ») = une tâche sans date, aucun dossier ; avec = un dossier et son objectif', async () => {
  const QG = await import('../api/_coeur/claude.js');
  const Fiches = await import('../api/_coeur/fiches.js');
  const pont = await import('../api/_coeur/pont.js');
  const base = baseMemoire();
  const pages = [];
  // faux Notion : fiches créées gardées en mémoire ; copie d'une tâche (miroir.js, fetch) : une fausse page
  const notion = { dataSource: () => 'ds-essai', appel: async (chemin, methode, corps) => {
    if (methode === 'POST' && chemin === 'pages') { const pg = { id: 'fiche-' + (pages.length + 1), url: null, properties: corps.properties }; pages.push(pg); return pg; }
    if (methode === 'POST') return { results: [], has_more: false };
    if (methode === 'PATCH') return {};
    return pages.find((p) => 'pages/' + p.id === chemin) || null;
  } };
  const fetchAvant = globalThis.fetch;
  let copies = 0, notionEnPanne = false;
  globalThis.fetch = async () => {
    if (notionEnPanne) return new Response(JSON.stringify({ message: 'panne inventée' }), { status: 500, headers: { 'content-type': 'application/json' } });
    copies++; return new Response(JSON.stringify({ id: 'copie-notion-' + copies }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  QG.brancherBase(base); pont.brancherBase(base); Fiches.brancher({ base, notion });
  const ouvertes = () => base.tables.qg_taches.filter((x) => x.statut === 'ouverte');
  try {
    const maj = DOSSIERS.find((t) => t.name === 'maj_dossier');
    // cas 1 : sans objectif de fin → une tâche, aucun dossier ; références et documents gardés dans son détail (F1)
    const r1 = await maj.run({ nouveau: true, titre: 'Changer le joint du robinet inventé', note: 'Joint qui fuit sous l’évier',
      references: 'Modèle : JX-inventé', documents_attendus: [{ libelle: 'Facture du joint inventée', mots: 'facture joint' }] });
    assert.equal(r1.dossier, false);
    assert.equal(r1.cree, true);
    assert.equal(pages.length, 0, 'aucune fiche de dossier');
    assert.deepEqual(ouvertes().map((x) => [x.titre, x.date, x.source]), [['Changer le joint du robinet inventé', null, 'claude']], 'une tâche, sans date (« Un jour »)');
    assert.match(ouvertes()[0].detail, /Joint qui fuit/);
    assert.match(ouvertes()[0].detail, /Références : Modèle : JX-inventé/);
    assert.match(ouvertes()[0].detail, /Documents attendus : Facture du joint inventée/);
    assert.equal(ouvertes()[0].notion_id, 'copie-notion-1', 'copiée dans Notion comme les autres');
    assert.match(r1.consigne, /c'est une tâche/);
    // même vérification de doublon qu'ajouter_tache (M4) : la même = rien de neuf ; une proche = question à Claude
    const r2 = await maj.run({ nouveau: true, titre: 'Changer le joint du robinet inventé' });
    assert.equal(r2.deja, true);
    assert.equal(ouvertes().length, 1, 'la même tâche n’est pas recréée');
    const r3 = await maj.run({ nouveau: true, titre: 'Changer le joint du robinet de la cuisine inventé vite' });
    assert.equal(r3.doublon_possible, true);
    assert.equal(ouvertes().length, 1);
    assert.equal((await maj.run({ nouveau: true, titre: 'Changer le joint du robinet de la cuisine inventé vite', forcer: true })).cree, true, 'Non = renvoyée avec forcer');
    // F3 : copie Notion ratée au 1er appel, refaite au 2e
    notionEnPanne = true;
    const r4 = await maj.run({ nouveau: true, titre: '· Rendre le badge inventé', objectif: 'Badge rendu' });
    assert.equal(r4.dossier, false, '« · » même avec un objectif = une tâche');
    const badge = () => ouvertes().find((x) => x.titre === 'Rendre le badge inventé');
    assert.equal(badge().notion_id || null, null, 'Notion en panne : pas de copie');
    notionEnPanne = false;
    assert.equal((await maj.run({ nouveau: true, titre: 'Rendre le badge inventé' })).deja, true);
    assert.match(String(badge().notion_id), /^copie-notion-/, '2e appel : copie refaite');
    const n = ouvertes().length;
    // cas 2 : avec un objectif de fin → un dossier, l'objectif gardé dans le cœur, aucune tâche de plus
    const r5 = await maj.run({ nouveau: true, titre: 'Vente du garage inventé', objectif: 'Garage vendu et acte signé' });
    assert.ok(r5.ok && r5.id, JSON.stringify(r5));
    assert.equal(pages.length, 1);
    assert.equal(((pages[0].properties.Type || {}).select || {}).name, 'Projet');
    assert.equal((await base.etats('objectif:' + r5.id))[''].texte, 'Garage vendu et acte signé');
    assert.equal(ouvertes().length, n);
  } finally { QG.brancherBase(null); pont.brancherBase(null); Fiches.brancher({}); globalThis.fetch = fetchAvant; }
});

test('GAR7 (F1) : le point du petit dossier « · » est retiré du titre de la tâche, espaces compris, jamais une lettre du titre', async () => {
  const QG = await import('../api/_coeur/claude.js');
  const pont = await import('../api/_coeur/pont.js');
  const base = baseMemoire();
  const fetchAvant = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ id: 'copie-notion' }), { status: 200, headers: { 'content-type': 'application/json' } });
  QG.brancherBase(base); pont.brancherBase(base);
  try {
    const maj = DOSSIERS.find((t) => t.name === 'maj_dossier');
    await maj.run({ nouveau: true, titre: '·signer le bail inventé', objectif: 'Bail signé' });
    await maj.run({ nouveau: true, titre: '  ·   Rendre la clé inventée' });
    assert.deepEqual(base.tables.qg_taches.map((t) => t.titre).sort(), ['Rendre la clé inventée', 'signer le bail inventé']);
  } finally { QG.brancherBase(null); pont.brancherBase(null); globalThis.fetch = fetchAvant; }
});
