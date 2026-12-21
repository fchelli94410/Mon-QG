Verdict : pro

Lot FCI-31d-2 : famille 12 (encaissements de ventes d'une entité) reliée aux factures émises contrôlées du jeu documents-<e>-ventes (lot 31d-1). Étape A : n° imprimé (motif fermé) + client imprimé en mots entiers + facture contrôlée unique datée au plus tard le jour de la ligne, Σ des lignes d'une facture ≤ TTC. Étape B : ligne sans n° reliée au reste dû exact de la seule facture du client déjà reliée par A, une seule ligne candidate. Indépendant de l'ordre des lignes ; aucun lien par le montant seul. Factures de l'exercice non soldées : liste « reste dû » (créance au 31/12 ou encaissement non relié, jamais tranché). Version banque-entite-6, compteur ventes_reliees.

Base : f08dc2e09823c0650017160cb33f83471e8cded3
Relu : 9db2e60cbf1f6a7eabe79e3e1888ff0c2e4e9a41

Relecture 1 (agent a4f1e05a6f955ba6b, Sonnet) : « pro », 0 GRAVE ; 163 tests verts (lots FCI, tva-ventes, valeurs-en-dur, IND1, vercel-embarque, journaux publics, garde-fous) ; essais de rupture : références SEPA, « F » collé, ordre B/A, autre exercice, partiel puis solde, deux lignes A dépassant le TTC, débit : conformes.

MOYEN reporté au lot suivant : client contenu dans le nom d'un autre client (« ALPHA » et « ALPHA SERVICES ») : en A, refuser quand le libellé contient aussi le nom plus long d'un autre client des factures (comme l'étape B), avec test.
FAIBLE reportés : « fact 2025 » lu comme n° (sans lien sans facture de ce n° et client imprimé) ; libellé de la raison « client non lu » à renommer « plusieurs clients imprimés » ; test d'un n° isolé dans une référence SEPA.

Essai local sur les 10 encaissements réels de l'exercice et les 13 factures rangées (hors dépôt) : 3 reliés (2 par n°, 1 par reste dû), 7 à prouver avec leur raison (sans n°, n° en double, n° sans facture lue, facture à prouver) ; 3 factures avec reste dû listées.
