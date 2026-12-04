// Texte des scans du portable dans la mémoire de Mon QG (04/12/2026, demande de Franck : « oui fais-le »).
// Avant : l'index des documents (OCR Windows, chaque nuit, C:\Users\fchelli\IndexDocs\index.db) n'était cherchable
// que sur le portable. Maintenant : le portable dépose chaque nuit le texte des scans dans OneDrive
// (« 00 - Claude/Index documents/vers-qg/lot-….json », écrit par pc/scans-vers-qg.py), et la synchro de la mémoire
// le recopie dans la ligne du fichier (qg_memoire, id « fichier:… »). Résultat : un mot écrit DANS un scan
// (n° de contrat, nom, montant) est trouvé par memoire / chercher_document depuis le fixe, l'iPhone ou Claude.
// Rien n'est jamais supprimé : un lot lu est seulement renommé « fait - … ».

export const DOSSIER_LOTS = '00 - Claude/Index documents/vers-qg';
export const PREFIXE_FAIT = 'fait - ';
export const TEXTE_MAX = 20000; // assez pour un contrat de 10 pages ; la recherche ne lit que les 4 000 premiers caractères pour l'extrait
const G = 'https://graph.microsoft.com/v1.0';
const FIN_FICHIER = 'fichies'; // même borne que api/_souvenirs.js (tranche des ids « fichier:… »)

const plat = (s) => String(s || '').replace(/\u0000/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
const couper = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/**
 * Lot déposé par le portable → éléments propres (chemin OneDrive coupé en dossier + nom, texte nettoyé).
 * Un élément sans chemin, hors OneDrive (« C:\… ») ou presque sans texte est ignoré.
 * @param {any} lot @returns {{ dossier: string, nom: string, texte: string }[]}
 */
export function elementsDuLot(lot) {
  const l = Array.isArray(lot) ? lot : (lot && Array.isArray(lot.elements) ? lot.elements : []);
  const out = [];
  for (const x of l) {
    const chemin = String((x && x.chemin) || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!chemin || /^[A-Za-z]:/.test(chemin) || chemin.includes('..')) continue;
    const texte = plat(x.texte);
    if (texte.replace(/\s/g, '').length < 20) continue;
    const i = chemin.lastIndexOf('/');
    out.push({ dossier: i < 0 ? '' : chemin.slice(0, i), nom: i < 0 ? chemin : chemin.slice(i + 1), texte });
  }
  return out;
}

/**
 * Ligne mise à jour pour la mémoire : on garde le chemin en tête du texte (comme ligneFichier) et on ajoute le texte lu.
 * Seules les colonnes id, texte et meta sont écrites : titre, lien, date restent ceux de la synchro OneDrive.
 * @param {{ id: string, meta?: any }} ligne @param {{ dossier: string, nom: string, texte: string }} el @param {string} jour
 */
export function ligneScan(ligne, el, jour) {
  const chemin = (el.dossier ? el.dossier + '/' : '') + el.nom;
  return { id: ligne.id, texte: couper(chemin + '\n' + el.texte, TEXTE_MAX), meta: { ...(ligne.meta || {}), ocr: jour } };
}

const chem = (p) => p.split('/').map(encodeURIComponent).join('/');

/**
 * Lit les lots déposés, recopie chaque texte dans la ligne du fichier, renomme le lot « fait - … ».
 * @param {{ at: string, fin: number, lire: (path: string, opts?: any) => Promise<any>, ecrire: (l: any[]) => Promise<number>, jour?: string }} o
 */
export async function importerScans({ at, fin, lire, ecrire, jour = new Date().toISOString().slice(0, 10) }) {
  const h = { Authorization: 'Bearer ' + at };
  const r = await fetch(`${G}/me/drive/root:/${chem(DOSSIER_LOTS)}:/children?$select=id,name,file&$top=200`, { headers: h });
  if (r.status === 404) return { lots: 0 }; // le portable n'a encore rien déposé
  if (!r.ok) throw new Error('lots des scans illisibles (' + r.status + ')');
  const lots = ((await r.json()).value || []).filter((f) => f.file && /^lot-.*\.json$/i.test(f.name)).sort((a, b) => a.name.localeCompare(b.name));
  const st = { lots: 0, textes: 0, sans_fichier: 0 };
  for (const f of lots) {
    if (Date.now() > fin - 3000) { st.suite = true; break; }
    const c = await fetch(`${G}/me/drive/items/${f.id}/content`, { headers: h });
    if (!c.ok) { st.erreur = f.name + ' illisible (' + c.status + ')'; continue; }
    let lot;
    try { lot = JSON.parse(await c.text()); } catch { st.erreur = f.name + ' : pas du JSON'; lot = []; }
    const lignes = [];
    for (const el of elementsDuLot(lot)) {
      if (Date.now() > fin - 2000) break;
      const q = `qg_memoire?select=id,meta&source=eq.document&id=gte.fichier:&id=lt.${FIN_FICHIER}&titre=eq.${encodeURIComponent(el.nom)}&meta->>dossier=eq.${encodeURIComponent(el.dossier)}&limit=1`;
      const t = await lire(q).catch(() => null);
      if (t && t[0]) lignes.push(ligneScan(t[0], el, jour)); else st.sans_fichier++;
    }
    if (Date.now() > fin - 2000) { st.suite = true; break; } // lot pas fini : relu en entier au prochain passage (écriture sans doublon)
    if (lignes.length) st.textes += await ecrire(lignes);
    await fetch(`${G}/me/drive/items/${f.id}`, { method: 'PATCH', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: PREFIXE_FAIT + f.name }) });
    st.lots++;
  }
  return st;
}

/** Étape de la synchro OneDrive (api/_souvenirs.js) : ne la fait jamais échouer. Renvoie true s'il reste des lots. */
export async function etapeScans({ stats, ...o }) {
  try { stats.scans = await importerScans(/** @type {any} */ (o)); return !!stats.scans.suite; }
  catch (e) { stats.scans_erreur = String((e && e.message) || e).slice(0, 200); return false; }
}
