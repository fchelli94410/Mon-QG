Verdict : pro

Base : 576dead0bf1b9a2d36aec0007be23a775967c3a1
Relu : 1158ea15910939225103c12bf66eb11c951601aa

Deux relectures par deux agents indépendants (sonnet) le 22/12/2026.

1re relecture (a0b60a45be055e05f, jusqu'à 4f621aa2d8b0f9081a44d48939e15eb56038a703) : pro, 0 GRAVE. Trois MOYEN, corrigés ensuite : la comparaison des deux voies était faussée par la ligne d'état que l'ancienne voie réécrit elle-même ; la décision C120 était modifiée sans être écrite ; la règle P5 (docs/REGLES.md) disait encore Vercel payant. Faibles : compression de la réponse à mesurer au premier passage ; lignes de l'export au-delà de 3 Mo relues ; clé GitHub connue gardée tant que l'instance vit ; réglage verify_jwt seulement en commentaire (écrit depuis dans supabase/config.toml) ; `apres` limité à 2 000 caractères ; tables vides à contrôler (contrôlé depuis : seules qg_dossiers et qg_mails_suivis sont vides).

2e relecture (a9d3bf404d163ad49, jusqu'au commit relu ci-dessus) : pro, 0 GRAVE, 0 MOYEN. Le dépôt est reconnu par son numéro ; autre dépôt, fork, branche, étiquette, robot, demande de fusion, jeton forgé ou détourné : refusés. Faibles : un dépôt transféré à un autre compte garderait l'accès (seul le propriétaire peut le transférer) ; le filtre de la comparaison n'est pas couvert par un test ; le numéro du dépôt n'est vérifié que sur sa forme (un numéro faux ferme l'accès, il ne l'ouvre pas). Aucun test affaibli sans raison ; 73 tests lancés, 0 échec.

À faire hors du code : déposer chez Supabase les trois fichiers relus, avec verify_jwt = false, avant la mise en ligne.
