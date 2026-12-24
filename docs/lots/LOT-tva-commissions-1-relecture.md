Verdict : pro

Relecteur : agent a4b425a4d16a56217
Base : ad5089ce08944534ba7d422aa4b8402589524072
Relu : 219fdea42c025a6517a9729ed3b23e801d7ff2f1

0 GRAVE, 0 MOYEN, 6 FAIBLE. Relecture centrée sur la fusion cd9b441d et les corrections 8de54a0c, avec le module entier et son branchement.

## Constats

FAIBLE 1. compta/preuves/journal-tva-commissions.js:119 : `tva.comptes` (réglage du contrôle) absent = contrôle rendu à zéro sans qu'aucune erreur soit dite, alors que le commentaire de la ligne 117 l'annonce « déjà dite » : `reglages` ne vérifie pas ce champ. Même champ mal formé (« ( ») : exception ligne 120, hors du « try », donc journal arrêté. Rejoué. Sans effet aujourd'hui : le réglage est dans le dépôt et valide. À corriger : le vérifier dans `reglages`.

FAIBLE 2. Même fichier:87 : « aucun récapitulatif lu » n'est dit que si aucun bien n'en a. Avec deux biens attendus dont un seul a son récapitulatif, l'autre n'est pas dit dans cette famille. Sans objet aujourd'hui : un seul bien est dans « autresProfils ». À revoir au deuxième.

FAIBLE 3. api/_compta_journal_lmnp.js:219 : le passage de `attendus` n'est tenu par aucun test. Retiré du branchement dans une copie, les tests du lot restent verts ; le comportement du module, lui, est testé.

FAIBLE 4. compta/preuves/journal-tva-commissions.js:89 et 91 : une pièce dont `faits` n'est pas une liste est prévue par le nouveau contrôle, mais `lignesVersements` lève ensuite une exception : aucune écriture de TVA et « tva-commissions-en-erreur ». Dit, jamais faux ; non atteint par le robot, qui passe une liste vide quand il n'y a pas de document.

FAIBLE 5. Même fichier:121 : tout débit en 4452 reste admis, quels que soient son origine et son montant, et l'à-nouveau est admis sans contrôle de montant.

FAIBLE 6. compta/preuves/journal-plateformes.js:18 dit encore « TVA à autoliquider sur les commissions » non calculée : faux pour Booking. Simple texte.

## Points jugés

1. Fusion cd9b441d : refaite à part, identique à la fusion automatique de ses deux parents, sauf docs/PLAN-RECONSTRUCTION.md.
2. Effet de la fusion : le mode « reprise » du jeu de taxe (lot recalcul-base) garde les pièces et leurs faits ; le journal les lit comme avant. Les lecteurs de factures et de relevés et config/taxe-tva.json sont inchangés depuis 1a93ec36.
3. Récapitulatif illisible, vide ou absent : ligne « sans-facture » et famille incomplète. Un récapitulatif vide à côté d'un lisible : les deux choses sont dites, rien n'est perdu.
4. Réglages invalides (taux, bloc absent, liste qui n'en est pas une) : journal rendu, sans cette TVA, « tva-commissions-en-erreur ».
5. À-nouveau : le préfixe « ouverture- » est celui posé par compta/faits/journal.js:89, et journal-lmnp.js:274 le refuse à toute autre écriture. Un 4456 ou un 4457 à l'ouverture reste signalé.
6. Calcul relu en entier : total dû × taux, arrondi par facture, dernier jour du mois, débit 622 / crédit 4452, à prouver. Clés et empreintes dans les sources, jeu relu avant l'écriture.
7. Règle « elle s'ajoute à la charge » : maintenant liée à un test, qui échoue bien si le débit passe en 4456.
8. Données privées : rien de réel trouvé dans les lignes ajoutées par ces corrections.

## Première relecture (1a93ec36, pro)

0 GRAVE, 2 MOYEN, 5 FAIBLE.
- MOYEN 1, récapitulatif illisible, vide ou absent non dit : corrigé (reste le FAIBLE 2 ci-dessus).
- MOYEN 2, réglages invalides qui arrêtaient tout le journal : corrigé pour les cas cités (reste le FAIBLE 1).
- FAIBLE 1, débit libre en 4452 et à-nouveau signalé à tort : à-nouveau corrigé, débit libre non corrigé (FAIBLE 5).
- FAIBLE 2, montant de TVA égal à une dépense sans justificatif, refusée à tort (journal-lmnp.js:240) : non corrigé ; refus prudent et dit.
- FAIBLE 3, deux phrases devenues fausses : tests/regles-choix.json corrigé, journal-plateformes.js:18 non (FAIBLE 6).
- FAIBLE 4, deux documents du même mois arrêtés seulement par jeuFacture : non corrigé ; la protection en amont tient.
- FAIBLE 5, `non_juges` et frais Booking d'un bien hors « autresProfils » : non corrigé, sans objet en 2025.

## Ce qui a été lancé

- Tests tva-commissions-1 et A77d, en TZ=Europe/Paris : 56 réussis, 0 échec, 0 sauté. Avec 51e : 66 réussis, 0 échec.
- 7 vraies factures Booking : 7 écritures équilibrées ; total égal au centime à un calcul refait depuis le texte des factures.
- Vrais rapports de paiement Abritel : 3 séjours 2025 à prouver, aucun nouveau par rapport à la première relecture.
- Une vingtaine de cas propres sur le module (pièces vides, nulles ou illisibles, réglages abîmés, à-nouveaux).
- Six pannes posées dans une copie hors du dépôt : cinq font échouer les tests du lot, la sixième est le FAIBLE 3.

## Limites

- Aucun site ouvert ; règle de droit non revérifiée (docs/lots/LOT-tva-commissions-1-regle.md).
- Rien vu en base ni en ligne ; suite complète non lancée ici.
- Le code venu de recette n'est relu que pour son effet sur ce lot : il a ses propres fiches.
