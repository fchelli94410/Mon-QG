// Appel de Mon QG depuis un robot Node : passe par scripts/lire-qg.sh, LA reprise des robots GitHub (un seul fichier, 22/12/2026).
// Le corps d'un envoi passe par l'entrée standard, jamais dans l'adresse ni au journal (journal : code HTTP et nom de l'appel).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const LIRE = fileURLToPath(new URL('../scripts/lire-qg.sh', import.meta.url));

/**
 * Réponse JSON de Mon QG, ou { ok: false, erreur } quand la reprise n'a pas suffi : jamais une exception.
 * @param {string} op @param {Record<string, string>} params @param {any} [corps] corps d'un envoi (POST)
 * @param {{ mode?: 'lecture' | 'ecrit' | 'une-fois', delai?: number, budget?: number }} [o] secondes ; modes : voir scripts/lire-qg.sh
 * @returns {Promise<any>}
 */
export function appelQG(op, params, corps, { mode = 'lecture', delai = 70, budget = 300 } = {}) {
  const args = [LIRE, '--raison', '--delai', String(delai), '--budget', String(budget), '--chemin', `/api/home?${new URLSearchParams({ op, ...params })}`];
  if (mode !== 'lecture') args.push(`--${mode}`);
  if (corps !== undefined) args.push('--poste', '-');
  return new Promise((ok) => {
    const p = spawn('bash', args, { stdio: ['pipe', 'pipe', 'inherit'] }), morceaux = /** @type {Buffer[]} */ ([]);
    p.on('error', (e) => ok({ ok: false, erreur: 'reprise non lancée (' + (/** @type {any} */ (e).code || 'erreur') + ')' }));
    p.stdout.on('data', (b) => morceaux.push(b));
    p.on('close', () => { try { ok(JSON.parse(Buffer.concat(morceaux).toString('utf8'))); } catch { ok({ ok: false, erreur: 'réponse illisible' }); } });
    p.stdin.on('error', () => {}); // le script s'est arrêté avant de lire l'entrée : « close » le dit
    p.stdin.end(corps === undefined ? '' : JSON.stringify(corps));
  });
}
