Verdict : pro

Lot ouverture-lmnp-1 (étape 66b, 24/12/2026) : à-nouveaux LMNP de la clé d'ouverture rangée en base à partir de la première année réglée.

Base : 4a2aee11863f1c0ef0de5f1629a26b0ef583217a
Relu : 1a7a53c4491f32c62adf056b3e8241d75d4171bc

Deux relectures indépendantes (agents sonnet neufs, lecture seule), rapports recopiés tels quels ci-dessous.

## Relecture 1 (agent ade9142649cf0a861), base 4a2aee11863f1c0ef0de5f1629a26b0ef583217a .. 0ae7af501ac3687321f8628a9023cebdb466ca18

Verdict : pro
Base : 4a2aee11863f1c0ef0de5f1629a26b0ef583217a
Relu : 0ae7af501ac3687321f8628a9023cebdb466ca18

**GRAVE** : aucun.
- Aucune valeur déduite, et aucune donnée de l'utilisateur ajoutée dans le code.
- Le chemin 2025 (avant `premiereAnnee`) est inchangé à la lecture du code : mêmes retours d'`aNouveaux`, sans lecture de la clé ni champ nouveau sous `sources`.
- Un arrêt remplace les trois clés.
- La clé est relue avant l'écriture.

**MOYEN**
1. `tests/compta-lotA77d.test.js:576` et `api/_compta_journal_lmnp.js:131` : le cas 4 (408 dans la clé, FEC égal, extourne écrite) n'est prouvé par rien. En remplaçant `faits: egal ? fs : null` par `faits: null`, tout A77d reste vert, et A77g1 passe par le chemin FEC (`premiereAnnee: 9999`). Le cas 1 n'a pas de 408. L'essai « Couvert par la règle d'égalité » dit donc trop. Ma sonde, sur une copie dans /tmp, montre que le code est juste (une extourne écrite, aucune cause). Il faut ajouter ce test.
2. Cas de la fiche sans test propre sur le chemin clé :
   - clé avec 512, 58 ou 471 ;
   - compte d'immobilisation absent de la clé ;
   - FEC de N-1 illisible (ma sonde : « absent », cause dite, aucun arrêt).

   Les essais s'appuient sur « code non touché ».

**FAIBLE**
- `api/_compta_journal_lmnp.js:129` : la recopie champ par champ jette `resultat_exercice` si une clé future le porte. `odAffectation` lit `resultat_n1`, donc rien n'est faux aujourd'hui, mais le lot de marquage devra revenir ici.
- `api/_compta_journal_lmnp.js:131` et la ligne `finir({ journal … ouverture: { jeu: ouv.jeu …` : en chemin clé, `journal.ouverture.jeu` et `sources.fec_precedent` désignent le FEC de N-1, qui n'est plus la source des à-nouveaux. `ouverture.controle` vient toujours de la liasse.
- `api/_compta_fec_forme.js:135` : « fec-avant-change » ne signale plus le cas où les à-nouveaux viennent de la clé et où le FEC de N-1 en diffère.
- `ouvertureInchangee` : une base muette à la relecture donne « entrees-changees » au lieu de « lecture-ratee ». Rien n'est écrit.
- Les arrêts « ouverture-illisible », « ouverture-en-erreur » et « reglage-illisible » ne sont pas testés de bout en bout, seulement leur présence dans `ARRETS`. Le test d'arrêt part d'une base sans ancien journal, donc il ne montre pas le remplacement.
- Les essais sur la clé réelle (cas 2) n'ont exercé que `lireOuverture`, pas le journal. « L'écriture AN = les 41 lignes » reste à vérifier en ligne ; le cas 1 le dit.

**Tests** : j'ai lancé les fichiers touchés, les quatre demandés et ceux liés au journal. Le seul échec vu est « rubriques : fin d'année… » (`tests/journal-validable.test.js`), annoncé comme hors lot. Je n'ai pas lancé `npm test` en entier.

Je n'ai rien modifié, commité ni envoyé dans le dépôt, et je n'ai pas revérifié la clé réelle en base.

## Relecture 2 (agent a9a56221c58a07d25), complément 0ae7af50 .. 1a7a53c4491f32c62adf056b3e8241d75d4171bc (test du cas 4 et essais refaits)

Verdict : pro
base : 0ae7af501ac3687321f8628a9023cebdb466ca18
relu : 1a7a53c4491f32c62adf056b3e8241d75d4171bc
(dernier commit touchant du code : 21c39a5d, le test seul)

**GRAVE** : aucun.

**MOYEN** : aucun. Celui du premier relecteur (cas 4 sans test) est levé.

**Vérifié**
- `git diff 0ae7af50..HEAD` ne touche que `tests/compta-lotA77d.test.js` (ajout seul) et `docs/essais/LOT-ouverture-lmnp-1.json`. Aucun code hors tests n'a changé.
- La commande demandée donne 8 tests, 8 réussis, 0 échec.
- Sur une copie dans /tmp (supprimée ensuite), avec `faits: null` à la place de `egal ? fs : null` (`api/_compta_journal_lmnp.js:131`), seul le test « cas 4 » échoue : 0 extourne au lieu d'une.
- Avec `faits: fs` (égalité ignorée), c'est le test « cas 8 » qui échoue. Les deux sens sont donc couverts.
- « FEC illisible » (`tests/compta-lotA77d.test.js:645-649`, nombre de lignes faux) : « absent », aucune extourne, cause `fec-precedent-absent`, calcul ok, écriture AN égale aux comptes de la clé.
- Essais : les textes changés correspondent au test. Les deux cas non testés sur le chemin clé sont désormais dits « Non testé ».

**FAIBLE**
- `docs/essais/LOT-ouverture-lmnp-1.json`, cas 2 : la lecture de la clé réelle par un « script hors dépôt » n'a pas pu être vérifiée (aucun service extérieur).

Je n'ai lancé que les tests « ouverture-lmnp-1 », pas `npm test`.
