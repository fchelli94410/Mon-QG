Verdict : pro

Base 721c081f5dca1949c8be51eed58cf875358b67b5 (fiche de lancement seule), relu 1ecc777503cde9493b39e4ec55ff83326e3100df (un seul commit de code).

Histoire du lot : la branche de travail (jamais poussée) portait la fiche 1e9302c0946d0d92d441027deefe2d5e999f0edc puis les commits de code relus ci-dessous. Le contrôle --montants a trouvé des montants RÉELS recopiés comme exemples de format (commentaire de compta/faits/dac7.js, tests, fiche de lancement). Pour qu'aucun n'entre dans l'histoire du dépôt public, le lot a été refait en deux commits sur la même recette 05ebc6f26e188ab1a7e5137530064db7587effd6 : la fiche corrigée (721c081f5dca1949c8be51eed58cf875358b67b5), puis tout le code en un commit (1ecc777503cde9493b39e4ec55ff83326e3100df). Écart entre 1ecc777503cde9493b39e4ec55ff83326e3100df et le code relu : la ligne du require (a1428047f221fda7f1f4eff1eafaec872df3629a, ci-dessous) et les valeurs d'exemple remplacées par des valeurs inventées (commentaire de dac7.js ; dans tests/e40-dac7.test.js, 3 lignes marquées « // inventé » et les montants d'exemple du relevé Abritel inventé changés) ; `git diff a1428047 1ecc777503cde9493b39e4ec55ff83326e3100df` sur les fichiers du lot = 2 fichiers, 10 lignes, aucune ligne de code exécuté.


Lot e40-2 (action 40 de la déclaration de revenus : montants des relevés DAC7 des plateformes, lecteur à part compta/faits/dac7.js, et statut des blocs « économie collaborative » dans le jeu « cases40 »). Base 1e9302c0946d0d92d441027deefe2d5e999f0edc (fiche de lancement seule), relu 5a50a2c854d58a95cf8cbcf34a37cc3a49700bdf.

Relecture 1, agent indépendant a7f2befc8ee9d378c (sonnet), lecture seule, sur a0b38b63769de42213bbc5e346fcfbd5774fe41c : « Verdict : pro », aucun GRAVE ; tests e40-dac7 et e40-cases 19/19 ; aucun faux « juste » réaliste, aucun 0 deviné, aucun montant ni nom dans le dépôt ou le journal ; fichier inchangé non retéléchargé, 2e passage sans écriture ; panne OneDrive levée avant toute écriture. MOYEN : les faits gardaient des sommes de trimestres au lieu des valeurs imprimées. FAIBLE : synthèse Abritel absente = contrôle sauté ; devise vide sur un trimestre sans activité ; adresse sur trois lignes ; lignes « eco relevé » comptées avec les blocs ; arrondis cumulés.

Correctif 2fa5d3a848f029dceedc975b7addce04afbc3ca4 : champs « <rubrique>_t<trimestre> » (valeurs imprimées par bien et par trimestre), totaux calculés dans totauxDac7 seulement, synthèse Abritel exigée.

Relecture 2, agent indépendant ab5d8cf2d5995c5a9 (sonnet), lecture seule, sur 1e9302c0946d0d92d441027deefe2d5e999f0edc..2fa5d3a848f029dceedc975b7addce04afbc3ca4 : « Verdict : pro », aucun GRAVE ni MOYEN ; MOYEN et FAIBLE de la relecture 1 réglés ; restent deux FAIBLE improbables (arrondis Airbnb cumulés : faux écart possible, jamais faux juste ; relevé illisible sans bloc imprimé : vu seulement dans le compte des illisibles).

Commit a1428047f221fda7f1f4eff1eafaec872df3629a (après les deux relectures, dit ici par l'auteur, NON relu par un agent) : une seule ligne changée dans api/_compta_faits_cases40.js, `createRequire(import.meta.url)('../config/intermediaires.json')` écrit en deux lignes `const req = createRequire(import.meta.url); const INTER = req(...)`, forme exigée par tests/vercel-embarque.test.js ; aucun changement de comportement (mêmes 19 tests verts).

Remplacement des montants réels (dit par l'auteur, NON relu par un agent) : le contrôle --montants a refusé des montants réels recopiés comme exemples de format (commentaire de compta/faits/dac7.js, tests/e40-dac7.test.js) et dans les deux fiches ; remplacés par des valeurs inventées (marquées « // inventé ») ou par une description du format ; aucun changement de code exécuté, tests/e40-dac7.test.js 10/10.

Essai de l'auteur sur les vrais relevés 2025 (hors dépôt, rien écrit en base) : Airbnb juste, VRBO juste, Booking à prouver (commissions non imprimées, transactions justes), 2e bloc VRBO identique = écart « imprimé deux fois ».
