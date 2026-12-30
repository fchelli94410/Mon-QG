Verdict : pro

Base : c3118b77ffd1958d8c4dfd4fe9b2c9132023d1aa
Relu : e5d56b359abd611c0a8f2ca68ba704765b08d9d0

0 GRAVE, 0 MOYEN. Une première relecture, par un autre agent, était sans GRAVE avec quatre points moyens (relance d'une lecture de mémoire, coût d'un lot de mémoire, clé en erreur qui bloquait ses voisines, cause mal nommée) : trois repris dans le code avec essais, le coût d'un lot mesuré en base (les vingt plus grosses lectures tiennent dans la place gardée).

250 mondes inventés au hasard, 750 passages : aucun « aucune-piece » faux, aucun montant trouvé à tort, aucun arrêt, aucun dépassement. Fichiers dont l'empreinte est une version : inchangés. 17 mutations, 14 tuées ; les trois autres sont sans effet ou dites ci-dessous.

FAIBLE : une réponse « ok » sans valeur, pour une clé seule, fait reprendre la pièce (verdict juste).
FAIBLE : une clé en erreur à chaque passage laisse sa ligne à prouver, seul le compte du journal le montre.
FAIBLE : arrêt rouge encore possible si les écritures en base échouent sans mesure après les pièces, comme avant.
FAIBLE : le facteur base64 et la réponse du serveur à l'empreinte seule ne sont pas tenus par un appel réel dans les essais.
