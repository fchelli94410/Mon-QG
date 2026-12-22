Verdict : pro

Lot A-19b (action 19 : prêt LCL de Montévrain, cases 156 et 294 : part du studio en fraction exacte, attestation LCL en contrôle, contrôle banque au centime), plage relue :
base a81e7a56d9bab726ef2eb5b00fd83ad88fcf7a57
relu d75fc71db621ce07367d2e482c4fe3c4fb7ebfa7

Relectures indépendantes : af1f5b030b2a14494 « non » (GRAVE contrôle banque entre bornes dit « au centime » ; MOYEN débit rendu sans la date du libellé ; FAIBLE année de l'attestation, case 156 dépendant de l'ordre, accord) : corrigé en 77cb5370 (fusion d'origin/main 8244861b, versions liasse-7 et juge-is-a3g, empreinte a3g ajoutée, clé a3e de main intacte). a4ffb5779ddc397c4 : GRAVE aucun, 131/131 tests, 5 points corrigés, case 294 rejouée sur les valeurs lues (= attendu hors dépôt, a-prouver), autres prêts non touchés ; « non » pour deux textes seulement (raison de config/liasses-deposees.json et puce du plan), corrigés en df64397c ; relecture rapide a243006288f978b71 : raison de config conforme au code, dernier membre de phrase du plan corrigé en d6255371 (docs seulement).
FAIBLE reporté : la cause de l'écart banque ne cite que le 07/04 (07/05 et 07/06 ont le même écart). npm test complet : 6576 tests, 0 échec hors 3 échecs d'environnement connus (pdfjs-dist absent du node_modules local, tests/compta-a-valider.test.js).
Après fusion d'origin/recette, d75fc71d retire un exemple de montant d'un commentaire de compta/preuves/quote-part.js (ligne 58, commentaire seul, aucun code exécuté changé ; demandé par le contrôle des montants).
