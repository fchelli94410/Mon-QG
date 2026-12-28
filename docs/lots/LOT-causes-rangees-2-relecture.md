Verdict : pro

Lot causes-rangees-2, relecture indépendante du code par l'agent aaad2424b36640689 (ni auteur, ni relecteur de l'avis avant code).
Base : cf18ee12d817297b6c6c87936d91c5bef9119e2e
Relu : 97251edce00edda00136da5588541ca1f3817654

Vérifié par le relecteur : diff base..relu contre la fiche a6d69d43 et les essais ; 126 essais réussis (causes-rangees-2 et 10 fichiers voisins modifiés), eslint propre ; même harnais lancé sur la base et sur la tête : JSON identique octet pour octet après retrait de « causes » et des versions (aucun statut, montant, compte, raison ni solde ne change) ; 161 fichiers voisins : mêmes résultats sur la base et la tête. Aucune cause papier posée par les chemins du lot (codePiece remplace nature-non-lue et montant-incertain ; codes fixes ailleurs ; « pièce attendue » inchangé ; dotations hors papier). Aucun texte joint passé à causeDe. Treize codes posés, tous bloquants : seul effet, « code » → « choix » au compte d'attente ; en_attente, validable et pret inchangés. Tests voisins changés : effets voulus, aucun affaibli.

GRAVE : aucun.
MOYEN : tests/causes-rangees-2.test.js:241, l'égalité avant/après compare monde() à lui-même (tautologique) ; vraie, prouvée par la comparaison base/tête du relecteur ; à remplacer par un instantané figé au prochain lot sur ce fichier.
FAIBLE : journal-lmnp.js:433, prets.raisons ajoute du texte sans code (ajouter controle-non-fait au prochain lot) ; journal-lmnp.js:272-273, décision « comptée » sans date d'achat sans essai propre (inatteignable aujourd'hui : décision refusée sans date, sans-justificatif.js:75-76).

## Fusion de main (28/12), relue à part

Fusion 8788cf4f543e3e2a5970427c3ec304ac6b30fdd3 (parents 7e781a0b7ed5af82f88f4c0eade73641dd19f045 et main b6960278b16bf073705d566dd7a93bce92300698), conflits réglés à la main dans compta/preuves/journal-lmnp.js et deux tests de version ; version journal-lmnp-26.

1re relecture (agent a2deca42f00a4c648) : « non ». Fusion juste (seuls les trois blocs en conflit et la version de compta-lotA77n diffèrent de la fusion automatique ; rien de virements-2026-1 ni de causes-rangees-2 perdu ; causes des chemins de main justes : année d'avant introuvable ou en double = controle-non-fait, autre exercice = periode-a-prouver, virement interne PLUSIEURS ou compte en face absent = controle-non-fait, virement rendu sans cause). GRAVE : tests/compta-lot51e.test.js rouge, deux pannes de tests/regles-choix.json visaient du code changé par le lot (déjà rouge sur 7e781a0b). MOYEN : causes des chemins de main sans test bloquant ; essais muets sur compta-lot51e.

Correctif 8fdf38e7f227227c25c777d47f461bedf57760a2 (tests seulement) et essais refaits c253816fd7529d0251e03820e00dd452d436a4c4.

2e relecture (agent af01134f6a19f593a, neuf) de 921c3e60ab9dd21118937cd73de3dc6c82c59131..c253816fd7529d0251e03820e00dd452d436a4c4 : « pro ». Pannes uniques et cassant le test nommé (compta-lot51e 10/10) ; nouvelles assertions de causes vérifiées par pannes posées à la main (chaque changement de cause fait échouer un test) ; aucune assertion affaiblie ; cas des essais identiques mot pour mot ; aucune valeur réelle ; controle-lot de la fiche à 0. GRAVE : aucun. MOYEN : aucun. FAIBLE : mention compta-lot51e glissée dans la phrase sur 8788cf4f (à clarifier) ; raison du cas journal null non affirmée ; panne 229 plus large (vise aJustifier), sans défaut.
