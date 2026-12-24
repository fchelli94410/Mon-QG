Verdict : pro

Lot FCI-71i (étape 71, 24/12/2026) : date de pièce du FEC lue sur le papier rangé, jamais la date d'écriture tenue pour lue. Elle est posée écriture par écriture dans compta/faits/journal-entite.js pour la TVA à l'encaissement (date de la facture retrouvée par sa clé), l'affectation (date de l'AG lue, égale à la date d'écriture), la quote-part de SCI (PV lu à deux, citation contrôlée sur le texte du PDF), le notaire (date du dernier relevé lu), les intérêts courus imprimés (arrêtés au 31/12 contrôlés) et le 408 ou les factures non parvenues (factures lues par programme seulement ; un même identifiant porté deux fois : aucune date). L'extourne est une pièce interne (natures_pieces des entrées FCI et CHELSY).

Base : 2de0ccaf448fedb21c92ac570caf79fccd58e5d9
Relu : f679f4a33430c74135dbfa29491d901c756131bd

Avis avant code : 1er avis agent a0a8d0869c1a322a5 « non » (lot découpé en 71i et 71j) ; 2e avis agent ae792787ba4270768 « pro ».
Relecture du code : agent a6fa8c706fdbc03d0, indépendant, lecture seule, jusqu'à bf4a2762 : 0 GRAVE, « pro ». MOYEN : la fiche annonçait une passe finale alors que la date est posée écriture par écriture (même résultat, écrit dans la fiche de fin) ; test d'empreinte de la location meublée absent (empreinte calculée dans les essais : cfgFormeLmnp et config.lmnp identiques avant et après) ; test de la forme avec la config réelle ajouté (71i-7).
Relecture du complément (tests, essais) : agent a3dff3dfa1a6a093d : 71i-7 échoue sans natures_pieces (vérifié en le cassant), données inventées, essais cohérents ; « pro ».
FAIBLE gardés : commentaire « LMNP seulement » de forme-fec.js:10 périmé (lot 71j) ; date du notaire = dernier relevé pour tous les frais (limite écrite) ; test de date d'AG impossible peut-être couvert en amont.
