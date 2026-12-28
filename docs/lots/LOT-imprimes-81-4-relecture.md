Verdict : pro

Relecture indépendante, en lecture seule, du lot imprimes-81-4 par l'agent a20bfbfef053f834b.
Base : 00bdd385d67bcc572a76e78f703c47dd375afbb8
Dernier commit relu : 881299303ce2862534a4121ed28d3a6679ba0121
Commits relus : c7ddfa07 (code) et 88129930 (essais).

Aucun point GRAVE.

Ce qui a été lancé et vu
- python3 -I controle-cases.py : « TOUT ÉGAL ». 2044 : 373/373, codes 64/64 ; 2033-F : 87/87, codes 6/6 ; 2033-G : 83/83, code 1/1 ; 2065-bis : 87/87 ; empreintes des PDF égales.
- node --test tests/imprimes-81.test.js tests/imprimes-2026.test.js tests/mesures-2026.test.js : 22 réussis, 0 échec.
- Essais de casse : script sans ses 2 exceptions → « ÉCARTS » (G +1 en trop, J −2 manquent) ; exceptions déjà écrites dans la fiche de lancement (00bdd385) ; mesure brute antérieure (reperes-81-mesures.txt) avec les mêmes comptes : repère non adapté après coup ; faux PDF « Imprime 2086 » rangé → « PDF non téléchargé alors que le PDF est rangé » puis « ÉCARTS ».
- Comparaison aux images des PDF (100 et 200 dpi) : 2044 ligne 115 sans case ; colonne « Total des lignes » p.3 seulement E, K, F, G, H, I ; tableau 450 = 33 − 3 barrées = 30 ; pages 1 et 4 conformes (100 = 4, 110 = 30, 111 à 114 = 7, 400 = 16, 410 = 9, 460 = 6) ; 2033-G bloc 10 sans « Commune », « Voie » au lieu de « Dénomination » ; 2033-F 901 à 906 et « Tire (2) » ; 2065-bis cadre H = 54, cadre G case b sans côté droit, cadre J 2 cellules sans saisie ; 2065 page 1 sans champ de formulaire, « impossible » fondé.
- Tests non affaiblis (IMP-1 et IMP-2 étendus, IMP-3 avec essai de forme trop large ; e65-oublis exige le renvoi vers une entrée rangée).
- Aucun « en attente » sur un imprimé dont le PDF est rangé ; aucune donnée réelle dans le diff ; étape 81 non cochée ; 14 cas « conforme: false » dans les essais.

MOYEN
1. config/imprimes-2026.json:643, 1027, 1125, 1219 : le champ « source » est une phrase (« téléchargé sur www.impots.gouv.fr »), pas un lien https vers le PDF ; le test tests/imprimes-81.test.js:40 vérifie seulement la présence de « www.impots.gouv.fr ».
2. config/imprimes-2026.json:1354-1358 et tests/imprimes-81.test.js:70 : les 5 codes DRI de l'appli sont en écart « pas encore vérifié sur la source » ; IMP81-5 passe sans lecture. Le bloc millésime 2027 et son test sont absents. Rien n'empêche aujourd'hui de cocher la 81 : la fiche de fin le dit en fait:false ; garde-fou à prévoir (refuser la coche de 81 tant que statuts_81 contient « en attente » ou qu'un écart DRI dit « pas encore vérifié »).

FAIBLE
3. Le contrôle compare des nombres de cases par groupe ; le libellé de colonne n'est pas contrôlé par le repère (ex. cases « haut » de la 2044 p.3 rangées Immeuble 4 à 8 puis 1 à 3). Limite dite dans la fiche ; seuls le tableau 450 et les blocs 9 et 10 de la 2033-G sont figés exactement.
4. controle-cases.py, hors dépôt, modifié après la fiche : empreinte à recopier. Empreinte sha256 au moment de la clôture : fac056a43151fdda998485c80ee3322a6e5829aae276b4692a03bd135690d2cb.
5. Lignes 436, 441 et 222 : plafonds non recopiés à cause de tests/config-sans-montant ; écart avec la fiche dit dans « libelle_note » et les essais.
6. config/imprimes-2026.json:1350 : pour la DRI, « essaye » sans adresse ; le test ne vérifie qu'une longueur.
7. controle-cases.py:21 : la vérification « PDF rangé alors que marqué en attente » cherche « Imprime <n°> » et ne verra pas une « Notice … DRI » rangée.
8. controle-cases.py:198 : `global_ko` inutile et commentaires en double (propreté).

Rapport du relecteur : relecture indépendante et en lecture seule du lot imprimes-81-4, de la base 00bdd385d67bcc572a76e78f703c47dd375afbb8 au dernier commit relu 881299303ce2862534a4121ed28d3a6679ba0121. controle-cases.py dit « TOUT ÉGAL », les trois fichiers de test passent (22 réussis, 0 échec), trois essais de casse faits, zones à risque comparées à l'image. Ni case inventée ou oubliée, ni exception ajoutée après coup, ni test affaibli, ni statut « en attente » posé à tort, ni donnée personnelle. Deux réserves moyennes : source sans lien https ; écarts DRI « non vérifié » et bloc millésime 2027 absent, donc rien n'empêche encore de cocher l'étape 81, ce que la fiche de fin écrit en fait:false. Aucun point GRAVE : verdict pro.
