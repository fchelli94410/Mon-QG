# Étude du 15/12/2026 : comment Pennylane, Indy, Tiime et Qonto rapprochent, justifient et relancent

Demande : coordinateur pour Franck, 15/12/2026 vers 12 h 40 Paris (fonctionnement, pas design). Lecture seule, aucun code.
Méthode : centres d'aide et pages officielles des 4 éditeurs, lus le 15/12/2026. Une case « pas documenté » veut dire :
rien trouvé dans la doc officielle lue, pas « n'existe pas ». Rien n'est déduit (règle CLAUDE.md « Rien n'est deviné »).
Règles retenues : cahier des charges MAR1 à MAR8, décision D291.

## 1. Tableau comparatif

| Point | Pennylane | Indy | Tiime | Qonto |
|---|---|---|---|---|
| Rapprochement automatique | Oui, seulement si montants **strictement identiques** + suggestion de l'IA + option « validation automatique » activée ; sinon suggestion à valider ou recherche à la main ; réversible [P2] | Propose de lier un justificatif à la transaction qui correspond, l'utilisateur valide ; justificatif sans transaction gardé « en attente », association retentée **chaque jour** [I1] | Automatique quand **montant, date et libellé** correspondent (OCR du justificatif) ; sinon « Matcher » à la main [T1] | Fournisseurs : OCR puis association à un paiement sortant [Q2]. Clients : automatique seulement si la référence du virement porte le n° de facture et si la facture est **entièrement payée** [Q5] |
| Au centime / écart | Un écart de montant empêche l'automatique ; aucune tolérance décrite [P2] | pas documenté | pas documenté | Paiement partiel = rapprochement manuel [Q5] |
| Partiel, une facture pour plusieurs débits | Remise de chèques : automatique seulement si elle couvre tout le solde des factures ; sinon manuel [P2] | Un justificatif peut être lié à plusieurs transactions, à la main ; facture récurrente liée au 1er prélèvement [I1] | Plusieurs justificatifs pour une transaction : oui ; l'inverse pas documenté [T1] | Facture payée en plusieurs fois : reste « À payer » jusqu'au solde ; « détails du paiement » = payé / total, transactions et avoirs liés, reste à payer [Q4] ; plusieurs transactions par facture (bouton +) [Q5] |
| Statut du justificatif par ligne | Avec / sans / **perdu** / **facultatif** ; « justifiée » **seulement si un PDF est réellement rattaché** ; justifié ≠ traité en compta (compte 471 soldé) [P1] ; marquage facultatif en masse ou par règle [P2] ; champ API `attachment_required` [P4] | pas documenté (juste « justificatifs en attente ») [I1] | pas documenté | Joint / **Manquant** / **Non requis** ; vue filtrée « justificatifs manquants » [Q3] |
| Doublons | Détectés d'après le signalement de l'agrégateur bancaire ; **jamais supprimé seul** si une règle a été appliquée ; filtre « Doublons » [P1] | Doublon de synchronisation : se corrige seul sous 48 h ; sinon l'équipe le supprime sur preuve du relevé [I2] | pas documenté (page de conseils seulement) [T2] | Factures : doublon potentiel signalé à l'import, comparaison côte à côte, l'utilisateur garde ou supprime ; filtre « doublons » [Q4] |
| Factures dues non payées | Paiement planifiable, « statut en temps réel » sans détail [P5] | pas documenté | pas documenté | Onglet « À payer » tant qu'il reste un montant dû ; passe seule en « Terminées » dès qu'elle est rapprochée ; filtre retard / à venir, tableau « à payer sous 90 jours » [Q4] |
| Ce qu'on demande, quand, par quel canal | Liste des justificatifs manquants par **e-mail le 1er et le 15 du mois** + bouton « relancer plus tôt » [P1] ; compte pro : e-mail le lundi, carte bloquée au-delà d'un seuil [P3] | « Catégoriser ces transactions » : ~90 % catégorisées seules, le reste à faire et à **vérifier** par l'utilisateur [I3] ; virements internes à catégoriser à la main, aucune alerte si déséquilibre [I4] | Le client ou le comptable « matche » à la main quand l'automatique échoue [T1] | Hebdomadaire, activé par défaut : e-mail du lundi à qui a payé, **notification mobile le mercredi** si plus de 50 % manquent sur 30 jours, récapitulatif du vendredi (7 et 30 jours, montants, **lien vers la vue filtrée**) ; bouton « demander le justificatif » sur une ligne [Q3] [Q1] |
| Expliquer un chiffre au clic | Pas trouvé dans la doc officielle (un article parle seulement de « regarder chaque écriture ») [P6] | pas documenté | pas documenté | Pour une facture : payé, total, reste, transactions liées [Q4] ; rien sur un total de compte de résultat |

## 2. Ce qu'on retient (et pourquoi)

1. **Automatique seulement au centime, sinon suggestion** (Pennylane, Tiime, Qonto) : déjà la règle de TRE1 ; on y ajoute la suggestion visible avec un bouton (MAR1).
2. **Une facture = plusieurs paiements, avec un reste dû affiché** (Qonto) et **plusieurs pièces = un paiement** (Tiime, Indy) (MAR2).
3. **3 statuts de pièce par ligne : jointe, manquante, non requise**, « jointe » seulement avec un fichier réel (Pennylane, Qonto) (MAR3). Plus strict que le marché : « perdu » ou « facultatif » ne rend **jamais** une ligne « prouvée » au sens de la règle de Franck du 15/12 12 h 17 ; « non requis » seulement par une règle écrite avec sa source (ex. frais bancaires : le relevé est la pièce).
4. **Pièce sans paiement gardée « en attente » et retentée chaque nuit** (Indy) (MAR4).
5. **Doublon jamais supprimé seul** : signalé, comparé côte à côte, un bouton ; doublon de synchronisation bancaire attendu 48 h avant d'être montré (Pennylane, Qonto, Indy) (MAR5). Compatible avec D216 (doublon sûr = même n° + même jour).
6. **Factures dues : liste « à payer » avec reste dû et échéance, sortie seule au paiement lu** (Qonto) (MAR6) ; c'est la suite naturelle de TRE1 (charge sans paiement = hors trésorerie).
7. **Demandes groupées à date fixe, avec lien vers la liste filtrée, notification téléphone seulement si beaucoup manque** (Qonto, Pennylane) (MAR7) ; même sens que la règle de Franck du 15/12 12 h 37 (1 alerte groupée par jour, sauf robot qui attend en direct).
8. **Explication au clic** : aucun des 4 ne documente le clic sur un total de résultat ; Qonto le fait pour une facture. Mon QG va plus loin (AUT2) ; on retient le modèle Qonto « payé / total / reste / lignes liées » pour chaque charge (MAR8).

## 3. Ce qu'on ne copie pas

- Catégorisation automatique « à 90 % » puis « à vérifier » par l'utilisateur (Indy [I3]) : contraire à « chiffre sûr à 100 % ou pas affiché » (Franck, 15/12 12 h 17).
- Virements internes sans contrôle d'équilibre (Indy [I4]) : Mon QG doit vérifier seul qu'une sortie a son entrée.
- Carte bloquée faute de justificatif (Pennylane [P3], Qonto [Q1]) : sans objet (Mon QG n'est pas une banque).

## 4. Sources (lues le 15/12/2026)

- [P1] Pennylane, « Fonctionnement de la page Transactions » : https://help.pennylane.com/fr/articles/18727-fonctionnement-de-la-page-transactions
- [P2] Pennylane, « Traiter des transactions bancaires » : https://help.pennylane.com/fr/articles/18791-traiter-des-transactions-bancaires
- [P3] Pennylane, « Activer le contrôle des justificatifs manquants » : https://help.pennylane.com/fr/articles/396793-activer-le-controle-des-justificatifs-manquants
- [P4] Pennylane API, changelog `attachment_required` (28/05/2025) : https://pennylane.readme.io/changelog/v2-transactions-add-attachment_required-in-responses
- [P5] Pennylane, solutions gestion des achats : https://www.pennylane.com/fr/pme/solutions-gestion-des-achats
- [P6] Pennylane, P&L analytique : https://www.pennylane.com/fr/blog/contenu-dirigeants/pnl-analytique-pennylane
- [I1] Indy, « L'ajout de justificatifs sur Indy » : https://wikicompta.indy.fr/fr/articles/5634357-l-ajout-de-justificatifs-sur-indy
- [I2] Indy, « Comment effacer une transaction bancaire ? » : https://wikicompta.indy.fr/fr/articles/4344714-comment-effacer-une-transaction-bancaire
- [I3] Indy, « Comment catégoriser une transaction ? » : https://wikicompta.indy.fr/fr/articles/11632711-comment-categoriser-une-transaction
- [I4] Indy, « Tout savoir sur les virements internes » : https://wikicompta.indy.fr/fr/articles/11641353-tout-savoir-sur-les-virements-internes
- [T1] Tiime, « Matching » (blog experts-comptables) : https://blog.tiime.fr/ec/matching
- [T2] Tiime, « Doublon de facturation » : https://www.tiime.fr/blog/doublon-facturation
- [Q1] Qonto, « How can Qonto help me to collect missing receipts? » : https://support-es.qonto.com/hc/en-us/articles/23950934885393-How-can-Qonto-help-me-to-collect-missing-receipts
- [Q2] Qonto, « How to automate the processing of my receipts » : https://support-be.qonto.com/hc/en-us/articles/32415278501905
- [Q3] Qonto, « How can I have better visibility on missing attachments? » : https://support-es.qonto.com/hc/en-us/articles/23950917134609
- [Q4] Qonto, « How does the Supplier invoices section work? » : https://support-fr.qonto.com/hc/en-us/articles/23947625621777
- [Q5] Qonto, « How to match your invoices with incoming payments? » : https://support-be.qonto.com/hc/en-us/articles/32539613944849

Limites : la doc Tiime lue est un article de blog officiel, pas le centre d'aide (help.tiime.fr non trouvé en recherche) ;
Indy ne documente ni relance ni statut « manquant ». Aucun essai dans les logiciels eux-mêmes (pas de compte).
