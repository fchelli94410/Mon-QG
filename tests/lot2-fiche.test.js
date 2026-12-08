// Lot 2 de la refonte (TESTS-LOT2.md § B) : vue « fiche » (api/_coeur/ficheVue.js) et actions de la fiche (api/_coeur/api.js).
// Base en mémoire, faux Notion (lecteurs.projets), faux _cascade (lecteurs.cascade), espion sur fetch ; aucune vraie donnée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { jourParis, ajouterJours } from '../api/_coeur/dates.js';
import { codeOrdre } from '../api/_coeur/regles.js';
import { vueFiche, heureDe, idsRangeables, changerDossier } from '../api/_coeur/ficheVue.js';

const AUJ = jourParis();
const DOSSIER = '0123456789abcdef0123456789abcdef';
const DOSSIER_T = '01234567-89ab-cdef-0123-456789abcdef';
const t = (id, titre, date, plus = {}) => ({ id, titre, date, statut: 'ouverte', version: 1, cree_le: `${AUJ}T08:00:0${id.length}Z`, ...plus });
const neuf = (tables) => coeur({ base: baseMemoire(tables), qui: 'ecran' });
const ouvertes = async (c) => ({ taches: await c.base.lire('qg_taches', { statut: 'ouverte' }), relances: await c.base.lire('qg_relances', { statut: 'ouverte' }) });
const fiche = async (c, id, o = {}) => vueFiche(c, await ouvertes(c), id, AUJ, { projets: async () => [{ id: DOSSIER_T, titre: 'Dossier A' }], ...o });

test('F-U1 : tâche en retard avec détail et dossier lisible', async () => {
  const c = neuf({ qg_taches: [t('a', 'Tâche A', ajouterJours(AUJ, -1), { detail: 'Une note', dossier_id: DOSSIER_T, source: 'notion' })] });
  const f = await fiche(c, 'a');
  assert.equal(f.genre, 'tache');
  assert.equal(f.titre, 'Tâche A');
  assert.equal(f.detail, 'Une note');
  assert.equal(f.en_retard, true);
  assert.equal(f.retard, 1);
  assert.deepEqual(f.dossier, { id: DOSSIER_T, nom: 'Dossier A' });
  assert.equal(f.demain, ajouterJours(AUJ, 1));
  assert.equal(f.dans_une_semaine, ajouterJours(AUJ, 7));
});

test('F-U2 DON1 : nom du dossier illisible → {id, nom:null} + manque, jamais dossier null', async () => {
  const c = neuf({ qg_taches: [t('a', 'Tâche A', AUJ, { dossier_id: DOSSIER_T })] });
  const f = await fiche(c, 'a', { projets: async () => { throw new Error('Notion en panne'); } });
  assert.deepEqual(f.dossier, { id: DOSSIER_T, nom: null });
  assert.ok(f.manque.length >= 1);
});

test('F-U3 P13 : id du dossier sans tirets, fiche avec tirets → nom trouvé', async () => {
  const c = neuf({ qg_taches: [t('a', 'Tâche A', AUJ, { dossier_id: DOSSIER })] });
  assert.equal((await fiche(c, 'a')).dossier.nom, 'Dossier A');
});

test('F-U4 : id inconnu → « Cette tâche n’existe plus » (aussi par lireVue) ; tâche effacée aussi', async () => {
  const c = neuf({ qg_taches: [t('a', 'Tâche A', AUJ, { statut: 'supprimee' })] });
  assert.equal((await fiche(c, 'zz')).message, 'Cette tâche n’existe plus');
  assert.equal((await fiche(c, 'a')).introuvable, true);
  const { lireVue, lecteurs } = await import('../api/_coeur/api.js');
  const avant = lecteurs.projets; lecteurs.projets = async () => [];
  try { assert.equal((await lireVue('fiche', { id: 'zz' }, c)).introuvable, true); } finally { lecteurs.projets = avant; }
});

test('F-U5 : relance / échéance → renvoi (lot 3)', async () => {
  const c = neuf({ qg_relances: [{ id: 'r', statut: 'ouverte', genre: 'attente', objet: 'Objet', prochaine: AUJ, version: 1 }, { id: 'e', statut: 'ouverte', genre: 'echeance', objet: 'Objet E', prochaine: AUJ, version: 1 }] });
  assert.deepEqual(await fiche(c, 'r'), { id: 'r', genre: 'relance', renvoi: true });
  assert.deepEqual(await fiche(c, 'e'), { id: 'e', genre: 'echeance', renvoi: true });
});

test('F-U6 ECR7 : « N’oublie pas » présent si le réglage est allumé, absent sinon', async () => {
  const c = neuf({ qg_taches: [t('a', 'Tâche A', AUJ)] });
  const { noterNoublie } = await import('../api/_coeur/noublie.js');
  await noterNoublie(c.base, 'a', 'Le dossier rouge');
  assert.equal((await fiche(c, 'a', { nOubliePas: true })).n_oublie_pas, 'Le dossier rouge');
  assert.equal((await fiche(c, 'a', { nOubliePas: false })).n_oublie_pas, null);
});

test('F-U7 AGE1 : « Rendez-vous prévu à 15 h 00 (…) » → heure 15:00 ; sans heure → null', async () => {
  assert.equal(heureDe('Note · Rendez-vous prévu à 15 h 00 (pas encore dans l’agenda Outlook : Outlook ne répond pas)'), '15:00');
  assert.equal(heureDe('Rendez-vous prévu à 9 h 30'), '09:30');
  assert.equal(heureDe('rien'), null);
  const c = neuf({ qg_taches: [t('a', 'Tâche A', AUJ, { detail: 'Rendez-vous prévu à 15 h 00 (pas encore dans l’agenda Outlook : x)' })] });
  assert.equal((await fiche(c, 'a')).heure, '15:00');
});

test('F-U8 TAC8/P8 : sous une échéance due en tête, pas de Monter ; la dernière ne descend pas', async () => {
  const c = neuf({
    qg_taches: [t('a', 'Tâche A', AUJ), t('bb', 'Tâche B', AUJ), t('ccc', 'Tâche C', AUJ)],
    qg_relances: [{ id: 'e', statut: 'ouverte', genre: 'echeance', objet: 'Échéance', prochaine: AUJ, version: 1 }]
  });
  const fa = await fiche(c, 'a');
  assert.equal(fa.peut_monter, false);
  assert.match(fa.raison_monter, /échéance/);
  assert.ok(!fa.ids_jour.includes('e'), 'l’échéance due n’est pas dans la liste renvoyée');
  const fc = await fiche(c, 'ccc');
  assert.equal(fc.peut_descendre, false);
  assert.equal(fc.peut_monter, true);
  assert.deepEqual(idsRangeables([{ id: 'e', genre: 'echeance', echeance_le: AUJ }, { id: 'x', genre: 'tache' }], AUJ), ['x']);
});

test('F-U9 TAC8 : tâche de demain → ni Monter ni Descendre', async () => {
  const c = neuf({ qg_taches: [t('a', 'Tâche A', ajouterJours(AUJ, 1)), t('bb', 'Tâche B', AUJ)] });
  const f = await fiche(c, 'a');
  assert.equal(f.peut_monter, false);
  assert.equal(f.peut_descendre, false);
  assert.equal(f.ids_jour, null);
});

test('F-U10 TAC8 : ordonner_liste {id:B, ids:[B,A,C]} → seule B reçoit codeOrdre(auj,0)', async () => {
  const { agir } = await import('../api/_coeur/api.js');
  const c = neuf({ qg_taches: [t('a', 'Tâche A', AUJ), t('bb', 'Tâche B', AUJ), t('ccc', 'Tâche C', AUJ)] });
  await agir({ action: 'ordonner_liste', id: 'bb', ids: ['bb', 'a', 'ccc'] }, c);
  const lire = async (id) => (await c.base.un('qg_taches', 'id', id)).ordre ?? null;
  assert.equal(await lire('bb'), codeOrdre(AUJ, 0));
  assert.equal(await lire('a'), null);
  assert.equal(await lire('ccc'), null);
});

test('F-U11 Q9 : deplacer demain / +7 jours / Un jour', async () => {
  const { agir } = await import('../api/_coeur/api.js');
  const c = neuf({ qg_taches: [t('a', 'Tâche A', AUJ)] });
  const d1 = await agir({ action: 'deplacer', id: 'a', date: 'demain' }, c);
  assert.equal((await c.base.un('qg_taches', 'id', 'a')).date, ajouterJours(AUJ, 1));
  assert.match(d1.message, /^Déplacé au /);
  await agir({ action: 'deplacer', id: 'a', date: ajouterJours(AUJ, 7) }, c);
  assert.equal((await c.base.un('qg_taches', 'id', 'a')).date, ajouterJours(AUJ, 7));
  const d3 = await agir({ action: 'deplacer', id: 'a', date: null }, c);
  const x = await c.base.un('qg_taches', 'id', 'a');
  assert.equal(x.date, null);
  assert.ok(x.un_jour_depuis);
  assert.equal(d3.message, 'Rangé dans « Un jour »');
});

test('F-U12 MES1 : Effacer propose toujours la raison (cahier : le filtre « créé par Mon QG » ne vaut que pour Fait)', async () => {
  const { agir } = await import('../api/_coeur/api.js');
  const c = neuf({ qg_taches: [t('a', 'Tâche A', AUJ, { source: 'oral' }), t('bb', 'Tâche B', AUJ, { source: 'transfert-notion' }), t('ccc', 'Tâche C', AUJ, { source: 'tri' })] });
  assert.ok((await agir({ action: 'effacer', id: 'a' }, c)).raisons, 'effacer : raisons (MES1 « quand l’utilisateur efface »)');
  assert.ok((await agir({ action: 'effacer', id: 'bb' }, c)).raisons);
  // après Fait : seulement pour un élément créé par Mon QG (C52)
  assert.equal((await agir({ action: 'faite', id: 'ccc' }, c)).raisons.length > 0, true);
  const c2 = neuf({ qg_taches: [t('a', 'Tâche A', AUJ, { source: 'oral' })] });
  assert.equal((await agir({ action: 'faite', id: 'a' }, c2)).raisons, undefined);
  // la fiche dit si la tâche est créée par Mon QG
  const c3 = neuf({ qg_taches: [t('a', 'Tâche A', AUJ, { source: 'oral' }), t('bb', 'Tâche B', AUJ, { source: 'tri' })] });
  assert.equal((await fiche(c3, 'a')).cree_par_monqg, false);
  assert.equal((await fiche(c3, 'bb')).cree_par_monqg, true);
});

test('F-U13 Q6/P10 : dossier_tache → cœur + _cascade.modifierItem une fois, aucun PATCH direct vers Notion', async () => {
  const { agir, lecteurs } = await import('../api/_coeur/api.js');
  const appels = [], fetchs = [];
  const avantC = lecteurs.cascade, avantF = globalThis.fetch;
  lecteurs.cascade = async (id, body) => { appels.push([id, body]); return {}; };
  globalThis.fetch = async (url, o) => { fetchs.push([String(url), o && o.method]); throw new Error('réseau interdit'); };
  try {
    const c = neuf({ qg_taches: [t('a', 'Tâche A', AUJ, { notion_id: 'page-a' })] });
    const r = await agir({ action: 'dossier_tache', id: 'a', dossier_id: DOSSIER_T, nom: 'Dossier A' }, c);
    assert.equal(r.ok, true);
    assert.equal((await c.base.un('qg_taches', 'id', 'a')).dossier_id, DOSSIER_T);
    assert.deepEqual(appels, [['page-a', { parent: DOSSIER_T }]]);
    assert.equal(fetchs.filter(([u, m]) => /api\.notion\.com/.test(u) && m === 'PATCH').length, 0);
    assert.ok((await c.base.lire('qg_historique', { element_id: 'a' })).some((h) => h.action === 'dossier'));
  } finally { lecteurs.cascade = avantC; globalThis.fetch = avantF; }
});

test('F-U14 Q6 : dossier_id null → dossier retiré, modifierItem avec parent null', async () => {
  const appels = [];
  const c = neuf({ qg_taches: [t('a', 'Tâche A', AUJ, { notion_id: 'page-a', dossier_id: DOSSIER_T })] });
  const r = await changerDossier(c, 'a', null, { modifier: async (id, body) => { appels.push([id, body]); } });
  assert.equal(r.message, 'Retirée de son dossier');
  assert.equal((await c.base.un('qg_taches', 'id', 'a')).dossier_id, null);
  assert.deepEqual(appels, [['page-a', { parent: null }]]);
  // sans copie Notion : rien d'envoyé, le cœur suffit
  const c2 = neuf({ qg_taches: [t('a', 'Tâche A', AUJ)] });
  await changerDossier(c2, 'a', DOSSIER, { modifier: async () => { throw new Error('ne doit pas être appelé'); } });
  assert.equal((await c2.base.un('qg_taches', 'id', 'a')).dossier_id, DOSSIER);
});
