// DON2 (cahier des charges agenda, donnée D2 ; spec § 4.3 ; spec technique § 4) : l'inventaire des documents est refait chaque
// nuit par le robot du PC (pc/ranger.mjs, hors périmètre, seulement lu) dans le fichier OneDrive
// « <dossier claude>/Ranger/Inventaire des documents.csv ». Le serveur ne lit que la DATE de ce fichier (Microsoft Graph).
// Plus de 48 h (PC éteint), ou date illisible (fichier absent, Outlook/OneDrive à reconnecter) = inventaire périmé :
//   - REL1 (api/_fermeture.js) ne prend aucune décision sur « pas de document trouvé » (une attente n'est jamais fermée ni
//     changée en « à envoyer » parce qu'un document n'a pas été vu) ;
//   - le brouillon de relance est quand même préparé le jour dû, avec « Documents non vérifiés depuis le … » (REL6, T5).
// Âge inconnu = périmé (le plus sûr : jamais une décision sur un inventaire qu'on n'a pas pu dater).
// Test : tests/inventaire-docs.test.js.
import { dossierProfil } from '../_config.js';

export const SEUIL_HEURES = 48;
export const FICHIER_INVENTAIRE = 'Ranger/Inventaire des documents.csv'; // nom écrit par pc/ranger.mjs (fonction inventaire)
export const cheminInventaire = () => [dossierProfil('claude'), FICHIER_INVENTAIRE].filter(Boolean).join('/');

const instant = (d) => { const s = String(d || ''); const t = Date.parse(/^\d{4}-\d\d-\d\d$/.test(s) ? s + 'T12:00:00Z' : s); return Number.isFinite(t) ? t : null; };
const jjmm = (d) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit' }).format(new Date(/** @type {number} */ (instant(d))));

/** État des documents. inventaireDu = date du fichier d'inventaire (ISO ou AAAA-MM-JJ), null = inconnue ; maintenant idem.
 * @param {string|null|undefined} inventaireDu @param {string} [maintenant]
 * @returns {{ perime: boolean, du: string|null, texte: string|null }} */
export function etatDocuments(inventaireDu, maintenant = new Date().toISOString()) {
  const de = instant(inventaireDu), a = instant(maintenant) ?? Date.now();
  if (de === null) return { perime: true, du: null, texte: 'Documents non vérifiés depuis une date inconnue' };
  if ((a - de) / 3600000 > SEUIL_HEURES) return { perime: true, du: String(inventaireDu), texte: `Documents non vérifiés depuis le ${jjmm(inventaireDu)}` };
  return { perime: false, du: String(inventaireDu), texte: null };
}

/** Date (lastModifiedDateTime) du fichier d'inventaire, ou null si illisible (jamais d'exception).
 * @param {string|null} at jeton Microsoft @param {{ fetcher?: Function, delaiMs?: number }} [o] */
export async function dateInventaire(at, { fetcher = fetch, delaiMs = 5000 } = {}) {
  if (!at || !dossierProfil('claude')) return null;
  const url = `https://graph.microsoft.com/v1.0/me/drive/root:/${cheminInventaire().split('/').map(encodeURIComponent).join('/')}?$select=lastModifiedDateTime`;
  try {
    const r = await fetcher(url, { headers: { Authorization: 'Bearer ' + at }, signal: AbortSignal.timeout(delaiMs) });
    if (!r || !r.ok) return null;
    const j = await r.json();
    return j && instant(j.lastModifiedDateTime) !== null ? String(j.lastModifiedDateTime) : null;
  } catch { return null; }
}
