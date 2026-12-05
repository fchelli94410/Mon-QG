> **Archivé le 05/12/2026 — remplacé par `docs/CAHIER-DES-CHARGES-COMPTA.md` v2 (exigences COL, règles du robot en annexe A).** Gardé pour l'historique ; ne plus le suivre.

# Plan : collecte des papiers sans trou (05/12/2026)

But : plus aucun papier ne passe à travers, quel que soit le nom du fichier. Modèle : les outils du métier
(Pennylane, Dext, Hubdoc, Paperless-ngx) ne se fient jamais au nom du fichier ; ils lisent le contenu,
gardent une boîte d'arrivée et prennent la banque comme juge.

## Les 4 règles

1. **Lire le contenu, pas le nom.** Chaque fichier qui arrive est lu (texte du PDF, sinon lecture de l'image) :
   fournisseur, type de papier, date ou période, montant, bien ou société. Le nom n'est plus qu'un indice.
2. **Boîte d'arrivée.** Tout nouveau fichier y reste tant qu'il n'est pas identifié. Identifié = rattaché à un
   papier attendu, ou mis de côté par Franck. Rien ne sort sans statut. L'outil n'apprend que des choix confirmés
   (comme Paperless-ngx).
3. **La banque juge les dépenses.** Chaque débit doit avoir son papier (pointage existant, rendu quotidien).
   Rapprochement par fournisseur, date et montant (comme Pennylane).
4. **Date limite et expéditeur pour les papiers sans paiement** (acte, bail, attestation de prêt, IFU) :
   passé la date, brouillon de demande prêt dans Outlook. Papier « une seule fois » : vérifié une fois, verrouillé.

Plus une veille des nouveautés : nom jamais vu en banque (12 mois), nouvel expéditeur avec pièce jointe,
nouveau fichier inconnu → une question « nouveau papier à suivre ? ». Et une question par an en janvier.

## Ce qui existe déjà (à réutiliser, pas à refaire)

| Brique | Fichier |
|---|---|
| Lecture des pièces jointes et PDF | `api/_coeur/lecteur.js`, outil `lire_piece_jointe` |
| Pointage banque ↔ justificatifs (mensuel) | `robots/pointage.mjs`, `robots/pointage-run.mjs` |
| Robots des sites (OHM, autres) | `robots/ohm.mjs`, `robots/sites.mjs` |
| Mails retenus tant que leurs pièces ne sont pas rangées | `api/_tri_collecte.js` |
| Brouillon Outlook de relance (jamais envoyé) | `api/_coeur/relanceBrouillon.js` |
| « À classer » (fichiers non reconnus) | `api/_lmnp.js` `nonReconnus` |

## Étapes, dans l'ordre

| # | Étape | Fini quand |
|---|---|---|
| 1 | **Fiche d'identité de chaque fichier** : table « pièces » (fichier, fournisseur, type, période, montant, bien, statut, source de la décision). Remplie par la lecture du contenu. | Tous les fichiers des dossiers LMNP, FCI, Chelsy, perso ont une fiche. |
| 2 | **Moteur des cases branché sur les fiches** au lieu des noms. Le nom reste en secours si la lecture échoue. | Les 2 cas du 05/12 (acte « VENTE », « DeclaLoc ») reconnus sans règle de nom ; résultats 2025 inchangés. |
| 3 | **Boîte d'arrivée à l'écran** (remplace « À reconnaître ») : un fichier, une question, « c'est quoi ? ». Le choix est retenu. | Zéro fichier sans statut, contrôlé chaque nuit (alerte sinon). |
| 4 | **Pointage bancaire quotidien** : chaque débit ↔ un papier (fournisseur, date ± 10 j, montant). | Chaque débit a un papier ou « sans facture » décidé. |
| 5 | **Dates limites et brouillons** pour les papiers sans paiement ; verrou des papiers « une seule fois ». | Papier en retard = brouillon Outlook prêt, sans action de Franck. |
| 6 | **Veille des nouveautés** (banque, mails, fichiers) + question de janvier. | Un nouveau fournisseur fictif en banque déclenche la question. |
| 7 | **Contrôle sur les vraies données** : rejouer 2025 et 2026 sur tous les fichiers réels ; chaque écart = un test. Ensuite chaque nuit. | 0 manquant qui a un fichier lisible dans le dossier ; 0 fichier sans statut. |

## Avancement

- 05/12 — étapes 1 et 2 écrites (`api/_pieces.js`, table `qg_pieces` dans `docs/schema-coeur.sql`, robot `.github/workflows/pieces.yml`,
  tests `tests/pieces.test.js`). Seuil de confiance 0,8 : en dessous, la fiche n'est qu'une proposition (« à classer »).
  Avant la mise en ligne : créer la table dans Supabase (sinon l'écran LMNP reste orange « fiches non lues »), vérifier `GEMINI_API_KEY` sur Vercel (déjà utilisée par le secours Gemini).

## Ce que Franck aura à faire

Répondre « c'est quoi ? » une fois par fichier inconnu, et « nouveau papier à suivre ? » une fois par nouveauté.
Envoyer les brouillons préparés. Rien d'autre.

## Limites honnêtes

- Un scan illisible reste dans la boîte d'arrivée (visible), il n'est jamais compté « reçu » ni oublié.
- La lecture du contenu coûte un appel IA par nouveau fichier (une seule fois par fichier).

## Règles du robot de lecture (05/12, après le blocage de 40 min)

Un fichier ne doit jamais bloquer les autres (« message poison » : quarantaine après 2 essais).

1. **Noter avant de lire** : la fiche est écrite « en cours » avant d'ouvrir le fichier ; un plantage laisse une trace et compte comme un essai.
2. **20 secondes au plus par fichier** (lecture + IA) ; au-delà : « trop long », on passe au suivant.
3. **Quarantaine au 2e échec** : plus jamais relu tout seul ; visible dans « À reconnaître ». Un fichier déjà en échec passe après les neufs.
4. **Fichier trop gros (plus de 15 Mo)** : pas téléchargé, quarantaine directe, visible.
5. **Arrêt et alerte** : 3 passages de suite sans fiche nouvelle = le robot s'arrête en échec (alerte de la surveillance), jamais de boucle à vide.
6. **Test automatique** : un faux fichier qui ne répond jamais doit finir en quarantaine sans retenir les autres ; bloque la mise en ligne sinon.
7. **6 robots en même temps**, chacun sa part de la pile (une part par fichier, sans doublon) : environ 35 fichiers par minute,
   premier remplissage (environ 850 fichiers) en moins d'une heure. Si l'IA freine, le reste passe au tour suivant, sans perte.
8. **IA saturée (« ia indisponible »)** : repris au passage suivant (1 minute), pas 12 heures plus tard.
