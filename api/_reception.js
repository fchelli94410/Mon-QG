// Point 5 (COL10, 07/12/2026, décisions de Franck) : réception des factures électroniques par la plateforme agréée, une
// entité à la fois (FCI, Chelsy Invest, LMNP), lue dans config/factures.json › reception (rien dans le code).
// Circuit : facture reçue dans Tiime → PDF (ou Factur-X) pris par le robot du PC (SEC4, DC20 : son Chrome, mot de passe du
// coffre de Windows) → déposé dans le dossier des frais de l'entité (config/boites.json › rangement) → fiche par le robot des
// pièces (XML lu s'il y en a un, api/_facturx.js) → case du mois. La loi demande de pouvoir RECEVOIR : le circuit est prouvé
// sans attendre une vraie facture ; la première vraie facture passe par le même chemin.
import { createRequire } from 'node:module';
import { BOITES } from './_config.js';
import { dossierFraisDu } from './_boite.js';

const req = createRequire(import.meta.url);
export const RECEPTION = req('../config/factures.json').reception || null;

/** Erreurs de la configuration de réception (vide = bonne). @param {any} r */
export function verifierReception(r = RECEPTION) {
  if (!r) return ['factures.json : bloc reception absent'];
  const e = [];
  if (!r.plateforme) e.push('reception : plateforme manquante');
  if (!/^https:\/\//.test(String(r.connexion || ''))) e.push('reception : adresse de connexion https manquante');
  const ids = new Set();
  for (const x of r.entites || []) {
    if (!x.id || !x.nom || !x.rangement) e.push(`reception : entité incomplète (${x.id || '?'})`);
    if (ids.has(x.id)) e.push(`reception : entité ${x.id} en double`);
    ids.add(x.id);
    if (x.compteOuvertLe != null && !/^20\d\d-\d\d-\d\d$/.test(String(x.compteOuvertLe))) e.push(`reception : ${x.id} : date d'ouverture illisible`);
    if (x.motDePasse || x.mdp || x.identifiant) e.push(`reception : ${x.id} : aucun identifiant ni mot de passe dans la config`);
  }
  if (!ids.size) e.push('reception : aucune entité');
  return e;
}

/** Dossier OneDrive où arrivent les factures reçues d'une entité pour un jour (AAAA-MM-JJ). @param {any} x @param {string} jour */
export function dossierReception(x, jour, rangement = BOITES.rangement || {}) {
  if (x.rangement === 'lmnp') return rangement.lmnp ? String(rangement.lmnp).replace('<aa>', jour.slice(2, 4)).replace('<bien>', x.bien || 'Commun') : null;
  return dossierFraisDu(x.rangement, jour);
}

/**
 * État de la réception par entité : dossier du jour, et ce qu'on attend de l'utilisateur (compte pas encore ouvert).
 * @param {{ r?: any, jour?: string }} [o]
 */
export function etatReception({ r = RECEPTION, jour = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date()) } = {}) {
  if (!r) return [];
  return (r.entites || []).map((x) => ({
    id: x.id, nom: x.nom, plateforme: r.plateforme, offre: r.offre || null, connexion: r.connexion,
    dossier: dossierReception(x, jour), compteOuvertLe: x.compteOuvertLe || null,
    attente: x.compteOuvertLe ? null : `ouvrir le compte ${r.plateforme} de ${x.nom} (offre ${r.offre || 'à choisir'}) et noter sa date d'ouverture (config/factures.json › reception)`,
  }));
}
