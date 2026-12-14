// Aide des tests de la vue « jour » rapide (C118, 14/12/2026) : un jeu INVENTÉ (aucune donnée réelle) et un faux cœur dont
// chaque lecture (lire, un, etats) prend un temps fixe, pour mesurer la lecture de l'accueil (tests/vue-jour-rapide.test.js).
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { brancherGuichet } from '../api/_coeur/guichet.js';

export const MAINTENANT = Date.parse('2026-12-10T08:00:00Z'); // jeudi 10/12, 9 h à Paris
export const JOUR = '2026-12-10';

const fiche = (id, titre) => ({ id, url: `https://exemple.test/${id}`, properties: { 'Élément': { title: [{ plain_text: titre }] }, Type: { select: { name: 'Projet' } }, 'État projet': { select: { name: 'En cours' } } } });

/** Le jeu inventé : tâches (du jour, en retard, avec dossier, faite), attentes, questions et états du cœur. */
export function jeuInvente() {
  const base = baseMemoire({
    qg_taches: [
      { id: 't1', titre: 'Appeler le plombier Durand', statut: 'ouverte', date: JOUR, dossier_id: 'dos-a', cree_le: '2026-12-01T10:00:00Z', version: 1 },
      { id: 't2', titre: 'Envoyer le devis peinture', statut: 'ouverte', date: '2026-12-08', cree_le: '2026-12-02T10:00:00Z', version: 1 },
      { id: 't3', titre: 'Réunion équipe Alpha', statut: 'ouverte', date: JOUR, detail: 'à 14 h 00', cree_le: '2026-12-03T10:00:00Z', version: 1 },
      { id: 't4', titre: 'Ranger le garage', statut: 'ouverte', date: null, cree_le: '2026-11-20T10:00:00Z', version: 1 },
      { id: 't5', titre: 'Payer la cantine', statut: 'faite', date: JOUR, fait_le: `${JOUR}T07:30:00Z`, cree_le: '2026-12-04T10:00:00Z', version: 1 }
    ],
    qg_relances: [
      { id: 'r1', genre: 'attente', objet: 'Devis toiture', contact: 'Toits Martin', statut: 'ouverte', cle: 'a:1', envoye_le: '2026-12-01', prochaine: '2026-12-12', cree_le: '2026-12-01T09:00:00Z', version: 1 },
      { id: 'r2', genre: 'attente', objet: 'Attestation assurance', contact: 'Assur Exemple', statut: 'ouverte', cle: 'a:2', envoye_le: '2026-11-25', prochaine: '2026-12-09', cree_le: '2026-11-25T09:00:00Z', version: 1 }
    ],
    qg_questions: [
      { id: 'q1', cle: 'rep:1', statut: 'ouverte', texte: 'Toits Martin a écrit « Votre devis » : c’est la réponse pour « Devis toiture » ?', action: { type: 'fermer_relance', relance: 'r1' }, contexte: { qui: 'Toits Martin', objet: 'Votre devis', quand: '2026-12-09T13:05:00Z', echeance: '2026-12-12' }, cree_le: '2026-12-09T13:06:00Z', version: 1 },
      { id: 'q2', cle: 'rep:2', statut: 'ouverte', texte: 'Assur Exemple a écrit « Votre attestation » : c’est la réponse pour « Attestation assurance » ?', action: { type: 'fermer_relance', relance: 'r2' }, contexte: { qui: 'Assur Exemple', objet: 'Votre attestation', quand: '2026-12-08T09:30:00Z', echeance: '2026-12-09' }, cree_le: '2026-12-08T09:31:00Z', version: 1 }
    ]
  });
  const kv = base.kv;
  kv.set('fiches:import', { le: '2026-12-01' });
  kv.set('fiche:dos-a', fiche('dos-a', 'Fuite salle de bain'));
  kv.set('fiche:dos-b', fiche('dos-b', 'Toiture'));
  kv.set('noms_dossiers', { 'dos-b': 'Toiture' });
  kv.set('noublie:t1', { texte: 'Numéro dans le carnet' });
  kv.set('estim:t2', { priorite: 'haute', duree_min: 20 });
  kv.set('ordre:r1', { ordre: 1 });
  kv.set('brouillon:t2', { id: 'b-1' });
  kv.set('tri:dernier', { ok_le: '2026-12-10T07:50:00Z' });
  kv.set('robots:etat', { quand: '2026-12-10T07:00:00Z', robots: [{ id: 'tri', nom: 'Tri des mails', etat: 'vert' }, { id: 'sauve', nom: 'Copie de la sauvegarde', etat: 'rouge', detail: 'jeton expiré' }] });
  return base;
}

/** Le guichet sans réseau (ni Notion ni Outlook). */
export function guichetSansReseau() {
  brancherGuichet({ fiches: async () => [], journal: async () => [], filAvance: async () => false, mailParObjet: async () => null, noterJournal: async () => null, noterFiche: async () => true, coachNotion: async () => [], coachNotionTraiter: async () => true });
}

/** Faux cœur : chaque lecture de la base attend `ms` (les écritures sont immédiates). */
export function coeurLent(base, ms = 500) {
  const attendre = () => new Promise((r) => setTimeout(r, ms));
  const lente = { ...base, lire: async (...a) => { await attendre(); return base.lire(...a); }, un: async (...a) => { await attendre(); return base.un(...a); }, etats: async (...a) => { await attendre(); return base.etats(...a); } };
  return coeur({ base: lente, aujourdhui: () => JOUR, qui: 'ecran' });
}

// Relecture C118 (F3) : agenda Outlook simulé (faux Graph de tests/faux.js, jamais le vrai) : un rendez-vous lié à une tâche
// (rdv-tache), un qui dit la même chose qu'une tâche, un du jour, un de demain, un de la semaine. Chaque appel attend `ms`.
export async function brancherAgenda(base, ms = 500) {
  const F = await import('./faux.js');
  const api = await import('../api/_coeur/api.js');
  const vrai = globalThis.fetch;
  const M = F.creerMonde(); F.installer(M); // faux Graph : seul le calendrier est lu
  api.lecteurs.agenda = async () => 'x'; // Outlook « connecté » (aucune clé réelle)
  F.ajouterRdv(M, { id: 'ev-lie', subject: 'Point chantier salle de bain', start: `${JOUR}T13:00:00.0000000`, end: `${JOUR}T14:00:00.0000000` });
  F.ajouterRdv(M, { id: 'ev-meme', subject: 'Réunion équipe Alpha', start: `${JOUR}T13:00:00.0000000`, end: `${JOUR}T14:00:00.0000000` });
  F.ajouterRdv(M, { id: 'ev-jour', subject: 'Dentiste', start: `${JOUR}T09:00:00.0000000`, end: `${JOUR}T09:30:00.0000000` });
  F.ajouterRdv(M, { id: 'ev-demain', subject: 'Visite chez le notaire', start: '2026-12-11T10:00:00.0000000', end: '2026-12-11T11:00:00.0000000' });
  F.ajouterRdv(M, { id: 'ev-semaine', subject: 'Salon de l’habitat', start: '2026-12-14T09:00:00.0000000', end: '2026-12-14T12:00:00.0000000' });
  base.kv.set('rdv-tache:ms_ev-lie', { tache: 't1' }); // id des rendez-vous du cœur : « ms_ » + id Outlook
  M.retard = ms;
  return () => { globalThis.fetch = vrai; api.lecteurs.agenda = null; };
}
