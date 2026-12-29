Verdict : pro

# Relecture indépendante : LOT-FCI-78-achats-2 (journal des achats AC de FCI), 29/12/2026

Relecteur : agent développeur senior et expert-comptable, sous-agent du coordinateur. Je n'ai écrit ni ce lot, ni sa fiche, ni son avis avant code. J'ai travaillé dans un worktree temporaire détaché, en lecture seule (/tmp/rel78, retiré à la fin), et dans une copie jetable pour les essais (/tmp/rel78b, retirée).

- base : cc71a5cd8aa80fb964f3b430691c206cd236b790
- relu : 556ea21edd328c34d5bef1db9a703965a5da9000
- historique relu : base..relu = 4 commits (20a6ebfb8 fiche seule, 579d400a9 tests, d50c99bab code, 556ea21ed essais). Aucun commit d'achats-1 dans l'historique (pas de 11ef84fe).

## Contrôles faits

- `node scripts/reglages-prives.mjs --essais`, puis `TZ=Europe/Paris npm test` sur 556ea21e : **12 540 tests, 12 287 réussis, 0 échec, sortie 0** (le reste est sauté). Le fichier du lot `tests/fci-78-achats.test.js` passe 37 sur 37. Les tests touchés (chelsy-*, fci-34-*, fci-78-*, fnp-tva-1, causes-prets-1, fci-b3-331d1, forme-journaux, grand-livre-entite-1, entite-achat-paye) n'ont aucun échec.
- Empreintes de `causes-prets-1` : avec VERSION_JOURNAL remis à journal-13 et le test de la base, les 17 tests passent. Seule la version change donc ces empreintes.
- Panne de `regles-choix` (fci-achats-engagement, `const raison = true ? null`) appliquée à la main : 78A-P1, P2, P3, P4, P5, P6 et P8 deviennent rouges. Le test P8 montre aussi qu'achatsPayes rattrape le faux « prouvé » dans le journal complet.
- `node scripts/controle-lot.mjs --fiche` : fiche complète. Fiche committée seule (20a6ebfb8) avant les tests et le code, sans modification ensuite.
- Fiche comparée à celle que l'avis a lue (`fci/fiche-LOT-FCI-78-achats-2.json`). Voir M1.
- Essais adverses sur `ecrituresAchats` seul et dans le journal complet (`journalEntite`), avec des données inventées : remboursement de même montant, double paiement d'une même facture, paiement daté avant la facture, verdict absent.
- Valeurs réelles : j'ai fouillé tout le diff de chaque commit de base..relu, y compris 579d400a9 (fichiers repris d'achats-1). Je n'ai trouvé aucun n° de facture réel, aucun montant ni aucune date réels. Les seuls nombres sont des comptes du plan ou des montants marqués « // inventé » (n° X100001…, TVA FR0099999999x). Les noms de tiers de config (alias CAPEX et PORTIFY) étaient déjà dans la table aux_libelle de la base.

## Réponses aux points demandés

1. achatsPayes étendue pour les écritures `achat-` (journal-entite.js:583 et :1430-1432) :
   - **2e calcul ?** En partie, oui. La condition « payée seule par une ligne reliée, au centime » est codée deux fois : dans le module (achats-journal.js:203, `paye.factures === 1`, avec :180 pour le montant) et dans achatsPayes (journal-entite.js:1432 : même clé de preuve, même auxiliaire, débit = crédit). Les deux s'ajoutent (le module pose, achatsPayes ne peut que retirer), donc ce double codage ne donne jamais de faux « prouvé ». Il peut seulement donner deux raisons différentes si un jour les deux codes divergent (MOYEN M2).
   - **« Prouvé » à tort ?** Je n'ai trouvé aucun cas où une facture non payée ou sans paiement relié serait dite prouvée. achatsPayes ne promeut jamais (78A-P7 et mon essai). Une ligne qui paie plusieurs factures n'en prouve aucune : la preuve `k1 k2` n'est jamais égale à `k1`. Restent des cas que seul le classement exclut aujourd'hui (FAIBLE F1, F2).
   - **Hors fiche ?** Non : la fiche committée avant le code décrit les deux ajouts (`controles.fichiers_libres`) et les deux cas 20 et 21. En revanche, **l'avis avant code ne les a pas vus** (MOYEN M1).
2. Aucune jambe 401 ni 445880 n'est « prouve » sans paiement relié au centime. Une ligne pour plusieurs factures n'en prouve aucune : c'est vérifié par le code, les tests 78A-2, P1 à P6 et P8, et l'essai réel (3 prouvées, 8 « plusieurs factures », 6 « aucun paiement »).
3. Pas de TVA comptée deux fois avec fnp-tva. Une facture écrite par fnp-tva (n° + auxiliaire + TTC) n'a pas d'écriture ici, et sa TVA n'est pas virée (achats-journal.js:147 et :187-189, tests G1 et G1b). La CA3 (calculerCa3) n'écrit rien au journal, donc pas de doublon avec l'OD de TVA virée.
4. Aucune valeur réelle (voir plus haut).
5. CHELSY et LMNP ne changent pas. CHELSY garde od.fnp.fournisseur dans achatsPayes et n'a pas de réglage achats. La branche `parCle` ne touche que la source `achat-`. Test d'identité 78A-branchement (empreinte de la base). L'essai réel donne « CHELSY identique hors version : true » et « FCI sans réglage = base : true ». Aucun fichier LMNP n'est touché.
6. Les cas de l'avis sont recopiés mot pour mot (16 + M3 + F1). M2 à M6 sont dans la fiche (textes retrouvés). Les 3 pannes sont dites et testées (78A-panne, P1). M1 est recopié mais remplacé pour la base par la consigne du coordinateur (voir M1 ci-dessous).

## GRAVE

Aucun.

## MOYEN

- **M1 : décision prise sans avis avant code.** L'avis a lu une fiche à 19 cas, sur une base supposée origin/main après 471, et il ignorait entite-achat-paye-1. La fiche committée (docs/lancements/LOT-FCI-78-achats-2.json) change trois choses après l'avis :
  - (a) la base devient cc71a5cd (br-releve-1, qui contient entite-achat-paye-1), contre le « on attend, jamais la tête de 471 » de M1 ;
  - (b) deux cas sont ajoutés, « un virement levé pour deux factures écrites → aucune prouvée » et « achatsPayes remet à prouver » ;
  - (c) achatsPayes est étendue (journal-entite.js:583, :1430-1432).

  Ces trois changements rendent le lot **plus strict**. L'avis aurait donné « prouvé » aux 4 factures de la ligne commune, le lot les laisse « à prouver ». Aucun faux chiffre n'en sort, et la base relève d'une consigne écrite du coordinateur. Mais consigne 24 demande l'avis d'un autre agent **sur ces listes**, avant le code. À faire : soit une note d'avis complémentaire sur ces trois points, soit l'écart dit dans `fin`, avec renvoi à cette relecture qui les a vérifiés.
- **M2 : condition « une seule facture » codée deux fois.** Elle est dans compta/faits/achats-journal.js:203 et dans compta/faits/journal-entite.js:1432. La demande disait « reprend cette condition … ne la recode pas ». Le résultat est sûr (ET logique), mais deux codes portent une même règle, ce qui va contre « seul calcul ». Si l'un change sans l'autre, une jambe peut finir « à prouver » avec RAISON_AC_NON_RELIEE (« paiement non relié en banque ») alors que la ligne est reliée. À noter dans `fin` (limite) ou à régler au lot suivant, par exemple en faisant rendre la raison par une seule fonction partagée.

## FAIBLE

- **F1 : le contrôle « au centime » ne regarde pas le sens du montant** (compta/faits/achats-journal.js:180, `Math.abs`). Essai inventé : une ligne gardée positive (remboursement) de même montant est levée, ses jambes sont posées « prouve » et une OD de TVA est virée. Dans le journal complet, achatsPayes retire ce « prouvé » (le 401 de la ligne est au crédit), mais la ligne garde « reliee » et l'OD de TVA reste. Aujourd'hui, jugerAchats (achats-entite.js) ne relie que des débits, donc ce cas ne peut pas venir des vraies données. Pour suivre M3 à la lettre (« sans se fier au seul classement »), il faudrait aussi exiger `l.montant < 0`.
- **F2 : le module ne revérifie ni l'unicité ni la date.** Essai inventé : deux lignes gardées portent la même facture seule, au même TTC. Les deux sont levées et remises « reliee », les jambes restent « prouve », et le 401 du fournisseur finit débiteur de 1 TTC. Même chose pour une ligne datée avant la facture. Le classement exclut ces deux cas (une facture prise une fois, facture datée au plus tard du débit). À dire dans `fin` comme limite.
- **F3 : code journal figé dans achatsPayes.** achatsPayes ne juge que `x.journal === 'AC'` (journal-entite.js:1425), alors que le module écrit `A.journal`, qui est réglable (achats-journal.js:165). controlerReglageAchats n'impose pas « AC ». Avec un autre code, le module garde son « prouvé » sans le filet d'achatsPayes. Aujourd'hui le réglage vaut « AC ».
- **F4 : deux comptes fournisseurs possibles.** Si une entité avait à la fois od.fnp.fournisseur et achats.fournisseur, différents, toutes les AC du module seraient remises « à prouver » avec une raison fausse (« paiement non relié »). Sans effet aujourd'hui : seul CHELSY a od.fnp et il n'a pas de réglage achats.
- **F5 : motifs de lignes en config.** Les motifs (« honoraires mission comptable », « portage salarial », « frais greffe ») viennent du texte des vraies factures. Ils sont génériques et à leur place dans config/ (règle T13). Je les signale seulement, à cause du dépôt public.

## Conclusion

Aucun GRAVE. Aucune jambe 401 ni 445880 n'est « prouve » sans paiement relié au centime à cette seule facture. achatsPayes reste un filet qui ne peut que retirer un « prouvé ». La TVA n'est pas comptée deux fois avec fnp-tva. CHELSY et la société sans réglage sont identiques à la base. Aucune valeur réelle dans base..relu. npm test : 0 échec. M1 et M2 sont à écrire dans `fin` (ou M1 à faire couvrir par un avis complémentaire) avant la recette.
