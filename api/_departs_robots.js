// Robots programmés qui ne partent plus (22/12/2026, lot alertes-1) : un robot que GitHub ne lance plus ne peut pas prévenir
// lui-même. À chaque passage du tri (api/_orga_robots.js › surveillerRobots), un seul appel à GitHub lit les 100 derniers départs
// PROGRAMMÉS (jamais ceux lancés à la main) : plus rien depuis 30 h = alerte « <robot> : ne part plus », fermée quand il repart.
// Robots suivis et exceptions : config/organisation.json › departs, departs_exclus. La mémoire et la sauvegarde ont déjà leur suivi.
// Pas de marque gardée : ce qui est ouvert se lit dans le journal technique, donc une alerte ne peut pas rester orpheline.
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
/** @type {Record<string, { nom: string, depuis?: string }>} */
export const DEPARTS = (() => { try { return Object.fromEntries(Object.entries(req('../config/organisation.json').departs || {}).filter(([k]) => !k.startsWith('_'))); } catch { return {}; } })();
const H = 3600e3;
export const DEPART_MAX_MS = 30 * H; // robots quotidiens ou plus fréquents ; retards de GitHub vus : 40 min au plus
export const NEUF_MS = 48 * H; // robot ajouté depuis peu : pas encore d'horaire passé, pas d'alerte
export const ALERTES_PAR_PASSAGE = 3; // le tri n'attend pas : les autres, déjà rouges à l'écran, au passage suivant
export const ID = 'depart:', FIN = ' : ne part plus';
export const nomDepart = (/** @type {string} */ nom) => nom + FIN;
const court = (/** @type {number} */ t) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(t)).replace(/,? /, ' à ');

/**
 * État des départs : un seul appel. GitHub illisible, ou liste trop courte pour juger = « inconnu », jamais une fausse alerte.
 * @param {{ gh: (url: string) => Promise<any>, suivis?: Record<string, { nom: string, depuis?: string }>, maintenant?: number }} o
 * @returns {Promise<{ id: string, nom: string, etat: 'ok'|'rouge'|'inconnu', quand: string|null, detail?: string, arrete?: boolean }[]>}
 */
export async function lireDeparts({ gh, suivis = DEPARTS, maintenant = Date.now() }) {
  if (!Object.keys(suivis).length) return [];
  const lu = await Promise.resolve().then(() => gh('/actions/runs?event=schedule&per_page=100')).catch(() => null);
  const runs = lu && Array.isArray(lu.workflow_runs) ? lu.workflow_runs.map((/** @type {any} */ r) => ({ path: String((r && r.path) || '').split('@')[0], t: Date.parse(r && r.created_at) })).filter((/** @type {any} */ r) => r.path && Number.isFinite(r.t)) : null;
  // la liste remonte-t-elle assez loin pour dire « plus parti » ? (ou GitHub dit-il que c'est tout ce qu'il a ?)
  const couvre = !!runs && runs.length > 0 && (Number(lu.total_count) <= lu.workflow_runs.length || maintenant - Math.min(...runs.map((/** @type {any} */ r) => r.t)) > DEPART_MAX_MS);
  return Object.entries(suivis).map(([fichier, s]) => {
    const base = { id: ID + fichier, nom: nomDepart(s.nom) };
    if (!runs || !runs.length) return { ...base, etat: 'inconnu', quand: null, detail: 'GitHub ne répond pas' };
    const siens = runs.filter((/** @type {any} */ r) => r.path.endsWith('/' + fichier)).map((/** @type {any} */ r) => r.t);
    const t = siens.length ? Math.max(...siens) : null, quand = t === null ? null : new Date(t).toISOString();
    if (t !== null && maintenant - t <= DEPART_MAX_MS) return { ...base, etat: 'ok', quand };
    if (t === null && !couvre) return { ...base, etat: 'inconnu', quand, detail: 'liste des départs trop courte' };
    if (s.depuis && maintenant - Date.parse(s.depuis) < NEUF_MS) return { ...base, etat: 'ok', quand, detail: 'robot nouveau, pas encore parti' };
    return { ...base, etat: 'rouge', quand, arrete: true, detail: t === null ? 'aucun départ programmé vu depuis plus de 30 h' : `dernier départ programmé le ${court(t)}` };
  });
}

/**
 * Ouvre et ferme les alertes d'après le journal technique (lecture sans filet : illisible = rien n'est ouvert ni fermé). Une
 * alerte dont le robot n'est plus suivi se ferme aussi ; un état inconnu ne change rien.
 * @param {{ base: any, departs: { nom: string, etat: string, detail?: string }[], alerter: (o: any) => Promise<any>, retablir: (o: { robot: string }) => Promise<any> }} o
 */
export async function suivreDeparts({ base, departs, alerter, retablir }) {
  if (!departs.length) return; // réglages illisibles ou vides : ne rien fermer
  const ouvertes = (await (await import('./_coeur/technique.js')).pannesEcran(base)).map((p) => p.robot).filter((r) => r.endsWith(FIN));
  const sur = (/** @type {() => Promise<any>} */ f) => Promise.resolve().then(f).catch((e) => { console.warn('départs des robots', e && e.message); });
  for (const nom of ouvertes) {
    const d = departs.find((x) => x.nom === nom);
    if (!d || d.etat === 'ok') await sur(() => retablir({ robot: nom }));
  }
  const aDire = departs.filter((d) => d.etat === 'rouge' && !ouvertes.includes(d.nom)).slice(0, ALERTES_PAR_PASSAGE);
  const lien = 'https://github.com/' + (await import('./_config.js')).DEPOT + '/actions';
  for (const d of aDire) await sur(() => alerter({ robot: d.nom, detail: d.detail, lien }));
}
