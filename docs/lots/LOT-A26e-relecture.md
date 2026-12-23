Verdict : pro

Lot A26e (action 16) : le lecteur des relevés BRED lit le poste annexe (livret) ; une opération du poste principal appariée à UNE opération du livret (même référence après « Virement », même date, montant opposé, unique des deux côtés, nom du livret lu) reçoit « [poste annexe : <livret>] | » en tête du libellé, classée « interne » par la règle dédiée placée en premier ; le juge des virements internes ne lui cherche pas d'autre jambe. VERSION_LECTEUR releves-3.

Base : abfd5b0e6cee6be6643dfbf5ddce0056fd964dca
Relu : 55a96003cb16f6403dd8b4df51924eb81a0b3e6b
Fiche de lancement : 6c92d55b (avis avant code a3d0d0b2aa64deef1 « non », puis a1c7a642ac915988d « pro »).

Relecture du code adf01154f907948a2 (6c92d55b..51e29875) : GRAVE aucun ; MOYEN : pied de page après « Solde précédent » pris pour le nom du livret, nom non oublié en fin de livret, en-tête répété sans nom réimprimé = mention perdue (prudent). FAIBLE : plusieurs livrets et sauts de page peu testés, règle sans « comptes », config/classement.json déjà au-delà de 700 lignes (configuration, hors critère code).
Correctif b34da3b0 relu par a8c06a2a624ea0399 : les deux premiers MOYEN réglés, rien d'autre ne change ; 8 tests sur 8. GRAVE aucun.

Vrai relevé BRED n° 7 (texte layout, non copié) : 3 opérations marquées (12/06 deux, 15/06 une), 9 inchangées, jugerReleve sans écart.

Note du 23/12 : commits réécrits avant tout envoi pour retirer des fiches les montants réels (dépôt public) ; code identique octet pour octet : 6c92d55b → 8652aa6e, 51e29875 → 198d36e4, b34da3b0 → 0eb774fe (relu).

Élargissement du 23/12 (fusion de origin/recette en conflit sur compta/preuves/releves.js avec le lot 53-format-releve) : résolution relue par aba7257e148455ca4, « pro » (rien perdu des deux côtés, marque du poste annexe pour les seuls relevés BRED, formats décrits inchangés, releves-3 gardée ; tests 45/45). Code relu avant la fusion : 0eb774fed7e9c68bda434e03a9e0e9e45f1c4e7b.
