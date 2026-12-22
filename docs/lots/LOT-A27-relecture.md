Verdict : pro

Lot A27 (22/12/2026, action 27) : case 195 de la 2033-A (dettes à plus d'un an) lue prêt par prêt sur les tableaux d'amortissement.

- Base : 4337cae9f9af2b60507b57826e42f5d00e901137
- Relu : 9b98452574d9213d4fb09aef704bd879fa1edad9
- Relecteurs : agents indépendants de l'auteur, lecture seule.

## Avant le code
Liste des cas réels (hors dépôt, refaire-zero/attendu-a27.md) contrôlée par un relecteur : pro. Deux cas ajoutés à sa demande : dette née après la clôture (déblocage, capitalisation) et tableau édité après la clôture (pause, report) : « à prouver », chacun avec son test.

## Relecture du code (06880a3e..ac33f200) : pro, 0 GRAVE, 0 MOYEN
- Fonction exécutée sur les vrais textes des tableaux : chaque montant égal à l'attendu ; quatre prêts prouvés, deux à prouver (parts du bien).
- FAIBLE corrigés : écart nommé en euros, écart dit provisoire quand un prêt reste à prouver.
- FAIBLE gardés : pas de recoupement avec le compte 164 (fait en case 156) ; une case 195 prouvée serait comptée avec celles du journal (sans effet sur l'exercice).

## Relecture du correctif (ac33f200..9b984525) : pro, 0 GRAVE
- MOYEN gardé pour un prochain lot : avec un autre emprunt non lu, ou sans prêt déclaré, l'écart est partiel sans que la phrase dise « provisoire » (le champ « complet » vaut faux). Aucun de ces cas dans l'exercice.
- Tests : 26 sur 26. Suite complète sur ac33f200 : 0 échec ; tests touchés rejoués après le correctif : 0 échec.

## Relecture de la fiche de lancement (4337cae9..06880a3e, agent a64ad4ca595426eeb) : pro, 0 GRAVE
- Relue après le code, car le contrôle la compte comme du code. JSON valide, aucun montant réel, nom ni numéro de compte.
- MOYEN gardé (la fiche ne change plus après le code) : « tableau remplacé, reste à prouver » est inexact ; seul le tableau en vigueur est lu et la case peut être prouvée.
- FAIBLE gardé : « chaque montant égal à la ligne imprimée » oublie la quote-part et le prêt resté à prouver.
