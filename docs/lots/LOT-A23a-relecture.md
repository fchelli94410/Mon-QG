Verdict : pro

Lot A23a (actions 23 et 58) : contrôle programmé que le FEC de l'exercice est complet, partagé par les acquisitions et les cessions.
Relecteurs indépendants de l'auteur : agent ae9987e115bc16f42 (1re relecture, « pro »), agent ad8a8998471cbafad (2e relecture, « pro », sur l'état final). Avis avant code : agent a8a9e28fb6715d4bf.

Base : 158e1487aeffb0d12d53021fd3d94c6d2cf06bea
Relu : bb134a7e95779d517ee587525bd5780f41220c58

GRAVE : 0 aux deux relectures.

1re relecture : 6 MOYEN et 5 FAIBLE, corrigés avant la 2e : banque vide ou partielle prise pour complète, liasse plus récente ignorée, limite incomplète, numéros absents non rendus, règles sans test, texte de config faux.

Essais de la 2e relecture (lecture seule, vraies données, en mémoire) :
- FEC entier : complet, aucune case différente ni non lue. Chaque écriture retirée une à une, puis les dernières (de 1 à 40) : toujours refusé, avec le bon numéro absent.
- Écriture retirée puis fichier renuméroté : invisible seulement dans la limite écrite (moins d'un euro).
- Banque vide, seuls débits, ou une ligne retirée : jamais complète. Liasse plus récente : refusée.
- Cessions et acquisitions : seule la raison « fec-non-complet » disparaît, rien n'est prouvé à tort.
- 28 mutations : 23 tuées, 5 survivantes (ci-dessous). Fusion avec le lot A25 : aucun apport perdu.

Reste, repris au lot A58a (code juste, tests ou textes à renforcer) :
- MOYEN 1 : aucun test ne passe par api/_compta_base.js pour la liste des liasses plus récentes.
- MOYEN 2 : le critère « jeu des relevés complet » n'est plus protégé par un test à soldes concordants.
- MOYEN 3 : deux lignes de banque opposées absentes d'un même compte restent invisibles ; limite écrite seulement dans un commentaire.
- FAIBLE : raison imprécise quand chaque journal a sa suite ; limite à préciser (dernières écritures de chaque journal, fichier renuméroté) ; date des lignes de banque non contrôlée ; trois mutations survivantes ; aucun test qui montre un fichier dans la limite écrite sortir complet.
