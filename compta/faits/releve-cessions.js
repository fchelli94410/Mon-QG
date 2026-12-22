// Lot FCI-B2-3-4a (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-3-4.md v2.1, relu « pro ») : relevé ANNUEL des
// cessions de valeurs mobilières de la banque du compte-titres, lu une fois et rangé en FAITS (api/_faits.js). Texte « pdftotext
// -layout » ou OCR en colonnes (scan) envoyé par le robot « Journal de banque ». Valeurs IMPRIMÉES seulement :
//   - période « Relevé du jj.mm.aaaa au jj.mm.aaaa » (une seule, une année entière) ;
//   - « montant de vos moins-values s'élève à : M Euros » (une seule fois ; seul 0,00 est accepté : ligne de perte jamais vue) ;
//   - montant globalisé des plus-values par taux d'abattement, lu SEULEMENT entre « Montant globalisé des plus-values » et « Rappel » ;
//   - une cession par LIGNE ISIN « <ISIN de 12 caractères> <taux> % <montant brut de la cession> <gain brut> », désignation = ligne non
//     vide précédente, date = ligne non vide suivante (jj.mm.aaaa). L'ISIN est gardé tel qu'imprimé (code public de la valeur).
// Le numéro du compte-titres imprimé n'est JAMAIS gardé (seuls les faits ci-dessus le sont).
// Contrôles (tout échec = document « à prouver ») : titre en casse exacte une fois ; période une fois, du 01/01 au 31/12 d'une même
// année ; moins-values lues une fois et nulles ; 1 à 3 totaux de taux distincts, aucune autre ligne dans leur zone ; Σ gains des
// cessions PAR TAUX = total imprimé de ce taux (taux sans cession = 0) ; chaque date dans la période ; au moins une cession ; gain
// négatif = perte (format non lu) ; tout mot de 12 caractères au format ISIN dans le détail qui n'est pas une ligne de cession lue.
// Relecture 1 (lot B2-3-4a) : désignation = ligne de NOM (majuscules, au moins 3 lettres, ni « COMPTE » ni suite de 8 chiffres)
// précédée de la date du groupe précédent ou de la fin d'en-tête (« abattement en Euros ») ; date réelle (31.02 refusé) ; toute
// ligne du détail « … % <montant> <montant> » non comprise → à prouver ; taux d'abattement dans la liste fermée TAUX.
// Le montant brut de cession n'a pas de contrôle interne : il n'est utilisé qu'avec le contrôle brut = net + frais de l'historique.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';
import { enCentimes } from './releve-factures.js';

const req = createRequire(import.meta.url);
export const VERSION_CESSIONS = req('../../config/lecteurs.json').relevecessions;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
/** montant imprimé : groupes de milliers séparés par un espace (normal, insécable, fin) ou sans séparateur */
const M = '\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+,\\d\\d|\\d+,\\d\\d';
const D = '\\d\\d\\.\\d\\d\\.\\d{4}';
const ISIN = '[A-Z]{2}[A-Z0-9]{10}';
const iso = (/** @type {string} */ d) => {
  const m = /^(\d\d)\.(\d\d)\.(\d{4})$/.exec(d); if (!m) return null;
  const x = `${m[3]}-${m[2]}-${m[1]}`, t = Date.parse(`${x}T12:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === x ? x : null;
};
/** taux d'abattement pour durée de détention imprimés par ce relevé (régime des gains de cession des particuliers, CGI art. 150-0 D : 0, 50, 65 %) */
export const TAUX = ['0', '50', '65'];
/** ligne de nom d'une valeur : majuscules, au moins 3 lettres, jamais un n° de compte */
const estNom = (/** @type {string} */ l) => { const x = l.trim(); return /^[A-Z0-9][A-Z0-9 .&'\-]*$/.test(x) && (x.match(/[A-Z]/g) || []).length >= 3 && !/COMPTE/.test(x) && !/\d{8,}/.test(x); };
const cents = (/** @type {string} */ s) => enCentimes(String(s).replace(/[\u00a0\u202f]/g, ' '));
export const TITRE_CESSIONS = 'Relevé annuel des cessions de valeurs mobilières';

/**
 * @param {string} texte
 * @returns {{ aProuver: string[], du: string | null, au: string | null, moinsValues: number | null, totaux: { taux: string, montant: number, pos: number }[], cessions: { designation: string, isin: string, taux: string, brut: number, gain: number, date: string, pos: number }[], periodePos: number | null, moinsPos: number | null }}
 */
export function lireReleveCessions(texte) {
  /** @type {string[]} */ const aProuver = [];
  const t = String(texte || '');
  const vide = { du: null, au: null, moinsValues: null, totaux: [], cessions: [], periodePos: null, moinsPos: null };
  if (t.split(TITRE_CESSIONS).length - 1 !== 1) return { aProuver: [`format non lu (titre « ${TITRE_CESSIONS} » absent ou répété)`], ...vide };
  const per = [...t.matchAll(new RegExp(`Relev[ée] du (${D}) au (${D})`, 'g'))];
  /** @type {string | null} */ let du = null, au = null, periodePos = null;
  if (per.length !== 1) aProuver.push('période « Relevé du … au … » absente ou répétée');
  else {
    du = iso(per[0][1]); au = iso(per[0][2]); periodePos = /** @type {number} */ (per[0].index);
    if (!du || !au || du.slice(5) !== '01-01' || au.slice(5) !== '12-31' || du.slice(0, 4) !== au.slice(0, 4)) aProuver.push('période imprimée autre qu\'une année entière (01/01 au 31/12)');
  }
  const mv = [...t.matchAll(new RegExp(`montant de vos moins-values s'[ée]l[èe]ve [àa] : (-?(?:${M})) Euros`, 'g'))];
  /** @type {number | null} */ let moinsValues = null, moinsPos = null;
  if (mv.length !== 1) aProuver.push('montant des moins-values absent ou répété');
  else {
    moinsValues = cents(mv[0][1].replace(/^-/, '')) * (mv[0][1].startsWith('-') ? -1 : 1); moinsPos = /** @type {number} */ (mv[0].index) + mv[0][0].indexOf(mv[0][1]);
    if (moinsValues !== 0) aProuver.push('moins-values imprimées non nulles : perte (format non lu)');
  }
  // totaux par taux : zone entre « Montant globalisé des plus-values » et « Rappel »
  /** @type {{ taux: string, montant: number, pos: number }[]} */ const totaux = [];
  const z0 = t.search(/Montant globalis[ée] des plus-values/), z1 = z0 < 0 ? -1 : t.indexOf('Rappel', z0);
  if (z0 < 0 || z1 < 0) aProuver.push('zone des totaux des plus-values introuvable');
  else {
    const debut = t.indexOf('\n', z0) + 1; let pos = debut;
    for (const l of t.slice(debut, z1).split('\n')) {
      const m = new RegExp(`^\\s*(\\d{1,2}) ?%\\s+(${M})\\s*$`).exec(l);
      if (m && !TAUX.includes(m[1])) aProuver.push('taux d\'abattement hors liste dans les totaux');
      else if (m) totaux.push({ taux: m[1], montant: cents(m[2]), pos: pos + l.lastIndexOf(m[2]) });
      else if (l.trim() && !/^\s*Rappel/.test(l)) aProuver.push('ligne non lue dans la zone des totaux des plus-values');
      pos += l.length + 1;
    }
    if (!totaux.length || totaux.length > 3) aProuver.push('nombre de totaux par taux hors 1 à 3');
    if (new Set(totaux.map((x) => x.taux)).size !== totaux.length) aProuver.push('taux répété dans les totaux');
  }
  // cessions : une par ligne ISIN du détail
  const d0 = t.search(/D[ée]tail des cessions/);
  /** @type {{ designation: string, isin: string, taux: string, brut: number, gain: number, date: string, pos: number }[]} */ const cessions = [];
  if (d0 < 0) aProuver.push('détail des cessions introuvable');
  else {
    const lignes = t.slice(d0).split('\n'), debuts = [];
    let p = d0; for (const l of lignes) { debuts.push(p); p += l.length + 1; }
    const nonVide = (/** @type {number} */ i, /** @type {number} */ pas) => { for (let j = i + pas; j >= 0 && j < lignes.length; j += pas) if (lignes[j].trim()) return j; return -1; };
    /** @type {Set<number>} */ const comprises = new Set();
    lignes.forEach((l, i) => {
      const m = new RegExp(`^\\s*(${ISIN})\\s+(\\d{1,2}) ?%\\s+(${M})\\s+(-?)(${M})\\s*$`).exec(l);
      if (!m) return;
      comprises.add(i);
      if (m[4]) { aProuver.push('perte imprimée sur une cession (format non lu)'); return; }
      if (!TAUX.includes(m[2])) { aProuver.push('taux d\'abattement hors liste sur une cession'); return; }
      const a = nonVide(i, -1), b = nonVide(i, 1), avant = a >= 0 ? nonVide(a, -1) : -1;
      const date = b >= 0 ? new RegExp(`^\\s*(${D})\\s*$`).exec(lignes[b]) : null;
      const tete = avant >= 0 && (/abattement en Euros/.test(lignes[avant]) || (comprises.has(avant) && new RegExp(`^\\s*${D}\\s*$`).test(lignes[avant])));
      if (a < 0 || !date || !iso(date[1]) || comprises.has(a) || !estNom(lignes[a]) || !tete) { aProuver.push('groupe de cession incomplet (désignation ou date non lue)'); return; }
      comprises.add(a); comprises.add(b);
      cessions.push({ designation: lignes[a].trim().replace(/\s+/g, ' '), isin: m[1], taux: m[2], brut: cents(m[3]), gain: cents(m[5]), date: date[1], pos: debuts[i] + l.lastIndexOf(m[5]) });
    });
    lignes.forEach((l, i) => {
      if (comprises.has(i)) return;
      if (new RegExp(`\\b${ISIN}\\b`).test(l) || new RegExp(`%\\s+(?:${M})\\s+-?(?:${M})\\s*$`).test(l)) aProuver.push('ligne de cession non lue (code ISIN hors format)');
    });
  }
  if (!cessions.length) aProuver.push('aucune cession lue');
  for (const c of cessions) { const d = iso(c.date); if (!d || !du || !au || d < du || d > au) aProuver.push('cession datée hors de la période imprimée'); }
  const parTaux = new Map(); for (const c of cessions) parTaux.set(c.taux, (parTaux.get(c.taux) || 0) + c.gain);
  for (const x of totaux) if ((parTaux.get(x.taux) || 0) !== x.montant) aProuver.push('total imprimé d\'un taux ≠ Σ des gains de ses cessions');
  for (const k of parTaux.keys()) if (!totaux.some((x) => x.taux === k)) aProuver.push('taux d\'une cession sans total imprimé');
  return { aProuver: [...new Set(aProuver)], du, au, moinsValues, totaux, cessions, periodePos, moinsPos };
}

/**
 * Doc + faits. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null, origine?: 'texte'|'ocr' }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: string[] }}
 */
export function faitsReleveCessions(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('relevé des cessions : empreinte du PDF invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte), lu = lireReleveCessions(texte);
  /** @type {[string, any][]} */ const faits = [];
  const fait = (/** @type {number} */ pos, /** @type {Record<string, any>} */ v) => faits.push([cleFait({ type: 'releve-cessions', sha: f.octetsSha, position: pos, version: VERSION_CESSIONS }), { ...v, texte_sha: texteSha }]);
  if (lu.du && lu.au && lu.periodePos !== null) fait(lu.periodePos, { periode_imprimee: `du ${lu.du} au ${lu.au}`, champs: { etiquette: 'periode' } });
  if (lu.moinsValues !== null && lu.moinsPos !== null) fait(lu.moinsPos, { montant: lu.moinsValues, champs: { etiquette: 'moins-values' } });
  for (const x of lu.totaux) fait(x.pos, { montant: x.montant, champs: { etiquette: 'total', taux: x.taux } });
  for (const c of lu.cessions) fait(c.pos, { periode_imprimee: c.date, libelle_imprime: c.designation, montant: c.gain, champs: { etiquette: 'cession', brut: c.brut, taux: c.taux, isin: c.isin } });
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_CESSIONS), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: (texte.match(/\f/g) || []).length + 1, origine: f.origine === 'ocr' ? 'ocr' : 'texte', version_code: VERSION_CESSIONS, texte_sha: texteSha }]);
  return { doc, faits, aProuver: lu.aProuver };
}

/**
 * Lecture tirée des faits (sans relire le PDF). @param {[string, any][]} faits
 * @returns {{ du: string | null, au: string | null, moinsValues: number | null, totaux: { taux: string, montant: number }[], cessions: { cle: string, date: string | null, designation: string, isin: string, taux: string, brut: number, gain: number }[] }}
 */
export function lectureCessions(faits) {
  const de = (/** @type {string} */ e) => faits.filter(([, v]) => v.champs && v.champs.etiquette === e);
  const p = de('periode')[0], m = p ? /^du (\S+) au (\S+)$/.exec(String(p[1].periode_imprimee)) : null, mv = de('moins-values')[0];
  return {
    du: m ? m[1] : null, au: m ? m[2] : null, moinsValues: mv ? mv[1].montant : null,
    totaux: de('total').map(([, v]) => ({ taux: String(v.champs.taux), montant: v.montant })),
    cessions: de('cession').map(([cle, v]) => ({ cle, date: iso(String(v.periode_imprimee)), designation: String(v.libelle_imprime), isin: String(v.champs.isin), taux: String(v.champs.taux), brut: v.champs.brut, gain: v.montant })),
  };
}
