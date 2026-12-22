// Adresse publique de Mon QG (lot serveur-secours, 23/12/2026) : une seule source. MONQG_URL la change quand l'appli tourne
// ailleurs que sur Vercel (scripts/serveur-secours.mjs) ; absente, vide ou pas en https = adresse officielle.
export const OFFICIELLE = 'https://mon-qg.vercel.app';
/** @param {Record<string, string | undefined>} [env] */
export function adresse(env = process.env) {
  try {
    const u = new URL(String(env.MONQG_URL || '').trim());
    return u.protocol === 'https:' && !u.username && !u.password ? u.origin : OFFICIELLE;
  } catch { return OFFICIELLE; }
}
