Verdict : pro

Relecture indépendante, en lecture seule, du lot FCI-32-achats-2, par l'agent acabb2fd6c269b1a9.
Base : 303a2842af2fc5c4e90ce0a28e94119b49d4f440
Dernier commit relu : 2e477e038e2c1b9cfc29c493d23136c4d9955700
Essais pour casser le code écrits hors dépôt (/tmp/rv32/a1.test.mjs).

## Tests lancés
- `node --test tests/fci-32-achats-2.test.js` : 19 sur 19 passent, 0 échec.
- fci32-1-ca3, fci32-4-ca3, classement-provisoire, achats-fci-lecture-1, chelsy-c2-2c7, frais-motif, fci31d2-ventes : 94 sur 94.
- ca3-cases, fci31b2, fci31c1, fci31c2b1, config-sans-montant, regles-reglages-valeurs : 73 sur 73.
- npm test complet non relancé (vu par l'auteur : 11 250 tests, 0 échec).

## GRAVE
Aucune.

## MOYEN
1. Lien faux possible avec une facture de l'exercice précédent (compta/faits/achats-entite.js:104, règle « aurait pu payer » l. 162, et l. 69-80). Les factures de l'exercice précédent restées dues à l'ouverture (401) ne comptent ni dans la recherche des affectations ni dans « aurait pu payer ». Un débit qui paie une telle facture est relié à une facture de l'exercice de même TTC datée avant lui. Essai A1 : le débit de janvier, qui paie en vrai une facture de l'an d'avant, est relié à la facture de janvier ; le débit de septembre est alors relié à un autre lot de factures, dont une impayée au 31/12 ; sa TVA serait déduite à tort ou au mauvais trimestre. La fiche promet que ces factures « ne sont jamais candidates (à prouver) » : le débit n'est donc pas sûr d'être « à prouver ». Risque réel (un fournisseur paie avec retard d'une année sur l'autre et a des factures de même montant) ; en 2025 ses factures tombent autrement et rien n'est faux. Effet limité : la case déductible reste « à prouver » à cause de tva.odCabinet (ca3-entite.js:218, 245) et le journal a sa garde. Correction proposée : lire l'à-nouveau 401 du fournisseur (FEC de l'an d'avant) ; s'il n'est pas à zéro, aucun lien pour ses débits tant que la dette n'est pas soldée, ou appliquer « aurait pu payer ». Même famille de trou, essais A2 et A3 : un chèque ou un débit à deux motifs de la famille 15, du même montant, n'entre pas dans « aurait pu payer » ; le virement suivant est relié quand même.
2. La nature « biens » lue sur la facture ne sert jamais en vrai. Le lecteur facture-recue.js ne lit aucune nature, et achatsControles (api/_compta_faits_documents.js:490) ne transmet aucun champ nature. La branche « nature biens lue » de ca3-entite.js:166 ne sert donc jamais ; la nature vient toujours de la config du fournisseur, établie sur une seule facture. Limite dite dans la fiche, mais l'essai « Facture reliée dont le lecteur donne la nature « biens » » est noté conforme alors que ce cas ne peut pas arriver sur de vraies données : l'essai dit plus que ce qui existe.

## FAIBLE
1. tests/fci-32-achats-2.test.js:253 : le commentaire dit que l'archive lit le statut posé par le journal ; or api/_compta_archive.js:114 lit directement le classement et compte la ligne parmi les « reliées ». L'essai le reconnaît (conforme: false) ; le commentaire du test est faux.
2. config/classement-entites.json:644 et 651 : l'empreinte sha256 d'un n° de TVA français se retrouve par essais (environ 10^9 SIREN), ce n'est pas un vrai masque. La fiche le dit, le n° d'une société est public, et les noms des deux motifs étaient déjà dans le dépôt public à la base : pas de GRAVE.
3. compta/faits/achats-entite.js:75 et 106 : si les bornes manquent en config (valeur 0), il n'y a plus de limite de calcul, ce qui contredit « jamais de calcul long ». Mieux vaut « à prouver » quand la borne est absente.
4. compta/faits/banque-entite.js:522 : le classement provisoire de l'année en cours relie lui aussi ; un lien peut changer quand une facture ou un débit arrive. Le jeu n'est jamais « complet » et la TVA n'est pas calculée dessus.
5. compta/faits/journal-entite.js:34 : la garde se fait sur le numéro de famille, toutes entités confondues ; une ligne reliée par la garde prend une raison différente de celle du classement, et relierReglements (une seule entité, l. 1062) ne la prendrait plus. Sans effet aujourd'hui (cette entité n'a pas d'entrée « achats »).
6. Essai A6 : un libellé qui cite le n° d'une facture d'un autre fournisseur n'est pas vu comme une citation ; le débit est relié par le montant.

## Points vérifiés sans défaut
- Ordre des lignes : même résultat dans les deux ordres (A4).
- Solutions non uniques, copies, autre exercice, nom à voir, jeu incomplet ou absent, facture à prouver, avoir, TTC négatif (A8) : tous vont à « à prouver ».
- TVA comptée une seule fois (comptees sur tout l'exercice) ; famille 2 inchangée.
- La garde du journal est posée avant classerEcriture, journal.js, grand-livre et les options du journal.
- Le test regles-reglages est renforcé, pas affaibli : le fichier n'est plus exclu en entier et les deux bornes sont suivies.
- Aucun montant ni n° de TVA en clair dans le diff.

## Rapport
Relecture indépendante, en lecture seule, du lot FCI-32-achats-2 entre la base 303a2842af2fc5c4e90ce0a28e94119b49d4f440 et le dernier commit relu 2e477e038e2c1b9cfc29c493d23136c4d9955700. Le lot relie les débits de la famille 15 aux factures d'achat lues et contrôlées. Le lien ne se fait que si l'affectation est la même dans toutes les solutions ; sinon il est refusé (jeu incomplet, nom à voir, facture à prouver, autre exercice, bornes de calcul). La TVA déductible est comptée au paiement seulement avec la mention « encaissements » lue et la nature « services » sourcée ; le 401 reste « à prouver » grâce à la garde posée dans le journal. Aucun GRAVE. Le MOYEN principal : une facture de l'an d'avant restée due n'est pas prise en compte et peut faire relier à tort un débit à une facture de même montant. Sans effet sur 2025 ; la case déductible reste « à prouver » par l'OD du cabinet.
