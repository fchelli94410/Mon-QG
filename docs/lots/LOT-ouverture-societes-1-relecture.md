Verdict : pro

Base : 34daa2026776c0eaf02c0f782b2219f669742b9a
Relu : 0e9ef896743ba1f182d805f29dc4cf6978381e0a

Huit relectures par des agents neufs, aucun n'est l'auteur. Montants cités : inventés.

## 1. Premier relecteur : « non » (un grave)
- G1 : une facture de l'an dernier n'est pas écrite (408 sans fournisseur) ; un paiement du même montant était relié à une autre facture de l'exercice, « prouvé » à tort. Corrigé : `reglementAmbigu` (compta/faits/ouverture-journal.js), avec son test.
- M1 : cause « an-solde-nul » donnée sur un FEC qui n'est pas celui de l'ouverture. Corrigé et testé.
- M2 : champs de `sources.ouverture` inconnus de config/forme-journaux.json. Corrigé et testé.
- M3 : un compte de bilan absent de l'ouverture part de zéro sans être marqué. Limite écrite au plan, lot 66d.
- F1 : 408 débité sous un autre tiers que l'à-nouveau. Corrigé et testé.

## 2. Deuxième relecteur, jusqu'à bbc4e2307ff49b0916c3069f971e1c63386e893b : « pro », 0 grave
- Points du premier relecteur contrôlés un par un : corrigés, ou limite dite.
- 20 000 journaux au hasard sans ouverture reçue : ancien et nouveau programme identiques. Les mêmes avec ouverture : aucun déséquilibre, aucun à-nouveau, extourne ou 408 soldé « prouvé ».
- Moyen 1 : empreinte figée de tests/forme-journaux.test.js à changer. Fait.
- Moyen 2, identique avec le FEC avant ce lot, renvoyé au lot 66d : facture datée de l'an dernier sautée sans statut ; facture illisible ; facture mêlée avec un 408 reconnu ; dette d'ouverture sous un ancien code du même fournisseur.
- Faibles : dettes d'ouverture comparées ligne à ligne, jamais additionnées ; raison « fiche remplie par IA » remplacée sur un statut resté « à prouver » ; sept champs admis sous toute source ; société inconnue refusée aussi avant 2026 (aucune aujourd'hui, un test le garde).

## 3. Visa des derniers changements, jusqu'à 9e63187cc899f747603e8bbc20a0e57b282546b3 : « pro », 0 grave
- Empreinte : une ligne, valeur recalculée par le test.
- Fusion de la recette : automatique, écart vide ; un seul lot apporté, sans fichier commun avec le journal des sociétés.
- Essais : 36 réussis, 0 échec.

## 4. Visa de la fusion avec deux autres lots, jusqu'au commit relu : « pro », 0 grave
- Un seul conflit, l'empreinte de tests/forme-journaux.test.js, recalculée : les champs des deux côtés sont tous là, aucun retiré.
- Les autres lots ne donnent aucun champ nouveau au journal des sociétés ; les fichiers de ce lot sont identiques.
- Essais : 105 réussis, 0 échec.

Non refait par les relecteurs : la suite entière et l'essai sur les vraies ouvertures (faits par l'auteur, docs/essais/LOT-ouverture-societes-1.json).

## Réunion suivante avec la recette, jusqu'à e2466f839c5ec0e9680b8b02457d90cf95b80e48 : « pro », 0 grave
- L'essai du passage « depuis la base » d'une société (lot voisin) joue une année inventée ouverte par le FEC : il reçoit donc la première année réglée. Essayé ouvert par la clé : clé absente, en erreur, d'une autre année ou société, déséquilibrée ou retouchée = journal refusé, 0 écriture. Exercice 2025 inchangé, même empreinte.
- Moyen, renvoyé au lot 66d avant tout journal 2026 : le contrôle de départ de api/_compta_societe_base.js ne regarde pas si l'ouverture vient du grand livre actif ; ses lignes restent « à prouver ». Y ajouter l'essai permanent du passage ouvert par la clé.

## Réunion avec chelsy-notaire-v5 (conflit réglé à la main), jusqu'à 2e000568ba8f9b621c1756e63ecd4673b5e2a7f2 : « pro », 0 grave, 0 moyen
- Rien de perdu d'aucun des deux lots. Le FEC de N-1 ne prouve plus l'absence des frais du notaire quand il n'est pas celui de l'ouverture lue.
- Sans ouverture : 4 000 montages inventés, résultat identique à la recette. Avec un FEC différent : aucune correction écrite.
- Faible : ouverture lue et FEC absent, la raison dit « différent » au lieu de « non rangé » ; statut « à prouver » dans les deux cas. Lot 66d.

## Réunion avec journal-validable-2, FCI-71e et prets-montevrain-1 (listes de forme), jusqu'à f276cf25f6caf65f04dcee71f509d5d7c1c83ebc : « pro », 0 grave, 0 moyen
- Union des champs juste, empreinte juste, code du journal des sociétés inchangé depuis la relecture précédente.
- Un journal 2026 ouvert par la clé, inventé, n'est jamais dit validable ; 2025 inchangé.
- Faible : le statut de l'ouverture n'est pas lui-même une condition de validation, seules ses lignes « à prouver » bloquent. Lot 66d.

## Réunion avec FCI-71a (date de pièce), jusqu'à 0e9ef896743ba1f182d805f29dc4cf6978381e0a : « pro », 0 grave
- Les deux lignes en conflit sont gardées, rien d'autre. Exercice 2025 : même contenu que la recette. Ouverture 2026 : aucune date de pièce posée sur les à-nouveaux, l'extourne ou le 408.
- Moyen, hors de ce lot : config/forme-journaux.json ne connaît pas encore la date de pièce des écritures des sociétés. À faire dans un lot de la forme des journaux.
