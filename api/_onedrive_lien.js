// Lot onedrive-direct (22/12/2026) : lien temporaire OneDrive d'un fichier DÉJÀ contrôlé (dossier, motif, taille) par l'appelant.
// Le robot prend le fichier directement chez Microsoft : l'appli n'envoie plus son contenu (offre gratuite de Vercel : 10 Go par mois).
// Le lien vaut environ une heure pour ce seul fichier : jamais écrit en base, dans un journal ni dans un message d'erreur.
const GRAPH = 'https://graph.microsoft.com/v1.0/me/drive';

/** adresse de lecture de la fiche d'un fichier : entière pour un lien (le lien n'est pas demandé par $select, voir api/_pieces.js › lienLent)
 * @param {string} id @param {boolean} lien @param {string} champs */
export const urlFiche = (id, lien, champs) => `${GRAPH}/items/${encodeURIComponent(id)}${lien ? '' : `?$select=${champs}`}`;

/**
 * @param {string} at jeton OneDrive @param {string} id @param {any} [meta] fiche entière du fichier si l'appelant l'a déjà lue
 * @returns {Promise<{ lien: string, taille: number, quickXor: string | null }>}
 */
export async function lienFichier(at, id, meta) {
  const h = { Authorization: `Bearer ${at}` };
  let m = meta;
  if (!m) {
    const r = await fetch(urlFiche(id, true, ''), { headers: h });
    if (!r.ok) throw new Error(`OneDrive ${r.status} (fiche du fichier)`);
    m = await r.json();
  }
  if (!Number.isInteger(m.size) || m.size < 0) throw new Error('taille du fichier absente de la réponse OneDrive');
  let lien = m['@microsoft.graph.downloadUrl'];
  if (!lien) {
    // redirection de /content, sans la suivre : le jeton ne part jamais vers l'hôte du fichier
    const c = await fetch(`${GRAPH}/items/${encodeURIComponent(id)}/content`, { headers: h, redirect: 'manual' });
    try { await c.body?.cancel(); } catch { /* corps déjà fermé */ }
    lien = c.status >= 300 && c.status < 400 ? c.headers.get('location') : null;
  }
  if (typeof lien !== 'string' || !/^https:\/\//.test(lien)) throw new Error('pas de lien de téléchargement');
  const x = m.file && m.file.hashes && m.file.hashes.quickXorHash;
  return { lien, taille: m.size, quickXor: typeof x === 'string' && x ? x : null };
}
