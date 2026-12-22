// Lot FCI-31b-2 (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-31b2.md v3 relu « pro ») : relevé ANNUEL des dépôts à
// terme (DAT) du Crédit Agricole lu une fois et rangé en FAITS (api/_faits.js). Texte « pdftotext -layout » ou OCR (scan) envoyé
// par le robot « Journal de banque ». Valeurs IMPRIMÉES seulement : un fait par bloc de contrat du « DÉTAIL DE VOS PRODUITS » :
//   libelle_imprime = désignation, periode_imprimee = « du jj.mm.aaaa au jj.mm.aaaa » des intérêts nets versés (recopiée),
//   montant = intérêts nets versés, champs { etiquette: "contrat", souscrit (jj.mm.aaaa recopié), capital, bruts, icne, icne_du }.
// AUCUN versement n'est imprimé (seulement le total de l'année par contrat) : le lien aux lignes de banque se fait par total annuel
// (Note 31b-2 du plan action 31), dans compta/faits/banque-entite.js. Le n° du contrat imprimé n'est JAMAIS gardé.
// Contrôles (tout échec = document « à prouver ») : nombre de blocs = lignes de la synthèse ; désignation, date d'émission et
// capital du bloc = synthèse ; nets, bruts et période lus dans chaque bloc ; bruts ≥ nets ; période d'une seule année, non inversée.
// Ces contrôles ne portent pas sur le montant des intérêts : en OCR, seule l'égalité du groupe (banque-entite.js) le protège.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';
import { enCentimes } from './releve-factures.js';

const req = createRequire(import.meta.url);
export const VERSION_DAT = req('../../config/lecteurs.json').relevedat;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const M = '-?\\d{1,3}(?:[ .]\\d{3})*,\\d\\d';
const D = '\\d\\d\\.\\d\\d\\.\\d{4}';
const iso = (/** @type {string} */ d) => { const m = /^(\d\d)\.(\d\d)\.(\d{4})$/.exec(d); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
/** désignation comparable : majuscules sans accents, espaces simples */
export const designationNette = (/** @type {string} */ s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

/**
 * @param {string} texte
 * @returns {{ aProuver: string[], synthese: any[], contrats: any[] }}
 */
export function lireReleveDat(texte) {
  /** @type {string[]} */ const aProuver = [];
  const t = String(texte || '');
  if (!/Relev[ée] DAT/i.test(t) || !/D[ÉE]TAIL DE VOS PRODUITS/.test(t)) return { aProuver: ['format non lu (« Relevé DAT » ou « DÉTAIL DE VOS PRODUITS » absent)'], synthese: [], contrats: [] };
  const s0 = t.search(/SYNTH[ÈE]SE DE VOTRE CONTRAT/), d0 = t.search(/D[ÉE]TAIL DE VOS PRODUITS/);
  /** @type {any[]} */ const synthese = [];
  if (s0 < 0 || s0 > d0) aProuver.push('synthèse du contrat introuvable');
  else for (const l of t.slice(s0, d0).split('\n')) {
    const m = new RegExp(`^\\s*(\\S.*?)\\s{2,}(${D})\\s+(${D})\\s+(${M})\\s+(${M})\\s*$`).exec(l);
    if (m) synthese.push({ designation: designationNette(m[1]), emission: m[2], capital: enCentimes(m[4]) });
  }
  if (!synthese.length) aProuver.push('aucune ligne lue dans la synthèse');
  // blocs du détail : « <désignation> / Souscrit le jj.mm.aaaa / … » jusqu'au bloc suivant
  const det = t.slice(d0), starts = [...det.matchAll(new RegExp(`^[ \\t]*Souscrit le (${D})[ \\t]*$`, 'gm'))];
  /** @type {any[]} */ const contrats = [];
  starts.forEach((m, k) => {
    const avant = det.slice(0, m.index).split('\n').map((x) => x.trim()).filter(Boolean);
    const designation = designationNette(avant[avant.length - 1] || '');
    const bloc = det.slice(/** @type {number} */ (m.index), k + 1 < starts.length ? starts[k + 1].index : det.length), base = d0 + /** @type {number} */ (m.index);
    const un = (/** @type {RegExp} */ re) => { const r = [...bloc.matchAll(re)]; return r.length === 1 ? r[0] : null; };
    const cap = un(new RegExp(`Montant souscription initiale\\s*:\\s*(${M})`, 'g'));
    const nets = un(new RegExp(`Int[ée]r[êe]ts nets vers[ée]s du (${D}) au (${D})\\s+(${M})`, 'g'));
    const bruts = un(new RegExp(`Int[ée]r[êe]ts bruts\\s+(${M})`, 'g'));
    const icne = un(new RegExp(`Int[ée]r[êe]ts courus non [ée]chus du (${D}) au (${D})(?:\\s*\\(\\d\\))?\\s+(${M})`, 'g'));
    if (!cap || !nets || !bruts) { aProuver.push('bloc de contrat incomplet (capital, intérêts nets versés ou bruts non lus une seule fois)'); return; }
    contrats.push({ designation, souscrit: m[1], capital: enCentimes(cap[1]), du: nets[1], au: nets[2], nets: enCentimes(nets[3]), bruts: enCentimes(bruts[1]),
      icne: icne ? enCentimes(icne[3]) : null, icne_du: icne ? `${icne[1]} au ${icne[2]}` : null,
      pos: base + /** @type {number} */ (nets.index) + nets[0].lastIndexOf(nets[3]) });
  });
  if (!starts.length) aProuver.push('aucun bloc de contrat (« Souscrit le ») dans le détail');
  if (synthese.length && contrats.length !== synthese.length) aProuver.push('nombre de blocs de contrat différent de la synthèse');
  contrats.forEach((c, i) => {
    const s = synthese[i];
    if (s && (s.designation !== c.designation || s.emission !== c.souscrit || s.capital !== c.capital)) aProuver.push('bloc de contrat différent de sa ligne de synthèse (désignation, date ou capital)');
    if (c.bruts < c.nets) aProuver.push('intérêts bruts inférieurs aux nets');
    const du = iso(c.du), au = iso(c.au);
    if (!du || !au || du > au || du.slice(0, 4) !== au.slice(0, 4)) aProuver.push('période des intérêts inversée ou sur deux années');
  });
  return { aProuver: [...new Set(aProuver)], synthese, contrats };
}

/**
 * Doc + faits. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null, origine?: 'texte'|'ocr' }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: string[] }}
 */
export function faitsReleveDat(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('relevé DAT : empreinte du PDF invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte), lu = lireReleveDat(texte);
  const faits = lu.contrats.map((c) => /** @type {[string, any]} */ ([cleFait({ type: 'releve-dat', sha: f.octetsSha, position: c.pos, version: VERSION_DAT }), {
    libelle_imprime: c.designation, periode_imprimee: `du ${c.du} au ${c.au}`, montant: c.nets, texte_sha: texteSha,
    champs: { etiquette: 'contrat', souscrit: c.souscrit, capital: c.capital, bruts: c.bruts, icne: c.icne, icne_du: c.icne_du } }]));
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_DAT), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: (texte.match(/\f/g) || []).length + 1, origine: f.origine === 'ocr' ? 'ocr' : 'texte', version_code: VERSION_DAT, texte_sha: texteSha }]);
  return { doc, faits, aProuver: lu.aProuver };
}

/**
 * Lecture tirée des faits (sans relire le PDF). @param {[string, any][]} faits
 * @returns {{ du: string | null, au: string | null, contrats: { cle: string, designation: string, souscrit: string | null, nets: number, bruts: number, du: string | null, au: string | null, icne: number | null, icneAu: string | null }[] }}
 */
export function lectureDat(faits) {
  const contrats = faits.filter(([, v]) => v.champs && v.champs.etiquette === 'contrat').map(([cle, v]) => {
    const m = /^du (\S+) au (\S+)$/.exec(String(v.periode_imprimee));
    // lot FCI-B2-1b-1 : intérêts courus non échus imprimés (déjà dans les faits) et date de fin de leur période, pour l'inventaire
    const ic = /^(\S+) au (\S+)$/.exec(String(v.champs.icne_du || ''));
    return { cle, designation: String(v.libelle_imprime), souscrit: iso(String(v.champs.souscrit)), nets: v.montant, bruts: v.champs.bruts, du: m ? iso(m[1]) : null, au: m ? iso(m[2]) : null,
      icne: Number.isInteger(v.champs.icne) ? v.champs.icne : null, icneAu: ic ? iso(ic[2]) : null };
  });
  const dus = contrats.map((c) => c.du).filter(Boolean).sort(), aus = contrats.map((c) => c.au).filter(Boolean).sort();
  return { du: dus[0] || null, au: aus[aus.length - 1] || null, contrats };
}
