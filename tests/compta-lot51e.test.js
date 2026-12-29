// Lot 51e (étape 51, 23/12/2026) : un test par choix comptable (config/decisions-compta.json) et par règle de classement des sociétés
// (config/classement-entites.json), bloquant en recette. Tableau : tests/regles-choix.json ; essais : tests/aide-pannes.js. Exemples inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { classer } from '../compta/preuves/classement.js';
import { reglesTestees, metriques, RAISONS } from '../scripts/tableau-pro.mjs';
import { reglesDe } from '../compta/faits/banque-entite.js';
import { RACINE, aLancer, ecartsChoix, ecartsEntites, empreinteChoix, empreinteRegle, lancer, panneVue, parPaquets, refusPanne, voitLaPanne } from './aide-pannes.js';

const lire = (/** @type {string} */ f) => JSON.parse(fs.readFileSync(path.join(RACINE, f), 'utf8'));
const CHOIX = lire('config/decisions-compta.json').choix, ENTITES = lire('config/classement-entites.json').entites, T = lire('tests/regles-choix.json');
// seuls choix admis sans test, faute de code : la liste ne s'allonge que par une relecture de ce fichier
const SANS_TEST = ['correction-erreur-fiscale', 'part-charges-tantiemes'];
// choix découpés en parties (lot 51h-journal) : tout ce que chacun prouve, et les phrases sans code ou qui ne sont pas une règle de calcul. En retirer ou en déplacer une = relecture de ce fichier
const PARTIES = /** @type {Record<string, { essais: string[], sans_code: string[], hors_regle: string[] }>} */ ({
  'lmnp-lettrage-booking': {
    essais: [
      'la facture d\'un mois et tous les crédits de ses séjours ont la même lettre',
      'sans facture, le séjour écrit seul est lettré avec son crédit',
      'sans récapitulatif lu, une facture n\'est jamais lettrée avec des crédits de même somme',
      'un versement qui paie des séjours de deux mois réunit les deux factures',
      'deux versements du même montant de deux mois font un seul groupe',
      'ventes et commission fausses qui se compensent dans la facture empêchent la lettre',
      'quelques centimes d\'écart de commission empêchent la lettre et la raison est dite',
      'un seul versement non payé laisse toute la facture sans lettre',
      'une somme différente de zéro au journal empêche la lettre',
      'le résultat Booking est provisoire et ne porte aucune date de lettrage',
      'les entrées et le journal ne sont pas modifiés par le lettrage de Booking',
      'une ligne en face encore à prouver garde le virement de Booking à prouver',
      'le virement de Booking lettré devient relié au journal, sans changer un montant, un compte ni un solde'
    ],
    sans_code: [],
    hors_regle: []
  },
  'lmnp-gerant-compte-courant': {
    essais: [
      'un virement imprimé et sa ligne de banque sont reliés',
      'un centime ou onze jours d\'écart, date non lue : à prouver',
      'deux virements égaux et proches ne sont jamais reliés',
      'un virement rendu, même sur un autre compte, reste à prouver',
      'une ligne de banque découpée ou lue deux fois n\'est jamais reliée',
      'l\'acompte versé par le propriétaire est relié, dans l\'autre sens',
      'un compte rendu absent, un solde rompu ou un libellé de compte inconnu : rien n\'est relié',
      'une ligne de banque au nom du gérant à éclaircir : rien n\'est relié',
      'solde du 1er janvier ni nul ni réglé, ou solde débiteur : aucun mois soldé',
      'un solde payé en partie, ou par un virement d\'un autre mois, n\'est pas soldé',
      'un virement que le journal garde à prouver ne solde aucun mois',
      'un virement en banque sans virement imprimé arrête les mois soldés',
      'les mois payés par acomptes sont soldés par le dernier solde versé, ceux d\'après non',
      'deux honoraires de gestion le même mois restent à prouver',
      'base, taux, montant, mois et année des honoraires sont contrôlés',
      'des honoraires au crédit ne sont jamais reliés',
      'une TVA différente de 20 % au centime reste à prouver',
      'les honoraires sont reliés sans attendre la période du loyer',
      'part privée à répartir ou document inconnu : honoraires à prouver',
      'les loyers restent à prouver, avec leurs raisons',
      'montants, comptes, dates et soldes identiques avec et sans la règle'
    ],
    sans_code: [],
    hors_regle: []
  },
  'lmnp-gerant-virement-rapproche': {
    essais: [
      'un mois payé relie son virement et la part des autres lots',
      'un mois que son virement ne paie pas, ou un récapitulatif faux, laisse virement et part à prouver',
      'un virement rendu, même en janvier suivant, laisse le mois à prouver',
      'des soldes qui ne se suivent pas laissent virement et part à prouver',
      'un lot hors de la liste fermée laisse le mois à prouver',
      'page ou ligne du total inconnue : virement et part à prouver',
      'une ligne de banque découpée, en double ou avec une autre raison n\'est jamais reliée, ni sa part',
      'une part sans son virement, ou l\'inverse, n\'est jamais reliée',
      'deux virements égaux au même total ne sont jamais reliés',
      'montants, comptes, dates et soldes identiques avec et sans la règle',
      'une ligne du compte rendu à réserve reste à prouver, son virement est relié',
      'un doute sur l\'année laisse tous les virements à prouver'
    ],
    sans_code: [],
    hors_regle: []
  },
  'lmnp-lettrage-conciergerie': {
    essais: [
      'une facture reliée de la conciergerie et sa ligne de banque ont la même lettre',
      'une facture payée deux fois n\'est jamais lettrée',
      'deux factures du même montant ne sont jamais lettrées',
      'un paiement hors du délai n\'est jamais lettré',
      'un paiement d\'un autre montant n\'est jamais lettré',
      'une facture encore à prouver, ou au paiement peut-être rendu, n\'est jamais lettrée',
      'une somme différente de zéro entre la facture et son paiement empêche la lettre',
      'une facture prise par deux groupes reste sans lettre',
      'le paiement d\'une facture absente du compte reste sans lettre, avec sa raison',
      'le lettrage de la conciergerie est provisoire et sans date de lettrage',
      'les écritures et les entrées ne sont pas modifiées par le lettrage de la conciergerie',
      'la ligne de banque lettrée avec une facture reliée est à dire reliée',
      'l\'achat imprimé sur une facture lettrée reste à prouver'
    ],
    sans_code: [],
    hors_regle: []
  },
  'lmnp-achat-rembourse': {
    essais: [
      'un achat par carte et son remboursement après plus de dix jours sont annulés l\'un par l\'autre',
      'au-delà de 90 jours, rien n\'est annulé',
      'une deuxième contrepartie possible empêche l\'annulation',
      'un achat relié à sa facture est annulé avec son remboursement',
      'le remboursement d\'un achat personnel devient personnel',
      'un prélèvement n\'est jamais annulé, même si son libellé porte le mot carte',
      'un service de paiement qui cache le vendeur n\'est jamais annulé',
      'un compte dont le relevé ne dit pas le mode de paiement n\'est jamais concerné'
    ],
    sans_code: ['Limites connues : un retour du même montant venu d\'une autre commande, ou d\'un achat de l\'exercice d\'avant, ne se distingue pas.'],
    hors_regle: []
  },
  'lmnp-energie-eau-sur-piece': {
    essais: [
      'une facture d\'électricité va au 606100',
      'une facture d\'eau va au 606100',
      'facture sans période lue : la réserve le dit',
      'bien à part privée : la réserve le dit',
      'une échéance d\'eau ou d\'énergie de type « autre » reste au compte d\'attente',
      'du matériel, un impayé ou un combustible stockable reste au compte d\'attente',
      'une facture dont le montant diffère du paiement reste au compte d\'attente'
    ],
    sans_code: [],
    hors_regle: []
  },
  'lmnp-lettrage-plateformes': {
    essais: [
      'un versement et le crédit qui le paie ont la même lettre',
      'pour Abritel, les lignes d\'un même bien à la même date de paiement et le crédit de ce bien font un groupe',
      'un crédit du même montant hors du délai du versement n\'est jamais lettré avec lui',
      'deux versements et deux crédits du même montant font un seul groupe',
      'sans paiement établi, pas de lettre et la raison est dite',
      'une ligne du versement absente du journal empêche la lettre',
      'une somme différente de zéro empêche la lettre',
      'le résultat est dit provisoire et ne porte aucune date de lettrage',
      'deux calculs des mêmes données donnent les mêmes lettres, même dans un autre ordre',
      'le journal reçu n\'est pas modifié et ses lignes ne portent aucune lettre',
      'une ligne en face encore à prouver garde le virement d\'une plateforme à prouver',
      'le virement d\'une plateforme lettré devient relié au journal, sans changer un montant, un compte ni un solde'
    ],
    sans_code: ['la lettre définitive et sa date se posent une seule fois, à la validation'],
    hors_regle: []
  },
  'lmnp-regularisation-sejour-ancien': {
    essais: [
      'une reprise pour un séjour ancien est écrite au 706 contre le 467, à la date du paiement',
      'le départ du 1er janvier de l\'exercice précédent est un séjour ancien, celui du 2 janvier non',
      'la commission imprimée d\'une somme versée va au 622, à part du loyer',
      'une reprise et un versement du même jour font deux écritures, chacune avec sa source',
      'une somme payée pour un séjour fini dans l\'exercice précédent reste écartée',
      'un solde de tiers à l\'ouverture empêche l\'écriture',
      'des à-nouveaux non lus empêchent l\'écriture',
      'payée en banque, la régularisation reste à prouver'
    ],
    sans_code: ['un motif lu qui révélerait une erreur la ferait revoir'],
    hors_regle: ['Cette limite est un choix de prudence, sans texte.']
  },
  'lmnp-somme-due-plateforme': {
    essais: [
      'un versement de fin décembre que rien ne paie est compté dans la somme due',
      'un crédit de janvier ne rend pas le versement reçu au 31/12',
      'l\'écart est le solde du 467 moins la somme lue sur les versements',
      'le journal reçu par ce calcul n\'est pas modifié : aucune écriture',
      'un versement daté de janvier suivant n\'entre pas dans la somme due',
      'un versement introuvable dont le délai est fini rend la somme inconnue',
      'un export sans versement de l\'exercice ne donne jamais zéro',
      'une banque incomplète rend la somme inconnue pour chaque plateforme',
      'un versement négatif ou nul rend la somme inconnue',
      'sans versement en attente, la phrase affichée parle des versements imprimés',
      'une facture dont les ventes diffèrent de ses séjours rend la somme inconnue',
      'un séjour parti en décembre et versé en janvier est compté pour son net',
      'des causes qui ne refont pas l\'écart au centime ne l\'expliquent pas',
      'une commission à plus d\'un centime par séjour n\'est pas une cause',
      'le montant d\'un crédit sans versement imprimé est rangé avec la cause',
      'un écart expliqué reste en attente, le journal n\'est jamais validé',
      'un versement attendu dont la réception n\'est pas lue bloque'
    ],
    sans_code: [],
    hors_regle: []
  },
  'lmnp-plateforme-recu-exploitant': {
    essais: [
      'le 467 de la plateforme est crédité et le 108 débité du montant du reçu',
      'écriture à la date du reçu, pas à celle du versement imprimé',
      'deux reçus du même montant le même jour : deux écritures acceptées par le journal',
      'un centime d\'écart avec le versement imprimé : pas écrit',
      'les lignes non reliées du relevé sont comptées et la famille est incomplète',
      'présent en banque dans le délai : aucune écriture PayPal, même si un autre doute existe',
      'relevé incomplet : écrit, jamais « reliée »',
      'versement différent de la somme de ses lignes : écrit, « à prouver »',
      'aucun compte de charge ni de produit dans l\'écriture',
      'virement classé hors de la plateforme : le 467 n\'est crédité qu\'une fois',
      'un crédit de banque relié à un retrait PayPal passe au 108, aucun compte de résultat ne bouge'
    ],
    sans_code: [],
    hors_regle: []
  },
  'lmnp-grand-livre': {
    essais: [
      'aucune ligne d\'une écriture ne manque au grand livre',
      'les à-nouveaux passent avant l\'ouverture d\'un compte suivi du même jour',
      'les lignes d\'un compte suivent la date avant le numéro',
      'le même jour, les lignes suivent le numéro d\'écriture, quel que soit l\'ordre reçu',
      'le solde est celui après la ligne, débit moins crédit',
      'un centime de crédit en trop à la balance : grand livre refusé',
      'la raison écrite au journal est rendue sur la ligne',
      'le statut rendu est celui du journal : brouillon'
    ],
    sans_code: [],
    hors_regle: []
  },
  'lmnp-journal-passage': {
    essais: [
      'chaque ligne de banque est écrite au 512 de son propre compte',
      'ouvert à la date du 1er janvier',
      'ouvert contre le compte de l\'exploitant',
      'ouvert pour le solde imprimé, au centime',
      'soldé à la date du 31 décembre',
      'soldé contre le compte de l\'exploitant',
      'clôture seulement après contrôle avec le relevé',
      'les comptes suivis sont clôturés : aucun 512 au bilan',
      'une opération privée va au 108',
      'un virement interne sans compte en face ne va pas en charge',
      'un virement entre deux comptes suivis ne va pas en charge',
      'l\'ouverture d\'un compte suivi ne va pas en charge',
      'la clôture d\'un compte suivi ne va pas en charge',
      'une opération privée ne va pas en charge',
      'une dépense pas encore imputée va au 471',
      '471 non soldé : dit',
      'les deux côtés du virement passent au 580, qui se solde',
      'virement entre deux comptes suivis au 580',
      'un prélèvement de carte passe par le compte de la carte',
      'chaque achat sort du compte de la carte, qui se solde',
      'un achat par carte est à sa date d\'achat',
      'la date de la facture reliée ne date jamais l\'achat de carte',
      'achat de l\'exercice précédent : écrit au 1er janvier',
      'achat de l\'exercice précédent : contre le 108, jamais une charge',
      'l\'achat sans date lisible est écrit à la date du prélèvement',
      'date d\'achat absente ou postérieure : date du prélèvement, « à prouver »',
      'achats de décembre prélevés en janvier : dits dans les raisons du journal',
      'le journal est toujours rendu « brouillon »',
      'une dépense est écrite à la date de sa ligne de banque',
      'un compte de banque dans les à-nouveaux : aucun à-nouveau écrit'
    ],
    sans_code: [
      'Comptes soldés avant validation :',
      'une dette de carte restant au 31/12 relèverait du 468).',
      'C\'est une date d\'attente, pas la règle : la charge suit la livraison du bien ou l\'exécution du service (PCG art. 322-7), ni le paiement ni la facture.',
      'même s\'il a été livré dans l\'exercice (à reprendre alors à la main)',
      'Avant validation, vérifier sur la pièce les achats proches du 31/12 (livraison) et les services à période (assurance, abonnement, séjour).',
      'Vaut tant qu\'aucun compte bancaire n\'est inscrit au bilan'
    ],
    hors_regle: [
      'Location meublée d\'une personne physique dont les opérations passent par ses comptes personnels, comptes absents du bilan déposé.',
      'Moyen de contrôle interne : aucun texte lu ne parle de comptes « de passage ».',
      'La date retenue pour un achat par carte peut, elle, changer l\'exercice de la charge.',
      'Pour un bien, le BOI-BIC-CHG-10-30-10 § 20 retient l\'achat ferme, quelle que soit la livraison : écart avec le PCG non tranché ici.',
      'le rattachement à l\'année (dettes, créances, stocks, avances) vient des écritures de fin d\'année, hors de cette règle.'
    ]
  },
  'a-nouveaux-bilan-cloture': {
    essais: [
      'chaque compte de bilan est rouvert pour son solde de clôture, débits moins crédits',
      'un solde créditeur est rouvert au crédit',
      'un compte de charge ou de produit n\'est jamais rouvert',
      'un bénéfice est rouvert au 120, pas en report à nouveau',
      'une perte est rouverte au 129, pas en report à nouveau',
      'le résultat de N-1 est rouvert dans les à-nouveaux, au 120 ou au 129, et n\'y est pas affecté',
      'FEC de N-1 absent : aucun à-nouveau, raison « fec-precedent-absent » dite',
      'FEC de N-1 illisible ou incomplet : aucun à-nouveau, raison « fec-precedent-illisible » dite'
    ],
    sans_code: [],
    hors_regle: []
  },
  'repli-prudent': {
    essais: [
      'une dépense dont la pièce manque sort « non déduite »',
      'une dépense qu\'aucune règle ne classe sort « non déduite »',
      'une recette dont la pièce manque est comptée',
      'une recette qu\'aucune règle ne classe est comptée'
    ],
    sans_code: [],
    hors_regle: []
  },
  'lmnp-prorata-jours': {
    essais: [
      'annuité réduite aux jours amortis dans l\'année',
      'les jours vont jusqu\'au 31 décembre',
      'un seul arrondi au centime',
      'départ à la mise en service déclarée, pas à l\'achat (bien entré au tableau dans l\'exercice)',
      'jour de mise en service compris',
      'diviseur 365 ou 366, pas 360',
      'diviseur 366 une année bissextile',
      'dernière dotation = reste à amortir',
      'le montant en 360 jours n\'est jamais la dotation retenue',
      'le reste à amortir part du cumul déposé',
      'année qui suit l\'entrée : cumul déposé gardé, pas recalculé en jours',
      'la dotation déposée est rendue à côté, jamais remplacée'
    ],
    sans_code: [
      'Biens entrés dès 2025 ;'
    ],
    hors_regle: [
      'Cession en cours d\'année : hors de cette règle.'
    ]
  },
  'lmnp-zero-cabinet': {
    essais: [
      'un compte qui n\'a que des à-nouveaux touche la case',
      '2033-B : la cause dit que seul le cabinet donne ce 0',
      'case de la 2033-A sans écriture : jamais « prouvée »',
      'case de la 2033-B sans aucun compte : « lu-cabinet »',
      'case de la 2033-C sans écriture : jamais « prouvée »',
      'case de la 2033-D sans écriture : jamais « prouvée »',
      'total dont une composante n\'a aucun compte : jamais « prouvé »',
      'ouverture égale à l\'an dernier : prouve l\'ouverture seulement (« ouverture-n-1 »)',
      'la colonne fin à 0 ne prend pas le statut de l\'ouverture'
    ],
    sans_code: [
      'tant qu\'une source indépendante (relevés, pièces, papiers du gérant) ne dit pas 0.'
    ],
    hors_regle: [
      'c\'est un élément d\'origine interne, qui ne prouve pas seul la clôture.'
    ]
  },
  'tva-exigibilite-services': {
    essais: [
      'case de TVA : une facture non encaissée n\'y entre pas',
      'case de TVA : une facture encaissée en entier est due dans le trimestre de l\'encaissement',
      'case de TVA : une facture encaissée en partie n\'est pas due en entier : « à prouver »',
      'case de TVA : une facture encaissée sur deux trimestres n\'est pas comptée dans chacun : « à prouver »',
      'journal des ventes : la TVA d\'une facture attend son encaissement, hors du compte de TVA collectée',
      'journal des ventes : la TVA devient due à la date de l\'encaissement',
      'journal des ventes : société aux débits, TVA due dès la facture',
      'case de TVA : société aux débits, jamais calculée à l\'encaissement : « à prouver »',
      'case de TVA : exigibilité sans source écrite : « à prouver »',
      'case de TVA : jamais « prouvée » tant que l\'option n\'est pas lue sur les factures'
    ],
    sans_code: [
      'sauf option pour les débits'
    ],
    hors_regle: []
  },
  'chelsy-courus-imprimes': {
    essais: [
      'les intérêts courus imprimés par la banque au 31/12 sont écrits',
      'des intérêts courus arrêtés à une autre date que le 31/12 ne sont pas repris : « à prouver »',
      'écriture datée du 31/12 de l\'exercice',
      'le produit est crédité au compte d\'intérêts, face au compte de produit à recevoir',
      'les courus de l\'exercice précédent sont annulés à l\'ouverture',
      'annulation datée du 1er janvier'
    ],
    sans_code: [],
    hors_regle: []
  },
  'chelsy-courus-prorata': {
    essais: [
      'seuls des intérêts payés dans l\'année suivante donnent une part de l\'exercice',
      'la part va au compte de produit à recevoir et au compte d\'intérêts, au 31/12',
      'seuls les jours de l\'exercice sont retenus',
      'premier et dernier jour comptés dans la durée de la période',
      'dernier jour de l\'exercice compté dans la part',
      'période sans date de début ou de fin : aucun montant',
      'période déduite et non imprimée : écriture « à prouver »'
    ],
    sans_code: [],
    hors_regle: []
  },
  'chelsy-fnp-408': {
    essais: [
      'une facture de l\'année suivante pour une autre année n\'est pas une charge de l\'exercice',
      'la charge est écrite au 31/12, pas à la date de la facture',
      'la charge à payer est au compte des factures non parvenues, pas au fournisseur',
      'compte 408 des réglages',
      'facture lue par programme : reçue l\'année suivante, rattachée à la clôture de l\'exercice',
      'à la réception, la charge à payer est soldée',
      'à la réception, seul l\'écart avec la charge à payer passe en charge',
      'une charge à payer sans facture reçue reste ouverte : « à prouver »'
    ],
    sans_code: [],
    hors_regle: []
  },
  'chelsy-don-charge': {
    essais: [
      'un don débité dans l\'exercice n\'a pas d\'écriture de dette',
      'au journal, un don débité dans l\'exercice n\'est pas compté deux fois',
      'un reçu daté d\'une autre année n\'est pas une charge de l\'exercice',
      'charge à la date du reçu, pas au débit du chèque',
      'sans reçu lu, aucune charge : « à prouver »',
      'le don non débité est une dette en compte de tiers, pas une sortie de banque'
    ],
    sans_code: [],
    hors_regle: [
      'car le compte de banque suit le relevé'
    ]
  },
  'chelsy-don-annee': {
    essais: [
      'date de versement d\'un autre exercice que la clé : à prouver, jamais une charge de l\'exercice',
      'charge datée du versement imprimé, jamais du débit en banque',
      'règle d\'année absente ou pas « pro » : à prouver',
      'dette au compte de tiers, auxiliaire du don, au 31/12 quand le chèque est débité après la clôture',
      'chèque débité dans l\'exercice : la ligne de banque solde la dette du don (reliée, même lettrage)',
      'débit avant la date du versement : à prouver',
      'montant égal au centime',
      'débit vu seulement jusqu\'au 31/03 de N+1 : sinon à prouver',
      'deux débits possibles : à prouver, jamais un choix',
      'limite écrite dans l\'entrée du don : date de remise = impression de l\'organisme',
      'borne de l\'impôt identique avec ou sans le fait : la charge du don est rajoutée'
    ],
    sans_code: [],
    hors_regle: [
      'fixe l\'année de départ de la réduction.'
    ]
  },
  'chelsy-don-reintegre': {
    essais: [
      'montant réintégré = débit du compte de don dans l\'écriture reliée au reçu',
      'seul le compte de don des réglages est lu',
      'plusieurs reçus de l\'exercice : aucun montant',
      'plusieurs écritures de don : aucun montant',
      'le don est réintégré en 330, pas en 350',
      'sans réduction au journal : 0 lu en 350',
      'balance du journal absente : aucun montant, jamais 0',
      'balance du journal vide : aucun montant, jamais 0',
      'réduction trouvée au journal : aucun montant en 350, nature à lire',
      'mouvement de réduction soldé : aucun montant, jamais 0'
    ],
    sans_code: [
      'imputation ou report à déterminer quand le résultat fiscal sera prouvé ;',
      'organisme éligible et parrainage à vérifier sur le reçu lu par programme'
    ],
    hors_regle: []
  },
  'chelsy-corrections-qp-sci': {
    essais: [
      'SCI sans déclaration 2072 imprimée : aucun montant',
      'comptes d\'un autre exercice de la SCI : aucun montant',
      'résultat de l\'exercice : bénéfice en 330, perte en 350',
      'résultat d\'avant passé en produit : déduit en 350',
      'résultat d\'avant passé en charge : réintégré en 330',
      'montant de l\'exercice = ligne 28 de la 2072, pas le résultat comptable',
      'ligne 28 non lue : aucun montant, aucun repli sur le résultat comptable',
      'montant d\'avant = écriture du journal',
      'la ligne d\'avant dit que l\'imposition de l\'année précédente et le procès-verbal ne sont pas lus',
      'cases 330 et 350 toujours « à prouver »'
    ],
    sans_code: [],
    hors_regle: []
  },
  'chelsy-qp-sci-sans-pv': {
    essais: [
      'SCI sans déclaration 2072 imprimée : aucune écriture',
      'montant = résultat de l\'année précédente de la SCI, pas celui de l\'année',
      'résultat de l\'année précédente lu dans sa colonne, pas dans celle de l\'année',
      'comptes d\'un autre exercice de la SCI : aucune écriture',
      'part = parts de la société sur parts totales',
      'sans PV d\'attribution prouvé : aucune écriture',
      'pièces à fournir : seulement celles qui manquent',
      'perte avec PV lu : jamais écrite',
      'compte 655 de la perte : « à prouver »',
      'résultat de l\'année précédente gardé en réserve ou en report, ou non lu : aucune écriture',
      'report à nouveau ou réserve dans les capitaux propres : affectation non lue',
      'capitaux propres différents du capital plus le résultat : affectation non lue',
      'nombre total de parts changé dans l\'année : non lu',
      'parts de la société entrées, sorties ou cédées dans l\'année : non lues',
      'bénéfice prouvé : compte courant au débit, produit au crédit',
      'compte 761 des réglages pour un bénéfice',
      'perte : statut sur le compte courant et la charge',
      'compte 655 des réglages pour une perte',
      'sans comptes de la SCI : jamais « prouvé »',
      'compte 455 du compte courant : « à prouver »'
    ],
    sans_code: [],
    hors_regle: [
      'la part fiscale (corrections extra-comptables) reste hors de cette règle, sans montant.'
    ]
  },
  'usage-prive-partiel': {
    essais: [
      'la clé suit les nuits louées, pas l\'année entière',
      'aucune clé quand la surface louée n\'est pas prouvée',
      'des pièces du logement louées à l\'année : la clé reste « à prouver »',
      'journal : une dépense d\'un bien à usage mixte garde la réserve « part privée à retirer »'
    ],
    sans_code: [
      'Bien loué en partie et utilisé en partie à titre privé : clé de répartition des charges'
    ],
    hors_regle: []
  },
  'lmnp-cle-part-privee': {
    essais: [
      'diviseur 366 une année bissextile',
      'une nuit déclarée sans preuve de date n\'entre pas dans la clé',
      'une plateforme sans relevé annuel égal : aucune clé',
      'même nuit louée deux fois : aucune clé',
      'nuits signalées « à vérifier » : aucune clé',
      'méthode affichée pour un loueur professionnel : charges communes × clé',
      'statut du loueur non lu : aucune méthode, « à prouver »',
      'méthode affichée pour un loueur non professionnel : charges communes entières',
      'non professionnel : valeur locative de la période privée dite « à prouver », jamais supposée',
      'méthode affichée : frais des voyageurs en entier',
      'journal : la dotation d\'un bien à usage mixte reste « à prouver », part privée à répartir',
      'le taux 120/365 lu chez le cabinet ne remplace jamais une clé que les nuits ne prouvent pas'
    ],
    sans_code: [
      'Loueur professionnel : seules les charges communes × clé sont déduites ;',
      'non professionnel : charges communes entières et valeur locative de la période privée ajoutée au résultat ;',
      'frais propres aux voyageurs déduits en entier.',
      'Limites : vaut pour un logement que le loueur occupe lui-même hors location (un jour vacant d\'un bien toujours offert à la location n\'est pas privé) ;',
      'l\'amortissement est aussi à répartir, avant toute écriture de charge.'
    ],
    hors_regle: []
  },
  'part-pret-prix-acte': {
    essais: [
      'la fraction est appliquée au montant du prêt, numérateur sur dénominateur',
      'capital dû au 31/12 (case 156) : part du lot, pas le prêt entier',
      'intérêts de l\'année (case 294) : part du lot, pas le prêt entier',
      'intérêts courus au 31/12 : part du lot, pas le prêt entier',
      'intérêts courus, part absente des réglages : aucun montant, jamais le prêt entier',
      'calcul en fraction, jamais par un pourcentage arrondi',
      'une fraction non réduite est refusée',
      'une fraction plus grande que 1 est refusée'
    ],
    sans_code: [
      'Prêt commun à plusieurs lots achetés par le même acte : part du lot loué = prix du lot / prix total des lots de l\'acte,',
      'Ne vaut pas si l\'offre ou l\'acte de prêt affecte un montant à chaque lot, ou finance autre chose que ces prix'
    ],
    hors_regle: [
      'Aucun texte lu ne fixe la répartition d\'un prêt : le prêt suit le prix qu\'il a payé, par analogie avec la ventilation du coût d\'actifs acquis ensemble.'
    ]
  },
  'lmnp-dettes-plus-un-an': {
    essais: [
      'capital restant après la dernière échéance de l\'exercice suivant, pas au 31/12',
      'tableau qui s\'arrête avant : illisible, jamais 0',
      'un prêt sans tableau : aucun total',
      'un autre emprunt au bilan sans tableau : aucun total',
      'part du bien appliquée au capital restant',
      'déblocage après la clôture : « à prouver »',
      'intérêts ajoutés au capital après la clôture : « à prouver »',
      'nouveaux intérêts différés après la clôture : « à prouver »',
      'pause ou report des échéances après la clôture : « à prouver »',
      'remboursement du capital interrompu après la clôture : « à prouver »',
      'intérêts différés encore dus un an après : « à prouver »',
      'part du bien sans preuve : aucun montant, jamais 0',
      'part encore à trancher : montant montré, « à prouver »'
    ],
    sans_code: [
      'appliqué à partir de l\'exercice 2025, premier exercice refait, imprimé lu dans son édition 2026 (exercices clos en 2025)'
    ],
    hors_regle: []
  },
  'lmnp-pret-hors-bilan': {
    essais: [
      'un prêt déclaré hors bilan compte pour 0 dans la case 195',
      'prêt qui a un compte d\'emprunt : déclaration refusée',
      'FEC absent ou incomplet : déclaration refusée',
      'journal : l\'échéance de ce prêt va au compte de l\'exploitant, pas en charge',
      'déclaration de 2025 jamais reprise pour 2026',
      'sans déclaration : « à prouver », jamais 0',
      'compte de dette inconnu au FEC, même soldé : déclaration refusée',
      'case 156 déposée différente des prêts connus : déclaration refusée',
      'intérêts de ce prêt passés en charges par le cabinet : dits dans la cause'
    ],
    sans_code: [
      'Prêt contracté pour un usage privé, dont ni les comptes de dettes ni le bilan déposé de l\'exercice ne portent le capital : tenu pour étranger à l\'activité de cet exercice, donc 0 dans la case 195 ;'
    ],
    hors_regle: [
      'Le bilan déposé est la trace du choix de l\'exploitant ; un oubli du cabinet n\'est pas exclu.'
    ]
  },
  'lmnp-dette-facture-cloture': {
    essais: [
      'facture d\'un autre exercice : pas une dette de l\'exercice',
      'facture payée avant la clôture : pas une dette',
      'facture payée le 31 décembre même : pas une dette',
      'facture déjà reliée à un paiement de l\'exercice : jamais écrite deux fois',
      'la charge est au débit, le fournisseur au crédit',
      'fournisseurs au compte 401000',
      'écriture datée du 31 décembre, pas du paiement',
      'montant entier de la facture, TVA comprise',
      'facture de conciergerie : compte 622620',
      'la réserve est écrite sur chaque ligne',
      'facture d\'assurance : compte de sa nature, pas celui de la conciergerie',
      'écriture jamais « prouvée »',
      'dette au 401 jamais annulée au 1er janvier',
      'le paiement débite le 401 de la dette, jamais son compte de charge',
      'paiement non prouvé : jamais une charge, compte d\'attente',
      'intérêts courus annulés au 1er janvier',
      'produits à recevoir annulés au 1er janvier',
      'annulation en sens inverse',
      'annulation datée du 1er janvier suivant',
      'dotation jamais annulée au 1er janvier',
      'facture au montant non vérifié : listée, jamais écrite',
      'facture notée « à vérifier » : listée, jamais écrite',
      'paiement absent : listée, jamais écrite',
      'dette que son paiement ne prouve pas : listée, jamais écrite',
      'nature hors liste : listée, jamais écrite'
    ],
    sans_code: [
      'Facture d\'une conciergerie ou d\'un gérant : rémunérations d\'intermédiaires et honoraires (622) pour le tout,',
      'Les écritures de rattachement de fin d\'année (produits à recevoir 418, factures non parvenues 408, intérêts courus 1648, charges constatées d\'avance 486) sont reprises en sens inverse au 1er janvier suivant,'
    ],
    hors_regle: [
      'moyen technique qui évite de compter deux fois la même charge ou le même produit ; aucun texte lu n\'impose l\'extourne.'
    ]
  },
  'lmnp-affiliation-loueur': {
    essais: [
      'recettes de passage au-dessus du seuil : affilié',
      'recettes égales au seuil : pas dépassé',
      'réglage du seuil = 23 000 €, pas plus haut',
      'réglage du seuil = 23 000 €, pas plus bas',
      'un loueur professionnel est affilié même sans clientèle de passage',
      'recettes de passage inconnues : jamais « non »',
      'statut non tranché : jamais « non »',
      '« non » demande aussi la case 218 au plus au seuil',
      '« non » demande aussi les recettes lues au plus au seuil',
      'année pas relue : rien de jugé',
      'les cas non lus sont écrits dans les réserves du statut'
    ],
    sans_code: [],
    hors_regle: []
  },
  'lmnp-interets-courus': {
    essais: [
      'intérêts de l\'échéance qui suit le 31/12, pas de celle d\'avant',
      'prêt sans échéance lue après le 31/12 : aucun montant, jamais 0',
      'seul le tableau en vigueur au 31/12 est lu',
      'intérêts limités aux jours courus, pas comptés en entier',
      'jours réels entre les deux échéances, pas 30',
      'jours comptés jusqu\'au 31/12, pas un de plus',
      'part du bien appliquée, pas le prêt entier',
      'un seul arrondi, après la part',
      'intérêts payés comptés',
      'variation des intérêts différés comptée',
      'intérêts capitalisés comptés',
      'exercice 2025 : compte 164800',
      'exercice 2024 : compte 168840',
      'le changement de compte commence à l\'exercice 2025',
      'montant toujours « à prouver », jamais prouvé',
      'le prélèvement pas encore contrôlé en banque est dit dans la cause',
      'intérêts courus à l\'ouverture : signalés par une cause, un compte égal sans eux n\'est plus dit égal (contrôle des régularisations)'
    ],
    sans_code: [
      'L\'ouverture (31/12 précédent) est un écart de l\'exercice précédent, jamais mélangé'
    ],
    hors_regle: [
      'la banque peut compter en 30/360, l\'écart tient dans les jours du mois.'
    ]
  },
  'lmnp-limite-39c': {
    essais: [
      'les charges des biens réduisent la limite',
      'les dotations ne réduisent pas la limite',
      'une écriture d\'un autre exercice ne compte pas',
      'une écriture d\'ouverture ne compte pas',
      'le compte 704 est un loyer',
      'le compte 705 est un loyer',
      'le compte 707 est un loyer',
      'le compte 709 est un loyer',
      'le compte 703 n\'est pas un loyer',
      'le compte 706 est un loyer',
      'le compte 708 est un loyer, nature à confirmer',
      'un autre produit (758) n\'entre pas dans la limite',
      'impôt sur les bénéfices en charge (compte 695) : calcul refusé',
      'un compte voisin ou jamais vu est retranché',
      'frais de comptabilité déclarés : sortis des charges',
      'compte dont le nombre de lignes a changé : déclaration refusée',
      'déclaration faite pour un autre FEC : refusée',
      'déclaration d\'un autre exercice : jamais reprise',
      'la CFE (635100) réduit la limite',
      'la dotation de l\'année passe avant le report',
      'le report ne dépasse pas ce qui reste de la limite',
      'limite nulle ou négative : rien de déduit',
      'dotation plus grande que la limite : le surplus n\'est pas déduit',
      'un déficit est affiché tel quel, pas ramené à 0',
      'un bénéfice est affiché tel quel, pas ramené à 0',
      'la case déposée est rendue telle quelle à côté du calcul',
      'l\'écart avec le dépôt est dit'
    ],
    sans_code: [
      'Limite de déduction des amortissements d\'une location meublée exploitée par une personne physique = loyers acquis − autres charges afférentes aux biens, hors dotations aux amortissements, sur l\'ensemble des biens loués.',
      'tout autre produit reste hors de la limite tant que sa nature n\'est pas prouvée (une dépense du propriétaire mise par contrat à la charge du locataire majore le loyer, § 50).',
      'Toute autre charge est retranchée, sauf les frais de comptabilité, liés à l\'activité et non au bien (§ 70), quand leur compte a été lu ligne par ligne et déclaré pour l\'exercice.',
      'le texte ne fixe aucune durée au report.',
      'Non tranché : loyers à ventiler entre biens amortissables et non amortissables (§ 50).',
      'Non détecté par le programme : bien loué une partie de l\'exercice (§ 1 : la limite ne vise que la fraction d\'amortissement de la période de location).'
    ],
    hors_regle: []
  },
  'lmnp-part-fonciere-lot': {
    essais: [
      'avis de plusieurs lots sans part écrite : « à prouver », jamais l\'avis entier',
      'deux avis fonciers la même année : la part n\'est appliquée à aucun',
      'bien à usage mixte : « à prouver », même avec une part écrite',
      'la part du lot est appliquée à l\'avis, pas l\'avis entier',
      'débit plus petit que le total de l\'avis : « à prouver »',
      'débit plus grand que le total de l\'avis : « à prouver »',
      'part sans source : refusée',
      'source qui nomme une autre année : refusée',
      'part arrondie au centime le plus proche, pas au centime du dessous',
      'part d\'une autre année jamais reprise',
      'part absente : « à prouver », jamais l\'avis entier',
      'part écrite en taux décimal : « à prouver », jamais l\'avis entier',
      'fraction non réduite, nulle ou plus grande que 1 : « à prouver », jamais l\'avis entier'
    ],
    sans_code: [
      'Un seul avis de taxe foncière pour plusieurs lots d\'une même commune, dont un seul est en location meublée au réel toute l\'année :',
      'part du lot loué = valeur locative cadastrale brute de ses locaux / total des valeurs locatives de l\'avis (2 × les bases imprimées, la base étant 50 % de la valeur locative),',
      'appliquée au montant total de l\'avis payé, ordures ménagères et frais compris.',
      'Condition : mêmes taxes et mêmes taux sur toutes les lignes de l\'avis, contrôlés par le rapport cotisations / base ; sinon à prouver.',
      'Valeurs lues sur des pièces de l\'administration de l\'année même (avis foncier ; pour le lot : avis de taxe d\'habitation, fiche du local ou relevé de propriété) ;',
      'le lot est relié à son local par une pièce qui écrit les deux.'
    ],
    hors_regle: [
      'Clé déduite du mode de calcul de l\'impôt, aucun texte lu ne traitant ce partage ; les bases étant arrondies à l\'euro, la part est exacte à moins de 1 € près et le centime est une convention.'
    ]
  },
  'chelsy-dat-classement': {
    essais: [
      'le compte 512 du dépôt à terme reste « à prouver »',
      'intérêts courus que le relevé n\'imprime pas : dits « à prouver »'
    ],
    sans_code: [
      'disponibilités (subdivision du compte 512), valeurs mobilières de placement ou créances assimilées (compte 508), ou immobilisation financière ;',
      'le classement et les intérêts courus du cabinet restent « à prouver » et ne sont pas modifiés',
      'le classement et les intérêts courus du cabinet restent « à prouver » et ne sont pas modifiés'
    ],
    hors_regle: []
  },
  'chelsy-sci-compte-2': {
    essais: [
      'parts de l\'entité non lues pour l\'exercice : compte du cabinet gardé, R-PARTS',
      'solde jugé = solde du compte au journal de l\'appli (balance du premier passage)',
      'à-nouveaux de N lus dans l\'ouverture rangée (pas le FEC N-1) : R-HISTO quel que soit le sens, jamais « prouve »',
      'subdivision ou alternative de la SCI mouvementée dans l\'exercice : R-HISTO, solde réparti jamais jugé',
      'compte du cabinet absent du FEC N-1 : solde de départ non lu, R-HISTO (jamais un 0 pris pour un à-nouveau lu)',
      'à-nouveau du journal différent de la clôture du FEC N-1 : R-HISTO, même pour un solde créditeur',
      'solde non entier : R-SOLDE, raison propre',
      'lecture du FEC N-1 coupée : R-PLAFOND, même pour un solde créditeur',
      'chaîne des à-nouveaux rompue entre deux FEC lus : historique coupé, R-HISTO',
      'solde de départ de N non tiré du FEC N-1 (FEC N-1 absent) : R-HISTO, jamais un 0 pris pour repère',
      'solde de l\'historique différent du solde jugé : R-HISTO',
      'lecture des FEC anciens arrêtée au premier exercice manquant, dit dans la raison',
      'FEC anciens lus seulement si une SCI peut être jugée',
      'nombre de lignes du jeu FEC N-1 illisible : lecture coupée (même contrôle que les anciens)',
      'repère = la DERNIÈRE écriture au solde cumulé ≤ 0, jamais la première',
      'sans écriture ≤ 0, repère = dernier à-nouveau ≤ 0 lu',
      'à-nouveau de chaque exercice lu compté (le dernier à-nouveau ≤ 0, pas le premier)',
      'débit dont la contrepartie est une banque de la liste = fonds versés',
      'TOUTES les contreparties créditrices sur une banque : écriture mêlée ou banque hors liste, R-ECRITURE',
      'débit contre un compte hors banques et hors contreparties admises : R-ECRITURE',
      'fonds versés comptés APRÈS le repère seulement',
      'fonds versés nuls : subdivision 467 de la SCI, R-467',
      'fonds versés égaux au solde : 2674 de la SCI (≥, pas >)',
      'fonds versés entre 0 et le solde : à prouver R-MIXTE, aucun partage',
      'solde créditeur, SCI non associée : subdivision 468 de la SCI, R-468',
      'solde créditeur jamais jugé par les fonds versés (jamais 267)',
      'SCI associée de l\'entité (nom d\'une source nommée, égal après normaliserNom) : 455 gardé, R-ASSOCIEE',
      'personne morale associée hors de la liste fermée associes_non_sci : R-ASSOCIES',
      'nom d\'associé comparé à égalité stricte, jamais « commence par »',
      'premier exercice lu ouvert débiteur sans solde ≤ 0 ensuite : R-HISTO avec ce qui manque',
      'compte choisi : toutes les lignes du compte du cabinet (455) renvoyées à la subdivision, plus rien en 455',
      'compte décidé retiré ENSEMBLE des comptes à prouver et des alternatives',
      'subdivisions réglées en 467, 468 et 2674 seulement (jamais 451 ni 458)',
      'règle dont la première année est illisible : jamais appliquée (R-REGLE)',
      'associés des statuts différents de ceux de l\'attestation : compte du cabinet gardé, R-ASSOCIES',
      'attestation non signée : R-ASSOCIES',
      'à prouver : compte du cabinet gardé avec ses autres comptes possibles',
      'décision à prouver : réglage inchangé (rien n\'est renvoyé)',
      'écart au grand livre « expliqué » (présentation) seulement à solde égal',
      'liasse lue sur les décisions du jeu journal : le compte décidé ne rend plus « à prouver » les cases du bilan, 173 vers 175',
      'solde nul : rien dérivé (réglage brut), 2033-C identique avec et sans la décision',
      'borne IS identique quel que soit l\'état du point « compte SCI »',
      'compte courant de SCI en 2674 jamais lu comme un titre hors SCI',
      'résultat différent entre les deux passages : premier passage gardé, R-PASSAGES',
      'solde des comptes d\'une SCI différent entre les deux passages : premier passage gardé, R-PASSAGES',
      'SCI décidée : alternatives du compte du cabinet gardées pour l\'anti-doublon de la quote-part',
      'anti-doublon de la quote-part : alternative du compte du cabinet surveillée après la décision'
    ],
    sans_code: [],
    hors_regle: [
      'règle (A) de l\'expert :'
    ]
  },
  'chelsy-sci-compte': {
    essais: [
      'le réglage inscrit le 455000 (compte courant d\'une SCI) aux comptes à prouver',
      'le réglage y inscrit aussi le 455001 (avance à une SCI)',
      'le réglage y inscrit aussi le 455002'
    ],
    sans_code: [
      'Créance de la société sur une SCI dont elle est associée (quotes-parts de résultat attribuées non versées, avances) : jamais en 455, qui enregistre les fonds mis à la disposition de la société par ses propres associés ;',
      'en 267 seulement si un prêt octroyé est prouvé (convention) ou si la somme est un versement obligatoire de fonds supplémentaires non inscrit au capital (statuts ou appel de fonds lus) ;',
      'sinon en compte de tiers (451 ou 467, à prouver) ;'
    ],
    hors_regle: [
      'et le montant n\'en dépend pas'
    ]
  },
  'chelsy-notaire-frais': {
    essais: [
      'frais de l\'exercice écrits au compte de leur nature',
      'libellé qui répond à deux natures : à prouver, aucune écriture',
      'frais transférés réintégrés en 330, une seule fois',
      'FEC de l\'exercice précédent qui porte déjà le notaire : pas de correction',
      'FEC de l\'exercice précédent absent : pas de correction',
      'correction écrite au compte de correction du réglage',
      'versement d\'un tiers inconnu : à prouver, aucune écriture',
      'compte courant de l\'associé écrit « à prouver »',
      'correction réintégrée en 330',
      'solde calculé différent du solde imprimé : à prouver',
      'dernier relevé hors de l\'exercice : à prouver'
    ],
    sans_code: [],
    hors_regle: [
      'Frais imputés au compte de l\'entité sur le relevé du notaire :',
      'la provision versée n\'est pas une charge ;',
      'sinon « à prouver », aucune écriture'
    ]
  },
  'chelsy-notaire-tiers-preuve': {
    essais: [
      'payeur associé personne morale ou autre personne : à prouver',
      'homonymes parmi les associés : payeur ambigu, à prouver',
      'jambe prouvée : la ligne de banque de l\'associé est dans sa preuve',
      'montant différent d\'un centime : à prouver',
      'débit après le crédit du notaire ou avant la fenêtre : à prouver',
      'deux lignes possibles : à prouver, jamais un choix',
      'libellé sans le motif de config : à prouver',
      'fenêtre non couverte par les relevés du compte du tiers : à prouver',
      'une ligne pour deux crédits du notaire : à prouver',
      'jambe prouvée : compte courant de l\'associé prouvé à la balance',
      'statuts mis à jour après le débit : à prouver',
      'associés des statuts différents de ceux de l\'attestation : à prouver',
      'attestation non signée : à prouver'
    ],
    sans_code: [],
    hors_regle: [
      'sans convention : avance remboursable sans intérêts, tant qu\'aucune décision d\'augmentation de capital ni d\'abandon n\'est écrite.',
      'Paiement de l\'exercice précédent absent des comptes approuvés = correction d\'erreur passée dans l\'exercice où elle est constatée (PCG 122-6).'
    ]
  },
  'lmnp-sejours-a-cheval': {
    essais: [
      'seule la part des nuits passées au 31/12 est retenue, pas le séjour entier',
      'la créance est écrite au compte 418',
      'la créance part du net versé par la plateforme, pas du brut (arrondi de la créance non prouvé)',
      'le jour du départ n\'est pas une nuit',
      'la nuit du 31/12 est comptée dans l\'exercice',
      'le produit est arrondi une seule fois, à la fin',
      'le produit suit la même part de nuits que la créance',
      'la commission est la différence entre le produit et la créance, pas la commission du séjour entier',
      'séjour à cheval sur l\'ouverture (autre profil) : seule la nuit de l\'exercice est au loyer',
      'les nuits d\'avant sont comptées de l\'arrivée au 1er janvier, pas une de plus',
      'profil principal, Airbnb : seules les nuits de l\'exercice sont au loyer',
      'la part d\'avant du brut est arrondie comme au 418, le reste est à l\'exercice',
      'le net est partagé par les mêmes nuits',
      'la commission de l\'exercice est la différence des deux parts, pas la commission entière',
      'la part d\'avant est listée à part, avec ses nuits',
      'la ligne du compte de la plateforme reste à prouver, même si le versement entier est retrouvé',
      'la famille est dite incomplète',
      'profil principal : la ligne du compte de la plateforme reste à prouver',
      'versé avant l\'exercice : trois lignes à prouver, avec la raison du versement hors de l\'exercice',
      'profil principal : versement daté d\'avant l\'exercice, la raison dit que la part qui reste dépend de la date du crédit en banque',
      'taxe Booking imprimée à zéro : montant hors taxe pas sûr, aucun partage',
      'sans partage, le séjour écrit en entier garde sa réserve « nuits d\'un autre exercice »',
      'Airbnb de 28 nuits : jamais partagé',
      'seuil propre à Airbnb : un séjour Booking de 28 nuits est partagé',
      'même numéro sur deux lignes de séjour, toutes années : jamais partagé',
      'ligne sans numéro de réservation : jamais partagée',
      'profil principal : dates de la ligne différentes de celles du jeu « nuits » : jamais partagé',
      'profil principal : doute propre à la ligne (statut, taxe, montant non imprimé) : jamais partagé',
      'Abritel payé avant l\'exercice, connu du jeu « nuits » : listé sans loyer écrit',
      'séjour déjà versé avec des nuits après le 31/12 : signalé par une cause',
      'départ le 1er janvier : rien à signaler',
      'autre profil : séjour versé avant la clôture et fini après, listé « produit trop faible »',
      'la cause dit que le versement n\'est pas encore contrôlé en banque',
      'le total est écrit « à prouver »',
      'Abritel : loyer et commission partagés restent à prouver, avec la raison'
    ],
    sans_code: [
      'Loyer d\'un séjour de location meublée : produit acquis au fur et à mesure des nuits passées, quelle que soit la date de versement par la plateforme.',
      'Séjour commencé avant le 1er janvier et fini dans l\'exercice : seules les nuits de l\'exercice sont écrites ;',
      'Elle y solde la créance de l\'ouverture si elle y est ;',
      'créance au 418 : écriture non faite, comptes laissés ouverts.',
      'le 487 de l\'ouverture n\'est pas repris en produit pour ce séjour : il se solde avec ce compte, écriture non faite.',
      'Ce partage remplace l\'extourne du 418 à l\'ouverture : jamais les deux pour un même séjour.',
      'ménage compris dans le brut sans montant séparé : il suit les nuits, choix de méthode ;',
      'ménage facturé à part : non traité ici.',
      'facture au mois sans le montant du séjour,',
      'tant qu\'il n\'est pas traité, le produit de l\'exercice peut être faux (trop fort si le séjour est écrit en entier, trop faible s\'il n\'est pas écrit).',
      'facture Booking du mois : des nuits de l\'année précédente encaissées dans l\'exercice peuvent rester comptées dans son produit'
    ],
    hors_regle: [
      'les deux exercices ne redonnent le total que si le précédent a suivi le même partage.',
      'Le partage par nuits est un choix de méthode : aucun texte lu n\'impose la nuit comme unité.',
      'Le passage cité ne vise que les produits : partager la commission au même prorata est aussi un choix de méthode.'
    ]
  },
  'lmnp-taxe-sejour-par-plateforme': {
    essais: [
      'une ligne de banque de reversement de la taxe classée au 706 est un écart',
      'une règle de classement qui met un libellé de taxe de séjour au 706 est trouvée',
      'une règle de reversement qui écrit au 706 est trouvée',
      'taxe à reverser par le loueur comprise dans le montant brut : écart « taxe dans le 706 »',
      'Airbnb : une taxe sur chaque réservation, pas sur une partie',
      'Abritel : un séjour payé mais absent du rapport de taxe est dit',
      'Booking : aucune taxe retenue par la plateforme sur un séjour : « à prouver »',
      'Abritel : taxe à reverser par le loueur au rapport : « à prouver »',
      'Abritel : taxe versée par la plateforme nulle : « à prouver »',
      'revenus moins frais différents du montant imprimé : rôle de la plateforme non vérifié, « à prouver »',
      'taxe à reverser et reversement en banque différents : « à prouver »',
      'Airbnb : réservation annulée à taxe nulle ou vide : pas comptée comme un séjour',
      'Airbnb : réservation annulée avec une taxe imprimée : comptée comme les autres',
      'séjour déclaré payé en direct : « à prouver »'
    ],
    sans_code: [
      'Taxe de séjour d\'un meublé de tourisme, régime au réel (régime de la commune à vérifier ; au forfait, elle est due par le loueur et sort de cette règle) :',
      'l\'indemnité reçue reste une recette.'
    ],
    hors_regle: [
      'due par le voyageur non domicilié dans la commune, sauf exonération, par nuitée passée, collectée pour la collectivité ;'
    ]
  },
  'lmnp-tva-franchise-en-base': {
    essais: [
      '« franchise » n\'est pas écrit quand la pièce de l\'année précédente manque',
      '« franchise » exige l\'article 293 B dans sa source',
      'pièces d\'une autre année : « à prouver »',
      'une raison écrite, sans pièce, ne remplit pas la condition',
      'en franchise, ligne au 4456 ou au 4457 : écart',
      'en exonération, ligne au 4456 : écart',
      'admise seulement au compte réservé',
      'admise seulement avec la facture rangée',
      'taux × commission hors taxe, au centime',
      'une facture ne justifie qu\'une ligne',
      'écrite au journal, taux × total dû hors taxe de la facture, au centime',
      'écrite seulement si la facture porte la mention d\'autoliquidation',
      'débit du compte des commissions, aucune TVA déductible',
      'bureaux : statut écrit à part',
      'la liste des règles d\'autoliquidation est vide dans le réglage'
    ],
    sans_code: [
      'recettes de l\'année précédente au plus égales à 85 000 € et de l\'année à 93 500 €, dont autres services au plus 37 500 € et 41 250 € (année civile, hors taxe ; par prudence toutes les recettes du loueur sont additionnées, même exonérées), aucune option ;',
      'Un chiffre lu seulement dans les comptes du cabinet ne prouve rien.',
      'En franchise ou en exonération : aucune TVA collectée (4457) ni déduite (4456).'
    ],
    hors_regle: []
  },
  'lmnp-compte-sur-piece': {
    essais: [
      'un devis, un contrat ou une attestation ne donne pas de compte de charge',
      'un avis de taxe foncière va au 635120',
      'un avis d\'impôt sans remarque, donc sans impôt nommé : attente',
      'taxe foncière et taxe d\'habitation sur la même remarque : attente',
      '« ce n\'est pas une taxe foncière » : attente',
      'un appel de fonds va au 614000',
      'une assurance du bien loué va au 616120',
      'une assurance de prêt : attente',
      'ligne classée par une règle d\'assurance de prêt : attente, même si la pièce ne le dit pas',
      '« reconduction automatique » n\'est pas pris pour une assurance auto',
      'une fourniture consommable va au 606300',
      '500 € juste sont admis',
      'au-dessus de 500 € : attente',
      'deux pièces de 300 € payées ensemble : la dépense entière dépasse 500 €, attente',
      'une prestation de ménage : attente',
      'un meuble ou un équipement à petit prix : compte d\'attente',
      'le compte choisi sur la pièce n\'est jamais « prouvé »',
      'appel de fonds : la réserve dit les fonds de travaux et les gros travaux',
      'appel de fonds sans période lue : réserve « période non lue »',
      'période qui déborde sur l\'exercice suivant : réserve « période à répartir »',
      'bien à quote-part : réserve « part privée à retirer »',
      'biens à quote-part non fournis : réserve',
      'nature hors liste : attente',
      'bien non noté : attente',
      'bien inconnu ou « commun » : attente',
      'bien différent du dossier où la pièce est rangée : attente',
      'pièce notée « à vérifier » à la lecture : attente',
      'pièce datée de l\'exercice précédent : attente',
      'pièce sans date : attente',
      'période finie avant l\'exercice : attente',
      'période commencée après l\'exercice : attente',
      'montant de la pièce différent du montant payé : attente',
      'montant de la pièce non vérifié : attente',
      'pièce dans une autre devise : attente',
      'crédit du même montant dans les jours qui suivent : attente',
      'au-delà de 90 jours, le crédit n\'arrête plus la ligne',
      'à 90 jours juste, le crédit arrête encore la ligne',
      'deux pièces de comptes différents : la ligne entière en attente',
      'montant relié par une lecture d\'image seulement : attente',
      'verdict autre que « reliée » : attente',
      'même identifiant de pièce présent deux fois : attente',
      'pièce d\'une autre société : attente'
    ],
    sans_code: [
      'fourniture d\'entretien consommable, ou petit outillage gardé par le loueur, dont la dépense entière est au plus de 500 € toutes taxes comprises (donc aussi hors taxes) → 6063.'
    ],
    hors_regle: [
      'car la tolérance de 500 € vise les matériels et outillages et le mobilier de bureau, et exclut les biens dont l\'utilisation est l\'objet même de l\'activité ; aucun texte lu ne l\'étend aux meubles loués.',
      'Aucun texte lu n\'impose d\'enregistrer au compte de charge avant la preuve complète : choix de présentation du brouillon, sans effet sur un résultat prouvé.'
    ]
  },
  'lmnp-loyers-bruts-commissions': {
    essais: [
      'Airbnb : la commission est écrite en charge à part, le loyer n\'est pas réduit',
      'Abritel : le brut et la commission sont écrits à part',
      'Booking : les ventes et la commission de la facture sont écrites à part',
      'Airbnb : frais non lus sur une réservation : ligne écartée, jamais une commission à zéro',
      'le 467 de la plateforme reçoit le brut moins la commission',
      'le versement en banque vient en déduction du 467 de la plateforme',
      'Abritel : brut moins commission différent du paiement lu : ligne écartée',
      'Airbnb : brut moins commission différent du montant imprimé : ligne écartée',
      'une régularisation négative est écrite : 467 au crédit, loyer au débit',
      'Airbnb : taxe non nulle à côté du loyer : réserve « peut-être comprise dans le brut »',
      'taxe illisible : même réserve',
      'Abritel : taxe pas prouvée reversée par la plateforme, même imprimée à zéro : même réserve',
      'Booking : la raison dit que la taxe n\'est pas lue sur la facture',
      'Airbnb : écriture à la date de la ligne lue, pas à la fin du mois',
      'Abritel : écriture à la date de la ligne lue, pas à la fin du mois',
      'Booking : écriture au dernier jour du mois facturé',
      'séjour entièrement passé l\'année d\'avant : pas écrit',
      'séjour entièrement passé l\'année d\'après : pas écrit',
      'départ le 1er janvier suivant : aucune nuit hors de l\'exercice, pas de réserve',
      'un séjour déjà au 418 n\'est pas écrit une deuxième fois',
      'une autre ligne de la même réservation n\'est pas écrite non plus',
      'une régularisation de cette réservation reste écrite',
      'séjour attendu au 418 mais jamais écrit : listé, pas écrit ici',
      'la somme de résolution est écrite avec la réserve « loyer ou indemnité » ; son compte n\'est pas comparé',
      'séjour commencé avant l\'exercice : réserve « nuits d\'un autre exercice »',
      'séjour fini après l\'exercice : même réserve',
      'séjour commencé avant la clôture, fini après et non écrit : produit manquant',
      'Booking : facture d\'un mois où un séjour a commencé l\'année d\'avant : réserve',
      'séjour absent du jeu des nuits : ses dates sont lues sur la ligne',
      'séjours lus sur un autre export que les loyers : Airbnb et Abritel refusés',
      'écritures de fin d\'année périmées : refusés',
      'écritures de fin d\'année absentes : refusés',
      'séjours à recevoir en erreur : refusés',
      'séjours à recevoir d\'une autre année : refusés',
      'versement de la plateforme déjà classé en recette : rien n\'est écrit',
      'même refus quand la banque porte un autre nom de la plateforme',
      'facture Booking reliée à un débit de banque : pas écrite',
      'autre pièce Booking reliée à un débit : rien n\'est écrit',
      'pièce reliée au vendeur non lu : rien n\'est écrit',
      'pièces reliées non lues : rien n\'est écrit',
      'document de la facture en double : pas écrite',
      'même ligne présente deux fois : écartée',
      'une ligne non écrite est listée avec sa raison',
      'l\'écriture d\'une réservation Airbnb sans versement rapproché n\'est pas « prouvée »',
      'l\'écriture d\'un paiement Abritel rapproché au centime est « prouvée »',
      'chaque reste est affiché pour son compte, avec son sens',
      'le reste d\'une plateforme est montré avec ses causes possibles',
      'un même compte pour deux biens est dit',
      'la TVA des commissions n\'est pas un sujet non calculé des plateformes : elle est jugée par sa famille (tva_commissions)'
    ],
    sans_code: [
      'La taxe de séjour n\'est jamais un loyer.',
      'l\'exercice suivant, son extourne évite le double.',
      'Le reste d\'un compte 467 est affiché avec ses causes possibles, jamais passé en charge ni en produit, jamais compensé avec celui d\'un autre intermédiaire ;',
      'au bilan, un reste créditeur se présente en 468.'
    ],
    hors_regle: []
  },
  'lmnp-sans-justificatif': {
    essais: [
      'une ligne interne, perso ou déjà classée en charge n\'est jamais touchée',
      'un choix sur une ligne qui n\'est pas au relevé est dit refusé (« ligne-inconnue »)',
      'verdict du rapprochement des pièces absent, périmé, manquant ou en double : refusée',
      'aucune recherche faite (ni mails ni documents) : « compter » est refusé à l\'enregistrement',
      'mail au même montant ou document possible : rien n\'est enregistré tant que la recherche du jour n\'a pas été montrée',
      'ligne présente deux fois au relevé : refusée',
      'justificatif retrouvé et relié : le refus dit « papier retrouvé »',
      'le rapprochement des pièces ne conclut pas « à prouver, sans aucune pièce » (pièce rangée possible) : refusée',
      'seule la personne connectée enregistre un choix : sinon refusé (401)',
      'montant de la ligne changé depuis la validation : elle est refusée',
      'libellé de la ligne changé depuis la validation : refusée',
      'logement non écrit : refusée',
      'logement différent de celui de la ligne : refusée',
      'nature inconnue ou non écrite : refusée',
      'année de la charge non écrite : le refus dit « année à dire »',
      'la liste des dépenses validées et son total portent le montant entier lu, sans TVA retirée',
      'les dépenses validées sont totalisées à part',
      'une dépense validée n\'est jamais « prouvée »',
      'décision retirée : l\'empreinte des décisions rangée avec le journal change',
      'un choix annulé est retiré des décisions rangées',
      'fourniture consommable : 606300',
      'réparation : 615200',
      'eau, énergie : 606100',
      'internet, téléphone : 626200',
      'assurance du logement : 616120',
      'fourniture ou réparation à 500 € juste : admise',
      'fourniture ou réparation au-dessus de 500 € : refusée',
      'nature « Meuble ou appareil » : jamais comptée, même validée (on ne juge que la nature choisie)',
      'nature « autre » : jamais comptée',
      'logement à part privée : refusée',
      'parts privées non fournies : refusée',
      'libellé portant « ECHEANCE PRET » : refusée',
      'ligne classée par la règle d\'une assurance de prêt : refusée',
      'ligne classée par la règle d\'un impôt : refusée',
      'libellé portant « IMPF » : refusée',
      'libellé portant « AMENDE » : refusée',
      'une recette n\'est jamais touchée',
      'crédit du même montant dans les 90 jours : refusée',
      'à 90 jours juste, encore refusée',
      'même montant déjà en charge ou en dette ailleurs : refusée',
      'année de charge écrite par le loueur différente de l\'exercice : refusée',
      'achat par carte de l\'année d\'avant : refusé',
      'virement à une personne ou chèque : « compter » refusé',
      'chèque : refusé',
      'service qui cache le bénéficiaire (PayPal) : refusé',
      'relevé qui ne dit pas le mode de paiement : refusé',
      'virement dont la règle nomme le bénéficiaire et la charge : pas « bénéficiaire inconnu »',
      'site de vente dont la livraison n\'est pas lue : refusé même sans remboursement',
      'marchand qui a remboursé, quel que soit le montant : refusé',
      'autre compte : pas pris pour un remboursement',
      'autre marchand : pas pris pour un remboursement',
      '180 jours juste refusés, 181 comptés',
      'remboursement déjà rattaché à un autre achat : ne compte pas',
      'sans décision, la dépense reste en attente, hors des charges',
      '« ne pas compter » : aucune charge'
    ],
    sans_code: [
      'Montant toutes taxes comprises (franchise en base, aucune TVA déduite), listé et totalisé à part, jamais « prouvé », annulable, avertissement affiché.',
      'Jamais : meuble, équipement, amélioration, nature « autre », part privée possible, prêt et son assurance, impôt, recette, amende, remboursement possible, montant déjà en charge, charge d\'une autre année.',
      'Ne change pas une déclaration déposée.'
    ],
    hors_regle: [
      'Aucun texte lu ne donne un droit à déduire sans pièce : l\'administration peut réintégrer la dépense ; seule tolérance lue : les menues acquisitions de produits consommables.'
    ]
  },
  'lmnp-gerant-brut': {
    essais: [
      'les provisions refacturées sont écrites au 706 avec le loyer',
      'gérant qui détaille le loyer « pour mémoire » : la révision en fait partie',
      'un loyer rendu est écrit en sens inverse',
      'les honoraires du gérant sont écrits en charge, jamais déduits du loyer',
      'l\'assurance des loyers impayés va au 616120',
      'un appel de fonds courant va au 614000',
      'la TVA imprimée après des honoraires est écrite avec eux, au même compte',
      'une TVA qui suit une assurance n\'est pas prise pour celle d\'honoraires',
      'le loyer est écrit contre le 467 du gérant',
      'un détail de libellé hors liste n\'est pas écrit en loyer',
      'détails dont la somme n\'est pas le total imprimé : aucun écart perdu',
      'encaissement d\'un autre mois que le compte rendu : rien d\'écrit',
      'réparation, achat ou libellé inconnu : pas écrit',
      'une ligne non écrite est listée avec sa raison',
      'appel de fonds avec un mot de plus : pas écrit comme un appel courant',
      'des honoraires de location marqués travaux (« ravalemt ») : pas écrits',
      'honoraires de location et travaux : listés avec la raison « travaux »',
      'gérant « pour mémoire » : un dépôt de garantie dans les lignes du mois, aucun loyer écrit',
      'taxe portée au débit et au crédit : reconnue comme compensée, rien d\'écrit',
      'débits différents du crédit : aucun écart perdu',
      'taxe de l\'exercice dont le paiement n\'est pas vu en banque : « à retrouver » est dit',
      'taxe d\'une autre année : dit',
      'écriture au dernier jour du mois du compte rendu',
      'impayés et avances au 31 décembre : leurs comptes sont cités dans la raison',
      'un virement imprimé par le gérant et absent de la banque est compté comme absent',
      'solde attendu : les lignes listées en sont retirées',
      'solde attendu : le solde de début en est retiré quand il n\'est pas dans les à-nouveaux',
      'solde de début déjà dans les à-nouveaux : pas retiré deux fois',
      'un même débit de banque ne sert pas à deux acomptes du propriétaire',
      'part des lots hors location meublée : sortie au 108',
      'virement sans récapitulatif à un centime près : listé « aucun virement égal »',
      'un solde imprimé faux : solde attendu non calculé',
      'le solde imprimé par le gérant est rendu, à côté du solde attendu',
      'un solde différent de l\'attendu est dit différent',
      'le reste d\'un compte 467 n\'est jamais compensé avec un autre',
      'la part des autres lots sortie du 467 est au compte de l\'exploitant (108)',
      'charge du même montant en banque : pas écrite une deuxième fois',
      'charge du même montant dans les écritures de fin d\'année : pas écrite',
      'virement du gérant déjà classé en recette : famille refusée',
      'pièces reliées non lues : famille refusée',
      'ligne présente deux fois : aucune des deux n\'est écrite',
      'ligne non contrôlée par les soldes imprimés : pas écrite',
      'l\'en-tête d\'une écriture de compte rendu du gérant n\'est jamais « prouvé » (le statut de ses jambes n\'est comparé par aucun essai cité)',
      'une réparation reliée à sa facture est écrite en charge, pas une rénovation',
      'une facture au montant non vérifié ne fait écrire aucune charge',
      'achat payé en deux lignes : aucune n\'est écrite si leur somme diffère',
      'une ligne portée par un achat au bilan n\'est jamais en charge',
      'refacturation refusée si un dépôt ou une créance est ouvert',
      'refacturation : jamais le produit sans la charge'
    ],
    sans_code: [
      'Bien loué meublé par un gérant qui encaisse les loyers pour le compte du propriétaire (mandat ; ne vaut pas pour un exploitant qui prend le bien à bail) :',
      'les honoraires, assurances, appels de copropriété et réparations que le gérant retient ou paie sont des charges ou des immobilisations du propriétaire, jamais déduits du loyer ;',
      'tout autre libellé, tous travaux et les honoraires qui s\'y rattachent ne sont pas écrits et sont listés jusqu\'à la lecture de la pièce.',
      'Un dépôt de garantie n\'est pas un produit tant qu\'il est à rendre (dette, 165, s\'il a été remis au propriétaire) ;',
      'la part définitivement gardée au départ du locataire en est un, sur pièce seulement, sauf si elle règle une somme déjà constatée en créance (411) : elle solde alors cette créance.',
      'les loyers échus impayés et les loyers reçus d\'avance au 31 décembre, et les régularisations de charges à rendre ou à réclamer au locataire, restent à constater ; de même les charges payées par le gérant pour une autre période (408, 486) et les factures non encore payées par lui.',
      'Sinon ce solde ne prouve ni une créance ni une dette : il est affiché avec ses causes, à côté du solde imprimé par le gérant, et n\'est jamais repris tel quel au bilan ; la créance ou la dette réelle reste à établir et le bilan reste « à prouver » jusque-là.',
      'Sinon ce solde ne prouve ni une créance ni une dette : il est affiché avec ses causes, à côté du solde imprimé par le gérant, et n\'est jamais repris tel quel au bilan ; la créance ou la dette réelle reste à établir et le bilan reste « à prouver » jusque-là.',
      'Quand il est juste : jamais passé en charge ni en produit, jamais compensé avec un autre, jamais ajouté une deuxième fois au 401, 408 ou 108 ;',
      'un reste créditeur se présente en 468 au bilan.',
      'Si l\'absence de double compte ne peut pas être vérifiée, rien n\'est écrit et la ligne est listée.',
      'Tout reste « à prouver » tant que le virement n\'est pas rapproché au centime et la pièce de la dépense lue.'
    ],
    hors_regle: []
  },
  'lmnp-facture-conciergerie-mensuelle': {
    essais: [
      'somme reçue de la conciergerie : dite, loyers reversés possibles',
      'la charge va au compte d\'honoraires des conciergeries (622620)',
      'la contrepartie est le 467 de la conciergerie',
      'un paiement ne solde jamais deux factures du même montant',
      'un paiement fait avant la facture n\'est pas le sien',
      'la réserve nomme le ménage et les fournitures',
      'facture notée sur aucune pièce : porte la réserve « contenu de la facture non lu »',
      'écriture au dernier jour du mois facturé, pas à la date de la facture',
      'la raison dit que le mois est lu dans le nom du fichier',
      'facture d\'un mois de l\'exercice précédent : pas écrite',
      'la charge est le total de la facture, jamais le chiffre « encaissé » imprimé à côté',
      'facture déjà au 401 : pas écrite une deuxième fois',
      'copie du même PDF au 401, reconnue par son empreinte : la raison dit « déjà au 401 »',
      'facture sans paiement trouvé ni écriture au 401 : écrite quand même',
      'elle porte la réserve « dette fournisseur (401) à établir »',
      'facture datée après la clôture : listée 408, pas écrite',
      'le reste attendu au 467 compte le paiement sans facture',
      'ce reste est montré avec la cause « facture de l\'exercice précédent »',
      'un paiement sans facture n\'ajoute aucune écriture : le reste n\'est pas passé en charge',
      'le reste de chaque compte 467 reste le sien, jamais compensé avec un autre (essai des plateformes, même fonction)',
      'contenu noté « avoir » : pas écrite',
      'pièce de conciergerie notée « caution » : pas au 622 (jugement de la pièce, le même que pour les factures)',
      'écritures de fin d\'année non lues : double compte non vérifiable, famille refusée',
      'pièce de conciergerie notée « travaux » : dette au 401 non comptée (jugement de la pièce, le même que pour les factures)',
      'pièce de conciergerie notée « mobilier » (achat à immobiliser) : dette au 401 non comptée (même jugement de la pièce)',
      'pièce d\'une autre nature que la conciergerie : pas écrite',
      'pièce de la facture déjà reliée à une ligne de banque : pas écrite',
      'autre pièce de la conciergerie du même montant déjà en charge : pas écrite',
      'autre pièce déjà en charge au montant non lu : aucune facture écrite',
      'débit du même montant hors du compte de la conciergerie : pas écrite',
      'paiement de la conciergerie déjà classé en charge : famille refusée',
      'deux factures pour le même mois : aucune écrite',
      'deux copies du même document notées différemment : la raison dit « notées différemment »',
      'détail imprimé absent ou illisible : la facture n\'est jamais reliée',
      'lignes dont la somme n\'est pas le total de la facture : tout reste à prouver',
      'mois imprimé différent du mois du fichier : tout reste à prouver',
      'aucun mois imprimé et facture émise loin de la fin du mois nommé : tout reste à prouver',
      'facture sans paiement unique en banque : jamais reliée',
      'paiement suivi d\'un crédit du même montant (rendu) : tout reste à prouver',
      'libellé voisin d\'un service, hors de la liste fermée : cette ligne reste à prouver',
      'ménage et débours en une seule unité (débours isolé) : cette ligne reste à prouver',
      'ménage et débours en un autre nombre d\'unités que la buanderie : cette ligne reste à prouver',
      'achat imprimé sur la facture : au 622, à prouver pour son montant',
      'autre mois ou autre année nommés sur une ligne : tout reste à prouver',
      'autre bien nommé sur une ligne : tout reste à prouver',
      'titres différents d\'une facture à l\'autre (autre client possible) : tout reste à prouver',
      'somme reçue de la conciergerie : aucune facture reliée',
      'dette d\'ouverture du même montant : paiement ambigu, tout reste à prouver'
    ],
    sans_code: [
      'Au bilan, une facture non payée se présente en dettes fournisseurs (401) ; un autre reste créditeur du 467 se présente en 468.',
      'Si la pièce de la facture est notée avoir, caution, travaux ou achat à immobiliser, ou si l\'absence de double compte ne peut pas être vérifiée, rien n\'est écrit et la facture est listée.',
      'Un avoir ou un remboursement postérieur à la clôture n\'est pas vu : à contrôler avant l\'arrêté des comptes, il diminuerait la charge.'
    ],
    hors_regle: [
      'Pour cette seule famille, cette règle l\'emporte sur « sans paiement trouvé : jamais écrite ».'
    ]
  },
  // lot conciergerie-annuelle-1 (28/12/2026)
  'lmnp-facture-conciergerie-annuelle': {
    essais: [
      'la facture annuelle de conciergerie est lue par le journal de la conciergerie',
      'la facture annuelle va au 622 pour son total, jamais pour le perçu',
      'la conciergerie annuelle a son propre compte 467',
      'écriture au 31 décembre de l\'année imprimée',
      'la réserve nomme les commissions des plateformes refacturées',
      'famille incomplète par la compensation non prouvée, écriture à prouver',
      'reste du 467 sans solde attendu',
      'facture émise après la clôture : listée 408',
      'facture d\'une autre année : listée',
      'facture émise avant le 1er janvier : listée',
      'deux factures pour la même année : listées par leur raison',
      'débit de la conciergerie classé en charge : famille refusée',
      'une ligne Cleerz « conciergerie » n\'entre pas dans la famille annuelle',
      'le nom tronqué de la conciergerie est reconnu',
      'preuve d\'une autre facture (autre clé du jeu) : ignorée',
      'total perçu nul : aucune preuve',
      'total perçu différent des versements, ou contrôles du bien refusés : aucune preuve',
      'texte imprimé nommant un autre bien : non écrite',
      'dossier d\'un autre bien, montant, exercice, devise, doute de lecture, entité : jugés',
      'réserve écrite sur la ligne'
    ],
    sans_code: [
      'Le montant perçu imprimé sur la facture n\'est jamais écrit : les loyers bruts sont écrits d\'après les relevés des plateformes (lmnp-loyers-bruts-commissions) et les honoraires en charge, sans compensation entre charges et produits.',
      'Le compte 401 ne convient que si l\'exploitant paie lui-même la facture.'
    ],
    hors_regle: []
  },
  'lmnp-echeance-pret': {
    essais: [
      'un prêt sans compte au bilan n\'est jamais partagé, avec le même débit et le même tableau',
      'tout ce qui n\'est pas du capital sort du 164 : l\'emprunt ne baisse que du capital',
      'les intérêts vont au compte de charge financière',
      'l\'assurance va au compte d\'assurance',
      'l\'écriture porte la date imprimée de l\'échéance',
      'l\'assurance écrite est marquée « à prouver », avec l\'offre de prêt pour raison',
      'les intérêts reportés sont une charge du mois reporté, pas du paiement',
      'l\'emprunt monte du montant des intérêts reportés',
      'le mois qui rembourse les intérêts reportés ne les recharge pas',
      'la charge d\'un mois reporté est marquée « à prouver », avec les frais pour raison',
      'un tableau qui imprime des frais non nuls ne prouve aucun intérêt reporté',
      'sans origine prouvée, aucun stock nul n\'est supposé : rien n\'est prouvé',
      'la formule arrondit au centime le plus proche, demi-centime vers le haut',
      'des frais ajoutés à la ligne qui rembourse les différés gardent le doute',
      'une hausse non prouvée garde le doute sur les lignes suivantes, années d\'avant comprises, jusqu\'au retour à zéro',
      'un bien à usage mixte sans fraction déclarée n\'est jamais traité comme un prêt entier',
      'une part écrite en taux, et non en fraction exacte, arrête le partage',
      'la fraction s\'applique au capital, aux intérêts et à l\'assurance',
      'la part du bien privé va au compte de l\'exploitant',
      'le capital du bien privé y va aussi : il ne diminue pas l\'emprunt',
      'les intérêts imprimés hors du restant dû sont en charge le mois reporté, pas au paiement',
      'l\'écriture du mois reporté porte la date de ce mois',
      'les intérêts reportés vont au sous-compte du prêt',
      'un sous-compte qui ne commence pas par 1648 est refusé',
      'un sous-compte déclaré pour deux prêts est refusé',
      'un sous-compte égal au compte d\'un emprunt est refusé',
      'un sous-compte égal à celui des intérêts courus de fin d\'année est refusé',
      'au paiement, le 1648 est débité des intérêts reportés et revient à zéro',
      'au paiement, l\'emprunt ne baisse que du capital',
      'aucune écriture ne solde le 1648 au 31 décembre',
      'des intérêts reportés dus à l\'ouverture ne sont pas rechargés au paiement',
      'un à-nouveau d\'un autre montant refuse le prêt',
      'le refus du prêt donne pour raison les intérêts ajoutés au capital (sans cette raison, un autre contrôle le refuse aussi)',
      'un centime d\'écart, en plus ou en moins, empêche le partage',
      'la somme de plusieurs débits doit égaler l\'échéance au centime',
      'sans délai déclaré pour le prêt, plusieurs débits ne sont jamais réunis',
      'un débit arrivé un jour après le délai n\'est pas pris',
      'l\'écriture porte la date imprimée, pas celle du dernier débit',
      'une échéance dont le débit diffère n\'a aucune écriture de partage (prêt sans intérêts gardés hors du restant dû)',
      'le débit et le crédit qui le rend sont reliés l\'un à l\'autre au 164',
      'un débit rendu n\'est jamais partagé, même égal à l\'assurance imprimée ce jour-là',
      'du capital seul imprimé ce jour-là refuse le prêt',
      'des intérêts seuls imprimés ce jour-là refusent le prêt',
      'un débit rendu un jour sans tableau en vigueur refuse le prêt',
      'un crédit d\'un centime de moins refuse le prêt',
      'une date au libellé autre que celle du débit refuse le prêt',
      'un crédit du même jour que le débit refuse le prêt',
      'une seule des deux lignes écrite au compte du prêt refuse le prêt',
      'un crédit sans son débit refuse tout le prêt, avec la raison',
      'le journal dit que les écritures de fin d\'année manquent'
    ],
    sans_code: [
      'L\'assurance n\'est déductible chaque année que si le prêteur l\'a imposée',
      'prouvée par une pièce'
    ],
    hors_regle: [
      '(CGI art. 39-1 ; BOI-BIC-CHG-50-20-20 § 1)',
      'Intérêts courus au 31/12 et leur extourne : écritures de fin d\'année, hors de cette règle'
    ]
  }
});
const CODE = ['compta', 'api'].flatMap((d) => fs.readdirSync(path.join(RACINE, d), { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.m?js$/.test(f.name)).map((f) => fs.readFileSync(path.join(f.parentPath, f.name), 'utf8'))).join('\n');
const rendue = (/** @type {any} */ l, /** @type {string} */ e, /** @type {any} */ cfg = reglesDe(e)) => classer(l, cfg);

test('51e : chaque choix comptable a sa ligne, à jour ; sans test = liste fermée, et jamais cité dans le code', () => {
  const e = ecartsChoix(CHOIX, T.choix, SANS_TEST, CODE, PARTIES);
  assert.equal(e.length, 0, `\n${e.join('\n')}`);
  assert.ok(CHOIX.length >= 36, 'aucun choix perdu');
});

test('51e : chaque test nommé réussit sans la panne et échoue avec elle, sur une comparaison', async () => {
  const lignes = aLancer(T.choix), sains = new Map();
  const r = await parPaquets(lignes, 4, (l) => voitLaPanne(l, sains));
  const e = lignes.map((l, i) => r[i] && `${l.id}${l.phrase ? ` › ${l.prouve}` : ''} : ${r[i]}`).filter(Boolean);
  assert.equal(e.length, 0, `\n${e.join('\n')}`);
  assert.ok(lignes.length >= 583, 'aucune ligne ni partie perdue');
});

test('51e : chaque règle FCI et Chelsy a sa ligne, dans l\'ordre, et son exemple la rend', () => {
  const e = ecartsEntites(ENTITES, T.entites, rendue);
  assert.equal(e.length, 0, `\n${e.join('\n')}`);
  assert.ok(T.entites.length >= 23, 'aucune règle perdue');
});

test('51e : choix ajouté, retiré, changé, double, sans « non_couvert » ou « sans test » hors liste : vu', () => {
  const ligne = (/** @type {string} */ id) => T.choix.find((/** @type {any} */ l) => l.id === id), C = T.choix.find((/** @type {any} */ l) => l.panne && l.non_couvert).id, S = SANS_TEST[0];
  const avec = (/** @type {(c: any[], l: any[]) => void} */ f, code = '') => { const c = structuredClone(CHOIX), l = structuredClone(T.choix); f(c, l); return ecartsChoix(c, l, SANS_TEST, code, PARTIES); };
  const trouve = (/** @type {any[]} */ xs, /** @type {string} */ id) => xs.find((x) => x.id === id);
  assert.deepEqual(avec(() => {}), []);
  assert.match(avec((c) => { c.push({ id: 'nouveau', choix: 'x' }); }).join(), /^choix nouveau sans ligne .*"empreinte": "[0-9a-f]{16}"$/);
  assert.deepEqual(avec((c) => { c.splice(c.findIndex((x) => x.id === C), 1); }), [`ligne sans choix : ${C}`]);
  for (const k of ['choix', 'source', 'passage', 'date_texte', 'premiere_annee']) assert.match(avec((c) => { trouve(c, C)[k] = 'autre'; }).join(), new RegExp(`^choix ${C} changé`), k);
  assert.deepEqual(avec((c) => { Object.assign(trouve(c, C), { verdict: 'autre', rapport: 'autre', relecteur: 'autre' }); }), [], 'un verdict ne change pas la règle');
  assert.match(avec((_c, l) => { l.push(structuredClone(ligne(C))); }).join(), /ligne en double/);
  assert.match(avec((_c, l) => { delete trouve(l, C).non_couvert; }).join(), /« non_couvert » obligatoire/);
  for (const v of [undefined, '', ' ']) assert.match(avec((_c, l) => { trouve(l, C).prouve = v; }).join(), /« prouve » obligatoire/);
  assert.match(avec((_c, l) => { trouve(l, C).non_couvert = ['']; }).join(), /« non_couvert » obligatoire/);
  assert.match(avec((_c, l) => { const x = trouve(l, C); for (const k of ['test', 'titre', 'panne', 'prouve', 'non_couvert']) delete x[k]; x.sans_test = { raison: 'x', etape: 'y' }; }).join(), /liste fermée/);
  assert.match(avec((_c, l) => { trouve(l, S).sans_test = { raison: '' }; }).join(), /raison et étape/);
  assert.match(avec((_c, l) => { trouve(l, S).test = 'x'; }).join(), /à la fois/);
  assert.match(avec(() => {}, `// règle ${S}`).join(), /cité dans le code/);
  assert.equal(empreinteChoix(trouve(CHOIX, C)), ligne(C).empreinte);
});

test('51h : choix découpé : mot oublié, phrase fausse ou déplacée, partie retirée, mal écrite, en double ou hors liste fermée : vu', () => {
  const D = 'lmnp-journal-passage', avec = (/** @type {(l: any, c: any) => void} */ f, fermees = PARTIES) => { const c = structuredClone(CHOIX), l = structuredClone(T.choix); f(l.find((/** @type {any} */ x) => x.id === D), c.find((/** @type {any} */ x) => x.id === D)); return ecartsChoix(c, l, SANS_TEST, '', fermees).join('\n'); };
  const rang = (/** @type {any} */ l, /** @type {string} */ k) => l.parties.findIndex((/** @type {any} */ p) => p[k]), essai = (/** @type {any} */ l) => l.parties[rang(l, 'panne')];
  assert.equal(avec(() => {}), '');
  const i = T.choix.find((/** @type {any} */ x) => x.id === D).parties.findIndex((/** @type {any} */ p) => p.phrase === 'ouvert au 1er janvier');
  assert.match(avec((l) => { l.parties.splice(i, 1); }), /aucune partie pour « .*ouvert au 1er janvier.* »/);
  assert.match(avec((l) => { l.parties[i].phrase = 'ouvert au 2 janvier'; }), /phrase absente du choix.*« ouvert au 2 janvier »/);
  assert.match(avec((l) => { [l.parties[i], l.parties[i + 1]] = [l.parties[i + 1], l.parties[i]]; }), /phrase absente du choix ou pas dans l'ordre/);
  assert.match(avec((_l, c) => { c.choix += ' Règle ajoutée.'; }), /aucune partie pour « .*Règle ajoutée\. »/);
  // une phrase qui porte plusieurs parties reste couverte si l'une d'elles disparaît : seule la liste fermée le voit
  const [un, deux] = T.choix.find((/** @type {any} */ x) => x.id === D).parties.filter((/** @type {any} */ p) => p.phrase === 'soldé au 31 décembre par le 108');
  assert.ok(un && deux);
  assert.match(avec((l) => { l.parties = l.parties.filter((/** @type {any} */ p) => p.prouve !== un.prouve); }), /liste fermée/);
  for (const v of [[], 'x', null, {}]) assert.match(avec((l) => { l.parties = v; }), /« parties » vide ou mal écrite/);
  assert.match(avec((l) => { l.parties[i] = null; }), /partie mal écrite/);
  for (const k of ['prouve', 'titre', 'test', 'panne', 'phrase']) assert.match(avec((l) => { delete l.parties[i][k]; }), /partie mal écrite/, k);
  assert.match(avec((l) => { l.parties[i].sans_code = { raison: 'x', etape: 'y' }; }), /partie mal écrite/);
  assert.match(avec((l) => { const s = l.parties[rang(l, 'sans_code')]; s.sans_code = { raison: 'x' }; }), /partie mal écrite/);
  assert.match(avec((l) => { const s = l.parties[rang(l, 'hors_regle')]; s.hors_regle = ' '; }), /partie mal écrite/);
  assert.match(avec((l) => { l.parties[i] = { phrase: l.parties[i].phrase, hors_regle: 'x' }; }), /liste fermée/);
  // une phrase entre, une autre sort : même nombre, refusé
  assert.match(avec((l) => { const h = l.parties[rang(l, 'hors_regle')], a = { ...l.parties[i] }; l.parties[i] = { phrase: a.phrase, hors_regle: 'x' }; const p = h.phrase; delete h.hors_regle; Object.assign(h, a, { phrase: p }); }), /liste fermée/);
  assert.match(avec((l) => { l.parties[i].panne = { ...essai(l).panne }; }), /même panne que/);
  assert.match(avec((l) => { l.entiere = true; }), /rien d'autre au premier niveau/);
  assert.match(avec(() => {}, {}), /liste fermée/);
});

test('51h : programme cassé et avalé par le code : jamais une panne vue', () => {
  const tap = (/** @type {string} */ m) => `not ok 1 - x\n  ---\n  error: |-\n    ${m}\n  code: 'ERR_ASSERTION'\n`;
  assert.equal(panneVue(tap('Expected values to be strictly deep-equal:')), true);
  assert.equal(panneVue(tap('Expected values').replace('ERR_ASSERTION', 'ERR_TEST_FAILURE')), false);
  for (const m of ["Cannot read properties of undefined (reading 'x')", 'x is not defined', "Cannot set properties of null (setting 'x')", 'Cannot convert undefined or null to object', 'compte A sans numéro en config', 'x.y is not a function', 'x is not iterable', "Cannot access 'x' before initialization", 'Assignment to constant variable.', 'X is not a constructor', 'Invalid time value', "Unexpected token ')'", 'configuration : compte attendu', 'déclaration du prêt illisible']) assert.equal(panneVue(tap(m)), false, m);
});

test('51e : règle de société ajoutée, retirée, changée, déplacée ou cachée : vue, sans jamais montrer le motif', () => {
  const avec = (/** @type {(e: any, l: any[]) => void} */ f) => { const e = structuredClone(ENTITES), l = structuredClone(T.entites); f(e, l); return ecartsEntites(e, l, (x, ent) => rendue(x, ent, { ...reglesDe(ent), regles: e[ent].regles })); };
  assert.deepEqual(avec(() => {}), []);
  const neuve = { id: 'neuve', libelle: 'zorglub', sens: 'debit', famille: 2, categorie: { type: 'frais' }, source: 'x' };
  const ajout = avec((e) => { e.FCI.regles.push(neuve); });
  assert.match(ajout.join(), /^règle FCI › neuve : sans ligne ; .*"empreinte": "[0-9a-f]{16}"/);
  assert.ok(!ajout.join().includes('zorglub'), 'motif jamais affiché');
  assert.match(avec((e) => { e.CHELSY.regles.pop(); }).join(), /ligne sans règle : CHELSY ›/);
  assert.match(avec((e) => { e.FCI.regles[0].famille = 99; }).join(), /^règle FCI › \S+ changée/);
  assert.match(avec((e) => { e.FCI.regles.push(e.FCI.regles.shift()); }).join(), /déplacée/);
  const cache = avec((e) => { e.CHELSY.regles.unshift({ ...e.CHELSY.regles[0], id: 'neuve', libelle: '.', sens: undefined, comptes: undefined }); });
  assert.ok(cache.some((x) => /son exemple est rendu par neuve/.test(x)), cache.join('\n'));
  assert.match(avec((_e, l) => { l[0].exemple = ['x', 'autre', 'y']; }).join(), /exemple mal écrit/);
  // classement abîmé : sens ignoré, compte ignoré, catégorie perdue
  const abime = (/** @type {(r: any) => any} */ regle, sortie = (/** @type {any} */ x) => x) => ecartsEntites(ENTITES, T.entites, (x, ent) => sortie(rendue(x, ent, { ...reglesDe(ent), regles: ENTITES[ent].regles.map(regle) })));
  assert.match(abime((r) => ({ ...r, sens: undefined })).join(), /rendue malgré le sens inverse/);
  assert.match(abime((r) => ({ ...r, comptes: undefined })).join(), /rendue sur un autre compte/);
  assert.equal(abime((r) => r, (x) => ({ ...x, categorie: null })).length, T.entites.length, 'catégorie perdue : vue pour chaque règle');
  assert.equal(empreinteRegle({ b: 1, a: { d: 2, c: [3] } }), empreinteRegle({ a: { c: [3], d: 2 }, b: 1 }), 'ordre des clés sans effet');
});

test('51e : la panne est posée quelle que soit la façon de lire le fichier (import, require, readFileSync), une seule fois', () => {
  const panne = { fichier: 'config/journal-entites.json', de: '"_source": "', par: '"_source": "PANNE ' };
  const lu = (/** @type {string} */ code) => spawnSync(process.execPath, ['--import', './tests/panne-chargee.mjs', '--input-type=module', '-e', code], { cwd: RACINE, encoding: 'utf8', env: { ...process.env, PANNE: JSON.stringify(panne) } });
  const dire = 'process.stdout.write(x._source.slice(0, 12))';
  for (const [quoi, code] of [
    ['import', `import x from './config/journal-entites.json' with { type: 'json' }; ${dire}`],
    ['require', `import { createRequire } from 'node:module'; const x = createRequire(process.cwd() + '/')('./config/journal-entites.json'); ${dire}`],
    ['readFileSync', `import { readFileSync } from 'node:fs'; const x = JSON.parse(readFileSync('config/journal-entites.json', 'utf8')); ${dire}`],
    ['readFileSync sans encodage', `import fs from 'node:fs'; const x = JSON.parse(fs.readFileSync(new URL('file://' + process.cwd() + '/config/journal-entites.json')).toString()); ${dire}`]
  ]) {
    const r = lu(code);
    assert.equal(r.stderr, 'PANNE POSEE\n', quoi);
    assert.match(r.stdout, /^PANNE (?!PANNE)/, quoi);
  }
});

test('51e : test inutile, absent, double, sauté ou panne qui casse le programme : refusé avec sa raison', async () => {
  const bon = aLancer(T.choix).find((/** @type {any} */ l) => l.id === 'lmnp-prorata-jours' && l.prouve === 'diviseur 365 ou 366, pas 360'), p = bon.panne;
  const dit = async (/** @type {any} */ x, /** @type {RegExp} */ attendu) => assert.match(String(await voitLaPanne({ ...bon, ...x })), attendu);
  await Promise.all([
    dit({ panne: { ...p, de: '/** Part de l\'année', par: '/** Portion de l\'année' } }, /panne non vue/),
    dit({ panne: { ...p, de: 'export function dotationTheorique(', par: 'export function (((' } }, /titre introuvable|casse le programme/),
    dit({ panne: { ...p, de: 'const v = cts(l.valeur), j = joursAmortis(l.debut, an);', par: 'const v = inconnue, j = null;' } }, /casse le programme/),
    dit({ panne: { fichier: 'compta/faits/ca3-entite.js', de: 'option pour les débits : non traitée', par: 'autre' } }, /jamais chargé/),
    dit({ titre: `${bon.titre} x` }, /introuvable/),
    dit({ test: 'tests/inconnu.test.js' }, /fichier de test absent/),
    dit({ test: 'compta/preuves/part-privee.js' }, /mal écrit/)
  ]);
  for (const [x, attendu] of /** @type {[any, RegExp][]} */ ([
    [{ ...p, de: 'morceau inconnu' }, /vu 0 fois/], [{ ...p, de: 'annee' }, /vu \d+ fois/], [{ ...p, par: p.de }, /mal écrite/], [null, /mal écrite/],
    [{ fichier: 'tests/aide-regles.js', de: 'a', par: 'b' }, /non permis/], [{ fichier: 'config/../tests/aide-regles.js', de: 'a', par: 'b' }, /non permis/], [{ fichier: 'config/decisions-compta.json', de: 'a', par: 'b' }, /non permis/],
    [{ fichier: 'compta/preuves/inconnu.js', de: 'a', par: 'b' }, /fichier absent/], [{ fichier: 'compta/preuves/liasse.js', de: "'liasse-10';", par: "'liasse-9';" }, /ligne de version/], [{ fichier: 'compta/preuves/liasse.js', de: "'liasse-10'", par: "'autre'" }, /ligne de version/]
  ])) assert.match(String(refusPanne(x)), attendu);
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'essai-51e-'));
  try {
    const f = path.join(dossier, 'x.test.js');
    fs.writeFileSync(f, "import { test } from 'node:test';\ntest('double', () => {});\ntest('double', () => {});\ntest('saute', { skip: 'données absentes' }, () => {});\ntest('long', async () => { await new Promise((r) => setTimeout(r, 20000)); });\ntest('dièse # et (signes) \\\\ .*', () => {});\n");
    const etats = await Promise.all([['double'], ['saute'], ['long', null, 1500], ['dièse # et (signes) \\ .*']].map(([t, q, ms]) => lancer(f, /** @type {any} */ (t), q, /** @type {any} */ (ms))));
    assert.deepEqual(etats.map((x) => x.etat), ['double', 'saute', 'trop-long', 'ok']);
  } finally { fs.rmSync(dossier, { recursive: true }); }
});

test('51e : métrique 8 du tableau : testés, en partie, sans test ; verte seulement si tout est testé', () => {
  const j = { choix: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }, l = { choix: [{ id: 'a', titre: 'x', entiere: true, non_couvert: [] }, { id: 'b', titre: 'x', non_couvert: ['reste'] }], entites: [{ id: 'r' }] }, r = { regles: [{ id: 'q' }, { id: 's' }] };
  const m = reglesTestees(j, l, r);
  assert.deepEqual([m.id, m.vert], ['8', false]);
  assert.match(m.valeur, /3 règles de classement testées/); assert.match(m.valeur, /choix comptables : 1 testés, 1 en partie, 1 sans test \(c\)/); assert.match(m.valeur, /hors config\/decisions-ecarts\.json/);
  assert.equal(reglesTestees({ choix: [{ id: 'a' }] }, l, r).vert, true);
  assert.equal(reglesTestees({ choix: [{ id: 'a' }, { id: 'b' }] }, l, r).vert, false, '« en partie » n\'est jamais « testé »');
  for (const faux of [{}, { entiere: 'true' }, { entiere: true, non_couvert: ['reste'] }]) assert.match(reglesTestees({ choix: [{ id: 'a' }] }, { choix: [{ id: 'a', titre: 'x', non_couvert: [], ...faux }], entites: [{ id: 'r' }] }, r).valeur, /0 testés, 1 en partie/, 'liste vide seule : jamais « testé »');
  // choix découpé en parties : « testé » si tout a son essai ou n'est pas une règle ; jamais sur une liste vide ou une partie sans code
  const E = { phrase: 'p', prouve: 'q', test: 't', titre: 'x', panne: {} }, dit = (/** @type {any} */ parties) => reglesTestees({ choix: [{ id: 'a' }] }, { choix: [{ id: 'a', parties }], entites: [{ id: 'r' }] }, r).valeur;
  assert.match(dit([E, { phrase: 'p', hors_regle: 'r' }]), /1 testés, 0 en partie, 0 sans test/);
  assert.match(dit([E, { phrase: 'p', sans_code: { raison: 'r', etape: '1' } }]), /0 testés, 1 en partie, 0 sans test/);
  for (const faux of [[], 'x', [null], [E, {}], [{ phrase: 'p', hors_regle: 'r' }]]) assert.match(dit(faux), /0 testés, 0 en partie, 1 sans test/);
  for (const abime of [null, {}, { choix: 'x' }]) assert.equal(reglesTestees({ choix: [{ id: 'a' }] }, /** @type {any} */ (abime), r).vert, false, 'tableau abîmé = rouge');
  assert.equal(reglesTestees(j, { choix: [null, { id: 'a', titre: 'x' }], entites: [] }, r).vert, false, 'ligne mal écrite = sans test');
  const vrai = metriques({}).find((x) => x.id === '8');
  assert.deepEqual(vrai, reglesTestees()); assert.ok(vrai.vert || RAISONS()['8'], 'rouge sans raison');
});
