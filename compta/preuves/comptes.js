// Plan de reconstruction, règles 7 et 10 : quels relevés d'un compte suivi couvrent une année.
// Relevés du dossier <banque>/<an>, puis ceux de <an+1> dans l'ordre jusqu'au premier dont la période finit le 31/12 ou après
// (il contient la fin d'année) ; aucun si un relevé de l'année finit déjà le 31/12. Rien n'est deviné : un nom qui ne suit pas le motif du compte n'est pas un relevé de ce compte.

/**
 * @param {{ motif: string }} compte
 * @param {string[]} noms noms de fichiers d'un dossier d'année
 */
export function relevesDuCompte(compte, noms) {
  const re = new RegExp(compte.motif);
  return noms.filter((n) => re.test(n)).sort();
}

/** Le relevé qui finit à `au` contient-il la fin de l'année `an` ? (dates AAAA-MM-JJ) */
export const couvreFinAnnee = (/** @type {string|null|undefined} */ au, /** @type {number} */ an) => Boolean(au) && String(au) >= `${an}-12-31`;

/**
 * Relevés à lire pour l'année, dans l'ordre ; `finDe(nom)` donne la fin de période lue dans le relevé (après lecture).
 * Retourne la liste des noms de l'année et ceux de l'année suivante à lire tant que la fin d'année n'est pas couverte.
 * @param {string[]} anneeNoms relevés du dossier de l'année (déjà filtrés par le motif)
 * @param {string[]} suivanteNoms relevés du dossier de l'année suivante (déjà filtrés)
 * @param {number} an
 * @param {(nom: string) => string|null} finDe
 */
export function couvertureAnnee(anneeNoms, suivanteNoms, an, finDe) {
  const lus = [...anneeNoms];
  if (anneeNoms.some((n) => couvreFinAnnee(finDe(n), an))) return lus; // fin d'année déjà dans un relevé de l'année
  for (const n of [...suivanteNoms].sort()) {
    lus.push(n);
    const f = finDe(n);
    if (!f || couvreFinAnnee(f, an)) break;
  }
  return lus;
}
