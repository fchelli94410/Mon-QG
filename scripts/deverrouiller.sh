#!/usr/bin/env bash
# 13/12/2026 (C115) : rouvre une archive faite par scripts/verrouiller.sh, avec la clé PRIVÉE de l'utilisateur.
# Usage : bash scripts/deverrouiller.sh <dossier de l'artefact> <clé privée .pem> <dossier de sortie>
set -euo pipefail
D="${1:?dossier de l’artefact}"; PRIV="${2:?clé privée}"; S="${3:?dossier de sortie}"
C=$(ls "$D"/*.cle.enc | head -1); A="${C%.cle.enc}.tgz.enc"
[ -f "$A" ] || { echo "archive absente à côté de $C" >&2; exit 1; }
T=$(mktemp -d ./.verrou.XXXXXX); K="$T/cle"; trap 'rm -rf "$T"' EXIT # dossier relatif : marche aussi avec openssl.exe sous Windows
openssl pkeyutl -decrypt -inkey "$PRIV" -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 -in "$C" -out "$K"
mkdir -p "$S"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass file:"$K" -in "$A" | (cd "$S" && tar -xzf -)
rm -rf "$T"
echo "ouvert dans $S"
