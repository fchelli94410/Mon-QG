Verdict : pro

Relecture indépendante du lot A77n3 (liste fermée des journaux LMNP ; écritures des intermédiaires au journal PG), 24/12/2026. Reprise sous un nouveau nom du lot A77n (deux refus de code, corrigés, puis « pro » d'un relecteur neuf sur une autre base).

- Base de la fiche : 21c0e663c60568039738aa4bb0e726a477accbf0
- Main fusionné avant tout code : 7d43366daf12fa1d2bb076eae6394d44ab861de2 (le code du lot est git diff 7d43366daf12fa1d2bb076eae6394d44ab861de2 490e336f6fb7851bb351f0a3c611f0f0f6426af1)
- SHA relu : 63335d55d7e3ecb51e62552231c58ce1bf0ff919 (même fichier d'essais que b10a56df679ea6d8bcd7202464d1f284fbb6ed15, relu par l'agent de la fusion ; b10a56df679ea6d8bcd7202464d1f284fbb6ed15 portait aussi une fiche de lancement élargie, refusée par le contrôle des lots et retirée : la fiche reste celle du premier code, l'écart de versions est écrit dans la fiche de fin) (essais refaits après la fusion de la recette ; premier relu a8fac3f6646bb367b3b3bb3eaa29408c59bff3d0)
- Relecteur : agent neuf a451dc3e806c7c125, distinct de l'auteur et des relecteurs de A77n.

GRAVE : 0. MOYEN : 0.
- Tests existants : aucune assertion retirée, commentée ou affaiblie ; lignes changées = valeurs seulement (code inconnu PG → ZQ, versions de A77g1 et A77h, banque fournie dans A77pp) ; ajouts sur lignes nouvelles.
- Versions +1 sur main : journal-lmnp 13, base 29 puis 30, plateformes 7 puis 8, conciergerie 4, gérants 7, autre profil 4.
- Les quatre modules, les lots des gérants et les reçus PayPal écrivent au journal PG lu dans config/journal-entites.json ; aucune écriture d'intermédiaire en OD.
- Aucun refus à tort : fin d'année, régularisations, TVA sur commissions, affectation N-1 en OD ; extournes avec le libellé de la liste ; AN, PS, CB, EP et banques hors du filtre des reçues.
- FEC : PG a son libellé (api/_compta_fec_forme.js:76).
- Montants, comptes, statuts : inchangés (seuls journal, journalLib, empreintes, versions).
- Aucune donnée réelle ajoutée au code ou aux tests ; fichiers ≤ 700 lignes.
- Tests ciblés : 570 réussis, 0 échec. Suite compta* : 3 échecs connus de compta-a-valider (PDF.js absent de l'environnement), hors lot.
FAIBLE : preuve de l'avoir de carte au journal CB indirecte (code inchangé) ; raison du journal « od » ne cite pas affectation, extournes, TVA commissions ; en-tête de tests/compta-lotA77n.test.js cite LOT-A77n.json ; nombres réels approximatifs dans la fiche (déjà commitée).
FUSION DE LA RECETTE 52f36047 (commit a61fb579, réglée à la main), relue par un 2e agent neuf a0fbce1c52313b062 : « pro », 0 GRAVE. Comparée à git merge-tree : seuls écarts = VERSION_BRANCHEMENT journal-lmnp-base-30 (ouverture-lmnp-1 a pris 29), VERSION_PLATEFORMES journal-plateformes-8 (A77rb a pris 7), versions des tests A77g1, A77h, A77n, premiereAnnee: 9999 dans le test de branchement comme A77d. A77rb et ouverture-lmnp-1 conservés, rien du lot perdu, aucune assertion affaiblie. Tests : 599 réussis, 0 échec ; inventaire.test.js échoue seulement sur compta/faits/lettrage-dates.js d'un autre lot, déjà absent sur la recette.
Cas 32 à 35 (vraies données) : à contrôler après mise en ligne contre la référence journal-lmnp-12 / base-28.
