// Lot lignes-lmnp-2026-1 (étapes 43 et 76) : compteur « N sur N » des lignes de banque de l'année, par sens. Fonction pure : lignes de
// base-banque et verdicts du même calcul (compta/preuves/verdicts.js). Chaque ligne a UN statut ; une ligne sans règle, d'un type inconnu,
// sans verdict (ou avec deux), au verdict inconnu, ou « à prouver » sans raison = « sans_statut », écart bloquant.
// « ailleurs » : virement interne, échéance de prêt, versement de plateforme ou de gérant. Le compteur ne les dit PAS prouvés : leur preuve
// est jugée par leur propre source (autre compte, tableau du prêt, relevé). Texte du journal public : des nombres de lignes seulement.
import { TYPES_JUGES } from './verdicts.js';

/** @type {Record<string, string>} statut des types que le juge des pièces ne regarde pas */
const SANS_PIECE = { perso: 'hors_location', societe: 'hors_location', interne: 'ailleurs', pret: 'ailleurs', intermediaire: 'ailleurs' };
/** @type {Record<string, string>} */
const DU_VERDICT = { reliee: 'reliees', perso: 'hors_location', annule: 'annulees' };
/** @type {[string, string][]} statut → mots du journal */
const STATUTS = [['reliees', 'reliées à un papier'], ['hors_location', 'hors location'], ['ailleurs', 'virements internes, prêts, plateformes et gérants (jugés sur leur propre relevé)'],
  ['annulees', 'annulées'], ['a_prouver', 'à prouver avec leur raison'], ['sans_statut', 'SANS STATUT']];

/** @param {any} l @param {any[]} vs verdicts de la ligne */
function statut(l, vs) {
  if (!l.regle || !l.type) return 'sans_statut';
  if (Object.prototype.hasOwnProperty.call(SANS_PIECE, l.type)) return SANS_PIECE[l.type];
  if (!TYPES_JUGES.includes(String(l.type)) || vs.length !== 1) return 'sans_statut';
  const [v] = vs;
  if (v.verdict === 'a-prouver') return String(v.raison ?? '').trim() ? 'a_prouver' : 'sans_statut';
  return Object.prototype.hasOwnProperty.call(DU_VERDICT, String(v.verdict)) ? DU_VERDICT[v.verdict] : 'sans_statut';
}

/**
 * @param {{ id: string, montant: number, regle?: string|null, type?: string|null }[]} lignes une par ligne de banque ou par achat d'une carte à débit différé
 * @param {{ ligne: string, verdict: string, raison?: string|null }[] | null | undefined} verdicts
 * @returns {{ debits: Record<string, number>, credits: Record<string, number> }} un montant nul est compté avec les crédits
 */
export function compterLignes(lignes, verdicts) {
  /** @type {Map<string, any[]>} */ const par = new Map();
  for (const v of Array.isArray(verdicts) ? verdicts : []) if (v) par.set(String(v.ligne), [...(par.get(String(v.ligne)) || []), v]);
  const vide = () => Object.fromEntries([['total', 0], ...STATUTS.map(([k]) => [k, 0])]);
  const c = { debits: vide(), credits: vide() };
  for (const l of lignes || []) { const s = l.montant < 0 ? c.debits : c.credits; s.total++; s[statut(l, par.get(String(l.id)) || [])]++; }
  return c;
}

/** lignes du journal du robot ; ecart = une ligne sans statut, ou compteur absent ou faux @param {any} c @returns {{ ecart: boolean, textes: string[] }} */
export function messageCompteurLignes(c) {
  const cles = STATUTS.map(([k]) => k);
  const juste = (/** @type {any} */ s) => s && ['total', ...cles].every((k) => Number.isInteger(s[k]) && s[k] >= 0) && cles.reduce((t, k) => t + s[k], 0) === s.total;
  if (!c || !juste(c.debits) || !juste(c.credits)) return { ecart: true, textes: ['ÉCART compteur des lignes de banque absent ou faux'] };
  let ecart = false;
  const textes = [['débits', c.debits], ['crédits', c.credits]].map(([nom, s]) => {
    if (s.sans_statut) ecart = true;
    return `${s.sans_statut ? 'ÉCART ' : ''}${nom} : ${s.total - s.sans_statut} sur ${s.total} avec un statut ; ${STATUTS.filter(([k]) => s[k]).map(([k, mots]) => `${s[k]} ${mots}`).join(', ') || 'aucune ligne'}`;
  });
  return { ecart, textes };
}
