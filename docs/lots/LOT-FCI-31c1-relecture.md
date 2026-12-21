Verdict : pro

Lot FCI-31c-1 : tableau d'amortissement du prêt de FCI lu en faits (compta/faits/tableau-pret.js), entrée de documents « contrat »
dans un dossier sans année (api/_compta_faits_documents.js, api/_compta_journal.js, api/compta.js op=pdf), famille 1 du classement
FCI reliée composante par composante (compta/faits/banque-entite.js, banque-entite-4). Plan /mnt/project-files/refaire-zero/fci/plan-31c1.md
relu « pro » (relecture du plan, agent Sonnet a699ea66325ef52eb, 0 GRAVE, MOYEN M1-M8 intégrés).

Relecture du code : agent indépendant Sonnet a35e5a32e9af6107e, 1re relecture (règle : 2 relectures au plus par lot).
Base (SHA complet) : 668b1427c57ee1ca11ae787280552a29edba7349
Relu (SHA complet) : a69dfc81424e1f83534b9b05e87b418bfc1b4a33

Vérifié : 24 tests fci31c1-pret et fci31b2-annuels verts ; tableau réel lu sans « à prouver » (60 échéances, seules les vraies
lignes retenues, numéros de page et en-têtes écartés) ; aucun numéro de prêt complet, montant ni date réels dans le dépôt ni dans
les faits (4 derniers chiffres seulement) ; M1 n° jamais gardé ; M2 montants sans virgule ; M3 OCR = à prouver ; M4 exercice sans
échéance sans trou ; M5 téléchargement limité au dossier exact, chemin relatif contrôlé ; M6 entrées existantes et CHELSY inchangées ;
M8 lignes hors exercice consomment leur composante. Aucune valeur déduite rangée comme lue (dates calculées à la lecture par la
règle imprimée) ; aucune liaison au montant seul ; une composante = une ligne.

0 GRAVE.
MOYEN (reportés au lot 31c-2, écrits) : (1) tableau dont la phrase est lue mais aucune ligne : annee null, « complet » vrai à tort
(aucune fausse preuve : les lignes restent à prouver) ; (2) dossier vide = complet sans trou : distinguer « exercice sans échéance »
de « tableau absent » (compteur ou note).
FAIBLE (reportés) : échéance au jour 27-28 payée sur l'année suivante ; liaison par 4 chiffres si deux prêts ; n° du titre non
comparé à celui de la phrase ; dossier non validé à la liste ; tests : ligne N+1 d'un exercice voisin, MOYEN-1, téléchargement d'un
relevé sans dossier.
