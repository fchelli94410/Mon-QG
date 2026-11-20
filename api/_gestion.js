// Outils de gestion FCI, Chelsy Invest et Compta perso (20/11, demande de Franck : « dans la même optique que l'outil LMNP »).
// Même moteur que l'outil LMNP : une liste fixe des documents attendus (le « catalogue »), comparée à OneDrive (lecture seule).
// Un document compte pour une période si son nom commence par AAAA-MM (règle de nommage de Franck) et contient les bons mots.
// Aucun calcul par l'IA : uniquement des règles écrites ici. Premier bloc = l'écran « Ce qui manque » ; les chiffres viendront ensuite.

import { notion, config, toItem, withRetry } from './_lib.js';
import { openRelances } from './_relances.js';
import { cases, appliquerDecisions, nonReconnus, fichiersDe, g, cheminApi, aujourdhuiParis } from './_lmnp.js';

const G = 'https://graph.microsoft.com/v1.0';
const PRO = '02 - Activités Professionnelles';
const FCI = `${PRO}/21.FCI`;
const CI = `${PRO}/22.Chelsy Invest`;
const PERSO = '03 - Finances personnelles';
const SCI = '01 - Immobilier/13.SCI & SAS';
const TOUS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

// Relevé du mois M : daté de la fin du mois, arrive début M+1 → « jour: 28 » (attendu vers le 5 du mois suivant)
// Mots communs aux deux sociétés
const BILAN = /bilan|liasse|plaquette|\b20(65|33|72)\b|comptes annuels/i;
const APPRO = /approbation|d[ée]cisions?.{0,30}associ[ée]|proc[èe]s.verbal|\bPV\b.{0,25}(AG|assembl)|assembl[ée]e g[ée]n[ée]rale|\bAGOA?\b/i;
const GREFFE = /greffe|GRF.?CERT|d[ée]p[ôo]t des comptes|certificat de d[ée]p[ôo]t/i;
const IS = /imp[ôo]t sur les soci[ée]t[ée]s|\b2572\b|solde (d.)?IS|acompte.{0,10}IS|\bIS\b.{0,10}(solde|acompte|20\d\d)/i;
const CFE = /\bcfe\b|cotisation fonci[èe]re des entreprises/i;
const FIDELIANCE = /fideliance/i;
const RBE = /\brbe\b|b[ée]n[ée]ficiaires? effectifs?/i;

// Champs d'un document (mêmes que l'outil LMNP) :
//   freq : 'mois' | 'trimestre' | 'an' (limite = mois) | 'an-1' (exercice précédent) | 'unique'
//          + apres : n° du mois de l'année suivante où arrive un document nommé avec l'année des revenus (IFU, attestations)
//   dossiers : où chercher (par défaut tous les dossiers de la société) ; fonction (an) => chemin acceptée
//   collecte : 'mail' (rangé seul par le robot du tri), 'toi' (à télécharger par Franck), 'comptable' (envoyé par Fideliance)
export const SOCIETES = {
  fci: {
    id: 'fci', nom: 'FCI', titre: 'Gestion FCI', couleur: '#1E3A8A', domaine: 'Professionnel',
    resume: 'Holding de Franck (SASU à l’impôt sur les sociétés, associé unique, comptable Fideliance)',
    attendu: /\bfci\b|chrisland/i,
    decisions: (an) => `${FCI}/217 - Bilans et impôts/Gestion FCI ${an} - décisions.json`,
    groupes: [
      {
        id: 'banque', nom: 'Banque', gestion: 'Crédit Agricole (compte courant FCI)', dossiers: [`${FCI}/215 - Banque`],
        docs: [
          { id: 'releve', nom: 'Relevé du compte courant', freq: 'mois', mois: TOUS, jour: 28, mots: /compte courant|relev[ée]/i, collecte: 'toi', ou: 'Crédit Agricole Pro (code SMS)' },
          { id: 'frais', nom: 'Relevé annuel des frais bancaires', freq: 'an', apres: 2, mots: /frais.{0,30}(bancaires|instruments|tarif)|relev[ée] annuel/i, collecte: 'toi', ou: 'Crédit Agricole Pro (documents)' }
        ]
      },
      {
        id: 'frais', nom: 'Factures et notes de frais', gestion: 'Un dossier par mois dans 214 (FRAIS AAAA/MMAA)',
        dossiers: [(an) => `${FCI}/214 - Factures fournisseurs et frais/FRAIS ${an}`],
        docs: [
          { id: 'note', nom: 'Factures et justificatifs du mois', freq: 'mois', mois: TOUS, jour: 28, mots: /./, collecte: 'toi', ou: 'factures, tickets et notes de frais du mois' },
          { id: 'free', nom: 'Box internet Free (payée par FCI depuis août 2025)', freq: 'mois', mois: TOUS, jour: 5, mots: /\bfree\b/i, collecte: 'toi', ou: 'Free (espace abonné)' },
          { id: 'navigo', nom: 'Navigo', freq: 'mois', mois: TOUS, jour: 10, mots: /navigo|iledefrance|ratp/i, collecte: 'mail', ou: 'Île-de-France Mobilités' },
          // 20/11 (Franck) : abonnements dont la facture arrive par mail ; liste complétée au fil des mails reçus
          { id: 'claude', nom: 'Abonnement Claude (Anthropic)', freq: 'mois', mois: TOUS, jour: 14, mots: /anthropic|\bclaude\b/i, collecte: 'mail', ou: 'reçu Anthropic par mail' },
          { id: 'openai', nom: 'Abonnement ChatGPT (OpenAI)', freq: 'mois', mois: TOUS, jour: 28, mots: /openai|chatgpt/i, collecte: 'mail', ou: 'reçu OpenAI ou PayPal par mail' },
          { id: 'ovh', nom: 'Nom de domaine OVH', freq: 'mois', mois: TOUS, jour: 5, mots: /\bovh\b/i, collecte: 'mail', ou: 'facture OVH par mail' },
          { id: 'microsoft', nom: 'Microsoft 365', freq: 'an', limite: 3, mots: /microsoft/i, collecte: 'mail', ou: 'facture Microsoft par mail' },
          { id: 'hostinger', nom: 'Hébergement Hostinger (site et mail FCI)', freq: 'an', limite: 5, mots: /hostinger/i, collecte: 'mail', ou: 'facture Hostinger ou PayPal par mail' },
          { id: 'fideliance', nom: 'Facture d’honoraires Fideliance', freq: 'an', limite: 6, mots: FIDELIANCE, collecte: 'mail', ou: 'Fideliance' }
        ]
      },
      {
        id: 'comptes', nom: 'Comptes annuels et impôts', gestion: 'Exercice du 1er janvier au 31 décembre',
        dossiers: [`${FCI}/217 - Bilans et impôts`, `${FCI}/211 - Juridique`],
        docs: [
          { id: 'bilan', nom: 'Bilan et liasse de l’exercice précédent', freq: 'an-1', limite: 5, mots: BILAN, collecte: 'comptable', ou: 'Fideliance (liasse due mi-mai)' },
          { id: 'fec', nom: 'Fichier des écritures comptables (FEC)', freq: 'an-1', limite: 6, mots: /\bfec\b|[ée]critures comptables/i, collecte: 'comptable', ou: 'Fideliance' },
          { id: 'appro', nom: 'Décisions de l’associé unique (approbation des comptes)', freq: 'an', limite: 6, mots: APPRO, collecte: 'comptable', ou: 'Fideliance (avant le 30 juin)' },
          { id: 'greffe', nom: 'Dépôt des comptes au greffe', freq: 'an', limite: 7, mots: GREFFE, collecte: 'comptable', ou: 'Fideliance (dans le mois après l’approbation)' },
          { id: 'is', nom: 'Impôt sur les sociétés (solde et acomptes)', freq: 'an', limite: 5, mots: IS, collecte: 'toi', ou: 'impots.gouv (espace professionnel)' },
          { id: 'cfe', nom: 'Avis de CFE', freq: 'an', limite: 12, mots: CFE, collecte: 'toi', ou: 'impots.gouv (espace professionnel)' }
        ]
      },
      {
        id: 'juridique', nom: 'Juridique (une fois)', gestion: 'Documents à garder tant que la société existe', dossiers: [`${FCI}/211 - Juridique`],
        docs: [
          { id: 'statuts', nom: 'Statuts à jour', freq: 'unique', mots: /statuts/i, collecte: 'toi', ou: 'greffe ou Fideliance' },
          { id: 'kbis', nom: 'Extrait Kbis', freq: 'unique', mots: /kbis/i, collecte: 'toi', ou: 'infogreffe.fr ou monidenum (gratuit pour le dirigeant)' },
          { id: 'rbe', nom: 'Déclaration des bénéficiaires effectifs', freq: 'unique', mots: RBE, collecte: 'comptable', ou: 'Fideliance' },
          { id: 'convention', nom: 'Convention de location du bureau à Saint-Maurice', freq: 'unique', mots: /convention|pr[êe]t [àa] usage/i, collecte: 'toi', ou: 'toi (2013 + avenants)' }
        ]
      }
    ]
  },
  chelsy: {
    id: 'chelsy', nom: 'Chelsy Invest', titre: 'Gestion Chelsy Invest', couleur: '#7C2D12', domaine: 'Immobilier',
    resume: 'Société civile à l’impôt sur les sociétés : parts des SCI Les 3M, Les Freeriders et Le Trident (comptable Fideliance)',
    attendu: /chelsy|\bCI\b(?= )|les ?3 ?m\b|freeriders|trident/i,
    decisions: (an) => `${CI}/223 - Bilans et impôts/Gestion Chelsy Invest ${an} - décisions.json`,
    groupes: [
      {
        id: 'banque', nom: 'Banque', gestion: 'Crédit Agricole (compte courant, compte excédent, dépôt à terme)', dossiers: [`${CI}/222 - Banque`],
        docs: [
          { id: 'releve', nom: 'Relevé du compte courant', freq: 'mois', mois: TOUS, jour: 28, mots: /compte courant/i, collecte: 'toi', ou: 'Crédit Agricole Pro (code SMS)' },
          { id: 'frais', nom: 'E-relevé des frais bancaires', freq: 'mois', mois: TOUS, jour: 28, mots: /e.relev[ée]|frais bancaires/i, collecte: 'toi', ou: 'Crédit Agricole Pro (documents)' },
          { id: 'excedent', nom: 'Relevé du compte excédent', freq: 'trimestre', mots: /exc[ée]dent/i, collecte: 'toi', ou: 'Crédit Agricole Pro' },
          { id: 'dat', nom: 'Relevé du dépôt à terme', freq: 'an', limite: 12, mots: /\bDAT\b|d[ée]p[ôo]t [àa] terme|compte [àa] terme/i, collecte: 'toi', ou: 'Crédit Agricole Pro' },
          { id: 'ifu', nom: 'IFU (revenus de placement de l’année)', freq: 'an', apres: 3, mots: /\bifu\b|imprim[ée] fiscal unique|revenus mobiliers/i, collecte: 'toi', ou: 'Crédit Agricole Pro (février-mars)' },
          { id: 'epargne', nom: 'Relevé annuel épargne professionnelle', freq: 'an', apres: 3, mots: /[ée]pargne professionnelle/i, collecte: 'toi', ou: 'Crédit Agricole Pro' }
        ]
      },
      {
        id: 'sci', sansClasser: true, nom: 'Les SCI détenues', gestion: 'Comptes de l’exercice précédent, envoyés par Fideliance',
        dossiers: [`${CI}/223 - Bilans et impôts`, `${SCI}/133.Les3M (SAS)/Administratif`, `${SCI}/134.Freeriders (SCI)/Administratif`, `${SCI}/137.LeTrident (SCI)/Administratif`],
        docs: [
          { id: 'les3m', nom: 'Les 3M : bilan (plaquette)', freq: 'an-1', limite: 7, mots: /les ?3 ?m.{0,40}(plaquette|bilan|comptes|ag)|(plaquette|bilan|comptes).{0,40}les ?3 ?m/i, collecte: 'comptable', ou: 'Fideliance' },
          { id: 'cc3m', nom: 'Les 3M : compte courant de Chelsy Invest', freq: 'an-1', limite: 7, mots: /compte courant.{0,30}chelsy|\bcc\b.{0,10}chelsy/i, collecte: 'comptable', ou: 'Fideliance' },
          { id: 'freeriders', nom: 'Les Freeriders : bilan (plaquette)', freq: 'an-1', limite: 7, mots: /freeriders/i, collecte: 'comptable', ou: 'Fideliance' },
          { id: 'trident', nom: 'Le Trident : bilan (plaquette)', freq: 'an-1', limite: 7, mots: /trident/i, collecte: 'comptable', ou: 'Fideliance' },
          // 20/11 (relecture du bilan 2025) : le bilan compte aussi les avances aux SCI Le Trident (5 035 €) et Les Freeriders (8 958 €)
          { id: 'ccfreeriders', nom: 'Les Freeriders : compte courant de Chelsy Invest', freq: 'an-1', limite: 7, mots: /freeriders.{0,40}compte courant|compte courant.{0,40}freeriders/i, collecte: 'comptable', ou: 'Fideliance' },
          { id: 'cctrident', nom: 'Le Trident : compte courant de Chelsy Invest', freq: 'an-1', limite: 7, mots: /trident.{0,40}compte courant|compte courant.{0,40}trident/i, collecte: 'comptable', ou: 'Fideliance' }
        ]
      },
      {
        id: 'comptes', nom: 'Comptes annuels et impôts', gestion: 'Exercice du 1er janvier au 31 décembre',
        dossiers: [`${CI}/223 - Bilans et impôts`, `${CI}/221 - Juridique`, `${CI}/224 - Factures et frais`],
        docs: [
          { id: 'bilan', nom: 'Bilan et liasse de l’exercice précédent', freq: 'an-1', limite: 5, mots: /bilan|liasse|plaquette|\b20(65|33)\b|comptes annuels/i, collecte: 'comptable', ou: 'Fideliance (liasse due mi-mai)' },
          { id: 'appro', nom: 'PV d’assemblée générale (approbation des comptes)', freq: 'an', limite: 6, mots: APPRO, collecte: 'comptable', ou: 'Fideliance (avant le 30 juin)' },
          { id: 'affectation', nom: 'Décision d’affectation du résultat', freq: 'an', limite: 6, mots: /affectation du r[ée]sultat/i, collecte: 'comptable', ou: 'Fideliance' },
          { id: 'is', nom: 'Impôt sur les sociétés (solde et acomptes)', freq: 'an', limite: 5, mots: IS, collecte: 'toi', ou: 'impots.gouv (espace professionnel)' },
          { id: 'cfe', nom: 'Avis de CFE', freq: 'an', limite: 12, mots: CFE, collecte: 'toi', ou: 'impots.gouv (espace professionnel)' },
          { id: 'fideliance', nom: 'Factures d’honoraires Fideliance (bilan et AG)', freq: 'an', limite: 6, mots: FIDELIANCE, collecte: 'mail', ou: 'Fideliance' },
          // 20/11 (relecture du bilan 2025) : le don de 1 000 € donne 600 € de réduction mécénat → le reçu fiscal est obligatoire
          { id: 'recudon', nom: 'Reçu fiscal du don (réduction mécénat)', freq: 'an', limite: 12, mots: /re[çc]u fiscal|re[çc]u.{0,20}don|cerfa.{0,10}11580|saint.?amour/i, collecte: 'toi', ou: 'association bénéficiaire (Saint-Amour)' },
          { id: 'droits', nom: 'Justificatif des droits d’enregistrement (240 € en 2025)', freq: 'an', limite: 12, mots: /droits? d.enregistrement|enregistrement/i, collecte: 'toi', ou: 'impots.gouv (espace professionnel) ou Fideliance' }
        ]
      },
      {
        id: 'juridique', nom: 'Juridique (une fois)', gestion: 'Documents à garder tant que la société existe', dossiers: [`${CI}/221 - Juridique`],
        docs: [
          { id: 'statuts', nom: 'Statuts à jour', freq: 'unique', mots: /statuts/i, collecte: 'toi', ou: 'greffe ou Fideliance' },
          { id: 'rbe', nom: 'Déclaration des bénéficiaires effectifs', freq: 'unique', mots: RBE, collecte: 'comptable', ou: 'Fideliance' },
          { id: 'cession', nom: 'Actes de cession de parts (Chrisland, FCI, Krisscorp)', freq: 'unique', mots: /cession de parts|cession.{0,20}parts/i, collecte: 'comptable', ou: 'Fideliance' },
          { id: 'convention', nom: 'Convention de location du bureau à Saint-Maurice', freq: 'unique', mots: /convention|pr[êe]t [àa] usage/i, collecte: 'toi', ou: 'toi (2013 + avenants)' }
        ]
      }
    ]
  },
  perso: {
    id: 'perso', nom: 'Compta perso', titre: 'Compta et impôts perso', couleur: '#5B21B6', domaine: 'Personnel',
    resume: 'Impôt sur le revenu du foyer : déclaration de mai, avis d’août, justificatifs reçus en début d’année',
    attendu: /imp[ôo]ts? (sur le revenu|perso)|\bIR\b|d[ée]claration de revenus|\bifu\b|ag2r|\bper\b|pinel|madelin|pr[ée]l[èe]vement [àa] la source/i,
    decisions: (an) => `${PERSO}/31 - Impôts/Gestion perso ${an} - décisions.json`,
    // « Revenus AAAA » = justificatifs des revenus de l'année ; l'avis et la déclaration de l'année sont dans « Revenus AAAA-1 » et dans « Déclarations et avis »
    groupes: [
      {
        id: 'declaration', nom: 'Déclaration et avis de l’année', gestion: 'Déclaration en mai (revenus de l’an passé), avis en août',
        dossiers: [`${PERSO}/31 - Impôts/Déclarations et avis IR 2021-2026`, (an) => `${PERSO}/31 - Impôts/Revenus ${an - 1}`, (an) => `${PERSO}/31 - Impôts/Revenus ${an}`],
        docs: [
          { id: 'avance', nom: 'Avance de janvier (réductions et crédits d’impôt)', freq: 'an', limite: 2, mots: /avance de r[ée]ductions|avance.{0,20}cr[ée]dits? d.imp[ôo]t/i, collecte: 'toi', ou: 'impots.gouv (messagerie)' },
          { id: 'decla', nom: 'Déclaration de revenus (copie et accusé de réception)', freq: 'an', limite: 6, mots: /d[ée]claration.{0,20}revenus|\b2042\b|accus[ée] de r[ée]ception/i, collecte: 'toi', ou: 'impots.gouv (Mes documents)' },
          { id: 'avis', nom: 'Avis d’impôt sur le revenu', freq: 'an', limite: 9, mots: /avis.{0,25}imp[ôo]t|avis d.imposition/i, collecte: 'toi', ou: 'impots.gouv (Mes documents, fin juillet)' }
        ]
      },
      {
        id: 'justificatifs', nom: 'Justificatifs des revenus de l’année', gestion: 'Reçus en début d’année suivante, pour la déclaration de mai', sansClasser: true,
        // 20/11 : la taxe foncière de Montévrain (studio + F2 + parking) est rangée avec le bien, pas dans « Revenus AAAA »
        dossiers: [(an) => `${PERSO}/31 - Impôts/Revenus ${an}`, (an) => `${PERSO}/31 - Impôts/Revenus ${an + 1}`, '01 - Immobilier/11.LMNP/114-Montévrain - Studio FM/5 - Commun studio + F2/3 - Taxe foncière et assurance'],
        docs: [
          { id: 'ifu', nom: 'IFU des banques et de la bourse', freq: 'an', apres: 3, mots: /\bifu\b|imprim[ée] fiscal unique|revenus mobiliers/i, collecte: 'toi', ou: 'chaque banque (février-mars)' },
          { id: 'cessions', nom: 'Relevé annuel des cessions (plus-values bourse)', freq: 'an', apres: 3, mots: /cessions?.{0,20}valeurs|plus.values|instruments financiers/i, collecte: 'toi', ou: 'banque ou courtier' },
          { id: 'per', nom: 'Attestation fiscale PER / retraite AG2R', freq: 'an', apres: 3, mots: /ag2r|\bper\b|madelin|[ée]pargne retraite/i, collecte: 'toi', ou: 'AG2R La Mondiale (espace client)' },
          { id: 'pinel', nom: 'Justificatifs Pinel (loyers et charges du bien)', freq: 'an', apres: 3, mots: /pinel/i, collecte: 'toi', ou: 'gestionnaire du bien Pinel' },
          { id: 'francetravail', nom: 'Attestation fiscale France Travail', freq: 'an', apres: 3, mots: /france ?travail|p[ôo]le emploi/i, collecte: 'toi', ou: 'francetravail.fr (Mes attestations)' },
          { id: 'interetslcl', nom: 'Attestation des intérêts du prêt LCL (Montévrain)', freq: 'an', apres: 3, mots: /int[ée]r[êe]ts.{0,40}(pr[êe]t|immobilier)|RELEVEANNUELDINTERETS/i, collecte: 'toi', ou: 'LCL (espace client, documents, février)' },
          { id: 'recapbaltard', nom: 'Récapitulatif annuel de gérance Baltard (F2 Pinel)', freq: 'an', apres: 3, mots: /baltard|r[ée]capitulatif annuel|\bcrg\b.{0,20}annuel/i, collecte: 'toi', ou: 'Immo Baltard (à demander à Karine Lerman)' },
          // 20/11 (relecture de la déclaration 2025) : chaque case remplie doit avoir son justificatif
          { id: 'tfmontevrain', nom: 'Taxe foncière Montévrain (F2 et parking, revenus fonciers)', freq: 'an', limite: 12, mots: /taxe fonci[èe]re.{0,40}mont[ée]vrain|mont[ée]vrain.{0,40}taxe fonci[èe]re|\bMTV\b.{0,10}taxe fonci[èe]re/i, collecte: 'toi', ou: 'impots.gouv (espace particulier, avis de taxe foncière)' },
          { id: 'copromontevrain', nom: 'Relevé annuel des charges de copropriété Montévrain', freq: 'an', apres: 6, mots: /r[ée]capitulatif de charges|charges? de copro.{0,40}mont[ée]vrain|mont[ée]vrain.{0,40}charges? de copro|matera|\basl\b/i, collecte: 'toi', ou: 'syndic ASL Immobilier (avant : Matera)' },
          { id: 'gerant', nom: 'Montant du revenu de gérant FCI et de la CSG déductible (cases 1GB et 6DE)', freq: 'an', apres: 4, mots: /2042.?c.?pro|revenus? (de|du) g[ée]rant|r[ée]mun[ée]ration.{0,20}g[ée]rant/i, collecte: 'comptable', ou: 'Fideliance (avec le bilan FCI)' },
          { id: 'etranger', nom: 'Relevés annuels des comptes à l’étranger (Binance, bunq) pour le formulaire 3916', freq: 'an', apres: 4, mots: /binance|bunq|\b3916\b/i, collecte: 'toi', ou: 'Binance et bunq (relevé annuel ou attestation)' },
          { id: 'plateformes', nom: 'Récapitulatifs annuels des plateformes (Airbnb, Booking) pour la rubrique économie collaborative', freq: 'an', apres: 2, mots: /airbnb.{0,40}(annuel|r[ée]capitulatif|rapport)|booking.{0,40}(annuel|r[ée]capitulatif)|(annuel|rapport).{0,30}(airbnb|booking)/i, collecte: 'toi', ou: 'Airbnb et Booking (espace hôte, janvier)' }
        ]
      }
    ]
  }
};

// ---------- Règles (pures, testables) ----------
const p2 = (n) => String(n).padStart(2, '0');
const finMois = (an, m) => `${an}-${p2(m)}-${p2(new Date(Date.UTC(an, m, 0)).getUTCDate())}`;
// Cases d'un document : moteur LMNP, plus « apres » (document nommé avec l'année des revenus mais reçu l'année suivante)
export function casesGestion(doc, fichiers, an, auj) {
  if (!doc.apres) return cases(doc, fichiers, an, auj);
  const limite = finMois(an + 1, doc.apres);
  const cs = cases({ ...doc, limite: 12 }, fichiers, an, auj);
  return cs.map((c) => (c.etat === 'ok' ? { ...c, libelle: `revenus ${an}` } : { ...c, libelle: `revenus ${an}`, limite, etat: auj <= limite ? 'a_venir' : 'manque' }));
}
export const cheminsGroupe = (gr, an) => gr.dossiers.map((d) => (typeof d === 'function' ? d(an) : d));
// Décision de Franck sur un document manquant (doc|<groupe>|<doc>|<période>) ou un fichier non reconnu (fic|<id>)
export function decisionGestionValide(cle, decision) {
  cle = String(cle || ''); decision = String(decision || '');
  // 20/11 : « depose » (mis dans A TRAITER) depuis le mode « On en est où ? », comme l'outil LMNP
  if (/^doc\|[a-z]+\|[a-z0-9]+\|[\w-]+$/i.test(cle)) return /^(sansobjet|introuvable|depose)$/.test(decision);
  if (/^fic\|[\w!.-]{4,200}$/.test(cle)) return /^(ignore|[a-z]+\|[a-z0-9]+)$/i.test(decision);
  return false;
}
// État d'une société à partir des fichiers déjà lus (pur, testable) : lus = Map(chemin → { fichiers, absent })
export function etatDepuisFichiers(soc, lus, an, auj, decisions = {}) {
  const groupes = soc.groupes.map((gr) => {
    const chemins = cheminsGroupe(gr, an);
    const classe = (f) => { const v = decisions[`fic|${f.id}`]; return v && v.startsWith(gr.id + '|') ? { ...f, pour: v.slice(gr.id.length + 1) } : f; };
    const vus = new Set();
    const fichiers = chemins.flatMap((c) => (lus.get(c) || {}).fichiers || []).filter((f) => !f.id || (!vus.has(f.id) && vus.add(f.id))).map(classe);
    const docs = gr.docs.map((doc) => {
      const cs = appliquerDecisions(gr.id, doc, casesGestion(doc, fichiers, an, auj), decisions, auj);
      return { id: doc.id, nom: doc.nom, freq: doc.apres ? 'an+1' : doc.freq, collecte: doc.collecte, ou: doc.ou || '', cases: cs };
    });
    const compte = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0 };
    for (const d of docs) for (const c of d.cases) compte[c.etat]++;
    // « À classer » : seulement là où chaque fichier doit être un document précis (pas le dossier des factures du mois)
    const aClasser = gr.sansClasser || gr.docs.some((d) => String(d.mots) === '/./') ? [] : nonReconnus(gr.docs, fichiers, an, decisions);
    return { id: gr.id, nom: gr.nom, gestion: gr.gestion, docs, compte, dossiersAbsents: chemins.filter((c) => (lus.get(c) || {}).absent), aClasser };
  });
  const total = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0, a_classer: 0 };
  for (const gr of groupes) { for (const k of Object.keys(gr.compte)) total[k] += gr.compte[k]; total.a_classer += gr.aClasser.length; }
  return { societe: soc.id, nom: soc.nom, titre: soc.titre, resume: soc.resume, couleur: soc.couleur, an, aujourdhui: auj, total, groupes };
}

// ---------- OneDrive ----------
async function contenuJson(at, chemin) { try { return await g(at, cheminApi(chemin) + ':/content'); } catch (e) { if (e.reconnect) throw e; return null; } }

// Tâches et relances Mon QG ouvertes qui attendent un document de cette société (l'outil ne dépend pas de la mémoire de Claude)
const DOC_ATTENDU = /attestation|facture|relev[ée]|\bavis\b|bilan|liasse|\bfec\b|\bpv\b|proc[èe]s.verbal|contrat|justificatif|certificat|kbis|statuts|\bifu\b|d[ée]claration|documents?/i;
async function attendusMonQG(soc) {
  const sortie = [];
  try {
    const d = await withRetry(() => notion(`data_sources/${config().dataSource}/query`, 'POST', {
      page_size: 100, filter: { and: [{ property: 'Archivé', checkbox: { equals: false } }, { property: 'Type', select: { equals: 'Tâche' } }] }
    }));
    for (const t of (d.results || []).map(toItem)) {
      const texte = `${t.title} ${t.detail || ''}`;
      if (soc.attendu.test(texte) && DOC_ATTENDU.test(texte) && !/lmnp/i.test(texte)) sortie.push({ titre: t.title, source: 'Tâche Mon QG', date: t.date ? String(t.date.start).slice(0, 10) : null, lien: t.url });
    }
  } catch (e) { sortie.push({ titre: 'Tâches Mon QG illisibles : ' + e.message, source: 'erreur' }); }
  try {
    for (const r of await openRelances()) {
      const texte = `${r.dossier} ${r.contact || ''} ${r.projet || ''} ${r.notes || ''}`;
      if (soc.attendu.test(texte) && DOC_ATTENDU.test(texte)) sortie.push({ titre: r.dossier, source: `Relance (${r.contact || '?'})`, date: r.prochaine_relance, lien: r.lien });
    }
  } catch (e) { sortie.push({ titre: 'Relances Mon QG illisibles : ' + e.message, source: 'erreur' }); }
  return sortie;
}

const caches = new Map(); // société|an → { t, data }
export async function etatGestion(at, { societe, an, frais = false } = {}) {
  const soc = SOCIETES[societe];
  if (!soc) return { erreur: 'société inconnue' };
  const auj = aujourdhuiParis();
  an = Number(an) || Number(auj.slice(0, 4));
  const cle = `${soc.id}|${an}`;
  const c = caches.get(cle);
  if (!frais && c && Date.now() - c.t < 5 * 60000) return { ...c.data, depuisCache: true };
  const chemins = [...new Set(soc.groupes.flatMap((gr) => cheminsGroupe(gr, an)))];
  const lus = new Map();
  for (let i = 0; i < chemins.length; i += 4) {
    const lot = chemins.slice(i, i + 4);
    const r = await Promise.all(lot.map((ch) => fichiersDe(at, ch).catch((e) => { if (e.reconnect) throw e; return { fichiers: [], erreur: e.message }; })));
    lot.forEach((ch, k) => lus.set(ch, r[k]));
  }
  const [decisions, attendus] = await Promise.all([contenuJson(at, soc.decisions(an)).then((d) => d || {}), attendusMonQG(soc)]);
  const data = { ...etatDepuisFichiers(soc, lus, an, auj, decisions), maj: new Date().toISOString(), attendus };
  caches.set(cle, { t: Date.now(), data });
  return data;
}
export async function deciderGestion(at, societe, an, cle, decision) {
  const soc = SOCIETES[societe];
  an = Number(an);
  if (!soc || !an || !decisionGestionValide(cle, decision)) return { erreur: 'décision illisible' };
  const chemin = soc.decisions(an);
  const decisions = (await contenuJson(at, chemin)) || {};
  decisions[cle] = decision === 'depose' ? `depose|${aujourdhuiParis()}` : decision;
  const r = await fetch(`${G}${cheminApi(chemin)}:/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify(decisions) });
  if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')');
  caches.delete(`${soc.id}|${an}`);
  return { ok: true };
}
