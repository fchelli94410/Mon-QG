// Lot factures-etat-1 (28/12/2026), étape 77 : lit ce qui est déjà rangé (pièces, liens, banque, comptes rendus de gérant), demande la liste
// à compta/preuves/factures-etat.js et la range dans base-factures:<an>. Aucun document relu, aucune écriture comptable, aucune case.
// Appelé à la suite du journal LMNP (op journallmnp) : un échec ici ne change ni n'efface le journal ; l'ancienne liste reste avec sa date.
import { createRequire } from 'node:module';
import { LIBELLES_VENDEURS, faitsDe, piecesDeLAnnee } from './_compta_base.js';
import { lignesGerant } from './_compta_faits_gerants.js';
import { depotSupabase } from './_pieces.js';
import { facturesEtat } from '../compta/preuves/factures-etat.js';
import { net } from '../compta/preuves/joindre.js';

const req = createRequire(import.meta.url);
const SOURCES = /** @type {any[]} */ (req('../config/intermediaires.json').sources || []);
/** plateformes qui retiennent leur commission : premier mot de leur source, comme dettes-cloture.js */
export const PLATEFORMES = [...new Set(SOURCES.filter((s) => s.plateforme).map((s) => net(s.id).split(' ')[0]))];
/** biens confiés à un gérant (compte 467 de la source) ; une conciergerie envoie sa facture, elle n'est pas un gérant */
const GERANTS = SOURCES.filter((s) => s.faits && s.faits.bien && /^467\b/.test(String(s.compteIntermediaire)));
export const BIENS_GERES = [...new Set(GERANTS.map((s) => s.faits.bien))];
/** conciergeries et gérants : nom écrit par la config de leur paiement en banque */
export const INTERMEDIAIRES = SOURCES.filter((s) => !s.plateforme && s.banque && s.banque.libelle).map((s) => new RegExp(s.banque.libelle, 'i'));
export const CLE_FACTURES = (/** @type {number} */ an) => `base-factures:${an}`;

/** date (ou mois) de chaque dépense des comptes rendus, par fait @param {number[]} annees @param {any} faits */
async function datesDesGerants(annees, faits) {
  /** @type {Map<string, string|null>} */ const dates = new Map();
  if (faits) for (const a of annees) for (const s of GERANTS) for (const l of (await lignesGerant(s.id, a, faits)).lignes || []) if (l && l.fait) dates.set(l.fait, l.date || l.periode || null);
  return dates;
}

/**
 * @param {number} an @param {{ depot?: any, le?: string, attente?: number }} [d]
 * @returns {Promise<{ ok: boolean, code?: string, etats?: Record<string, number>, doublons?: number }>} codes et nombres seulement
 */
export async function rangerFacturesEtat(an, d = {}) {
  try {
    if (!Number.isInteger(an)) return { ok: false, code: 'annee' };
    const depot = d.depot || depotSupabase(), annees = [an, an + 1];
    const [liens, suite, ...banques] = await Promise.all([...annees.map((a) => depot.etatLire(`base-liens:${a}`)), ...[an - 1, ...annees].map((a) => depot.etatLire(`base-banque:${a}`))]);
    if (!liens) return { ok: false, code: 'liens-absents' };
    if (!banques[1]) return { ok: false, code: 'banque-absente' };
    const pieces = (await Promise.all(annees.map((a) => piecesDeLAnnee(depot, a)))).flat();
    const r = facturesEtat({ an, pieces, bases: [liens, ...(suite ? [suite] : [])], banques: Object.fromEntries(banques.map((b, i) => [an - 1 + i, b ? b.lignes : null])),
      plateformes: PLATEFORMES, alias: LIBELLES_VENDEURS, geres: BIENS_GERES, intermediaires: INTERMEDIAIRES, datesGerant: await datesDesGerants(annees, faitsDe(depot)) });
    const le = d.le || new Date().toISOString();
    await depot.etatEcrire(CLE_FACTURES(an), { le, sources: { liens: liens.maj || null, liens_suivants: suite ? suite.maj || null : null, banques: banques.map((b) => (b ? b.maj || null : null)) }, ...r });
    const relu = await depot.etatLire(CLE_FACTURES(an));
    if (!relu || relu.le !== le || !Array.isArray(relu.lignes) || relu.lignes.length !== r.lignes.length) return { ok: false, code: 'non-relue' };
    return { ok: true, etats: r.etats, doublons: r.doublons };
  } catch (e) {
    return { ok: false, code: /^forme inattendue|^compte des pièces/.test(String(e && /** @type {any} */ (e).message)) ? 'forme' : 'lecture-ratee' };
  }
}

/** au-delà, la réponse du journal part sans attendre la liste */
const ATTENTE_MS = 10e3;
/** réponse du journal, complétée par l'état des factures ; le journal garde son résultat, une lecture bloquée ne le retient pas @param {any} journal @param {number} an @param {any} [d] */
export async function avecFactures(journal, an, d = {}) {
  /** @type {any} */ let minuteur;
  const trop = new Promise((ok) => { minuteur = setTimeout(() => ok({ ok: false, code: 'trop-long' }), d.attente || ATTENTE_MS); });
  try { return { ...journal, factures: await Promise.race([rangerFacturesEtat(an, d), trop]) }; } finally { clearTimeout(minuteur); }
}
