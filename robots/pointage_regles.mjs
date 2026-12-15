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

// D174 (15/12/2026) : PDF de tickets groupés (« <enseigne> - N tickets … - <total> € », « Lot A 12 tickets ») : le texte lu du PDF
// (OCR gardé par la mémoire, qg_memoire › meta.ocr_texte) donne le total de CHAQUE ticket. Un total de ticket est écrit au moins 2 fois
// (ligne du total, « MONTANT DU CB », « CARTE BANCAIRE ») ; un prix d'article écrit une seule fois n'est jamais pris. Règle pure.
export const LOT_DE_TICKETS = /\btickets?\b|\blot\b/i;
const MOT_PAIEMENT = /total|montant|\bcb\b|carte|payer|esp[eè[]?ce|\bttc\b|contact/i; // 2e relecture D174 : OCR « ESP[CES », « ESPECE3 », « SANS CONTACT » ; jamais « A RENDRE » seul (monnaie rendue)
/**
 * @param {{ id: string, chemin: string }[]} fichiers papiers LMNP
 * @param {Map<string, string>} textes texte lu (OCR) par id OneDrive
 * @returns {Record<string, number[]>} chemin → totaux de tickets lus, en centimes, triés, sans doublon
 */
export function montantsDesTickets(fichiers, textes) {
  const out = /** @type {Record<string, number[]>} */ ({});
  for (const f of fichiers || []) {
    const nom = String(f.chemin || '').split('/').pop() || '';
    if (!LOT_DE_TICKETS.test(nom) || /\bavoir\b|hors lmnp/i.test(f.chemin)) continue;
    const t = textes && textes.get(f.id);
    if (!t) continue;
    // « 7 , 59 » ou « 2, 70 » (OCR) = 7,59 / 2,70 ; jamais un montant collé à d'autres chiffres
    const propre = String(t).replace(/(\d)\s*,\s*(\d{2})(?!\d)/g, '$1,$2');
    const n = new Map(), paye = new Set();
    // relecture D174 (M6) : « 1 234,56 » n'est pas lu 234,56 (montant précédé d'un chiffre et d'une espace refusé)
    for (const m of propre.matchAll(/(?<![\d,.]|\d )(\d{1,4}),(\d{2})(?![\d,])/g)) {
      const c = Number(m[1]) * 100 + Number(m[2]);
      if (c <= 0) continue;
      n.set(c, (n.get(c) || 0) + 1);
      // relecture D174 (M2) : un total de ticket suit un mot de paiement (TOTAL, MONTANT, CB, CARTE, PAYER, ESPECES, TTC) à 60 signes au plus
      if (MOT_PAIEMENT.test(propre.slice(Math.max(0, m.index - 60), m.index))) paye.add(c);
    }
    const totaux = [...n].filter(([c, k]) => k >= 2 && paye.has(c)).map(([c]) => c).sort((a, b) => a - b);
    if (totaux.length) out[f.chemin] = totaux;
  }
  return out;
}
/** Fin de la période d'un lot de tickets d'après son nom (« 2026-04-28 au 30 », « 2026-03-28 au 04-03 ») ; sinon sa date. @param {string} chemin @returns {string|null} */
export function finDesTickets(chemin) {
  const nom = String(chemin || '').split('/').pop() || '';
  const m = /^(20\d\d)-(\d\d)-(\d\d)(?:\s+au\s+(?:(\d\d)-)?(\d\d)\b)?/.exec(nom);
  if (!m) return null;
  if (!m[5]) return `${m[1]}-${m[2]}-${m[3]}`;
  // relecture D174 (m5) : « 2026-12-28 au 03 » = 3 janvier suivant (jour de fin avant le début, mois non écrit : mois suivant)
  let mois = m[4] || m[2], an = Number(m[1]);
  if (!m[4] && Number(m[5]) < Number(m[3])) { mois = String(Number(m[2]) % 12 + 1).padStart(2, '0'); if (m[2] === '12') an += 1; }
  else if (Number(mois) < Number(m[2])) an += 1;
  return `${an}-${mois}-${m[5]}`;
}
