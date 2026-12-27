Verdict : pro

# Relecture du lot noter-secours-1 (27/12/2026), agent indépendant, avec essai de sécurité

- Base : d699a4b737218c3b552aa4a2d4d5ecb352d6629b
- Relu : 6158b710aa472ec7577e3309908b12172f746753 (première relecture : eb66e1917d1c0d86e8219e45d7632ca259069ba7 ; correction relue par un second agent indépendant)
- GRAVE : aucun. MOYEN : aucun.

## Lancé par le premier relecteur (aucun service réel, dépôt inchangé)
Vrai depotSupabase devant une fausse base (409 sur doublon, écriture conditionnelle, clés réordonnées, dates en microsecondes).
- Essai puis écriture, 40 fichiers : l'essai n'écrit rien ; l'écriture n'insère que des pièces et l'index ; relance : base identique.
- 118 coupures (avant ou après chaque requête), puis relance : aucune perte, aucun doublon, aucun nom dans la réponse.
- Trois passages en même temps, 200 fois : aucun index abîmé, les perdants finissent en « concurrent » (rouge).
- Index changé sans arrêt : « index-non-tenu », réparé à la relance sans perdre d'entrée.
- Accès, vraie route et jetons signés joués : inconnu, fausse signature, autre branche ou dépôt : 401 ; autre robot ou autre opération : 403 ; toujours avant la base.
- Corps et identifiants piégés, entrées du robot piégées : refusés ou sans effet, rien n'est recopié.
- Essais du lot et de la table d'accès : 24 sur 24.

## FAIBLE (gardés pour un lot suivant)
1. Une date au mois impossible fait lever noterPieces (défaut d'avant ce lot) : tout l'envoi s'arrête en « base-muette » au lieu d'un refus « date-piece ». Rien n'est écrit.
2. Même numéro et même montant, date absente d'un côté : les deux rangés ; « sans_date » le signale. Si ce nombre n'est pas nul à l'essai, vérifier ces pièces avant de ranger.
3. Une clé de pièces de valeur nulle rend la relecture rouge après une écriture pourtant bonne. Très improbable, aucune perte.
4. Base muette pendant la lecture de la sauvegarde : mot « sauvegarde », imprécis ; arrêt sûr.
5. Un fichier présent dans l'index sans son nombre n'est pas réparé. Sans perte.
6. Les essais du dépôt jouent la base en mémoire, sans 409 ; le chemin réel a été couvert par le relecteur, sans écart.

## Pas vérifié par le relecteur
OneDrive, le secours et la base réels, npm test complet, et le résultat « 190 fichiers, 242 pièces », qui vient de l'auteur. La preuve de fin reste à faire en ligne.

## Correction relue par un second agent (6158b710)
La suite complète avait trouvé deux échecs : compte des montants vérifiés lu à la main au lieu de venir de noterPieces, et constante d'essai prise pour un secret. Correction relue avec le module entier : GRAVE aucun, MOYEN aucun, 45 essais sur 45. FAIBLE : aucun essai ne mêle montants vérifiés et non vérifiés ; ce nombre est informatif. Verdict : pro.
