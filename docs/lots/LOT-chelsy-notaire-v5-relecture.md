Verdict : pro

Lot chelsy-notaire-v5, relecture indépendante du code.
Base : 78fe8c1a4557eeaddf6e3ac0db542678ed938253
Relu : 32be50a755df2c0f86b4bb531e4111f9db2b7760

Relecture 1 (agent aba0fdf99cbfaa04c, sur 06777f8b) : « non », 1 GRAVE. La case 2033-B 330 refusait le motif « notaire » (config/liasse-dependances.json), d'où une 330 nulle et une preuve fausse dans les essais. Corrigé : motif ajouté, essai par casesEntite (panne vérifiée : sans le motif l'essai échoue). MOYEN de cette relecture écrits comme limites dans la raison de la ligne 678 : frais antérieurs sans contrôle de nature ; absence au FEC N-1 vue par compte, libellé et montants exacts.

Relecture 2 (agent aec1e37e3c3ea81a6, relecteur neuf, sur 32be50a7) : « pro », 0 GRAVE. Les trois corrections du lot v4 mis de côté sont vérifiées : cause 635400 seulement si cabinet − appli = somme gardée au centime (journal-entite.js:833-835) ; frais ou versement d'un tiers daté avant le 01/01 de N-1 refusé (journal-entite.js:479) ; cause 467000 signée, appli = −solde imprimé, grand livre nul. Case 330 et borne de l'impôt par le seul calcul reintegrationNotaire ; FCI inchangé ; données d'essai inventées.

MOYEN reportés (lot suivant) :
1. journal-entite.js:446 : somme gardée nulle = 467 « prouvé » sans passer les frais ni comparer le solde imprimé (branche d'avant le lot) : exiger solde imprimé nul et aucun frais, sinon fraisNotaire.
2. journal-entite.js:474 et 510 : ligne 678 « prouvée » sans contrôle de nature ; versement d'un tiers remboursé sans le mot de restitution : faux 678 et 455 gonflé (330 neutralise l'impôt, pas le résultat comptable). Exclure les débits qui visent un tiers, ou 678 « à prouver » si un versement de tiers existe.
FAIBLE reportés : somme gardée calculée deux fois (445 et 502) ; textes périmés config/tableau-pro.json:14-15 et tests/chelsy37e-notaire.test.js:3 ; nom de l'expert « E-notaire-v4 » contre « E-notaire-v4b » (config/decisions-compta.json:501).

Élargissement (fusion de origin/recette, a48d86f7, essais 421eccc47022cd56b0894af4def1434d79d1a1eb) : relu « pro » par l'agent a53e3282b95c344cb, neuf. Seul conflit : config/decisions-compta.json, deux choix ajoutés en fin de liste (chelsy-notaire-frais et lmnp-extourne-charges-a-payer), gardés l'un après l'autre, identiques à leurs parents ; JSON valide, aucun identifiant en double ; remerge-diff : aucun autre fichier différent de la fusion automatique ; tests/compta-lot51e.test.js et tests/chelsy-notaire-v5.test.js : 33 réussis, 0 échec.
Relu (élargi) : 421eccc47022cd56b0894af4def1434d79d1a1eb
