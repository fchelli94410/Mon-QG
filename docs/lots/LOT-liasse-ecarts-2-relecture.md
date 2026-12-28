Verdict : pro
base 966f3ad1f157550aa56f64635867f63089df0e1f, relu 4bc16390195cf1ae6dc34b4ac453a6627ecf6be4

Relecteur : relecteur indépendant code écarts-2 28/12/2026 (pas l'auteur). Lecture seule du worktree /tmp/ec2, git diff base..relu (17 fichiers). 0 GRAVE.

Points vérifiés
- 125 juste seulement si : 242 en écart causée « ecarts-des-comptes » (cause gardée de la boucle, aucun second appel de causeEcartCase), chaque ligne de 242 hors loyer listé classée en 125 côté appli et grand livre, contributeurs de 125 = comptes de ces lignes, chaque loyer lu à solde non nul dans 242, ligne de loyer sans écart et non mêlée, grand livre de 125 arrondi = imprimé, écart de 125 = écart expliqué de 242 au centime ; puis justeParDocument exige que toutes les lignes gardées soient « prouve ». Valeurs lues (va.cases, x.imprime, gl_centimes rendu par causeEcartCase) ; le grand livre reconstruit sert de contrôle, jamais affiché.
- causeEcartCase : statuts_lignes couvre toutes les lignes de la case (aucune ligne filtrée) ; contrôles existants inchangés (notaireLu, OD prouvées, repris-n-1).
- 146 : cause « loyer-hors-plaquette », jamais « juste » (cause d'une autre nature) ; reste écart, sort de sans_cause (ec2-3, ec2-16).
- 280 / ligne repris-n-1 : reste écart sans avertissement (ec2-5) ; panne de regles-choix sur la condition justeParDocument.
- Ordre : boucle des causes → 125 et 146 → passage à juste ; 242 encore « ecart » quand 125 la lit (ec2-11).
- Hors champ : TOTAUX, CORR, résultat fiscal, déficits jamais dans la table des causes ; impot et resultat_avant_is deepEqual avec et sans la règle (ec2-10) ; avertissement obligatoire et id dans compteur.avertissements ; chercherLiasseEntite recopie le champ seulement (ec2-14).
- Règle liasse-ecart-document-gagne : choix, source et passage identiques au texte de l'expert (comparaison programmée) ; rapport recopié identique ; relecteur de la règle = l'expert, pas moi ; ligne regles-choix présente.
- Tests lancés ici, 0 échec : liasse-ecarts-2 (18), chelsy-cause-case, chelsy-cause-case-2, chelsy-cause-repris, chelsy-c2-compteur, liasse-ameliorations, fci-34-ecart-2, e48-calc, fci-34-471-2, fci-34-causes, reprise-n1-branche, compta-lot51e (pannes des choix), config-sans-montant, regles-reglages-valeurs, controle-lot-criteres 1 et 2.
- Dépôt public : aucun numéro de compte à 6 chiffres réel ni nom ajouté ; montants de tests marqués « inventé ».
- Essais : 13 cas et 3 pannes de la fiche, chacun avec son test.

MOYEN
1. A4 et preuve de fin 5 : essais sur données inventées seulement, pas sur le jeu réel recalculé en local (écart déclaré ; la règle 7 interdit l'essai sur les vraies données). Le contrôle en ligne doit donc vérifier sur le jeu réel : 4 avertissements (242, 244, 300, 125), 280 et 146 en écart, sans_cause 0, étape 38 bloquantes en baisse de 4, rien d'autre changé.
2. Deux tests anciens changés au-delà de la version (chelsy-cause-case cause-case-1, aide « avec » de chelsy-cause-case-2) : écart déclaré à la preuve de fin 2. Pas un retrait de contrôle : la cause reste vérifiée, l'avertissement et le compteur sont ajoutés, les aides « sans » et « jamais » (notaire à prouver jamais juste) sont gardées.
3. Raison des totaux pouvant citer 242, 244, 300 comme non justes (avis MOYEN 6) et carte « cases prouvées » sans le texte de l'avertissement (avis MOYEN 4) : hors lot, déclarés.

FAIBLE
1. Phrase « à présenter à l'utilisateur » au lieu du prénom (dépôt public) et textes CGI art. 38-4 bis, LPF L169, L190, R*196-1 cités au lieu de l'identifiant correction-erreur-fiscale : repris du rapport de l'expert, acceptable.
2. causeEcart125 compare un nombre de contributeurs : un même compte de l'appli présent sur deux lignes serait compté deux fois. Cas non vu dans le journal, sans effet aujourd'hui.
3. Pour 125, le statut des lignes de loyer n'est pas lu (seule l'absence d'écart l'est), comme l'écrit la fiche B4.
