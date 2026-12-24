Verdict : pro

Lot FCI-71f (étape 71, 24/12/2026) : code de lettrage = n° de la facture écrite en VE sur la jambe client des encaissements reliés qui la soldent, groupe tout ou rien (compta/faits/journal-entite.js › lettrerVentes, après relierReglements).

Base : 7d43366daf12fa1d2bb076eae6394d44ab861de2
Relu : 82a1bb43bc420b04199056a460e80cdeed077a1f

Avis avant code : agent a18940ffc34a8eeab, « pro » (MOYEN portés dans la fiche avant le code).
Relecture du code : agent a70ed39250784aa20, indépendant, lecture seule : 0 GRAVE, 0 MOYEN.
- Pas de faux lettrage : lignes encore reliées, au crédit, même tiers, sans code, total = TTC, aucun code identique déjà sur le compte et le tiers.
- Code = n° de la facture lue ; preuve = ligne de banque reliée ; rien déduit.
- Chelsy et location meublée inchangés (pas d'option ventes) ; journal.js non touché ; règle « groupe soldé » identique à forme-fec.js.
- FAIBLE gardés : lettrables.enc collé sur un tableau ; statut de la ligne VE non contrôlé (sans effet aujourd'hui) ; ligne reliée sous une autre règle ignorée (trop-perçu resté visible sans code) ; commentaire « tous les marquages » (virement interne après, autre compte) ; option annulation non testée par son chemin.

Essais : docs/essais/LOT-FCI-71f.json (base réelle lue : 4 factures soldées par 5 lignes reliées, 4 sans ligne reliée). Tests : 13 du lot, 1225 tests liés verts, eslint et tsc à 0.
