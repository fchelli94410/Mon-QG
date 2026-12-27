Verdict : pro

Lot plaquette-n1-texte-2 (texte de la plaquette N-1 lu par textePDFSansScan : une page de moins de 40 lettres est acceptée seulement si elle ne porte que des opérations de texte et d'état ; textePDF inchangé pour les autres appelants ; compteurs textes* écrits au journal du robot).
Base : c2ee1d8600bccfd168e84c8116e464ad16914f4a (fiche de lancement seule).
Relu : b07c55909052dbd5df84622bc2db4ade7205b381 (essais, sur le code 7fa132a72b8877cf7e5f82ec914c4bdc3899a3b4).

1. Avant le code : avis « pro » d'un relecteur indépendant (chef de projet, lead développeur, expert-comptable), écrit dans « avis_avant_code » de la fiche de lancement ; remarques M1 (liste fermée d'opérations de texte et d'état), M2 (stopAtErrors: true) et M3 (getOperatorList pour les pages courtes seulement) intégrées en cas réels testables ; F1 à F3 traités (police Type 3 refusée, doc détruit après lecture, non-régression de textePDF).
2. Relecture 1 du code (relecteur indépendant a8a14a53b0b2504f7) : « pro », 0 GRAVE, 1 MOYEN, 3 FAIBLE.
   - M1 : une page de 0 lettre venue d'un flux abîmé que pdf.js ne signale pas (FlateDecode tronqué, /Contents absent ou vers un objet inexistant) était acceptée comme page blanche. Corrigé en 7fa132a7 : toute page de 0 lettre est refusée (null, à prouver) ; test « cas 15 bis ».
   - F2 à F4 (FAIBLE), corrigés en 7fa132a7 : F2 ligne du compte des lettres remise à l'identique ; F3 OPS_TEXTE_ETAT n'expose plus le Set (objet figé, has seul ; test « F1 ») ; F4 commentaire de rangerTextesPlaquette à jour.
3. Relecture 2 du code c2ee1d86..7fa132a7 (relecteur indépendant af0d1ac02923d8528) : « pro », 0 GRAVE, 0 MOYEN. Aucun refus.
4. Écart à la fiche, accepté : règle plus stricte que la fiche. Page entièrement blanche : refusée (la fiche l'acceptait), raison relecture 1 M1 ; page de chiffres seuls (0 lettre) : refusée aussi. Effet : jamais un faux « repris » ; au pire « à prouver ». Le cas 5 des essais est noté « conforme » false pour cette raison.
5. Limites (FAIBLE, écrites) :
   - /Contents en tableau en partie abîmé : la page partielle peut être acceptée si elle garde 40 lettres ou plus, comme textePDF avant ce lot (non aggravé) ;
   - images répétées ou groupées par l'optimiseur de pdf.js (Repeat, Group) : testées sur la fonction de jugement (opsTexteEtEtat) seulement, pas sur un PDF fabriqué ;
   - libération mémoire (destroy du document après lecture) : sans test propre ;
   - une page de 40 lettres ou plus en partie vectorisée reste acceptée comme aujourd'hui (contrôle en ligne case par case).
6. Essais (docs/essais/LOT-plaquette-n1-texte-2.json, commit b07c5590) : 16 cas réels, 15 conformes, cas 5 plus strict (voir point 4) ; tests/plaquette-n1-texte-2.test.js et tests/plaquette-n1-texte-1.test.js : 29 réussis, 0 échec ; TZ=Europe/Paris. Dépôt public : données inventées, aucun SIREN, nom de personne ni montant réel.
7. Essai local sur la vraie plaquette (hors dépôt, rien écrit) : 31 pages rangeables par textePDFSansScan, page la plus courte 13 lettres.
8. Tests changés : tests/plaquette-n1-texte-1.test.js, cas 5/12 (la page piège porte désormais une image ; la même page sans image est acceptée ; page de chiffres seuls refusée) et lecteur par défaut des tests = textePDFSansScan, comme le code. Aucun test retiré. Aucune règle de config/decisions-compta.json touchée ; aucune bibliothèque ajoutée.
9. Contrôle en ligne : après l'envoi, passage « Journal de banque » de CHELSY pour 2025 ; journal du robot « textes 1 » ; lecture seule par clé exacte texte-piece:c167269e% (complet true, tronque false) ; à-nouveaux et cases 2033-A 120 / 132 / 134 jugés sans « texte … absent ou incomplet », chaque case « reprise » égale à la plaquette approuvée ; FCI inchangée ; résultat et IS inchangés.
