Verdict : pro

Lot FCI-B3-34-4 : un fichier hors motif du dossier des rapports des conventions, nommé d'un type de la liste fermée « autresPieces » (Jugement, Kbis, Statuts, nom daté et suffixé de l'entité), est signalé « autre » avec sa raison et ne compte plus dans horsControle ; tout autre hors motif bloque toujours les liens par nom. Garde du code : un nom qui dit « rapp » ou « conv » n'est jamais « autre ».

Base : 4d8ad8a0fed821b1109ffe5ba5738c5c733615d5
Relu : 154576ae6bb53ca002489f58292452caa2af3975

Relectures avant code : liste des cas v1 « non » (frontière du type, garde rapport/convention, compteurs), v2 « pro ».
Relecture du code 1 « pro » à 4587dd37afd6975d439240900dc5c5997aac6ec5 (aucun GRAVE ; MOYEN : test 344-9 sans comportement ; FAIBLE : garde abrégée, données de test). Correctif relu « pro » (154576ae).
Tests : tests/fci-b3-344.test.js (13 cas dont pièges), npm test complet 0 échec.
Reportés (FAIBLE) : le retour « réglage illisible » de listerDocuments n'est testé que par autresDe ; un rapport abrégé sans « rapp » ni « conv » nommé d'un type de la liste passerait (le nom fait foi, contenu non lu) ; faux refus possibles (« Statuts convocation »).
