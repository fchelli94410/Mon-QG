Verdict : pro

Lot FCI-71e (étape 71, 24/12/2026) : libellé d'un compte de l'appli renuméroté = libellé FEC N-1 du compte repris sous ce numéro (jamais une reprise sous le même numéro), sinon libellé au grand livre du compte de correspondance ; jamais avec des alternatives ; dit libelle-correspondance ; alertes libelles-differents et libelle-partage ; version forme-fec-6.

Base : 21c0e663c60568039738aa4bb0e726a477accbf0
Relu : 806bf563ce86ecbdba666066685c40e4a71491f1

## Première relecture (agent a9f39a207f8930316, de la base à 5c3521baa3fd376dd051b383a2d477a0c641e042) : non
- GRAVE : la location meublée remplit reprise à l'identique { n: n } pour des comptes dont le libellé chez le cabinet peut désigner autre chose ; le lot l'empruntait, et le test LMNP ne le voyait pas (FEC N-1 sans libellé). Corrigé (45aaa64f) : reprise sous le même numéro jamais source de libellé ; test LMNP renforcé (FEC N-1 avec libellé), tests de reprise seule et de deux reprises dont une lue ; les deux tests échouent sur la version d'avant.

## Deuxième relecture (agent af7099a0e3870f349, neuf, de la base à 806bf563ce86ecbdba666066685c40e4a71491f1) : pro, 0 GRAVE, 0 MOYEN
- Correction vérifiée (LMNP inchangée, « libelle-a-verifier ») ; sens des tables conforme à journal-entite.js ; config réelle : alternatives Chelsy restent à vérifier ; prototypes ; fiche commitée seule avant le code ; 66 tests verts ; aucune donnée privée.
- FAIBLE gardés : deux reprises comparées sans normalisation (plus prudent) ; doublon du grand livre ignoré quand un libellé N-1 existe ; accents non testés ; paires de correspondance sans alternatives supposées être des équivalences : relire en ligne 627800→627500, 613200→613000, 767100→767300.

Essais : docs/essais/LOT-FCI-71e.json (code 45aaa64f2a38425449f196ec06ac17b8688406bc). Tests : tests/fci-71e-renumerotes.test.js, 1 012 tests liés verts.
