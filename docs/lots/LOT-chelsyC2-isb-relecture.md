Verdict : pro

Lot chelsyC2-isb : impôt nul « établi » quand une borne haute du résultat fiscal est négative ou nulle (part fiscale imprimée en ligne 28 de la 2072 de chaque SCI, garde fermée, texte obligatoire « résultat fiscal exact à prouver »).

Base : de1711c1771fff8751e234f637f096733a2c0fbc
Relu : 51fd2f2c8dc0452005323f3a2e7064b3df07d7db (fusion de origin/main avec conflit dans config/lecteurs.json ; code du lot relu jusqu'à ca17799968955a2f657f67a7803a725dd3ed1c05)

Relecture 1 (agent Sonnet indépendant, sur le premier commit de code) : « non ». GRAVE : une valeur réelle de l'utilisateur dans le test de la ligne 28 (remplacée par des valeurs inventées). MOYEN : débit à prouver sur un compte de produit admis (refusé désormais), valeurs mobilières de placement mouvementées admises (refusées, CGI art. 209-0 A), lignes à prouver de bilan plus larges que le plan (justifié puis revalidé). FAIBLE : version du journal non contrôlée (contrôlée), impôt d'un jeu périmé encore affiché « établi » (remis à « à prouver »).

Relecture 2 (agent Sonnet indépendant, base..relu) : « pro », 0 GRAVE. Les cinq points de la relecture 1 sont corrigés. Débits de bilan admis : sûrs, une sortie ne crée pas de produit. Encaissements sur le compte courant d'une SCI réglée : sûrs avec le réglage actuel.

MOYEN reportés au lot suivant (aucun effet sur les données réelles de l'entité vérifiées en base le 22/12 : soldes de banque au 31/12 tous égaux, encaissements sur compte courant venant tous de la règle de remboursement) :
- is-bornes.js : limiter les encaissements admis sur compte courant de SCI aux remboursements, ou les ajouter à la borne ;
- is-bornes.js : exiger un solde de banque égal au 31/12 pour chaque compte (controles.ok reste vrai sans solde).
FAIBLE reportés : borne_rf et detail encore affichés sur un jeu périmé ; VERSION_JOURNAL inchangée ; sortie en 471 admise (limite à écrire) ; « cabinet non lu » si 352 ou 354 est illisible.

Relecture 3 (agent Sonnet indépendant, fusion 51fd2f2c8dc0452005323f3a2e7064b3df07d7db) : « pro », 0 GRAVE. Résolution du conflit : clé liasse-entite de main (juge-is-a3g) et sci-entite-v2 du lot, rien d'autre ; aucun changement venu de main dans les fichiers lus par les gardes de is-bornes.js ; tests ciblés verts.
