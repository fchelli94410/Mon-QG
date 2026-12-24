// Lot memoire-journal-1 (24/12/2026) : clé du fichier que le robot « Journal de banque » garde sur place d'un passage à l'autre
// (compta/preuves/memoire-journal.js). Op clejournal de api/compta.js, réservée à ce robot (api/_compta_acces.js). Étiquette à elle : cette
// clé n'ouvre rien de la base ni la mémoire du robot « Classement ». Tirée du seul secret long de Microsoft, jamais du mot de passe de
// l'appli, qui se devinerait à partir d'un fichier public.
import { createHmac } from 'node:crypto';

/** @param {Record<string, string|undefined>} [env] @returns {{ ok: true, cle: string } | { ok: false, erreur: string }} */
export function repondreCleJournal(env = process.env) {
  const s = String(env.MICROSOFT_CLIENT_SECRET || '');
  if (s.length < 20) return { ok: false, erreur: 'pas de clé pour la mémoire sur place' };
  return { ok: true, cle: createHmac('sha256', s).update('mon-qg-memoire-journal-v1').digest('hex') };
}
