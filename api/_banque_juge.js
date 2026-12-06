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
/** Statut retenu pour une ligne : « justifié » sans papier ni décision datée = « à justifier ». Les compteurs (aJustifier,
 *  parMois) passent par ici pour dire la même chose que jugerBanque. @param {any} l */
export const statutJuge = (l) => (l && l.statut === 'justifié' && !aPapier(l) && !aDecision(l) ? 'à justifier' : l && l.statut);

// Relevés attendus (V2/V3, relecture du 06/12) : le relevé d'un mois sort au début du mois suivant ; un mois n'est attendu
// qu'à partir du DELAI_RELEVE (10) du mois suivant (même idée que PayPal, demandé après sa date de sortie). En janvier, rien
// de l'année en cours n'est attendu : jamais rouge pour un relevé qui n'existe pas encore.
export const DELAI_RELEVE = 10;
const moisIso = (a, m) => `${a}-${String(m).padStart(2, '0')}`;
/** Mois AAAA-MM de l'année an dont le relevé devrait être sorti à la date maintenant. @param {number|string} an @param {number} maintenant */
export function moisAttendus(an, maintenant) {
  const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(maintenant));
  const out = [];
  for (let m = 1; m <= 12; m++) {
    const [a2, m2] = m === 12 ? [Number(an) + 1, 1] : [Number(an), m + 1];
    if (auj >= `${moisIso(a2, m2)}-${String(DELAI_RELEVE).padStart(2, '0')}`) out.push(moisIso(an, m));
  }
  return out;
}
/** Mois touchés par des périodes de relevés lus ({ du, au } AAAA-MM-JJ). @param {{ du?: string, au?: string }[]} couverture */
export function moisCouverts(couverture) {
  const out = new Set();
  for (const c of couverture || []) {
    if (!c || !/^\d{4}-\d\d/.test(String(c.du || '')) || !/^\d{4}-\d\d/.test(String(c.au || ''))) continue;
    let [a, m] = String(c.du).slice(0, 7).split('-').map(Number);
    const fin = String(c.au).slice(0, 7);
    for (let i = 0; i < 400 && moisIso(a, m) <= fin; i++) { out.add(moisIso(a, m)); if (++m > 12) { m = 1; a++; } }
  }
  return out;
}
/** Couverture déduite des lignes lues sur les relevés (débits ET crédits, tout statut) : chaque ligne datée couvre son mois. @param {any[]|null|undefined} lignes */
export const couvertureDesLignes = (lignes) => (lignes || []).filter((l) => l && /^\d{4}-\d\d-\d\d/.test(String(l.date || ''))).map((l) => ({ du: l.date, au: l.date }));

// lignes : lignes du pointage ; maintenant : instant de référence (ms). Les crédits (sens 'credit') ne sont pas jugés.
// attendue : la banque DOIT avoir des relevés : un mois attendu (moisAttendus) sans aucun relevé lu = « contrôle impossible »,
// jamais vert. couverture : périodes des relevés lus ({ du, au }) ; absente = déduite des lignes (débits et crédits).
/** @param {any[]|null|undefined} lignes @param {number} [maintenant] @param {{ attendue?: boolean, an?: number|string|null, couverture?: { du?: string, au?: string }[]|null }} [o] */
export function jugerBanque(lignes, maintenant = Date.now(), { attendue = false, an = null, couverture = null } = {}) {
  const parStatut = { 'justifié': 0, 'décidé': 0, 'sans facture': 0, 'à justifier': 0 };
  const enRetard = [], sansStatut = [], sansPapier = [];
  let total = 0;
  for (const l of lignes || []) {
    if (!l || l.sens === 'credit') continue;
    total++;
    if (!STATUTS_BANQUE.has(l.statut)) { sansStatut.push(resume(l)); continue; }
    const statut = statutJuge(l);
    if (statut !== l.statut) sansPapier.push(resume(l));
    parStatut[statut]++;
    if (statut !== 'à justifier') continue;
    const t = Date.parse(String(l.date || '') + 'T12:00:00Z');
    if (Number.isNaN(t) || (maintenant - t) / JOUR > DELAI_JUSTIFIER + 0.5) enRetard.push(resume(l));
  }
  const base = { total, parStatut, enRetard, sansStatut, sansPapier };
  if (attendue) {
    const annee = an != null ? Number(an) : Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric' }).format(new Date(maintenant)));
    const couverts = moisCouverts(couverture || couvertureDesLignes(lignes));
    const moisManquants = moisAttendus(annee, maintenant).filter((m) => !couverts.has(m));
    if (moisManquants.length) return { ...base, moisManquants, etat: 'contrôle impossible', raison: `aucun relevé lu pour ${moisManquants.join(', ')} (relevé attendu, non lu ou vide)`, bloquant: true };
  }
  const bloquant = enRetard.length > 0 || sansStatut.length > 0;
  return { ...base, ...(attendue ? { moisManquants: [] } : {}), etat: bloquant ? 'bloquant' : 'ok', bloquant };
}
