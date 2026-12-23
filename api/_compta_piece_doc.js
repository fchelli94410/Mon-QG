// Lot e48-carte-4 (fiche docs/lancements/LOT-e48-carte-4.json relue « pro ») : ouvrir la pièce d'une écriture de la carte
// « cases prouvées » (GET /api/compta-etat?s=<société>&an=<année de la liasse>&vue=piece-doc&doc=<clé doc:>). Lecture seule.
// Lien donné seulement pour un document cité par une écriture du journal actif de cette société et de cette année, dont la fiche
// existe ; identifiant OneDrive = sources[0] de la fiche (jamais composé) ; papier de locataire refusé sur nom ET dossier réels
// (lus par Graph dans le même appel) ; lien = webUrl https lu, sinon aucune redirection.
import { FORME } from './_faits.js';
import { docsDe } from '../compta/preuves/preuve-case.js';
import { estLocataire } from './_locataires.js';

const ID_ONEDRIVE = /^[A-Za-z0-9!_-]{1,80}$/;
/** @type {Record<string, [number, string]>} */
export const PHRASES_PIECE = {
  cle: [400, 'Adresse du document illisible.'],
  societe: [400, 'Cette carte n\'existe que pour les sociétés.'],
  non_cite: [404, 'Document non cité par les comptes de cette société pour cette année.'],
  sans_fiche: [404, 'Document pas encore lu : aucun lien à ouvrir.'],
  sans_id: [404, 'Lien du document non lu.'],
  supprime: [404, 'Le document n\'est plus à cet endroit dans OneDrive (déplacé, redéposé ou supprimé).'],
  protege: [403, 'Document protégé : papier de locataire.'],
  reconnecter: [503, 'OneDrive à reconnecter : le document ne peut pas être ouvert.'],
  onedrive: [503, 'OneDrive ne répond pas : réessaie dans une minute.'],
  base: [503, 'La base répond trop lentement : réessaie dans une minute.'],
};

/** @param {string} k @param {string} [detail] */
const refus = (k, detail = '') => ({ statut: PHRASES_PIECE[k][0], phrase: PHRASES_PIECE[k][1], code: k, detail });

/**
 * @param {{ s: string, an: number, doc: string }} q
 * @param {{ faits: any, lireCles: (c: string[]) => Promise<Map<string, any>>, estSociete: (s: string) => boolean, jeton: () => Promise<string | null>, fetch?: typeof fetch, delaiMs?: number }} d
 * @returns {Promise<{ url: string } | { statut: number, phrase: string, code: string, detail: string }>}
 */
export async function lienPieceDoc(q, d) {
  if (!d.estSociete(q.s)) return refus('societe');
  if (!Number.isInteger(q.an) || !FORME.doc.test(String(q.doc || ''))) return refus('cle');
  let journal, fiche;
  try {
    if (!d.faits) return refus('base', 'base des faits pas branchée');
    const jo = await d.faits.jeuActif(`journal-${q.s.toLowerCase()}`, q.an);
    journal = jo && jo.valeur;
    const cite = !!journal && Array.isArray(journal.ecritures) && journal.ecritures.some((/** @type {any} */ e) => (e.lignes || []).some((/** @type {any} */ l) => docsDe(l.preuve).includes(q.doc)));
    if (!cite) return refus('non_cite');
    fiche = (await d.lireCles([q.doc])).get(q.doc);
  } catch (x) { return refus('base', String((x && /** @type {any} */ (x).message) || x)); }
  if (!fiche) return refus('sans_fiche');
  const id = Array.isArray(fiche.sources) ? fiche.sources[0] : null;
  if (typeof id !== 'string' || !ID_ONEDRIVE.test(id)) return refus('sans_id');
  if (estLocataire({ nom: fiche.nom })) return refus('protege', 'nom de la fiche');
  let at;
  try { at = await d.jeton(); } catch (x) { return refus(x && /** @type {any} */ (x).reconnect ? 'reconnecter' : 'onedrive', String((x && /** @type {any} */ (x).message) || x)); }
  if (!at) return refus('reconnecter', 'jeton absent');
  let r, j;
  try {
    r = await (d.fetch || fetch)(`https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(id)}?$select=webUrl,name,parentReference`, { headers: { Authorization: 'Bearer ' + at }, signal: AbortSignal.timeout(d.delaiMs ?? 10000) });
    if (r.status === 404) return refus('supprime');
    if (r.status === 401 || r.status === 403) return refus('reconnecter', `Graph ${r.status}`);
    if (!r.ok) return refus('onedrive', `Graph ${r.status}`);
    j = await r.json();
  } catch (x) { return refus('onedrive', String((x && /** @type {any} */ (x).message) || x)); }
  // dossier réel décodé (Graph rend le chemin encodé) ; absent ou illisible = refus, jamais de lien
  let dossier = null;
  try { const p = j && j.parentReference && j.parentReference.path; if (typeof p === 'string' && p) dossier = decodeURIComponent(p).replace(/^\/drive\/root:\/?/, ''); } catch { dossier = null; }
  if (dossier === null || typeof (j && j.name) !== 'string') return refus('protege', 'dossier ou nom non lus');
  if (estLocataire({ nom: j.name, dossier })) return refus('protege', 'nom ou dossier de locataire');
  const url = j && typeof j.webUrl === 'string' ? j.webUrl : '';
  if (!/^https:\/\//.test(url)) return refus('sans_id', 'webUrl absent');
  return { url };
}

/** page d'erreur courte (le lien s'ouvre dans un nouvel onglet) @param {string} phrase */
export const pageErreur = (phrase) => `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Pièce</title><p style="font:18px system-ui;margin:24px">${String(phrase).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)}</p></html>`;
