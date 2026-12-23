Verdict : pro
base : 9f6830dd9bc350e974345e98f06dd34b162809b0
relu : a7a06edca28e9b215de31ee49b2786d01d1f2cd8

Relecteurs indépendants, 23/12/2026. Avant le code : avis « non » (aff65fd21ff6745d7 : signe des soldes à découvert, montants tronqués), fiche complétée, puis « pro » (a0a8a8fe31bdcecf0).

## 1re relecture du code (a7bed07a090b0d849, sur 9ac8ed022cdb78e318285a28fd89d1ee0c6876e7) : non, 2 GRAVES
- GRAVE : le fichier config/formats-releves.json n'aurait pas été embarqué pour api/home.js (l'hébergeur ne suit pas cette écriture de createRequire). Corrigé, forme vérifiée par un test.
- GRAVE : avec « sansSigne », un découvert au signe non reconnu (« (300,00) », « 300,00 DB ») était lu positif et jugé juste un mois sans opération. Corrigé : tout mot ou signe non reconnu à côté d'un solde ou d'un total = illisible ; neuf écritures testées. // inventé
- FAIBLE : une phrase « Crédit … Débit » avant le tableau servait d'en-tête. Corrigé et testé.

## 2e relecture (ace0c8b72c23902dc, sur c9902776741573963d6f15cc38d41af8a9a3eeda) : pro, 0 GRAVE, 0 MOYEN
Essai de l'embarquement refait : home, mcp et compta portent les deux fichiers. Lecture des 5 banques inchangée. FAIBLES laissés, écrits ici, sans effet aujourd'hui (aucun format n'est décrit en configuration) :
- sens « signe » avec « sansSigne » : une opération au signe non reconnu est lue en crédit ; refusée par les totaux imprimés ;
- le mot « créditeur » gagne sur la colonne Débit ; « DÉBITEUR » imprimé sur la ligne suivante n'est pas vu ;
- « (en euros) » à côté d'un solde = refus, sauf si ces mots sont dans l'étiquette ;
- une étiquette trop courte (« Total ») peut faire refuser un relevé dont un libellé commence par ce mot.
## Contrôle du code identique (a474bd83faa10729e, sur a7a06edca28e9b215de31ee49b2786d01d1f2cd8)
Les montants d'exemple de la fiche de lancement étaient en chiffres (refusés dans le dépôt public) : réécrits en mots avant tout envoi, donc nouveaux SHA. Code identique à la version relue, seule la fiche diffère : « pro ».

À regarder quand un premier vrai format sera ajouté : son relevé d'essai dira lequel compte.
