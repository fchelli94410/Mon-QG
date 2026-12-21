Verdict : pro

Lot perso41c1 (action 41c, 1re partie) : statut juste / écart / à prouver de chaque case de l'action 41 imprimée sur la déclaration déposée (compta/faits/cases41.js, api/_compta_faits_cases41.js, jeu « cases41 », op avisfaits&sorte=cases41, robot compta/preuves/avis.mjs). Lecteur d'avis avis-v2 : ligne « pour l'imposition des revenus perçus en <an> » (CSG déductible de l'an suivant, case 6DE).

Base : d9b6800c0b45486c0bcd58febb80b5bbafda126e
Relu : 9d4e91843ffa34ed8e54410a6ba9593d01e67665

Relecture 1 (agent a306667c0a82a4024) : « non ». GRAVE : avance cherchée en banque sur l'exercice au lieu de janvier N+1 ; avance « juste » sans comparer l'avis quand aucun crédit n'est lu. MOYEN : libellés coupés sur un blanc (« REVENUS | 2025 ») ; aucun compte suivi lu comme « banque lue ». FAIBLE : 8HX imprimée deux fois non vérifiée pour 8HW. Tout corrigé avec tests (commit 9d4e918).

Relecture 2 (agent aaf50a48ac264bc2f) : « pro », 0 GRAVE. MOYEN laissé : relevés de janvier N+1 absents donnent « écart » au lieu de « à prouver » (jamais un faux « juste »). FAIBLE : avance à 0 sans banque, numéro collé à l'année, relevé en double (écart, jamais juste).
