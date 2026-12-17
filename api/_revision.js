// D422 (lot 3 de l'audit « outil pro », 17/12/2026, écarts A14 et A15) : révision des comptes d'une société, comme un expert-comptable.
// Pur (aucune lecture) : prend les lignes du FEC de l'année (hors estimations, journal EST : comme le résultat) et les factures émises lues.
// Règles : comptes d'attente 471-475 soldés ; sens normal des comptes (PCG) ; numérotation continue des factures émises (CGI ann. II
// art. 242 nonies A). Chaque anomalie : { code, compte?, texte (sans montant : journaux publics), detail (avec montant) }.

const eur = (/** @type {number} */ c) => `${(c / 100).toFixed(2).replace('.', ',')} €`;
// comptes dont le sens normal est inversé par nature (fournisseurs débiteurs, clients créditeurs, rabais, variations de stocks, 699) : jamais « sens anormal »
const INVERSES = /^(409|419|609|619|629|699|709|603|713)/; // D422 relecture : 409 avances (débiteur), 419 avoirs à établir (créditeur), 699 réductions d'impôt
/** @type {Array<{ re: RegExp, normal: 'debit'|'credit', nom: string }>} */
const SENS = [
  { re: /^40/, normal: 'credit', nom: 'fournisseur au solde débiteur' },
  { re: /^41/, normal: 'debit', nom: 'client au solde créditeur' },
  { re: /^6/, normal: 'debit', nom: 'charge au solde créditeur' },
  { re: /^7/, normal: 'credit', nom: 'produit au solde débiteur' },
  { re: /^(28|29|39|49)/, normal: 'credit', nom: 'amortissement ou dépréciation au solde débiteur' },
  { re: /^53/, normal: 'debit', nom: 'caisse au solde créditeur (impossible)' },
];

/**
 * @param {{ an: number, lignes: Array<{ compte: string, debit: number, credit: number, journal?: string }>, ventes?: Array<{ numero: string, date?: string }> }} a
 *   montants en centimes
 * @returns {Array<{ code: string, compte?: string, texte: string, detail: string }>}
 */
export function revisionSociete({ an, lignes = [], ventes = [] }) {
  /** @type {Map<string, number>} solde débit − crédit par compte */
  const solde = new Map();
  /** @type {Map<string, Set<string>>} journaux qui ont touché le compte */
  const journaux = new Map();
  for (const l of lignes || []) {
    if (!l || l.journal === 'EST') continue;
    const c = String(l.compte);
    solde.set(c, (solde.get(c) || 0) + (Number(l.debit) || 0) - (Number(l.credit) || 0));
    journaux.set(c, (journaux.get(c) || new Set()).add(String(l.journal || '')));
  }
  const out = [];
  for (const [compte, s] of [...solde].sort((x, y) => x[0].localeCompare(y[0]))) {
    if (!s) continue;
    if (/^47[1-5]/.test(compte)) { out.push({ code: 'attente', compte, texte: `Compte d’attente ${compte} non soldé : opération pas classée`, detail: `solde ${s > 0 ? 'débiteur' : 'créditeur'} de ${eur(Math.abs(s))} en ${an}.` }); continue; }
    if (INVERSES.test(compte)) continue;
    const r = SENS.find((x) => x.re.test(compte));
    if (r && (r.normal === 'debit' ? s < 0 : s > 0)) out.push({ code: 'sens', compte, texte: `Compte ${compte} : ${r.nom}`, detail: `solde ${s > 0 ? 'débiteur' : 'créditeur'} de ${eur(Math.abs(s))} en ${an} : ${[...(journaux.get(compte) || [])].every((j) => j === 'EXT') ? `seule la reprise de la fin ${an - 1} (extourne) y est passée : la facture ou l’encaissement attendu n’est pas lu en ${an} (déjà réglé en ${an - 1}, ou passé sur un autre compte) ; à vérifier.` : 'écriture à vérifier (sens, compte ou pièce).'}` });
  }
  // factures émises de l'année : numéro entier en fin de numéro ; suite continue entre le plus petit et le plus grand
  const nums = [];
  for (const v of ventes || []) {
    const m = String((v && v.numero) || '').match(/(\d+)\s*$/);
    if (!m) { out.push({ code: 'numero', texte: 'Facture émise sans numéro lisible', detail: `${String((v && v.numero) || '?').slice(0, 60)} du ${String((v && v.date) || '?')}.` }); continue; }
    nums.push(Number(m[1]));
  }
  const vus = new Set();
  for (const n of nums) { if (vus.has(n)) out.push({ code: 'doublon', texte: `Facture n° ${n} en double`, detail: `deux factures émises portent le n° ${n} en ${an}.` }); vus.add(n); }
  if (vus.size > 1) {
    const tri = [...vus].sort((x, y) => x - y), trous = [];
    for (let n = tri[0] + 1; n < tri[tri.length - 1]; n++) if (!vus.has(n)) trous.push(n);
    if (trous.length) out.push({ code: 'suite', texte: `Factures émises : n° ${trous.slice(0, 10).join(', ')}${trous.length > 10 ? ' …' : ''} absents de la suite`, detail: `suite ${tri[0]} à ${tri[tri.length - 1]} lue en ${an} : chaque numéro manquant est une vente peut-être oubliée (ou une facture pas encore rangée).` });
  }
  return out;
}
