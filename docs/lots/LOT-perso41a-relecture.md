Verdict : pro

Lot perso41a (action 41a de la feuille de route « refaire de zéro », section D) : la déclaration de revenus déposée de
l'exercice est lue une fois (texte pdftotext envoyé par le robot « Journal de banque ») et rangée en faits
(compta/faits/declaration.js) : cases imprimées (centimes ou coche), informations connues de l'administration par payeur,
plateformes de l'économie collaborative, comptes à l'étranger. Même échange que l'avis (api/_compta_faits_avis.js généralisé
par « sorte », op avisfaits&sorte=declaration, robot compta/preuves/avis.mjs), réglages dans config/perso.json
papiersFiscaux.declaration (motif, cases exigées, liste fermée des cases des actions 40 et 41).

Plage relue : base 968c11a71867cb1cceb9e02dd7355bff883ece1b .. relu 7380629da75568b0284a7794536720700499ada1.

Relectures indépendantes : agent a0730d9ac4c9b7a96 (plage 968c11a..30c0f43, pro, 0 GRAVE, MOYEN/FAIBLE corrigés dans
7380629) puis agent a24a2cbf716b25552 (30c0f43..7380629, pro, 0 GRAVE). MOYEN restant : un mot de 4 majuscules en tête de
ligne (en-tête) est rangé illisible, donc « à prouver » (fausse alerte, jamais une valeur fausse) ; aucun cas sur les
déclarations réelles 2023 à 2025. FAIBLE : bloc de plateforme sans « Nombre de transactions ».

Tests : tests/compta-faits-declaration.test.js 7/7 et compta-faits-avis 14/14 ; npm test complet 5 161 réussis, 0 échec (sur
30c0f43 ; ensuite seuls declaration.js, _compta_faits_avis.js, avis.mjs et le test ont changé, 21/21). Essai hors dépôt sur la
déclaration réelle 2025 : 16 cases exigées sur 16, 8 contrôles justes, 15 lignes de payeurs, 0 à prouver.
