Verdict : pro

Relecture indépendante du lot A77lc, agent a52cb3ec49a2172a1, le 24/12/2026.
Base : 523f1a09098025f01f2c26564fb680db7748d86b
Relu : dc1623abe657d1a96e473ad63d29f96c7eb28578

GRAVE : aucun.

MOYEN
- api/_compta_journal_lmnp.js : aucun essai gardé ne passe par le branchement (« conciergerie: con.familles » retiré : 0 échec sur 9 fichiers). Pas grave : sans ce champ, aucune lettre, raison « factures de la conciergerie non lues ». L'essai jetable du relecteur sur le branchement entier donne 1 lettre, banque « reliée », charge d'achat « à prouver », deuxième passage sans réécriture. À ajouter au prochain lot.

FAIBLE
- tests/compta-lotA77lc.test.js, ligne découpée : « raison dite » au titre, non vérifiée ; ligne entière simulée au 467, alors que le vrai journal écrit les parts à part. Code lu : pas de lettre non plus.
- compta/preuves/lettrage-lmnp.js : sur un compte partagé avec une plateforme, une ligne de plateforme sans lettre recevrait la raison de la conciergerie.
- Paiement avant la facture : non essayé dans ce lot, présent dans A77L.

Vérifié : règle et code concordent ; aucun montant, compte ni solde modifié ; chemin des plateformes inchangé ; pas d'import circulaire, aucune lecture ajoutée ; aucune valeur privée.

Lancé (Europe/Paris), 0 échec : A77lc 8, A77lg 22, A77lk 21, A77ls 9, A77L 17, A26j5 17, A77d 64, A77n 18 et branchement 2, lot51e 10, A77g1 24.

Copie réelle : 11 factures, 11 groupes, 1 ligne sans lettre, 11 levées ; le lien y est refait par le montant seul, donc ne prouve pas le lien rendu en ligne.

Mutations : les 13 du registre vues ; les siennes, 6 sur 8 vues ; non vues : branchement, paiement antérieur à la facture.
