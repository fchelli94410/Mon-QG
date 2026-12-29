Verdict : non

# Relecture indépendante : LOT-FCI-78-ca3od-2 (OD de CA3 trimestrielles), 29/12/2026

- base : 4e333dff44a7e8908817b2b8eb3dd01038b30aa8
- relu : e67b9649e420d73d6c108dddb9b8d334d5261361 (fiche 3b8ea8b0745384747b2d4ddc721cf081f47e5b74, code 3beca3b8e86d289b41ae7eb440b146f098aedb29, essais e67b9649e420d73d6c108dddb9b8d334d5261361)

Relecteur : agent développeur senior et expert-comptable, indépendant. Il n'a écrit ni le lot, ni sa fiche, ni son avis. Travail en lecture seule dans un worktree détaché, /tmp/rv78, retiré à la fin.
Lu : CLAUDE.md, skill fabrication-appli, fiche docs/lancements/LOT-FCI-78-ca3od-2.json, docs/essais/LOT-FCI-78-ca3od-2.json, fci/LOT-FCI-78-ca3od-2-avis-avant-code.md, fci/lot-78-ca3od-2-essai-reel.md, le diff complet base..relu (27 fichiers), compta/faits/journal.js › construireJournal, compta/faits/ca3-entite.js (paiements, comparerCabinet).
Note : docs/PLAN-RECONSTRUCTION.md et l'avis ca3od-1 n'ont pas été relus ici. L'avis ca3od-2 dit avoir lu le plan (règle 14 et chiffres) sans rien de contraire.

## Résultat en une phrase

La comptabilité est juste. La garde tient : aucune OD sans égalité au centime, pas de double compte des frais, aucun 2e calcul. Mais le test du lot recopie dans le dépôt public des valeurs réelles de la société, marquées « inventé ». C'est un GRAVE, et le verdict est donc « non ».

## Commandes lancées (TZ=Europe/Paris)

- `node scripts/reglages-prives.mjs --essais` : réglages inventés posés.
- `node scripts/controle-lot.mjs --fiche docs/lancements/LOT-FCI-78-ca3od-2.json` : « Fiche de lancement complète ». La fiche a été commitée seule (3b8ea8b0, 1 fichier).
- Tests du lot et tests touchés (fci-78-ca3od, causes-prets-1, forme-journaux, grand-livre-entite-1, chelsy-*, fci-34-*, fci-78-*, forme-fec*) : 898 tests, 895 réussis, 0 échec, 3 sautés (vraies données chiffrées, clé QG_CLE_DONNEES_TEST absente du poste).
- `npm test` complet (syntaxe, eslint, tsc, puis tests) : terminé. Relance de `node --test tests/*.test.js` : 12 564 tests, 12 311 réussis, **0 échec**, 253 sautés.

## Points jugés

1. **OD écrite sans égalité : aucun chemin trouvé.** Une OD de CA3 n'entre au journal que par `g.od` (compta/faits/journal-entite.js:551). `g.od` n'est rempli que si `egal` (compta/faits/od-ca3.js:146-148). `egal` compare au centime la collectée (crédits − débits) et la déductible (débits − crédits) du journal construit sans OD de CA3 (j0) aux cases du jeu. Les à-nouveaux (origine « ouverture », journal.js:125) sont exclus. Les comptes sont exacts, jamais par préfixe. Les bornes sont `du`/`au` du jeu. Les trimestres à crédit, à zéro, de jeu incohérent, d'autre version ou d'autre classement, et les réglages mal formés ne donnent aucune candidate. L'OD est équilibrée par construction : crédit reporté et crédit à reporter valent 0, et l'équation des cases est contrôlée (od-ca3.js:68). construireJournal garde de toute façon les seules écritures équilibrées.
2. **Frais bancaires : la garde tient, et les tests cassent bien sans elle.** Trois pannes ont été posées en mémoire dans od-ca3.js:146 :
   - (a) `egal = true` : 9 échecs, dont OD-1 (frais), OD-3 (trimestre mixte), OD-4 (fnp-tva), OD-7 (propriété) et OD-pannes ;
   - (b) déductible « ≤ case » : 7 échecs, dont OD-1, OD-3 et OD-7 ;
   - (c) collectée non comparée : 4 échecs (OD-5, OD-6, OD-10, OD-pannes).
   Le fichier a été remis à l'identique ensuite (git status propre).
3. **Pas de 2e calcul de la TVA.** od-ca3.js recopie les cases du jeu. `mouvement` additionne des lignes déjà écrites, comme `soldesBanque` dans journal.js. controleCa3 lit un solde de balance et la nette due du T4. Aucun taux, aucune pièce relue.
4. **Paiements reliés : aucun n'est dit prouvé à tort.** relierPaiementsCa3 (od-ca3.js:175-185) n'ajoute qu'une raison sur la jambe du compte à décaisser. Statut et montant restent inchangés. Le rattachement est celui du jeu (mois du motif, ca3-entite.js:218), jamais par le montant. Dans l'essai, les 3 lignes restent « a-prouver → a-prouver » (paiement du T4 N-1 et paiements des T1 et T2).
5. **« 4 OD du cabinet » et « 6 lignes piece-introuvable » : juste.**
   - Les 4 OD : `comparaison_cabinet.regularisations` compte des pièces distinctes (ca3-entite.js:401-408, 485). Le statut les nomme sans les écrire.
   - Les 6 lignes : 2 OD (T2, T3) de 3 jambes chacune donnent 6 lignes « date-piece-piece-introuvable ».
   - Le texte de docs/essais omet cependant aussi les +6 « journal-sans-libelle » et +6 « compte-sans-libelle » que montre l'essai réel (FAIBLE 2).
6. **Les 12 empreintes FIGE sont justifiées.** Contre-épreuve faite : avec la seule chaîne VERSION_JOURNAL remise à « journal-14 » sur le code du lot, l'ancien fichier tests/causes-prets-1.test.js (base 4e333dff, anciennes empreintes) passe à 17/17, 0 échec. Seule la version change.
7. **Valeurs réelles : NON (voir GRAVE 1).** CHELSY et LMNP sont inchangés :
   - CHELSY n'a pas de réglage od.ca3 (vérifié dans config/journal-entites.json, seul FCI.od.ca3 et FCI.od._ca3 ajoutés) ;
   - OD-17 rend un journal identique à l'octet ;
   - grand-livre-entite-1 donne un journal LMNP et un journal société égaux hors version ;
   - les tests chelsy-* ne changent que la chaîne de version.
8. **Cas, pannes et M1 à M4.** Les 15 cas de docs/essais sont identiques mot pour mot aux 15 de la fiche, tous « conforme ». Les pannes sont couvertes par OD-13 et OD-21, mais ne sont pas recopiées dans docs/essais (FAIBLE 3). M1, M2 et M3 sont recopiés dans la fiche. M4 est constaté (la fiche d'achats-2 ne dit plus journal-12).

## GRAVE

**G1 — Valeurs réelles de la société recopiées dans un test du dépôt public, marquées « inventé ».** Lieux : tests/fci-78-ca3od.test.js:166, :189, :205, :335.
- Les trois dates des prélèvements de TVA du test sont exactement les trois dates réelles des lignes du compte à décaisser reliées dans l'essai réel (fci/lot-78-ca3od-2-essai-reel.md, B : [valeur réelle retirée]) : trois appels `L(…)` du test.
- Le montant du paiement du T1 du test, `[valeur réelle retirée]` (montant et ep) (lignes 166-167 et 335-336), est le montant réel. L'essai donne « T1 : écart de paiement du jeu [valeur réelle retirée] » pour une nette due à 0, soit le prélèvement réel du T1 ([valeur réelle retirée]).
- Une coïncidence est exclue : 3 dates sur 3 et le montant du trimestre correspondent.
- Règles enfreintes : CLAUDE.md (« Aucune valeur propre à Franck dans le code »), skill fabrication-appli § 4 (« toute valeur de Franck trouvée dans le code compte comme GRAVE ») et la fiche elle-même, qui dit : « Données INVENTÉES (aucun nom, n° ni montant réel) ».
- Correction : remplacer ces dates et ces montants par des valeurs réellement inventées (autres jours, autre montant), puis refaire l'empreinte et la relecture. La branche est déjà poussée sur un dépôt public : l'historique garde ces valeurs. Le dire au coordinateur, qui décide s'il faut en parler à Franck.

## MOYEN

**M1 — preuve_de_fin (5) : la liasse avant/après n'est pas comparée dans l'essai.** Lieux : docs/lancements/LOT-FCI-78-ca3od-2.json (preuve_de_fin 5 : « liasse et FEC de contrôle comparés avant/après ») ; docs/essais/LOT-FCI-78-ca3od-2.json:81 ; fci/lot-78-ca3od-2-essai-reel.md.
- L'essai compare le FEC de contrôle, les soldes des 3 comptes de TVA et le total des débits, mais aucune liasse.
- Or les OD des T2 et T3 déplacent les soldes des comptes 4457x, 4456x et 4455x, donc les cases de dettes et de créances fiscales du bilan.
- Correction : refaire l'essai avec la liasse avant/après, ou écrire `fait: false` avec la raison dans la fin.

## FAIBLE

1. **forme-fec : un cas de plus sans montée de version, et il manque dans `dejaDits`.**
   - compta/preuves/forme-fec.js:22 ajoute le cas « piece-introuvable », mais VERSION_FORME_FEC reste « forme-fec-8 » (forme-fec.js:21). Le résultat est inchangé pour les données existantes : aucun autre code n'émet ce cas (grep).
   - « date-piece-piece-introuvable » manque dans `dejaDits.obligatoires` (forme-fec.js:227). Dans un FEC où ce serait la seule faute, le contrôle commun « obligatoires » la compterait une 2e fois (« fec-obligatoires »).
2. **Texte des essais incomplet.** docs/essais/LOT-FCI-78-ca3od-2.json:81 dit « 6 lignes de plus en date-piece-piece-introuvable » mais omet les +6 « journal-sans-libelle » et +6 « compte-sans-libelle » que montre l'essai réel (89→95, 504→510).
3. **Pannes absentes des essais.** docs/essais/LOT-FCI-78-ca3od-2.json ne recopie pas les 3 pannes de la fiche avec leur preuve. Elles sont couvertes par OD-13 et OD-21 : à écrire dans la fin.
4. **Jambe « prouvée » possible sans la CA3 déposée.** compta/faits/od-ca3.js:84 et :105 : une jambe prend « prouve » si sa case du jeu est « prouvee », alors que la déclaration CA3 déposée est introuvable (pieceManque posé). C'est conforme au cas 3 (« jamais meilleur que sa case »). Aucun cas de 2025 n'est concerné (cases « a-comparer »). À surveiller quand ca3-entite rendra des cases prouvées.
5. **Statut « OD écrite » sans contrôle de refus.** compta/faits/journal-entite.js:551 et od-ca3.js:148 : le statut « OD de CA3 écrite » est posé avant la 2e construction. Si construireJournal refusait l'OD, le statut mentirait. C'est impossible aujourd'hui (équilibre garanti par od-ca3.js:68 et date dans l'exercice), mais aucun test ne relie le statut à `controles.refusees`.

## Ce qui est bon

- Module séparé, pur et sans réseau. Le branchement est petit : 6 lignes dans journal-entite.js et le chargeur tvaDuJournal.
- La garde est stricte et sans tolérance. Les pannes mènent à « aucune OD » et jamais à un faux 0.
- L'à-nouveau de la collectée n'est jamais liquidé.
- Le crédit de TVA est en attente.
- Le contrôle (d′) est lu sans écriture d'ajustement.
- Les journaux sans réglage sont identiques à l'octet.

Note de copie (auteur du lot, 29/12/2026) : rapport recopié du dossier du projet (refaire-zero/fci/LOT-FCI-78-ca3od-2-relecture.md), verdict et SHA inchangés ; les valeurs réelles de la société citées par le relecteur (montants, dates, clés de jeux) sont remplacées par « [valeur réelle retirée] », pour qu'aucune n'entre dans le dépôt public (règle 11 du plan, ordre du fil Sécurité). Original intact hors dépôt.
