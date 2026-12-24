Verdict : pro

Lot chelsy-an-controle-1 : à-nouveaux du journal (après renommage) comparés au bilan 2033-A de la plaquette N-1, rien corrigé.
Base : c92645703e81aa54ac0a525be47c1e4806db3a54
Relu : bc812b1837325761c47b4799db3361104f72c09c

Relecture 1 (agent a1553bfd09f66d0c8, sur 35ba836f) : « non ». GRAVE : journal validé, le contrôle recalculé était rendu sans être rangé. Corrigé en 9371f129 (contrôle du jeu validé, drapeau controleNonRefait, ligne « non refait », pas de rouge) avec test. MOYEN : panne de la plaquette N-1 une année sans contrôle = avertissement ; passage depuis la base qui attend la plaquette N-1 : test jeuxAttendus.
Relecture 2 (agent a55a6a7da4d81bb9f, neuf, sur tout c9264570..9371f129) : « pro », 0 GRAVE.
MOYEN reporté : api/_compta_journal_entite.js, lecture faits.jeuActif(liasse-<e>, N-1) non protégée : un jeu introuvable fait remonter l erreur au lieu de lue=false (même fragilité que les autres lectures de la fonction) ; à faire dans un lot suivant (.catch(jeuPerdu)).
FAIBLE reportés : rangerPieces écrit déjà un ::error:: quand la plaquette N-1 est en panne, même sans contrôle ; cas 6 vrai par construction, la vraie preuve est l essai en ligne ; plaquette N-1 rangée pour rien les années d ouverture (déjà rangé).
Essais : commit bc812b1837325761c47b4799db3361104f72c09c (docs/essais seul, aucun code) posé sur le code relu 9371f12920ce7110fb9dbf855c0d02cd15ce4ce7 ; relu élargi à ce commit.
Avant le code : avis a701600c158fad995 « non », puis a42cdf0c2ef21ca45 « pro » sur la fiche v2.
