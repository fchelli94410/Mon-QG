// Lot FCI-31b-1 (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-31b1.md v3 relu « pro ») : « Relevé de factures »
// mensuel du Crédit Agricole (e-relevé des frais bancaires) lu une fois et rangé en FAITS (api/_faits.js), comme les relevés.
// Texte « pdftotext -layout » envoyé par le robot « Journal de banque » ; valeurs IMPRIMÉES seulement :
//   faits du document (une étiquette chacun) : periode (« jj.mm.aaaa au jj.mm.aaaa »), numero (n° du relevé de factures),
//     total (TOTAL du détail), total_periode (TOTAL PERIODE du récapitulatif), prelevees (ligne « Factures prélevées ») ;
//     le n° de compte imprimé au récapitulatif n'est JAMAIS gardé (aucun n° de compte en base de faits) ;
//   un fait par facture du détail : reference = n° de facture, montant = TTC imprimé signé (avoir négatif), periode_imprimee =
//     « jj/mm » TEL QU'IMPRIMÉ (jamais de date complétée ici : l'année vient de la période, dans compta/faits/banque-entite.js),
//     libelle_imprime = nature, champs { etiquette, nbre, ht, tva, taux, exonere }.
// Contrôles (tout échec = document « à prouver », aucun de ses faits n'est une preuve) : période et n° identiques partout, sur une
// seule année ; un seul compte au récapitulatif, aucune autre ligne chiffrée que « Factures prélevées » et « TOTAL PERIODE » ;
// colonnes lues (5 montants « HT, dont soumis, taux, TVA, TTC » ou 3 montants + « * » « HT, taux, TTC ») ; HT + TVA = TTC ;
// Σ factures = TOTAL = TOTAL PERIODE = Σ prélevées ; jour de chaque facture dans la période. Fonctions pures, sans réseau.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';
import { masquerTexte } from '../../api/_secret.js';

const req = createRequire(import.meta.url);
const LECTEURS = req('../../config/lecteurs.json');
export const VERSION_FACTURES = LECTEURS.relevefactures;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const MONTANT = /^-?\d{1,3}(?:[ .]\d{3})*,\d\d$/;
/** « -1 234,56 » → centimes entiers signés */ // inventé
export const enCentimes = (/** @type {string} */ s) => { const n = String(s).replace(/[ .]/g, '').replace(',', ''); return Number(n); };
/** montants d'une fin de ligne (colonnes séparées par 2 espaces ou plus) ; « * » gardé à part */
const jetons = (/** @type {string} */ s) => s.trim().split(/\s{2,}|\s+(?=\*)|(?<=\*)\s+/).map((x) => x.trim()).filter(Boolean);
const iso = (/** @type {string} */ d) => { const m = /^(\d\d)\.(\d\d)\.(\d{4})$/.exec(d); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

/**
 * Lecture du texte (positions dans le texte reçu). @param {string} texte
 * @returns {{ aProuver: string[], periode: any, numero: any, prelevees: any[], totalPeriode: any, total: any, factures: any[] }}
 */
export function lireReleveFactures(texte) {
  /** @type {string[]} */ const aProuver = [];
  const t = String(texte || '');
  if (!/Relevé de factures en EURO/.test(t)) return { aProuver: ['format non lu (« Relevé de factures » absent)'], periode: null, numero: null, prelevees: [], totalPeriode: null, total: null, factures: [] };
  const per = [...t.matchAll(/\bDu (\d\d\.\d\d\.\d{4}) au (\d\d\.\d\d\.\d{4})/g)];
  const periode = per.length && new Set(per.map((m) => `${m[1]} au ${m[2]}`)).size === 1 ? { brut: `${per[0][1]} au ${per[0][2]}`, du: iso(per[0][1]), au: iso(per[0][2]), pos: (per[0].index ?? 0) + 3 } : null;
  if (!periode) aProuver.push(per.length ? 'période imprimée plusieurs fois avec des valeurs différentes' : 'période introuvable');
  else if (String(periode.du).slice(0, 4) !== String(periode.au).slice(0, 4) || String(periode.du) > String(periode.au)) aProuver.push('période sur deux années ou inversée');
  const nums = [...t.matchAll(/Relevé de factures en EURO n° (\d+)/g)];
  const numero = nums.length && new Set(nums.map((m) => m[1])).size === 1 ? { brut: nums[0][1], pos: (nums[0].index ?? 0) + nums[0][0].length - nums[0][1].length } : null;
  if (!numero) aProuver.push('n° du relevé de factures introuvable ou différent selon les pages');
  // récapitulatif : entre « Récapitulatif de la période » et « Les opérations ci-dessous »
  const r0 = t.indexOf('Récapitulatif de la période'), r1 = t.indexOf('Les opérations ci-dessous');
  /** @type {any[]} */ const prelevees = []; let totalPeriode = null;
  if (r0 < 0 || r1 < r0) aProuver.push('récapitulatif introuvable');
  else {
    let pos = r0, comptes = 0;
    for (const ligne of t.slice(r0, r1).split('\n')) {
      const l = ligne.trim();
      const montants = jetons(l).filter((x) => MONTANT.test(x));
      if (/^Compte\s+\d+$/.test(l)) comptes++;
      else if (/^Factures prélevées\b/.test(l) && montants.length) prelevees.push({ montant: enCentimes(montants[montants.length - 1]), pos: pos + ligne.lastIndexOf(montants[montants.length - 1]) });
      else if (/^TOTAL PERIODE\b/.test(l) && montants.length) totalPeriode = { montant: enCentimes(montants[montants.length - 1]), pos: pos + ligne.lastIndexOf(montants[montants.length - 1]) };
      else if (montants.length) aProuver.push('section non lue au récapitulatif (ligne chiffrée inconnue)');
      pos += ligne.length + 1;
    }
    if (comptes !== 1) aProuver.push(comptes ? 'plusieurs comptes au récapitulatif : section non lue' : 'compte du récapitulatif introuvable');
    if (!prelevees.length) aProuver.push('« Factures prélevées » introuvable');
    if (!totalPeriode) aProuver.push('« TOTAL PERIODE » introuvable');
  }
  // détail : de « Les opérations ci-dessous » à la ligne « TOTAL » (montants sur la même ligne ou la suivante)
  /** @type {any[]} */ const factures = []; let total = null;
  if (r1 >= 0) {
    const lignes = t.slice(r1).split('\n');
    let pos = r1;
    /** @type {any} */ let ouverte = null;
    for (let i = 0; i < lignes.length; i++) {
      const ligne = lignes[i], l = ligne.trim();
      const f = /^(\d\d\/\d\d) (.+?)\s{2,}(\d+)\s{2,}(.+)$/.exec(l);
      const ref = /^(Avoir )?Facture N[°˚o]\s*(\d{13})\b/.exec(l);
      if (f) {
        if (ouverte) { aProuver.push('facture sans n° imprimé'); ouverte = null; }
        const j = jetons(f[4]);
        const m = j.filter((x) => MONTANT.test(x)), etoile = j.includes('*');
        /** @type {any} */ let c = null;
        if (j.length === 5 && m.length === 5) c = { ht: m[0], tva: m[3], taux: m[2], ttc: m[4], exonere: null };
        // « * » = exonération : TVA 0 seulement si la mention d'exonération est imprimée (relecture 2)
        else if (etoile && m.length === 3 && j.length === 4 && /\* Exonération TVA/.test(t)) c = { ht: m[0], tva: '0,00', taux: m[1], ttc: m[2], exonere: '*' };
        if (!c && etoile && m.length === 3 && j.length === 4) { aProuver.push('TVA « * » sans mention d\'exonération imprimée (autre régime, par exemple auto-liquidation)'); continue; }
        if (!c) { aProuver.push('colonnes d\'une facture non lues'); continue; }
        ouverte = { jour: f[1], pos: pos + ligne.indexOf(f[1]), nature: f[2].trim(), nbre: Number(f[3]), ht: enCentimes(c.ht), tva: enCentimes(c.tva), taux: c.taux, ttc: enCentimes(c.ttc), exonere: c.exonere };
      } else if (ref) {
        if (!ouverte) { aProuver.push('n° de facture sans ligne de facture'); continue; }
        factures.push({ ...ouverte, reference: ref[2], avoir: !!ref[1] });
        ouverte = null;
      } else if (/^TOTAL\b/.test(l) && !/^TOTAL PERIODE/.test(l)) {
        let m = jetons(l.replace(/^TOTAL/, '')).filter((x) => MONTANT.test(x)), p = pos, lg = ligne;
        // montants sur une ligne suivante (8 au plus), après des lignes vides ou de chiffres seuls (code de page) ; une ligne de texte arrête
        for (let k = i + 1; !m.length && k < lignes.length && k <= i + 8 && !/\p{L}/u.test(lignes[k]); k++) { p += lignes[k - 1].length + 1; lg = lignes[k]; m = jetons(lg).filter((x) => MONTANT.test(x)); if (m.length && jetons(lg).some((x) => !MONTANT.test(x))) m = []; }
        if (m.length) total = { montant: enCentimes(m[m.length - 1]), pos: p + lg.lastIndexOf(m[m.length - 1]) };
        break;
      }
      pos += ligne.length + 1;
    }
    if (ouverte) aProuver.push('facture sans n° imprimé');
  }
  if (!total) aProuver.push('TOTAL du détail introuvable');
  for (const x of factures) {
    if (x.ht + x.tva !== x.ttc) aProuver.push('HT + TVA ≠ TTC sur une facture');
    if (x.avoir !== x.ttc < 0) aProuver.push('avoir sans montant négatif, ou montant négatif sans « Avoir »');
    if (periode && periode.du && periode.au) {
      const d = `${periode.du.slice(0, 4)}-${x.jour.slice(3, 5)}-${x.jour.slice(0, 2)}`;
      if (d < periode.du || d > periode.au) aProuver.push('date d\'une facture hors de la période imprimée');
    }
  }
  const somme = factures.reduce((s, x) => s + x.ttc, 0), sp = prelevees.reduce((s, x) => s + x.montant, 0);
  if (total && totalPeriode && !(somme === total.montant && total.montant === totalPeriode.montant && totalPeriode.montant === sp)) aProuver.push('Σ factures, TOTAL, TOTAL PERIODE et « Factures prélevées » différents');
  return { aProuver: [...new Set(aProuver)], periode, numero, prelevees, totalPeriode, total, factures };
}

/**
 * Doc + faits d'un relevé de factures. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null, origine?: 'texte'|'ocr' }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: string[] }}
 */
export function faitsReleveFactures(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('relevé de factures : empreinte du PDF invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte);
  const lu = lireReleveFactures(texte);
  /** @type {[string, any][]} */ const faits = [];
  const fait = (/** @type {number} */ pos, /** @type {Record<string, any>} */ v) => faits.push([cleFait({ type: 'releve-factures', sha: f.octetsSha, position: pos, version: VERSION_FACTURES }), { ...v, texte_sha: texteSha }]);
  if (lu.periode) fait(lu.periode.pos, { periode_imprimee: lu.periode.brut, champs: { etiquette: 'periode' } });
  if (lu.numero) fait(lu.numero.pos, { reference: lu.numero.brut, champs: { etiquette: 'numero' } });
  if (lu.total) fait(lu.total.pos, { montant: lu.total.montant, champs: { etiquette: 'total' } });
  if (lu.totalPeriode) fait(lu.totalPeriode.pos, { montant: lu.totalPeriode.montant, champs: { etiquette: 'total_periode' } });
  for (const p of lu.prelevees) fait(p.pos, { montant: p.montant, champs: { etiquette: 'prelevees' } });
  for (const x of lu.factures) fait(x.pos, { reference: x.reference, montant: x.ttc, periode_imprimee: x.jour, libelle_imprime: masquerTexte(x.nature).texte,
    champs: { etiquette: x.avoir ? 'avoir' : 'facture', nbre: x.nbre, ht: x.ht, tva: x.tva, taux: x.taux, ...(x.exonere ? { exonere: x.exonere } : {}) } });
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_FACTURES), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: (texte.match(/\f/g) || []).length + 1, origine: f.origine === 'ocr' ? 'ocr' : 'texte', version_code: VERSION_FACTURES, texte_sha: texteSha }]);
  return { doc, faits, aProuver: lu.aProuver };
}

/**
 * Lecture d'un document tirée de ses faits (ce que les jeux jugent, sans relire le PDF). Année des « jj/mm » = celle de la période.
 * @param {[string, any][]} faits
 * @returns {{ du: string | null, au: string | null, total: number | null, totalPeriode: number | null, prelevees: number, factures: { cle: string, reference: string, montant: number, date: string | null, avoir: boolean, ht: number | null, tva: number | null }[] }}
 */
export function lectureFactures(faits) {
  const par = (/** @type {string} */ e) => faits.filter(([, v]) => v.champs && v.champs.etiquette === e);
  const p = par('periode')[0];
  const m = p ? /^(\d\d\.\d\d\.\d{4}) au (\d\d\.\d\d\.\d{4})$/.exec(String(p[1].periode_imprimee)) : null;
  const du = m ? iso(m[1]) : null, au = m ? iso(m[2]) : null;
  const factures = [...par('facture'), ...par('avoir')].map(([cle, v]) => ({ cle, reference: String(v.reference), montant: v.montant, avoir: v.champs.etiquette === 'avoir', ht: v.champs.ht ?? null, tva: v.champs.tva ?? null,
    date: du ? `${du.slice(0, 4)}-${String(v.periode_imprimee).slice(3, 5)}-${String(v.periode_imprimee).slice(0, 2)}` : null }));
  return { du, au, total: par('total')[0]?.[1].montant ?? null, totalPeriode: par('total_periode')[0]?.[1].montant ?? null, prelevees: par('prelevees').reduce((s, [, v]) => s + v.montant, 0), factures };
}
