# Mission : tester Mon QG comme si tu étais Franck (écran réel, vraies données)

Tu travailles sur le PC de Franck. Tu peux te servir de son écran, de son navigateur (Mon QG y est déjà connecté) et de ses outils.

## 0. Avant tout
1. Appelle `lire_en_premier` (Mon QG) et applique ses 5 règles.
2. Appelle `memoire` avec « Mon QG bonnes pratiques 04/12 » pour lire la discussion `d20261204-6hvuju` : c'est là que tout a été décidé.
3. Réponses à Franck : 3 lignes au plus, des mots simples, la réponse dès la 1re ligne. Ne lui demande rien que tu peux trouver toi-même.

## 1. Le but
Franck veut valider Mon QG « à 100 % » avant de lancer l'étape 2 (la collecte des mots de passe).
« Parfait » veut dire :
- tous les chiffres sont justes et à jour au 18/11/2026 ;
- aucun document de 2025 n'est demandé : l'année 2025 est close, et Franck a déjà tout fourni ;
- aucun point déjà réglé n'est redemandé, par exemple le contrat de gestion Cleerz (pas de contrat, Franck l'assume, ne jamais le rappeler) ;
- les prochaines échéances et étapes sont à jour ;
- l'écran est clair, sans erreur, et au niveau des meilleures applis actuelles.

## 2. Règle absolue : regarder seulement
Ne clique sur rien qui modifie quelque chose : cocher une tâche, Envoyer, Supprimer, Enregistrer, Décider, Ranger, « Je garde », « C'est réglé ».
Tu ouvres, tu lis, tu changes d'onglet et d'année, tu fais défiler. Rien d'autre.

## 3. Ce que tu testes (adresse : https://mon-qg.vercel.app)
Pour chaque écran : une capture au format téléphone (390 px de large), une au format PC (1440 px), et une en mode sombre si possible.

**Appli principale**
- Aujourd'hui, Programme, Mois, Dossiers, Métriques, Idées.
- Les tâches, rendez-vous et relances affichés sont-ils vrais ? Compare avec `ma_journee`, `mes_relances` et `mon_dossier`.

**Compta** (bouton « Mes comptes »)
- LMNP, années 2025 et 2026, tous les onglets : Ce qui manque, Les chiffres, L'impôt, Collecte, etc.
- Mes comptes perso, FCI, Chelsy Invest, Gestion.
- Compare chaque chiffre avec les outils `etat_lmnp` (an 2025 et an 2026) et `verifier_compta`.
  - Attendu pour LMNP 2025 : 0 manquant et 232 reçus.
  - Les documents tranchés (Cleerz, DPE d'Arles, meubles d'Arles et de Saint-Maurice, RED janvier 2025, Orange juillet 2025) doivent apparaître comme « Introuvable » ou « réglé », jamais en rouge.
- Les échéances à venir doivent être à jour à la date du jour.

**Pour chaque écran, vérifie aussi**
- Aucun message technique ou en anglais (ex. « Invalid Date », « Cannot read… », « undefined », « NaN »).
- Aucun chargement qui tourne sans fin.
- Rien de coupé ni de caché (onglets, boutons, bouton micro par-dessus le texte).
- Les montants au format français (1 234,56 €) et les dates en jj/mm/aaaa.
- Un seul style partout (violet), un contraste lisible, des boutons assez grands pour le doigt.
- Erreurs dans la console du navigateur (F12, onglet Console).

## 4. Ce que tu rends
1. Une liste des défauts, du plus grave au moins grave. Pour chacun : l'écran, ce qui est faux, ce qui est attendu, et la capture.
2. Corrige chaque défaut dans le code. Le code est dans OneDrive, dossier « 05 - Projets/56.Mon QG appli/code », ou dans le dépôt GitHub fchelli94410/mon-qg.
   - Branche : `claude/mon-qg-engineering-practices-viajpg`.
   - Une règle et un test par erreur.
   - `npm test` doit être à 0 échec avant chaque envoi.
   - Mise en ligne : `git push origin HEAD:main`.
3. Reteste l'écran réel après la mise en ligne, jusqu'à zéro défaut.
4. À Franck, en 3 lignes : combien de défauts trouvés et corrigés, et ce qui reste.
5. Avant ta réponse finale, appelle `retenir` (discussion `d20261204-6hvuju`). Si Franck prend une décision, note-la aussi avec `noter_journal`.

## 5. Déjà corrigé (mis en ligne le 05/12/2026 si le blocage Vercel est levé)
Vérifie que ces corrections sont bien visibles :
- messages d'erreur en français ;
- un seul style violet ;
- onglets qui défilent sur téléphone ;
- étiquette « Action » retirée ;
- colonne de gauche sur PC ;
- 2025 close (rien n'est demandé).

Commits concernés : c70d056, dbef097, 2aad9d3. Si l'écran montre encore l'ancien style, l'appli n'est pas à jour : vérifie la dernière mise en ligne sur Vercel.
