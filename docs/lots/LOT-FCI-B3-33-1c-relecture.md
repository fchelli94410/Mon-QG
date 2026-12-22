Verdict : pro

Lot FCI-B3-33-1c (22/12/2026) : type de contrat imprimé (« contrat de retraite » / « contrat de prévoyance ») lu par le lecteur d'assureur (releve-assureur-v3, fait « type-contrat ») ; compte de la cotisation choisi par ce type pour une ligne de banque reliée à ce seul document (option compte_libelle.natures du journal), chargé par assureursDe.

Base : abd190c40fb0e14ecbb1564bf1607cf10eafa380
Relu : cdfa13bbe4743918934913f49b9a9366856a39ee

Relecture 1 (agent aec1e40188850245f, diff base..1813de9c1b887c00a4595560bd036b5e4e5cbbbc) : aucun GRAVE ; MOYEN : chargement des types sans test. FAIBLE : mention passe-partout d'un type dans un relevé de l'autre type ; type en position 0 perdu sans message ; nom + type différents = plusieurs comptes → attente (prudent) ; annuelsControles lu deux fois. Verdict : pro.
Relecture 2 (agent acdae4acc687ffef8, diff 1813de9c..relu) : MOYEN levé par le test 331c-6 (rangement → annuelsControles → clé au format du journal). FAIBLE : passage de assureurs à journalEntite sans test dédié. Verdict : pro.
npm test : 6 508 tests, 3 échecs d'environnement (pdfjs-dist absent du conteneur), repassés après npm install (17/17) ; tests du lot 6/6.
