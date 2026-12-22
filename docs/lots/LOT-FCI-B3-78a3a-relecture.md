Verdict : pro

Lot FCI-B3-78a-3a (22/12/2026) : écritures de ventes de l'appli (journal VE) depuis les factures émises lues et contrôlées : 411 auxiliaire du client TTC / 706 du client HT / TVA en attente d'encaissement 445863 (CGI art. 269-2-c, compte lu au grand livre du cabinet) ; rattachement à la date de facture dit comme approximation (CGI art. 38-2 bis) ; facture à prouver, client non relié, jeu absent, manques du jeu, aucune facture, à-nouveau 418 : statuts « à prouver », jamais d'omission silencieuse.

Base : 8d717cb8bdc3cd045b6aa7060a6f887ae05d70f6
Relu : bff64ef6ba2c9250ac9f52458b5cd16169174719

Plan : /mnt/project-files/refaire-zero/fci/plan-B3-78a3.md v2 (relecture 1 « non », relecture 2 « pro » : agents abb2d07d63da05335, a7df270cd03a94c37).
Relecture du code 1 (agent ac8f9b8e8fa19284e, Sonnet) : « non » (GRAVE : à-nouveau 418 sans statut ; MOYEN : code auxiliaire du cabinet, version sans date d'un n°). Corrigés au commit bff64ef6.
Relecture du code 2 (agent ad6b08e8d1207ca70, Sonnet) sur tout le lot : « pro », 0 GRAVE, 0 MOYEN. FAIBLE reportés à 78a-3b : facture datée hors exercice écartée sans statut ; alias ajouté sans test banque dédié ; blocage « version sans date » non appliqué au lettrage de la banque.

Tests : tests/fci-b3-78a3a.test.js 10/10 ; npm test complet 6177 réussis, 0 échec ; tsc 0 erreur. Données inventées seulement.
