// Lot FCI-31b-2 (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-31b2.md v3 relu « pro ») : historique ANNUEL des
// opérations du compte-titres (CSV écrit par le robot du PC, pc/titres-cragr.mjs csvOperations, D282 : recopie de la page
// « Historique » de la banque, jamais calculée) lu une fois et rangé en FAITS (api/_faits.js). Texte UTF-8 envoyé par le robot.
// En-tête exact « Date;Opération;Valeur;Quantité;Montant net;Frais;Compte;Lu le » (BOM et guillemets enlevés), sinon « format non lu ».
// Faits : un par opération (periode_imprimee = date « jj/mm/aaaa » recopiée, libelle_imprime = type, montant = montant net avec
// le SIGNE IMPRIMÉ, champs { quantite, frais, valeur }) ; un fait « lu-le » (date de lecture recopiée). La colonne Compte n'est
// JAMAIS gardée. Contrôles (tout échec = document « à prouver », aucune ligne prouvée : un historique incomplet ne prouve rien) :
// type hors table fermée TYPES ; montant sans signe imprimé ; signe contraire au type ; dates d'une seule année ; « Lu le » au
// format AAAA-MM-JJ, le même sur toutes les lignes, après le 31/12 de l'année (historique de l'année entière) ; au moins une opération.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';
import { enCentimes } from './releve-factures.js';

const req = createRequire(import.meta.url);
export const VERSION_TITRES = req('../../config/lecteurs.json').historiquetitres;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
export const ENTETE = ['Date', 'Opération', 'Valeur', 'Quantité', 'Montant net', 'Frais', 'Compte', 'Lu le'];
/** types d'opération lus et leur signe imprimé attendu (table fermée) */
export const TYPES = { 'ACHAT COMPTANT': '-', 'VENTE COMPTANT': '+', 'PAIEMENT DE COUPON': '+' };
const MONTANT = /^([+-])? ?(\d{1,3}(?: \d{3})*,\d{2}) €$/;
const DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;

/** champs d'une ligne « "a";"b";… » (guillemets doublés permis) ; null si la ligne n'a pas ce format */
const champs = (/** @type {string} */ l) => { const out = []; const re = /"((?:[^"]|"")*)"(;|$)/y; let m; re.lastIndex = 0; while (re.lastIndex < l.length && (m = re.exec(l))) { out.push(m[1].replace(/""/g, '"')); if (!m[2]) break; } return re.lastIndex === l.length || (m && !m[2]) ? out : null; };

/** @param {string} texte */
export function lireHistoriqueTitres(texte) {
  /** @type {string[]} */ const aProuver = [];
  const t = String(texte || ''), debut = t.startsWith('\ufeff') ? 1 : 0;
  const lignes = t.slice(debut).split('\n');
  const tete = champs(lignes[0].replace(/\r$/, ''));
  if (!tete || tete.join(';') !== ENTETE.join(';')) return { aProuver: ['format non lu (en-tête différent de l\'historique du compte-titres)'], operations: [], luLe: null, annee: null };
  /** @type {any[]} */ const operations = [];
  let pos = debut + lignes[0].length + 1;
  /** @type {Set<string>} */ const lus = new Set(); let luPos = null;
  for (const brut of lignes.slice(1)) {
    const l = brut.replace(/\r$/, '');
    if (l.trim()) {
      const c = champs(l);
      if (!c || c.length !== ENTETE.length) aProuver.push('ligne de l\'historique illisible');
      else {
        const [date, type, valeur, quantite, montant, frais, , luLe] = c;
        const d = DATE.exec(date), m = MONTANT.exec(montant), f = MONTANT.exec(frais);
        lus.add(luLe); if (luPos === null) luPos = pos + l.lastIndexOf(`"${luLe}"`) + 1;
        if (!d) aProuver.push('date d\'opération illisible');
        else if (!(type in TYPES)) aProuver.push('opération de type non lu');
        else if (!m || !f) aProuver.push('montant ou frais illisible');
        else if (!m[1]) aProuver.push('signe non imprimé');
        else if (m[1] !== /** @type {Record<string, string>} */ (TYPES)[type]) aProuver.push('signe contraire au type d\'opération');
        else operations.push({ date, iso: `${d[3]}-${d[2]}-${d[1]}`, type, valeur, quantite, montant: (m[1] === '-' ? -1 : 1) * enCentimes(m[2]), frais: enCentimes(f[2]), pos: pos + l.indexOf(`"${montant}"`) + 1 });
      }
    }
    pos += brut.length + 1;
  }
  const annees = new Set(operations.map((o) => o.iso.slice(0, 4)));
  const annee = annees.size === 1 ? [...annees][0] : null;
  if (!operations.length && !aProuver.length) aProuver.push('aucune opération dans l\'historique');
  if (annees.size > 1) aProuver.push('dates d\'opération sur plusieurs années');
  const luLe = lus.size === 1 ? [...lus][0] : null;
  if (lus.size > 1) aProuver.push('« Lu le » différent selon les lignes');
  else if (luLe !== null && !/^\d{4}-\d{2}-\d{2}$/.test(luLe)) aProuver.push('« Lu le » illisible (AAAA-MM-JJ attendu)');
  else if (luLe && annee && luLe <= `${annee}-12-31`) aProuver.push('historique lu avant la fin de l\'année (« Lu le » au plus tard le 31/12) : année peut-être incomplète');
  return { aProuver: [...new Set(aProuver)], operations, luLe: luLe ? { date: luLe, pos: /** @type {number} */ (luPos) } : null, annee };
}

/**
 * Doc + faits. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: string[] }}
 */
export function faitsHistoriqueTitres(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('historique des titres : empreinte du fichier invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte), lu = lireHistoriqueTitres(texte);
  /** @type {[string, any][]} */ const faits = [];
  const fait = (/** @type {number} */ pos, /** @type {Record<string, any>} */ v) => faits.push([cleFait({ type: 'historique-titres', sha: f.octetsSha, position: pos, version: VERSION_TITRES }), { ...v, texte_sha: texteSha }]);
  if (lu.luLe) fait(lu.luLe.pos, { periode_imprimee: lu.luLe.date, champs: { etiquette: 'lu-le' } });
  for (const o of lu.operations) fait(o.pos, { periode_imprimee: o.date, libelle_imprime: o.type, montant: o.montant, champs: { etiquette: 'operation', quantite: o.quantite, frais: o.frais, valeur: o.valeur } });
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_TITRES), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: null, origine: 'tableur', version_code: VERSION_TITRES, texte_sha: texteSha }]);
  return { doc, faits, aProuver: lu.aProuver };
}

/**
 * Lecture tirée des faits (lot FCI-B2-3-1 : frais imprimés en plus, pour la preuve des pièces de titres de l'inventaire). Période = première et dernière date d'opération ; année = celle des opérations.
 * @param {[string, any][]} faits
 * @returns {{ du: string | null, au: string | null, luLe: string | null, operations: { cle: string, date: string, type: string, montant: number, frais: number, valeur: string, quantite: string }[] }}
 */
export function lectureTitres(faits) {
  const operations = faits.filter(([, v]) => v.champs && v.champs.etiquette === 'operation').map(([cle, v]) => {
    const d = DATE.exec(String(v.periode_imprimee));
    // lot FCI-B2-3-4b : valeur (« NOM - ISIN ») et quantité imprimées, déjà dans les faits, pour la preuve de la plus-value de cession
    return { cle, date: d ? `${d[3]}-${d[2]}-${d[1]}` : '', type: String(v.libelle_imprime), montant: v.montant, frais: v.champs.frais, valeur: String(v.champs.valeur || ''), quantite: String(v.champs.quantite || '') };
  });
  const dates = operations.map((o) => o.date).filter(Boolean).sort();
  const l = faits.find(([, v]) => v.champs && v.champs.etiquette === 'lu-le');
  return { du: dates[0] || null, au: dates[dates.length - 1] || null, luLe: l ? String(l[1].periode_imprimee) : null, operations };
}
