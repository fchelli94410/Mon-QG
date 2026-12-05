// La banque juge (05/12/2026, lot 1 de l'étape 6, exigence COL5 ; docs/SPECIFICATIONS-COMPTA.md).
// Chaque débit des relevés pointés (robot lmnp-pointage : comptes LMNP, perso et sociétés) doit avoir un statut :
// justifié (papier trouvé), décidé (Franck a dit ce que c'est), sans facture (règle connue) ou à justifier.
// Un « à justifier » de plus de 45 jours, un débit sans statut connu ou à date illisible bloque la feuille de contrôle.
// Règle pure, sans réseau (tests/banque-juge.test.js).

export const DELAI_JUSTIFIER = 45;
export const STATUTS_BANQUE = new Set(['justifié', 'décidé', 'sans facture', 'à justifier']);

const JOUR = 86400000;
const resume = (l) => ({ cle: l.cle, compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, statut: l.statut });

// lignes : lignes du pointage ; maintenant : instant de référence (ms). Les crédits (sens 'credit') ne sont pas jugés.
export function jugerBanque(lignes, maintenant = Date.now()) {
  const parStatut = { 'justifié': 0, 'décidé': 0, 'sans facture': 0, 'à justifier': 0 };
  const enRetard = [], sansStatut = [];
  let total = 0;
  for (const l of lignes || []) {
    if (!l || l.sens === 'credit') continue;
    total++;
    if (!STATUTS_BANQUE.has(l.statut)) { sansStatut.push(resume(l)); continue; }
    parStatut[l.statut]++;
    if (l.statut !== 'à justifier') continue;
    const t = Date.parse(String(l.date || '') + 'T12:00:00Z');
    if (Number.isNaN(t) || (maintenant - t) / JOUR > DELAI_JUSTIFIER + 0.5) enRetard.push(resume(l));
  }
  return { total, parStatut, enRetard, sansStatut, bloquant: enRetard.length > 0 || sansStatut.length > 0 };
}
