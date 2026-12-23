Verdict : pro

base : 7296ed9f3046f3ae14385de48b2d90ea5ca9da02
relu : c6bc07eb1c74cff0e173646133ffa924ccf73fa4

Trois relecteurs indépendants à la suite (23/12/2026), en lecture seule.

1re relecture (commit 96151b72, 20 changements volontaires du code, 15 vus par les essais) : pro, aucun GRAVE. MOYEN : les deux endroits d'origine d'un document commun n'étaient pas essayés. FAIBLE : colonnes renommées et identifiant qui n'est pas un fichier non essayés. Corrigé : essais 74b-10 à 74b-12, chacun échoue quand on retire la protection visée.

2e relecture (commit b2b4e69f) : pro, aucun GRAVE, MOYEN ni FAIBLE nouveau.

3e relecture (commit relu ci-dessus : un essai de plus, 74b-13, original modifié) : pro ; 34 essais sur 34.

FAIBLE, laissés
- api/_compta_archive.js : l'oubli d'une liste ratée n'est pas essayé ; l'effet serait un passage rouge, jamais un faux vert.
- La lecture des fins de passage porte sur toutes les années ; plafond de 50 000 lignes, erreur rouge au-delà.
- Un original redéposé dont le jeu n'écrit que la fiche, sans identifiant, reste « introuvable » : rouge, à traiter alors.
- Fichier Office déjà copié sous son extension par le lot 74a : sans objet, les 219 copies du premier passage sont des PDF.
