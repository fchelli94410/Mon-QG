Verdict : pro

Base : 8cb128cfc25ea2d8fddee71bb6adada9b47a549c
Relu : c89f1c0cd1fc1499ec50af77bdef745ae9bea967

Relecture indépendante du lot A77e (expert-comptable et développeur). 0 GRAVE, 0 MOYEN restant (le MOYEN précédent est levé), 4 FAIBLE.

## Ce qui a été vérifié

- `TZ=Europe/Paris node --test tests/compta-lotA77e.test.js` : 4 réussis, 0 échec. Avec `tests/compta-lotA63a.test.js` : 53 réussis, 0 échec. `npm test` complet non lancé par le relecteur.
- `git diff 6439d58b..c89f1c0c` : un seul fichier, `tests/compta-lotA77e.test.js` (10 lignes ajoutées). Aucun code de l'appli changé depuis la première relecture.
- Code : seule la longueur minimale passe de 4 à 3 chiffres (`compta/preuves/fec-comptes.js:39` et `:53`). Côté cabinet, `compta/preuves/ligne-fec.js` reste juge (texte, chiffres ASCII, classes 1 à 7). Aucune ligne mal lue nouvellement acceptée trouvée.
- Rapprochement à tort : avec l'appli à `401000` et le cabinet à `401`, même montant et même date, deux comptes séparés, chacun en écart. Le code est juste, et c'est maintenant testé.
- À-nouveaux à 3 chiffres : `aNouveauxDuFec`, `journal.js` et `journal-lmnp.js` acceptent déjà 3 chiffres ; la chaîne est cohérente (constat de la première relecture, code inchangé).
- Changement de `tests/compta-lotA63a.test.js:170` (« 606 » devient « 60 ») : déclaré dans la fiche, justifié.
- Aucun montant réel ni nom dans le code, les tests ou la fiche (montants des tests inventés).

## GRAVE

Aucun.

## MOYEN

Aucun restant.

1. LEVÉ. Manquait : la preuve qu'un compte `401` du cabinet n'est jamais rapproché du `401000` de l'appli (cas réel 1 de la fiche). Le commit c89f1c0c ajoute le test « jamais rapprochés, deux comptes en écart » : `401` et `401000` présents tous deux, `etat` « ecart » chacun, soldes d'écart opposés. Mutations essayées sur une copie dans /tmp, dépôt inchangé :
   - compte `401000` de l'appli ramené sur `401` : le nouveau test échoue (52 réussis, 1 échec) ;
   - clé de rapprochement sans les trois zéros finaux : le nouveau test échoue (ainsi que le test des à-nouveaux).

## FAIBLE

1. `tests/compta-lotA77e.test.js:43` (cas 6, exploitant) : seule la présence de `108` est vérifiée, ni celle de `108000` à côté, ni l'écart. Le comportement est juste (sonde de la première relecture : les deux en écart).
2. `compta/preuves/fec-comptes.js:163` (cas 4) : « correspondance refusée sous 4 chiffres » n'est testé par aucun test avec 3 chiffres. Vérifié à nouveau : une mutation en `\d{3,}` laisse les 53 tests verts.
3. `compta/preuves/fec-comptes.js:11` : `VERSION_FEC_COMPTES` reste `fec-comptes-2` alors que la règle de lecture change. Sans effet sur le rangement, car l'empreinte `calcul` contient aussi le résultat (`api/_compta_journal_lmnp.js`, fonction `finir`).
4. `compta/preuves/fec-comptes.js:39` : côté appli, un compte à 3 chiffres de classe 0, 8 ou 9 passe (déjà le cas avant à 4 chiffres). Le cas 5 de la fiche n'est tenu que côté cabinet ; le journal de l'appli vient de la configuration et d'à-nouveaux limités aux classes 1 à 7.

## À savoir pour le contrôle en ligne

Le compte fournisseur à 3 chiffres du cabinet apparaîtra en écart face au compte à 6 chiffres de l'appli, si l'appli en a un. C'est voulu par la fiche : aucune correspondance n'est possible vers un compte à 3 chiffres, seule une cause écrite peut l'expliquer.
