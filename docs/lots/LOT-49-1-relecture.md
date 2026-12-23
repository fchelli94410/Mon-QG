Verdict : pro

Lot 49-1 : limite d'attente et test d'écran des écrans gardés. Base 8cb128cfc25ea2d8fddee71bb6adada9b47a549c, dernier commit de code relu 9fed769c4ed3918fbe3214219971e527b4539357. Quatre passages, par quatre agents indépendants (Claude Sonnet, lecture seule), différents de l'auteur.

## Passage 1 (agent a600432582a813267) : non
- GRAVE 1 : sur une fiche ouverte, « Réessayer » relisait la page et pas la fiche. Corrigé : chaque lecture muette est relancée elle-même (attente-max.js › lire).
- GRAVE 2 : le test ouvrait l'ancien accueil. Corrigé : vrais écrans iPhone (?tel=1) et ordinateur (?pc8=1).
- MOYEN 1 : bandeau à tort pour une fiche préparée en fond. Corrigé (attente-max.js › deFiche).
- MOYEN 2 : images des papiers plus gardées par le navigateur. Corrigé : « no-store » au seul « Réessayer ».
- FAIBLE corrigés : bandeau rendu inerte par une fiche ; 20 s relancées à chaque redessin ; bandeau sur les boutons du haut du téléphone.

## Passage 2 (agent a4072c12e50028c9a) : pro
- Points du passage 1 : corrigés. tests/ecrans-gardes.test.js : 36 sur 36.
- MOYEN : après « Réessayer », si l'ancienne réponse arrivait, le bandeau revenait 20 s plus tard. Corrigé, avec son test.
- FAIBLE : une ancienne image en échec retirait la nouvelle du cache. Corrigé, avec son test.

## Passage 3 (agent aa2d7028123024993), sur d0e82817..98bf890e : pro
- Aucun GRAVE, aucun MOYEN. Les deux corrections sont confirmées par lecture ; pas de boucle ; 401 inchangé.

## Passage 4 (agent af025c49b028b119c), sur 98bf890e..9fed769c : pro
- Deux lignes déplacées, même comportement.

## FAIBLE gardés
- Image de papier : deux « Réessayer » et deux échecs dans un ordre précis montrent « Rouvrir le papier » alors qu'une lecture est en route ; ce bouton marche.
- Une fiche préparée en fond puis ouverte peut montrer le bandeau quelques secondes avant 20 s.
- notifications.html : si sw.js reste muet, « Réessayer » ne peut pas en demander un second ; le navigateur tient le premier.

## Non vérifié par les relecteurs
npm test complet (lancé par l'auteur), iPhone et Safari réels, mise en ligne.
