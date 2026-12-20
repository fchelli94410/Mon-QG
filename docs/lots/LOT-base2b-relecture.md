Verdict : pro

Relecture indépendante du lot base 2b, plage 31daf9c3b934a10bf49a6a00cf5a30153b35929c..7615ac2ed07f1e457bcbb382d1e7088bc7e67b31 (un commit, 3 fichiers : compta/faits/fec.js, tests/vercel-embarque.test.js, vercel.json). Lecture seule.

GRAVE : 0.

Constats :
1. compta/faits/fec.js : `const req = createRequire(import.meta.url); const LECTEURS = req('../../config/lecteurs.json');` = même forme que api/_config.js, que le bundler de Vercel suit. Seul changement du fichier (plus 2 lignes de commentaire). Correction suffisante.
2. vercel.json : `"includeFiles": "config/lecteurs.json"` ajouté à functions["api/compta.js"], à côté de maxDuration 120 ; JSON valide ; les réglages de api/home.js, api/mcp.js, rewrites, crons et git.deploymentEnabled sont inchangés. L'op fecfaits passe bien par api/compta.js (ligne 112, import de ./_compta_faits_fec.js puis ../compta/faits/fec.js) : le includeFiles est sur la bonne fonction. Double sécurité.
3. Autres fichiers de compta/ importés par le serveur (preuves/joindre.js, preuves/releves.js, preuves/relier.js, faits/fec.js) : aucune lecture de config/*.json, à part fec.js. Les .mjs de compta/preuves (classement.mjs, intermediaires.mjs) lisent config par readFileSync, mais ce sont des scripts de robot que api/ n'importe pas : sans effet en ligne.
4. Garde-fou : la boucle couvre maintenant api/ ET compta/ ; aucune règle retirée ni assouplie. La regex `createRequire\([^)]*\)\s*\(` repère l'ancienne ligne de fec.js (vérifié : true).
5. `node --test tests/vercel-embarque.test.js tests/compta-faits-fec.test.js` : 10 tests, 10 réussis, 0 échec.

Remarque (non grave) : le garde-fou ne lit que les .js, pas les .mjs. Ce n'est pas un problème aujourd'hui (aucun .mjs de compta/ n'est importé par le serveur), mais un .mjs importé plus tard par api/ échapperait au contrôle.
