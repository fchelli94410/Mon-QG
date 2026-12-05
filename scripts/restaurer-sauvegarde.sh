#!/usr/bin/env bash
# Restauration de la sauvegarde de nuit dans une base VIDE, puis comparaison (05/12, faille A14).
# Usage : scripts/restaurer-sauvegarde.sh <dossier de la sauvegarde>   (connexion par PGHOST, PGPORT, PGUSER, PGDATABASE)
# 1. crée les tables avec docs/schema-coeur.sql ; 2. charge chaque fichier <table>.jsonl ;
# 3. compare : même nombre de lignes, aucune colonne de la sauvegarde inconnue de la base (donnée perdue),
#    chaque ligne relue dans la base = la ligne de la sauvegarde. Le moindre écart = échec (code 1).
set -euo pipefail
DOS="${1:?dossier de la sauvegarde}"
ICI="$(cd "$(dirname "$0")/.." && pwd)"
P() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }
P -c "set client_min_messages = warning" -f "$ICI/docs/schema-coeur.sql" >/dev/null
TABLES="qg_taches qg_relances qg_questions qg_dossiers qg_historique qg_mails_suivis qg_etat qg_pieces"
ok=1
for T in $TABLES; do
  F="$DOS/$T.jsonl"
  [ -f "$F" ] || { echo "$T : fichier absent : ÉCHEC"; ok=0; continue; }
  [ "$(P -tAc "select count(*) from $T")" = "0" ] || { echo "$T : la base n'est pas vide : ÉCHEC"; exit 1; }
  R=$(P -tA <<SQL
create temp table s (j jsonb);
\copy s (j) from '$F' with (format csv, quote e'\x01', delimiter e'\x02')
insert into $T select (jsonb_populate_record(null::$T, j)).* from s;
select (select count(*) from s) || ' ' || (select count(*) from $T)
  || ' ' || (select count(*) from s, jsonb_object_keys(s.j) k where k not in (select column_name from information_schema.columns where table_name = '$T'))
  || ' ' || (select count(*) from s where not exists (select 1 from $T t where to_jsonb(t) = to_jsonb(jsonb_populate_record(null::$T, s.j))));
SQL
)
  set -- $R
  # compteur des numéros (bigserial) remis après la plus grande valeur restaurée : la base repart sans collision
  [ "$T" = qg_historique ] && P -tAc "select setval(pg_get_serial_sequence('qg_historique', 'id'), greatest(coalesce(max(id), 0), 1)) from qg_historique" >/dev/null
  if [ "$1" = "$2" ] && [ "$3" = "0" ] && [ "$4" = "0" ]; then echo "$T : $1 lignes restaurées, identiques : ok"
  else echo "$T : sauvegarde $1 lignes, base $2, colonnes inconnues $3, lignes différentes $4 : ÉCHEC"; ok=0; fi
done
[ "$ok" = 1 ] && echo "RESTAURATION OK" || { echo "RESTAURATION RATÉE"; exit 1; }
