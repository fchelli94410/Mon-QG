#!/usr/bin/env bash
# Garde-fou « méthode Franck » : Claude ne peut pas finir tant que resultat.md n'a pas 100 sources (liens différents).
F="${GITHUB_WORKSPACE:-.}/resultat.md"
[ "$METHODE_FRANCK" = "1" ] || exit 0
if [ ! -f "$F" ]; then
  echo "Méthode Franck : écris le résultat complet dans resultat.md, avec la liste de toutes les sources (liens) à la fin." >&2; exit 2
fi
N=$(grep -oE 'https?://[^ )>"]+' "$F" | sort -u | wc -l)
if [ "$N" -lt 100 ]; then
  echo "Méthode Franck : seulement $N sources différentes dans resultat.md. Il en faut au moins 100. Continue à chercher, ouvre les sources, puis complète la réponse et la liste." >&2; exit 2
fi
exit 0
