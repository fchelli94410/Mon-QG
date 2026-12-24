// Lot memoire-journal-1 (24/12/2026) : clé du fichier que le robot « Journal de banque » garde sur place d'un passage à l'autre
// (compta/preuves/memoire-journal.js). Op clejournal de api/compta.js, réservée à ce robot (api/_compta_acces.js). Étiquette à elle : cette
// clé n'ouvre rien de la base ni la mémoire du robot « Classement ». Tirée d'un secret long, jamais du mot de passe de l'appli, qui se
// devinerait à partir d'un fichier public : celui de Microsoft, ou, sur l'appli de secours qui ne l'a pas, la clé de la base (HMAC : on ne
// remonte pas à elle).
import { createHmac } from 'node:crypto';

/** secret long du serveur pour les clés gardées hors de la base ; '' s'il n'y en a pas @param {Record<string, string|undefined>} [env] */
export function secretLong(env = process.env) {
  return [env.MICROSOFT_CLIENT_SECRET, env.SUPABASE_SERVICE_KEY, env.SUPABASE_SECRET_KEY].map((x) => String(x || '')).find((x) => x.length >= 20) || '';
}

/** @param {Record<string, string|undefined>} [env] @returns {{ ok: true, cle: string } | { ok: false, erreur: string }} */
export function repondreCleJournal(env = process.env) {
  const s = secretLong(env);
  if (!s) return { ok: false, erreur: 'pas de clé pour la mémoire sur place' };
  return { ok: true, cle: createHmac('sha256', s).update('mon-qg-memoire-journal-v1').digest('hex') };
}
