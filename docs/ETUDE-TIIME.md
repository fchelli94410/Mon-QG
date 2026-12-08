# Étude : factures reçues par Tiime pour FCI (point 5, COL10), 07/12/2026

Décision de Franck (07/12/2026, 21 h 15 Paris) : la plateforme agréée de FCI est **Tiime** (pas Pennylane ni Kolecto).
Seule FCI est clairement concernée (assujettie à la TVA) ; LMNP et Chelsy présumés non assujettis, à confirmer par le SIE.

## Ce qui existe déjà dans Mon QG
- Factur-X, UBL et CII reçus par mail ou déposés dans OneDrive sont lus dans leur XML (api/_facturx.js, COL10 « partiel »).
- Les factures de FCI sont attendues dans `{FCI}/214 - Factures fournisseurs et frais/FRAIS {an}` (config/gestion.json,
  groupe « frais ») : un fichier déposé là est pris par les cases du mois (Free, OVH, Navigo…), quel que soit le canal.
- Boîte Outlook : aucun mail de Tiime adressé à FCI (recherche « tiime » le 07/12 : seulement des fournisseurs qui
  envoient leurs factures « via Tiime » depuis invoice.tiime.fr / apps.tiime.fr, 2024-2025, Altedis et perso).
  Donc le compte Tiime de FCI n'a encore rien envoyé dans Outlook.

## Comment récupérer les factures reçues (chaque fait : 2 sources)
| Voie | Constat | Sources |
|---|---|---|
| API officielle | Aucune API publique documentée pour lire les factures reçues | FAQ facturation électronique Tiime ; Apideck « on our radar » ; app Make officielle « Tiime Apps » (10 modules : clients, devis, factures émises, requête libre non documentée) |
| Écran Tiime | Factures reçues dans « Dépenses > Factures », badge bleu, rendu PDF, statuts Reçue / Payée / En litige / Refusée ; téléchargement du XML non décrit | support.tiime.fr articles 721692 et 847105 |
| Export | Manuel (roue crantée > Exporter, ou sélection en masse dans Dépenses > Factures), en PDF, reçu quelques minutes après ; **pas dans l'offre Free** (Smart et Business seulement) | support.tiime.fr article 26313 ; ma-facture-electronique.org (« CSV avec option PDF ») |
| Comptable | Accès Tiime Expert sur invitation (onglet « Plateforme agréée ») | FAQ Tiime ; support.tiime.fr article 819487 |
| Fournisseurs hors PA | Étrangers (Anthropic, OpenAI…) et PME qui n'ont pas encore de PA : factures par les canaux habituels (mail, site) | support.tiime.fr article 819487 |
| SDK non officiel | yabbal/tiime : « projet personnel et expérimental, non affilié à Tiime », connexion par identifiants : **écarté** (pas de mot de passe dans Mon QG, outil non officiel) | yabbal.github.io/tiime |

Offres (ma-facture-electronique.org, comparateur-efacturation.fr) : Free = plateforme agréée incluse (réception,
émission Factur-X) ; Smart 17,99 € HT/mois (0 à 1 salarié), facturé à l'année.

## Option retenue (offre gratuite choisie par Franck le 07/12/2026)
1. Les factures reçues dans Tiime vont dans `FRAIS {an}` de FCI : export du mois (Smart) ou téléchargement une à une (Free,
   à vérifier sur la 1re vraie facture) ; Mon QG les lit comme les autres (XML si présent, sinon PDF par le robot des pièces).
2. Rappel mensuel « factures reçues dans Tiime » dans la case du mois de FCI, et COL10 passé « fait » seulement après une
   vraie facture reçue par Tiime rangée dans sa case.
3. Les fournisseurs hors plateforme restent sur les canaux actuels (mails, sites).

## Avocat du diable
- « Le PDF exporté perd le XML » : possible (non documenté) ; le PDF reste lu par le robot des pièces ; à vérifier sur la
  1re vraie facture (si le Factur-X garde son XML, lecture exacte des montants).
- « Le rappel mensuel ne garantit pas l'export » : vrai, la case du mois reste rouge tant qu'un débit FCI n'a pas son papier
  (point 3), donc une facture oubliée dans Tiime se voit quand même.
- « L'API libre de Make » : non documentée et connexion par mot de passe : écartée.

## À fournir par Franck
- Offre : gratuite (Franck, 07/12/2026). Reste : la date d'ouverture du compte FCI.
- La 1re vraie facture reçue dans Tiime (pour le test sur données réelles).
