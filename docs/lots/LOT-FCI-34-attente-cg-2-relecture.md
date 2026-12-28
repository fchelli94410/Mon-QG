Verdict : pro

Lot FCI-34-attente-cg-2, relecture indépendante n° 2 (lecture seule), 28/12/2026.
base = 8cb91730d2e9f55f05b50557eea36d2f8baf7a6d
relu = e7feb4be6b9464835ded343fe3c55e5ae18e258b

Lu : CLAUDE.md (lot 15a), la fiche docs/lancements/LOT-FCI-34-attente-cg-2.json (demande, cas, existant (a) à (d) et (a1) à (a4), avis), docs/essais/LOT-FCI-34-attente-cg-2.json, scripts/controle-lot.mjs et tout le diff base..relu (31 fichiers). Hors dépôt : les relectures 1 et 2 du lot -1, la relecture 1 du lot -2, recherche-papiers-471-2025.md, bred-2025-candidats-lus.md, lot-34-attente-cg-2-essai-reel.md, la sortie /tmp/essai34b/sortie3.txt et le tri (tâche de la capture inscrite, l.513 et 516). Les deux refs de recherche de la config ont été ouvertes : les deux notes sont finies (candidats_non_lus 0, candidats lus un à un) et leur couverture partielle est écrite.

Lancé :
- node --test sur tests/fci-34-attente-cg.test.js et les fichiers de test touchés : 751 tests, 0 échec. Puis sur tous les tests qui importent journal-entite, liasse-entite, liasse-etape38, journal-entites.json ou liasse-attente.json : 2 475 tests, 0 échec.
- node scripts/controle-lot.mjs --fiche docs/lancements/LOT-FCI-34-attente-cg-2.json : « Fiche de lancement complète ».
- Script de casse casse-cg2/casse.mjs rejoué sur relu. À-nouveau prouvé : cause « nature inconnue », bloquante. À-nouveau repris : bloquante. Sans à-nouveau : référence, en attente. Le GRAVE G1 de la relecture 1 du lot -2 ne revient pas.
- Script /tmp/rel34b2/cg10.mjs, données inventées, base et relu : sans leve_attente, mêmes causes globales, même compteur et mêmes raisons de jambe. Avec une raison de classement à deux causes hors entrée : même résultat sur base et sur relu.
- SELECT en lecture seule sur qg_etat, dernier journal de l'entité 2025 : 2 jambes au 471000. Le solde du compte de banque repris au 10/04 est égal à la capture de la note de la banque. Le contrôle « non vérifié » ne cache donc aucune contradiction connue.

Vérifié sans défaut :
- La fiche de lancement n'est touchée que par ce7692e7 ; .github/ n'est pas touché, l'étape de recette est en place.
- Les trois GRAVE précédents ne reviennent pas :
  (1) jambe sœur : journal-entite.js poserPiecesAttente (soeursProuvees) et liasse-etape38.js:160-163 (pièce lue pour la seule jambe de pieceManque.compte) ; cg-16 et cg-17 sont verts.
  (2) autre cause de la raison du classement : la raison de la ligne est lue juste avant l'écrasement (journal-entite.js:187), après la garde des achats et aux_libelle. Liste fermée en égalité exacte, sans chiffre. La raison d'origine non admise revient en tête de la jambe. Le cas réel « solde dette » reste bloquant, son segment est dans segments_hors_liste (sortie3).
  (3) part prouvée ou reliée : liasse-entite.js:276 n'écrit la référence que si toutes les jambes du compte d'attente sont à prouver avec leur pièce ; cg-27 à cg-30 sont verts.
- Rien d'écrit après poserPiecesAttente ne change la raison ni le statut d'une jambe : seuls la balance et les statuts changent, et compte() juge les deux.
- Aucune case ne passe « juste », aucun montant ni statut de case ne change. Les contrôles de la banque sont calculés une seule fois et compte() est réutilisé, sans 2e calcul.
- Chelsy : pas de leve_attente ni de banque_cabinet, donc même texte et même compteur. Les tests Chelsy ne changent que par leurs versions.
- Dépôt public : aucun nom de personne, aucun montant réel, aucun n° de compte bancaire ni de contrat ajouté. Les nombres ajoutés sont des comptes du plan ou des montants inventés ; le nom de la banque était déjà dans la base.

GRAVE : aucun.

MOYEN
M1. compta/faits/liasse-entite.js:276 : quand la liste d'entrées existe mais qu'une ligne a une autre cause (cas réel 2025), la cause affichée dit « pièce qui la lève : non nommée en config ». C'est faux : la config nomme les deux papiers. Avant le lot, le texte nommait les pièces. Rien ne passe en attente (bloquante), mais le texte en dit moins que la source et oriente mal. Écrire plutôt « pièces nommées en config, lignes avec une autre cause » ou garder les papiers.
M2. Essai réel, hors dépôt (/tmp/essai34b/essai.mjs:47) : le contrôle « gabarits anciens hors liste : 0 » ne peut jamais trouver « compte d'attente <n> » : la regex \d+ s'applique à un gabarit où les chiffres sont devenus <n>. Le « 0 » ne prouve rien. La sortie montre d'ailleurs « compte d'attente <n> : nature inconnue » dans segments_hors_liste. Le point 6 de preuve_de_fin ne peut donc pas être tenu tel qu'il est écrit : le champ fin doit le dire, avec sa cause (correction G1).
M3 (hors lot). liasse-etape38.js:96 et compte() : une référence directe « compte 471000 à prouver » dans la raison d'une case ne voit pas la part prouvée du compte. Avec la casse, à-nouveau prouvé : en attente. Ce n'est pas actif, car toute case calculée porte aussi la cause globale bloquante. Défaut antérieur au lot.

FAIBLE
F1. tests/fci-34-attente-cg.test.js:238 (cg-10) : le titre dit « compteur inchangé » mais le test compare à des constantes, pas au code de base. J'ai vérifié sur la base que ces valeurs sont les mêmes.
F2. journal-entite.js:187 : la raison d'origine gardée est la première. Si trois réglages compte_libelle partageaient une règle, une cause posée entre deux écrasements serait perdue. Le cas n'est pas dans la config.
F3. captureBanque et faitsAttente ne sont donnés par aucun appelant en production. C'est prudent, à dire dans la fin. Le contrôle « ouverture » vaut vrai dès que le FEC N-1 est rangé ((a4), à dire dans la fin).
