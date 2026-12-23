Verdict : pro
base : c2ff7ee6174909061a09af827e3904c7fefd5464
relu : 79170d09a369d1e992d8cc47b429bd96939bb58a

Relecteurs indépendants, 23/12/2026.

## 1re relecture (a3008b3bd49b04e10, sur 0f8d48fc928af08742f45f2fcd24688e817e88ed) : non, 1 GRAVE
- GRAVE : tests/lot4-agenda.test.js, empreinte attendue de api/home.js pas changée : corrigé.
- FAIBLE : le seuil de 10 % du capital pour les dividendes restait dans api/_dri3916.js : passé en config avec son texte (code de la sécurité sociale art. L136-3, II, cité par la notice 2041-DRI).
- FAIBLE : l'article du seuil de la 2033-E manquait : CGI art. 1586 ter ajouté.
- FAIBLES laissés, limites écrites dans la fiche de lancement : un petit taux en nombre nu sous un nom ordinaire n'est pas vu par le test ; deux règles lues au chargement (api/_perso.js, api/_lmnp.js) l'étaient déjà avant ce lot.
Valeurs, unités et sens des comparaisons : identiques avant et après. Aucun test retiré ni adouci.

## 2e relecture (afca9a8cff12f26bb, sur 79170d09a369d1e992d8cc47b429bd96939bb58a) : pro, 0 GRAVE, 0 MOYEN
Lot complet revu : valeurs, unités (euros ou centimes) et sens conservés pour le loueur professionnel, la CFE, la DAS2, l'IS, les nuits, les déficits sur dix ans, le plafond d'imputation, le mécénat, la part des personnes physiques, la TVA. Notice 2041-DRI lue. Légifrance non joignable.
- FAIBLE, défaut d'avant ce lot : public/lmnp.js:482 affiche « tes recettes prévues dépassent » sans condition.
- FAIBLE : formulairesRSI garde la date de sa première lecture (05/12) ; la notice lue le 23/12 est datée dans la source.
