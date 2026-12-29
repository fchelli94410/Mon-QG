Verdict : pro

Relecture indépendante du lot FCI-32-8, en lecture seule (rien modifié, rien commité, rien écrit en base).
Relecteur : agent neuf. Je n'ai écrit ni la fiche, ni le code, ni l'avis avant code, ni les essais.
base = f366551826883f91a7ad06290266a84620c5d2d1
relu = 868e9121e31542c53cbfb403fac48b342a1e6fdb
Diff relu en entier : git diff base..relu (21 fichiers ; code : compta/faits/achats-entite.js, compta/faits/ca3-entite.js, compta/faits/banque-entite.js (ligne de version seule) ; tests ; docs/essais ; docs/lancements ; avancement).

## Ce qui a été vérifié
- Fiche docs/lancements/LOT-FCI-32-8.json : commitée seule en ff411d70 (parent = base) ; aucune modification après (git diff ff411d70..relu sur docs/lancements : vide).
- Fichiers interdits (journal-entite.js, journal.js, od-fin.js, pieces-entite.js, liasse-entite.js, liasse-attente.json, lecteurs.json, journal-entites.json, tout config/) : aucun touché.
- origin/main n'a pas bougé depuis la base (git fetch du 29/12) : aucun conflit à ce jour.
- Tests : tests/fci-32-8.test.js et les 14 tests touchés : 236/236 verts. Tous les tests qui importent achats-entite, ca3-entite ou banque-entite (34 fichiers .js) : 402/402 verts sur relu.
- node scripts/controle-lot.mjs (comme la recette) : une seule erreur, la fiche docs/lots absente (admise).
- Dépôt public : aucune valeur réelle ajoutée (recherche des montants, du fournisseur, des n° de facture, des n° de TVA réels et du nom du scan dans les lignes ajoutées : rien). Les n° de facture des tests sont marqués inventés ; le seul n° repris d'un ancien test l'était déjà sur la base. Aucune empreinte de n° de compte ajoutée (seules empreintes : clés de jeux calculées sur des données inventées).
- Vraies données (SELECT seul, qg_etat) : 24/06 vérifié (voir GRAVE ci-dessous : aucun). Essai /tmp/l328-essai : avant/après relus par programme : contrôle annuel, compteurs, totaux, 4 trimestres identiques ; statuts et preuves du classement identiques ; 55 causes avec mêmes id et montants, 7 textes changés ; versions banque-entite-14→15, ca3-entite-7→8.
- CHELSY : jugerBanqueEntite de la base et de relu sur 135 lignes inventées (dont libellés d'achat) : sortie identique à l'octet.

## GRAVE (0)
- Point 2 (24/06) contrôlé dans la base : le débit du 24/06 cite dans son libellé le n° de la facture du point 1, dont le TTC est différent ; la facture dont le TTC est égal au débit est en base, datée du jour, lue avec sa TVA (fait facture-recue). La raison « n° de facture cité dans le libellé différent de la facture du montant » est donc VRAIE. Le jeu TVA la reprend (compta/faits/ca3-entite.js:269) ; statut à prouver, TVA non comptée, aucun lien.
- Point 1 : la nouvelle raison n'est écrite que si le pool est vide ET qu'une facture datée au plus tard du débit a été ôtée par citeesAilleurs (compta/faits/achats-entite.js:197-205) ; toute somme trouvée contient alors une facture citée par un autre débit : texte vrai. Les factures citées sont exactement celles que le point fixe « aurait pu payer » (l.236-246, même filtre de date, même montant) retire de tout lien : aucune raison « lien à confirmer » ne cite une facture restée reliée.
- Aucun lien forcé, aucun statut ni montant changé, aucun 2e calcul (ca3 lit la colonne raison du classement), aucun document relu, aucune autre entité changée.

## MOYEN (1)
1. tests/fci-32-8.test.js:215 « CHELSY : classement identique hors version » : le test compare le classement à lui-même dans deux ordres ; il ne le compare pas à celui d'avant le lot. Ce qui prouve vraiment la non-régression est l'assertion entreeAchats(CHELSY) = null (seul chemin modifié). J'ai vérifié l'identité moi-même (base contre relu, sortie identique) : risque nul, mais le titre en dit plus que le test. À renforcer au prochain lot (instantané figé), pas bloquant.

## FAIBLE (5)
1. tests/fci-32-8.test.js:118-120 : la borne « juste en dessous » déborde dans le point fixe, pas dans la recherche sans exclusion ; le chemin « s2 = null → recherche trop longue » (achats-entite.js:203) n'est vrai qu'à la lecture. Le test 51t (inchangé, vert) prouve que la recherche n'est pas lancée sans facture ôtée.
2. tests/fci-32-8.test.js:162 : assertion presque toujours vraie (« ou » avec une condition déjà prouvée) ; sans effet.
3. tests/fci-32-8.test.js:212 : trois issues admises par un « ou » ; prouve seulement que le préfixe « débit non relié » n'est pas écrit.
4. compta/faits/achats-entite.js:151 : forme au singulier jamais coupée ; un n° très long ferait dépasser 300 caractères et le jeu TVA reprendrait le texte générique. Sans effet sur 2025.
5. Point 2 : la raison reprise ne nomme pas la facture du montant (la demande la cite) ; choix écrit dans la fiche, raison vraie. Fusion : la branche lot-fci-34-portefeuille-1 touche des tests de ce lot (clés de jeux) : si elle passe avant, fusion à refaire avec fiche élargie (M3 de l'avis).

## Critère 32 (feuille-de-route.md l.214, mot à mot)
« les 28 cases ont une valeur et un statut » : oui (essai : 4 × 7 cases, valeur et statut).
« chaque trimestre « à comparer : CA3 introuvable » » : NON au mot près. Les 4 trimestres sont « a-prouver » (ca3-entite.js:312 n'écrit « a-comparer : CA3 introuvable » que pour un trimestre sans ligne à prouver). Ce lot ne change rien ici ; si le fil de répartition admet « à prouver » à la place, à écrire.
« contrôle annuel calculé au centime … égal = prouvé, sinon l'écart est chiffré avec sa cause ligne par ligne ou « à prouver » » : écart chiffré, 55 causes ligne par ligne, chacune avec une raison ; ce lot retire les raisons fausses des points 1, 2 et 3 (7 lignes).
Reste, selon la demande elle-même : point 4, les 12 loyers gardent « bail en attente » alors que l'avenant signé a été retrouvé en archives (non rangé en base, attestation en base non utilisée par choix de config) ; « corrige » est fait: false. Si le fil de répartition tient cette raison pour fausse, la 32 n'est PAS cochable après la mise en ligne de ce lot ; il faut le rangement de l'avenant (ou l'accord de Franck sur l'attestation) et un lot suivant. Il faut aussi la preuve en ligne : classement en banque-entite-15 et TVA en ca3-entite-8 du même passage du robot, et la comparaison du jeu journal-fci.
Jugement : lot conforme à sa fiche et sans raison fausse ajoutée ; étape 32 pas encore cochable une fois en ligne (statut des trimestres au mot près, loyers du point 4).
