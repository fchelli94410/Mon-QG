#!/usr/bin/env bash
# Vérifie que chaque fichier JavaScript de Mon QG se lit sans erreur de syntaxe.
ok=0
for f in api/*.js api/**/*.js public/*.js; do [ -f "$f" ] || continue; node --check "$f" 2>&1 || ok=1; done
[ $ok = 0 ] && echo "OK : syntaxe" || { echo "ÉCHEC : syntaxe"; exit 1; }
