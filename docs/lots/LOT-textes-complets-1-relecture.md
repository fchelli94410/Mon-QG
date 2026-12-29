Verdict : pro
Base : f366551826883f91a7ad06290266a84620c5d2d1
Relu : d2a4e864ff927165ab89f528c4d55fbb4bf522a5

Relecture indépendante (agent af007b84b1a79c081), en lecture seule, de `git diff base..relu` (api/_compta_pieces_robot.js, api/_etat_conditionnel.js, api/_pieces.js, compta/preuves/pieces-classement.mjs, tests/textes-complets-1.test.js, tests/compta-cache-robot.test.js, fiche et essais). Rien modifié, rien commité, rien poussé ; le worktree temporaire de comparaison a été retiré.

GRAVE : aucun.
- Un texte complet n'est jamais écrasé. À l'arrivée, api/_compta_pieces_robot.js:57 saute si l'ancien texte a `complet === true` ou si la nouvelle lecture est incomplète. Pour la réparation, l'écriture est conditionnelle sur la date relue juste avant (etatEcrireSi, ligne 112), et un texte devenu complet entre-temps compte comme « déjà complet » (ligne 109). Dans la base, `maj` est remise à jour par toute écriture (api/_pieces.js:210 et 236-241), donc la condition tient aussi face à garderTextes.
- Un OCR n'est jamais marqué « texte » : ligne 108, origine « ocr » dès que relues, nonLues ou vierges > 0, comme le robot (pieces-classement.mjs:154). Cas 5 testé.
- Secrets : lecture chiffrée déchiffrée (dechiffrer, cleCache) puis masquée avant l'écriture (ligne 107) ; nom repris du texte déjà masqué. Cas 9 testé (clé changée, chiffre abîmé ou clé absente : non réparé).
- Version contrôlée (même expression que le cache). Seules les clés `cache-robot:lecture:pdf:<même empreinte>` sont lues, jamais `pj:` ni `export:` (cas 8).

MOYEN :
1. api/_compta_pieces_robot.js:96 (avec 98 et 104-106) : une lecture gardée chiffrée rend v et nonLues à null par etatChamps, donc elle devient candidate sans tri. (a) Une lecture chiffrée non réparable (autre version, page non lue) est relue en entier et déchiffrée à chaque passage (jusqu'à 2 Mo de base64 chacune) : contraire à l'attendu du cas 12 (« jamais leur texte ») ; le test du cas 12 ne couvre que des lectures en clair, la ligne « conforme » des essais est trop large sur ce point. (b) Si au moins 100 lectures chiffrées non réparables passent avant les autres dans l'ordre des clés, elles remplissent la limite et plus rien n'est réparé (reproduit en mémoire : 101 chiffrées d'une autre version + 1 en clair bonne → repares 0, autre_version 100, restants 2 à chaque passage). Probablement pas atteint avec les volumes mesurés (63 textes) ; le journal le montrerait (restants qui ne baisse pas). À corriger au lot suivant : lectures en clair avant les chiffrées, et/ou noter qu'une lecture chiffrée a été jugée non réparable pour cette version.

FAIBLE :
2. api/_compta_pieces_robot.js:62 : à l'arrivée, le remplacement passe par ecrireGroupe sans condition ; un texte complet rangé entre-temps par lire_piece_jointe serait remplacé par un autre texte complet (jamais un retour en arrière, fenêtre très courte, course déjà présente pour une clé absente).
3. api/_compta_pieces_robot.js:113 : base qui tombe au milieu de la boucle : `ok: false` alors que des textes ont pu être réparés ; journal imprécis, base juste.
4. api/_compta_pieces_robot.js:109 : une valeur texte-piece non objet est comptée « déjà complet » (nom de compteur inexact).
5. api/_etat_conditionnel.js:69 : lots de 100 clés dans `in.(…)` (~10 ko d'URL) contre 80 dans etatPlusieurs.

Syntaxe PostgREST vérifiée : `or=(valeur->>complet.is.null,valeur->>complet.neq.true)` valide (clé sans `complet` comptée incomplète) ; `select=cle,v:valeur->>v,nonLues:valeur->>nonLues` valide, `nonLues === '0'` juste ; `cle=in.("…")` encodé comme etatPlusieurs.

Coût : un appel piecesrobot avec `fichiers: []` par passage : clés seules, deux champs par lecture gardée, au plus 100 lectures entières (sauf MOYEN 1). Aucun texte rendu au robot. Pannes : base « base-indisponible », porte fermée « ecriture-fermee » (testé), appel en panne ou 402 côté robot : journal puis suite (testé). Réponse et journal en nombres seulement ; aucune donnée réelle ; fichiers ≤ 700 lignes (api/_pieces.js 694). Test existant changé (tests/compta-cache-robot.test.js:166, piecesrobot 0 → 1) justifié : seul l'appel de réparation s'ajoute.

Lancé : textes-complets-1, compta-cache-robot*, memoire-classement, constat-pages-1, compta-base : 113/113 ; compta-faits-factures et fait-lu : 40/40 ; 16 fichiers qui touchent charges-avance, immeubles-cedes ou etatLireMaj/etatEcrireSi : 30 échecs au relu, les mêmes 30 à la base (environnement : écrans, réglages privés absents).
