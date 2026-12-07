// 07/12 (COL12, 4e relecture) : LISTES BLANCHES pour relire l'historique annuel des versements d'une plateforme
// (api/_historique_versements.js) et appariement UNIQUE sur tous les historiques (api/_lmnp_entrees.js). Un test par cas relevé
// (scripts n1 à n5 de la relecture) : ce qui n'est pas permis rend le fichier « non lu », jamais un versement deviné.
// - signe : devant le nombre, seuls début, blanc ordinaire ou insécable, €, EUR, « : », « ( » (= négatif) ; après, seuls blanc,
//   €, EUR, fin, « ) » (= négatif) ; « - », tirets Unicode, ⁻, ﹣, －, D, DB, CR, « moins » = négatif ou non lu ; caractère invisible = non lu ;
// - statut : colonne Statut / Status : seules « payé, versé, paid, sent, completed, effectué » comptent ; ligne de texte : mots
//   permis seulement (mot de versement, date, nom du logement, référence, compte masqué) ; cumul / total / solde / balance / ytd
//   jamais un versement ;
// - milliers par espace derrière un mot (« Versement 4 450,00 ») = ambigu ; ****1234 retiré avec ses chiffres ;
// - en-tête de colonnes et titre « Versements effectués du 1 janv. au 31 déc. » ignorés ; « Resolution Payout » lu ; « Net amount »
//   colonne du versement ; « 0,00 » jamais un versement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireHistoriqueVersements, pairesSures } from '../api/_historique_versements.js';
import { jugerAvecTotaux as jugerEntreesLMNP, avecTotal, avecTotalAttendu, enTexte } from './historiques-aide.js'; // 5e relecture : historiques texte avec leur total

const H = 'Historique des versements, édité le 31/12/2026\n';
const NON = (re) => ({ erreur: re });
const LU = (...v) => ({ versements: v });
const V = (r) => (r.versements || []).map((v) => [v.date, v.centimes]);
const un = (centimes) => LU(['2026-03-15', centimes]);
const v450 = un(45000);

const CAS = [
  // n1 : contournements de signe, de forme et de statut
  ['milliers sans séparateur « 1450,00 € » : ambigu, non lu (7e relecture)', H + 'Versement du 15/03/2026 1450,00 €', NON(/montant de 1 000 ou plus sans point des milliers.*range le CSV/)],
  ['milliers par point « 1.450,00 € » : strict', H + 'Versement du 15/03/2026 1.450,00 €', un(145000)],
  ['« - 450,00 € » = négatif', H + 'Versement du 15/03/2026 - 450,00 €', NON(/négatif ou de signe incertain : « - »/)],
  ['« 450,00 € - » = négatif', H + 'Versement du 15/03/2026 450,00 € -', NON(/négatif ou de signe incertain/)],
  ['« 450,00- » = négatif', H + 'Versement du 15/03/2026 450,00-', NON(/négatif ou de signe incertain/)],
  ['« —450,00 € » = négatif', H + 'Versement du 15/03/2026 —450,00 €', NON(/négatif ou de signe incertain : « — »/)],
  ['« ( 450,00 € ) » = négatif', H + 'Versement du 15/03/2026 ( 450,00 € )', NON(/négatif ou de signe incertain/)],
  ['« -EUR 450,00 » = négatif', H + 'Versement du 15/03/2026 -EUR 450,00', NON(/négatif ou de signe incertain : « - »/)],
  ['« Débit 450,00 € » = non lu', H + 'Versement du 15/03/2026 Débit 450,00 €', NON(/débité/)],
  ['« moins 450,00 € » = négatif', H + 'Versement du 15/03/2026 moins 450,00 €', NON(/négatif ou de signe incertain/)],
  ['« 450,00 € CR » = signe incertain', H + 'Versement du 15/03/2026 450,00 € CR', NON(/négatif ou de signe incertain/)],
  ['« 450,00 D » = signe incertain', H + 'Versement du 15/03/2026 450,00 D', NON(/négatif ou de signe incertain/)],
  ['« − 450,00 » (U+2212) = négatif', H + 'Versement du 15/03/2026 − 450,00 €', NON(/négatif ou de signe incertain : « − »/)],
  ['« ‐450,00 » (U+2010) = négatif', H + 'Versement du 15/03/2026 ‐450,00 €', NON(/négatif ou de signe incertain : « ‐ »/)],
  ['« ﹣450,00 » (U+FE63) = négatif', H + 'Versement du 15/03/2026 ﹣450,00 €', NON(/négatif ou de signe incertain : « ﹣ »/)],
  ['« －450,00 » (U+FF0D) = négatif', H + 'Versement du 15/03/2026 －450,00 €', NON(/négatif ou de signe incertain : « － »/)],
  ['signe « - » seul sur la ligne au-dessus : la date ne passe pas, non lu', H + '15/03/2026\n-\nVersement 450,00 €', NON(/ligne 4 : versement sans date/)],
  ['« Payout expected » = pas versé', H + 'Payout expected 15/03/2026 450,00 €', NON(/aucun versement lu/)],
  ['« Versement à venir » = pas versé', H + 'Versement à venir le 15/03/2026 450,00 €', NON(/aucun versement lu/)],
  ['« Versement futur » = pas versé', H + 'Versement futur 15/03/2026 450,00 €', NON(/aucun versement lu/)],
  ['« Payout in transit » = pas versé', H + 'Payout in transit 15/03/2026 450,00 €', NON(/aucun versement lu/)],
  ['« Versement en cours » = pas versé', H + 'Versement en cours 15/03/2026 450,00 €', NON(/aucun versement lu/)],
  ['« Payout on hold » = pas versé', H + 'Payout on hold 15/03/2026 450,00 €', NON(/aucun versement lu/)],
  ['« Versement attendu » = pas versé', H + 'Versement attendu le 15/03/2026 450,00 €', NON(/aucun versement lu/)],
  ['« Statut : en attente » sous le versement = non lu', H + 'Versement 15/03/2026 450,00 €\nStatut : en attente', NON(/ligne 3 : statut qui ne dit pas « payé \/ versé »/)],
  ['« Payout failed » = pas versé', H + 'Payout failed 15/03/2026 450,00 €', NON(/aucun versement lu/)],
  ['« Virement rejeté » = pas versé', H + 'Virement rejeté 15/03/2026 450,00 €', NON(/aucun versement lu/)],
  ['« Virement retourné » = pas versé', H + 'Virement retourné 15/03/2026 450,00 €', NON(/aucun versement lu/)],
  ['« Grand total versé » = total annoncé', H + 'Versement 15/03/2026 450,00 €\nGrand total versé 450,00 €', { versements: [['2026-03-15', 45000]], totalAnnonce: 45000 }],
  ['« Versements TOTAL: » = total annoncé', H + 'Versement 15/03/2026 450,00 €\nVersements TOTAL: 450,00 €', { versements: [['2026-03-15', 45000]], totalAnnonce: 45000 }],
  ['« Payouts sum » = total annoncé', H + 'Versement 15/03/2026 450,00 €\nPayouts sum 450,00 €', { versements: [['2026-03-15', 45000]], totalAnnonce: 45000 }],
  ['« subtotal » daté = jamais un versement', H + 'Versement 15/03/2026 450,00 €\nPayouts subtotal 15/03/2026 450,00 €\nTotal : 450,00 €', { versements: [['2026-03-15', 45000]], totalAnnonce: 45000 }],
  ['« balance » datée = jamais un versement', H + 'Versement 15/03/2026 450,00 €\nPayout balance 15/03/2026 900,00 €', { versements: [['2026-03-15', 45000]], totalAnnonce: 45000 }],
  ['« year to date » = jamais un versement', H + 'Versement 15/03/2026 450,00 €\nPayouts year to date 31/03/2026 900,00 €', { versements: [['2026-03-15', 45000]], totalAnnonce: 45000 }],
  ['« T O T A L » espacé = total (900 ≠ 450 : non lu)', H + 'Versement 15/03/2026 450,00 €\nT O T A L versements 31/03/2026 900,00 €', NON(/total annoncé \(900\.00 €\) différent/)],
  ['« Versements cumulés » = jamais un versement', H + 'Versement 15/03/2026 450,00 €\nVersements cumulés 31/03/2026 900,00 €', v450],
  ['« Versé totalisé » = total (900 ≠ 450 : non lu)', H + 'Versement 15/03/2026 450,00 €\nVersé totalisé 31/03/2026 900,00 €', NON(/total annoncé \(900\.00 €\) différent/)],
  ['« 450€ » collé : strict', H + 'Versement du 15/03/2026 450€', v450],
  ['« €450 » : strict', H + 'Versement du 15/03/2026 €450', v450],
  ['« 450,5 € » : 1 décimale = non lu', H + 'Versement du 15/03/2026 450,5 €', NON(/sans montant strict lisible : « 450,5 »/)],
  ['« 450,500 » : 3 décimales = non lu', H + 'Versement du 15/03/2026 450,500', NON(/sans montant strict lisible : « 450,500 »/)],
  ['apostrophe suisse « 1\'450.00 » = non lu', H + 'Versement du 15/03/2026 1\'450.00 €', NON(/caractère « ' » après le nombre/)],
  ['IBAN masqué « FR76 **** **** **** 1234 » retiré', H + 'Versement du 15/03/2026 sur FR76 **** **** **** 1234 450,00 €', v450],
  ['IBAN masqué « XXXX » retiré', H + 'Versement du 15/03/2026 sur FR76 XXXX XXXX XXXX XXXX XXX4 512 450,00 €', v450],
  ['compte masqué « •••• 4512 » retiré', H + 'Versement du 15/03/2026 compte •••• 4512 450,00 €', v450],
  ['« ****4512,00 € » : chiffres collés au compte masqué = non lu', H + 'Versement du 15/03/2026 compte ****4512,00 €', NON(/caractère « , » devant le nombre|compte masqué/)],
  ['« compte se terminant par 1 234,56 » = ambigu', H + 'Versement du 15/03/2026 compte se terminant par 1 234,56', NON(/milliers par espace.*range le CSV de la plateforme/)],
  ['deux versements sur une ligne = non lu', H + 'Versement du 15/03/2026 450,00 € Versement du 16/03/2026 300,00 €', NON(/plusieurs dates ou montants/)],
  ['montant sur la ligne d\'après = non lu', H + 'Versement du 15/03/2026\n450,00 €', NON(/ligne 2 : versement daté sans montant lisible/)],
  ['pied « Page 1 sur 3 » ignoré', H + 'Versement du 15/03/2026 450,00 €\nPage 1 sur 3', v450],
  ['pied « Page 1 of 3 » ignoré', H + 'Versement du 15/03/2026 450,00 €\nPage 1 of 3', v450],
  ['pied « 1/3 » ignoré', H + 'Versement du 15/03/2026 450,00 €\n1/3', v450],
  ['pied « - 2 - » ignoré', H + 'Versement du 15/03/2026 450,00 €\n- 2 -', v450],
  ['pied « 2 » ignoré', H + 'Versement du 15/03/2026 450,00 €\n2', v450],
  // n2 : exports réels
  ['Airbnb PDF français : titre « du 1 janv. au 31 déc. », en-tête, compte masqué, réservation, pied', 'Airbnb\nHistorique des transactions\nVersements effectués du 1 janv. 2026 au 31 déc. 2026\nDate Type Détails Montant\n15/03/2026 Versement Transfert vers ****1234 (EUR) 450,00 €\n14/03/2026 Réservation HM4501XYZ 3 nuits 500,00 €\nPage 1 sur 3', v450],
  ['en-tête « Montant brut Frais Net versé » ignoré', 'Historique des versements 2026\nDate Type Montant brut Frais Net versé\n15/03/2026 Versement 450,00 €\nPage 1 sur 3', v450],
  ['ligne à 3 montants (brut, frais, net) = non lu', 'Historique des versements 2026\n15/03/2026 Versement 500,00 € 75,00 € 425,00 €', NON(/plusieurs dates ou montants/)],
  ['Airbnb PDF anglais', 'Airbnb\nTransaction history\nCompleted payouts\nDate Type Details Amount Paid out\nMar 15, 2026 Payout Transfer to ****1234 (EUR) €450.00\nMar 14, 2026 Reservation HM4501XYZ 3 nights €500.00\nPage 1 of 3', v450],
  ['en-tête « Gross Fees Net payout » ignoré', 'Payouts 2026\nDate Type Gross Fees Net payout\nMar 15, 2026 Payout €450.00', v450],
  ['Airbnb CSV anglais',
    'Date,Type,Confirmation Code,Booking date,Start date,Nights,Guest,Listing,Details,Reference code,Currency,Amount,Paid out,Service fee,Fast Pay Fee,Cleaning fee,Gross earnings,Occupancy taxes,Earnings year\n'
    + '03/15/2026,Payout,,,,,,,Transfer to Account ****1234 (EUR),,EUR,,450.00,,,,,,\n'
    + '03/14/2026,Reservation,HM4501XYZ,02/01/2026,03/10/2026,3,Jean,Studio,,,EUR,500.00,,75.00,,,500.00,,2026\n', v450],
  ['Airbnb CSV français',
    'Date,Type,Code de confirmation,Date de réservation,Date de début,Nuits,Voyageur,Annonce,Détails,Code de référence,Devise,Montant,Versé,Frais de service,Frais de paiement rapide,Frais de ménage,Revenus bruts,Taxes de séjour,Année des revenus\n'
    + '15/03/2026,Versement,,,,,,,Virement vers ****1234 (EUR),,EUR,,450.00,,,,,,\n'
    + '14/03/2026,Réservation,HM4501XYZ,01/02/2026,10/03/2026,3,Jean,Studio,,,EUR,500.00,,75.00,,,500.00,,2026\n', v450],
  ['CSV « 1 450,00 » entre guillemets', 'Date,Type,Détails,Devise,Montant,Versé\n15/03/2026,Versement,Virement,EUR,,"1 450,00"\n', un(145000)],
  ['CSV « Resolution Payout » = versement réel', 'Date,Type,Details,Currency,Amount,Paid out\n03/15/2026,Payout,Transfer,EUR,,450.00\n03/20/2026,Resolution Payout,Claim,EUR,,120.00\n', LU(['2026-03-15', 45000], ['2026-03-20', 12000])],
  ['CSV « Total » dans la colonne Amount = non lu', 'Date,Type,Details,Currency,Amount,Paid out\n03/15/2026,Payout,Transfer,EUR,,450.00\n,,,,Total,450.00\n', NON(/hors des colonnes de type : ligne ambiguë/)],
  ['CSV « Total payouts » en Details = non lu', 'Date,Type,Details,Currency,Amount,Paid out\n03/15/2026,Payout,Transfer,EUR,,450.00\n03/31/2026,,Total payouts,EUR,,450.00\n', NON(/hors des colonnes de type/)],
  ['CSV « (450.00) » = négatif', 'Date,Type,Details,Currency,Amount,Paid out\n03/15/2026,Payout,Transfer,EUR,,(450.00)\n', NON(/négatif ou de signe incertain/)],
  ['CSV « - 450,00 » = négatif', 'Date;Type;Versé\n15/03/2026;Versement;- 450,00\n', NON(/négatif ou de signe incertain/)],
  ['CSV « 450,00 - » = négatif', 'Date;Type;Versé\n15/03/2026;Versement;450,00 -\n', NON(/négatif ou de signe incertain/)],
  ['CSV « ‐450,00 » (U+2010) = non lu', 'Date;Type;Versé\n15/03/2026;Versement;‐450,00\n', NON(/illisible, négatif ou de signe incertain/)],
  ['CSV statut « En attente » = pas versé', 'Date;Type;Statut;Versé\n15/03/2026;Versement;En attente;450,00\n', NON(/aucun versement lu/)],
  ['CSV status « Failed » = pas versé', 'Date,Type,Status,Paid out\n03/15/2026,Payout,Failed,450.00\n', NON(/aucun versement lu/)],
  ['CSV status « Paid » = versé', 'Date,Type,Status,Paid out\n03/15/2026,Payout,Paid,450.00\n03/16/2026,Payout,Sent,1.00\n', LU(['2026-03-15', 45000], ['2026-03-16', 100])],
  ['CSV « Versement prévu » en description = pas versé', 'Date;Description;Versé\n15/03/2026;Versement prévu;450,00\n', NON(/aucun versement lu/)],
  ['Booking PDF à plusieurs montants par ligne = non lu', 'Booking.com\nRelevé des versements 2026\nDate du versement Référence Montant brut Commission Frais de paiement Montant net\n15/03/2026 Versement 4512345678 500,00 € 75,00 € 6,00 € 419,00 €\nPage 1 sur 2', NON(/ligne 4 : plusieurs dates ou montants/)],
  ['Booking CSV : colonne « Net amount »', 'Payout date;Payout ID;Reservation number;Gross amount;Commission;Payments service fee;Net amount;Currency\n2026-03-15;PO123;4512345678;500.00;75.00;6.00;419.00;EUR\n', un(41900)],
  ['Abritel : en-tête et code de réservation', 'Abritel / Vrbo\nPayout history 2026\nPayout date Reservation Amount\n2026-03-15 Payout HA-1234AB 450,00 €', v450],
  ['Cleerz : ligne de mois à 3 montants sans mot de versement = non lu', 'Cleerz - Relevé propriétaire\nAnnée 2026\nMois Loyers encaissés Commission Virement propriétaire\nMars 2026 500,00 € 100,00 € 400,00 €\nVirement du 05/04/2026 400,00 €', NON(/ligne 4 : montant orphelin/)],
  ['titre « total en bas de page » sans montant : ignoré', 'Historique des versements 2026 — total en bas de page\n15/03/2026 Versement 450,00 €\nTotal : 450,00 €', v450],
  ['titre « 12 versements » ignoré', 'Historique 2026 : 12 versements\n15/03/2026 Versement 450,00 €', v450],
  ['titre « édité le 31/12/2026 à 10:32 » ignoré', 'Historique des versements, édité le 31/12/2026 à 10:32\n15/03/2026 Versement 450,00 €', v450],
  ['pied « Page 1 / 3 » ignoré', 'Historique des versements 2026\n15/03/2026 Versement 450,00 €\nPage 1 / 3', v450],
  ['pied « 1 sur 3 » ignoré', 'Historique des versements 2026\n15/03/2026 Versement 450,00 €\n1 sur 3', v450],
  ['pied adresse Airbnb ignoré', 'Historique des versements 2026\n15/03/2026 Versement 450,00 €\nAirbnb Ireland UC, 8 Hanover Quay, Dublin 2, D02 DP23', v450],
  ['pied adresse Booking ignoré', 'Historique des versements 2026\n15/03/2026 Versement 450,00 €\nBooking.com B.V. Herengracht 597, 1017 CE Amsterdam', v450],
  // n3 : comptes masqués, références et milliers derrière un mot
  ['« Transfert vers ****1234 (EUR) » lu', H + '15/03/2026 Versement Transfert vers ****1234 (EUR) 450,00 €', v450],
  ['« compte ****1234 » lu', H + '15/03/2026 Versement compte ****1234 450,00 €', v450],
  ['« IBAN FR76 **** 1234 » lu', H + '15/03/2026 Versement IBAN FR76 **** 1234 450,00 €', v450],
  ['« terminant par 4512 450,00 » = non lu', H + '15/03/2026 Versement compte terminant par 4512 450,00 €', NON(/« 4512 450,00 »/)],
  ['« ****4512 ,00 € » = non lu', H + '15/03/2026 Versement compte ****4512 ,00 €', NON(/caractère « , » devant le nombre/)],
  ['« ****451 2,00 € » : 3 chiffres au compte, puis 2,00 = non lu', H + '15/03/2026 Versement compte ****451 2,00 €', NON(/compte masqué/)],
  ['code « FR761234 » retiré', H + '15/03/2026 Versement FR761234 450,00 €', v450],
  ['« de 1 2 450,00 » = non lu', H + '15/03/2026 Versement de 1 2 450,00 €', NON(/« 1 2 450,00 »/)],
  ['« net 1 450,00 » = ambigu, non lu (6e relecture)', H + '15/03/2026 Versement net 1 450,00 €', NON(/milliers par espace.*range le CSV de la plateforme/)],
  ['« de 12 450,00 » = ambigu, non lu (6e relecture)', H + '15/03/2026 Versement de 12 450,00 €', NON(/milliers par espace.*range le CSV de la plateforme/)],
  ['« Versement total 450,00 » = ligne de total, aucun versement', H + '15/03/2026 Versement total 450,00 €', NON(/aucun versement lu/)],
  ['« N°4 1 450,00 » = ambigu, non lu (6e relecture)', H + '15/03/2026 Versement N°4 1 450,00 €', NON(/milliers par espace.*range le CSV de la plateforme/)],
  ['« réf 4 450,00 » = ambigu (référence collée au montant)', H + '15/03/2026 Versement réf 4 450,00 €', NON(/référence/)],
  ['« Versement 4 450,00 » = ambigu, non lu (6e relecture)', H + '15/03/2026 Versement 4 450,00 €', NON(/milliers par espace.*range le CSV de la plateforme/)],
  ['« du 4 450,00 » = ambigu, non lu (6e relecture)', H + '15/03/2026 Versement du 4 450,00 €', NON(/milliers par espace.*range le CSV de la plateforme/)],
  ['« versé 4 450,00 » = ambigu, non lu (6e relecture)', H + '15/03/2026 Versement versé 4 450,00 €', NON(/milliers par espace.*range le CSV de la plateforme/)],
  ['« montant 7 450,00 » = ambigu, non lu (6e relecture)', H + '15/03/2026 Versement montant 7 450,00 €', NON(/milliers par espace.*range le CSV de la plateforme/)],
  ['« EUR 1 450,00 » = ambigu, non lu (6e relecture)', H + '15/03/2026 Versement EUR 1 450,00', NON(/milliers par espace.*range le CSV de la plateforme/)],
  ['« € 7 450,00 » = ambigu, non lu (6e relecture)', H + '15/03/2026 Versement € 7 450,00', NON(/milliers par espace.*range le CSV de la plateforme/)],
  ['« (EUR) 7 450,00 » = ambigu, non lu (6e relecture)', H + '15/03/2026 Versement (EUR) 7 450,00', NON(/milliers par espace.*range le CSV de la plateforme/)],
  // n5 : caractères autour du nombre
  ['« Versement - 15/03/2026 - 450,00 € » = non lu', H + 'Versement - 15/03/2026 - 450,00 €', NON(/négatif ou de signe incertain : « - »/)],
  ['« (EUR) 450,00 » : étiquette de devise', H + '15/03/2026 Versement (EUR) 450,00', v450],
  ['« 450,00 € (EUR) » : étiquette de devise', H + '15/03/2026 Payout 450,00 € (EUR)', v450],
  ['« 450,00 € (frais inclus) » = non lu', H + '15/03/2026 Versement 450,00 € (frais inclus)', NON(/versement et frais/)],
  ['« 450,00 €) » = négatif', H + '15/03/2026 Versement 450,00 €)', NON(/négatif ou de signe incertain/)],
  ['« (450,00 € » = négatif', H + '15/03/2026 Versement (450,00 €', NON(/négatif ou de signe incertain/)],
  ['« 450,00 € – » = négatif', H + '15/03/2026 Versement 450,00 € –', NON(/négatif ou de signe incertain/)],
  ['« 450,00 € ‒ » (U+2012) = négatif', H + '15/03/2026 Versement 450,00 € ‒', NON(/négatif ou de signe incertain/)],
  ['« ⁻450,00 » = négatif', H + '15/03/2026 Versement ⁻450,00 €', NON(/négatif ou de signe incertain : « ⁻ »/)],
  ['deux versements identiques le même jour : deux versements', H + '15/03/2026 Versement 450,00 €\n15/03/2026 Versement 450,00 €', LU(['2026-03-15', 45000], ['2026-03-15', 45000])],
  ['tiret conditionnel invisible (U+00AD) = non lu', H + '15/03/2026 Payout \u00ad-450,00 €', NON(/caractère invisible/)],
  ['espace de largeur nulle après « - » = non lu', H + '15/03/2026 Versement -\u200b450,00 €', NON(/caractère invisible/)],
  ['espace de largeur nulle dans le nombre = non lu', H + '15/03/2026 Versement 4\u200b50,00 €', NON(/caractère invisible/)],
  ['« Versement 45 000,00 » = ambigu, non lu (6e relecture)', H + '15/03/2026 Versement 45 000,00 €', NON(/milliers par espace.*range le CSV de la plateforme/)],
  ['« 45.000,00 » : milliers par point, strict', H + '15/03/2026 Versement 45.000,00 €', un(4500000)],
  ['« 1 2345,00 » = non lu', H + '15/03/2026 Versement 1 2345,00 €', NON(/« 1 2345,00 »/)],
  ['« 0,00 € » : jamais un versement', H + '15/03/2026 Versement 0,00 €', NON(/aucun versement lu/)],
  ['CSV « 0,00 » : jamais un versement', 'Date;Type;Versé\n2026-03-15;Versement;0,00\n2026-03-16;Versement;10,00\n', LU(['2026-03-16', 1000])],
  // mots hors liste blanche sur une ligne de versement
  ['mot inconnu sur une ligne de versement = non lu', H + '15/03/2026 Versement exceptionnel 450,00 €', NON(/mot « exceptionnel » hors de la liste des mots permis/)],
  ['« moins 450,00 » sans mot de versement : jamais lu comme positif', H + '15/03/2026 Opération moins 450,00 €', NON(/ne sait pas classer/)],
];
for (const [nom, texte, attendu] of CAS) {
  test(`relecture 4 : ${nom}`, () => {
    const r = lireHistoriqueVersements(avecTotalAttendu(texte, attendu.versements));
    if (attendu.erreur) return assert.match(r.erreur || `lu : ${JSON.stringify(r)}`, attendu.erreur);
    assert.equal(r.erreur, undefined, r.erreur);
    assert.deepEqual(V(r), attendu.versements);
    if ('totalAnnonce' in attendu) assert.equal(r.totalAnnonce, attendu.totalAnnonce);
  });
}

test('relecture 4 : nom du logement connu = mot permis sur une ligne de versement (et seulement lui)', () => {
  const t = H + '15/03/2026 Versement Saint-Maurice 450,00 €\nTotal : 450,00 €';
  assert.match(lireHistoriqueVersements(t).erreur, /mot « saint » hors de la liste/);
  assert.deepEqual(V(lireHistoriqueVersements(t, { neutres: ['Saint-Maurice'] })), [['2026-03-15', 45000]]);
});

// ---------- appariement UNIQUE sur tous les historiques (n3, n4) ----------
const e = (date, montant) => ({ compte: 'BRED', date, montant, libelle: 'VIR BOOKING.COM BV', sens: 'credit' });
const H25 = 'LMNP26/Saint-Maurice/2025 - Booking - Historique des versements - Saint-Maurice.pdf';
const H26 = 'LMNP26/Saint-Maurice/2026 - Booking - Historique des versements - Saint-Maurice.pdf';
const C26 = 'LMNP26/Saint-Maurice/2026 - Booking - Historique des versements - Saint-Maurice.csv';

test('relecture 4 (n3) : entrée du 02/01 possible dans l’historique 2025 (30/12) ET 2026 (05/01) : question, jamais comptée deux fois', () => {
  const r = jugerEntreesLMNP({ entrees: [e('2026-01-02', 300)], recettes: [], versements: [H25, H26], auj: '2026-01-10',
    historiques: { [H25]: 'Historique, édité le 31/12/2025\nVersement du 30/12/2025 300,00 €', [H26]: 'Historique, édité le 31/12/2026\nVersement du 05/01/2026 300,00 €' } });
  assert.equal(r.lignes[0].statut, 'question');
  assert.match(r.questions[0].question, /plusieurs versements Booking de ce montant.*2025.*2026.*lequel est-ce \?/);
  assert.equal(r.classees, 0);
});

test('relecture 4 (n3) : même historique rangé deux fois (PDF et CSV) : deux versements possibles = questions', () => {
  const r = jugerEntreesLMNP({ entrees: [e('2026-03-06', 300), e('2026-03-08', 300)], recettes: [], versements: [H26, C26], auj: '2026-12-01',
    historiques: { [H26]: 'Historique, édité le 31/12/2026\nVersement du 05/03/2026 300,00 €', [C26]: 'Date;Type;Versé\n2026-03-09;Versement;300,00\n' } });
  assert.deepEqual(r.lignes.map((l) => l.statut), ['question', 'question']);
});

test('relecture 4 : une entrée seule face à un versement seul, dans un seul des historiques : classée une fois', () => {
  const r = jugerEntreesLMNP({ entrees: [e('2026-03-06', 300)], recettes: [], versements: [H25, H26], auj: '2026-12-01',
    historiques: { [H25]: 'Historique, édité le 31/12/2025\nVersement du 30/12/2025 300,00 €', [H26]: 'Historique, édité le 31/12/2026\nVersement du 05/03/2026 300,00 €' } });
  assert.equal(r.lignes[0].statut, 'classée');
  assert.match(r.lignes[0].lib, /historique 2026/);
});

test('relecture 4 : pairesSures avec filtre : seuls les couples permis comptent', () => {
  const r = pairesSures([0, 1], [0, 1], { ok: (i, j) => i === j });
  assert.deepEqual([...r.sures].sort(), [[0, 0], [1, 1]]);
  assert.deepEqual([...pairesSures([0, 1], [0, 1]).ambigues].sort(), [0, 1], 'sans filtre : tout le groupe en question');
});

test('relecture 4 (n4) : 1000 entrées × 1000 versements de bout en bout, montants distincts ou identiques, en moins de 3 s', () => {
  const d = (i) => new Date(Date.UTC(2026, 0, 1 + (i % 360))).toISOString().slice(0, 10);
  for (const distinct of [true, false]) {
    const m = (i) => (distinct ? 100 + i : 300);
    const ent = Array.from({ length: 1000 }, (_, i) => e(d(i), m(i)));
    const txt = 'Historique, édité le 31/12/2026\n' + Array.from({ length: 1000 }, (_, i) => `${d(i).split('-').reverse().join('/')} Versement ${enTexte(m(i) * 100)} €`).join('\n');
    const t = Date.now(), r = jugerEntreesLMNP({ entrees: ent, recettes: [], versements: [H26], historiques: { [H26]: txt }, auj: '2026-12-31' });
    assert.ok(Date.now() - t < 3000, `${Date.now() - t} ms`);
    assert.equal(r.classees, distinct ? 1000 : 0);
  }
});
