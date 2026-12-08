// QUE5 (plan de tests § 4.1) : 5 questions par jour de Paris au plus, toutes sources ; le reste attend le lendemain dans
// l'ordre du § 4.5 ; une question du rang 1 en 6e prend la place de la dernière non urgente ; même résultat sous un autre
// fuseau (G58 : jour de Paris). Données inventées, base en mémoire, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { brancherGuichet } from '../api/_coeur/guichet.js';
import { fileQuestions, agir } from '../api/_coeur/api.js';
import { planDuJour, rangFile, MAX_PAR_JOUR } from '../api/_coeur/questionsFile.js';
import { jourParis, ajouterJours } from '../api/_coeur/dates.js';

const JOUR = '2026-12-04';
const calme = () => brancherGuichet({ fiches: async () => [], journal: async () => [], filAvance: async () => null, noterJournal: async () => null, noterFiche: async () => null });

// 8 questions de rangs 2 à 9 (§ 4.5), toutes valides à l'écran
async function huit(c, base) {
  const rel = (await c.creerRelance({ objet: 'Devis du portail', contact: 'Atelier Duval', prochaine: JOUR, forcer: true })).relance;
  const tache = (await c.creerTache({ titre: 'Ranger le grenier', forcer: true })).tache;
  await base.modifier('qg_taches', tache.id, { date: null }, base.tables.qg_taches.find((x) => x.id === tache.id).version);
  const ctx = (titre) => ({ titre, sous: `${titre} : on le fait ?` });
  const qs = [
    { rang: 9, cle: 'boite:essai', texte: 'Fichier reçu : papier pour la compta ?', source: 'boite', action: { type: 'boite_quoi' }, contexte: { ...ctx('Fichier reçu'), source: 'boite' } },
    { rang: 7, cle: 'unjour:essai', texte: 'Ranger le grenier : dans une semaine ?', action: { type: 'un_jour', tache: tache.id }, choix: ['Dans une semaine', 'Garder'], contexte: ctx('Ranger le grenier') },
    { rang: 3, cle: 'decider:essai', texte: 'Atelier Duval : on appelle ?', action: { type: 'decider_relance', relance: rel.id, qui: 'Atelier Duval', objet: 'Devis du portail' }, choix: ['Appeler', 'Attendre 2 semaines'], contexte: ctx('Devis du portail') },
    { rang: 5, cle: 'lien:essai', texte: 'Mail du plombier : dossier maison ?', action: { type: 'coach_lien', fiche_titre: 'Maison' }, contexte: ctx('Mail du plombier') },
    { rang: 8, cle: 'etape:essai', texte: 'Dossier jardin : une étape ?', action: { type: 'etape_dossier', dossier: 'D-JARDIN', titre: 'Jardin' }, choix: ['Autre action', 'Rien'], contexte: ctx('Dossier jardin') },
    { rang: 2, cle: 'envoi:essai', texte: 'Mail envoyé à Lucie : tu attends sa réponse ?', action: { type: 'creer_relance', donnees: { objet: 'Photos du chantier', contact: 'Lucie Martin' } }, contexte: ctx('Mail à Lucie') },
    { rang: 6, cle: 'expediteur:essai', texte: 'Mails de la boutique : je les range ?', action: { type: 'regle_expediteur', adresse: 'boutique@exemple.test' }, contexte: ctx('Mails de la boutique') },
    { rang: 4, cle: 'meme:essai', texte: 'Vider le grenier : même chose que Ranger le grenier ?', action: { type: 'meme_tache', existant: tache.id, donnees: { titre: 'Vider le grenier' } }, contexte: ctx('Vider le grenier') }
  ];
  const ids = {};
  for (const { rang, ...d } of qs) {
    const p = await c.poserQuestion(d);
    assert.ok(p.nouvelle, `rang ${rang} posée`);
    ids[rang] = p.question.id;
    assert.equal(rangFile(p.question, JOUR), rang, `rang § 4.5 de ${d.cle}`);
  }
  return { ids, rel };
}
const rangs = (file, ids) => file.map((q) => Number(Object.keys(ids).find((r) => ids[r] === q.id)));

test('QUE5 : 8 questions le même jour de Paris → 5 posées dans l’ordre du § 4.5, 3 le lendemain dans le même ordre', async () => {
  calme();
  try {
    let jour = JOUR;
    const base = baseMemoire();
    const c = coeur({ base, aujourdhui: () => jour, qui: 'ecran' });
    const { ids } = await huit(c, base);
    const f1 = await fileQuestions(c, null, { force: true, plan: true });
    assert.deepEqual(rangs(f1, ids), [2, 3, 4, 5, 6], '5 questions aujourd’hui, rangées § 4.5');
    // relire ne pose rien de plus ; Claude voit la même file
    assert.deepEqual(rangs(await fileQuestions(c, null, { plan: true }), ids), [2, 3, 4, 5, 6]);
    // les 5 sont répondues dans la journée : plus aucune question aujourd'hui, toutes sources
    for (const q of f1) await agir({ action: 'repondre', id: q.id, choix: 'Non' }, c);
    assert.deepEqual(await fileQuestions(c, null, { force: true, plan: true }), [], 'plafond de 5 atteint : rien d’autre aujourd’hui');
    // le lendemain : les 3 qui attendaient, dans l'ordre du § 4.5
    jour = ajouterJours(JOUR, 1);
    assert.deepEqual(rangs(await fileQuestions(c, null, { force: true, plan: true }), ids), [7, 8, 9]);
  } finally { brancherGuichet(null); }
});

test('QUE5 : une question du rang 1 arrivée en 6e prend la place de la dernière non urgente, qui passe au lendemain', async () => {
  calme();
  try {
    let jour = JOUR;
    const base = baseMemoire();
    const c = coeur({ base, aujourdhui: () => jour, qui: 'ecran' });
    const { ids } = await huit(c, base);
    assert.deepEqual(rangs(await fileQuestions(c, null, { force: true, plan: true }), ids), [2, 3, 4, 5, 6]);
    // doute sur une relance due aujourd'hui (REL3) : rang 1
    const due = (await c.creerRelance({ objet: 'Attestation d’assurance', contact: 'Paul Lenoir', prochaine: JOUR, forcer: true })).relance;
    const p = await c.poserQuestion({ cle: 'fermeture:essai', texte: 'Fichier « attestation » : ça règle « Attestation d’assurance » ?', source: 'fermeture', action: { type: 'fermer_relance', relance: due.id },
      contexte: { document: { genre: 'fichier', nom: 'attestation.pdf', quand: '2026-12-03' }, attendu: 'Attestation d’assurance', echeance: JOUR } });
    ids[1] = p.question.id;
    assert.equal(rangFile(p.question, JOUR), 1);
    const f = await fileQuestions(c, null, { force: true, plan: true });
    assert.deepEqual(rangs(f, ids), [1, 2, 3, 4, 5], 'la question urgente passe en premier, toujours 5');
    const sortie = base.tables.qg_questions.find((x) => x.id === ids[6]);
    assert.equal(sortie.contexte.posee_jour, null, 'la dernière non urgente (rang 6) n’est plus comptée aujourd’hui');
    assert.equal(sortie.contexte.reportee_le, JOUR);
    // le lendemain, elle repasse avant les rangs 7 à 9
    for (const q of f) await agir({ action: 'repondre', id: q.id, choix: 'Non' }, c);
    jour = ajouterJours(JOUR, 1);
    assert.deepEqual(rangs(await fileQuestions(c, null, { force: true, plan: true }), ids), [6, 7, 8, 9]);
  } finally { brancherGuichet(null); }
});

test('QUE5 : sans place à prendre (5 déjà répondues), la question du rang 1 passe quand même ; jamais repoussée par le plafond', () => {
  const q = (id, rang, extra = {}) => ({ id, statut: 'ouverte', action: { type: rang === 1 ? 'fermer_relance' : 'coach_lien' }, contexte: { echeance: rang === 1 ? JOUR : null, ...extra } });
  const finies = [1, 2, 3, 4, 5].map((i) => ({ id: 'f' + i, statut: 'repondue', reponse: 'Oui', contexte: { posee_jour: JOUR } }));
  const ouvertes = [q('a', 5), q('u', 1)];
  const p = planDuJour({ ouvertes, toutes: [...finies, ...ouvertes], jour: JOUR });
  assert.deepEqual(p.file.map((x) => x.id), ['u']);
  assert.deepEqual(p.demain.map((x) => x.id), ['a']);
  // une question fermée seule (« Traité ») ou expirée ne compte pas dans les 5
  const p2 = planDuJour({ ouvertes: [q('a', 5)], toutes: [{ id: 't', statut: 'repondue', reponse: 'Traité', contexte: { posee_jour: JOUR } }, { id: 'e', statut: 'expiree', contexte: { posee_jour: JOUR } }], jour: JOUR });
  assert.deepEqual(p2.file.map((x) => x.id), ['a']);
  assert.equal(MAX_PAR_JOUR, 5);
});

test('QUE5 : le jour compté est celui de Paris, même quand l’appareil ou le serveur est à un autre fuseau (G58)', () => {
  const tz = process.env.TZ;
  const instant = new Date('2026-12-08T20:30:00Z'); // 21 h 30 à Paris le 08/12, 3 h 30 le 09/12 en Thaïlande
  const qs = (n) => Array.from({ length: n }, (_, i) => ({ id: 'q' + i, statut: 'ouverte', action: { type: 'coach_lien' }, contexte: {} }));
  const resultats = [];
  try {
    for (const fuseau of ['Europe/Paris', 'Asia/Bangkok', 'UTC']) {
      process.env.TZ = fuseau;
      const jour = jourParis(instant);
      assert.equal(jour, '2026-12-08', fuseau);
      const ouvertes = qs(8);
      resultats.push(planDuJour({ ouvertes, toutes: ouvertes, jour }).file.map((x) => x.id).join(','));
    }
  } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
  assert.equal(new Set(resultats).size, 1, 'même file sous les trois fuseaux');
  assert.equal(resultats[0].split(',').length, 5);
});
