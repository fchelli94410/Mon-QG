#!/usr/bin/env bash
# 13/12/2026 (C115, accord de Franck) : le dépôt GitHub est public, donc tout artefact du robot est téléchargeable par
# n'importe quel compte GitHub. Avant l'envoi, le dossier (sauvegarde/ ou export/) est remplacé par une archive chiffrée :
# clé AES-256 tirée au hasard à chaque nuit, elle-même chiffrée avec la clé PUBLIQUE config/sauvegarde-cle-publique.pem.
# Seule la clé PRIVÉE (sur le OneDrive de l'utilisateur, jamais dans le dépôt) rouvre l'archive : scripts/deverrouiller.sh.
# Un échec (pas d'openssl, clé publique absente, dossier vide) = étape rouge = rien n'est envoyé.
set -euo pipefail
D="${1:?dossier à verrouiller}"; PUB="${2:-config/sauvegarde-cle-publique.pem}"
[ -d "$D" ] && [ -n "$(ls -A "$D")" ] || { echo "verrouillage : dossier $D absent ou vide, rien n'est envoyé" >&2; exit 1; }
[ -s "$PUB" ] || { echo "verrouillage : clé publique $PUB absente, rien n'est envoyé" >&2; exit 1; }
B=$(basename "$D"); T=$(mktemp -d ./.verrou.XXXXXX); K="$T/cle"; trap 'rm -rf "$T"' EXIT # dossier relatif : marche aussi avec openssl.exe sous Windows
openssl rand -hex 32 > "$K"
(cd "$D" && tar -czf - .) | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass file:"$K" -out "$T/$B.tgz.enc"
openssl pkeyutl -encrypt -pubin -inkey "$PUB" -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 -in "$K" -out "$T/$B.cle.enc"
rm -f "$K"
rm -rf "$D"; mkdir -p "$D"; mv "$T/$B.tgz.enc" "$T/$B.cle.enc" "$D/"; rmdir "$T"
cat > "$D/LISEZ-MOI.txt" <<X
Archive chiffrée ($B). Pour l'ouvrir, sur le PC qui a la clé privée :
  bash scripts/deverrouiller.sh <dossier téléchargé> <clé privée> <dossier de sortie>
X
echo "verrouillage : $D chiffré ($(du -sh "$D" | cut -f1))"
