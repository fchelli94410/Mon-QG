Verdict : pro

Seconde relecture indépendante du lot chelsy-c2-compteur (étape 38 : justes / en attente d'un papier nommé / bloquantes), après la correction du 28/12/2026. Relecteur : agent indépendant (lead développeur + expert-comptable). Ce relecteur n'a écrit ni le lot ni la correction. Lecture seule, dans un worktree jetable au commit relu.

- base : 0eb51797226e4964e36509f3072eca03598f6b08
- relu : 837225d63205ddc731388e6c679022a0be6e89c3
- Code relu : 7f25cd6c (lot) + 837225d6 (correction) : compta/faits/liasse-etape38.js, config/liasse-attente.json, compta/faits/liasse-entite.js, api/_compta_liasse_entite.js, tests. Lu aussi : juridique.js l.345-460, affectation.js l.14-22, journal.js l.130-162, journal-entite.js l.470-500 et 991-997, le premier rapport et la règle 2 des 8 règles.

## Exécuté
- tests/chelsy-c2-compteur.test.js (21), tests/liasse-cases.test.js et les 7 tests de version (chelsy-c2-2c6, chelsy-c2-rf28, chelsy-cause-case, chelsy-cause-case-2, e48-calc, fci-repris-depose, reprise-n1-branche) : 111 tests, 111 réussis, 0 échec.
- Sonde à part (vraies fonctions jeuJur + affectationN1, données inventées) : voir M-b.

## Points du premier rapport
- G1 réglé. config/liasse-attente.json:40 : le motif ne garde plus que la forme exacte « affectation du résultat de N-1 : PV non lu (PV : PV approuvant les comptes de N-1 non rangé) ». Il n'y a plus de « .+ » ni de « .* » dans la liste, et un test le vérifie. c2c-19 fait passer chaque ligne PV de juridique.js par la vraie fonction (modèle inconnu, aucun fait lu, refus, exercice clos, SIREN non réglé ou différent, date, hors exercice, signature, deux PV, motif pv absent, jeu absent) : toutes restent bloquantes. Une parenthèse qui contient « non rangé » plus une autre ligne reste bloquante. c2c-11 est corrigé.
- M-a réglé. liasse-etape38.js:121 : la raison de config posée sur la balance compte comme cause. Elle est jugée avec le contexte de SON compte seulement (l.91, `compte ${n} : s`). c2c-20 (casesEntite, DAT et compte courant inventés) : la case du compte et celle de l'alternative sont toutes deux en attente. Le contexte d'un autre compte est bloquant. Une raison de config sans papier est bloquante. Effet de bord sûr : le réglage de la quote-part de perte (pas de papier dans sa raison) rend désormais ses cases bloquantes, ce que les _exclues demandent déjà.
- FAIBLE réglés. l.134 : une case citée hors de la liste commune est bloquante. l.100-104 et l.115-116 : le statut de la jambe est lu dans les écritures par numéro + compte. Seul « a-prouver » peut attendre. ecart, illisible, erreur-cabinet, repris-n-1, statut absent ou jambe introuvable sont bloquants (c2c-21). journal.js:155 donne bien num + compte à chaque ligne à prouver.
- Règle du pire, M2 (aucune cause = bloquante) et somme justes + en attente + bloquantes = total : inchangés et vérifiés.

## GRAVE
Aucune.

## MOYEN
M-b (reste de G1, en dehors du texte jugé) : compta/faits/juridique.js:435 et :360 avec :453. La ligne « PV approuvant les comptes de N-1 non rangé » sort aussi quand un PV est rangé mais écarté sans le dire. La sonde l'a montré sur les vraies fonctions dans trois cas : (a) PV dont le nom n'a pas de date, non lu ; (b) même chose avec un modèle de PV différent de la config ; (c) PV dont le nom passe deux motifs (« pièce … ignorée », ligne qu'affectation.js:20 enlève de la parenthèse parce qu'elle ne commence pas par « PV »). Dans ces trois cas, la case passe « en attente de P-PV-APPROB » alors qu'il manque un nom, un réglage ou une lecture. Aucun chiffre n'est faux : la case n'est jamais juste. Mais Franck chercherait un PV qui est déjà rangé. Il y a deux façons de régler ce point. Première façon : dans affectation.js, garder dans la parenthèse la ligne « pièce dont le nom passe deux motifs (… pv …) », et dans juridique.js, écrire une ligne « PV : <nom> : nom sans date de l'exercice » au lieu du `continue` muet pour un PV sans date, avec un test pour chaque cas. Seconde façon : écrire ce point dans le champ `fin` comme non fait, avec sa raison. Ce point ne bloque pas : le cas normal (aucun PV rangé) est juste.

## FAIBLE
- Procédure : 8176990c (chelsy-c1, journal.js, don-fait.js, journal-entite.js) se trouve entre 7f25cd6c et 837225d6, donc dans base..relu de ce lot. Ce rapport ne le couvre pas. Il est relu « pro » dans relecture-chelsy-c1.md (section « Relecture de la correction 8176990c… »). Il faut que la fiche chelsy-c1 le couvre aussi pour que la recette l'accepte.
- Aucun test ne relie config/liasse-attente.json à VERSION_LIASSE_ENTITE (liasse-entite.js:21). Si la liste change plus tard sans changer la version, un jeu déjà rangé n'est pas dit périmé. C'est sans effet aujourd'hui : la version 24 n'est pas encore en ligne.
- liasse-etape38.js:91 : la forme préfixée « compte <x> : … » d'un réglage vaut toujours contexte dans la raison d'une case, quel que soit le compte de la case. C'est le choix C-ALTERNATIVE validé avant le code. Un papier reste exigé, donc rien ne passe en attente sans papier.

## Relecture de la correction 5214d6b48df0e97fab07f550af620c556f7332be
Verdict : pro (relecteur indépendant, worktree détaché sur 5214d6b48df0e97fab07f550af620c556f7332be, lecture seule du dépôt).

Contrôles faits :
- (a)(b)(c) sortent bloquants. juridique.js:438-440 : un PV dont le nom n'a pas de date donne « PV : <nom> : nom sans date de l'exercice ». Quand aucun fait n'est lu avec le modèle de la config, la ligne ajoute « fait lu avec un autre modèle de PV que la config (« x ») ». Un fait N-1 d'un autre modèle n'est plus écarté (l.438, puis r l.442). affectation.js:21 garde dans la parenthèse la ligne « pièce dont le nom passe deux motifs (… pv …) : ignorée » (le \bpv\b est ancré, et « attestation et statuts » reste dehors, ce que le test vérifie). La parenthèse n'est donc plus la forme exacte de config/liasse-attente.json:40, et e38 la rend « bloquante » sans papier. c2c-22 vérifie ces trois cas avec les vraies fonctions jeuJur, affectationN1 et e38, et vérifie aussi la non-régression (PV daté N-2 toujours écarté, cas normal toujours « non rangé » en attente).
- Tests lancés dans le worktree (TZ=Europe/Paris, réglages inventés par tests/syntaxe.sh) : chelsy-c2-compteur (c2c-1 à c2c-22), chelsy-c2-aff (AFF-1 à 7), chelsy-c2-aff2 (AFF2-1 à 7), fci-b3-aff, chelsy-c2-fg1a1/fg1a3/fg1b1, chelsy-sci-compte-2, chelsy-notaire-tiers, papiers-jamais-demandes, e48-carte, fci-b3-347a, reprise-n1-branche : 0 échec. eslint (3 fichiers) et tsc à 0.
- PV réels : les motifs pv de FCI et de Chelsy (config/journal-entites.json:429 et :460) exigent « AAAA-MM-JJ - » en tête. Le cas (a) ne peut donc pas arriver sur leurs pièces. Un PV daté dans l'exercice est traité comme avant : la ligne n'est touchée que si `c` manque.
- « Version jur-entite-v4 inchangée » est juste. Les faits (faitsPiece, clés cleFait avec la version) ne changent pas, donc rien n'est à relire. Le jeu jur est refait à chaque passage avec jeuPieces (api/_compta_faits_entite.js:99). Sa clé cleJeu dépend de son contenu : un a_prouver nouveau donne une clé nouvelle, rangée (l.100-101). Le jeu liasse-appli qui le cite passe alors « périmé » (api/_compta_liasse_entite.js:88, « pièces juridiques rangées à nouveau »). Aucun jeu figé ne garde l'ancien texte en silence. compte-sci et notaire-tiers ne comparent que version_code et a_prouver vide.
- Valeurs privées : rien de nouveau. Les noms du test sont inventés et marqués, et le message ne cite que le nom de la pièce, comme les autres lignes PV.

## GRAVE
Aucun.

## MOYEN
Aucun.

## FAIBLE
- Chaque pièce passe par les deux lecteurs de PV (pieces-entite.js:296-298). Un PV daté hors de l'exercice dont l'AUTRE lecteur lirait par erreur clos = N-1 n'est plus écarté. Il devient « PV : … » bloquant et rend a_prouver non vide. compte-sci.js:171 et notaire-tiers.js:75 se mettent alors en réserve. Ce risque va dans le sens sûr : aucun chiffre n'est faux, et il est peu probable puisque les deux lecteurs lisent le même texte « exercice clos ». Il n'est pas vérifiable sans les vrais textes.
- Pour un nom sans date qui a un fait du bon modèle et aussi un fait d'un autre modèle, le message dit seulement « nom sans date ». C'est suffisant : le premier manque est nommé.

---

Ajout de l'auteur pour la fiche de fin (l'avis ci-dessus n'est pas changé) : base 0eb51797226e4964e36509f3072eca03598f6b08 ; relu 7c4d9c419898a01c834cead192b12388989017cb = commit des essais docs/essais/LOT-chelsy-c2-compteur.json (version essayée 5214d6b48df0e97fab07f550af620c556f7332be, dernier code relu ci-dessus) ; ce commit n'ajoute que le fichier des essais, aucun code.
