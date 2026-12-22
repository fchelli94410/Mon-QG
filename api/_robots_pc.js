// D479 (22/12/2026) : les robots du PC tournent-ils avec la version en ligne ? Lu chaque nuit (op=garde&quoi=robots-pc,
// controles-nuit.yml) dans le bilan écrit par pc/depot-robots.mjs (OneDrive « 00 - Claude/robots-pc-version.json »).
// Alerte (« Robots du PC », journal et journal technique lus par Claude, C146) si le dossier est en retard depuis plus de 20 h (deux passages de suite), ou si aucun bilan depuis plus de 3 jours
// (PC éteint, tâche arrêtée). Alerte fermée seule quand tout va bien. Tant que les tâches Windows n'utilisent pas ce dossier : rien.
import { dossierProfil } from './_config.js';

export const FICHIER = `${dossierProfil('claude')}/robots-pc-version.json`;
export const ROBOT = 'Robots du PC';
export const RETARD_MS = 20 * 3600e3, SILENCE_MS = 3 * 24 * 3600e3;
const jour = (/** @type {number} */ t) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit' }).format(new Date(t));

/** @param {any} b bilan lu ({} = absent) @param {number} [maintenant] @returns {{ enService: boolean, ok: boolean, detail: string }} */
export function verdict(b, maintenant = Date.now()) {
  if (!b || !b.enService) return { enService: false, ok: true, detail: 'dossier des robots pas en service' };
  const quand = Date.parse(b.quand), retard = Date.parse(b.retardDepuis || '');
  if (!Number.isFinite(quand)) return { enService: true, ok: false, detail: 'bilan des robots du PC illisible' };
  if (maintenant - quand > SILENCE_MS) return { enService: true, ok: false, detail: `pas passés depuis le ${jour(quand)} (PC éteint ou tâche arrêtée)` };
  const suit = !!b.version && b.version === b.enLigne && !b.erreur;
  if (suit) return { enService: true, ok: true, detail: 'à jour' };
  if (Number.isFinite(retard) && maintenant - retard <= RETARD_MS) return { enService: true, ok: true, detail: 'en retard depuis moins de 20 h' };
  return { enService: true, ok: false, detail: `en retard sur la version en ligne${Number.isFinite(retard) ? ` depuis le ${jour(retard)}` : ''}` };
}

/** @param {{ lire?: () => Promise<any>, alerte?: Function, retabli?: Function, maintenant?: number }} [deps] */
export async function robotsPcServeur(deps = {}) {
  const lire = deps.lire || (async () => {
    const at = await (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access');
    if (!at) throw new Error('connexion OneDrive indisponible');
    return (await import('./_jsonsur.js')).lireJsonStrict(at, FICHIER);
  });
  const g = await import('./_garde.js'), b = await lire(), v = verdict(b, deps.maintenant);
  // remis hors service exprès (bilan présent) : alerte ouverte fermée ; bilan absent : on ne sait pas, rien n'est fermé
  if (v.enService || (b && b.enService === false)) await (v.ok ? (deps.retabli || g.retabli)({ robot: ROBOT }) : (deps.alerte || g.alerte)({ robot: ROBOT, lien: '', detail: v.detail }));
  return { ok: true, robots: v };
}
