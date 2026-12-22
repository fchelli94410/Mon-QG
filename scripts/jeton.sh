#!/usr/bin/env bash
# Jeton GitHub → Mon QG d'un robot (OIDC, audience mon-qg), écrit seul sur la sortie. 22/12/2026 : une seule réponse illisible du
# service de jetons de GitHub arrêtait toute la sauvegarde (passage 44). Ici : 6 demandes au plus, puis échec avec le code HTTP
# (jamais le texte de la réponse : journaux publics). JETON_PAUSE : secondes entre deux demandes (tests : 0).
set -uo pipefail
R=$(mktemp); trap 'rm -f "$R"' EXIT
for i in 1 2 3 4 5 6; do
  CODE=$(curl -sS --max-time 20 -o "$R" -w '%{http_code}' -H "Authorization: bearer ${ACTIONS_ID_TOKEN_REQUEST_TOKEN:-}" "${ACTIONS_ID_TOKEN_REQUEST_URL:-}&audience=mon-qg")
  JWT=$(jq -r '.value // empty' "$R" 2>/dev/null)
  if [ "$CODE" = 200 ] && [ -n "$JWT" ]; then echo "$JWT"; exit 0; fi
  echo "jeton GitHub refusé ou illisible (HTTP ${CODE:-?}), demande $i sur 6" >&2
  [ "$i" = 6 ] || sleep "${JETON_PAUSE:-10}"
done
exit 1
