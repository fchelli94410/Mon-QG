Verdict : pro

base : 460a6b57d2f104f632d0d82496c986a86f4dc491
relu : adbab50598bb4db2ed08945facf040ca4f3d85cd

Relecture indépendante du 23/12/2026, sur une copie, au commit relu : « pro », 0 GRAVE, 1 MOYEN, 3 FAIBLE.

Vérifié par le relecteur : aucun lecteur direct oublié des champs vidés ; le lien de l'écran Dépenses est ajouté après le contrôle de connexion ; tous les modules de api/ chargés sans jeu, seuls deux s'arrêtent, sur des jeux d'avant ce lot ; adresses, téléphone, numéro et lien d'avant cherchés dans config/ et public/ : rien ; nom de l'artisan : plus aucune occurrence dans les fichiers suivis ; 18 fichiers d'essais et 8 essais compta du classement : 0 échec, 3 sautés sans le vrai jeu.

MOYEN, levé après la relecture : la règle « diag-2 » demande des mots entiers, l'ancienne prenait un morceau de libellé. L'auteur a comparé en base, en lecture, le journal LMNP 2025 : une seule écriture porte l'ancien libellé, en mots entiers, et la nouvelle forme la prend. Une ligne future où « diag » serait collé à un autre mot ne serait plus prise : elle resterait non classée, visible, jamais mal classée. Le Classement suivant reste à regarder.

FAIBLE laissés : l'adresse de rangement reste dans un commentaire de api/_tri_pieces.js (s'ajoute aux restes hors config/ de la fiche de lancement) ; tests/valeurs-en-dur.test.js construit son attendu avec les valeurs du réglage lu, une adresse fausse dans le jeu y passerait, l'empreinte du jeu la garde ; exception de lecture directe pour scripts/export-compta.mjs, justifiée (il ne lit que « chemins »).

Non vérifié par le relecteur : les lignes en base et le vrai jeu, la suite complète et les écrans (faits par l'auteur), la mise en ligne.
