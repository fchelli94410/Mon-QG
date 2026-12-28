Verdict : pro

Lot recherche-immo-2 : recherche, par bien, des papiers d'achat (acte, décompte de notaire) dans la liste des fichiers OneDrive déjà faite par le robot Classement ; résultat rangé en base sous recherche-immo:<an>, sans aucun accès nouveau.
Base : 16a252a5a2da9c2da329507c24db2768cd7a79c0
Relu : bbd34808573f4fd9fa93d2bc2155506139823f80

## 1re relecture du code (agent affd62fa192ca4f53), 16a252a5a2da9c2da329507c24db2768cd7a79c0..d8069d450b2b298dcef4e4b5eaa01d6f06fd0357 : « pro »
GRAVE : aucun.
MOYEN 1 : suite de tests bien plus lente (memoire-classement, compta-cache-robot*, constat-pages-1) : l'appel dans pieces-classement.mjs faisait 3 essais et 9 s de pause avec les faux des tests.
MOYEN 2 : le schéma fermé acceptait un « absent » forgé (achat forgé, bien inconnu, noms NFD, doublon NFD, biens vide).
FAIBLE : 3 cause inconnue ignorée ; 4 pas de try/catch ; 5 LMNP an+1 compté ; 6 archives tgz/zipx/bz2 et archives hors dossier d'achat = limites ; 7 noms des dossiers LMNP non testés ; 8 anciens champs comparés aux valeurs écrites.

Correctif 1c13185b20b052e62299cc352f8a95f0ccbd3c46 : pieces-classement.mjs rendu identique à main ; appel déplacé dans classement.mjs juste après l'étape des pièces, sous try/catch ; schéma fermé renforcé (biens non vide, noms NFC, achat égal à la configuration) ; cause inconnue = erreur ; tests ajoutés. Essais refaits bbd34808573f4fd9fa93d2bc2155506139823f80.

## 2e relecture (agent a366ccd554d5a24b6, neuf), d8069d450b2b298dcef4e4b5eaa01d6f06fd0357..bbd34808573f4fd9fa93d2bc2155506139823f80 : « pro »
Vérifié : pieces-classement.mjs égal à main ; appel sous garde après etapePieces avec lp ; tests redevenus rapides (memoire-classement 0,39 s, compta-cache-robot 0,27 s, -2 0,35 s, -3 0,21 s, constat-pages-1 0,23 s) ; onze cas forgés refusés, vrai résultat accepté ; pannes posées à la main : chaque garde retirée fait échouer un test sauf enNfc(b.bien) ; essais : 35 cas mot pour mot, code 1c13185b ; aucune valeur réelle ; controle-lot de la fiche à 0 ; recherche-immo-2 42/42, compta-garde 13/13, tsc et eslint propres.
GRAVE : aucun. MOYEN : aucun.
FAIBLE : 1 garde enNfc(b.bien) non testée seule (doublon NFD sans « absent » accepté) ; 2 test du robot ne vérifie pas l'argument lp ; 3 delais par défaut : au plus environ 3 min de plus si le serveur ne répond pas ; 4 bien hors configuration en « non-cherche » ou liste de biens partielle acceptés, sans faux « absent » possible ; 5 message du catch toujours « configuration illisible ».
