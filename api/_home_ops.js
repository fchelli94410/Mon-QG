// Ops des robots GitHub sur les pièces et le pointage LMNP, sorties de api/home.js (06/12/2026 : home.js à son plafond de lignes).
// Chaque op exige le jeton GitHub vérifié (vientDeGithub) puis un jeton OneDrive du serveur. Dépendances remplaçables (tests).
// pieces : fiches des pièces, un lot borné par appel (robot pieces.yml, plan collecte sans trou, étape 1).
// empreintes : empreintes SHA-256 d'un échantillon de pièces recalculées chaque nuit (CON1, robot pieces.yml).
// lmnp-pointage-sources, lmnp-pointage-depot : pointage bancaire LMNP (robot GitHub) : sources à pointer, puis dépôt du résultat.
import { send as sendLib } from './_lib.js';

export const OPS_ROBOTS = ['pieces', 'empreintes', 'lmnp-pointage-sources', 'lmnp-pointage-depot'];

/**
 * @param {string} op @param {any} req @param {any} res
 * @param {{ send?: any, vientDeGithub?: (req: any) => Promise<boolean>, jetonServeur?: (portee: string) => Promise<any>, pieces?: any, lmnp?: any }} [d]
 */
export async function opRobot(op, req, res, d = {}) {
  const send = d.send || sendLib;
  const vientDeGithub = d.vientDeGithub || (await import('./_direct.js')).vientDeGithub;
  if (!(await vientDeGithub(req))) return send(res, 401, { error: 'refusé' });
  try {
    const jetonServeur = d.jetonServeur || (await import('./_tri.js')).jetonServeur;
    const q = new URL(req.url, 'http://x').searchParams;
    const pointage = op.startsWith('lmnp-pointage');
    const at = await jetonServeur(pointage ? 'Files.ReadWrite offline_access' : 'Files.Read.All offline_access');
    if (!at) return send(res, 503, { error: 'onedrive' });
    if (op === 'pieces') {
      const P = d.pieces || (await import('./_pieces.js'));
      return send(res, 200, await P.passerPieces(at, { domaine: q.get('domaine') || 'lmnp', an: q.get('an'), budgetMs: 45000, part: Number(q.get('part')) || 0, parts: Math.min(Number(q.get('parts')) || 1, 8) }));
    }
    if (op === 'empreintes') return send(res, 200, await (d.pieces || (await import('./_pieces.js'))).verifierEmpreintes(at));
    if (pointage) {
      const L = d.lmnp || (await import('./_lmnp.js'));
      const an = Number(q.get('an')) || new Date().getFullYear();
      if (op === 'lmnp-pointage-sources') return send(res, 200, await L.sourcesPointage(at, an));
      return send(res, 200, await L.deposerPointage(at, an, (req.body && typeof req.body === 'object') ? req.body : {}));
    }
    return send(res, 404, { error: 'op inconnue' });
  } catch (e) { console.warn(op, e && e.message); return send(res, 500, { error: 'serveur', message: e && e.message }); }
}
