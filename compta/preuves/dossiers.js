// Lot C3-2-a0 (23/12/2026, action 42) : ligne d'information des robots sur les dossiers OneDrive que le serveur n'a pas trouvés
// (op=releves, op=pieces › introuvables). Un fait dit, jamais compté comme écart. Journal public : identifiants et années seulement.

/** @type {Record<string, string>} */ const MOTS = { annee: 'année', suivante: 'année suivante', precedente: 'année précédente', dossier: 'dossier unique' };

/** @param {{ id: string, introuvables?: string[] }[]} liste comptes (op=releves) ou sources (op=pieces) @returns {string} */
export function ligneDossiers(liste) {
  // champ absent (appli en ligne plus ancienne que le robot) ou inconnu : jamais « tous trouvés »
  if (!Array.isArray(liste) || !liste.length || !liste.every((x) => Array.isArray(x.introuvables) && x.introuvables.every((m) => Object.hasOwn(MOTS, m)))) return 'dossiers OneDrive : non vérifiés';
  const l = liste.flatMap((x) => (x.introuvables && x.introuvables.length ? [`${x.id} (${x.introuvables.map((m) => MOTS[m]).join(', ')})`] : []));
  return l.length ? `dossiers OneDrive introuvables : ${l.join(', ')}` : 'dossiers OneDrive : tous trouvés';
}
