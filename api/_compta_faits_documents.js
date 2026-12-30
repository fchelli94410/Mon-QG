// Lot FCI-31b-1 (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-31b1.md v3 relu « pro ») : documents de banque d'une
// entité autres que les relevés de compte (aujourd'hui : relevés de factures des frais bancaires) lus une fois et rangés en FAITS,
// sur demande du robot « Journal de banque » (POST /api/compta?op=documentsfaits&an=AAAA&entite=XXX). Même échange que les
// relevés : 1er appel sans texte → le serveur dit quels documents ne sont pas encore rangés ; 2e appel avec TOUS ces textes.
// Le serveur liste lui-même les fichiers (config/classement-entites.json › entites.<E>.documents : compte suivi + motif, dossiers
// AAAA-1, AAAA et AAAA+1 : une facture est cherchée par son n° dans tous les documents lus) ; il re-télécharge chaque PDF et
// refuse toute empreinte différente. Jeu « documents-<entité> » : contrôles de lecture par document (« à prouver » + raisons),
// périodes couvertes, trous de l'exercice ; complet = tous lus et contrôlés et l'exercice couvert sans trou. Puis le jeu
// « classement-<entité> » est recalculé (rangerClassementEntite lit ce jeu). Aucun montant ni n° de compte dans les réponses.
// Lot FCI-31b-2 (plan plan-31b2.md v3 « pro ») : entites.<E>.documents = LISTE d'entrées { id, lecteur, compte, motif, familles,
// couverture } (l'objet seul de 31b-1 = entrée « factures ») ; un jeu par entrée : « documents-<e> » (factures, inchangé : 0 relecture)
// et « documents-<e>-<id> » (relevé annuel DAT, épargne professionnelle, historique des titres : LECTEURS ci-dessous). Couverture
// annuelle : un document lu et contrôlé de l'année (année = celle du « au ») qui couvre du 01/01 au 31/12 ; deux documents de la
// même année = « en double ». Paramètre &entree=<id> (défaut factures) ; &classer=non : classement remis à la dernière entrée.
// Lot FCI-31c-1 (plan plan-31c1.md « pro ») : couverture « contrat » (tableau d'amortissement : un document pour plusieurs exercices),
// traitée comme annuelle avec année = exercice si une échéance du tableau y tombe ; exercice sans échéance = rien d'attendu (aucun
// trou) ; « dossier » d'une entrée = un seul dossier relatif à la racine du compte, sans sous-dossier d'année (liste et téléchargement).
// Lot FCI-31c-2a (plan plan-31c2.md v2 « pro ») : « {an} » dans le dossier = exercice ; sousDossiers = fichiers du dossier ET de
// ses sous-dossiers directs (un niveau) ; listerTout = fichiers hors motif rendus « horsMotif » (jamais téléchargés ni lus, listés
// « non lus » dans le jeu avec leur raison) ; couverture « aucune » = aucune période attendue (pas de trou) ; fichier envoyé par le
// robot avec nonLu (raison en liste fermée : format non lu, outil absent, fichier illisible) = jamais rangé, listé « non lu »
// (redemandé au passage suivant) ; lecteur « note-frais » (compta/faits/note-frais.js). Contrat (MOYEN 31c-1) : document à prouver
// dont l'année est illisible = touche l'exercice ; entrée contrat sans AUCUN fichier = trou « document absent ».
import { creerFaits, stockageQgEtat, cleDoc, cleJeu, cleFin } from './_faits.js';
import { cheminSimple, compteSuivi, enfants, lireDossier, sousDossiers, telechargerReleve, SUIVIS } from './_compta_journal.js';
import { faitsReleveFactures, lectureFactures, VERSION_FACTURES } from '../compta/faits/releve-factures.js';
import { faitsReleveDat, lectureDat, VERSION_DAT } from '../compta/faits/releve-dat.js';
import { faitsReleveEpargne, lectureEpargne, VERSION_EPARGNE } from '../compta/faits/releve-epargne-pro.js';
import { faitsReleveAssureur, lectureAssureur, VERSION_ASSUREUR } from '../compta/faits/releve-assureur.js';
import { faitsRapportConventions, lectureConventions, VERSION_CONVENTIONS } from '../compta/faits/rapport-conventions.js';
import { faitsHistoriqueTitres, lectureTitres, VERSION_TITRES } from '../compta/faits/historique-titres.js';
import { faitsReleveCessions, lectureCessions, VERSION_CESSIONS } from '../compta/faits/releve-cessions.js';
import { faitsRelevePortefeuille, lecturePortefeuille, exerciceDeArrete, VERSION_PORTEFEUILLE } from '../compta/faits/releve-portefeuille.js'; // lot FCI-34-portefeuille-1
import { faitsTableauPret, lectureTableau, VERSION_TABLEAU } from '../compta/faits/tableau-pret.js';
import { faitsNoteFrais, lectureNoteFrais, VERSION_NOTE_FRAIS } from '../compta/faits/note-frais.js';
import { moisDuNom } from '../compta/faits/frais-entite.js';
import { faitsConventionLoyer, lectureConventionLoyer, VERSION_CONVENTION_LOYER } from '../compta/faits/convention-loyer.js';
import { faitsAttestationLoyer, lectureAttestationLoyer, VERSION_ATTESTATION_LOYER } from '../compta/faits/attestation-loyer.js';
import { anneeImprimee, controlesEnsemble, faitsFactureEmise, lectureFactureEmise, nomFactureEmise, RAISONS_FACTURES, VERSION_FACTURE_EMISE } from '../compta/faits/facture-emise.js';
import { controlesEnsembleRecues, faitsFactureRecue, lectureFactureRecue, nomFactureRecue, RAISONS_RECUES, SIGNAUX_RECUES, VERSION_FACTURE_RECUE } from '../compta/faits/facture-recue.js';
import { reglesDe } from '../compta/faits/banque-entite.js';
import { chiffresSociete } from './_config.js';
import { marquerSansDate } from '../compta/faits/facture-emise.js'; // lot FCI-72b
import { rangerClassementEntite } from './_compta_faits_releves.js';

const SHA = /^[0-9a-f]{64}$/;
export const MAX_TEXTE_DOC = 200000;
/** nom du jeu d'une entrée : « documents-<e> » pour les factures (inchangé, lot 31b-1), « documents-<e>-<id> » sinon */
export const nomJeuDocuments = (/** @type {string} */ entite, entree = 'factures') => `documents-${String(entite).toLowerCase()}${entree === 'factures' ? '' : `-${entree}`}`;
/** entrées de documents suivis d'une entité (liste vide si aucune) ; l'objet seul de 31b-1 = une entrée « factures » */
export const entreesDe = (/** @type {string} */ entite) => {
  const r = reglesDe(entite), d = r && r.documents;
  if (!d) return [];
  return (Array.isArray(d) ? d : [{ id: 'factures', lecteur: 'releve-factures-ca', familles: [2], couverture: 'mensuelle', ...d }]).map((x) => ({ ...x }));
};
/** une entrée (null si absente) */
export const entreeDe = (/** @type {string} */ entite, entree = 'factures') => entreesDe(entite).find((x) => x.id === entree) || null;
/** documents suivis « factures » d'une entité (forme 31b-1 : { compte, motif, … }) ou null */
export const documentsDe = (/** @type {string} */ entite) => entreeDe(entite, 'factures');

/**
 * Lecteurs par entrée : version, type de fait, lecture du texte, lecture tirée des faits, contrôles de nom, champs gardés dans le jeu.
 * @type {Record<string, { version: string, type: string, faits: (f: any) => { doc: [string, any], faits: [string, any][], aProuver: string[] }, lecture: (l: [string, any][]) => any,
 *   nom: (nom: string, lu: any) => string[], plus: (lu: any) => Record<string, any>, annee: (lu: any, an: number) => string | null, couvre: (lu: any, an: number) => boolean,
 *   ensemble?: (lus: { x: any, lu: any }[], an: number) => { copies: string[], manquants: string[] }, cle?: (lu: any) => string | null }>}
 */
export const LECTEURS = {
  'releve-factures-ca': { version: VERSION_FACTURES, type: 'releve-factures', faits: faitsReleveFactures, lecture: lectureFactures,
    nom: (nom, lu) => (lu.du && String(nom).startsWith(`${lu.du.slice(0, 7)} `) ? [] : ['nom du fichier différent de la période imprimée']),
    plus: (lu) => ({ factures: lu.factures.map((/** @type {any} */ x) => x.cle) }), annee: () => null, couvre: () => false },
  'releve-dat-ca': { version: VERSION_DAT, type: 'releve-dat', faits: faitsReleveDat, lecture: lectureDat, nom: () => [],
    plus: (lu) => ({ retenue: lu.contrats.some((/** @type {any} */ c) => c.bruts !== c.nets) }), annee: (lu) => (lu.au ? lu.au.slice(0, 4) : null),
    couvre: (lu, an) => !!lu.du && !!lu.au && lu.du <= `${an}-01-01` && lu.au >= `${an}-12-31` },
  'releve-epargne-pro-ca': { version: VERSION_EPARGNE, type: 'releve-epargne', faits: faitsReleveEpargne, lecture: lectureEpargne, nom: () => [], plus: () => ({}),
    annee: (lu) => (lu.au ? lu.au.slice(0, 4) : null), couvre: (lu, an) => !!lu.du && !!lu.au && lu.du <= `${an}-01-01` && lu.au >= `${an}-12-31` },
  'historique-titres-ca': { version: VERSION_TITRES, type: 'historique-titres', faits: faitsHistoriqueTitres, lecture: lectureTitres,
    nom: (nom, lu) => [...(/\(lu le [^)]*\)/.test(String(nom)) ? ['historique changé : la banque a changé une ligne (fichier « (lu le …) » rangé à côté)'] : []), ...(lu.du && !String(nom).startsWith(`${lu.du.slice(0, 4)} - `) ? ['nom du fichier différent de l\'année des opérations'] : [])],
    plus: (lu) => ({ lu_le: lu.luLe }), annee: (lu) => (lu.du && lu.au && lu.du.slice(0, 4) === lu.au.slice(0, 4) ? lu.du.slice(0, 4) : null),
    couvre: (lu, an) => !!lu.du && lu.du.slice(0, 4) === String(an) && lu.au.slice(0, 4) === String(an) && !!lu.luLe && lu.luLe > `${an}-12-31` },
  // lot FCI-B2-3-4a : relevé annuel des cessions de valeurs mobilières ; nom « AAAA - … » = année de la période imprimée
  'releve-cessions-ca': { version: VERSION_CESSIONS, type: 'releve-cessions', faits: faitsReleveCessions, lecture: lectureCessions,
    nom: (nom, lu) => (lu.au && String(nom).startsWith(`${lu.au.slice(0, 4)} - `) ? [] : ['nom du fichier différent de l\'année imprimée']),
    plus: (lu) => ({ cessions: lu.cessions.length }), annee: (lu) => (lu.au ? lu.au.slice(0, 4) : null),
    couvre: (lu, an) => !!lu.du && !!lu.au && lu.du <= `${an}-01-01` && lu.au >= `${an}-12-31` },
  // lot FCI-34-portefeuille-1 : relevé de portefeuille titres (couverture « arrete ») : exercice = celui dont la clôture précède ou est la
  // date d'arrêté imprimée (31/12 inclus) ; nom « AAAA-MM-JJ - … » = date d'arrêté ; délai après la clôture jugé par le journal (réglage)
  'releve-portefeuille-ca': { version: VERSION_PORTEFEUILLE, type: 'releve-portefeuille', faits: faitsRelevePortefeuille, lecture: lecturePortefeuille,
    nom: (nom, lu) => (lu.arrete && String(nom).startsWith(`${lu.arrete} - `) ? [] : ['nom du fichier différent de la date d\'arrêté imprimée']),
    plus: (lu) => ({ arrete: lu.arrete, position: lu.position }), annee: (lu) => exerciceDeArrete(lu.arrete), couvre: (lu, an) => exerciceDeArrete(lu.arrete) === String(an) },
  'tableau-pret-ca': { version: VERSION_TABLEAU, type: 'tableau-pret', faits: faitsTableauPret, lecture: lectureTableau, nom: () => [],
    plus: (lu) => ({ echeances: lu.echeances.length }),
    annee: (lu, an) => (lu.echeances.some((/** @type {any} */ e) => String(e.date).startsWith(`${an}-`)) ? String(an) : null),
    couvre: (lu, an) => lu.echeances.some((/** @type {any} */ e) => String(e.date).startsWith(`${an}-`)) },
  // lot FCI-31c-2a : mois du nom « AAAA-MM - … » = mois imprimé (en-tête de la note, ou mois des trajets)
  'note-frais': { version: VERSION_NOTE_FRAIS, type: 'note-frais', faits: faitsNoteFrais, lecture: lectureNoteFrais,
    nom: (nom, lu) => {
      const imprimes = lu.moisImprimes && lu.moisImprimes.length ? lu.moisImprimes : lu.mois ? [lu.mois] : [];
      // lot FCI-32-frais-1 : nom « AAAA-MM-JJ - … » (date de la note, pas son mois) : mois lus dans les mots du nom (moisDuNom)
      if (/^\d{4}-\d\d-\d\d /.test(String(nom))) { const n = moisDuNom(nom); return !n.length ? ['mois du nom non lu'] : imprimes.some((m) => n.includes(m)) ? [] : ['mois du nom du fichier différent du mois imprimé']; }
      return imprimes.some((m) => String(nom).startsWith(`${m} `)) ? [] : ['mois du nom du fichier différent du mois imprimé']; // 31c-2a bis : note de deux mois = l'un des deux
    },
    plus: (lu) => ({ forme: lu.forme, mois: lu.mois, lignes: lu.lignes.length }), annee: () => null, couvre: () => false },
  // lot FCI-31d-1 : facture émise (vente) ; contrôles d'ensemble de l'exercice (copie, n° en double, doublon, séquence)
  'facture-emise': { version: VERSION_FACTURE_EMISE, type: 'facture-emise', faits: faitsFactureEmise, lecture: lectureFactureEmise, nom: nomFactureEmise,
    plus: (lu) => ({ numero: lu.numero, date: lu.date, ...(lu.htBasDePage !== null ? { ht_bas_de_page: lu.htBasDePage } : {}) }), annee: () => null, couvre: () => false, ensemble: controlesEnsemble },
  // lot FCI-31e-1 : relevé ou attestation d'un contrat d'assurance ; plusieurs contrats dans une entrée : unicité par (année, contrat)
  'releve-assureur': { version: VERSION_ASSUREUR, type: 'releve-assureur', faits: faitsReleveAssureur, lecture: lectureAssureur, nom: () => [], plus: () => ({}),
    annee: (lu) => lu.annee, couvre: (lu, an) => lu.annee === String(an), cle: (lu) => lu.contrat },
  // lot FCI-B2-3-3a-2 : rapport spécial des conventions d'une société liée ; un document par société (clé = dénomination imprimée)
  'rapport-conventions': { version: VERSION_CONVENTIONS, type: 'rapport-conventions', faits: faitsRapportConventions, lecture: lectureConventions, nom: () => [],
    // lot B2-3-5a : nombres d'intérêts lus et à prouver (sans nom ni montant), additionnés dans la réponse et le journal du robot
    plus: (lu) => ({ denomination: lu.denomination, interets: lu.interets.length, interets_a_prouver: lu.interetsAProuver.length }), annee: (lu) => lu.annee, couvre: (lu, an) => lu.annee === String(an), cle: (lu) => lu.denomination },
  // lot C2-2c7 : avenant d'une convention de loyer (couverture « contrat ») : touche l'exercice dès que sa date d'effet imprimée y est
  // atteinte (aucune fin imprimée) ; deux avenants contrôlés qui touchent le même exercice = « en double » (aucun ne prouve)
  'convention-loyer': { version: VERSION_CONVENTION_LOYER, type: 'convention-loyer', faits: faitsConventionLoyer, lecture: lectureConventionLoyer, nom: () => [],
    plus: (lu) => ({ effet: lu.effet, signe: lu.signe }), annee: (lu, an) => (lu.effet && lu.effet <= `${an}-12-31` ? String(an) : null),
    couvre: (lu, an) => !!lu.effet && lu.effet <= `${an}-12-31` },
  // lot A26h : attestation annuelle du loyer (couverture « annuelle ») : un document par exercice, couvre si sa période = l'exercice entier
  'attestation-loyer': { version: VERSION_ATTESTATION_LOYER, type: 'attestation-loyer', faits: faitsAttestationLoyer, lecture: lectureAttestationLoyer, nom: () => [],
    plus: (lu) => ({ effet: lu.effet, signe: lu.signe }), annee: (lu) => lu.periode || null,
    couvre: (lu, an) => lu.du === `${an}-01-01` && lu.au === `${an}-12-31` },
  // lot achats-fci-lecture-1 : facture reçue (achat) ; ensemble du dossier : copie, n° en double, doublon possible, signaux
  'facture-recue': { version: VERSION_FACTURE_RECUE, type: 'facture-recue', faits: faitsFactureRecue, lecture: lectureFactureRecue, nom: nomFactureRecue,
    plus: (lu) => ({ numero: lu.numero, date: lu.date, etiquette: lu.etiquette }), annee: () => null, couvre: () => false, ensemble: controlesEnsembleRecues }
};
/** lot FCI-31c-2a : raisons fermées d'un fichier que le robot n'a pas pu lire */
export const NON_LUS = ['format non lu', 'outil absent', 'fichier illisible'];
/**
 * Dossiers d'une entrée pour l'exercice (« {an} » remplacé) : « dossier » (un seul) ou, lot achats-fci-dossiers-1, « dossiers » (liste
 * { dossier, sousDossiers, motifSeul } ; motifSeul = ses autres papiers sont ceux d'une autre entrée, ils ne sont pas listés ici).
 * null : l'entrée n'a pas de dossier propre (dossiers des relevés) ; false : réglage illisible, jamais les relevés à la place.
 * @param {any} cfg @param {number} an @returns {(import('./_compta_journal.js').DossierEntree & { motifSeul: boolean })[] | null | false}
 */
export function dossiersEntree(cfg, an) {
  if (!cfg || (cfg.dossier === undefined && cfg.dossiers === undefined)) return null;
  if (cfg.dossiers !== undefined && (cfg.dossier !== undefined || cfg.sousDossiers !== undefined || !Array.isArray(cfg.dossiers) || !cfg.dossiers.length)) return false;
  const l = (cfg.dossiers || [cfg]).map((/** @type {any} */ x) => ({ chemin: x && typeof x.dossier === 'string' ? x.dossier.replace(/\{an\}/g, String(an)) : '', sousDossiers: !!(x && x.sousDossiers), motifSeul: !!(cfg.dossiers && x && x.motifSeul) }));
  return l.every((/** @type {any} */ x) => cheminSimple(x.chemin)) ? l : false;
}
/** un dossier de l'entrée porte « {an} » : l'exercice est obligatoire @param {any} cfg */
export const dossierParAn = (cfg) => /\{an\}/.test(JSON.stringify([cfg && cfg.dossier, cfg && cfg.dossiers]));
/** lot B2-3-5a : somme de chacun des deux nombres d'intérêts des documents (rapports des conventions seulement ; absent sinon) */
const interetsDe = (/** @type {any[]} */ docs) => (docs.some((x) => Number.isInteger(x.interets))
  ? { interets: docs.reduce((t, x) => t + (x.interets || 0), 0), interetsAProuver: docs.reduce((t, x) => t + (x.interets_a_prouver || 0), 0) } : {});

/** lot FCI-B3-34-4 : raison d'un fichier hors motif d'un type de la liste fermée autresPieces */
const RAISON_AUTRE = 'autre pièce rangée ici (type lu dans le nom, contenu non lu) : signalée, ne coupe pas les liens';

/** couvertures traitées document par exercice (annuelle : relevé annuel ; contrat : tableau qui couvre plusieurs exercices) */
const PAR_EXERCICE = ['annuelle', 'contrat'];
const jourApres = (/** @type {string} */ d) => new Date(Date.parse(`${d}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);

/** lot FCI-B3-34-4 : expression « autresPieces » d'une entrée : null si absente, false si illisible (vide, non chaîne, invalide)
 * @param {{ autresPieces?: unknown }} cfg @returns {RegExp | null | false} */
export function autresDe(cfg) {
  if (cfg.autresPieces === undefined) return null;
  if (typeof cfg.autresPieces !== 'string' || !cfg.autresPieces.trim()) return false;
  try { return new RegExp(cfg.autresPieces); } catch { return false; }
}

/** fichiers du motif d'une entrée dans les dossiers AAAA-1, AAAA, AAAA+1 de son compte suivi @param {string} at @param {number} an @param {string} entite
 * @returns {Promise<{ ok: boolean, erreur?: string, an?: number, entite?: string, entree?: string, compte?: string, fichiers?: import('./_compta_journal.js').FichierListe[], horsMotif?: { id: string, nom: string }[], introuvables?: string[], nomsAVoir?: number, nomsAVoirNoms?: string[] }>} */
export async function listerDocuments(at, an, entite, entree = 'factures') {
  if (!Number.isInteger(an) || an < 2000) return { ok: false, erreur: 'année illisible' };
  const cfg = entreeDe(entite, entree), c = cfg && compteSuivi(cfg.compte);
  if (!entreesDe(entite).length) return { ok: false, erreur: 'entité sans documents suivis' };
  if (!cfg || !c || !LECTEURS[cfg.lecteur]) return { ok: false, erreur: 'entrée de documents inconnue' };
  // lot FCI-B3-34-4 : autres pièces nommées d'un type de la liste fermée (config autresPieces) : signalées « autre », ne coupent pas
  // les liens ; garde du code : un nom qui dit « rapp » ou « conv » (rapport, convention, abrégés) n'est jamais « autre » (un rapport mal nommé bloque)
  const autres = autresDe(cfg);
  if (autres === false) return { ok: false, erreur: 'réglage illisible : autresPieces (expression non vide attendue)' };
  const estAutre = (/** @type {string} */ nom) => !!autres && autres.test(nom) && !/rapp|conv/.test(String(nom).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
  const re = new RegExp(cfg.motif), base = `${c.racine}/${c.dossier}`, propres = dossiersEntree(cfg, an);
  if (propres === false) return { ok: false, erreur: 'réglage illisible : dossiers (liste non vide de chemins relatifs, sans « dossier » à côté)' };
  const lus = await Promise.all((propres || []).map(async (x) => {
    const dossier = `${c.racine || SUIVIS.racine}/${x.chemin}`, d = await lireDossier(at, dossier);
    return { ...x, trouve: d.trouve, fichiers: [...d.fichiers, ...(x.sousDossiers && d.trouve ? (await Promise.all((await sousDossiers(at, dossier)).map((y) => enfants(at, `${dossier}/${y}`)))).flat() : [])] };
  }));
  // dossiers qui se recouvrent : un fichier listé une seule fois
  const parId = (/** @type {any[]} */ l) => [...new Map(l.map((x) => [x.id, x])).values()];
  // compte sans sous-dossier d'année (config annees: false, lot Chelsy-35) : un seul dossier, l'année est celle du nom (AAAA en tête)
  const l = propres
    ? parId(lus.flatMap((x) => (x.motifSeul ? x.fichiers.filter((y) => re.test(y.nom)) : x.fichiers)))
    : c.annees === false
    ? (await enfants(at, base)).filter((x) => { const y = Number(String(x.nom).slice(0, 4)); return y >= an - 1 && y <= an + 1; })
    : (await Promise.all([an - 1, an, an + 1].map((a) => enfants(at, `${base}/${a}`)))).flat();
  const tri = (/** @type {any} */ x, /** @type {any} */ y) => x.nom.localeCompare(y.nom) || String(x.id).localeCompare(String(y.id));
  return { ok: true, an, entite, entree: cfg.id, compte: cfg.compte, fichiers: l.filter((x) => re.test(x.nom)).sort(tri),
    ...(cfg.listerTout ? { horsMotif: l.filter((x) => !re.test(x.nom)).map((x) => ({ id: x.id, nom: x.nom, ...(estAutre(x.nom) ? { autre: true } : {}) })).sort(tri) } : {}),
    // lot achats-fci-dossiers-1 : dossier introuvable, et noms douteux d'un dossier partagé (listés par son autre entrée) : dits dans le jeu
    ...(cfg.dossiers ? (() => { const nav = parId(lus.filter((x) => x.motifSeul).flatMap((x) => x.fichiers)).filter((x) => !re.test(x.nom) && nomDouteux(cfg, x.nom)).map((x) => String(x.nom)).sort((a, b) => a.localeCompare(b));
      return { introuvables: lus.filter((x) => !x.trouve).map((x) => x.chemin), nomsAVoir: nav.length, nomsAVoirNoms: nav }; })() : {}) }; // lot FCI-32-5 : noms gardés (liste des fichiers, aucun document lu)
}

/** le nom d'un fichier hors motif porte un des mots nomsDouteux de l'entrée (sans accent ni majuscule) @param {any} cfg @param {string} nom */
function nomDouteux(cfg, nom) {
  const s = (/** @type {string} */ m) => String(m).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return (cfg.nomsDouteux || []).some((/** @type {string} */ m) => s(nom).includes(s(m)));
}

/** op=documents : toutes les entrées de l'entité et leurs fichiers @param {string} at @param {number} an @param {string} entite */
export async function listerEntrees(at, an, entite, lister = listerDocuments) {
  const es = entreesDe(entite);
  if (!es.length) return { ok: false, erreur: 'entité sans documents suivis' };
  const entrees = [];
  for (const e of es) { const r = await lister(at, an, entite, e.id); if (!r.ok) return r; entrees.push({ id: e.id, compte: r.compte, fichiers: r.fichiers }); }
  return { ok: true, an, entite, entrees };
}

/**
 * Périodes et trous : couverture de l'exercice par les documents contrôlés.
 * @param {number} an @param {{ du: string | null, au: string | null }[]} ok
 */
export function couvertureExercice(an, ok) {
  const p = ok.filter((x) => x.du && x.au).map((x) => ({ du: /** @type {string} */ (x.du), au: /** @type {string} */ (x.au) })).sort((a, b) => a.du.localeCompare(b.du));
  /** @type {{ du: string, au: string }[]} */ const trous = [];
  let suivant = `${an}-01-01`;
  for (const x of p) {
    if (x.au < suivant) continue;
    if (x.du > suivant && suivant <= `${an}-12-31`) trous.push({ du: suivant, au: x.du < `${an + 1}-01-01` ? new Date(Date.parse(`${x.du}T12:00:00Z`) - 864e5).toISOString().slice(0, 10) : `${an}-12-31` });
    suivant = jourApres(x.au);
  }
  if (suivant <= `${an}-12-31`) trous.push({ du: suivant, au: `${an}-12-31` });
  return { periodes: p, trous };
}

/**
 * @param {string} at @param {number} an @param {{ documents?: { id: string, empreinte: string, texte?: string }[] }} corps
 * @param {{ faits?: ReturnType<typeof creerFaits>, lister?: typeof listerDocuments, telecharger?: (at: string, id: string) => Promise<{ empreinte: string }>,
 *   classement?: (an: number, entite: string, d: any) => Promise<any>, maintenant?: Date, sansClassement?: boolean, societe?: (id: string) => any }} [d]
 * @param {string} [entite]
 */
/** lot 31c-2a bis : nombre de documents par raison « à prouver » (phrases fixes, sans nom ni montant : journal du robot) @param {any[]} docs */
const raisonsDe = (docs) => { /** @type {Record<string, number>} */ const r = {}; for (const x of docs) for (const m of new Set(/** @type {string[]} */ (x.a_prouver))) r[m] = (r[m] || 0) + 1; return r; };

export async function rangerDocuments(at, an, corps = {}, d = {}, entite = '', entree = 'factures') {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  if (!entreesDe(entite).length) return { ok: false, erreur: 'entité sans documents suivis' };
  const cfg = entreeDe(entite, entree), L = cfg && LECTEURS[cfg.lecteur];
  if (!cfg || !L) return { ok: false, erreur: 'entrée de documents inconnue' };
  // lot FCI-34-portefeuille-1 : couverture « arrete » traitée comme annuelle (année = exercice de la date d'arrêté), sauf la règle des deux documents
  const arrete = cfg.couverture === 'arrete', annuelle = PAR_EXERCICE.includes(cfg.couverture) || arrete, contrat = cfg.couverture === 'contrat', aucune = cfg.couverture === 'aucune';
  const t0 = Date.now(), faits = d.faits || creerFaits(stockageQgEtat()), nom = nomJeuDocuments(entite, cfg.id);
  // siren « societe » = celui de la fiche de la société (config/<entité>.json, source unique), jamais recopié ; absent = rien n'est lu
  // (lot achats-fci-lecture-1 : la raison « SIREN » resterait dans les contrôles déjà rangés après la correction de la fiche)
  const cfgLu = cfg.siren === 'societe' ? { ...cfg, siren: (d.societe || chiffresSociete)(String(entite).toLowerCase())?.siren || null } : cfg;
  if (cfg.siren === 'societe' && !cfgLu.siren) return { ok: false, erreur: 'SIREN absent de la fiche de la société : rien écrit' };
  const envoyes = Array.isArray(corps.documents) ? corps.documents : [];
  for (const e of envoyes) if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !SHA.test(String(e.empreinte))) return { ok: false, erreur: 'document illisible dans l\'envoi (id, empreinte) : rien écrit' };
  for (const e of envoyes) if (/** @type {any} */ (e).nonLu !== undefined && (!NON_LUS.includes(/** @type {any} */ (e).nonLu) || typeof e.texte === 'string')) return { ok: false, erreur: 'raison de non-lecture hors liste : rien écrit' };
  if (new Set(envoyes.map((e) => e.id)).size !== envoyes.length) return { ok: false, erreur: 'même fichier deux fois dans l\'envoi : rien écrit' };
  const liste = await (d.lister || listerDocuments)(at, an, entite, cfg.id);
  if (!liste || !liste.ok) return { ok: false, erreur: liste && /^réglage illisible/.test(String(liste.erreur)) ? liste.erreur : 'liste des documents illisible' };
  const fichiers = /** @type {any[]} */ (liste.fichiers || []);
  /** @type {Map<string, any>} */ const parId = new Map(fichiers.map((/** @type {any} */ f) => [f.id, f]));
  for (const e of envoyes) if (!parId.has(e.id)) return { ok: false, erreur: 'document hors des dossiers suivis : rien écrit' };
  const manquants = fichiers.filter((/** @type {any} */ f) => !envoyes.some((e) => e.id === f.id)).map((/** @type {any} */ f) => ({ id: f.id, nom: f.nom }));
  // lot FCI-31c-2a : fichiers que le robot n'a pas pu lire (jamais rangés, redemandés au passage suivant) et fichiers hors motif
  const nonLus = envoyes.filter((e) => /** @type {any} */ (e).nonLu !== undefined).map((e) => ({ id: e.id, nom: parId.get(e.id).nom, raison: `non lu : ${/** @type {any} */ (e).nonLu}` }));
  const horsMotif = (/** @type {any[]} */ (liste.horsMotif || [])).map((f) => f.autre === true ? { id: f.id, nom: f.nom, autre: true, raison: RAISON_AUTRE } : ({ id: f.id, nom: f.nom, raison: cfg.raisonHorsMotif || 'non lu : nom hors motif (justificatif, facture, ou note mal nommée ; pièce non reliée ligne à ligne à la banque)' }));
  // même PDF sous deux noms (même empreinte) : un seul document, les autres fichiers notés « doublons » (jamais lus deux fois)
  const tries = envoyes.filter((e) => /** @type {any} */ (e).nonLu === undefined).sort((x, y) => String(parId.get(x.id).nom).localeCompare(String(parId.get(y.id).nom)));
  /** @type {Map<string, any>} */ const uniques = new Map();
  for (const e of tries) if (!uniques.has(e.empreinte) || typeof e.texte === 'string') uniques.set(e.empreinte, uniques.has(e.empreinte) ? { ...e, id: uniques.get(e.empreinte).id } : e);
  const doublons = tries.filter((e) => uniques.get(e.empreinte).id !== e.id).map((e) => ({ id: e.id, nom: parId.get(e.id).nom }));
  const docsEnvoyes = [...uniques.values()];
  const cle = (/** @type {string} */ s) => cleDoc(s, L.version);
  // contrôles de lecture : rangés dans le jeu « documents-<entité> » du passage qui a lu le document ; ce passage a pu être celui
  // d'une autre année : un fichier du dossier Y est listé par les passages Y-1 à Y+1, et ce passage lit les dossiers an-1 à an+1, donc ses
  // contrôles sont dans un jeu an-2 à an+2 de même version (relecture 2). Jamais rangés (coupure
  // entre écritures) = document redemandé (seul cas de relecture : doc et faits réécrits à l'identique, donc sans écriture)
  const [existants, actif, ...autour] = await Promise.all([faits.lire(docsEnvoyes.map((e) => cle(e.empreinte))), faits.jeuActif(nom, an), ...[-2, -1, 1, 2].map((k) => faits.jeuActif(nom, an + k))]);
  /** @type {Map<string, string[]>} */ const controles = new Map();
  for (const j of [...autour, actif]) for (const x of /** @type {any[]} */ ((j && j.valeur && j.valeur.version_code === L.version && j.valeur.docs) || [])) if (Array.isArray(x.controles_lecture)) controles.set(x.doc, x.controles_lecture);
  const aLire = docsEnvoyes.filter((e) => !existants.has(cle(e.empreinte)) || !controles.has(cle(e.empreinte)));
  const avecTexte = aLire.filter((e) => typeof e.texte === 'string');
  if (aLire.length && avecTexte.length !== aLire.length) {
    if (avecTexte.length) return { ok: false, erreur: 'textes partiels : tous les documents demandés sont envoyés ensemble : rien écrit' };
    return { ok: true, deja: false, aLire: aLire.map((e) => e.empreinte), ecrites: 0, ms: Date.now() - t0 };
  }
  for (const e of avecTexte) if (/** @type {string} */ (e.texte).length > MAX_TEXTE_DOC) return { ok: false, erreur: 'texte d\'un document trop long : rien écrit' };
  const propres = dossiersEntree(cfg, an);
  if (propres === false) return { ok: false, erreur: 'réglage illisible : dossiers' };
  const pdfs = await Promise.all(avecTexte.map((e) => (d.telecharger || ((a, id) => telechargerReleve(a, cfg.compte, id, false, cfg.motif, propres)))(at, e.id)));
  if (pdfs.some((p, i) => p.empreinte !== avecTexte[i].empreinte)) return { ok: false, erreur: 'empreinte envoyée différente du PDF re-téléchargé : rien écrit' };
  /** @type {[string, any][]} */ const nouveaux = [];
  /** @type {Map<string, [string, any][]>} */ const faitsDe = new Map();
  for (const e of avecTexte) {
    const f = parId.get(e.id);
    const r = L.faits({ texte: /** @type {string} */ (e.texte), octetsSha: e.empreinte, nom: f.nom, id: e.id, modifie: f.modifie || null, origine: /** @type {any} */ (e).origine === 'ocr' ? 'ocr' : 'texte', cfg: cfgLu });
    // lot achats-fci-lecture-1 : fichier retiré puis remis (autre nom, autre id) : sa fiche déjà rangée est reprise, jamais réécrite
    const range = existants.get(r.doc[0]);
    nouveaux.push(range && range.texte_sha === r.doc[1].texte_sha ? [r.doc[0], range] : r.doc, ...r.faits);
    controles.set(r.doc[0], r.aProuver); faitsDe.set(r.doc[0], r.faits);
  }
  const docs = [], lectures = [];
  for (const e of docsEnvoyes) {
    const k = cle(e.empreinte), f = parId.get(e.id);
    const dv = faitsDe.has(k) ? /** @type {any} */ (nouveaux.find(([c]) => c === k))[1] : existants.get(k);
    const l = faitsDe.get(k) || (await faits.faitsDuDoc(L.type, k)).filter(([, y]) => y.texte_sha === dv.texte_sha);
    const lu = L.lecture(l);
    const cl = /** @type {string[]} */ (controles.get(k));
    // contrôles refaits à chaque passage (sans relire) : nom du fichier (factures : « AAAA-MM » = mois de la période imprimée)
    /** @type {any} */ const x = { doc: k, id: e.id, nom: f.nom, modifie: f.modifie || null, texte_sha: dv.texte_sha || null, du: lu.du, au: lu.au, ...L.plus(lu), controles_lecture: cl, a_prouver: [...cl, ...L.nom(f.nom, lu)] };
    if (annuelle) { x.annee = L.annee(lu, an); x.couvre = x.annee === String(an) && L.couvre(lu, an); if (L.cle) x.cle = L.cle(lu); }
    docs.push(x); lectures.push({ x, lu });
  }
  // lot FCI-31d-1 : contrôles d'ensemble du lecteur (factures émises : copie, n° en double, doublon possible, séquence)
  const ensemble = L.ensemble ? L.ensemble(lectures, an) : null;
  if (arrete) {
    // lot FCI-34-portefeuille-1 (avis avant code (b)) : deux relevés pour le même exercice : le plus proche du 31/12 décide (jugé par le
    // journal, portefeuilleControle), les autres sont listés « ecarte » sans être à prouver ; deux relevés différents arrêtés le même jour
    // (le plus proche) : les deux à prouver ; jamais deux positions additionnées
    for (const x of docs) if (x.annee && x.du && docs.some((y) => y !== x && y.annee === x.annee && y.du === x.du)) x.a_prouver.push('deux relevés différents arrêtés le même jour');
    for (const x of docs) if (x.annee && x.du && docs.some((y) => y !== x && y.annee === x.annee && y.du && y.du < x.du)) x.ecarte = 'relevé plus loin de la clôture qu\'un autre relevé de l\'exercice';
  } else if (annuelle) {
    // lot FCI-31b-2 : deux documents de la même entrée pour la même année = les deux « en double » (aucun ne prouve)
    // lot FCI-31e-1 : lecteur à clé (contrat) : en double = même année ET même clé ; clé illisible = jamais « en double » (déjà à prouver)
    for (const x of docs) if (x.annee && docs.some((y) => y !== x && y.annee === x.annee && (!L.cle || (x.cle && y.cle === x.cle)))) x.a_prouver.push('document en double pour la même année');
  } else {
    // deux documents sur des périodes qui se chevauchent : aucun des deux ne prouve (mois en double)
    for (const x of docs) if (x.du && x.au && docs.some((y) => y !== x && y.du && y.au && y.du <= /** @type {string} */ (x.au) && /** @type {string} */ (x.du) <= y.au)) x.a_prouver.push('période en double avec un autre document');
  }
  const ok = docs.filter((x) => !x.a_prouver.length);
  // MOYEN 31c-1 (b) : entrée contrat sans aucun fichier listé = trou « document absent » (l'exercice n'est pas couvert)
  const sansFichier = contrat && !fichiers.length;
  const { periodes, trous } = aucune ? { periodes: [], trous: [] } : annuelle ? { periodes: ok.filter((x) => x.couvre).map((x) => ({ du: x.du, au: x.au })), trous: !sansFichier && (ok.some((x) => x.couvre) || (contrat && !docs.some((x) => x.annee === String(an) || (x.a_prouver.length && x.annee === null)))) ? [] : [{ du: `${an}-01-01`, au: `${an}-12-31`, ...(sansFichier ? { raison: 'document absent' } : {}) }] } : couvertureExercice(an, ok);
  // période illisible (inversée ou sur deux années) d'un document mensuel = touche l'exercice (MOYEN 31b-1 bis)
  const illisible = (/** @type {any} */ x) => !x.du || !x.au || x.du > x.au || (!annuelle && x.du.slice(0, 4) !== x.au.slice(0, 4));
  // mensuel : période illisible mais nom « AAAA-MM » d'une autre année que l'exercice = ne touche pas l'exercice (demande du fil Chelsy, 21/12)
  const autreAnnee = (/** @type {any} */ x) => !annuelle && /^\d{4}-\d\d /.test(String(x.nom)) && String(x.nom).slice(0, 4) !== String(an);
  // MOYEN 31c-1 (a) : document de contrat à prouver dont l'année est illisible = touche l'exercice ; couverture « aucune » : tout
  // fichier listé vient du dossier de l'exercice, il le touche
  const touche = (/** @type {any} */ x) => aucune || (contrat && x.a_prouver.length && x.annee === null) || (illisible(x) && !autreAnnee(x)) || (!illisible(x) && (annuelle ? x.annee === String(an) : x.du <= `${an}-12-31` && x.au >= `${an}-01-01`));
  // lot achats-fci-lecture-1 : réglages d'une entrée : attendu = dossier sans aucun document : jamais complet ; nomsDouteux = mots qui,
  // dans le nom d'un fichier hors motif, rendent le jeu incomplet (une facture mal nommée n'est jamais ignorée en silence)
  const douteux = horsMotif.filter((f) => nomDouteux(cfg, f.nom)).length;
  const incomplet = [...(cfg.attendu && !fichiers.length ? ['aucun document : dossier vide ou absent'] : []), ...(douteux ? [`${douteux} fichier(s) au nom hors motif qui peuvent être des documents attendus`] : [])];
  const contenu = {
    regle: cfg.regle ? String(cfg.regle) : arrete
      ? 'relevés de portefeuille de l\'entité lus une fois en faits ; un document sert de preuve seulement si tous ses contrôles de lecture passent ; année = exercice dont la clôture précède ou est la date d\'arrêté (31/12 inclus) ; deux relevés du même exercice : le plus proche du 31/12 décide, les autres listés ; deux relevés différents arrêtés le même jour : à prouver ; complet = tous les fichiers listés lus, ceux de l\'exercice contrôlés, un relevé contrôlé de l\'exercice'
      : aucune
      ? 'notes de frais et relevés de km de l\'entité (dossier de l\'exercice et ses sous-dossiers) lus une fois en faits ; un document sert de preuve seulement si tous ses contrôles de lecture passent ; aucune période attendue ; les autres fichiers du dossier sont listés non lus avec leur raison ; complet = tous les fichiers du motif lus et contrôlés'
      : contrat
      ? 'documents de contrat de l\'entité (tableau d\'amortissement) lus une fois en faits ; un document sert de preuve seulement si tous ses contrôles de lecture passent ; année = exercice si une échéance du document y tombe ; deux documents de la même année : en double ; complet = tous les fichiers listés lus, ceux de l\'exercice (ou de période illisible) contrôlés, et un document contrôlé couvre l\'exercice s\'il a une échéance (exercice sans échéance : rien d\'attendu)'
      : annuelle
      ? 'documents annuels de banque de l\'entité lus une fois en faits ; un document sert de preuve seulement si tous ses contrôles de lecture passent ; année = celle du « au » ; deux documents de la même année : en double ; complet = tous les fichiers listés lus, ceux de l\'exercice (ou de période illisible) contrôlés, un document contrôlé couvre l\'exercice du 01/01 au 31/12'
      : 'documents de banque de l\'entité (relevés de factures) lus une fois en faits ; un document sert de preuve seulement si tous ses contrôles de lecture passent ; complet = tous les fichiers listés lus, ceux qui touchent l\'exercice (ou de période illisible) contrôlés, exercice couvert sans trou',
    version_code: L.version, entite, ...(cfg.id === 'factures' ? {} : { entree: cfg.id, lecteur: cfg.lecteur }), motif: cfg.motif, ...(cfg.dossiers ? { dossiers: cfg.dossiers, introuvables: liste.introuvables || [], noms_a_voir: liste.nomsAVoir || 0, ...(Array.isArray(liste.nomsAVoirNoms) ? { noms_a_voir_noms: liste.nomsAVoirNoms.map(String) } : {}) } : {}), docs, manquants, doublons, couverture: periodes, trous, ...(ensemble ? { copies: ensemble.copies, numeros_manquants: ensemble.manquants } : {}),
    ...(aucune || nonLus.length ? { non_lus: nonLus } : {}), ...(cfg.listerTout ? { hors_motif: horsMotif } : {}),
    // un document des années voisines en échec ne prouve rien mais ne rend pas l'exercice incomplet (lot FCI-31b1-bis)
    complet: !manquants.length && !nonLus.length && docs.filter(touche).every((x) => !x.a_prouver.length) && !trous.length && !incomplet.length,
    ...(incomplet.length ? { incomplet } : {})
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu(nom, an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin(nom, an, d.maintenant || new Date()), { jeu: jeu[0], version_code: L.version, documents: docs.length, a_prouver: docs.length - ok.length }]);
  const neuf = !(actif && actif.cle === jeu[0]);
  // doc, faits, jeu puis fin dans UN envoi (les contrôles de lecture ne vivent que dans le jeu)
  const ecrites = nouveaux.length || neuf ? (await faits.ajouter([...nouveaux, ...(neuf ? [jeu, fin] : [])])).ecrites : 0;
  let classement = null;
  if (!d.sansClassement) try { classement = await (d.classement || rangerClassementEntite)(an, entite, { faits, maintenant: d.maintenant }); } catch (x) { classement = { ok: false, erreur: String(/** @type {any} */ (x).message || x).slice(0, 200) }; }
  return { ok: true, deja: !nouveaux.length && !neuf, documents: docs.length, lus: avecTexte.length, aLire: [], aProuver: docs.length - ok.length, trous: trous.length, manquants: manquants.length, doublons: doublons.length, nonLus: nonLus.length, horsMotif: horsMotif.length, autres: horsMotif.filter((x) => x.autre === true).length, raisons: raisonsDe(docs), ...interetsDe(docs), complet: contenu.complet, ...(cfg.dossiers ? { introuvables: contenu.introuvables.length, nomsAVoir: contenu.noms_a_voir } : {}), ecrites, ms: Date.now() - t0, classement };
}

/** factures et couverture des documents CONTRÔLÉS du jeu actif (pour le classement) @param {number} an @param {string} entite @param {any} faits */
export async function facturesControlees(an, entite, faits) {
  const actif = await faits.jeuActif(nomJeuDocuments(entite), an);
  if (!actif) return { documents: null, factures: [], couverture: [] };
  const ok = /** @type {any[]} */ (actif.valeur.docs).filter((x) => !x.a_prouver.length);
  const factures = [];
  for (const x of ok) {
    const l = (await faits.faitsDuDoc('releve-factures', x.doc)).filter(([, y]) => y.texte_sha === x.texte_sha);
    for (const f of lectureFactures(l).factures) factures.push({ ...f, doc: x.doc });
  }
  return { documents: actif.cle, factures, couverture: ok.filter((x) => x.du && x.au).map((x) => ({ du: x.du, au: x.au })) };
}

/**
 * Lot FCI-31b-2 : entrées annuelles de l'entité et, pour chacune, la lecture du document CONTRÔLÉ de l'exercice (jeu actif
 * « documents-<e>-<id> ») : { id, lecteur, compte, familles, jeu, doc, lecture } ; doc = null si aucun document de l'exercice
 * n'est lu et contrôlé. Les entrées sans couverture annuelle (factures) ne sont pas rendues ici (facturesControlees).
 * @param {number} an @param {string} entite @param {any} faits
 */
export async function annuelsControles(an, entite, faits) {
  const out = [];
  for (const e of entreesDe(entite).filter((x) => PAR_EXERCICE.includes(x.couverture) && LECTEURS[x.lecteur])) {
    const L = LECTEURS[e.lecteur], actif = await faits.jeuActif(nomJeuDocuments(entite, e.id), an);
    const ok = actif && actif.valeur.version_code === L.version ? /** @type {any[]} */ (actif.valeur.docs).filter((x) => !x.a_prouver.length && x.annee === String(an)) : [];
    const lire = async (/** @type {any} */ x) => L.lecture((await faits.faitsDuDoc(L.type, x.doc)).filter(([, y]) => y.texte_sha === x.texte_sha));
    // lot FCI-31e-1 : lecteur à clé (un document par contrat) : liste « docs » de tous les documents contrôlés de l'exercice
    // lot FCI-B2-3-3a-5 : « horsControle » = documents du jeu actif écartés (à prouver, autre année) + fichiers manquants, non lus (scan,
    // illisible) ou hors motif (listerTout) :
    // un lien par nom ne se fait pas quand un document de l'entrée n'a pas été contrôlé (il aurait pu être le bon)
    if (L.cle) { out.push({ id: e.id, lecteur: e.lecteur, compte: e.compte, familles: e.familles || [], jeu: actif ? actif.cle : null, doc: null, lecture: null, docs: await Promise.all(ok.map(async (x) => ({ doc: x.doc, lecture: await lire(x) }))), horsControle: actif && actif.valeur.version_code === L.version ? actif.valeur.docs.length - ok.length + (actif.valeur.manquants || []).length + (actif.valeur.non_lus || []).length + (actif.valeur.hors_motif || []).filter((/** @type {any} */ x) => x.autre !== true).length : 0 }); continue; }
    let lecture = null, doc = null;
    if (ok.length === 1) { doc = ok[0].doc; lecture = await lire(ok[0]); }
    out.push({ id: e.id, lecteur: e.lecteur, compte: e.compte, familles: e.familles || [], jeu: actif ? actif.cle : null, doc, lecture });
  }
  return out;
}

/**
 * Lot FCI-34-portefeuille-1 : document annuel CONTRÔLÉ d'une année donnée (exercice par défaut, ou l'exercice suivant : un fichier du dossier
 * AAAA+1 est lu et contrôlé par le passage de l'exercice AAAA) tiré du jeu actif « documents-<e>-<id> » de l'EXERCICE (jeu déjà attendu
 * et contrôlé par le passage depuis la base), faits déjà rangés, aucune relecture ; null si l'entrée, le jeu ou un seul document contrôlé
 * de cette année manque (même règle qu'annuelsControles : un seul document).
 * @param {number} an @param {string} entite @param {string} id @param {any} faits @param {number} [annee]
 * @returns {Promise<{ doc: string, lecture: any } | null>}
 */
export async function annuelDuJeu(an, entite, id, faits, annee = an) {
  const e = entreesDe(entite).find((x) => x.id === id && PAR_EXERCICE.includes(x.couverture) && LECTEURS[x.lecteur]);
  if (!e) return null;
  const L = LECTEURS[e.lecteur], actif = await faits.jeuActif(nomJeuDocuments(entite, e.id), an);
  if (!actif || !actif.valeur || actif.valeur.version_code !== L.version) return null;
  const ok = /** @type {any[]} */ (actif.valeur.docs || []).filter((x) => !x.a_prouver.length && x.annee === String(annee));
  if (ok.length !== 1) return null;
  return { doc: ok[0].doc, lecture: L.lecture((await faits.faitsDuDoc(L.type, ok[0].doc)).filter(([, y]) => y.texte_sha === ok[0].texte_sha)) };
}

/**
 * Lot FCI-34-portefeuille-1 (fiche LOT-FCI-34-portefeuille-1, avis avant code (b)) : relevé de portefeuille de l'exercice (entrée « id » à
 * couverture « arrete »), tiré du jeu actif « documents-<e>-<id> » de l'exercice, faits déjà rangés (aucune relecture du PDF) : le relevé
 * le plus proche du 31/12 parmi ceux de l'exercice décide, même à prouver (jamais un repli sur un plus lointain) ; les autres sont listés.
 * lu = false (avec la raison) : entrée absente, jeu absent ou d'une autre version, ou fichier du dossier non envoyé ou non lu (un relevé
 * plus proche a pu échapper). releve = null : aucun relevé de l'exercice.
 * @param {number} an @param {string} entite @param {string} id @param {any} faits
 * @returns {Promise<{ lu: false, raison: string, jeu?: string | null } | { lu: true, jeu: string, releve: null | { doc: string, arrete: string, position: 'vide' | null, contrat: string | null, titulaire: string | null, aProuver: string[] }, autres: string[], illisibles: string[] }>}
 */
export async function portefeuilleControle(an, entite, id, faits) {
  const e = entreesDe(entite).find((x) => x.id === id && x.couverture === 'arrete' && LECTEURS[x.lecteur]);
  if (!e) return { lu: false, raison: 'entrée du relevé de portefeuille absente du réglage' };
  const L = LECTEURS[e.lecteur], actif = await faits.jeuActif(nomJeuDocuments(entite, e.id), an);
  if (!actif || !actif.valeur || actif.valeur.version_code !== L.version) return { lu: false, raison: 'relevé de portefeuille non rangé', jeu: actif ? actif.cle : null };
  const v = actif.valeur;
  if ((v.manquants || []).length || (v.non_lus || []).length) return { lu: false, raison: 'fichier du dossier des relevés de portefeuille non envoyé ou non lu', jeu: actif.cle };
  const de = /** @type {any[]} */ (v.docs || []).filter((x) => x.annee === String(an) && x.du).sort((x, y) => String(x.du).localeCompare(String(y.du)));
  // avis de règle F3 : relevé du jeu sans date d'arrêté lue (exercice inconnu) : jamais choisi, listé dans la preuve
  const illisibles = /** @type {any[]} */ (v.docs || []).filter((x) => !x.du).map((x) => String(x.doc));
  if (!de.length) return { lu: true, jeu: actif.cle, releve: null, autres: [], illisibles };
  const x = de[0], lu = x.a_prouver.length ? null : L.lecture((await faits.faitsDuDoc(L.type, x.doc)).filter(([, y]) => y.texte_sha === x.texte_sha));
  // avis de règle M1 : type de contrat et titulaire imprimés, comparés au réglage par le journal (clotureTitres)
  return { lu: true, jeu: actif.cle, releve: { doc: x.doc, arrete: String(x.du), position: lu ? lu.position : null, contrat: lu ? lu.contrat : null, titulaire: lu ? lu.titulaire : null, aProuver: [...x.a_prouver] }, autres: de.slice(1).map((y) => String(y.doc)), illisibles };
}

/**
 * Lot FCI-31c-2b-1 : documents du jeu actif de chaque entrée « note-frais » (couverture « aucune ») de l'entité, même version de
 * lecteur : contrôlés { cle, forme, mois imprimés, total imprimé } ; à prouver { cle, forme lue dans le NOM (« Frais km » = relevé de km,
 * sinon note), mois, aProuver, controles } (pour la raison « document du mois à prouver »).
 * Lot FCI-32-frais-1 : mois d'un document à prouver = réunion des mois imprimés en en-tête déjà rangés (note ; jamais le mois du
 * premier trajet d'un relevé de km), faits du document, rien relu, et des mois
 * lus dans les mots du nom (moisDuNom), sinon préfixe « AAAA-MM » du nom (« AAAA-MM-JJ » admis) ; controles = a_prouver rangés.
 * @param {number} an @param {string} entite @param {any} faits
 */
export async function fraisControles(an, entite, faits) {
  const out = [];
  for (const e of entreesDe(entite).filter((x) => x.couverture === 'aucune' && x.lecteur === 'note-frais')) {
    const L = LECTEURS[e.lecteur], actif = await faits.jeuActif(nomJeuDocuments(entite, e.id), an);
    if (!actif || actif.valeur.version_code !== L.version) continue;
    for (const x of /** @type {any[]} */ (actif.valeur.docs)) {
      const lu = L.lecture((await faits.faitsDuDoc(L.type, x.doc)).filter(([, y]) => y.texte_sha === x.texte_sha));
      const imprimes = lu.moisImprimes && lu.moisImprimes.length ? lu.moisImprimes : lu.mois ? [lu.mois] : [];
      if (x.a_prouver.length) {
        const nom = String(x.nom || ''), duNom = moisDuNom(nom), m = /^(\d{4}-\d\d)(?:-\d\d)? /.exec(nom);
        // relecture du lot (MOYEN 2) : seuls les mois IMPRIMÉS en en-tête (note) sont réunis ; le mois du premier trajet d'un relevé
        // de km à prouver n'est pas un mois imprimé (trajet du mois d'avant possible) : jamais ajouté
        const enTete = lu.moisImprimes && lu.moisImprimes.length ? lu.moisImprimes : [];
        const mois = [...new Set([...enTete, ...(duNom.length ? duNom : m ? [m[1]] : [])])].sort();
        out.push({ cle: x.doc, forme: /\bfrais km\b/i.test(nom) ? 'releve-km' : 'note', mois, total: null, aProuver: true, controles: [...x.a_prouver] });
        continue;
      }
      out.push({ cle: x.doc, forme: lu.forme, mois: imprimes, total: lu.total, aProuver: false });
    }
  }
  return out;
}

/**
 * Lot FCI-B3-78a-3a : factures émises de l'exercice pour le journal des ventes, avec TOUT ce qui manque (jamais d'omission
 * silencieuse) : jeu absent ou d'une autre version (lu: false) ; fichiers listés non envoyés, non lus, hors motif ; n° manquants dans
 * la séquence (entre le premier et le dernier n° lus seulement) ; document sans n° ou sans date lue. Copies écartées.
 * Lot 78a-3c : nombre de copies écartées et de documents sans n° ou sans date (compte rendu du robot).
 * Lot ventes-portee-1 : document à n° lu, sans date certaine mais d'année imprimée = exercice : dans « factures » avec date null, annee et
 * aProuver (jamais null) ; le journal juge par client. Il bloque toujours les autres versions du même n°.
 * @param {number} an @param {string} entite @param {any} faits
 * @returns {Promise<{ lu: boolean, factures: { cle: string, numero: string, date: string | null, annee?: string, client: string | null, ttc: number | null, ht: number | null, tva: number | null, aProuver: string | null }[], manques: string[], copies?: number, sansNumeroDate?: number }>}
 */
export async function ventesDuJeu(an, entite, faits) {
  /** @type {any[]} */ const factures = []; /** @type {string[]} */ const manques = []; /** @type {Set<string>} */ const sansDate = new Set(); let copies = 0, sansNumeroDate = 0;
  const es = entreesDe(entite).filter((x) => x.lecteur === 'facture-emise');
  if (!es.length) return { lu: false, factures, manques };
  for (const e of es) {
    const L = LECTEURS[e.lecteur], actif = await faits.jeuActif(nomJeuDocuments(entite, e.id), an);
    if (!actif || !actif.valeur || actif.valeur.version_code !== L.version) return { lu: false, factures: [], manques: [] };
    const v = actif.valeur;
    if ((v.manquants || []).length) manques.push(`${v.manquants.length} fichier(s) du dossier non envoyé(s) au rangement`);
    if ((v.non_lus || []).length) manques.push(`${v.non_lus.length} fichier(s) du dossier non lu(s)`);
    if ((v.hors_motif || []).length) manques.push(`${v.hors_motif.length} fichier(s) du dossier hors motif de nom`);
    if ((v.numeros_manquants || []).length) manques.push(`n° manquants dans la séquence : ${v.numeros_manquants.length}`);
    for (const x of /** @type {any[]} */ (v.docs || [])) {
      if (x.copie) { copies++; continue; }
      const lu = L.lecture((await faits.faitsDuDoc(L.type, x.doc)).filter((/** @type {any} */ [, y]) => y.texte_sha === x.texte_sha));
      const annee = lu.numero && !lu.date ? anneeImprimee(lu.dateImprimee) : null;
      if (lu.numero && !lu.date) sansDate.add(String(lu.numero));
      if (!lu.numero || (!lu.date && annee !== String(an))) { sansNumeroDate++; manques.push(`facture émise sans n° ou sans date lue (${(x.a_prouver || [])[0] || 'pièce non lue'})`); continue; }
      const bloquantes = /** @type {string[]} */ (x.a_prouver || []).filter((r) => r !== RAISONS_FACTURES.ordre);
      factures.push({ cle: x.doc, numero: lu.numero, date: lu.date, ...(annee ? { annee } : {}), client: lu.client, ttc: lu.ttc, ht: lu.ht, tva: lu.tva, aProuver: bloquantes[0] || (annee ? RAISONS_FACTURES.date : null), raisons: bloquantes }); // lot FCI-72a : toutes les raisons du lecteur
    }
  }
  // une version d'un n° sans date lue n'entre pas dans le contrôle « n° en double » du lecteur : les versions datées de ce n° sont
  // bloquées par la raison distincte du lot FCI-72b (même règle que ventesControlees)
  marquerSansDate(factures, sansDate);
  return { lu: true, factures, manques, copies, sansNumeroDate };
}

/**
 * Lot fnp-tva-1 : factures reçues de l'exercice (jeu actif de l'entrée « facture-recue ») pour solder le 408 d'ouverture, avec ce qui
 * empêche de conclure (« bloque » : une copie ou un avoir a pu échapper à la lecture) et ce qui est seulement dit (« dits »). Aucun fichier relu.
 * @param {number} an @param {string} entite @param {string} id entrée de documents @param {(tva: string | null) => boolean} mien n° de TVA du fournisseur cherché, ou non lu
 * @param {any} faits
 * @returns {Promise<{ cle: string | null, lu: boolean, factures: import('../compta/faits/fnp-tva.js').Achat[], bloque: string[], dits: string[] }>}
 */
export async function achatsDuJeu(an, entite, id, mien, faits) {
  const e = entreesDe(entite).find((x) => x.id === id && x.lecteur === 'facture-recue'), actif = e ? await faits.jeuActif(nomJeuDocuments(entite, id), an) : null;
  if (!e || !actif || !actif.valeur || actif.valeur.version_code !== LECTEURS[e.lecteur].version) return { cle: null, lu: false, factures: [], bloque: [], dits: [] };
  const L = LECTEURS[e.lecteur], v = actif.valeur, /** @type {string[]} */ bloque = [], /** @type {string[]} */ dits = [], /** @type {any[]} */ factures = [];
  const compter = (/** @type {string[]} */ l, /** @type {any} */ x, /** @type {string} */ quoi) => { const n = Array.isArray(x) ? x.length : Number(x) || 0; if (n) l.push(`${n} ${quoi}`); };
  compter(bloque, v.manquants, 'fichier(s) non envoyé(s)'); compter(bloque, v.non_lus, 'fichier(s) non lu(s)'); bloque.push(...(v.incomplet || []));
  let illisibles = 0, inconnus = 0, avoirs = 0;
  for (const x of /** @type {any[]} */ (v.docs || []).filter((y) => !y.copie)) {
    const lu = L.lecture((await faits.faitsDuDoc(L.type, x.doc)).filter((/** @type {any} */ [, y]) => y.texte_sha === x.texte_sha)), raisons = x.a_prouver || [];
    if (!lu.modele) { if (!raisons.includes(RAISONS_RECUES.modele)) illisibles++; else { inconnus++; if (/avoir/i.test(String(x.nom))) avoirs++; } continue; }
    if (!mien(lu.fournisseurTva)) continue;
    if (!lu.numero || !lu.date || [lu.ht, lu.tva, lu.ttc].some((m) => m === null) || !lu.lignes.length) { illisibles++; continue; }
    factures.push({ cle: x.doc, etiquette: lu.etiquette, numero: lu.numero, date: lu.date, fournisseurTva: lu.fournisseurTva, ht: lu.ht, tva: lu.tva, ttc: lu.ttc, taux: lu.taux, mention: lu.mention, lignes: lu.lignes, raisons, avoirOppose: (x.signaux || []).some((/** @type {any} */ s) => s.signal === SIGNAUX_RECUES.avoir) });
  }
  compter(bloque, illisibles, 'papier(s) dont le n°, la date, un montant ou les lignes ne sont pas lus');
  compter(dits, v.introuvables, 'dossier(s) de factures introuvable(s)'); compter(dits, inconnus, 'papier(s) de modèle non reconnu, pas utilisés : copie ou avoir possible'); compter(dits, avoirs, 'papier(s) de modèle non reconnu au nom d\'avoir : peut annuler une facture'); compter(dits, (v.hors_motif || []).filter((/** @type {any} */ x) => x.autre !== true), 'fichier(s) hors motif de nom, pas lus'); compter(dits, v.noms_a_voir, 'nom(s) de fichier à voir dans le dossier des frais : copie ou avoir possible');
  return { cle: actif.cle, lu: true, factures, bloque, dits };
}

/**
 * Lot FCI-32-achats-2 (fiche docs/lancements/LOT-FCI-32-achats-2.json) : factures d'achat du jeu actif de l'entrée « achats » à
 * familles (lecteur facture-recue) pour le lien des débits (compta/faits/achats-entite.js) et la TVA (compta/faits/ca3-entite.js).
 * complet = jeu de la version en vigueur, au moins un document, aucun fichier non envoyé, non lu, hors motif (hors « autre »),
 * introuvable, ni papier de modèle non reconnu ou sans fournisseur lu ; « raison » dit ce qui manque. Aucun fichier relu.
 * Lot FCI-32-5 : les noms à voir du dossier des frais ne sont plus un manque du jeu ; leurs noms sont rendus (nomsAVoir) et jugés tiers
 * par tiers (compta/faits/achats-entite.js jugerNomsAVoir) ; null = nombre rangé sans les noms (jeu d'avant ce lot) : tout bloqué.
 * @param {number} an @param {string} entite @param {any} faits
 * @returns {Promise<{ familles: number[], lu: boolean, complet: boolean, raison: string | null, factures: any[], nomsAVoir?: string[] | null } | null>}
 */
export async function achatsControles(an, entite, faits) {
  const e = entreesDe(entite).find((x) => x.lecteur === 'facture-recue' && Array.isArray(x.familles) && x.familles.length);
  if (!e) return null;
  const L = LECTEURS[e.lecteur], actif = await faits.jeuActif(nomJeuDocuments(entite, e.id), an);
  if (!actif || !actif.valeur || actif.valeur.version_code !== L.version) return { familles: e.familles, lu: false, complet: false, raison: null, factures: [], nomsAVoir: [] };
  const v = actif.valeur, /** @type {string[]} */ manque = [], /** @type {any[]} */ factures = [];
  const nb = Number(v.noms_a_voir) || 0, nomsAVoir = !nb ? [] : Array.isArray(v.noms_a_voir_noms) && v.noms_a_voir_noms.length === nb ? v.noms_a_voir_noms.map(String) : null;
  const compter = (/** @type {any} */ x, /** @type {string} */ quoi) => { const n = Array.isArray(x) ? x.length : Number(x) || 0; if (n) manque.push(`${n} ${quoi}`); };
  compter(v.manquants, 'fichier(s) non envoyé(s)'); compter(v.non_lus, 'fichier(s) non lu(s)'); compter((v.hors_motif || []).filter((/** @type {any} */ x) => x.autre !== true), 'fichier(s) hors motif de nom, pas lus');
  compter(v.introuvables, 'dossier(s) de factures introuvable(s)'); manque.push(...(v.incomplet || []));
  if (!(v.docs || []).length) manque.push('aucun document');
  let sans = 0;
  for (const x of /** @type {any[]} */ (v.docs || [])) {
    const lu = L.lecture((await faits.faitsDuDoc(L.type, x.doc)).filter((/** @type {any} */ [, y]) => y.texte_sha === x.texte_sha));
    if (!lu.modele || !lu.fournisseurTva) { if (!x.copie) sans++; continue; }
    factures.push({ cle: lu.cle, doc: x.doc, numero: lu.numero, date: lu.date, fournisseurTva: lu.fournisseurTva, clientTva: lu.clientTva, ht: lu.ht, tva: lu.tva, ttc: lu.ttc, etiquette: lu.etiquette, mention: lu.mention,
      raisons: x.a_prouver || [], copie: !!x.copie, autreExercice: (x.signaux || []).some((/** @type {any} */ s) => s.signal === SIGNAUX_RECUES.exercice) });
  }
  compter(sans, 'papier(s) sans modèle ou sans fournisseur lu : copie ou avoir possible');
  return { familles: e.familles, lu: true, complet: !manque.length, raison: manque.join(' ; ') || null, factures, nomsAVoir };
}

/**
 * Lot FCI-32-5 : étape C du lien encaissement-facture (compta/faits/ventes-entite.js) : TOUTES les factures émises du jeu actif de chaque
 * entrée « facture-emise » (sans n°, bloquées comprises ; copies écartées), lues dans les faits, et ce qui manque au jeu (non envoyés,
 * non lus, hors motif, n° manquants, jeu absent ou d'une autre version) : un manque empêche toute étape C. Aucun fichier relu.
 * @param {number} an @param {string} entite @param {any} faits
 * @returns {Promise<{ manque: string[], factures: { cle: string, numero: string | null, date: string | null, client: string | null, ttc: number | null, raisons: string[] }[] }>}
 */
export async function ventesEtapeC(an, entite, faits) {
  /** @type {any[]} */ const factures = []; /** @type {string[]} */ const manque = []; /** @type {Set<string>} */ const sansDate = new Set();
  const es = entreesDe(entite).filter((x) => x.lecteur === 'facture-emise');
  if (!es.length) return { manque: ['aucune entrée de factures émises'], factures };
  for (const e of es) {
    const L = LECTEURS[e.lecteur], actif = await faits.jeuActif(nomJeuDocuments(entite, e.id), an);
    if (!actif || !actif.valeur || actif.valeur.version_code !== L.version) { manque.push('jeu des factures émises absent ou d\'une autre version'); continue; }
    const v = actif.valeur;
    if ((v.manquants || []).length) manque.push(`${v.manquants.length} fichier(s) du dossier non envoyé(s)`);
    if ((v.non_lus || []).length) manque.push(`${v.non_lus.length} fichier(s) du dossier non lu(s)`);
    if ((v.hors_motif || []).length) manque.push(`${v.hors_motif.length} fichier(s) du dossier hors motif de nom`);
    if ((v.numeros_manquants || []).length) manque.push(`${v.numeros_manquants.length} n° manquant(s) dans la séquence`);
    for (const x of /** @type {any[]} */ (v.docs || [])) {
      if (x.copie) continue;
      const lu = L.lecture((await faits.faitsDuDoc(L.type, x.doc)).filter((/** @type {any} */ [, y]) => y.texte_sha === x.texte_sha));
      noterSansDate(lu, sansDate);
      factures.push({ cle: x.doc, numero: lu.numero || null, date: lu.date || null, client: lu.client || null, ttc: Number.isInteger(lu.ttc) ? lu.ttc : null, aProuver: null, raisons: raisonsLien(x) });
    }
  }
  // relecture du 28/12/2026 (GRAVE 2, MOYEN 4) : même règle « sans date » (lot FCI-72b) et mêmes raisons que ventesControlees
  marquerSansDate(factures.filter((f) => f.numero), sansDate);
  return { manque, factures: factures.map(({ aProuver, ...f }) => f) };
}

/** Lot FCI-32-5 (relecture du 28/12/2026, MOYEN 4) : règle unique des raisons d'une facture émise pour le lien (ventesControlees,
 * ventesEtapeC) : raisons du lecteur sans « ordre » (séquence non chronologique, non bloquante) ; « sans date » posée ensuite par marquerSansDate.
 * @param {any} x document du jeu @returns {string[]} */
const raisonsLien = (x) => /** @type {string[]} */ (x.a_prouver || []).filter((r) => r !== RAISONS_FACTURES.ordre);
/** n° lu sans date lue : ses autres versions datées reçoivent la raison « sans date » (lot FCI-72b) @param {any} lu @param {Set<string>} sansDate */
const noterSansDate = (lu, sansDate) => { if (lu.numero && !lu.date) sansDate.add(String(lu.numero)); };

/**
 * Lot FCI-31d-2 : factures émises du jeu actif de chaque entrée « facture-emise » de l'entité (même version de lecteur), lues dans
 * les faits : { cle, numero, date, client, ttc, aProuver = 1re raison bloquante ou null, raisons = toutes les raisons bloquantes (lot FCI-72a) } ; copie identique comptée une fois ;
 * « ordre » (séquence non chronologique) reste au jeu sans bloquer le lien (plan 31d v2, raisons de séquence non bloquantes).
 * @param {number} an @param {string} entite @param {any} faits
 */
export async function ventesControlees(an, entite, faits) {
  /** @type {any[]} */ const out = []; /** @type {Set<string>} */ const sansDate = new Set(); // lot FCI-72b
  for (const e of entreesDe(entite).filter((x) => x.lecteur === 'facture-emise')) {
    const L = LECTEURS[e.lecteur], actif = await faits.jeuActif(nomJeuDocuments(entite, e.id), an);
    if (!actif || actif.valeur.version_code !== L.version) continue;
    for (const x of /** @type {any[]} */ (actif.valeur.docs)) {
      if (x.copie) continue;
      const lu = L.lecture((await faits.faitsDuDoc(L.type, x.doc)).filter(([, y]) => y.texte_sha === x.texte_sha));
      if (!lu.numero) continue; // n° non lu : aucune ligne ne peut le citer (le document reste à prouver dans son jeu)
      noterSansDate(lu, sansDate); // lot FCI-72b
      const bloquantes = raisonsLien(x);
      out.push({ cle: x.doc, numero: lu.numero, date: lu.date, client: lu.client, ttc: lu.ttc, ht: lu.ht, tva: lu.tva, aProuver: bloquantes[0] || null, raisons: bloquantes }); // lot FCI-72a
    }
  }
  return marquerSansDate(out, sansDate); // lot FCI-72b : même règle que ventesDuJeu
}
