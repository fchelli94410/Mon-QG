Verdict : pro

Lot A26d (action 26, case 218) : loyers du bureau encaissés prouvés par le contrat de loyer de l'entité qui les paie, déjà rangé en faits (jeu « documents-chelsy-loyer ») ; la liasse ne demande plus la quote-part du bien sur une ligne rapprochée d'un compte de produit (classe 7).

Base : 76a28c5574ccd2b0fa07df447ae01fa5aa89abe2
Relu : bbc2728caa849d2d9769ad63278cc76652441f7a
Fiche de lancement : fc701d1281 (docs/lancements/LOT-A26d.json), avis avant code : a704aebe53abd39bc « non » (3 GRAVE), puis aee6484cb47ab163d « pro ».

Relecteur indépendant du code : af060b3af19376650 (relecture de fc701d12..bbc2728c, tests A26d 12/12 verts, aucun fichier de plus de 700 lignes, aucun montant réel dans le code ni les tests).

GRAVE : aucun.

MOYEN :
- config/classement.json:219 : loyer-fci sans lien « contrat » : ses lignes restent « à prouver » par le chemin des pièces (« aucune pièce rangée au montant ») et non avec la raison « contrat de loyer non rangé en faits ». Noté fait: false dans la fin (lot FCI à venir, fil FCI : aucun lecteur de l'attestation ou de l'avenant FCI010121).
- compta/preuves/contrat-loyer.js:50 : le débit inverse n'est cherché que dans les lignes de l'année ; un loyer de décembre rejeté en janvier N+1 resterait « reliee ». Noté en écart (lignes N+1 non chargées par recalculerLiens).

FAIBLE : contrat à prouver ou deux avenants donnent « jeu incomplet » (raison moins précise) ; les pièces d'un compte 7xx gardent la quote-part ; filtre des documents valides fait deux fois (_compta_contrats.js:31 et contrat-loyer.js:29) ; pas de test du remboursement au crédit d'un compte de charge ; section Avancement du plan à mettre à jour.
