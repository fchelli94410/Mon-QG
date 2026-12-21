Verdict : pro

Relecture indépendante finale du lot C1 (reprend la relecture n° 2, complétée du dernier commit) : journal en partie double d'une entité (Chelsy, exercice 2025). Relecteur : relecteur-c1-2 (développeur senior et expert-comptable). Relecture en lecture seule, le 21/12/2026.
- base : d9b6800c0b45486c0bcd58febb80b5bbafda126e
- relu : 5e978bd433a28171fa2818ded80bb7b7b9afebd6
- relecture n° 2 arrêtée à : 0b1d5da6d70bc596f68b2a9779dfec1799f7d806 (voir « Complément 0b1d5da6..5e978bd4 »)
- Documents lus : CLAUDE.md, docs/PLAN-RECONSTRUCTION.md, /mnt/project-files/refaire-zero/chelsy/plan-c1.md (v3), rapport de la 1re relecture /tmp/relecture-c1.md (« non », 3 GRAVE), diff complet base..relu, et en détail les commits postérieurs à 36dd1306b95c3b5270ac43748172ba8ce74aeed9.

## Exécutions
- `TZ=Europe/Paris node --test tests/journal-moteur.test.js tests/chelsy-c1-journal.test.js tests/od-fin.test.js tests/pieces-entite.test.js tests/compta-garde.test.js tests/tableau-pro.test.js` : 42 tests, 42 réussis, 0 échec, 0 sauté.
- `npx tsc -p . --noEmit` : 0 erreur.
- `git fetch -q origin main; node scripts/controle-lot.mjs --montants` : « 0 erreur(s) ». La garde des montants passe : M7 est corrigé.
- Essais de casse du lecteur du grand livre (script dans /tmp/rc2, hors dépôt), sur 8 cas :
  - débit = crédit sans solde imprimé : refusé ;
  - crédit seul : lu juste ;
  - montant décalé de 3 caractères, ou ligne avec un autre retrait : refusé ;
  - montant dans la mauvaise colonne : refusé ;
  - « crédit 450 / solde 450 » : refusé ;
  - colonnes prises sur une ligne Total plus bas dans le texte : lu juste.
  Aucune valeur supposée n'est rangée.

## Les 3 GRAVE de la 1re relecture : corrigés
- G1, corrigé. compta/faits/journal-entite.js:62-67 : l'OD « courus-n1- » (période déduite du mot « trimestre ») porte le statut « a-prouver », avec sa raison. Ses comptes (518800 et 768000) passent « à prouver », ainsi que leurs numéros au grand livre (correspondance, l.117). comparer() (l.154-155) n'applique une cause « explique » que si toutes les OD citées ont toutes leurs jambes « prouve ». Le test C1-J-2 le vérifie : l'OD N+1 donne la cause « a-prouver », pas « explique ». Si la ligne de N+1 n'est pas lue, aucune OD n'est écrite et l'écart reste « sans cause » (rouge), ce qui est prudent.
- G2, corrigé. journal-entite.js:80-83 et 92-94 : toutes les OD du 408 et du don, et leurs statuts, sont « a-prouver » avec la raison « fiche de la pièce remplie par IA ». Leurs comptes passent « à prouver », y compris le collectif « 40 » du grand livre par la correspondance. Le test le vérifie. Le filtre `source` accepte maintenant « contenu-societe » (2e point de M6).
- G3, corrigé. compta/faits/pieces-entite.js:31-62 : un total à deux montants est classé débit ou crédit selon les fins de colonnes lues sur une ligne Total à trois montants de même retrait (±1). Il faut une marge de 8 caractères ; sinon le total est refusé. Le test PE-1 couvre 580000 (incohérent) et 581000 (débit = crédit sans solde), tous deux refusés. Mes essais de casse confirment.

## GRAVE
Aucun. J'ai vérifié en particulier :
- Rien de déduit n'est présenté comme prouvé. Les seules OD « prouve » restantes sont l'extourne des courus d'ouverture (FEC de N−1) et les courus du DAT imprimés (lecteur à positions).
- Le grand livre du cabinet sert seulement à la comparaison. Le moteur ne le lit pas, et la cause « explique » repose sur les OD de l'appli.
- Partie double : une écriture déséquilibrée est refusée. N lignes de banque donnent N écritures, contrôlées par rapport à compteurs.lignes.
- Lecteur FEC v1 (LMNP) inchangé : les champs supplémentaires ne s'ajoutent qu'avec une version différente de VERSION_FEC, et le jeu « fec » n'a pas changé.
- Opérations serveur piecesentite et journalentite réservées au robot : contrôle `job_workflow_ref` de main et ACCES_COMPTA JOURNAL.
- Aucun montant réel, IBAN, SIREN ni nom de personne n'est ajouté par les corrections. Les exemples inventés sont marqués.

## MOYEN (10, non bloquants)
- M1 (ancien M1, non corrigé). config/journal-entites.json:134-145 et journal-entite.js:155 : une cause sans `od` (« renvoye-c2 » sur 444000, 695000, 699500) couvre un écart de n'importe quel montant. Un débit mal classé en 444 serait caché sous « renvoyé C2 ». Ce n'est pas présenté comme prouvé, mais il faut lier la cause à un montant avant C2.
- M2 (ancien M2, non corrigé). journal-entite.js:156-157 et api/_compta_journal_entite.js:59 : tout écart sur un compte « à prouver » prend la cause « a-prouver », quel que soit son montant. controlesOk peut donc être vert alors que la plupart des lignes sont à prouver. Il faut afficher à part le nombre d'écarts « a-prouver » et le nombre d'écarts « explique ».
- M3 (correction partielle). api/_compta_journal_entite.js:59 et journal-entite.js:106-110 : le vert exige maintenant un solde pour chaque compte de banque suivi (bien). Mais le contrôle ne porte que sur le DERNIER relevé arrêté au plus tard le 31/12, alors que le plan demande « 512 = solde imprimé à chaque date d'arrêté ». Si le relevé de décembre manque, le contrôle se fait sur un solde ancien (par exemple au 30/11) et passe au vert. Il faut contrôler chaque date d'arrêté, ou au moins exiger un arrêté couvrant le 31/12.
- M4 (ancien M4). compta/faits/journal.js:63-78 : une ligne de banque ventilée en N jambes (plan, M2) n'est pas prise en charge. C'est à faire avant le gel de l'interface pour FCI 78a et LMNP 77.
- M5 (ancien M5). pieces-entite.js:26-69 : le contrôle « Σ des comptes = Total du Grand-Livre » manque. Un compte sans ligne Total lisible disparaît du jeu « gl » sans refus.
- M6 (ancien M6, 1er point). od-fin.js:236 : un don par chèque débité DANS l'exercice ne donne aucune OD. La ligne de banque va alors au compte de sa règle (401000), et la charge 623800 n'est jamais passée. C'est signalé « à prouver » (journal-entite.js:94), donc non caché, mais la règle est fausse dans ce cas.
- M7 (nouveau, ancien M8 en partie). config/journal-entites.json:77-79 : quotes-parts des SCI en produit 761000 « Produits de participations » et en charge 655000. Les deux sont asymétriques : le Plan de comptes PCG 2025 prévoit 6555 et 7555 pour la comptabilité des associés non gérants. Aucun choix « chelsy-… » de config/decisions-compta.json ne porte ce classement, alors que le plan C1 dit « à trancher en C1 ». Aucune OD n'est écrite aujourd'hui (pas de lecteur de PV). Il faut ajouter le choix avec sa source avant le premier PV lu.
- M8 (nouveau). config/journal-entites.json:31, 47 et 83-91 : l'appli écrit ses avances aux SCI en 455001, et leurs comptes courants en 455000 à 455002. Or son propre choix chelsy-sci-compte dit maintenant « 267 ou 451, pas 455 ». C'est marqué « à prouver », donc non caché, mais le code contredit le choix.
- M9 (ancien M9, correction partielle). Le libellé de la cause 518000 cite bien le BOFiP. Des sources non vérifiées restent pourtant dans le code et la config : od-fin.js:160 (« PCG art. 513-4 »), od-fin.js:184 (« PCG art. 512-1, 121-3, 511-3, 122-6 »), journal.js:9 (« PCG art. 944-47 »), journal.js:137 (« PCG art. 112-2 ») et config/journal-entites.json:2 (« 944-47 »). Ce sont des commentaires, non affichés, mais les sources sont annoncées « remplacées ». Il faut les remplacer par une source vue ou les retirer.
- M10 (ancien M10). Tests du plan absents :
  - les 6 cas d'à-nouveaux, dont le report à nouveau débiteur apuré ;
  - « aucun 445 » ;
  - le moteur ne lit ni jeu « gl-* », ni FEC N, ni config/chelsy.json ;
  - chaque règle de classement CHELSY a son compte.

## FAIBLE (8)
- F1. journal.js:86-93 : une date impossible et des jambes à montant négatif sont acceptées.
- F2. api/_fec.js:124 : EcritureLet est rempli sans DateLet (FEC de contrôle, non transmissible).
- F3. Le jeu « journal-<e> » ne porte pas l'empreinte de la config.
- F4. config/classement-entites.json : les règles chelsy-impots et chelsy-avances sont larges (atténué par « à prouver »).
- F5. tests/chelsy-c1-journal.test.js:67 : un fragment de libellé bancaire réel est repris ; mieux vaut un libellé neutre.
- F6. docs/PLAN-RECONSTRUCTION.md (Avancement) et le rapport d'étape restent à mettre à jour dans le commit de docs du lot.
- F7. config/decisions-compta.json:88-122 : l'auteur a rempli lui-même verdict « pro », relecteur « relecteur-c1 » et rapport docs/lots/LOT-chelsyC1-relecture.md, fichier pas encore commité. Le rapport doit être commité sous ce nom avec la fiche, sinon le lien est mort.
- F8. pieces-entite.js:37-38 : sans ligne Total à trois montants de même retrait (±1) dans le texte, tous les totaux à deux montants sont refusés. C'est prudent, mais un grand livre dont le retrait change à chaque page donnera beaucoup de refus. À surveiller sur le vrai PDF.

## Choix comptables (config/decisions-compta.json, id « chelsy-… »)
Sources vues pendant cette relecture :
- Plan de comptes PCG 2025 de l'ANC (https://www.anc.gouv.fr/files/anc/files/1_Normes_fran%C3%A7aises/Plans%20comptables/Plan-de-comptes-PCG-2025.pdf) : intitulés lus de 267, 2674, 2677, 408, 451, 455, 508, 512, 5188, 6238, 655, 6555, 661, 761, 7555 et 768 ;
- BOI-BIC-BASE-20-10-20121204 (https://bofip.impots.gouv.fr/bofip/6391-PGP.html/identifiant=BOI-BIC-BASE-20-10-20121204), § 140, § 200 et § 210 ;
- BOI-BIC-RICI-20-30-20-20190807 (https://bofip.impots.gouv.fr/bofip/6495-PGP.html/identifiant%3DBOI-BIC-RICI-20-30-20-20190807), § 10 et § 180.

Choix chelsy-courus-imprimes : pro (expert-comptable, relecteur-c1) — source : BOI-BIC-BASE-20-10-20121204 § 140 (« prestations continues rémunérées notamment par des intérêts », rattachées au fur et à mesure de leur exécution) ; Plan de comptes PCG 2025 (ANC), comptes 5188 « Intérêts courus à recevoir » et 768 « Autres produits financiers ».
Choix chelsy-courus-prorata : pro (expert-comptable, relecteur-c1) — source : BOI-BIC-BASE-20-10-20121204 § 140 ; Plan de comptes PCG 2025 (ANC), comptes 5188 et 768. Réserve : le prorata par jours n'est juste que si le solde rémunéré est stable sur la période ; « période non imprimée = à prouver » est bien codé.
Choix chelsy-fnp-408 : pro (expert-comptable, relecteur-c1) — source : BOI-BIC-BASE-20-10-20121204 § 200 (dépenses engagées dans l'exercice, quelle que soit la date d'exigibilité ou de paiement) et § 210 (dettes certaines et déterminées, non payées, au passif) ; Plan de comptes PCG 2025 (ANC), compte 408 « Fournisseurs - Factures non parvenues ».
Choix chelsy-don-charge : pro (expert-comptable, relecteur-c1) — source : BOI-BIC-RICI-20-30-20-20190807 § 10 et § 180 (« l'exercice au cours duquel les dons et versements sont effectués ») ; Plan de comptes PCG 2025 (ANC), compte 6238 « Divers (pourboires, dons courants) ». Réserve : la page ne dit pas si un chèque est « effectué » à sa remise ou à son débit ; le choix retient la remise, cohérente avec le reçu daté de l'exercice.
Choix chelsy-dat-classement : non — aucune source officielle vue ne fixe le critère « retrait anticipé possible : 512, bloqué : 508 ». Le Plan de comptes PCG 2025 donne seulement les intitulés 508 et 512. Le statut « à prouver » reste juste.
Choix chelsy-sci-compte : pro (expert-comptable, relecteur-c1) — source : Plan de comptes PCG 2025 (ANC), comptes 267 « Créances rattachées à des participations », 2674 « … hors groupe », 2677 « Autres créances rattachées à des participations », 451 « Groupe » et 455 « Associés - Comptes courants » (comptes des associés de la société elle-même). Réserve : la config écrit encore en 455 (voir M8).

## Complément 0b1d5da6..5e978bd4
Diff relu en entier : `git diff 0b1d5da6d70bc596f68b2a9779dfec1799f7d806..5e978bd433a28171fa2818ded80bb7b7b9afebd6` (commit 5e978bd4 « Lot C1 : index des fichiers et liste des ops du robot dans le test »). Il touche 2 fichiers :
- docs/INDEX-FICHIERS.md : 3 lignes d'index (api/_compta_faits_entite.js, api/_compta_journal_entite.js, config/journal-entites.json). C'est de la documentation, sans code et sans montant.
- tests/compta-intermediaires.test.js:321 : la regex qui recopie la liste des ops réservées au robot dans api/compta.js gagne 'piecesentite' et 'journalentite'. C'est le reflet exact de api/compta.js:82 à 5e978bd4, où ces deux ops ont été ajoutées par le lot (vu dans le diff base..relu).
Aucune garde n'est réduite :
- La regex reste ancrée sur la liste complète, entre crochets, suivie de `.includes(String(op)) && !/…compta-(intermediaires|journal|classement)…`. Elle échoue donc si une op est retirée de la liste, si l'ordre change, ou si le refus par job_workflow_ref disparaît. Aucune op n'a été retirée et aucun motif n'a été élargi.
- La table ACCES_COMPTA reste gardée par tests/compta-garde.test.js. Ce test liste toutes les ops, réserve piecesentite et journalentite au seul compta-journal.yml et refuse toute op inconnue. Une op robot qui ne serait pas réservée fait donc toujours échouer ce test.
- Les routes de api/compta.js:143 et 145 sont placées APRÈS la garde de la ligne 82 : un appel sans job_workflow_ref de main reçoit 403.
Exécutions à 5e978bd4 :
- `TZ=Europe/Paris node --test tests/cartographie.test.js tests/compta-intermediaires.test.js` : 31 tests, 31 réussis, 0 échec, 0 sauté.
- `TZ=Europe/Paris node --test tests/compta-garde.test.js` : 13 réussis, 0 échec.
Constat : aucun GRAVE, MOYEN ni FAIBLE nouveau. F6 et F7 restent ouverts (docs et rapport à commiter avec la fiche).

## Bilan
0 GRAVE, 10 MOYEN, 8 FAIBLE sur base..relu (d9b6800c0b45486c0bcd58febb80b5bbafda126e..5e978bd433a28171fa2818ded80bb7b7b9afebd6) : verdict « pro ».
- Les 3 GRAVE de la 1re relecture sont corrigés et testés.
- Les MOYEN restants ne présentent aucune valeur déduite comme prouvée. Ils sont à traiter avant le gel du moteur (FCI 78a) et avant C2 : M1 à M3 pour que le vert du robot ait un sens, M7 et M8 pour les SCI.
