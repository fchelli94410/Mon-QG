// Cœur de Mon QG : chaque exigence « inacceptable » du cahier des charges du 26/11/2026 est un test ici.
// Aucun réseau : la base est remplacée par la version en mémoire, avec les mêmes règles d'unicité que Supabase.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur, preparerRendezVous, verifierRendezVous, cleRendezVous } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { similarite, comparer, empreinte } from '../api/_coeur/texte.js';
import { lireQuand, lirePhraseRapide, ajouterJoursOuvres } from '../api/_coeur/dates.js';
import { estNewsletter } from '../api/_coeur/regles.js';
import { maJournee, reponseFerme, peutRanger, unJourAReproposer, relancesADecider, pointsDuMois, prochaineRelanceParDefaut, cetteSemaine } from '../api/_coeur/regles.js';

const JOUR = '2026-11-26'; // un jeudi
const neuf = () => coeur({ base: baseMemoire(), aujourdhui: () => JOUR });

// ---------- 1. Pas de doublons ----------
test('Doublon : la même tâche dite deux fois = une seule ligne', async () => {
  const c = neuf();
  const a = await c.creerTache({ titre: 'Appeler Fabien pour le volet roulant' });
  const b = await c.creerTache({ titre: 'Appeler Fabien pour le volet roulant' });
  assert.equal(a.action, 'cree');
  assert.equal(b.action, 'maj');
  assert.equal(c.base.tables.qg_taches.length, 1);
});

test('Doublon : formulée autrement (ordre, synonymes, accents) = mise à jour, pas de nouvelle ligne', async () => {
  const c = neuf();
  await c.creerTache({ titre: 'Appeler Fabien pour le volet roulant', date: '2026-11-28' });
  const b = await c.creerTache({ titre: 'téléphoner à fabien, volet roulant', date: '2026-11-27' });
  assert.equal(b.action, 'maj');
  assert.equal(c.base.tables.qg_taches.length, 1);
  assert.equal(c.base.tables.qg_taches[0].date, '2026-11-27', 'la date la plus proche l’emporte');
});

test('Doublon : deux appareils au même instant = une seule tâche (la base refuse le second)', async () => {
  const c = neuf();
  const [a, b] = await Promise.all([c.creerTache({ titre: 'Payer la taxe foncière Arles' }), c.creerTache({ titre: 'Payer la taxe foncière Arles' })]);
  assert.equal(c.base.tables.qg_taches.filter((t) => t.statut === 'ouverte').length, 1);
  assert.equal(a.tache.id, b.tache.id);
});

test('Doublon : un mail ne crée jamais deux tâches, même après l’avoir cochée', async () => {
  const c = neuf();
  const a = await c.creerTache({ titre: 'Répondre à Cesare (clés Suffren)', source_id: 'mail:<abc@x>' });
  await c.terminerTache(a.tache.id);
  const b = await c.creerTache({ titre: 'Traiter le mail de Cesare', source_id: 'mail:<abc@x>' });
  assert.equal(b.raison, 'meme_source');
  assert.equal(c.base.tables.qg_taches.length, 1);
  assert.equal(c.base.tables.qg_taches[0].statut, 'faite');
});

test('Doute : tâche proche mais pas sûre = une question Oui/Non, rien créé ; Oui = fusion, Non = création', async () => {
  const c = coeur({ base: baseMemoire(), aujourdhui: () => JOUR, juge: async () => ({ verdict: 'doute', certitude: 60 }) }); // C85 : le juge a répondu sans être sûr
  await c.creerTache({ titre: 'Appeler Inès pour le bail' });
  const r = await c.creerTache({ titre: 'Envoyer le bail à Inès' });
  assert.equal(r.action, 'question');
  assert.equal(c.base.tables.qg_taches.length, 1);
  const rep = await c.repondre(r.question.id, 'Non');
  assert.equal(rep.resultat.action, 'cree');
  assert.equal(c.base.tables.qg_taches.length, 2);
});

test('Doute : la même question n’est jamais posée deux fois', async () => {
  const c = coeur({ base: baseMemoire(), aujourdhui: () => JOUR, juge: async () => ({ verdict: 'doute', certitude: 60 }) }); // C85 : le juge a répondu sans être sûr
  await c.creerTache({ titre: 'Appeler Inès pour le bail' });
  const a = await c.creerTache({ titre: 'Envoyer le bail à Inès' });
  const b = await c.creerTache({ titre: 'Envoyer le bail à Inès' });
  assert.equal(a.question.id, b.question.id);
  assert.equal(c.base.tables.qg_questions.length, 1);
  await c.repondre(a.question.id, 'Oui');
  const encore = await c.repondre(a.question.id, 'Oui');
  assert.ok(encore.deja, 'répondre deux fois ne refait pas l’action');
});

test('Doublon : 5 retours Amazon = une seule tâche « Déposer les 5 retours Amazon »', async () => {
  const c = neuf();
  const titre_groupe = (n) => `Déposer les ${n} retours Amazon`;
  for (let i = 1; i <= 5; i++) await c.creerTache({ titre: `Retour Amazon colis ${i}`, groupe: 'retours-amazon', titre_groupe, source_id: `mail:<amz${i}@amazon.fr>` });
  const ouvertes = c.base.tables.qg_taches.filter((t) => t.statut === 'ouverte');
  assert.equal(ouvertes.length, 1);
  assert.equal(ouvertes[0].nb_groupe, 5);
  assert.equal(ouvertes[0].titre, 'Déposer les 5 retours Amazon');
});

test('Doublon : relances TH Arles formulées 3 fois différemment = pas 3 relances (cas réel du 26/11)', async () => {
  const c = neuf();
  await c.creerRelance({ objet: "Taxe d'habitation 2026 Arles (1 489 €) : si pas de solution, bloquer le paiement avant le 15/12", contact: 'SIP Arles (impots.gouv)', envoye_le: '2026-11-03', prochaine: '2026-12-10' });
  const b = await c.creerRelance({ objet: 'TH Arles 2026 : réponse du SIP à la nouvelle réclamation (avant de payer le 15/12)', contact: 'SIP Arles (impots.gouv) – Mme Verlhac', prochaine: '2026-12-08' });
  const d = await c.creerRelance({ objet: 'TH Arles 2026 : toujours pas de réponse → décider conciliateur ou tribunal', contact: 'SIP Arles (impots.gouv)', prochaine: '2027-01-05' });
  assert.notEqual(b.action, 'cree');
  assert.notEqual(d.action, 'cree');
  assert.equal(c.base.tables.qg_relances.length, 1);
});

test('Doublon : un mail envoyé ne crée qu’une relance, même analysé deux fois', async () => {
  const c = neuf();
  const d = { objet: 'Documents pour le dossier GPE', contact: 'GPE <gpe@massy.fr>', destinataires: ['gpe@massy.fr'], mail_internet_id: '<m1@altedis.com>', envoye_le: JOUR };
  await c.creerRelance(d);
  const b = await c.creerRelance(d);
  assert.equal(b.raison, 'meme_mail');
  assert.equal(c.base.tables.qg_relances.length, 1);
});

test('Agenda : jamais deux fois le même rendez-vous, jamais de chevauchement (créneau libre proposé)', () => {
  const e = [{ titre: 'RDV dentiste', debut: '2026-11-27T15:00', fin: '2026-11-27T16:00', cle: 'x' }];
  assert.equal(verifierRendezVous(e, { titre: 'Dentiste', date: '2026-11-27', heure: '15:00' }).action, 'existe');
  const c = verifierRendezVous(e, { titre: 'Notaire', date: '2026-11-27', heure: '15:30' });
  assert.equal(c.action, 'chevauchement');
  assert.equal(c.libre, '16:00');
  assert.equal(verifierRendezVous(e, { titre: 'Notaire', date: '2026-11-27', heure: '16:00' }).action, 'creer');
  assert.equal(verifierRendezVous(e, { titre: 'Notaire', date: '2026-11-27', heure: '14:00' }).action, 'creer', '14 h-15 h touche sans chevaucher');
  const p1 = preparerRendezVous({ titre: 'RDV dentiste', date: '2026-11-27', heure: '15:00' });
  const p2 = preparerRendezVous({ titre: 'rendez-vous avec le dentiste', date: '2026-11-27', heure: '15:00' });
  assert.equal(p1.graph.transactionId, p2.graph.transactionId, 'même demande répétée = même identifiant : Outlook ne crée qu’une fois');
  assert.equal(p1.cle, cleRendezVous({ titre: 'Dentiste', date: '2026-11-27', heure: '15:00' }));
});

test('Agenda : titre clair, infos utiles dans le corps, rappel 1 h avant (AGE2), jamais caché', async () => {
  const { titreRendezVous, CATEGORIE_RDV } = await import('../api/_coeur/index.js');
  assert.equal(titreRendezVous('rdv avec le dentiste.'), 'Dentiste');
  const p = preparerRendezVous({ titre: 'Dr Fontanella', date: '2026-12-03', heure: '11:00', contact: 'Inès Fontanella', telephone: '01 23 45 67 89', adresse: '12 rue de Rivoli, Paris', notion: 'https://notion.so/x', detail: 'Devis dentaire et courrier pour l’hôpital' });
  const corps = p.graph.body.content;
  assert.match(corps, /Devis dentaire/);
  assert.match(corps, /href="tel:0123456789"/);
  assert.match(corps, /maps\.apple\.com/);
  assert.match(corps, /notion\.so/);
  assert.equal(p.graph.location.displayName, '12 rue de Rivoli, Paris');
  assert.equal(p.graph.reminderMinutesBeforeStart, 60, 'AGE2 (G42, PO12) : un seul rappel, 1 h avant (avant : la veille à 19 h)');
  assert.ok(!p.graph.categories.includes('Mon QG'), 'la catégorie « Mon QG » est cachée de l’écran : jamais pour un vrai rendez-vous');
  assert.equal(p.graph.categories[0], CATEGORIE_RDV);
});

// ---------- 2. Une chose faite ou effacée n'est jamais comptée ----------
test('Compteur : tâche faite ou effacée sort de la journée et du compteur', async () => {
  const c = neuf();
  const a = await c.creerTache({ titre: 'Signer le PER AG2R' });
  const b = await c.creerTache({ titre: 'Commander les piles Ikea' });
  await c.creerTache({ titre: 'Réviser l’anglais chapitre 3' });
  await c.terminerTache(a.tache.id);
  await c.supprimerTache(b.tache.id);
  const j = maJournee({ taches: c.base.tables.qg_taches }, JOUR);
  assert.equal(j.reste, 1);
  await c.terminerTache(a.tache.id); // cochée deux fois
  assert.equal(c.base.tables.qg_taches.filter((t) => t.statut === 'faite').length, 1);
});

test('Trois états : aujourd’hui, date précise, Un jour (hors journée) ; en retard reste dans la journée', async () => {
  const c = neuf();
  await c.creerTache({ titre: 'Tâche en retard depuis lundi', date: '2026-11-23' });
  await c.creerTache({ titre: 'Tâche de demain matin', date: '2026-11-27' });
  const u = await c.creerTache({ titre: 'Ranger la cave un jour', date: null });
  const j = maJournee({ taches: c.base.tables.qg_taches }, JOUR);
  assert.deepEqual(j.lignes.map((l) => l.titre), ['Tâche en retard depuis lundi']);
  assert.equal(u.tache.un_jour_depuis, JOUR);
});

test('Un jour depuis plus de 30 jours = reproposé (date ou poubelle)', () => {
  const t = [{ statut: 'ouverte', date: null, un_jour_depuis: '2026-10-20' }, { statut: 'ouverte', date: null, un_jour_depuis: '2026-11-20' }, { statut: 'faite', date: null, un_jour_depuis: '2026-01-01' }];
  assert.equal(unJourAReproposer(t, JOUR).length, 1);
});

// ---------- 3. Jamais de relance sur une chose passée ou réglée ----------
test('Relance : la réponse dans le fil du mail ferme la relance toute seule', async () => {
  // audit 11 (M2) : l'IA lit la réponse (« reponse ») ; sans IA (inconnu), l'attente resterait ouverte (audit-11-0512.test.js)
  const c = coeur({ base: baseMemoire(), aujourdhui: () => JOUR, lire: async () => ({ genre: 'reponse' }) });
  const r = await c.creerRelance({ objet: 'Factures 2019 Le Havre', contact: 'ImmocitiZ', destinataires: ['vanessa@immocitiz.fr'], mail_internet_id: '<envoi1@altedis.com>', conversation_id: 'CONV1', envoye_le: '2026-10-26', envoye_a_instant: '2026-10-26T10:00:00Z' });
  const res = await c.mailRecu({ de: 'autre@immocitiz.fr', in_reply_to: '<envoi1@altedis.com>', internet_id: '<rep1@immocitiz.fr>', recu: '2026-11-02T09:00:00Z' });
  assert.deepEqual(res.fermees, [r.relance.id]);
  const j = maJournee({ relances: c.base.tables.qg_relances }, '2026-12-31');
  assert.equal(j.reste, 0, 'une relance fermée ne revient jamais');
});

test('Relance : un mail de la même personne hors du fil = question Oui/Non, pas de fermeture', async () => {
  const c = neuf();
  await c.creerRelance({ objet: 'Avenant prévoyance', contact: 'Mme Gaspard (AG2R)', destinataires: ['gaspard@ag2r.fr'], mail_internet_id: '<e2@altedis.com>', conversation_id: 'C2', envoye_a_instant: '2026-11-16T10:00:00Z' });
  const res = await c.mailRecu({ de: 'gaspard@ag2r.fr', objet: 'Votre contrat', conversation_id: 'C9', internet_id: '<n@ag2r.fr>', recu: '2026-11-20T09:00:00Z' });
  assert.equal(res.fermees.length, 0);
  assert.equal(res.questions.length, 1);
  const again = await c.mailRecu({ de: 'gaspard@ag2r.fr', objet: 'Votre contrat', conversation_id: 'C9', internet_id: '<n@ag2r.fr>', recu: '2026-11-20T09:00:00Z' });
  assert.equal(again.questions.length, 0, 'le même mail ne repose pas la question');
});

test('Relance : une newsletter de la même société ne ferme rien ; un ancien mail non plus', () => {
  const r = { statut: 'ouverte', destinataires: ['fabien@cleerz.fr'], mail_internet_id: '<a@b>', conversation_id: 'C', envoye_a_instant: '2026-11-09T10:00:00Z' };
  assert.equal(reponseFerme(r, { de: 'news@cleerz.fr', conversation_id: 'X', recu: '2026-11-10T00:00:00Z' }), 'non');
  assert.equal(reponseFerme(r, { de: 'fabien@cleerz.fr', in_reply_to: '<a@b>', recu: '2026-11-01T00:00:00Z' }), 'non');
  assert.equal(reponseFerme(r, { de: 'fchelli@altedis.com', in_reply_to: '<a@b>', recu: '2026-11-12T00:00:00Z' }), 'non', 'mon propre mail n’est pas une réponse');
  assert.equal(reponseFerme(r, { de: 'fabien@cleerz.fr', conversation_id: 'C', recu: '2026-11-12T00:00:00Z' }), 'certain');
});

test('Relance sans date : 5 jours ouvrés après l’envoi ; le jour venu elle est dans ma journée', async () => {
  assert.equal(prochaineRelanceParDefaut('2026-11-26'), '2026-12-03');
  assert.equal(ajouterJoursOuvres('2026-11-27', 1), '2026-11-30');
  const c = neuf();
  await c.creerRelance({ objet: 'Devis climatisation', contact: 'Solutions Clim', envoye_le: JOUR });
  assert.equal(maJournee({ relances: c.base.tables.qg_relances }, '2026-12-02').reste, 0);
  const j = maJournee({ relances: c.base.tables.qg_relances }, '2026-12-03');
  assert.equal(j.reste, 1);
  assert.match(j.lignes[0].titre, /^Relancer Solutions Clim : Devis climatisation/);
});

test('Relance : après 2 relances sans réponse, Mon QG demande de décider', async () => {
  const c = neuf();
  const r = await c.creerRelance({ objet: 'Factures 2019', contact: 'ImmocitiZ', envoye_le: '2026-10-26' });
  await c.relanceEnvoyee(r.relance.id, '2026-11-02');
  assert.equal(relancesADecider(c.base.tables.qg_relances, '2026-12-31').length, 0);
  await c.relanceEnvoyee(r.relance.id, '2026-11-12');
  assert.equal(relancesADecider(c.base.tables.qg_relances, '2026-11-19').length, 1);
});

test('Vue Mois : un point par jour, échéances et relances comptées à part ; fermées exclues', () => {
  const p = pointsDuMois([
    { statut: 'ouverte', genre: 'echeance', prochaine: '2026-12-15' },
    { statut: 'ouverte', genre: 'attente', prochaine: '2026-12-15' },
    { statut: 'fermee', genre: 'attente', prochaine: '2026-12-15' },
    { statut: 'ouverte', genre: 'attente', prochaine: '2027-01-05' }
  ], '2026-12');
  assert.deepEqual(p, { '2026-12-15': { echeances: 1, relances: 1 } });
});

// ---------- 4. Agenda : pas de rendez-vous sans heure, pas de rendez-vous en silence ----------
test('Agenda : sans heure précise ce n’est pas un rendez-vous', () => {
  assert.equal(preparerRendezVous({ titre: 'Réviser l’anglais', date: '2026-11-27', heure: null }).erreur, 'sans_heure');
  const p = preparerRendezVous({ titre: 'Réviser l’anglais', date: '2026-11-27', heure: '15:00', duree_min: 60 });
  assert.equal(p.graph.end.dateTime, '2026-11-27T16:00:00');
  assert.equal(p.graph.singleValueExtendedProperties[0].value, p.cle);
  const tard = preparerRendezVous({ titre: 'Train de nuit', date: '2026-11-27', heure: '23:30', duree_min: 90 });
  assert.equal(tard.graph.end.dateTime, '2026-11-28T01:00:00');
});

// ---------- 5. Mails : rangement prudent ----------
test('Rangement : jamais un mail non lu sauf expéditeur sans intérêt ; réglé = rangé au passage suivant (28/11)', () => {
  assert.equal(peutRanger({ lu: false }, { nuit: true }), false, 'cas SNCF : non lu, jamais rangé');
  assert.equal(peutRanger({ lu: false }, { sansInteret: true }), true);
  assert.equal(peutRanger({ lu: true }, { nuit: false }), true, '28/11 : plus besoin d’attendre la nuit');
  assert.equal(peutRanger({ lu: true }, { nuit: true }), true);
  assert.equal(peutRanger({ lu: true }, { nuit: true, tacheOuverte: true }), false);
  assert.equal(peutRanger({ lu: true, drapeau: 'flagged' }, { nuit: true, sansInteret: true }), false);
});

// ---------- 6. Dossiers ----------
test('Dossier : objectif de fin gardé ; fini = ses attentes se ferment, ses tâches sont rendues (D7)', async () => {
  const c = neuf();
  assert.equal((await c.objectifDossier('D1', '')).action, 'refus');
  await c.objectifDossier('D1', 'Appartement Suffren vendu et acte signé');
  assert.equal((await c.base.etats('objectif:D1'))[''].texte, 'Appartement Suffren vendu et acte signé');
  const r = await c.creerRelance({ objet: 'Compromis signé par le notaire', contact: 'Maître Dupont', prochaine: '2026-12-10', dossier_id: 'D1', forcer: true });
  const t = await c.creerTache({ titre: 'Appeler le notaire', dossier_id: 'D1', forcer: true });
  const f = await c.finirDossier('D1', 'Vente Suffren');
  assert.deepEqual(f.attentes_fermees, ['Compromis signé par le notaire']);
  assert.deepEqual(f.taches_ouvertes.map((x) => x.id), [t.tache.id]);
  assert.equal(c.base.tables.qg_relances.find((x) => x.id === r.relance.id).ferme_raison, 'dossier_fini');
  assert.ok((await c.base.etats('dossier-fini:D1'))['']);
});

test('R8 : 2 relances sans réponse → une question (relancer, appeler, attendre, abandonner), pas reposée avant 14 jours', async () => {
  const c = neuf();
  const jp = () => JOUR;
  const r = await c.creerRelance({ objet: 'Devis toiture', contact: 'Toitures Martin', prochaine: jp(), forcer: true });
  await c.base.modifier('qg_relances', r.relance.id, { nb_relances: 2 }, c.base.tables.qg_relances[0].version);
  assert.equal(await c.deciderRelances(), 1);
  const q = c.base.tables.qg_questions.find((x) => x.cle.startsWith('decider:'));
  assert.deepEqual(q.choix, ['Oui', 'Non'], 'Oui / Non seulement (04/12)');
  assert.deepEqual(q.contexte.vrai, { Oui: 'Appeler', Non: 'Attendre 2 semaines' }, 'QUE2 (spec § 4.10) : « Tu appelles X pour A ? »');
  await c.repondre(q.id, 'Appeler');
  assert.ok(c.base.tables.qg_taches.some((t) => /^Appeler Toitures Martin pour Devis toiture/.test(t.titre)));
  await c.base.modifier('qg_relances', r.relance.id, { prochaine: jp() }, c.base.tables.qg_relances[0].version);
  assert.equal(await c.deciderRelances(), 0, 'décidé il y a moins de 14 jours');
});

// ---------- 7. Oral : lecture immédiate des phrases courtes ----------
test('Oral : « mets un rendez-vous demain à 15 h » compris sans IA', () => {
  assert.deepEqual(lirePhraseRapide('mets un rendez-vous demain à 15 h avec le dentiste', JOUR), { type: 'rdv', titre: 'RDV le dentiste', date: '2026-11-27', heure: '15:00' });
  assert.deepEqual(lirePhraseRapide('rdv lundi 9h30 notaire', JOUR), { type: 'rdv', titre: 'RDV notaire', date: '2026-11-30', heure: '09:30' });
  assert.equal(lirePhraseRapide('rdv avec le notaire demain', JOUR), null, 'sans heure : on demande, on ne devine pas');
  assert.deepEqual(lirePhraseRapide('rappelle-moi d’appeler Fabien vendredi', JOUR), { type: 'tache', titre: 'Appeler Fabien', date: '2026-11-27', heure: null });
  assert.deepEqual(lirePhraseRapide('relance Vanessa dans 5 jours', JOUR), { type: 'relance', titre: 'Vanessa', date: '2026-12-01', heure: null });
  assert.equal(lirePhraseRapide('déplace le dentiste à jeudi', JOUR), null, 'déplacer = vérifier l’existant : passe à l’IA');
  assert.equal(lirePhraseRapide('quel temps fait-il', JOUR), null);
});

test('Oral : dates en français', () => {
  const q = (s) => lireQuand(s, JOUR);
  assert.equal(q('le 3 décembre').date, '2026-12-03');
  assert.equal(q('le 1er janvier').date, '2027-01-01');
  assert.equal(q('le 3/12').date, '2026-12-03');
  assert.equal(q('le 15/11').date, '2027-11-15', 'date passée = l’an prochain');
  assert.equal(q('après-demain').date, '2026-11-28');
  assert.equal(q('jeudi').date, '2026-12-03', '« jeudi » dit un jeudi = la semaine prochaine');
  assert.equal(q('ce jeudi').date, JOUR);
  assert.equal(q('dans 2 semaines').date, '2026-12-10');
  assert.equal(q('à 15 heures').heure, '15:00');
  assert.equal(q('à 8h et demie').heure, '08:30');
  assert.equal(q('à midi').heure, '12:00');
  assert.equal(q('le 31/02').date, null);
});

// ---------- Similarité ----------
test('Similarité : même chose formulée autrement, et choses différentes bien séparées', () => {
  assert.ok(similarite('Appeler Fabien pour le volet', 'Téléphoner à Fabien (volet)') >= 0.8);
  assert.ok(similarite('Payer la TH Arles', "Payer la taxe d'habitation d'Arles") >= 0.8);
  assert.ok(similarite('Appeler Fabien', 'Appeler Vanessa') < 0.5);
  assert.ok(similarite('Facture Orange octobre', 'Facture Orange novembre') < 0.8, 'deux mois différents ne sont pas la même chose');
  assert.equal(empreinte('RE: Volet roulant Fabien'), empreinte('fabien volet roulant'));
  assert.equal(comparer('x', []).verdict, 'nouveau');
});

test('Cette semaine : 7 jours, le 1er jour inclut le retard', () => {
  const s = cetteSemaine({ taches: [{ statut: 'ouverte', date: '2026-11-20', titre: 'a' }, { statut: 'ouverte', date: '2026-11-29', titre: 'b' }] }, JOUR);
  assert.equal(s.length, 7);
  assert.equal(s[0].taches.length, 1);
  assert.equal(s[3].taches.length, 1);
});

test('Ordre : Franck réordonne les cartes à la main, l’ordre est gardé (T11)', async () => {
  const c = neuf();
  const a = await c.creerTache({ titre: 'Appeler la banque BRED' });
  const b = await c.creerTache({ titre: 'Envoyer les photos Airbnb' });
  await c.creerTache({ titre: 'Lire le contrat Pennylane' });
  // TAC8 (08/12) : une place à la main = codeOrdre(jour, rang), valable ce jour-là seulement (insertion)
  const { codeOrdre } = await import('../api/_coeur/regles.js');
  await c.ordonnerTache(b.tache.id, codeOrdre(JOUR, 0));
  await c.ordonnerTache(a.tache.id, codeOrdre(JOUR, 1));
  const j = maJournee({ taches: c.base.tables.qg_taches }, JOUR);
  assert.deepEqual(j.lignes.map((l) => l.titre), ['Envoyer les photos Airbnb', 'Appeler la banque BRED', 'Lire le contrat Pennylane']);
});

// ---------- Transfert depuis Notion (G1) ----------
import { planifierTaches, planifierRelances, transferer } from '../api/_coeur/transfert.js';

test('Transfert : seules les tâches ouvertes passent ; rendez-vous et habitudes à part ; « Plus tard » devient la date', () => {
  const p = planifierTaches([
    { id: 'n1', type: 'Tâche', title: 'Appeler la BRED', date: { start: '2026-11-20' }, created: '2026-11-01T10:00:00Z' },
    { id: 'n2', type: 'Tâche', title: 'Faite', archived: true },
    { id: 'n3', type: 'Agenda', title: 'Dentiste', date: { start: '2026-11-27T15:00:00+01:00' } },
    { id: 'n8', type: 'Tâche', title: 'Tennis à midi', date: { start: '2026-11-17T12:00:00+01:00' } },
    { id: 'n9', type: 'Tâche', title: 'Déposer les retours Amazon', date: { start: '2026-11-27T09:00:00+01:00' }, created: '2026-11-25T10:00:00Z' },
    { id: 'n4', type: 'Habitude', title: 'Sport' },
    { id: 'n5', type: 'Tâche', title: 'Ranger la cave', created: '2026-09-01T10:00:00Z' },
    { id: 'n6', type: 'Tâche', title: 'Méditer', frequence: 'Chaque jour' },
    { id: 'n7', type: 'Tâche', title: 'Lire le bail', date: { start: '2026-11-10' }, reporte: '2026-12-02', created: '2026-11-02T10:00:00Z' }
  ], JOUR);
  assert.deepEqual(p.taches.map((t) => [t.notion_id, t.date]), [['n5', null], ['n1', '2026-11-20'], ['n7', '2026-12-02'], ['n9', '2026-11-27']]);
  assert.equal(p.taches[0].un_jour_depuis, '2026-09-01');
  assert.equal(p.taches[3].detail, 'Prévu à 09 h 00');
  assert.deepEqual(p.rendezVous.map((r) => r.id), ['n3', 'n8']);
  assert.equal(p.ignores.length, 2);
});

test('Transfert : doublons actuels fusionnés, relancer deux fois ne recrée rien (cas TH Arles)', async () => {
  const c = neuf();
  const items = [
    { id: 'a', type: 'Tâche', title: 'Appeler Fabien pour le volet roulant', date: { start: '2026-11-25' }, created: '2026-11-20T10:00:00Z' },
    { id: 'b', type: 'Tâche', title: 'Téléphoner à Fabien : volet roulant', date: { start: '2026-11-26' }, created: '2026-11-21T10:00:00Z' }
  ];
  const relances = [
    { id: 'r1', statut: 'En attente', dossier: "Taxe d'habitation 2026 Arles (1 489 €) : si pas de solution, bloquer le paiement avant le 15/12", contact: 'SIP Arles (impots.gouv)', envoye_le: '2026-11-03', prochaine_relance: '2026-12-10' },
    { id: 'r2', statut: 'En attente', dossier: 'TH Arles 2026 : réponse du SIP à la nouvelle réclamation (avant de payer le 15/12)', contact: 'SIP Arles (impots.gouv) – Mme Verlhac, 04 90 99 48 00', envoye_le: '2026-11-26', prochaine_relance: '2026-12-08' },
    { id: 'r3', statut: 'Répondu', dossier: 'Ancienne', contact: 'X' },
    { id: 'r4', statut: 'En attente', dossier: 'Explication de prélèvement', contact: 'GitHub', envoye_le: '2026-11-20', prochaine_relance: '2026-11-27', notes: 'envoi:2026-11-20T08:18:34Z cid:AAQkADFh=' }
  ];
  const b1 = await transferer(c, { items, relances }, JOUR);
  assert.equal(c.base.tables.qg_taches.length, 1);
  assert.equal(b1.taches.fusionnees, 1);
  assert.equal(c.base.tables.qg_relances.length, 2, 'TH Arles : une seule relance + GitHub');
  assert.equal(c.base.tables.qg_relances.find((r) => r.contact === 'GitHub').conversation_id, 'AAQkADFh=');
  const avant = { t: c.base.tables.qg_taches.length, r: c.base.tables.qg_relances.length, q: c.base.tables.qg_questions.length };
  await transferer(c, { items, relances }, JOUR);
  assert.deepEqual({ t: c.base.tables.qg_taches.length, r: c.base.tables.qg_relances.length, q: c.base.tables.qg_questions.length }, avant, 'relancé = rien de nouveau');
});

test('Transfert : relances fermées dans Notion ignorées, adresses retrouvées dans les notes', () => {
  const r = planifierRelances([{ id: 'x', statut: 'Relancé', dossier: 'Devis', contact: 'Inès <ines@exemple.fr>', notes: 'copie à paul@exemple.fr' }, { id: 'y', statut: 'Clos', dossier: 'z' }]);
  assert.equal(r.length, 1);
  assert.deepEqual(r[0].destinataires, ['ines@exemple.fr', 'paul@exemple.fr']);
});

test('Même personne : même adresse, ou noms en commun malgré les précisions (cas SIP Arles)', async () => {
  const { memeContact } = await import('../api/_coeur/index.js');
  assert.ok(memeContact('SIP Arles (impots.gouv)', 'SIP Arles (impots.gouv) ; conciliateurfiscal13@dgfip.finances.gouv.fr'));
  assert.ok(memeContact('SIP Arles (impots.gouv)', 'SIP Arles (impots.gouv) – Mme Verlhac, 04 90 99 48 00'));
  assert.ok(memeContact('Inès <ines@x.fr>', 'I. Fontanella <ines@x.fr>'));
  assert.ok(!memeContact('Vanessa Soubrier (Fideliance)', 'Marie Soubise (Fideliance)'));
  assert.ok(!memeContact('GitHub', 'GPE'));
});

test('Échéance : elle entre dans ma journée la veille, marquée « demain dernier délai » (E3)', () => {
  const r = [{ id: 'e', statut: 'ouverte', genre: 'echeance', objet: 'Payer la TH Arles', prochaine: '2026-12-15' }];
  assert.equal(maJournee({ relances: r }, '2026-12-13').reste, 0);
  const j = maJournee({ relances: r }, '2026-12-14');
  assert.equal(j.reste, 1);
  assert.equal(j.lignes[0].detail, 'demain dernier délai');
});

test('Tableau : chaque chose dans une seule colonne, dans l’ordre du temps', async () => {
  const { tableau, dateDeColonne } = await import('../api/_coeur/regles.js');
  const cols = tableau({
    taches: [
      { id: 'a', statut: 'ouverte', titre: 'Retard', date: '2026-11-20' },
      { id: 'b', statut: 'ouverte', titre: 'Demain', date: '2026-11-27' },
      { id: 'c', statut: 'ouverte', titre: 'Semaine', date: '2026-11-30' },
      { id: 'd', statut: 'ouverte', titre: 'Plus tard', date: '2026-12-20' },
      { id: 'e', statut: 'ouverte', titre: 'Un jour', date: null },
      { id: 'f', statut: 'faite', titre: 'Faite', date: JOUR }
    ],
    relances: [
      { id: 'r1', statut: 'ouverte', genre: 'attente', objet: 'Due', prochaine: JOUR },
      { id: 'r2', statut: 'ouverte', genre: 'attente', objet: 'Pas encore', prochaine: '2026-12-03' },
      { id: 'e1', statut: 'ouverte', genre: 'echeance', objet: 'Payer', prochaine: '2026-11-27' },
      { id: 'e2', statut: 'ouverte', genre: 'echeance', objet: 'Déclarer', prochaine: '2026-12-15' }
    ]
  }, JOUR);
  const ids = Object.fromEntries(cols.map((c) => [c.cle, c.cartes.map((x) => x.id)]));
  assert.deepEqual(ids, { aujourdhui: ['a', 'r1', 'e1'], demain: ['b'], semaine: ['c'], plus_tard: ['e2', 'd'], un_jour: ['e'], attente: ['r2'] });
  assert.equal(dateDeColonne('demain', JOUR), '2026-11-27');
  assert.equal(dateDeColonne('un_jour', JOUR), null);
  assert.equal(dateDeColonne('semaine', JOUR), undefined);
});

test('Sorte de tâche : action, ou action liée à un mail (Franck, 27/11)', async () => {
  const { sorteTache } = await import('../api/_coeur/regles.js');
  assert.equal(sorteTache({ titre: 'Appeler Fabien' }), 'action');
  assert.equal(sorteTache({ titre: 'Répondre à Cesare', source_id: 'outlook:AAkAL' }), 'mail');
  assert.equal(sorteTache({ titre: 'Lire la note', mail_lien: 'https://outlook' }), 'mail');
});

test('Question en deux lignes : le sujet en gras, dessous la question courte', async () => {
  const { presenter } = await import('../api/_coeur/api.js');
  const p = presenter({ texte: 'x', action: { type: 'meme_tache', existant: 't1', donnees: { titre: 'Terminer le cycle intensif' } } }, { taches: [{ id: 't1', titre: 'Terminer le cycle préparatoire' }] });
  assert.equal(p.titre, 'Terminer le cycle intensif');
  assert.equal(p.sous, 'Tu as déjà la tâche « Terminer le cycle préparatoire ». C’est la même chose ?');
  assert.ok(p.oui && p.non, '04/12 : ce que Oui et Non déclenchent est dit');
  const r = presenter({ texte: 'x', action: { type: 'meme_relance', existant: 'r1', donnees: { contact: 'Vanessa Soubrier (Fideliance)', objet: 'Espace impots.gouv pro : création bloquée' } } }, { relances: [{ id: 'r1', objet: 'Fideliance : FEC 2025, accusé de dépôt liasse LMNP corrigée' }] });
  assert.ok(r.titre.startsWith('Vanessa Soubrier · Espace impots.gouv') && r.titre.length <= 48);
  assert.equal(r.oui, 'je n’ajoute rien', 'la question dit ce que Oui déclenche');
});

test('Questions sans objet (élément fermé ou déjà daté) : jamais montrées', async () => {
  const { presenter } = await import('../api/_coeur/api.js');
  const taches = [{ id: 't1', titre: 'A', date: null }, { id: 't2', titre: 'B', date: '2026-12-10' }];
  assert.equal(presenter({ action: { type: 'reunir_taches', garder: 't1', retirer: 'tX' } }, { taches }).inutile, true);
  assert.equal(presenter({ action: { type: 'un_jour', tache: 't2' } }, { taches }).inutile, true, 'déjà datée');
  assert.equal(presenter({ action: { type: 'rattacher', table: 'qg_taches', id: 'tX' } }, { taches }).inutile, true);
  assert.equal(presenter({ action: { type: 'decider_relance', relance: 'rX' } }, { relances: [] }).inutile, true);
  assert.ok(!presenter({ action: { type: 'un_jour', tache: 't1' }, contexte: { titre: 'A' } }, { taches }).inutile);
});

test('Question « réponse reçue » : dit le mail et l’attente ; inutile si l’attente est close', async () => {
  const { presenter } = await import('../api/_coeur/api.js');
  const q = { texte: 'noreply@ca-paris.fr a écrit « Votre virement est effectué » : c\'est la réponse pour « CA : virement » ?', action: { type: 'fermer_relance', relance: 'r1' } };
  const p = presenter(q, { relances: [{ id: 'r1', objet: 'CA : virement' }] });
  // REL3 (spec § 4.10) : le texte est « Ce mail de X du 3/12 est la réponse pour A ? » ; le mail est cité dans l'objet de la carte
  assert.equal(p.objet, 'Votre virement est effectué', 'le mail cité');
  assert.equal(p.sous, 'Ce mail de noreply@ca-paris.fr est la réponse pour « virement » ?');
  assert.equal(presenter(q, { relances: [] }).inutile, true);
});

test('Question de la fermeture seule : montre la preuve trouvée (fichier ou mail, date), pas « Mail de Un contact »', async () => {
  const { presenter } = await import('../api/_coeur/api.js');
  const texte = 'Fichier « 2026-11-24 - La Poste - Avis de réception » le 24/11 : ça règle « Accusé réception réclamation amende » ?';
  const p = presenter({ texte, action: { type: 'fermer_relance', relance: 'r1' }, contexte: { preuve: true, titre: 'Accusé réception réclamation amende', sous: texte } }, { relances: [{ id: 'r1', objet: 'Accusé réception réclamation amende' }] });
  assert.equal(p.sous, 'Tu as déjà reçu « Accusé réception réclamation amende » ?'); // REL3 (spec § 4.10)
  assert.equal(p.objet, '2026-11-24 - La Poste - Avis de réception', 'le fichier trouvé reste cité sur la carte');
  assert.equal(p.titre, 'Fichier reçu le 24/11');
  assert.ok(!/Un contact/.test(p.titre));
});

test('Programme : actions, échéances et relances sur la semaine, le mois, l’année ; retard en tête', async () => {
  const { programme } = await import('../api/_coeur/regles.js');
  const d = {
    taches: [
      { id: 'a', statut: 'ouverte', titre: 'En retard', date: '2026-11-20' },
      { id: 'b', statut: 'ouverte', titre: 'Mardi', date: '2026-12-01' },
      { id: 'c', statut: 'ouverte', titre: 'Dans 3 semaines', date: '2026-12-17', source_id: 'outlook:x' },
      { id: 'd', statut: 'ouverte', titre: 'Sans date', date: null },
      { id: 'e', statut: 'faite', titre: 'Faite', date: JOUR }
    ],
    relances: [
      { id: 'r', statut: 'ouverte', genre: 'attente', objet: 'GitHub', prochaine: '2026-11-30' },
      { id: 'x', statut: 'ouverte', genre: 'echeance', objet: 'Payer TH', prochaine: '2026-12-15' },
      { id: 'y', statut: 'fermee', genre: 'attente', objet: 'Réglée', prochaine: '2026-11-28' }
    ]
  };
  const s = programme(d, JOUR, 'semaine');
  assert.deepEqual(s.compteurs, { actions: 2, echeances: 0, relances: 1 });
  assert.equal(s.groupes[0].titre, 'En retard');
  const m = programme(d, JOUR, 'mois');
  assert.deepEqual(m.compteurs, { actions: 3, echeances: 1, relances: 1 });
  assert.ok(m.groupes.some((g) => g.titre === 'Semaine du 14/12'));
  const sd = programme(d, JOUR, 'sansdate');
  assert.deepEqual(sd.groupes.map((g) => g.cartes.map((c) => c.id)), [['d']]);
});

test('Synchro de transition : nouveau dans Notion → ajouté ; coché dans Notion → fermé ; déplacé dans Notion → nouvelle date', async () => {
  const { synchroniser } = await import('../api/_coeur/transfert.js');
  const c = neuf();
  const items = [
    { id: 'n1', type: 'Tâche', title: 'Appeler la BRED', date: { start: '2026-11-26' }, created: '2026-11-20T10:00:00Z', edited: '2026-11-20T10:00:00Z' },
    { id: 'n2', type: 'Tâche', title: 'Lire le contrat Pennylane', date: { start: '2026-11-26' }, created: '2026-11-21T10:00:00Z', edited: '2026-11-21T10:00:00Z' }
  ];
  const relances = [{ id: 'r1', statut: 'En attente', dossier: 'Devis clim', contact: 'Solutions' }];
  await synchroniser(c, { items, relances }, JOUR);
  assert.equal(c.base.tables.qg_taches.filter((t) => t.statut === 'ouverte').length, 2);
  // dans l'ancienne appli : n1 cochée (archivée), n2 déplacée au 30/11, une nouvelle tâche, relance close
  const items2 = [{ ...items[1], date: { start: '2026-11-30' }, edited: '2099-01-01T00:00:00Z' }, { id: 'n3', type: 'Tâche', title: 'Consulter le message impots.gouv', date: { start: JOUR }, created: '2026-11-26T08:00:00Z', edited: '2026-11-26T08:00:00Z' }];
  const confirmer = async (genre, id) => (genre === 'tache' ? (id === 'n1' ? { ferme: true, fait: true } : { ferme: false }) : { ferme: true, raison: 'reponse' });
  const b = await synchroniser(c, { items: items2, relances: [] }, JOUR, { confirmer });
  const parNotion = (id) => c.base.tables.qg_taches.find((t) => t.notion_id === id);
  assert.equal(parNotion('n1').statut, 'faite');
  assert.equal(parNotion('n2').date, '2026-11-30');
  assert.equal(parNotion('n3').statut, 'ouverte');
  assert.equal(c.base.tables.qg_relances[0].statut, 'fermee');
  assert.equal(b.fermees, 2);
  const avant = JSON.stringify(c.base.tables.qg_taches.map((t) => [t.id, t.statut, t.date]));
  await synchroniser(c, { items: items2, relances: [] }, JOUR, { confirmer });
  assert.equal(JSON.stringify(c.base.tables.qg_taches.map((t) => [t.id, t.statut, t.date])), avant, 'relancer ne change rien');
});

test('Claude et l’oral passent par le cœur : doublon reconnu avant de créer, création et cochage reportés', async () => {
  const pont = await import('../api/_coeur/pont.js');
  const base = baseMemoire();
  pont.brancherBase(base);
  try {
    assert.equal((await pont.verdictTache('Appeler Fabien pour le volet')).verdict, 'nouveau');
    await pont.tacheCreee({ id: 'notion-1', title: 'Appeler Fabien pour le volet', date: { start: '2026-11-27' } }, { detail: 'Volet roulant Courbevoie' });
    const v = await pont.verdictTache('Téléphoner à Fabien (volet)');
    assert.equal(v.verdict, 'meme');
    assert.equal(v.proche.id, 'notion-1', 'Claude reçoit l’id Notion qu’il connaît');
    await pont.tacheModifiee('notion-1', { fait: true });
    assert.equal(base.tables.qg_taches[0].statut, 'faite');
    await pont.relanceCreee({ id: 'notion-r', dossier: 'Taxe d’habitation Arles 2026', contact: 'SIP Arles (impots.gouv)', envoye_le: '2026-11-03', prochaine_relance: '2026-12-10' });
    const r = await pont.verdictRelance({ dossier: 'TH Arles : réponse du SIP', contact: 'SIP Arles – Mme Verlhac' });
    assert.notEqual(r.verdict, 'nouveau', 'même personne déjà attendue : jamais une 2e relance sans question');
    await pont.relanceModifiee('notion-r', 'repondu');
    assert.equal(base.tables.qg_relances[0].statut, 'fermee');
  } finally { pont.brancherBase(null); }
});

test('« Fait, j’attends une réponse » : la tâche est faite et une relance part à 5 jours ouvrés, avec la personne du mail', async () => {
  const { agir, contactDe } = await import('../api/_coeur/api.js');
  assert.deepEqual(contactDe('Amazon (retour@amazon.fr) : 3 colis à déposer'), { contact: 'Amazon <retour@amazon.fr>', adresses: ['retour@amazon.fr'] });
  const c = coeur({ base: baseMemoire() });
  const t = await c.creerTache({ titre: 'Répondre au SIP d’Arles', detail: 'SIP Arles (sip.arles@dgfip.finances.gouv.fr) : message sur la réclamation' });
  const r = await agir({ action: 'faite_attente', id: t.tache.id }, c);
  assert.ok(r.ok);
  assert.equal(c.base.tables.qg_taches[0].statut, 'faite');
  const rel = c.base.tables.qg_relances[0];
  assert.equal(rel.statut, 'ouverte');
  assert.deepEqual(rel.destinataires, ['sip.arles@dgfip.finances.gouv.fr']);
  assert.match(r.message, /^Fait\. Relance le \d\d\/\d\d$/);
});

test('Dossiers : une seule liste (plus de Projets / Suivis), avec l’objectif de fin', async () => {
  const { agir, lireVue, lecteurs } = await import('../api/_coeur/api.js');
  const c = coeur({ base: baseMemoire() });
  const avant = lecteurs.projets;
  lecteurs.projets = async () => [{ id: 'p1', titre: 'Vente Suffren', etat: 'En cours' }, { id: 'p2', titre: 'Amende Opel', etat: 'En attente' }];
  try {
    await agir({ action: 'objectif', id: 'p1', texte: 'Acte de vente signé' }, c);
    const v = await lireVue('projets', {}, c);
    assert.deepEqual(v.projets.map((p) => [p.id, p.objectif]), [['p1', 'Acte de vente signé'], ['p2', null]]);
    assert.ok(v.projets.every((p) => !('genre' in p)), 'plus de genre projet / suivi');
    assert.equal((await agir({ action: 'genre_dossier', id: 'p1', genre: 'suivi' }, c)).ok, false, 'le tri Projets / Suivis n’existe plus');
  } finally { lecteurs.projets = avant; }
});

test('Brouillon de Claude lié à sa tâche : son envoi coche la tâche et pose une seule question « tu attends une réponse ? »', async () => {
  const { lierBrouillon, envoiTraite, verifierBrouillons } = await import('../api/_coeur/brouillons.js');
  const c = neuf();
  const t = await c.creerTache({ titre: 'Répondre au SIP d’Arles', source_id: 'outlook:MAIL1' });
  const lien = await lierBrouillon(c, 'jeton', { brouillonId: 'BROUILLON1', repondreA: 'MAIL1' });
  assert.deepEqual(lien, { lie: true, tache: 'Répondre au SIP d’Arles' });
  // envoyé vers une autre adresse, avec un autre objet : le lien tient par l'identifiant
  const m = { toRecipients: [{ emailAddress: { name: 'Mme Verlhac', address: 'verlhac@dgfip.fr' } }], sentDateTime: '2026-11-27T10:00:00Z', internetMessageId: '<env1@altedis.com>', conversationId: 'CONV9' };
  const r = await envoiTraite(c, 'BROUILLON1', m);
  assert.equal(r.tache_cochee, 'Répondre au SIP d’Arles');
  assert.equal(c.base.tables.qg_taches.find((x) => x.id === t.tache.id).statut, 'faite');
  assert.equal(c.base.tables.qg_questions.length, 1);
  assert.equal(await envoiTraite(c, 'BROUILLON1', m), null, 'jamais traité deux fois');
  await c.repondre(c.base.tables.qg_questions[0].id, 'Oui');
  const rel = c.base.tables.qg_relances[0];
  assert.equal(rel.mail_internet_id, '<env1@altedis.com>', 'la relance se fermera seule quand la réponse arrivera dans ce fil');
  // filet de sécurité : un brouillon lié envoyé sans alerte Outlook est rattrapé par la synchro
  const t2 = await c.creerTache({ titre: 'Envoyer le bail à Inès', date: JOUR });
  await lierBrouillon(c, 'jeton', { brouillonId: 'BROUILLON2', tache: t2.tache.id });
  const avant = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ isDraft: false, toRecipients: [{ emailAddress: { address: 'ines@x.fr' } }], sentDateTime: '2026-11-27T11:00:00Z' }) });
  try { assert.deepEqual(await verifierBrouillons(c, 'jeton'), { envoyes: 1, supprimes: 0 }); } finally { globalThis.fetch = avant; }
  assert.equal(c.base.tables.qg_taches.find((x) => x.id === t2.tache.id).statut, 'faite');
});

test('Robots du tri : une réponse ne ferme une relance que si elle est certaine ; sinon question', async () => {
  const { certitudeReponse } = await import('../api/_coeur/robots.js');
  const rep = (de, conv) => ({ from: { emailAddress: { address: de } }, conversationId: conv, receivedDateTime: '2026-11-27T10:00:00Z' });
  const adresses = ['dba@pouletimmobilier.fr'];
  assert.equal(certitudeReponse({}, rep('dba@pouletimmobilier.fr', 'CONV1'), adresses, 'CONV1'), 'certain');
  assert.equal(certitudeReponse({}, rep('sa@pouletimmobilier.fr', 'CONV1'), adresses, 'CONV1'), 'probable', 'un collègue dans le même fil : question');
  assert.equal(certitudeReponse({}, rep('dba@pouletimmobilier.fr', 'AUTRE'), adresses, 'CONV1'), 'probable', 'même personne, autre fil : question');
  assert.equal(certitudeReponse({}, rep('news@pouletimmobilier.fr', 'AUTRE'), adresses, 'CONV1'), 'probable', 'même société : question, jamais fermeture');
  assert.equal(certitudeReponse({}, rep('promo@decathlon.fr', 'AUTRE'), adresses, 'CONV1'), 'non');
  assert.equal(certitudeReponse({}, rep('jean@gmail.com', 'AUTRE'), ['paul@gmail.com'], 'CONV1'), 'non', 'Gmail : jamais par le domaine');
});

test('Robots du tri : rendez-vous d’un mail = question (jamais posé seul) ; attente d’un mail envoyé sans doublon', async () => {
  const robots = await import('../api/_coeur/robots.js');
  const base = baseMemoire();
  robots.brancherBase(base);
  try {
    const m = { id: 'M1', internetMessageId: '<m1@doctolib.fr>', subject: 'Votre RDV', from: { emailAddress: { name: 'Doctolib' } } };
    const r = { titre: 'Dentiste Dr Fontanella', jour: '2026-12-03', heure: '11:00', etat: 'nouveau' };
    await robots.questionRdv(m, r);
    await robots.questionRdv(m, r);
    assert.equal(base.tables.qg_questions.length, 1, 'jamais deux fois la même question');
    assert.equal(base.tables.qg_questions[0].action.type, 'creer_rdv');
    assert.match(base.tables.qg_questions[0].contexte.sous, /^Ajouter à l'agenda le 03\/12 à 11 h/);
    const env = { sentDateTime: '2026-11-27T09:00:00Z', subject: 'Documents', internetMessageId: '<e1@altedis.com>', conversationId: 'C1', toRecipients: [{ emailAddress: { name: 'GPE', address: 'gpe@massy.fr' } }] };
    const a1 = await robots.attenteDepuisEnvoi(env, { quoi: 'Accusé de réception', contact: 'GPE' });
    const a2 = await robots.attenteDepuisEnvoi(env, { quoi: 'Accusé de réception', contact: 'GPE' });
    assert.equal(a1.action, 'cree');
    assert.notEqual(a2.action, 'cree', 'le même mail envoyé ne crée jamais deux relances');
    assert.equal(base.tables.qg_relances.length, 1);
    assert.equal(base.tables.qg_relances[0].mail_internet_id, '<e1@altedis.com>');
  } finally { robots.brancherBase(null); }
});

test('Rendez-vous confirmé dans un mail (jour + heure, à venir) : posé seul, puis OK / Annuler ; sinon question', async () => {
  const { rdvDirect } = await import('../api/_coeur/regles.js');
  const { rdvValide, rdvDuSite } = await import('../api/_rdvmail.js');
  const conf = { titre: 'RDV mentor Uncode', jour: '2026-12-05', heure: '10:00', etat: 'pris', confirme: true };
  assert.equal(rdvDirect(conf, '2026-11-28'), true);
  assert.equal(rdvDirect({ ...conf, confirme: false }, '2026-11-28'), false, 'proposition : question');
  assert.equal(rdvDirect({ ...conf, heure: null }, '2026-11-28'), false, 'sans heure : question');
  assert.equal(rdvDirect({ ...conf, etat: 'deplace' }, '2026-11-28'), false, 'déplacement : question');
  assert.equal(rdvDirect({ ...conf, etat: 'annule' }, '2026-11-28'), false, 'annulation : question');
  assert.equal(rdvDirect({ ...conf, jour: '2026-11-27' }, '2026-11-28'), false, 'passé : rien de seul');
  assert.equal(rdvValide({ ...conf, confirme: 'oui' }, new Date('2026-11-28T10:00:00Z')).confirme, false, 'seul true compte');
  const uncode = rdvValide({ titre: 'RDV de suivi Uncode', jour: '2026-12-04', heure: '14:30', heure_fin: '15:30', fuseau: 'Europe/London', etat: 'pris', confirme: true }, new Date('2026-11-28T10:00:00Z'));
  assert.deepEqual([uncode.jour, uncode.heure, uncode.heure_fin, uncode.confirme], ['2026-12-04', '15:30', '16:30', true], '14h30 Londres = 15h30 Paris');
  assert.equal(rdvValide({ ...conf, heure: '14:30', fuseau: 'GMT' }, new Date('2026-11-28T10:00:00Z')).heure, '15:30');
  assert.equal(rdvValide({ ...conf, jour: '2027-07-02', heure: '14:30', fuseau: 'Europe/London' }, new Date('2026-11-28T10:00:00Z')).heure, '15:30', 'été : +1 h aussi');
  assert.equal(rdvValide({ ...conf, heure: '23:30', fuseau: 'America/New_York' }, new Date('2026-11-28T10:00:00Z')).jour, '2026-12-06', 'change de jour');
  assert.equal(rdvValide({ ...conf, fuseau: 'Pays/Inconnu' }, new Date('2026-11-28T10:00:00Z')).confirme, false, 'fuseau inconnu : question');
  assert.equal(rdvValide({ ...conf, fuseau: 'Europe/Paris' }, new Date('2026-11-28T10:00:00Z')).heure, '10:00');
  const site = rdvDuSite({ from: { emailAddress: { address: 'no-reply@doctolib.fr' } }, subject: 'Confirmation de votre rendez-vous', bodyPreview: 'Rendez-vous le 3 décembre à 11h00 avec Dr Martin', receivedDateTime: '2026-11-28T10:00:00Z' });
  assert.equal(site.confirme, true);
  const robots = await import('../api/_coeur/robots.js');
  const base = baseMemoire();
  robots.brancherBase(base);
  try {
    const m = { id: 'M2', internetMessageId: '<u1@uncode>', subject: 'Rendez-vous confirmé', from: { emailAddress: { name: 'Uncode School' } } };
    let poses = 0;
    const poser = async () => { poses++; return { fait: 'cree', id: 'EV1' }; };
    assert.equal(await robots.rdvAjouteSeul(m, conf, poser), true);
    assert.equal(await robots.rdvAjouteSeul(m, conf, poser), true);
    assert.equal(poses, 1, 'jamais posé deux fois');
    const q = base.tables.qg_questions[0];
    assert.deepEqual(q.choix, ['Oui', 'Non']);
    assert.deepEqual(q.contexte.vrai, { Oui: 'OK', Non: 'Annuler' });
    assert.equal(q.action.evenement, 'EV1');
    assert.match(q.contexte.sous, /^Ajouté à l'agenda le 05\/12 à 10 h \(mail de Uncode School\)/);
    const m3 = { ...m, id: 'M3', internetMessageId: '<u3@uncode>' };
    assert.equal(await robots.rdvAjouteSeul(m3, conf, async () => ({ erreur: 'Outlook 500' })), false, 'échec : la question prend le relais');
    assert.equal(await robots.rdvAjouteSeul({ ...m, id: 'M4', internetMessageId: '<u4>' }, conf, async () => ({ fait: 'deja' })), true);
    assert.equal(base.tables.qg_questions.length, 1, 'déjà dans l’agenda : rien à dire');
  } finally { robots.brancherBase(null); }
});

test('Claude (appli Claude) : voit les questions de Mon QG et y répond comme sur l’accueil, jamais deux fois', async () => {
  const pont = await import('../api/_coeur/pont.js');
  const base = baseMemoire();
  pont.brancherBase(base);
  try {
    const c = coeur({ base });
    const t = await c.creerTache({ titre: 'Appeler le notaire', date: JOUR });
    await c.poserQuestion({ cle: 'test:claude', texte: 'Même chose ?', action: { type: 'meme_tache', existant: t.tache.id, donnees: { titre: 'Téléphoner au notaire', date: JOUR } } });
    const { liste: qs, en_attente } = await pont.questionsOuvertes();
    assert.equal(qs.length, 1, '04/12 : une seule question à la fois pour Claude');
    assert.equal(en_attente, 0);
    assert.ok(qs[0].si_oui && qs[0].de, 'dit qui et ce que Oui déclenche');
    assert.ok(qs[0].id && qs[0].titre && qs[0].question && qs[0].choix.includes('Oui'));
    const mauvais = await pont.repondreQuestion(qs[0].id, 'Peut-être');
    assert.equal(mauvais.ok, false, 'choix inconnu refusé');
    const r = await pont.repondreQuestion(qs[0].id, 'Oui');
    assert.equal(r.ok, true);
    assert.equal((await pont.repondreQuestion(qs[0].id, 'Oui')).message, 'Déjà répondu');
    assert.equal((await pont.questionsOuvertes()).liste.length, 0, 'répondue : ne revient pas');
  } finally { pont.brancherBase(null); }
});

test('Jamais de chevauchement : le créneau de travail est poussé à la place libre la plus proche (9 h–19 h)', async () => {
  const { placerCreneau } = await import('../api/_coeur/regles.js');
  const h = (x) => { const [a, b] = x.split(':').map(Number); return a * 60 + b; };
  // vendredi 4/12 : rendez-vous Uncode 15h30–16h30 ; la Compta (3 h) ne tient plus l'après-midi → le matin
  assert.deepEqual(placerCreneau([{ jour: '2026-12-04', debut: h('15:30'), fin: h('16:30') }], { jour: '2026-12-04', debut: h('15:00'), duree: 180 }), { jour: '2026-12-04', debut: h('12:30') });
  assert.deepEqual(placerCreneau([{ jour: '2026-12-04', debut: h('09:00'), fin: h('16:30') }], { jour: '2026-12-04', debut: h('15:00'), duree: 180 }), { jour: '2026-12-07', debut: h('09:00') }, 'journée pleine : lundi (jour ouvré) 9 h');
  assert.equal(placerCreneau([], { jour: '2026-12-04', debut: h('08:00'), duree: 11 * 60 }), null, 'trop long : pas de place');
  // e2e Outlook simulé
  const { eviterChevauchement } = await import('../api/_rdvmail.js');
  const ev = (id, s, e, o = {}) => ({ id, subject: id, start: { dateTime: s }, end: { dateTime: e }, isAllDay: false, isCancelled: false, categories: o.cat || [], attendees: o.att || [], isOrganizer: true, showAs: 'busy' });
  const agenda = [ev('Compta', '2026-12-04T14:00:00', '2026-12-04T17:00:00'), ev('Réunion client', '2026-12-04T14:45:00', '2026-12-04T15:15:00', { att: [{}] }), ev('Uncode', '2026-12-04T14:30:00', '2026-12-04T15:30:00')];
  const patches = [];
  const vrai = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => {
    if (o.method === 'PATCH') { patches.push({ u, corps: JSON.parse(o.body) }); return { ok: true, status: 200, json: async () => ({}) }; }
    return { ok: true, status: 200, json: async () => ({ value: agenda }) };
  };
  try {
    const r = await eviterChevauchement('AT', { debut: new Date('2026-12-04T14:30:00Z'), fin: new Date('2026-12-04T15:30:00Z'), id: 'Uncode' });
    assert.deepEqual(r.deplaces.map((d) => [d.titre, d.apres.jour, d.apres.heure, d.apres.fin]), [['Compta', '2026-12-04', '12:30', '15:30']], 'Compta → 12h30–15h30, juste avant le rendez-vous');
    assert.deepEqual(r.conflits.map((x) => x.titre), ['Réunion client'], 'une réunion avec invités n’est jamais bougée');
    assert.equal(patches.length, 1);
  } finally { globalThis.fetch = vrai; }
  const robots = await import('../api/_coeur/robots.js');
  const base = baseMemoire();
  robots.brancherBase(base);
  try {
    const ch = { deplaces: [{ id: 'E1', titre: 'Compta', avant: {}, apres: { jour: '2026-12-04', heure: '09:00', fin: '12:00' } }], conflits: [{ id: 'E2', titre: 'Réunion client' }] };
    await robots.signalerChevauchement(ch, 'RDV de suivi Uncode');
    await robots.signalerChevauchement(ch, 'RDV de suivi Uncode');
    assert.equal(base.tables.qg_questions.length, 2, 'jamais deux fois');
    assert.equal(base.tables.qg_questions[0].contexte.sous, 'Déplacé ven. 04/12 09h–12h (place prise par « RDV de suivi Uncode »)');
    assert.deepEqual(base.tables.qg_questions[0].choix, ['Oui', 'Non']);
    assert.deepEqual(base.tables.qg_questions[0].contexte.vrai, { Oui: 'OK', Non: 'Annuler' });
  } finally { robots.brancherBase(null); }
});

test('Mail envoyé qui ressemble à une tâche ouverte : une question (jamais cochée seule) ; Oui, j’attends = tâche faite + relance', async () => {
  const { tacheRegleeParEnvoi } = await import('../api/_liens.js');
  const envoi = { subject: "Demande de conciliation – Taxe d'habitation 2026 – Arles", texte: "j'ai répondu au SIP par la messagerie sécurisée d'impots.gouv avec le dossier de ma réclamation", toRecipients: [{ emailAddress: { name: 'Conciliateur fiscal', address: 'conciliateurfiscal13@dgfip.finances.gouv.fr' } }] };
  const v = tacheRegleeParEnvoi({ titre: 'Consulte le message sur impots.gouv.fr concernant ta réclamation' }, envoi);
  assert.ok(v.score >= 0.5 && v.score < 0.8, 'question, jamais cochée seule');
  assert.equal(tacheRegleeParEnvoi({ titre: 'Faire les achats chez IKEA' }, envoi).score, 0);
  const robots = await import('../api/_coeur/robots.js');
  const base = baseMemoire();
  robots.brancherBase(base);
  try {
    const c = coeur({ base });
    const t = await c.creerTache({ titre: 'Consulte le message sur impots.gouv.fr concernant ta réclamation', date: JOUR, notion_id: 'N-IMPOTS' });
    const m = { ...envoi, id: 'E1', internetMessageId: '<e1@altedis>', sentDateTime: '2026-11-27T09:10:00Z', conversationId: 'CV' };
    const q = await robots.questionEnvoiTache(m, { id: 'N-IMPOTS' });
    assert.equal(await robots.questionEnvoiTache(m, { id: 'N-IMPOTS' }).then((x) => x.id), q.id, 'jamais deux fois');
    assert.match(q.contexte.sous, /^Ton mail à Conciliateur fiscal/);
    const r = await c.repondre(q.id, 'Oui, j’attends sa réponse');
    assert.equal((await base.un('qg_taches', 'id', t.tache.id)).statut, 'faite');
    assert.equal(r.resultat.relance_action, 'cree');
    assert.equal(base.tables.qg_relances[0].destinataires[0], 'conciliateurfiscal13@dgfip.finances.gouv.fr');
  } finally { robots.brancherBase(null); }
});

test('Brief du matin fabriqué par Mon QG : phrases claires, heures de Paris, dates exactes, 8 lignes au plus', async () => {
  const { fabriquerBrief } = await import('../api/_coeur/brief.js');
  const auj = '2026-11-28';
  const b = fabriquerBrief({
    taches: [
      { statut: 'ouverte', date: '2026-11-27', titre: 'Retire tes actifs numériques de Binance avant le 31 décembre' },
      { statut: 'ouverte', date: auj, titre: 'Faire les achats chez IKEA' },
      { statut: 'faite', date: auj, titre: 'Déjà fait' }
    ],
    relances: [
      { statut: 'ouverte', genre: 'attente', prochaine: auj, contact: 'Vanessa (gestion)', objet: 'charges LMNP' },
      { statut: 'ouverte', genre: 'echeance', prochaine: '2026-11-30', objet: 'Pinel' }
    ],
    evenements: [
      { titre: 'Mots de passe des sites dans l’outil LMNP', debut: '2026-11-28T10:00' },
      { titre: '⏰ Dans 1 h : RDV de suivi Uncode School', debut: '2026-12-04T14:30' },
      { titre: 'RDV de suivi Uncode School', debut: '2026-12-04T15:30' }
    ],
    questions: [{}, {}]
  }, auj);
  assert.equal(b.lignes[0], 'Bonjour Franck, nous sommes samedi 28 novembre.');
  assert.equal(b.lignes[1], 'Rendez-vous aujourd’hui : 10h Mots de passe des sites dans l’outil LMNP.');
  assert.match(b.texte, /À faire \(2, dont 1 en retard\) : Retire tes actifs numériques de Binance avant le 31 décemb/);
  assert.match(b.texte, /À relancer : Vanessa \(charges LMNP\)\./);
  assert.match(b.texte, /Cette semaine : Pinel, dernier délai lundi 30\/11 et RDV de suivi Uncode School vendredi 4\/12 à 15h30\./);
  assert.ok(!/⏰|📅|🎯/.test(b.texte), 'sans émoji ni alarme');
  assert.match(b.texte, /2 questions t’attendent/);
  assert.ok(b.lignes.length <= 8);
});

test('Newsletter sûre (lien de désabonnement) rangée même non lue ; jamais une commande, un billet, un document', () => {
  const desab = [{ name: 'List-Unsubscribe', value: '<mailto:x@y>' }];
  assert.equal(estNewsletter({ entetes: desab, sujet: '7 × 7 € offerts pour le Black Friday', apercu: 'Les bonnes affaires se savourent' }), true);
  assert.equal(estNewsletter({ entetes: desab, sujet: 'Vos billets pour votre voyage', apercu: 'Votre billet OUIGO' }), false, 'cas SNCF/OUIGO : reste');
  assert.equal(estNewsletter({ entetes: desab, sujet: 'Un nouveau document « Avis d\'echeance » est disponible', apercu: '' }), false, 'AG2R : reste');
  assert.equal(estNewsletter({ entetes: desab, sujet: 'Votre commande 1648214603', apercu: '' }), false);
  assert.equal(estNewsletter({ entetes: [], sujet: 'Black Friday', apercu: '' }), false, 'sans lien de désabonnement : jamais sûr');
  assert.equal(estNewsletter({ entetes: [{ name: 'Precedence', value: 'bulk' }], sujet: 'Idées cadeaux', apercu: '' }), true);
  assert.equal(estNewsletter({ entetes: desab, sujet: 'Votre avis compte pour nous.', apercu: 'Livraison GRATUITE dès 25€ ! N’attends pas la fin du décompte' }), true, 'pub : « compte » et « livraison gratuite » ne la sauvent pas');
  assert.equal(estNewsletter({ entetes: desab, sujet: 'Votre livraison arrive demain', apercu: '' }), false);
});

test('Commentaire écrit ou dicté sur une tâche : noté daté, relu dans la feuille, la tâche ne bouge pas', async () => {
  const { agir, lireVue } = await import('../api/_coeur/api.js');
  const c = coeur({ base: baseMemoire() });
  const t = await c.creerTache({ titre: 'Appeler l’hôpital Rothschild', date: JOUR });
  const r = await agir({ action: 'commentaire', id: t.tache.id, genre: 'tache', texte: 'Injoignable, il faut se déplacer ou rappeler plus tard' }, c);
  assert.equal(r.message, 'Noté sur la tâche (aucun dossier relié)'); // sans fiche Notion reliée
  const v = await lireVue('notes', { id: t.tache.id }, c);
  assert.equal(v.notes.length, 1);
  assert.match(v.notes[0].texte, /Injoignable/);
  assert.equal(c.base.tables.qg_taches[0].statut, 'ouverte');
});

test('Commentaire : noté dans l’historique de la fiche du sujet, sans bouger le prochain point du Coach ni l’état', async () => {
  const { propsMiseAJour } = await import('../api/_dossiers.js');
  const d = { fiche: { ou: 'Réclamation envoyée', attend: '', etape: '', histo: [], documents: [] }, contact: '', question: 'Q ?', relances: 2, echeance: null, dernierFait: '2026-11-20' };
  const props = propsMiseAJour(d, { note: 'Appeler la banque : injoignable, rappeler lundi' }, '2026-12-03');
  assert.match(props['Détail'].rich_text[0].text.content, /03\/12 Appeler la banque : injoignable/);
  assert.equal(props['Reporté au'], undefined);
  assert.equal(props['Nombre de relances'].number, 2);
  const { ficheDe } = await import('../api/_coeur/miroir.js');
  assert.equal(await ficheDe('qg_taches', { titre: 'x' }, 'fiche-1'), 'fiche-1');
  assert.equal(await ficheDe('qg_taches', { titre: 'x' }), null);
});

test('Tâche venue d’un mail sans lien gardé : le lien est refait depuis l’identifiant du mail', async () => {
  const { lienMail } = await import('../api/_coeur/regles.js');
  assert.equal(lienMail({ mail_lien: 'https://x' }), 'https://x');
  assert.match(lienMail({ source_id: 'outlook:AAMkAGI2TG93AAA-_bbbbbbbbbbbb=' }), /ItemID=AAMkAGI2TG93AAA-_bbbbbbbbbbbb%3D/);
  assert.equal(lienMail({ source_id: 'notion:123' }), null);
});

test('Doublons : l’IA sûre réunit seule ; pas sûre = question ; « différent » = deux tâches', async () => {
  const juge = async (a, b) => /Binance/.test(a.titre || '') ? { verdict: 'meme', raison: 'même compte' } : /Wael/.test(a.titre || '') ? { verdict: 'different' } : { verdict: 'doute', certitude: 60 };
  const c = coeur({ base: baseMemoire(), aujourdhui: () => JOUR, juge });
  await c.creerTache({ titre: 'Vider le compte Binance avant le 29/11', date: JOUR });
  const r = await c.creerTache({ titre: 'Retire tes actifs numériques de Binance avant le 31 décembre', date: JOUR });
  assert.equal(r.raison, 'doublon_auto');
  assert.equal(c.base.tables.qg_taches.filter((t) => t.statut === 'ouverte').length, 1);
  // nuit : deux tâches déjà là (créées de force), réunies seules
  const c2 = coeur({ base: baseMemoire(), aujourdhui: () => JOUR, juge });
  await c2.creerTache({ titre: 'Vider le compte Binance', date: JOUR, forcer: true });
  await c2.creerTache({ titre: 'Retire tes actifs de Binance', date: JOUR, forcer: true });
  await c2.creerTache({ titre: 'Appeler la mairie d’Arles', date: JOUR, forcer: true });
  await c2.creerTache({ titre: 'Écrire à la mairie d’Arles pour le parking', date: JOUR, forcer: true });
  const b = await c2.nettoyerDoublons();
  assert.equal(b.reunies.length, 1);
  assert.equal(b.questions, 1);
  assert.equal(c2.base.tables.qg_taches.filter((t) => t.statut === 'ouverte').length, 3);
  // attentes en double (taxe d'habitation Arles) et rendez-vous = tâche
  const jugeR = async (a) => /Arles|Binance/i.test(a.objet || a.titre || '') ? { verdict: 'meme' } : { verdict: 'doute' };
  const c3 = coeur({ base: baseMemoire(), aujourdhui: () => JOUR, juge: jugeR });
  await c3.creerRelance({ objet: 'Taxe d’habitation 2026 Arles : bloquer le paiement avant le 15/12', contact: 'SIP Arles', prochaine: '2026-12-10', forcer: true });
  await c3.creerRelance({ objet: 'TH Arles 2026 : réponse du SIP à la réclamation', contact: 'SIP Arles – Mme Verlhac', prochaine: '2026-12-08', forcer: true });
  const t = await c3.creerTache({ titre: 'Retire tes actifs numériques de Binance avant le 31 décembre', date: JOUR });
  const b3 = await c3.nettoyerDoublons({ evenements: [{ id: 'ev1', titre: 'Vider le compte Binance', debut: JOUR + 'T15:00' }] });
  assert.equal(c3.base.tables.qg_relances.filter((r) => r.statut === 'ouverte').length, 1);
  assert.equal(c3.base.tables.qg_relances.find((r) => r.statut === 'ouverte').prochaine, '2026-12-08');
  assert.equal(b3.rdv, 1);
  assert.equal((await c3.base.etats('rdv-tache:')).ev1.tache, t.tache.id);
});

test('Rattachement au dossier : lien Notion repris, IA sûre, sinon question ; « Aucun dossier » retenu', async () => {
  const dossiers = [{ id: 'd-binance', titre: '· Binance : nouveaux frais sur le compte' }, { id: 'd-opel', titre: 'Amende Opel : commissaire de justice' }, { id: 'd-unschool', titre: 'Formation Unschool' }];
  const choisir = async (el) => /Binance/.test(el.titre || '') ? { verdict: 'sur', dossier: dossiers[0], choix: [dossiers[0]] }
    : /Couleur/.test(el.titre || '') ? { verdict: 'sur', dossier: 'aucun', choix: [] }
    : { verdict: 'doute', choix: [dossiers[1], dossiers[2]] };
  const c = coeur({ base: baseMemoire(), aujourdhui: () => JOUR, choisir, juge: async () => ({ verdict: 'different' }) });
  const t1 = await c.creerTache({ titre: 'Retire tes actifs de Binance', date: JOUR });
  const t2 = await c.creerTache({ titre: 'Terminer le cycle préparatoire', date: JOUR });
  await c.creerTache({ titre: 'Couleur Café : lire la note', date: JOUR });
  const t4 = await c.creerTache({ titre: 'Envoyer la preuve du recommandé', date: JOUR });
  const b = await c.rattacherDossiers({ dossiers, parentNotion: async (table, el) => (el.id === t2.tache.id ? 'd-unschool' : null) });
  const parId = (id) => c.base.tables.qg_taches.find((t) => t.id === id).dossier_id;
  assert.equal(parId(t1.tache.id), 'd-binance');
  assert.equal(parId(t2.tache.id), 'd-unschool');
  assert.equal(b.aucun, 1);
  assert.equal(b.questions, 1);
  const q = c.base.tables.qg_questions.find((x) => x.action.type === 'rattacher');
  assert.deepEqual(q.choix, ['Oui', 'Non']);
  assert.deepEqual(q.contexte.vrai, { Oui: 'Amende Opel : commissaire de justice', Non: 'Aucun dossier' });
  await c.repondre(q.id, 'Amende Opel : commissaire de justice');
  assert.equal(parId(t4.tache.id), 'd-opel');
  const b2 = await c.rattacherDossiers({ dossiers });
  assert.equal(b2.questions + b2.rattachees.length + b2.aucun, 0, 'rien à refaire la nuit suivante');
});

test('Petits dossiers « · » : deviennent une tâche (ou une attente) et la fiche est archivée ; Programme « Tout »', async () => {
  const { transformerPetitsDossiers } = await import('../api/_coeur/petits.js');
  const c = coeur({ base: baseMemoire(), aujourdhui: () => JOUR, juge: async () => ({ verdict: 'different' }) });
  const archives = [];
  const dossiers = [
    { id: 'p1', titre: '· Airbnb : séance photo pro avec Denis', fiche: { ou: 'Dates à confirmer', attend: '', etape: 'Répondre à Airbnb' }, prochain: '2026-12-05' },
    { id: 'p2', titre: '· Binance : nouveaux frais', fiche: { ou: 'Transfert en cours', attend: 'Binance : confirmation', etape: '' }, contact: 'Binance', prochain: '2026-12-10' },
    { id: 'g1', titre: 'AG2R : PER + baisse prévoyance', fiche: { ou: 'x' } }
  ];
  const b = await transformerPetitsDossiers(c, dossiers, async (d, note) => archives.push([d.id, note]), JOUR);
  assert.equal(b.length, 2);
  assert.deepEqual(archives.map((x) => x[0]), ['p1', 'p2']);
  assert.equal(c.base.tables.qg_taches[0].titre, 'Airbnb : séance photo pro avec Denis');
  assert.equal(c.base.tables.qg_relances[0].objet, 'Binance : nouveaux frais');
  const { programme } = await import('../api/_coeur/regles.js');
  const p = programme({ taches: [{ id: 'a', titre: 'Laver la voiture', date: null, statut: 'ouverte', un_jour_depuis: JOUR }, { id: 'b', titre: 'Payer', date: '2027-03-01', statut: 'ouverte' }], relances: [] }, JOUR, 'tout');
  assert.equal(p.total, 2);
  assert.ok(p.groupes.some((g) => g.cle === 'zz-sansdate'));
});

test('Oral : phrase courte comprise sans IA ; phrase longue = actions proposées par l’IA puis vérifiées ; rien de deviné', async () => {
  const { comprendre, valider } = await import('../api/_coeur/oral.js');
  let appels = 0;
  const ia = async () => { appels++; return [
    { genre: 'tache', titre: 'Rappeler l’hôpital Rothschild', date: '2026-11-30' },
    { genre: 'relance', objet: 'Devis dentaire', contact: 'Inès Fontanella' },
    { genre: 'rdv', titre: 'Dentiste', date: '2026-12-03' } // sans heure : refusé
  ]; };
  const r1 = await comprendre('rdv demain 15h dentiste', JOUR, { ia });
  assert.equal(r1.par, 'regles');
  assert.equal(appels, 0, 'phrase courte : aucun appel à l’IA');
  assert.deepEqual(r1.actions[0], { genre: 'rdv', titre: 'Dentiste', date: '2026-11-27', heure: '15:00', duree_min: 60, lieu: null });
  const r2 = await comprendre('je dois rappeler l’hôpital lundi et j’attends le devis de la dentiste, et le dentiste le 3', JOUR, { ia });
  assert.equal(r2.par, 'ia');
  assert.deepEqual(r2.actions.map((a) => a.genre), ['tache', 'relance', 'inconnu']);
  assert.equal(valider([{ genre: 'tache', titre: 'x', date: '30/11' }], JOUR)[0].genre, 'inconnu', 'date mal formée : pas exécutée');
  assert.equal(valider([{ genre: 'suppression_totale' }], JOUR)[0].genre, 'inconnu', 'genre inconnu : rien fait');
});

test('Oral : « j’ai appelé Fabien » coche la tâche ; plusieurs actions dans une phrase ; réponse courte', async () => {
  const { agir, lecteurs } = await import('../api/_coeur/api.js');
  const c = coeur({ base: baseMemoire() });
  await c.creerTache({ titre: 'Appeler Fabien pour le volet', date: JOUR });
  const avant = lecteurs.ia;
  lecteurs.ia = async () => [{ genre: 'faite', cible: 'appeler Fabien volet' }, { genre: 'tache', titre: 'Envoyer les photos du volet à Cleerz', date: 'aujourdhui' }];
  try {
    const r = await agir({ action: 'ajouter', texte: 'j’ai appelé Fabien pour le volet, il faut maintenant envoyer les photos à Cleerz' }, c);
    assert.match(r.message, /^C'est fait : « Appeler Fabien pour le volet » cochée · C'est fait : Envoyer les photos du volet à Cleerz$/);
    assert.equal(c.base.tables.qg_taches.find((t) => t.titre.startsWith('Appeler')).statut, 'faite');
  } finally { lecteurs.ia = avant; }
});

test('Micro ou Siri : « écris un mail à Vanessa » = gardé pour Claude (une seule fois), Claude le voit puis le coche', async () => {
  const { agir, lecteurs } = await import('../api/_coeur/api.js');
  const { valider } = await import('../api/_coeur/oral.js');
  assert.equal(valider([{ genre: 'pour_claude', demande: 'Écris un mail à Vanessa pour les charges LMNP' }], JOUR)[0].genre, 'pour_claude');
  assert.equal(valider([{ genre: 'pour_claude', demande: '' }], JOUR)[0].genre, 'inconnu');
  const base = baseMemoire();
  const c = coeur({ base });
  const avant = lecteurs.ia;
  lecteurs.ia = async () => [{ genre: 'pour_claude', demande: 'Écris un mail à Vanessa pour les charges LMNP' }];
  try {
    const r = await agir({ action: 'ajouter', texte: 'écris un mail à Vanessa pour les charges LMNP' }, c);
    assert.equal(r.ok, true);
    assert.match(r.message, /^C'est noté pour Claude/);
    assert.match((await agir({ action: 'ajouter', texte: 'écris un mail à Vanessa pour les charges LMNP' }, c)).message, /Déjà demandé à Claude/);
  } finally { lecteurs.ia = avant; }
  const pont = await import('../api/_coeur/pont.js');
  pont.brancherBase(base);
  try {
    const l = await pont.demandesPourClaude();
    assert.equal(l.length, 1);
    assert.equal(l[0].demande, 'Écris un mail à Vanessa pour les charges LMNP');
    assert.equal((await pont.demandeFaite(l[0].id, 'Brouillon prêt dans Outlook')).ok, true);
    assert.equal((await pont.demandesPourClaude()).length, 0);
  } finally { pont.brancherBase(null); }
  const { comprendre } = await import('../api/_coeur/oral.js');
  let vu = null;
  await comprendre('écris un mail à Vanessa', JOUR, { ia: async (t) => { vu = t; return [{ genre: 'pour_claude', demande: t }]; } });
  assert.equal(vu, 'écris un mail à Vanessa', 'jamais pris pour une simple tâche par les règles rapides');
  const { cleSiri } = await import('../api/_coeur/siri.js');
  const ancien = process.env.APP_PASSWORD;
  process.env.APP_PASSWORD = 'secret-test';
  try { assert.match(cleSiri(), /^[0-9a-f]{24}$/); } finally { if (ancien === undefined) delete process.env.APP_PASSWORD; else process.env.APP_PASSWORD = ancien; }
});

test('« C’est la même que… » : deux tâches réunies en une, l’autre rangée sans être comptée faite', async () => {
  const { agir } = await import('../api/_coeur/api.js');
  const c = coeur({ base: baseMemoire() });
  const a = await c.creerTache({ titre: 'Finir les 5 chapitres Uncode', date: '2026-11-30', detail: 'Cycle préparatoire' });
  const b = await c.creerTache({ titre: 'Terminer le cycle préparatoire', date: JOUR, forcer: true });
  const r = await agir({ action: 'reunir', id: b.tache.id, avec: a.tache.id }, c);
  assert.match(r.message, /^Réunies en une seule/);
  const ouvertes = c.base.tables.qg_taches.filter((t) => t.statut === 'ouverte');
  assert.equal(ouvertes.length, 1);
  assert.equal(ouvertes[0].date, JOUR, 'la date la plus proche est gardée');
  assert.equal(c.base.tables.qg_taches.find((t) => t.id === b.tache.id).statut, 'supprimee');
});

test('Synchro (audit 27/11) : jamais fermé sans fiche fermée confirmée ; jamais ce qui vient d’être créé ; doublon fusionné jamais recréé', async () => {
  const { synchroniser } = await import('../api/_coeur/transfert.js');
  const c = neuf();
  // tâche à heure passée : absente de la liste planifiée mais toujours ouverte dans Notion → reste ouverte
  const items = [
    { id: 'h1', type: 'Tâche', title: 'Appeler la banque', date: { start: '2026-11-26T14:00:00+01:00' }, created: '2026-11-25T10:00:00Z' },
    { id: 'a', type: 'Tâche', title: 'Appeler Fabien volet', date: { start: JOUR }, created: '2026-11-20T10:00:00Z' },
    { id: 'b', type: 'Tâche', title: 'Appeler Fabien pour le volet', date: { start: JOUR }, created: '2026-11-21T10:00:00Z' }
  ];
  const t = await c.creerTache({ titre: 'Appeler la banque', date: '2026-11-26', notion_id: 'h1' });
  let lectures = 0;
  const confirmer = async () => { lectures++; return { ferme: false }; };
  await synchroniser(c, { items, relances: [], lu_a: '2099-01-01T00:00:00Z' }, JOUR, { confirmer });
  assert.equal(c.base.tables.qg_taches.find((x) => x.id === t.tache.id).statut, 'ouverte');
  // créée après le début de la lecture de Notion : jamais touchée, même absente de Notion
  const c3 = neuf();
  const neuve3 = await c3.creerTache({ titre: 'Tâche toute neuve', date: JOUR, notion_id: 'pas-encore-lue' });
  await synchroniser(c3, { items: [], relances: [], lu_a: new Date(Date.now() - 60000).toISOString() }, JOUR, { confirmer: async () => ({ ferme: true, fait: true }) });
  assert.equal(c3.base.tables.qg_taches.find((x) => x.id === neuve3.tache.id).statut, 'ouverte', 'créée après la lecture : jamais fermée');
  // doublon b fusionné dans a : une fois a cochée, b n'est jamais recréée
  const c4 = neuf();
  await synchroniser(c4, { items: items.slice(1), relances: [] }, JOUR, { confirmer });
  assert.equal(c4.base.tables.qg_taches.filter((x) => x.statut === 'ouverte').length, 1);
  await c4.terminerTache(c4.base.tables.qg_taches[0].id);
  await synchroniser(c4, { items: items.slice(1), relances: [] }, JOUR, { confirmer });
  assert.equal(c4.base.tables.qg_taches.filter((x) => x.statut === 'ouverte').length, 0, 'le doublon ne revient pas');
  // effacée dans Notion (rangée sans « Fait le ») = effacée dans le cœur, jamais comptée faite
  const c5 = neuf();
  await c5.creerTache({ titre: 'Lire la note Couleur Café', date: JOUR, notion_id: 'z' });
  await synchroniser(c5, { items: [], relances: [], lu_a: '2099-01-01T00:00:00Z' }, JOUR, { confirmer: async () => ({ ferme: true, fait: false }) });
  assert.equal(c5.base.tables.qg_taches[0].statut, 'supprimee');
  assert.equal(lectures, 0, 'une fiche encore ouverte dans Notion n’est même pas relue');
});

test('Rappel la veille à 19 h, juste aussi au changement d’heure ; année : retard puis aujourd’hui en tête', async () => {
  const { rappelVeille } = await import('../api/_coeur/index.js');
  assert.equal(rappelVeille('2026-12-03', '11:00'), 16 * 60);
  assert.equal(rappelVeille('2027-03-28', '11:00'), 15 * 60, 'nuit du passage à l’heure d’été : une heure de moins');
  assert.equal(rappelVeille('2026-10-25', '11:00'), 17 * 60, 'nuit du passage à l’heure d’hiver : une heure de plus');
  const { programme } = await import('../api/_coeur/regles.js');
  const p = programme({ taches: [{ id: 'a', statut: 'ouverte', titre: 'Aujourd’hui', date: JOUR }, { id: 'b', statut: 'ouverte', titre: 'Fin du mois', date: '2026-11-30' }, { id: 'c', statut: 'ouverte', titre: 'Retard', date: '2026-11-01' }] }, JOUR, 'annee');
  assert.deepEqual(p.groupes.map((g) => g.titre), ['En retard', 'Aujourd’hui', 'novembre 2026']);
});

test('PC : vue Mois (un point par genre et par jour) et métriques (faites par semaine, fiabilité)', async () => {
  const { moisDetail, metriques } = await import('../api/_coeur/regles.js');
  const d = { taches: [{ id: 't', statut: 'ouverte', titre: 'A', date: '2026-11-28' }], relances: [{ id: 'r', statut: 'ouverte', genre: 'echeance', objet: 'Payer', prochaine: '2026-12-15' }], evenements: [{ titre: 'Dentiste', debut: '2026-11-30T15:00' }] };
  const m = moisDetail(d, '2026-11', JOUR);
  assert.equal(m['2026-11-28'].taches.length, 1);
  assert.equal(m['2026-11-30'].rdv.length, 1);
  assert.ok(!m['2026-12-15'], 'autre mois : absent');
  const x = metriques({
    taches: [{ statut: 'faite', fait_le: '2026-11-25T10:00:00Z' }, { statut: 'faite', fait_le: '2026-11-26T22:30:00Z' }, { statut: 'ouverte' }],
    relances: [{ statut: 'fermee', ferme_raison: 'reponse', envoye_le: '2026-11-20', ferme_le: '2026-11-24', genre: 'attente' }],
    historique: [{ action: 'creee' }, { action: 'creee' }, { action: 'fusionnee' }, { action: 'reunie' }],
    questions: [{ statut: 'ouverte' }, { statut: 'repondue' }]
  }, JOUR);
  assert.equal(x.semaines[7].faites, 2);
  assert.equal(x.delai_moyen_jours, 4);
  assert.equal(x.doublons_evites, 1);
  assert.equal(x.erreurs_pour_100, 50);
});

test('Revue du dimanche : expéditeurs douteux → règle permanente ; « Un jour » > 30 j ; objectif de fin ; une seule revue par semaine', async () => {
  const revue = await import('../api/_coeur/revue.js');
  const c = coeur({ base: baseMemoire() });
  await revue.noterDouteux(c.base, 'promo@inconnu.fr', 'Inconnu Promo');
  await revue.noterDouteux(c.base, 'promo@inconnu.fr', 'Inconnu Promo');
  await c.base.inserer('qg_taches', { cle: 'vieille', titre: 'Ranger la cave', statut: 'ouverte', date: null, un_jour_depuis: '2026-09-01' });
  await c.base.etatEcrire('objectif:S1', { texte: 'Amende payée', le: '2026-11-01' });
  const lecteurs = { projets: async () => [{ id: 'P1', titre: 'Vente Suffren' }, { id: 'S1', titre: 'Amende' }], proposerObjectif: async () => 'Appartement Suffren vendu et acte signé' };
  const b = await revue.revueDimanche(c, { lecteurs, forcer: true });
  assert.deepEqual(b, { expediteurs: 1, un_jour: 1, objectifs: 1 }, 'objectif proposé à tout dossier qui n’en a pas (S1 en a un) ; dossiers sans étape : DOS4, plus le dimanche');
  assert.ok((await revue.revueDimanche(c, { lecteurs })).deja, 'une seule revue par semaine');
  const q = (k) => c.base.tables.qg_questions.find((x) => x.cle.startsWith(k));
  assert.deepEqual(q('unjour:').choix, ['Oui', 'Non']);
  assert.deepEqual(q('unjour:').contexte.vrai, { Oui: 'Dans une semaine', Non: 'Garder' });
  await c.repondre(q('expediteur:').id, 'Oui');
  assert.deepEqual(await revue.reglesExpediteurs(c.base), { 'promo@inconnu.fr': true });
  await revue.noterDouteux(c.base, 'promo@inconnu.fr', 'x');
  assert.equal((await c.base.etats('douteux:promo@inconnu.fr'))[''].nb, 2, 'règle connue : plus jamais noté douteux');
  await c.repondre(q('unjour:').id, 'Garder');
  const { jourParis: jp } = await import('../api/_coeur/dates.js');
  assert.equal(c.base.tables.qg_taches[0].un_jour_depuis, jp(), 'gardée : 30 jours de plus avant de reposer la question');
  await c.repondre(q('objectif:P1').id, 'Oui');
  assert.equal((await c.base.etats('objectif:P1'))[''].texte, 'Appartement Suffren vendu et acte signé');
});

// ---------- 03/12 : l'IA lit la réponse avant de fermer une attente ----------
test('Réponse lue : accusé de réception → attente gardée ; question → close + tâche ; doute → question Oui/Non', async () => {
  const { lireReponse, titreRepondre } = await import('../api/_coeur/lecteur.js');
  const env = { contact: 'Elsan', destinataires: ['contact@elsan.fr'], conversation_id: 'E1', envoye_le: '2026-11-26', envoye_a_instant: '2026-11-26T10:00:00Z' };
  const mail = (id) => ({ id, internet_id: `<${id}@elsan.fr>`, de: 'contact@elsan.fr', de_nom: 'Elsan', objet: 'RE: facture', texte: '...', conversation_id: 'E1', recu: '2026-11-28T09:00:00Z', lien: 'https://x/' + id });
  const avec = (genre, demande = '') => coeur({ base: baseMemoire(), aujourdhui: () => JOUR, lire: async () => ({ genre, demande }) });

  let c = avec('accuse');
  let r = await c.creerRelance({ objet: 'Facture hôpital contestée', ...env });
  let res = await c.mailRecu(mail('a1'));
  assert.deepEqual(res.fermees, [], 'un « bien reçu » ne ferme pas');
  assert.equal(c.base.tables.qg_relances[0].statut, 'ouverte');
  const lus = await c.base.etats('accuse:');
  assert.ok(lus.a1, 'le mail est marqué : plus jamais repris pour une réponse');
  res = await c.mailRecu(mail('a1'), { lus });
  assert.deepEqual(res, { fermees: [], questions: [] });

  c = avec('question', 'envoyer la copie de la facture');
  r = await c.creerRelance({ objet: 'Facture hôpital contestée', ...env });
  res = await c.mailRecu(mail('q1'));
  assert.deepEqual(res.fermees, [r.relance.id]);
  assert.equal(c.base.tables.qg_taches.length, 1);
  assert.equal(c.base.tables.qg_taches[0].titre, 'Elsan demande : envoyer la copie de la facture');
  assert.equal(c.base.tables.qg_taches[0].mail_lien, 'https://x/q1');

  c = avec('doute');
  r = await c.creerRelance({ objet: 'Facture hôpital contestée', ...env });
  res = await c.mailRecu(mail('d1'));
  assert.deepEqual(res.fermees, []);
  assert.equal(res.questions.length, 1);
  assert.equal(c.base.tables.qg_relances[0].statut, 'ouverte');

  c = avec('reponse');
  r = await c.creerRelance({ objet: 'Facture hôpital contestée', ...env });
  res = await c.mailRecu(mail('r1'));
  assert.deepEqual(res.fermees, [r.relance.id]);

  // l'IA : sûre à moins de 90 % = doute ; pas d'IA = inconnu (ancienne règle)
  assert.equal((await lireReponse({ objet: 'x' }, mail('z'), { ia: async () => ({ genre: 'accuse', certitude: 70 }) })).genre, 'doute');
  assert.equal((await lireReponse({ objet: 'x' }, mail('z'), { ia: async () => null })).genre, 'inconnu');
  assert.equal((await lireReponse({ objet: 'x' }, mail('z'), { ia: async () => ({ genre: 'accuse', certitude: 95 }) })).genre, 'accuse');
  assert.equal(titreRepondre('Elsan <a@b.fr>', '', 'Votre dossier'), 'Répondre à Elsan (« Votre dossier »)');
});

// ---------- 03/12 : réponses déposées sur un site (impôts, Ameli, AG2R…) ----------
test('Site : avis « nouveau message dans votre espace » → tâche Lire ; attente due → tâche Vérifier ; jamais en double', async () => {
  const { avisDeSite, verifierSites, estAvisSite, siteDeAttente } = await import('../api/_coeur/sites.js');
  const c = coeur({ base: baseMemoire(), aujourdhui: () => JOUR });
  const a = (await c.creerRelance({ objet: 'Réclamation taxe d’habitation Arles', contact: 'SIP Arles (impots.gouv)', envoye_le: '2026-11-20', prochaine: '2026-11-25' })).relance;
  const autre = (await c.creerRelance({ objet: 'Devis toiture', contact: 'Martin Couverture', destinataires: ['martin@couverture.fr'], envoye_le: '2026-11-20', prochaine: '2026-11-25' })).relance;
  assert.equal(siteDeAttente(a).nom, 'impots.gouv');
  assert.equal(siteDeAttente(autre), null);
  const mail = { id: 'M1', de: 'ne-pas-repondre@dgfip.finances.gouv.fr', objet: 'Vous avez un nouveau message dans votre espace particulier', texte: '', lien: 'https://x' };
  assert.ok(estAvisSite(mail));
  assert.ok(!estAvisSite({ de: 'ne-pas-repondre@dgfip.finances.gouv.fr', objet: 'Code de connexion' }));
  let t = await avisDeSite(c, mail, JOUR);
  assert.deepEqual(t, ['Lire sur impots.gouv la réponse : Réclamation taxe d’habitation Arles']);
  assert.deepEqual(await avisDeSite(c, mail, JOUR), [], 'même mail relu : pas de 2e tâche');
  const apres = c.base.tables.qg_relances.find((x) => x.id === a.id);
  assert.ok(apres.prochaine > JOUR, 'attente repoussée de 7 jours');
  // B : l'autre attente (pas un site) n'est pas touchée ; une attente impôts due → Vérifier
  const b = (await c.creerRelance({ objet: 'Remboursement trop-perçu 2025', contact: 'Centre des impôts', envoye_le: '2026-11-01', prochaine: '2026-11-10', forcer: true })).relance;
  t = await verifierSites(c, JOUR);
  assert.deepEqual(t, ['Vérifier sur impots.gouv : Remboursement trop-perçu 2025']);
  assert.deepEqual(await verifierSites(c, JOUR), []);
  assert.ok(c.base.tables.qg_relances.find((x) => x.id === b.id).prochaine > JOUR);
});

test('Dossier que rien ne fait avancer (DOS4, plus la revue du dimanche) → « On ajoute une étape ? », Oui = une tâche du dossier', async () => {
  const { poserQuestionsEtape } = await import('../api/_coeur/dossiersVue.js');
  const { ajouterJours } = await import('../api/_coeur/dates.js');
  const c = coeur({ base: baseMemoire(), aujourdhui: () => JOUR });
  await c.creerTache({ titre: 'Relire le compromis', date: JOUR, dossier_id: 'P1' });
  const projets = async () => [{ id: 'P1', titre: 'Vente Suffren' }, { id: 'P2', titre: 'Hôpital Elsan' }, { id: 'P3', titre: '· Petit truc' }, { id: 'P4', titre: 'Vieux', etat: 'Terminé' }];
  await c.base.etatEcrire('dossier-sans-etape:p2', { le: ajouterJours(JOUR, -7) });
  const b = await poserQuestionsEtape(c, { projets, aujourdhui: JOUR, forcer: true });
  assert.equal(b.posees, 1, 'seul Elsan est sans étape depuis le 8e jour');
  const q = c.base.tables.qg_questions.find((x) => x.cle.startsWith('etape:P2'));
  assert.deepEqual(q.choix, ['Oui', 'Non']);
  assert.deepEqual(q.contexte.vrai, { Oui: 'Autre action', Non: 'Rien' }, 'QUE2 (spec § 4.10) : « On ajoute une étape au dossier D ? », Non = rien');
  await c.repondre(q.id, 'Oui');
  const t = c.base.tables.qg_taches.find((x) => x.titre === 'Choisir la prochaine action : Hôpital Elsan');
  assert.ok(t && t.dossier_id === 'P2');
  await poserQuestionsEtape(c, { projets, aujourdhui: JOUR, forcer: true });
  assert.equal(c.base.tables.qg_questions.filter((x) => x.cle.startsWith('etape:')).length, 1, 'Elsan avance maintenant : pas de nouvelle question');
});

// ---------- 03/12 : « Préparer la relance (brouillon) » ----------
test('Relance en brouillon : même fil (aux destinataires, pas à soi), sinon nouveau mail ; texte de secours si l’IA ne répond pas', async () => {
  const { preparerRelance, texteParDefaut } = await import('../api/_coeur/relanceBrouillon.js');
  const appels = [];
  const f = async (u, o = {}) => {
    appels.push({ u, m: o.method || 'GET', b: o.body ? JSON.parse(o.body) : null });
    const ok = (j) => ({ ok: true, json: async () => j });
    if (/\/me\/messages\?\$filter=/.test(u)) return ok({ value: [{ id: 'S1', from: { emailAddress: { address: 'fchelli@altedis.com' } }, toRecipients: [{ emailAddress: { address: 'gpe@ex.fr' } }, { emailAddress: { address: 'fchelli@altedis.com' } }], receivedDateTime: '2026-11-20T10:00:00Z', bodyPreview: 'Pouvez-vous me transmettre le devis ?' }] });
    if (/createReplyAll$/.test(u)) return ok({ id: 'B1', body: { content: '<html><body><p>historique</p></body></html>' } });
    if (o.method === 'PATCH') return ok({ id: 'B1', webLink: 'https://outlook/?ItemID=B1' });
    if (o.method === 'POST') return ok({ id: 'B2', webLink: 'https://outlook/?ItemID=B2' });
    return { ok: false, status: 404 };
  };
  const ia = async () => ({ texte: 'Bonjour,\n\nOù en est le devis ?\n\nSincères Salutations.\nFranck' });
  let b = await preparerRelance('AT', { objet: 'Devis GPE', contact: 'GPE', conversation_id: 'C1', destinataires: ['gpe@ex.fr'] }, { ia, f });
  assert.ok(b.ok && b.lien.includes('B1'));
  const patch = appels.find((x) => x.m === 'PATCH').b;
  assert.deepEqual(patch.toRecipients.map((x) => x.emailAddress.address), ['gpe@ex.fr'], 'jamais à soi-même');
  assert.match(patch.body.content, /Century Gothic[\s\S]*Où en est le devis[\s\S]*historique/);
  appels.length = 0;
  b = await preparerRelance('AT', { objet: 'Devis toiture', contact: 'Martin <martin@toit.fr>' }, { ia: async () => null, f });
  const post = appels.find((x) => x.m === 'POST').b;
  assert.equal(post.subject, 'Relance : Devis toiture');
  assert.equal(post.toRecipients[0].emailAddress.address, 'martin@toit.fr');
  assert.match(post.body.content, /Bonjour Martin,[\s\S]*Devis toiture[\s\S]*Sincères Salutations/);
  assert.equal((await preparerRelance('AT', { objet: 'X', contact: 'Inconnu' }, { ia, f })).ok, false, 'sans adresse : rien n’est créé');
  assert.match(texteParDefaut({ objet: 'Y', contact: 'SIP Arles', nb_relances: 1 }), /^Bonjour,\n\nJe reviens à nouveau/);
});

// ---------- 03/12 : échéance → Continuer (comment) ou Finir ----------
test('Échéance : Continuer → tâche demain dans le même dossier + échéance à J+7 ; « J’attends une réponse » → attente', async () => {
  const { agir } = await import('../api/_coeur/api.js');
  const { jourParis, ajouterJours } = await import('../api/_coeur/dates.js');
  const auj = jourParis();
  const c = coeur({ base: baseMemoire() });
  const e = (await c.creerRelance({ objet: 'Facture hôpital contestée', contact: 'Elsan', genre: 'echeance', prochaine: auj, dossier_id: 'D1' })).relance;
  let r = await agir({ action: 'continuer', id: e.id, comment: 'appel' }, c);
  assert.ok(r.ok, r.message);
  const t = c.base.tables.qg_taches[0];
  assert.equal(t.titre, 'Appeler à Elsan : Facture hôpital contestée');
  assert.equal(t.date, ajouterJours(auj, 1));
  assert.equal(t.dossier_id, 'D1');
  assert.equal(c.base.tables.qg_relances.find((x) => x.id === e.id).prochaine, ajouterJours(auj, 7));
  r = await agir({ action: 'continuer', id: e.id, comment: 'action', texte: 'Déposer le dossier à la mairie' }, c);
  assert.ok(c.base.tables.qg_taches.some((x) => x.titre === 'Déposer le dossier à la mairie (Facture hôpital contestée)'));
  r = await agir({ action: 'continuer', id: e.id, comment: 'attendre' }, c);
  assert.ok(r.ok, r.message);
  assert.equal(c.base.tables.qg_relances.find((x) => x.id === e.id).statut, 'fermee');
  assert.ok(c.base.tables.qg_relances.some((x) => x.genre === 'attente' && x.statut === 'ouverte' && x.dossier_id === 'D1'));
});

// ---------- 03/12 : « Préparer la réponse (brouillon) » sur une tâche mail ----------
test('Réponse en brouillon : dans le fil du mail reçu, ce que Franck a dit, style ; refus sans phrase ou sans mail', async () => {
  const { preparerReponse, idDuMail } = await import('../api/_coeur/relanceBrouillon.js');
  assert.equal(idDuMail({ source_id: 'mail:AAMk1234567890abcdefghij' }), 'AAMk1234567890abcdefghij');
  assert.equal(idDuMail({ mail_lien: 'https://outlook.office365.com/owa/?ItemID=AAMk%2Fab%2Bcd1234567890xyz&exvsurl=1' }), 'AAMk-ab_cd1234567890xyz');
  const appels = [];
  const f = async (u, o = {}) => {
    appels.push({ u, m: o.method || 'GET', b: o.body ? JSON.parse(o.body) : null });
    const ok = (j) => ({ ok: true, json: async () => j });
    if (/createReply$/.test(u)) return ok({ id: 'R1', body: { content: '<html><body><p>mail reçu</p></body></html>' } });
    if (o.method === 'PATCH') return ok({ webLink: 'https://outlook/?ItemID=R1' });
    return ok({ id: 'M1', subject: 'RDV', from: { emailAddress: { name: 'Lydie', address: 'l@x.fr' } }, uniqueBody: { content: 'Le 12 vous convient ?' } });
  };
  const t = { id: 'T1', titre: 'Répondre à Lydie', source_id: 'mail:AAMk1234567890abcdefghij' };
  let b = await preparerReponse('AT', t, 'ok pour le 12 à 10 h', { f, ia: async () => ({ texte: 'Bonjour Lydie,\n\nC’est bon pour le 12 à 10 h.\n\nSincères Salutations.\nFranck' }) });
  assert.ok(b.ok && b.repondreA === 'M1');
  assert.match(appels.find((x) => x.m === 'PATCH').b.body.content, /Century Gothic[\s\S]*le 12 à 10 h[\s\S]*mail reçu/);
  b = await preparerReponse('AT', t, 'ok pour le 12', { f, ia: async () => null });
  assert.ok(b.ok);
  assert.match(b.texte, /^Bonjour,\n\nOk pour le 12\.\n\nSincères Salutations\.\nFranck$/);
  assert.equal((await preparerReponse('AT', t, '', { f })).ok, false);
  assert.equal((await preparerReponse('AT', { titre: 'x' }, 'oui', { f })).ok, false);
});

test('Verrou du tri (03/12) : un seul à la fois, repris quand il est périmé ou lâché', async () => {
  const { baseMemoire } = await import('../api/_coeur/base.js');
  const b = baseMemoire();
  assert.equal(await b.prendreVerrou('verrou:tri', 65000, 1000), true);
  assert.equal(await b.prendreVerrou('verrou:tri', 65000, 1001), false); // deuxième tri lancé en même temps : refusé
  assert.equal(await b.prendreVerrou('verrou:tri', 65000, 70000), true); // périmé : repris
  await b.lacherVerrou('verrou:tri');
  assert.equal(await b.prendreVerrou('verrou:tri', 65000, 70001), true);
});

// 04/12 (Franck) : « un enfant de 10 ans doit comprendre la question, sinon ne la pose pas »
test('Questions claires : mots simples, jamais de jargon ; une question pas claire n’est pas montrée', async () => {
  const { presenter, questionClaire } = await import('../api/_coeur/api.js');
  const relances = [{ id: 'r1', objet: 'Correction déclaration 2025 (Pinel oublié) faite' }];
  const q = { id: 'q1', cree_le: '2026-12-05T10:09:00Z', choix: ['Oui', 'Non'], texte: 'Vanessa Soubrier a écrit « Votre déclaration » : c\'est la réponse pour « Correction » ?', action: { type: 'fermer_relance', relance: 'r1' }, contexte: { quand: '2026-12-04T09:00:00Z' } };
  const p = presenter(q, { relances, taches: [] });
  assert.ok(!p.inutile, JSON.stringify(p));
  assert.equal(p.sous, 'Ce mail de Vanessa Soubrier du 04/12 est la réponse pour « Correction déclaration 2025 (Pinel oublié) faite » ?'); // REL3 (spec § 4.10)
  for (const x of [p.sous, p.oui, p.non]) assert.doesNotMatch(x, /attente|close|\(Oui =/i);
  assert.equal(questionClaire({ titre: 'Mail', sous: 'Ce mail répond-il à ton attente « X » ? (Oui = attente close)' }), false);
  const vieille = presenter({ id: 'q2', choix: ['Oui', 'Non'], texte: 'x', contexte: { titre: 'Sujet', sous: 'Rattacher au guichet ?' }, action: { type: 'coach_claude' } }, {});
  assert.equal(vieille.inutile, true, 'pas claire = pas posée');
});

// 04/12 (Franck) : « est-ce la réponse ? » cite le bon document (fichier ou mail) avec SA date
test('Question « réponse reçue » : cite le vrai document, jamais « un contact » ni l’heure de la question', async () => {
  const { presenter } = await import('../api/_coeur/api.js');
  const relances = [{ id: 'r1', objet: 'Correction déclaration 2025 (Pinel oublié) faite par la comptable' }];
  const base = { id: 'q', cree_le: '2026-12-04T10:09:00Z', choix: ['Oui', 'Non'], action: { type: 'fermer_relance', relance: 'r1' } };
  // fichier (rattrapage des attentes)
  const f = presenter({ ...base, texte: 'Fichier « 2026-12-02 - Comptes annuels - Impôts perso.pdf » le 02/12 : ça règle « Correction » (attente « Correction… ») ?',
    contexte: { document: { genre: 'fichier', nom: '2026-12-02 - Comptes annuels - Impôts perso.pdf', quand: '2026-12-02' }, attendu: 'Correction déclaration 2025 (Pinel oublié)', qui: null } }, { relances });
  assert.equal(f.titre, 'Fichier reçu le 02/12');
  assert.equal(f.sous, 'Tu as déjà reçu « Correction déclaration 2025 (Pinel oublié) » ?'); // REL3 (spec § 4.10)
  assert.match(f.objet, /^2026-12-02 - Comptes annuels/);
  assert.equal(f.qui, null);
  assert.equal(f.quand, '02/12');
  assert.doesNotMatch(`${f.titre} ${f.sous}`, /Un contact|mail|11 h 09/i);
  // ancienne question sans document noté : relu dans le texte
  const g = presenter({ ...base, texte: 'Fichier « Plaquette 2025.pdf » le 02/12 : ça règle « X » (attente « Y ») ?', contexte: { preuve: true, sous: 'x' } }, { relances });
  assert.equal(g.titre, 'Fichier reçu le 02/12');
  // mail : expéditeur et date du mail
  const m = presenter({ ...base, texte: 'Marie SOUBISE a écrit « RE: Dernières Questions 2025 » : c\'est la réponse pour « Correction » ?', contexte: { qui: 'Marie SOUBISE', quand: '2026-11-30T12:59:57Z' } }, { relances });
  assert.match(m.titre, /^Mail de Marie SOUBISE le 30\/11/);
  assert.match(m.sous, /^Ce mail de Marie SOUBISE du 30\/11 est la réponse pour « Correction déclaration 2025/);
  assert.equal(m.objet, 'RE: Dernières Questions 2025');
  // document inconnu : pas de question
  assert.equal(presenter({ ...base, texte: 'Est-ce réglé ?' }, { relances }).inutile, true);
});

// ---------- Accueil v4 (lot 1) : la vue « jour » donne faites_jour, attends, reponses_pretes, prenom ; null si illisible ----------
test('Accueil v4 : vue jour = faites du jour, attentes ouvertes, réponses prêtes (brouillons liés à une tâche ouverte), prénom de la config', async () => {
  const { lireVue } = await import('../api/_coeur/api.js');
  const { PRENOM } = await import('../api/_config.js');
  const { jourParis, ajouterJours } = await import('../api/_coeur/dates.js');
  const auj = jourParis();
  const midi = (j) => `${j}T11:00:00Z`;
  const base = baseMemoire({
    qg_taches: [
      { id: 'o1', statut: 'ouverte', titre: 'Ouverte inventée', date: auj },
      { id: 'o2', statut: 'ouverte', titre: 'En retard inventée', date: ajouterJours(auj, -3) },
      { id: 'f1', statut: 'faite', titre: 'Faite ce matin', date: auj, fait_le: midi(auj) },
      { id: 'f2', statut: 'faite', titre: '', date: auj, fait_le: midi(auj) },
      { id: 'f3', statut: 'faite', titre: 'Faite hier', date: ajouterJours(auj, -1), fait_le: midi(ajouterJours(auj, -1)) }
    ],
    qg_relances: [
      { id: 'r1', statut: 'ouverte', genre: 'attente', objet: 'Attente inventée', prochaine: ajouterJours(auj, 4) },
      { id: 'r2', statut: 'ouverte', genre: 'attente', objet: 'Autre attente', prochaine: ajouterJours(auj, 9) },
      { id: 'r3', statut: 'fermee', genre: 'attente', objet: 'Fermée' },
      { id: 'e1', statut: 'ouverte', genre: 'echeance', objet: 'Échéance inventée', prochaine: ajouterJours(auj, 20) }
    ]
  });
  await base.etatEcrire('brouillon:b1', { tache: 'o1', titre: 'Re: a' });
  await base.etatEcrire('brouillon:b2', { tache: 'o2', titre: 'Re: b' });
  await base.etatEcrire('brouillon:b3', { tache: 'f1', titre: 'Re: tâche déjà faite' });
  await base.etatEcrire('brouillon:b4', { tache: 'o1', titre: 'Re: envoyé', traite: true });
  await base.etatEcrire('brouillon:b5', { tache: 'o2', titre: 'Re: abandonné', abandonne: true });
  const v = await lireVue('jour', {}, coeur({ base, qui: 'ecran' }));
  assert.deepEqual(v.faites_jour.map((t) => t.id).sort(), ['f1', 'f2'], 'seulement les faites d’aujourd’hui (heure de Paris)');
  assert.ok(v.faites_jour.every((t) => Object.keys(t).sort().join() === 'id,titre'), 'id et titre seulement');
  assert.equal(v.faites_jour.find((t) => t.id === 'f2').titre, 'Tâche sans titre');
  assert.equal(v.fait, 2);
  assert.equal(v.attends, 2, 'attentes ouvertes, sans les échéances ni les fermées');
  assert.equal(v.reponses_pretes, 2, 'brouillons liés à une tâche encore ouverte, ni envoyés ni abandonnés');
  assert.equal(v.en_retard, 1);
  assert.equal(v.prenom, PRENOM || null, 'le prénom vient de config/profil.json');
});

test('Accueil v4 : une lecture qui échoue donne null (l’écran montre « ? »), jamais 0', async () => {
  const { lireVue } = await import('../api/_coeur/api.js');
  const { vueAccueil, reponsesPretes, attentesOuvertes, faitesDuJour, prenomAffiche } = await import('../api/_coeur/accueilVue.js');
  const base = baseMemoire({ qg_taches: [{ id: 'o1', statut: 'ouverte', titre: 'Ouverte', date: '2099-01-01' }] });
  const lire = base.lire.bind(base);
  base.lire = async (table, filtre = {}) => { if (table === 'qg_taches' && filtre.statut === 'faite') throw new Error('base injoignable'); return lire(table, filtre); };
  base.etats = async () => { throw new Error('état injoignable'); };
  const v = await lireVue('jour', {}, coeur({ base, qui: 'ecran' }));
  assert.equal(v.faites_jour, null);
  assert.equal(v.fait, null);
  assert.equal(v.reponses_pretes, null);
  assert.equal(v.attends, 0, 'zéro attente lue = 0 (vrai zéro)');
  assert.deepEqual(vueAccueil({}, '2026-12-08'), { faites_jour: null, fait: null, en_retard: null, attends: null, reponses_pretes: null, prenom: null });
  assert.equal(reponsesPretes(null, []), null);
  assert.equal(attentesOuvertes(undefined), null);
  assert.equal(faitesDuJour('x', '2026-12-08'), null);
  assert.equal(prenomAffiche('  '), null);
  assert.equal(prenomAffiche(' Prénom   inventé '), 'Prénom inventé');
});
