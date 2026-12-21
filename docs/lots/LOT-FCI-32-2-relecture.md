Verdict : pro

Lot FCI-32-2 : 7e case « paiement » des CA3 recalculées (compta/faits/ca3-entite.js, ca3-entite-2) : débit de famille 5 imprimant la référence « TVA1-MMAAAA-3310CA3 » (motif en config entites.FCI.tva.motifPaiement, sans chiffre réel), rattaché à un trimestre seulement si la périodicité de l'exercice est lue ; montant payé = nette due au centime, « a-comparer » au plus (CA3 déposée non lue, arrondi non sourcé) ; un débit rattaché garde sa clé dans les preuves même « à prouver ». Sans périodicité lue (FCI 2025) : aucun débit rattaché, débits listés « debits_3310ca3_non_attribues ». Déductible « à prouver » tant que les OD « TVA sur frais » et « régul » du cabinet ne sont pas lues (config odCabinet, action 78a), raison aussi sur la nette due et le total. Journal du robot : statuts comptés et nombre de débits non attribués, sans montant.

Base : 99eb768fcab77299e25aa0f6c9c49bee09b1d962
Relu : 3fefef003868b4b9293e141096c7b74dc3079866

Relectures : 1 « non » (prélèvement réel dans un test, retiré par réécriture du commit avant tout envoi ; débit rattaché perdu ; texte de règle ; paiement « prouvé » par la seule banque), 2 « pro », 0 GRAVE. FAIBLE : le « fini quand » du plan nomme « paiements_lus », le code « debits_3310ca3_non_attribues » (section case 7 du plan).
