Verdict : pro

Base : 01a1117fd6d28133b2dfa6a5805e18d5602ae458
Relu : 249affc0c74a75ceef87cdec81b65b53eb304e04

Deux relectures du code par deux agents neufs : adc3f821fb9e8b529 (« non », 1 grave dans un essai, aucun défaut grave dans le code) puis a86ec6735bfbe0981 (« pro », 0 grave, 1 moyen, 3 faibles, cette version). Avant le code, a2c050e3fc8a9e493 avait jugé la fiche « pro » avec six remarques, toutes portées dans les cas.

## Première relecture
L'essai du réglage illisible modifiait une copie : il échouait et ne prouvait rien. Il modifie maintenant le vrai réglage et le remet. Ajoutés aussi : dossiers introuvables et noms à voir dits par le robot en nombres, réglage illisible refusé au téléchargement, essai de deux dossiers qui se recouvrent.

## Contrôlé
- Téléchargement limité aux dossiers permis : exercice voisin, second niveau, sous-dossier des achats, dossier au nom prolongé et relevés refusés avant le contenu.
- Autres entrées comparées une à une : mêmes dossiers, aucun champ nouveau, donc même clé de jeu. Relevés de banque : même contrôle.
- Quinze protections retirées une par une : un essai échoue à chaque fois.

## Reste, à fermer avant toute écriture tirée de ces faits
- MOYEN : une facture rangée dans un sous-dossier des achats, ou au second niveau des frais, n'est pas vue et n'est pas dite. C'était déjà vrai pour les achats.
- FAIBLE : la règle écrite de l'entrée ne dit pas qu'un dossier des frais introuvable laisse le jeu complet ; le robot le dit.
- FAIBLE : si un passage complet range le jeu des achats avant ce lot, un nouveau passage complet sera nécessaire. À vérifier en base avant la mise en ligne.
- FAIBLE : l'appel de op=pdf et la phrase du robot sont contrôlés par le texte du code.
