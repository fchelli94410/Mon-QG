Verdict : pro

Base : e325769c0376bd7eef8b8ae9ca14a1777c71fa60
Relu : 5b252007f35cec29d0f4f8fd1d96f8774bd13d17

Lot Chelsy C2-S31, à la demande du coordinateur. Le contrôle des soldes de banque du journal d'entité (compta/faits/journal-entite.js) prend le solde au 31/12 prouvé par le jeu des relevés (règle 7). Ce solde doit être entier, sans point « à prouver » ouvert sur le compte. Sinon, repli inchangé.

- Relecture 1 (agent a2d341a3b4317cf27, sur 4980707170c8fa43aef3e33141d2051dbaa3e7ff) : « non ».
  MOYEN : un solde_31_12 entier peut coexister avec un point à prouver ouvert sur le compte. Corrigé dans 5b252007, avec des tests « entier + point ouvert », « point sur un autre compte » et « null ».
- Relecture 2 (agent aad27f50ee5935a6e, sur 5b252007) : « pro ». GRAVE : aucun. MOYEN : aucun.
  Vérifié :
  - solde_31_12 vient seulement de soldeFinAnnee, et la condition a_prouver est la même que pour la table soldes de chercher_base.
  - construireJournal reste juste au 31/12.
  - Les mutations de chaque condition font échouer les tests.
  - Seul appelant : api/_compta_journal_entite.js.
  FAIBLE :
  - Le repli (antérieur au lot) donne encore un contrôle au 31/12 pour un relevé arrêté le 31/12 avec un point ouvert. Pas de régression ; à traiter dans un autre lot.
  - Le filtre cfg.comptes n'est couvert par aucun test.
