Verdict : pro
Lot chelsyC2-SCIA (lecteur des comptes annuels des SCI dont l'entité est associée, sorte « sci », jeu « sci-<e> », aucune écriture).
base 225485ff07aec564f166f43fb33e8e18b25ebd36
relu 11a723c765a2d991831cad2cbebbaa6909e5ad49

Relecture 1 (Sonnet, sur fa69657a) : « non ». MOYEN : bloc de l'associé choisi si le SIREN de l'entité apparaît n'importe où (faux positif possible) ; mutations survivantes sur les contrôles d'affectation, les parts illisibles et l'id hors des dossiers côté serveur. Corrigé dans 11a723c (SIREN lu seulement dans l'en-tête « 3 N° SIREN » avant la ligne 13 ; tests C2-SCI-A-11 à 14) ; FAIBLE traités : regex des parts et SOC par groupes de milliers, six valeurs imprimées des capitaux propres gardées dans le fait, chiffres de test réinventés.

Relecture 2 (Sonnet, sur 11a723c) : « pro », 0 GRAVE, 0 MOYEN. 42 tests ciblés verts, 3 plaquettes réelles lues sans refus avec affectation lue, 14 mutations sur 16 détectées.
FAIBLE reportés : cas de test d'une ligne « 3 N° SIREN » après la ligne 13 ; branche « capitaux propres illisibles » non testée ; montant en centimes sans séparateur de milliers lu tronqué (le contrôle d'arrondi fait alors tomber l'affectation) ; conclusions du lecteur rangées dans le fait (toute évolution de règle = nouvelle version sci-entite) ; nom du cabinet écrit dans un test ; valeur imprimée hors des lignes 13 à 21 non contrôlée ; signe moins détaché ; config corrigée sans relecture du PDF tant que la version ne change pas.
