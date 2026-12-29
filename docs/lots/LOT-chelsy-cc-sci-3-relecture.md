Verdict : pro

Lot chelsy-cc-sci-3 (Mon QG), relecture indépendante de la reprise, 29/12/2026. Le relecteur n'a écrit ni la fiche ni le code.

- base : 02297f24a0e4b4950ef8b25e3ca7a1668c880f6d
- relu : 080ea2c0c85accf5a16a6794f83774cbac6687fe (dernier commit relu : essais du lot, après le commit de code)

## Ce qui a été relu et vérifié

- git diff base..relu --stat : code dans compta/faits (cc-sci.js nouveau, od-fin.js, journal-entite.js, pieces-entite.js, liasse-etape38.js), api/_compta_*, config (journal-entites, liasse-attente, lecteurs, inventaire), tests.
- Reprise de chelsy-cc-sci-2 : git diff entre le code de chelsy-cc-sci-2 et le code de ce lot, hors docs, = nom du lot seul (chaque ligne ôtée a sa ligne ajoutée égale une fois « cc-sci-2 » remplacé par « cc-sci-3 », contrôle machine : zéro ligne orpheline).
- Une seule fonction de rapprochement (cc-sci.js › rapprocherCc), appelée par od-fin.js (jambe QP) et journal-entite.js (ligne de banque famille 10) ; aucun second calcul du même chiffre.
- Total du relevé lu par lireGrandLivre, jamais relu ; identité de la SCI par le fait pv-sci lu et les listes fermées de formes en config ; aucune valeur déduite au lieu d'être lue.
- Aucun statut changé : raisons seules (tests cc-11 et cc-13, deepEqual des statuts avant et après).
- Aucun contrôle retiré, aucun test sauté ajouté ; tests_retires vide. Valeurs réelles seulement dans config/.
- bash tests/syntaxe.sh : OK. TZ=Europe/Paris node --test tests/chelsy-cc-sci.test.js : dix-huit tests, zéro échec.
- Contrôle des valeurs (montants à séparateurs dans les lignes ajoutées, hors « inventé ») : vide.
- npm test complet sur le relu : douze mille cent dix-neuf tests, un seul échec : tests/ecrans-gardes.test.js « 49-2 » (Playwright, délai dépassé sous la charge), écran hors lot (le lot ne touche ni public/ ni ce test) ; ce fichier relancé seul : soixante-dix sur soixante-dix verts. Ce seul échec avait fait dire « non » au premier relecteur ; il n'est pas dû au lot.

## Constats

GRAVE : aucun.

MOYEN : au passage « depuis la base », la société est refusée (jeu-absent cc) tant que le jeu cc n'a jamais été rangé. Nuit rouge pour la société, journal en place gardé, aucun chiffre faux. À faire : lancer un passage complet Chelsy 2025 le jour de la mise en ligne, avant la nuit.

MINEUR : dans od-fin.js, une pièce imprimée hors filtre PIECE laisse l'écriture hors « prises » ; elle peut alors être reprise par une ligne de banque. Rare, et aucun statut ne change.
