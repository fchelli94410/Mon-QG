Verdict : pro

Base : ddd12f66a7a379a56fae7fcad87bfa18981fa63a
Relu : e63061769953145484cbbf3435c932e403184072

# Relecture du lot SJ-2b (résultat final de la recherche des papiers rangé en base par le robot « Classement »)

Avis avant le code : a430d54509c89fbca (« non »), puis a39b216d595c26d48 (« pro »).

- a119f47d63043e197, lecture seule, sur 6187d7b : « pro ». Remarques corrigées dans c74111c (contradictions refusées, code de refus, tests).
- aadebc2259ab9726a, sur c74111c et e630617 : « pro », 1 FAIBLE corrigé ensuite dans 1b8225f (lot SJ-2c). Défaut trouvé par l'auteur et corrigé dans e630617 : la liste du juge des pièces était lue d'une façon que l'hébergeur n'embarque pas ; lecture en deux temps, et un test interdit la forme fautive partout.
- af263f2c318ef3af7 : verdict maintenu ; 1 FAIBLE : dans le test des réglages embarqués, une assertion de garde (nombre de fichiers) était restée en commentaire depuis 1b8225f ; remise dans 67ce9f5 (lot SJ-2c).
- Verdicts du juge des pièces, comptes et lignes de journal identiques à avant, plus une ligne.
