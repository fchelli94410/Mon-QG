Verdict : pro

Relecture du lot huit-regles-1 par un agent indépendant (a0b88033e5c6f4ca0), de aa8f236817e46f20b0e16146eb577ca75a65958a à 8b0878acea68ed6c73599677e7dcb890ec0e36ef.

GRAVE : aucun. MOYEN : aucun.

FAIBLE
- docs/lancements/MODELE.json:5 renvoie à « CLAUDE.md, lot 15a », mention disparue ; les champs sont maintenant dans « Un lot », point 5.
- tests/huit-regles.test.js:37 : CLAUDE.md compte 1 696 mots pour 1 700 ; la prochaine phrase rendra le test rouge.
- tests/huit-regles.test.js:7 : une puce « * Lot… », une ligne sans tiret ou une date 2026-12-28 passent encore.
- La fiche de lancement annonce un exemple changé ; il y en a deux, sur une seule ligne du journal. Acceptable : nombres inventés, sens gardé, dit dans les essais.

Vérifié
- 8 règles identiques au texte validé (diff). 52 anciennes consignes comparées à l'ancien et au nouveau texte : aucune consigne utile perdue.
- Plan avant et après, par programme : 304 lignes de journal, même ordre, une seule modifiée ; ailleurs, seules la tête, la règle 15, la condition de passage et la section D changent.
- Mutations dans une copie : phrase ajoutée sous les règles, priorité inversée ou ligne du journal retirée = test rouge.
- Fiche de lancement jamais changée ; essais : 8 cas mot pour mot, aucun code changé après eux ; fusion d'essai avec une autre branche : conflit visible.
- Rien de privé nouveau vu dans les textes ajoutés (journal non relu en entier). Tests isolés : 49 réussis, 0 échec. Suite complète non lancée par le relecteur.

## Premier avis : « non » (agent ac626689ba7ba1b4d, sur 65de01bc1a12b0f88ec732ec503bc64e69313896), corrigé
- GRAVE : un nombre décimal inventé de la ligne 18 du journal, refusé par le contrôle des montants.
- MOYEN : le test ne voyait ni une phrase ajoutée sous les règles, ni la phrase de priorité inversée ; définitions de `base` et `relu` perdues dans CLAUDE.md.
- FAIBLE : formes de lignes de journal non reconnues, seuil trop bas, « branche repartie de main » absent.
