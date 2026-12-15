// Lot 5 de la refonte : écran Dossiers (É5, maquette v4 écran 07), fiche d'un dossier, nombre de dossiers de l'accueil (DOS1,
// ECR11) et question en grand (É4, écran 06). Données inventées, base en mémoire, aucun réseau, jamais Notion.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { ajouterJours, jourParis } from '../api/_coeur/dates.js';
import { lireVue, agir, lecteurs } from '../api/_coeur/api.js';
import { fichesDuCoeur, lireFiches, nombreEnCours, vueDossiers, vueDossier, etapeEcrite, finir, PAS_COPIEES, ILLISIBLES } from '../api/_coeur/dossiersCoeur.js';
import { pageDossiers4, pageDossier, sousLigneDossier, miniAnneau } from '../public/dossiers.js';
import { pageQuestion, choixDe, ouvrirQuestion } from '../public/question.js';
import { accueil } from '../public/accueil.js';

const J = jourParis();
const fiche = (id, titre, o = {}) => ({ id, url: 'https://exemple.test/' + id, cree: o.cree || null, properties: { Type: { select: { name: o.type || 'Projet' } }, 'Élément': { title: [{ plain_text: titre }] }, 'Archivé': { checkbox: !!o.archive }, ...(o.etat ? { 'État projet': { select: { name: o.etat } } } : {}), ...(o.detail ? { 'Détail': { rich_text: [{ plain_text: o.detail }] } } : {}) } });
const ID_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

async function monde({ copiees = true } = {}) {
  const base = baseMemoire({
    qg_taches: [
      { id: 't1', statut: 'ouverte', titre: 'Envoyer le relevé inventé', date: J, dossier_id: ID_A.replace(/-/g, '') }, // id sans tirets : même dossier
      { id: 't2', statut: 'ouverte', titre: 'Étape en retard inventée', date: ajouterJours(J, -3), dossier_id: ID_A, detail: 'Rendez-vous prévu à 15 h 00 (test)' },
      { id: 't3', statut: 'faite', titre: 'Étape faite inventée', date: ajouterJours(J, -5), fait_le: new Date().toISOString(), dossier_id: ID_A },
      { id: 't4', statut: 'supprimee', titre: 'Étape effacée', dossier_id: ID_A },
      { id: 't5', statut: 'ouverte', titre: 'Tâche sans dossier', date: J }
    ],
    qg_relances: [
      { id: 'r1', statut: 'ouverte', genre: 'attente', objet: 'Devis inventé', contact: 'Société Exemple (devis)', envoye_le: ajouterJours(J, -6), prochaine: ajouterJours(J, 2), dossier_id: 'b-2' },
      { id: 'r2', statut: 'ouverte', genre: 'attente', objet: 'Pièce inventée', contact: 'Agence Test', envoye_le: ajouterJours(J, -2), prochaine: ajouterJours(J, 3), dossier_id: ID_A, notion_id: 'n-r2' },
      { id: 'r3', statut: 'fermee', ferme_raison: 'abandon', objet: 'Abandonnée', dossier_id: 'b-2' }
    ]
  });
  if (copiees) {
    await base.etatEcrire('fiches:import', { le: new Date().toISOString(), importees: 5 });
    await base.etatEcrire('fiche:' + ID_A, fiche(ID_A, 'Dossier inventé A', { detail: 'Note du dossier inventée' }));
    await base.etatEcrire('fiche:b-2', fiche('b-2', 'Dossier inventé qui attend'));
    await base.etatEcrire('fiche:c-3', fiche('c-3', 'Dossier inventé vide'));
    await base.etatEcrire('fiche:d-4', fiche('d-4', 'Dossier archivé', { archive: true }));
    await base.etatEcrire('fiche:e-5', fiche('e-5', 'Une idée', { type: 'Idée' }));
    await base.etatEcrire('fiche:f-6', fiche('f-6', 'Dossier terminé', { etat: 'Terminé' }));
  }
  return { base, c: coeur({ base, qui: 'test', juge: async () => ({ verdict: 'different' }), choisir: async () => null }) };
}

test('DOS1 / ECR11 : le nombre de dossiers en cours vient des fiches du cœur (tirets ignorés), jamais de Notion', async () => {
  const { base, c } = await monde();
  const lecteur = lecteurs.projets;
  let lus = 0;
  lecteurs.projets = async () => { lus++; return []; };
  try {
    assert.equal(await nombreEnCours(base, (await base.lire('qg_taches', { statut: 'ouverte' }))), 1);
    const v = await lireVue('jour', {}, c);
    assert.equal(v.dossiers_en_cours, 1);
    assert.equal(lus, 0, 'la vue jour ne lit jamais les dossiers dans Notion');
    const html = accueil(v);
    assert.match(html, /data-vue="projets">.*?<span class="nom">Dossiers<\/span><span class="nb">1<\/span>/);
    const page = await lireVue('dossiers4', {}, c);
    assert.equal(page.en_cours, v.dossiers_en_cours, 'même nombre sur l’accueil et en tête de la page');
    assert.equal(lus, 0, 'la page Dossiers non plus');
  } finally { lecteurs.projets = lecteur; }
});

test('DON1 : fiches jamais copiées dans le cœur = « ? » et dit dans « À savoir », jamais 0', async () => {
  const { base, c } = await monde({ copiees: false });
  assert.equal(await fichesDuCoeur(base), null);
  const v = await lireVue('jour', {}, c);
  assert.equal(v.dossiers_en_cours, null);
  assert.ok(v.manque.some((m) => /Dossiers en cours/.test(m.texte)));
  assert.match(accueil(v), /<span class="nom">Dossiers<\/span><span class="nb">\?<\/span>/);
  const page = await lireVue('dossiers4', {}, c);
  assert.equal(page.groupes, null);
  assert.equal(page.erreur, PAS_COPIEES);
  assert.match(pageDossiers4(page), /\? en cours[\s\S]*role="alert"/);
});

test('DOS2 / DOS3 : 3 groupes, chaque dossier dans un seul ; archivés, finis, terminés et idées absents ; anneau = faites / prévues', async () => {
  const { c, base } = await monde();
  await base.etatEcrire('dossier-fini:c3', { le: J }); // fini (id écrit sans tiret) : plus dans la page
  const v = await vueDossiers(c, J);
  assert.deepEqual(v.groupes.en_cours.map((d) => d.titre), ['Dossier inventé A']);
  assert.deepEqual(v.groupes.en_attente.map((d) => d.titre), ['Dossier inventé qui attend']);
  assert.deepEqual(v.groupes.pas_commences.map((d) => d.titre), []);
  const a = v.groupes.en_cours[0];
  assert.deepEqual(a.barre, { faites: 1, total: 4, pct: 25 }, 't1, t2, t3, r2 ; t4 effacée ne compte pas');
  assert.equal(a.prochaine.titre, 'Étape en retard inventée', 'la plus ancienne date d’abord');
  assert.equal(v.groupes.en_attente[0].barre.total, 1, 'attente abandonnée ni faite ni prévue');
  assert.equal(sousLigneDossier(v.groupes.en_attente[0].prochaine), 'Attend Société Exemple depuis 6 jours');
  assert.equal(sousLigneDossier(null), 'Aucune étape pour l’instant');
});

test('É5 écran : « À toi » déplié, les autres repliés avec leur nombre ; anneau « 1/4 » ; rien d’écrit en gros', async () => {
  const { c } = await monde();
  const html = pageDossiers4(await vueDossiers(c, J));
  assert.match(html, /<h1 class="titre"><span>Dossiers<\/span><span class="compteur mot"[^>]*>1 en cours<\/span>/);
  assert.match(html, /data-pli="en_cours" aria-expanded="true"[\s\S]*À toi/);
  assert.match(html, /data-pli="en_attente" aria-expanded="false"[\s\S]*<span class="n">1<\/span>[\s\S]*id="g-en_attente" hidden/);
  assert.match(html, /data-pli="pas_commences" aria-expanded="false"[\s\S]*Pas encore lancé[\s\S]*Aucune étape pour l’instant/);
  const vide = pageDossiers4({ groupes: { en_cours: [], en_attente: [{ id: 'x', titre: 'X', barre: { faites: 0, total: 1 } }], pas_commences: [] } });
  assert.ok(!vide.includes('data-pli="pas_commences"'), 'groupe vide replié : pas affiché');
  assert.match(vide, /Rien à toi pour l’instant/, '« À toi » toujours là');
  assert.match(html, /<b aria-hidden="true">1\/4<\/b>/);
  assert.match(html, /Ensuite : Étape en retard inventée/);
  assert.match(html, /data-dossier="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa" role="button" tabindex="0"/);
  assert.match(miniAnneau({ faites: 0, total: 0 }), /aria-label="Aucune étape"><svg[^>]*><circle class="vide"[^>]*\/><\/svg><b aria-hidden="true"><\/b>/, 'aucune étape : cercle pointillé seul, sans chiffre');
  assert.ok(!/<script|<img/i.test(pageDossiers4({ groupes: { en_cours: [{ id: '"><img onerror=x>', titre: '<script>x</script>', barre: { faites: 0, total: 1 } }], en_attente: [], pas_commences: [] } })), 'XSS : tout est échappé');
});

test('Fiche d’un dossier : objectif, note, ensuite, tâches (lignes de l’accueil), attentes, déjà fait ; introuvable dit en clair', async () => {
  const { c, base } = await monde();
  await base.etatEcrire('objectif:' + ID_A, { texte: 'Compromis signé', le: J });
  const f = await vueDossier(c, ID_A.replace(/-/g, ''), J);
  assert.equal(f.titre, 'Dossier inventé A');
  assert.equal(f.objectif, 'Compromis signé');
  assert.equal(f.note, 'Note du dossier inventée');
  assert.deepEqual(f.lignes.map((l) => l.id), ['t2', 't1'], 'retard d’abord');
  assert.equal(f.lignes[0].retard, 3);
  assert.equal(f.lignes[0].heure, '15:00');
  assert.equal(f.attentes[0].qui, 'Agence Test');
  assert.equal(f.attentes[0].initiales, 'AT');
  assert.equal(f.nb_faites, 1);
  const html = pageDossier(f);
  assert.match(html, /<h1 class="tache-titre" id="dossier-titre" tabindex="-1">Dossier inventé A<\/h1>/);
  assert.match(html, /Fini quand<\/span>Compromis signé/);
  assert.match(html, /<small>La prochaine chose à faire<\/small>Étape en retard inventée/);
  assert.match(html, /<ul class="liste afaire-liste"[\s\S]*data-id="t2"[\s\S]*data-id="t1"/);
  assert.match(html, /class="ligne attente4" data-id="r2" data-genre="relance"[\s\S]*Agence Test[\s\S]*2 j/);
  assert.match(html, /Déjà fait[\s\S]*Étape faite inventée/);
  assert.match(html, /data-finir/);
  assert.equal((await vueDossier(c, 'zzz', J)).introuvable, true);
  assert.match(pageDossier({ introuvable: true, message: 'Ce dossier n’existe plus dans Mon QG' }), /role="alert"[\s\S]*n’existe plus/);
  // C146 : les notes de Claude repliées, après les tâches ; sans tâche, la prochaine étape écrite est recopiée
  assert.match(html, /À faire[\s\S]*<details class="d-notes"><summary>Notes de Claude<\/summary><p class="note">Note du dossier inventée/);
  assert.equal(etapeEcrite('Où on en est : x\nProchaine étape : Avoir inventé avant le 15/12 ; relevé à télécharger'), 'Avoir inventé avant le 15/12');
  assert.equal(etapeEcrite('Rien'), null);
  assert.match(pageDossier({ ...f, prochaine: null, etape: 'Avoir inventé' }), /La prochaine chose à faire<\/small>Avoir inventé/);
  const sans = pageDossier({ ...f, objectif: null });
  assert.match(sans, /data-ecrire-obj/);
});

test('Dossier fini (M3) : attentes fermées et copiées par _cascade (faux), tâches encore ouvertes renvoyées, jamais fermées', async () => {
  const { c, base } = await monde();
  const copies = [];
  const r = await finir(c, ID_A, { copier: async (x, quoi) => { copies.push([x.id, quoi]); } });
  assert.equal(r.ok, true);
  assert.equal(r.attentes_fermees, 1);
  assert.deepEqual(copies, [['r2', 'abandon']]);
  assert.deepEqual(r.taches_ouvertes.map((t) => t.id).sort(), ['t1', 't2'], 'id sans tirets compris');
  assert.equal((await base.un('qg_relances', 'id', 'r2')).statut, 'fermee');
  assert.equal((await base.un('qg_taches', 'id', 't1')).statut, 'ouverte', 'aucune tâche fermée en silence');
  assert.equal((await vueDossiers(c, J)).groupes.en_cours.length, 0, 'plus dans la page');
  assert.equal((await vueDossier(c, ID_A, J)).fini, true);
  assert.equal((await finir(c, 'inconnu')).ok, false);
  const viaApi = await agir({ action: 'dossier_fini', id: 'b-2' }, c);
  assert.equal(viaApi.ok, true);
  // 2e envoi pour un dossier déjà fini : rien n'est réécrit, rien n'est recopié
  const copies2 = [];
  const avant = JSON.stringify(await base.lire('qg_relances'));
  const r2 = await finir(c, ID_A, { copier: async (x) => { copies2.push(x.id); } });
  assert.equal(r2.ok, true); assert.equal(r2.deja, true); assert.deepEqual(copies2, []);
  assert.equal(JSON.stringify(await base.lire('qg_relances')), avant, 'aucune écriture au 2e envoi');
});

test('DON1 : import des fiches jamais fait = inconnu même s’il traîne des fiches ; lecture en panne = « je n’arrive pas à lire », distinct', async () => {
  const { base, c } = await monde({ copiees: false });
  await base.etatEcrire('fiche:x-1', { id: 'x-1', properties: { Type: { select: { name: 'Projet' } }, 'Élément': { title: [{ plain_text: 'Fiche isolée inventée' }] } } });
  assert.deepEqual(await lireFiches(base), { fiches: null, erreur: PAS_COPIEES });
  assert.equal(await nombreEnCours(base, [{ id: 't', statut: 'ouverte', dossier_id: 'x-1' }]), null, 'pas de faux nombre');
  const panne = { etats: async () => { throw new Error('base en panne'); } };
  assert.deepEqual(await lireFiches(panne), { fiches: null, erreur: ILLISIBLES });
  assert.notEqual(ILLISIBLES, PAS_COPIEES);
  const cPanne = { ...c, base: { ...base, etats: panne.etats, lire: base.lire.bind(base) } };
  assert.equal((await vueDossiers(cPanne, J)).erreur, ILLISIBLES);
});

test('É4 : la question ouverte est celle de la carte touchée (id), jamais la 1re par défaut ; lien seulement en http(s)', () => {
  const sans = pageQuestion({ id: 'q', titre: 'Question inventée ?', lien_ouvrir: 'javascript:alert(1)', lien_genre: 'document', choix: ['Oui', 'Non'] });
  assert.ok(!/class="lien"/.test(sans) && !/javascript:/.test(sans), 'lien non http(s) : pas affiché');
  assert.match(pageQuestion({ id: 'q', titre: 'Q ?', lien_ouvrir: 'https://exemple.test/x', lien_genre: 'document', choix: ['Oui', 'Non'] }), /class="lien" href="https:\/\/exemple\.test\/x"/);
  const src = fs.readFileSync(new URL('../public/question.js', import.meta.url), 'utf8');
  assert.ok(src.includes("closest('[data-q]')"), 'id lu sur la carte');
  assert.ok(typeof ouvrirQuestion === 'function');
});

test('É4 : la question en grand dit qui, quoi (avec le lien), ce que font Oui et Non ; « 1 sur N » ; « pas claire »', () => {
  const q = { id: 'q1', titre: 'As-tu déjà reçu le devis inventé ?', qui: 'Société Exemple', objet: 'Devis', quand: '04/12', oui: 'Je ferme l’attente.', non: 'Je prépare une relance.', choix: ['Oui', 'Non'], lien_ouvrir: 'https://exemple.test/mail', lien_genre: 'mail' };
  const html = pageQuestion(q, { enAttente: 2 });
  assert.match(html, /Question 1 sur 3/);
  assert.equal((html.match(/<b( class="on")?><\/b>/g) || []).length, 3);
  assert.match(html, /<h1 class="q-grand" id="question-titre" tabindex="-1">As-tu déjà reçu le devis inventé \?<\/h1>/);
  assert.match(html, /<small>De<\/small><span>Société Exemple<\/span>/);
  assert.match(html, /<small>Quoi<\/small><span>« Devis », le 04\/12<\/span><a class="lien" href="https:\/\/exemple.test\/mail"[^>]*data-lien-q="mail">Ouvrir le mail/);
  assert.match(html, /<small>Si tu dis Oui<\/small><span>Je ferme l’attente.<\/span>/);
  assert.match(html, /<small>Si tu dis Non<\/small><span>Je prépare une relance.<\/span>/);
  assert.match(html, /<div class="pied" data-q="q1"><button class="btn-plein" data-choix="Oui">Oui<\/button><button class="btn-texte" data-choix="Non">Non<\/button><button class="discret" data-choix="pas claire">/);
  assert.match(html, /2 autres questions attendent/);
  assert.deepEqual(choixDe({ choix: ['Autre action', 'Rien'] }), ['Autre action', 'Rien']);
  assert.match(pageQuestion({ id: 'q2', texte: 'Question seule', choix: ['Autre action', 'Rien'], oui: 'x' }), /Question 1 sur 1[\s\S]*Si tu dis Autre action/);
  assert.match(pageQuestion(null), /Plus de question pour l’instant/);
  assert.ok(!/<script/.test(pageQuestion({ id: 'x', titre: '<script>y</script>', qui: '<b>' })));
});

test('Plafonds et interdits du lot 5 : fichiers sous 700 lignes, aucun appel Notion ni PATCH dans les fichiers du lot', () => {
  const lignes = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8').split('\n').length;
  for (const f of ['public/dossiers.js', 'public/question.js', 'api/_coeur/dossiersCoeur.js', 'public/pages-v4.css', 'public/jour.js', 'api/_coeur/api.js', 'public/accueil.js']) assert.ok(lignes(f) <= 700, `${f} : ${lignes(f)}`);
  for (const f of ['public/dossiers.js', 'public/question.js', 'api/_coeur/dossiersCoeur.js']) {
    const s = fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    assert.doesNotMatch(s, /api\.notion\.com|'PATCH'|lireProjets|from '\.\/fiches\.js'|import\('\.\/fiches\.js'\)/, f);
  }
});
