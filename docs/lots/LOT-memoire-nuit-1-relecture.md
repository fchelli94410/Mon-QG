Verdict : pro

Base : 22788b510451a9155b15baa2591cd825bbc9ab1b
Relu : e4a5afbd1b6ba33c0b145ad9aeea11e4b89708b3

Quatre relectures indépendantes, en lecture seule. La première (94a954a6) : non, un essai modifié était rouge ; corrigé. Les suivantes (e90c937b, 10d7aaca, puis e4a5afbd, tout le lot) : pro, 0 GRAVE.

GRAVE : aucun.

MOYEN
1. Étapes « attentes » et « À toi de faire » sautées si la mémoire échoue : corrigé dans 10d7aaca, essai ajouté.
2. Après un échec de la mémoire, attentes jugées sur une mémoire ancienne : cas écarté, un mail envoyé entre en mémoire dans la minute par op=notif-envoyes (api/home.js), sans attendre ce robot.
3. « suspendus.le » avancé au 23/12 à 03:26 UTC : l'échec à la main de « Comptes intermédiaires (compta) · 2025 » du 23/12 à 02:54 UTC s'affiche « arrêté exprès » au lieu de « panne » ; la ligne reste visible. Signalé au coordinateur.

FAIBLE
1. Si le serveur ne peut pas lire les attentes déjà vues, les mêmes 12 reviennent et sont comptées vues.
2. Le Bilan de nuit rallumé reste « arrêté exprès » jusqu'à son premier départ : à contrôler le 24/12.

Vérifié : mutations (rappels, délai, nombre figé, T6 sans always, seuil d'alerte, porte horaire) vues par les essais ; journal public limité à des nombres ; échec de la mémoire toujours rouge avec alerte ; api/home.js identique à la base.
