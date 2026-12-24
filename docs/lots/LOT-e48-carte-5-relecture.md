Verdict : pro

Lot e48-carte-5 (à-nouveaux et affectation du résultat comptés à part, jamais « juste »). Rapport du relecteur indépendant a6aaee52e1c2d9199 (agent sonnet, lecture seule), recopié tel quel.

base cfd44f28b3080e6424aff1c1869e28492386c89e
relu 51f01a143a836a37b9a9ec1d8a2d57b959042ca4

GRAVE : aucun. Aucune case ne devient « juste » par un à-nouveau ou un PV ; les libellés correspondent à la source lue (FEC de l'exercice précédent, PV en base) ; je n'ai vu aucune valeur réelle. Les 24 tests e48 passent.

Les trois MOYEN sont traités :
- « le reste banque + pièce » n'apparaît que s'il y a un reste (compta/preuves/preuve-case.js:126-127).
- L'étiquette de case dit « sans banque par nature » (public/compta-accueil.js:386).
- E48K-16 couvre la vue, les libellés et le lien du PV. Sur une copie temporaire où la vue revient à `classes[i]` (api/_compta_cases_prouvees.js:148), il échoue bien (« reprise » au lieu de « a-prouver »).

MOYEN : aucun.

FAIBLE
- public/compta.css:324-327 : mesuré avec Chromium (320, 360, 390 px, HTML reconstitué), rien ne déborde. Avec une raison longue, l'étiquette se réduit à 62 px de large sur 66 px de haut : texte sur trois lignes, pastille presque ronde. `flex:none` ou un libellé plus court se discute ; à voir à l'écran.
- tests/e48-carte.test.js:377 : seule l'absence de « le reste » est testée, pas sa présence quand la case mêle aussi de la banque.

Relecture précédente (a18f11f2b0ce77ee6, sur 9965b4b73eaeadd83924cc476627f09b027d36d3) : « Verdict : pro », 0 GRAVE, trois MOYEN corrigés par 51f01a14.
