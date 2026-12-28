Verdict : pro

Lot causes-prets-1. Relecteur indépendant : agent a10e19dafbaf8f7c2 (neuf, lecture seule). Base : 9176882970c5915b46002a721845329b0c98382d. Relu : bcc8cf2f18b9f0f877be3b819e48629ac25b0ca1.

Tests relancés par le relecteur : causes-prets-1, g4-prets-1, causes-rangees-2 42/42 ; tests/*pret*, compta-lotA77n, hors-suivis-a-prouver-1 sans échec ; compta-lotA77g1 : mêmes 12 échecs que sur la base (environnement). tsc et eslint propres. Les 12 empreintes FIGE recalculées sur le code de la base sont identiques : aucun statut, montant, compte ni texte de raison ne change.

Essais de casse sans défaut : les 8 textes de fenetre() (prets-echeances.js) sont tous dans FENETRE ou PAS_ECRIT_FENETRE ; chaque raisons.push a son codes.push (même ordre, même dernier prêt dans la Map) ; refuser et catch = controle-non-fait ; cause posée seulement sur une ligne à prouver qui a déjà des causes d'origine ; toutes les causes sont dans config/causes.json, aucune cause papier ; passages du classement : choix→choix, choix→code, code→code seulement ; aucune donnée réelle ; essais mot pour mot de la fiche.

GRAVE : aucun. MOYEN : aucun.
FAIBLE : 1) ligne à deux prêts non jouée de bout en bout (tient par construction) ; 2) seuls deux refus de la fenêtre joués de bout en bout, les autres par codeFenetre seul ; 3) contrôle de statut de journal-lmnp.js:458 sans essai complet sur une ligne reliée ; 4) branche compte-a-confirmer de codeFenetre atteinte seulement par l'essai de la fonction ; 5) défauts antérieurs gardés comme dit la fiche (texte « null ; … », dernier prêt seul).
