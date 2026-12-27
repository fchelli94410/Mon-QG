#!/usr/bin/env bash
# LA reprise des robots GitHub (un seul fichier, 22/12/2026) : appel de Mon QG avec un jeton GitHub (OIDC, audience mon-qg),
# réponse JSON sur la sortie. Avant, une seule réponse illisible ou un service saturé une seconde arrêtait le robot.
# Usage : bash scripts/lire-qg.sh [options] --data-urlencode op=garde --data-urlencode quoi=…   (le reste passe tel quel à curl)
#   (rien)       lecture : redemandée sur coupure, délai dépassé, 401, 408, 425, 429, 5xx, réponse vide ou pas en JSON
#   --ecrit      écriture sans effet double : pareil, sauf délai dépassé (le serveur travaille peut-être encore)
#   --une-fois   effet double possible : redemandée seulement si l'appel n'est jamais parti, ou refusé à l'entrée (401)
#   --poste F    POST du fichier JSON F (« - » : entrée) ; même corps à chaque essai, jamais dans l'adresse
#   --chemin C   autre adresse que /api/home ; --sans-jeton : route publique ; --raison : dit aussi l'échec en JSON sur la sortie ;
#                --exiger-ok : « ok: false » = échec (alertes : personne d'autre ne regarde la réponse)
#   --delai S (70), --essais N (6), --budget S : temps total, jamais dépassé (un nouvel essai a ce qui reste, au moins la
#                moitié du délai, sinon il n'est pas fait)
# Rendue seulement si elle est entière, en 200 et en JSON (écrite dans un fichier d'abord). Un « ok: false » est rendu tel quel : c'est
# au robot de devenir rouge ; seul « indisponible » (OneDrive) est redemandé, sauf --une-fois. 400, 403, 404, 405, 409, 422 : arrêt.
# Échec = code 1 (28 : délai dépassé). Journaux publics : code HTTP et phrase fixe, jamais le jeton, la réponse ni son message. LIRE_PAUSE : secondes
# entre deux essais ; QG_URL, QG_SITE : adresses (tests ; QG_URL : aussi l'appli de secours, sauvegarde.yml).
# QG_CAUSES=1 (posé par les robots, jamais par les tests ; lot causes-chiffrees-1, 23/12/2026) : ce que Mon QG a répondu à chaque essai, réussi
# ou non, est gardé dans $RUNNER_TEMP/qg-causes, que .github/actions/causes chiffre puis envoie. Rien n'est trié : l'appli dit ses échecs
# de dizaines de façons. Jamais le jeton, la réponse du service de jetons, ni ce que le robot envoie. Garder raté = rien ne change.
set -uo pipefail
MODE=lecture; DELAI=70; ESSAIS=6; BUDGET=100000; JETON=1; RAISON=0; EXIGER=0; POSTE=''; QG=${QG_URL:-https://mon-qg.vercel.app/api/home}
while [ $# -gt 0 ]; do
  case "$1" in
    --ecrit) MODE=ecrit;; --une-fois) MODE=une-fois;; --sans-jeton) JETON=0;; --raison) RAISON=1;; --exiger-ok) EXIGER=1;;
    --poste) POSTE=$2; shift;; --chemin) QG="${QG_SITE:-https://mon-qg.vercel.app}$2"; shift;;
    --delai) DELAI=$2; shift;; --essais) ESSAIS=$2; shift;; --budget) BUDGET=$2; shift;;
    *) break;;
  esac
  shift
done
ICI=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); R=$(mktemp); CORPS=$(mktemp); COPIE=$(mktemp); trap 'rm -f "$R" "$CORPS" "$COPIE"' EXIT
ENVOI=(-G)
if [ -n "$POSTE" ]; then
  if [ "$POSTE" = - ]; then cat > "$CORPS"; else cat "$POSTE" > "$CORPS"; fi
  ENVOI=(-X POST -H 'Content-Type: application/json' --data-binary "@$CORPS")
fi
PAUSE=${LIRE_PAUSE:-15}
# dit au journal quel appel échoue : adresse écrite par le robot et arguments qui sont exactement op=…, quoi=… ou table=… ; jamais la
# clé lue, ni un mot trouvé à l'intérieur d'un message envoyé (22/12, lot journaux-filtre-2)
QUOI=$({ printf '%s\n' "$QG" | grep -oE '[?&](op|quoi|table)=[A-Za-z_-]+' | tr -d '?&'; for a in "$@"; do [[ "$a" == *$'\n'* ]] || printf '%s\n' "$a" | grep -xE '(op|quoi|table)=[A-Za-z_-]+'; done; } | grep -v '^op=garde$' | tr '\n' ' ')
[ -n "$QUOI" ] || QUOI="${QG##*/} "
reste() { [ $((BUDGET - SECONDS - PAUSE - 15)) -ge $((DELAI / 2)) ]; } # un nouvel essai tient-il dans le temps total ?
garder() { # $1 : ce qui s'est passé ; $2 : fichier de la réponse. Nom du fichier : heure et numéros seulement (tar l'écrirait au journal public)
  [ "${QG_CAUSES:-}" = 1 ] && [ -n "${RUNNER_TEMP:-}" ] || return 0
  { local d="$RUNNER_TEMP/qg-causes" t
    mkdir -p "$d" && if [ "$(du -sk "$d" | cut -f1)" -ge 51200 ]; then echo "pas gardé : $(date -u +%FT%TZ) ${QUOI}essai $i : $1" >> "$d/trop.txt"
    else
      LC_ALL=C sed -E 's/("url": *)"[^"]*("|$)/\1"[lien]"/g' "$2" > "$COPIE"; t=$(wc -c < "$COPIE") # lien de téléchargement : utilisable sans connexion
      { echo "$(date -u +%FT%TZ) ${QUOI}essai $i sur $ESSAIS : $1"
        if [ "$t" -le 1000000 ]; then cat "$COPIE"; else head -c 500000 "$COPIE"; printf '\n[tronqué : %s octets en tout, début et fin gardés]\n' "$t"; tail -c 500000 "$COPIE"; fi
      } > "$d/$(date -u +%H%M%S%N)-$$-$i.txt"
    fi; } 2>/dev/null || true
}
FIN=1; DIT=''; REFUS=0; PARTI=0
for (( i = 1; i <= ESSAIS; i++ )); do
  : > "$R"; JWT=''; M=''; RETENTER=1; FIN=1; AUTH=()
  if [ "$JETON" = 1 ]; then
    if ! CODE=$(curl -sS --max-time 15 -o "$R" -w '%{http_code}' -H "Authorization: bearer ${ACTIONS_ID_TOKEN_REQUEST_TOKEN:-}" "${ACTIONS_ID_TOKEN_REQUEST_URL:-}&audience=mon-qg"); then CODE="${CODE:-?}, coupé"; fi
    [ "$CODE" = 200 ] && JWT=$(jq -r '.value // empty' "$R" 2>/dev/null)
    AUTH=(-H "Authorization: Bearer $JWT")
  fi
  if [ "$JETON" = 1 ] && [ -z "$JWT" ]; then DIT="jeton GitHub refusé ou illisible (HTTP $CODE)"; garder "$DIT" /dev/null
  else
    : > "$R"
    D=$((BUDGET - SECONDS)); [ "$D" -lt "$DELAI" ] || D=$DELAI
    CODE=$(curl -sS --max-time "$D" -o "$R" -w '%{http_code}' "${ENVOI[@]}" ${AUTH[@]+"${AUTH[@]}"} "$QG" "$@"); SORTIE=$?
    garder "HTTP ${CODE:-?}, curl $SORTIE" "$R"
    if [ "$SORTIE" = 0 ] && [ "$CODE" = 200 ] && jq -e 'type == "object" or type == "array"' "$R" > /dev/null 2>&1; then
      if [ "$MODE" = une-fois ] || [ "$i" -ge "$ESSAIS" ] || ! reste \
        || ! jq -e 'type == "object" and .ok == false and ((.message // .erreur // "") | tostring | test("indisponible"))' "$R" > /dev/null 2>&1; then
        [ "$PARTI" = 0 ] || [ "$MODE" = lecture ] || echo "::warning::${QUOI}: réussi après un essai raté en route ; la réponse de cet essai n'a pas servi au robot" >&2
        cat "$R"; [ "$EXIGER" = 0 ] || jq -e '.ok == true' "$R" > /dev/null 2>&1 || { echo "${QUOI}: Mon QG a répondu, mais pas « ok: true »" >&2; exit 1; }
        exit 0
      fi
      DIT='Mon QG répond « indisponible »'
    else
      DIT="réponse de Mon QG refusée ou illisible (HTTP ${CODE:-?}$([ "$SORTIE" = 0 ] || echo ', coupé'))"
      # journaux publics : une phrase fixe (scripts/public.jq), jamais le message du serveur, qui peut contenir une ligne de la base
      M=$(jq -r -L "$ICI" 'include "public"; if type == "object" then (.message // .erreur // null | raison) else "" end' "$R" 2>/dev/null) || M=''
      case "$SORTIE" in
        5|6|7) ;; # jamais parti
        28) PARTI=1; FIN=28; [ "$MODE" = lecture ] || RETENTER=0;;
        *) case "$CODE" in
             401) REFUS=$((REFUS + 1)); [ "$REFUS" -lt 3 ] || RETENTER=0;; # refusé à l'entrée : le serveur n'a rien fait
             400|403|404|405|409|422) RETENTER=0;;
             *) PARTI=1; [ "$MODE" != une-fois ] || RETENTER=0;;
           esac;;
      esac
    fi
  fi
  echo "${QUOI}: essai $i sur $ESSAIS : $DIT" >&2
  [ "$RETENTER" = 1 ] && [ "$i" -lt "$ESSAIS" ] && reste || break
  sleep "$PAUSE"
done
[ "$RAISON" = 0 ] || jq -nc --arg e "$DIT${M:+ : $M}" '{ok: false, erreur: $e}'
exit "$FIN"
