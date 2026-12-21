// Lot FCI-31c-1 (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-31c1.md v1 relu « pro ») : tableau d'amortissement
// d'un prêt (annexe d'un avenant de prêt du Crédit Agricole) lu une fois et rangé en FAITS (api/_faits.js). Texte
// « pdftotext -layout » envoyé par le robot « Journal de banque ». Valeurs IMPRIMÉES seulement :
//   1 fait « regle » : periode_imprimee = « du jj/mm/aaaa au jj/mm/aaaa » recopiée de la phrase « … le J de chaque mois, à compter
//     du … jusqu'au … », champs { etiquette "regle", jour, ref_fin = 4 derniers chiffres du n° imprimé } ; le n° complet n'est JAMAIS gardé ;
//   1 fait par ligne : montant = échéance (capital + intérêts), champs { etiquette "echeance", rang, capital, interets, crd, commission }.
// Aucune date n'est rangée : la date de l'échéance N = « du » + (N-1) mois, au jour imprimé, est calculée par lectureTableau
// (règle imprimée), et contrôlée par le nombre de mois du..au = nombre de lignes.
// Contrôles (tout échec = document « à prouver ») : annexe et phrase présentes une fois ; jour imprimé = jour de « du » et ≤ 28 ;
// rangs 1..n consécutifs ; n = nombre de mois du..au ; échéance = capital + intérêts au centime ; capital restant dû(N) =
// capital restant dû(N-1) − capital(N) ; dernier capital restant dû = 0. Montants imprimés sans virgule (« 0 ») lus en euros.
// La commission de garantie n'a aucun contrôle croisé : un texte OCR n'est jamais une preuve (document « à prouver »).
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';

const req = createRequire(import.meta.url);
export const VERSION_TABLEAU = req('../../config/lecteurs.json').tableaupret;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const M = '\\d{1,3}(?:[ \\u00a0]\\d{3})*(?:,\\d\\d)?';
const D = '\\d\\d/\\d\\d/\\d{4}';
/** montant imprimé en centimes (avec virgule et deux décimales, ou entier sans virgule comme « 0 ») */
const centimes = (/** @type {string} */ s) => { const n = String(s).replace(/[ \u00a0]/g, ''); return n.includes(',') ? Number(n.replace(',', '')) : Number(n) * 100; };
const iso = (/** @type {string} */ d) => { const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(d); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
/** nombre de mois de du à au compris (dates ISO) */
const mois = (/** @type {string} */ du, /** @type {string} */ au) => (Number(au.slice(0, 4)) - Number(du.slice(0, 4))) * 12 + Number(au.slice(5, 7)) - Number(du.slice(5, 7)) + 1;
/** date ISO + k mois, même jour (jour ≤ 28) */
const plusMois = (/** @type {string} */ d, /** @type {number} */ k) => { const t = Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1 + k; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}-${d.slice(8, 10)}`; };

/**
 * @param {string} texte
 * @returns {{ aProuver: string[], regle: { du: string, au: string, jour: number, refFin: string, pos: number } | null, lignes: any[] }}
 */
export function lireTableauPret(texte) {
  /** @type {string[]} */ const aProuver = [];
  const t = String(texte || '');
  const a0 = [...t.matchAll(/ANNEXE TABLEAU D.AMORTISSEMENT/g)];
  if (a0.length !== 1) return { aProuver: ['format non lu (« ANNEXE TABLEAU D\'AMORTISSEMENT » absente ou en double)'], regle: null, lignes: [] };
  const ann = t.slice(/** @type {number} */ (a0[0].index));
  const plat = ann.replace(/\s+/g, ' ');
  const ph = [...plat.matchAll(new RegExp(`Pr[êe]t num[ée]ro (\\d+) doit faire l.objet d.un remboursement selon une p[ée]riodicit[ée] mensuelle, le (\\d{1,2}) de chaque mois, [àa] compter du (${D}) jusqu.au (${D})`, 'g'))];
  /** @type {any} */ let regle = null;
  if (ph.length !== 1) aProuver.push('phrase de périodicité mensuelle (« le J de chaque mois, à compter du … jusqu\'au … ») non lue une seule fois');
  else {
    const [, ref, jour, du, au] = ph[0];
    regle = { du: /** @type {string} */ (iso(du)), au: /** @type {string} */ (iso(au)), jour: Number(jour), refFin: ref.slice(-4), du_imprime: du, au_imprime: au, pos: /** @type {number} */ (a0[0].index) };
    if (ref.length < 8) aProuver.push('n° du prêt illisible');
    if (regle.jour > 28 || Number(regle.du.slice(8, 10)) !== regle.jour || Number(regle.au.slice(8, 10)) !== regle.jour) aProuver.push('jour imprimé différent du jour des dates « du » / « au » (ou après le 28)');
    if (regle.du > regle.au) aProuver.push('période du tableau inversée');
  }
  /** @type {any[]} */ const lignes = [];
  const re = new RegExp(`^[ \\t]*(\\d{1,3})[ \\t]{2,}(${M})[ \\t]{2,}(${M})[ \\t]{2,}(${M})[ \\t]{2,}(${M})[ \\t]{2,}(${M})[ \\t]*$`, 'gm');
  for (const m of ann.matchAll(re)) {
    lignes.push({ rang: Number(m[1]), echeance: centimes(m[2]), capital: centimes(m[3]), interets: centimes(m[4]), crd: centimes(m[5]), commission: centimes(m[6]),
      pos: /** @type {number} */ (a0[0].index) + /** @type {number} */ (m.index) });
  }
  if (!lignes.length) aProuver.push('aucune ligne d\'échéance lue');
  if (lignes.some((l, i) => l.rang !== i + 1)) aProuver.push('rangs des échéances non consécutifs à partir de 1');
  if (regle && lignes.length && mois(regle.du, regle.au) !== lignes.length) aProuver.push('nombre de mois de la période différent du nombre d\'échéances');
  if (lignes.some((l) => l.echeance !== l.capital + l.interets)) aProuver.push('échéance différente de capital + intérêts');
  if (lignes.some((l, i) => i > 0 && l.crd !== lignes[i - 1].crd - l.capital)) aProuver.push('chaîne du capital restant dû cassée (capital restant dû ≠ précédent − capital)');
  if (lignes.length && lignes[lignes.length - 1].crd !== 0) aProuver.push('capital restant dû de la dernière échéance différent de 0');
  return { aProuver: [...new Set(aProuver)], regle, lignes };
}

/**
 * Doc + faits. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null, origine?: 'texte'|'ocr' }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: string[] }}
 */
export function faitsTableauPret(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('tableau de prêt : empreinte du PDF invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte), lu = lireTableauPret(texte);
  /** @type {[string, any][]} */ const faits = [];
  if (lu.regle) faits.push([cleFait({ type: 'tableau-pret', sha: f.octetsSha, position: lu.regle.pos, version: VERSION_TABLEAU }), {
    periode_imprimee: `du ${/** @type {any} */ (lu.regle).du_imprime} au ${/** @type {any} */ (lu.regle).au_imprime}`, texte_sha: texteSha,
    champs: { etiquette: 'regle', jour: lu.regle.jour, ref_fin: lu.regle.refFin } }]);
  for (const l of lu.lignes) faits.push([cleFait({ type: 'tableau-pret', sha: f.octetsSha, position: l.pos, version: VERSION_TABLEAU }), {
    montant: l.echeance, texte_sha: texteSha, champs: { etiquette: 'echeance', rang: l.rang, capital: l.capital, interets: l.interets, crd: l.crd, commission: l.commission } }]);
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_TABLEAU), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: (texte.match(/\f/g) || []).length + 1, origine: f.origine === 'ocr' ? 'ocr' : 'texte', version_code: VERSION_TABLEAU, texte_sha: texteSha }]);
  const aProuver = [...lu.aProuver, ...(f.origine === 'ocr' ? ['texte OCR : commission de garantie sans contrôle croisé, tableau non prouvé (pièce à fournir : PDF texte)'] : [])];
  return { doc, faits, aProuver };
}

/**
 * Lecture tirée des faits (sans relire le PDF) ; date de chaque échéance = règle imprimée (du + (rang-1) mois, jour imprimé).
 * @param {[string, any][]} faits
 * @returns {{ du: string | null, au: string | null, refFin: string | null, echeances: { cle: string, rang: number, date: string | null, echeance: number, capital: number, interets: number, commission: number, crd: number }[] }}
 */
export function lectureTableau(faits) {
  const r = faits.find(([, v]) => v.champs && v.champs.etiquette === 'regle');
  const m = r ? /^du (\S+) au (\S+)$/.exec(String(r[1].periode_imprimee)) : null;
  const du = m ? iso(m[1]) : null, au = m ? iso(m[2]) : null;
  const echeances = faits.filter(([, v]) => v.champs && v.champs.etiquette === 'echeance').map(([cle, v]) => ({ cle, rang: v.champs.rang,
    date: du ? plusMois(du, v.champs.rang - 1) : null, echeance: v.montant, capital: v.champs.capital, interets: v.champs.interets, commission: v.champs.commission, crd: v.champs.crd }))
    .sort((a, b) => a.rang - b.rang);
  return { du, au, refFin: r ? String(r[1].champs.ref_fin) : null, echeances };
}
