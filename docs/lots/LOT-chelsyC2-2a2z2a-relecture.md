Verdict : pro

Lot chelsyC2-2a2z2a : juge de la 2033-E, cadre CVAE mono-établissement (7 cases : 020, 022, 023, 026, 024, 160, 186), lecture seule, sans contrôle propre.
Base : 5c3a7b5f0f81d86354ccdcac556ee383b570691d
Relu : 87084e5c29fc7d6c35fd0a745d300120c7df7d72
Relecteur : agent indépendant a7cc39eb1a60e3986 (modèle sonnet), lecture seule.
Plan : refaire-zero/chelsy/plan-c2-2a2z2a.md v2, relu « pro » (2e relecture, après découpage de z2 relu « non » deux fois).

GRAVE : 0. MOYEN : 0.

Vérifié par le relecteur :
- le code suit le plan : 8e paramètre optionnel `dates` de etats, branche null traitée avant `v !== 0` ; date vide = vide-ancre de valeur null (jamais 0, jamais imprime), illisible si un contrôle de la page est faux ;
- coche : tout champ (« X » compris) illisible ; date JJ/MM/AAAA seule ; orphelin = cases lues 0 ou null illisibles ; 117 absent, 186 absent ou double, paire 024/160 traités ;
- aucun contrôle propre au cadre ; liste commune v3 (types) ; version juge-is-a2z2a ; 337 cases ;
- aucune valeur propre à l'utilisateur dans le code ; montants décimaux de test marqués « inventé » ;
- tests C2 : 54 passent, 0 échec ; plaquette réelle : 0 contrôle faux, 7 cases vide-ancre ; 330 cases d'avant : 0 différence ;
- mutants : 6 sur 8 tués, 2 survivants équivalents.

FAIBLE (gardés) : mutant équivalent sur le jour dans dateLue ; 186 compté seulement après 117 (choix cohérent, à écrire dans le plan de z2b) ; cas « 186 avant et après 117 » non testé.
