Verdict : pro

Lot chelsy-notaire-1, relecteur Sonnet C22 (agent indépendant a1403b9f0990e1a31, 23/12/2026), lecture seule.
Base : ffa717982c37cefde4961b3f85b5e8a360df7c8f
Relu : a4308c252c1037c586498dc5adaf396e856beaad

GRAVE : aucun.

Vérifié :
- compta/faits/journal-entite.js:450-455 : seule la jambe de charge passe « a-prouver » avec sa raison ; la 467 reste « prouve » ; montant, date et équilibre inchangés.
- compta/faits/journal.js (115, 137, 152) : le statut de la jambe prime sur celui de l'écriture ; balance du compte de charge « a-prouver » ; la jambe entre dans controles.a_prouver ; controles.ok reste vrai.
- Comparaison au grand livre : « égal » ne dépend pas du statut ; aucune cause configurée ne s'appuie sur l'OD du notaire.
- compta/faits/is-bornes.js : une ligne à prouver d'un compte 6 fait refuser la borne, compte nommé dans borne_raison.
- compta/faits/liasse-entite.js (168-175) : le compte à prouver contamine ses cases ; la 467 ne tombe pas dans la règle des comptes d'attente.
- api/_compta_journal_entite.js : statut et raison rangés par ligne, clé du jeu liée au contenu : pas besoin de changer VERSION_JOURNAL.
- Un seul fichier de calcul touché ; tests remplacés par des attentes plus précises ; aucun montant décimal ni nom de personne dans le diff.
- node --test tests/chelsy37e-notaire.test.js tests/chelsy-c2-isb-bornes.test.js : 14/14.

MOYEN : cas 2 et 4 de la fiche (comparaison « égal » avec statut à prouver, case 244 à prouver avec sa valeur) sans test dans ce lot : à prouver en base après le robot (champ fin), sinon « fait » false.

FAIBLE : cas de borne ajouté en doublon du cas « charge à prouver » ; écriture et statut « provision du notaire » restent « prouve » (sans effet, voulu) ; impot.raison parle des cases 352/354, seule borne_raison nomme la cause ; fiche de lancement descriptive sur la pièce (dépôt public) ; section Avancement du plan à mettre à jour avec les documents.
