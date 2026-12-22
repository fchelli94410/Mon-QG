Verdict : pro

Lot A-5a-2a1b (acquisitions LMNP 2025, action 23 : inventaire SANS preuve ; découpé du lot A-5a-2a1 après 2 relectures « non » ; module compta/preuves/acquisitions.js non branché).
Base : eb479de1bbdc294bc03e476006cbb33e2fda8015
Relu : afa883bc0552bc83dc295f3bb3db3ce7fa6b21cf
Relecteur indépendant : agent ad73ec4c7777a7756 (Sonnet), lecture seule, 1re relecture du lot découpé, sur 51fe2600675bcf111ee03f7816b6364ced757075..5cf519d238616c3d39aed889a05f4c5e9f346dd1 (relectures « non » du lot A-5a-2a1 : abb5332ba654b8eee, a0a10c8a89c7b1364).
Rejeu sur la recette (cherry-pick de 10a2a92d, 2a31ab4f, 5cf519d2 sur eb479de1 ; conflits seulement dans config/fin-lmnp.json et le PLAN, deux sections ajoutées en fin de fichier) : contrôlé par programme, compta/preuves/acquisitions.js, compta/preuves/joindre.js, compta/preuves/ecarts.js et tests/compta-lotA5a2-acquisitions.test.js identiques octet pour octet à 5cf519d2 ; section acquisitions de config/fin-lmnp.json identique (JSON) à 5cf519d2 ; toutes les autres sections identiques à la base ; aucune ligne de config retirée. npm test sur le rejeu : 6042 tests, 5903 réussis, 0 échec.

GRAVE : 0. Fermés et vérifiés par cas inventés : FEC sans ligne de l'exercice ou hors exercice, recalcul complet avec égalité stricte, somme des lignes 211 d'un bien, journal d'ouverture absent, quotePart absente, débit et crédit sur une ligne, Proxy et getters, « TERRAIN RESIDENCE ZZZ » = bien-inconnu sans valeur de terrain, fec-non-complet, ligne-ressemble-a-nouveau, terrain-ligne-sans-bien. Aucun chemin « prouvee » ni « egal » sans preuve. Export de joindre.js sans effet.
MOYEN reportés avant le branchement de la preuve : MOTS_METIER sans les types de bien (studio, appartement, terrain…) ; nom distinctif en mots entiers suffisant même si le libellé désigne autre chose ; somme du terrain sans les crédits 211 (ligne créditée listée, compte non égal).
FAIBLE : indices d'à-nouveau limités au code du journal ; id non texte écarté sans raison ; Proxy révoqué en cfg ou an lève.
