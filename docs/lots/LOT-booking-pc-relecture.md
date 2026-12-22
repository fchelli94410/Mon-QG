Verdict : pro
Base : 80e97ce90f70478684be6c696edc32d61b041ee2
Tête relue : 3ffde7d8fea579e49af61a946cafa732c31cbcc4
GRAVE : 0 (MOYEN : 0, FAIBLE : 5)

Lot D477 : le robot du PC consulte l'extranet Booking (factures de commission, versements, relevé de réservations) et range les fichiers tels que reçus. Relecture indépendante en lecture seule, en cinq passes. La première (tête 41020c8fa959c8967c6e85552972b39ce4661eed) avait rendu « non », avec 3 GRAVE, tous corrigés depuis. Ce verdict porte sur le code : le robot n'a encore jamais suivi ce chemin sur le vrai site.

## Contraintes contrôlées
- **Rien payé, contesté, modifié ni supprimé** : clics sur une liste fermée de boutons, plus l'ouverture du filtre et le choix de l'année. « Générer » crée seulement un export.
- **Prise seulement si Booking est nommé** : jamais au tour de nuit, au passage, à l'apprentissage ni à la connexion, même combinés avec `--seul=booking`.
- **Session fermée ou page inattendue** : arrêt, et c'est dit. La connexion suit les règles habituelles du robot (coffre, code SMS lu sur le PC).
- **Jeton de session** : les adresses sont retirées des messages de la prise Booking.
- **Bon établissement** : contrôlé dans l'adresse, puis dans le texte des PDF et du relevé. Le CSV des versements doit avoir ses réservations et son total dans le PDF du même mois. Dossiers identiques ou imbriqués refusés.
- **Bonne année** : contrôlée sur les factures, les versements et le relevé. Mois de versement en cours laissé.
- **Rien d'écrasé.** Une facture n'est dite déjà rangée que si son numéro est lu dans le nom ou le texte d'un PDF Booking ; le journal dit lequel.
- **Rien de deviné** : type, numéro, date, période et montant sont lus. Une ligne de facture, un document ou une page non reconnus ne sont pas pris (exceptions au signalement : constat 2).

## Dernier écart (945239ebd739fa94d18c7e053f8f733aade301e0 vers la tête)
- Seul le numéro de la décision change, D476 devient D477 : 5 lignes dans 4 fichiers (docs/DECISIONS.md, docs/INDEX-FICHIERS.md, pc/factures.mjs, tests/profil-session.test.js). Comparaison faite fichier par fichier : identiques au numéro près.
- Dans pc/factures.mjs, seul un commentaire est touché. pc/site-booking.mjs et tests/site-booking.test.js sont inchangés.
- Plus aucun D476 dans la tête. D477 n'était pas utilisé avant, ni dans les DECISIONS.md des branches distantes connues de cette copie locale (pas de mise à jour demandée au serveur).

## Constats restants (aucun bloquant)
1. **FAIBLE, pc/site-booking.mjs:54 et 66.** Un récapitulatif du mois en cours affiché sans lien est signalé comme erreur. Fausse alerte possible, rien de mal rangé. Correction : tester le mois avant de signaler, s'il est lisible sur la ligne.
2. **FAIBLE, l. 134.** Une ligne sans lien d'un autre type que « Commission » ou « Récapitulatif », par exemple un avoir, est écartée sans être dite. Correction : signaler toute ligne de données sans lien.
3. **FAIBLE, l. 78.** Un second total écrit dans une forme non lue (par exemple le signe moins avant le symbole €) ne serait pas compté comme deuxième total. Jamais vu : les 11 vrais PDF n'ont qu'un total. Correction : compter le libellé seul, sans le montant.
4. **FAIBLE, l. 80 et 105-112.** Une facture déjà rangée peut être reprise en double : nom sans « booking », PDF sans texte et nom sans numéro, ou dossier d'une autre année. Doublon visible, jamais une perte.
5. **FAIBLE, existait avant ce lot.** `--passage` peut encore ouvrir Booking pour lire la page du compte, sans rien y prendre. D477 le dit.

## Exécuté
- Copie du commit hors dépôt ; rien modifié, commité ni poussé ; aucun site ouvert ; `pc/factures.mjs` pas lancé.
- Sur cette tête : tests site-booking, profil-session et fouille, 35 sur 35. Eslint propre sur les 4 fichiers de code du lot.
- Sur la tête précédente (945239ebd739fa94d18c7e053f8f733aade301e0), pas rejoué car le code n'a pas changé :
  - tsc : aucune erreur.
  - 5 sabotages, tous détectés : deux totaux permis, CSV non contrôlé, passage permis, type non contrôlé, facture non contrôlée.
  - 16 cas inventés sur le total (négatifs, milliers, plusieurs paiements, CSV coupé) : tous conformes.
  - Motif des montants de `scripts/controle-lot.mjs` rejoué sur les lignes ajoutées du lot : aucune ligne en faute.
  - Vrais fichiers rangés, en lecture seule. Factures : 31 sur 31 reconnues, aucune acceptée pour un autre établissement ni avec un montant faux. Versements PDF : 11 sur 11 reconnus. Versements CSV : 11 acceptés sur 12, le 12e n'ayant pas de PDF du même mois ; aucun accepté avec un autre PDF.
- Aux passes plus anciennes :
  - Autres sabotages détectés : période non contrôlée, une seule lecture du tableau, reconnaissance par la date seule, branchement sans garde, total retiré, lignes sans lien ignorées.
  - 7 vrais CSV coupés de leur dernière ligne : tous refusés.
- Diff relu : aucun nom de bien, montant réel ou identifiant privé vu dans le code ou les tests.

## Pas vérifié
- Les vraies pages Booking : libellés, message de liste vide, filtre d'année, pagination éventuelle, lien du relevé annuel, durée de la session. Je m'appuie sur ce que l'auteur dit avoir lu.
- L'accord entre le tableau du site et le PDF d'une facture : sur les vrais fichiers, numéro et date venaient du PDF lui-même.
- Un vrai mois à total négatif : aucun parmi les fichiers rangés.
- La suite complète sur cette tête : pas relancée. L'auteur annonce 40 échecs identiques avant et après le lot, dans deux copies sans git, sur une tête plus ancienne. `npm test` à 0 échec dans le vrai dépôt reste exigé avant la mise en ligne.
- La consigne du 22/12 citée par l'auteur pour ne pas toucher au cahier ni à la matrice : je ne l'ai pas contrôlée.
- Au premier essai réel : comparer à l'écran le nombre de lignes de chaque onglet avec pris + déjà + refusés (un versement compte pour deux fichiers, le mois en cours est laissé).
