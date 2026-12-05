// 05/12/2026 (audit 8) : sources lues par chiffresLMNP sans échec silencieux.
// Avant : seule la base de « Données communes » était gardée ; « incomplet » (fichier en 503), « ignorees » (correction
// « 6.392 » écartée) et une exception du contrôle étaient jetés → coherence calculée sur les chiffres de départ, tout vert.
// Désormais chaque source non lue (ou corrigée de travers) remonte dans sourcesNonLues : fiable = false, bandeau orange.
import { lireCommun, controleCommun } from './_commun.js';
import { g, cheminApi } from './_jsonsur.js';

// Message lisible de l'état de la base commune (null si tout a été lu)
export function messageCommun(etat) {
  if (!etat) return null;
  const l = [];
  if (etat.incomplet) l.push('Base commune non lue (OneDrive ne répond pas) : contrôle fait sur les chiffres de départ');
  if ((etat.ignorees || []).length) l.push(`Correction de la base commune ignorée (montant illisible : ${etat.ignorees.map((i) => `« ${i.valeur} »`).join(', ')}) : chiffre de départ gardé`);
  if (etat.echec) l.push(`Contrôle avec la base commune en échec (${etat.echec}) : aucun chiffre commun vérifié`);
  return l.length ? l.join(' ; ') : null;
}

// Cohérence registre / base commune, avec l'état de lecture de la base. Une reconnexion OneDrive remonte telle quelle.
/** @returns {Promise<{ coherence: any[], sourceCommune?: any }>} */
export async function coherenceCommune(at, ch, an) {
  let lu;
  try { lu = await lireCommun(at); } catch (e) {
    if (e.reconnect) throw e;
    const etat = { echec: e.message };
    return { coherence: [], sourceCommune: { ...etat, message: messageCommun(etat) } };
  }
  let coherence = [], echec = null;
  try { coherence = controleCommun(ch, lu.base, an); } catch (e) { console.warn('commun', e.message); echec = e.message; }
  const etat = { ...(lu.incomplet ? { incomplet: true } : {}), ...((lu.ignorees || []).length ? { ignorees: lu.ignorees } : {}), ...(echec ? { echec } : {}) };
  return Object.keys(etat).length ? { coherence, sourceCommune: { ...etat, message: messageCommun(etat) } } : { coherence };
}

// Lecture d'un JSON facultatif : fichier absent (404) = null sans alerte ; OneDrive en panne = null AVEC alerte
// (avant : `.catch(() => null)` → panne prise pour « pas de fichier », contrôle sauté en silence).
/** @returns {Promise<{ v: any, alerte: string | null }>} */
export async function jsonFacultatif(at, chemin, nom) {
  try { return { v: await g(at, cheminApi(chemin) + ':/content'), alerte: null }; } catch (e) {
    if (e.reconnect) throw e;
    return { v: null, alerte: `${nom} non lu (${e.message}) : contrôle sauté` };
  }
}
