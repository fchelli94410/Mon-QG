// Lot dette-carte-2 : lit en base ce qu'il faut pour juger la dette de carte au 31/12 (compta/preuves/dette-carte.js), en lecture
// seule. Une lecture ratée remonte à l'appelant. Pas encore branché : le journal de la location meublée l'appellera.
import { detteCarte, docsDetteCarte } from '../compta/preuves/dette-carte.js';

/**
 * @param {{ jeuActif: (robot: string, exercice: number) => Promise<{ cle: string, valeur: any } | null>, faitsDuDoc: (type: string, doc: string) => Promise<[string, any][]> }} faits
 * @param {number} an @param {{ maintenant?: Date, jeu?: string }} [o]
 */
export async function detteCarteDe(faits, an, { maintenant = new Date(), jeu = 'releves' } = {}) {
  const [clos, suivant] = await Promise.all([faits.jeuActif(jeu, an), faits.jeuActif(jeu, an + 1)]);
  /** @type {Map<string, [string, any][]>} */ const parDoc = new Map();
  for (const doc of docsDetteCarte(an, suivant && suivant.valeur)) {
    if (/^doc:[0-9a-f]{64}:[^:]+$/.test(doc)) parDoc.set(doc, await faits.faitsDuDoc('carte', doc));
  }
  return detteCarte(an, { clos: clos && clos.valeur, suivant: suivant && suivant.valeur, faits: parDoc, aujourdhui: maintenant.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }) });
}
