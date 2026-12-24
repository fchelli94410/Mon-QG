Verdict : pro

Lot FCI-71f (étape 71, 24/12/2026) : code de lettrage = n° de la facture écrite en VE sur la jambe client des encaissements reliés qui la soldent, groupe tout ou rien (compta/faits/journal-entite.js › lettrerVentes, après relierReglements).

Base : 7d43366daf12fa1d2bb076eae6394d44ab861de2
Relu : 7d7017b9d04ffb0a5d99cba8db98fdd62d6a96c2

Avis avant code : agent a18940ffc34a8eeab, « pro » (MOYEN portés dans la fiche avant le code).
Relecture du code : agent a70ed39250784aa20, indépendant, lecture seule : 0 GRAVE, 0 MOYEN.
- Pas de faux lettrage : lignes encore reliées, au crédit, même tiers, sans code, total = TTC, aucun code identique déjà sur le compte et le tiers.
- Code = n° de la facture lue ; preuve = ligne de banque reliée ; rien déduit.
- Chelsy et location meublée inchangés (pas d'option ventes) ; journal.js non touché ; règle « groupe soldé » identique à forme-fec.js.
- FAIBLE gardés : lettrables.enc collé sur un tableau ; statut de la ligne VE non contrôlé (sans effet aujourd'hui) ; ligne reliée sous une autre règle ignorée (trop-perçu resté visible sans code) ; commentaire « tous les marquages » (virement interne après, autre compte) ; option annulation non testée par son chemin.

Essais : docs/essais/LOT-FCI-71f.json (base réelle lue : 4 factures soldées par 5 lignes reliées, 4 sans ligne reliée). Tests : 13 du lot, 1225 tests liés verts, eslint et tsc à 0.

Fusion de la recette (lot 66, ouverture lue) : conflit réglé à la main dans journal-entite.js (ca50fce79ca2721ee6ea30687ad78c445d0d11ab), relu à part par l'agent a590b4fe36abc5ca9, lecture seule : « pro », 0 GRAVE, 0 MOYEN : arguments des deux lots gardés (lue, avoirsOuverts, lettrables ; relierReglements avec reglementAmbigu puis lettrerVentes) ; ouverture lue sans effet sur le lettrage des encaissements. Essais refaits (code 7e3851fa). Tests : 13 du lot, 56 avec ceux du lot 66, 1257 tests liés verts.
