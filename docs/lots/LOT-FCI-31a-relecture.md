Verdict : pro

Lot FCI-31a : statut de chaque ligne de banque d'une entité autre que LMNP (FCI), liste fermée reliee / annulee / a-prouver + raison.

base : 968c11a71867cb1cceb9e02dd7355bff883ece1b
relu : 080e31a27eb65d5fb1ef525bb141d3acc9f4f886

Relecteur indépendant : agent a641c906d1c614891 (5e relecture). Historique : relecture 1 « pro » (a77ab13009f3cff85, 4 MOYEN corrigés) ; relectures 2, 3 et 4 « non » (a0815c6d23a657954, a832a65119f4e40d6, a08b04eca9bdc423e), même GRAVE : annulation (famille 9) appariée au mauvais débit (1re ligne seule, un seul mot commun, débit postérieur ou rejet refait). Corrigé : lien candidat = même compte, montant opposé au centime, débit au plus tard le jour de l'annulation et au plus 5 jours avant, même objet imprimé entier nommant un destinataire, aucun pied de page ; groupe équilibré entièrement apparié = annulé, sinon « annulation ambiguë ». Tests FCI31a-1 à 13.

Contrôles du relecteur 5 : 39 tests sur 39, tsc sans erreur, 15 cas limites contre la vraie config FCI sans faux « annulee », mode « glouton » LMNP identique à l'ancien code, config/classement.json inchangée, une ligne = une entrée, lignes = Σ statuts, aucun montant réel ni numéro de compte.

Écart au plan (accepté par les relecteurs 1 et 5) : règles dans config/classement-entites.json et non dans config/classement.json, pour garder l'empreinte du jeu « classement » LMNP.

GRAVE : aucun.

MOYEN (lot 31b) :
1. compta/faits/banque-entite.js : une ligne d'un groupe d'annulation ambigu n'est pas mise dans « pris » ; la famille 8 peut encore l'apparier (statut reliee pour l'une de deux lignes identiques). Correction : exclure les lignes ambiguës des familles suivantes, test.
2. Début d'exercice : un débit rejeté fin décembre de l'année d'avant n'est pas lu ; un renvoi identique le 2 janvier pourrait passer « annulee ». Correction : lire les 5 jours d'avant, ou « annulation ambiguë » à 5 jours ou moins du début de la période lue.

FAIBLE : commentaire de apparierVirements (« puis id ») périmé ; commentaire de objetNomme mal placé ; un nom de famille déjà présent dans le dépôt dans une regex de test ; motif « lyr msel » à vérifier (abréviation) ; api/_compta_base.js à 700 lignes pile.
