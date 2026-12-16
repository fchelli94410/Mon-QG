// MES2 et MES3 (cahier agenda ; cadrage T1 à T8 ; spec technique § 2 et § 9 ; plan de tests § 4.2). Données inventées, base en mémoire.
//  - MES2 : sur 31 jours inventés, les 8 compteurs calculés chaque nuit (mesures:<jour>), gardés 30 jours glissants (le 31e
//    efface le 1er, une seule clé « mesures:jours » : rien n’est supprimé de la base, SEC1), lisibles par l'outil Claude (mon_journal).
//  - MES3 : le 1er du mois, tirage de 10 relances fermées, liste au journal, 1 tirage par mois ; résultat noté par Claude.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { baseMemoire } from '../api/_coeur/base.js';
import { TABLES } from '../api/_schema.js';
import { compteursDuJour, clarteQuestions, pairesSansQuestion, jourMesure, SANS_MOTIFS, T6_SANS, mesuresNuit, resumeMesures, lireMesures, raisonDe, tirer, tirageDuMois, noterResultatTirage, moisAvant, JOURS_GARDES } from '../api/_mesures.js';
import { ajouterJours } from '../api/_coeur/dates.js';

const J = '2026-12-10';
const midi = (j) => `${j}T11:00:00Z`;
const hist = (table, id, action, apres, jour = J, par = 'tri') => ({ table_nom: table, element_id: id, action, apres, par, quand: midi(jour) });

// Vrai schéma (api/_schema.js) : aucun champ inventé dans les lignes des tables.
const verifierSchema = (table, lignes) => { for (const l of lignes) for (const k of Object.keys(l)) assert.ok(TABLES[table].includes(k), `${table}.${k} n’existe pas dans le schéma`); };

const jeu = () => {
  const taches = [
    { id: 'a', titre: 'Appeler le plombier pour le devis', statut: 'ouverte', date: J, cree_le: '2026-12-01T08:00:00Z' },
    { id: 'b', titre: 'Appeler le plombier devis salle de bain', statut: 'ouverte', date: null, cree_le: '2026-12-01T09:00:00Z' },
    { id: 'c', titre: 'Ajouter la colonne x', statut: 'ouverte', date: J, source: 'garde', source_id: 'colonne:qg_taches.x', cree_le: midi(J) },
    { id: 'c2', titre: 'Note du robot', statut: 'ouverte', date: J, source: 'robot', source_id: 'robot:1', cree_le: midi(J) },
    { id: 'c3', titre: 'Robot « Tri » en panne', statut: 'ouverte', date: J, source: 'garde', source_id: 'alerte:tri', cree_le: midi(J) },
    { id: 'd', titre: 'Payer la cantine', statut: 'ouverte', date: '2026-12-09', cree_le: midi('2026-12-09') }
  ];
  const relances = [
    { id: 'r1', genre: 'attente', objet: 'Devis toiture', statut: 'ouverte', prochaine: '2026-12-09', nb_relances: 0 },
    { id: 'r2', genre: 'attente', objet: 'Attestation', statut: 'ouverte', prochaine: J, nb_relances: 1 },
    { id: 'r3', genre: 'attente', objet: 'Facture', statut: 'ouverte', prochaine: '2026-12-08', nb_relances: 0 },
    { id: 'r4', genre: 'attente', objet: 'Plus tard', statut: 'ouverte', prochaine: '2026-12-20' },
    { id: 'r5', genre: 'attente', objet: 'À décider', statut: 'ouverte', prochaine: '2026-12-01', nb_relances: 2 },
    { id: 'r6', genre: 'attente', objet: 'Doute', statut: 'ouverte', prochaine: '2026-12-02', nb_relances: 0 },
    { id: 'r7', genre: 'attente', objet: 'Brouillon d’une ancienne échéance', statut: 'ouverte', prochaine: J, nb_relances: 1 }
  ];
  const questions = [
    { id: 'q1', texte: 'Le devis est arrivé ?', statut: 'repondue', repondu_le: '2026-12-05', reponse: 'Oui' },
    { id: 'q2', texte: 'Le devis est arrivé ?', statut: 'ouverte', posee_le: J },
    { id: 'q3', texte: 'Ranger ce papier ?', statut: 'repondue', repondu_le: J, reponse: 'pas claire' },
    { id: 'q4', texte: 'Tu as déjà reçu le doc ?', statut: 'ouverte', posee_le: '2026-12-02', action: { type: 'fermer_relance', relance: 'r6' } }
  ];
  // marques REL6 (qg_etat « relance-brouillon:<id> »), telles que les écrit api/_coeur/relancesDues.js
  const prepares = { r2: { prochaine: J, le: J }, r3: { prochaine: '2026-12-08', le: '2026-12-08' }, r7: { prochaine: '2026-12-03', le: '2026-12-03' } };
  return { taches, relances, questions, prepares };
};

test('MES2 : chaque compteur T1 à T8 compte ce que dit le cadrage (jeu inventé, vrai schéma)', () => {
  const { taches, relances, questions, prepares } = jeu();
  const historique = [
    hist('qg_relances', 'x1', 'raison', { raison: 'Déjà répondu' }),
    hist('qg_taches', 'x2', 'raison', { raison: 'en double' }),
    hist('qg_taches', 'x3', 'raison', { raison: 'tâche fausse' }),
    hist('qg_taches', 'x4', 'raison', {}),
    ...Array.from({ length: 98 }, (_, i) => hist('qg_taches', 'n' + i, 'creee', { titre: 'x' })),
    hist('qg_taches', 'e1', 'creee', { titre: 'dit à l’écran' }, J, 'ecran'),
    hist('qg_taches', 'old', 'raison', { raison: 'en double' }, '2026-12-09')
  ];
  verifierSchema('qg_taches', taches); verifierSchema('qg_relances', relances); verifierSchema('qg_questions', questions); verifierSchema('qg_historique', historique);
  const robots = { jour: J, rouges_du_jour: ['Copie de la sauvegarde'] };
  const c = compteursDuJour({ taches, relances, questions, historique, robots, prepares }, J, { maintenant: Date.parse(`${J}T21:00:00Z`) });
  assert.deepEqual(c.T1, { valeur: 1, ok: false, detail: { deja_repondu: 1 } });
  assert.equal(c.T2.detail.effacees_en_double, 1, 'seulement ce jour-là');
  assert.equal(c.T2.detail.paires_sans_question, 1, 'a et b se ressemblent, ouvertes depuis plus de 24 h, sans question');
  assert.equal(c.T3.valeur, 3, 'TAC2, C146 : la tâche « robot », l’ancienne tâche de colonne et l’ancienne panne (alerte:)');
  assert.deepEqual(c.T4.detail, { affichees_en_meme_temps_max: 1, reposees: 1, pas_claires: 1 });
  assert.deepEqual(c.T5.detail, { relances_non_preparees: 2, dues_absentes: 0 }, 'r1 sans marque, r7 marquée pour une ancienne échéance ; r2 r3 préparées ; r5 à décider, r6 en doute, r4 pas due');
  assert.deepEqual(c.T6, { valeur: null, ok: null, detail: { mesure: T6_SANS } }, 'sans mesure d’écran du robot : non mesuré (C93)');
  assert.deepEqual(c.T7, { valeur: 1, ok: false, detail: { rouges: ['Copie de la sauvegarde'] } });
  assert.deepEqual(c.T8.detail, { corrections: 3, creees: 98 }, 'déjà répondu, en double, tâche fausse ; ce que l’utilisateur crée ne compte pas');
  assert.equal(c.T8.valeur, 3.1); assert.equal(c.T8.ok, false);
  // état des robots non lu ce jour-là : inconnu, jamais un faux zéro
  assert.equal(compteursDuJour({ robots: { jour: '2026-12-01', rouges_du_jour: [] } }, J).T7.valeur, null);
});

test('MES2 : tant que MES1 (motifs) n’existe pas, T1, les effacées de T2 et T8 ne sont pas mesurés (jamais un faux zéro)', () => {
  const { taches, relances, questions, prepares } = jeu();
  const historique = Array.from({ length: 5 }, (_, i) => hist('qg_taches', 'n' + i, 'creee', { titre: 'x' }));
  const c = compteursDuJour({ taches, relances, questions, historique, prepares }, J);
  assert.deepEqual(c.T1, { valeur: null, ok: null, detail: { mesure: SANS_MOTIFS } });
  assert.deepEqual(c.T2.detail, { effacees_en_double: null, paires_sans_question: 1, mesure: SANS_MOTIFS });
  assert.equal(c.T2.ok, false, 'les paires, elles, se mesurent sans MES1');
  const seul = compteursDuJour({ taches: [taches[0]], historique }, J);
  assert.equal(seul.T2.ok, null, 'pas de paire et effacées non mesurées : inconnu, pas « tenu »');
  assert.deepEqual(c.T8, { valeur: null, ok: null, detail: { mesure: SANS_MOTIFS, creees: 5 } });
  assert.match(c.T4.detail.mesure, /pas claire/);
  assert.equal(c.T3.valeur, 3); assert.equal(c.T5.valeur, 2, 'T3 et T5 ne dépendent pas de MES1');
  // le résumé de 30 jours les compte en « non mesurés », pas en jours tenus
  assert.equal(resumeMesures({ [J]: c }).criteres.T1.jours_non_mesures, 1);
});

test('MES2 : un passage après minuit à Paris compte pour la veille', () => {
  assert.equal(jourMesure(Date.parse('2026-12-10T21:07:00Z')), '2026-12-10', '22 h 07 à Paris');
  assert.equal(jourMesure(Date.parse('2026-12-10T23:30:00Z')), '2026-12-10', '00 h 30 à Paris le 11 : compte pour le 10');
  assert.equal(jourMesure(Date.parse('2026-07-10T22:30:00Z')), '2026-07-10', 'heure d’été : 00 h 30 à Paris');
});

test('MES2 : motifs MES1 reconnus quelle que soit l’écriture ; sans motif = non classé', () => {
  assert.equal(raisonDe({ apres: { raison: 'Déjà répondu' } }), 'deja_repondu');
  assert.equal(raisonDe({ apres: { raison: 'en_double' } }), 'en_double');
  assert.equal(raisonDe({ apres: { raison: 'Pas claire' } }), 'pas_claire');
  assert.equal(raisonDe({ apres: { raison: 'mauvais dossier' } }), 'mauvais_dossier');
  assert.equal(raisonDe({ apres: {} }), 'non_classe');
});

test('MES2 : 31 nuits inventées → 30 jours gardés, le 31e efface le 1er, lisibles par Claude', async () => {
  const base = baseMemoire({ qg_taches: [{ id: 't', cle: 't', titre: 'Arroser', statut: 'ouverte', date: null, cree_le: '2026-11-01T08:00:00Z' }] });
  const debut = '2026-11-01';
  for (let i = 0; i < 31; i++) {
    const jour = ajouterJours(debut, i);
    base.kv.set('robots:etat', { jour, rouges_du_jour: [] });
    const r = await mesuresNuit({ base, maintenant: Date.parse(`${jour}T21:00:00Z`) });
    assert.equal(r.jour, jour);
    assert.deepEqual(Object.keys(r.compteurs).filter((k) => /^T\d$/.test(k)), ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8']);
  }
  assert.deepEqual(Object.keys(await base.etats('mesures:')), ['jours'], 'une seule clé, jamais de suppression');
  const jours = Object.keys(base.kv.get('mesures:jours').jours).sort();
  assert.equal(jours.length, JOURS_GARDES);
  assert.equal(jours[0], '2026-11-02', 'le 1er jour a été effacé');
  assert.equal(jours[29], '2026-12-01');
  // même nuit relancée : remplacée, jamais comptée deux fois
  await mesuresNuit({ base, maintenant: Date.parse('2026-12-01T21:30:00Z') });
  assert.equal(Object.keys(base.kv.get('mesures:jours').jours).length, 30);
  const lu = await lireMesures(base);
  assert.equal(lu.nb_jours, 30);
  assert.deepEqual(lu.criteres.T7.jours_rates, []);
  assert.equal(lu.criteres.T6.jours_non_mesures, 30);
  assert.equal(lu.tirage, null);
  // T5 : la nuit lit les marques REL6 (relance-brouillon:<id>) de qg_etat
  const b2 = baseMemoire({ qg_relances: [{ id: 'r1', cle: 'r1', genre: 'attente', objet: 'Devis', statut: 'ouverte', prochaine: '2026-12-09', nb_relances: 0 }] });
  assert.equal((await mesuresNuit({ base: b2, maintenant: Date.parse('2026-12-10T21:00:00Z') })).compteurs.T5.detail.relances_non_preparees, 1);
  b2.kv.set('relance-brouillon:r1', { prochaine: '2026-12-09', le: '2026-12-09' });
  assert.equal((await mesuresNuit({ base: b2, maintenant: Date.parse('2026-12-10T21:00:00Z') })).compteurs.T5.detail.relances_non_preparees, 0);
  // l'outil Claude les renvoie (mon_journal) ; le robot de nuit les calcule au dernier passage du jour
  assert.match(readFileSync(new URL('../api/_outils_journee.js', import.meta.url), 'utf8'), /mesures: await mesuresP/);
  const y = readFileSync(new URL('../.github/workflows/memoire.yml', import.meta.url), 'utf8');
  assert.match(y, /op=garde&quoi=mesures/);
  assert.match(y, /-lt 21 \]/, 'au dernier passage du jour (21 h UTC)');
  assert.match(readFileSync(new URL('../api/home.js', import.meta.url), 'utf8'), /u\.get\('quoi'\) === 'mesures' \? await \(await import\('\.\/_mesures\.js'\)\)\.mesuresServeur\(\)/);
});

test('MES2 : résumé sur 30 jours (jours ratés, T8 sur l’ensemble)', () => {
  const r = resumeMesures({
    '2026-12-01': { jour: '2026-12-01', T1: { ok: true }, T8: { detail: { corrections: 1, creees: 150 } } },
    '2026-12-02': { jour: '2026-12-02', T1: { ok: false }, T8: { detail: { corrections: 0, creees: 50 } } }
  });
  assert.deepEqual(r.criteres.T1.jours_rates, ['2026-12-02']);
  assert.deepEqual(r.T8_sur_30_jours, { corrections: 1, creees: 200, pour100: 0.5 });
});

test('MES3 : 10 relances fermées le mois précédent, toujours les mêmes pour ce mois, échéances exclues', () => {
  const relances = [
    ...Array.from({ length: 25 }, (_, i) => ({ id: 'f' + String(i).padStart(2, '0'), genre: 'attente', objet: 'Objet ' + i, statut: 'fermee', ferme_le: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`, ferme_raison: 'reponse' })),
    { id: 'e1', genre: 'echeance', objet: 'Impôt', statut: 'fermee', ferme_le: '2026-11-15' },
    { id: 'o1', genre: 'attente', objet: 'Encore ouverte', statut: 'ouverte' },
    { id: 'd1', genre: 'attente', objet: 'Fermée en décembre', statut: 'fermee', ferme_le: '2026-12-01' }
  ];
  const a = tirer(relances, '2026-11'), b = tirer([...relances].reverse(), '2026-11');
  assert.equal(a.length, 10);
  assert.deepEqual(a.map((x) => x.id), b.map((x) => x.id), 'même tirage, quel que soit l’ordre de lecture');
  assert.ok(a.every((x) => x.id.startsWith('f')));
  assert.notDeepEqual(tirer(relances.map((r) => ({ ...r, ferme_le: String(r.ferme_le || '').replace('2026-11', '2026-10') })), '2026-10').map((x) => x.id), a.map((x) => x.id));
  assert.equal(moisAvant('2027-01'), '2026-12');
});

test('MES3 : un seul tirage par mois, écrit au journal ; le résultat de Claude est gardé avec le nombre d’écarts', async () => {
  const base = baseMemoire({ qg_relances: Array.from({ length: 12 }, (_, i) => ({ id: 'f' + i, cle: 'k' + i, genre: 'attente', objet: 'Objet ' + i, contact: 'Contact ' + i, statut: 'fermee', ferme_le: '2026-11-1' + (i % 9), ferme_raison: 'reponse' })) });
  const journal = [];
  const noter = async (x) => { journal.push(x); return 'j1'; };
  const t = await tirageDuMois({ base, journal: noter, maintenant: Date.parse('2026-12-01T21:00:00Z') });
  assert.equal(t.fait, true); assert.equal(t.liste.length, 10);
  assert.equal(journal.length, 1);
  assert.match(journal[0].titre, /^Tirage du mois 2026-11 : 10 relances fermées à vérifier par Claude contre la boîte mail$/);
  assert.equal(journal[0].resume.split('\n').length, 10);
  const encore = await tirageDuMois({ base, journal: noter, maintenant: Date.parse('2026-12-02T21:00:00Z') });
  assert.equal(encore.fait, false); assert.equal(journal.length, 1, '1 tirage par mois');
  assert.equal((await noterResultatTirage(base, '2026-12', 'Vérifié : 1 écart (Objet 3 : pas de réponse dans la boîte)')).ok, true);
  const v = (await base.etats('tirage:'))['2026-12'];
  assert.equal(v.resultat.ecarts, 1); assert.equal(v.mois_verifie, '2026-11');
  assert.equal((await noterResultatTirage(base, '2026-12', 'aucun écart')).ok, true);
  assert.equal((await base.etats('tirage:'))['2026-12'].resultat.ecarts, 0);
  assert.equal((await noterResultatTirage(base, '2026-10', 'x')).ok, false);
  assert.equal((await lireMesures(base)).tirage.mois, '2026-12');
  // la vérification est faite par Claude (connecteur) : noter_journal accepte le mois du tirage
  assert.match(readFileSync(new URL('../api/_outils_notes.js', import.meta.url), 'utf8'), /resultatTirageServeur\(String\(a\.tirage\)/);
});

test('MES2/T2 suit TAC9 : paire jugée « différente » ou « loyer 1 / loyer 2 » = pas un doublon ; « a-poser » compte encore', () => {
  const vieux = '2026-12-01T08:00:00Z', m = Date.parse('2026-12-10T21:00:00Z');
  const t = (id, titre) => ({ id, titre, statut: 'ouverte', cree_le: vieux });
  const taches = [t('a', 'Appeler le plombier pour le devis'), t('b', 'Appeler le plombier pour la facture'), t('c', 'Payer loyer 1 maison inventée'), t('d', 'Payer loyer 2 maison inventée')];
  assert.equal(pairesSansQuestion(taches, [], m), 1, 'sans avis : la paire plombier compte, pas loyer 1 / loyer 2');
  assert.equal(pairesSansQuestion(taches, [], m, { 'a:b': { verdict: 'different' } }), 0, 'juge sûr : deux choses différentes');
  assert.equal(pairesSansQuestion(taches, [], m, { 'a:b': { verdict: 'a-poser' } }), 1, 'question pas encore posée : compte');
  assert.equal(pairesSansQuestion([t('e', 'Payer le loyer inventé'), t('f', 'Payer le loyer inventé 2')], [], m), 1, 'très proches mais marques différentes : le juge passe, donc compte');
});

test('ECR10 (C172) : chaque question ouverte est comptée complète ou non, avec ce qui manque, sans son texte', async () => {
  const { presenter, documentQuestion } = await import('../api/_coeur/api.js');
  const r1 = { id: 'r1', statut: 'ouverte', genre: 'attente', objet: 'Devis inventé', contact: 'Société Exemple' };
  const mail = (objet) => ({ statut: 'ouverte', cree_le: '2026-12-10T10:00:00Z', action: { type: 'fermer_relance', relance: 'r1' }, contexte: { attendu: 'Devis inventé', document: { genre: 'mail', de: 'Société Exemple', objet, quand: '2026-12-10' } } });
  const c = clarteQuestions([
    { id: 'a', ...mail('Votre devis') }, { id: 'b', ...mail(null) },
    { id: 'c', ...mail('Votre devis'), statut: 'repondue' },
    { id: 'd', ...mail('Votre devis'), action: { type: 'fermer_relance', relance: 'fermée' } }
  ], { presenter, documentQuestion, relances: [r1] });
  assert.deepEqual(c, { vues: 2, completes: 1, cachees: 0, manques: { objet: 1 } }, 'répondue et sans objet : pas comptées');
  assert.deepEqual(clarteQuestions([], { presenter, documentQuestion }), { vues: 0, completes: 0, cachees: 0, manques: {} });
});
