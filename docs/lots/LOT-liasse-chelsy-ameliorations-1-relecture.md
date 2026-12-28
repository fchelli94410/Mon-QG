Verdict : pro

Relecture indépendante n° 2 du lot liasse-chelsy-ameliorations-1 (lead développeur + expert-comptable, non auteur), 28/12/2026, lecture seule dans un worktree détaché.
base = 217a96800f43ccd88eca2c0b0199b7b2195dd545
relu = d06efcd4c0a55021ccb40278d5ffa5bf2b271273
Tout base..relu relu (12 commits, 28 fichiers), en particulier les corrections 7bfee5e8be38ff3133d24032ec347389c8ff74f6. Le dernier commit d06efcd4c ne touche que docs/essais (les essais sont refaits sur le code 7bfee5e8b).

## Commandes lancées (worktree au SHA relu)
- `bash tests/syntaxe.sh` : OK.
- liasse-ameliorations, e48-carte, cases-sans-regle, chelsy-c2-compteur, chelsy-cause-case(-2), chelsy-cause-repris, config-sans-montant, e48-calc, reprise-n1-branche, fci-repris-depose, regime, pme-ca-libere : 189 tests, 189 réussis, 0 échec.
- `tests/compta-lot51e.test.js` : 10 réussis, 0 échec. L'échec hors lot de la relecture 1 n'apparaît plus.
- `node scripts/tests-ecran.mjs` : 238 réussis, 0 sauté.

## Corrections de la relecture 1
- MOYEN 1 (FCI, liasse_repris) : corrigé. compta/faits/liasse-entite.js:411-412 : une case non due a repris_depose.euros = null, avec la raison « case non due … pas de reprise ». Elle n'est donc jamais comptée dans compteur.repris_depose, car repris++ n'est que dans la branche finale. Test am-naf-11 : la reprise est absente sous le seuil et inchangée au-dessus (108 repris à 0).
- MOYEN 2 (écran des cases prouvées) : corrigé. api/_compta_cases_prouvees.js:140-145 : l'état est « non-due » et la raison commence par « non à fournir : ». Pour la case 125 en écart, une raison de repli dit « comparée à la plaquette comme contrôle seulement ». Les cases non dues sont comptées dans compte.non_due, jamais dans juste. REGLE_CASES est mise à jour et décrit le code. Test E48K-17 : juste baisse de 1, la somme des cinq compteurs = total, la légende et l'étiquette sont vérifiées.
- MOYEN 3 (étape 38) : corrigé. liasse-entite.js:437 : une case non due est passée à compterEtape38 comme « juste » ; le statut de la case reste inchangé. Test am-naf-12 : la case 125 en écart ou à prouver (612, 613) ne bloque pas ; si la règle est refusée, 125 reste bloquante comme dans la recette.
- FAIBLE : nomJeuDocuments est réutilisé (_compta_liasse_entite.js:28). La date du test est marquée « inventé ».

## Points demandés
- Cases non dues jamais comptées justes à l'écran, mais non bloquantes à l'étape 38 : c'est cohérent. L'étape 38 n'a que trois paniers (justes, en attente, bloquantes) et n'est affichée sur aucun écran public (grep public/ : aucun usage). La case non due ne porte aucun montant (appli null, jamais 0) et n'entre dans aucun calcul d'IS ni du cadre C. Voir le FAIBLE 1 sur le nom.
- FCI à liasse_repris sous le seuil : aucun montant du cabinet repris sur le 2033-E et compteur juste (am-naf-11). Aucun chiffre faux possible.
- Taux PME : inchangé (pme.js, même statut et même majorant).
- config/liasse_is.json : diff vide.
- Cadre III (578-599) et case 184 : inchangés (am-c3-1, am-c3-2).
- Version : liasse-entite-32.
- Affichage : une étiquette « non à fournir » (tagv), une part de barre et une légende cp-nondue ajoutées à la carte existante. Ce n'est pas un nouvel écran ; relecture rapide faite.
- Seuil : une seule comparaison (exige2033E). Si le seuil est absent, une erreur est levée et la règle est refusée. Aucun second calcul du chiffre d'affaires (borne lue dans pme.js).
- Dépôt public : aucun montant réel dans le code ni dans les tests (valeurs marquées « inventé »). Le seuil de 152 500 € est un seuil légal. Les valeurs propres à l'entité sont dans config/, comme le veut la règle.

## GRAVE : 0

## MOYEN : 0

## FAIBLE
1. compteur.justes et compteur.par_statut.juste (ligne du robot « justes », api/_compta_liasse_entite.js:85), ainsi que compteur.etape38.justes, incluent les cases non dues (statut « juste »). L'écran des cases prouvées les compte à part. Aucun montant faux, mais le mot « justes » n'a pas le même sens partout. À séparer dans un lot suivant (un panier non_due dans etape38 et dans la ligne du robot).
2. Le test am-naf-11 recompte repris_depose par la même formule que le code (sa preuve vient du contrôle euros null sur chaque case du 2033-E, qui suffit).

---

# Annexe : relecture 1 (même lot, relu d900e58ff, MOYEN 1 à 3 et FAIBLE corrigés par 7bfee5e8b)

Verdict de la relecture 1 : pro

Relecture indépendante du lot liasse-chelsy-ameliorations-1 (lead développeur + expert-comptable, non auteur), 28/12/2026, lecture seule dans un worktree.
base = 217a96800f43ccd88eca2c0b0199b7b2195dd545
relu = d900e58ffc9b42095cacc63e16751ccc5370ef88
(le seul écart entre 61824c86f3c634ab8e9f4152a7c4ad1724ce859d, code des essais, et relu est docs/essais : aucun code changé après les essais)

## Commandes lancées (worktree au SHA relu)
- `bash tests/syntaxe.sh` : OK.
- `node --test tests/liasse-ameliorations.test.js` : 26 tests, 26 réussis.
- Tests touchés et voisins (cases-sans-regle, chelsy-c2-compteur, chelsy-cause-case(-2), chelsy-cause-repris, config-sans-montant, e48-calc, reprise-n1-branche, pme-ca-libere, regime, audit-6-0412, fci-repris-depose, liasse-cases-d, liasse-cases, chelsy-c2-2b1b-liasse-entite) : 175 tests, 175 réussis.
- `tests/compta-lot51e.test.js` (pannes des choix) : les 3 nouvelles pannes (liasse-259-prefixes, liasse-125-loyer-piece, liasse-2033e-non-a-fournir) sont vues. 1 échec hors lot : 4 parties de lmnp-sans-justificatif (« titre introuvable » dans tests/sans-justificatif-1/-4), fichiers non touchés par le lot, donc déjà présent à la base. L'essai qui annonce « npm test 0 échec » n'est pas reproduit sur ce point.

## GRAVE : 0
- Aucune valeur déduite : la borne est pme.js › chiffreAffaires › borne2033E (centimes des cases 2033-B déjà calculées), le seuil vient de api/_regime.js › exige2033E (config/fiscalite.json), la durée de conditionsPme › duree (toujours 12 ou null, pme.js:127). La date d'effet et l'empreinte viennent du jeu des documents lus. Aucun second calcul du CA, du seuil ni du solde 76 (case 280 seulement).
- Le taux réduit PME ne change pas : pme.js:45-60, même statut, même raison, même ordre (majorant = ventes + 230, comme avant).
- config/liasse_is.json : diff vide. Cadre III (578-599) et case 184 : inchangés (am-c3-1, am-c3-2). Version passée à liasse-entite-32 (liasse-entite.js:30).
- exige2033E (api/_regime.js:32-35) : en dehors des tests, son seul appelant est non-a-fournir.js:72, qui attrape l'erreur et refuse la règle. Le seuil est présent en config, donc aucun effet sur les autres usages.
- 259 : la même entrée est modifiée (config/liasse-cases-sans-regle.json), le texte de cases-sans-regle est mis à jour, la panne est vue.
- Case 125 par pièce : empreinte de config/classement-entites.json:888 (lue, pas inventée), clé doc:<sha>:<version> (_compta_faits_documents.js:253), jeu complet, document sans « à prouver », année = exercice. La fraîcheur est contrôlée dans chercherLiasseEntite (_compta_liasse_entite.js:117).
- Cases « non à fournir » : statut « juste », appli null, raison « non à fournir … » ; le compteur de l'étape 38 les compte parmi les justes. C'est honnête, car la règle n'est appliquée que si toutes ses conditions sont prouvées. Aucun chiffre n'est affiché, et 137 et 152 sont null, jamais 0. Elles n'entrent dans aucun calcul d'IS ni du cadre C.

## MOYEN
1. compta/faits/liasse-entite.js:402-416 avec config/journal-entites.json:363 (FCI, liasse_repris) : si la règle s'applique à FCI, les cases du 2033-E non dues gardent repris_depose avec le montant imprimé par le cabinet (108, 137, 152… ne sont pas dans la liste « cases » qui fait refuser la règle), et le compteur repris_depose les compte. Aucun test. À exclure, ou à marquer « non due ». La fiche suppose que FCI est au-dessus du seuil, mais tests/regime.test.js:38 laisse penser le contraire : à contrôler en ligne.
2. api/_compta_cases_prouvees.js:136-141 avec compta/preuves/preuve-case.js:122-135 : une case non due qui a des écritures (121, 125 sans le loyer…) s'affiche à l'écran des cases prouvées en état « juste » ou « calcul », avec la raison null. Le drapeau non_a_fournir n'y est pas transmis, et compte.juste est gonflé. Aucun chiffre n'est faux (appli null), mais l'affichage trompe.
3. compta/faits/liasse-entite.js:381-395 : la case 125 non due garde son statut (ecart ou a-prouver) et peut bloquer l'étape 38 sur un tableau non dû. Aucun test ne prouve l'effet sur compteur.etape38 (MOYEN 3 de l'avis : l'effet est écrit en commentaire, mais pas testé).

## FAIBLE
- _compta_liasse_entite.js:27 recompose le nom du jeu `documents-<e>-<entrée>` au lieu d'utiliser nomJeuDocuments (_compta_faits_documents.js:47).
- config/decisions-compta.json : pas de champ changements_methode (la preuve de fin en demandait un ; le fichier n'a pas ce champ). Le texte du choix liasse-125-loyer-piece ne cite pas les bornes (30/06, sous-location, fin), qui sont écrites seulement dans le _source de la config.
- tests/liasse-ameliorations.test.js:37 : la date marquée « inventé » est la vraie date de la convention (config/liasse-entite-regles.json).
- Échec 51e lmnp-sans-justificatif : hors lot, déjà présent à la base.

## Annexe : relecture de la fusion de l'envoi unique (28/12/2026)

Relecture indépendante (non auteur du code ni de la fusion), 28/12/2026, lecture seule dans un worktree détaché (/tmp/rel-fus sur e6638dc2ac3d9337a97a0dc77674cd18932a7067).

Commits relus (faits après les relectures « pro » des lots liasse-chelsy-ameliorations-1 et grand-livre-entite-1) :
- a00630f2724ab309e92b56bd1f85279ef632bd07 : VERSION_LIASSE_ENTITE liasse-entite-32 → 33 et 6 tests qui l'attendent. Une ligne de version, aucune logique.
- 53a77c4898d9095a49be800af8c5df195d1d7c44 (essais), puis fusion 3eae32626cd0df1130f31a5af371276b5614f122 (parents 53a77c4898d9095a49be800af8c5df195d1d7c44 et 2b4072c2482a9d4ca7d21829e8f4bbdde2e9dbe7, claude/envoi-unique-2812 ; base commune 217a96800f43ccd88eca2c0b0199b7b2195dd545).
- 1649e1f27021f08f45243d41335091d198fe4914 : essais refaits (docs/essais seulement).
- e6638dc2ac3d9337a97a0dc77674cd18932a7067 : fusion des docs du lot FCI-34-471-2 (docs/ seulement, aucun code).

Contrôles :
1. Aucune logique perdue. Pour chaque fichier de compta/, api/, config/ : les lignes ajoutées/retirées par notre côté (base..53a77c489) sont identiques à celles que la fusion ajoute à l'envoi unique (2b4072c24..3eae32626), et réciproquement pour l'autre côté (base..2b4072c24 = 53a77c489..3eae32626). Seul compta/faits/liasse-entite.js diffère, et uniquement sur la ligne VERSION_LIASSE_ENTITE (34 = liasse-chelsy-ameliorations-1, 33 = FCI-34-471-2, 32 = FCI-34-causes-1).
2. Aucun second calcul : liasse-entite.js garde un seul bloc « non à fournir 2033-E » (avant le cadre C) et un seul bloc « statuts à cases nommées » (FCI, après le cadre C) ; le compteur (ligne 521) est fait après les deux. Le bloc FCI ne peut que passer une case en « à prouver », jamais en « juste » : ordre sûr. journal.js : cumuler/prouvee (grand livre) et VERSION_JOURNAL journal-2 (FCI) coexistent, une seule fonction de solde.
3. Aucun contrôle retiré (diff ligne à ligne ci-dessus).
4. tests/regles-choix.json : entrées des deux côtés ; cases-sans-regle garde l'empreinte de notre côté (1048d9bb014416ed, méthode changée par liasse-259-prefixes), pme-ca-libere identique des deux côtés. compta-lot51e et les tests nommés dans ces entrées : verts.
5. tests/donnees-inventees/grand-livre-avant.json : seules 3 lignes changent, « journal-1 » → « journal-2 » (journal_lmnp.version, journal_societe.version, jeu_societe.version_code) ; aucun montant, solde ni ligne changé : aucune différence de sortie masquée.
6. config/decisions-compta.json et tests/regles-choix.json : JSON valides, choix des deux côtés présents.

Essais : bash tests/syntaxe.sh → OK. node --test sur tests liasse*/chelsy*/fci*/grand-livre*/regles*/compta-lot51e/pme-ca/e48/reprise-n1 : 1551 tests, 1527 pass, 0 fail (24 sautés : vraies données chiffrées, clé absente hors recette). Puis cases-sans-regle, pme-ca-libere, intermediaires-papier-1, is-cadre-c, deficits-entite, lignes-cadre-b, e48-calc, reprise-n1-branche, compta-lot51e, tests journal : 341/341.

GRAVE : 0. MOYEN : 0. FAIBLE : les fiches de fin des deux lots citent encore liasse-entite-32 (à corriger en 34, fait dans le commit de docs qui suit).

## Annexe : retouche des fiches dans l'envoi unique (28/12/2026)

- base : 217a96800f43ccd88eca2c0b0199b7b2195dd545
- relu : 2291a86a2164e9face54c2dbc4ca25f8330ef01b

Relecteur neuf (agent a3d97cc1987d61106), sur ce seul commit : « pro », 0 grave. Trois lignes de deux fiches de documents dites en mots ; aucun fichier de code, de config ni de test touché ; le sens reste celui du test « am-naf-5 ». Le relu contient aussi la fusion automatique du lot conciergerie-annuelle-1, qui a sa propre fiche.
