Verdict : pro

Lot chelsyC2-2a2y (juge de la liasse IS : 2033-D cadres II déficits reportables, III divers, IV travailleurs indépendants, 19 cases ; feuille de route actions 38 et 79, lot C2).
Base : c0d99e71274c30523591d96da61183f68479485c
Relu : c2c105f0a127c72bd96eab04b26e1fe6efc48d6d

Relecture (agent a5e5356e120592011, sur c0d99e71..c2c105f0) : « pro », 0 GRAVE, 0 MOYEN. Sur le texte réel de la plaquette 2025 (hors dépôt) : 285 cases déjà jugées identiques, 19 nouvelles sans illisible, 0 contrôle faux, 0 erreur ; lecteurs LMNP inchangés ; aucun montant réel dans le diff. Aucune case non lue ne sort 0 (ancre absente ou double, montant orphelin, « 982 » mal placé : illisible) ; contrôles d'inégalité sans tolérance, case manquante = faux. 12 mutants sur 14 tués ; FAIBLE : 2 survivants quasi équivalents (ancre en double couverte par l'autre ancre), trois « 982 » sur une seule ligne non exclus (vérification de « bis » et « ter » en dessous), montant du bis imprimé à droite du 3e code lu comme le ter (limite écrite dans le code, aucune plaquette lue n'a de 982 non nul). Test de version passé de l'égalité à /^juge-is-a2/ dans x1 et x2 : justifié (y garde l'égalité exacte).
Tests : npm test complet sur le commit relu, eslint et tsc propres.
