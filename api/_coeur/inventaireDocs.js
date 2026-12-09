// DON2 (cahier des charges agenda, donnée D2 ; spec § 4.3 ; spec technique § 4 ; décision C82) : l'inventaire des documents est
// refait chaque nuit par le robot du PC (pc/ranger.mjs, hors périmètre, seulement lu) dans le fichier OneDrive
// « <dossier claude>/Ranger/Inventaire des documents.csv ». Le serveur ne lit que la DATE de ce fichier (Microsoft Graph).
// Plus de 48 h (PC éteint), date illisible (fichier absent, OneDrive à reconnecter) ou dans le futur de plus d'1 h = périmé :
//   - REL1 (api/_fermeture.js) ne prend aucune décision sur « pas de document trouvé » (une attente n'est jamais fermée ni
//     changée en « à envoyer » parce qu'un document n'a pas été vu) ;
//   - brouillons de relance (passage seul, bouton, « Non ») et questions de doute portent « Documents non vérifiés depuis … » ;
//   - inventaire introuvable = panne D2 dite dans le bilan et au journal, une fois par jour au plus (DON1), jamais en silence.
// Âge inconnu = périmé (le plus sûr : jamais une décision sur un inventaire qu'on n'a pas pu dater).
// Test : tests/inventaire-docs.test.js.
import { dossierProfil } from '../_config.js';

export const SEUIL_HEURES = 48;
export const AVANCE_MAX_MS = 3600000; // une date de plus d'1 h dans le futur = horloge fausse = inconnue
export const FICHIER_INVENTAIRE = 'Ranger/Inventaire des documents.csv'; // nom écrit par pc/ranger.mjs (fonction inventaire)
export const PANNE_D2 = 'Inventaire des documents introuvable : documents non vérifiés.';
export const PANNE_D2_ILLISIBLE = 'Inventaire des documents illisible ou à dater : documents non vérifiés.';
export const cheminInventaire = () => [dossierProfil('claude'), FICHIER_INVENTAIRE].filter(Boolean).join('/');

const instant = (d) => { const s = String(d || ''); const t = Date.parse(/^\d{4}-\d\d-\d\d$/.test(s) ? s + 'T12:00:00Z' : s); return Number.isFinite(t) ? t : null; };
const jjmm = (d) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit' }).format(new Date(/** @type {number} */ (instant(d))));

// MOYEN 2 (relecture) : la mention des questions est calculée à l'affichage (état lu une fois par vue), jamais figée.
// Relecture 3 (M2) : l'inventaire change une fois par nuit → état gardé 10 min en mémoire du processus (1 min s'il est illisible) ;
// les vues ne réattendent pas Graph à chaque geste. lire remplaçable (tests).
export const CACHE_MS = 10 * 60000, CACHE_PANNE_MS = 60000;
/** @type {{ p: Promise<any>, exp: number } | null} */
let cache = null;
export const oublierCache = () => { cache = null; };
/** @param {{ lire?: Function }} [o] @returns {Promise<any>} */
export function etatEnCache({ lire = lireEtatDocuments } = {}) {
  if (cache && cache.exp > Date.now()) return cache.p;
  const p = Promise.resolve().then(() => lire()).catch(() => etatDocuments(null));
  const c = { p, exp: Date.now() + CACHE_MS };
  cache = c;
  p.then((e) => { if (cache === c && !(e && e.du)) c.exp = Date.now() + CACHE_PANNE_MS; });
  return p;
}

/** Vue : état des documents seulement si une question cite un document (fermer_relance), sinon null (rien lu).
 * @param {any[]} questions @param {{ lire?: Function }} [o] */
export async function documentsPourVue(questions, { lire = () => etatEnCache() } = {}) {
  if (!(questions || []).some((q) => q && q.action && q.action.type === 'fermer_relance')) return null;
  return lire().catch(() => etatDocuments(null));
}

/** État des documents. inventaireDu = date du fichier d'inventaire (ISO ou AAAA-MM-JJ), null = inconnue ; maintenant idem.
 * @param {string|null|undefined} inventaireDu @param {string} [maintenant]
 * @returns {{ perime: boolean, du: string|null, texte: string|null }} */
export function etatDocuments(inventaireDu, maintenant = new Date().toISOString()) {
  const de = instant(inventaireDu), a = instant(maintenant) ?? Date.now();
  if (de === null || de - a > AVANCE_MAX_MS) return { perime: true, du: null, texte: 'Documents non vérifiés depuis une date inconnue' };
  if ((a - de) / 3600000 > SEUIL_HEURES) return { perime: true, du: String(inventaireDu), texte: `Documents non vérifiés depuis le ${jjmm(inventaireDu)}` };
  return { perime: false, du: String(inventaireDu), texte: null };
}

// Délai : un vrai minuteur (pas unref), toujours effacé, pour qu'une attente ne coupe jamais le processus.
/** @template T @param {(signal: AbortSignal) => Promise<T>} faire @param {number} ms @returns {Promise<T|null>} */
export async function avecDelai(faire, ms) {
  const ctl = new AbortController();
  let minuteur;
  const fin = new Promise((ok) => { minuteur = setTimeout(() => { ctl.abort(); ok(null); }, ms); });
  try { return await Promise.race([Promise.resolve().then(() => faire(ctl.signal)).catch(() => null), fin]); } finally { clearTimeout(minuteur); }
}

/** Date du fichier d'inventaire et cause si elle manque : 'introuvable' (404) ou 'illisible' (autre). Jamais d'exception.
 * @param {string|null} at jeton Microsoft @param {{ fetcher?: Function, delaiMs?: number }} [o]
 * @returns {Promise<{ du: string|null, cause: string|null }>} */
export async function lireDateInventaire(at, { fetcher = fetch, delaiMs = 5000 } = {}) {
  if (!at || !dossierProfil('claude')) return { du: null, cause: 'illisible' };
  const url = `https://graph.microsoft.com/v1.0/me/drive/root:/${cheminInventaire().split('/').map(encodeURIComponent).join('/')}?$select=lastModifiedDateTime`;
  const x = await avecDelai(async (signal) => {
    const r = await fetcher(url, { headers: { Authorization: 'Bearer ' + at }, signal });
    if (!r || !r.ok) return { du: null, cause: r && r.status === 404 ? 'introuvable' : 'illisible' };
    const j = await r.json();
    return j && instant(j.lastModifiedDateTime) !== null ? { du: String(j.lastModifiedDateTime), cause: null } : { du: null, cause: 'illisible' };
  }, Math.max(1, delaiMs));
  return x || { du: null, cause: 'illisible' };
}
/** Date seule (null si illisible). @param {string|null} at @param {{ fetcher?: Function, delaiMs?: number }} [o] */
export const dateInventaire = async (at, o) => (await lireDateInventaire(at, o)).du;

/** Lit la date une seule fois et rend l'état ; le geste entier (jeton + Graph) tient en delaiMs (5 s), sinon date inconnue.
 * lireJeton / lireDate remplaçables (tests ; lireDate rend une date, ou { du, cause }).
 * @param {{ maintenant?: string, lireJeton?: Function, lireDate?: Function, delaiMs?: number }} [o] */
export async function lireEtatDocuments({ maintenant = new Date().toISOString(), lireJeton, lireDate = lireDateInventaire, delaiMs = 5000 } = {}) {
  const jeton = lireJeton || (async () => (await import('../_tri.js')).jetonServeur('Files.ReadWrite offline_access'));
  const limite = Date.now() + delaiMs;
  const lu = await avecDelai(async () => {
    const at = await jeton();
    const x = await lireDate(at || null, { delaiMs: limite - Date.now() });
    return x && typeof x === 'object' ? x : { du: x || null, cause: x ? null : 'illisible' };
  }, delaiMs);
  const { du, cause } = lu || { du: null, cause: 'illisible' };
  const etat = etatDocuments(du, maintenant);
  return { ...etat, lu: du, cause: du && !etat.du ? 'a_dater' : cause };
}

/** @type {string|null} */
let panneDitLe = null;
export const oublierPanne = () => { panneDitLe = null; };
/** F4 / DON1 : inventaire sans date lisible = panne D2 dans le bilan ; une ligne au journal une fois par jour au plus
 * (jour gardé dans la base, et en mémoire du processus quand il n'y a pas de cœur).
 * @param {any} base @param {{ du: string|null, cause?: string|null }} etat @param {{ jour: string, noter?: Function }} o
 * @returns {Promise<{ source: string, texte: string } | null>} */
export async function panneInventaire(base, etat, { jour, noter }) {
  if (etat.du) return null;
  const texte = etat.cause === 'introuvable' ? PANNE_D2 : PANNE_D2_ILLISIBLE;
  const panne = { source: 'D2', texte };
  const deja = panneDitLe === jour || (base ? ((await base.etats('documents:panne').catch(() => ({})))[''] || {}).jour === jour : false);
  if (deja) return panne;
  panneDitLe = jour;
  console.warn('DON2 :', texte);
  if (base) await base.etatEcrire('documents:panne', { jour }).catch(() => {});
  const ecrire = noter || (await import('./guichetProd.js')).noterJournal;
  await ecrire({ type: 'Activité', titre: 'Panne : ' + texte, resume: `Fichier « ${FICHIER_INVENTAIRE} » illisible ou sans date : aucune attente fermée sur « pas de document », brouillons marqués « Documents non vérifiés ».` }).catch(() => {});
  return panne;
}
