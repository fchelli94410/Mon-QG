Verdict : pro

# Relecture indépendante : lot FCI-78-br-releve-1 (29/12/2026)

Relecteur : développeur senior et expert-comptable indépendant. Je n'ai écrit ni le lot, ni sa fiche, ni l'avis avant code. J'ai travaillé en lecture seule, dans le worktree temporaire /tmp/rel78, retiré à la fin.

- Base : 209eccd993c061a74ce58a2e56baf103dd69311b
- Relu : cc71a5cd8aa80fb964f3b430691c206cd236b790 (code 2a24bc05fb511ce4be701cf0db0385aec10567fc, puis les essais seulement)
- Fiche : 00d9ac06e ; `node scripts/controle-lot.mjs --fiche` : « Fiche de lancement complète ».

## Essais rejoués (TZ=Europe/Paris, après `node scripts/reglages-prives.mjs --essais`)

- Tests du lot et les 22 fichiers de tests touchés, plus tests/fci-78-choix.test.js et tests/ecarts-constates-ecran.test.js : 482 réussis, 0 échec.
- Les 136 fichiers de tests qui lisent regles-choix, decisions-compta, inventaire, liasse-attente ou journal-entites, plus valeurs-privees et valeurs-en-dur : 2 353 réussis, 0 échec.
- Passage complet `node --test --test-concurrency=3 tests/*.test.js` : 12 250 réussis, 0 échec, 253 sautés. « envoi muet 21 s » réussit dans ce passage.
- eslint sur les 6 fichiers JS du lot : aucune erreur.
- tests/causes-prets-1.test.js : j'ai remis le moteur journal-12 et les anciennes empreintes sur une copie : 17 sur 17. Le changement d'empreintes vient donc du seul numéro de version.
- Sonde à part, hors dépôt, sur données inventées : voir MOYEN 2.

## Réponses aux points demandés

1. **Fin du numéro (config/journal-entites.json:426, `fin_compte`) : pas GRAVE, FAIBLE.**
   - La règle 11 du plan interdit un numéro de compte **complet**. Ici il n'y a que 4 chiffres, et aucune empreinte d'un numéro n'est ajoutée : la sortie de `numeroImprime` n'est jamais rangée.
   - C'est déjà l'usage du dépôt : config/comptes-suivis.json:6 contient `\d*1896`, et le cas a été classé FAIBLE en LOT-52a.
   - Autre voie, plus propre : faire comme les motifs de Chelsy (config/prives.json › chelsy.json › releves.comptes.N.motif). Il faut alors ajouter le chemin `entites.FCI.banque_cabinet.releves.fin_compte` dans config/prives.json (journal-entites.json n'y figure pas encore). Il faut aussi ranger le jeu en base, `reglages:<fichier>:<empreinte>`, par scripts/reglages-prives.mjs › preparer, avant la recette. Ou bien le mettre sous un chemin privé de fci.json.
2. **fci-banques-512 et fci-virement-580 : pas un faux « pro » sur le fond, mais une trace rompue (MOYEN 1).**
   - Les deux phrases nouvelles sont exactement celles que l'expert a écrites en M1 de l'avis avant code « pro ».
   - En revanche, leur `rapport` (LOT-FCI-78-choix-1-regle.md) ne les recopie pas.
3. **Test d'écran : FAIBLE, sans lien avec le lot.** Le fichier n'est pas touché, et il passe ici au passage complet. C'est une question de délai sous la charge.
4. **Les 29 tests changés sont justifiés.**
   - Version journal-12 → journal-13 et liasse-attente-9 → 10.
   - Empreintes de causes-prets, vérifiées par moi.
   - Empreinte de forme-journaux : 4 données nouvelles et la cause « B ».
   - Empreintes de regles-choix : texte changé, plus la règle nouvelle et sa panne.
   - regles-reglages-valeurs : la reprise est essayée en retirant le mode.
   - societes-base : le jeu releves-cabinet est exclu des gardes de départ, avec sa raison écrite.
   - compta-garde : op nouvelle.
   - liasse-attente-cases : contexte C-BANQUE-SANS-RELEVE.
   - Aucune assertion n'a été affaiblie sur le fond.
5. **Deuxième calcul et « lu une fois ».**
   - `ligneRecue`, `joursCabinet` et `soldeAuJour` sont des fonctions seules et partagées.
   - Le relevé est rangé une fois (doc:<empreinte>), jamais relu. Une même empreinte ne donne qu'un seul relevé.
   - « perdu » n'apparaît que dans un commentaire et dans un test qui l'interdit.
   - Exception : le contrôle des soldes imprimés (M10) n'est pas le calcul d'arretesDuJournal, et il est faux sur l'à-nouveau (MOYEN 2).
   - **Le 16/04 :**
     - la jambe 580000 est prouvée par la ligne CA : virement « Fci » reconnu par la règle fci-interne, au centime, de sens inverse, à J+1 ;
     - la jambe 512002 n'est prouvée qu'indirectement. La ligne CA prouve une arrivée de fonds venant de la société, et le compte d'origine (512002) est tiré du grand livre du cabinet par appariement.
     - C'est exactement ce que permettent le critère (a′) (« une ligne prouvée par un relevé … (virement) est passée avec cette seule preuve ») et l'avis de l'expert. Le statut « prouve » respecte donc la règle écrite ; la limite est dite en FAIBLE 2.
6. **Couverture de la fiche.** Les 19 cas des essais sont identiques mot pour mot à ceux de la fiche (comparés par programme). Les 3 pannes sont couvertes par des tests nommés. Restent des réserves sur le cas 19 (MOYEN 2) et sur (0b) et la demande (MOYEN 3).

## GRAVE

Aucun.

## MOYEN

**MOYEN 1. config/decisions-compta.json:1020 et :1033 : trace du verdict « pro » rompue.**
- Le `choix` est réécrit, mais `relecteur` et `rapport` désignent encore LOT-FCI-78-choix-1-regle.md, qui recopie l'ancien texte.
- docs/lots/LOT-FCI-78-br-releve-1-regle.md:19 annonce que ces règles seront dites « en attente » dans la fiche de fin. Pourtant la config garde `verdict: "pro"`, et le code le lit tel quel (api/_compta_liasse_suivi.js:95).
- Le contrôle de recette (scripts/controle-lot.mjs:230) refuserait ces règles si elles étaient citées comme appliquées.
- Correction, en docs seulement : ajouter dans LOT-FCI-78-br-releve-1-regle.md, pour chacune, la ligne « Choix <id> : pro (expert-comptable, <relecteur>) » avec le choix, la source, le passage et la « Première année » actuels, recopiés de l'avis M1, puis faire pointer `relecteur` et `rapport` sur ce rapport. Autre solution : `verdict` ≠ « pro » jusqu'au rapport. Les deux ne sont pas en ligne : il n'y a pas de changement de méthode à déclarer.

**MOYEN 2. compta/faits/banque-sans-releve.js:207 : contrôle M10 de l'ancien solde.**
- Pour un relevé ouvert avant l'exercice, la ligne compare à `soldeAuJour(j, banque, veille)`. Or l'à-nouveau est daté du `${an}-01-01` (compta/faits/journal.js:125) : il est donc exclu, et le journal vaut toujours 0 à la veille. Le commentaire (l. 186, « à-nouveau compris ») est faux.
- Sonde, à-nouveau 512 = 5 000 inventé :
  - ancien imprimé de 5 000 (juste) : `ouverture.ok = false`, statut bloquant à tort ;
  - ancien imprimé de 0 : `ouverture.ok = true` à tort.
- Le total `ok` reste rattrapé par le contrôle du nouveau solde (l. 209) pour un relevé cohérent, jugé par jugerReleve. Mais le diagnostic est faux, et il y a une fausse alerte bloquante dès que l'à-nouveau n'est pas nul.
- Le cas 19 de la fiche exigeait « même calcul que arretesDuJournal (fonction réutilisée) ». Ce n'est pas le cas : arretesDuJournal compte les écritures `origine === 'ouverture'`, compta/faits/journal-entite.js:1211. Les essais le disent pourtant « conforme ».
- Sans effet sur la vraie société aujourd'hui (à-nouveau nul au FEC 2024).
- Correction : compter les écritures d'ouverture dans le solde de la veille, ou réutiliser le calcul d'arretesDuJournal. Ajouter un test avec un à-nouveau non nul.

**MOYEN 3. Demande « donne l'effet sur les 180 cases » et preuve (0b) non faites.**
- docs/essais/LOT-FCI-78-br-releve-1.json, champ `essais` : le compteur de l'étape 38 n'a pas été recalculé avec le code du lot. Celui d'avant vient de l'essai du lot 471, et celui d'après est « attendu inchangé ».
- Dans la fiche de fin : `fait: false` avec la raison, et mesure en ligne après le passage du robot (controle_en_ligne). Jamais « inchangé » sans mesure.

## FAIBLE

1. **config/journal-entites.json:426 : `fin_compte` à 4 chiffres dans le dépôt public.** Voir le point 1 ; voie privée possible par config/prives.json.
2. **compta/faits/banque-sans-releve.js:158-164 et compta/faits/journal-entite.js:522 : la réception du virement ne contrôle ni le libellé ni l'exclusivité.**
   - Les candidats sont toutes les lignes libres contre 580, y compris une ligne déjà appariée à un virement entre deux comptes suivis. Une même ligne CA peut alors prouver deux virements.
   - Le 580 non soldé le montrerait. Le défaut existait déjà en mode reprise, mais il prouve maintenant deux jambes.
   - Rien ne vérifie que le libellé imprimé nomme le compte d'origine.
3. **compta/faits/banque-sans-releve.js:84 et 105-111 : la raison « relevé rangé, non lu » est tirée de la date en tête du nom de fichier.** Ce n'est qu'un texte, jamais une preuve, mais c'est une déduction. Mieux vaut dire « fichier du dossier du compte non lu ».
4. **compta/faits/banque-sans-releve.js:150 : écriture « a-prouver » même si toutes ses jambes sont « prouve ».** C'est le cas d'un virement couvert par le relevé du compte.
5. **tests/ecarts-constates-ecran.test.js : délai sous charge.** Le fichier n'est pas touché, et il passe ici (12 250 / 0).
6. **Fichiers hors de la préparation § 4.5** : api/compta.js, api/_compta_acces.js, config/inventaire.json et les tests de version. Ils sont nécessaires et justifiés.
7. **config/journal-entites.json:426 : `mention` dit encore « repris du grand livre du cabinet ».** Elle ne sert plus en mode relevé, mais elle reste exigée par compta/faits/journal.js:58. Texte devenu périmé.
