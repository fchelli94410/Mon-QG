// Stockage des missions.
// Aujourd'hui : dans le navigateur (aucun compte nécessaire).
// Demain : même interface branchée sur Supabase (voir supabase/schema.sql), sans toucher aux écrans.

import { ETAPES } from './etapes.js';

const CLE = 'pb.missions.v1';
const UTILISATEUR = 'franck'; // un seul utilisateur pour l'instant ; chaque mission garde son propriétaire

function lire() {
  try { return JSON.parse(localStorage.getItem(CLE)) || []; } catch { return []; }
}
function ecrire(missions) {
  try { localStorage.setItem(CLE, JSON.stringify(missions)); } catch { /* stockage indisponible */ }
}
const maintenant = () => new Date().toISOString();
const nouvelId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

function journaliser(m, quoi) {
  m.journal.unshift({ quand: maintenant(), qui: UTILISATEUR, quoi });
  m.modifieLe = maintenant();
}

function avecMission(id, fn) {
  const missions = lire();
  const m = missions.find((x) => x.id === id && x.proprietaire === UTILISATEUR);
  if (!m) throw new Error('Mission introuvable');
  const resultat = fn(m);
  ecrire(missions);
  return resultat;
}

export async function listerMissions() {
  return lire()
    .filter((m) => m.proprietaire === UTILISATEUR)
    .sort((a, b) => b.modifieLe.localeCompare(a.modifieLe));
}

export async function lireMission(id) {
  return lire().find((m) => m.id === id && m.proprietaire === UTILISATEUR) || null;
}

export async function creerMission({ client, projet }) {
  const m = {
    id: nouvelId(),
    proprietaire: UTILISATEUR,
    espace: 'Missions clients',
    client: client.trim(),
    projet: projet.trim(),
    creeLe: maintenant(),
    modifieLe: maintenant(),
    etapeCourante: ETAPES[0].code,
    etapes: Object.fromEntries(ETAPES.map((e) => [e.code, { reponses: {}, livrable: '', coches: {}, valideeLe: null }])),
    journal: [],
  };
  journaliser(m, `Mission créée : ${m.client} — ${m.projet}`);
  const missions = lire();
  missions.push(m);
  ecrire(missions);
  return m;
}

export async function enregistrerReponse(id, code, questionId, texte, { inconnue = false } = {}) {
  return avecMission(id, (m) => {
    const avant = m.etapes[code].reponses[questionId];
    m.etapes[code].reponses[questionId] = { texte: inconnue ? '' : texte.trim(), inconnue, quand: maintenant() };
    journaliser(m, `${avant ? 'Réponse modifiée' : 'Réponse ajoutée'} : ${questionId}${inconnue ? ' (à compléter)' : ''}`);
    return m;
  });
}

export async function enregistrerLivrable(id, code, texte) {
  return avecMission(id, (m) => {
    m.etapes[code].livrable = texte;
    journaliser(m, `Livrable de l'étape ${code} produit ou modifié`);
    return m;
  });
}

export async function cocher(id, code, index, valeur) {
  return avecMission(id, (m) => {
    m.etapes[code].coches[index] = valeur;
    journaliser(m, `Étape ${code} : point ${index + 1} ${valeur ? 'coché' : 'décoché'}`);
    return m;
  });
}

export async function validerEtape(id, code, suivante) {
  return avecMission(id, (m) => {
    m.etapes[code].valideeLe = maintenant();
    if (suivante) m.etapeCourante = suivante;
    else m.etapeCourante = 'FIN';
    journaliser(m, `Étape ${code} validée par Franck`);
    return m;
  });
}

export async function rouvrirEtape(id, code) {
  return avecMission(id, (m) => {
    m.etapes[code].valideeLe = null;
    m.etapeCourante = code;
    journaliser(m, `Étape ${code} rouverte`);
    return m;
  });
}
