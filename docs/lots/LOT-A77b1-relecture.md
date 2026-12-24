Verdict : pro

Relecture indépendante du lot A77b1 (champ « biens » sur la ligne de contrepartie des écritures de banque et d'achat de carte du journal LMNP), 24/12/2026.

- Base de la fiche : 443de931aafeffa892d0a81a651acd6d3fb452e2
- SHA relu : 8942b92c357a06c66f1ff0ee22b8e088f61ce5cb (commit des essais après le complément de test ; premier relu 54e7ec40f326556a441003f2f6f6be238c595bb9)
- Relecteurs : agent neuf a2cf0183a52233001 (lot entier et deux fusions de la recette, « pro ») ; agent neuf a4465a1da34aaac96 (complément 54e7ec40..8942b92c, « pro »).

GRAVE : 0.
- Aucun bien déduit du libellé ou du montant, ni choisi entre deux ; inconnu ou douteux = [].
- Aucun montant, compte, statut ni raison ne dépend de biens ; champ posé avant l'empreinte. Égalité : scripts/egalite-journal-lmnp.mjs --comparer, égal à la référence de la base (31 fichiers, 3308 appels) puis à la référence refaite par le relecteur sur la recette 3ce0e408 (35 fichiers, 3528 appels).
- Fusions 8765e3be et 08732863 : seules les versions changent (journal-lmnp 15 → 16, base 33 → 34), rien de la recette perdu.
- Aucune assertion retirée ni commentée ; données de test inventées ; fichiers de code ≤ 700 lignes.
MOYEN (levé) : cas 6 « classement différent des règles » et parts d'un prélèvement de carte à zéro non testés ; test ajouté, il échoue si la garde coherent ou la boucle des parts à zéro est retirée (vérifié par le 2e relecteur sur une copie).
FAIBLE : contrat sans biens sans effet sans bien de règle (code sans danger) ; pas de panne « bien de règle non chaîne » ni « bien de règle différent du bien d'unité » ; 2e moitié du cas 12 sans vérification de la raison ; référence refaite sur la recette commitée après le code (reproduite à l'identique) ; le script d'égalité retire toute clé biens à toute profondeur.
Contrôle en ligne : référence relevée avant l'envoi (journal-lmnp-15), à comparer après le passage suivant.
