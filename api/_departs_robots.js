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
/** 22/12 (lot alertes-4) : robots arrêtés EXPRÈS (config/organisation.json › suspendus) : { le, jusqu_au, raison, robots }.
 * @typedef {{ le?: string, jusqu_au?: string, raison?: string, robots?: string[], noms?: Record<string, string> }} Suspension */
/** @type {Suspension} */
export const SUSPENDUS = (() => { try { return req('../config/organisation.json').suspendus || {}; } catch { return {}; } })();
/**
 * « suspendu exprès depuis le … » si ce robot est dans la liste, sinon null. Une suspension oubliée ne cache pas une panne : elle
 * finit à `jusqu_au`, et pour un robot dès qu'il est passé après `le`. Date ou raison absente = pas de suspension.
 * @param {string} fichier @param {number|null} passage dernier passage connu @param {number} [maintenant] @param {Suspension} [s]
 */
export function suspendu(fichier, passage, maintenant = Date.now(), s = SUSPENDUS) {
  const le = Date.parse(String(s.le)), fin = Date.parse(String(s.jusqu_au));
  if (!s.raison || !Array.isArray(s.robots) || !s.robots.includes(fichier)) return null;
  if (!(maintenant >= le && maintenant < fin) || (passage !== null && passage > le)) return null;
  return `suspendu exprès depuis le ${court(le)} : ${s.raison}`;
}
/**
 * Alerte d'un robot arrêté exprès, sans nouveau raté depuis l'arrêt : rend son fichier, sinon null (= une vraie panne). Le nom fixe
 * (avant « · ») est comparé tel quel à suspendus.noms ; date illisible = panne.
 * @param {string} nom nom de l'alerte @param {number} bouge dernier raté connu @param {number} [maintenant] @param {Suspension} [s]
 */
export function arreteExpres(nom, bouge, maintenant = Date.now(), s = SUSPENDUS) {
  const fixe = String(nom).split(' · ')[0], [fichier] = Object.entries(s.noms || {}).find(([, n]) => n === fixe) || [];
  return fichier && Number.isFinite(bouge) && suspendu(fichier, bouge, maintenant, s) ? fichier : null;
}
export const DEPART_MAX_MS = 30 * H; // robots quotidiens ou plus fréquents ; retards de GitHub vus : 40 min au plus
export const NEUF_MS = 48 * H; // robot ajouté depuis peu : pas encore d'horaire passé, pas d'alerte
export const ALERTES_PAR_PASSAGE = 3; // le tri n'attend pas : les autres, déjà rouges à l'écran, au passage suivant
export const ID = 'depart:', FIN = ' : ne part plus';
export const nomDepart = (/** @type {string} */ nom) => nom + FIN;
const court = (/** @type {number} */ t) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(t)).replace(/,? /, ' à ');

/**
 * Robots repassés depuis le début de la suspension : gardés dans robots:etat, parce que leur départ sort vite de la liste de GitHub
 * (100 derniers, tous robots confondus) et qu'une panne après la reprise redeviendrait « suspendu » (relecture alertes-4).
 * @param {{ le?: string, robots?: string[] } | null | undefined} avant marque gardée @param {[string, string|null][]} passages fichier et dernier passage
 * @param {Suspension} [s] @returns {{ le: string, robots: string[] }}
 */
export function robotsRepris(avant, passages, s = SUSPENDUS) {
  const le = String(s.le || ''), gardes = avant && avant.le === le && Array.isArray(avant.robots) ? avant.robots : [];
  return { le, robots: [...new Set([...gardes, ...passages.filter(([, q]) => q && Date.parse(q) > Date.parse(le)).map(([f]) => f)])] };
}

/**
 * État des départs : un seul appel. GitHub illisible, ou liste trop courte pour juger = « inconnu », jamais une fausse alerte.
 * @param {{ gh: (url: string) => Promise<any>, suivis?: Record<string, { nom: string, depuis?: string }>, maintenant?: number, suspendus?: Suspension }} o
 * @returns {Promise<{ id: string, nom: string, etat: 'ok'|'rouge'|'inconnu'|'suspendu', quand: string|null, detail?: string, arrete?: boolean }[]>}
 */
export async function lireDeparts({ gh, suivis = DEPARTS, maintenant = Date.now(), suspendus = SUSPENDUS }) {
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
    const arret = suspendu(fichier, t, maintenant, suspendus);
    if (arret) return { ...base, etat: 'suspendu', quand, detail: arret };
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
    if (!d || d.etat === 'ok' || d.etat === 'suspendu') await sur(() => retablir({ robot: nom }));
  }
  const aDire = departs.filter((d) => d.etat === 'rouge' && !ouvertes.includes(d.nom)).slice(0, ALERTES_PAR_PASSAGE);
  const lien = 'https://github.com/' + (await import('./_config.js')).DEPOT + '/actions';
  for (const d of aDire) await sur(() => alerter({ robot: d.nom, detail: d.detail, lien }));
}
