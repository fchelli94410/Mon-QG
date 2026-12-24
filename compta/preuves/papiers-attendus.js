// Lot A58q (étape 58) : papiers que le contrôle des immeubles non cédés attend encore, pour l'écran « Justificatifs manquants ».
// Fonction pure : lit le résultat rangé (base-liasse:<an> › fin_lmnp.immeubles, compta/preuves/immeubles-cedes.js), ne juge rien de plus.
// Toute raison donne une ligne ; résultat absent, en erreur, d'une autre année ou d'une autre version = null (« pas encore contrôlés »).
import { createRequire } from 'node:module';
import { VERSION_IMMEUBLES } from './immeubles-cedes.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/papiers-attendus-lmnp.json'), RAISONS = req('../../config/fin-lmnp.json').immeubles.raisons;
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const STATUTS = ['non-cede', 'a-prouver'];

/** raison du calcul → clé de config/papiers-attendus-lmnp.json, ou la raison elle-même ; un seul appel du syndic manquant se dit seul @param {string} raison @param {any} preuves */
function cleDe(raison, preuves) {
  if (raison !== 'sans-copropriete') return raison;
  const debut = objet(preuves) && !!preuves.copropriete_debut, suivant = objet(preuves) && !!preuves.copropriete_suivante;
  return debut === suivant ? raison : debut ? 'appel-suivant' : 'appel-debut';
}

/**
 * @param {number} an @param {any} finLmnp base-liasse:<an> › fin_lmnp @param {any[]} biens logements des réglages (id, nom)
 * @returns {{ papier: string, detail: string, pour: string }[] | null} null = pas encore contrôlés
 */
export function papiersAttendus(an, finLmnp, biens) {
  const r = objet(finLmnp) ? finLmnp.immeubles : null;
  if (!objet(r) || r.erreur || r.an !== an || r.version !== VERSION_IMMEUBLES || !Array.isArray(r.immeubles) || !objet(r.meubles) || !STATUTS.includes(r.meubles.statut)) return null;
  if (!r.immeubles.every((/** @type {any} */ x) => objet(x) && STATUTS.includes(x.statut) && Array.isArray(x.raisons))) return null;
  const phrase = (/** @type {string} */ t) => t.replaceAll('{an}', String(an));
  /** une clé = une ligne par logement touché, ou une seule quand elle les touche tous @type {Map<string, string[]>} */ const vus = new Map();
  for (const x of r.immeubles) {
    if (x.statut !== 'a-prouver') continue;
    const b = (biens || []).find((y) => y.id === x.bien), nom = (b && (b.nomCourt || b.nom)) || CFG.inconnu;
    for (const cle of new Set((x.raisons.length ? x.raisons : ['']).map((/** @type {any} */ c) => cleDe(String(c), x.preuves)))) vus.set(cle, [...(vus.get(cle) || []), nom]);
  }
  const ligne = (/** @type {string} */ cle, /** @type {string} */ pour) => {
    if (Object.hasOwn(CFG.raisons, cle)) return { papier: phrase(CFG.raisons[cle].papier), detail: phrase(CFG.raisons[cle].detail), pour };
    const t = Object.hasOwn(RAISONS, cle) ? String(RAISONS[cle]) : '';
    return { papier: phrase(CFG.autre.papier), detail: t ? `${t[0].toUpperCase()}${t.slice(1)}.` : CFG.a_verifier, pour };
  };
  const total = r.immeubles.length, lignes = [...vus].flatMap(([cle, noms]) => (total > 1 && noms.length === total ? [CFG.tous] : noms).map((pour) => ligne(cle, pour)));
  return total && r.meubles.statut === 'a-prouver' ? [...lignes, ligne(String(r.meubles.raison ?? ''), CFG.tous)] : lignes;
}
