// Pointage bancaire LMNP, D101 (13/12/2026) : règles d'expert-comptable pour fermer les dépenses « à justifier ».
// Ici : le montant LU dans la fiche d'un papier (qg_pieces, api/_pieces.js), utilisé quand le nom du papier n'en porte pas
// (appel de copro « Appel provisions T1 2026 - L'ADB », avis d'échéance AXA, facture Orange…). Règle pure, sans réseau.
// Seulement les fiches sûres : confiance 0,9 au moins, aucune erreur, montant positif, fichier pas changé depuis la lecture
// (même règle que api/_pieces.js › aRelire). Un nom qui porte déjà un montant garde le sien (le nom passe avant la fiche).
import { aRelire } from '../api/_pieces.js';

export const CONFIANCE_MONTANT_LU = 0.9;
const montantDansNom = (nom) => /\d[,.]\d{2}\s*(€|EUR)/i.test(nom);

/**
 * @param {{ id: string, chemin: string, modifie?: string }[]} fichiers papiers LMNP (chemin = celui des justificatifs du pointage)
 * @param {Map<string, any>} fiches fiches qg_pieces par id OneDrive
 * @returns {Record<string, number>} chemin → montant lu en euros
 */
export function montantsDesFiches(fichiers, fiches) {
  const out = /** @type {Record<string, number>} */ ({});
  for (const f of fichiers || []) {
    const x = fiches && fiches.get(f.id);
    if (!x || x.erreur || montantDansNom(f.chemin) || /\bavoir\b|contrat|[ée]ch[ée]ancier|relev[ée]|attestation|devis/i.test(f.chemin)) continue; // relecture D101 (F10) : montant d'un contrat ou d'un relevé jamais pris pour un paiement
    const c = Math.round(Number(x.montant_centimes));
    if (!Number.isFinite(c) || c <= 0 || !(Number(x.confiance) >= CONFIANCE_MONTANT_LU)) continue;
    if (x.source !== 'franck' && aRelire(x, f)) continue;
    out[f.chemin] = c / 100;
  }
  return out;
}
