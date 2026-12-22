#!/usr/bin/env bash
# Lecture de Mon QG par un robot GitHub : jeton GitHub (OIDC, audience mon-qg) puis réponse JSON de /api/home sur la sortie.
# Usage : bash scripts/lire-qg.sh --data-urlencode op=garde --data-urlencode quoi=…   (options passées telles quelles à curl -G)
# 22/12/2026 : une seule réponse illisible (« jq: parse error », passage 44) arrêtait toute la sauvegarde. Ici : 6 essais au plus,
# un jeton neuf à chaque essai ; une réponse n'est rendue que si elle est complète, en 200 et en JSON (écrite dans un fichier
# d'abord : une réponse coupée n'est jamais collée à la suivante). Échec = code 1, avec le code HTTP mais jamais le texte de la
# réponse (journaux publics). LIRE_PAUSE : secondes entre deux essais (tests : 0). QG_URL : adresse (tests).
set -uo pipefail
R=$(mktemp); trap 'rm -f "$R"' EXIT
QG=${QG_URL:-https://mon-qg.vercel.app/api/home}
QUOI=$(printf '%s ' "$@" | grep -oE '(quoi|table)=[A-Za-z_-]+' | tr '\n' ' ') # dit au journal quelle lecture échoue, jamais la clé lue
for i in 1 2 3 4 5 6; do
  : > "$R"
  if ! CODE=$(curl -sS --max-time 20 -o "$R" -w '%{http_code}' -H "Authorization: bearer ${ACTIONS_ID_TOKEN_REQUEST_TOKEN:-}" "${ACTIONS_ID_TOKEN_REQUEST_URL:-}&audience=mon-qg"); then CODE="${CODE:-?}, coupé"; fi
  JWT=''; [ "$CODE" = 200 ] && JWT=$(jq -r '.value // empty' "$R" 2>/dev/null)
  if [ -z "$JWT" ]; then echo "${QUOI}: essai $i sur 6 : jeton GitHub refusé ou illisible (HTTP $CODE)" >&2
  else
    : > "$R"
    if ! CODE=$(curl -sS --max-time 70 -o "$R" -w '%{http_code}' -G -H "Authorization: Bearer $JWT" "$QG" "$@"); then CODE="${CODE:-?}, coupé"; fi
    if [ "$CODE" = 200 ] && jq -e 'type == "object" or type == "array"' "$R" > /dev/null 2>&1; then cat "$R"; exit 0; fi
    echo "${QUOI}: essai $i sur 6 : réponse de Mon QG refusée ou illisible (HTTP $CODE)" >&2
  fi
  [ "$i" = 6 ] || sleep "${LIRE_PAUSE:-15}"
done
exit 1
