Verdict : pro

# Relecture indépendante n° 2 du lot 9.0 (étape 9, M9 b corrigée par M-4, et F1)

- Base : 59b5c320f0697e532d3fc404f32dd6274edf727e
- Relu : 084ae0b0981d816a105f8e9f8fe4f54770ec9ac0
- Relecteur : agent relecteur indépendant (2e relecture), lecture seule. Le dépôt n'a pas été modifié. Les essais ont été faits dans un clone jetable (/tmp/r2) et dans des dépôts jetables (/tmp/essai9).
- Référence : `methode-v2.md` § M9 (b) et F1, corrigée par `relecture-methode-2.md` § M-4 ; 1re relecture `LOT-9.0-relecture.md` (verdict « non »).

Résultat : 0 GRAVE, 1 MOYEN, 6 FAIBLE. Verdict « pro » parce qu'il n'y a aucun GRAVE.

## 1. Points de la 1re relecture : tous corrigés

| Point | Corrigé ? | Preuve |
|---|---|---|
| G1 binaires / .gitattributes / UTF-16 / octet nul | OUI | Ligne 45 : `git diff --text --no-textconv --no-ext-diff`. Les binaires ne sont plus exclus que par une liste fermée d'extensions (l. 38, pathspec `:(exclude,icase,glob)`). Une ligne ajoutée qui contient un octet nul est refusée (l. 53). Essais : `-diff`, `binary` et `* -text -diff` sont tous ROUGES. Un CSV UTF-16 LE ou BE, avec ou sans BOM, est ROUGE. Un .txt qui contient un octet nul est ROUGE. Choix « refuser plutôt que décoder » : il est plus strict que la proposition, il est écrit, et il me convient. |
| M1 marqueur « inventé » | OUI | Ligne 37 : la ligne doit FINIR par `// inventé`, `# inventé`, `/* inventé */` ou `<!-- inventé -->`. Les formes « non inventé », « jamais inventé », « réinventé », « inventé » au milieu de la phrase, et `'… // inventé';` à l'intérieur d'une chaîne sont toutes ROUGES (test M1, 7 cas). La normalisation NFC couvre aussi le « é » décomposé. |
| M2 limites | OUI en grande partie | Ajoutés au motif : U+2009, U+2007, et le format anglais avec la virgule pour les milliers. La limite est écrite (l. 26-31 et `PLAN-RECONSTRUCTION.md:111`) : moins de 4 chiffres, euros entiers, centimes entiers, JSON à 0 ou 1 décimale, apostrophe, montant coupé en morceaux, contenu des binaires, fausses alertes IP/version. Il reste deux trous non écrits : voir MOYEN 1 et FAIBLE 2. |
| M3 contrôle avant push | OUI | Nouvelle option `--montants` et consigne `git fetch origin main && node scripts/controle-lot.mjs --montants` écrite dans le code (l. 32-33) et au plan. Elle n'a aucun effet sur la recette, qui appelle `node /tmp/controle-lot.mjs` sans option (`recette.yml:36`). Voir FAIBLE 3. |
| F3 `.enc` | OUI | L'exception ne vaut que sous `tests/donnees/` (l. 39). Le dépôt n'a aucun `.enc` ailleurs. |
| F4 deux points / trois points | OUI | Nouveau test « main retire une ligne après la séparation » : vert avec `...`. |
| F6 préfixes | OUI | `--src-prefix=a/ --dst-prefix=b/` ; test avec `diff.noprefix` et avec `diff.mnemonicPrefix`. |
| F1, F2, F5 | Non traités (FAIBLE, acceptés) | Voir ci-dessous. |

## 2. Vérifications faites sans écart

- Branchement de la recette : `recette.yml` n'est pas touché. Il prend le script sur `origin/main` (l. 33-36), avec `fetch-depth: 0`. Le contrôle des montants tourne AVANT le retour anticipé « pas de code ». Les autres règles de controle-lot (fiche, `base..relu`, fusions, fusion à plus de 2 parents) sont inchangées : seul `maxBuffer` est ajouté. Si git échoue (pas de base commune, sortie trop grosse), le script s'arrête en erreur, donc la recette passe au ROUGE : l'échec bloque.
- Le lot contrôlé par lui-même : le nouveau script tourne sur `base..relu` et donne 0 montant. Le contrôle complet signale seulement que la fiche LOT-9.0 manque, ce qui est attendu à ce stade.
- Fausses alertes sur l'historique : j'ai rejoué le contrôle sur les 40 derniers commits de main (première filiation, base = main actuel). Aucune alerte sur une fiche `docs/lots/*.json`. Les alertes trouvées tombent sur trois sortes de lignes :
  - des données de test fictives sans marque (lots 27 à 30, `compta-faits-*`), ce qui est voulu (F1 de la 1re relecture) ;
  - des exemples fictifs dans un rapport de relecture (`docs/lots/LOT-base3e-relecture.md:10`), voulu aussi ;
  - une vraie fausse alerte, voir FAIBLE 1.
- Fichiers binaires déjà dans le dépôt : 13 png, 1 pdf et 1 zip, tous dans la liste fermée. Aucun autre fichier contenant un octet nul, donc aucune fausse alerte « octet nul » sur l'existant.
- Fins de ligne CRLF : ROUGE comme il faut. Les marqueurs restent reconnus avec `\r` (grâce au `\s*$`).
- Dossier dont le nom a une extension de binaire (`docs/x.pdf/note.md`, `config/a.png/b.json`) : ROUGE. Ce n'est donc pas un contournement.
- Tests : `node --test tests/controle-lot-montants.test.js tests/controle-lot.test.js tests/donnees-lues-dossier.test.js` donne 37/37 au vert. Toutes les données de test sont inventées et construites par morceaux.
- Diff : aucun montant réel, nom privé, IBAN ni numéro de compte. Les messages ne donnent que `fichier:ligne` (test « jamais la valeur »). Rien d'autre n'est imprimé dans un journal public.
- Tailles : 133, 186, 20 et 59 lignes, toutes sous 700.
- Règle « rien n'est déduit » : le lot n'affiche aucune valeur. Le seul changement de données de test, F1, rend un dossier lisible en partie BRUYANT au lieu de silencieux. Aucune valeur déduite : pas de GRAVE.
- F1 (`tests/donnees-lues.js:45-49`) : conforme. Rien de lisible : test sauté. Lisible en partie : erreur qui nomme le dossier et un fichier absent. Tout lisible : le test tourne.

## GRAVE

Aucun.

## MOYEN

M1. `scripts/controle-lot.mjs:36` et `:52` : un texte qui n'est pas en UTF-8 (Windows-1252, la forme « CSV point-virgule » d'Excel en français) n'est pas vu quand le montant porte un séparateur de milliers. Cette limite n'est écrite nulle part.
- Mécanisme : l'octet A0 (espace insécable) devient U+FFFD au décodage UTF-8. L'espace fine U+202F n'existe pas en Windows-1252 et Excel l'écrit « ? ». Dans les deux cas, le motif ne voit plus que les 3 derniers chiffres, ce qui ne suffit pas pour déclencher.
- Essai : un CSV latin-1 avec un montant à espace insécable reste VERT.
- C'est le chemin d'accident le plus probable : un export bancaire ou Excel mis dans le dépôt par erreur.
- Correction simple :
  - ajouter `\ufffd` à la classe des séparateurs (aucune fausse alerte plausible) ;
  - ou bien refuser, comme l'octet nul, toute ligne ajoutée qui contient U+FFFD (texte qui n'est pas en UTF-8 : « à convertir ») ;
  - dans les deux cas, écrire la limite pour le « ? ».

## FAIBLE

- F1. `scripts/controle-lot.mjs:36` : fausse alerte sur la forme « année.mois », par exemple une période écrite avec le point comme quatre chiffres, un point et deux chiffres. Il y en a une, vue à `docs/PLAN-RECONSTRUCTION.md:92` sur main. Une durée à 4 chiffres et 2 décimales en ms est sans doute touchée aussi. C'est rare. Il suffit de l'ajouter à la liste des fausses alertes écrite (l. 30-31).
- F2. Limite non écrite. Ces cas restent VERTS à l'essai :
  - (a) un montant collé à des lettres, par exemple suivi de « EUR » sans espace : le `\b` final échoue ;
  - (b) le séparateur de milliers « _ » des nombres JavaScript ;
  - (c) les chiffres pleine chasse ou d'une autre écriture (`\d` sans le drapeau `u` ne lit que l'ASCII) ;
  - (d) U+3000 et les autres espaces Unicode. La phrase « séparateurs autres que… : non vus » couvre (b) et (d), mais pas (a) ni (c).
  Le cas (a) peut arriver par accident : ajouter `(?![,.]?\d)` à la place de `\b`, ou l'écrire dans la limite.
- F3. `scripts/controle-lot.mjs:45` : le pathspec `'.'` dépend du dossier courant. Lancé depuis un sous-dossier, `--montants` ne contrôle que ce sous-dossier. Essai : un montant à la racine, lancé depuis `sous/`, donne 0 erreur. La recette tourne à la racine, donc elle n'est pas touchée. Correction : `':/'` (racine du dépôt) à la place de `'.'`.
- F4. La consigne « avant chaque git push » n'est écrite que dans le code et dans le plan de la compta. Le CLAUDE.md (section Mise en ligne) et le skill ne la portent pas, et il n'y a pas de hook pre-push. Les fils qui ne travaillent pas sur la compta ne la verront pas.
- F5. Renommage depuis `tests/donnees-inventees/` vers un autre dossier (`-M`) : aucune ligne n'est vue comme ajoutée. Le contenu sort donc de l'exception sans contrôle. Ce n'est pas un nouveau trou, puisque l'exception elle-même accepte tout contenu, mais la relecture doit le surveiller.
- F6. F5 de la 1re relecture reste ouvert : le branchement `testDonnees` → `manqueDossier` (`tests/donnees-lues.js:56`) n'a aucun test. De plus, un fichier d'extension `.xls` ou `.doc` qui est en réalité du texte (export HTML ou TSV d'une banque, forme courante) n'est pas lu. C'est couvert par la limite écrite « contenu des binaires de la liste », mais la relecture doit le surveiller.

Aucun montant réel ni aucune valeur privée dans ce rapport.
