// QUE2 et QUE4 (plan de tests § 4.1) : forme des questions (Oui / Non, 20 mots au plus, sans abréviation, Non sans effet
// destructeur) pour les 6 modèles de la spec § 4.10, et le bouton facultatif « pas claire ». Données inventées, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { brancherGuichet } from '../api/_coeur/guichet.js';
import { presenter, agir } from '../api/_coeur/api.js';
import { formeQuestion, abreviations, motsDe, texteAppel, texteMemesTaches, texteUnJour, texteEtape } from '../api/_coeur/questionsForme.js';
import { revueDimanche } from '../api/_coeur/revue.js';
import { poserQuestionsEtape } from '../api/_coeur/dossiersVue.js';
import { jourParis, ajouterJours } from '../api/_coeur/dates.js';

const JOUR = '2026-12-04';
const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const calme = () => brancherGuichet({ fiches: async () => [], journal: async () => [], filAvance: async () => null, noterJournal: async () => null, noterFiche: async () => null });
const LONG = 'Rapporter la tondeuse électrique prêtée par le voisin du troisième étage avant les grandes vacances de printemps prochain sans faute';

// Les 6 modèles, fabriqués par leurs vrais générateurs (ou avec la même forme), avec des titres courts ou très longs.
async function sixModeles(titre) {
  calme();
  const base = baseMemoire();
  const c = coeur({ base, aujourdhui: () => JOUR });
  const q = {};
  // REL3 et F5 : doute sur une relance due (fichier trouvé) et preuve partielle (mail trouvé)
  const r1 = (await c.creerRelance({ objet: titre, contact: 'Paul Lenoir', prochaine: JOUR, forcer: true })).relance;
  q.REL3 = (await c.poserQuestion({ cle: 'fermeture:essai:1', texte: `Fichier « attestation » : ça règle « ${titre} » ?`, source: 'fermeture', action: { type: 'fermer_relance', relance: r1.id },
    contexte: { document: { genre: 'fichier', nom: 'attestation-paul.pdf', quand: '2026-12-03' }, attendu: titre, echeance: JOUR } })).question;
  const r2 = (await c.creerRelance({ objet: `Devis ${titre}`, contact: 'Lucie Martin', prochaine: JOUR, forcer: true })).relance;
  q.F5 = (await c.poserQuestion({ cle: 'fermeture:essai:2', texte: `Mail de Lucie Martin : réponse pour « ${titre} » ?`, source: 'fermeture', action: { type: 'fermer_relance', relance: r2.id },
    contexte: { document: { genre: 'mail', de: 'Lucie Martin', objet: 'Votre demande', quand: '2026-12-03' }, attendu: titre, qui: 'Lucie Martin', objet: 'Votre demande', echeance: JOUR } })).question;
  // REL7 : après 2 relances (générateur réel)
  const r3 = (await c.creerRelance({ objet: titre, contact: 'Atelier Duval', prochaine: JOUR, forcer: true })).relance;
  await base.modifier('qg_relances', r3.id, { nb_relances: 2 }, base.tables.qg_relances.find((x) => x.id === r3.id).version);
  await c.deciderRelances();
  q.REL7 = base.tables.qg_questions.find((x) => x.cle.startsWith('decider:'));
  // TAC9 : deux tâches qui se ressemblent (même forme que nettoyerDoublons)
  const t1 = (await c.creerTache({ titre, date: JOUR, forcer: true })).tache;
  const t2 = (await c.creerTache({ titre: `${titre} bis`, date: JOUR, forcer: true })).tache;
  q.TAC9 = (await c.poserQuestion({ cle: `reunir:${[t1.id, t2.id].sort().join(':')}`, texte: `« ${titre} » : c'est la même chose ?`, action: { type: 'reunir_taches', garder: t1.id, retirer: t2.id },
    contexte: { titre, sous: 'Même chose ? (Oui = réunies en une)' } })).question;
  // TAC6 : revue réelle (30 jours dans « Un jour ») ; DOS4 : générateur réel (dossier sans prochaine étape depuis 8 jours)
  const t3 = (await c.creerTache({ titre: `${titre} un jour`, forcer: true })).tache;
  await base.modifier('qg_taches', t3.id, { date: null, un_jour_depuis: ajouterJours(jourParis(), -40) }, base.tables.qg_taches.find((x) => x.id === t3.id).version);
  await revueDimanche(c, { lecteurs: { projets: async () => [] }, forcer: true });
  await poserQuestionsEtape(c, { projets: async () => [{ id: 'D-ESSAI', titre: `Jardin ${titre}`, cree: ajouterJours(JOUR, -8) }], aujourdhui: JOUR, forcer: true });
  q.TAC6 = base.tables.qg_questions.find((x) => x.cle.startsWith('unjour:'));
  q.DOS4 = base.tables.qg_questions.find((x) => x.cle.startsWith('etape:'));
  return { c, base, q };
}

const vue = (base, x) => presenter(x, { taches: base.tables.qg_taches.filter((t) => t.statut === 'ouverte'), relances: base.tables.qg_relances.filter((r) => r.statut === 'ouverte') });

test('QUE2 : les 6 modèles de la spec § 4.10 rendus avec des données inventées : Oui / Non, 20 mots au plus, 0 abréviation → 100 %', async () => {
  try {
    for (const titre of ['Facture du chauffe-eau', LONG]) {
      const { base, q } = await sixModeles(titre);
      assert.deepEqual(Object.keys(q).sort(), ['DOS4', 'F5', 'REL3', 'REL7', 'TAC6', 'TAC9']);
      for (const [nom, x] of Object.entries(q)) {
        assert.ok(x, `${nom} : question posée`);
        const v = vue(base, x);
        assert.ok(!v.inutile, `${nom} : montrée (${JSON.stringify(v)})`);
        assert.deepEqual(v.choix, ['Oui', 'Non'], `${nom} : Oui / Non`);
        const f = formeQuestion(v.sous);
        assert.ok(f.ok, `${nom} : « ${v.sous} » → ${f.raisons.join(' ; ')}`);
        assert.ok(v.oui && v.non, `${nom} : ce que font Oui et Non est dit`);
      }
      // les textes de la spec, mot pour mot quand le titre est court
      if (titre !== LONG) {
        assert.equal(vue(base, q.REL7).sous, 'Tu appelles Atelier Duval pour « Facture du chauffe-eau » ?');
        assert.equal(vue(base, q.TAC6).sous, 'Je remets « Facture du chauffe-eau un jour » dans ta liste dans une semaine ?');
        assert.equal(vue(base, q.DOS4).sous, 'On ajoute une étape au dossier « Jardin Facture du chauffe-eau » ?');
        assert.match(vue(base, q.REL3).sous, /^Tu as déjà reçu « Facture du chauffe-eau » de Paul Lenoir \?$/);
        assert.match(vue(base, q.F5).sous, /^Ce mail de Lucie Martin du 03\/12 est la réponse pour « Facture du chauffe-eau » \?$/);
        assert.match(vue(base, q.TAC9).sous, /^Ces deux tâches sont la même chose : « Facture du chauffe-eau bis » et « Facture du chauffe-eau » \?$/);
      }
    }
  } finally { brancherGuichet(null); }
});

test('QUE2 : Non est toujours le choix prudent : rien n’est jeté ni fermé pour les 6 modèles', async () => {
  try {
    const { c, base, q } = await sixModeles('Facture du chauffe-eau');
    const photo = () => ({
      taches: base.tables.qg_taches.map((t) => `${t.id}:${t.statut}`).sort(),
      relances: base.tables.qg_relances.map((r) => `${r.id}:${r.statut}`).sort()
    });
    const avant = photo();
    for (const x of Object.values(q)) await c.repondre(x.id, 'Non');
    const apres = photo();
    for (const t of avant.taches) assert.ok(apres.taches.includes(t), `tâche intacte : ${t}`);
    for (const r of avant.relances) assert.ok(apres.relances.includes(r), `attente intacte : ${r}`);
    assert.deepEqual(await base.etats('dossier-fini:'), {}, 'aucun dossier fermé');
    assert.ok(Object.values(q).every((x) => base.tables.qg_questions.find((y) => y.id === x.id).statut === 'repondue'));
  } finally { brancherGuichet(null); }
});

test('QUE2 : la règle refuse plus de 20 mots, une abréviation, un sigle, une phrase qui n’est pas une question', () => {
  assert.ok(formeQuestion('Tu appelles Paul pour la facture ?').ok);
  assert.ok(!formeQuestion('Tu appelles Paul pour la facture.').ok, 'pas une question');
  assert.ok(!formeQuestion(`${'mot '.repeat(21)}?`).ok, '21 mots');
  assert.deepEqual(abreviations('On fixe un rdv avec Paul ?'), ['rdv']);
  assert.ok(abreviations('Tu as le RIB de Paul ?').includes('RIB'), 'sigle');
  assert.ok(abreviations('Tu as son tél. pour demain ?').length > 0, 'point d’abréviation');
  assert.equal(abreviations('Je remets « Tondre la pelouse » dans ta liste dans une semaine ?').length, 0);
  // les modèles coupent eux-mêmes les noms trop longs (avec « … »)
  for (const t of [texteAppel('Paul Lenoir', LONG), texteMemesTaches(LONG, LONG), texteUnJour(LONG), texteEtape(LONG)]) {
    assert.ok(motsDe(t).length <= 20, t);
    assert.match(t, /…/);
    assert.match(t, /\?$/);
  }
});

// ---------- QUE4 : « pas claire » ----------
test('QUE4 : « pas claire » retire la question (statut repondue, réponse « pas claire ») sans rien exécuter ; la donnée est gardée', async () => {
  calme();
  try {
    const base = baseMemoire();
    const c = coeur({ base, aujourdhui: () => JOUR, qui: 'ecran' });
    const t = (await c.creerTache({ titre: 'Tondre la pelouse', forcer: true })).tache;
    const { question } = await c.poserQuestion({ cle: 'meme:essai', texte: 'Tondre le jardin : c’est la même chose ?', action: { type: 'meme_tache', existant: t.id, donnees: { titre: 'Tondre le jardin' } } });
    const nb = base.tables.qg_taches.length;
    const r = await agir({ action: 'repondre', id: question.id, choix: 'pas claire' }, c);
    assert.equal(r.ok, true);
    const q = base.tables.qg_questions.find((x) => x.id === question.id);
    assert.equal(q.statut, 'repondue');
    assert.equal(q.reponse, 'pas claire');
    assert.equal(base.tables.qg_taches.length, nb + 1, 'relecture 2 : comme Non, la tâche dictée est ajoutée à part (rien n’est perdu)');
    assert.ok(base.tables.qg_historique.some((h) => h.element_id === question.id && h.action === 'pas_claire'), 'compté dans l’historique (MES2)');
    assert.equal(base.tables.qg_questions.filter((x) => x.reponse === 'pas claire').length, 1, 'la donnée pour MES2');
    // deux appuis : un seul compte
    assert.equal((await agir({ action: 'repondre', id: question.id, choix: 'pas claire' }, c)).message, 'Déjà répondu');
    // la question réécrite par Claude (autre clé, même sujet) peut être posée : « pas claire » n'est pas une réponse
    const p = await c.poserQuestion({ cle: 'meme:essai:reecrite', texte: 'Tondre le jardin : c’est la même chose ?', action: { type: 'meme_tache', existant: t.id, donnees: { titre: 'Tondre le jardin' } } });
    assert.equal(p.nouvelle, true);
  } finally { brancherGuichet(null); }
});

test('QUE4 : l’écran actuel montre « pas claire » sur chaque question, bouton de 56 pt au moins', () => {
  const js = fs.readFileSync(path.join(RACINE, 'public/jour.js'), 'utf8');
  const html = /const questionHTML = [\s\S]*?\n};/.exec(js);
  assert.ok(html, 'la carte de la question existe');
  assert.match(html[0], /<button class="pas-claire" data-choix="pas claire">[^<]*pas claire<\/button>/i);
  const css = fs.readFileSync(path.join(RACINE, 'public/jour.css'), 'utf8');
  const r = /\.question \.pas-claire\s*\{([^}]*)\}/.exec(css);
  assert.ok(r, 'style du bouton');
  const h = /min-height:\s*(\d+)px/.exec(r[1]);
  assert.ok(h && Number(h[1]) >= 56, 'au moins 56 pt de haut');
  // Claude peut aussi répondre « pas claire »
  assert.match(fs.readFileSync(path.join(RACINE, 'api/_coeur/pont.js'), 'utf8'), /'pas claire'/);
});

// ---------- QUE6 (agent ecran2) : une question qui parle d'un mail ou d'un document en donne le lien ----------
import { lienAOuvrir, parleDunMailOuDocument } from '../api/_coeur/lienQuestion.js';
import { lienQuestion } from '../public/jour-plus.js';

const OWA_WEB = 'https://outlook.office365.com/owa/?ItemID=AAMkAGI2TG93AAA%2FBBB%2BCCC%3D&exvsurl=1&viewmodel=ReadMessageItem';
const WEB_OUTLOOK = /^https?:\/\/(outlook\.|[^/]*\.outlook\.com)/i;

test('QUE6 : 100 % des questions qui citent un mail ou un document ont le lien dans leur contexte, jamais Outlook web', async () => {
  calme();
  const base = baseMemoire();
  const c = coeur({ base, aujourdhui: () => JOUR });
  const r1 = (await c.creerRelance({ objet: 'Attestation inventée', contact: 'Paul Lenoir', prochaine: JOUR, forcer: true })).relance;
  const r2 = (await c.creerRelance({ objet: 'Devis inventé', contact: 'Lucie Martin', prochaine: JOUR, forcer: true })).relance;
  const formes = [
    // fermeture : fichier trouvé (lien OneDrive) ; mail trouvé (lien web d'Outlook, converti)
    { cle: 'q6:1', texte: 'Fichier « attestation » : ça règle « Attestation inventée » ?', source: 'fermeture', action: { type: 'fermer_relance', relance: r1.id },
      contexte: { document: { genre: 'fichier', nom: 'attestation.pdf', quand: JOUR, lien: 'https://exemple-my.sharepoint.com/personal/x/attestation.pdf' }, attendu: 'Attestation inventée' } },
    { cle: 'q6:2', texte: 'Mail de Lucie Martin : réponse pour « Devis inventé » ?', source: 'fermeture', action: { type: 'fermer_relance', relance: r2.id },
      contexte: { document: { genre: 'mail', de: 'Lucie Martin', objet: 'Votre devis', quand: JOUR, lien: OWA_WEB }, attendu: 'Devis inventé', qui: 'Lucie Martin' } },
    // un mail envoyé : on attend une réponse ? (numéro du message seulement)
    { cle: 'q6:3', texte: 'Tu attends une réponse de Paul Lenoir à « Clés de la cave » ?', action: { type: 'creer_relance', donnees: { objet: 'Clés de la cave', contact: 'Paul Lenoir', mail_internet_id: '<abc123@exemple.test>' } } },
    // un mail reçu (tri) : l'id Graph du mail
    { cle: 'q6:4', texte: 'Le mail de Lucie Martin demande une action de ta part ?', action: { type: 'tache_mail', mail: { id: 'AAMkAGI2TG93AAA-BBB_CCC=', subject: 'Votre devis', from: { emailAddress: { name: 'Lucie Martin' } } } } }
  ];
  const posees = [];
  for (const f of formes) posees.push((await c.poserQuestion(f)).question);
  const toutes = base.tables.qg_questions.filter((q) => parleDunMailOuDocument(q.action, q.contexte));
  assert.equal(toutes.length, formes.length, 'les 4 questions citent un mail ou un document');
  for (const q of toutes) {
    assert.ok(q.contexte.lien_ouvrir, `lien gardé dans le contexte : ${q.cle}`);
    assert.ok(!WEB_OUTLOOK.test(q.contexte.lien_ouvrir), `jamais Outlook web : ${q.contexte.lien_ouvrir}`);
  }
  const par = Object.fromEntries(toutes.map((q) => [q.cle, q.contexte]));
  assert.equal(par['q6:1'].lien_genre, 'document');
  assert.match(par['q6:2'].lien_ouvrir, /\/api\/home\?op=ouvrirmail&id=AAMkAGI2TG93AAA-BBB_CCC%3D$/);
  assert.match(par['q6:3'].lien_ouvrir, /\/api\/home\?op=ouvrirmail&msgid=%3Cabc123%40exemple\.test%3E$/);
  assert.match(par['q6:4'].lien_ouvrir, /\/api\/home\?op=ouvrirmail&id=/);
  // à l'écran : un bouton « Ouvrir le mail » ou « Ouvrir le document »
  const p = vue(base, posees[1]);
  assert.match(lienQuestion(p), /class="q-lien" href="[^"]*ouvrirmail[^"]*"[^>]*>Ouvrir le mail</);
  assert.match(lienQuestion(vue(base, posees[0])), />Ouvrir le document</);
  // une question sans mail ni document : pas de lien
  assert.equal(lienAOuvrir({ type: 'etape_dossier', dossier: 'p1' }, { titre: 'Dossier inventé' }), null);
  assert.equal(lienQuestion({ titre: 'x' }), '');
});
