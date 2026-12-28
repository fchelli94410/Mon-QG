Verdict : pro

Lot achats-decembre-carte-1 (étape 77, lot A : achats de carte datés de décembre et débités en janvier, branchés dans le journal LMNP).

- base : d5b98a89a977c8ea06d7ed89c6d0b8c40b30edcf
- relu : 8ea272dd52bf03e5eef57894b50f421a3b28c7f6

Trois relectures indépendantes, en lecture seule, par des agents qui n'ont pas écrit le code.

## Relecture 1 (agent a09ecc3dd3a7b3471, base..5323489b9b8538f907e2ac52b66d090d4036285a) : pro, 0 GRAVE

Contrôlé conforme : lignes de janvier = toutes les lignes LMNP lues par lignesDuJournal (jusqu'au 31/03 de an+1, version du lecteur filtrée en base) ; id de ligne « banque|empreinte|rang » égal à cleLigne (compta/faits/classement.js) ; compte suivi lu dans le jeu « releves » ; pièces du seul domaine LMNP de an et an+1 ; liens hors forme = veille inconnue ; janvier pas fini à l'heure de Paris = rien lu ; lecture ratée = rien écrit ; empreintes relues avant l'écriture (veilleInchangee) ; « à prouver » en attente sans montant mesuré, validable faux ; « à écrire », « non lus », « factures non payées » bloquants ; MOYEN 1 et 2 de veille-cloture-3 corrigés ; aucune donnée réelle ; fichiers sous 700 lignes ; essais recalibrés non affaiblis ; panne de tests/regles-choix.json vue.

- MOYEN 1 : facture déjà payée par un gérant (lien à ligne null, champ gerant) sortait « à écrire ». Corrigé en afd501dfe3ee7e036d21994f16cfb72ccac02c14 (champ gardé par api/_compta_veille.js, « pièce reliée à un autre paiement » dans compta/preuves/veille-cloture.js, essai « cas 6 »).
- MOYEN 2 : essai « pas d'écran » comparé au dossier de travail. Corrigé en afd501df (bornes figées du lot).
- FAIBLE (laissés, dits dans la fiche de fin) : contrôle des relevés de février-mars trop large (veille « inconnu » possible, sans danger) ; dette déjà écrite non reliée à sa ligne ; sens « non-lu » de la dette de carte ; preuves de certains essais minces ; pas de contrôle croisé état de la liste / code ; lectures en double avant l'écriture.

## Relecture 2 (agent acae066b1ec62ddf5, sur d7aeda0e272cebe7f7fe2637de2085c4db8b10b5) : pro, 0 GRAVE

Les deux MOYEN réglés, mutations vérifiées (les nouveaux essais échouent sur l'ancien code). Nouveau MOYEN : l'essai « pas d'écran » échouait sur une copie git courte (robot de nuit, fetch-depth 50). Corrigé en 8f0f02dbfc231f71a2aeb6b78be13141448a605d : essai sauté et dit si la copie est courte, jugé sinon.

## Relecture 3 (agent a1d40deb3cf98baf1, d7aeda0e..8ea272dd) : pro, 0 GRAVE, 0 MOYEN

Copie complète 21/21, clone de profondeur 3 20 réussis et 1 sauté avec message ; la recette (fetch-depth 0) juge la limite ; aucune page public/*.html changée sur base..8ea272dd. FAIBLE : borne de fin de l'essai fixée à afd501df ; si la recette perdait sa copie complète, l'essai serait sauté.
