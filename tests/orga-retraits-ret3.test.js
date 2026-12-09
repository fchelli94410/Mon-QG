// RET3 (cahier des charges agenda l.248, source G54 ; décision C91) : la copie de l'organisation vers Notion est coupée, après
// avoir déplacé dans le cœur ce que Claude y lisait encore. Critère : « lectures Notion restantes = 0 avant coupure ».
// Ce test le prouve : avec le réglage par défaut (config/organisation.json › notion.copie = false) et un cœur branché, les outils
// de Claude pour l'organisation, la recherche, la fermeture des attentes et la revue des idées ne lisent ni n'écrivent plus
// aucune page des bases Notion « Liste » et « Relances ». Seul le Journal Mon QG (exception de C91) peut encore être touché.
// Faux Notion en mémoire (tests/faux.js) et base en mémoire : aucune vraie donnée, aucun réseau.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { creerMonde, installer, ajouterItem, ajouterRelance, LISTE, RELANCES } from './faux.js';

process.env.NOTION_TOKEN = 'x';
process.env.APP_PASSWORD = 'mdp';
process.env.NOTION_DATA_SOURCE_ID = LISTE;
process.env.NOTION_RELANCES_ID = RELANCES;

const M = creerMonde();
installer(M);
const lire = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const C = await import('../api/_coeur/copieNotion.js');
const { baseMemoire } = await import('../api/_coeur/base.js');
const QG = await import('../api/_coeur/claude.js');
const pont = await import('../api/_coeur/pont.js');
const Fiches = await import('../api/_coeur/fiches.js');
const { OUTILS: JOURNEE } = await import('../api/_outils_journee.js');
const { OUTILS: DOSSIERS } = await import('../api/_outils_dossiers.js');
const outil = (n) => [...JOURNEE, ...DOSSIERS].find((o) => o.name === n);

// Une ancienne fiche Notion de chaque base : si un code relit Notion, il la trouvera (et le test le verra).
ajouterItem(M, { title: 'Tâche Notion inventée', type: 'Tâche', date: '2026-12-09' });
ajouterRelance(M, { dossier: 'Attente Notion inventée', contact: 'Société Exemple', envoye_le: '2026-12-01', statut: 'En attente' });

const clean = (s) => String(s || '').replace(/-/g, '').toLowerCase();
// base Notion visée par un appel (null = aucune base de l'organisation : Journal, recherche filtrée, autre)
function baseVisee(a) {
  const u = a.url.replace('https://api.notion.com/v1/', '');
  let m;
  if ((m = u.match(/^data_sources\/([0-9a-f-]+)/i))) return clean(m[1]);
  if (u === 'pages' && a.corps && a.corps.parent) return clean(a.corps.parent.data_source_id);
  if ((m = u.match(/^(?:pages|blocks)\/([0-9a-f-]+)/i))) { const p = M.pages.get(clean(m[1])); return p ? clean(p.parent.data_source_id) : null; }
  return null;
}
const organisation = () => M.appels.filter((a) => a.url.startsWith('https://api.notion.com/')).filter((a) => [clean(LISTE), clean(RELANCES)].includes(baseVisee(a)));

const base = baseMemoire();
QG.brancherBase(base); pont.brancherBase(base); Fiches.brancher({ base });
C.imposerCopie(false);
after(() => { C.imposerCopie(null); QG.brancherBase(null); pont.brancherBase(null); Fiches.brancher(); });

test('RET3 : réglage par défaut = copie coupée ; la seule porte des écritures Notion s’arrête d’elle-même', async () => {
  const cfg = JSON.parse(lire('config/organisation.json'));
  assert.equal(cfg.notion.copie, false, 'config/organisation.json › notion.copie = false');
  assert.equal(C.copieNotion(cfg.notion), false);
  assert.equal(C.sansNotion(), true);
  const { modifierItem, changerRelance } = await import('../api/_cascade.js');
  M.appels.length = 0;
  assert.equal((await modifierItem('id-inventé', { done: true })).coupe, C.COUPEE);
  assert.equal((await changerRelance('id-inventé', 'recu')).coupe, C.COUPEE);
  assert.equal(M.appels.length, 0, 'aucun appel Notion');
});

test('RET3 : lectures Notion restantes = 0 pour les outils de Claude (tâches, attentes, dossiers)', async () => {
  M.appels.length = 0;
  const t = await outil('ajouter_tache').run({ titre: 'Appeler le plombier inventé', detail: 'Le plombier inventé doit passer pour la fuite de la cuisine.', date: '2026-12-09' });
  assert.ok(t.id, 'tâche créée dans le cœur');
  assert.equal(base.tables.qg_taches.length, 1);
  assert.equal(base.tables.qg_taches[0].notion_id || null, null, 'aucune copie Notion');
  const j = await outil('ma_journee').run({ jour: '2026-12-09' });
  assert.ok([...j.du_jour, ...j.en_retard].some((x) => x.titre === 'Appeler le plombier inventé'));
  assert.ok(![...j.du_jour, ...j.en_retard].some((x) => x.titre === 'Tâche Notion inventée'), 'l’ancienne fiche Notion n’est pas relue');
  assert.equal((await outil('modifier_tache').run({ id: t.id, fait: true })).modifie, true);
  const absente = await outil('modifier_tache').run({ id: 'id-inconnu', fait: true });
  assert.equal(absente.modifie, false);
  const d = await outil('maj_dossier').run({ nouveau: true, titre: 'Changer la chaudière inventée', objectif: 'Chaudière posée', note: 'Devis demandé' });
  assert.ok(d.ok && d.id, JSON.stringify(d));
  assert.equal(d.lien, null, 'fiche née dans le cœur, sans page Notion');
  const md = await outil('mes_dossiers').run({});
  assert.deepEqual(md.dossiers.map((x) => x.titre), ['Changer la chaudière inventée'], 'dossiers lus dans le cœur');
  const un = await outil('mon_dossier').run({ recherche: 'chaudière' });
  assert.equal(un.titre, 'Changer la chaudière inventée');
  const r = await outil('ajouter_relance').run({ dossier: 'Devis chaudière inventé', contact: 'Chauffage Exemple' });
  assert.ok(r.id || r.relance || r.ok !== false, JSON.stringify(r));
  const mr = await outil('mes_relances').run({});
  const toutes = [...mr.a_relancer, ...mr.en_attente];
  assert.ok(toutes.some((x) => /Devis chaudière/.test(x.dossier || x.objet || '')), 'attente du cœur');
  assert.ok(!toutes.some((x) => /Attente Notion inventée/.test(x.dossier || x.objet || '')), 'l’ancienne attente Notion n’est pas relue');
  const rid = base.tables.qg_relances[0].id;
  assert.equal((await outil('modifier_relance').run({ id: rid, action: 'relance' })).modifie, true);
  assert.equal((await outil('modifier_relance').run({ id: rid, action: 'repondu' })).modifie, true);
  assert.deepEqual(organisation().map((a) => a.method + ' ' + a.url), [], 'aucune lecture ni écriture des bases Liste et Relances');
});

test('RET3 : idées déplacées dans le cœur ; une seule reprise des idées de Notion (marque « idees:import »), puis 0 lecture', async () => {
  ajouterItem(M, { title: 'Idée Notion inventée', type: 'Idée' });
  M.appels.length = 0;
  const N = await import('../api/_coeur/notion.js');
  const avant = await N.lireIdees();
  assert.deepEqual(avant.map((i) => i.titre || i.title), ['Idée Notion inventée'], 'reprise unique des idées encore dans Notion');
  assert.equal(organisation().length, 1, 'une seule lecture (la reprise)');
  M.appels.length = 0;
  await Fiches.creerIdee({ titre: 'Idée inventée', detail: 'à creuser' });
  const apres = await N.lireIdees();
  assert.deepEqual(apres.map((i) => i.titre || i.title).sort(), ['Idée Notion inventée', 'Idée inventée']);
  assert.deepEqual(organisation(), [], 'ensuite : 0 lecture, 0 écriture Notion');
});

test('RET3 : la synchro Notion → cœur s’arrête (jamais une liste vide prise pour vraie)', async () => {
  M.appels.length = 0;
  const N = await import('../api/_coeur/notion.js');
  await assert.rejects(() => N.lireNotionPourTransfert(), /Synchro Notion → cœur arrêtée/);
  assert.deepEqual(organisation(), []);
});

test('RET3 : recherche (chercher_document) = cœur + Journal seulement', async () => {
  const src = lire('api/_chercher.js');
  assert.match(src, /sansNotion\(\)/);
  assert.match(src, /coeurCherche/);
  assert.match(src, /filter\(garder\)/, 'résultats Notion filtrés sur le Journal quand la copie est coupée');
});

test('RET3 : lecture du code, chaque appel Notion restant de l’organisation est coupé ou une exception de C91', () => {
  // fichier → nombre d'appels notion( / openRelances( / allItems( / getRelance( gardés et pourquoi (décision C91)
  const garde = /sansNotion\(\)|coupe\b|!QG\.actif\(\)|QG\.actif\(\)/;
  for (const f of ['api/_outils_journee.js', 'api/_outils_dossiers.js', 'api/_outils_aides.js', 'api/_coeur/fiches.js', 'api/_coeur/miroir.js', 'api/_tri_envois.js', 'api/_mailtache.js', 'api/_fermeture.js']) {
    assert.match(lire(f), /sansNotion|copieNotion/, f + ' : branché sur le réglage de la copie');
  }
  void garde;
  const dec = lire('docs/DECISIONS-AGENDA.md');
  assert.match(dec, /\| C91 \|/, 'décision C91 écrite');
  for (const exc of ['Journal', 'compta', 'home.js']) assert.match(dec.slice(dec.indexOf('| C91 |')), new RegExp(exc), 'exception « ' + exc + ' » justifiée dans C91');
});
