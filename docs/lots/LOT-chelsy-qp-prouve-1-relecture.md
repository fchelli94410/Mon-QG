Verdict : pro

Lot chelsy-qp-prouve-1 (Mon QG), relecture indépendante du 29/12/2026. Le relecteur n'a écrit ni la fiche, ni le code, ni le rapport de l'expert-comptable.

- base : fc05ce5cbe03d1efacc95fc25352f5ab36f6c18c
- relu : 72bd1f0898c33b243e20fe541204db2ab88d0770 (dernier commit relu : essais refaits sur le code d97a9f2277dcb5492cb0cc82dbb91e58209ab99d ; code du lot en 273c9c42510385e0c1e7604923a330ca544c547b puis d97a9f2277dcb5492cb0cc82dbb91e58209ab99d)

Zéro GRAVE.

## Ce qui a été relu et vérifié

- git diff base..relu en entier : compta/faits (od-fin.js, cc-sci.js, liasse-etape38.js, versions de journal.js et liasse-entite.js), config/decisions-compta.json, config/liasse-attente.json, tests/regles-choix.json, tests, fiche, essais, rapport de l'expert.
- Une seule décision : od-fin.js › contrepartieQpProuvee, appelée une seule fois. « prouve » n'est posé que si toutes les conditions sont réunies : OD de quote-part créée seulement si preuvePvSci réussit (un seul PV listé, fait pv-sci lu à deux, texte vérifié, signature vue, statuts lus, quote-part imprimée égale aux comptes lus, anti-doublon) ; compte courant décidé ; relevé lu par rapprocherCc (dénomination imprimée en tête égale à celle du PV, libellé avec l'associé du PV, SIREN, période = exercice, à-nouveau exclu) ; sens opposé ; date du relevé = date de l'AG (écart nul) ; pièce imprimée ; montant lu au relevé égal au centime à la quote-part imprimée du PV ; bénéfice seulement (preuvePvSci refuse toute quote-part nulle ou négative avant de créer l'OD, donc une perte n'est jamais prouvée).
- Aucune valeur déduite : le montant vient de l'écriture du relevé (crédit lu), la quote-part du fait pv-sci (valeur imprimée). Aucun second calcul d'un même chiffre : montants, dates et lignes de l'OD inchangés, seuls les statuts et les raisons de la jambe du compte courant, de l'écriture et du statut de la SCI changent.
- Contrôles retirés : P-QP-PAIEMENT, C-QP-RELEVE-CC, reconnaisseur « releve-cc-sci », test cc-11, nombre de papiers passé de vingt-sept à vingt-six. Ce sont des contrôles d'un texte que le code ne produit plus (raisonQpReleve supprimée) : code mort, retrait demandé par la fiche (preuve de fin, point 3). Les cas « sinon raison d'avant » de cc-11 sont repris par qpp-3, qpp-5 et qpp-6. Aucun contrôle d'une autre raison n'est touché ; cc-12 garde la famille 10 bloquante et ajoute un contrôle (segment du relevé seul : bloquant).
- Autres statuts et montants : script hors dépôt, journal de l'entité sur un jeu inventé, code de base contre code du lot. Cinq cas : bénéfice avec relevé, sans jeu cc, dénomination différente, perte, compte non décidé. Les quatre derniers sont identiques à l'octet. Dans le premier, seuls changent la jambe du compte courant (« prouve » et sa raison), le statut de la SCI (raison et compte courant ajouté), le nombre de lignes à prouver du compte courant (deux à une) et la ligne de quote-part retirée des contrôles à prouver. La ligne de banque famille 10 reste « a-prouver ».
- Liasses de FCI : les tests des liasses de FCI (attente-cg, ecart-2, portefeuille, causes, 471-2) ne changent que par les numéros de version. Les empreintes FIGE de causes-prets-1 ont été recalculées par le relecteur, avec le moteur remis à journal-7 : quatre jeux essayés, quatre empreintes d'avant retrouvées.
- Règle et rapport : la règle chelsy-qp-sci-cc-releve est nouvelle, avec source officielle (BOI § 260, PCG art. 1121-1, Cass. com.), passage, première année 2025 et verdict pro de l'expert « Orme Basalte 2912 ». La règle chelsy-qp-sci-decision-ag est amendée et relue pro par un second expert, « Cèdre Granit 2912 ». Le rapport recopie mot pour mot le choix, la source, le passage et la première année des deux règles. Les deux textes sont cohérents : la seconde renvoie à la première pour la contrepartie, sans renvoi circulaire. C23 : avis écrit de l'expert, ce n'est pas un changement de méthode comptable.
- tests/regles-choix.json : ligne nouvelle de chelsy-qp-sci-cc-releve, empreinte de chelsy-qp-sci-decision-ag remise. Panne vue rouge par le relecteur sur une copie hors du worktree (condition de montant remplacée par « true ») : qpp-1 échoue, un échec sur huit tests.
- Versions : journal-10, liasse-entite-44, liasse-attente-9, chacune avec la phrase du lot ; libres selon la fiche (ls-remote).
- Aucune valeur réelle dans le dépôt : le contrôle des montants à séparateur sur git diff base..HEAD est vide. Aucune pièce, aucun compte ni aucun montant réels dans les fichiers ajoutés.
- Aucun test sauté ajouté (aucun skip, todo ou only dans le diff des tests).
- bash tests/syntaxe.sh : OK. Tests ciblés chelsy-qp-prouve, chelsy-qp-ag, chelsy-cc-sci et compta-lot51e : quarante-six réussis, zéro échec, zéro sauté.
- npm test complet (journal /tmp/qpp-npm2.log, lancé après d97a9f22, arbre du code identique au relu) : onze mille neuf cent soixante-dix-huit réussis, zéro échec, deux cent cinquante-quatre sautés.

## MOYEN

- M1 : la ligne du lot à la fin de docs/PLAN-RECONSTRUCTION-AVANCEMENT.md manque, alors que la fiche (preuve de fin, point 7) et CLAUDE.md la demandent. L'auteur l'ajoute avant l'envoi en recette ; c'est un document .md, pas du code.
- M2 : dans les vraies données, le compte courant décidé de sci-1 est un compte 468, choisi par la décision « compte SCI » du journal. Or l'expert de ce lot écrit « 468 exclu » pour une créance sur la SCI (réserve 1). Les deux règles tiennent ce choix hors d'elles. Mais la jambe passe « prouve » sur ce compte. La preuve porte sur l'inscription, pas sur le classement. Les deux règles se contredisent : le soumettre à l'utilisateur dans un lot à part.
- M3 : l'essai réel ne rejoue que quotesPartsLues, pas le journal complet ni la liasse. Le passage du compte courant de deux lignes à prouver à une, et le compteur de la liasse, restent à contrôler en ligne (controle_en_ligne).
- M4 : l'arrêt Cass. com. du 13/09/2017 n'a été lu que sur deux pages secondaires, pas sur Légifrance (limite écrite par l'expert). Le relevé tiré des livres de la SCI n'est reconnu que par la dénomination imprimée en tête et le libellé de l'associé (limite écrite dans tests/regles-choix.json).

## FAIBLE

- La garde de montant de contrepartieQpProuvee répète une égalité déjà vraie par construction (candidat au montant de la quote-part, égale à la quote-part imprimée par lirePvSci). Ce n'est pas un second calcul : deux valeurs lues sont comparées, par prudence.

## Relecture du correctif a49458d2 (29/12/2026, relecteur indépendant, ni auteur du lot ni du correctif)

- nouveau relu : 5f6ca87540d09dfe0e36af972d68e45375a21b05 (essais refaits sur le code a49458d24c64dfaa1f4b015b53f1ee1fcc612937) ; base inchangée : fc05ce5cbe03d1efacc95fc25352f5ab36f6c18c.
- Le correctif ne change qu'une ligne de tests/chelsy-qp-prouve.test.js (qpp-3, cas « un centime d'écart »), refusée par le contrôle des valeurs privées de la branche. Montants inventés : crédit 249,99 au lieu de 250,01, soldes 150,01 et 180,01. Calcul vérifié : solde 400,00, crédit 249,99, solde 150,01, débit 30,00, solde 180,01 ; Total débit 430,00, crédit 249,99, solde 180,01 : relevé cohérent, accepté par le lecteur, un centime sous la quote-part de 250,00. Le cas teste toujours ce qu'il annonce.
- Panne sur une copie (worktree, remise à l'identique) : garde de rapprocherCc seule retirée : 8/8 vert, contrepartieQpProuvee refuse encore ; garde de contrepartieQpProuvee seule retirée : qpp-1 rouge (« un centime d'écart »), qpp-3 vert car rapprocherCc refuse ; les deux retirées : qpp-1 et qpp-3 rouges sur « un centime d'écart ». Un code qui accepterait l'écart fait donc échouer le test.
- bash tests/syntaxe.sh : OK. TZ=Europe/Paris node --test tests/chelsy-qp-prouve.test.js tests/valeurs-privees.test.js : 13 réussis, 0 échec, 3 sautés (valeurs-privees : clé des vraies données absente sur ce poste, tourne en recette).
- Les fusions d'autres lots entre l'ancien relu et a49458d2 sont couvertes par leurs propres fiches (controle-lot ne signalait que a49458d2).
- Contrôle des montants à séparateur sur le diff a49458d2..HEAD : vide. Zéro GRAVE. Verdict inchangé : pro.
