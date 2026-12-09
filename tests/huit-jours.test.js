// DC09 — Résumé et 8 jours de l'ordinateur (cahier § 7 : ECR21 à ECR27, ECR35, ECR38 à ECR40, TAC11 à TAC14 ; C97).
// Données inventées (base en mémoire), aucun réseau, aucune vraie donnée.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import * as api from '../api/_coeur/api.js';
import { colonnes, nombres, NB_JOURS } from '../api/_coeur/huitJours.js';
import { estimerRegle, avecRangs } from '../api/_coeur/estimations.js';
import { ordreListe } from '../api/_coeur/regles.js';
import { jourParis, ajouterJours } from '../api/_coeur/dates.js';
import { planche, resume, carte, surOrdinateur, menu } from '../public/huit.js';
import { pageFiche8 } from '../public/huit-fiche.js';

const AUJ = jourParis();
const J = (n) => ajouterJours(AUJ, n);
function monde() {
  const base = baseMemoire({
    qg_taches: [
      { id: 't-retard', statut: 'ouverte', titre: 'Payer la facture inventée', date: J(-1), cree_le: '2026-12-01T00:00:00Z' },
      { id: 't-auj', statut: 'ouverte', titre: 'Relire le devis inventé', date: AUJ, cree_le: '2026-12-02T00:00:00Z' },
      { id: 't-faite', statut: 'faite', titre: 'Sortir les poubelles', date: AUJ, fait_le: new Date().toISOString() },
      { id: 't-j3', statut: 'ouverte', titre: 'Acheter le dessert', date: J(3) },
      { id: 't-j9', statut: 'ouverte', titre: 'Hors des 8 jours', date: J(9) },
      { id: 't-archivee', statut: 'supprimee', titre: 'Archivée', date: AUJ }
    ],
    qg_relances: [
      { id: 'r-1', statut: 'ouverte', genre: 'attente', objet: 'devis', contact: 'Société Exemple', prochaine: J(1), envoye_le: J(-9) },
      { id: 'e-due', statut: 'ouverte', genre: 'echeance', objet: 'Constat inventé', prochaine: J(-1) }
    ],
    qg_historique: []
  });
  return { base, c: coeur({ base, qui: 'test' }) };
}
async function vue(c, nom, params = {}) {
  const avant = { ...api.lecteurs };
  api.lecteurs.projets = async () => []; api.lecteurs.idees = async () => []; api.lecteurs.documents = async () => [];
  try { return await api.lireVue(nom, params, c); } finally { Object.assign(api.lecteurs, avant); }
}

test('ECR22 : 8 colonnes de J à J+7 ; aujourd’hui = la liste de ma_journee (retard et échéance due compris) ; rien hors des 8 jours', async () => {
  const { c } = monde();
  const v = await vue(c, 'huit');
  assert.equal(v.jours.length, NB_JOURS);
  assert.deepEqual(v.jours.map((j) => j.date), [0, 1, 2, 3, 4, 5, 6, 7].map(J));
  const ids0 = v.jours[0].cartes.map((x) => x.id);
  for (const id of ['t-retard', 'e-due', 't-auj', 't-faite']) assert.ok(ids0.includes(id), id);
  assert.ok(v.jours[1].cartes.some((x) => x.id === 'r-1'));
  assert.ok(v.jours[3].cartes.some((x) => x.id === 't-j3'));
  assert.ok(!v.jours.some((j) => j.cartes.some((x) => x.id === 't-j9' || x.id === 't-archivee')));
});

test('ECR24 : une carte cochée reste dans sa colonne, marquée faite ; ECR37 : une échéance due ne se glisse pas', async () => {
  const { c } = monde();
  const v = await vue(c, 'huit');
  const f = v.jours[0].cartes.find((x) => x.id === 't-faite');
  assert.equal(f.faite, true);
  assert.equal(v.jours[0].cartes.find((x) => x.id === 'e-due').glissable, false);
  assert.equal(v.jours[0].faites, 1);
});

test('ECR21 : Résumé par genre et période ; archivées jamais comptées ; source illisible = « ? » (null), jamais 0', () => {
  const g = nombres({ taches: [{ id: 'a', statut: 'ouverte', date: AUJ }, { id: 'b', statut: 'supprimee', date: AUJ }, { id: 'c', statut: 'faite', date: J(2) }], relances: [], evenements: null, liens: {} }, AUJ);
  const t = g.find((x) => x.cle === 'tache');
  assert.equal(t.valeurs[0], 1); assert.equal(t.valeurs[1], 2);
  assert.deepEqual(g.find((x) => x.cle === 'rdv').valeurs, [null, null, null, null]);
  const html = resume({ date: AUJ, resume: { genres: g }, tuiles: {} });
  assert.match(html, /Aujourd’hui/); assert.match(html, /\?/); assert.match(html, /Voir les 8 jours/);
});

test('TAC11 : glisser vers un autre jour change la date par le cœur (miroir, _cascade), jamais un PATCH Notion direct', async () => {
  const { c, base } = monde();
  const r = await api.agir({ action: 'glisser', id: 't-j3', jour: J(2), ids: ['t-j3'] }, c);
  assert.equal(r.ok, true);
  assert.equal(base.tables.qg_taches.find((t) => t.id === 't-j3').date, J(2));
  const src = fs.readFileSync(new URL('../api/_coeur/huitJours.js', import.meta.url), 'utf8');
  assert.ok(!/api\.notion\.com|fetch\(/.test(src), 'aucune écriture Notion directe');
  assert.match(src, /copierTache|copierRelance/);
  const refus = await api.agir({ action: 'glisser', id: 'e-due', jour: J(2) }, c);
  assert.equal(refus.ok, false, 'GAR2 : échéance due fixe');
});

test('TAC12, TAC14 : une place à la main dans le jour est gardée ; relance rangée à la main aussi', async () => {
  const { c, base } = monde();
  await api.agir({ action: 'glisser', id: 't-auj', jour: AUJ, ids: ['t-auj', 't-retard'] }, c);
  assert.ok(base.tables.qg_taches.find((t) => t.id === 't-auj').ordre != null);
  await api.agir({ action: 'glisser', id: 'r-1', jour: J(1), ids: ['r-1'] }, c);
  const d = await avecRangs(base, { relances: [{ id: 'r-1' }] });
  assert.ok(d.relances[0].ordre != null);
});

test('ECR25 : archiver ne supprime rien et se défait', async () => {
  const { c, base } = monde();
  await api.agir({ action: 'archiver', id: 't-auj' }, c);
  assert.equal(base.tables.qg_taches.find((t) => t.id === 't-auj').statut, 'supprimee');
  await api.agir({ action: 'desarchiver', id: 't-auj' }, c);
  assert.equal(base.tables.qg_taches.find((t) => t.id === 't-auj').statut, 'ouverte');
  await api.agir({ action: 'archiver', id: 'r-1' }, c);
  assert.notEqual(base.tables.qg_relances.find((r) => r.id === 'r-1').statut, 'ouverte');
  await api.agir({ action: 'desarchiver', id: 'r-1' }, c);
  assert.equal(base.tables.qg_relances.find((r) => r.id === 'r-1').statut, 'ouverte');
});

test('TAC13 : priorité et durée estimées (règle de secours) ; ordre par défaut : priorité haute avant normale, plus courte d’abord', () => {
  assert.equal(estimerRegle('Payer l’amende').priorite, 'haute');
  assert.equal(estimerRegle('Appeler le plombier').duree_min, 10);
  const a = { id: 'a', titre: 'A', priorite: 'normale', duree_min: 30 }, b = { id: 'b', titre: 'B', priorite: 'haute', duree_min: 60 }, c = { id: 'c', titre: 'C', priorite: 'normale', duree_min: 5 };
  assert.deepEqual([a, b, c].sort((x, y) => ordreListe(x, y, AUJ)).map((x) => x.id), ['b', 'c', 'a']);
});

test('ECR26 : « + Ajouter une carte » sans date dite prend le jour de la colonne', async () => {
  const { c, base } = monde();
  const avant = api.lecteurs.ia; api.lecteurs.ia = async () => null;
  try { await api.agir({ action: 'ajouter', texte: 'Arroser les plantes inventées', jour: J(4) }, c); } finally { api.lecteurs.ia = avant; }
  const t = base.tables.qg_taches.find((x) => /Arroser/i.test(x.titre));
  assert.ok(t, 'tâche créée'); assert.equal(t.date, J(4));
});

test('ECR27, ECR38, ECR39, ECR40 : fiche remplie par Claude, sources consultables sous « Sources », aucune rubrique vide, mot gardé tel quel', async () => {
  const { c } = monde();
  await api.agir({ action: 'mot', id: 'r-1', texte: '  Mon mot  tel quel ' }, c);
  const f = await vue(c, 'fiche8', { id: 'r-1' });
  assert.ok(f.rubriques.length >= 3);
  assert.ok(f.rubriques.every((r) => r.texte && r.source));
  assert.equal(f.mot.texte, '  Mon mot  tel quel ');
  const html = pageFiche8(f);
  assert.match(html, /<summary>Sources<\/summary>/);
  assert.doesNotMatch(html, /Source :/, 'C97 : plus de ligne « Source » sous chaque rubrique');
  assert.match(html, /Déplacer à…/, 'ECR35 : Déplacer à… dans la fiche');
  assert.doesNotMatch(html, /À demain/, 'C97 : plus de « À demain »');
});

test('É9 : la version 8 jours seulement sur un ordinateur d’au moins 1 000 px ; écran : cartes à rond, Ajouter une carte, bande Archiver', async () => {
  assert.equal(surOrdinateur('bureau', 1269), true);
  assert.equal(surOrdinateur('iphone', 1300), false);
  assert.equal(surOrdinateur('bureau', 900), false);
  const { c } = monde();
  const v = await vue(c, 'huit');
  const html = planche(v);
  assert.equal((html.match(/class="h8-col/g) || []).length, 8);
  assert.match(html, /\+ Ajouter une carte/);
  assert.match(html, /h8-archive/);
  assert.match(carte({ id: 'x', genre: 'tache', titre: 'T', faite: true, glissable: true }), /aria-pressed="true"/);
  assert.match(menu(v, 'huit'), /Résumé/);
});

test('ECR23, ECR28, ECR29, ECR30, ECR31, ECR32, ECR34, ECR36, ECR41, ECR42, TAC15, TAC16 : gestes et aspect de la version ordinateur (lus dans le code de l’écran)', () => {
  const lire = (f) => fs.readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
  const g = lire('huit-glisser.js'), css = lire('huit.css'), h = lire('huit.js'), fi = lire('huit-fiche.js');
  assert.match(g, /SEUIL = 6, APPUI = 450/, 'ECR23, ECR28 : souris après 6 px, doigt après 450 ms, comme la maquette');
  assert.match(g, /rotate\(2\.5deg\)/, 'ECR28 : fantôme penché');
  assert.match(css, /--h8-creme: #F6F5F1/, 'ECR29 : couleurs douces de la maquette');
  assert.doesNotMatch(css, /#000\b|#000000/, 'ECR29 : jamais de noir');
  assert.match(h, /data-aller="\$\{v\}"/, 'ECR30 : accès aux onglets sous les nombres');
  assert.match(css, /\.h8-cartes \{[^}]*overflow-y: auto/, 'ECR31 : les cartes défilent dans la colonne, tête et pied fixes');
  assert.match(css, /\.h8-planche \{[^}]*overflow-x: auto[^}]*scroll-snap-type/, 'ECR32 : passer d’un jour à l’autre');
  assert.match(h, /dataset\.genre === 'rdv'[^\n]*location\.href/, 'ECR34 : un rendez-vous s’ouvre dans Outlook, une tâche ouvre sa fiche');
  assert.match(h, /action: 'glisser'/, 'ECR36 : glisser ne fait que déplacer (date ou place), rien d’autre');
  assert.match(fi, /Dossier|data-rub/, 'ECR41 : le dossier est nommé dans la fiche');
  assert.match(css, /\.h8-f-boutons \{[^}]*position: sticky/, 'ECR42 : le bouton principal reste visible');
  const rg = fs.readFileSync(new URL('../api/_coeur/regles.js', import.meta.url), 'utf8');
  assert.match(rg, /protegee/, 'TAC15 : échéance due jamais sortie des 3 premières');
  assert.equal((rg.match(/export function trierListe/g) || []).length, 1, 'TAC16 : une seule règle de tri, Programme et Mois compris');
});

test('Relecture DC09 (GRAVE 1, E3) : une échéance de demain, affichée aujourd’hui, posée aujourd’hui ou demain ne change jamais de date', async () => {
  const { c, base } = monde();
  base.tables.qg_relances.push({ id: 'e-demain', statut: 'ouverte', genre: 'echeance', objet: 'Butoir inventé', prochaine: J(1) });
  await api.agir({ action: 'glisser', id: 'e-demain', jour: AUJ, ids: ['e-demain', 't-auj'] }, c);
  assert.equal(base.tables.qg_relances.find((r) => r.id === 'e-demain').prochaine, J(1), 'réordonnée dans « aujourd’hui » : date limite inchangée');
  await api.agir({ action: 'glisser', id: 'e-demain', jour: J(1), ids: ['e-demain'] }, c);
  assert.equal(base.tables.qg_relances.find((r) => r.id === 'e-demain').prochaine, J(1), 'posée sur demain : rien');
  const t = await api.agir({ action: 'glisser', id: 't-retard', jour: AUJ, ids: ['t-retard'] }, c);
  assert.equal(base.tables.qg_taches.find((x) => x.id === 't-retard').date, J(-1), 'tâche en retard réordonnée aujourd’hui : sa date ne bouge pas');
  assert.equal(t.message, '');
});

test('Relecture DC09 (2, 4, 11) : une carte faite ne se glisse ni ne s’archive ; une échéance due ne s’archive pas', async () => {
  const { c } = monde();
  assert.equal((await api.agir({ action: 'glisser', id: 't-faite', jour: J(2) }, c)).ok, false);
  assert.equal((await api.agir({ action: 'archiver', id: 't-faite' }, c)).ok, false);
  assert.equal((await api.agir({ action: 'archiver', id: 'e-due' }, c)).ok, false);
  const v = await vue(c, 'huit');
  assert.equal(v.jours[0].cartes.find((x) => x.id === 't-faite').glissable, false);
});

test('Relecture DC09 (3, TAC12) : chaque glisser réécrit toutes les places du jour ; C, D, A, B reste C, D, A, B après relecture', async () => {
  const base = baseMemoire({ qg_taches: ['A', 'B', 'C', 'D'].map((x, i) => ({ id: x, statut: 'ouverte', titre: x, date: J(2), cree_le: `2026-12-0${i + 1}T00:00:00Z` })), qg_relances: [], qg_historique: [] });
  const c = coeur({ base, qui: 'test' });
  await api.agir({ action: 'glisser', id: 'C', jour: J(2), ids: ['C', 'A', 'B', 'D'] }, c);
  await api.agir({ action: 'glisser', id: 'D', jour: J(2), ids: ['C', 'D', 'A', 'B'] }, c);
  const v = await vue(c, 'huit');
  assert.deepEqual(v.jours[2].cartes.map((x) => x.id), ['C', 'D', 'A', 'B']);
});

test('C97 (5) : une relance reçue ne se « désarchive » pas (dominos déjà joués) ; seule une relance archivée se remet', async () => {
  const { c, base } = monde();
  await api.agir({ action: 'relance_reponse', id: 'r-1' }, c);
  const r = await api.agir({ action: 'desarchiver', id: 'r-1' }, c);
  assert.equal(r.ok, false);
  assert.notEqual(base.tables.qg_relances.find((x) => x.id === 'r-1').statut, 'ouverte');
  const h = fs.readFileSync(new URL('../public/huit.js', import.meta.url), 'utf8');
  assert.match(h, /dataset\.envoi/, '(6) un seul envoi à la fois');
  const css = fs.readFileSync(new URL('../public/huit.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /font-size: 0\.\d+rem/, '(7) rien sous 16 px');
});

test('2e relecture DC09 (GAR2) : colonne [échéance due, A, B], glisser B en haut : l’échéance due reste 1re (écran, liste, ma_journee) et n’a jamais de place à la main', async () => {
  const base = baseMemoire({
    qg_taches: [{ id: 'A', statut: 'ouverte', titre: 'A', date: AUJ, cree_le: '2026-12-01T00:00:00Z' }, { id: 'B', statut: 'ouverte', titre: 'B', date: AUJ, cree_le: '2026-12-02T00:00:00Z' }],
    qg_relances: [{ id: 'E', statut: 'ouverte', genre: 'echeance', objet: 'Butoir dû', prochaine: AUJ }], qg_historique: []
  });
  const c = coeur({ base, qui: 'test' });
  assert.deepEqual((await vue(c, 'huit')).jours[0].cartes.map((x) => x.id), ['E', 'A', 'B']);
  await api.agir({ action: 'glisser', id: 'B', jour: AUJ, ids: ['B', 'E', 'A'] }, c);
  assert.deepEqual((await vue(c, 'huit')).jours[0].cartes.map((x) => x.id), ['E', 'B', 'A'], 'écran');
  assert.deepEqual((await vue(c, 'jour')).lignes.map((x) => x.id), ['E', 'B', 'A'], 'liste du jour');
  const { maJournee } = await import('../api/_coeur/regles.js');
  const d = await avecRangs(base, { taches: base.tables.qg_taches, relances: base.tables.qg_relances });
  assert.deepEqual(maJournee(d, AUJ).lignes.map((x) => x.id), ['E', 'B', 'A'], 'ma_journee');
  assert.equal((await base.etats('ordre:'))['E'], undefined, 'aucune place écrite pour l’échéance due');
});

test('AGE14 (C95) : une réunion avec d’autres invités dont la préparation est gardée porte « Préparé par Claude » ; sa fiche montre les rubriques, sans mot, ni déplacer, ni archiver', async () => {
  const { c, base } = monde();
  const { vueHuit } = await import('../api/_coeur/huitJours.js');
  const { CLE } = await import('../api/_coeur/rdvPreparation.js');
  await base.etatEcrire(CLE + 'ev-reunion', { invites: true, sujet: 'Réunion inventée', debut: J(1) + 'T09:00:00', rubriques: [{ cle: 'adresse', titre: 'Adresse', texte: '1 rue Inventée', source: 'mail inventé' }] });
  const evenements = [{ id: 'ev-reunion', titre: 'Réunion inventée', debut: J(1) + 'T09:00:00', fin: J(1) + 'T10:00:00' }, { id: 'ev-seul', titre: 'Dentiste inventé', debut: J(2) + 'T10:00:00', fin: J(2) + 'T10:30:00' }];
  const d = { taches: await base.lire('qg_taches'), relances: await base.lire('qg_relances') };
  const v = await vueHuit(c, d, AUJ, { rdv: async () => ({ agenda: 'ok', evenements }), sources: async () => ({ manque: [], alertes: [] }), q: {} });
  const toutes = v.jours.flatMap((j) => j.cartes);
  assert.equal(toutes.find((x) => x.id === 'ev-reunion').prepare, true);
  assert.ok(!toutes.find((x) => x.id === 'ev-seul').prepare, 'sans préparation gardée : pas de lien');
  assert.match(carte(toutes.find((x) => x.id === 'ev-reunion')), /data-prep>Préparé par Claude</);
  const f = await vue(c, 'fiche8', { id: 'ev-reunion' });
  assert.equal(f.prep, true); assert.equal(f.rubriques[0].texte, '1 rue Inventée');
  const html = pageFiche8(f);
  assert.match(html, /Préparé par Claude · Réunion inventée/);
  assert.doesNotMatch(html, /data-mot|data-deplacer|data-archiver/);
});

test('ECR41 : la fiche d’une carte liée à un dossier porte « Ouvrir le dossier » (page du dossier)', () => {
  const html = pageFiche8({ titre: 'Tâche inventée', aujourdhui: AUJ, rubriques: [{ cle: 'dossier', titre: 'Dossier', texte: 'Dossier inventé', source: 'fiche du dossier dans Mon QG', lien: { genre: 'dossier', id: 'd-1' } }] });
  assert.match(html, /data-dossier="d-1">Ouvrir le dossier</);
  const src = fs.readFileSync(new URL('../public/huit-fiche.js', import.meta.url), 'utf8');
  assert.match(src, /o\.dossier\(dz\.dataset\.dossier\)/);
});

test('ECR41 : « Ouvrir l’attente » pour une relance ; chaque document trouvé s’ouvre (lien https seulement, jamais javascript:)', async () => {
  const { c } = monde();
  const f = await vue(c, 'fiche8', { id: 'r-1' });
  assert.deepEqual(f.rubriques.find((r) => r.cle === 'contact').lien, { genre: 'attente', id: 'r-1' });
  assert.match(pageFiche8(f), /data-attente>Ouvrir l’attente</);
  const html = pageFiche8({ titre: 'x', aujourdhui: AUJ, rubriques: [{ cle: 'documents', titre: 'Documents trouvés', texte: 'devis inventé.pdf', source: 's', liens: [{ genre: 'document', texte: 'devis inventé.pdf', href: 'https://exemple.invalid/devis' }, { genre: 'document', texte: 'piège', href: 'javascript:alert(1)' }] }] });
  assert.match(html, /<a class="h8-lien" href="https:\/\/exemple.invalid\/devis" target="_blank" rel="noopener">Ouvrir devis inventé.pdf<\/a>/);
  assert.doesNotMatch(html, /javascript:/);
});
