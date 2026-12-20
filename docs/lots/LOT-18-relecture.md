Verdict : pro

Lot 18 (étape 5, liens pièce ↔ banque, joindre-4). Base : bb196676722a4f06b92f8e1a66fd7b7b8c96e0a7. Relu : 04fda5fd76a0c0a3155cb0262c9d178dff7ac6c9.

Relectures indépendantes (agents qui n'ont pas écrit le code) :
1. aebebdba00718664f : « non ». GRAVE : retrait « fin des relevés » rendant un faux lien possible ; date d'une pièce OCR jamais contrôlée. MOYEN : fin des relevés tous comptes confondus ; raisons incohérentes. Corrigé (c5860ca) : montant_ocr exige montant ET date dans le texte OCR gardé ; fin par compte ; fenêtre propre de chaque pièce ; doc du plan et en-tête.
2. ab6ce175ec586a4fb : « non ». GRAVE : facture datée du 31 prélevée le 15 → 11 faux liens après retrait de la dernière. MOYEN : fenêtre +90 partagée avec une facture. Corrigé (87cf5c1) : ligne du vendeur sans pièce hors de la période = tout « ambigu » ; chaque paire contrôlée avec la fenêtre de sa pièce ; montant_ocr dans la vue liens.
3. a0d5f9bda00036b03 : « non ». GRAVE : paiement anticipé dans l'année d'avant invisible. MOYEN : groupe bloqué sorti de la règle d. Corrigé (04fda5f) : retrait seulement si les lignes lues des comptes du vendeur commencent au moins 60 jours avant la 1re pièce ; groupe bloqué garde toutes ses lignes candidates ; types.
4. a0f7807a05fbf26f1 : « pro », 0 GRAVE, 0 MOYEN. MINEUR : retrait possible quand une pièce est payée plus de 10 j avant sa date (même convention −10 j que tout le module) ; fenêtre +90 d'un avis retiré gardée pour le groupe (plus d'ambigu seulement) ; début/fin des comptes sur la date de passage ; à mesurer en production.

Tests : tests/compta-lot18.test.js (14 tests, écrits avant le code puis complétés à chaque relecture), compta-lot17, compta-base : 106/106 sur les fichiers touchés.
