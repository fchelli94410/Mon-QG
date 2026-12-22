// Lot FCI-31b-2 (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-31b2.md v3 relu « pro ») : relevé ANNUEL d'épargne
// professionnelle (compte excédent) du Crédit Agricole lu une fois et rangé en FAITS (api/_faits.js). Valeurs IMPRIMÉES seulement :
//   « valorisation » × 2 (periode_imprimee = date « AU jj.mm.aaaa » recopiée, montant) : début (31.12 de l'année d'avant) et fin ;
//   « crediteurs » / « debiteurs » (totaux des mouvements de l'année, signe imprimé) ;
//   « interets » (intérêts bruts versés sur le compte pour cette période), champs { icne (intérêts courus non échus), icne_au }.
// v2 (lot C2-2c5) : nom du produit suivi d'un chiffre (« COMPTE EXCEDENT PROFESSIONNEL 2 ») accepté pour trouver le n° imprimé.
// AUCUN n° de compte n'est gardé (règle de releve-factures.js) : le relevé est rangé pour le compte de suivi de son entrée de config.
// Contrôles (tout échec = document « à prouver ») : un seul compte imprimé (un seul n° distinct, un seul « Souscrit le ») ;
// deux valorisations datées du 31.12 de deux années qui se suivent ; valorisation début + créditeurs − débiteurs = valorisation fin ;
// intérêts bruts versés lus une seule fois.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';
import { enCentimes } from './releve-factures.js';

const req = createRequire(import.meta.url);
export const VERSION_EPARGNE = req('../../config/lecteurs.json').releveepargne;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const M = '[+-]?\\d{1,3}(?:[ .]\\d{3})*,\\d\\d';
const D = '\\d\\d\\.\\d\\d\\.\\d{4}';
const iso = (/** @type {string} */ d) => { const m = /^(\d\d)\.(\d\d)\.(\d{4})$/.exec(d); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
const cts = (/** @type {string} */ s) => enCentimes(s.replace(/^\+/, ''));

/** @param {string} texte */
export function lireReleveEpargne(texte) {
  /** @type {string[]} */ const aProuver = [];
  const t = String(texte || '');
  if (!/EPARGNE PROFESSIONNELLE/i.test(t) || !/VALORISATION EN CAPITAL/.test(t)) return { aProuver: ['format non lu (« EPARGNE PROFESSIONNELLE » ou « VALORISATION EN CAPITAL » absent)'], valorisations: [], crediteurs: null, debiteurs: null, interets: null };
  // un seul compte : n° distincts imprimés sous une ligne « COMPTE … » (jamais gardés), un seul bloc « Souscrit le »
  const numeros = new Set([...t.matchAll(/^[ \t]*COMPTE [A-Z][A-Z0-9 ]*\n(?:[ \t]*\n)*[ \t]*n° ?(\d+)\b/gm)].map((m) => m[1].replace(/\s/g, '')));
  const souscrit = [...t.matchAll(/Souscrit le \d\d\.\d\d\.\d{4}/g)].length;
  if (numeros.size !== 1 || souscrit !== 1) aProuver.push('plusieurs comptes imprimés, ou compte introuvable');
  const valorisations = [...t.matchAll(new RegExp(`VALORISATION EN CAPITAL[^\\n]*(?:\\n[^\\n]*?){0,3}?\\bAU (${D})\\s+(${M})`, 'g'))]
    .map((m) => ({ date: m[1], montant: cts(m[2]), pos: /** @type {number} */ (m.index) + m[0].lastIndexOf(m[2]) }));
  const un = (/** @type {RegExp} */ re, /** @type {string} */ quoi) => { const r = [...t.matchAll(re)]; if (r.length !== 1) { aProuver.push(`${quoi} non lu une seule fois`); return null; } return r[0]; };
  const cr = un(new RegExp(`Total des mouvements cr[ée]diteurs de l.ann[ée]e\\s+(${M})`, 'g'), 'total des mouvements créditeurs');
  const db = un(new RegExp(`Total des mouvements d[ée]biteurs de l.ann[ée]e\\s+(${M})`, 'g'), 'total des mouvements débiteurs');
  const it = un(new RegExp(`Int[ée]r[êe]ts bruts vers[ée]s sur le compte pour cette p[ée]riode\\s+(${M})`, 'g'), 'intérêts bruts versés');
  const ic = [...t.matchAll(new RegExp(`Int[ée]r[êe]ts courus non [ée]chus au (${D})(?:\\s*\\(\\d\\))?\\s+(${M})`, 'g'))];
  const at = (/** @type {RegExpMatchArray | null} */ m) => (m ? { montant: cts(m[1]), pos: /** @type {number} */ (m.index) + m[0].lastIndexOf(m[1]) } : null);
  const crediteurs = at(cr), debiteurs = at(db), interets = at(it);
  if (valorisations.length !== 2) aProuver.push('valorisations de début et de fin non lues (deux attendues)');
  else {
    const [a, b] = valorisations.map((v) => iso(v.date));
    if (!a || !b || !a.endsWith('-12-31') || !b.endsWith('-12-31') || Number(b.slice(0, 4)) !== Number(a.slice(0, 4)) + 1) aProuver.push('valorisations non datées du 31.12 de deux années qui se suivent');
    else if (crediteurs && debiteurs && valorisations[0].montant + crediteurs.montant - Math.abs(debiteurs.montant) !== valorisations[1].montant) aProuver.push('valorisation de début + créditeurs − débiteurs différente de la valorisation de fin');
  }
  if (interets && interets.montant < 0) aProuver.push('intérêts bruts versés négatifs');
  return { aProuver: [...new Set(aProuver)], valorisations, crediteurs, debiteurs, interets: interets ? { ...interets, icne: ic.length === 1 ? cts(ic[0][2]) : null, icne_au: ic.length === 1 ? ic[0][1] : null } : null };
}

/**
 * Doc + faits. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null, origine?: 'texte'|'ocr' }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: string[] }}
 */
export function faitsReleveEpargne(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('relevé d\'épargne : empreinte du PDF invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte), lu = lireReleveEpargne(texte);
  /** @type {[string, any][]} */ const faits = [];
  const fait = (/** @type {number} */ pos, /** @type {Record<string, any>} */ v) => faits.push([cleFait({ type: 'releve-epargne', sha: f.octetsSha, position: pos, version: VERSION_EPARGNE }), { ...v, texte_sha: texteSha }]);
  for (const v of lu.valorisations) fait(v.pos, { periode_imprimee: v.date, montant: v.montant, champs: { etiquette: 'valorisation' } });
  if (lu.crediteurs) fait(lu.crediteurs.pos, { montant: lu.crediteurs.montant, champs: { etiquette: 'crediteurs' } });
  if (lu.debiteurs) fait(lu.debiteurs.pos, { montant: lu.debiteurs.montant, champs: { etiquette: 'debiteurs' } });
  if (lu.interets) fait(lu.interets.pos, { montant: lu.interets.montant, champs: { etiquette: 'interets', icne: lu.interets.icne, icne_au: lu.interets.icne_au } });
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_EPARGNE), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: (texte.match(/\f/g) || []).length + 1, origine: f.origine === 'ocr' ? 'ocr' : 'texte', version_code: VERSION_EPARGNE, texte_sha: texteSha }]);
  return { doc, faits, aProuver: lu.aProuver };
}

/**
 * Lecture tirée des faits. Période = des deux valorisations (du = 31.12 de l'année d'avant, au = 31.12 de l'année).
 * @param {[string, any][]} faits
 * @returns {{ du: string | null, au: string | null, interets: { cle: string, montant: number, icne: number | null, icneAu: string | null } | null }}
 */
export function lectureEpargne(faits) {
  const dates = faits.filter(([, v]) => v.champs && v.champs.etiquette === 'valorisation').map(([, v]) => iso(String(v.periode_imprimee))).filter(Boolean).sort();
  const i = faits.find(([, v]) => v.champs && v.champs.etiquette === 'interets');
  // lot FCI-B2-1b-1 : intérêts courus non échus imprimés et leur date (déjà dans les faits), pour l'inventaire
  return { du: dates[0] || null, au: dates.length === 2 ? dates[1] : null, interets: i ? { cle: i[0], montant: i[1].montant,
    icne: Number.isInteger(i[1].champs.icne) ? i[1].champs.icne : null, icneAu: i[1].champs.icne_au ? iso(String(i[1].champs.icne_au)) : null } : null };
}
