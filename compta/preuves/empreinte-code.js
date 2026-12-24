// Lot recalcul-base (24/12/2026) : le robot « Classement » (GitHub) et l'appli de secours portent-ils le même code ? Aucune
// dépendance : ce module tourne aussi dans le robot, sans npm.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RACINE = fileURLToPath(new URL('../../', import.meta.url));
/** tout le code et tous les réglages que l'appli peut lire : un module oublié d'une liste choisie à la main laisserait passer un ancien calcul
 * (l'appli importe aussi des modules de pc/, public/ et robots/ ; pc/ : seulement la racine, ni installation ni fichiers du PC) */
const DOSSIERS = /** @type {[string, RegExp][]} */ ([['api', /\.js$/], ['compta', /\.(js|json)$/], ['config', /\.(js|json)$/],
  ['pc', /^[^/\\]+\.(mjs|json)$/], ['public', /\.js$/], ['robots', /\.mjs$/]]);

/** fichiers de l'empreinte, chemins depuis la racine du dépôt @param {string} [racine] @returns {string[]} */
export function fichiersDuCode(racine = RACINE) {
  return DOSSIERS.flatMap(([dossier, garder]) => {
    const noms = readdirSync(`${racine}/${dossier}`, { recursive: true, encoding: 'utf8' }).filter((n) => garder.test(n)).map((n) => `${dossier}/${n.replaceAll('\\', '/')}`);
    if (!noms.length) throw new Error(`dossier ${dossier} vide`);
    return noms;
  }).sort();
}

/** le robot et le serveur la calculent chacun sur leur copie du dépôt ; différentes = l'un des deux est en retard @param {string} [racine] */
export function empreinteDuCode(racine = RACINE) {
  const h = createHash('sha256');
  for (const f of fichiersDuCode(racine)) h.update(`${f}\0`).update(createHash('sha256').update(readFileSync(`${racine}/${f}`)).digest());
  return h.digest('hex');
}
