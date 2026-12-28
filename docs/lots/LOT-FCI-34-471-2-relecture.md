Verdict : pro

Relecture indépendante du lot FCI-34-471-2 (expert-comptable et développeur, neuf sur le lot), 28/12/2026, en lecture seule.

- base : 95619ac3f33353ce9ca3d4874967d98fefc9e140
- relu : d693bee1b5ba6d6c4c186285d40d559a2cc21a33

Plage relue : `git diff 95619ac3f33353ce9ca3d4874967d98fefc9e140..d693bee1b5ba6d6c4c186285d40d559a2cc21a33` (36 fichiers). J'ai aussi lu la fiche docs/lancements/LOT-FCI-34-471-2.json (avis avant code « pro », M1 à M4, F1 à F3), les essais docs/essais/LOT-FCI-34-471-2.json (commit 56a72ab0, docs seulement), CLAUDE.md, le contre-examen /mnt/project-files/refaire-zero/fci/contre-examen-471-bred.md et l'examen causes-471-bred-examen.md. Le commit 87c17955 (fiche) et le commit 56a72ab0 (essais) ne touchent que des fichiers docs/. `node scripts/controle-lot.mjs --fiche docs/lancements/LOT-FCI-34-471-2.json` : fiche complète.

## Tests lancés

- `node --test tests/fci-34-471-2.test.js` : 17/17.
- Tests de liasse et voisins (`tests/*liasse*.test.js`, fci-34-causes, classement-provisoire, forme-journaux, fci31e*, fci-b3*) : 270 tests, 265 passent, 5 sautés, 0 échec.
- `npm test` complet dans une copie /tmp/rel4712 (git archive de d693bee1) : 11 313 tests, 10 échecs, tous dus à la copie sans dossier .git ou sans réglages privés. Je les ai relancés dans un clone /tmp/rel4712-g (après tests/syntaxe.sh) ou dans /tmp/l4712 : 0 échec. Eslint : 1 avertissement déjà présent avant le lot (api/_compta_preuves.js:9, fichier hors du lot).
- Panne de la règle fci-prevoyance-gerant (tests/regles-choix.json, de → par dans compta/faits/journal-entite.js) appliquée dans une copie : 471-2-13 échoue. La panne est bonne.

## Pannes essayées (copie /tmp/rel4712-m, jamais /tmp/l4712)

J'ai fait 22 mutations. Celles qui font échouer un test : mois ambigu ignoré (471-2-6) ; crédit apparié (471-2-9) ; deux lignes pour une échéance (471-2-7, deux variantes) ; appariement ligne à ligne pour toutes les formes (471-2-10 et FCI31e1-6/7/8) ; forme null traitée comme attestation (471-2-10) ; période qui ne finit pas au 31/12 (471-2-2) ; versement hors période (471-2-2) ; période sur deux années (471-2-2) ; statut des autres créances retiré (471-2-11) ; garde des natures (471-2-13) ; montant non contrôlé (471-2-7) ; mois pris à la date de la ligne (471-2-6) ; statut à cases rendu global (471-2-15) ; preuve « contrat-lu » retirée de l'ancienne règle (471-2-10) ; raison « nature du contrat non lue » (471-2-12).

Mutations qui passent tous les tests : voir MOYEN 3. P15 est sans effet, la mutation est équivalente.

## GRAVE

Aucun.

- Dépôt public : aucun n° de contrat, montant, nom de personne ni empreinte de n° réels dans le code, la config ou les tests. Les noms d'assureurs (« La Mondiale », « AXA France ») et la chaîne « xfidmp00-140126V1.4 » étaient déjà dans le dépôt avant le lot (config/classement-entites.json, tests/fci31e1-assureur.test.js). Les montants et n° du contre-examen (montant d'août, OD de réintégration, noms courts des contrats) ne sont pas recopiés.
- Valeur déduite : aucune nouvelle valeur affichée n'est déduite. Le mois est lu dans le libellé, le montant au centime sur l'échéance imprimée, la nature sur le document. La décision de rémunération et la 2042 ne valent que comme clés « fait:… », jamais comme réglage. Pour le cas des du/au rangés pour les formes « releve » et « paiement », voir FAIBLE 1.
- Le côté sûr est tenu. Avec la montée en releve-assureur-v4, tant que le jeu documents-<e>-assureur n'est pas relu dans la nouvelle version, api/_compta_faits_documents.js:366 ne donne aucun document (version différente). Toutes les lignes de famille 4 qui portent un n° passent alors « à prouver », sans preuve. Au journal, une ligne de retraite sans nom imprimé (« RETRAITE SUPPLEMENTA ») tombe au 471000, ce qui crée la cause globale « compte d'attente 471000 » : toutes les cases sont « à prouver », aucune « juste ». C'est sans danger, mais ce n'est pas encore écrit dans controle_en_ligne : voir MOYEN 4.
- Cases qui dépendent d'un doute :
  - une ligne à prouver au compte de la nature (« contrat-lu ») rend « à prouver » le 646 (balance) et, par le statut à comptes [646xxx, 467000], la case 2033-A|072 et ses totaux. J'ai vérifié par le graphe que 2033-B|244 et 2033-A|072 mènent à 264 → 270 → 310 → 136/142/180, puis au résultat fiscal (resultatFiscal et deficits-entite.js:44 propagent « dépend de … à prouver ») ;
  - le statut des conditions art. 62 / 39-1-1° pose la cause sur les 9 cases nommées : liasse-entite.js:249-253 dans la boucle, et 448-457 après le résultat fiscal, les déficits et le cadre C. Essai /tmp/rel4712/tests/zz-exp1.mjs et zz-exp2.mjs : aucune case du graphe en aval n'est « juste ». Les cases 2065 C2-* restées justes ne dépendent pas de la rémunération.
- Versions : banque-entite-12 → 13 (banque-entite.js:25), journal-1 → journal-2 (journal.js:28), liasse-entite-32 → 33 (liasse-entite.js:26), releve-assureur-v3 → v4 (config/lecteurs.json:36). Les clés de classement-provisoire sont recalculées.
- Règle fci-prevoyance-gerant :
  - config/decisions-compta.json:903 porte le choix, la source, date_texte 2016-03-02, le passage, premiere_annee 2025 et l'auteur. Le verdict, le relecteur et le rapport sont vides, comme 5 autres choix : ils sont traités à part, je ne les ai pas remplis ;
  - tests/regles-choix.json:1090 porte l'empreinte, le test, la panne, prouve et non_couvert. Le test 51e (« chaque choix comptable a sa ligne ») passe.

## MOYEN

1. Une ligne peut être reliée sur un mois qui n'est pas celui de son échéance (compta/faits/banque-entite.js:322-352, avec 449 et 458). La date de la ligne n'est jamais comparée au mois lu. Trois cas reproduits dans /tmp/rel4712/tests/zz-exp4.mjs, avec des données inventées :
   - (a) Deux n° dans le libellé : celui du contrat lu, suivi de 2025+09, et un n° inconnu en base, suivi de 2025+11. La ligne est du 06/11. Elle est reliée à l'échéance de septembre. Le n° inconnu ne compte pas dans `ds` (l. 458), et son mois est écarté (l. 331).
   - (b) Seule la référence de mandat porte « n° + année + mois », par exemple si la référence d'échéance est coupée ou abîmée. La ligne de décembre est reliée à l'échéance de septembre (mois du mandat).
   - (c) Une ligne du 06/03 dont le libellé porte 2025+11 est reliée à l'échéance de novembre.

   Impact limité : même contrat, même montant au centime, même compte 646. Aucun montant de case ne change, et le résultat et l'IS restent « à prouver » par le statut des conditions. Sur les vraies données, le cas (b) tomberait le plus souvent sur « deux lignes pour une échéance », donc à prouver. Mais la preuve affichée (« echeance <fait> ») peut nommer la mauvaise échéance, et la fiche classe le n° coupé en panne « réponse illisible ».

   Correction conseillée, au lot suivant ou avant l'envoi : exiger que le mois de la date de la ligne soit le mois de l'échéance ou le suivant ; tout autre n° « 2 lettres + 12 chiffres » suivi de l'année et d'un mois de l'exercice → « ambigu ». Chacun avec son test et sa panne.

2. Le lecteur v4 n'a pas été passé sur les vrais relevés de retraite ni sur l'attestation de paiement. L'essai réel dit « faits v3 des autres documents de l'entrée sous la clé de la version en vigueur ». Or le motif de période est élargi (compta/faits/releve-assureur.js:35 : toute « période du jj/mm/aaaa au jj/mm/aaaa »). Essai /tmp/rel4712-exp/r.mjs, textes inventés :
   - un relevé annuel qui imprime aussi « période du 01/01/2025 au 25/07/2025 » est lu en v3, mais en v4 il donne « total des versements non lu une seule fois » ;
   - une attestation de paiement avec « période du 01/04/2025 au 31/03/2026 » est lue en v3, mais en v4 elle donne « format non lu ».

   Le sens est sûr (document à prouver, lignes à prouver, 471000 pour les lignes sans nom), mais la promesse (h)/M1 « les 18 lignes de retraite restent reliées » n'est pas prouvée sur les vrais textes. À refaire hors dépôt avant l'envoi, ou à mettre dans controle_en_ligne : relire en v4 tous les documents de l'entrée, puis compter.

3. Des tests n'ont pas de panne qui les fasse échouer (consigne : chaque test a sa panne) :
   - **P7, compta/faits/liasse-entite.js:448-457.** Retirer « statut: 'a-prouver' » de la repose après le résultat fiscal ne fait échouer aucun test : 2033-B 310, 352, 306 sont déjà « à prouver » par attend_is dans le jeu de 471-2-15.
   - **P8, liasse-entite.js:252.** Retirer le marquer() dans la boucle ne fait échouer aucun test. L'assertion « dépend de 2033-B|306 à prouver » (tests/fci-34-471-2.test.js:262) est vraie même sans le code : 306 est dans attend_is.
   - **P10, banque-entite.js:331.** Compter les occurrences d'un autre n° : aucun test.
   - **P16, releve-assureur.js lectureAssureur.** Contrôle de l'année du du/au : aucun test.
   - **P18, journal-entite.js:189.** Remplacer le motif « fait:… » par une simple valeur non vide ne fait échouer aucun test, car 471-2-13 (tests/fci-34-471-2.test.js:219) n'essaie qu'un booléen et une chaîne. Ajouter le cas {decision:'oui', declaration:'oui'}.

   Correction : un jeu où 310/352 ne sont pas en attend_is (ou une fonction appelée seule), et des assertions qui tombent avec ces pannes.

4. controle_en_ligne n'est pas encore écrit : docs/lots/LOT-FCI-34-471-2.json est absent, ce qui est normal à ce stade. Il doit dire au moins :
   - la relecture des jeux documents-fci-assureur 2024, 2025 et 2026 en v4 AVANT le classement ;
   - puis, sur les vraies données, sans rien modifier : 18 lignes de retraite reliées par total au 646210, lignes de l'attestation de paiement au même compte, 471000 = 2 lignes, 8 reliées et 3 à prouver au 646220, statut des conditions présent, 360/360 cases « à prouver ».

   Il doit aussi dire que VERSION_JOURNAL change pour toutes les entités : compta/faits/is-bornes.js:30 refuse un journal d'une autre version tant que le robot n'est pas relancé. C'est le côté sûr, mais tous les journaux sont à recalculer. Enfin, l'essai n'a pas recalculé la liasse (« journal partiel ») : (h) « 360/360 » n'est pas prouvé par l'essai.

5. Portée des conditions art. 62 et 39-1-1° (config/journal-entites.json:377, natures ["prevoyance"] ; journal-entite.js:176 ne retient que le compte pris par la nature lue). Les mêmes conditions valent pour les cotisations de retraite facultatives du gérant (646210) et pour le contrat AXA pris par le nom (646200). Le contre-examen cite d'ailleurs une OD « réintégration AXA Madelin non déductible ». Aucune case ne sort « juste » pour FCI 2025, car une ligne de prévoyance par nature existe et attend_is tient le résultat. Mais une année sans prévoyance lue n'aurait pas cette cause. À trancher dans la règle (avis de l'expert) ou dans un lot suivant : natures ["prevoyance", "retraite"] et comptes pris par le nom.

## FAIBLE

1. releve-assureur.js:37 et 53-55 : pour les formes « paiement » et « releve », du/au valent AAAA-01-01 / AAAA-12-31. Ils viennent de l'année imprimée et non d'une période imprimée, et ils sont maintenant rangés dans le fait du total comme « période lue ». Avant le lot, lectureAssureur les déduisait déjà de la même façon, donc rien ne change. Écrire dans le fait que c'est l'année imprimée, ou ranger null.
2. Deux n° dont un seul en base (banque-entite.js:458, règle d'avant le lot) : la ligne suit le contrat lu. Le piège de la fiche ne couvre que deux n° lus en base. Voir MOYEN 1.
3. Le numéro liasse-entite-33 peut entrer en conflit avec le lot du fil Chelsy (écrit dans la fiche (f)) : à régler à la fusion, sans rebaser.
4. Les docs (fiche, essais) décrivent des faits réels sans chiffre : nombre de prélèvements, mois, 25/07, PV du 23/06/2025, débuts d'empreintes de documents. Aucun montant, n° ni nom. Acceptable, mais à garder au minimum dans le dépôt public.
5. Limite écrite et acceptée : l'assuré imprimé n'est pas vérifié (une prévoyance d'un salarié irait au 646220).

## Jugement d'expert-comptable

Le choix 646 est juste pour le contrat dont l'adhérent est la société. Il est défendable pour le contrat dont l'adhérent est le gérant, payé par la société : avantage en espèces, BOI-RSA-GER-10-20 § 10. Le 455 aussi est défendable. Il n'y a pas de contradiction avec le cabinet, Franck n'a pas à être averti.

Garder au 471000 le virement sans n° et le virement « solde dette » est prudent et conforme au contre-examen. Les deux conditions de déduction (art. 62 et 39-1-1°, non relus) sont posées sur le résultat fiscal et l'IS tant que la décision de rémunération et la 2042 ne sont pas lues : c'est correct.

Les MOYEN ne font sortir aucune case « juste » à tort. Je conseille de régler 1 et 3 dans un lot suivant (ou avant l'envoi si le temps le permet), et 2 et 4 avant ou au moment de la mise en ligne.

## Relecture complémentaire (essais)

Verdict des essais : pro (aucun défaut GRAVE).

Relu en lecture seule par un agent indépendant, qui n'a écrit ni le code ni les essais.
- code essayé : d693bee1b5ba6d6c4c186285d40d559a2cc21a33
- commit des essais : 56a72ab0a257d16b37a5caa906eccfc0c01846be

Vérifié :
1) `git diff d693bee1b5ba6d6c4c186285d40d559a2cc21a33..56a72ab0a257d16b37a5caa906eccfc0c01846be` touche un seul fichier, docs/essais/LOT-FCI-34-471-2.json (122 lignes ajoutées, un commit, aucun code).
2) Le champ « code » vaut d693bee1b5ba6d6c4c186285d40d559a2cc21a33.
3) Les 23 cas recopient mot pour mot, dans le même ordre, les 23 cas_reels de docs/lancements/LOT-FCI-34-471-2.json (comparaison stricte des chaînes). Tous sont marqués conforme = true. defautsEssais de scripts/controle-lot.mjs ne renvoie aucun défaut.
4) `node --test tests/fci-34-471-2.test.js` : 17 tests, 17 réussis, 0 échec. Chaque résultat cite des tests qui existent (471-2-1 à 471-2-17) et ces tests vérifient ce qui est écrit. Les raisons « plusieurs n° de contrat », « nature du contrat non lue », « aucune échéance du mois sur le document » et « remboursement » (RAISONS_ECHEANCE) sont toutes vérifiées.
5) Rien de réel : aucun montant, aucun n° de contrat, aucun nom d'assureur ou de créancier. Figurent seulement des comptes du plan comptable (471000, 646220, 467000) et des nombres de lignes.

Remarque (FAIBLE) : l'essai réel a été fait hors dépôt et sur un journal partiel, et la liasse n'a pas été recalculée en entier. C'est dit dans « essai_reel ». La chaîne complète reste à vérifier au contrôle en ligne.

## Relecture complémentaire 2

Verdict : pro (relecteur indépendant, ni auteur du lot ni de l'avis de l'expert, lecture seule, 28/12/2026). Écart relu : 56a72ab0a257d16b37a5caa906eccfc0c01846be..102ec9e10e2d3318a774a42d5913dd5259a6b1ef.

1) config/decisions-compta.json : seuls les champs verdict (« pro »), relecteur et rapport de la règle fci-prevoyance-gerant changent (diff de 3 lignes) ; choix, source, passage, date_texte, premiere_annee et auteur inchangés.
2) docs/lots/LOT-FCI-34-471-2-regle.md : les lignes Choix, Source, Passage et Première année sont identiques à la règle de config ; la ligne « Choix fci-prevoyance-gerant : pro (expert-comptable, <relecteur>) » est le format exigé par scripts/controle-lot.mjs. L'ajout est annoncé comme recopie par l'auteur. L'avis de l'expert, comparé ligne à ligne avec l'original : seule différence, « de 1 119 € » remplacé par « [montant retiré à la copie : dépôt public] », signalé. Même verdict (pro), aucune conclusion ajoutée ni changée. Le montant ne figure dans aucun commit (git log -S).
3) tests/fci-34-471-2.test.js : deux commentaires « // inventé » et une ligne coupée en deux ; valeurs et assertions inchangées. `node --test tests/fci-34-471-2.test.js` : 17 réussis, 0 échec.
4) docs/essais/LOT-FCI-34-471-2.json : code = e65e9b46709c7e7a6b98454a87c8f46d956d76bf en entier ; les 23 cas sont identiques mot pour mot (et dans l'ordre) aux cas_reels de la fiche de lancement, tous conformes. Entre e65e9b46 et 102ec9e1, seul le fichier d'essais change (docs).
5) Rien de réel ajouté : aucun montant réel, nom, n° de contrat ou assureur ; les montants des tests sont inventés.
Remarque (FAIBLE) : le npm test complet cité dans « essais_refaits » (11 313 tests) n'a pas été rejoué ici ; seul le test du lot l'a été.

## Fusion dans l'envoi unique (28/12/2026)

- base : 95619ac3f33353ce9ca3d4874967d98fefc9e140
- relu : 10d25e03c74763c5ef09522b5f2e541b8af38d44

Relecteur neuf (agent a50921ac94c727b55), sur la fusion à la main fa759c65f233caef270e271951d9df35a2741cad : « pro », 0 grave, 0 moyen, 2 faibles. Huit fichiers de configuration et de choix comparés à trois voies : rien perdu, rien inventé ; empreinte des journaux recalculée hors du test ; aucun effet croisé trouvé ; tests visés : 0 échec. Les vrais montants n'ont pas été rejoués.
Faibles : le compteur « liasse-attente-3 » a eu trois contenus avant cette réunion, jamais en ligne ; la fusion devait être couverte par cette fiche, c'est fait.
Après fa759c65, le relu ne contient en plus que la fusion automatique du lot imprimes-81-8, qui a sa fiche, et les essais refaits.
