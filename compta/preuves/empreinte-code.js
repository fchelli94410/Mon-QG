// Lot recalcul-base (24/12/2026) : le robot « Classement » (GitHub) et l'appli de secours portent-ils le même code compta ? Aucune
// dépendance : ce module tourne aussi dans le robot, sans npm.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RACINE = fileURLToPath(new URL('../../', import.meta.url));

/**
 * Empreinte de tout ce qui décide d'un chiffre compta : réglages, modules de compta/ et api/_compta*. Le robot et le serveur la calculent
 * chacun sur leur copie du dépôt ; différentes = l'un des deux est en retard. Les programmes des robots (.mjs) n'y sont pas.
 * @param {string} [racine]
 */
export function empreinteDuCode(racine = RACINE) {
  const h = createHash('sha256');
  /** @type {[string, RegExp][]} */ const choix = [
    ['config', /\.json$/], ['compta/faits', /\.js$/], ['compta/preuves', /\.js$/], ['api', /^_(compta|faits|lmnp|pieces|brut).*\.js$/]];
  for (const [dossier, garder] of choix) {
    const noms = readdirSync(`${racine}/${dossier}`).filter((n) => garder.test(n)).sort();
    if (!noms.length) throw new Error(`dossier ${dossier} vide`);
    for (const n of noms) h.update(`${dossier}/${n}\0`).update(createHash('sha256').update(readFileSync(`${racine}/${dossier}/${n}`)).digest());
  }
  return h.digest('hex');
}
