Verdict : pro

Lot chelsy-cause-455-1 (Mon QG), relecture indépendante du code, 29/12/2026. Le relecteur n'a écrit ni la fiche, ni le code, ni les essais.

- base : 23bf1f2dea5bb0cb01ed6577a2d1e3d05508f37c (commit de la fiche seule)
- relu : 6713bb267b147968f36bfbd0ed6c8b16f5ba4caa (dernier commit relu : essais du lot, après le commit de code eaef2cfc)

## Ce qui a été relu et vérifié

- git diff base..relu en entier : compta/faits/liasse-entite.js (version liasse-entite-43, boucle des causes, compteur.classements, causeEcartCase : branche « dont » et ligne de classement, nouvelle fonction ouGroupe), tests/chelsy-cause-455.test.js (nouveau, treize tests), quatorze fichiers de tests où seule la chaîne de version change (liasse-entite-42 vers 43), docs/essais/LOT-chelsy-cause-455-1.json, une ligne du journal d'avancement.
- Cause lue, jamais posée : une ligne de classement exige une seule décision « compte SCI » du journal (QUOI_SCI) au statut « prouve », le compte choisi seul sur la ligne, la correspondance de config choisi vers compte du cabinet, la règle du choix lue en config ; sinon la ligne suit l'ancien chemin.
- Aucun second calcul : caseG et caseA lus dans cG.A ou cG.dontA et c.A ou c.dontA, parts lues dans details du même centimesIS ; somme des parts égale à caseA moins caseG au centime, sinon null ; une case « dont » sans ligne de classement rend null comme avant.
- Jamais juste : justeParDocument n'accepte que « ecarts-des-comptes » ; causeEcart125 exige aussi « ecarts-des-comptes » pour 242 ; le passage à juste n'est pas touché.
- Avis avant code tenus : MOYEN 1 (dontA et details.dont, test c455-2), MOYEN 2 (groupe lu par regles.dont, jamais par le préfixe, test c455-10), MOYEN 3 (chiffres_compta, test c455-12), FAIBLE (ligne de classement lue avant la voie « solde égal », test c455-7).
- Contrôle propre du relecteur : code de base et code relu extraits par git archive et exécutés sur les mêmes trois cents jeux inventés (soldes tirés au hasard ; correspondance présente ou absente ; décisions absentes, « prouve » ou « a-prouver » ; règle du choix absente ; année close ou non ; imprimé décalé d'un euro parfois) : liasse entière égale (deepEqual, version mise à part) hors cause, raison et avertissement des cases listées dans compteur.classements et la baisse de sans_cause égale à leur nombre ; cent trente et une cases causées (cinquante-trois fois 173, soixante-dix-huit fois 199), toutes « ecart » des deux côtés, sans cause dans la base ; aucun statut, montant, total ni autre cause changé.
- bash tests/syntaxe.sh : OK. TZ=Europe/Paris node --test tests/chelsy-cause-455.test.js : treize tests, zéro échec.
- npm test complet (journal /tmp/c455-npm.log) : douze mille deux cents tests, onze mille neuf cent quarante-cinq réussis, un échec, deux cent cinquante-quatre sautés. L'échec est un test d'écran hors lot (tests/ecarts-constates-ecran.test.js, attente d'un bouton dépassée) : relancé seul par le relecteur, trente-quatre tests, zéro échec. Les sautés sont tous antérieurs au lot (vraies données absentes de ce poste) ; aucun test du lot sauté ; aucun contrôle retiré.
- Contrôle des valeurs des lignes ajoutées : vide. Aucun compte ni montant réel dans le dépôt (comptes réels cherchés dans le diff : absents).

## Constats

GRAVE : aucun.

MOYEN 1 : la ligne de classement n'est pas bornée aux cases de bilan : pour une case du 2033-B, la condition « exactement la case cible » passe aussi avec le groupe résultat. Inatteignable aujourd'hui (les décisions « compte SCI » ne portent que sur des comptes 455), jamais juste, mais l'avertissement « aucun effet sur le résultat ni l'impôt » y serait affirmé sans être lu. À borner au 2033-A dans un lot suivant.

MOYEN 2 : essai réel limité à causeEcartCase sur les entrées lues (jeu journal en version 39) ; la liasse entière n'est recalculée que sur données inventées. Le contrôle en ligne doit lire par_statut, montants et compteur.classements.

FAIBLE : sur le jeu réel, la ligne de sci-1 est « a-prouver » ; elle est citée telle que lue, jamais dite prouvée.
