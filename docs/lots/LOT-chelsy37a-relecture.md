Verdict : pro

Relecture indépendante du lot Chelsy-37a (développeur senior + expert-comptable), lecture seule.
Base : e9c26d6065c7b8213b495d2124e4cadaf99fb01f
Relu : c4ab7b82fff3f56cbc49f11ac2fdc55b3030d895
Diff : 4 fichiers, +19/-4 (api/_compta_faits_documents.js, compta/faits/banque-entite.js, config/classement-entites.json, tests/fci31b1-frais.test.js).

Contrôles lancés
- TZ=Europe/Paris node --test tests/fci31b1-frais.test.js tests/chelsy36-classement.test.js tests/fci31a-classement.test.js : 32/32 pass, 0 échec.
- npx tsc -p . --noEmit : 0 erreur.
- git fetch origin main ; node scripts/controle-lot.mjs --montants : 0 erreur.
- Essais d'attaque hors dépôt (/tmp, OneDrive simulé par fetch factice, juge appelé avec la config CHELSY) :
  * listerDocuments CHELSY 2025 sur un dossier contenant relevés de compte, relevés de factures 2023/2024/2025/2027, copie « (1) », « .pdf.bak », préfixe « x2025 », nom en NFD : seuls 2024-12 et 2025-11 gardés. Relevés de compte, copies, extensions et années hors fenêtre exclus (motif ancré ^…$). Un seul appel Graph, sur le dossier « 222 - Banque ».
  * listerDocuments FCI 2025 : toujours 3 appels sur les sous-dossiers 2024, 2025, 2026 (branche inchangée, annees non false).
  * Juge : « /facture N° » relié ; même n° en « /facture » sur une ligne et « Facture » sur une autre → les deux « à prouver » (plusieurs lignes) ; facture lue comme avoir → non reliée ; 14 chiffres → « n° non imprimé » ; « avoir facture N° » en minuscule → lu comme facture, mais refusé par le sens ou par « plusieurs lignes » (jamais un faux relié).
- Téléchargement : telechargerReleve accepte déjà le dossier unique (annees false, parent === dossier) avec le motif des documents (api/_compta_journal.js:82) : pas d'élargissement.
- Données : aucun montant réel, IBAN, n° de compte, SIREN ni nom de personne ajouté (n° 0000000000001 et 500 inventés ; « Chelsy Invest » et « 222 - Banque » déjà présents dans config/comptes-suivis.json).
- Rien de déduit présenté comme prouvé : les conditions de la famille 2 (un seul n°, n° imprimé une fois, facture unique, sens, montant au centime, date à 5 jours, document contrôlé) sont inchangées (compta/faits/banque-entite.js:113-132).

GRAVE : aucun.

MOYEN
1. api/_compta_faits_documents.js:30-32 : la nouvelle branche « annees: false » (fenêtre AAAA-1..AAAA+1 lue dans le nom, motif ancré qui exclut les relevés de compte du même dossier) n'a aucun test dans le dépôt ; seul le changement d'expression régulière (FCI31b1-16) est testé. Le comportement est juste (essai ci-dessus), mais une régression ne serait pas bloquée. Ajouter un test avec enfants/fetch simulé : relevés de compte + relevés de factures + années hors fenêtre dans le même dossier, et documentsDe('CHELSY').

FAIBLE
1. compta/faits/banque-entite.js:113 : pas de borne à gauche avant « [Ff]acture » : « refacture N°<13 chiffres> » est maintenant lu comme n° de facture (essayé : relié). Faux positif théorique seulement (le n° doit aussi être celui d'une facture contrôlée du relevé de factures, même montant, sens et date à 5 jours) ; ajouter (?<![\p{L}\d]) avec le drapeau u.
2. compta/faits/banque-entite.js:21 : VERSION_BANQUE_ENTITE reste « banque-entite-2 » alors que la lecture du n° change (FCI peut avoir un jeu de même version et de contenu différent). Le jeu est adressé par son contenu et recalculé à chaque passage, donc pas de jeu périmé, seulement une traçabilité moins nette ; passer à banque-entite-3.
3. api/_compta_faits_documents.js:30 : l'année est lue par Number(nom.slice(0,4)) alors que listerReleves (api/_compta_journal.js:60) exige « ^AAAA(-| - ) ». Sans effet ici (le motif impose « AAAA-MM - »), mais deux règles pour la même chose.
4. api/_compta_faits_documents.js:5-6 et :23 : commentaires d'en-tête et JSDoc disent encore « dossiers AAAA-1, AAAA, AAAA+1 » sans le cas dossier unique ; le commentaire ajouté cite « lot Chelsy-35 » au lieu de Chelsy-37a.
5. Doc du lot (docs/PLAN-RECONSTRUCTION.md, section Avancement) non touchée dans base..relu : à faire dans le commit docs qui suit (permis par la règle du lot 15a).
6. Nom de fichier en Unicode décomposé (NFD) non reconnu par le motif : exclusion prudente (trou de couverture → « à prouver », jamais faux complet).
