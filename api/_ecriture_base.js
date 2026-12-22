// La base accepte-t-elle les écritures ? (22/12/2026, lot alertes-2) : une base trop pleine peut passer en lecture seule, et la
// Mémoire répondait quand même « ok » (lignes refusées seulement comptées). Au début de chaque passage (memoire.yml, op=base-ecriture,
// jeton GitHub), une petite ligne toujours la même est écrite par l'accès normal de l'appli : on dit ce que la base fait vraiment.
// Refus clair (25006, 53100) = robot rouge ; le reste (base lente, coupée) = « indisponible », redemandé puis avertissement.
// Jamais le message brut de la base : le journal de GitHub est public. Le vrai témoin du disque : place libre (api/_taille_base.js).
const REFUS = /** @type {Record<string, string>} */ ({ 25006: 'LECTURE SEULE', 53100: 'DISQUE PLEIN' });
export const CLE_ECRITURE = 'garde:ecriture';
export const DELAI_MS = 8000; // sous les 20 s du robot : un nouvel essai tient dans ses 40 s

/** Code de l'erreur de la base (champ « code » de sa réponse), sinon le statut HTTP. @param {unknown} e */
export function codeRefus(e) {
  const m = String((/** @type {any} */ (e) && /** @type {any} */ (e).message) || e);
  const code = (/"code"\s*:\s*"([0-9A-Z]{5,8})"/.exec(m) || [])[1];
  if (code) return code;
  if (/cannot execute \w+ in a read-only transaction/.test(m)) return '25006';
  return (/^mémoire (\d{3})\b/.exec(m) || [])[1] || (/abort|timeout/i.test(m) ? 'délai dépassé' : 'pas de réponse');
}

/** @param {{ ecrire?: () => Promise<any> }} [o] @returns {Promise<{ ok: boolean, refus?: string, message?: string }>} */
export async function testerEcriture({ ecrire } = {}) {
  const maj = new Date().toISOString();
  const poser = ecrire || (async () => (await import('./_souvenirs.js')).lireMemoire('qg_etat?on_conflict=cle', { method: 'POST', body: [{ cle: CLE_ECRITURE, valeur: { quand: maj }, maj }], prefer: 'resolution=merge-duplicates,return=minimal', signal: AbortSignal.timeout(DELAI_MS) }));
  try { await poser(); return { ok: true }; } catch (e) {
    const code = codeRefus(e);
    return REFUS[code] ? { ok: false, refus: code, message: `la base refuse d'écrire : ${REFUS[code]} (${code})` } : { ok: false, message: `écriture dans la base indisponible (${code})` };
  }
}
