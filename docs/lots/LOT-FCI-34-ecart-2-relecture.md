Verdict : pro

Lot FCI-34-ecart-2, deuxième relecture indépendante de la fusion bc5bfbb8 et des commits de documents 1f0fe4de et c4f877e4. Relecteur neuf : je n'ai écrit ni le lot, ni la fusion, ni la correction. Lecture seule dans /tmp/lec2, branche claude/lot-fci-34-ecart-2 : rien n'est commité, et l'arbre de travail est propre après les essais (`git status` vide).

base : acf8c2ebf99235eb415cf03384037ff318bbac24
relu : c4f877e45803bbd768a67c5d8237c754fcfa239d (HEAD, sorti par `git rev-parse HEAD`)
fusion relue : bc5bfbb88265d65aeb69e4509547eac38445a93f ; commits de documents : 1f0fe4decdea7be519742f91817628f1c87dd7c2 et c4f877e45803bbd768a67c5d8237c754fcfa239d

Résumé : le seul GRAVE de la relecture précédente (/tmp/lec2-relecture-fusion.md, fiche de lancement modifiée après le code) est corrigé par c4f877e4, sans toucher au code. Le code de la fusion reste juste. npm test : 11 466 tests, 0 échec. controle-lot ne donne que les 3 erreurs « jamais relu » attendues. Il reste 0 GRAVE, 2 MOYEN (documents et essai réel) et 3 FAIBLE.

## 1. Correction c4f877e4 (documents seulement : 3 fichiers JSON)
- `git diff --quiet 8cd451d4 HEAD -- docs/lancements/LOT-FCI-34-ecart-2.json` : aucune différence. La fiche de lancement est identique à 8cd451d4. Dans `git diff 8cd451d4 HEAD -- docs/lancements/`, les seules lignes sont 11 fiches d'autres lots, AJOUTÉES (statut A) par la fusion de l'envoi unique. Aucune ne touche ce lot. Historique de la fiche : 8cd451d4, puis 1f0fe4de (ajout), puis c4f877e4 (retrait). Le contenu final est celui de 8cd451d4. Conforme.
- 17e cas (« case non due du 2033-E ») : retiré de docs/essais/LOT-FCI-34-ecart-2.json (tableau cas) et de fin.cas dans docs/lots/LOT-FCI-34-ecart-2.json. Conforme.
- Preuve T25 : dans essais.preuve_fusion (docs/essais/LOT-FCI-34-ecart-2.json:87) et dans fin.tests (docs/lots/LOT-FCI-34-ecart-2.json:108, après « | Fusion bc5bfbb8 »). Conforme.
- Cas recopiés mot pour mot : comparaison exacte des textes par programme (node, JSON.stringify des listes de « cas »). Il y a 16 cas partout. Les essais sont identiques à la fiche de lancement (vrai), fin.cas aussi (vrai). Les 16 essais sont conforme: true, les 16 fin.cas sont fait: true. essais.code = bc5bfbb88265d65aeb69e4509547eac38445a93f. Conforme.

## 2. Code de la fusion bc5bfbb8, contre-lecture
- nonDues (compta/faits/liasse-entite.js:481, :488, :567) : l'ensemble est rempli seulement à la réécriture « non à fournir », quand naf.applique est vrai et que la case existe. 125 (« comparees ») en est exclue. La case est reconnue par l'ensemble, jamais par le texte de sa raison. Le test nonDues passe avant le test « pas un montant » et avant tout calcul. La case non due reçoit `{ ...vide, refus: null, raison: RAISON_NON_DUE }`, donc calcule, calcule_exact, imprime et ecart valent null. La passe de comparaison vient après la réécriture (:483-492) et après le cadre C : la comparaison porte donc sur la case finale. Conforme.
- T25 (tests/fci-34-ecart-2.test.js:232-268) : il vérifie que la règle est appliquée. Le jumeau sans la règle lit 106 et 152 imprimés (4000 et 7000 centimes) : c'est donc bien la règle qui retire ces comparaisons. Chaque case du 2033-E hors 125 a la comparaison toute à null, raison RAISON_NON_DUE. 125 donne 3000, 2000 et +1000. Aucune raison hors du 2033-E ne nomme le 2033-E. Le jumeau comparer: false donne des cases (hors « comparaison ») et un compteur identiques. La relecture précédente a vérifié 3 pannes, toutes prises par T25. Conforme.
- Aucun 0 créé : une case non due a ses 4 montants à null, même quand la plaquette imprime un montant. Côté case, appli vaut null, jamais 0. `z()` ne transforme que -0 en 0. Conforme.
- Aucune donnée réelle (dépôt PUBLIC) : T25 n'emploie que des valeurs inventées, marquées comme telles (entité « TESTE », associé « Jean DUPONT », montants de 5 à 70 €). La recherche dans les lignes ajoutées de base..HEAD (adresses mail, IBAN, numéros à 9 ou 14 chiffres, prénoms) ne trouve que des noms de lots et des noms de champs. Les essais ne donnent que des nombres de cases et des débuts d'empreintes. Les montants réels sont rangés hors dépôt (/mnt/project-files/…). Conforme.
- Valeur déduite au lieu d'être lue : aucune trouvée.

## 3. Tests
- `node --test tests/fci-34-ecart-2.test.js tests/e48-carte.test.js` : 40 tests, 40 réussis, 0 échec.
- `npm test` complet sur c4f877e4 (le code est celui de bc5bfbb8), en arrière-plan, délai de 25 min, vu jusqu'à la fin : 11 466 tests, 11 214 réussis, 0 échec, 0 annulé, 252 sautés (vraies données absentes sur ce poste), 0 ligne « not ok », sortie 0. Durée du lot node --test : 697 s. Les chiffres sont ceux qu'annonce preuve_fusion (11 466, 0 échec).

## 4. node scripts/controle-lot.mjs (sur HEAD c4f877e4)
78 commits de code, 14 fiches, 3 erreurs, toutes « code changé après la relecture ou jamais relu » : c4f877e4, 1f0fe4de et bc5bfbb8. Ce sont exactement celles attendues. Aucune autre erreur : les 3 erreurs « fiche de lancement doit être commitée avant le premier code… » vues sur 1f0fe4de ont disparu. Elles disparaîtront toutes les trois quand relu passera à c4f877e45803bbd768a67c5d8237c754fcfa239d (aujourd'hui relu = b7f412d0, docs/lots/LOT-FCI-34-ecart-2.json) et que ce rapport y sera rangé avec son sha256.

## GRAVE
Aucun.

## MOYEN
1. docs/essais/LOT-FCI-34-ecart-2.json:86 (essai_reel), repris de la relecture précédente et toujours ouvert : l'essai réel FCI 2025 n'a pas été rejoué sur le code de la fusion bc5bfbb8. Le texte dit honnêtement « code du lot b5ae46f5 rejoués ». Or la fusion ajoute la réécriture « non à fournir », qui vaut pour toute entité sous le seuil. Pour FCI, la règle est très probablement refusée à cause de la cause globale (config/liasse-entite-regles.json:22, `_source` : « Refusée … : cause globale »). Dans ce cas, les 43 / 17 / 26 restent valables. Je ne l'ai pas vérifié : je n'ai pas accès à la base ici. À faire avant de dire « fini » : rejouer l'essai réel sur bc5bfbb8, ou au moins lire r.non_a_fournir.applique et sa raison pour FCI 2025, et l'écrire dans les essais.
2. docs/lots/LOT-FCI-34-ecart-2.json:110 (fin.controle_en_ligne) et :18 (fin.points, preuve) : la fiche dit « jeu … de version liasse-entite-34 », alors que le code de la fusion écrit liasse-entite-35 (compta/faits/liasse-entite.js:30). La version 34 est celle du lot Chelsy. Si on suit cette fiche après la mise en ligne, on lirait un jeu sans le champ « comparaison », ou un jeu « calcul à refaire », et on conclurait à tort. C'est sans effet sur un chiffre en ligne, mais à corriger dans la fiche docs/lots (champ libre, élargissable) : « liasse-entite-35 ». Les attendus 43 / 17 / 26 dépendent aussi du MOYEN 1.

## FAIBLE
1. tests/e48-carte.test.js (E48K-17) : aucun test d'écran ne montre une case non due d'un jeu à jour (champs de comparaison présents et à null, rendu « pas de comparaison · non à fournir »). Ce rendu est couvert seulement en général par T16. Point repris de la relecture précédente.
2. tests/fci-34-ecart-2.test.js:259 : le contrôle « aucun total hors 2033-E ne lit le 2033-E » cherche le texte « 2033-E » dans la raison. Il est juste avec la config actuelle (totaux 106, 144, 152, 137, tous dans le 2033-E). Un contrôle direct sur TOTAUX serait plus solide.
3. docs/essais/LOT-FCI-34-ecart-2.json:87 et docs/lots/LOT-FCI-34-ecart-2.json (fin de fichier) : le fichier se termine sans retour à la ligne final. C'est sans effet sur le JSON ni sur le contrôle (vérifié : controle-lot lit les deux).
