// Outil LMNP — écran « Ce qui manque » (09/11, décision de Franck : interface séparée de Mon QG, même moteur).
// Principe : une liste fixe des documents attendus par bien (le « catalogue »), puis on regarde dans OneDrive
// (lecture seule) si chaque document est là. Aucun calcul par l'IA : uniquement des règles écrites ici.
// Un document compte pour un mois si son nom commence par AAAA-MM (règle de nommage de Franck) et contient les bons mots.

import { notion, config, toItem, withRetry, DEFAULT_JOURNAL } from './_lib.js';
import { openRelances } from './_relances.js';
import { lireCommun, controleCommun } from './_commun.js';
import { g, cheminApi, lireJsonStrict } from './_jsonsur.js';
import { autocontroleEtat, autocontroleChiffres } from './_autocontrole.js';
import { filtrerConstats, peutPoserQuestion, entreesDepuisFiches, REGLES_INITIALES } from './_reglees.js';
import { deuxiemeMoteur, doublonsCharges, recetteDeuxBiens, doubleAmortissement, provisionsRededuites } from './_controles.js';
import { fecAnnee } from './_compta.js';
import { provisionsDepuisFEC, fusionProvisions, comparerFEC } from './_fec.js';

const G = 'https://graph.microsoft.com/v1.0';
const LMNP = '01 - Immobilier/11.LMNP';
const COMPTA = (an) => `${LMNP}/116-Comptabilité & Fiscalité LMNP/LMNP${String(an).slice(2)}`;
const BANQUES = '03 - Finances personnelles/Banques';
const MARGE_JOURS = 7; // un document est « en retard » 7 jours après sa date habituelle

// Mots communs
const ELEC = /\b(edf|ohm)\b|[ée]lectricit/i;
const TF = /taxe fonci|\bTF\b|avis.*fonci/i;
const ASSU = /assurance|\baxa\b|\bpno\b|multirisque/i;
const COPRO = /syndic|appel de fonds|appels? (de )?provisions?|\bAF T\d|copro|charges de copro/i;
const PRET = /int[ée]r[êe]ts|tableau d.amortissement|attestation.*pr[êe]t/i;
const BOOKING = /booking.*commission|commission.*booking/i;
// Fichiers à ne jamais compter comme justificatif
// 26/11 : un avis de passage (entretien, intervention) n'est qu'une information, jamais un justificatif à classer
export const EXCLU = /pas une facture|doublon|\bbon de livraison\b|avis de passage/i;

// freq : 'mois' (mois = liste des mois attendus, jour = jour habituel d'arrivée), 'trimestre', 'an' (limite = mois),
//        'an+1' (document de l'année reçu l'année suivante, avant le mois « limite »).
// source : 'mail' (arrive dans Outlook), 'site' (à télécharger sur le site « ou »), 'toi' (fourni par Franck).
// activite : true = n'existe que s'il y a eu des réservations ce mois-là (absence = « à vérifier », pas « manquant »).
const TOUS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
// collecte : comment le document arrive dans OneDrive
//   'mail' = rangé seul à l'arrivée du mail (robot du tri) ; 'robot:<site>' = robot du site (accès dans l'onglet « Accès des robots ») ;
//   'api:bunq' = accès officiel bunq (à brancher) ; 'toi' = à télécharger par Franck (code SMS à chaque connexion), « ou » dit où
const ACTE = /\bacte\b|notari|attestation de (vente|propri)/i;
const TABLEAU = /tableau.{0,6}amortissement|[ée]ch[ée]ancier.{0,10}pr[êe]t|offre de pr[êe]t/i;
const DECOMPTE = /d[ée]compte|r[ée]gularisation|r[ée]partition des charges|comptes? de copro/i;
// Documents « à vie » (à garder tant qu'on a le bien, puis 6 ans après la vente) : base des amortissements, du prix de revient et de la plus-value
const UNIQUES = (banque, { copro = true, gestion = null, tourisme = false } = {}) => [
  { id: 'acte', nom: "Acte d'achat (notaire)", freq: 'unique', mots: ACTE, collecte: 'toi', ou: 'notaire (une seule fois)' },
  { id: 'offre', nom: 'Offre de prêt (contrat signé)', freq: 'unique', mots: /offre.{0,15}pr[êe]t|avis de r[ée]alisation|contrat de pr[êe]t/i, collecte: 'toi', ou: banque },
  { id: 'tableau', nom: "Tableau d'amortissement du prêt", freq: 'unique', mots: TABLEAU, collecte: 'toi', ou: banque },
  { id: 'origine', nom: "Factures ou devis des meubles et travaux d'origine", freq: 'unique', mots: /devis.{0,20}(travaux|mobilier|meubl)|factures?.{0,20}(mobilier|meubles|ameublement)|cr[ée]acitiz|inventaire/i, collecte: 'toi', ou: 'vendeur ou entreprises (base des amortissements)' },
  { id: 'diag', nom: 'Diagnostics (DPE…)', freq: 'unique', mots: /\bdpe\b|diagnostic|\berp\b|\bddt\b|(^|[^a-z])DDT[^a-z]/i, collecte: 'toi', ou: 'notaire (annexe de l’acte) ou diagnostiqueur' },
  ...(copro ? [{ id: 'reglement', nom: 'Règlement de copropriété', freq: 'unique', mots: /r[èe]glement.{0,8}copro|\bEDD\b|[ée]tat descriptif/i, collecte: 'toi', ou: 'syndic ou notaire' }] : []),
  ...(gestion ? [{ id: 'mandat', nom: gestion.nom, freq: 'unique', mots: gestion.mots || /mandat|contrat de (gestion|conciergerie)/i, collecte: 'toi', ou: gestion.ou }] : []),
  ...(tourisme ? [{ id: 'tourisme', nom: 'Déclaration en mairie du meublé de tourisme (n° d’enregistrement)', freq: 'unique', mots: /meubl[ée] de tourisme|num[ée]ro d.enregistrement|cerfa.?14004|d[ée]claration.{0,20}mairie|changement d.usage/i, collecte: 'toi', ou: 'mairie (téléservice)' }] : [])
];
// Copropriété : PV de l'assemblée générale de l'année (décide les travaux, approuve les comptes)
const PV_AG = (ou) => ({ id: 'pvag', nom: "PV d'assemblée générale de copropriété", freq: 'an', limite: 12, mots: /\bpv\b.{0,10}\bag\b|proc[èe]s.verbal|assembl[ée]e g[ée]n[ée]rale/i, collecte: 'mail', ou });
export const BIENS = [
  {
    id: 'lehavre', nom: 'Le Havre', gestion: 'Agence Poulet (longue durée)',
    dossiers: [`${LMNP}/111-Le Havre - Raspail`, (an) => `${COMPTA(an)}/Le Havre`],
    docs: [
      { id: 'crg', nom: 'Relevé de gérance Poulet', freq: 'mois', mois: TOUS, jour: 10, moisSuivant: true, mots: /poulet|g[ée]rance/i, collecte: 'mail', ou: 'Cabinet Poulet' },
      { id: 'copro', nom: 'Appel de fonds copropriété (YS)', freq: 'trimestre', mots: COPRO, collecte: 'mail', ou: 'YS Immobilier' },
      { id: 'decompte', nom: 'Décompte annuel de copropriété', freq: 'an', limite: 12, mots: DECOMPTE, collecte: 'mail', ou: 'YS Immobilier' },
      { id: 'eau', nom: "Facture d'eau", freq: 'an', limite: 6, mots: /\beau\b/i, collecte: 'mail', ou: 'Le Havre Métropole' },
      { id: 'tf', nom: 'Taxe foncière', freq: 'an', limite: 10, mots: TF, collecte: 'toi', ou: 'impots.gouv' },
      { id: 'assu', nom: 'Assurance propriétaire (PNO)', freq: 'an', limite: 6, mots: ASSU, collecte: 'toi', ou: 'LCL (Pacifica)' },
      { id: 'pret', nom: 'Attestation intérêts et assurance du prêt LCL', freq: 'an+1', limite: 2, mots: PRET, collecte: 'toi', ou: 'LCL' },
      { id: 'bail', nom: 'Bail en cours', freq: 'unique', mots: /\bbail\b/i, collecte: 'mail', ou: 'Cabinet Poulet' },
      PV_AG('YS Immobilier'),
      ...UNIQUES('LCL', { gestion: { nom: 'Mandat de gestion Poulet', ou: 'Cabinet Poulet' } })
    ]
  },
  {
    id: 'montevrain', nom: 'Montévrain (studio)', gestion: 'Immo Baltard (longue durée)',
    dossiers: [`${LMNP}/114-Montévrain - Studio FM`, (an) => `${COMPTA(an)}/Montévrain`],
    docs: [
      { id: 'crg', nom: 'Compte rendu de gérance Baltard', freq: 'mois', mois: TOUS, jour: 20, mots: /baltard|\bcrg\b/i, collecte: 'mail', ou: 'Immo Baltard' },
      { id: 'copro', nom: 'Appel de fonds copropriété', freq: 'trimestre', mots: /matera|citya|syndic|appel de fonds|appels? (de )?provisions?|copro/i, collecte: 'mail', ou: 'Citya' },
      { id: 'decompte', nom: 'Décompte annuel de copropriété', freq: 'an', limite: 12, mots: DECOMPTE, collecte: 'mail', ou: 'Citya' },
      { id: 'tf', nom: 'Taxe foncière', freq: 'an', limite: 10, mots: TF, collecte: 'toi', ou: 'impots.gouv' },
      { id: 'assu', nom: 'Assurance', freq: 'an', limite: 10, mots: ASSU, collecte: 'robot:axa', ou: 'AXA (échéance 1er octobre)' },
      { id: 'pret', nom: 'Attestation intérêts et assurance du prêt LCL', freq: 'an+1', limite: 2, mots: PRET, collecte: 'toi', ou: 'LCL' },
      { id: 'bail', nom: 'Bail en cours', freq: 'unique', mots: /\bbail\b/i, collecte: 'mail', ou: 'Immo Baltard' },
      PV_AG('Citya'),
      { id: 'programme', nom: 'Clé de répartition studio / F2 (document du programme)', freq: 'unique', mots: /programme|cl[ée] de r[ée]partition|modulable/i, collecte: 'toi', ou: 'promoteur ou notaire' },
      ...UNIQUES('LCL', { gestion: { nom: 'Mandat de gestion Baltard', ou: 'Immo Baltard' } })
    ]
  },
  {
    id: 'saintmaurice', nom: 'Saint-Maurice', gestion: 'Toi (courte durée)',
    dossiers: [`${LMNP}/113-Saint-Maurice - Résidence principale`, (an) => `${COMPTA(an)}/Saint-Maurice`, (an) => `${COMPTA(an)}/Recettes`],
    docs: [
      { id: 'booking', nom: 'Facture commission Booking', freq: 'mois', mois: TOUS, jour: 5, mots: BOOKING, collecte: 'toi', ou: 'Booking (extranet, code SMS)', activite: true, parAn: { 2025: { mois: [7, 8, 9, 10, 11, 12] } } }, // 26/11 : Booking Saint-Maurice ouvert en juillet 2025
      { id: 'airbnb', nom: 'Export annuel Airbnb (revenus et frais)', freq: 'an', limite: 12, mots: /airbnb/i, collecte: 'robot:airbnb', ou: 'Airbnb (historique des transactions)', activite: true },
      { id: 'abritel', nom: 'Export annuel Abritel (paiements)', freq: 'an', limite: 12, mots: /abritel/i, collecte: 'robot:abritel', ou: 'Abritel (paiements)', activite: true },
      { id: 'elec', nom: 'Électricité (échéancier OHM + régularisation annuelle)', freq: 'an', limite: 12, mots: /ohm|edf|[ée]lectricit[ée]|[ée]ch[ée]ancier/i, collecte: 'robot:ohm', ou: 'OHM Énergie (mensualisé : pas de facture mensuelle)' },
      // 26/11 (Franck) : la box Free est payée par FCI depuis août 2025 → plus attendue côté LMNP après 2025
      { id: 'box', nom: 'Box internet Free (part perso)', freq: 'mois', mois: [1, 2, 3, 4, 5, 6, 7], jour: 2, mots: /\bfree\b/i, collecte: 'toi', ou: 'Free (payée par FCI depuis août 2025)', absent: true, parAn: { 2025: { absent: false } } },
      { id: 'copro', nom: 'Appel de fonds copropriété (ETC Gestion)', freq: 'trimestre', mots: COPRO, collecte: 'robot:etcgestion', ou: 'ETC Gestion (Orchestra)' },
      { id: 'decompte', nom: 'Décompte annuel de copropriété', freq: 'an', limite: 12, mots: DECOMPTE, collecte: 'robot:etcgestion', ou: 'ETC Gestion (exercice au 30/09)' },
      { id: 'tf', nom: 'Taxe foncière', freq: 'an', limite: 10, mots: TF, collecte: 'toi', ou: 'impots.gouv' },
      { id: 'assu', nom: 'Assurance habitation', freq: 'an', limite: 3, mots: ASSU, collecte: 'robot:axa', ou: 'AXA (échéance 1er mars)' },
      { id: 'pret', nom: 'Attestation intérêts et assurance du prêt BRED', freq: 'an+1', limite: 2, mots: PRET, collecte: 'toi', ou: 'BRED' },
      PV_AG('ETC Gestion'),
      { id: 'conventions', nom: 'Conventions de location FCI et Chelsy Invest', freq: 'unique', mots: /convention|pr[êe]t [àa] usage/i, collecte: 'toi', ou: 'toi (2013 + avenants)' },
      ...UNIQUES('BRED', { tourisme: true })
    ]
  },
  {
    // Pas de copropriété à Arles (ni syndic, ni bénévole) : décidé par Franck le 16/11/2026
    id: 'arles', nom: 'Arles', gestion: 'Conciergerie arlésienne (courte durée)',
    dossiers: [`${LMNP}/115-Arles - André Benoît`, (an) => `${COMPTA(an)}/Arles`, (an) => `${COMPTA(an)}/Recettes`],
    docs: [
      { id: 'booking', nom: 'Facture commission Booking', freq: 'mois', mois: TOUS, jour: 5, mots: BOOKING, collecte: 'toi', ou: 'Booking (extranet, code SMS)', activite: true, parAn: { 2025: { absent: true } } }, // 26/11 : en 2025 la conciergerie gérait les plateformes (facture annuelle)
      { id: 'airbnb', nom: 'Export annuel Airbnb (revenus et frais)', freq: 'an', limite: 12, mots: /airbnb/i, collecte: 'robot:airbnb', ou: 'Airbnb (historique des transactions)', activite: true, parAn: { 2025: { absent: true } } }, // 26/11 : en 2025 la conciergerie gérait les plateformes (facture annuelle)
      { id: 'abritel', nom: 'Export annuel Abritel (paiements)', freq: 'an', limite: 12, mots: /abritel/i, collecte: 'robot:abritel', ou: 'Abritel (paiements)', activite: true, parAn: { 2025: { absent: true } } }, // 26/11 : en 2025 la conciergerie gérait les plateformes (facture annuelle)
      // EDF facturait tous les 2 mois jusqu'en juillet, puis OHM chaque mois
      { id: 'elec', nom: 'Facture électricité', freq: 'mois', mois: [1, 3, 5, 7, 8, 9, 10, 11, 12], jour: 20, mots: ELEC, collecte: 'robot:ohm', ou: 'EDF puis OHM Énergie', parAn: { 2025: { mois: [1, 3, 5, 7, 9, 11], ou: 'EDF (tous les 2 mois)' } } },
      { id: 'box', nom: 'Box internet RED by SFR', freq: 'mois', mois: TOUS, jour: 20, mots: /red by sfr|\bsfr\b/i, collecte: 'robot:redsfr', ou: 'RED by SFR' },
      { id: 'eau', nom: "Facture d'eau (ACCM)", freq: 'an', limite: 6, mots: /\baccm\b|\beau\b/i, collecte: 'mail', ou: 'ACCM' },
      { id: 'tf', nom: 'Taxe foncière', freq: 'an', limite: 10, mots: TF, collecte: 'toi', ou: 'impots.gouv' },
      { id: 'assu', nom: 'Assurance', freq: 'an', limite: 5, mots: ASSU, collecte: 'robot:axa', ou: 'AXA (échéance 1er mai)' },
      { id: 'concierge', nom: 'Relevé annuel conciergerie', freq: 'an+1', limite: 1, mots: /conciergerie/i, collecte: 'mail', ou: 'Conciergerie arlésienne' },
      { id: 'pret', nom: 'Attestation intérêts et assurance du prêt Crédit Agricole', freq: 'an+1', limite: 2, mots: PRET, collecte: 'toi', ou: 'Crédit Agricole' },
      ...UNIQUES('Crédit Agricole', { gestion: { nom: 'Contrat de la Conciergerie arlésienne', ou: 'Céline' }, tourisme: true, copro: false })
    ]
  },
  {
    id: 'courbevoie', nom: 'Courbevoie', gestion: 'Cleerz (courte durée)',
    dossiers: [`${LMNP}/112-Courbevoie`, (an) => `${COMPTA(an)}/Courbevoie`],
    docs: [
      { id: 'rapport', nom: 'Rapport de gestion Cleerz', freq: 'mois', mois: TOUS, jour: 10, moisSuivant: true, mots: /rapport.*cleerz|cleerz.*rapport/i, collecte: 'robot:cleerz', ou: 'Cleerz', parAn: { 2025: { freq: 'an', limite: 12, nom: 'Rapport annuel Cleerz' } } },
      { id: 'facture', nom: 'Facture Cleerz', freq: 'mois', mois: TOUS, jour: 10, moisSuivant: true, mots: /cleerz.*(facture|FAC-)|facture.*cleerz/i, collecte: 'robot:cleerz', ou: 'Cleerz' },
      { id: 'elec', nom: 'Facture électricité OHM', freq: 'mois', mois: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12], jour: 28, mots: ELEC, collecte: 'robot:ohm', ou: 'OHM Énergie', parAn: { 2025: { mois: [1, 2, 5, 7, 9, 11], nom: 'Facture électricité EDF', ou: 'EDF (tous les 2 mois environ)' } } },
      // 26/11 (Franck) : la box de Courbevoie est passée chez Sosh (marque d'Orange, même compte) depuis un peu moins d'un an
      { id: 'box', nom: 'Box internet Orange, puis Sosh', freq: 'mois', mois: TOUS, jour: 19, mots: /\borange\b|\bsosh\b/i, collecte: 'robot:orange', ou: 'Orange, puis Sosh (même compte Orange)' },
      { id: 'copro', nom: 'Appel de fonds copropriété', freq: 'trimestre', mots: /estale|syndic|appel de fonds|appels? (de )?provisions?|copro|\bAF T\d/i, collecte: 'mail', ou: "L'ADB (et espace Estale)" },
      { id: 'decompte', nom: 'Décompte annuel de copropriété', freq: 'an', limite: 12, mots: DECOMPTE, collecte: 'mail', ou: "L'ADB" },
      { id: 'tf', nom: 'Taxe foncière', freq: 'an', limite: 10, mots: TF, collecte: 'toi', ou: 'impots.gouv' },
      { id: 'assu', nom: 'Assurance', freq: 'an', limite: 4, mots: ASSU, collecte: 'robot:axa', ou: 'AXA (échéance 1er avril)' },
      { id: 'pret', nom: 'Attestation intérêts et assurance des prêts Crédit Agricole', freq: 'an+1', limite: 2, mots: PRET, collecte: 'toi', ou: 'Crédit Agricole' },
      PV_AG("L'ADB"),
      ...UNIQUES('Crédit Agricole', { gestion: { nom: 'Contrat de gestion Cleerz', mots: /mandat|contrat.{0,20}(gestion|conciergerie|cleerz)|cleerz.{0,20}contrat/i, ou: 'Cleerz' }, tourisme: true })
    ]
  },
  {
    id: 'fiscal', nom: 'Impôts et comptable (tous les biens)', gestion: 'Déclarations de l\'activité LMNP',
    dossiers: [`${LMNP}/116-Comptabilité & Fiscalité LMNP`],
    docs: [
      { id: 'cfe', nom: 'Avis de CFE', freq: 'an', limite: 12, mots: /\bcfe\b|cotisation fonci[èe]re des entreprises/i, collecte: 'toi', ou: 'impots.gouv (espace professionnel)' },
      { id: 'liasse', nom: 'Liasse et bilan', freq: 'an-1', limite: 6, mots: /liasse|plaquette|\b203[13]\b|bilan/i, collecte: 'mail', ou: 'Fideliance (dernière fois en 2026)' },
      { id: 'amort', nom: 'Tableau des amortissements et des déficits reportés', freq: 'an-1', limite: 6, mots: /amortissements?|d[ée]ficits?|plaquette|liasse/i, collecte: 'mail', ou: 'Fideliance, puis calculé par l’outil' },
      { id: 'siret', nom: 'Avis de situation SIRENE (n° SIRET de l’activité)', freq: 'unique', mots: /siret|siren|sirene|avis de situation|\bp0i\b|insee/i, collecte: 'toi', ou: 'avis-situation-sirene.insee.fr (gratuit)' }
    ]
  },
  {
    id: 'banques', nom: 'Relevés bancaires', gestion: 'Un relevé par mois et par banque',
    dossiers: [],
    docs: [
      { id: 'bred', nom: 'BRED (Saint-Maurice)', freq: 'mois', mois: TOUS, jour: 5, mots: /./, dossier: `${BANQUES}/BRED`, collecte: 'toi', ou: 'BRED (code SMS)' },
      { id: 'lcl', nom: 'LCL (Le Havre, Montévrain)', freq: 'mois', mois: TOUS, jour: 5, moisSuivant: true, couvrePrecedent: true /* 26/11 : relevé daté du 5 du mois suivant (5 février = janvier) */, mots: /./, dossier: `${BANQUES}/LCL`, collecte: 'toi', ou: 'LCL (code SMS)' },
      { id: 'ca', nom: 'Crédit Agricole (Arles, Courbevoie)', freq: 'mois', mois: TOUS, jour: 5, mots: /./, dossier: `${BANQUES}/Crédit Agricole`, collecte: 'toi', ou: 'Crédit Agricole (code SMS)' },
      { id: 'sg', nom: 'Société Générale (recettes)', freq: 'mois', mois: TOUS, jour: 22, mots: /./, dossier: `${BANQUES}/Société Générale`, collecte: 'toi', ou: 'Société Générale (code SMS)' },
      // 16/11 : toutes les banques et moyens de paiement servant aux biens, pas seulement 5 (oubli de N26, Trade Republic, PayPal)
      { id: 'n26', nom: 'N26 (achats pour les biens)', freq: 'mois', mois: TOUS, jour: 28, mots: /./, dossier: `${BANQUES}/N26`, collecte: 'toi', ou: 'N26 (appli > Relevés)' },
      // « cumul » : un export sur période, à jour à moins de 40 jours (bunq par sous-compte, Trade Republic, PayPal)
      { id: 'bunq', nom: 'bunq (export par sous-compte, à jour)', freq: 'cumul', mots: /bunq/i, dossier: `${BANQUES}/bunq`, collecte: 'toi', ou: 'bunq (appli > relevé sur période, un par sous-compte)' },
      { id: 'tr', nom: 'Trade Republic (export à jour)', freq: 'cumul', mots: /./, dossier: `${BANQUES}/Trade Republic`, collecte: 'toi', ou: 'Trade Republic (appli > Documents)' },
      { id: 'paypal', nom: 'PayPal (relevé d’activité à jour)', freq: 'cumul', mots: /paypal/i, dossier: `${BANQUES}/PayPal`, collecte: 'toi', ou: 'PayPal (Activité > Relevés > relevé d’activité)' }
    ]
  }
];

// ---------- Dates ----------
const MOIS_NOMS = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const aujourdhuiParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const ajoute = (iso, jours) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + jours); return d.toISOString().slice(0, 10); };
const p2 = (n) => String(n).padStart(2, '0');
const finMois = (an, m) => `${an}-${p2(m)}-${p2(new Date(Date.UTC(an, m, 0)).getUTCDate())}`;

// Date de dernière modification (fichier classé à la main dont le nom n'a pas de date)
const dateModif = (iso) => (/^20\d\d-\d\d-\d\d/.test(String(iso || '')) ? { an: +iso.slice(0, 4), mois: +iso.slice(5, 7), jour: +iso.slice(8, 10) } : null);
// Date lue au début du nom : « 2026-05-19 - … », « 2026-05 - … », « 2026 - … »
// 20/11 (audit) : nom avec l'année seule (« 2025 - Relevé n°12 du 31_12_2025 - … ») : le mois est lu dans
// « du JJ_MM_AAAA », « du JJ/MM/AAAA » ou « daté du JJ mois » (relevé du 31_12 = décembre).
const MOIS_LONGS = ['janvier', 'f[ée]vrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'ao[ûu]t', 'septembre', 'octobre', 'novembre', 'd[ée]cembre'];
const DU_DATE = /\bdu\s+(0?[1-9]|[12]\d|3[01])[_/.-](0?[1-9]|1[0-2])[_/.-](20\d\d)(?!\d)/i;
const DATE_DU_MOIS = new RegExp(`\\bdat[ée]e? du\\s+(0?[1-9]|[12]\\d|3[01])(?:er)?\\s+(${MOIS_LONGS.join('|')})(?:\\s+(20\\d\\d))?`, 'i');
export function dateDuNom(nom) {
  const s = String(nom || '');
  const m = /^\s*(20\d\d)(?:[-_. ](0[1-9]|1[0-2]))?(?:[-_. ](0[1-9]|[12]\d|3[01]))?(?!\d)/.exec(s);
  if (!m) return null;
  if (!m[2]) {
    const d = DU_DATE.exec(s);
    // 20/11 (contre-audit) : « 2025 - Relevé n°12 du 02_01_2026 » = relevé de décembre 2025 arrêté début janvier
    if (d && +d[3] === +m[1] + 1 && +d[2] === 1) return { an: +m[1], mois: 12, jour: null };
    if (d) return { an: +d[3], mois: +d[2], jour: +d[1] };
    const t = DATE_DU_MOIS.exec(s);
    if (t) return { an: t[3] ? +t[3] : +m[1], mois: MOIS_LONGS.findIndex((x) => new RegExp(`^${x}$`, 'i').test(t[2])) + 1, jour: +t[1] };
  }
  return { an: +m[1], mois: m[2] ? +m[2] : null, jour: m[3] ? +m[3] : null };
}
// Année passée par l'appli (route ou outil) : un entier de 2015 à 2100, sinon null
export function anValide(an) {
  const t = typeof an === 'number' ? String(an) : String(an == null ? '' : an).trim();
  return /^\d{4}$/.test(t) && +t >= 2015 && +t <= 2100 ? +t : null;
}

// ---------- OneDrive (lecture seule) ----------
// 20/11 (contre-audit) : g, cheminApi et lireJsonStrict vivent dans _jsonsur.js (sans dépendance), partagés avec _commun.js
export { g, cheminApi, lireJsonStrict };

// Liste tous les fichiers d'un dossier et de ses sous-dossiers (jusqu'à 5 niveaux), 6 dossiers lus à la fois.
export async function fichiersDe(at, dossier) {
  const racine = await g(at, cheminApi(dossier) + '?$select=id,name,folder');
  if (!racine || !racine.folder) return { fichiers: [], absent: true };
  const fichiers = [];
  let file = [{ id: racine.id, niveau: 0, chemin: dossier }];
  while (file.length) {
    const lot = file.splice(0, 6);
    const res = await Promise.all(lot.map(async (d) => {
      const out = [];
      let url = `/me/drive/items/${d.id}/children?$top=999&$select=id,name,folder,file,webUrl,lastModifiedDateTime`;
      while (url) { const r = await g(at, url); if (!r) break; out.push(...(r.value || [])); url = r['@odata.nextLink'] || null; }
      return { d, out };
    }));
    for (const { d, out } of res) {
      for (const it of out) {
        if (it.folder) { if (d.niveau < 5 && !/archive/i.test(it.name)) file.push({ id: it.id, niveau: d.niveau + 1, chemin: d.chemin + '/' + it.name }); }
        else if (it.file) fichiers.push({ id: it.id, nom: it.name, lien: it.webUrl, dossier: d.chemin, modifie: it.lastModifiedDateTime });
      }
    }
  }
  return { fichiers, absent: false };
}

// ---------- Règles ----------
// Pour un document du catalogue et une liste de fichiers, renvoie une case par période attendue.
export function cases(doc, fichiers, an, auj) {
  // parAn : le rythme d'un document peut changer d'une année à l'autre (ex. EDF tous les 2 mois en 2025, OHM chaque mois en 2026)
  if (doc.parAn && doc.parAn[an]) doc = { ...doc, ...doc.parAn[an] };
  if (doc.absent) return []; // document qui n'existait pas cette année-là (aucune case)
  // 26/11 (Franck) : une année = un EXERCICE. Les papiers de clôture (bilan, liasse, approbation, greffe, IS, honoraires du bilan)
  // arrivent l'année suivante mais sont rangés sous l'exercice qu'ils concernent ; pour l'année en cours ils sont « à venir ».
  if ((doc.freq === 'an-1' || doc.cloture) && !doc.exerciceVu) {
    const suivant = { ...doc, cloture: false, exerciceVu: true, parAn: undefined };
    return cases(suivant, fichiers, an + 1, auj).map((c) => ({ ...c, periode: String(an), libelle: `exercice ${an}` }));
  }
  // f.pour : fichier classé à la main par Franck (« À classer ») : il compte même si son nom n'a pas les bons mots
  const bons = fichiers.filter((f) => f.pour === doc.id || (doc.mots.test(f.nom) && !EXCLU.test(f.nom)))
    .map((f) => ({ ...f, d: dateDuNom(f.nom) || (f.pour === doc.id ? dateModif(f.modifie) : null) })).filter((f) => f.d);
  const etat = (trouves, limite) => {
    if (trouves.length) return { etat: 'ok', fichiers: trouves.map((f) => ({ nom: f.nom, lien: f.lien })) };
    if (auj <= limite) return { etat: 'a_venir', limite };
    return { etat: doc.activite ? 'a_verifier' : 'manque', limite };
  };
  if (doc.freq === 'mois') {
    return doc.mois.map((m) => {
      // couvrePrecedent (26/11, LCL) : relevé daté des premiers jours du mois (5 février) = relevé du mois précédent (janvier)
      const moisCouvert = (d) => (doc.couvrePrecedent && d.jour && d.jour <= 12 ? (d.mois === 1 ? { an: d.an - 1, mois: 12 } : { an: d.an, mois: d.mois - 1 }) : d);
      const t = bons.filter((f) => moisCouvert(f.d).an === an && moisCouvert(f.d).mois === m);
      // moisSuivant : document du mois m qui arrive le mois d'après (relevé de gérance de novembre reçu début décembre)
      const [ah, mh] = doc.moisSuivant ? (m === 12 ? [an + 1, 1] : [an, m + 1]) : [an, m];
      const habituel = `${ah}-${p2(mh)}-${p2(Math.min(doc.jour || 5, 28))}`;
      return { periode: `${an}-${p2(m)}`, libelle: MOIS_NOMS[m - 1], ...etat(t, ajoute(habituel, MARGE_JOURS)) };
    });
  }
  if (doc.freq === 'trimestre') {
    return [1, 2, 3, 4].map((q) => {
      const ms = [q * 3 - 2, q * 3 - 1, q * 3];
      const t = bons.filter((f) => f.d.an === an && ms.includes(f.d.mois));
      return { periode: `${an}-T${q}`, libelle: `T${q}`, mois: ms, ...etat(t, ajoute(finMois(an, q * 3 - 1), MARGE_JOURS)) };
    });
  }
  if (doc.freq === 'an') {
    const t = bons.filter((f) => f.d.an === an);
    return [{ periode: String(an), libelle: String(an), ...etat(t, finMois(an, doc.limite || 12)) }];
  }
  if (doc.freq === 'unique') { // document à avoir une fois (acte, bail, tableau du prêt) : peu importe sa date
    const t = fichiers.filter((f) => f.pour === doc.id || (doc.mots.test(`${f.dossier || ''}/${f.nom}`) && !EXCLU.test(f.nom)));
    return [{ periode: 'unique', libelle: 'une fois', ...(t.length ? { etat: 'ok', fichiers: t.slice(0, 5).map((f) => ({ nom: f.nom, lien: f.lien })) } : { etat: 'manque' }) }];
  }
  if (doc.freq === 'an-1') { // document de l'exercice précédent (liasse)
    // 20/11 (audit) : nom daté avec un mois (AAAA-MM…) = date de réception → compte pour l'exercice an-1 s'il est reçu dans l'année an ;
    // nom avec l'année seule (« 2025 - Bilan … ») = année de l'exercice
    // 20/11 (contre-audit) : reçu de janvier à juillet de l'année an (un tableau d'amortissement de prêt reçu en
    // septembre n'est pas la liasse), plus tard seulement si le nom cite l'exercice ; nom daté au 31/12 (« 2025-12-31 - Bilan FCI 2025 ») = date de clôture de l'exercice
    const date = (f) => /^\s*20\d\d[-_. ](0[1-9]|1[0-2])(?!\d)/.test(f.nom);
    const exercice = (f) => {
      if (!dateDuNom(f.nom)) return f.d.an - 1; // sans date dans le nom (classé par Franck) : date de modification
      if (!date(f)) return f.d.an; // année seule : année de l'exercice
      if (f.d.mois === 12 && f.d.jour === 31) return f.d.an;
      if (f.d.mois <= 7) return f.d.an - 1;
      // reçu après juillet : compte seulement si le nom cite l'exercice (« 2026-09-10 - Liasse … (liasse 2025) », liasse en retard)
      const reste = f.nom.replace(/^\s*20\d\d[-_. ]\d\d(?:[-_. ]\d\d)?/, '');
      return new RegExp(`(?<!\\d)${f.d.an - 1}(?!\\d)`).test(reste) ? f.d.an - 1 : null;
    };
    const t = bons.filter((f) => exercice(f) === an - 1);
    return [{ periode: String(an), libelle: `exercice ${an - 1}`, ...etat(t, finMois(an, doc.limite || 6)) }];
  }
  if (doc.freq === 'cumul') { // export sur période : à jour si le plus récent date de moins de 40 jours
    const iso = (d) => `${d.an}-${p2(d.mois || 1)}-${p2(d.jour || 1)}`;
    const t = bons.filter((f) => f.d.an >= an).sort((a, b) => iso(b.d).localeCompare(iso(a.d)));
    const recent = t.length && iso(t[0].d) >= ajoute(auj, -40);
    return [{ periode: String(an), libelle: t.length ? `à jour au ${iso(t[0].d).slice(8, 10)}/${iso(t[0].d).slice(5, 7)}` : 'à jour', ...(recent ? { etat: 'ok', fichiers: [{ nom: t[0].nom, lien: t[0].lien }] } : { etat: 'manque', limite: auj }) }];
  }
  if (doc.freq === 'an+1') {
    // reçu au 1er semestre de l'année suivante, ou plus tard si le nom cite l'année (« 2026-11 - BRED - Attestation intérêts prêt 2025 »)
    const citeAn = (f) => new RegExp(`(?<!\\d)${an}(?!\\d)`).test(f.nom.replace(/^\s*20\d\d[-_. ]\d\d(?:[-_. ]\d\d)?/, ''));
    const t = bons.filter((f) => f.d.an === an + 1 && ((f.d.mois || 1) <= 6 || citeAn(f)));
    return [{ periode: String(an), libelle: `reçu en ${an + 1}`, ...etat(t, finMois(an + 1, doc.limite || 3)) }];
  }
  return [];
}

// ---------- Vérifier partout avant de dire « manque » (26/11, demande de Franck) ----------
// Une case rouge n'est montrée que si le document est introuvable dans TOUT OneDrive (index de la mémoire Mon QG) :
// même mots que le document attendu, même période, et le nom ou le dossier cite le bien / la société.
const sansAccents = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function trouverAilleurs(doc, c, fichiers, entite) {
  if (!doc || !doc.mots || String(doc.mots) === '/./' || !(c.etat === 'manque' || c.etat === 'introuvable')) return null;
  const y = Number(String(c.periode || '').slice(0, 4));
  return fichiers.find((f) => {
    if (EXCLU.test(f.nom) || !doc.mots.test(f.nom)) return false;
    // le bien ou la société : celui du dossier ou de la fin du nom (« … - Arles.pdf »), pas un mot au milieu (« était dans Arles »)
    const fin = String(f.nom).replace(/\.[a-z0-9]+$/i, '').split(' - ').pop();
    if (entite && !entite.test(sansAccents(`${f.dossier}/${fin}`))) return false;
    if (c.periode === 'unique') return true;
    const d = dateDuNom(f.nom);
    if (!d) return false;
    if (/^exercice/.test(c.libelle || '')) return d.an === y || (d.an === y + 1 && new RegExp(`(?<!\\d)${y}(?!\\d)`).test(f.nom.slice(4)));
    if (/^reçu en/.test(c.libelle || '')) return d.an === y + 1;
    if (/^\d{4}-\d{2}$/.test(c.periode)) return d.an === y && d.mois === Number(c.periode.slice(5, 7));
    if (/^\d{4}-T\d$/.test(c.periode)) return d.an === y && (c.mois || []).includes(d.mois);
    return d.an === y;
  }) || null;
}
export const marquerAilleurs = (c, f) => ({ ...c, etat: 'ok', fichiers: [{ nom: f.nom, lien: f.lien }], ailleurs: f.dossier });

// ---------- Documents attendus (09/11, décision de Franck) ----------
// Tout document qu'on attend (tâche ou relance Mon QG ouverte qui parle d'un document) apparaît dans « Ce qui manque »
// tant que la tâche n'est pas faite : l'outil ne dépend plus de la mémoire de Claude.
const DOC_ATTENDU = /attestation|facture|relev[ée]|\bavis\b|appels? de (fonds|provisions)|contrat|justificatif|[ée]ch[ée]ancier|tableau d.amortissement|certificat|quittance|\bbail\b|documents?/i;
const BIEN_DE = [['Le Havre', /havre|poulet/i], ['Montévrain', /mont[ée]vrain|baltard|citya|matera/i], ['Saint-Maurice', /saint[- ]?maurice|st[- ]maurice|leclerc/i],
  ['Arles', /arles|allovoisins|conciergerie|ana[iï]s/i], ['Courbevoie', /courbevoie|cleerz|l.?adb|estale|\bpaix\b/i]];
export function bienDe(texte) { for (const [b, re] of BIEN_DE) if (re.test(texte)) return b; return 'Tous les biens'; }
export async function attendusMonQG() {
  const sortie = [];
  try {
    const d = await withRetry(() => notion(`data_sources/${config().dataSource}/query`, 'POST', {
      page_size: 100, filter: { and: [{ property: 'Domaine', select: { equals: 'Immobilier' } }, { property: 'Archivé', checkbox: { equals: false } }, { property: 'Type', select: { equals: 'Tâche' } }] }
    }));
    for (const t of (d.results || []).map(toItem)) {
      const texte = `${t.title} ${t.detail || ''}`;
      if (DOC_ATTENDU.test(texte) && !/suffren|othenys|nogent/i.test(texte)) sortie.push({ bien: bienDe(texte), titre: t.title, source: 'Tâche Mon QG', date: t.date ? String(t.date.start).slice(0, 10) : null, lien: t.url });
    }
  } catch (e) { sortie.push({ bien: 'Tous les biens', titre: 'Tâches Mon QG illisibles : ' + e.message, source: 'erreur' }); }
  try {
    for (const r of await openRelances()) {
      const texte = `${r.dossier} ${r.contact || ''} ${r.projet || ''}`;
      if ((r.projet === 'LMNP' || /lmnp|copro|syndic|loyer|appel de|fideliance/i.test(texte)) && DOC_ATTENDU.test(texte + ' ' + (r.notes || '')))
        sortie.push({ bien: bienDe(texte), titre: r.dossier, source: `Relance (${r.contact || '?'})`, date: r.prochaine_relance, lien: r.lien });
    }
  } catch (e) { sortie.push({ bien: 'Tous les biens', titre: 'Relances Mon QG illisibles : ' + e.message, source: 'erreur' }); }
  return sortie;
}

// ---------- Point complet ----------
let cache = null; // { cle, t, data }
// ---------- Pointage bancaire (robot GitHub lmnp-pointage, chaque mois) ----------
// Relevés des comptes des biens + noms de tous les justificatifs LMNP + décisions de Franck → le robot pointe, puis dépose le résultat.
const COMPTES_POINTES = [['BRED', 'BRED'], ['LCL', 'LCL'], ['Crédit Agricole', 'Crédit Agricole'], ['bunq', 'bunq'], ['N26', 'N26'], ['Société Générale', 'Société Générale'], ['Trade Republic', 'Trade Republic']];
export const pointageChemin = (an) => `${COMPTA(an)}/Pointage bancaire.json`;
export const decisionsChemin = (an) => `${COMPTA(an)}/Pointage décisions.json`;
export const reglesChemin = (an) => `${COMPTA(an)}/Points réglés.json`; // 03/12 : registre des points réglés (s'ajoute à REGLES_INITIALES)
// Provisions (comptes 408 : factures non parvenues) au 31/12 de l'année N-1, lues dans le grand livre : [{ fournisseur, montant, compte }]
export const provisionsChemin = (an) => `${COMPTA(an)}/Provisions N-1.json`;
// Provisions connues au 31/12 de N-1 (compte 408100 du grand livre Fideliance). Le fichier « Provisions N-1.json » s'y ajoute.
export const PROVISIONS_INITIALES = {
  2026: [{ fournisseur: 'Fideliance', montant: 1032, compte: '408100', source: 'Grand livre 2025 du 25/11/2026 : FNP CAPEX BILAN 2025 au 31/12/2025' }]
};
async function contenuJson(at, chemin) { try { return await g(at, cheminApi(chemin) + ':/content'); } catch (e) { if (e.reconnect) throw e; return null; } }
export const PAS_COMPTE_DEPENSES = /\bPEA\b|titres|livret|\bLDDS\b|\bCEL\b|\bCSL\b|\bPEL\b|d[ée]p[oô]t (a|à) terme|\bDAT\b|bourse|couponnement|instruments financiers|facturation \d{4}|\bIFU\b|attestation/i;
export async function sourcesPointage(at, an) {
  an = Number(an);
  const releves = [];
  // 26/11 : aussi le compte de Chelsy Invest (dépenses des sociétés et note de frais, robots/depenses.mjs)
  const sources = [...COMPTES_POINTES.map(([d, c]) => [`${BANQUES}/${d}`, c, null]), ['02 - Activités Professionnelles/21.FCI/215 - Banque', 'FCI', /compte courant/i],
    ['02 - Activités Professionnelles/22.Chelsy Invest/222 - Banque', 'Chelsy', /compte courant|relev[ée] \d+ compte/i]];
  for (const [dossier, compte, filtre] of sources) {
    for (const a of [an, an + 1]) {
      // pas de sous-dossier par année (Chelsy) : les relevés de l'année sont à la racine, nommés « AAAA… »
      const r = (await g(at, cheminApi(`${dossier}/${a}`) + ':/children?$top=999')) || await g(at, cheminApi(dossier) + ':/children?$top=999').then((x) => x && { value: (x.value || []).filter((it) => it.name.startsWith(String(a))) });
      for (const it of (r && r.value) || []) {
        // 26/11 : relevés d'épargne et de bourse rangés dans les mêmes dossiers (PEA, livrets, CSL, dépôt à terme…) : pas des comptes de dépenses
        // (erreur du 26/11 : 195 achats d'actions du PEA affichés « justificatif manquant » dans le LMNP 2026)
        if (!it.file || !/\.pdf$/i.test(it.name) || (filtre && !filtre.test(it.name)) || PAS_COMPTE_DEPENSES.test(it.name)) continue;
        if (a > an && !it.name.startsWith(`${a}-01`)) continue; // relevé de janvier suivant : contient la fin décembre
        const sous = compte === 'bunq' ? (/bunq (\w+)/i.exec(it.name) || [])[1] : null;
        releves.push({ nom: it.name, compte: sous ? `bunq ${sous}` : compte, bunq: compte === 'bunq', url: it['@microsoft.graph.downloadUrl'] });
      }
    }
  }
  const { fichiers } = await fichiersDe(at, LMNP);
  const justifs = fichiers.map((f) => `${f.dossier.slice(LMNP.length + 1)}/${f.nom}`.replace(/^\//, ''));
  const decisions = (await contenuJson(at, decisionsChemin(an))) || {};
  // justificatifs des sociétés (factures et notes de frais), chemin « FCI/… » ou « Chelsy/… »
  const justifsSocietes = {};
  for (const [nom, dossiers] of [['FCI', [`02 - Activités Professionnelles/21.FCI/214 - Factures fournisseurs et frais/FRAIS ${an}`, `02 - Activités Professionnelles/21.FCI/214 - Factures fournisseurs et frais/FRAIS ${an + 1}`]], ['Chelsy', ['02 - Activités Professionnelles/22.Chelsy Invest/224 - Factures et frais']]]) {
    justifsSocietes[nom] = [];
    for (const d of dossiers) { const { fichiers: fs } = await fichiersDe(at, d).catch(() => ({ fichiers: [] })); justifsSocietes[nom].push(...fs.map((f) => `${nom}/${f.dossier.split('/').slice(-2).join('/')}/${f.nom}`)); }
  }
  return { an, releves, justifs, decisions, justifsSocietes };
}
export async function deposerPointage(at, an, data) {
  an = Number(an);
  if (!data || !Array.isArray(data.lignes)) return { erreur: 'données illisibles' };
  const dep = data.depenses && typeof data.depenses === 'object' ? { lignes: (data.depenses.lignes || []).slice(0, 3000), ndf: (data.depenses.ndf || []).slice(0, 60), ecarts: (data.depenses.ecarts || []).slice(0, 500) } : undefined;
  const corps = JSON.stringify({ an, maj: new Date().toISOString(), compte: data.compte || {}, lignes: data.lignes.slice(0, 3000), depenses: dep });
  const r = await fetch(`${G}${cheminApi(pointageChemin(an))}:/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: corps });
  if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')');
  cache = null;
  return { ok: true };
}
// Arbitrage de Franck depuis l'outil (ex. « perso ») : gardé dans les décisions, appliqué tout de suite au dernier pointage
// 26/11 : dépenses d'une société (écran FCI ou Chelsy, onglet « Dépenses du mois ») : lignes, notes de frais, écarts
export async function lireDepenses(at, an, societe) {
  const p = await contenuJson(at, pointageChemin(Number(an)));
  if (!p) return { an: Number(an), societe, absent: true, lignes: [], ndf: [], ecarts: [] };
  const d = p.depenses || { lignes: [], ndf: [], ecarts: [] };
  const de = (l) => String(l.societe || '').startsWith(societe);
  return { an: Number(an), societe, maj: p.maj, robotAncien: !p.depenses, lignes: d.lignes.filter(de), ndf: d.ndf.filter((n) => n.societe === societe), ecarts: d.ecarts.filter(de) };
}
export async function deciderPointage(at, an, cle, decision) {
  an = anValide(an);
  if (!an) return { erreur: 'année illisible' };
  if (!/^[^|]+\|20\d\d-\d\d-\d\d\|\d+,\d\d$/.test(String(cle || '')) || !/^(perso|lmnp.{0,40}|(?:fci|chelsy)(?:: ?[^|]{1,80})?)$/i.test(String(decision || ''))) return { erreur: 'décision illisible' };
  const ecrire = (chemin, obj) => fetch(`${G}${cheminApi(chemin)}:/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify(obj) })
    .then((r) => { if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')'); });
  const decisions = await lireJsonStrict(at, decisionsChemin(an));
  decisions[cle] = decision;
  await ecrire(decisionsChemin(an), decisions);
  const p = await contenuJson(at, pointageChemin(an));
  if (p && Array.isArray(p.lignes)) {
    for (const l of p.lignes) if (l.cle === cle && l.statut === 'à justifier') { l.statut = 'décidé'; l.raison = decision; }
    // dépenses des sociétés : la question disparaît tout de suite ; la ligne est refaite au prochain passage du robot
    if (p.depenses) { p.depenses.ecarts = (p.depenses.ecarts || []).filter((x) => x.cle !== cle); for (const l of p.depenses.lignes || []) if (l.cle === cle) { l.statut = 'décidé'; l.raison = decision; l.societe = /^fci/i.test(decision) ? 'FCI' : /^chelsy/i.test(decision) ? 'Chelsy' : 'hors sociétés'; } }
    p.compte = {}; for (const l of p.lignes) p.compte[l.statut] = (p.compte[l.statut] || 0) + 1;
    await ecrire(pointageChemin(an), p);
  }
  cache = null;
  return { ok: true };
}
// Mode « On en est où ? » : réponse de Franck sur un document manquant.
// cle = doc|<bien>|<doc>|<période>  ;  decision = 'sansobjet' (n'existe pas cette fois), 'introuvable' (il existe mais Franck ne l'a pas)
//   ou 'depose' (mis dans A TRAITER, le rangement le classe)
// cle = fic|<id OneDrive>  ;  decision = '<bien>|<doc>' (ce fichier est ce document) ou 'ignore' (pas un document à suivre)
export function cleDoc(bien, doc, periode) { return `doc|${bien}|${doc}|${periode}`; }
export function decisionValide(cle, decision) {
  cle = String(cle || ''); decision = String(decision || '');
  if (/^doc\|[a-z]+\|[a-z0-9]+\|[\w-]+$/i.test(cle)) return /^(sansobjet|introuvable|depose)$/.test(decision);
  if (/^fic\|[\w!.-]{4,200}$/.test(cle)) return /^(ignore|[a-z]+\|[a-z0-9]+)$/i.test(decision);
  return false;
}
export async function deciderDoc(at, an, cle, decision) {
  an = anValide(an);
  if (!an) return { erreur: 'année illisible' };
  if (!decisionValide(cle, decision)) return { erreur: 'décision illisible' };
  const decisions = await lireJsonStrict(at, decisionsChemin(an));
  decisions[cle] = decision === 'depose' ? `depose|${aujourdhuiParis()}` : decision;
  const r = await fetch(`${G}${cheminApi(decisionsChemin(an))}:/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify(decisions) });
  if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')');
  cache = null;
  return { ok: true };
}
// Applique les réponses de Franck aux cases d'un document (pur, testable) :
// « sans objet » → la case compte comme réglée (le document n'existe pas) ;
// « introuvable » → il existe mais Franck ne l'a pas : case grise, ni comptée reçue ni redemandée (17/11, décision de Franck) ;
// « déposé » → reste manquante 3 jours au plus, marquée « déposé » (le rangement du soir la classe)
export function appliquerDecisions(bienId, doc, cs, decisions, auj) {
  return cs.map((c) => {
    const d = decisions[cleDoc(bienId, doc.id, c.periode)];
    if (!d || c.etat === 'ok' || c.etat === 'a_venir') return c;
    if (d === 'sansobjet') return { ...c, etat: 'ok', decision: 'sansobjet' };
    if (d === 'introuvable') return { ...c, etat: 'introuvable', decision: 'introuvable' };
    const m = /^depose\|(\d{4}-\d\d-\d\d)$/.exec(d);
    if (m && (Date.parse(auj) - Date.parse(m[1])) / 86400000 <= 3) return { ...c, depose: m[1] };
    return c;
  });
}
// 16/11 : ces 4 documents avaient été marqués « sans objet » alors qu'ils existent mais restent introuvables
// (contrat Cleerz, DPE d'Arles, factures des meubles d'Arles et de Saint-Maurice) : ils passent en « introuvable ».
export const INTROUVABLES = ['doc|courbevoie|mandat|unique', 'doc|arles|diag|unique', 'doc|arles|origine|unique', 'doc|saintmaurice|origine|unique'];
export function decisionsCorrigees(decisions) {
  const d = { ...(decisions || {}) };
  for (const k of INTROUVABLES) if (d[k] === 'sansobjet') d[k] = 'introuvable';
  return d;
}
// « À classer » : fichiers de l'année rangés dans les dossiers d'un bien qui ne correspondent à aucun document attendu
// (ni à une facture de dépense : nom avec un montant en €, contrôlée par le pointage). Franck dit ce que c'est. Pur, testable.
// 26/11 (Franck : « 117 cartes ») : seuls les PDF et photos peuvent être un justificatif à classer ;
// les documents de travail (guides, livrets, contrats de voyageurs, devis, notes, listes, captures) ne sont jamais demandés
const TYPE_DOC = /\.(pdf|jpe?g|png|heic)$/i;
const PAS_JUSTIFICATIF = /guide|livret|book(let)?|annonce|affiche|manuel|version|m[ée]nage|info|arriv[ée]e|\bcl[ée]\b|keybox|entry|suivi|capture|devis|contrat|\bbail\b|employeur|cerfa|notice|pouvoir|preuves|liste d[ée]penses|attestation (de )?paiement|attestation tva|taxe d.?habitation|rejet|destination|annonce|vitrine|\bjustif\b|preuve d.achat|lit\b|d[ée]pense|facturette|\bticket|\bachat\b|facture (?!.*(cleerz|poulet|baltard|edf|ohm|free|orange|sfr|eau|syndic))/i; // 26/11 : une dépense (facture d'achat, ticket) se suit par les dépenses, pas ici
const MONTANT = /\d[\d .]*[,.]\d\d\s*(€|eur)/i;
export function nonReconnus(docs, fichiers, an, decisions = {}) {
  const vus = new Set();
  return fichiers.filter((f) => {
    if (!f.id || vus.has(f.id)) return false;
    vus.add(f.id);
    if (f.pour || decisions[`fic|${f.id}`] || !TYPE_DOC.test(f.nom) || EXCLU.test(f.nom) || MONTANT.test(f.nom) || PAS_JUSTIFICATIF.test(f.nom)) return false;
    const d = dateDuNom(f.nom);
    if (!d || d.an !== an) return false;
    return !docs.some((doc) => doc.mots && (doc.mots.test(f.nom) || (doc.freq === 'unique' && doc.mots.test(`${f.dossier || ''}/${f.nom}`))));
  }).map((f) => ({ id: f.id, nom: f.nom, lien: f.lien, dossier: f.dossier }));
}
// Questions LMNP posées à Franck (Journal Mon QG, Type Coach, Titre « LMNP : … », pas encore répondues)
let reglesCache = null; // registre « Points réglés.json » du dernier état lu (alimenté par etatLMNP)
export async function questionsLMNP() {
  try {
    const d = await withRetry(() => notion(`data_sources/${(process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim()}/query`, 'POST', {
      page_size: 30, sorts: [{ property: 'Quand', direction: 'ascending' }],
      filter: { and: [{ property: 'Type', select: { equals: 'Coach' } }, { property: 'Statut', select: { equals: 'À valider' } }, { property: 'Titre', title: { starts_with: 'LMNP' } }] }
    }));
    const txt = (p) => ((p && (p.title || p.rich_text)) || []).map((x) => x.plain_text).join('');
    const toutes = (d.results || []).map((r) => ({ rowId: r.id, texte: txt(r.properties.Titre).replace(/^LMNP\s*:\s*/, ''), detail: txt(r.properties['Résumé']) }));
    // 03/12 (règle R4) : une question dont la réponse existe déjà dans le registre des points réglés n'est jamais posée
    // + lignes « RÉGLÉ » des fiches Notion (lecture seule ; si Notion ne répond pas, le registre fixe suffit)
    let deFiches = [];
    try { const { dossiersOuverts } = await import('./_dossiers.js'); deFiches = entreesDepuisFiches([...(await dossiersOuverts()), ...(await dossiersOuverts({ archives: true }))], { annee: Number(aujourdhuiParis().slice(0, 4)) }); } catch { /* registre fixe */ }
    const registre = [...REGLES_INITIALES, ...deFiches, ...(reglesCache || [])];
    return toutes.filter((q) => peutPoserQuestion({ texte: `${q.texte} ${q.detail}` }, registre).poser);
  } catch { return []; }
}
async function lirePointage(at, an) {
  const p = await contenuJson(at, pointageChemin(an));
  if (!p || !Array.isArray(p.lignes)) return null;
  const aJustifier = p.lignes.filter((l) => l.statut === 'à justifier').map((l) => ({ cle: l.cle, compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, bien: bienDe(`${l.compte} ${l.libelle}`) }));
  // 03/12 : preuve du pointage, mois par mois (chaque case « ok » des dépenses renvoie à ces comptes, jamais à rien)
  const parMois = {};
  for (const l of p.lignes) {
    const m = String(l.date || '').slice(0, 7);
    if (!/^\d{4}-\d\d$/.test(m)) continue;
    const x = parMois[m] || (parMois[m] = { lignes: 0, justifiees: 0, decidees: 0, sans_facture: 0, a_justifier: 0 });
    x.lignes++;
    if (l.statut === 'justifié') x.justifiees++; else if (l.statut === 'décidé') x.decidees++; else if (l.statut === 'sans facture') x.sans_facture++; else if (l.statut === 'à justifier') x.a_justifier++;
  }
  return { maj: p.maj, compte: p.compte, aJustifier, parMois };
}

export async function etatLMNP(at, { an, frais = false } = {}) {
  const auj = aujourdhuiParis();
  an = Number(an) || Number(auj.slice(0, 4));
  const cle = String(an);
  if (!frais && cache && cache.cle === cle && Date.now() - cache.t < 5 * 60000) return { ...cache.data, depuisCache: true };

  // Réglages de Franck (onglet Collecte) et ses réponses (« On en est où ? »), lus en même temps
  // 03/12 audit : une lecture qui échoue ne doit pas passer sous silence (sinon les décisions de Franck disparaissent de l'écran sans alerte)
  const erreursLecture = [];
  const lireOuNote = (chemin, nom) => g(at, cheminApi(chemin) + ':/content').catch((e) => { if (e.reconnect) throw e; erreursLecture.push(`${nom} : ${e.message}`); return null; });
  const [reglages, decisionsLues, reglesLues] = await Promise.all([lireOuNote(reglagesChemin(an), 'réglages'), lireOuNote(decisionsChemin(an), 'décisions'), contenuJson(at, reglesChemin(an))]);
  if (Array.isArray(reglesLues)) reglesCache = reglesLues;
  const CATALOGUE = catalogueRegle(BIENS, reglages);
  // Tous les dossiers à lire (une seule lecture par dossier, en parallèle par bien)
  const chemins = new Set();
  for (const b of CATALOGUE) {
    for (const d of b.dossiers) chemins.add(typeof d === 'function' ? d(an) : d);
    for (const doc of b.docs) if (doc.dossier) { chemins.add(`${doc.dossier}/${an}`); chemins.add(`${doc.dossier}/${an + 1}`); }
  }
  const lus = new Map();
  const liste = [...chemins];
  for (let i = 0; i < liste.length; i += 4) {
    const lot = liste.slice(i, i + 4);
    const r = await Promise.all(lot.map((c) => fichiersDe(at, c).catch((e) => { if (e.reconnect) throw e; return { fichiers: [], erreur: e.message }; })));
    lot.forEach((c, k) => lus.set(c, r[k]));
  }

  // 26/11 : index de tout OneDrive (mémoire Mon QG), pour vérifier chaque case rouge avant de la montrer
  let partoutErreur = null;
  const partout = await import('./_souvenirs.js').then((m) => m.fichiersDesAnnees([an, an + 1])).catch((e) => { partoutErreur = e.message; return []; });
  const ENTITE = { lehavre: /havre|raspail/, montevrain: /montevrain/, saintmaurice: /saint-maurice|st ?maurice|stmaurice/, arles: /arles|borie/, courbevoie: /courbevoie|cbv/, fiscal: /lmnp/ };
  const decisions = decisionsCorrigees(decisionsLues);
  const biens = CATALOGUE.map((b) => {
    const dossiersBien = b.dossiers.map((d) => (typeof d === 'function' ? d(an) : d));
    // fichier classé à la main par Franck : fic|<id> = '<bien>|<doc>'
    const classe = (f) => { const v = decisions[`fic|${f.id}`]; return v && v.startsWith(b.id + '|') ? { ...f, pour: v.slice(b.id.length + 1) } : f; };
    const fichiersBien = dossiersBien.flatMap((c) => (lus.get(c) || {}).fichiers || []).map(classe);
    const absents = dossiersBien.filter((c) => (lus.get(c) || {}).absent);
    const docs = b.docs.map((doc) => {
      const src = doc.dossier ? [`${doc.dossier}/${an}`, `${doc.dossier}/${an + 1}`].flatMap((c) => (lus.get(c) || {}).fichiers || []).map(classe) : fichiersBien;
      const cs = appliquerDecisions(b.id, doc, cases(doc, src, an, auj), decisions, auj)
        .map((c) => { const t = ENTITE[b.id] ? trouverAilleurs(doc.parAn && doc.parAn[an] ? { ...doc, ...doc.parAn[an] } : doc, c, partout, ENTITE[b.id]) : null; return t ? marquerAilleurs(c, t) : c; });
      return { id: doc.id, nom: doc.nom, freq: doc.freq, collecte: doc.collecte, source: doc.collecte === 'mail' ? 'mail' : doc.collecte === 'toi' ? 'toi' : 'site', ou: doc.ou || '', activite: !!doc.activite, regle: !!doc.regle, ajout: !!doc.ajout, cases: cs };
    }).filter((d) => d.cases.length); // document absent cette année-là (parAn) : pas de ligne
    const compte = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0 };
    for (const d of docs) for (const c of d.cases) compte[c.etat]++;
    const aClasser = b.id === 'banques' || b.id === 'fiscal' ? [] : nonReconnus(b.docs, fichiersBien, an, decisions);
    return { id: b.id, nom: b.nom, gestion: b.gestion, docs, compte, dossiersAbsents: absents, aClasser };
  });

  const [attendus, pointage, questions] = await Promise.all([attendusMonQG(), lirePointage(at, an).catch((e) => { if (e.reconnect) throw e; return null; }), questionsLMNP()]);
  // Dépenses ponctuelles (achats, travaux, réparations, notes de frais) : contrôlées par le pointage des relevés, mois par mois
  const banques = biens.find((b) => b.id === 'banques');
  // 26/11 : année passée sans pointage (2025, comptes faits et vérifiés avec Fideliance) : pas de ligne « à venir » pour rien
  if (banques && (pointage || an >= Number(auj.slice(0, 4)))) {
    const dernier = pointage && pointage.maj ? pointage.maj.slice(0, 7) : null; // relevés pointés jusqu'au mois précédent le pointage
    const cs = TOUS.map((m) => {
      const periode = `${an}-${p2(m)}`;
      const n = pointage ? pointage.aJustifier.filter((l) => l.date.startsWith(periode)).length : 0;
      if (!pointage || periode >= dernier) return { periode, libelle: MOIS_NOMS[m - 1], etat: 'a_venir' };
      const preuve = n ? undefined : { type: 'pointage', maj: pointage.maj, ...(pointage.parMois && pointage.parMois[periode] || { lignes: 0, justifiees: 0, decidees: 0, sans_facture: 0, a_justifier: 0 }) };
      return { periode, libelle: n ? `${MOIS_NOMS[m - 1]} (${n})` : MOIS_NOMS[m - 1], etat: n ? 'manque' : 'ok', ...(preuve ? { preuve } : {}) };
    });
    banques.docs.unshift({ id: 'depenses', nom: 'Justificatifs de toutes les dépenses (achats, travaux, frais)', freq: 'mois', collecte: 'pointage', source: 'toi', ou: 'factures, tickets ou notes de frais, à ranger dans le dossier du bien', activite: false, cases: cs });
    banques.compte = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0 };
    for (const d of banques.docs) for (const c of d.cases) banques.compte[c.etat]++;
  }
  const total = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0, a_classer: 0 };
  for (const b of biens) { for (const k of Object.keys(b.compte)) total[k] += b.compte[k]; total.a_classer += (b.aClasser || []).length; }
  const data = { an, aujourdhui: auj, maj: new Date().toISOString(), total, biens, attendus, pointage, questions, verifPartout: { fichiers: partout.length, erreur: partoutErreur }, erreursLecture };
  // 03/12 : l'écran se vérifie lui-même à chaque calcul ; un point déjà réglé (registre) ne ressort pas, et on dit pourquoi
  const ac = autocontroleEtat(data);
  const registre = [...REGLES_INITIALES, ...(Array.isArray(reglesLues) ? reglesLues : [])];
  const f = filtrerConstats(ac.anomalies, registre);
  data.autocontrole = { ...ac, ok: f.affiches.length === 0, anomalies: f.affiches, masquees: f.masques.map((m) => ({ code: m.constat.code, bien: m.constat.bien, periode: m.constat.periode, regle: m.regle })), rouvertes: f.rouverts.map((r) => ({ code: r.constat.code, bien: r.constat.bien, periode: r.constat.periode, raison: r.raison, regle: r.regle })) };
  cache = { cle, t: Date.now(), data };
  return data;
}

// Résumé lisible de l'écran « Ce qui manque » (outil MCP etat_lmnp) : mêmes cases que l'écran, rien d'inventé.
export function resumeEtatLMNP(d) {
  const manquants = [], aVerifier = [];
  for (const b of d.biens || []) for (const doc of b.docs || []) for (const c of doc.cases || []) {
    const ligne = { bien: b.nom, document: doc.nom, periode: c.periode, libelle: c.libelle, ou: doc.ou || '', limite: c.limite || null };
    if (c.etat === 'manque' || c.etat === 'introuvable') manquants.push(ligne);
    else if (c.etat === 'a_verifier') aVerifier.push(ligne);
  }
  const aClasser = (d.biens || []).flatMap((b) => (b.aClasser || []).map((f) => ({ bien: b.nom, fichier: f.nom, dossier: f.dossier })));
  return { annee: d.an, calcule_le: d.maj, depuis_cache: !!d.depuisCache, total: d.total, manquants, a_verifier: aVerifier, a_classer: aClasser, dossiers_absents: (d.biens || []).flatMap((b) => (b.dossiersAbsents || []).map((c) => ({ bien: b.nom, dossier: c }))), verification_partout: d.verifPartout || null, erreurs_lecture: d.erreursLecture || [], autocontrole: d.autocontrole || null };
}

// =====================================================================
// Écran « Les chiffres » — lu dans le registre OneDrive « LMNP AAAA - Registre.xlsx » (LMNPaa).
// Tous les calculs en centimes entiers (aucune erreur d'arrondi), règles fiscales écrites ici.
// =====================================================================
export const registreChemin = (an) => `${COMPTA(an)}/LMNP ${an} - Registre.xlsx`;
const ORDRE_BIENS = ['Le Havre', 'Montévrain', 'Saint-Maurice', 'Arles', 'Courbevoie'];
// Charges qui reviennent chaque mois (servent à prévoir la fin d'année) ; les autres (taxe foncière, assurance, achats…) sont déjà payées ou ponctuelles
const RECURRENTES = new Set(['Gestion', 'Commissions', 'Énergie', 'Internet']);

// Montant Excel (nombre, ou texte « 1 234,56 € ») → centimes entiers ; null si illisible
export function centimes(v) {
  if (typeof v === 'number' && isFinite(v)) return Math.round(v * 100);
  const s = String(v == null ? '' : v).replace(/[\s  €]/g, '').replace(',', '.');
  if (!s) return 0;
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

// Lignes d'un onglet → objets { titre de colonne: valeur }
function enObjets(values) {
  const [tete, ...lignes] = values || [];
  if (!tete) return [];
  const cols = tete.map((t) => String(t).trim());
  return lignes.filter((l) => l.some((x) => x !== '' && x != null)).map((l) => Object.fromEntries(cols.map((c, i) => [c, l[i]])));
}

// Ligne de la liasse 2033-B pour une charge déductible : 244 impôts et taxes, 294 intérêts d'emprunt, 242 tout le reste
export function ligneLiasse(categorie, objet) {
  const c = String(categorie || '').trim();
  if (/^imp[ôo]ts?/i.test(c)) return 244;
  if (/^pr[êe]t/i.test(c) && /int[ée]r[êe]t/i.test(String(objet || ''))) return 294;
  return 242;
}
// Catégorie d'immobilisation (tableau 2033-C) d'après le nom du composant
export function categorieImmo(texte) {
  const t = String(texte || '');
  if (/mobilier|meuble/i.test(t)) return 'Mobilier';
  if (/agencement|install|chauffe|ballon|volet|travaux/i.test(t)) return 'Agencements';
  if (/terrain/i.test(t)) return 'Terrains';
  return 'Constructions';
}
// Dotation de la première année d'un achat à amortir (prorata au jour près, durée lue dans la remarque « N ans », sinon 10 ans)
export function dotationAchat(montant, date, remarque, an) {
  const m = /(\d+)\s*ans?\b/i.exec(String(remarque || ''));
  const duree = m && Number(m[1]) > 0 ? Number(m[1]) : 10; // « 0 an » illisible : durée par défaut
  if (/d[ée]j[àa] compt/i.test(String(remarque || ''))) return { duree, jours: 0, dotation: 0 }; // dotation déjà dans l'onglet Amortissements
  const d = dateDuNom(String(date || ''));
  const debut = d && d.an === an ? Date.UTC(an, (d.mois || 1) - 1, d.jour || 1) : Date.UTC(an, 0, 1);
  const fin = Date.UTC(an, 11, 31);
  const nbJours = Math.round((fin - debut) / 86400000) + 1;
  const jAn = (Date.UTC(an + 1, 0, 1) - Date.UTC(an, 0, 1)) / 86400000;
  return { duree, jours: nbJours, dotation: Math.round(montant * nbJours / (jAn * duree)) };
}

// Encaissé par mois : chaque recette comptée est rangée dans son mois.
// Ligne « N x M » (ex. « Loyers janv.-sept. (9 x 620) ») : M chaque mois, calcul exact.
// Ligne qui couvre plusieurs mois sans détail (ex. « Booking janv.-sept. ») : pas inventée, rangée dans « à détailler ».
const MOIS_RE = [/janv/i, /f[ée]vr/i, /mars/i, /avr/i, /\bmai\b/i, /juin/i, /juil/i, /ao[ûu]t/i, /sept/i, /\boct/i, /\bnov/i, /d[ée]c/i];
export function moisCites(texte) {
  const t = String(texte || ''); const vus = [];
  MOIS_RE.forEach((re, i) => { const m = re.exec(t); if (m) vus.push({ mois: i + 1, pos: m.index }); });
  return vus.sort((a, b) => a.pos - b.pos).map((x) => x.mois);
}
export function repartirParMois(date, objet, montant) {
  const d = dateDuNom(String(date || '')); const fin = d && d.mois ? d.mois : null;
  const cites = moisCites(objet);
  const nxm = /\((\d+)\s*x\s*([\d\s.,]+)\)/i.exec(String(objet || ''));
  if (nxm && fin) {
    const n = Number(nxm[1]); const m = centimes(nxm[2].trim());
    const debut = cites.length >= 2 ? cites[0] : fin - n + 1;
    if (m !== null && n >= 1 && n * m === montant && debut >= 1 && debut + n - 1 <= 12) return { mois: Array.from({ length: n }, (_, k) => ({ mois: debut + k, montant: m })) };
  }
  if (fin && (cites.length === 1 ? cites[0] === fin : (cites.length === 0 && d.jour))) return { mois: [{ mois: fin, montant }] };
  return { mois: [], periode: cites.length >= 2 ? `${cites[0]}-${cites[cites.length - 1]}` : null };
}

// Calcul pur (testable sans réseau) à partir des onglets déjà lus
export function calculerChiffres({ charges, recettes, amortissements, reports, an = 2026 }) {
  const erreurs = [];
  const parLigne = { 242: 0, 244: 0, 294: 0 };
  const acquisitions = [];
  const dotationsParCategorie = {};
  const biens = new Map(ORDRE_BIENS.map((n) => [n, { nom: n, recettes: 0, charges: 0, amort: 0, lignesRecettes: [], parMois: Array(12).fill(0), aDetailler: [], lignesCharges: [], parCategorie: {}, aVerifier: [], moisCouverts: 0, recurrentes: 0 }]));
  const bien = (nom, ou) => {
    const n = String(nom || '').trim();
    if (!biens.has(n)) { erreurs.push(`${ou} : bien inconnu « ${n} »`); return null; }
    return biens.get(n);
  };
  recettes.forEach((r, i) => {
    const b = bien(r.Bien, `Recettes ligne ${i + 2}`); const m = centimes(r.Montant);
    if (m === null) { erreurs.push(`Recettes ligne ${i + 2} : montant illisible`); return; }
    if (!b) return;
    const compte = String(r['Compté'] || '').trim().toLowerCase() === 'oui';
    if (compte) { b.recettes += m; const d = dateDuNom(String(r.Date || '')); if (d && d.mois) b.moisCouverts = Math.max(b.moisCouverts, d.mois); 
      const rep = repartirParMois(r.Date, r.Objet, m);
      if (rep.mois.length) rep.mois.forEach((x) => { b.parMois[x.mois - 1] += x.montant; });
      else b.aDetailler.push({ source: r.Source || '', objet: r.Objet || '', montant: m });
    }
    b.lignesRecettes.push({ date: String(r.Date || ''), source: r.Source, objet: r.Objet, montant: m, compte, remarque: r.Remarque || '' });
    if (/à vérifier|à confirmer|non comptée/i.test(r.Remarque || '')) b.aVerifier.push(`${r.Source} : ${r.Remarque}`);
  });
  charges.forEach((c, i) => {
    const b = bien(c.Bien, `Charges ligne ${i + 2}`); const d = centimes(c['Déductible']); const m = centimes(c['Montant TTC']);
    if (d === null || m === null) { erreurs.push(`Charges ligne ${i + 2} : montant illisible`); return; }
    if (!b) return;
    if (/à vérifier|à confirmer|double paiement/i.test(c.Remarque || '')) b.aVerifier.push(`${c.Fournisseur} (${c.Objet}) : ${c.Remarque}`);
    const traitement = String(c.Traitement || '').trim();
    const cat = String(c['Catégorie'] || 'Divers').trim();
    const ligne = traitement === 'Charge' ? ligneLiasse(cat, c.Objet) : null;
    b.lignesCharges.push({ date: String(c.Date || ''), categorie: cat, fournisseur: c.Fournisseur || '', objet: c.Objet || '', montant: m, deductible: traitement === 'Charge' ? d : 0, traitement, remarque: c.Remarque || '', ligne });
    if (/^[àa] amortir$/i.test(traitement)) {
      const r = dotationAchat(m, c.Date, c.Remarque, an);
      const categorie = categorieImmo(`${cat} ${c.Objet}`);
      acquisitions.push({ bien: b.nom, date: String(c.Date || ''), objet: c.Objet || '', montant: m, categorie, ...r });
      b.amort += r.dotation;
      dotationsParCategorie[categorie] = (dotationsParCategorie[categorie] || 0) + r.dotation;
      return;
    }
    if (traitement !== 'Charge') return;
    if (Math.abs(d) > Math.abs(m)) erreurs.push(`Charges ligne ${i + 2} : déductible plus grand que le montant`);
    b.charges += d;
    parLigne[ligne] += d;
    if (RECURRENTES.has(cat)) b.recurrentes += d;
    b.parCategorie[cat] = (b.parCategorie[cat] || 0) + d;
  });
  amortissements.forEach((a, i) => {
    const b = bien(a.Bien, `Amortissements ligne ${i + 2}`); const cle = Object.keys(a).find((k) => /^montant/i.test(k)); const m = centimes(cle ? a[cle] : null);
    if (m === null) { erreurs.push(`Amortissements ligne ${i + 2} : montant illisible`); return; }
    if (!b) return;
    b.amort += m;
    const categorie = categorieImmo(a.Composant);
    dotationsParCategorie[categorie] = (dotationsParCategorie[categorie] || 0) + m;
  });
  let deficits = 0, ard = 0;
  const alertes = [];
  reports.forEach((r) => {
    const m = centimes(r.Montant) || 0;
    const rem = String(r.Remarque || '');
    if (/provisoire/i.test(rem) && !alertes.length) alertes.push(rem.replace(/\s*—.*$/, '').replace(/^PROVISOIRE\s*:\s*/i, ''));
    if (/d[ée]ficit/i.test(r.Nature)) deficits += m; else if (/amortissement/i.test(r.Nature)) ard += m;
  });

  const liste = [...biens.values()].map((b) => ({
    ...b, avantAmort: b.recettes - b.charges, apresAmort: b.recettes - b.charges - b.amort,
    parCategorie: Object.entries(b.parCategorie).map(([nom, montant]) => ({ nom, montant })).sort((x, y) => y.montant - x.montant)
  }));
  const R = liste.reduce((s, b) => s + b.recettes, 0);
  const C = liste.reduce((s, b) => s + b.charges, 0);
  const A = liste.reduce((s, b) => s + b.amort, 0);

  const fiscal = fiscalite(R - C, A, deficits, ard);
  return {
    biens: liste,
    total: { recettes: R, charges: C, avantAmort: R - C, amort: A },
    fiscal,
    parLigne, acquisitions, dotationsParCategorie,
    reportsProvisoires: alertes[0] || null,
    erreurs
  };
}

// =====================================================================
// Déclaration : cases de la liasse 2031 / 2033 et de la 2042 C PRO, calculées à partir des chiffres (en centimes).
// Modèle : la liasse 2025 de Fideliance (mêmes numéros de lignes). immobilisations / bilan = onglets du registre (fin N-1, en euros).
// =====================================================================
const CATS_IMMO = ['Terrains', 'Constructions', 'Agencements', 'Mobilier'];
export function liasseLMNP(ch, { immobilisations = [], bilan = [] } = {}) {
  const f = ch.fiscal, t = ch.total, L = ch.parLigne;
  const etape = (re) => -((f.etapes.find((e) => re.test(e.libelle)) || { montant: 0 }).montant) || 0;
  const amortDeduit = etape(/de l'année/), ardUtilise = etape(/reportés/), defUtilise = etape(/[Dd]éficits/);
  const l = {};
  l[218] = t.recettes; l[232] = t.recettes;
  l[242] = L[242]; l[244] = L[244]; l[254] = t.amort;
  l[264] = l[242] + l[244] + l[254];
  l[270] = l[232] - l[264];
  l[294] = L[294];
  l[310] = l[270] - l[294];
  l[318] = t.amort - amortDeduit;         // amortissements non déductibles cette année (art. 39 C)
  l[350] = ardUtilise;                    // amortissements des années passées déduits maintenant
  const fiscalAvantDef = l[310] + l[318] - l[350];
  l[352] = Math.max(0, fiscalAvantDef); l[354] = Math.max(0, -fiscalAvantDef);
  l[360] = defUtilise;
  l[370] = Math.max(0, l[352] - l[360]); l[372] = l[354];

  // 2033-C : immobilisations et amortissements par catégorie
  const immo = Object.fromEntries(CATS_IMMO.map((c) => [c, { brutDebut: 0, augmentations: 0, amortDebut: 0, dotations: ch.dotationsParCategorie[c] || 0 }]));
  for (const r of immobilisations) {
    const c = CATS_IMMO.includes(String(r['Catégorie']).trim()) ? String(r['Catégorie']).trim() : categorieImmo(r['Catégorie']);
    immo[c].brutDebut += centimes(r['Valeur brute début']) || 0;
    immo[c].amortDebut += centimes(r['Amortissements début']) || 0;
  }
  for (const a of ch.acquisitions) immo[a.categorie].augmentations += a.montant;
  const c2033 = CATS_IMMO.map((c) => ({ nom: c, ...immo[c], brutFin: immo[c].brutDebut + immo[c].augmentations, amortFin: immo[c].amortDebut + immo[c].dotations }));
  const somme = (k) => c2033.reduce((s, x) => s + x[k], 0);
  const C = { lignes: c2033, brutDebut: somme('brutDebut'), augmentations: somme('augmentations'), brutFin: somme('brutFin'), amortDebut: somme('amortDebut'), dotations: somme('dotations'), amortFin: somme('amortFin') };

  // 2033-A : bilan simplifié (seulement ce que l'outil sait calculer ; le reste est indiqué « à compléter »)
  const poste = (re) => { const r = bilan.find((x) => re.test(String(x.Poste || ''))); return r ? centimes(r.Montant) : null; };
  const A = { brut: C.brutFin, amort: C.amortFin, net: C.brutFin - C.amortFin, resultat: l[310], empruntsN1: poste(/emprunt/i), fournisseursN1: poste(/fournisseur/i) };

  // 2033-D : déficits reportables ; suivi des amortissements différés
  const D = { 982: f.reportsDebut.deficits, 983: l[360], 860: l[372], 870: f.reportsFin.deficits,
    ard: { debut: f.reportsDebut.ard, utilises: l[350], nouveaux: l[318], fin: f.reportsFin.ard } };

  // 2031 (ligne 7, BIC non professionnels) et 2042 C PRO (résultat avant déficits passés, que les impôts retirent eux-mêmes)
  const d2031 = { benefice: l[352], deficit: l[354] };
  const d2042 = { '5NA': l[352], '5NY': l[354], deficitsPasses: f.reportsDebut.deficits };

  // Contrôles de cohérence (tous doivent être vrais)
  const sommeBiens = (k) => ch.biens.reduce((s, b) => s + b[k], 0);
  const lignesRec = ch.biens.reduce((s, b) => s + b.lignesRecettes.filter((x) => x.compte).reduce((u, x) => u + x.montant, 0), 0);
  const lignesChg = ch.biens.reduce((s, b) => s + b.lignesCharges.reduce((u, x) => u + x.deductible, 0), 0);
  const controles = [
    ['Les recettes des biens font le total', sommeBiens('recettes') === t.recettes],
    ['Les charges des biens font le total', sommeBiens('charges') === t.charges],
    ['La liste de toutes les recettes fait le même total', lignesRec === t.recettes],
    ['La liste de toutes les dépenses fait le même total', lignesChg === t.charges],
    ['Charges = lignes 242 + 244 + 294', l[242] + l[244] + l[294] === t.charges],
    ['Amortissements des biens = ligne 254 = dotations du 2033-C', sommeBiens('amort') === l[254] && l[254] === C.dotations],
    ['Résultat comptable (310) = recettes − charges − amortissements', l[310] === t.recettes - t.charges - t.amort],
    ['Résultat fiscal (352/354) = 310 + 318 − 350', l[352] - l[354] === l[310] + l[318] - l[350]],
    ['Résultat après déficits (370) = résultat imposable', l[370] === f.imposable],
    ['2033-C : valeur brute fin = début + achats', C.brutFin === C.brutDebut + C.augmentations],
    ['2033-C : amortissements fin = début + dotations', C.amortFin === C.amortDebut + C.dotations],
    ['Déficits fin = début − utilisés + nouveaux', D[870] === D[982] - D[983] + D[860]],
    ['Amortissements différés fin = début − utilisés + nouveaux', D.ard.fin === D.ard.debut - D.ard.utilises + D.ard.nouveaux]
  ].map(([libelle, ok]) => ({ libelle, ok: !!ok }));
  // Points comptables à trancher avec le comptable (pas des erreurs de calcul)
  const points = [];
  if (f.reportsDebut.ard > 0 && f.reportsDebut.deficits > 0) points.push("Ordre d'utilisation des reports : l'outil applique la règle du Conseil d'État (15/04/2015) — d'abord les amortissements reportés, ensuite les déficits. Fideliance a fait l'inverse en 2025 (déficits d'abord). Le total reporté est le même, mais les déficits disparaissent au bout de 10 ans : à confirmer avec Fideliance.");
  if (ch.acquisitions.some((a) => a.dotation > 0)) points.push(`Achats à amortir : ${ch.acquisitions.filter((a) => a.dotation > 0).map((a) => `${a.objet} (${a.bien}, ${a.duree} ans à partir de ${a.date})`).join(' ; ')}. Durée et date de mise en service à confirmer avec Fideliance.`);
  if (l[350] > 0) points.push('Ligne 350 : la déduction des amortissements reportés est placée en « déductions diverses » ; à confirmer avec Fideliance.');
  return { b: l, c: C, a: A, d: D, d2031, d2042, controles, points };
}


// Règles LMNP au réel (une seule activité pour tous les biens), en centimes :
// 1) l'amortissement ne peut pas créer de déficit (art. 39 C du CGI) : il est limité au résultat avant amortissement ;
// 2) les amortissements reportés des années passées s'utilisent ensuite, dans la même limite (sans limite de durée) ;
// 3) les déficits des années passées (10 ans) s'imputent sur le bénéfice qui reste.
export function fiscalite(avant, A, deficits, ard) {
  const etapes = [];
  let res = avant;
  const amortDeduit = Math.max(0, Math.min(A, res)); res -= amortDeduit;
  etapes.push({ libelle: "Amortissements de l'année déduits", montant: -amortDeduit || 0 });
  const ardUtilise = Math.max(0, Math.min(ard, res)); res -= ardUtilise;
  etapes.push({ libelle: 'Amortissements reportés utilisés', montant: -ardUtilise || 0 });
  let defUtilise = 0;
  if (res > 0) { defUtilise = Math.min(deficits, res); res -= defUtilise; }
  etapes.push({ libelle: 'Déficits passés utilisés', montant: -defUtilise || 0 });
  const nouveauDeficit = avant < 0 ? -avant : 0;
  const ardFin = ard - ardUtilise + (A - amortDeduit);
  const deficitsFin = deficits - defUtilise + nouveauDeficit;
  return {
    etapes, imposable: Math.max(0, res),
    reportsDebut: { deficits, ard },
    reportsFin: { deficits: deficitsFin, ard: ardFin },
    // Bénéfice (recettes − charges) qu'il est encore possible de faire sans résultat imposable
    marge: res > 0 ? 0 : ardFin + deficitsFin
  };
}

// Prélèvements sociaux sur les revenus LMNP perçus en 2026 : 18,6 % (LFSS 2026, CSG 10,6 % + CRDS 0,5 % + solidarité 7,5 %)
export const PRELEVEMENTS_SOCIAUX = 18.6;
export const TRANCHES = [0, 11, 30, 41, 45];

// Projection au 31/12 + impôt dû au titre du LMNP.
// plus : { [bien]: { recettes, charges } } en centimes, saisis par Franck ; sinon, rythme moyen des mois déjà connus.
export function projeter(ch, { tmi = 30, plus = {} } = {}) {
  const tauxIR = tmi !== null && tmi !== '' && TRANCHES.includes(Number(tmi)) ? Number(tmi) : 30;
  const biens = ch.biens.map((b) => {
    const restants = b.moisCouverts ? 12 - b.moisCouverts : 0;
    const auto = {
      recettes: b.moisCouverts ? Math.round(b.recettes / b.moisCouverts * restants) : 0,
      charges: b.moisCouverts ? Math.round(b.recurrentes / b.moisCouverts * restants) : 0
    };
    const p = plus[b.nom] || {};
    const recettes = Number.isInteger(p.recettes) ? p.recettes : auto.recettes;
    const charges = Number.isInteger(p.charges) ? p.charges : auto.charges;
    return { nom: b.nom, moisCouverts: b.moisCouverts, auto, recettes, charges, saisi: Number.isInteger(p.recettes) || Number.isInteger(p.charges) };
  });
  const dR = biens.reduce((s, b) => s + b.recettes, 0);
  const dC = biens.reduce((s, b) => s + b.charges, 0);
  const R = ch.total.recettes + dR, C = ch.total.charges + dC;
  const f = fiscalite(R - C, ch.total.amort, ch.fiscal.reportsDebut.deficits, ch.fiscal.reportsDebut.ard);
  const impotIR = Math.round(f.imposable * tauxIR / 100);
  const impotPS = Math.round(f.imposable * PRELEVEMENTS_SOCIAUX / 100);
  return {
    tmi: tauxIR, ps: PRELEVEMENTS_SOCIAUX, biens,
    fin: { recettes: R, charges: C, avantAmort: R - C, amort: ch.total.amort },
    fiscal: f, impot: { ir: impotIR, ps: impotPS, total: impotIR + impotPS },
    // Chaque euro de bénéfice au-delà de la marge coûterait (TMI + 18,6 %) d'impôt
    coutParEuroAuDela: tauxIR + PRELEVEMENTS_SOCIAUX
  };
}

async function lireOnglet(at, chemin, onglet) {
  const r = await g(at, cheminApi(chemin) + `:/workbook/worksheets('${encodeURIComponent(onglet)}')/usedRange(valuesOnly=true)?$select=values`);
  if (!r) return null;
  return enObjets(r.values);
}

// 20/11 : Claude ajoute une dépense oubliée au registre (onglet Charges), à la ligne suivant la dernière remplie.
// Jamais d'effacement ni de remplacement ; refus si la même ligne (date, bien, objet) existe déjà.
export function ligneChargeValide(l) {
  const n = (v) => typeof v === 'number' ? v : Number(String(v ?? '').replace(/\s|€/g, '').replace(',', '.'));
  if (!ORDRE_BIENS.includes(String(l.bien || ''))) return { erreur: 'Bien inconnu : ' + ORDRE_BIENS.join(', ') };
  if (!/^20\d\d-\d\d(-\d\d)?$/.test(String(l.date || ''))) return { erreur: 'Date AAAA-MM ou AAAA-MM-JJ.' };
  const ttc = n(l.montant), ded = l.deductible == null || l.deductible === '' ? ttc : n(l.deductible);
  if (!isFinite(ttc) || !isFinite(ded) || Math.abs(ded) > Math.abs(ttc) + 0.01) return { erreur: 'Montants illisibles (déductible ≤ montant).' };
  if (!String(l.objet || '').trim() || !String(l.fournisseur || '').trim()) return { erreur: 'Fournisseur et objet obligatoires.' };
  return { valeurs: [String(l.date), l.bien, String(l.categorie || 'Divers'), String(l.fournisseur), String(l.objet), ttc, ded, String(l.traitement || 'Charge'), String(l.justificatif || ''), String(l.remarque || '')] };
}
export async function ajouterChargeLMNP(at, an, l) {
  const v = ligneChargeValide(l);
  if (v.erreur) return v;
  const chemin = registreChemin(Number(an) || Number(String(l.date).slice(0, 4)));
  const ws = `${G}${cheminApi(chemin)}:/workbook/worksheets('Charges')`;
  const u = await fetch(`${ws}/usedRange(valuesOnly=true)?$select=address,values`, { headers: { Authorization: 'Bearer ' + at } });
  if (u.status === 404) return { erreur: 'Registre introuvable : ' + chemin };
  if (!u.ok) throw new Error('OneDrive a répondu ' + u.status);
  const used = await u.json();
  const deja = (used.values || []).some((r) => String(r[0]) === v.valeurs[0] && r[1] === v.valeurs[1] && String(r[4]).trim().toLowerCase() === v.valeurs[4].trim().toLowerCase());
  if (deja) return { erreur: 'Cette ligne existe déjà dans le registre.' };
  const derniere = Number((/(\d+)$/.exec(String(used.address || '').split(':').pop()) || [])[1]) || (used.values || []).length;
  const n = derniere + 1;
  const r = await fetch(`${ws}/range(address='A${n}:J${n}')`, { method: 'PATCH', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify({ values: [v.valeurs] }) });
  if (!r.ok) throw new Error('Écriture du registre refusée (' + r.status + ')');
  cacheChiffres = null;
  return { ok: true, registre: chemin, ligne: n, valeurs: v.valeurs };
}

// 03/12 : Claude met à jour UNE ligne de l'onglet Reports (déficits ou amortissements reportés) quand Fideliance renvoie sa liasse.
// Seules les colonnes Montant et Remarque de la ligne trouvée par sa Nature sont écrites ; aucune ligne n'est créée ni effacée.
export async function majReportLMNP(at, an, nature, montant, remarque) {
  const m = typeof montant === 'number' ? montant : Number(String(montant ?? '').replace(/\s|€/g, '').replace(',', '.'));
  if (!isFinite(m) || m < 0) return { erreur: 'Montant illisible.' };
  if (!String(nature || '').trim() || !String(remarque || '').trim()) return { erreur: 'Nature et remarque (source du chiffre) obligatoires.' };
  const chemin = registreChemin(Number(an) || Number(aujourdhuiParis().slice(0, 4)));
  const ws = `${G}${cheminApi(chemin)}:/workbook/worksheets('Reports')`;
  const u = await fetch(`${ws}/usedRange(valuesOnly=true)?$select=address,values`, { headers: { Authorization: 'Bearer ' + at } });
  if (u.status === 404) return { erreur: 'Registre introuvable : ' + chemin };
  if (!u.ok) throw new Error('OneDrive a répondu ' + u.status);
  const used = await u.json();
  const cle = String(nature).trim().toLowerCase();
  const idx = (used.values || []).findIndex((r, i) => i > 0 && String(r[0]).trim().toLowerCase() === cle);
  if (idx < 0) return { erreur: 'Ligne introuvable dans Reports : ' + nature };
  const n = idx + 1;
  const avant = { montant: used.values[idx][1], remarque: used.values[idx][2] };
  const r = await fetch(`${ws}/range(address='B${n}:C${n}')`, { method: 'PATCH', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify({ values: [[m, String(remarque)]] }) });
  if (!r.ok) throw new Error('Écriture du registre refusée (' + r.status + ')');
  cacheChiffres = null;
  return { ok: true, registre: chemin, ligne: n, avant, apres: { montant: m, remarque: String(remarque) } };
}

let cacheChiffres = null;
export async function chiffresLMNP(at, { an, frais = false } = {}) {
  an = Number(an) || Number(aujourdhuiParis().slice(0, 4));
  if (!frais && cacheChiffres && cacheChiffres.an === an && Date.now() - cacheChiffres.t < 5 * 60000) return cacheChiffres.data;
  const chemin = registreChemin(an);
  const [charges, recettes, amortissements, reports, immobilisations, bilan] = await Promise.all(['Charges', 'Recettes', 'Amortissements', 'Reports', 'Immobilisations', 'Bilan N-1'].map((o) => lireOnglet(at, chemin, o).catch(() => null)));
  if (!charges || !recettes) return { an, absent: true, registre: chemin };
  const ch = calculerChiffres({ charges, recettes, amortissements: amortissements || [], reports: reports || [], an });
  // 20/11 : cohérence avec la base commune des 4 outils (prêt et copropriété de Montévrain, loyers du bureau de Saint-Maurice)
  let coherence = [];
  try { coherence = controleCommun(ch, (await lireCommun(at)).base, an); } catch (e) { if (e.reconnect) throw e; console.warn('commun', e.message); }
  const data = { an, registre: chemin, maj: new Date().toISOString(), ...ch, coherence, liasse: liasseLMNP(ch, { immobilisations: immobilisations || [], bilan: bilan || [] }) };
  // 03/12 : les calculs se recontrôlent à chaque lecture, par un second moteur indépendant (écart zéro) ; les doublons possibles
  // sont des points à trancher (jamais une erreur de calcul) et ne ressortent pas s'ils sont déjà réglés (registre)
  const ac = autocontroleChiffres(ch);
  const sm = deuxiemeMoteur({ charges, recettes }, ch);
  const lues = await contenuJson(at, reglesChemin(an));
  const registre = [...REGLES_INITIALES, ...(Array.isArray(lues) ? lues : [])];
  const provLues = await contenuJson(at, provisionsChemin(an)).catch(() => null);
  // 03/12 (B8) : provisions N-1 lues dans le FEC de l'année précédente ; la valeur codée en dur ne sert que s'il n'y a pas de FEC
  const fecPrec = await fecAnnee(at, an - 1).catch((e) => { if (e.reconnect) throw e; return null; });
  const provFEC = fecPrec ? provisionsDepuisFEC(fecPrec, { an: an - 1 }) : null;
  // 03/12 (B7) : si un FEC de l'année existe, ses totaux doivent égaler ceux de l'outil, au centime
  const fecAn = await fecAnnee(at, an).catch((e) => { if (e.reconnect) throw e; return null; });
  const ecartsFEC = fecAn ? comparerFEC(fecAn, { amort: ch.total.amort, recettes: ch.total.recettes, charges: ch.total.charges }, { amort: (amortissements || []).length }).ecarts.map((c) => ({ ...c, document: fecAn.nom })) : [];
  const nouveaux = filtrerConstats([...recetteDeuxBiens(recettes), ...doubleAmortissement(amortissements), ...ecartsFEC, ...provisionsRededuites([...fusionProvisions(provFEC || [], PROVISIONS_INITIALES[an] || []), ...(Array.isArray(provLues) ? provLues : [])], charges)], registre).affiches;
  const anomalies = [...ac.anomalies, ...sm.constats, ...nouveaux];
  data.autocontrole = { ok: anomalies.length === 0, anomalies, second_moteur: { recettes: sm.recettes, charges: sm.charges } };
  const dbl = filtrerConstats(doublonsCharges(charges), registre);
  data.controles = { doublons_possibles: dbl.affiches, deja_regles: dbl.masques.length };
  cacheChiffres = { an, t: Date.now(), data };
  return data;
}

// =====================================================================
// Onglet « Collecte » : comment chaque document arrive, état des robots, bouton « Tester », réglages de Franck.
// Réglages et bilans gardés dans OneDrive (LMNPaa) ; état des passages lu sur GitHub (mêmes robots que le 8 du mois).
// =====================================================================
const REPO_GH = 'fchelli94410/Mon-QG';
export const reglagesChemin = (an) => `${COMPTA(an)}/Collecte - réglages.json`;
export const bilansChemin = (an) => `${COMPTA(an)}/Collecte - bilans des robots.json`;
// Automatismes suivis : un workflow GitHub chacun (le robot des sites passe tous les sites ; on peut en tester un seul)
export const AUTOMATISMES = [
  { id: 'tri', nom: 'Tri des mails', detail: 'Range tout seul les pièces jointes des agences, syndics et fournisseurs', workflow: 'tri-mails.yml', rythme: 'Toutes les 2 heures', testable: false },
  { id: 'ohm', nom: 'Robot OHM Énergie', detail: "Factures d'électricité de Courbevoie, Saint-Maurice et Arles", workflow: 'robot-ohm.yml', rythme: 'Le 8 de chaque mois', testable: true },
  { id: 'sites', nom: 'Robots des sites', detail: 'Orange, RED by SFR, Cleerz, Airbnb, Abritel, ETC Gestion, AXA', workflow: 'robots-sites.yml', rythme: 'Le 8 de chaque mois', testable: true },
  { id: 'pointage', nom: 'Pointage bancaire', detail: 'Vérifie que chaque paiement a son justificatif', workflow: 'lmnp-pointage.yml', rythme: 'Le 10 de chaque mois', testable: true }
];
const METHODES = /^(mail|toi|seance|pointage|api:[a-z]+|robot:[a-z]+)$/;
async function ecrireJson(at, chemin, obj) {
  const r = await fetch(`${G}${cheminApi(chemin)}:/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify(obj, null, 1) });
  if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')');
}
const ghTok = () => (process.env.GITHUB_DISPATCH_TOKEN || '').trim();
async function gh(url, opts = {}) {
  if (!ghTok()) return null;
  const r = await fetch('https://api.github.com' + url, { ...opts, headers: { Authorization: 'Bearer ' + ghTok(), Accept: 'application/vnd.github+json', 'User-Agent': 'mon-qg', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.headers || {}) } });
  if (r.status === 204) return {};
  if (!r.ok) return { erreur: r.status };
  return r.json();
}
// Voyant d'un automatisme d'après ses derniers passages GitHub (pur, testable)
export function voyant(runs) {
  const liste = runs || [];
  const enCours = liste.find((r) => r.status !== 'completed');
  const dernier = liste.find((r) => r.status === 'completed');
  if (enCours) return { etat: 'encours', texte: 'En cours…', quand: enCours.created_at };
  if (!dernier) return { etat: 'jamais', texte: 'Jamais lancé', quand: null };
  const ok = dernier.conclusion === 'success';
  return { etat: ok ? 'ok' : 'panne', texte: ok ? 'A marché' : 'En panne', quand: dernier.created_at, lien: dernier.html_url };
}
export async function etatCollecte(at, an) {
  an = Number(an);
  const [reglages, bilans, runs] = await Promise.all([
    contenuJson(at, reglagesChemin(an)).then((x) => x || { methodes: {}, ajouts: [] }),
    contenuJson(at, bilansChemin(an)).then((x) => x || {}),
    Promise.all(AUTOMATISMES.map((a) => gh(`/repos/${REPO_GH}/actions/workflows/${a.workflow}/runs?per_page=5`).catch(() => null)))
  ]);
  const automatismes = AUTOMATISMES.map((a, i) => {
    const r = runs[i];
    const v = !ghTok() ? { etat: 'inconnu', texte: 'État non lisible (clé GitHub absente)' } : !r || r.erreur ? { etat: 'inconnu', texte: 'GitHub ne répond pas' + (r && r.erreur ? ' (' + r.erreur + ')' : '') } : voyant(r.workflow_runs);
    return { ...a, ...v };
  });
  return { an, automatismes, bilans, reglages: { methodes: reglages.methodes || {}, ajouts: reglages.ajouts || [] }, peutTester: !!ghTok() };
}
// « Tester » : lance tout de suite le robot (un seul site si demandé)
export async function lancerAutomatisme(id, site) {
  const a = AUTOMATISMES.find((x) => x.id === id);
  if (!a || !a.testable) return { erreur: 'automatisme inconnu' };
  if (!ghTok()) return { erreur: 'clé GitHub absente sur le serveur' };
  const inputs = a.id === 'sites' && /^[a-z]+$/.test(String(site || '')) ? { site } : undefined;
  const r = await gh(`/repos/${REPO_GH}/actions/workflows/${a.workflow}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main', ...(inputs ? { inputs } : {}) }) });
  if (!r || r.erreur) return { erreur: 'GitHub a refusé le lancement' + (r && r.erreur ? ' (' + r.erreur + ')' : '') };
  return { ok: true };
}
// Bilan envoyé par un robot à la fin de son passage (jeton GitHub vérifié par la route)
export async function enregistrerBilanRobot(at, an, site, b) {
  if (!/^[a-z]+$/.test(String(site || ''))) return { erreur: 'site illisible' };
  const bilans = await lireJsonStrict(at, bilansChemin(an));
  bilans[site] = { quand: new Date().toISOString(), ranges: Number(b.ranges) || 0, deja: Number(b.deja) || 0, erreur: String(b.erreur || '').slice(0, 200), sansAcces: !!b.sansAcces };
  await ecrireJson(at, bilansChemin(an), bilans);
  return { ok: true };
}
// Réglages de Franck : changer la méthode d'un document, ajouter ou retirer une source
export async function modifierReglages(at, an, action, x) {
  an = Number(an);
  const r = await lireJsonStrict(at, reglagesChemin(an));
  r.methodes = r.methodes || {}; r.ajouts = r.ajouts || [];
  if (action === 'methode') {
    if (!/^[a-z]+\|[a-z0-9]+$/.test(String(x.cle || '')) || !METHODES.test(String(x.collecte || ''))) return { erreur: 'réglage illisible' };
    r.methodes[x.cle] = { collecte: x.collecte, ou: String(x.ou || '').slice(0, 120) };
  } else if (action === 'ajout') {
    const bien = BIENS.find((b) => b.id === x.bien);
    const nom = String(x.nom || '').trim().slice(0, 80), mots = String(x.mots || '').trim().slice(0, 80);
    if (!bien || !nom || !mots || !METHODES.test(String(x.collecte || '')) || !['mois', 'trimestre', 'an'].includes(x.freq)) return { erreur: 'il manque un champ' };
    r.ajouts.push({ id: 'aj' + Date.now().toString(36), bien: bien.id, nom, mots, freq: x.freq, collecte: x.collecte, ou: String(x.ou || '').slice(0, 120), le: aujourdhuiParis() });
  } else if (action === 'retirer') {
    r.ajouts = r.ajouts.filter((a) => a.id !== x.id);
    if (x.cle) delete r.methodes[x.cle];
  } else return { erreur: 'action inconnue' };
  await ecrireJson(at, reglagesChemin(an), r);
  cache = null;
  return { ok: true };
}
// Applique les réglages au catalogue (pur, testable) : méthode changée, sources ajoutées
const echappe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, (m) => '\\' + m);
export function catalogueRegle(biens, reglages) {
  const met = (reglages && reglages.methodes) || {}, aj = (reglages && reglages.ajouts) || [];
  return biens.map((b) => ({
    ...b,
    docs: [
      ...b.docs.map((d) => (met[`${b.id}|${d.id}`] ? { ...d, ...met[`${b.id}|${d.id}`], regle: true } : d)),
      ...aj.filter((a) => a.bien === b.id).map((a) => ({ id: a.id, nom: a.nom, freq: a.freq, ...(a.freq === 'mois' ? { mois: TOUS, jour: 10 } : {}), ...(a.freq === 'an' ? { limite: 12 } : {}),
        mots: new RegExp(a.mots.split(/[,;]+/).map((m) => echappe(m.trim())).filter(Boolean).join('|'), 'i'), collecte: a.collecte, ou: a.ou, ajout: true }))
    ]
  }));
}
