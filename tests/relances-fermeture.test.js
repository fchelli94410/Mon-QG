// REL2 (cahier des charges agenda ; spec § 4.3 ; plan de tests REL2 ; DC03 point 2) : réponse sûre → « Répondu », une ligne
// qg_historique « Fait seul » avec la preuve, et « Annuler » qui rouvre l'attente et retire la preuve. 100 % des fermetures du
// jeu ont ligne, preuve et Annuler. Faux Notion en mémoire (tests/faux.js) et fausse base : aucune vraie donnée.
// NON COUVERT : le journal Notion (noterJournal) et la carte de l'écran provisoire (lot 1a, point à part) ; passerAttentes
// lui-même (Notion réel) : ses gestes sont refaits ici avec les mêmes fonctions (reponseRecue, changerRelance, noterFaitSeul).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { creerMonde, installer, ajouterRelance, page, LISTE, RELANCES } from './faux.js';

process.env.NOTION_TOKEN = 'faux';
process.env.APP_PASSWORD = 'mdp';
process.env.NOTION_DATA_SOURCE_ID = LISTE;
process.env.NOTION_RELANCES_ID = RELANCES;

let M = creerMonde();
installer(M);
const { getRelance } = await import('../api/_relances.js');
const { coeur } = await import('../api/_coeur/index.js');
const { baseMemoire } = await import('../api/_coeur/base.js');
const { verifierAttentes, fermerSeule } = await import('../api/_fermeture.js');
const coeurDe = (base) => coeur({ base, aujourdhui: () => '2026-12-07' });
const { elementsInitiaux } = await import('../api/_coeur/ecrire2.js');
const F = await import('../api/_coeur/faitSeul.js');
const { agir: agirEcran } = await import('../api/_coeur/api.js');

beforeEach(() => { M = creerMonde(); installer(M); });

const statut = (id) => page(M, id).properties.Statut.select.name;
const notes = (id) => (page(M, id).properties.Notes.rich_text || []).map((t) => t.plain_text).join('');
const doc = (nom) => ({ source: 'document', titre: nom, quand: '2026-11-24' });
const chercher = (fichiers) => async (q, o) => (o.sources[0] === 'document' ? fichiers.map(doc) : []);

// Les gestes de passerAttentes (api/_fermeture.js) sur faux Notion + fausse base.
const agirDe = (base) => ({
  noter: async (r, lignes, elements) => {
    if (r.rc_id) return base.modifier('qg_relances', r.rc_id, { elements: elements.map((e) => ({ libelle: e.libelle, etat: e.etat, preuve: e.preuve ? e.preuve.texte : null })) });
    const { changerRelance } = await import('../api/_cascade.js');
    return changerRelance(r.id, 'notes', { notes: lignes.join(' / '), dominos: false });
  },
  // le vrai geste de passerAttentes (REL9 : api/_fermeture.js fermerSeule → api/_coeur/recu.js)
  fermer: (r, resume, elements) => fermerSeule(coeurDe(base), r, resume, elements),
  tache: async () => {}, question: async () => {}
});

test('réponse sûre (attente sans copie dans la base) : Répondu + ligne Fait seul avec la preuve ; Annuler remet tout', async () => {
  const id = ajouterRelance(M, { dossier: 'Toitures Durand : devis toiture', contact: 'Paul (Toitures Durand)', envoye_le: '2026-11-20', prochaine_relance: '2026-12-08', nombre_relances: 1, statut: 'Relancé', notes: 'appelé le 21/11' });
  const r = await getRelance(id);
  const base = baseMemoire();
  const bilan = await verifierAttentes({ ouvertes: [r], chercher: chercher(['2026-11-24 - Devis toiture - Toitures Durand.pdf']), agir: agirDe(base), aujourdhui: '2026-12-07' });
  assert.deepEqual(bilan.fermees, ['Toitures Durand : devis toiture']);
  assert.equal(statut(id), 'Répondu');
  assert.match(notes(id), /Devis toiture/, 'la preuve est écrite dans les Notes');
  const lignes = await F.faitsSeuls(base);
  assert.equal(lignes.length, 1);
  assert.equal(lignes[0].action, 'fait_seul');
  assert.match(lignes[0].apres.preuves[0].texte, /Devis toiture/);
  const res = await F.annulerFaitSeul(base, lignes[0].id);
  assert.equal(res.ok, true);
  assert.equal(statut(id), 'Relancé', 'statut d’avant');
  assert.equal(notes(id), 'appelé le 21/11', 'la preuve est retirée, la note d’avant reste');
  const p = page(M, id).properties;
  assert.deepEqual([p['Envoyé le'].date.start, p['Prochaine relance'].date.start, p['Nombre de relances'].number], ['2026-11-20', '2026-12-08', 1]);
  assert.equal((await F.faitsSeuls(base)).length, 0, 'plus dans la liste « Fait seul »');
  assert.equal((await F.annulerFaitSeul(base, lignes[0].id)).deja, true, 'un second Annuler ne refait rien');
});

test('attente copiée dans la base : Annuler rouvre la copie et remet les éléments d’avant (preuve retirée)', async () => {
  const objet = 'Agence Lemoine : bail signé';
  const id = ajouterRelance(M, { dossier: objet, contact: 'Agence Lemoine', envoye_le: '2026-11-20', prochaine_relance: '2026-12-08' });
  const els = elementsInitiaux(objet);
  const base = baseMemoire({ qg_relances: [{ id: 'b1', objet, statut: 'ouverte', notion_id: id, version: 1, elements: els }] });
  const r = { ...(await getRelance(id)), rc_id: 'b1', elements: els };
  await verifierAttentes({ ouvertes: [r], chercher: chercher(['2026-11-24 - Bail signé - Agence Lemoine.pdf']), agir: agirDe(base), aujourdhui: '2026-12-07' });
  assert.equal((await base.un('qg_relances', 'id', 'b1')).statut, 'fermee');
  assert.equal(notes(id), '', 'rien écrit dans les Notes : les éléments vivent dans la base');
  const [h] = await F.faitsSeuls(base);
  assert.equal((await agirEcran({ action: 'annuler_fait_seul', id: h.id }, { base })).ok, true, 'l’action de l’écran passe par la même porte');
  const b1 = await base.un('qg_relances', 'id', 'b1');
  assert.deepEqual([b1.statut, b1.ferme_raison, b1.ferme_le], ['ouverte', null, null]);
  assert.deepEqual(b1.elements.map((e) => e.etat), ['ouvert']);
  assert.equal(statut(id), 'En attente');
});

test('100 % des fermetures du jeu ont leur ligne, leur preuve et un Annuler qui marche', async () => {
  const base = baseMemoire();
  const jeu = ['Devis toiture', 'Attestation assurance', 'Bail signé', 'Quittance loyer', 'Facture eau'].map((x, i) =>
    ajouterRelance(M, { dossier: `Société ${i} : ${x}`, contact: `Société ${i}`, envoye_le: '2026-11-20', prochaine_relance: '2026-12-08' }));
  const ouvertes = await Promise.all(jeu.map((id) => getRelance(id)));
  const fichiers = ['Devis toiture', 'Attestation assurance', 'Bail signé', 'Quittance loyer', 'Facture eau'].map((x, i) => `2026-11-24 - ${x} - Société ${i}.pdf`);
  const bilan = await verifierAttentes({ ouvertes, chercher: chercher(fichiers), agir: agirDe(base), aujourdhui: '2026-12-07' });
  assert.equal(bilan.fermees.length, 5);
  const lignes = await F.faitsSeuls(base);
  assert.equal(lignes.length, 5, 'une ligne par fermeture');
  for (const h of lignes) {
    assert.ok(h.apres.preuves.length && h.apres.preuves.every((p) => p.texte), 'chaque ligne a sa preuve');
    assert.equal((await F.annulerFaitSeul(base, h.id)).ok, true);
  }
  assert.deepEqual(jeu.map(statut), Array(5).fill('En attente'));
});

test('Annuler sur une ligne qui n’est pas « Fait seul » : refusé, rien ne bouge', async () => {
  const base = baseMemoire({ qg_historique: [{ id: 'h9', table_nom: 'qg_taches', element_id: 'x', action: 'faite', quand: '2026-12-07' }] });
  let appels = 0;
  assert.equal((await F.annulerFaitSeul(base, 'h9', { changer: async () => { appels++; } })).ok, false);
  assert.equal((await F.annulerFaitSeul(base, 'inconnu', { changer: async () => { appels++; } })).ok, false);
  assert.equal(appels, 0);
});

// ---------- REL3 : doute → une question par élément « probable », texte de la spec § 4.10, 0 fermeture ----------
const { evaluerAttente, texteDoute } = await import('../api/_fermeture.js');
// (coeur importé en tête)
const DOUTE = { id: 'n7', dossier: 'Cabinet Martin : attestation prêt Alpha 2025 et relevé annuel Beta 2025', contact: 'Julie Martin (Cabinet Martin) <julie@cabinet-martin.fr>', envoye_le: '2026-11-20', notes: '' };
const FICHIERS_DOUTE = [{ nom: '2026-12-01 - Alpha - attestation 2024.pdf', quand: '2026-12-01' }, { nom: '2026-12-01 - Beta - relevé 2024.pdf', quand: '2026-12-01' }];
const mots = (s) => s.split(/\s+/).filter(Boolean).length;

test('REL3 : deux éléments douteux → deux questions « Tu as déjà reçu A de X ? », aucune fermeture', () => {
  const v = evaluerAttente(DOUTE, { aujourdhui: '2026-12-07', mails: [], fichiers: FICHIERS_DOUTE });
  assert.equal(v.fermer, false);
  assert.deepEqual(v.questions.map((q) => q.texte), ['Tu as déjà reçu « attestation prêt Alpha 2025 » de Julie Martin ?', 'Tu as déjà reçu « relevé annuel Beta 2025 » de Julie Martin ?']);
  assert.ok(v.questions.every((q) => q.plusieurs && q.preuve && q.preuve.nom), 'chaque question garde le document trouvé (lien)');
});

test('REL3 : texte du § 4.10, 20 mots au plus ; un mail trouvé donne « Ce mail de X du JJ/MM est la réponse pour A ? »', () => {
  assert.equal(texteDoute({ attendu: 'devis toiture', contact: 'Paul (Toitures)', preuve: { genre: 'mail', de: 'Paul Martin <paul@x.fr>', quand: '2026-12-03' } }), 'Ce mail de Paul Martin du 03/12 est la réponse pour « devis toiture » ?');
  const long = texteDoute({ attendu: Array.from({ length: 30 }, (_, i) => 'mot' + i).join(' '), contact: 'Julie Martin', preuve: { genre: 'fichier' } });
  assert.ok(mots(long) <= 20, long);
  assert.match(long, /^Tu as déjà reçu « mot0 .*… » de Julie Martin \?$/);
});

test('REL3 : les questions de deux éléments de la même attente ne sont pas fusionnées ; Oui coche l’élément, le dernier Oui ferme', async () => {
  const base = baseMemoire({ qg_relances: [{ id: 'b7', objet: DOUTE.dossier, contact: DOUTE.contact, statut: 'ouverte', notion_id: 'n7', version: 1, elements: elementsInitiaux(DOUTE.dossier) }] });
  const c = coeur({ base, aujourdhui: () => '2026-12-07' });
  const v = evaluerAttente({ ...DOUTE, elements: elementsInitiaux(DOUTE.dossier) }, { aujourdhui: '2026-12-07', mails: [], fichiers: FICHIERS_DOUTE });
  const ids = [];
  for (const q of v.questions) {
    const r = await c.poserQuestion({ cle: `fermeture:b7:${q.element}`, texte: q.texte, action: { type: 'fermer_relance', relance: 'b7', element: q.element }, contexte: { attendu: q.element, document: { genre: 'fichier', nom: q.preuve.nom, quand: q.preuve.quand } } });
    assert.ok(!r.fusionnee, 'pas rangée sous l’autre question');
    ids.push(r.question.id);
  }
  assert.equal((await base.lire('qg_questions', { statut: 'ouverte' })).length, 2);
  await c.repondre(ids[0], 'Oui');
  let b7 = await base.un('qg_relances', 'id', 'b7');
  assert.deepEqual([b7.statut, ...b7.elements.map((e) => e.etat)], ['ouverte', 'coche', 'ouvert'], 'un seul élément coché');
  await c.repondre(ids[1], 'Oui');
  b7 = await base.un('qg_relances', 'id', 'b7');
  assert.equal(b7.statut, 'fermee', 'tout est réglé : l’attente se ferme');
});

test('REL3 : Non = rien ne bouge (choix prudent)', async () => {
  const base = baseMemoire({ qg_relances: [{ id: 'b8', objet: DOUTE.dossier, statut: 'ouverte', notion_id: 'n8', version: 1, elements: elementsInitiaux(DOUTE.dossier) }] });
  const c = coeur({ base, aujourdhui: () => '2026-12-07' });
  const r = await c.poserQuestion({ cle: 'fermeture:b8:x', texte: 'Tu as déjà reçu « attestation prêt Alpha 2025 » de Julie Martin ?', action: { type: 'fermer_relance', relance: 'b8', element: 'attestation prêt Alpha 2025' } });
  await c.repondre(r.question.id, 'Non');
  const b8 = await base.un('qg_relances', 'id', 'b8');
  assert.deepEqual([b8.statut, ...b8.elements.map((e) => e.etat)], ['ouverte', 'ouvert', 'ouvert']);
});

// ---------- Relecture du 07/12 ----------
test('GRAVE 1 : après Annuler, la même preuve ne referme pas l’attente au passage suivant', async () => {
  const id = ajouterRelance(M, { dossier: 'Toitures Durand : devis toiture', contact: 'Paul (Toitures Durand)', envoye_le: '2026-11-20', prochaine_relance: '2026-12-08' });
  const base = baseMemoire();
  const ch = chercher(['2026-11-24 - Devis toiture - Toitures Durand.pdf']);
  await verifierAttentes({ ouvertes: [await getRelance(id)], chercher: ch, agir: agirDe(base), aujourdhui: '2026-12-07' });
  const [h] = await F.faitsSeuls(base);
  await F.annulerFaitSeul(base, h.id);
  const refus = (await base.etats(F.REFUS + id))[''];
  const bilan = await verifierAttentes({ ouvertes: [{ ...(await getRelance(id)), refus }], chercher: ch, agir: agirDe(base), aujourdhui: '2026-12-07' });
  assert.deepEqual([bilan.fermees.length, bilan.questions.length], [0, 0], 'ni refermée, ni reposée en question');
  assert.equal(statut(id), 'En attente');
});

test('GRAVE 2 : Oui sur A quand la base n’a pas les éléments (retour arrière) : seul A est coché, l’attente reste ouverte', async () => {
  const base = baseMemoire({ qg_relances: [{ id: 'b9', objet: DOUTE.dossier, statut: 'ouverte', notion_id: 'n9', version: 1, elements: null }] });
  const c = coeur({ base, aujourdhui: () => '2026-12-07' });
  const r = await c.poserQuestion({ cle: 'fermeture:b9:a', texte: 'Tu as déjà reçu « attestation prêt Alpha 2025 » de Julie Martin ?', action: { type: 'fermer_relance', relance: 'b9', element: 'attestation prêt Alpha 2025' } });
  await c.repondre(r.question.id, 'Oui');
  const b9 = await base.un('qg_relances', 'id', 'b9');
  assert.equal(b9.statut, 'ouverte');
  assert.deepEqual(b9.elements.map((e) => e.etat), ['coche', 'ouvert']);
});

test('MOYEN 3 : Oui sur un élément absent de la base (titre changé) : ajouté coché, jamais perdu', async () => {
  const base = baseMemoire({ qg_relances: [{ id: 'b10', objet: 'X : a et b', statut: 'ouverte', version: 1, elements: [{ libelle: 'a', etat: 'ouvert' }] }] });
  const c = coeur({ base, aujourdhui: () => '2026-12-07' });
  const r = await c.poserQuestion({ cle: 'fermeture:b10:b', texte: 'Tu as déjà reçu « b » de X ?', action: { type: 'fermer_relance', relance: 'b10', element: 'b' } });
  await c.repondre(r.question.id, 'Oui');
  const b10 = await base.un('qg_relances', 'id', 'b10');
  assert.deepEqual(b10.elements.map((e) => [e.libelle, e.etat]), [['a', 'ouvert'], ['b', 'coche']]);
  assert.equal(b10.statut, 'ouverte');
});

test('2e relecture 2 : le refus vise CE document ; une nouvelle pièce du même objet, arrivée plus tard, compte encore', () => {
  const r = { id: 'n11', dossier: 'Toitures Durand : devis toiture', contact: 'Paul (Toitures Durand)', envoye_le: '2026-11-20', notes: '',
    refus: [{ libelle: 'devis toiture', texte: 'fichier « 2026-11-24 - Devis toiture - Toitures Durand.pdf »', quand: '2026-11-24', lien: null }] };
  const vieux = evaluerAttente(r, { aujourdhui: '2026-12-07', mails: [], fichiers: [{ nom: '2026-11-24 - Devis toiture - Toitures Durand.pdf', quand: '2026-11-24' }] });
  assert.equal(vieux.elements[0].etat, 'ouvert', 'le document refusé ne recoche pas');
  const neuf = evaluerAttente(r, { aujourdhui: '2026-12-07', mails: [], fichiers: [{ nom: '2026-12-02 - Devis toiture - Toitures Durand.pdf', quand: '2026-12-02' }] });
  assert.equal(neuf.elements[0].etat, 'coche', 'un autre document, plus tard, coche');
});

// ---------- REL2 : la ligne visible « Fait seul » avec Annuler sur l'écran actuel (écran provisoire du lot 1a, DC03 point 2) ----------
test('REL2 écran : chaque fermeture seule du jeu a sa ligne visible (titre, preuve, Annuler) ; Annuler la retire et rouvre l’attente', async () => {
  const base = baseMemoire();
  const choses = ['Devis toiture', 'Attestation assurance', 'Bail signé'];
  const jeu = choses.map((x, i) => ajouterRelance(M, { dossier: `Société ${i} : ${x}`, contact: `Société ${i}`, envoye_le: '2026-11-20', prochaine_relance: '2026-12-08' }));
  const ouvertes = await Promise.all(jeu.map((id) => getRelance(id)));
  await verifierAttentes({ ouvertes, chercher: chercher(choses.map((x, i) => `2026-11-24 - ${x} - Société ${i}.pdf`)), agir: agirDe(base), aujourdhui: '2026-12-07' });
  const auj = new Date().toISOString().slice(0, 10);
  const vue = await F.faitsSeulsVue(base, auj);
  assert.equal(vue.length, 3, '100 % des fermetures ont leur ligne visible');
  for (const l of vue) {
    assert.match(l.titre, /^Réponse trouvée : Société \d/);
    assert.match(l.preuve, /^Preuve : /, 'la preuve est montrée');
    assert.ok(l.id, 'id pour Annuler');
  }
  // le bouton de l'écran envoie l'action annuler_fait_seul (même porte que le serveur)
  assert.equal((await agirEcran({ action: 'annuler_fait_seul', id: vue[0].id }, { base })).ok, true);
  assert.equal((await F.faitsSeulsVue(base, auj)).length, 2, 'la ligne annulée disparaît');
  assert.equal(jeu.map(statut).filter((s) => s === 'En attente').length, 1, 'une seule attente rouverte');
});

test('REL2 écran : seulement les 7 derniers jours ; la page « Fait tout seul » (lot 6, public/faitseul.js) garde un bouton Annuler par ligne', async () => {
  const base = baseMemoire({ qg_historique: [
    { id: 'v1', table_nom: 'qg_relances', element_id: 'n1', action: 'fait_seul', apres: { objet: 'Vieux : devis', preuves: [{ texte: 'fichier' }] }, quand: '2026-11-20T08:00:00Z' },
    { id: 'v2', table_nom: 'qg_relances', element_id: 'n2', action: 'fait_seul', apres: { objet: 'Récent : devis', preuves: [{ texte: 'fichier « devis.pdf »' }] }, quand: '2026-12-05T08:00:00Z' }] });
  const vue = await F.faitsSeulsVue(base, '2026-12-08');
  assert.deepEqual(vue.map((l) => l.id), ['v2']);
  assert.equal(vue[0].le, '05/12');
  const fs = await import('node:fs');
  const ecran = fs.readFileSync(new URL('../public/faitseul.js', import.meta.url), 'utf8');
  assert.match(ecran, /<span>Fait tout seul<\/span>/);
  assert.match(ecran, /<button class="defaire" data-defaire[\s\S]*?>Annuler<\/button>/);
  assert.match(ecran, /action: 'annuler_fait_seul'/);
  const api = fs.readFileSync(new URL('../api/_coeur/vueJour.js', import.meta.url), 'utf8'); // C118 : vue « jour » sortie de api.js, lue en parallèle
  assert.match(api, /import\('\.\/faitSeul\.js'\)\.then\(\(F\) => F\.faitsSeulsVue\(base, auj\)\)/, 'la vue « jour » lit les lignes');
  assert.match(api, /fait_seul: faitSeul,/, 'et les donne');
});
