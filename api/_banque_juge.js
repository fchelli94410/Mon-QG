// La banque juge (05/12/2026, lot 1 de l'étape 6, exigence COL5 ; docs/SPECIFICATIONS-COMPTA.md).
// Chaque débit des relevés pointés (robot lmnp-pointage : comptes LMNP, perso et sociétés) doit avoir un statut :
// justifié (papier trouvé), décidé (Franck a dit ce que c'est), sans facture (règle connue) ou à justifier.
// Un « à justifier » de plus de 45 jours, un débit sans statut connu ou à date illisible bloque la feuille de contrôle.
// Règle pure, sans réseau (tests/banque-juge.test.js).

export const DELAI_JUSTIFIER = 45;
export const STATUTS_BANQUE = new Set(['justifié', 'décidé', 'sans facture', 'à justifier']);

const JOUR = 86400000;
const resume = (l) => ({ cle: l.cle, compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, statut: l.statut });

// Papier ou décision (V3 du 06/12) : « justifié » n'est accepté qu'avec un papier (justif, justifs) ou une décision de Franck
// datée (decide_le + raison ou decision) ; sinon la ligne est comptée « à justifier » (statut posé à la main, sans source).
const aPapier = (l) => !!String(l.justif || '').trim() || (Array.isArray(l.justifs) && l.justifs.some((j) => String(j || '').trim()));
const aDecision = (l) => !!String(l.decide_le || '').trim() && !!String(l.raison || l.decision || '').trim();

// lignes : lignes du pointage ; maintenant : instant de référence (ms). Les crédits (sens 'credit') ne sont pas jugés.
// attendue : une banque qui DOIT avoir des débits (relevés pointés) : aucune ligne lue = « contrôle impossible », jamais vert.
/** @param {any[]|null|undefined} lignes @param {number} [maintenant] @param {{ attendue?: boolean }} [o] */
export function jugerBanque(lignes, maintenant = Date.now(), { attendue = false } = {}) {
  const parStatut = { 'justifié': 0, 'décidé': 0, 'sans facture': 0, 'à justifier': 0 };
  const enRetard = [], sansStatut = [], sansPapier = [];
  let total = 0;
  for (const l of lignes || []) {
    if (!l || l.sens === 'credit') continue;
    total++;
    if (!STATUTS_BANQUE.has(l.statut)) { sansStatut.push(resume(l)); continue; }
    const statut = l.statut === 'justifié' && !aPapier(l) && !aDecision(l) ? 'à justifier' : l.statut;
    if (statut !== l.statut) sansPapier.push(resume(l));
    parStatut[statut]++;
    if (statut !== 'à justifier') continue;
    const t = Date.parse(String(l.date || '') + 'T12:00:00Z');
    if (Number.isNaN(t) || (maintenant - t) / JOUR > DELAI_JUSTIFIER + 0.5) enRetard.push(resume(l));
  }
  if (attendue && !total) return { total, parStatut, enRetard, sansStatut, sansPapier, etat: 'contrôle impossible', raison: 'aucun débit lu sur une banque attendue (relevé vide ou non lu)', bloquant: true };
  const bloquant = enRetard.length > 0 || sansStatut.length > 0;
  return { total, parStatut, enRetard, sansStatut, sansPapier, etat: bloquant ? 'bloquant' : 'ok', bloquant };
}
