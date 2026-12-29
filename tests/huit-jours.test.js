// DC09 — Résumé et 8 jours de l'ordinateur (cahier § 7 : ECR21 à ECR27, ECR35, ECR38 à ECR40, TAC11 à TAC14 ; C97).
// Données inventées (base en mémoire), aucun réseau, aucune vraie donnée.
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import * as api from '../api/_coeur/api.js';
import { colonnes, nombres, vueHuit, NB_JOURS } from '../api/_coeur/huitJours.js';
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
  assert.ok(!v.jours.slice(1).some((j) => j.cartes.some((x) => x.id === 'r-1')), 'C139 : une relance à venir n’est dans aucune colonne future');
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
  assert.match(html, /Aujourd’hui/); assert.match(html, /Voir les 8 jours/);
  assert.match(html, /class="inconnu" title="Source pas lue">—</, 'C122 (R4) : source pas lue = « — », jamais un faux 0');
  assert.match(html, /Rendez-vous : agenda pas lu/, 'C122 (R4) : la raison en mots sous le tableau');
  assert.match(html, /data-aller="huit" aria-label="1 tâche : aujourd’hui"/, 'C122 (R3) : chaque nombre s’ouvre');
});

test('C122 (R1), test de garde : « Aujourd’hui » du Résumé = les cartes de la colonne du jour (retards compris), même chiffre que « N sur M »', async () => {
  const { c } = monde();
  const v = await vue(c, 'huit');
  const g = Object.fromEntries(v.resume.genres.map((x) => [x.cle, x.valeurs[0]]));
  const col = v.jours[0];
  assert.equal(g.tache + g.relance + g.echeance + (g.mail ?? 0), col.cochables, 'somme des genres du jour = cartes cochables de la colonne');
  assert.equal(col.cochables, v.resume.prevues_jour, 'même chiffre que l’en-tête « N sur M »');
  assert.equal(g.tache, col.cartes.filter((k) => k.genre === 'tache').length);
  assert.equal(g.echeance, 1, 'l’échéance en retard compte aujourd’hui');
  assert.ok(col.cartes.some((k) => k.id === 't-retard') && g.tache >= 3, 'la tâche en retard compte aujourd’hui');
  assert.equal(v.resume.retard_jour, col.cartes.filter((k) => k.retard > 0 && !k.faite).length);
  const sansColonne = nombres({ taches: [{ id: 'x', statut: 'ouverte', date: J(-3) }], relances: [{ id: 'y', statut: 'ouverte', genre: 'attente', prochaine: J(-2) }], evenements: [], liens: {} }, AUJ);
  assert.equal(sansColonne.find((x) => x.cle === 'tache').valeurs[0], 1, 'tâche en retard = aujourd’hui');
  assert.equal(sansColonne.find((x) => x.cle === 'relance').valeurs[1], 1, 'relance en retard = cette semaine aussi');
  // relecture C122 : Aujourd’hui ≤ Semaine ; Aujourd’hui ≤ Mois ≤ Année (tout est ici d'aujourd'hui, en retard ou à venir). Semaine = J à J+6, Mois et
  // Année civils (ECR21) : en fin de mois la semaine peut dépasser Mois (passage rouge du 29/12/2026), et Année en fin d'année
  const memeMois = J(6).slice(0, 7) === AUJ.slice(0, 7), memeAn = J(6).slice(0, 4) === AUJ.slice(0, 4);
  for (const x of [...v.resume.genres, ...sansColonne]) {
    if (x.valeurs.includes(null)) { assert.ok(x.valeurs.every((n) => n === null), x.cle); continue; }
    const [jour, semaine, mois, an] = x.valeurs, dit = `${x.cle} : ${x.valeurs.join(' ≤ ')}`;
    assert.ok(jour <= semaine && jour <= mois && mois <= an, dit);
    assert.ok((!memeMois || semaine <= mois) && (!memeAn || semaine <= an), dit);
  }
});

test('ECR21 à dates fixes : milieu de mois, fin d’année, fin de février ; J+6 dans la semaine, J+7 dehors', () => {
  for (const [auj, attendu] of /** @type {[string, number[]][]} */ ([['2026-12-15', [2, 4, 6, 6]], ['2026-12-29', [2, 4, 2, 2]], ['2027-02-28', [2, 4, 2, 6]]])) {
    const taches = [-1, 0, 3, 6, 7, 10].map((n) => ({ id: `t${n}`, statut: 'ouverte', date: ajouterJours(auj, n) }));
    assert.deepEqual(nombres({ taches, relances: [], evenements: [], liens: {} }, auj).find((x) => x.cle === 'tache')?.valeurs, attendu, auj);
  }
  // exception écrite : l'échéance du lendemain est déjà dans la colonne du jour (E3), mais compte dans le mois et l'année civils de sa date
  const relances = [{ id: 'e', statut: 'ouverte', genre: 'echeance', objet: 'Constat inventé', prochaine: '2027-01-01' }];
  const jour0 = colonnes({ taches: [], relances }, {}, '2026-12-31')[0].cartes;
  assert.deepEqual(jour0.map((k) => k.id), ['e']);
  assert.deepEqual(nombres({ taches: [], relances, evenements: [], liens: {}, jour0 }, '2026-12-31').find((x) => x.cle === 'echeance')?.valeurs, [1, 1, 0, 0]);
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

test('É9 : la version 8 jours seulement sur un ordinateur d’au moins 1 000 px ; écran : cartes à rond, C104 « + Ajouter une action », C103 menu en bas, bande Archiver', async () => {
  assert.equal(surOrdinateur('bureau', 1269), true);
  assert.equal(surOrdinateur('iphone', 1300), false);
  assert.equal(surOrdinateur('bureau', 900), false);
  const { c } = monde();
  const v = await vue(c, 'huit');
  const html = planche(v);
  assert.equal((html.match(/class="h8-col/g) || []).length, 8);
  assert.match(html, /\+ Ajouter une action/, 'C104 : « + Ajouter une action »');
  assert.doesNotMatch(html, /Ajouter une carte/, 'C104');
  assert.match(html, /h8-archive/);
  assert.match(carte({ id: 'x', genre: 'tache', titre: 'T', faite: true, glissable: true }), /aria-pressed="true"/);
  const m = menu(v, 'huit');
  assert.match(m, /class="h8-barre"/, 'C103 : barre de menu en bas');
  assert.doesNotMatch(m, /h8-menu/, 'C103 : plus de menu à gauche');
  const ordre = ['Résumé', '8 jours', 'Agenda', 'J’attends', 'Réponses prêtes', 'Dossiers', 'Idées', 'Plus'].map((x) => m.indexOf(x));
  assert.deepEqual(ordre, [...ordre].sort((a, b) => a - b), 'C103 : ordre de la barre');
  assert.match(m.slice(m.indexOf('data-plus')), /Un jour[\s\S]*À savoir[\s\S]*Fait seul[\s\S]*Réglages/, 'C103 : « Plus » pour Un jour, À savoir, Fait seul, Réglages');
  assert.match(m, /data-ajouter-pc>\+ Ajouter/, 'C103 : « + Ajouter » en haut à droite');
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
  assert.doesNotMatch(h, /location\.href/, 'ECR34 remplacé par C106 : un rendez-vous ouvre sa fiche (plus Outlook directement)');
  assert.match(fi, /Ouvrir dans l’agenda/, 'C106 : la fiche d’un rendez-vous porte « Ouvrir dans l’agenda »');
  assert.match(h, /action: 'glisser'/, 'ECR36 : glisser ne fait que déplacer (date ou place), rien d’autre');
  assert.match(fi, /Dossier|data-rub/, 'ECR41 : le dossier est nommé dans la fiche');
  assert.match(css, /\.h8-f-tete \{[^}]*position: sticky/, 'ECR42, C105 : le bouton principal est dans l’en-tête de la fiche, qui reste visible');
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

test('Relecture DC09 (2, 4, 11) : une carte faite ne change pas de jour ; une échéance due ne s’archive pas', async () => {
  const { c } = monde();
  assert.equal((await api.agir({ action: 'glisser', id: 't-faite', jour: J(2) }, c)).ok, false);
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
  assert.doesNotMatch(css, /font-size: 0\.[0-6]\d*rem|font-size: \d+px/, '(7) remplacé par C102 : 14 px de Trello en rem (le réglage ECR15 agit encore), jamais sous 12 px');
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

test('ECR43 (C100) : titre et description écrits dans la fiche passent par le cœur ; Échap annule, appui ailleurs enregistre ; titre d’une relance non modifiable', async () => {
  const { c, base } = monde();
  // 1) titre : par le cœur (renommerTache), puis Notion par _cascade.modifierItem (miroir.js), jamais un PATCH direct
  const r = await api.agir({ action: 'titre', id: 't-auj', texte: '  Relire le devis inventé corrigé ' }, c);
  assert.equal(r.ok, true);
  assert.equal(base.tables.qg_taches.find((x) => x.id === 't-auj').titre, 'Relire le devis inventé corrigé');
  assert.ok(base.tables.qg_historique.some((h) => h.element_id === 't-auj' && h.action === 'renommee'), 'noté au journal');
  const mi = fs.readFileSync(new URL('../api/_coeur/miroir.js', import.meta.url), 'utf8');
  assert.match(mi, /quoi === 'renommee' \? \{ title: t\.titre \}/, 'titre recopié par modifierItem (_cascade)');
  const fc = fs.readFileSync(new URL('../api/_coeur/ficheClaude.js', import.meta.url), 'utf8');
  assert.doesNotMatch(fc, /api\.notion\.com|notion\(/, 'aucun PATCH Notion direct');
  assert.equal((await api.agir({ action: 'titre', id: 't-auj', texte: '   ' }, c)).ok, false, 'titre vide refusé');
  const rr = await api.agir({ action: 'titre', id: 'r-1', texte: 'Autre' }, c);
  assert.equal(rr.ok, false, 'relance : titre calculé, pas modifiable'); assert.match(rr.message, /relance/);
  // 2) description : gardée telle quelle dans le cœur ; vide = celle de Claude revient
  const f0 = await vue(c, 'fiche8', { id: 'r-1' });
  assert.equal(f0.description.par, 'claude'); assert.ok(f0.description.texte.length > 10, 'Claude a écrit quelques phrases');
  assert.equal(f0.titre_modifiable, false);
  await api.agir({ action: 'description', id: 'r-1', texte: 'Ma description  inventée' }, c);
  const f1 = await vue(c, 'fiche8', { id: 'r-1' });
  assert.deepEqual([f1.description.par, f1.description.texte], ['moi', 'Ma description  inventée']);
  await api.agir({ action: 'description', id: 'r-1', texte: '' }, c);
  assert.equal((await vue(c, 'fiche8', { id: 'r-1' })).description.par, 'claude');
  // 3) Échap annule et 4) appui ailleurs (blur) enregistre : lus dans l'écran (le navigateur le joue dans tests/ecrans-8jours.mjs)
  const e = fs.readFileSync(new URL('../public/huit-ecrire.js', import.meta.url), 'utf8');
  assert.match(e, /e\.key === 'Escape'\) \{ e\.preventDefault\(\); e\.stopPropagation\(\); annule = true; ta\.value = avant/, 'Échap annule le titre');
  assert.match(e, /addEventListener\('blur', \(\) => fin\(true\)\)/, 'appui ailleurs enregistre la description');
  assert.match(e, /e\.key === 'Escape'\) \{ e\.preventDefault\(\); e\.stopPropagation\(\); fin\(false\)/, 'Échap annule la description');
  assert.match(pageFiche8((await vue(c, 'fiche8', { id: 't-auj' }))), /data-titre/, 'titre d’une tâche écrit sur place');
});

test('C105, C101 : description de Claude avec « Ouvrir le mail » dedans ; mail perdu = « mail introuvable » ; trois lignes seulement ; commentaires et activité', async () => {
  const { c, base } = monde();
  base.tables.qg_relances.push({ id: 'r-mail', statut: 'ouverte', genre: 'attente', objet: 'contrat inventé', contact: 'Bruno Exemple <bruno@exemple.invalid>', prochaine: J(2), envoye_le: J(-6), mail_lien: 'https://outlook.exemple.invalid/mail/1', source: 'tri', cree_le: '2026-12-04T09:12:00Z' });
  base.tables.qg_historique.push({ id: 'h-x', table_nom: 'qg_relances', element_id: 'r-mail', action: 'creee', par: 'tri', quand: '2026-12-04T09:12:00Z' });
  const f = await vue(c, 'fiche8', { id: 'r-mail' });
  assert.equal(f.titre, 'Relancer Bruno Exemple : contrat inventé', 'C107 : pas d’adresse dans le titre');
  assert.match(f.description.texte, /Ton mail envoyé/);
  const html = pageFiche8(f);
  const desc = html.slice(html.indexOf('data-desc'), html.indexOf('h8-infos') > 0 ? html.indexOf('h8-infos') : undefined);
  assert.match(desc, /data-mail="https:\/\/outlook\.exemple\.invalid\/mail\/1">✉ Ouvrir le mail/, 'le lien du mail est dans la description');
  assert.match(html, /data-principal>Reçu</, 'ECR42 : Reçu en haut');
  assert.match(html, /Commentaires et activité/); assert.ok(f.activite.length >= 1 && f.activite[0].quand, 'activité datée');
  assert.deepEqual([...html.matchAll(/class="h8-info" data-rub="([a-z]+)"/g)].map((x) => x[1]).filter((k) => !['prochaine', 'dossier', 'documents'].includes(k)), [], 'C106 : trois lignes seulement');
  base.tables.qg_taches.push({ id: 't-perdu', statut: 'ouverte', titre: 'Répondre à la société inventée', date: AUJ, source: 'tri' });
  const fp = await vue(c, 'fiche8', { id: 't-perdu' });
  assert.equal(fp.mail_perdu, true); assert.match(pageFiche8(fp), /mail introuvable/);
  assert.doesNotMatch(pageFiche8(fp), /Ouvrir le mail/, 'jamais un lien mort');
});

test('C106 : un rendez-vous ouvre la fiche avec « Ouvrir dans l’agenda » (lien https) ; C101 : « Ouvrir le mail » sur la carte ; C107 : titre sans adresse ; C104 : ligne « + » entre deux', async () => {
  const html = pageFiche8({ genre: 'rdv', titre: '10 h · Visite inventée', detail: 'Rue inventée', lien: 'https://outlook.exemple.invalid/cal/1', date: J(1), aujourdhui: AUJ, demain: J(1) });
  assert.match(html, /data-agenda href="https:\/\/outlook\.exemple\.invalid\/cal\/1"[^>]*>📅 Ouvrir dans l’agenda/);
  assert.match(html, /class="h8-puce">Demain</);
  assert.doesNotMatch(html, /data-titre|data-archiver|data-mot/, 'rendez-vous : rien à écrire ni archiver');
  assert.doesNotMatch(pageFiche8({ genre: 'rdv', titre: 'x', lien: 'javascript:alert(1)' }), /javascript:/);
  assert.match(pageFiche8({ genre: 'rdv', titre: 'x', lien: 'outlook:00AB12' }), /data-agenda href="outlook:00AB12">📅 Ouvrir dans l’agenda/, 'Outlook du bureau (lien déjà connu de la carte)');
  assert.match(carte({ id: 'm', genre: 'tache', titre: 'T', mail: 'https://outlook.exemple.invalid/m' }), /data-ouvrir-mail>✉ Ouvrir le mail/);
  const { sansAdresse } = await import('../api/_coeur/ficheClaude.js');
  assert.equal(sansAdresse('Relancer Bruno Exemple <bruno.exemple@exemple.invalid> : confirmation'), 'Relancer Bruno Exemple : confirmation');
  assert.equal(sansAdresse('Répondre à Amazon (retour@exemple.invalid) : colis'), 'Répondre à Amazon : colis');
  const { c, base } = monde();
  base.tables.qg_taches.push({ id: 't-adr', statut: 'ouverte', titre: 'Écrire à Marie Exemple <marie@exemple.invalid>', date: AUJ });
  const v = await vue(c, 'huit');
  assert.equal(v.jours[0].cartes.find((x) => x.id === 't-adr').titre, 'Écrire à Marie Exemple');
  const col = planche(v);
  const n = v.jours[0].cartes.length;
  assert.equal((col.split('data-jour="' + AUJ + '"')[1].split('</section>')[0].match(/data-entre/g) || []).length, n - 1, 'une ligne « + » entre deux cartes, pas au-dessus de la 1re');
});

test('C104 : ajouter entre deux = action ajouter avec le jour puis glisser à cette place (TAC12) : l’action garde sa place', async () => {
  const { c, base } = monde();
  base.tables.qg_taches.push({ id: 'a', statut: 'ouverte', titre: 'A inventée', date: J(4) }, { id: 'b', statut: 'ouverte', titre: 'B inventée', date: J(4) });
  const avant = api.lecteurs.ia; api.lecteurs.ia = async () => null;
  let r; try { r = await api.agir({ action: 'ajouter', texte: 'Entre deux inventée', jour: J(4) }, c); } finally { api.lecteurs.ia = avant; }
  const nv = r.range.find((x) => x.genre === 'tache');
  await api.agir({ action: 'glisser', id: nv.id, jour: J(4), ids: ['a', nv.id, 'b'] }, c);
  const v = await vue(c, 'huit');
  assert.deepEqual(v.jours[4].cartes.map((x) => x.id), ['a', nv.id, 'b']);
  const h = fs.readFileSync(new URL('../public/huit.js', import.meta.url), 'utf8');
  assert.match(h, /ids\.splice\(rang < 0 \? ids\.length : rang, 0, nv\.id\); await o\.action\(\{ action: 'glisser'/);
});

test('C165 : défilement seul près d’un bord (ordinateur) : 0 au milieu, de plus en plus vite vers le bord, 18 px par image au plus', async () => {
  const { vitesseBord } = await import('../public/huit-glisser.js');
  assert.equal(vitesseBord(400, 400), 0); assert.equal(vitesseBord(70, 900), 0);
  assert.equal(vitesseBord(0, 900), -18); assert.equal(vitesseBord(900, -5), 18);
  assert.ok(vitesseBord(900, 20) > vitesseBord(900, 50));
});

test('C166 : une carte cochée s’archive : elle reste faite, sort des 8 jours et du compte ; « Annuler » la remet cochée', async () => {
  const { c, base } = monde();
  await api.agir({ action: 'relance_reponse', id: 'r-1' }, c);
  const carte = async (id) => (await vue(c, 'huit')).jours.flatMap((j) => j.cartes).find((x) => x.id === id);
  const v0 = await vue(c, 'huit'), avant = v0.jours[0], mois = v0.resume.genres.map((g) => g.valeurs.slice(1));
  for (const [id, table] of [['t-faite', 'qg_taches'], ['r-1', 'qg_relances']]) {
    const x0 = { ...base.tables[table].find((x) => x.id === id) };
    assert.equal((await carte(id)).faite, true, id);
    assert.equal((await api.agir({ action: 'archiver', id }, c)).ok, true);
    assert.equal(await carte(id), undefined, id + ' sortie de l’écran');
    assert.deepEqual(base.tables[table].find((x) => x.id === id), x0, id + ' : rien ne change dans le cœur, elle reste faite');
    assert.equal((await api.agir({ action: 'desarchiver', id }, c)).ok, true);
    assert.equal((await carte(id)).faite, true, id + ' revient cochée');
  }
  await api.agir({ action: 'archiver', id: 't-faite' }, c);
  const apres = (await vue(c, 'huit')).jours[0];
  assert.deepEqual((await vue(c, 'huit')).resume.genres.map((g) => g.valeurs.slice(1)), mois, 'semaine, mois et année comptent toujours ce qui est fait');
  await api.agir({ action: 'annuler', id: 't-faite' }, c); await api.agir({ action: 'faite', id: 't-faite' }, c);
  assert.equal((await carte('t-faite')).faite, true, 'recochée : elle se voit de nouveau');
  assert.equal(apres.faites, avant.faites - 1); assert.equal(apres.cochables, avant.cochables - 1);
});

test('ECR3, ECR12, ECR13 : les études d’écran (ordinateur et téléphone) citent leurs sources et couvrent chaque écran', () => {
  for (const f of ['AUDIT-ECRANS-AGENDA-2026-12-14.md', 'AUDIT-ECRANS-TELEPHONE-2026-12-14.md']) {
    const t = readFileSync(new URL('../docs/' + f, import.meta.url), 'utf8');
    assert.ok((t.match(/https?:\/\//g) || []).length >= 8, f + ' : sources citées');
    for (const m of ['J\'attends', 'Dossiers', 'Idées', 'WCAG', 'HIG']) assert.ok(t.replaceAll('’', '\'').includes(m), f + ' : ' + m);
  }
  assert.match(readFileSync(new URL('../docs/DECISIONS-AGENDA.md', import.meta.url), 'utf8'), /\| C123 \|[^\n]*cette délégation remplace « maquette validée par Franck avant le code » d'ECR12/);
});

test('C183 (ECR37) : les rendez-vous en tête par défaut ; une tâche posée au-dessus ou un rendez-vous descendu garde sa place ; jamais de changement de jour', async () => {
  const { ordreTel } = await import('../public/jours-tel.js');
  const base = baseMemoire({ qg_taches: ['A', 'B'].map((id) => ({ id, statut: 'ouverte', titre: 'Tâche inventée ' + id, date: J(1), cree_le: '2026-12-01T00:00:00Z' })), qg_relances: [], qg_historique: [] });
  const c = coeur({ base, qui: 'test' });
  const evenements = [['e1', '13:00'], ['e2', '16:45']].map(([id, h]) => ({ id, titre: 'Rendez-vous inventé ' + id, debut: `${J(1)}T${h}`, fin: `${J(1)}T18:00`, journee: false }));
  const lire = async () => {
    const d = await avecRangs(base, { taches: await base.lire('qg_taches'), relances: [] });
    const v = await vueHuit(c, d, AUJ, { rdv: async () => ({ agenda: 'ok', evenements }), sources: async () => ({ manque: [], alertes: [] }), q: {} });
    const j = v.jours[1]; return ordreTel(j.cartes, j.date, j.ordre_rdv).map((x) => x.id);
  };
  assert.deepEqual(await lire(), ['e1', 'e2', 'A', 'B']);
  await api.agir({ action: 'glisser', id: 'B', jour: J(1), ids: ['B', 'A'], ordre: ['B', 'e1', 'e2', 'A'] }, c);
  assert.deepEqual(await lire(), ['B', 'e1', 'e2', 'A'], 'tâche au-dessus des rendez-vous');
  await api.agir({ action: 'glisser', rdv: true, id: 'e1', jour: J(1), ids: ['B', 'A'], ordre: ['e2', 'B', 'A', 'e1'] }, c);
  assert.deepEqual(await lire(), ['e2', 'B', 'A', 'e1'], 'rendez-vous descendu en bas');
  assert.equal((await api.agir({ action: 'glisser', rdv: true, id: 'e1', jour: J(2), ids: [], ordre: ['x'] }, c)).ok, false);
});

test('C183, relecture : ordre gardé avec une échéance fixe, une carte partie, un rendez-vous supprimé, une heure changée ; envois refusés', async () => {
  const { ordreTel } = await import('../public/jours-tel.js');
  const jour = J(1), code = (k) => Number(jour.replace(/-/g, '')) * 1000 + k;
  const T = (id, k) => ({ id, genre: 'tache', ordre: k == null ? null : code(k) }), R = (id) => ({ id, genre: 'rdv' }), E = { id: 'ECH', genre: 'echeance', ordre: null };
  const o = (cartes, l) => ordreTel(cartes, jour, l).map((x) => x.id);
  assert.deepEqual(o([R('e1'), E, T('T', 1), T('U', 2)], ['T', 'e1', 'ECH', 'U']), ['ECH', 'T', 'e1', 'U'], 'M1 : la tâche reste au-dessus du rendez-vous');
  const F = { ...E, glissable: false };
  assert.deepEqual(o([R('e0'), F, T('T0', 1)], ['T0', 'ECH', 'e0']), ['ECH', 'T0', 'e0'], 'M1 bis : rendez-vous déjà sous l’échéance, tâche posée tout en haut');
  assert.deepEqual(o([R('e0'), F, T('T0', 1)], ['ECH', 'e0', 'T0']), ['ECH', 'e0', 'T0'], 'rendez-vous posé juste sous l’échéance');
  assert.deepEqual(o([R('e1'), T('N')], ['T1', 'e1']), ['e1', 'N'], 'M2 a : la carte partie ne compte plus');
  assert.deepEqual(o([R('e2'), T('N')], ['e1', 'e2', 'T']), ['e2', 'N'], 'M2 b : rendez-vous supprimé dans Outlook');
  assert.deepEqual(o([R('e1'), T('T2', 0), T('T1', 1)], ['T1', 'e1', 'T2']), ['T2', 'T1', 'e1'], 'M3 : « Monter » depuis la fiche');
  assert.deepEqual(o([R('e2'), R('e1'), T('T', 0)], ['e1', 'e2', 'T']), ['e2', 'e1', 'T'], 'M4 : e1 repoussé dans Outlook passe après e2');
  assert.deepEqual(o([R('e2'), R('e3'), R('e1'), T('T', 0)], ['*', 'e1', 'e2', 'T']), ['e3', 'e1', 'e2', 'T'], 'ordre des rendez-vous choisi à la main, un nouveau à son heure');
  assert.deepEqual(o([R('e1'), R('e2'), T('A', 0), T('B', 1)], ['A', 'e1', 'e2', 'B']), ['A', 'e1', 'e2', 'B']);
  const base = baseMemoire({ qg_taches: [{ id: 'A', statut: 'ouverte', titre: 'Tâche inventée', date: J(1), cree_le: '2026-12-01T00:00:00Z' }], qg_relances: [], qg_historique: [] }), c = coeur({ base, qui: 'test' });
  const rdv = (x) => api.agir({ action: 'glisser', rdv: true, id: 'e1', jour: J(1), ids: ['A'], ordre: ['A', 'e1'], ...x }, c);
  for (const x of [{ jour: '2026-99-99' }, { jour: J(9) }, { ordre: [{}] }, { id: 'A' }, { id: '' }]) assert.equal((await rdv(x)).ok, false, JSON.stringify(x));
  assert.equal((await rdv({})).ok, true);
  await api.agir({ action: 'glisser', id: 'A', jour: J(1), ids: ['A'], ordre: ['e1', 'A', {}, '*'] }, c);
  assert.deepEqual((await base.etats('huit-ordre:'))[J(1)], ['*', 'e1', 'A'], 'textes seulement ; le choix fait sur les rendez-vous reste');
});
