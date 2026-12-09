// Plan de tests agenda § 4 — liste des tâches (TAC10). Données inventées, faux Notion / faux Outlook (tests/faux.js).
// TAC10 (C03) : « Effacer » remplace « abandon » sur les tâches : 0 « abandon » côté tâches dans modifier_tache,
// api/_outils_aides.js et api/_outils_dossiers.js ; « Effacer » marche (rangée, PAS comptée faite, rien supprimé).
// Les relances gardent leur raison de fermeture « abandon » déjà écrite en base (hors TAC10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { creerMonde, installer, ajouterItem, page, LISTE, RELANCES, JOURNAL } from './faux.js';

process.env.NOTION_TOKEN = 'x';
process.env.APP_PASSWORD = 'mdp';
process.env.NOTION_DATA_SOURCE_ID = LISTE;
process.env.NOTION_RELANCES_ID = RELANCES;
process.env.NOTION_JOURNAL_ID = JOURNAL;

const lire = (f) => fs.readFileSync(new URL('../api/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
// lignes côté tâches : celles qui ne parlent ni d'une attente ni d'une relance
// la ligne d'alias de l'ancien nom (entrée seulement, jamais dans le schéma) est marquée « alias-ancien-nom »
const coteTaches = (texte) => texte.split('\n').filter((l) => !/attente|relance|alias-ancien-nom/i.test(l));

test('TAC10 : 0 « abandon » côté tâches (modifier_tache, _outils_aides.js, _outils_dossiers.js)', () => {
  const journee = lire('_outils_journee.js');
  const debut = journee.indexOf("name: 'modifier_tache'");
  assert.ok(debut > 0, 'outil modifier_tache trouvé');
  const fin = journee.indexOf('\n  {\n    name:', debut + 10);
  const modifierTache = journee.slice(debut, fin > 0 ? fin : undefined);
  const restes = [
    ...coteTaches(modifierTache).filter((l) => /abandon/i.test(l)).map((l) => 'modifier_tache : ' + l.trim()),
    ...coteTaches(lire('_outils_aides.js')).filter((l) => /abandon/i.test(l)).map((l) => '_outils_aides.js : ' + l.trim()),
    ...coteTaches(lire('_outils_dossiers.js')).filter((l) => /abandon/i.test(l)).map((l) => '_outils_dossiers.js : ' + l.trim())
  ];
  assert.deepEqual(restes, [], 'plus aucun « abandon » côté tâches');
  assert.match(modifierTache, /effacer: \{ type: 'boolean'/, 'le champ « effacer » remplace « abandon »');
});

test('TAC10 : le cœur efface une tâche avec « effacer » (statut « supprimee » inchangé en base)', async () => {
  const { baseMemoire } = await import('../api/_coeur/base.js');
  const QG = await import('../api/_coeur/claude.js');
  const b = baseMemoire(); QG.brancherBase(b);
  const { tache } = await QG.creerTache({ titre: 'Commander les étagères', date: '2026-12-04' });
  assert.equal((await QG.modifierTache(tache, { effacer: true })).statut, 'supprimee');
  assert.equal(b.tables.qg_taches.length, 1, 'rien supprimé : la tâche reste en base');
});

test('TAC10 : l’outil modifier_tache « effacer » range la tâche sans la compter faite, et la fiche le dit', async () => {
  const M = creerMonde(); installer(M);
  const C = await import('../api/_cascade.js');
  C.brancherRappels(() => {});
  const { TOOLS } = await import('../api/mcp.js');
  const outil = TOOLS.find((t) => t.name === 'modifier_tache');
  assert.ok(outil.inputSchema.properties.effacer, 'champ effacer publié pour Claude');
  assert.equal(outil.inputSchema.properties.abandon, undefined, 'ancien champ retiré');
  const id = ajouterItem(M, { title: 'Peindre le portail', date: '2026-12-04' });
  const r = await outil.run({ id, effacer: true });
  assert.equal(r.modifie, true);
  assert.equal(r.effacee, true);
  assert.equal(r.fait, false, 'PAS comptée comme faite');
  const p = page(M, id);
  assert.equal(p.properties['Archivé'].checkbox, true, 'rangée');
  assert.equal(p.properties['Fait le'].date, null, 'sans « Fait le »');
  const note = M.appels.find((a) => a.method === 'PATCH' && /blocks\/.*\/children/.test(a.url));
  assert.ok(note && /effacée par .*, PAS faite/.test(JSON.stringify(note.corps)), 'la fiche dit « effacée, PAS faite »');
  assert.equal(M.appels.filter((a) => a.method === 'DELETE').length, 0, 'rien supprimé');
});

test('TAC10 : un vieil appel « abandon » (discussion ouverte avant la mise en ligne) efface quand même ; rien demandé = rien modifié', async () => {
  const M = creerMonde(); installer(M);
  const C = await import('../api/_cascade.js');
  C.brancherRappels(() => {});
  const { TOOLS } = await import('../api/mcp.js');
  const outil = TOOLS.find((t) => t.name === 'modifier_tache');
  const id = ajouterItem(M, { title: 'Ranger le garage', date: '2026-12-04' });
  const r = await outil.run({ id, abandon: true });
  assert.equal(r.modifie, true);
  assert.equal(r.effacee, true, 'l’ancien nom marche encore en entrée');
  assert.equal(page(M, id).properties['Archivé'].checkbox, true);
  assert.equal(page(M, id).properties['Fait le'].date, null, 'PAS comptée faite');
  const id2 = ajouterItem(M, { title: 'Tailler la haie', date: '2026-12-04' });
  M.appels.length = 0;
  const vide = await outil.run({ id: id2 });
  assert.equal(vide.modifie, false, 'rien demandé : modifie false');
  assert.equal(M.appels.filter((a) => a.method !== 'GET').length, 0, 'aucune écriture');
  assert.equal(page(M, id2).properties['Archivé'].checkbox, false);
});

test('TAC10 : une attente qui remplace une tâche la range avec la note « effacée, PAS faite »', () => {
  const code = lire('_outils_dossiers.js');
  assert.equal(code.split('{ archived: true, faitLe: null }').length - 1, 0, 'jamais rangée sans effacer: true');
  assert.equal(code.split('{ archived: true, faitLe: null, effacer: true }').length - 1, 2);
});

// ---------- TAC4, TAC5, TAC6 (spec § 4.4, § 4.10 ; G13, G27, G28) : « Un jour » ----------
// Fausse base en mémoire, guichet sans réseau, aucune vraie donnée.
const UJ = '2026-12-20';
async function mondeUnJour(jourVoulu = UJ) {
  const { brancherGuichet } = await import('../api/_coeur/guichet.js');
  brancherGuichet({ fiches: async () => [], journal: async () => [], filAvance: async () => null, noterJournal: async () => null, noterFiche: async () => null });
  const { coeur } = await import('../api/_coeur/index.js');
  const { baseMemoire } = await import('../api/_coeur/base.js');
  const base = baseMemoire();
  const horloge = { jour: jourVoulu };
  return { base, horloge, c: coeur({ base, aujourdhui: () => horloge.jour }) };
}
const sansCopie = async () => null;
const sansDossier = async () => [];

test('TAC4 : 5 cas (7e jour reste, 8e jour « Un jour », date limite reste, relance jamais, Annuler revient) → 5 bons, une ligne au journal', async () => {
  const { passerUnJour } = await import('../api/_coeur/unJour.js');
  const { annulerFaitSeul, faitsSeulsVue } = await import('../api/_coeur/faitSeul.js');
  const { ajouterJours } = await import('../api/_coeur/dates.js');
  const { base, c } = await mondeUnJour();
  const t7 = (await c.creerTache({ titre: 'Rappeler le menuisier', date: ajouterJours(UJ, -7), forcer: true })).tache;
  const t8 = (await c.creerTache({ titre: 'Trier les papiers du grenier', date: ajouterJours(UJ, -8), forcer: true })).tache;
  await c.creerRelance({ objet: 'Taxe foncière à payer', genre: 'echeance', prochaine: ajouterJours(UJ, 5), dossier_id: 'D-TAXE', forcer: true });
  const tLimite = (await c.creerTache({ titre: 'Préparer le paiement de la taxe', date: ajouterJours(UJ, -12), dossier_id: 'D-TAXE', forcer: true })).tache;
  const tEcheance = (await c.creerTache({ titre: 'Payer la cantine', date: ajouterJours(UJ, -15), source_id: 'echeance:inventee-1', forcer: true })).tache;
  const rel = (await c.creerRelance({ objet: 'Devis de la toiture', contact: 'Toitures Exemple', prochaine: ajouterJours(UJ, -20), forcer: true })).relance;
  const bilan = await passerUnJour(c, { aujourdhui: UJ, copier: sansCopie, dossiers: sansDossier });
  const t = (id) => base.tables.qg_taches.find((x) => x.id === id);
  let bons = 0;
  assert.equal(t(t7.id).date, ajouterJours(UJ, -7), '7e jour de retard : reste'); bons++;
  assert.equal(t(t8.id).date, null, '8e jour : « Un jour »'); assert.equal(t(t8.id).un_jour_depuis, UJ); bons++;
  assert.ok(t(tLimite.id).date && t(tEcheance.id).date, 'date limite (échéance du dossier, tâche née d’une échéance) : reste en retard'); bons++;
  const r = base.tables.qg_relances.find((x) => x.id === rel.id);
  assert.equal(r.statut, 'ouverte'); assert.equal(r.prochaine, ajouterJours(UJ, -20), 'une relance ne va jamais dans « Un jour »'); bons++;
  assert.deepEqual(bilan, { passees: 1, restantes: 0, titres: ['Trier les papiers du grenier'] });
  const lignes = base.tables.qg_historique.filter((h) => h.action === 'fait_seul' && h.table_nom === 'qg_taches');
  assert.equal(lignes.length, 1, 'une ligne « Fait seul » par tâche déplacée');
  assert.deepEqual(lignes[0].avant, { date: ajouterJours(UJ, -8), un_jour_depuis: null });
  const vue = await faitsSeulsVue(base, (await import('../api/_coeur/dates.js')).jourParis()); // la ligne est datée de l’instant réel
  assert.match(vue[0].titre, /^Mise dans « Un jour » : Trier les papiers du grenier/);
  // Annuler : la tâche revient à sa date ; le passage suivant ne la redéplace pas ; un 2e Annuler ne refait rien
  const a = await annulerFaitSeul(base, lignes[0].id);
  assert.equal(a.ok, true);
  assert.equal(t(t8.id).date, ajouterJours(UJ, -8), 'Annuler : revient comme avant'); bons++;
  assert.deepEqual((await passerUnJour(c, { aujourdhui: ajouterJours(UJ, 1), copier: sansCopie, dossiers: sansDossier })).titres, ['Rappeler le menuisier'], 'le lendemain : le menuisier atteint son 8e jour ; la tâche refusée par Annuler n’est plus déplacée seule à cette date');
  assert.equal((await annulerFaitSeul(base, lignes[0].id)).deja, true);
  assert.equal(base.tables.qg_historique.filter((h) => h.action === 'fait_seul_annule').length, 1, 'une ligne pour Annuler');
  assert.equal(base.tables.qg_taches.length, 4, 'rien supprimé (4 tâches créées, 4 gardées)');
  assert.equal(bons, 5);
});

test('TAC4 : tâche d’un robot ou d’une attente jamais déplacée ; changée entre-temps = laissée ; au plus 20 par passage', async () => {
  const { aPasserUnJour, lieeAEcheance, MAX_PAR_PASSAGE } = await import('../api/_coeur/unJour.js');
  const vieux = '2026-11-01';
  assert.equal(lieeAEcheance({ source_id: 'appel:rel-1:2026-11-01' }), true, 'tâche « Appeler X » née d’une attente');
  assert.equal(lieeAEcheance({ source: 'robot' }), true);
  assert.equal(lieeAEcheance({ source_id: 'mail:<abc@exemple.fr>' }), false, 'tâche venue d’un mail : déplaçable');
  const taches = Array.from({ length: 30 }, (_, i) => ({ id: 'T' + i, statut: 'ouverte', date: vieux, titre: 'Tâche ' + i }));
  assert.equal(aPasserUnJour(taches, [], UJ).length, 30);
  assert.equal(MAX_PAR_PASSAGE, 20, 'pas plus que les 20 lignes « Fait seul » visibles');
  assert.equal(aPasserUnJour([{ id: 'X', statut: 'faite', date: vieux }], [], UJ).length, 0, 'faite : jamais');
});

test('TAC5 : 0 tâche sans date dans la journée (création, dictée sans date, passage du 8e jour)', async () => {
  const { maJournee } = await import('../api/_coeur/regles.js');
  const { comprendre } = await import('../api/_coeur/oral.js');
  const { passerUnJour } = await import('../api/_coeur/unJour.js');
  const { base, c } = await mondeUnJour();
  await c.creerTache({ titre: 'Ranger la cave', date: null, forcer: true });
  const dite = await comprendre('il faudra que je change les ampoules du couloir', UJ, { ia: async () => [{ genre: 'tache', titre: 'Changer les ampoules du couloir' }] });
  assert.equal(dite.actions[0].date, null, 'dictée sans date : « Un jour » (avant : aujourd’hui)');
  const auj = await comprendre('aujourd’hui je dois appeler la crèche', UJ, { ia: async () => [{ genre: 'tache', titre: 'Appeler la crèche', date: 'aujourdhui' }] });
  assert.equal(auj.actions[0].date, UJ, '« aujourd’hui » dit : la journée');
  await c.creerTache({ titre: dite.actions[0].titre, date: dite.actions[0].date, forcer: true });
  await c.creerTache({ titre: 'Vieille tâche oubliée', date: '2026-12-01', forcer: true });
  await passerUnJour(c, { aujourdhui: UJ, copier: sansCopie, dossiers: sansDossier });
  const j = maJournee({ taches: base.tables.qg_taches }, UJ);
  const sansDate = new Set(base.tables.qg_taches.filter((t) => !t.date).map((t) => t.id));
  assert.equal(sansDate.size, 3);
  assert.equal(j.lignes.filter((l) => sansDate.has(l.id)).length, 0, '0 tâche sans date dans la journée');
});

test('TAC6 : question le 31e jour (pas le 30e), une seule fois ; Non = elle reste ; Oui = dans 7 jours ; rien jeté', async () => {
  const { poserUnJour } = await import('../api/_coeur/unJour.js');
  const { rangFile } = await import('../api/_coeur/questionsFile.js');
  const { ouiNon } = await import('../api/_coeur/guichet.js');
  const { ajouterJours } = await import('../api/_coeur/dates.js');
  const { base, c, horloge } = await mondeUnJour();
  const a = (await c.creerTache({ titre: 'Réparer le portillon', date: null, un_jour_depuis: ajouterJours(UJ, -30), forcer: true })).tache;
  const b = (await c.creerTache({ titre: 'Trier les photos', date: null, un_jour_depuis: ajouterJours(UJ, -31), forcer: true })).tache;
  assert.equal(await poserUnJour(c, UJ), 1, 'seule la tâche du 31e jour');
  const q = base.tables.qg_questions.find((x) => x.action.tache === b.id);
  assert.ok(q && !base.tables.qg_questions.some((x) => x.action.tache === a.id), 'pas le 30e jour');
  assert.equal(rangFile(q, UJ), 7, 'rang 7 de la file (§ 4.5)');
  assert.match(ouiNon(q).question, /^Je remets « Trier les photos » dans ta liste dans une semaine \?$/);
  assert.equal(await poserUnJour(c, UJ), 0, 'jamais deux fois');
  await c.repondre(q.id, 'Non');
  const tb = () => base.tables.qg_taches.find((x) => x.id === b.id);
  assert.equal(tb().statut, 'ouverte'); assert.equal(tb().date, null, 'Non : elle reste dans « Un jour »');
  horloge.jour = ajouterJours(UJ, 40);
  assert.equal(await poserUnJour(c, horloge.jour), 1, '40 jours plus tard : seule l’autre tâche (enfin au-delà de 30 jours) ; « Trier les photos » jamais redemandée');
  const q2 = base.tables.qg_questions.find((x) => x.action.tache === a.id);
  await c.repondre(q2.id, 'Oui');
  assert.equal(base.tables.qg_taches.find((x) => x.id === a.id).date, ajouterJours(horloge.jour, 7), 'Oui : date = aujourd’hui + 7 jours');
  assert.equal(base.tables.qg_taches.filter((x) => x.statut !== 'ouverte').length, 0, 'rien jeté');
});

// Relecture du 08/12 (G1) : tâches nées d'un mail à date limite et tâches de dossier à date butoir, sur le vrai schéma
// (source_id « outlook:<id> » et « echeance:outlook:<id> » écrits par _mailtache.js › tacheDuMail ; champ echeance de versDossier).
test('TAC4 (G1) : mail à date limite (> 7 j : échéance ; ≤ 7 j : « date limite » dans le détail), dossier à date butoir (passée ou future), doute → jamais déplacées', async () => {
  const { passerUnJour } = await import('../api/_coeur/unJour.js');
  const { ajouterJours } = await import('../api/_coeur/dates.js');
  const { base, c } = await mondeUnJour();
  const vieux = ajouterJours(UJ, -10);
  const loin = (await c.creerTache({ titre: 'Répondre à l’assurance', date: vieux, source_id: 'outlook:AAMkLOIN', detail: 'Mail de Assurance Exemple <contact@exemple.fr> : attestation', forcer: true })).tache;
  await c.creerRelance({ genre: 'echeance', objet: 'Répondre à l’assurance', prochaine: ajouterJours(UJ, 3), source_id: 'echeance:outlook:AAMkLOIN', forcer: true });
  const pres = (await c.creerTache({ titre: 'Envoyer le relevé', date: vieux, source_id: 'outlook:AAMkPRES', detail: 'Mail de Banque Exemple <info@exemple.fr> : relevé · date limite le 15/12', forcer: true })).tache;
  const dossierButoir = (await c.creerTache({ titre: 'Choisir le carrelage', date: vieux, dossier_id: 'aaaa-bbbb', forcer: true })).tache;
  const dossierPasse = (await c.creerTache({ titre: 'Ranger le garage', date: vieux, dossier_id: 'cccc-dddd', forcer: true })).tache;
  const ordinaire = (await c.creerTache({ titre: 'Lire le mail du club', date: vieux, source_id: 'outlook:AAMkSIMPLE', detail: 'Mail du club : programme', forcer: true })).tache;
  const dossiers = async () => [{ id: 'aaaabbbb', echeance: ajouterJours(UJ, 20) }, { id: 'ccccdddd', echeance: ajouterJours(UJ, -2) }];
  const b = await passerUnJour(c, { aujourdhui: UJ, copier: sansCopie, dossiers });
  const t = (x) => base.tables.qg_taches.find((y) => y.id === x.id);
  assert.equal(t(loin).date, vieux, 'mail à date limite lointaine : son échéance est ouverte, la tâche reste');
  assert.equal(t(pres).date, vieux, 'mail à date limite proche : « date limite » dans le détail, la tâche reste');
  assert.equal(t(dossierButoir).date, vieux, 'dossier dont la date butoir n’est pas passée : reste');
  assert.equal(t(dossierPasse).date, vieux, 'date butoir passée : reste aussi (un dossier en retard est urgent)');
  assert.equal(t(ordinaire).date, null, 'mail sans date limite : déplaçable');
  assert.deepEqual(b.titres, ['Lire le mail du club']);
  // fiches des dossiers illisibles : dans le doute, aucune tâche de dossier n'est déplacée
  const autre = await mondeUnJour();
  const td = (await autre.c.creerTache({ titre: 'Appeler le notaire', date: vieux, dossier_id: 'eeee', forcer: true })).tache;
  await passerUnJour(autre.c, { aujourdhui: UJ, copier: sansCopie, dossiers: async () => null });
  assert.equal(autre.base.tables.qg_taches.find((y) => y.id === td.id).date, vieux, 'doute : pas déplacée');
});

test('TAC4 (relecture) : la ligne « Fait seul » est écrite avant le déplacement ; tâche changée entre-temps = laissée, ligne retirée de l’accueil', async () => {
  const { passerUnJour } = await import('../api/_coeur/unJour.js');
  const { faitsSeuls } = await import('../api/_coeur/faitSeul.js');
  const { ajouterJours } = await import('../api/_coeur/dates.js');
  const { base, c } = await mondeUnJour();
  const tc = (await c.creerTache({ titre: 'Tâche changée pendant le passage', date: ajouterJours(UJ, -9), forcer: true })).tache;
  const ordre = [];
  const inserer = base.inserer.bind(base), modifier = base.modifier.bind(base);
  base.inserer = async (tb, l) => { if (tb === 'qg_historique') ordre.push(l.action); return inserer(tb, l); };
  base.modifier = async (tb, id, p, v) => { if (tb === 'qg_taches') { ordre.push('deplace'); throw Object.assign(new Error('modifié entre-temps'), { concurrence: true }); } return modifier(tb, id, p, v); };
  const b = await passerUnJour(c, { aujourdhui: UJ, copier: sansCopie, dossiers: sansDossier });
  assert.deepEqual(ordre, ['fait_seul', 'deplace', 'fait_seul_annule'], 'ligne d’abord ; échec = ligne « annulé »');
  assert.equal(b.passees, 0);
  assert.equal(base.tables.qg_taches.find((x) => x.id === tc.id).date, ajouterJours(UJ, -9));
  assert.equal((await faitsSeuls(base)).length, 0, 'rien à « Annuler » sur l’accueil');
});

// ---------- GAR2 (PO5) : une tâche due ou en retard reste en tête de la journée, « en retard (n j) » ----------
test('GAR2 : la tâche en retard reste en tête (calcul, écran, Claude) et dit son retard en jours ; la date limite du jour suit', async () => {
  const { coeur } = await import('../api/_coeur/index.js');
  const { baseMemoire } = await import('../api/_coeur/base.js');
  const { maJournee, codeOrdre } = await import('../api/_coeur/regles.js');
  const { accueil, sousLigne } = await import('../public/accueil.js');
  const QG = await import('../api/_coeur/claude.js');
  const JOUR = '2026-12-08';
  const base = baseMemoire();
  const c = coeur({ base, aujourdhui: () => JOUR });
  // créées dans cet ordre : la tâche en retard est la plus récente, elle passe quand même devant
  await c.creerTache({ titre: 'Tâche du jour inventée', date: JOUR, forcer: true });
  await c.creerTache({ titre: 'Autre tâche du jour inventée', date: JOUR, forcer: true });
  await c.creerTache({ titre: 'Tâche inventée en retard', date: '2026-12-05', forcer: true });
  await c.creerRelance({ objet: 'Échéance inventée', genre: 'echeance', prochaine: JOUR, forcer: true });
  const lignes = maJournee({ taches: base.tables.qg_taches, relances: base.tables.qg_relances }, JOUR).lignes;
  assert.deepEqual(lignes.slice(0, 2).map((l) => [l.titre, l.retard]), [['Tâche inventée en retard', 3], ['Échéance inventée', 0]]);
  assert.deepEqual(lignes.slice(2).map((l) => [l.titre, l.retard]).sort(), [['Autre tâche du jour inventée', 0], ['Tâche du jour inventée', 0]], 'les tâches du jour suivent');
  assert.match(sousLigne(lignes[0]), /En retard de 3 jours/, '« en retard (n j) » sur la ligne');
  assert.equal(sousLigne(lignes[2]), '', 'rien sur une tâche à l’heure');
  // écran : la tâche en retard est la première de la liste, avec ses 3 jours
  const html = accueil({ aujourdhui: JOUR, lignes, fait: 0, en_retard: 1, attends: 0 }, { maintenant: new Date('2026-12-08T13:00:00Z') }).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const pos = (t) => html.indexOf(t);
  assert.ok(pos('Tâche inventée en retard') > -1 && pos('Tâche inventée en retard') < pos('Échéance inventée') && pos('Échéance inventée') < pos('Tâche du jour inventée') && pos('Échéance inventée') < pos('Autre tâche du jour inventée'), html);
  assert.match(html, /En retard 1 .*Tâche inventée en retard Depuis 3 jours/);
  // Claude lit la même liste, dans le même ordre, avec le retard en jours
  QG.brancherBase(base);
  try {
    const j = await QG.journee(JOUR);
    assert.deepEqual(j.liste.slice(0, 2).map((l) => [l.titre, l.retard_jours]), [['Tâche inventée en retard', 3], ['Échéance inventée', undefined]]);
  } finally { QG.brancherBase(null); }
  // le lendemain, toujours en tête avec un jour de plus ; une échéance du jour en tête n'en sort pas par un ordre à la main (C35)
  const demain = maJournee({ taches: base.tables.qg_taches, relances: base.tables.qg_relances }, '2026-12-09').lignes;
  assert.deepEqual([demain[0].titre, demain[0].retard], ['Tâche inventée en retard', 4]);
  const autre = base.tables.qg_taches.find((t) => t.titre === 'Autre tâche du jour inventée');
  const main = maJournee({ taches: base.tables.qg_taches.map((t) => (t === autre ? { ...t, ordre: codeOrdre(JOUR, 0) } : t)), relances: base.tables.qg_relances }, JOUR).lignes;
  assert.equal(main.findIndex((l) => l.titre === 'Échéance inventée'), 1, 'l’échéance du jour garde sa place');
});
