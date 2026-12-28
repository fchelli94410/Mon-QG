Verdict : pro

Lot liasse-attente-cases-2, relecture indépendante du code (lead développeur + expert-comptable), lecture seule dans un worktree (/tmp/rel-att2). Le relecteur n'est pas l'auteur.
base = a1a4d2b4f1a5f38f6620bcc7c225858fb31e7005
relu = b7827ff2435e1c60d85587c543d3558a448589e7
Commits relus : fiche bceae1518 (commitée seule avant le code), code 0cc6b7edd, essais b7827ff24 (commités avant la relecture).

## Ce qui a été lu
- `compta/faits/liasse-etape38.js` (diff entier), `config/liasse-attente.json` (version liasse-attente-4 : huit papiers, trois contextes liés), tests `tests/liasse-attente-cases-2.test.js`, `tests/chelsy-c2-compteur.test.js` (c2c-23, c2c-24), changements de version dans `tests/liasse-attente-cases.test.js` et `tests/fci-34-causes.test.js`.
- Sources des raisons, non touchées : `compta/faits/lignes-cadre-b.js` (ligne de régime toujours sans montant ; « aucun compte … vu, ce qui ne prouve pas l'absence de droit … ; <raison de la règle> »), `compta/faits/cadre-c.js` (« reprise de la case …, sans montant : <raison entière> »), `compta/faits/deficits-entite.js` (PAPIER_TRANSFERT, « plaquette : <n> (montré, jamais pris) »), `compta/faits/liasse-entite.js` (« montant de la case : ligne sans montant ou montant négatif »), `config/liasse_is.json`, `config/liasse-cadre-c.json`.

## Contrôles GRAVE (aucun trouvé)
1. Case en attente avec un segment de lecture ou de calcul : non. Chaque motif est ancré (^…$) sur le texte exact produit par la source ; aucun motif ouvert. Les cases à segment de calcul ou de lecture (249, 251, 318, 322, 247, 248, 316, 324, 982, C2-autres19, C3-autres, C4-outremer) restent bloquantes (test la2-6). 2033-A 195 et 197 restent bloquantes, aucun P-ECHEANCIER (la2-3). Une ligne chiffrée négative apporte son propre segment hors liste : bloquante (la2-5).
2. Contexte lié qui ouvrirait une échappatoire générique : non. Un contexte lié est un texte exact (includes, pas une regex), ne compte jamais comme papier (juger : `bloque || !papiers.size`), et ne vaut que si un de SES papiers permis est porté par un segment direct de la même raison (`directs`, pas les papiers venus d'une case citée « dépend de » : c2c-23). verifierAttente refuse : identifiant illisible ou en double, textes vides, aucun papier permis, papier permis inconnu, texte en double, texte qui serait aussi un papier (c2c-24). C-PLAQUETTE-0 ne couvre que 0 (plaquette non nulle = bloquante, la2-4).
3. Papier sans alternative négative ni article : non. Les huit textes « papier » ont « , ou déclaration du dirigeant … » et « (CGI art. … ) » (test bloquant la2-1) ; P-39DECIES nomme le grand livre avec les préfixes de la règle v5 (20, 21, 22, 23, 28, 612, 6135, 68) et les logiciels ; P-TRANSFERT-DEFICITS nomme le Kbis à jour.
4. Statut ou montant changé : non. Seuls `verifierAttente` et `juger` du compteur de l'étape 38 changent ; aucun fichier de calcul de case touché ; la2-2 vérifie statut a-prouver et justes = justes du compteur.
5. Contrôle retiré : non. verifierAttente garde tous ses refus d'avant et en ajoute ; le compteur ne fait que durcir (contexte lié sans papier permis = bloquant) ; tests modifiés seulement pour la version (3 → 4) et la liste des papiers (anciens gardés).
6. Valeur réelle dans le dépôt public : non. Le compte de banque utilisé sans la mention « inventé » à la ligne 42 du test est le compte générique de banque du plan comptable (classe 512), déjà utilisé tel quel par une dizaine d'autres tests et marqué « inventé » aux lignes 35 à 37 du même fichier : acceptable, ce n'est ni un compte propre à Franck ni un montant. Aucun nom, société ni montant dans config/liasse-attente.json.
7. FCI / LMNP changés : non. Aucun fichier FCI ou LMNP touché ; liste commune, effet mesuré à 0 case sur leurs jeux 2025 avant le code (fiche) ; contrôle en ligne prévu.

## Commandes passées (sur le worktree à b7827ff24)
- `bash tests/syntaxe.sh` : « OK : syntaxe ».
- `node --test tests/liasse-attente-cases.test.js tests/liasse-attente-cases-2.test.js tests/chelsy-c2-compteur.test.js tests/fci-34-causes.test.js tests/liasse-ameliorations.test.js` : 92 tests, 92 réussis, 0 échec.
- Essais : 18 cas sur 18 conformes, 3 pannes conformes ; npm test à 0 échec sur 0cc6b7ed (écrit par l'auteur).

## MOYEN (aucun ne bloque)
- MOYEN 1 (repris de l'avis avant code, MOYEN 2) : pour les 8 cases 39 decies, le segment « aucun compte 21 vu, ce qui ne prouve pas l'absence de droit » est le résultat d'une lecture faite ; ce qui manque vraiment est la lecture des autres préfixes de la règle v5 sur le grand livre rangé (lot nommé liasse-lecture-39decies), plus qu'un papier. Admis parce que le lecteur est nommé et qu'aucune fouille de factures ne doit être lancée avant lui : à tenir.
- MOYEN 2 : pour P-REGIME-ZONE, P-JEI et P-SIIC, le segment « à lire : Kbis ou statuts … » est couvert par le motif du papier alors que sa partie « Kbis ou statuts » est une lecture manquante (statuts rangés, siège, date de création et activité non lus ; lecteur jur-entite-v5 nommé). Admis par la fiche : la case n'attend que le papier qui décide (option ou déclaration du dirigeant).
- MOYEN 3 : le compte générique de banque de la ligne 42 du test pourrait porter « // inventé » comme les lignes 35 à 37 (cosmétique, au lot suivant).
