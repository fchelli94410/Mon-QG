Verdict : pro

# Relecture du lot sauvegarde-dimanche-1 (27/12/2026), agent indépendant

- Base : 0b0949a4b014a3aaf40f5558bb294a6dbaec97da
- Relu : e69375a3e4791f9aba682d3ee22043545e532516
- GRAVE : aucun. MOYEN : aucun.

FAIBLE
1. sauvegarde.yml:89 : case cochée avec « export » ou « allegement », le journal dit « export du dimanche sauté » alors que l'export est fait.
2. docs/essais, cas du plafond trop bas pour une copie ordinaire : le résultat écrit montre un accord ; le refus est prouvé par le cas « second lancement ».
3. sauvegarde.yml:110 (déjà là avant) : sans « inputs.export » dans COMPLET, les essais restent verts.

Vérifié
- Passage prévu : case vide, donc export gardé.
- Garde-fou, copie et export suivent la même valeur : 42 Mo prévus. 101 + 42 = 143, sous 155 ; plafonds inchangés.
- Restauration, comparaison et contrôle des secrets : inchangés.
- 27 essais sur 27. Sur une copie, 7 casses sur 8 détectées, dont les 5 visant la case ; la 8e est le point 3.

Pas vérifié : aucun passage réel. Après la mise en ligne : copie accordée, restaurée identique, date notée.
