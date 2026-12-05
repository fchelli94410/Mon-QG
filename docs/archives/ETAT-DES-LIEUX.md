> **Archivé le 05/12/2026 — remplacé par `docs/CADRAGE-COMPTA.md` § 0 (état et preuves de 2025).** Gardé pour l'historique ; ne plus le suivre.

# Mon QG — état des lieux de l'outil compta (05/12/2026, 13h)

## 1. Le but
Dès 2027, Franck fait seul, sans comptable, ses 4 déclarations annuelles : **LMNP, impôts perso, FCI, Chelsy Invest**.
L'outil doit : suivre 100 % des documents, calculer juste, donner chaque case à taper sur impots.gouv.fr (dépôt gratuit en ligne), sans erreur.
Critère de fin fixé le 04/12 : **compteur de failles à 0** et **les 4 déclarations 2025 refaites à l'euro près**.

## 2. Le plan en 5 étapes (fixé le 04/12) et où on en est
| Étape | Contenu | État |
|---|---|---|
| 1. Socle | Biens, sociétés, chiffres en configuration ; zéro écart sans cause écrite ; carte de l'outil | Fait (04/12) |
| 2. Ce que l'outil doit faire | Liste d'exigences par déclaration (22 exigences) | Fait ; à compléter : texte final de la loi de finances 2027 (après le 9/12) |
| 3. Audit unique | 18 failles repérées, un compteur, chaque exigence reliée à un test | Fait (05/12) |
| 4. Corrections | Chaque faille corrigée avec un test qui bloque son retour | **Fait : 0 faille ouverte sur 18** |
| 5. Garde-fous | Veille des règles fiscales datées, écran « Avant dépôt », sauvegarde restaurée chaque nuit | Fait ; écran validé par Franck le 05/12 |

## 3. Les 22 exigences (docs/MATRICE-EXIGENCES.md)
21 « fait », chacune prouvée par un test automatique. 1 « partiel » : **L2**, recouper la liasse 2026 avec la plaquette du cabinet ; impossible avant 2027 (la plaquette 2026 n'existe pas encore).

## 4. Preuve : les 4 déclarations 2025 refaites à l'euro
- **LMNP** : refait case par case depuis le FEC de Fideliance = liasse déposée (39 C : 10 069 € non déduits, imposable 0).
- **Impôts perso** : avis rejoué depuis les cases de la 2042 déposée : impôt 1 203 € (0 € sans l'oubli Pinel).
- **FCI** : liasse refaite = déposée (résultat −41 422 €, fiscal −31 825 €, pertes reportables 262 863 €).
- **Chelsy** : liasse refaite = déposée (résultat 4 349 €, fiscal −226 €) ; parts des SCI recalculées depuis leurs bilans (146 + 1 872 + 1 943 €).
1 000 tests automatiques passent à chaque mise en ligne ; une seule erreur bloque la mise en ligne.

## 5. Comment ça marche (la chaîne)
Documents (OneDrive, mails) → lecture et double lecture des chiffres → écritures comptables passées par l'outil depuis les relevés bancaires (FCI, Chelsy) ou le registre (LMNP) → liasses et déclarations case par case → contrôles (année précédente, plafonds, règles datées, dates limites) → écran « Avant dépôt » (feu vert, orange, rouge) → Franck tape les cases sur impots.gouv.fr.
Détail technique : docs/CARTOGRAPHIE.md § 4.10.

## 6. La carte de l'outil
- docs/CARTOGRAPHIE.md : carte de l'application (complétée le 05/12 avec le moteur des déclarations).
- docs/INDEX-FICHIERS.md : un rôle par fichier. Un test (tests/cartographie.test.js) bloque toute mise en ligne si un fichier n'est pas sur la carte.

## 7. Ce qui reste (pas des failles : des choses qui dépendent d'une date ou d'une personne)
| Quoi | Quand | Qui |
|---|---|---|
| Loi de finances 2027 : intégrer le texte voté | après le vote du Sénat (9/12) et la commission mixte | Claude |
| Papiers de décembre 2026 (relevés, factures, fiche de paie FCI pour la DRI) | janvier 2027 | Franck / robots |
| Montants 2044 2026 par immeuble | janvier 2027 | Franck |
| Résultats 2026 des SCI (Les 3M, Freeriders, Trident) | à réception des plaquettes (été 2027) | Fideliance |
| Recouper la liasse 2026 avec la plaquette (L2) | 2027 | Claude |
| Relecture unique de 2026 par un expert (décision du 05/12) | printemps 2027 | expert à choisir |
| Réponses Courbevoie (Cleerz), ImmocitiZ, LCL ; correction Pinel Montévrain | relance le 08/12 | Franck |

## 8. Limites honnêtes
- « Zéro faille » veut dire : zéro faille **connue**, chacune bloquée par un test. Le vrai test grandeur nature sera la déclaration 2026 (mai 2027), relue une fois par un expert.
- 2026 n'est pas clos : tant que décembre manque, les chiffres 2026 sont une estimation.
