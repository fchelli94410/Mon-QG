Verdict : pro

# Relecture du lot a-prouver-raisons-2

- base : 656b459682d61b280bb905081285c568abf02526
- relu : c20aca1412a26aab49a97e32f74ba7eabc35bc89

## Relecture 1 (agent ab434eb719e338fb7, base..df9825781910023ea5c4ffe9e93edcc73d355919) : pro, 0 GRAVE

Fausses raisons « papier » cherchées d'abord : seule porte classerAttente(...).vu === PAP en égalité exacte ; montant non vérifié, choix,
recherche à faire, code, source hors banque, recherche non contrôlée, crédit, paire lettrée, raison en double, choix en double ou sans
ligne : la raison reste. « factures-de-decembre-non-payees-non-lues » jamais touchée (retirer ne vise que deux codes). Sociétés : rech
nulle hors LMNP. Aucun nom en sortie (empreintes SHA de la recherche, endroits fixes). Compte d'attente jamais compté deux fois.
MOYEN 1 : une ligne de banque (512) non prouvée de cause nature-non-lue passait pour un papier. MOYEN 2 : deux lignes levées de même
source comptées deux fois. FAIBLE : recherche non liée à l'année (l'appelant la choisit ; aucun appelant) ; endroits en liste fixe
(justes tant que PAP exige dossiers, complet et close) ; empreintes de toutes les parts « X#k » pour une source « X » (voulu).

## Correctifs (df982578..c20aca14) et relecture 2 (agent a3c77270165875e2e) : pro, 0 GRAVE, 0 MOYEN

Comptes suivis, carte, virement interne et 58 jamais papier ; deux lignes levées de même source (« X » = « X#0 ») : rien levé. Deux
essais ajoutés. FAIBLE restant : un 512 non réglé (hors cfg.comptes) n'est pas exclu ; le moteur n'en produit pas ; à ajouter (/^512/)
au prochain lot sur ce fichier.

Essais relancés par les relecteurs : 121 puis 94 réussis, 0 échec ; eslint sans remarque.
