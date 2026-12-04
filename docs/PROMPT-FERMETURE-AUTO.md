# Prompt : fermeture automatique des attentes, tâches et questions (04/12/2026)

À coller tel quel dans une nouvelle session Claude Code sur le dépôt `fchelli94410/mon-qg`.

---

## Objectif

Dès qu'une information arrive (mail reçu, fichier rangé dans OneDrive, pièce jointe, réponse dans une autre discussion),
si elle règle une attente, une tâche, un point de fiche ou une question du Coach, **Mon QG la ferme tout seul**.
Franck ne doit plus jamais se voir demander une chose déjà reçue ou déjà réglée.
On ne lui pose une question qu'en cas de vrai doute, et elle doit dire ce qui a été trouvé (« J'ai trouvé X le 02/12, ça règle Y ? »), jamais « c'est la même attente que… ? ».

## Cas réel qui a échoué (04/12) : il doit passer après la correction

Attente « Fideliance : FEC 2025, accusé de dépôt liasse LMNP corrigée, contrat Pennylane FCI, réponses impôts perso » (Vanessa Soubrier, envoyée le 25/11).
- Liasse corrigée reçue le 25/11, FEC 2025 reçu le 02/12 (`2026-12-02 - FEC 2025 LMNP - Fideliance (Vanessa SOUBRIER).txt`), accusé de dépôt reçu le 02/12 (`... (ar lmnp chelli 2025 rectif).pdf`) : tous rangés dans OneDrive.
- Réponses impôts perso : Marie Soubise, le 30/11, dans le fil « Dernières Questions 2025 – FCI et ma déclaration ».
- « Contrat Pennylane » : ce n'est pas une chose à recevoir mais un mandat à signer par Franck (rappel Pennylane du 25/11).
- Pourtant l'attente est restée ouverte jusqu'au 04/12 et le Coach a demandé « c'est la même attente que… ? ».

Deuxième attente « abandons FCI (1 800 €) et validation des baux des bureaux » (Marie Soubise) :
- abandons répondus le 30/11 ;
- le mail sur les baux **n'a jamais été envoyé** (resté en brouillon), alors l'attente n'aurait pas dû exister.

## Causes trouvées (à corriger toutes)

1. `reponseFerme` (`api/_coeur/regles.js`) et `certitudeReponse` (`api/_coeur/robots.js`) ne ferment une attente que si la réponse arrive **dans le même fil de mails**. Une réponse dans un autre fil donne au mieux « probable », donc une question.
2. Une attente regroupe plusieurs choses (4 ici) : une réponse partielle ne peut ni la fermer ni la faire avancer.
3. Les attentes n'ont pas de **liste de documents cochable** : seules les fiches de dossier en ont une (`cocherDocuments` dans `api/_dossiers.js`). Un fichier rangé dans OneDrive ne ferme donc aucune attente.
4. Une attente peut être créée pour un mail jamais envoyé (brouillon).
5. Le texte de la question (« c'est la même attente que… ») ne dit pas ce qui a été trouvé : Franck ne peut pas répondre.
6. Claude (connecteur Mon QG) lit une attente sans vérifier OneDrive ni les mails avant de la montrer ou d'en parler.

## Ce qu'il faut construire

### A. Une attente = des éléments attendus, chacun cochable
- Chaque attente porte une liste d'**éléments**, chacun d'un type parmi :
  - `document` : avec `mots` (2 à 4 mots du futur nom de fichier, comme `documents_attendus`) ;
  - `reponse` : une question posée, avec ses mots-clés et la personne ;
  - `action_franck` : à faire par Franck (signer, payer). Ce n'est pas une attente : on la transforme en tâche à la création.
- Quand toutes les cases sont cochées, l'attente se ferme toute seule avec la preuve (nom du fichier ou lien du mail, date). Chaque case cochée est écrite dans l'historique.
- `ajouter_relance` (MCP) découpe le texte en éléments : « FEC, accusé de dépôt, contrat Pennylane, réponses impôts » donne 4 éléments. Une relance existante sans éléments est découpée une fois (migration) avec la même règle.
- Reprendre le modèle et le format de ligne de `api/_dossiers.js` (☐/☑, mots, depuis, reçu, fichier) : pas de deuxième format.

### B. Les sources qui cochent, sans tenir compte du fil
Une case est cochée **sûrement**, sans question, si l'une de ces conditions est vraie :
1. **Fichier rangé** dans OneDrive (le tri le range déjà) dont le nom porte tous les `mots` et qui est daté d'après l'envoi de l'attente. Même règle que `cocherDocuments`.
2. **Pièce jointe** d'un mail reçu de la personne ou de sa société (même domaine, hors domaines grand public de `GENERIQUES`), après l'envoi, dont le nom ou le texte porte tous les `mots`.
3. **Réponse** : mail de la personne ou d'un collègue de la même société, après l'envoi, dans n'importe quel fil, dont l'objet ou le texte reprend au moins 2 mots forts de l'élément (même mesure que `motsForts`). L'IA de lecture (`lireAvantFermer`) confirme que c'est une vraie réponse et pas un accusé de réception.
4. **Décision ou info dans une discussion** (`retenir`, `maj_dossier`, `noter_journal`) qui cite l'élément comme reçu ou réglé.

Une question n'est posée que si une seule de ces preuves est partielle (par exemple 1 mot sur 3, ou une personne différente d'une autre société). Elle dit : « {qui} a envoyé « {fichier ou objet} » le {date} : ça règle « {élément} » ? ». Jamais « c'est la même attente que… ».

### C. Même mécanisme pour les tâches, les points de fiche et les questions du Coach
- **Tâche** liée à un document ou à une réponse (« Envoyer X à Y », « Récupérer Z ») : fermée par les mêmes preuves (mail envoyé par Franck avec la pièce, fichier rangé).
- **Question du Coach** encore ouverte dont l'objet est déjà coché ou réglé : retirée toute seule, avec la note « réglée seule : preuve … ». Elle n'est jamais montrée à Franck.
- **Point « attend » d'une fiche** : si l'élément attendu est coché, le retirer de `attend` et l'écrire dans l'historique (« RÉGLÉ jj/mm : … »).

### D. Vérifier avant de demander
- Avant de **montrer** une attente ou une question à Franck (brief, Coach, `mes_relances`), le robot repasse les 4 sources sur cette attente. On ne montre que ce qui reste vraiment ouvert.
- Dans `api/mcp.js`, consigne de `lire_en_premier`, `mes_relances` et `mon_dossier` : « avant de parler d'une attente, cherche ses éléments (chercher_document) ; coche ce que tu trouves (modifier_relance avec la preuve) ; ne demande à Franck que ce qui reste introuvable ».
- **Pas d'attente sans envoi** : une attente n'est créée qu'à partir d'un mail réellement envoyé (dossier Éléments envoyés). Une attente posée sur un brouillon reste « à envoyer » (tâche pour Franck), jamais « on attend ».

### E. Rattrapage
Une seule passe sur toutes les attentes, tâches et questions ouvertes aujourd'hui, avec les règles A à D.
Elle produit la liste : fermées seules (avec preuve), questions restantes, transformées en tâche. Cette liste est écrite dans le journal.

## Tests obligatoires (`tests/fermeture-auto.test.js`), un par cas

1. Le cas Fideliance du 04/12 : FEC et accusé de dépôt rangés dans un autre fil, réponse impôts de Marie (même société, autre personne, autre fil). Les 3 cases sont cochées, Pennylane devient une tâche, l'attente se ferme sans question.
2. Fichier rangé portant tous les mots → coché ; fichier plus vieux que l'envoi → non coché.
3. Pièce jointe reçue d'une autre personne de la même société → cochée ; d'une adresse gmail.com inconnue → non cochée.
4. Réponse partielle (2 éléments sur 4) → 2 cases cochées, attente ouverte, aucune question.
5. Simple accusé de réception (« bien reçu, je regarde ») → rien n'est coché.
6. Attente créée sur un brouillon jamais envoyé → refusée, ou transformée en tâche « à envoyer ».
7. Question du Coach dont l'objet est déjà coché → retirée sans être montrée.
8. Doute vrai (1 mot sur 3) → une question qui cite le fichier ou le mail trouvé et sa date.
9. Une même preuve ne coche jamais deux éléments différents sans que tous leurs mots y soient.
10. Ajouter « Attente fermée seule sans preuve / question déjà réglée montrée à Franck » à `INCIDENTS` dans `tests/garde-fous.test.js`.

Ajouter des tests de mutation : enlever la condition « daté d'après l'envoi » ou « même société » doit faire échouer un test.

## Règles à respecter (dépôt)
- Lire d'abord `CLAUDE.md`, `docs/REGLES.md`, `docs/CARTOGRAPHIE.md`, `docs/CONFIGURATION.md`.
- Un seul point d'écriture : le cœur (`api/_coeur/index.js`). Notion reste une copie.
- Rien en dur : seuils (2 mots forts, domaines grand public) dans `config/`.
- `api/mcp.js` et `api/_tri.js` ne doivent pas grossir (plafonds de `tests/garde-fous.test.js`) : mettre le nouveau code dans un nouveau fichier `api/_fermeture.js` (moins de 700 lignes).
- Écrire la règle dans `docs/REGLES.md` (chercher d'abord l'ancienne règle R4/R5 et la rayer dans la section 2).
- Mettre à jour `docs/CARTOGRAPHIE.md`.
- `npm test` doit passer en entier. Travailler sur la branche `claude/…`, puis mettre en ligne par `main` une fois testé.
- Pour finir : lancer le rattrapage (E) et donner à Franck, en 3 lignes, combien d'éléments ont été fermés seuls, combien de questions restent, et la liste écrite dans le journal.
