Verdict : pro

Lot C186 (GAR10) : liste des fichiers refaite par un seul serveur à la fois, index sur le début de clé de qg_etat.
Base : 559460b00db1f4722ac481306f02dbb1bfd695f3
Relu : 05ffc1d7b4f0a40d4074ad330c0a2aff478ebe2e
Relecteur indépendant, lecture seule, sur une copie. Aucune requête sur la vraie base ni sur la production.

## GRAVE : 0

Aucun faux vide, aucune liste fausse et aucun blocage durable trouvés.

## MOYEN : 1

1. **L'index ne sert pas toujours : la phrase de C186 est trop forte** (docs/DECISIONS-AGENDA.md:274 « les lectures par début de clé ne relisent plus toute la table » ; docs/schema-memoire.sql:58-60). Essayé sur un vrai Postgres 16 (base en ordre français) et un vrai PostgREST 12.2.3, 29 000 lignes inventées, une connexion neuve par cas, 16 appels de suite. PostgREST prépare la requête et passe le motif en paramètre. Les 5 premiers appels d'une connexion utilisent l'index. Ensuite Postgres compare avec un plan « général », où « like $1 » ne peut pas utiliser l'index, et le garde s'il l'estime moins cher :

   | Lecture | Appels 1 à 5 | Appels 6 à 16 |
   |---|---|---|
   | Liste gardée (motif + maj + order + limit), 50 ou 500 changements | index | index |
   | La même, 3 000 changements | index | clé primaire parcourue, 26 000 lignes écartées |
   | La même, 20 000 changements | table entière | clé primaire parcourue |
   | Début de clé avec order=cle et limit (forme de _faits.js:251, _pieces.js:216, _coeur/base.js:153) | index | index |
   | Début de clé sans order ni limit (forme de _export_mensuel.js:38) | index | table entière |

   Pas bloquant : les résultats restent justes, seule la vitesse change, et jamais en pire qu'avant le lot. Mais le gain se perd justement quand il y a beaucoup de changements notés.
   Remède essayé ici : `alter role <rôle utilisé par PostgREST> set plan_cache_mode = force_custom_plan`, puis connexions neuves : index 16 fois sur 16 dans les 3 formes essayées à 3 000 changements. À défaut, corriger la phrase (« ne relisent plus toute la table dans la plupart des cas »). À confirmer sur la vraie base, dont la version de PostgREST et la répartition des clés peuvent changer le choix.

## FAIBLE : 5

1. **1er janvier : le tour ne protège pas l'année nouvelle** (api/_fichiers_annees.js:21 et 73). Les écrans demandent toujours `an` et `an + 1` ensemble (api/_lmnp.js:517, api/_gestion.js:521 ; api/_garde.js:612). Dès que `an` est la nouvelle année, `an + 1` n'est pas dans la liste de la veille : parcours complet sans prendre le tour, par chaque serveur neuf, jusqu'au premier enregistrement réussi. Simulé : 2 parcours en même temps dans le même serveur (un derrière, un devant), contre 1 avant le lot (lu dans l'ancien code, pas rejoué). Résultats justes. Les « Limites » de C186 ne citent que « liste absente ou périmée » : ajouter ce cas, ou attendre la reconstruction déjà lancée dans le serveur.
2. **Deux trous dans les tests** : le code abîmé passe quand même (20 sur 20 verts) si on retire « || String(v.ans) !== String(w) » (ligne 77 : liste de la veille refaite derrière, pourtant annoncée dans le titre du test du 1er janvier), ou si une coupure 57014 sur les *changements* redonne un parcours complet (ligne 71 ; seule la tête est testée). Les deux marchent aujourd'hui (le second rejoué : 2 lectures, erreur dite, 0 parcours).
3. **Commentaire d'en-tête dépassé** (api/_fichiers_annees.js:23-29, texte de D204) : « Reconstruite si … la fenêtre a changé ou en cas de panne de lecture ». Depuis C186, une fenêtre changée ne reconstruit devant que si l'année demandée manque, et une base trop lente lève une erreur.
4. **L'index n'est contrôlé par rien** : api/_schema.js ne regarde pas les index. S'il n'est pas créé, ou reste invalide après une création « concurrently » interrompue, personne n'est prévenu.
5. **« create index concurrently » refusé dans une transaction** (docs/schema-memoire.sql:60) : exécuté avec une autre commande dans le même envoi, Postgres répond « CREATE INDEX CONCURRENTLY cannot run inside a transaction block » (constaté). Les index plus anciens du fichier ont déjà ce défaut. Préciser « à lancer seul ».

## Exigences contrôlées

- **Un seul gagnant** (vrai PostgREST) : tour absent, PATCH → 200 `[]` ; POST → 201 `[{"cle":"listefichiers:tour"}]` ; second POST → 201 `[]` ; PATCH d'un tour encore valable → 200 `[]` ; 10 PATCH lancés ensemble sur un tour périmé → une seule réponse non vide. `select=cle` ne gêne pas le filtre `valeur->>le`, même quand `valeur` change dans le même appel. La documentation de PostgREST 12 confirme « ignore-duplicates », « on_conflict » et « * » pour « % » ; elle ne dit pas ce qui est renvoyé quand rien n'est touché, d'où l'essai réel.
- **Serveur tué en route** : le tour est repris après 15 min, l'ancienne liste et ses changements servent entre-temps. Un enregistrement toujours coupé donne au plus un parcours toutes les 15 min par ce chemin.
- **Même serveur** : 2 appels ensemble sur une liste trop vieille = 1 seul parcours. La boucle de la ligne 21 se termine (5 appels mélangés, années couvertes ou non : tous justes).
- **Base lente** : erreur 57014 ou 504 « timeout » = 2 lectures, erreur levée, 0 parcours. Panne 503 = parcours, comme avant.
- **garderEcritureEtat** : accepte les trois écritures (clé nommée dans le corps ou filtre « eq. »).
- **Appelants** : erreur dite, jamais prise pour un vide. LMNP et gestion : `partoutErreur` → `verifPartout.erreur` (« ⚠ Lecture incomplète » dans public/lmnp.js:53), cases passées en panne, résultat non gardé en cache ; années passées : reprise dans `erreursLecture` (_gestion.js:565) ; api/_garde.js:612 avale l'erreur, mais ce n'est qu'un préchargement et le contrôle qui suit dit « 0 fichier lu » avec la cause. api/_souvenirs.js ne fait que réexporter la fonction.
- **Aucune suppression**, aucune donnée propre à l'utilisateur dans le code ajouté.

## Réellement exécuté

- 11 abîmements du code sur tests/fichiers-gardes.test.js : 9 font échouer au moins un test (tour ignoré ; tour jamais repris ; panne = tour pris ; 57014 = parcours ; pas de 2e essai ; boucle des années retirée ; fenêtre exacte exigée ; select=cle retiré ; tour pris par écrasement) ; 2 passent (FAIBLE 2).
- Sur le code non abîmé : fichiers-gardes 20 sur 20, interdits 16 sur 16, souvenirs-pagination 7 sur 7, audit-chaine-0412 21 sur 21 ; eslint sur les 2 fichiers et tsc : rien.
- Tous les tests/*.test.js : 6 593 tests, 6 452 réussis, 1 en échec, les autres sautés. L'échec (tests/interdits.test.js, périmètre de SEC1) est apparu pendant que mes propres scripts d'essai étaient à la racine de ma copie ; une fois retirés, ce fichier passe en entier (avec 8 autres fichiers : 103 sur 103). Le reste de `npm test` (relances.mjs, nuit.mjs, lmnp.mjs…) n'a pas été lancé.
- Simulations du vrai code (1er janvier, liste vieille, périmée, pannes 57014, 504 et 503) ; Postgres 16 et PostgREST 12.2.3 locaux.

## Non vérifié

- La vraie base : index créé et valide, version de PostgREST, plan réellement choisi, taille de 3 Mo (2 Mo sur mes données inventées).
- Les chiffres de C186 venus des journaux (290 coupures, 42 lectures, 41 000 fichiers, enregistrement manqué le matin) et la cause annoncée.
- Que l'enregistrement d'environ 4 Mo passe maintenant sous 8 s : ne plus renvoyer la valeur aide, mais rien ne le prouve. S'il est encore coupé, un parcours complet revient toutes les 15 min.
