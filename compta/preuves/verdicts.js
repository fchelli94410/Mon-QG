// Lot 20 (plan de reconstruction, étape 6 : « chaque débit qui attend une pièce a son verdict et sa raison ») : fonction pure,
// sans IA, sans réseau. Lignes : base-banque (robot « Classement ») ; liens : base-liens (compta/preuves/joindre.js) ; pièces :
// base-pieces de tous les domaines. Une ligne « pièce attendue » (type piece) reçoit UN verdict :
//  - « reliee »    : au moins une pièce du domaine LMNP reliée à la ligne, aucune d'un autre domaine ;
//  - « perso »     : seulement des pièces d'un autre domaine (perso, société) reliées : dépense hors LMNP prouvée par sa pièce ;
//  - « annule »    : achat puis remboursement sur le même compte (compte lu), au même montant, 10 jours au plus après, les deux
//                    libellés portant le MÊME marchand (relecture 1, GRAVE : mots du libellé identiques une fois retirés les
//                    mots de carte, de remboursement, les dates et les numéros ; un seul mot commun ne suffit pas), chacun
//                    l'unique contrepartie de l'autre, aucun des deux relié à une pièce ni virement : solde nul, rien à
//                    justifier (les deux lignes sont imprimées sur le relevé) ;
//  - « a-prouver » : sinon, avec la raison (pièce au montant non reliée et la raison du lien manqué, ou aucune pièce au montant).
// « Payé par un gérant » attend le lot 3 du plan (comptes rendus des gérants rangés en faits) : non produit ici.
import { net, apresDe, AVANT_J, APRES_J, APRES_AVIS_J } from './joindre.js';
import { jugerParContrat } from './contrat-loyer.js';
import { pieceVerifiee } from './piece-verifiee.js';

// verdicts-2 (lot A-16) : champs ajoutés pour le jeu « classement » : montant_ocr et biens (reliee), domaines (reliee, perso),
// contrepartie (annule) ; un seul calcul : le classement lit ces champs, jamais les pièces
// verdicts-3 (lot A26c) : les lignes classées « lmnp » sont jugées aussi (règle 4 : document ET banque)
// verdicts-4 (lot A26d) : une ligne sans pièce reliée, classée par une règle liée à un contrat, est jugée sur ce contrat
// verdicts-5 (lot A26h) : contrat de nature « attestation » : ligne reliée à UN débit attesté (dates du tableau, fenêtre de 4 jours)
export const VERSION_VERDICTS = 'verdicts-5';
/** types de ligne jugés : pièce attendue, et charge ou recette classée LMNP par sa règle (lot A26c) */
export const TYPES_JUGES = ['piece', 'lmnp'];
export const VERDICTS = ['reliee', 'perso', 'annule', 'a-prouver'];
export const ANNULE_J = 10;
/** mots qui ne désignent pas un marchand (carte, prélèvement, virement…) */
const GENERIQUES = new Set(['carte', 'rembt', 'remb', 'remboursement', 'commerce', 'electronique', 'mastercard', 'achat', 'avoir', 'suite']);
const jour = (/** @type {string} */ d) => Date.parse(`${String(d).slice(0, 10)}T12:00:00Z`) / 864e5;
/** marchand écrit sur la ligne : mots du libellé (3 lettres ou plus), mots de carte et de remboursement, dates et numéros retirés */
const marchand = (/** @type {any} */ l) => [...new Set(net(l.libelle).split(' ').filter((m) => m.length >= 3 && /^[a-z]+$/.test(m) && !GENERIQUES.has(m) && !/^x\d/.test(m)))].sort().join(' ');
const virement = (/** @type {any} */ l) => /\bvir(ement|t|s)?\b/.test(net(l.libelle));
const euros = (/** @type {number} */ c) => `${(Math.abs(c) / 100).toFixed(2).replace('.', ',')} €`;
const decrit = (/** @type {any} */ p) => `${p.vendeur} du ${p.date} (${euros(p.montant)})`;

/**
 * @param {{ id: string, compte?: string, date: string, date_achat?: string, montant: number, libelle: string, type?: string|null, regle?: string|null }[]} lignes
 * @param {{ piece: string, ligne: string|null, lignes?: string[], regle?: string|null, raison?: string|null }[]} liens
 * @param {{ cle: string, domaine?: string, vendeur?: any, date?: any, montant?: any, type?: any }[]} pieces
 * @param {Record<string, any>} [contrats] lot A26d : règle → contrat de loyer (api/_compta_contrats.js)
 * @returns {{ version: string, compte: Record<string, number>, verdicts: { ligne: string, verdict: string, raison: string, pieces: string[] }[] }}
 */
export function jugerLignes(lignes, liens, pieces, contrats = {}) {
  const lisible = (/** @type {any} */ l) => l && Number.isInteger(l.montant) && !Number.isNaN(jour(l.date));
  const ls = (lignes || []).filter(lisible);
  const pc = new Map((pieces || []).map((p) => [p.cle, p]));
  /** @type {Map<string, any[]>} */ const versLigne = new Map();
  // lot 21 : un contrat relié à plusieurs lignes (lignes) compte pour chacune
  for (const x of liens || []) if (x && x.ligne && pc.has(x.piece)) for (const id of new Set(Array.isArray(x.lignes) && x.lignes.length ? x.lignes : [x.ligne])) versLigne.set(id, [...(versLigne.get(id) || []), pc.get(x.piece)]);
  const raisonLien = new Map((liens || []).filter((x) => x && !x.ligne).map((x) => [x.piece, x.raison || 'non reliée']));
  // achat ↔ remboursement : contreparties possibles d'une ligne (même compte, montant opposé, marchand commun, crédit 0 à 10 jours après)
  const contreparties = (/** @type {any} */ l) => (!l.compte || !marchand(l) ? [] : ls.filter((m) => m !== l && m.compte === l.compte && m.montant === -l.montant && !versLigne.has(m.id) && !virement(m)
    && (() => { const [d, c] = l.montant < 0 ? [l, m] : [m, l]; const j = jour(c.date) - jour(d.date); return j >= 0 && j <= ANNULE_J; })()
    && marchand(m) === marchand(l)));
  // relecture 1 (MOYEN) : une ligne « pièce attendue » illisible a aussi son verdict
  const illisibles = (lignes || []).filter((l) => l && TYPES_JUGES.includes(String(l.type)) && !lisible(l))
    .map((l) => ({ ligne: String(l.id ?? ''), verdict: 'a-prouver', raison: 'montant ou date de la ligne illisible', pieces: [] }));
  const verdicts = ls.filter((l) => TYPES_JUGES.includes(String(l.type))).map((l) => {
    const ps = versLigne.get(l.id) || [];
    if (ps.length) {
      const cles = ps.map((p) => p.cle), autres = ps.filter((p) => p.domaine !== 'lmnp');
      const domaines = [...new Set(ps.map((p) => String(p.domaine)))].sort();
      // A-16 : montant_ocr = au moins une pièce dont le montant n'est lu que par OCR (lot 18), jamais vérifié sur son texte
      if (!autres.length) return { ligne: l.id, verdict: 'reliee', raison: `pièce${ps.length > 1 ? 's' : ''} ${ps.map(decrit).join(' ; ')}`, pieces: cles, montant_ocr: ps.some((p) => !pieceVerifiee(p)), biens: [...new Set(ps.map((p) => p.bien).filter((b) => b != null && b !== '').map(String))].sort(), domaines };
      if (autres.length === ps.length) return { ligne: l.id, verdict: 'perso', raison: `pièce ${[...new Set(autres.map((p) => p.domaine))].join('/')} : ${ps.map(decrit).join(' ; ')}`, pieces: cles, domaines };
      return { ligne: l.id, verdict: 'a-prouver', raison: `pièces de domaines différents reliées à la ligne (${[...new Set(ps.map((p) => p.domaine))].join(', ')})`, pieces: cles };
    }
    if (l.montant !== 0 && !virement(l)) {
      const c = contreparties(l);
      if (c.length === 1 && contreparties(c[0]).length === 1 && contreparties(c[0])[0] === l) {
        const [d, r] = l.montant < 0 ? [l, c[0]] : [c[0], l];
        return { ligne: l.id, verdict: 'annule', raison: `achat du ${d.date} remboursé le ${r.date} (${euros(l.montant)}, même marchand, même compte) : solde nul`, pieces: [], contrepartie: c[0].id };
      }
    }
    // lot A26d : règle liée à un contrat (aucune pièce reliée) : le contrat seul juge, jamais le chemin des pièces
    if (l.regle && contrats && Object.prototype.hasOwnProperty.call(contrats, l.regle)) return jugerParContrat(l, contrats[l.regle], ls);
    // pièces au montant (signe opposé) dont la fenêtre −10/+60 (+90 avis d'impôt) contient la ligne, non reliées
    const au = (pieces || []).filter((p) => Number.isInteger(p.montant) && p.montant === -l.montant && p.date && raisonLien.has(p.cle)
      && (() => { const j = jour(l.date_achat || l.date) - jour(String(p.date)); return j >= -AVANT_J && j <= apresDe(p); })());
    if (au.length) return { ligne: l.id, verdict: 'a-prouver', raison: au.map((p) => `pièce ${decrit(p)} non reliée : ${raisonLien.get(p.cle)}`).join(' ; '), pieces: au.map((p) => p.cle) };
    return { ligne: l.id, verdict: 'a-prouver', raison: `aucune pièce rangée au montant (date de la ligne entre −${AVANT_J} jours et le délai de paiement de la pièce : +${APRES_J} jours, +${APRES_AVIS_J} pour un avis d’impôt)`, pieces: [] };
  }).concat(illisibles);
  /** @type {Record<string, number>} */ const compte = Object.fromEntries(VERDICTS.map((v) => [v, 0]));
  for (const v of verdicts) compte[v.verdict]++;
  return { version: VERSION_VERDICTS, compte, verdicts };
}
