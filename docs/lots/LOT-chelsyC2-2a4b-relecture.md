Verdict : pro

Lot chelsyC2-2a4b : branchement de la sorte « liasse » (plaquette IS du cabinet) : réglage config/journal-entites.json › pieces.CHELSY.liasse, plafond de 3 Mo par PDF renvoyé par le serveur (op piecesentite), robot « Journal de banque » avec la sorte liasse facultative.
Base : e9abfa496614743eab45e3ac63f745020ff6b232
Relu : e61e348594f410af827f892747d3e5d5c24ce72a

Plan refaire-zero/chelsy/plan-c2-2a4b.md relu « pro » (agent a2e407524d01f336d, 0 GRAVE, 0 MOYEN ; FAIBLE repris : tests du motif sur noms inventés, config injectable dans le robot, commentaires des sortes).
Relecture du code (agent aa0886588c41b1fdc) : « pro », 0 GRAVE, 0 MOYEN. Vérifié : tests chelsy et pieces-entite 123 réussis ; essai en mémoire sur la vraie plaquette (hors dépôt) : réponse 1,63 Mo, 1 pièce, 361 faits, 0 à prouver, 2e passage déjà rangé ; journal du robot en comptes seulement ; gl, dat, fac, not sans réglage restent une erreur ; aucune valeur réelle dans le dépôt.
FAIBLE gardés pour plus tard : le cas « petite pièce envoyée + grosse restante » n'est pas testé (le refus est placé avant tout ajout, lu dans le code) ; un PDF de plus de 3 Mo bloque toute la sorte (erreur visible) ; un second PDF « {an} - Bilan - … » donnerait un jeu « à prouver » (deux plaquettes), rien deviné.
