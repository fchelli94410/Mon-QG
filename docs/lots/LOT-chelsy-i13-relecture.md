Verdict : pro

Lot chelsy-i13 : famille 13 ajoutée à l'entrée « epargne » de l'entité dans config/classement-entites.json, pour relier les lignes « Intérêts Du Trimestre » du compte excédent par le total des intérêts imprimé sur le relevé annuel d'épargne contrôlé (règle commune de compta/faits/banque-entite.js › jugerAnnuels, déjà en production pour une autre entité). Aucun code changé.

Base : 031c984348eacf3b5cd6148d486e8fb4472f8581
Relu : 4ab3ea03a7bbd2ebae55e5c66b1a7ba44f97b5fa

Relecteur : agent indépendant Sonnet, lecture seule, 23/12/2026 vers 0 h 15 (Paris). Tests lancés par le relecteur : chelsy-i13, chelsy-c2-2c5, fci31b2-annuels : 23 sur 23.

GRAVE : aucun. MOYEN : aucun.
Vérifié : écriture des intérêts courus du journal (journal-entite.js:157-161) tirée du fait « interets » du relevé, pas du statut des lignes, donc inchangée ; aucune nouvelle écriture en 768000, seul le statut des lignes passe de « à prouver » à « reliée » ; empreinte de config dans la clé du classement, donc recalcul ; intérêts imprimés sans ligne listés dans sans_ligne ; intérêts du dépôt à terme sur le compte courant inchangés ; données de test inventées.

FAIBLE (reportés) : pas de test qui fait passer au journal les lignes reliées à côté des intérêts courus ; cas « deux relevés contrôlés » couvert seulement par le test générique de l'autre entité ; « intérêts sans ligne » vérifié par la longueur seule ; une ligne « Intérêts Dat » arrivée sur le compte excédent entrerait dans le groupe (somme fausse, groupe à prouver, prudent).
