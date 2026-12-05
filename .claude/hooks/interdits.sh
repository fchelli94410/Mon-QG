#!/usr/bin/env bash
# Garde-fou « avant commande » (05/12/2026, exigence SEC1 ; spécifications techniques ST3). Refuse :
#  - un envoi direct sur main (git push … main / HEAD:main) : toute mise en ligne passe par la recette (CLAUDE.md) ;
#  - une écriture dans Supabase avec la clé de service hors des fonctions de l'appli (curl -X POST/PATCH/DELETE vers /rest/v1) ;
#  - une suppression de fichier OneDrive (DELETE vers graph.microsoft.com … /drive).
# Lit l'appel d'outil (JSON) sur l'entrée ; code 2 = refus (la raison part vers Claude). tests/interdits.test.js le lance.
cmd=$(jq -r '.tool_input.command // empty' 2>/dev/null)
[ -z "$cmd" ] && exit 0
refus() { echo "Refusé par le garde-fou Mon QG (SEC1) : $1" >&2; exit 2; }
# chaque morceau de la commande (séparé par ; && || |) est jugé seul : « git fetch origin main && git push origin HEAD:recette » passe
if echo "$cmd" | tr ';&|' '\n\n\n' | grep -E '(^|[[:space:]])git[[:space:]](.*[[:space:]])?push([[:space:]]|$)' | grep -qE '(:|[[:space:]])(refs/heads/)?main([[:space:]]|$)'; then
  refus "pas d'envoi direct sur main ; passer par git push origin HEAD:recette."
fi
if echo "$cmd" | grep -qiE 'curl' && echo "$cmd" | grep -qE '/rest/v1' && echo "$cmd" | grep -qiE '(-X|--request)[[:space:]]*(POST|PATCH|PUT|DELETE)|--data|-d[[:space:]]'; then
  refus "pas d'écriture directe dans Supabase ; passer par l'appli (et l'accord de Franck pour la structure)."
fi
if echo "$cmd" | grep -qiE 'graph\.microsoft\.com' && echo "$cmd" | grep -qiE '(-X|--request)[[:space:]]*DELETE'; then
  refus "pas de suppression de fichier OneDrive."
fi
exit 0
