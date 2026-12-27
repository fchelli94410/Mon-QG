Verdict : pro

# Relecture du lot sauvegarde-secours-1 (27/12/2026), agent indépendant

- Base : cce05063940b493ddc6760527b469569871d24d1
- Relu : 93abd0130440b50eb77498bed722c12f787b90a1 (code relu jusqu'à cc7464fb5ca63ed8e83fb076cc9a29913e299a2e par un premier agent ; un second a relu la version entière avec les essais : pro, 0 GRAVE, 0 MOYEN)
- GRAVE : 0. MOYEN : 0.

FAIBLE
1. L'absence de « always() » sur l'étape n'est gardée par aucun essai ; le code est juste (relu). Assertion à ajouter plus tard.
2. « set -o pipefail » retiré, les essais restent verts ; sans danger, « jq -e » échoue sur une sortie vide.
3. Essais : « secours endormi » et « réponse perdue » sont dits conformes sans essai propre ; c'est écrit franchement.

Vérifié
- « bash -e » : l'échec dans le « if » n'arrête rien ; « exit 0 » seulement après « ok: true ».
- Temps : 300 s au plus par adresse, 10 min en tout, 5 de plus qu'avant ; passages de nuit de 4 à 24 min, sous les 50 min.
- Date : étape toujours après la restauration comparée et le contrôle des secrets. L'envoi de la copie vient après (défaut ancien, déclaré).
- Journal : seulement ok, quand, l'adresse et des phrases fixes. Jeton envoyé aux deux adresses écrites en dur ; le serveur exige audience, dépôt et main.
- Dans une copie : retirer le secours, « exit 0 », « == true » ou « -e » fait tomber les essais. lire-qg : 17 sur 17.

Pas vérifié : le vrai secours endormi et sa base commune ; à contrôler après la prochaine nuit.
