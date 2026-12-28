Verdict : non

Relecture indépendante du code du lot chelsy-c2-compteur (étape 38 : justes / en attente d'un papier nommé / bloquantes), 28/12/2026.
Relecteur : agent indépendant (lead développeur + expert-comptable), auteur différent.

- base : 0eb51797226e4964e36509f3072eca03598f6b08 (la fiche docs/lancements/LOT-chelsy-c2-compteur.json n'a pas de champ « base » : base = parent du commit de fiche 0db9eae4f8394e61cbcb53a8621f0c434ad80de3)
- relu : 7f25cd6c0af9be102cda38cad940a4df782badcd
- Périmètre lu : git diff 0db9eae4..7f25cd6c (15 fichiers), avis avant code M1-M6, étape 38, règle 2 des 8 règles, CLAUDE.md.

## Exécuté (worktree jetable sur relu)
- tests/chelsy-c2-compteur.test.js + 7 tests de version modifiés + tests/liasse-cases.test.js : 108 tests, 108 réussis, 0 échec.
- 84 fichiers de test qui touchent liasse-entite, liasse-cases, _compta_liasse_entite, inventaire ou T13 : 0 échec.
- eslint sur les 4 fichiers de code : propre. `npm test` complet non terminé en moins de 10 min (non lancé jusqu'au bout).
- journal-validable.js et liasse-cases.js : diff vide (vérifié).

## GRAVE
G1 — config/liasse-attente.json:40 (P-PV-APPROB), motif `^affectation du résultat de N-1 : PV non lu(?: \(.+\))?$` : le `\(.+\)` accepte n'importe quel texte entre parenthèses. affectation.js:20-21 y met toutes les lignes jur.a_prouver qui commencent par « PV » (juridique.js:430-453). Essai avec la vraie fonction affectationN1 : ces raisons sortent toutes « en attente » (P-PV-APPROB) :
  - « PV : modèle de PV inconnu en config (« x ») » : il manque un réglage, pas un papier ;
  - « PV : <nom> : signature non vue (empreinte absente de config › signes_pv…) » : PV rangé et lu, il manque une entrée de config ;
  - « PV : <nom> : aucun fait lu » : PV trouvé mais pas lu, c'est un lot de lecture à faire (M6), pas une attente ;
  - « PV : deux PV ou plus… lequel fait foi n'est pas sourcé » : c'est un jugement ;
  - SIREN différent, date différente, assemblée hors exercice : ce sont des contrôles qui échouent.
  Seule « PV approuvant les comptes de N-1 non rangé » est un papier manquant. Des manques de code, de config ou de jugement sont donc comptés « en attente ». C'est contraire à la règle 2 (le manque de code bloque) et à la liste fermée de la fiche. Le test c2c-11 (tests/chelsy-c2-compteur.test.js:185-186) valide même « (PV de l'AG non rangé ; second motif) » comme papier.
  Correction : motif fermé sur la seule forme papier (sans parenthèse, ou parenthèse = exactement « PV : PV approuvant les comptes de N-1 non rangé »), plus un test par ligne de juridique.js:430-453 qui doit rester bloquante.

## MOYEN
M-a — compta/faits/liasse-etape38.js:99-110 (compte()) : la cause de config d'un compte de comptes_a_prouver (journal-entite.js:493, balance[n].raison) n'est pas comptée comme cause. Essai casesEntite avec le vrai réglage d'une société (compte du DAT, comptes courants 455) : la case du compte lui-même reçoit « compte <n> à prouver ; compte <n> : <alternative> ; convention … non rangée ». Elle sort BLOQUANTE (aucune cause trouvée, M2), alors que la case de l'alternative, qui a la même raison sans « compte <n> à prouver », sort EN ATTENTE. Le cas réel n°1 de la fiche n'est donc pas atteint sur des données réalistes. Le résultat est incohérent mais reste du côté sûr : aucune case comptée en attente à tort. Autre point : les lignes marquées par reprise-n1-2 (journal-entite.js:481) portent la raison de config sans le préfixe « compte <n> : ». Elles sortent hors liste. Le test c2c-6 ne teste que le segment seul, sans « compte <n> à prouver » produit à côté. À corriger (prendre balance[n].raison découpée et jugée avec le contexte), ou à écrire dans la fiche de fin comme non fait.

## FAIBLE
- liasse-etape38.js:113-120 : une case citée par « dépend de » est jugée si elle est dans les statuts, même hors de la liste commune (la fiche dit : absente de la liste = bloquante). Aujourd'hui sans effet.
- liasse-etape38.js:104 : le statut de la ligne (ecart, repris) n'est pas regardé, seule sa raison compte. Le risque est faible, ces raisons ne correspondent à aucun motif.
- Écart de place (module liasse-etape38.js au lieu de liasse-cases.js) : justifié et sans effet. compterCases et l'empreinte du juge de la plaquette sont inchangés, VERSION_LIASSE_ENTITE passe à 24. Le changement dans api/_compta_liasse_entite.js est correct : un jeu périmé donne etape38 « calcul à refaire », avec les nombres à null et aucun papier (test c2c-17).
- segments_hors_liste : seuls les nombres et les identifiants de SCI sont retirés. Les noms de tiers restent dans la base (pas dans le dépôt).

## Vérifié sans défaut
Découpage sur « ; » à profondeur 0, raison vide ou non texte = bloquante. M2 : sans cause, la case n'est jamais en attente. M3, référence de case absente ou en boucle = bloquante. Règle du pire. NON_LUE, ABSENT, aucune(n) et les autres RAISONS_TIERS sont bloquantes (on ne peut pas les faire passer en attente). Statuts ecart, illisible, erreur-cabinet et repris-n-1 = bloquants. Une case juste est comptée une seule fois, et justes + en_attente + bloquantes = total. Test « FCI et Chelsy même liste » : même objet et même résultat. Motif P-FEC-HISTO (3 formes) : il n'accepte rien de plus. Liste à une seule clé, aucune valeur privée dans le dépôt (numéros inventés, config lue sans recopie).
