Verdict : pro

Lot chelsyC2-2c1 : cases 2033-C cadres I et II (immobilisations, amortissements) et 2033-D cadre I-A (provisions) calculées depuis le journal de l'entité : début = à-nouveaux lus sur les écritures d'origine « ouverture », augmentations / diminutions = débits / crédits de l'année, fin = solde ; centimes par api/_liasse_is.js › centimesAnnexes (source unique ; sorties en euros de liasseIS inchangées pour les autres entités), arrondiEuro ; totaux 490-496, 570-576, 680-686 au graphe des dépendances. Garde-fous : compte de classe 2 sans ligne du tableau, 269 / 279, 232 / 237 (toutes sources), virement de poste à poste ou contre-passation, extourne, ouverture absente ; contamination par la balance, les statuts du journal, comptes_a_prouver et alternatives.

Base : 18b049c16a724df1684680c5d47ef6e240938fd6
Relu : 87e9ff3fc7c5f19e8c774baf5bf60dc742073025

Plan : refaire-zero/chelsy/plan-c2-2c1.md v2 (relecture 1 « non », relecture 2 « pro »).

Relecture 1 du code (sur 719d89eb) : non. GRAVE corrigé : un compte de classe 2 sans ligne du tableau ne contaminait rien (totaux justes à 0) ; MOYEN corrigé : garde-fous 232 / 237 et 269 / 279 lus sur toutes les sources ; tests ajoutés.
Relecture 2 (lot entier jusqu'à 87e9ff3f) : pro, 0 GRAVE, 0 MOYEN ; liasseIS identique à l'ancienne version sur vingt mille balances aléatoires ; contamination vérifiée pour les comptes de classe 2 hors ligne et les provisions. FAIBLE reporté : virement ou contre-passation passés en deux écritures distinctes (sans source d'extourne) non détectés (limite écrite au plan).
