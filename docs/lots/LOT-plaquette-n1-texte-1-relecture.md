Verdict : pro

Lot plaquette-n1-texte-1 (texte de la plaquette N-1 rangé une fois par le serveur sous texte-piece:<empreinte>, sorte liasse seulement, après l'écriture du jeu liasse).
Base : e093d4b870a37cd0f0ee9bec28e65d048dc1393e (fiche de lancement seule).
Relu : 522779591f357d722836415943040b4f36f847c8 (essais, sur le code 8450e93eed5866c3cacab1bc817f5bf1e73380cc).
Entre les deux : b1abc7b68bf4510157f0e36f9743c32b7f85ed31, fusion automatique de main (d8336d1c) juste après la fiche, sans conflit ni ajout propre.

1. Avant le code : avis « pro » du relecteur indépendant a8b19ee68c80e90c8 (chef de projet, lead développeur, expert-comptable), écrit dans « avis_avant_code » de la fiche de lancement ; remarques M1 à M5 intégrées en cas réels testables (cas 8, 10, 11, 12).
2. Relecture du code e093d4b8..8450e93e (relecteur indépendant a1b53d200dfbc53b9) : « pro », 0 GRAVE, 0 MOYEN. Aucun refus.
3. Écart à la fiche, accepté : api/_compta_journal_entite.js (hors « où » de la conception) : seul ajout du mot « export » devant textePlaquette, exigé par le test de bout en bout M3 ; comportement inchangé.
4. FAIBLE reportés au lot suivant :
   - export de textePlaquette hors « où » (comportement inchangé, exigé par M3) ;
   - unpdf relancé à chaque passage tant que le texte manque (scan, page sans vrai texte, base en panne), sans délai propre ; borné par MAX_PDF (3 Mo) et la durée maximale de la fonction (120 s) ;
   - compteurs textes* rendus au robot mais non écrits dans son journal (compta/preuves/pieces-entite.mjs:44), à faire au lot suivant ;
   - limite de reprise-n1 sur une page mixte texte/image (textePDF null) non aggravée par ce lot : rien n'est rangé, à prouver ;
   - un échec isolé d'un test d'écran (tests/ecarts-constates-ecran.test.js:325) au premier npm test ; vert relancé deux fois seul, et au second npm test complet.
5. Essais (docs/essais/LOT-plaquette-n1-texte-1.json, commit 52277959) : 12 cas réels, tous conformes ; tests/plaquette-n1-texte-1.test.js 11 réussis, 0 échec (cas 5 et 12 dans un même test) ; TZ=Europe/Paris. Dépôt public : données inventées, aucun SIREN, nom ni montant réel.
6. Aucun test existant changé ; aucune règle de config/decisions-compta.json touchée ; aucune bibliothèque ajoutée (unpdf déjà utilisé par api/_pj.js).
7. Contrôle en ligne : après l'envoi, passage « Journal de banque » de l'entité pour 2025 ; lecture seule par clé exacte texte-piece:c167269e% (complet true, tronque false), puis le jeu journal de l'entité pour 2025 : à-nouveaux et cases 2033-A 120 / 132 / 134 jugés sans la raison « texte … absent ou incomplet » ; résultat et IS inchangés ; si textePDF rend null sur la vraie plaquette : fait false avec la raison.
