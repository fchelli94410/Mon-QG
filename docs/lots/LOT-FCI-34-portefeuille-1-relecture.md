Verdict : pro

Lot FCI-34-portefeuille-1, relecture indépendante en lecture seule (29/12/2026). Le relecteur n'a écrit ni la fiche, ni le code, ni aucun avis sur la règle.

- base = da3b420b397ef9afddd03e3bdf6a5d009f97ae00
- relu = 68303f8f80e2c30315edcf60abee1989de081aa4

Relu : tout `git diff base..relu` (31 fichiers). Aussi : la fiche de lancement (cas, pièges, pannes, avis M1 à M6), le fichier d'essais, scripts/controle-lot.mjs et la section lot 15a de CLAUDE.md. Hors dépôt : l'avis de règle « non », les textes officiels recopiés et le compte rendu de l'essai réel. Aucune lecture en base n'a été nécessaire.

## Essais lancés

- `node --test` sur ces fichiers : fci-34-portefeuille, compta-lot51e (qui rejoue les pannes de regles-choix.json), forme-journaux, fci-b3-78a*, fci-78a5a, fci31*, grand-livre-entite-1, causes-prets-1, classement-provisoire, chelsy-*, fci-34-*, regles-reglages-valeurs, journal-*, huit-jours.
  - Résultat : 1110 essais, 1106 réussis, 1 échec.
  - Le seul échec est C122 (huit-jours). Il échoue aussi sur la base, extraite par git archive dans /tmp/l34p-base : défaut qui existait avant le lot.
- Empreintes figées de causes-prets-1 : je les ai recontrôlées. Sur une copie de relu remise à « journal-4 », l'ancien fichier de test de la base passe (17 sur 17). Seule la version du moteur a donc changé.
- `node scripts/controle-lot.mjs --fiche docs/lancements/LOT-FCI-34-portefeuille-1.json` : « Fiche de lancement complète ».
- La fiche a été commitée seule (18384524, un seul fichier). Elle n'est plus modifiée ensuite : `git log 18384524..relu` sur la fiche ne rend rien. Aucune fusion dans base..relu.

## Points GRAVE de la consigne, vérifiés un par un : aucun

- **Règle active sans L123-12 : non.** La garde est dans compta/faits/journal-entite.js:1218-1219. Le passage est « non vérifié (à recopier) » : le réglage n'a donc aucun effet. Les jambes du compte titres restent à prouver avec la raison « texte L123-12 à recopier ». Prouvé par PF-26, qui lit la config réelle, et par l'essai réel A (aucune ligne levée).
- **Relevé mal relié accepté : non.** Le type de contrat et le titulaire imprimés sont comparés au réglage (journal-entite.js:1220-1231). Un réglage illisible ou un nom écrit en dur donne « rattachement illisible » (PF-25).
- **Deuxième calcul de position : non.** clotureTitres reprend inv.plusValueAppli.paires, c'est-à-dire pairesCessions (inventaire-entite.js:349). Il ne regarde que les dates des opérations appariées. Aucune quantité ni position n'est calculée.
- **Document relu hors du module unique : non.** Le relevé n'est lu que par portefeuilleControle et annuelDuJeu, dans api/_compta_faits_documents.js. Le journal ne reçoit que des faits déjà rangés. PF-8 le vérifie par recherche dans le code.
- **Montant changé : non.** PF-9, PF-15 et PF-26 vérifient que les montants sont identiques. Aucune écriture n'est ajoutée.
- **Case « juste » : aucune.** Le nouveau statut « clôture des titres » cite le compte titres. La liasse s'en sert seulement pour ajouter une raison à des cases déjà à prouver (liasse-entite.js:304-307).
- **Comportement changé pour une autre entité : non.** PF-21 le montre. Les essais Chelsy, grand-livre et causes-prets sont identiques, seule la version change.
- **Données sensibles dans l'arbre à relu : aucune.**
  - Ni n° de compte, ni empreinte, ni montant réel, ni nom de personne. Les valeurs de test sont inventées.
  - L'empreinte du commit 39049532 (compte_sha256) est absente de l'arbre final : `git grep` à relu ne rend rien.
  - Le titulaire est lu par référence à config/fci.json, qui contient déjà le sigle de la société.
- **Pannes de la fiche : toutes vont vers « à prouver » avec leur raison.**
  - Réponse illisible : PF-2.
  - Service saturé : PF-6 et PF-11.
  - Donnée absente : PF-11 et PF-12.

## MOYEN

1. **La garde ne vérifie pas le verdict de la règle.** compta/faits/journal-entite.js:1218 teste seulement que passage_l123_12 est rempli. Si quelqu'un recopie L123-12 sans nouvel avis, le réglage prend effet alors que le verdict est encore vide. Or la fiche (M5 du plan) et l'avis de règle exigent un « pro » d'un expert indépendant. Le modèle à suivre est don-fait.js:148 (`c.verdict === 'pro'`). À corriger au plus tard dans le lot qui recopiera L123-12.
2. **Le réglage « cloture » est posé, contrairement à la condition de la fiche.** La fiche (textes_officiels.condition) et l'avis de règle G1 demandaient de ne pas le poser avant la recopie des quatre textes (config/journal-entites.json, FCI › od.inventaire.titres.cloture). Il n'y a aucun effet, grâce à la garde. Mais la raison des 25 jambes change de texte. La fin doit le dire, avec `fait: false` pour les points 2 et 4 de la demande et pour la preuve 4.
3. **Le cas réel 1 est marqué « conforme » dans les essais.** docs/essais/LOT-FCI-34-portefeuille-1.json:7 dit `conforme: true`. Pourtant, à relu, la position n'est pas prouvée : elle ne l'est qu'en mémoire, avec un texte L123-12 rempli à la main. Il faut « non conforme, condition L123-12 » dans la fin.
4. **Le cas 15 de la fiche dit « ni le n° ni le nom gardés ».** Or le titulaire imprimé est rangé dans le fait « contrat » (compta/faits/releve-portefeuille.js:102), et les essais (l.78) disent « conforme ». Ce changement vient de M1 de l'avis de règle, mais il faut l'écrire comme un écart à la fiche, pas comme conforme.
5. **Un comportement est annoncé dans les essais sans aucun test.** Les essais (l.58) citent PF-17 pour « deux paires le même jour : à prouver, méthode de sortie ». PF-17 ne teste pas ce cas : il ne teste qu'une seule paire achetée et vendue le même jour. Le code le fait bien (journal-entite.js:1256), mais l'essai annoncé n'existe pas.
6. **Limite du rattachement non écrite dans la règle.** Sans le n°, deux comptes-titres du même titulaire et du même type de contrat ne sont pas distingués. config/decisions-compta.json (règle fci-titres-cloture-releve) ne le dit pas. Seul le compte rendu hors dépôt le dit. À écrire dans le texte de la règle et à soumettre au nouvel avis de règle.
7. **La ligne d'avancement annonce un effet faux.** docs/PLAN-RECONSTRUCTION-AVANCEMENT.md:355 annonce « 140 → 115 lignes à prouver (25 jambes levées) ». À relu, le code n'a aucun effet : 140 → 140. À corriger.

## FAIBLE

- tests/regles-choix.json:1123 : la liste non_couvert parle encore du « type de contrat et empreinte du n° lus ». Or l'empreinte a été retirée.
- journal-entite.js:1256 : une vente et l'achat suivant faits le même jour comptent comme un chevauchement, donc « à prouver ». C'est prudent, et le cas réel n'est pas touché.
- journal-entite.js:1240 : la chaîne des soldes des relevés espèces n'est pas rejugée ici. Elle est seulement citée, avec renvoi à releves.js.
- journal-entite.js:1260 : seul le compte titres du réglage est regardé dans les à-nouveaux. Un à-nouveau tiré du FEC sous un autre numéro ne serait pas vu. Le contrôle du solde nul compense en partie.
- tests/fci-34-portefeuille.test.js, PF-8 : la recherche porte seulement sur la chaîne 'releve-portefeuille'.
- docs/INDEX-FICHIERS.md:216 : le titulaire lu n'est pas mentionné.
- C122 (tests/huit-jours.test.js) échoue sur la base comme sur relu : défaut antérieur au lot.
