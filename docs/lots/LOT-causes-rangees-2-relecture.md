Verdict : pro

Lot causes-rangees-2, relecture indépendante du code par l'agent aaad2424b36640689 (ni auteur, ni relecteur de l'avis avant code).
Base : cf18ee12d817297b6c6c87936d91c5bef9119e2e
Relu : 97251edce00edda00136da5588541ca1f3817654

Vérifié par le relecteur : diff base..relu contre la fiche a6d69d43 et les essais ; 126 essais réussis (causes-rangees-2 et 10 fichiers voisins modifiés), eslint propre ; même harnais lancé sur la base et sur la tête : JSON identique octet pour octet après retrait de « causes » et des versions (aucun statut, montant, compte, raison ni solde ne change) ; 161 fichiers voisins : mêmes résultats sur la base et la tête. Aucune cause papier posée par les chemins du lot (codePiece remplace nature-non-lue et montant-incertain ; codes fixes ailleurs ; « pièce attendue » inchangé ; dotations hors papier). Aucun texte joint passé à causeDe. Treize codes posés, tous bloquants : seul effet, « code » → « choix » au compte d'attente ; en_attente, validable et pret inchangés. Tests voisins changés : effets voulus, aucun affaibli.

GRAVE : aucun.
MOYEN : tests/causes-rangees-2.test.js:241, l'égalité avant/après compare monde() à lui-même (tautologique) ; vraie, prouvée par la comparaison base/tête du relecteur ; à remplacer par un instantané figé au prochain lot sur ce fichier.
FAIBLE : journal-lmnp.js:433, prets.raisons ajoute du texte sans code (ajouter controle-non-fait au prochain lot) ; journal-lmnp.js:272-273, décision « comptée » sans date d'achat sans essai propre (inatteignable aujourd'hui : décision refusée sans date, sans-justificatif.js:75-76).
