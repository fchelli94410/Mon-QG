Verdict : pro

Lot FCI-32-od-3. Base e08a1e56b41446a7365efd3247c89961103b7c57, dernier commit relu 1e3832ba70e23a77fac278d2637da75f2937f652.
Relecteurs indépendants : agent af0f68d66eae9aba2 (e08a1e56b41446a7365efd3247c89961103b7c57..7e361abe2990b20f156af7bf003e5577be791f47) et agent aee287de3f2ea3769 (7e361abe2990b20f156af7bf003e5577be791f47..1e3832ba70e23a77fac278d2637da75f2937f652). Aucun n'est l'auteur. 0 GRAVE.

## 1. Relecture de e08a1e56..7e361abe (agent af0f68d66eae9aba2) : « Verdict : pro »

Lot FCI-32-od-3 : 0 GRAVE, 1 MOYEN, 4 FAIBLE. Relecture en lecture seule ; essais dans /tmp/rv32od/, aucun fichier du dépôt modifié.

Vérifié :
- Les 7 tests demandés : 101 réussis, 0 échec.
- Statuts identiques à la version 4 : ancien calcul (ca3-entite.js au commit de base) et nouveau calcul tournés côte à côte sur 12 000 cas tirés au hasard (grand livre absent, « non-lu », en doute ou lu, réglage OD actif ou non, relevés complets ou non). 0 différence sur tout ce que rend le calcul, sauf les textes de raison et le nouveau bloc comparaison_cabinet. Aucune valeur, aucun statut de case, total ou contrôle annuel ne change : quand le réglage est actif, il y a toujours au moins un texte de raison OD par trimestre (texte a, b ou c).
- Le test OD3-1 compare bien à une copie fidèle : l'entrée du test recalculée avec le code de la version 4 (ancienne clé odCabinet) donne exactement l'instantané STATUTS_V4 (tests/fci-32-od-3.test.js:40).
- tests/classement-provisoire.test.js n'est pas affaibli : mêmes assertions, seules les deux clés attendues changent ; le code du commit de base avec la nouvelle config donne exactement les nouvelles clés (l'empreinte du classement porte sur toute la config de l'entité).
- Effet en ligne : au prochain passage du classement FCI, chaque exercice est réécrit sous une nouvelle clé (contenu identique hormis config_sha) et le jeu de TVA ca3-entite-5 est recalculé dans le même appel. Rien ne bloque d'ici là (le contrôle « classement-perime » de api/_compta_journal_lmnp.js:261 ne concerne que LMNP). Un passage complet du classement FCI est nécessaire pour voir la comparaison en ligne, comme au lot FCI-32-achats-2.
- Unités : montants du grand livre en centimes, comme les cases de l'appli (concorde avec l'essai réel, 3 paiements appariés sur 3).
- Pièges tentés sans faute : aucun montant par différence (somme null sans ligne, écart null avec la raison « aucune ligne au cabinet ») ; AN et DK exclus avant la recherche de la liquidation ; régularisations regroupées par date et pièce, à part ; un paiement CA ne sert qu'une fois, rejet au crédit dit à part, aucun paiement dans l'écart du trimestre de sa date ; panne de lecture = exception, jeu précédent actif ; plusieurs grands livres = « doute » sans montant ; autre version du lecteur = « non lu » ; textes a, b, c justes par trimestre, sur le total et dans le contrôle annuel.
- Dépôt public : aucun montant réel ni nom de société dans le diff ; l'essai réel ne donne que des nombres de pièces.

MOYEN
1. compta/faits/ca3-entite.js:288 : le texte de secours TEXTES_OD_DEFAUT.sansRegul, exporté, contient le prénom du propriétaire. Interdit dans le code ; le test T13 ne le voit pas (il ne lit que api/). À neutraliser (« décision du propriétaire »). — Corrigé au commit 30f23fa2, relu en partie 2.

FAIBLE
2. compta/faits/ca3-entite.js:386 : un paiement peut être apparié à la liquidation d'un trimestre lui-même « à prouver » (ligne non classée, écritures incomplètes) sans le dire.
3. tests/fci-32-od-3.test.js:40 : OD3-1 ne vérifie les statuts que sur une seule entrée ; la preuve large est l'essai différentiel du relecteur, hors dépôt.
4. tests/fci-32-od-3.test.js:26 : les n° de pièce inventés reprennent la forme exacte de la numérotation du cabinet (ni montant ni nom).
5. Pièce de liquidation passée après la fin du trimestre : rattachée au trimestre de sa date, les deux trimestres deviennent « à prouver » (non trouvée / en double), sans faux montant ; non dit dans les limites de la fiche.

Rapport : relecture indépendante de e08a1e56b41446a7365efd3247c89961103b7c57 à 7e361abe2990b20f156af7bf003e5577be791f47 (code e42e8d33, puis essais). Le lot lit au grand livre du cabinet la pièce de liquidation de TVA de chaque trimestre, reconnue par un segment exact du n° de pièce après exclusion des journaux AN et DK, les autres OD de TVA et les paiements du journal CA, et compare le tout à la part lue de l'appli dans un bloc comparaison_cabinet, sans jamais reprendre un montant du cabinet dans une case ou un total. L'essai différentiel contre la version 4 (12 000 cas) montre valeurs et statuts strictement identiques ; seuls les textes de raison changent (a, b ou c). Le changement des clés de classement vient de la config seule et demande un passage complet du classement FCI. Ni valeur déduite, ni double compte, ni donnée réelle.

## 2. Relecture de 7e361abe..1e3832ba (agent aee287de3f2ea3769) : « Verdict : pro »

Relu en lecture seule ; /tmp/a32b resté propre, essai de l'ancien texte dans une copie /tmp/rv32n.
- Seul ce texte change : TEXTES_OD_DEFAUT.sansRegul (compta/faits/ca3-entite.js:288), « décision du propriétaire ». Texte de secours utilisé seulement si la config ne donne pas le sien ({ ...TEXTES_OD_DEFAUT, ...tvaCfg.odCabinetTextes }). Statuts et montants identiques. Dans tests/fci-32-od-3.test.js, seule la constante d'entrée TEXTES change ; aucune assertion retirée ni affaiblie.
- Le test bloque : avec l'ancien texte remis, tests/fci-32-od-3-sans-nom.test.js échoue (pass 0, fail 1) ; avec le nouveau, il passe.
- Tests : fci-32-od-3 et fci-32-od-3-sans-nom : 22/22 ; six fichiers du lot : 84/84 ; valeurs-en-dur, autre-personne, config : 15 réussis, 0 échec, 1 sauté (déjà sauté avant : clé QG_CLE_DONNEES_TEST absente du poste).
- Essais : « code » = 30f23fa22707dfcac10130437043f754667b181f, dernier commit de code (entre 30f23fa2 et 1e3832ba seul le fichier d'essais change).
- Rien de réel ajouté au dépôt public.

Remarques (aucune grave)
1. Le nouveau test ne vérifie en pratique que le prénom en dur : les clés cherchées dans config/perso.json (prenom, nom, proprietaire, titulaire) n'y existent pas.
2. Le texte affiché aux vraies données ne change pas : config/classement-entites.json (l. 741) donne son propre texte, qui passe devant le texte de secours ; conforme à la règle (le texte propre à la personne vit dans config/).
3. La fiche de lancement cite encore l'ancien texte c) ; elle ne change plus une fois commitée.

Rapport : relecture indépendante, en lecture seule, du lot FCI-32-od-3, base e08a1e56b41446a7365efd3247c89961103b7c57, fin 1e3832ba70e23a77fac278d2637da75f2937f652. La partie 7e361abe2990b20f156af7bf003e5577be791f47..1e3832ba70e23a77fac278d2637da75f2937f652 (commits 30f23fa2 et 1e3832ba) est relue ici ; la partie e08a1e56..7e361abe a été relue par af0f68d66eae9aba2, « pro ». Seul le texte de secours change ; le nouveau test échoue avec l'ancien texte ; aucun test affaibli ; aucune donnée réelle nouvelle.
