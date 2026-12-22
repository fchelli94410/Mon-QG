Verdict : pro

Lot FCI-B2-3-5a, relu par l'agent aa1526375ebd5e508 (Sonnet), 1re relecture du code, lecture seule. Plan plan-B2-3-5a.md v2.1 relu « pro » (2e relecture du plan, découpé du plan B2-3-5 refusé 2 fois).
Base : 2c3b22ad8199a4f9c626946fd7c8a6a33b959aa1
Relu : bf3f56b59c1aeb5b9adb742d5197c07e38b25e08

Objet : lecteur rapport-conventions v3 ; phrase « Le montant des intérêts générés s'élève à M euros. » lue juste après la phrase de solde datée d'un associé rémunéré ; faits = imprimé seulement (solde avec taux et position, solde sans date, intérêts, intérêts non lus) ; lectureConventions recalcule les intérêts et les intérêts à prouver (une entrée par titulaire) ; nombres ajoutés au document du jeu et au journal du robot.

Tests : ciblés 52/52 ; npm test complet 0 échec. Essai à blanc sur les 6 vrais rapports : 10 intérêts lus, 1 entrée à prouver (autre associé que l'entité), aucune sans titulaire, soldes, dénominations et contrôles identiques à v2 ; faits acceptés par la base, clés uniques.

GRAVE : aucun.
MOYEN (reportés au lot 5b, qui n'utilise que des documents contrôlés) : deux phrases de solde non adjacentes d'un même titulaire suivies d'intérêts gardent 2 montants (document déjà à prouver « plusieurs phrases de solde ») ; phrase hors format contenant « intérêt » et un mot de solde passe par la branche solde sans entrée d'intérêts (document à prouver « hors format »). Avancement du plan : ajouté avec cette fiche.
FAIBLE : gardes sans test (taux, filtre des titulaires bloqués, phrase exacte après une phrase non rattachée) ; phrase d'intérêts corrective après un montant lu = entrée sans titulaire seulement.
