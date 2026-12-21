Verdict : pro

Lot chelsyC2-1 (liste commune des cases de la liasse IS, feuille de route actions 34 et 38, lot C2).
Base : 275473ad957c886053b9235888172820aa217f70
Relu : 1fac44db048e7a6c90c9e28fd6c161a6b1252663
Relecteur : agent relecteur indépendant a18646bfee1d2396a (modèle Sonnet), lecture seule ; codes comparés au formulaire DGFiP 2026 imprimé (pdftotext -bbox, positions des cases).

GRAVE : aucune.
- Codes, formulaires et libellés conformes ; pas d'inversion de colonnes (2033-B 352 bénéfice / 354 déficit ; 2033-C I 400 début ; 2033-D I-A début, dotations, reprises, fin ; 982 bis montant transféré, 982 ter nombre d'opérations).
- Aucun oubli ; exclusions justes : 239 et 302 sont des numéros d'article, 863 est absente du formulaire 2026.
- 2065 cadre C : 23 identifiants, couverture complète, aucun code imprimé.
- Compteur : case sans statut = sans raison ; statut hors liste refusé ; aucune valeur propre à une société.

MOYEN (reportés au lot C2-2, qui est relu) :
- tests/liasse-cases.test.js C2-1-3 trop faible : figer le compte par formulaire et cadre (58, 79, 93, 74, 33, 23 ; 360) et quelques libellés.
- compta/faits/liasse-cases.js : statut non pris dans une liste fermée (une faute de frappe se perd).
- 2033-E 020, 024, 160, 186 et 2065 C4-outremer : case à cocher ou date ; à marquer comme telles.
- 2033-B 342 et 350 : libellés non imprimés ; à confirmer sur la notice avant comparaison (compta/preuves/liasse.js range « divers à déduire » sous 342, la plaquette imprime ce total sur 350).

FAIBLE : noms de sociétés dans un commentaire et _source (pas dans les données) ; vercel.json includeFiles à compléter quand une API lira la liste ; minimum non comparé à une constante ; espaces dans les codes non normalisés.
Test « même liste pour toutes les sociétés » : à écrire dans le lot qui la lit (C2-2 ou action 34), pas GRAVE pour ce lot qui ne fait que la créer.
