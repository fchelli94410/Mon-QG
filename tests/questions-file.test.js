// QUE5 (plan de tests § 4.1) : 5 questions par jour de Paris au plus, toutes sources ; le reste attend le lendemain dans
// l'ordre du § 4.5 ; une question du rang 1 en 6e prend la place de la dernière non urgente ; même résultat sous un autre
// fuseau (G58 : jour de Paris). Données inventées, base en mémoire, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { brancherGuichet } from '../api/_coeur/guichet.js';
import { fileQuestions, agir } from '../api/_coeur/api.js';
import { planDuJour, rangFile, MAX_PAR_JOUR, sujetUnique, PAS_CLAIRE } from '../api/_coeur/questionsFile.js';
import { signalerChevauchement } from '../api/_coeur/robots.js';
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

// ---------- Relecture du 08/12 : corrections (1 grave, 4 mineurs), données inventées ----------

const cinqDuJour = async (c) => {
  for (let i = 1; i <= 6; i++) await c.poserQuestion({ cle: 'lien:cinq:' + i, texte: `Mail numéro ${i} : dossier maison ?`, action: { type: 'coach_lien', fiche_titre: 'Maison ' + i }, contexte: { titre: 'Mail ' + i, sous: 'dossier maison ?' } });
  const f = await fileQuestions(c, null, { force: true, plan: true });
  assert.equal(f.length, 5, '5 questions déjà posées aujourd’hui');
  return f;
};

test('Relecture (grave) : un rendez-vous de demain déplacé, avec 5 questions déjà posées → rang 1, montré aujourd’hui', async () => {
  calme();
  // le jour réel de Paris : l'écran retire un rendez-vous déjà passé d'après la vraie date (api.js, presenterBase)
  const JOUR = jourParis();
  try {
    const base = baseMemoire();
    const c = coeur({ base, aujourdhui: () => JOUR, qui: 'ecran' });
    await cinqDuJour(c);
    const demain = ajouterJours(JOUR, 1);
    const ch = {
      deplaces: [{ id: 'E-DEPL', titre: 'Atelier peinture', avant: { start: { dateTime: demain + 'T09:00:00', timeZone: 'UTC' } }, apres: { jour: demain, heure: '14:00', fin: '15:00' } }],
      conflits: [{ id: 'E-CONF', titre: 'Visite du notaire', jour: demain }]
    };
    await signalerChevauchement(ch, 'Rendez-vous chez le garagiste', c);
    const dep = base.tables.qg_questions.find((q) => q.action.type === 'creneau_deplace');
    const conf = base.tables.qg_questions.find((q) => q.action.type === 'conflit_agenda');
    assert.equal(dep.action.jour, demain, 'le jour du créneau est gardé');
    assert.equal(rangFile(dep, JOUR), 1, 'créneau déplacé demain : rang 1');
    assert.equal(rangFile(conf, JOUR), 1, 'conflit demain : rang 1');
    const f = await fileQuestions(c, null, { force: true, plan: true });
    assert.ok(f.some((q) => q.id === dep.id), 'montré aujourd’hui, pas après les 5 du jour');
    assert.ok(f.some((q) => q.id === conf.id));
    assert.deepEqual([rangFile(f[0], JOUR), rangFile(f[1], JOUR)], [1, 1], 'en tête de la file');
    assert.equal(f.length, 5, 'toujours 5 : les questions non urgentes passent au lendemain');
    // un créneau déplacé dans 10 jours n'est pas urgent
    const loin = ajouterJours(JOUR, 10);
    assert.equal(rangFile({ action: { type: 'creneau_deplace', jour: loin } }, JOUR), 5);
  } finally { brancherGuichet(null); }
});

test('Relecture (mineur 1) : posee_jour pas écrit → question pas montrée ; lecture des questions en panne → file vide', async () => {
  calme();
  try {
    const base = baseMemoire();
    const c = coeur({ base, aujourdhui: () => JOUR, qui: 'ecran' });
    for (let i = 1; i <= 3; i++) await c.poserQuestion({ cle: 'lien:m1:' + i, texte: `Mail ${i} : dossier jardin ?`, action: { type: 'coach_lien', fiche_titre: 'Jardin ' + i }, contexte: { titre: 'Mail ' + i, sous: 'dossier jardin ?' } });
    const ouvertes = base.tables.qg_questions.filter((q) => q.statut === 'ouverte').map((q) => ({ ...q }));
    const vrai = base.modifier;
    base.modifier = async (t, id, p, v) => { if (t === 'qg_questions' && id === ouvertes[1].id) throw new Error('panne'); return vrai.call(base, t, id, p, v); };
    const f = await c.guichet().planifier(ouvertes.map((q) => ({ ...q })));
    assert.deepEqual(f.map((q) => q.id).sort(), [ouvertes[0].id, ouvertes[2].id].sort(), 'la question non notée n’est pas montrée');
    base.modifier = vrai;
    const lire = base.lire;
    base.lire = async (t, f2) => { if (t === 'qg_questions' && !f2) throw new Error('panne'); return lire.call(base, t, f2); };
    assert.deepEqual(await c.guichet().planifier(ouvertes.map((q) => ({ ...q }))), [], 'lecture en panne : file vide, jamais sans plafond');
    base.lire = lire;
  } finally { brancherGuichet(null); }
});

test('Relecture (mineur 2) : une réponse « Traité » ou sans date de réponse ne bloque pas le sujet pour toujours', async () => {
  calme();
  try {
    const base = baseMemoire();
    const c = coeur({ base, aujourdhui: () => JOUR, qui: 'ecran' });
    const r = (await c.creerRelance({ objet: 'Devis de la toiture', contact: 'Couvreur Martin', prochaine: JOUR, forcer: true })).relance;
    const d = (cle) => ({ cle, texte: 'Couvreur Martin n’a pas répondu : on appelle ?', choix: ['Appeler', 'Attendre 2 semaines'], action: { type: 'decider_relance', relance: r.id, qui: 'Couvreur Martin', objet: 'Devis de la toiture' } });
    assert.equal(sujetUnique(d('x'), JOUR).cle, 'decider:' + r.id);
    // fermée seule (« Traité ») : Franck ne l'a jamais vue, le sujet reste libre
    base.tables.qg_questions.push({ id: 'q-traite', cle: 'decider:ancienne:1', texte: 'Ancienne', choix: ['Oui', 'Non'], action: d('a').action, contexte: {}, statut: 'repondue', reponse: 'Traité', repondu_le: JOUR, version: 1 });
    assert.equal((await c.poserQuestion(d('decider:nouvelle:1'))).nouvelle, true, '« Traité » ne bloque pas');
    // ancienne réponse sans date : comptée comme ancienne (plus de 14 jours), pas comme future
    const autre = (await c.creerRelance({ objet: 'Facture du ramonage', contact: 'Ramoneur Petit', prochaine: JOUR, forcer: true })).relance;
    const act = { type: 'decider_relance', relance: autre.id, qui: 'Ramoneur Petit', objet: 'Facture du ramonage' };
    base.tables.qg_questions.push({ id: 'q-sans-date', cle: 'decider:ancienne:2', texte: 'Ancienne sans date', choix: ['Oui', 'Non'], action: act, contexte: {}, statut: 'repondue', reponse: 'Non', version: 1 });
    assert.equal((await c.poserQuestion({ cle: 'decider:nouvelle:2', texte: 'Ramoneur Petit n’a pas répondu : on appelle ?', choix: ['Appeler', 'Attendre 2 semaines'], action: act })).nouvelle, true, 'sans date = ancienne');
    // une vraie réponse récente bloque toujours (QUE3)
    base.tables.qg_questions.push({ id: 'q-recente', cle: 'decider:ancienne:3', texte: 'Récente', choix: ['Oui', 'Non'], action: act, contexte: {}, statut: 'repondue', reponse: 'Non', repondu_le: JOUR, version: 1 });
    const ev = await c.poserQuestion({ cle: 'decider:nouvelle:3', texte: 'Ramoneur Petit n’a pas répondu : on appelle ?', choix: ['Appeler', 'Attendre 2 semaines'], action: act });
    assert.equal(ev.evitee && ev.evitee.raison, 'même sujet déjà répondu');
  } finally { brancherGuichet(null); }
});

test('Relecture (mineur 3) : « pas claire » ne bloque plus la clé : reposée une seule fois de plus, jamais en boucle', async () => {
  calme();
  try {
    const base = baseMemoire();
    const c = coeur({ base, aujourdhui: () => JOUR, qui: 'ecran' });
    const d = { cle: 'lien:pc:1', texte: 'Mail du jardinier : dossier jardin ?', action: { type: 'coach_lien', fiche_titre: 'Jardin' }, contexte: { titre: 'Mail du jardinier', sous: 'dossier jardin ?' } };
    const q = (await c.poserQuestion(d)).question;
    await agir({ action: 'repondre', id: q.id, choix: PAS_CLAIRE }, c);
    const p2 = await c.poserQuestion({ ...d, texte: 'Le mail du jardinier va dans le dossier jardin ?' });
    assert.equal(p2.nouvelle, true, 'reposée au passage suivant');
    assert.equal(p2.question.id, q.id, 'même ligne, même clé');
    assert.equal(p2.question.statut, 'ouverte');
    assert.equal(p2.question.texte, 'Le mail du jardinier va dans le dossier jardin ?', 'texte du nouveau passage');
    assert.ok(base.tables.qg_historique.some((h) => h.element_id === q.id && h.action === 'pas_claire'), 'le premier « pas claire » reste compté');
    await agir({ action: 'repondre', id: q.id, choix: PAS_CLAIRE }, c);
    const p3 = await c.poserQuestion(d);
    assert.equal(p3.nouvelle, false, 'deuxième « pas claire » : plus reposée');
    assert.equal(base.tables.qg_questions.filter((x) => x.cle === d.cle).length, 1);
    // une vraie réponse bloque toujours la clé
    const d2 = { ...d, cle: 'lien:pc:2', action: { type: 'coach_lien', fiche_titre: 'Garage' } };
    await agir({ action: 'repondre', id: (await c.poserQuestion(d2)).question.id, choix: 'Non' }, c);
    assert.equal((await c.poserQuestion(d2)).nouvelle, false);
  } finally { brancherGuichet(null); }
});

test('Relecture 2 : « même tâche ? » / « même attente ? » répondu « pas claire » = ajouté à part tout de suite, jamais perdu, jamais reposé', async () => {
  calme();
  try {
    const base = baseMemoire();
    const c = coeur({ base, aujourdhui: () => JOUR, qui: 'ecran', juge: async () => ({ verdict: 'doute', certitude: 60 }) });
    await c.creerTache({ titre: 'Payer la facture Durandal', date: JOUR, forcer: true });
    const t1 = await c.creerTache({ titre: 'Envoyer le chèque à Durandal', date: JOUR });
    assert.equal(t1.action, 'question');
    const nbT = base.tables.qg_taches.length;
    const rep = await agir({ action: 'repondre', id: t1.question.id, choix: PAS_CLAIRE }, c);
    assert.equal(rep.message, 'Merci, je l’ajoute à part dans ta liste');
    assert.equal(base.tables.qg_taches.length, nbT + 1, 'la tâche dictée est ajoutée à part tout de suite');
    assert.ok(base.tables.qg_taches.some((t) => t.titre === 'Envoyer le chèque à Durandal' && t.statut === 'ouverte'));
    // le même passage revient : pas de question reposée, pas de second exemplaire
    const t2 = await c.creerTache({ titre: 'Envoyer le chèque à Durandal', date: JOUR });
    assert.notEqual(t2.action, 'question', 'jamais reposée');
    assert.equal(base.tables.qg_taches.filter((t) => t.titre === 'Envoyer le chèque à Durandal').length, 1, 'un seul exemplaire');
    assert.equal(base.tables.qg_questions.find((q) => q.id === t1.question.id).statut, 'repondue');

    await c.creerRelance({ objet: 'Devis de la véranda', contact: 'Véranda Leroux', prochaine: JOUR, forcer: true });
    const r1 = await c.creerRelance({ objet: 'Photos du chantier', contact: 'Véranda Leroux', prochaine: JOUR });
    assert.equal(r1.action, 'question');
    await agir({ action: 'repondre', id: r1.question.id, choix: PAS_CLAIRE }, c);
    const photos = () => base.tables.qg_relances.filter((x) => x.objet === 'Photos du chantier' && x.statut === 'ouverte');
    assert.equal(photos().length, 1, 'l’attente dictée est surveillée à part');
    const r2 = await c.creerRelance({ objet: 'Photos du chantier', contact: 'Véranda Leroux', prochaine: JOUR });
    assert.notEqual(r2.action, 'question', 'jamais reposée');
    assert.equal(photos().length, 1, 'une seule attente');
  } finally { brancherGuichet(null); }
});

test('Relecture 2 : rendez-vous trouvé dans un mail, « pas claire » → tâche du jour « Vérifier le rendez-vous … », rien dans l’agenda', async () => {
  calme();
  try {
    const base = baseMemoire();
    const c = coeur({ base, aujourdhui: () => JOUR, qui: 'ecran' });
    const jour = ajouterJours(jourParis(), 3); // à venir (l'écran retire un rendez-vous passé d'après la vraie date)
    const d = { cle: 'rdv:mail-essai:nouveau', texte: 'Contrôle technique : Ajouter à l’agenda ?', action: { type: 'creer_rdv', rdv: { titre: 'Contrôle technique', jour, heure: '10:30' }, mail: { subject: 'Votre rendez-vous', from: { emailAddress: { name: 'Garage des Pins' } } } }, contexte: { titre: 'Contrôle technique', sous: 'Ajouter à l’agenda ?', echeance: jour } };
    const q = (await c.poserQuestion(d)).question;
    const rep = await agir({ action: 'repondre', id: q.id, choix: PAS_CLAIRE }, c);
    assert.equal(rep.message, 'Merci, je te mets une tâche pour vérifier ce rendez-vous');
    const t = base.tables.qg_taches.find((x) => /^Vérifier le rendez-vous « Contrôle technique »/.test(x.titre));
    assert.ok(t, 'une trace : tâche « Vérifier le rendez-vous … »');
    assert.equal(t.date, JOUR, 'tâche du jour');
    assert.ok(t.titre.includes(`${jour.slice(8, 10)}/${jour.slice(5, 7)} à 10 h 30`));
    assert.match(t.detail, /Garage des Pins/);
    assert.equal((await c.poserQuestion(d)).nouvelle, false, 'pas reposée : la tâche suffit');
    assert.equal(base.tables.qg_taches.filter((x) => /^Vérifier le rendez-vous/.test(x.titre)).length, 1);
  } finally { brancherGuichet(null); }
});

test('Relecture 2 : réouverture d’une question « pas claire » modifiée entre-temps → la question est rendue, pas d’erreur', async () => {
  calme();
  try {
    const base = baseMemoire();
    const c = coeur({ base, aujourdhui: () => JOUR, qui: 'ecran' });
    const d = { cle: 'lien:conc:1', texte: 'Mail du peintre : dossier maison ?', action: { type: 'coach_lien', fiche_titre: 'Maison' }, contexte: { titre: 'Mail du peintre', sous: 'dossier maison ?' } };
    const q = (await c.poserQuestion(d)).question;
    await agir({ action: 'repondre', id: q.id, choix: PAS_CLAIRE }, c);
    const vrai = base.modifier;
    base.modifier = async (t, id, p, v) => { if (t === 'qg_questions' && p.reponse === null) throw Object.assign(new Error('modifié entre-temps'), { concurrence: true }); return vrai.call(base, t, id, p, v); };
    const p = await c.poserQuestion(d);
    base.modifier = vrai;
    assert.equal(p.nouvelle, false);
    assert.equal(p.question.id, q.id, 'la question est rendue');
  } finally { brancherGuichet(null); }
});

test('Relecture 2 : le jour « avant » d’un créneau déplacé est celui de Paris (23 h 30 UTC = lendemain à Paris)', async () => {
  calme();
  try {
    const base = baseMemoire();
    const c = coeur({ base, aujourdhui: () => JOUR, qui: 'ecran' });
    const loin = ajouterJours(jourParis(), 9), veille = ajouterJours(jourParis(), 4);
    // 23 h 30 UTC la veille = 0 h 30 à Paris le jour suivant (hiver, UTC+1)
    const ch = { deplaces: [{ id: 'E-NUIT', titre: 'Tri des papiers', avant: { start: { dateTime: veille + 'T23:30:00', timeZone: 'UTC' } }, apres: { jour: loin, heure: '10:00', fin: '11:00' } }] };
    await signalerChevauchement(ch, 'Visite médicale', c);
    const q = base.tables.qg_questions.find((x) => x.action.type === 'creneau_deplace');
    assert.equal(q.action.jour, ajouterJours(veille, 1), 'jour de Paris, pas le jour UTC');
  } finally { brancherGuichet(null); }
});

// D170 (14/12, point 2) : une question de compta jamais montrée depuis 3 jours passe devant, une seule par jour, plafond inchangé
test('D170 : la plus ancienne question jamais montrée (3 jours ou plus) prend une place du jour', async () => {
  const { planDuJour } = await import('../api/_coeur/questionsFile.js');
  const jour = '2026-12-14';
  const autres = Array.from({ length: 6 }, (_, i) => ({ id: 'a' + i, statut: 'ouverte', cree_le: '2026-12-14T08:00:00Z', action: { type: 'meme_tache' }, contexte: {} }));
  const vieilles = [{ id: 'v1', statut: 'ouverte', cree_le: '2026-12-08T08:00:00Z', action: { type: 'boite_quoi' }, contexte: { source: 'boite' } },
    { id: 'v2', statut: 'ouverte', cree_le: '2026-12-07T08:00:00Z', action: { type: 'boite_quoi' }, contexte: { source: 'boite' } }];
  const ouvertes = [...autres, ...vieilles];
  const p = planDuJour({ ouvertes, toutes: ouvertes, jour });
  assert.equal(p.file.length, 5, 'plafond de 5 gardé');
  assert.ok(p.file.some((x) => x.id === 'v2'), 'la plus ancienne passe');
  assert.ok(!p.file.some((x) => x.id === 'v1'), 'une seule par jour');
  // 2e passage du même jour : v2 déjà montrée aujourd'hui, aucune autre ancienne ne passe devant
  assert.equal(p.changements.find((c) => c.id === 'v2').reservee_jour, jour, 'place notée (D171)');
  const v2 = { ...vieilles[1], contexte: { ...vieilles[1].contexte, posee_jour: jour, reservee_jour: jour } };
  const o2 = [...autres, vieilles[0], v2];
  const p2 = planDuJour({ ouvertes: o2, toutes: o2, jour });
  assert.ok(!p2.file.some((x) => x.id === 'v1'));
  // question récente (moins de 3 jours) : ordre normal, pas de place réservée
  const recente = { ...vieilles[0], id: 'r', cree_le: '2026-12-13T08:00:00Z' };
  const o3 = [...autres, recente];
  assert.ok(!planDuJour({ ouvertes: o3, toutes: o3, jour }).file.some((x) => x.id === 'r'));
});

// D171 (14/12) : une question ancienne déjà montrée (du 08/12) dans la journée ne prend plus la place de la question de la boîte
test('D171 : une ancienne question déjà montrée dans la journée ne bloque pas la place réservée', async () => {
  const { planDuJour } = await import('../api/_coeur/questionsFile.js');
  const jour = '2026-12-14';
  const deja = { id: 'm', statut: 'ouverte', cree_le: '2026-12-08T08:00:00Z', action: { type: 'meme_tache' }, contexte: { posee_jour: jour } };
  const autres = Array.from({ length: 6 }, (_, i) => ({ id: 'a' + i, statut: 'ouverte', cree_le: '2026-12-14T08:00:00Z', action: { type: 'meme_tache' }, contexte: {} }));
  const boite = { id: 'b', statut: 'ouverte', cree_le: '2026-12-07T08:00:00Z', action: { type: 'boite_quoi' }, contexte: { source: 'boite' } };
  const o = [deja, ...autres, boite];
  const p = planDuJour({ ouvertes: o, toutes: o, jour });
  assert.equal(p.file.length, 5);
  assert.ok(p.file.some((x) => x.id === 'b'), 'la question de la boîte passe');
});

test('D171 (relecture) : la place du jour reste prise même si la question qui l\'a eue est déjà répondue', async () => {
  const { planDuJour } = await import('../api/_coeur/questionsFile.js');
  const jour = '2026-12-14';
  const fermee = { id: 'v1', statut: 'repondue', reponse: 'Traité', cree_le: '2026-12-07T08:00:00Z', action: { type: 'boite_quoi' }, contexte: { posee_jour: jour, reservee_jour: jour } };
  const autres = Array.from({ length: 6 }, (_, i) => ({ id: 'a' + i, statut: 'ouverte', cree_le: '2026-12-14T08:00:00Z', action: { type: 'meme_tache' }, contexte: {} }));
  const v2 = { id: 'v2', statut: 'ouverte', cree_le: '2026-12-08T08:00:00Z', action: { type: 'boite_quoi' }, contexte: { source: 'boite' } };
  const p = planDuJour({ ouvertes: [...autres, v2], toutes: [fermee, ...autres, v2], jour });
  assert.ok(!p.file.some((x) => x.id === 'v2'), 'une seule place par jour');
});

test('D210 : plafond de 5 atteint = la plus ancienne question jamais montrée (≥ 3 jours) entre quand même, juste après les urgentes', () => {
  const jour = '2031-03-20';
  const deja = Array.from({ length: 5 }, (_, i) => ({ id: 'r' + i, statut: 'repondue', reponse: 'Oui', contexte: { posee_jour: jour }, action: { type: 'rattacher' } }));
  const boite = { id: 'b1', statut: 'ouverte', cree_le: '2031-03-10T08:00:00Z', contexte: { source: 'boite' }, action: { type: 'boite_quoi' } };
  const neuve = { id: 'n1', statut: 'ouverte', cree_le: '2031-03-19T08:00:00Z', contexte: {}, action: { type: 'rattacher' } };
  const p = planDuJour({ ouvertes: [neuve, boite], toutes: [...deja, neuve, boite], jour });
  assert.deepEqual(p.file.map((x) => x.id), ['b1']);
  assert.deepEqual(p.changements, [{ id: 'b1', posee_jour: jour, reservee_jour: jour }]);
  const ensuite = planDuJour({ ouvertes: [neuve], toutes: [...deja, neuve, { ...boite, contexte: { ...boite.contexte, posee_jour: jour, reservee_jour: jour } }], jour });
  assert.equal(ensuite.file.length, 0, 'une seule place de plus par jour');
});

test('D210 : la question gardée du jour passe devant les autres non urgentes', () => {
  const jour = '2031-03-20';
  const boite = { id: 'b1', statut: 'ouverte', cree_le: '2031-03-10T08:00:00Z', contexte: { source: 'boite' }, action: { type: 'boite_quoi' } };
  const autres = Array.from({ length: 6 }, (_, i) => ({ id: 'a' + i, statut: 'ouverte', cree_le: '2031-03-19T08:00:00Z', contexte: {}, action: { type: 'rattacher' } }));
  const p = planDuJour({ ouvertes: [...autres, boite], toutes: [...autres, boite], jour });
  assert.equal(p.file[0].id, 'b1'); assert.equal(p.file.length, 5);
});

test('D210 (relecture) : une urgente arrivée au même passage ne prend pas la place de la question gardée du jour', () => {
  const jour = '2031-03-20';
  const deja = Array.from({ length: 4 }, (_, i) => ({ id: 'r' + i, statut: 'repondue', reponse: 'Oui', contexte: { posee_jour: jour }, action: { type: 'rattacher' } }));
  const boite = { id: 'b1', statut: 'ouverte', cree_le: '2031-03-10T08:00:00Z', contexte: { source: 'boite' }, action: { type: 'boite_quoi' } };
  const urgente = { id: 'u1', statut: 'ouverte', cree_le: '2031-03-20T08:00:00Z', contexte: { echeance: jour }, action: { type: 'creer_rdv', jour } };
  const p = planDuJour({ ouvertes: [urgente, boite], toutes: [...deja, urgente, boite], jour });
  assert.deepEqual(p.file.map((x) => x.id).sort(), ['b1', 'u1']);
  assert.ok(!p.changements.some((c) => c.id === 'b1' && c.reportee_le));
});
