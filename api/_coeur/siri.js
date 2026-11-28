// Clé du raccourci Siri « Mon QG » (28/11) : tirée du mot de passe de l'appli, jamais écrite nulle part.
// Changer le mot de passe de l'appli change la clé (l'ancien raccourci est alors refusé).
import crypto from 'node:crypto';
export function cleSiri() {
  const mdp = (process.env.APP_PASSWORD || '').trim();
  if (!mdp) return '';
  return crypto.createHash('sha256').update('mon-qg-siri|' + mdp).digest('hex').slice(0, 24);
}
