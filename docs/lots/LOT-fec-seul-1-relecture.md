Verdict : pro

Lot fec-seul-1 (choix « FEC seul » du robot Journal de banque : entité et plage d'années, op=fecfaits&seul=1 seulement, en ajout seul, compté par le garde-fou de transfert).
Base : 621399f7d2ed981a15b57351eb7f0cf82cfa64d5 (fiche de lancement seule).
Relu : 4b6c855e692a2748dd81ca06663ffc3237068674 (essais, sur le code 6fd93bb367f17317b7175c58aa64859f01943ff9).

1. Avant le code : avis « pro » du relecteur indépendant a83cea4d256b7dae5 (chef de projet, lead développeur, sécurité), écrit dans « avis_avant_code » de la fiche de lancement ; remarques M1, M2, F1 à F6 intégrées en cas réels testables (cas 16 à 20).
2. Relecture du code 621399f7..6fd93bb3 (relecteur indépendant a49c2ea48be0fe184) : « pro », 0 GRAVE. Aucun refus.
3. MOYEN (accepté, justifié) : tests existants changés au-delà des deux attendus cités dans preuve_de_fin de la fiche (avis M2) :
   - tests/alertes-justes.test.js l.90-91 : l'étape de refus « FEC seul, saisie contrôlée » est placée avant « Appli de secours prête » et le contrôle de l'année (avis F1) ; l'attendu « premier geste du robot » l'accepte en plus, rien d'autre ;
   - tests/chelsy-c1-journal.test.js l.35 et tests/societes-base.test.js l.50 : siren 000000000 (inventé) et nom de fichier au même préfixe, exigés par la garde SIREN (a) qui s'applique à tous les passages d'entité (vérification F5 de la fiche) ;
   - tests/arret-compta.test.js l.281 : fec-seul.mjs ajouté à la liste des vrais programmes arrêtés à leur premier appel quand la place est prise (ajout qui renforce) ;
   - tests/compta-annees.test.js l.93 : attendu cité par la fiche (« && inputs.fec_seul == '' » accepté en plus). tests/annee-en-cours.test.js inchangé (DATE reste passée 6 fois).
4. Écarts à la fiche, acceptés :
   - trois étapes sans « inputs.fec_seul == '' » : « Appli de secours prête » et « Recalculer la société depuis la base » (leur choix est refusé avec fec_seul par l'étape de refus placée avant elles ; elles n'ont pas always(), donc sautées après le refus ; tests/secours.test.js et tests/societes-base.test.js lisent leur condition telle quelle) ; l'étape de mémoire dépend de la sortie de « Juger », qui porte la condition ;
   - exclusivité élargie : l'étape de refus refuse aussi fec_seul avec « an » ou « comparer » (en plus de charger, date, depuis_la_base, par_le_secours) ;
   - garde (b) (date de ligne la plus tardive dans l'année demandée) appliquée à tous les passages de FEC d'entité, pas seulement avec seul=1 ; sans effet sur les jeux déjà rangés (« déjà rangé » répond avant le téléchargement).
5. FAIBLE reportés au lot suivant : garde (b) non vérifiée sur un vrai FEC 2025 d'entité (le refus est sûr : rien écrit, rouge) ; la saisie refusée est recopiée dans le titre du passage (passée par env:, non exploitable) ; TimeoutError et AbortError n'arrivent pas en vrai (seul UND_ERR_HEADERS_TIMEOUT), le test couvre les deux ; tests/fec-seul-1.test.js:260 : valeur de test sans « // inventé » (elle est inventée, à marquer au prochain lot).
6. Essais (docs/essais/LOT-fec-seul-1.json, commit 4b6c855e) : 20 cas réels, tous conformes ; tests/fec-seul-1.test.js 28 réussis, 0 échec ; avec les 10 fichiers de tests liés : 178 essais, 177 réussis, 0 échec, 1 sauté (clé des vraies données absente) ; TZ=Europe/Paris. Dépôt public : données inventées, aucun SIREN, nom ni montant réel.
7. Contrôle en ligne : passage « Journal de banque » entite=CHELSY fec_seul=2023 (lancé par le fil Sécurité) ; lecture seule par clé exacte fin:fec-chelsy:2023% puis le jeu pointé ; ensuite la plage 2016-2022.

## Correctif après relecture (27/12/2026)

Le contrôle des lots a refusé tests/fec-seul-1.test.js:260 (valeur de test inventée non marquée). Correctif c4e52ba8923aa0b71e694a5138973f4aca59ce06 : seul ajout du commentaire « // inventé » en fin de ligne, assertion inchangée. Essais refaits sur ce code : 050a32eaac8186f570cc60e2cbbe0ba1e02b82ea (tests/fec-seul-1.test.js : 28 réussis, 0 échec). Relecture indépendante a527377488559ac31 du correctif et des essais : « pro », aucun autre changement de code. Nouveau relu : 050a32eaac8186f570cc60e2cbbe0ba1e02b82ea.
