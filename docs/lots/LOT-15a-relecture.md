Verdict : pro

# Relecture 5 du lot 15a : contrôle « liste pro » dans la recette

- SHA de base : 03eade8af9190b2c3247b09c610bd4f0f7b70a43
- SHA relu : 5ba8eb4aa4c1b66724689b06dd5e66cdc8f2c376
- Diff relu : `git diff 03eade8a HEAD -- scripts tests .github CLAUDE.md` (fusion 8af27351 d'origin/main a30b94ac : propre ; origin/main est bien ancêtre de HEAD).
- Bilan : 0 GRAVE, 1 MOYEN, 3 FAIBLE.
- `node --test tests/controle-lot.test.js` : 18 tests, 18 passent.
- Essais : /tmp/essais15a-5/ (essais.mjs, octo.mjs, neufs.mjs de la relecture 4 relancés à l'identique sur le code actuel ; neufs5.mjs nouveau, cas Q1 à Q7). Vrais dépôts git jetables qui appellent `controlerLot` du dépôt.
- Rien n'a été modifié dans le dépôt.

## Points de la relecture 4 : tous corrigés
- G1 renommage caché : corrigé, scripts/controle-lot.mjs:44 (`git diff --no-renames`). P1 (fusion qui renomme api/correctif.js de main en docs/correctif.md) : ROUGE. P2 (même fusion, branche docs seule, sans fiche) : ROUGE. Test : tests/controle-lot.test.js:172.
- M1 .md lus par l'appli : corrigé, scripts/controle-lot.mjs:30-31. Les 4 lecteurs actuels sont reconnus (api/_suivi_lire.js:9-11, scripts/compteur-failles.mjs:12, chemins `'../docs/X.md'`). Aucun autre lecteur de docs/*.md trouvé dans api, scripts, public, compta, robots, pc, outils, config, .github, .claude/hooks. Test : tests/controle-lot.test.js:183.
- F1 regex /i : corrigé, :18. P4 (DOCS/x.md) : ROUGE.
- F2 --root : corrigé, :46. P5 : ROUGE.
- F3 PLAN : à jour, docs/PLAN-RECONSTRUCTION.md:90 (18 cas, relectures 1 à 4).
- Non-régression : N1 à N16 et O1 donnent le même résultat qu'en relecture 4 (N2, N3, N5, N7 à N10, N12, N13, O1 ROUGE ; N1, N4, N6, N14 à N16 VERT).

## GRAVE
- Aucun. Pas de contournement trouvé hors des limites acceptées (sincérité, poussée directe sur main, retrait de l'étape du workflow, chemin construit dynamiquement).

## MOYEN
- M1. scripts/controle-lot.mjs:30 : le motif ne reconnaît que `'docs/X.md'` ou `'../docs/X.md'` entre ' ou ". Deux chemins ÉCRITS EN ENTIER, donc pas « construits dynamiquement », lui échappent :
  - Q2 `readFileSync('./docs/X.md')` (marche en production : Vercel tourne depuis la racine) : changement de docs/X.md seul = VERT ;
  - Q3 gabarit entre accents graves `` `../docs/X.md` `` : VERT.
  - Aucun cas dans le dépôt aujourd'hui (vérifié). Le lot qui ajoutera un tel lecteur sera relu, mais les changements suivants du .md passeront sans relecture.
  - Correction : motif `` ['"`](\./|\.\./)*docs/X.md['"`] ``, et un test pour chaque forme.
  - Q4 (`cwd + '/docs/X.md'`) et Q5 (`join(d,'docs','X.md')`) : chemin construit, limite acceptée.

## FAIBLE
- F1. scripts/controle-lot.mjs:30 : seuls api, scripts, public, compta, robots, pc sont fouillés. Un lecteur placé ailleurs (lib/, racine, config/) n'est pas vu (Q7 : VERT). Rien de tel aujourd'hui. Écrire la liste dans CLAUDE.md ou fouiller tout le dépôt hors docs/ et tests/.
- F2. CLAUDE.md:15 dit encore « tout fichier sauf les `.md` de docs/ » sans l'exception « .md ouvert par le code = code » ni la limite du chemin construit. La règle écrite ne suit pas le code (:31).
- F3. tests/controle-lot.test.js : pas de test pour DOCS/ en majuscules ni pour le commit racine (--root), corrigés en :18 et :46 mais non verrouillés.
- Note : `node scripts/controle-lot.mjs` sur HEAD donne ROUGE (6 commits de code, 0 fiche) : attendu tant que docs/lots/LOT-15a.json et ce rapport ne sont pas commités. Les robots IA (maintenance.yml) lisent CLAUDE.md (code) qui renvoie à docs/PLAN-RECONSTRUCTION.md (texte) : choix de conception, pas un trou de ce lot.
