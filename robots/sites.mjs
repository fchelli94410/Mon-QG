// Robots des sites LMNP (hors OHM, qui a son propre robot) : même moteur pour tous, une fiche par site.
// Accès saisis par Franck dans l'appli LMNP (onglet « Accès des robots »). Un site sans accès est sauté.
// Chaque passage écrit dans le journal la page vue (adresse, liens, boutons) : sert à régler une fiche la première fois.
// Sécurité : jamais de facture rangée sans bien sûr (sinon « Commun » pour les relevés de plateformes multi-biens).
import { chromium } from 'playwright';
import { dejaRanges, deposer, log, journalPublic, moisDe, TRACES, comptesDuCoffre, envoyerBilan } from './commun.mjs';
import { lireBilans } from './agenda-du-jour.mjs';
import { passerLesSites } from './passage-sites.mjs'; // moteur (connexion, téléchargement, bilan)
import { aujourdhuiParis, verrou } from '../api/_agenda_collecte.js';
import { LMNP as CONFIG_LMNP } from '../api/_config.js'; // biens et n° de contrat : config/lmnp.json

const AN = new Date().getFullYear();
const AXA_CONTRATS = CONFIG_LMNP.robots.axaContrats; // config/lmnp.json

// login : page de connexion ; deuxEtapes : identifiant puis mot de passe sur deux écrans ; pages : où sont les documents ;
// garder : texte de la ligne ou du fichier à garder ; type : nom du document ; bien : fixe, ou fonction du texte de la ligne
export const FICHES = {
  orange: { login: 'https://login.orange.fr/', deuxEtapes: true, pages: ['https://espace-client.orange.fr/facture-paiement'], garder: /facture/i, type: 'Box Orange', bien: CONFIG_LMNP.robots.sites.orange },
  redsfr: { login: 'https://www.sfr.fr/cas/login?red=true', enPause: 'compte bloqué par RED le 15/12/2026 (D207) : aucun essai avant que Franck le débloque', pages: ['https://espace-client-red.sfr.fr/facture-fixe/consultation'], garder: /facture/i, type: 'Box RED by SFR', bien: CONFIG_LMNP.robots.sites.redsfr },
  cleerz: { login: 'https://app.cleerz.com/login', pages: ['https://app.cleerz.com/'], liens: /factures?|rapports?|documents?|relev[ée]s?/i, type: (t) => (/rapport/i.test(t) ? 'Rapport gestion Cleerz' : /facture/i.test(t) ? 'Facture Cleerz' : 'Cleerz'), bien: CONFIG_LMNP.robots.sites.cleerz },
  airbnb: { login: 'https://www.airbnb.fr/login', pages: ['https://www.airbnb.fr/users/transaction_history'], garder: /versement|frais|facture|csv|pdf/i, type: 'Airbnb', bien: CONFIG_LMNP.robots.sites.airbnb },
  abritel: { login: 'https://www.abritel.fr/login', pages: ['https://www.abritel.fr/p/pmc/payments'], garder: /paiement|commission|facture|relev/i, type: 'Abritel', bien: CONFIG_LMNP.robots.sites.abritel },
  etcgestion: { login: 'https://www.orchestrav2.egiweb.net/', pages: [], liens: /documents?|appels? de fonds|comptes?/i, garder: /appel|fonds|d[ée]compte|r[ée]partition|pv|assembl/i, type: 'Copropriété ETC Gestion', bien: CONFIG_LMNP.robots.sites.etcgestion },
  axa: { login: 'https://connect.axa.fr/', pages: ['https://espaceclient.axa.fr/'], liens: /documents?|contrats?/i, garder: /[ée]ch[ée]ance|attestation|cotisation/i, type: 'Assurance AXA', bien: (t) => { for (const [r, b] of AXA_CONTRATS) if (r.test(t)) return b; return null; } }
};

const SEUL = (process.env.SITE || '').trim(); // bouton « Tester » de l'appli : un seul site
// COL13 : passage planifié = seulement les sites du jour d'après l'agenda de collecte (robots/agenda-du-jour.mjs) ; vide = tous
const DU_JOUR = (process.env.SITES || '').split(',').map((x) => x.trim()).filter((x) => x && x !== 'tous'); // « tous » : repli quand l'agenda est en panne
const fiches = Object.fromEntries(Object.entries(FICHES).filter(([site]) => !(SEUL ? site !== SEUL : DU_JOUR.length && !DU_JOUR.includes(site))));
const navigateur = await chromium.launch();
let echec = true;
try {
  echec = await passerLesSites({
    fiches, auj: aujourdhuiParis(), an: AN, biensSites: CONFIG_LMNP.robots.biensSites, parFranck: !!SEUL && process.env.PAR_FRANCK === 'oui',
    nouvelleSession: () => navigateur.newContext({ acceptDownloads: true, locale: 'fr-FR', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' }),
    outils: { dejaRanges, deposer, log, moisDe, TRACES, comptesDuCoffre, envoyerBilan, verrou, lireMarques: lireBilans }
  });
} finally { await navigateur.close(); }
// D482 : un site en échec = passage en rouge (avant : toujours vert, même sans aucun document)
journalPublic(echec ? 'Robots des sites : passage en échec (détail dans l’artefact chiffré « traces-sites »).' : 'Robots des sites : passage terminé (bilan dans l’onglet Collecte de l’appli).');
if (echec) process.exitCode = 1;
