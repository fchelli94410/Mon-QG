Verdict : pro

Lot 19 (étape 5, liens pièce ↔ banque, joindre-5). Base : 31daf9c3b934a10bf49a6a00cf5a30153b35929c. Relu : 62da5d879e1a001de469dd3bb171feb54dcf8e06.

Objet : (1) config/classement.json › libellesVendeurs (EDF = « Electricité De France » sur le relevé) ; (2) règle « prelevement » : date et montant de prélèvement imprimés sur la pièce, gardés par noter_pieces seulement s'ils sont écrits près d'un mot de prélèvement dans le texte gardé ; lien à la ligne du vendeur à ce montant entre −2 et +4 jours, si aucune autre pièce (écartées comprises) ne vise cette ligne.

Relectures indépendantes (agents qui n'ont pas écrit le code) :
1. a849f002384b7a40b : « non ». GRAVE : une pièce à date de prélèvement sans ligne retombait en règle unique vers une ligne lointaine (cas Box Essai B → 10/04). MOYEN : date ou montant trouvés n'importe où dans le texte (date de facture, dernier paiement). MINEUR : concurrence sans les pièces écartées ; alias à sens unique ; JSDoc. Corrigé (62da5d8) : pièce sans sa ligne jamais reliée ailleurs, raison dite, voisines au même montant « ambigu » ; mot de prélèvement exigé à 80 caractères ; concurrence sur toutes les pièces ; « EDF » et « Electricité de France » = un seul vendeur ; 4 tests ajoutés.
2. a3e05f62f2ed0e6e6 : « pro », 0 GRAVE. MOYEN : une pièce prélevée après la fin des relevés bloque son groupe (perte de liens, jamais un faux lien). MINEUR : « débit » de « très haut débit » ; dates en lettres et montants ≥ 1 000 € non retrouvés (moins de liens) ; JSDoc des champs ; alias à plusieurs mots ; deux prélèvements dans un même texte (le lien exige toujours la ligne au centime dans la fenêtre). Laissés pour un lot suivant, sans risque de faux lien.

Tests : tests/compta-lot19.test.js (12 tests écrits avant le code puis complétés), lots 17-18 et compta-base : 127/127 sur les fichiers touchés.
