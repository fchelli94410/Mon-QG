Verdict : pro

base = c5eea46d7922da421605082676b31d353da3e6d4
relu = ea743e33a532f8535500ed8373457cbfa6dd3d70

1re relecture indépendante (agent ac6e904bf545cfee7, jusqu'à 8be776b3), en lecture seule : diff, fiche, test (3 réussis sur 3), doc officielle de Render (plan, coupure de la mise à jour automatique, branche dans le lien), serveur essayé sans clé (401, 500 « config » ou renvoi, aucune donnée).

GRAVE : aucun. Le plan gratuit est écrit, aucune clé ni donnée personnelle, champs conformes à la doc.
MOYEN 1 : le commentaire « aucun tri, aucune écriture » dit trop ; une fois les clés posées, un appel connecté à /api/tri resterait possible. Sans clé, rien n'est possible.
MOYEN 2 : l'en-tête true-client-ip n'est pas confirmé par la doc lue ; à essayer sur l'adresse Render avant de coller une clé.
FAIBLE : le test ne vérifie ni la commande de construction, ni la région, ni le runtime ; si une carte est demandée, arrêt.
Non essayé : la création réelle chez Render et la validation du fichier par Render.

2e relecture indépendante (agent adfe0a88bde90ae3b, jusqu'à ea743e33, dernier code), en lecture seule : pro, aucun GRAVE.
Changé depuis la 1re : en-tête cf-connecting-ip au lieu de true-client-ip, trois réglages publics de plus (adresse de la base, mot « sans-notion », copie Notion coupée), commentaire corrigé, render.yaml classé dans les trois listes de la racine. La fiche de lancement, figée, dit encore true-client-ip et quatre variables.
MOYEN 1 : sur le secours, Outlook et OneDrive ne marchent pas (le jeton Outlook passe par Notion) : erreur visible, pas de faux vert.
MOYEN 2 : les tâches modifiées sur le secours restent dans la base, jamais reportées dans Notion, que la compta lit encore.
MOYEN 3 : le journal Notion et le relevé d'erreurs échouent sans message sur le secours.
MOYEN 4 : une synchronisation Render remet les valeurs du fichier ; une variable retirée du fichier doit aussi être supprimée dans Render.
FAIBLE : poser la clé Supabase avant le mot de passe (sans base, les essais de mot de passe ne sont pas comptés) ; un message d'erreur parle de Vercel sur le secours.

Contrôle en ligne du 23/12/2026 à 1 h 05, sans aucune clé, sur l'adresse Render : accueil 200, comptes 401, écrans 500 « config », fichiers internes et .env 404, en-tête cf-connecting-ip forgé refusé (403, code 1000).
