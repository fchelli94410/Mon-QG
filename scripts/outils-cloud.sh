#!/usr/bin/env bash
# C182 : CodeGraph et graphify dans une discussion Claude du cloud (les fils d'un projet ne lisent ni .mcp.json ni les hooks du dépôt :
# seul CLAUDE.md leur parvient, il demande de lancer ce script). Installe les versions fixées, puis fait l'index et la carte du code.
# Sans effet ailleurs que dans le cloud (CLAUDE_CODE_REMOTE) ; --ici force. Gratuit : aucun modèle appelé. Relançable : met à jour.
set -uo pipefail
if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ] && [ "${1:-}" != "--ici" ]; then echo "Hors du cloud : rien à faire."; exit 0; fi
cd "$(dirname "$0")/.." || exit 1
CODEGRAPH=1.6.7 GRAPHIFY=0.9.132 ko=0
command -v codegraph >/dev/null || npm install -g --no-fund --no-audit "@colbymchenry/codegraph@$CODEGRAPH" >/dev/null || ko=1
command -v graphify >/dev/null || python3 -m pip install -q "graphifyy==$GRAPHIFY" 2>/dev/null || python3 -m pip install -q --break-system-packages "graphifyy==$GRAPHIFY" || ko=1
if [ -f .codegraph/codegraph.db ]; then codegraph sync . >/dev/null || ko=1; else codegraph init . </dev/null >/dev/null || ko=1; fi
graphify update . </dev/null >/dev/null || ko=1
[ -f .codegraph/codegraph.db ] && echo 'CodeGraph prêt : codegraph explore "<noms ou question>"' || ko=1
[ -f graphify-out/graph.json ] && echo 'graphify prêt : graphify query "<question>"' || ko=1
[ "$ko" = 0 ] || echo "Un des deux outils manque : le dire à l'utilisateur, ne pas prétendre qu'il marche." >&2
exit "$ko"
