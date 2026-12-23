// Plan de reconstruction, règles 7 et 10 : quels relevés d'un compte suivi couvrent une année.
// Relevés du dossier <banque>/<an>, puis ceux de <an+1> dans l'ordre jusqu'au premier dont la période finit le 31/12 ou après
// (il contient la fin d'année). Toujours au moins le premier de <an+1>, même si décembre finit le 31/12 : une opération
// datée de l'année peut n'être imprimée que dans le relevé suivant (règle 7 : l'année se coupe par date d'opération). Rien n'est deviné : un nom qui ne suit pas le motif du compte n'est pas un relevé de ce compte.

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
 * @param {(nom: string) => boolean} [saute] relevé préliminaire (lot releves-2026-1) : il ne couvre rien, le suivant est pris
 */
export function couvertureAnnee(anneeNoms, suivanteNoms, an, finDe, saute = () => false) {
  const lus = [...anneeNoms];
  for (const n of [...suivanteNoms].sort()) {
    lus.push(n);
    if (saute(n)) continue;
    const f = finDe(n);
    if (!f || couvreFinAnnee(f, an)) break;
  }
  return lus;
}

/**
 * Règle 7 : solde d'un compte au 31/12 de l'année, en centimes, prouvé de deux façons qui doivent tomber au centime.
 * A = solde de fin du relevé qui contient le 31/12 − ses mouvements datés après le 31/12.
 * B = solde de début du relevé qui contient le 01/01 + ses mouvements datés avant le 01/01 (= solde au 31/12 de l'année d'avant)
 *     + tous les mouvements de l'année lus dans les relevés.
 * @param {{ du?: string, au?: string, ancien?: number, nouveau?: number, ops: { date: string, montant: number }[] }[]} releves relevés lus du compte
 * @param {number} an
 * @returns {{ ok: boolean, solde?: number, debut?: number, ecart?: string }}
 */
export function soldeFinAnnee(releves, an) {
  const deb = `${an}-01-01`; const fin = `${an}-12-31`;
  const tries = [...releves].sort((a, b) => String(a.au).localeCompare(String(b.au)));
  const dernier = tries.find((r) => r.du && r.au && r.du <= fin && r.au >= fin);
  const premier = tries.find((r) => r.du && r.au && r.du <= deb && r.au >= deb);
  if (!dernier) return { ok: false, ecart: 'aucun relevé ne contient le 31/12' };
  if (!premier) return { ok: false, ecart: 'aucun relevé ne contient le 01/01' };
  if (!Number.isInteger(dernier.nouveau) || !Number.isInteger(premier.ancien)) return { ok: false, ecart: 'solde imprimé illisible' };
  const somme = (/** @type {{ date: string, montant: number }[]} */ l) => l.reduce((s, o) => s + o.montant, 0);
  const a = /** @type {number} */ (dernier.nouveau) - somme(dernier.ops.filter((o) => o.date > fin));
  const debut = /** @type {number} */ (premier.ancien) + somme(premier.ops.filter((o) => o.date < deb));
  const b = debut + somme(tries.flatMap((r) => r.ops).filter((o) => o.date >= deb && o.date <= fin));
  return a === b ? { ok: true, solde: a, debut } : { ok: false, ecart: 'solde au 31/12 : les deux calculs diffèrent' };
}
