// Lot 3 de la refonte : vue « attente » (api/_coeur/attenteVue.js), écran J'attends (public/attends.js), fiches d'une attente et
// d'une échéance (public/attente.js). REL5, REL6, REL9, MES1, DON1, ECR11, C66. Base en mémoire, aucune vraie donnée (titres
// neutres, dates calculées depuis le jour de Paris) ; aucun réseau (attentes sans copie Notion).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { jourParis, ajouterJours } from '../api/_coeur/dates.js';
import { vueAttends, vueFicheAttente, nomContact, elementsLisibles, brouillonDe, INTROUVABLE_ATTENTE } from '../api/_coeur/attenteVue.js';
import { lireVue, agir } from '../api/_coeur/api.js';
import { pageAttends, carteAttenteHTML, ligneAttenteHTML, sousLigneAttente } from '../public/attends.js';
import { pageAttente, pageEcheance, pageFicheAttente, quandRelatif } from '../public/attente.js';
import { carteHTML } from '../public/carte.js';

const AUJ = jourParis();
const j = (n) => ajouterJours(AUJ, n);
const att = (id, objet, envoye, plus = {}) => ({ id, objet, genre: 'attente', statut: 'ouverte', envoye_le: envoye, prochaine: j(3), version: 1, cree_le: `${AUJ}T08:00:00Z`, ...plus });
const monde = (relances, kv = {}) => {
  const base = baseMemoire({ qg_taches: [], qg_relances: relances });
  for (const [k, v] of Object.entries(kv)) base.kv.set(k, v);
  return coeur({ base, qui: 'ecran', juge: async () => ({ verdict: 'different' }) });
};
const ouvertes = async (c) => ({ relances: await c.base.lire('qg_relances', { statut: 'ouverte' }) });

test('L3-U1 J’attends : seulement les attentes ouvertes (ni échéance, ni fermée), la plus ancienne en haut', async () => {
  const c = monde([
    att('b', 'Devis inventé', j(-4)), att('a', 'Attestation inventée', j(-9)), att('c', 'Sans date', null),
    att('e', 'Échéance inventée', j(-2), { genre: 'echeance' }), att('f', 'Fermée inventée', j(-20), { statut: 'fermee' })
  ]);
  const v = await vueAttends(c, await ouvertes(c), AUJ);
  assert.deepEqual(v.attentes.map((x) => x.id), ['a', 'b', 'c']);
  assert.equal(v.total, 3);
  assert.equal(v.attentes[0].jours, 9);
  assert.equal(v.attentes[2].jours, null, 'sans date d’envoi : pas de faux nombre de jours');
});

test('L3-U2 REL6 : « Relance prête » seulement si le brouillon a été préparé pour la date de relance actuelle', async () => {
  const c = monde([att('a', 'Devis inventé', j(-9), { prochaine: AUJ }), att('b', 'Plan inventé', j(-8), { prochaine: AUJ })],
    { 'relance-brouillon:a': { prochaine: AUJ, le: AUJ, lien: 'https://exemple.test/b', avertissement: 'Documents non vérifiés depuis le 01/01' }, 'relance-brouillon:b': { prochaine: j(-5), le: j(-5) } });
  const v = await vueAttends(c, await ouvertes(c), AUJ);
  const [a, b] = v.attentes;
  assert.equal(a.relance_prete, true); assert.equal(a.brouillon.avertissement, 'Documents non vérifiés depuis le 01/01');
  assert.equal(b.relance_prete, false, 'brouillon d’une ancienne date : périmé'); assert.equal(b.due, true);
  assert.equal(v.pretes, 1);
});

test('L3-U3 DON1 : attentes illisibles = null et dit dans « manque », jamais un faux 0', async () => {
  const c = monde([]);
  const v = await vueAttends(c, { relances: null }, AUJ);
  assert.equal(v.total, null); assert.equal(v.attentes, null);
  assert.ok(v.manque.length >= 1);
  assert.match(pageAttends(v), /data-compteur[^>]*>\?</);
  const vide = await vueAttends(c, await ouvertes(c), AUJ);
  assert.equal(vide.total, 0); assert.match(pageAttends(vide), /Tu n’attends rien/);
});

test('L3-U4 contact court et nom du dossier lu dans les fiches du cœur (jamais Notion)', async () => {
  const c = monde([att('a', 'Devis inventé', j(-2), { contact: 'Société Exemple (via le site) <x@exemple.test>', dossier_id: 'aaaa-bbbb' })],
    { 'fiche:aaaabbbb': { id: 'aaaabbbb', properties: { Élément: { title: [{ plain_text: 'Dossier inventé' }] } } } });
  const v = await vueAttends(c, await ouvertes(c), AUJ);
  assert.equal(v.attentes[0].contact, 'Société Exemple');
  assert.equal(v.attentes[0].dossier, 'Dossier inventé');
  assert.equal(nomContact('Nom <a@b.test>'), 'Nom');
});

test('L3-U5 fiche d’une attente : éléments, histoire dans l’ordre, prochaine relance à venir', async () => {
  const c = monde([att('a', 'Devis et plan inventés', j(-9), { prochaine: j(2), nb_relances: 1,
    elements: [{ libelle: 'devis', etat: 'coche', preuve: 'mail du 02/01', le: j(-1) }, { libelle: 'plan', etat: 'ouvert' }, { libelle: 'signature', etat: 'tache' }] })]);
  await c.base.inserer('qg_historique', { table_nom: 'qg_relances', element_id: 'a', action: 'creee', quand: `${j(-9)}T09:00:00Z` });
  await c.base.inserer('qg_historique', { table_nom: 'qg_relances', element_id: 'a', action: 'relancee', quand: `${j(-2)}T09:00:00Z` });
  await c.base.inserer('qg_historique', { table_nom: 'qg_relances', element_id: 'a', action: 'raison', quand: `${j(-1)}T09:00:00Z` });
  const f = await vueFicheAttente(c, 'a', AUJ);
  assert.equal(f.genre, 'relance'); assert.equal(f.jours, 9); assert.equal(f.nb_relances, 1); assert.equal(f.due, false);
  assert.deepEqual(f.elements.map((e) => e.etat), ['recu', 'attendu', 'tache']);
  assert.deepEqual(f.histo.map((h) => h.texte), ['Demande envoyée', 'Mon QG a noté l’attente', 'Relance envoyée', 'Prochaine relance']);
  assert.equal(f.histo.at(-1).a_venir, true);
  const html = pageAttente(f);
  assert.match(html, /Préparer la relance/); assert.match(html, /data-recu/); assert.match(html, /Plus attendu/);
  assert.doesNotMatch(html, /Plus tard/, 'pas de « Plus tard » sur une relance (§ 4.2)');
  assert.match(html, /Reçu le /); assert.match(html, /Devenu une tâche/);
});

test('L3-U6 fiche d’une attente avec brouillon : « Ouvrir la relance (Outlook) » et l’avertissement au-dessus', async () => {
  const c = monde([att('a', 'Devis inventé', j(-9), { prochaine: AUJ })], { 'relance-brouillon:a': { prochaine: AUJ, le: AUJ, lien: 'https://exemple.test/b', avertissement: 'Documents non vérifiés depuis le 01/01' } });
  const f = await vueFicheAttente(c, 'a', AUJ);
  assert.equal(f.brouillon.lien, 'https://exemple.test/b');
  assert.equal(f.histo.at(-1).texte, 'Relance prête dans Outlook');
  const html = pageAttente(f);
  assert.match(html, /Ouvrir la relance \(Outlook\)/); assert.doesNotMatch(html, /data-preparer/);
  assert.ok(html.indexOf('Documents non vérifiés') < html.indexOf('data-relance'), 'l’avertissement est écrit au-dessus du bouton (REL6)');
});

test('L3-U7 fiche d’une échéance : date limite, « Dans N jours » ou « Dépassée », C’est réglé, Continuer, jamais Plus tard', async () => {
  const c = monde([att('e', 'Payer une facture inventée', j(-30), { genre: 'echeance', prochaine: j(7) }), att('d', 'Dépôt inventé', j(-30), { genre: 'echeance', prochaine: j(-2) })]);
  const f = await vueFicheAttente(c, 'e', AUJ);
  assert.equal(f.genre, 'echeance'); assert.equal(f.dans, 7); assert.equal(f.date_limite, j(7));
  const html = pageEcheance(f);
  assert.match(html, /Dans 7 jours/); assert.match(html, /C’est réglé/); assert.match(html, /data-continuer/);
  assert.doesNotMatch(html, /Plus tard/);
  const d = await vueFicheAttente(c, 'd', AUJ);
  assert.match(pageFicheAttente(d), /puce corail[^<]*<svg[\s\S]*Dépassée de 2 jours/);
});

test('L3-U8 introuvable : message clair, jamais une page vide', async () => {
  const c = monde([]);
  const f = await vueFicheAttente(c, 'zzz', AUJ);
  assert.equal(f.introuvable, true);
  assert.match(pageFicheAttente(f), new RegExp(INTROUVABLE_ATTENTE));
});

test('L3-U9 route : lireVue(« attente ») lit sans rien écrire ; avec id, la fiche', async () => {
  const c = monde([att('a', 'Devis inventé', j(-3))]);
  const avant = JSON.stringify(c.base.tables) + JSON.stringify([...c.base.kv]);
  const v = await lireVue('attente', {}, c);
  assert.deepEqual(v.attentes.map((x) => x.id), ['a']);
  assert.equal(v.questions, undefined, 'pas de file des questions sur cette vue');
  const f = await lireVue('attente', { id: 'a' }, c);
  assert.equal(f.genre, 'relance');
  assert.equal(JSON.stringify(c.base.tables) + JSON.stringify([...c.base.kv]), avant, 'la lecture n’écrit rien');
});

test('L3-U10 REL9 : « Reçu » (relance_reponse) ferme l’attente par recu() ; « Plus attendu » (relance_abandon) aussi ; rien n’est supprimé', async () => {
  const c = monde([att('a', 'Devis inventé', j(-3), { source: 'tri' }), att('b', 'Plan inventé', j(-2), { source: 'tri' })]);
  const r1 = await agir({ action: 'relance_reponse', id: 'a' }, c);
  assert.equal(r1.ok, true);
  const r2 = await agir({ action: 'relance_abandon', id: 'b' }, c);
  assert.equal(r2.ok, true);
  const a = await c.base.un('qg_relances', 'id', 'a'), b = await c.base.un('qg_relances', 'id', 'b');
  assert.equal(a.statut, 'fermee'); assert.equal(a.ferme_raison, 'reponse');
  assert.equal(b.statut, 'fermee'); assert.equal(b.ferme_raison, 'abandon');
  assert.equal((await c.base.lire('qg_relances')).length, 2, 'les deux attentes restent dans la base');
  assert.ok(r1.raisons && r1.raisons.length, 'MES1 : raisons proposées après Reçu (créée par Mon QG)');
  const v = await lireVue('attente', {}, c);
  assert.equal(v.total, 0);
});

test('L3-U11 rendu de la liste : une ligne fine (titre, contact · dossier, « 9 j »), la carte dépliée a tout le détail et les actions', () => {
  const a = { id: 'a', titre: 'Devis <inventé>', contact: 'Société Exemple', dossier: 'Dossier inventé', jours: 9, envoye_le: j(-9), prochaine: AUJ, due: true, nb_relances: 0, elements: [{ libelle: 'devis', etat: 'attendu' }, { libelle: 'plan', etat: 'recu' }], mail: 'https://exemple.test/m' };
  const li = ligneAttenteHTML(a);
  assert.match(li, /Devis &lt;inventé&gt;/); assert.doesNotMatch(li, /<inventé>/);
  assert.match(li, />9 j</); assert.match(sousLigneAttente(a), /Société Exemple · Dossier inventé · <span class="bleu">Relance à faire/);
  const carte = carteAttenteHTML(a, AUJ);
  for (const m of ['data-p="recu"', 'data-p="preparer"', 'data-p="abandon"', 'data-p="fiche"', 'data-p="mail"', 'Déjà reçu', 'Rattachée à']) assert.ok(carte.includes(m), m);
  const page = pageAttends({ aujourdhui: AUJ, total: 1, pretes: 2, attentes: [a], manque: [] });
  assert.match(page, /2 relances prêtes dans Outlook/); assert.match(page, /La plus ancienne en haut/);
});

test('L3-U12 accueil et Tout voir : la carte d’une relance ou d’une échéance mène à sa fiche (« Voir le détail »)', () => {
  assert.match(carteHTML({ id: 'r', genre: 'relance', titre: 'x' }), /data-p="fiche"/);
  assert.match(carteHTML({ id: 'e', genre: 'echeance', titre: 'x' }), /data-p="fiche"/);
});

test('L3-U13 dates dites simplement (jour de Paris), et éléments / brouillon sans données en trop', () => {
  assert.equal(quandRelatif(AUJ, AUJ), 'Aujourd’hui'); assert.equal(quandRelatif(j(-1), AUJ), 'Hier'); assert.equal(quandRelatif(j(-9), AUJ), 'Il y a 9 jours'); assert.equal(quandRelatif(j(3), AUJ), 'Dans 3 jours');
  assert.deepEqual(elementsLisibles({ elements: [{ libelle: 'x', etat: 'coche', preuve: 'p', le: `${AUJ}T10:00:00Z` }, null, { etat: 'ouvert' }] }), [{ libelle: 'x', etat: 'recu', preuve: 'p', le: AUJ }]);
  assert.equal(brouillonDe({ id: 'a', prochaine: AUJ }, {}), null);
});

test('L3-X plafonds et règles : fichiers du lot sous 700 lignes, aucun PATCH Notion direct, aucune donnée réelle', () => {
  for (const f of ['api/_coeur/attenteVue.js', 'public/attends.js', 'public/attente.js', 'public/jour.js', 'public/pages-v4.css', 'api/_coeur/api.js']) {
    const s = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    assert.ok(s.split('\n').length <= 700, `${f} sous 700 lignes`);
    if (/attente/.test(f)) { assert.doesNotMatch(s, /api\.notion\.com|method:\s*'PATCH'/); assert.doesNotMatch(s, /\b20\d\d-\d\d-\d\d\b/, `${f} : aucune date en dur`); }
  }
});
