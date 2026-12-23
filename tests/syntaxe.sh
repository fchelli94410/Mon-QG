#!/usr/bin/env bash
# Vérifie que chaque fichier JavaScript de Mon QG se lit sans erreur de syntaxe.
# Étape 72 : réglages privés des essais (vrai jeu avec la clé des données de test, sinon jeu inventé).
node "$(dirname "$0")/../scripts/reglages-prives.mjs" --essais || exit 1
ok=0
for f in api/*.js api/**/*.js public/*.js; do [ -f "$f" ] || continue; node --check "$f" 2>&1 || ok=1; done
[ $ok = 0 ] && echo "OK : syntaxe" || { echo "ÉCHEC : syntaxe"; exit 1; }
