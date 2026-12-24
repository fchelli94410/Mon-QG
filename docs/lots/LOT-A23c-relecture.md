Verdict : pro
8cb128cfc25ea2d8fddee71bb6adada9b47a549c
6df9b66646b73b4cdb8c2c6b08cf0f16b0d3b77a

Lot A23c : aucun GRAVE restant, aucune valeur affichée déduite. Relecture en lecture seule : le dépôt n'a pas été modifié.

**Les trois GRAVE sont corrigés et couverts**
Sur une copie temporaire, j'ai remis chaque défaut un par un : à chaque fois, `tests/compta-lotA23c.test.js` échoue.
1. Compte à carte sans date d'achat lue : jamais couvert (`compta/preuves/acquisitions-fenetre.js:72`). Défaut remis : 2 tests rouges.
2. « …#0 » = ligne entière (`:64`). Défaut remis : 1 test rouge.
3. Lignes différentes du jeu « releves » : fenêtre non vérifiable (`:53-54`). Défaut remis : 1 test rouge.

**L'argument « sans jeu » tient**
- Sans jeu, jeu non complet ou sans compte, `relevesJusquau` rend null.
- `releves-incomplets` est alors posé globalement, repris dans les raisons de chaque achat, puis reposé par `paiementAchat`.
- En production, `fin-lmnp.js` passe toujours `preuves`, donc la date vient du même jeu.
- Des lignes null avec un jeu présent bloquent aussi.
- Le terrain passe bien par `fenetreAchat`.

**Autres points vérifiés**
- Fusion 77d02924 : par rapport à `git merge-tree`, seuls les marqueurs et le côté A23c des conflits sont retirés ; la version de main est gardée.
- a52a41e5 n'a qu'un parent : ce n'est pas un commit de fusion, malgré son titre.
- `node --test` sur A23c, A23d et A23b : 47 réussis, 0 échec. `npm test` complet non lancé.
- Je n'ai pas relu la base. Les « vrais cas » viennent de ton message.

**GRAVE** : 0.

**MOYEN**
- Couverture par compte et non par carte (`acquisitions-fenetre.js:66-72`), acceptée par la fiche. Avec deux cartes sur un même compte, un remboursement sur la carte la moins à jour pourrait ne pas être vu. Probabilité faible : en production, un seul compte a des parts.

**FAIBLE**
- Textes périmés, sans effet sur le calcul :
  - `config/fin-lmnp.json`, `completude.releves.regle`, dit encore « releves-incomplets reste posé sur les acquisitions, voulu », ce qui n'est plus vrai.
  - `acquisitions.regle` garde les anciennes phrases « 31/12 + fenetre_jours », avant la phrase A23c ajoutée à la fin.
  - `compta/preuves/acquisitions.js:61` (historique) et `:464-467` (doc des paramètres) disent encore « 31/12 + fenetre_jours ».
- Fait de gérant daté par son seul mois (`acquisitions-fenetre.js:40-41`) : borné au premier et au dernier jour du mois. La fiche, écrite avant A23d, disait « date illisible = raison gardée ». Le choix est prudent (fenêtre élargie), testé, et aucune date n'est affichée comme lue.
- GRAVE 3 testé sur `fenetreAchat` seul, pas de bout en bout par `acquisitionsLmnp`.
- `banqueDuJeu` compare des sommes : deux lignes manquantes qui se compensent passeraient. Probabilité très faible, le lecteur des relevés contrôlant les lignes en amont.
- `completude.version` non changée : connu et laissé, la signature inclut la config.

Rien à mémoriser.

---
Relectures précédentes de ce lot (comptes rendus de l'auteur, pas du relecteur) : a0032c848e4272dc3 « non » (GRAVE carte sans date d'achat, corrigé 8da2124a) ; a78009cd0ffd4f897 « non » (GRAVE « #0 », corrigé 0452298f) ; a0f70dd262e601d3f « pro » (version d'avant la fusion) ; puis, sur cette version fusionnée, a36618cfb6482ee7e « non » (GRAVE lignes différentes du jeu « releves », corrigé 6df9b666) ; rapport ci-dessus : a74ad23e1370e4d34, relecteur neuf.
