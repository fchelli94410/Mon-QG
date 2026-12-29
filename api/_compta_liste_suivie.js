// Lot liste-suivie-1 (29/12/2026) : liste des papiers suivis (« pieces-liste:lmnp:<année> ») refaite par le robot « Classement » au
// début de son passage complet. Avant, seul le robot des fiches la refaisait : éteint, il la laissait figée, et noter_pieces refusait
// tout papier rangé depuis. Même source que lui (fichiersLMNP : une lecture ratée = erreur, jamais une liste partielle).
// Fichiers ajoutés ou mis à jour, jamais retirés ; aucune fiche ni aucun papier touché. Réponse : nombres et codes seulement.
import { isDeepStrictEqual } from 'node:util';
import { depotSupabase, SOURCES } from './_pieces.js';
import { porteEcriture } from './_porte.js';

const DOMAINE = 'lmnp';
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
/** champs rangés d'un fichier, les mêmes que fichiersSuivis (api/_pieces.js) @param {any} f */
const champs = ({ id, nom, dossier, modifie, taille, bien, partage }) => ({ id, nom, dossier, modifie, taille, bien, ...(partage ? { partage } : {}) });

/**
 * Ancienne liste et fichiers vus, réunis (pur) : l'ordre ancien est gardé, les nouveaux à la suite.
 * @param {any} ancienne @param {any[]} vus fichiers de la source, avec docs et biens
 */
export function reunirListe(ancienne, vus) {
  const a = ancienne || { fichiers: [], docs: {}, biens: [] };
  const neufs = new Map(vus.map((f) => [f.id, champs(f)])), connus = new Set(a.fichiers.map((/** @type {any} */ f) => f.id));
  let misAJour = 0, gardes = 0;
  const fichiers = a.fichiers.map((/** @type {any} */ f) => {
    const n = neufs.get(f.id);
    if (!n) { gardes++; return f; }
    // champs non définis retirés, comme la base les rend
    if (isDeepStrictEqual(JSON.parse(JSON.stringify(n)), f)) return f;
    misAJour++; return n;
  });
  const ajoutes = [...neufs.values()].filter((f) => !connus.has(f.id));
  /** @type {Record<string, any>} */ const docs = { ...a.docs };
  for (const f of vus) docs[f.bien] = f.docs;
  /** @type {any[]} */ const biens = vus[0].biens || [], ids = new Set(biens.map((b) => b.id));
  const valeur = { fichiers: [...fichiers, ...ajoutes], docs, biens: [...biens, ...a.biens.filter((/** @type {any} */ b) => !ids.has(b.id))] };
  return { valeur, ajoutes: ajoutes.length, misAJour, gardes };
}

/**
 * Op listesuivie. @param {any} at jeton OneDrive @param {number} an
 * @param {{ depot?: any, source?: (at: any, an: number) => Promise<any[]>, porte?: () => Promise<any> }} [o]
 */
export async function refaireListeSuivie(at, an, { depot = depotSupabase(), source = SOURCES[DOMAINE], porte = porteEcriture } = {}) {
  const non = (/** @type {string} */ code) => ({ ok: false, code });
  if (!Number.isInteger(an) || an < 2000 || an > 2100) return non('annee');
  const cle = `pieces-liste:${DOMAINE}:${an}`;
  /** @type {any} */ let lu;
  try { lu = await depot.etatLireMaj(cle); } catch { return non('lecture-ratee'); }
  const v = lu ? lu.valeur : null;
  if (lu && !(objet(v) && Array.isArray(v.fichiers) && v.fichiers.every((/** @type {any} */ f) => objet(f) && f.id) && objet(v.docs) && Array.isArray(v.biens))) return non('forme');
  /** @type {any[]} */ let vus;
  try { vus = await source(at, an); } catch { return non('onedrive'); }
  if (!Array.isArray(vus) || !vus.length || vus.some((f) => !f || !f.id)) return non('liste-vide');
  const { valeur, ajoutes, misAJour, gardes } = reunirListe(v, vus);
  const r = { ok: true, code: 'ok', suivis: valeur.fichiers.length, ajoutes, mis_a_jour: misAJour, gardes_non_vus: gardes };
  if (v && isDeepStrictEqual(JSON.parse(JSON.stringify(valeur)), v)) return r;
  try { await porte(); } catch { return non('sauvegarde'); }
  try { if (!(await depot.etatEcrireSi(cle, valeur, lu ? lu.maj : null))) return non('changee-entre-temps'); } catch { return non('ecriture-ratee'); }
  return r;
}
