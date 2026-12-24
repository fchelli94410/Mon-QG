// Lot recalcul-base (24/12/2026) : classement de l'exercice refait depuis la base, sans OneDrive. POST /api/compta?op=recalculbase, robot
// « Classement » lancé à la main avec « depuis la base » (compta/preuves/classement-base.mjs). Les lignes rangées par le dernier passage
// complet (base-banque:<an>, achats de carte ventilés compris) reçoivent les règles du dépôt, puis suivent le chemin du passage complet
// (rangerBanque). Refus sans rien écrire : code du serveur différent de celui du robot, base absente, ligne du journal de banque
// nouvelle, disparue ou changée, parts de carte incomplètes. Réponse en comptes et en codes seulement (journal public).
import { classementDesRegles, jeuClassement } from '../compta/faits/classement.js';
import { empreinteDuCode } from '../compta/preuves/empreinte-code.js';
import { depotSupabase } from './_pieces.js';
import { rangerBanque } from './_compta_base.js';
import { REGLES } from './_compta_faits_classement.js';
import { rangerPretsDepuisBase } from './_compta_liasse_juge.js';

/** @param {string} code @param {Record<string, any>} [plus] */
const refus = (code, plus = {}) => ({ ok: false, code, erreur: `recalcul refusé (${code})`, ...plus });

/** parts d'une même ligne de banque : « #0 » seul, ou #1 à #n sans trou ni double @param {string[]} ids */
export function partsCompletes(ids) {
  /** @type {Map<string, number[]>} */ const parLigne = new Map();
  for (const id of ids) {
    const m = /^(.*)#(\d+)$/.exec(id);
    if (!m) return false;
    parLigne.set(m[1], [...(parLigne.get(m[1]) || []), Number(m[2])]);
  }
  return [...parLigne.values()].every((ns) => (ns.length === 1 && ns[0] === 0) || ns.sort((a, b) => a - b).every((n, i) => n === i + 1));
}

/**
 * @param {any} b { an, code } : code = empreinteDuCode() du robot
 * @param {{ depot?: any, porte?: () => Promise<any>, maintenant?: () => string, code?: () => string, journal?: (an: number) => Promise<any> }} [d]
 */
export async function recalculerBase(b, d = {}) {
  const an = Number(b && b.an);
  if (!Number.isInteger(an) || an < 2000) return refus('annee-illisible');
  let ici = null;
  try { ici = (d.code || empreinteDuCode)(); } catch { /* fichiers absents du serveur : version inconnue */ }
  if (!ici || typeof b.code !== 'string' || b.code !== ici) return refus(ici ? 'code-different' : 'code-inconnu');
  const depot = d.depot || depotSupabase();
  const lireJournal = d.journal || depot.journalBanque || (async (/** @type {number} */ a) => (await import('./_compta_intermediaires.js')).lignesDuJournal(a));
  const [base, journal] = await Promise.all([depot.etatLire(`base-banque:${an}`), lireJournal(an)]);
  if (!base || !Array.isArray(base.lignes) || !base.lignes.length) return refus('base-absente');
  if (!journal || !journal.ok || !Array.isArray(journal.lignes) || !journal.lignes.length) return refus('journal-illisible');
  let exceptions = 0;
  const lignes = base.lignes.map((/** @type {any} */ l) => { const c = classementDesRegles(l, REGLES.cfg, REGLES.sources); if (c.exception) exceptions++; return { ...l, regle: c.regle, type: c.type, pcg: c.pcg, bien: c.bien }; });
  if (!partsCompletes(lignes.map((/** @type {any} */ l) => String(l.id)))) return refus('parts-incompletes');
  // même contrôle que le jeu « classement » : chaque ligne rangée est celle du journal, chaque ligne du journal est rangée
  const essai = jeuClassement(an, { lignes, journal: journal.lignes, cfg: REGLES.cfg, sources: REGLES.sources }, new Date()).jeu[1];
  const differentes = essai.lignes.filter((/** @type {any} */ l) => !l.journal_ok).length, nouvelles = essai.lignes_sans_classement.length;
  if (differentes || nouvelles) return refus('journal-change', { differentes, nouvelles });
  const relevesLusLe = base.releves_lus_le || base.maj;
  const tableaux = await rangerPretsDepuisBase(an, depot); // lot prets-montevrain-1 : avant la liasse et le journal
  const r = await rangerBanque({ an, lignes }, { depot, relevesLusLe, ...(d.porte ? { porte: d.porte } : {}), ...(d.maintenant ? { maintenant: d.maintenant } : {}) });
  return { ...r, tableaux, sans_regle: lignes.filter((/** @type {any} */ l) => !l.regle).length, exceptions, releves_lus_le: relevesLusLe };
}
