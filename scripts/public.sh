#!/usr/bin/env bash
# Seule porte d'affichage des robots dans les journaux publics (22/12/2026, lot journaux-filtre-2).
# Usage : echo "x : $(echo "$R" | bash scripts/public.sh '{ok: (.ok | sur), erreurs: (.erreurs | sur)}')"
# Filtre jq avec les fonctions de scripts/public.jq. Réponse illisible, champ de type inattendu ou public.jq absent : « réponse illisible »,
# jamais le message de jq (il recopie la valeur lue) ; toujours code 0 : un affichage raté n'arrête ni la règle rouge ou vert, ni l'alerte.
ICI=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
R=$(cat)
if [[ "$R" =~ [^[:space:]] ]] && S=$(jq -rc -L "$ICI" "include \"public\"; $1" <<< "$R" 2>/dev/null); then [ -z "$S" ] || echo "$S"; else echo 'réponse illisible'; fi
exit 0
