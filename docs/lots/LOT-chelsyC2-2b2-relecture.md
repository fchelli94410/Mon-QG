Verdict : pro

Base : 668d5119dc174b3af2ca2d913f66142649867f5f
Relu : 766db55e168ad7a7ab476527cfc85c24a7ade068

Lot Chelsy C2-2b2. api/_compta_liasse_entite.js › rangerLiasseEntite range le résultat de casesEntite en jeu « liasse-appli-<e> ». Le lot ajoute l'op POST liasseentite, réservée au robot « Journal de banque », et la ligne du robot dans compta/preuves/pieces-entite.mjs.
Plan : refaire-zero/chelsy/plan-c2-2b2.md, v2. La relecture 1 du plan a dit « non », la relecture 2 « pro ».

- Relecture 1 du code (agent af4d2abda28a05032, sur c6d2ff63) : « non ». GRAVE : aucun.
  MOYEN : ligne du robot testée seulement avec « oui / oui » ; compteurs de la réponse pas tous vérifiés.
  FAIBLE : plaquette à 2 documents remplie ; année inférieure à 2000 ; plaquette en erreur à ce passage.
  Tout est corrigé dans 766db55e.
- Relecture 2 du code (agent abf478244118848e6, sur 766db55e) : « pro ». GRAVE : aucun.
  - Code juste. Un seul calcul (casesEntite), rien de deviné.
  - Réponse et ligne du robot sans montant ni nom.
  - Op réservée au workflow du journal.
  - Ordre et codes de sortie conformes.
  - Entité sans réglage sautée.
  - Jeu stable et accepté par api/_faits.js avec 360 cases.
  4 trous de tests signalés : erreur d'une autre pièce, code final, erreur de la liasse sans chiffre, plaquette sans cases. Ils sont traités dans le sous-lot 2b2-2 (fiche LOT-chelsyC2-2b2t), relu à part.
  FAIBLE :
  - Les réserves d'une plaquette lue ne sont pas reprises dans la réponse (rangées dans le jeu).
  - controles et entite du contenu ne sont pas testés.
