Verdict : pro

Lot chelsyC2-2b3b-1 : lignes du don (2033-B 330), de la réduction mécénat et des produits d'impôt (350) des corrections fiscales ; cases 330 et 350 toujours à prouver et sans montant (montant : lot 2b3b-2).

Base : 07d445681fd50b11206285ce92664cc8b0956a7d
Relu : aaee441d8cf9c1dad51258590751b84a43c2c640

Deux relectures indépendantes (agents Sonnet, lecture seule, mutations sous /tmp).

Relecture 1 (sur 7d94c373) : pro, 0 GRAVE. MOYEN : la source du choix chelsy-don-reintegre citait une référence Légifrance non tracée dans le dépôt : réduite à « CGI art. 238 bis, 8 » (corrigé). FAIBLE corrigés : tests du débit nul, des deux conditions « plusieurs reçus » isolées, d'une entité sans SCI ni don avec produit d'impôt (branche serveur) ; commentaire périmé de liasse-entite.

Relecture 2 (lot entier jusqu'à aaee441d) : pro, 0 GRAVE. Vérifié : une ligne sans montant reste null, jamais 0 ; cases 330 et 350 appli null, a-prouver ; sans SCI, don ni produit d'impôt pas de clé corrections ; compatibilité 2b3a ; tsc 0 erreur ; texte de l'article 238 bis, 8 et BOFiP BOI-BIC-RICI-20-30-10-20 confirmés par le relecteur. MOYEN : choix chelsy-produit-impot absent : volontaire, reporté au lot C2-3 (relecture du plan 2b3b-1, FAIBLE : ne pas le créer avant le calcul de l'IS). FAIBLE reportés à 2b3b-2 : aucun test d'un compte 695 à solde nul (mutation > 0 en >= 0 survivante) ; un journal rangé avant ce lot n'a pas le code cas (ligne don nulle avec une autre raison jusqu'au recalcul du journal, sans effet sur un montant).
