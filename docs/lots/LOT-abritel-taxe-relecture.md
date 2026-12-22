Verdict : pro

# Relecture du lot abritel-taxe (D478)

Relecteur : agent indépendant, lecture seule, trois passages le 22/12/2026. Base du lot : bdfe35ecd350e36ccac4ec844b0ec51495644a2a.
SHA relu : 4647fdc9ee9f6338dd7e4dfde6704aa109508414. Verdict : pro (0 GRAVE, 0 MOYEN).

## Passage 1 (f2185470) : non
- GRAVE : un rapport coupé juste après une ligne entière passait pour complet, sans alerte.
- MOYEN : taxes et n° de propriété pas contrôlés ; rapport sans ligne absent du bilan ; erreur de taxe cachée par une erreur d'avant ; 6 cassures volontaires sur 12 pas vues par les tests.
- FAIBLE : année finie prise seulement en janvier ; date « 45 truc » acceptée ; mot « abritel » trop large dans config/lmnp.json (hors du lot).

## Passage 2 (bfa4e007) : pro
- GRAVE et MOYEN réglés : note de fin d'Abritel exigée en dernière ligne (présente dans les 10 vrais rapports annuels de 2017 à 2026), vérifié en coupant chacun à chaque caractère.
- MOYEN restant : un rapport vide n'imprime pas son année, il ne prouve pas à lui seul une année sans séjour.

## Passage 3 (4647fdc9) : pro
- Rapport vide nommé « (vide) » et dit au bilan. 25 cassures volontaires sur 25 vues par les tests ; tests/site-abritel.test.js 8 sur 8.
- FAIBLE restant, accepté : en janvier, le rapport de l'année en cours peut être vide sans que ce soit une panne, et le bilan le signalera quand même.
- FAIBLE restant, hors du lot : config/lmnp.json (pièce « Export annuel Abritel (paiements) ») reconnaît tout nom contenant « abritel ».

## Pas vérifié par le relecteur
Suite complète des tests et robot en vrai (faits par l'auteur : essais réels du robot le 22/12/2026 sur les commits f2185470 et bfa4e007).
