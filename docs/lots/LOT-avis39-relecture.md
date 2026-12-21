Verdict : pro

Lot avis39 (action 39 de la feuille de route « refaire de zéro », section D) : l'avis d'impôt sur le revenu est lu une fois
(texte pdftotext envoyé par le robot « Journal de banque ») et rangé en faits (compta/faits/avis.js, api/_compta_faits_avis.js,
compta/preuves/avis.mjs, op avisfaits réservée à compta-journal.yml, réglages dans config/perso.json papiersFiscaux).

Plage relue : base 3d028336fc299af21b554485418fc49892021052 .. relu 2d560258a6c7fbc0ff6bf25030cd1a4d678289aa.

Relectures indépendantes successives (agents a22f500c521ed1021, a06c444be55a39ecd, a2463bc4e1f326b2f, ac9302377d7e4352d,
a37cac6f81549a8d9, a2c14478876607786). Points GRAVE trouvés puis corrigés et couverts par un test : libellé non lu tel
qu'imprimé, à prouver de lecture perdu, déficit compté lu par année, somme du bloc des revenus non exigée, signe collé aux
points de conduite perdu, tirets typographiques et parenthèses (résidu en liste blanche), colonne devinée (nombre de colonnes
exigé). Dernière relecture : 0 GRAVE, verdict pro.

MOYEN restant (lot suivant) : le dernier nombre de la ligne est pris ; un chiffre imprimé à droite d'un champ hors contrôles
internes (rfr, plafond, taux, déficits) serait pris. Non observé sur les avis réels lus (2023, 2024, 2025). FAIBLE : fin du
bloc des déficits, jour et mois de date non bornés, taux sans décimales, phrase de remboursement imprimée deux fois.

Tests : tests/compta-faits-avis.test.js 14/14 ; npm test complet 5 136 réussis, 0 échec (sur c45cb52 ; ensuite seuls avis.js
et son test ont changé, 14/14). Essai hors dépôt sur l'avis réel 2025 : 20 champs exigés sur 20, 5 contrôles justes, 0 à
prouver, 2e passage 0 écriture.
