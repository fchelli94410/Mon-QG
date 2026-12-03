// Outils de gestion FCI, Chelsy Invest et Compta perso (20/11, demande de Franck : « dans la même optique que l'outil LMNP »).
// Même moteur que l'outil LMNP : une liste fixe des documents attendus (le « catalogue »), comparée à OneDrive (lecture seule).
// Un document compte pour une période si son nom commence par AAAA-MM (règle de nommage de Franck) et contient les bons mots.
// Aucun calcul par l'IA : uniquement des règles écrites ici. Premier bloc = l'écran « Ce qui manque » ; les chiffres viendront ensuite.

import { notion, config, toItem, withRetry } from './_lib.js';
import { openRelances } from './_relances.js';
import { autocontroleGestion } from './_autocontrole.js';
import { cases, appliquerDecisions, nonReconnus, fichiersDe, g, cheminApi, aujourdhuiParis, dateDuNom, anValide, lireJsonStrict, EXCLU, trouverAilleurs, marquerAilleurs } from './_lmnp.js';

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
// 20/11 (audit) : un Kbis du greffe n'est pas le dépôt des comptes ; 20/11 (contre-audit) : mais un certificat de dépôt des comptes
// qui cite aussi le Kbis l'est (le dépôt domine le nom). « Greffe » seul ne suffit que si le nom ne parle pas de Kbis.
const GREFFE = /GRF.?CERT|d[ée]p[ôo]t des comptes|certificat de d[ée]p[ôo]t|^(?!.*kbis).*greffe/i;
const IS = /imp[ôo]t sur les soci[ée]t[ée]s|\b2572\b|solde (d.)?IS|acompte.{0,10}IS|\bIS\b.{0,10}(solde|acompte|20\d\d)/i;
const CFE = /\bcfe\b|cotisation fonci[èe]re des entreprises/i;
const FIDELIANCE = /fideliance/i;
// 20/11 (contre-audit) : relevé du mois et relevé annuel des frais : le premier mot du nom décide
// (« Relevé compte courant - frais bancaires inclus » = relevé du mois ; « Frais bancaires 2025 » ou « Relevé annuel des frais » = frais)
const RELEVE_FCI = /^(?!.*relev[ée] annuel)(?!.*(?:titres|portefeuille))(?:(?!frais bancaires).)*(?:compte courant|relev[ée])/i;
const FRAIS_FCI = /relev[ée] annuel|^(?:(?!compte courant|relev[ée]).)*frais.{0,30}(?:bancaires|instruments|tarif)/i;
const RBE = /\brbe\b|b[ée]n[ée]ficiaires? effectifs?/i;
// 20/11 (audit) : le dossier 223 de Chelsy Invest contient aussi les bilans et comptes courants des SCI :
// un nom qui cite une SCI ne vaut jamais pour un document propre à Chelsy Invest
// Dans un dossier Juridique, une décision ne vaut approbation que si elle parle des comptes (pas une modification des statuts)
const COMPTES_JURIDIQUE = /approbation|approuv|comptes (?:annuels|de l.exercice|clos|20\d\d)|affectation (du )?r[ée]sultat|\bAGOA?\b|\bAG annuelle|assembl[ée]e g[ée]n[ée]rale (?:ordinaire|annuelle)|d[ée]cisions?.{0,30}exercice 20\d\d/i;
const DEPOT_JURIDIQUE = /d[ée]p[ôo]t (?:des )?comptes|comptes (?:annuels|20\d\d)|GRF.?CERT|certificat de d[ée]p[ôo]t/i;
// 20/11 (contre-audit) : avis d'impôt et attestation AG2R : celui qui vient en premier dans le nom décide
// (« Avis d'impôt 2026 - attestation AG2R jointe » = avis ; « Ag2r - … - Avis d'imposition » = PER, cas de tests/gestion.mjs)
const AVIS_IR = /^(?:(?!ag2r).)*(?:avis.{0,25}imp[ôo]t|avis d.imposition)/i;
const PER_AG2R = /^(?:(?!avis.{0,25}imp[ôo]t|avis d.imposition).)*(?:ag2r|\bper\b|madelin|[ée]pargne retraite)/i;
const sansSCI = (re) => new RegExp(`^(?!.*(?:les ?3 ?m\\b|free ?riders|trident)).*(?:${re.source})`, re.flags);

// 26/11 (Franck) : sociétés où il a des intérêts, suivies en CONTRÔLE seulement (comptes faits par l'expert-comptable,
// Franck ne s'en occupe pas) : chaque année le bilan, le PV d'AG et le solde du compte courant (le sien ou celui de Chelsy).
const PARTICIPATIONS = [
  ['othenys', 'Othenys', 'SAS', '131.Othenys (SAS)', 'othenys'],
  ['sleepingparis', 'SleepingParis', 'SAS', '132.SleepingParis (SAS)', 'sleeping ?paris'],
  ['les3m', 'Les 3M', 'SAS', '133.Les3M (SAS)', 'les ?3 ?m\\b|les trois m\\b'],
  ['freeriders', 'Freeriders', 'SCI', '134.Freeriders (SCI)', 'free ?riders'],
  ['boostinvest', 'Boost Invest', 'SCI', '135.BoostInvest (SCI)', 'boost ?invest'],
  ['les5fantastiques', 'Les 5 Fantastiques', 'SAS', '136.Les5Fantastiques (SAS)', '5 ?fantastiques|cinq fantastiques'],
  ['letrident', 'Le Trident', 'SCI', '137.LeTrident (SCI)', 'trident']
];
const avecNom = (nom, re) => new RegExp(`^(?=.*(?:${nom}))(?=.*(?:${re.source}))`, 'i');
const groupeControle = ([id, nom, forme, dossier, motif]) => ({
  id, nom: `${nom} (${forme})`, gestion: 'Contrôle : comptes faits par l’expert-comptable', sansClasser: true,
  dossiers: [`${SCI}/${dossier}`, `${SCI}/${dossier}/Administratif`],
  docs: [
    { id: 'bilan', nom: 'Bilan et liasse de l’exercice', freq: 'an-1', limite: 7, mots: avecNom(motif, BILAN), collecte: 'comptable', ou: 'expert-comptable de la société' },
    { id: 'appro', nom: 'PV d’AG (approbation des comptes)', freq: 'an', cloture: true, limite: 7, mots: avecNom(motif, APPRO), collecte: 'comptable', ou: 'expert-comptable de la société' },
    { id: 'cc', nom: 'Solde du compte courant (le tien ou celui de Chelsy)', freq: 'an-1', limite: 7, mots: avecNom(motif, /compte courant|\bcca?\b/i), collecte: 'comptable', ou: 'expert-comptable (grand livre ou attestation de solde)' }
  ]
});

// Champs d'un document (mêmes que l'outil LMNP) :
//   freq : 'mois' | 'trimestre' | 'an' (limite = mois) | 'an-1' (exercice précédent) | 'unique'
//          + apres : n° du mois de l'année suivante où arrive un document nommé avec l'année des revenus (IFU, attestations)
//   dossiers : où chercher (par défaut tous les dossiers de la société) ; fonction (an) => chemin acceptée
//   collecte : 'mail' (rangé seul par le robot du tri), 'toi' (à télécharger par Franck), 'comptable' (envoyé par Fideliance)
export const SOCIETES = {
  participations: {
    id: 'participations', nom: 'Sociétés (contrôle)', titre: 'Contrôle des sociétés', couleur: '#475569', domaine: 'Immobilier',
    resume: 'Sociétés où Franck a des intérêts : comptes faits par l’expert-comptable, ici seulement le contrôle (bilan, PV d’AG, compte courant)',
    attendu: new RegExp(PARTICIPATIONS.map((p) => p[4]).join('|'), 'i'),
    decisions: (an) => `${SCI}/999.Comptabilité et Fiscalité/Contrôle des sociétés ${an} - décisions.json`,
    groupes: PARTICIPATIONS.map(groupeControle)
  },
  fci: {
    id: 'fci', nom: 'FCI', titre: 'Gestion FCI', couleur: '#1E3A8A', domaine: 'Professionnel',
    resume: 'Holding de Franck (SARL à associé unique, à l’impôt sur les sociétés, gérant majoritaire indépendant, comptable Fideliance)',
    attendu: /\bfci\b|chrisland/i,
    decisions: (an) => `${FCI}/217 - Bilans et impôts/Gestion FCI ${an} - décisions.json`,
    groupes: [
      {
        id: 'banque', nom: 'Banque', gestion: 'Crédit Agricole (compte courant FCI)', dossiers: [`${FCI}/215 - Banque`],
        docs: [
          { id: 'releve', nom: 'Relevé du compte courant', freq: 'mois', mois: TOUS, jour: 28, mots: RELEVE_FCI, collecte: 'toi', ou: 'Crédit Agricole Pro (code SMS)' },
          { id: 'frais', nom: 'Relevé annuel des frais bancaires', freq: 'an', apres: 2, mots: FRAIS_FCI, collecte: 'toi', ou: 'Crédit Agricole Pro (documents)' },
          // 26/11 : compte-titres de FCI (achats et ventes passés en comptabilité, plus-values à l'IS) : déjà récupérés, désormais suivis
          { id: 'titres', nom: 'Historique des opérations du compte-titres (avis d’opéré)', freq: 'an', apres: 2, mots: /historique des op[ée]rations|avis (d.)?op[ée]r/i, collecte: 'toi', ou: 'Crédit Agricole Pro (compte-titres, documents)' },
          { id: 'portefeuille', nom: 'Relevé du portefeuille titres au 31 décembre', freq: 'an', apres: 2, mots: /portefeuille/i, collecte: 'toi', ou: 'Crédit Agricole Pro (compte-titres)' },
          { id: 'ifu', nom: 'IFU (dividendes et cessions de l’année)', freq: 'an', apres: 3, mots: /\bifu\b|imprim[ée] fiscal unique/i, collecte: 'toi', ou: 'Crédit Agricole Pro (février-mars)' }
        ]
      },
      {
        id: 'frais', nom: 'Factures et notes de frais', gestion: 'Un dossier par mois dans 214 (FRAIS AAAA/MMAA)',
        dossiers: [(an) => `${FCI}/214 - Factures fournisseurs et frais/FRAIS ${an}`],
        docs: [
          { id: 'note', nom: 'Factures et justificatifs du mois', freq: 'mois', mois: TOUS, jour: 28, mots: /./, collecte: 'toi', ou: 'factures, tickets et notes de frais du mois' },
          // 25/11 : en 2025, ces factures sont dans les justificatifs du mois (notes de frais scannées), exercice clos et vérifié avec Fideliance
          { id: 'free', nom: 'Box internet Free (payée par FCI depuis août 2025)', freq: 'mois', mois: TOUS, jour: 5, mots: /\bfree\b(?![ -]?mobile)/i, collecte: 'toi', ou: 'Free (espace abonné)', parAn: { 2025: { absent: true } } },
          { id: 'navigo', nom: 'Navigo', freq: 'mois', mois: TOUS, jour: 10, activite: true, mots: /navigo|iledefrance|ratp/i, collecte: 'mail', ou: 'Île-de-France Mobilités (seulement les mois où tu en achètes)', parAn: { 2025: { absent: true } } },
          // 20/11 (Franck) : abonnements dont la facture arrive par mail ; liste complétée au fil des mails reçus
          { id: 'claude', nom: 'Abonnement Claude (Anthropic)', freq: 'mois', mois: TOUS, jour: 14, mots: /anthropic|claude\.ai|abonnement claude|(?<![\w-])claude (?:pro|max|team)\b|re[çc]u claude\b|(?:^|\s)-\s*claude\s*-/i, collecte: 'mail', ou: 'reçu Anthropic par mail (abonnement depuis août 2026)', parAn: { 2025: { absent: true }, 2026: { mois: [8, 9, 10, 11, 12] } } },
          { id: 'openai', nom: 'Abonnement ChatGPT (OpenAI)', freq: 'mois', mois: TOUS, jour: 28, mots: /openai|chatgpt/i, collecte: 'mail', ou: 'reçu OpenAI ou PayPal par mail', activite: true, parAn: { 2025: { absent: true } } },
          { id: 'ovh', nom: 'Nom de domaine OVH', freq: 'an', limite: 12, mots: /\bovh\b/i, collecte: 'mail', ou: 'facture OVH par mail', parAn: { 2025: { absent: true } } },
          { id: 'microsoft', nom: 'Microsoft 365', freq: 'an', limite: 11, mots: /^(?!.*(?:\bstore\b|xbox|surface|minecraft|rewards|famille|family|game ?pass)).*(?:microsoft 365|office 365|microsoft office|\bm365\b|microsoft\b.*\bfci\b)/i, collecte: 'mail', ou: 'facture Microsoft par mail' },
          { id: 'hostinger', nom: 'Hébergement Hostinger (site et mail FCI)', freq: 'an', limite: 5, mots: /hostinger/i, collecte: 'mail', ou: 'facture Hostinger ou PayPal par mail', parAn: { 2025: { absent: true }, 2026: { absent: true } } },
          // facture du bilan de l'exercice : arrive l'année suivante, donc rangée dans FRAIS de l'année d'après
          { id: 'fideliance', nom: 'Facture d’honoraires Fideliance', freq: 'an', cloture: true, limite: 6, mots: FIDELIANCE, dossiers: [(an) => `${FCI}/214 - Factures fournisseurs et frais/FRAIS ${an + 1}`], collecte: 'mail', ou: 'Fideliance' }
        ]
      },
      {
        id: 'comptes', nom: 'Comptes annuels et impôts', gestion: 'Exercice du 1er janvier au 31 décembre',
        dossiers: [`${FCI}/217 - Bilans et impôts`], // 20/11 (audit) : 211 Juridique appartient au groupe Juridique
        docs: [
          { id: 'bilan', nom: 'Bilan et liasse', freq: 'an-1', limite: 5, mots: BILAN, collecte: 'comptable', ou: 'Fideliance (liasse due mi-mai)' },
          { id: 'fec', nom: 'Fichier des écritures comptables (FEC) ou grand livre', freq: 'an-1', limite: 6, mots: /\bfec\b|[ée]critures comptables|grand livre|gd livre/i, collecte: 'comptable', ou: 'Fideliance (le grand livre vaut le FEC)' },
          // 20/11 (contre-audit) : décisions d'approbation et dépôt au greffe souvent rangés dans 211 Juridique : lus là aussi,
          // par le document seulement (doc.dossiers), pour ne pas mettre les Kbis et statuts « à classer » dans ce groupe
          { id: 'appro', nom: 'Décisions de l’associé unique (approbation des comptes)', freq: 'an', cloture: true, limite: 6, mots: new RegExp(APPRO.source + '|affectation (du )?r[ée]sultat', 'i'), dossiers: [`${FCI}/211 - Juridique`], dossiersMots: COMPTES_JURIDIQUE, collecte: 'comptable', ou: 'Fideliance (avant le 30 juin)' },
          { id: 'greffe', nom: 'Dépôt des comptes au greffe', freq: 'an', cloture: true, limite: 7, mots: GREFFE, dossiers: [`${FCI}/211 - Juridique`], dossiersMots: DEPOT_JURIDIQUE, collecte: 'comptable', ou: 'Fideliance (dans le mois après l’approbation)' },
          { id: 'is', nom: 'Impôt sur les sociétés (solde et acomptes)', freq: 'an', cloture: true, limite: 5, mots: IS, collecte: 'toi', ou: 'impots.gouv (espace professionnel)', parAn: { 2025: { absent: true } } /* 26/11 : pas d'IS sur l'exercice 2025 (perte FCI, résultat fiscal Chelsy -226 €) */ },
          { id: 'cfe', nom: 'Avis de CFE', freq: 'an', limite: 12, mots: CFE, collecte: 'toi', ou: 'impots.gouv (espace professionnel)' }
        ]
      },
      {
        // 26/11 (Franck) : FCI est une SARLU ; gérant majoritaire = indépendant (pas de fiche de paie).
        // Ses cotisations Urssaf sont PAYÉES par FCI, calculées sur le revenu déclaré chaque année (volet social de la déclaration perso).
        id: 'social', nom: 'Urssaf du gérant', gestion: 'Cotisations du gérant payées par FCI (compte indépendant urssaf.fr)',
        dossiers: [`${FCI}/216 - Rémunération et social`],
        docs: [
          { id: 'echeancier', nom: 'Échéancier des cotisations Urssaf du gérant', freq: 'an', limite: 3, mots: /^(?=.*urssaf)(?=.*(?:[ée]ch[ée]ancier|appel|cotisations?))(?!.*attestation)/i, collecte: 'toi', ou: 'urssaf.fr (compte indépendant, documents)' },
          { id: 'attestation', nom: 'Attestation annuelle des cotisations Urssaf versées', freq: 'an', apres: 4, mots: /^(?=.*urssaf)(?=.*attestation)/i, collecte: 'toi', ou: 'urssaf.fr (compte indépendant, attestations)' }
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
    // 20/11 (contre-audit) : « CI » en majuscules, en début de texte ou après une espace (pas « celle-ci »)
    attendu: { test: (t) => /chelsy|les ?3 ?m\b|freeriders|trident/i.test(t) || /(?:^|\s)CI(?=[\s:,.;)]|$)/.test(t) },
    decisions: (an) => `${CI}/223 - Bilans et impôts/Gestion Chelsy Invest ${an} - décisions.json`,
    groupes: [
      {
        id: 'banque', nom: 'Banque', gestion: 'Crédit Agricole (compte courant, compte excédent, dépôt à terme)', dossiers: [`${CI}/222 - Banque`],
        docs: [
          { id: 'releve', nom: 'Relevé du compte courant', freq: 'mois', mois: TOUS, jour: 28, mots: /compte courant/i, collecte: 'toi', ou: 'Crédit Agricole Pro (code SMS)' },
          // 26/11 : depuis 2026 le Crédit Agricole n'émet l'e-relevé de frais que les mois où des frais sont prélevés (janvier, avril, juillet, octobre)
          { id: 'frais', nom: 'E-relevé des frais bancaires', freq: 'mois', mois: [1, 4, 7, 10], jour: 28, moisSuivant: true, mots: /e.relev[ée]|frais bancaires/i, collecte: 'toi', ou: 'Crédit Agricole Pro (documents)', parAn: { 2025: { mois: TOUS } } },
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
          { id: 'les3m', nom: 'Les 3M : bilan (plaquette)', freq: 'an-1', limite: 7, mots: /les ?3 ?m.{0,40}(plaquette|bilan|comptes|\bag\b)|(plaquette|bilan|comptes).{0,40}les ?3 ?m/i, collecte: 'comptable', ou: 'Fideliance' },
          { id: 'cc3m', nom: 'Les 3M : compte courant de Chelsy Invest', freq: 'an-1', limite: 7, mots: /^(?=.*les ?3 ?m\b)(?=.*(?:compte courant.{0,30}chelsy|\bcc\b.{0,10}chelsy))/i, collecte: 'comptable', ou: 'Fideliance' },
          { id: 'freeriders', nom: 'Les Freeriders : bilan (plaquette)', freq: 'an-1', limite: 7, mots: /^(?!.*compte courant)(?=.*free ?riders)(?=.*(?:bilan|plaquette|\bcomptes\b))/i, collecte: 'comptable', ou: 'Fideliance' },
          { id: 'trident', nom: 'Le Trident : bilan (plaquette)', freq: 'an-1', limite: 7, mots: /^(?!.*compte courant)(?=.*trident)(?=.*(?:bilan|plaquette|\bcomptes\b))/i, collecte: 'comptable', ou: 'Fideliance' },
          // 20/11 (relecture du bilan 2025) : le bilan compte aussi les avances aux SCI Le Trident (5 035 €) et Les Freeriders (8 958 €)
          { id: 'ccfreeriders', nom: 'Les Freeriders : compte courant de Chelsy Invest', freq: 'an-1', limite: 7, mots: /freeriders.{0,40}compte courant|compte courant.{0,40}freeriders|free ?riders.{0,40}(bilan|plaquette)|(bilan|plaquette).{0,40}free ?riders/i, collecte: 'comptable', ou: 'Fideliance' },
          { id: 'cctrident', nom: 'Le Trident : compte courant de Chelsy Invest', freq: 'an-1', limite: 7, mots: /trident.{0,40}compte courant|compte courant.{0,40}trident|trident.{0,40}(bilan|plaquette)|(bilan|plaquette).{0,40}trident/i, collecte: 'comptable', ou: 'Fideliance' }
        ]
      },
      {
        id: 'comptes', nom: 'Comptes annuels et impôts', gestion: 'Exercice du 1er janvier au 31 décembre',
        // 20/11 (audit) : 221 Juridique appartient au groupe Juridique ; 224 (factures) n'est lu que pour les documents qui y sont rangés
        dossiers: [`${CI}/223 - Bilans et impôts`],
        docs: [
          { id: 'bilan', nom: 'Bilan et liasse', freq: 'an-1', limite: 5, mots: sansSCI(/bilan|liasse|plaquette|\b20(65|33)\b|comptes annuels/i), collecte: 'comptable', ou: 'Fideliance (liasse due mi-mai)' },
          { id: 'appro', nom: 'PV d’assemblée générale (approbation des comptes)', freq: 'an', cloture: true, limite: 6, mots: sansSCI(APPRO), dossiers: [`${CI}/221 - Juridique`], dossiersMots: COMPTES_JURIDIQUE, collecte: 'comptable', ou: 'Fideliance (avant le 30 juin)' },
          { id: 'affectation', nom: 'Décision d’affectation du résultat', freq: 'an', cloture: true, limite: 6, mots: sansSCI(/affectation (du )?r[ée]sultat|approbation (des )?comptes/i), dossiers: [`${CI}/221 - Juridique`], collecte: 'comptable', ou: 'Fideliance' },
          { id: 'is', nom: 'Impôt sur les sociétés (solde et acomptes)', freq: 'an', cloture: true, limite: 5, mots: sansSCI(IS), collecte: 'toi', ou: 'impots.gouv (espace professionnel)', parAn: { 2025: { absent: true } } /* 26/11 : pas d'IS sur l'exercice 2025 (perte FCI, résultat fiscal Chelsy -226 €) */ },
          { id: 'cfe', nom: 'Avis de CFE', freq: 'an', limite: 12, mots: sansSCI(CFE), collecte: 'toi', ou: 'impots.gouv (espace professionnel)' },
          { id: 'fideliance', nom: 'Factures d’honoraires Fideliance (bilan et AG)', freq: 'an', cloture: true, limite: 6, mots: sansSCI(FIDELIANCE), dossiers: [`${CI}/224 - Factures et frais`], collecte: 'mail', ou: 'Fideliance' },
          // 20/11 (relecture du bilan 2025) : le don de 1 000 € donne 600 € de réduction mécénat → le reçu fiscal est obligatoire
          { id: 'recudon', nom: 'Reçu fiscal du don (réduction mécénat)', freq: 'an', limite: 12, mots: sansSCI(/re[çc]u fiscal|re[çc]u.{0,20}don|cerfa.{0,10}11580|saint.?amour/i), dossiers: [`${CI}/224 - Factures et frais`], collecte: 'toi', ou: 'association bénéficiaire (Saint-Amour)' },
          { id: 'droits', nom: 'Justificatif des droits d’enregistrement (240 € en 2025)', freq: 'an', limite: 12, mots: sansSCI(/^(?!.*\binpi\b)(?!.*\bmarque\b).*(?:droits? d.enregistrement|(?<!certificat d.)enregistrement)/i), dossiers: [`${CI}/224 - Factures et frais`], collecte: 'toi', ou: 'impots.gouv (espace professionnel) ou Fideliance' }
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
          { id: 'decla', nom: 'Déclaration de revenus (copie et accusé de réception)', freq: 'an', limite: 6, mots: /d[ée]claration.{0,20}revenus|\b2042\b|accus[ée] de r[ée]ception.{0,40}(d[ée]claration|imp[ôo]t|revenus)|(d[ée]claration|imp[ôo]t|revenus).{0,40}accus[ée] de r[ée]ception/i, collecte: 'toi', ou: 'impots.gouv (Mes documents)' },
          { id: 'avis', nom: 'Avis d’impôt sur le revenu', freq: 'an', limite: 9, mots: AVIS_IR, collecte: 'toi', ou: 'impots.gouv (Mes documents, fin juillet)' }
        ]
      },
      {
        id: 'justificatifs', nom: 'Justificatifs des revenus de l’année', gestion: 'Reçus en début d’année suivante, pour la déclaration de mai', sansClasser: true,
        // 20/11 : la taxe foncière de Montévrain (studio + F2 + parking) est rangée avec le bien, pas dans « Revenus AAAA »
        dossiers: [(an) => `${PERSO}/31 - Impôts/Revenus ${an}`, (an) => `${PERSO}/31 - Impôts/Revenus ${an + 1}`, '01 - Immobilier/11.LMNP/114-Montévrain - Studio FM/5 - Commun studio + F2/3 - Taxe foncière et assurance'],
        docs: [
          { id: 'ifu', nom: 'IFU des banques et de la bourse', freq: 'an', apres: 3, mots: /\bifu\b|imprim[ée] fiscal unique|revenus mobiliers/i, collecte: 'toi', ou: 'chaque banque (février-mars)' },
          { id: 'cessions', nom: 'Relevé annuel des cessions (plus-values bourse)', freq: 'an', apres: 3, mots: /cessions?.{0,20}valeurs|plus.values|instruments financiers/i, collecte: 'toi', ou: 'banque ou courtier' },
          { id: 'per', nom: 'Attestation fiscale PER / retraite AG2R', freq: 'an', apres: 3, mots: PER_AG2R, collecte: 'toi', ou: 'AG2R La Mondiale (espace client)' },
          { id: 'pinel', nom: 'Justificatifs Pinel (loyers et charges du bien)', freq: 'an', apres: 3, mots: /pinel/i, collecte: 'toi', ou: 'gestionnaire du bien Pinel' },
          { id: 'francetravail', nom: 'Attestation fiscale France Travail', freq: 'an', apres: 3, mots: /france ?travail|p[ôo]le emploi/i, collecte: 'toi', ou: 'francetravail.fr (Mes attestations)' },
          { id: 'interetslcl', nom: 'Attestation des intérêts du prêt LCL (Montévrain)', freq: 'an', apres: 3, mots: /int[ée]r[êe]ts.{0,40}(pr[êe]t|immobilier|emprunt)|RELEVEANNUELDINTERETS/i, collecte: 'toi', ou: 'LCL (espace client, documents, février)' },
          { id: 'recapbaltard', nom: 'Récapitulatif annuel de gérance Baltard (F2 Pinel)', freq: 'an', apres: 3, mots: /baltard|r[ée]capitulatif annuel|\bcrg\b.{0,20}annuel/i, collecte: 'toi', ou: 'Immo Baltard (à demander à Karine Lerman)' },
          // 20/11 (relecture de la déclaration 2025) : chaque case remplie doit avoir son justificatif
          { id: 'tfmontevrain', nom: 'Taxe foncière Montévrain (F2 et parking, revenus fonciers)', freq: 'an', limite: 12, mots: /taxe fonci[èe]re.{0,40}mont[ée]vrain|mont[ée]vrain.{0,40}taxe fonci[èe]re|\bMTV\b.{0,10}taxe fonci[èe]re/i, siDossier: [/mont[ée]vrain/i, /taxe fonci[èe]re/i], collecte: 'toi', ou: 'impots.gouv (espace particulier, avis de taxe foncière)' },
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
// Année des revenus d'un justificatif « apres » (IFU, attestations) : 20/11 (audit), le robot du tri des mails
// nomme ces papiers à la date de RÉCEPTION (« 2026-03-10 - IFU (relevé fiscal) revenus 2025 - … »).
//   « revenus AAAA » dans le nom → AAAA ; nom daté avec un mois, reçu au plus tard à la limite (mois « apres ») → année précédente ;
//   sinon l'année du nom (« 2025 - IFU … » = revenus 2025).
const dateModifIso = (iso) => (/^20\d\d-\d\d-\d\d/.test(String(iso || '')) ? { an: +iso.slice(0, 4), mois: +iso.slice(5, 7), jour: +iso.slice(8, 10) } : null);
export function anneeRevenus(f, apres) {
  const r = /\brevenus\s+(?:de\s+l.ann[ée]e\s+)?(20\d\d)\b/i.exec(f.nom || '');
  if (r) return +r[1];
  const d0 = dateDuNom(f.nom);
  // 20/11 (contre-audit) : sans date dans le nom, rangé dans « Revenus AAAA » → revenus AAAA
  if (!d0) { const dos = /\bRevenus (20\d\d)\b/.exec(String(f.dossier || '')); if (dos) return +dos[1]; }
  const d = d0 || (f.pour ? dateModifIso(f.modifie) : null);
  if (!d) return null;
  if (d.mois && `${d.an}-${p2(d.mois)}-${p2(d.jour || 1)}` <= finMois(d.an, apres)) return d.an - 1;
  return d.an;
}
// Cases d'un document : moteur LMNP, plus « apres » (document des revenus d'une année, reçu l'année suivante)
// et « siDossier » ([dossier, nom]) : dans un dossier dont le chemin dit déjà le bien, un nom plus court suffit
export function casesGestion(doc, fichiers, an, auj) {
  if (doc.siDossier) {
    const [reD, reN] = doc.siDossier;
    fichiers = fichiers.map((f) => (!f.pour && reD.test(String(f.dossier || '').normalize('NFC')) && reN.test(f.nom) && !EXCLU.test(f.nom) ? { ...f, pour: doc.id } : f));
  }
  if (!doc.apres) return cases(doc, fichiers, an, auj);
  const limite = finMois(an + 1, doc.apres);
  const t = fichiers.filter((f) => (f.pour === doc.id || (!f.pour && doc.mots.test(f.nom) && !EXCLU.test(f.nom))) && anneeRevenus(f, doc.apres) === an);
  const base = { periode: String(an), libelle: `revenus ${an}` };
  if (t.length) return [{ ...base, etat: 'ok', fichiers: t.map((f) => ({ nom: f.nom, lien: f.lien })) }];
  return [{ ...base, limite, etat: auj <= limite ? 'a_venir' : 'manque' }];
}
// Chemins lus pour un groupe ; avec docs = true, aussi les dossiers propres à certains documents (doc.dossiers)
export const cheminsGroupe = (gr, an, docs = false) => [...gr.dossiers, ...(docs ? gr.docs.flatMap((d) => d.dossiers || []) : [])].map((d) => (typeof d === 'function' ? d(an) : d));
const docDe = (soc, gid, did) => { const gr = soc.groupes.find((x) => x.id === gid); return !!(gr && gr.docs.some((d) => d.id === did)); };
// Décision de Franck sur un document manquant (doc|<groupe>|<doc>|<période>) ou un fichier non reconnu (fic|<id>) ;
// 20/11 (audit) : le groupe et le document visés doivent exister (dans la société si elle est donnée, sinon dans l'une d'elles)
export function decisionGestionValide(cle, decision, soc = null) {
  cle = String(cle || ''); decision = String(decision || '');
  const existe = (gid, did) => (soc ? [soc] : Object.values(SOCIETES)).some((x) => docDe(x, gid, did));
  // 20/11 : « depose » (mis dans A TRAITER) depuis le mode « On en est où ? », comme l'outil LMNP
  const m = /^doc\|([a-z]+)\|([a-z0-9]+)\|[\w-]+$/i.exec(cle);
  if (m) return /^(sansobjet|introuvable|depose)$/.test(decision) && existe(m[1], m[2]);
  if (/^fic\|[\w!.-]{4,200}$/.test(cle)) {
    if (decision === 'ignore') return true;
    const v = /^([a-z]+)\|([a-z0-9]+)$/i.exec(decision);
    return !!v && existe(v[1], v[2]);
  }
  return false;
}
// État d'une société à partir des fichiers déjà lus (pur, testable) : lus = Map(chemin → { fichiers, absent })
export function etatDepuisFichiers(soc, lus, an, auj, decisions = {}, partout = []) {
  // 26/11 : une case rouge est d'abord cherchée dans tout OneDrive (nom qui cite la société, mêmes mots, même période)
  const entite = soc.id === 'perso' ? /finances personnelles|perso/ : soc.attendu;
  const de = (chemins) => chemins.flatMap((c) => (lus.get(c) || {}).fichiers || []);
  const tous = de([...lus.keys()]);
  // « À classer » : un fichier reconnu par un document de N'IMPORTE QUEL groupe de la société n'est pas à classer
  const docsSociete = soc.groupes.flatMap((gr) => gr.docs).filter((d) => String(d.mots) !== '/./');
  const groupes = soc.groupes.map((gr) => {
    const chemins = cheminsGroupe(gr, an);
    const classe = (f) => { const v = decisions[`fic|${f.id}`]; return v && v.startsWith(gr.id + '|') ? { ...f, pour: v.slice(gr.id.length + 1) } : f; };
    const unique = (liste) => { const vus = new Set(); return liste.filter((f) => !f.id || (!vus.has(f.id) && vus.add(f.id))); };
    // fichiers du groupe + fichiers classés par Franck dans ce groupe, où qu'ils soient rangés (« C'est quel document ? »)
    const classes = tous.filter((f) => String(decisions[`fic|${f.id}`] || '').startsWith(gr.id + '|'));
    const fichiers = unique([...de(chemins), ...classes]).map(classe);
    const autres = gr.docs.filter((d) => String(d.mots) !== '/./');
    const docs = gr.docs.map((doc) => {
      let fs = fichiers;
      // dossiers propres au document (ex. factures Fideliance de Chelsy Invest dans 224)
      // dossiersMots : filtre des fichiers venus de ces dossiers seulement (ex. dans 211 Juridique, seules les décisions sur les comptes)
      if (doc.dossiers) fs = unique([...fs, ...de(doc.dossiers.map((d) => (typeof d === 'function' ? d(an) : d))).filter((f) => !doc.dossiersMots || f.pour || doc.dossiersMots.test(f.nom)).map(classe)]);
      // « tout fichier » (factures du mois) : sauf ceux reconnus ou classés comme un autre document du groupe (un Navigo n'est pas la note du mois)
      if (String(doc.mots) === '/./') fs = fs.filter((f) => (f.pour ? f.pour === doc.id : !autres.some((d) => d.mots.test(f.nom))));
      const cs = appliquerDecisions(gr.id, doc, casesGestion(doc, fs, an, auj), decisions, auj)
        .map((c) => { const t = partout.length ? trouverAilleurs(doc.parAn && doc.parAn[an] ? { ...doc, ...doc.parAn[an] } : doc, c, partout, entite) : null; return t ? marquerAilleurs(c, t) : c; });
      return { id: doc.id, nom: doc.nom, freq: doc.apres ? 'an+1' : doc.freq, collecte: doc.collecte, ou: doc.ou || '', cases: cs };
    }).filter((d) => d.cases.length);
    const compte = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0 };
    for (const d of docs) for (const c of d.cases) compte[c.etat]++;
    // « À classer » : seulement là où chaque fichier doit être un document précis (pas le dossier des factures du mois)
    const aClasser = gr.sansClasser || gr.docs.some((d) => String(d.mots) === '/./') ? [] : nonReconnus(docsSociete, fichiers, an, decisions);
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
// 20/11 (audit) : Object.hasOwn → « __proto__ », « constructor », « toString » sont des sociétés inconnues (pas une erreur 500)
const societeDe = (id) => (typeof id === 'string' && Object.hasOwn(SOCIETES, id) ? SOCIETES[id] : null);
export async function etatGestion(at, { societe, an, frais = false } = {}) {
  const soc = societeDe(societe);
  if (!soc) return { erreur: 'société inconnue' };
  const auj = aujourdhuiParis();
  if (an == null || an === '') an = Number(auj.slice(0, 4));
  else if (!(an = anValide(an))) return { erreur: 'année illisible' };
  const cle = `${soc.id}|${an}`;
  const c = caches.get(cle);
  if (!frais && c && Date.now() - c.t < 5 * 60000) return { ...c.data, depuisCache: true };
  const chemins = [...new Set(soc.groupes.flatMap((gr) => cheminsGroupe(gr, an, true)))];
  const lus = new Map();
  for (let i = 0; i < chemins.length; i += 4) {
    const lot = chemins.slice(i, i + 4);
    const r = await Promise.all(lot.map((ch) => fichiersDe(at, ch).catch((e) => { if (e.reconnect) throw e; return { fichiers: [], erreur: e.message }; })));
    lot.forEach((ch, k) => lus.set(ch, r[k]));
  }
  const [decisions, attendus] = await Promise.all([contenuJson(at, soc.decisions(an)).then((d) => d || {}), attendusMonQG(soc)]);
  // 03/12 : une recherche « partout » qui échoue ne se tait plus (avant : .catch(() => []) → faux « introuvable » sans le dire)
  let partoutErreur = null;
  const partout = await import('./_souvenirs.js').then((m) => m.fichiersDesAnnees([an, an + 1])).catch((e) => { partoutErreur = e.message; return []; });
  const data = { ...etatDepuisFichiers(soc, lus, an, auj, decisions, partout), maj: new Date().toISOString(), attendus, verifPartout: { fichiers: partout.length, erreur: partoutErreur } };
  data.erreursLecture = [...lus.entries()].filter(([, v]) => v && v.erreur).map(([ch, v]) => `${ch} : ${v.erreur}`);
  data.autocontrole = autocontroleGestion(data);
  caches.set(cle, { t: Date.now(), data });
  return data;
}
export async function deciderGestion(at, societe, an, cle, decision) {
  const soc = societeDe(societe);
  if (!soc || !decisionGestionValide(cle, decision, soc)) return { erreur: 'décision illisible' };
  if (!(an = anValide(an))) return { erreur: 'année illisible' };
  const chemin = soc.decisions(an);
  // 20/11 (audit) : seul un fichier absent permet de partir de zéro ; une lecture en échec refuse l'écriture (lireJsonStrict)
  const decisions = await lireJsonStrict(at, chemin);
  decisions[cle] = decision === 'depose' ? `depose|${aujourdhuiParis()}` : decision;
  const r = await fetch(`${G}${cheminApi(chemin)}:/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify(decisions) });
  if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')');
  caches.delete(`${soc.id}|${an}`);
  return { ok: true };
}
