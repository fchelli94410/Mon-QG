// Lot C1 (21/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c1.md v3 relu « pro ») : pièces d'une entité rangées en
// FAITS (api/_faits.js), une « sorte » à la fois, texte extrait par le robot (pdftotext -layout, OCR si scanné) :
//   gl  : grand livre du cabinet de l'exercice : une ligne « Total » par compte (débit, crédit, solde imprimés) ; le solde imprimé
//         doit valoir débit − crédit, sinon la ligne est refusée (« à prouver », jamais un chiffre réparé) ;
//   dat : relevé annuel du dépôt à terme : intérêts courus non échus imprimés (période + montant), intérêts versés imprimés.
// Une valeur = un fait, position = début de sa ligne dans le texte reçu, empreinte du texte jointe. Rien d'autre n'est gardé.
// Le jeu « <sorte>-<entité> » de l'exercice porte ce que le robot calcule (totaux par compte, valeurs par étiquette, à prouver).
// Fonctions pures.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait, cleJeu, cleFin } from '../../api/_faits.js';

const req = createRequire(import.meta.url);
const LECTEURS = req('../../config/lecteurs.json');
export const VERSIONS = { gl: LECTEURS['gl-entite'], dat: LECTEURS['dat-entite'] };
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const MT = String.raw`-?\d{1,3}(?:[ \u00a0.]\d{3})*,\d{2}`;
/** « -1 234,56 » → centimes entiers */ // inventé
export const centimes = (/** @type {string} */ s) => { const t = String(s).replace(/[ \u00a0.]/g, ''); const n = Number(t.replace('-', '').replace(',', '')); return t.startsWith('-') ? -n : n; };
const isoPoints = (/** @type {string} */ s) => { const m = /^(\d\d)[./](\d\d)[./](\d{4})$/.exec(s); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

/**
 * Grand livre : lignes « Compte X » puis « Total d c s » (2 ou 3 montants). Retourne les totaux et les lignes refusées.
 * @param {string} texte
 */
export function lireGrandLivre(texte) {
  /** @type {{ compte: string, lib: string, debit: number, credit: number, solde: number, position: number }[]} */ const comptes = [];
  /** @type {{ position: number, raison: string }[]} */ const refus = [];
  let pos = 0, courant = null;
  const lignes = String(texte).split('\n');
  // colonnes imprimées (elles se décalent d'une page à l'autre, avec le mot « Total ») : fins des colonnes débit, crédit, solde
  // lues sur la ligne Total à trois montants la plus proche ayant le même retrait du mot « Total » ; jamais supposées
  const MTG = new RegExp(MT, 'g'), TOT = /^\s+Total\s+(?!des |du )/;
  const retrait = (/** @type {string} */ l) => l.indexOf('Total');
  /** @type {(number[] | null)[]} */ const finsDe = lignes.map((l) => { const m = TOT.test(l) ? [...l.matchAll(MTG)] : []; return m.length === 3 ? m.map((x) => /** @type {number} */ (x.index) + x[0].length) : null; });
  const colonnes = (/** @type {number} */ i) => {
    const r = retrait(lignes[i]), ok = (/** @type {number} */ j) => finsDe[j] && Math.abs(retrait(lignes[j]) - r) <= 1;
    for (let n = 1; n < lignes.length; n++) { if (i - n >= 0 && ok(i - n)) return finsDe[i - n]; if (i + n < lignes.length && ok(i + n)) return finsDe[i + n]; }
    return null;
  };
  let i = -1;
  for (const l of lignes) {
    i++;
    const c = /^\s*Compte\s+([0-9A-Z]{2,12})\b\s*(.*)$/.exec(l);
    if (c) courant = { compte: c[1], lib: c[2].trim() };
    const t = /^\s+Total\s+(?!des |du )(.*)$/.exec(l);
    if (t && courant) {
      const mm = [...l.matchAll(new RegExp(MT, 'g'))], m = mm.map((x) => centimes(x[0]));
      let d = null, k = null, s = null;
      if (m.length === 3) [d, k, s] = m;
      else if (m.length === 2) {
        // deux montants : débit ou crédit selon la colonne imprimée du premier ; le second doit être dans la colonne du solde
        const f = colonnes(i), fin = (/** @type {RegExpMatchArray} */ x) => /** @type {number} */ (x.index) + x[0].length;
        if (f) {
          const a = fin(mm[0]), b = fin(mm[1]), pres = (/** @type {number} */ x, /** @type {number} */ c1, /** @type {number} */ c2) => Math.abs(x - c1) + 8 < Math.abs(x - c2);
          if (pres(b, f[2], f[1])) {
            s = m[1];
            if (pres(a, f[0], f[1])) [d, k] = [m[0], 0];
            else if (pres(a, f[1], f[0]) && pres(a, f[1], f[2])) [d, k] = [0, m[0]];
          }
        }
      }
      if (d === null || k === null || s === null || d - k !== s) refus.push({ position: pos, raison: `total du compte ${courant.compte} : solde imprimé ≠ débit − crédit ou montants illisibles` });
      else comptes.push({ ...courant, debit: d, credit: k, solde: s, position: pos });
      courant = null;
    }
    pos += l.length + 1;
  }
  return { comptes, refus };
}

/**
 * Relevé annuel de DAT : intérêts courus non échus « du X au Y » et intérêts versés « du X au Y » (montants imprimés).
 * @param {string} texte
 */
export function lireDatAnnuel(texte) {
  /** @type {{ etiquette: string, du: string, au: string, montant: number, position: number, libelle: string }[]} */ const v = [];
  let pos = 0;
  for (const l of String(texte).split('\n')) {
    const m = new RegExp(String.raw`(Int[ée]r[êe]ts (?:courus non [ée]chus|nets vers[ée]s))\s+du\s+(\d\d\.\d\d\.\d{4})\s+au\s+(\d\d\.\d\d\.\d{4}).*?\s(${MT})\s*$`, 'i').exec(l);
    if (m) {
      const du = isoPoints(m[2]), au = isoPoints(m[3]);
      if (du && au) v.push({ etiquette: /courus/i.test(m[1]) ? 'courus' : 'verses', du, au, montant: centimes(m[4]), position: pos, libelle: m[1] });
    }
    pos += l.length + 1;
  }
  return v;
}

/**
 * Faits d'une pièce. @param {'gl' | 'dat'} sorte @param {{ texte: string, nom: string, id: string, empreinte: string, modifie?: string | null, origine?: string }} p
 */
export function faitsPiece(sorte, p) {
  const version = VERSIONS[sorte];
  if (!version) throw new Error('sorte de pièce inconnue');
  const ts = sha(p.texte);
  /** @type {[string, any][]} */ const faits = [];
  if (sorte === 'gl') {
    const { comptes, refus } = lireGrandLivre(p.texte);
    for (const c of comptes) faits.push([cleFait({ type: 'gl', sha: p.empreinte, position: c.position, version }), { libelle_imprime: `Compte ${c.compte}`, reference: c.compte, montant: c.solde, champs: { debit: c.debit, credit: c.credit, solde: c.solde }, texte_sha: ts }]);
    return { doc: docDe(p, version, ts), faits, refus };
  }
  for (const x of lireDatAnnuel(p.texte)) faits.push([cleFait({ type: 'dat', sha: p.empreinte, position: x.position, version }), { libelle_imprime: x.libelle, periode_imprimee: `${x.du}/${x.au}`, date: x.au, montant: x.montant, champs: { etiquette: x.etiquette, du: x.du, au: x.au }, texte_sha: ts }]);
  return { doc: docDe(p, version, ts), faits, refus: [] };
}
const docDe = (/** @type {any} */ p, /** @type {string} */ version, /** @type {string} */ ts) => /** @type {[string, any]} */ ([cleDoc(p.empreinte, version), { nom: p.nom, sources: [p.id], modifie: p.modifie || null, pages: null, origine: p.origine === 'ocr' ? 'ocr' : 'texte', version_code: version, texte_sha: ts }]);

/**
 * Jeu « <sorte>-<entité> » de l'exercice. gl : totaux par compte ; dat : courus au 31/12 de l'exercice et intérêts versés dans
 * l'exercice. Valeur absente ou en double = « à prouver ».
 * @param {'gl' | 'dat'} sorte @param {string} entite @param {number} an @param {{ doc: [string, any], faits: [string, any][], refus: any[] }[]} lus @param {Date} maintenant
 */
export function jeuPieces(sorte, entite, an, lus, maintenant) {
  const mot = `${sorte}-${String(entite).toLowerCase()}`, version = VERSIONS[sorte];
  /** @type {string[]} */ const aProuver = [];
  let contenu;
  if (sorte === 'gl') {
    /** @type {Record<string, { debit: number, credit: number, solde: number }>} */ const totaux = {};
    for (const { faits } of lus) for (const [, v] of faits) {
      if (totaux[v.reference]) aProuver.push(`compte ${v.reference} imprimé deux fois`);
      totaux[v.reference] = { debit: v.champs.debit, credit: v.champs.credit, solde: v.champs.solde };
    }
    for (const { refus } of lus) for (const r of refus) aProuver.push(r.raison);
    if (!lus.length) aProuver.push('grand livre de l\'exercice absent');
    contenu = { regle: 'totaux imprimés par compte du grand livre du cabinet (« Total »), solde = débit − crédit vérifié', version_code: version, docs: lus.map((x) => x.doc[0]), totaux, a_prouver: aProuver };
  } else {
    const tous = lus.flatMap((x) => x.faits.map(([k, v]) => ({ cle: k, ...v.champs, montant: v.montant })));
    const courus = tous.filter((x) => x.etiquette === 'courus' && x.au === `${an}-12-31`);
    const verses = tous.filter((x) => x.etiquette === 'verses' && x.au.startsWith(`${an}-`));
    if (courus.length !== 1) aProuver.push(courus.length ? 'intérêts courus au 31/12 imprimés deux fois' : 'intérêts courus au 31/12 non imprimés sur un relevé rangé');
    contenu = { regle: 'intérêts courus non échus au 31/12 et intérêts versés de l\'exercice, imprimés sur le relevé annuel du DAT', version_code: version, docs: lus.map((x) => x.doc[0]),
      courus: courus.length === 1 ? { montant: courus[0].montant, du: courus[0].du, au: courus[0].au, fait: courus[0].cle } : null,
      verses: verses.map((x) => ({ montant: x.montant, du: x.du, au: x.au, fait: x.cle })), a_prouver: aProuver };
  }
  const jeu = /** @type {[string, any]} */ ([cleJeu(mot, an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin(mot, an, maintenant), { jeu: jeu[0], version_code: version, a_prouver: aProuver.length }]);
  return { jeu, fin };
}
