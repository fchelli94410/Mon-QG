// Étapes 1 et 2A du plan de reconstruction (docs/PLAN-RECONSTRUCTION.md) : lecture d'un relevé bancaire PDF à partir de son
// texte « pdftotext -layout » (poppler). Aucune donnée ici (dépôt public, règle 11) : seulement les règles de lecture, prouvées
// le 18/12/2026 sur les 68 relevés 2025 de la location meublée (5 banques, 1 463 opérations, 136 totaux égaux au centime).
// Montants en centimes (entiers), signés : débit < 0, crédit > 0. Rien n'est deviné : une valeur introuvable reste absente
// et le juge (jugerReleve) le dit.

import { createRequire } from 'node:module';
import { formatDuNom, lireFormatDecrit } from './format-decrit.js';

const req = createRequire(import.meta.url);
/** formats décrits en configuration (lot 53-format-releve) */
export const FORMATS = req('../../config/formats-releves.json').formats;

export const VERSION_LECTEUR = 'releves-3'; // 3 (lot A26e) : poste annexe BRED lu, virement apparié au livret marqué en tête ; 2 : page de chaque opération (règle 8)
/** banques lues par ce fichier ; toute autre a sa description dans config/formats-releves.json */
export const BANQUES = ['LCL', 'BRED', 'CA', 'SG', 'N26'];

const AM = String.raw`(\d{1,3}(?:[ .]\d{3})*,\d{2})`; // « 1 234,56 » ou « 1.234,56 »
const AM_POINT = String.raw`(\d{1,3}(?:\.\d{3})*,\d{2})`; // SG et N26 : séparateur de milliers « . » seulement
/** @param {string} s */
export const centimes = (s) => Number(String(s).replace(/[ .]/g, '').replace(',', ''));
const espaces = (/** @type {string} */ s) => s.replace(/\s+/g, ' ').trim();

/**
 * Banque d'un relevé, d'après le nom du fichier (les noms de Franck : « Releve BRED compte … », « LCL - Releve de compte … »,
 * « CA Compte courant … » ou « Releve CA compte … », « Releve SG compte … », « Releve N26 compte … »).
 * Sinon, banque décrite en configuration dont le nom est écrit dans le nom du fichier.
 * @param {string} nom
 * @param {Record<string, any>} [formats]
 * @returns {string|null}
 */
export function banqueDuNom(nom, formats = FORMATS) {
  const n = String(nom);
  if (/\bBRED\b/.test(n)) return 'BRED';
  if (/\bLCL\b/.test(n)) return 'LCL';
  if (/\bN26\b/.test(n)) return 'N26';
  if (/\bSG\b/.test(n)) return 'SG';
  if (/\bCA\b/.test(n)) return 'CA';
  return formatDuNom(n, formats);
}

/** colonne d'en-tête « Débit … Crédit » : position de FIN de chaque mot (comme dans les preuves du 18/12) */
function enTete(/** @type {string} */ l) {
  const m = /(D[ée]bit|DEBIT)\b.*?(Cr[ée]dit|CREDIT)\b/.exec(l);
  if (!m || l.length <= 60) return null;
  const d = m.index + m[0].indexOf(m[1]) + m[1].length;
  const c = m.index + m[0].lastIndexOf(m[2]) + m[2].length;
  return { D: d, C: c };
}
/** signe par colonne : montant plus près de la colonne Débit (−) ou Crédit (+) */
const signeColonne = (/** @type {number} */ fin, /** @type {{D:number,C:number}} */ h) => (Math.abs(fin - h.D) < Math.abs(fin - h.C) ? -1 : 1);

/** dates jj.mm sans année → année d'après la fin du relevé (une date après la fin = année précédente) */
export function avecAnnee(/** @type {string} */ jjmm, /** @type {string|null} */ finIso) {
  if (!finIso) return null;
  const [j, m] = jjmm.split(/[./]/).map(Number);
  const [af, mf, jf] = finIso.split('-').map(Number);
  const a = m * 100 + j > mf * 100 + jf ? af - 1 : af;
  return `${a}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
}
const plusJours = (/** @type {string} */ d, /** @type {number} */ n) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const isoFr = (/** @type {string} */ d) => { const [j, m, a] = d.split(/[./]/); return `${a}-${m}-${j}`; };
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** @typedef {(cle: string, position: number, imprime: string, plus: Record<string, any>) => void} Trace */

const EXCLU = /ANCIEN SOLDE|SOLDE EN EUROS|SOLDE INTERMEDIAIRE|TOTAUX|Solde pr[ée]c[ée]dent|Nouveau solde|Total des|Ancien solde|Sous totaux|frais de gestion d[ée]bit|R[ée]capitulatif|^\s*Total\b/i;

/** LCL, BRED, Crédit Agricole : opérations « jj.mm libellé … montant » en colonnes Débit / Crédit */
// lot A26e : annexe = true lit le poste annexe BRED (livrets) : à partir de « poste annexe », jusqu'à « Informations
// complémentaires » ; nom du livret = seule ligne de texte juste après l'en-tête ou un solde / total (sinon null)
function operationsColonnes(/** @type {string[]} */ lignes, /** @type {string} */ banque, annexe = false) {
  /** @type {{D:number,C:number}|null} */ let h = null;
  /** @type {{jjmm:string, montant:number, libelle:string, page:number, livret?:string|null}[]} */ const ops = [];
  /** @type {{jjmm:string, montant:number, libelle:string, page:number, livret?:string|null}|null} */ let cur = null;
  let page = 1, dedans = !annexe, attendNom = false;
  /** @type {string|null} */ let livret = null;
  for (const l of lignes) {
    page += (l.match(/\f/g) || []).length; // pdftotext : saut de page = \f
    if (annexe) {
      if (!dedans) { dedans = l.includes('poste annexe'); continue; }
      if (/Informations compl[ée]mentaires/.test(l)) break;
    } else {
      if (banque === 'BRED' && (l.includes('poste annexe') || /^\s*Total des mouvements/.test(l))) break;
      if (banque === 'CA' && /Nouveau solde (cr|d)/.test(l)) break;
    }
    const hh = enTete(l);
    if (hh) { h = hh; cur = null; attendNom = true; livret = null; continue; }
    if (!h) continue;
    // relecture A26e (MOYEN) : nom attendu seulement après l'en-tête ou la fin d'un livret (total, nouveau solde), jamais après « Solde précédent » ; fin d'un livret = nom oublié
    if (EXCLU.test(l)) { cur = null; if (/Total des|Nouveau solde/i.test(l)) { attendNom = true; livret = null; } continue; }
    if (annexe && !cur && attendNom && /^\s*[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ' -]{1,40}\s*$/.test(l) && !/^\s*\d\d\.\d\d\b/.test(l)) { livret = espaces(l); attendNom = false; continue; }
    if (l.trim()) attendNom = false;
    const m = /^\s*(\d\d\.\d\d)\b/.exec(l);
    const hc = h;
    const ams = [...l.matchAll(new RegExp(AM, 'g'))].filter((a) => { const fin = (a.index ?? 0) + a[0].length; return Math.min(Math.abs(fin - hc.D), Math.abs(fin - hc.C)) <= 16; });
    if (m && ams.length) {
      const dist = (/** @type {RegExpMatchArray} */ a) => { const fin = (a.index ?? 0) + a[0].length; return Math.min(Math.abs(fin - hc.D), Math.abs(fin - hc.C)); };
      const a = ams.length === 1 ? ams[0] : ams.reduce((x, y) => (dist(y) < dist(x) ? y : x));
      const fin = (a.index ?? 0) + a[0].length;
      cur = { jjmm: m[1], montant: signeColonne(fin, h) * centimes(a[1]), libelle: espaces(l.slice(m[0].length, a.index)), page, ...(annexe ? { livret } : {}) };
      ops.push(cur);
    } else if (cur && l.trim() && !ams.length && l.trim().length < 120) {
      cur.libelle += ' | ' + espaces(l);
    } else if (!l.trim()) { /* ligne vide : l'opération en cours continue */ } else cur = null;
  }
  return ops;
}

/** référence d'un virement : le nombre qui suit « Virement » au début du libellé, rien d'autre */
const refVirement = (/** @type {string} */ lib) => { const m = /^Virement (\d+)\b/.exec(String(lib)); return m ? m[1] : null; };
/**
 * Lot A26e : opération du poste principal appariée à UNE opération du poste annexe (même référence, même date jj.mm, montant
 * opposé au centime, nom du livret lu) et seule de son côté : « [poste annexe : <livret>] | » en tête du libellé (texte ajouté
 * par le lecteur, entre crochets ; en tête pour ne jamais être coupé par un pied de page). Sinon rien ne change.
 * @param {{jjmm:string, montant:number, libelle:string}[]} ops @param {{jjmm:string, montant:number, libelle:string, livret?:string|null}[]} annexe
 */
function marquerPosteAnnexe(ops, annexe) {
  const cle = (/** @type {any} */ o, /** @type {number} */ signe) => { const r = refVirement(o.libelle); return r ? `${r}|${o.jjmm}|${signe * o.montant}` : null; };
  for (const o of ops) {
    const k = cle(o, 1);
    if (!k) continue;
    const a = annexe.filter((x) => cle(x, -1) === k), p = ops.filter((x) => cle(x, 1) === k);
    if (a.length === 1 && p.length === 1 && a[0].livret) o.libelle = `[poste annexe : ${a[0].livret}] | ${o.libelle}`;
  }
}

/**
 * Lot releves-2026-1 : LCL imprime les intérêts débiteurs à la date de l'arrêté (« INTERETS DEBITEURS AU 31 12 25 », colonne 31.12)
 * dans le relevé SUIVANT : l'argent sort après la fin du relevé d'avant (soldes enchaînés). Date de banque = premier jour du relevé,
 * date imprimée gardée en tête du libellé ; sinon la ligne entrerait dans l'exercice clos sans être dans son solde. Seulement si le
 * libellé et la colonne disent la même date, 31 jours au plus avant le début ; sinon, date non prouvée : relevé refusé.
 * @param {Record<string, any>} r lecture en cours (du, ops)
 */
function daterInterets(r) {
  for (const o of r.ops) {
    if (!r.du || !o.date || o.date >= r.du || !/^INTERETS DEBITEURS\b/i.test(o.libelle)) continue;
    const m = /^INTERETS DEBITEURS AU (\d\d) (\d\d) (\d\d)\b/i.exec(o.libelle);
    if (!m || `20${m[3]}-${m[2]}-${m[1]}` !== o.date || o.date < plusJours(r.du, -31)) { r.refus = ['intérêts débiteurs datés d\'avant le début du relevé, date non prouvée']; continue; }
    o.libelle = `[date imprimée : ${m[1]}/${m[2]}/20${m[3]}] | ${o.libelle}`;
    o.date = r.du;
  }
}

/** soldes et totaux imprimés, LCL / BRED / CA */
function soldesColonnes(/** @type {string[]} */ lignes, /** @type {string} */ banque, /** @type {Trace} */ trace = () => {}) {
  /** @type {Record<string, any>} */ const r = {};
  /** @type {{D:number,C:number}|null} */ let h = null;
  const col = (/** @type {RegExpExecArray} */ m, /** @type {number} */ g) => { if (!h) return NaN; /* sans en-tête lu : signe illisible, jamais 0 */ const i = m.index + m[0].lastIndexOf(m[g]); return signeColonne(i + m[g].length, h); };
  // lot base 4a : position (dans le texte entier) de chaque valeur imprimée trouvée, pour les faits ; sans effet sur la lecture
  const debuts = []; let o = 0; for (const l of lignes) { debuts.push(o); o += l.length + 1; }
  let n = -1;
  const t = (/** @type {string} */ cle, /** @type {RegExpExecArray} */ m, /** @type {number} */ g, /** @type {Record<string, any>} */ plus = {}) => { const ind = /** @type {any} */ (m).indices; if (ind && ind[g]) trace(cle, debuts[n] + ind[g][0], m[g], plus); };
  for (const l of lignes) {
    n++;
    if (banque === 'BRED' && /poste annexe/.test(l)) { r.annexeIgnoree = true; break; }
    const hh = enTete(l); if (hh) h = hh;
    let m;
    if (banque === 'LCL') {
      if ((m = new RegExp(String.raw`ANCIEN SOLDE\s+` + AM, 'd').exec(l))) { t('ancien', m, 1); if (r.ancien === undefined) r.ancien = col(m, 1) * centimes(m[1]); }
      if ((m = new RegExp(String.raw`TOTAUX\s+` + AM + String.raw`\s+` + AM, 'd').exec(l))) { t('total_debit', m, 1); t('total_credit', m, 2); r.totD = centimes(m[1]); r.totC = centimes(m[2]); r.totInclutAncien = true; }
      if ((m = new RegExp(String.raw`^\s*(\d\d\.\d\d)\s+SOLDE EN EUROS\s+` + AM, 'd').exec(l))) { t('nouveau', m, 2); r.nouveau = col(m, 2) * centimes(m[2]); }
      if ((m = /du (\d\d\.\d\d\.\d{4}) au (\d\d\.\d\d\.\d{4})/d.exec(l))) { t('debut', m, 1); t('fin', m, 2); if (!r.du) { r.du = isoFr(m[1]); r.au = isoFr(m[2]); } }
    } else if (banque === 'BRED') {
      if ((m = new RegExp(String.raw`^\s*(\d\d\.\d\d)\s+Solde pr[ée]c[ée]dent\s+` + AM, 'd').exec(l))) { t('ancien', m, 2); t('debut', m, 1); r.ancien = col(m, 2) * centimes(m[2]); r.debutJjmm = m[1]; }
      if ((m = new RegExp(String.raw`Total des mouvements\s+` + AM + String.raw`\s+` + AM, 'd').exec(l))) { t('total_debit', m, 1); t('total_credit', m, 2); r.totD = centimes(m[1]); r.totC = centimes(m[2]); }
      else if ((m = new RegExp(String.raw`Total des mouvements\s+` + AM + String.raw`\s*$`, 'd').exec(l))) { const s = col(m, 1); t(s < 0 ? 'total_debit' : s > 0 ? 'total_credit' : 'total_illisible', m, 1, { seul: 1 }); r.totD = s < 0 ? centimes(m[1]) : 0; r.totC = s > 0 ? centimes(m[1]) : 0; }
      if ((m = new RegExp(String.raw`^\s*(\d\d\.\d\d)\s+Nouveau solde\s+` + AM, 'd').exec(l))) { t('nouveau', m, 2); t('fin', m, 1); r.nouveau = col(m, 2) * centimes(m[2]); r.finJjmm = m[1]; }
      if (!r.dateReleve && lignes.indexOf(l) < 6 && (m = new RegExp(String.raw`\b(\d{1,2})(?:er)?\s+(${MOIS.join('|')})\s+(20\d\d)\b`, 'd').exec(l))) { r.dateReleve = `${m[3]}-${String(MOIS.indexOf(m[2]) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`; const ind = /** @type {any} */ (m).indices; trace('date_releve', debuts[n] + ind[0][0], m[0], { date: r.dateReleve }); }
    } else {
      if ((m = new RegExp(String.raw`Ancien solde (cr[ée]diteur|d[ée]biteur) au\s+(\d\d\.\d\d\.\d{4})\s+` + AM, 'd').exec(l))) { t('ancien', m, 3); t('debut', m, 2); r.ancien = (m[1].startsWith('cr') ? 1 : -1) * centimes(m[3]); r.du = isoFr(m[2]); }
      if ((m = new RegExp(String.raw`Total des op[ée]rations\s+` + AM + String.raw`\s+` + AM, 'd').exec(l))) { t('total_debit', m, 1); t('total_credit', m, 2); r.totD = centimes(m[1]); r.totC = centimes(m[2]); }
      // lot FCI-30 : numéro du relevé imprimé en tête de chaque page (« RELEVE DE COMPTES EN EUROS N° 001 ») ; le 1er lu
      if ((m = /RELEVE DE COMPTES? EN EUROS N° ?(\d{1,4})\b/d.exec(l))) { t('numero', m, 1); if (r.numero === undefined) r.numero = Number(m[1]); }
      // lot FCI-30 : un seul total imprimé (mois sans crédit ou sans débit) : sa colonne dit lequel, l'autre vaut 0 (comme BRED)
      else if ((m = new RegExp(String.raw`Total des op[ée]rations\s+` + AM + String.raw`\s*$`, 'd').exec(l))) { const s = col(m, 1); t(s < 0 ? 'total_debit' : s > 0 ? 'total_credit' : 'total_illisible', m, 1, { seul: 1 }); r.totD = s < 0 ? centimes(m[1]) : s > 0 ? 0 : NaN; r.totC = s > 0 ? centimes(m[1]) : s < 0 ? 0 : NaN; }
      if ((m = new RegExp(String.raw`Nouveau solde (cr[ée]diteur|d[ée]biteur) au (\d\d\.\d\d\.\d{4})\s+` + AM, 'd').exec(l))) { t('nouveau', m, 3); t('fin', m, 2); r.nouveau = (m[1].startsWith('cr') ? 1 : -1) * centimes(m[3]); r.au = isoFr(m[2]); }
    }
  }
  if (banque === 'BRED' && r.finJjmm && r.dateReleve) r.au = avecAnnee(r.finJjmm, r.dateReleve);
  if (banque === 'BRED' && r.debutJjmm && r.au) r.du = avecAnnee(r.debutJjmm, r.au);
  delete r.finJjmm; delete r.dateReleve; delete r.debutJjmm;
  return r;
}

/** lot Chelsy-35 : relevé annuel d'un dépôt à terme (CA) : capital valorisé au 31/12 de l'an passé puis de l'année */
const RE_DAT = new RegExp(String.raw`VALORISATION EN CAPITAL DE VOTRE DAT AU\s+(\d\d\.\d\d\.\d{4})\s+` + AM, 'd');

/**
 * Lot Chelsy-35 (21/12/2026) : relevé annuel d'un dépôt à terme du Crédit Agricole (« RELEVÉ ANNUEL DÉPÔT À TERME »). Il n'imprime
 * ni total ni solde « ancien / nouveau » : il imprime le capital « VALORISATION EN CAPITAL DE VOTRE DAT AU jj.mm.aaaa » deux fois
 * (fin de l'an passé, fin de l'année). Lu comme un relevé de la période entre ces deux dates : ancien = 1re valorisation,
 * nouveau = 2de, aucune opération. Règle fixe : un mouvement de capital s'imprime ENTRE les deux valorisations (colonne
 * « Mouvements ») ; une ligne chiffrée à cet endroit = mouvement non lu → totaux illisibles (le juge refuse, jamais un 0 supposé).
 * Sans ligne chiffrée entre les deux, totaux à 0 marqués « position » (rien d'imprimé à lire, le juge refait ancien = nouveau).
 * Les intérêts imprimés après (versés sur un autre compte, courus non échus) ne sont pas des mouvements du capital : non lus ici.
 * @param {string} texte @param {Trace} [trace]
 */
function lireDAT(texte, trace = () => {}) {
  /** @type {Record<string, any>} */ const r = { ops: [] };
  const vus = [...texte.matchAll(new RegExp(RE_DAT.source, 'gd'))];
  // une même valorisation peut être imprimée sur plusieurs pages : on garde chaque date une fois (la 1re place)
  /** @type {RegExpMatchArray[]} */ const parDate = [];
  for (const m of vus) if (!parDate.some((x) => x[1] === m[1])) parDate.push(m);
  for (const m of vus) { const ind = /** @type {any} */ (m).indices; const i = parDate.findIndex((x) => x[1] === m[1]); const cle = i === 0 ? ['ancien', 'debut'] : i === 1 ? ['nouveau', 'fin'] : null; if (cle && ind) { trace(cle[0], ind[2][0], m[2], { position: 1 }); trace(cle[1], ind[1][0], m[1], { position: 1 }); } }
  if (parDate.length !== 2) return r; // une seule ou plus de deux dates : rien de sûr, le juge dit « illisible »
  const [a, n] = parDate;
  r.ancien = centimes(a[2]); r.nouveau = centimes(n[2]); r.du = isoFr(a[1]); r.au = isoFr(n[1]);
  const entre = texte.slice(/** @type {number} */ (a.index) + a[0].length, /** @type {number} */ (n.index));
  const mouvement = entre.split('\n').some((l) => new RegExp(AM).test(l) && !RE_DAT.test(l));
  if (mouvement) { r.totD = NaN; r.totC = NaN; } else { r.totD = 0; r.totC = 0; r.position = true; }
  return r;
}

/** lot base 4a : toutes les places du motif dans le texte entier (le lecteur prend la première), groupes donnés → clés de faits */
const tracerTout = (/** @type {Trace} */ trace, /** @type {string} */ texte, /** @type {RegExp} */ re, /** @type {[string, number][]} */ cles) => {
  for (const m of texte.matchAll(new RegExp(re.source, 'gd'))) for (const [cle, g] of cles) { const ind = /** @type {any} */ (m).indices; if (ind && ind[g]) trace(cle, ind[g][0], m[g], {}); }
};

/** écart au plus, en caractères, entre la fin d'un total et la fin du titre de sa colonne (même tolérance que les opérations BRED) */
const ECART_COLONNE = 16;
/**
 * Lot A77vl1 : SG n'imprime qu'un total quand un seul côté a bougé (relevés de livrets) : sa colonne dit lequel, l'autre vaut 0 (comme
 * BRED et CA). Exactement un montant sur la ligne, dernier en-tête complet lu avant elle ; sinon rien, et le juge refuse le relevé.
 * @param {string} texte @param {Record<string, any>} r @param {Trace} trace
 */
function totalSeulSG(texte, r, trace) {
  const m = new RegExp(String.raw`TOTAUX DES MOUVEMENTS[ \t]+` + AM_POINT + String.raw`[ \t\r]*(?=\n|$)`, 'd').exec(texte);
  if (!m) return;
  const debut = texte.lastIndexOf('\n', m.index) + 1;
  const entete = texte.slice(0, debut).split('\n').findLast((l) => /Date\s+Valeur\s.*Débit\s+Crédit/.test(l));
  if (!entete) return;
  const pos = /** @type {any} */ (m).indices[1][0], fin = pos + m[1].length - debut;
  const d = Math.abs(fin - (entete.indexOf('Débit') + 5)), c = Math.abs(fin - (entete.indexOf('Crédit') + 6));
  if (d === c || Math.min(d, c) > ECART_COLONNE) return;
  r.totD = d < c ? centimes(m[1]) : 0; r.totC = d < c ? 0 : centimes(m[1]);
  trace(d < c ? 'total_debit' : 'total_credit', pos, m[1], { seul: 1 });
}

function lireSG(/** @type {string} */ texte, /** @type {Trace} */ trace = () => {}) {
  const lignes = texte.split(/\r?\n/);
  /** @type {Record<string, any>} */ const r = {};
  const reP = new RegExp(String.raw`SOLDE PR.C.DENT AU (\S+)\s+([+-]?)\s*` + AM_POINT), reT = new RegExp(String.raw`TOTAUX DES MOUVEMENTS\s+` + AM_POINT + String.raw`\s+` + AM_POINT);
  const reN = new RegExp(String.raw`NOUVEAU SOLDE AU (\S+)\s+([+-])\s*` + AM_POINT), reD = /du (\d\d\/\d\d\/\d{4}) au (\d\d\/\d\d\/\d{4})/;
  const p = reP.exec(texte), tot = reT.exec(texte), nv = reN.exec(texte), per = reD.exec(texte);
  tracerTout(trace, texte, reP, [['ancien', 3]]); tracerTout(trace, texte, reT, [['total_debit', 1], ['total_credit', 2]]);
  tracerTout(trace, texte, reN, [['nouveau', 3]]); tracerTout(trace, texte, reD, [['debut', 1], ['fin', 2]]);
  if (per) { r.du = isoFr(per[1]); r.au = isoFr(per[2]); }
  if (p) {
    const ligne = lignes.find((l) => /SOLDE PR.C.DENT AU/.test(l)) || '';
    const h = lignes.find((l) => l.includes('Débit') && l.includes('Crédit')) || '';
    const pos = ligne.lastIndexOf(p[3]);
    const parColonne = Math.abs(pos - h.indexOf('Débit')) < Math.abs(pos - h.indexOf('Crédit')) ? -1 : 1;
    const imprime = p[2] === '-' ? -1 : p[2] === '+' ? 1 : 0;
    r.ancien = imprime && imprime !== parColonne ? NaN : parColonne * centimes(p[3]); // signe imprimé contraire à la colonne : illisible
  }
  if (tot) { r.totD = centimes(tot[1]); r.totC = centimes(tot[2]); }
  else totalSeulSG(texte, r, trace);
  if (nv) r.nouveau = (nv[2] === '+' ? 1 : -1) * centimes(nv[3]);
  /** @type {[number, number]|null} */ let h = null;
  /** @type {any[]} */ const ops = []; /** @type {any} */ let cur = null;
  let page = 1;
  for (const l of lignes) {
    page += (l.match(/\f/g) || []).length;
    if (/NOUVEAU SOLDE AU|TOTAUX DES MOUVEMENTS/.test(l)) break;
    if (l.includes('Débit') && l.includes('Crédit')) { h = [l.indexOf('Débit') + 5, l.indexOf('Crédit') + 6]; cur = null; continue; }
    const m = /^\s*(\d\d\/\d\d\/\d{4})\s+(\d\d\/\d\d\/\d{4})\s+(.*)$/.exec(l);
    if (m && h) {
      const ams = [...l.matchAll(new RegExp(AM_POINT, 'g'))]; const a = ams[ams.length - 1];
      if (!a) { cur = null; continue; }
      const fin = (a.index ?? 0) + a[0].length;
      const debut3 = l.length - m[3].length;
      cur = { date: isoFr(m[1]), montant: (Math.abs(fin - h[0]) < Math.abs(fin - h[1]) ? -1 : 1) * centimes(a[1]), libelle: espaces(l.slice(debut3, a.index)), page };
      ops.push(cur); continue;
    }
    if (cur && /^\s{15,}\S/.test(l) && !new RegExp(AM_POINT).test(l) && l.trim().length < 90) cur.libelle += ' | ' + l.trim();
    else if (!l.trim()) { /* rien */ } else cur = null;
  }
  r.ops = ops;
  return r;
}

function lireN26(/** @type {string} */ texte, /** @type {Trace} */ trace = () => {}) {
  /** @type {Record<string, any>} */ const r = {};
  // lot releves-2026-1 : relevé demandé avant la fin du mois, repris en entier par le relevé définitif : jamais compté ni chargé
  if (/(^|\s{2,})Relevé\s+préliminaire(?=\s{2,}|\s*$)/im.test(texte.normalize('NFC'))) { r.preliminaire = true; r.refus = ['relevé préliminaire : relevé définitif attendu']; }
  const v = (/** @type {string} */ k, /** @type {string} */ cle) => { const re = new RegExp(k + String.raw`\s+([+-]?)` + AM_POINT + '€'); tracerTout(trace, texte, re, [[cle, 2]]); const m = re.exec(texte); return m ? (m[1] === '-' ? -1 : 1) * centimes(m[2]) : undefined; };
  r.ancien = v('Ancien solde', 'ancien'); const s = v('Transactions sortantes', 'total_debit'); const e = v('Transactions entrantes', 'total_credit'); r.nouveau = v('Votre nouveau solde', 'nouveau');
  if (s !== undefined) r.totD = -s; if (e !== undefined) r.totC = e;
  const reD = /(\d\d\.\d\d\.\d{4}) jusqu'au (\d\d\.\d\d\.\d{4})/;
  tracerTout(trace, texte, reD, [['debut', 1], ['fin', 2]]);
  const per = reD.exec(texte);
  if (per) { r.du = isoFr(per[1]); r.au = isoFr(per[2]); }
  const i = texte.indexOf('Ancien solde'); const t = i > 0 ? texte.slice(0, i) : texte; // compte principal, avant le récapitulatif
  r.ops = [...t.matchAll(new RegExp(String.raw`^(\S.*?)\s{2,}(\d\d\.\d\d\.\d{4})\s+([+-]?)` + AM_POINT + '€', 'gm'))]
    .map((m) => ({ date: isoFr(m[2]), montant: (m[3] === '-' ? -1 : 1) * centimes(m[4]), libelle: m[1].trim(), page: 1 + (t.slice(0, m.index).match(/\f/g) || []).length }));
  return r;
}

/**
 * Lit un relevé : soldes, totaux imprimés, période, opérations (date ISO, montant en centimes, libellé, rang).
 * Lot base 4a : `trace(cle, position, imprime, plus)` (facultatif, sans effet sur la lecture) reçoit CHAQUE place du texte où un
 * motif de solde, de total ou de période est trouvé (clés ancien, nouveau, total_debit, total_credit, debut, fin, date_releve) :
 * compta/faits/releves.js en fait des faits imprimés.
 * @param {string} texte sortie de « pdftotext -layout »
 * @param {string} banque une des BANQUES, ou un code décrit dans config/formats-releves.json ; autre = refusé (jamais lu comme un CA)
 * @param {Trace} [trace]
 * @param {Record<string, any>} [formats]
 */
export function lireReleve(texte, banque, trace, formats = FORMATS) {
  /** @type {Record<string, any>} */ let r;
  if (!BANQUES.includes(banque)) r = Object.hasOwn(formats, banque) ? lireFormatDecrit(texte, formats[banque], trace) : { ops: [], refus: ['format de relevé inconnu'] };
  else if (banque === 'CA' && RE_DAT.test(texte)) r = lireDAT(texte, trace);
  else if (banque === 'SG') r = lireSG(texte, trace);
  else if (banque === 'N26') r = lireN26(texte, trace);
  else {
    const lignes = texte.split('\n');
    r = soldesColonnes(lignes, banque, trace);
    const ops = operationsColonnes(lignes, banque);
    if (banque === 'BRED') marquerPosteAnnexe(ops, operationsColonnes(lignes, banque, true));
    r.ops = ops.map((o) => ({ date: avecAnnee(o.jjmm, r.au || null), montant: o.montant, libelle: o.libelle, page: o.page }));
    if (banque === 'LCL') daterInterets(r);
  }
  r.banque = banque;
  r.ops = r.ops.map((/** @type {any} */ o, /** @type {number} */ i) => ({ ...o, rang: i + 1 }));
  return r;
}

/**
 * Juge d'un relevé (étapes 1 et 2A) : ancien + crédits − débits = nouveau (imprimés) ; Σ lignes = totaux imprimés ; chaque
 * opération datée. Retourne la liste des écarts SANS montant (journal public, règle 11).
 * @param {Record<string, any>} r résultat de lireReleve
 */
export function jugerReleve(r) {
  const ecarts = [...(r.refus || [])];
  for (const k of ['ancien', 'nouveau', 'totD', 'totC']) if (typeof r[k] !== 'number' || Number.isNaN(r[k])) ecarts.push(`${k} illisible`);
  let td = r.totD, tc = r.totC;
  if (r.totInclutAncien && typeof r.ancien === 'number') { if (r.ancien >= 0) tc -= r.ancien; else td += r.ancien; }
  const d = -r.ops.filter((/** @type {any} */ o) => o.montant < 0).reduce((s, /** @type {any} */ o) => s + o.montant, 0);
  const c = r.ops.filter((/** @type {any} */ o) => o.montant > 0).reduce((s, /** @type {any} */ o) => s + o.montant, 0);
  if (!ecarts.length) {
    if (r.ancien + tc - td !== r.nouveau) ecarts.push('soldes imprimés incohérents');
    if (d !== td) ecarts.push('somme des débits ≠ total imprimé');
    if (c !== tc) ecarts.push('somme des crédits ≠ total imprimé');
  }
  if (r.ops.some((/** @type {any} */ o) => !o.date)) ecarts.push('opération sans date');
  // date lue hors de la période du relevé (après la fin, ou plus de 5 jours avant le début : au plus 1 jour vu sur 2025) = année
  // ou date mal lue
  else if (r.au && r.ops.some((/** @type {any} */ o) => o.date > r.au || (r.du && o.date < plusJours(r.du, -5)))) ecarts.push('opération datée hors de la période du relevé');
  if (r.ops.some((/** @type {any} */ o) => !Number.isInteger(o.page) || o.page < 1)) ecarts.push('opération sans page');
  if (!r.au) ecarts.push('fin de période illisible');
  return { ok: !ecarts.length, ecarts, operations: r.ops.length };
}

/**
 * Enchaînement d'un compte (étape 1) : nouveau solde d'un relevé = ancien solde du suivant, relevés triés par fin de période.
 * @param {Record<string, any>[]} releves
 */
export function jugerChaine(releves) {
  const tries = [...releves].sort((a, b) => String(a.au).localeCompare(String(b.au)));
  const ruptures = [];
  const trous = [];
  for (let i = 1; i < tries.length; i++) {
    if (tries[i - 1].nouveau !== tries[i].ancien) ruptures.push(i + 1);
    // un relevé manquant dont les mouvements s'annulent garde des soldes enchaînés : la période aussi doit suivre
    if (!tries[i].du || tries[i].du > plusJours(tries[i - 1].au, 1)) trous.push(i + 1);
  }
  return { ok: !ruptures.length && !trous.length, ruptures, trous, releves: tries.length };
}

/**
 * Étape 4 (règle 1, ventilation) : détail d'une carte à DÉBIT DIFFÉRÉ imprimé dans le relevé du Crédit Agricole, après le
 * « Nouveau solde » : bloc « … n° 123456xxxxxxxx12 », achats « jj.mm libellé montant », clos par « Montant prélevé (ou
 * crédité) au jj.mm.aaaa montant ». La ligne du compte « Prlv Dépenses Carte X… » (ou « Virement Carte X… » quand les
 * remboursements dépassent les achats) de même date et même montant signé est la somme de ces achats :
 * ils en sont les parts (la pièce est le relevé lui-même). Lecture séparée de lireReleve : l'étape 2 (version releves-2) ne
 * change pas. Une ligne de suite (sans date en tête) n'est jamais ajoutée au libellé : les sauts de page passent entre deux
 * achats.
 * @param {string} texte texte « pdftotext -layout »
 * @param {{ positions?: boolean }} [o] lot base 4a : positions = place dans le texte entier de chaque achat (date imprimée
 *   `position`, montant `positionMontant`, jour imprimé `jour`) et du montant prélevé (`position`, `positionDate`, `libelle`)
 * @returns {{ carte: string, preleveLe: string|null, preleve: number|null, position?: number, positionDate?: number, libelle?: string, ops: { date: string|null, montant: number, libelle: string, page: number, jour?: string, position?: number, positionMontant?: number }[] }[]}
 */
export function lireCartesDifferees(texte, { positions = false } = {}) {
  const lignes = texte.split('\n');
  /** @type {any[]} */ const blocs = [];
  /** @type {any} */ let bloc = null;
  /** @type {{D:number,C:number}|null} */ let h = null;
  /** @type {{jjmm:string, montant:number, libelle:string, page:number, pos?: number, posMontant?: number}[]} */ let brut = [];
  let page = 1;
  let debut = 0, prochain = 0; // lot base 4a : début de la ligne dans le texte entier (positions des faits, option « positions »)
  for (const l of lignes) {
    debut = prochain; prochain += l.length + 1;
    page += (l.match(/\f/g) || []).length;
    const carte = /\bn° (\d{4,6}x{4,}\d{2})\b/.exec(l);
    if (carte) {
      if (!bloc || !/\(suite\)/.test(l)) { bloc = { carte: carte[1].slice(-2), preleveLe: null, preleve: null, ops: [] }; blocs.push(bloc); brut = []; }
      h = null; continue;
    }
    if (!bloc) continue;
    const fin = new RegExp(String.raw`Montant (pr[ée]lev[ée]|cr[ée]dit[ée]) au (\d\d\.\d\d\.\d{4})\s+` + AM, 'd').exec(l);
    if (fin) {
      // « prélevé » : achats > remboursements, débit du compte ; « crédité » : remboursements > achats, crédit du compte
      bloc.preleveLe = isoFr(fin[2]); bloc.preleve = (/^pr/.test(fin[1]) ? -1 : 1) * centimes(fin[3]);
      if (positions) { const ind = /** @type {any} */ (fin).indices; bloc.position = debut + ind[3][0]; bloc.positionDate = debut + ind[2][0]; bloc.libelle = espaces(l.slice(ind[0][0], ind[2][0])); }
      bloc.ops = brut.map((o) => ({ date: avecAnnee(o.jjmm, bloc.preleveLe), montant: o.montant, libelle: o.libelle, page: o.page, ...(positions ? { jour: o.jjmm, position: o.pos, positionMontant: o.posMontant } : {}) }));
      bloc = null; h = null; continue;
    }
    const hh = enTete(l); if (hh) { h = hh; continue; }
    if (!h) continue;
    const m = /^\s*(\d\d\.\d\d)\s/.exec(l);
    const hc = h;
    const ams = [...l.matchAll(new RegExp(AM, 'g'))].filter((a) => { const f = (a.index ?? 0) + a[0].length; return Math.min(Math.abs(f - hc.D), Math.abs(f - hc.C)) <= 16; });
    if (m && ams.length === 1) {
      const a = ams[0]; const f = (a.index ?? 0) + a[0].length;
      brut.push({ jjmm: m[1], montant: signeColonne(f, hc) * centimes(a[1]), libelle: espaces(l.slice(m[0].length, a.index)), page, pos: debut + m[0].indexOf(m[1]), posMontant: debut + (a.index ?? 0) });
    }
  }
  return blocs;
}

/** prélèvement (ou versement) d'une carte à débit différé, qui doit avoir son détail : motif strict, lu ici seulement (lot A23c,
 * réutilisé par compta/preuves/acquisitions-fenetre.js) ; « Carte X… » seul est aussi un paiement immédiat */
export const MOTIF_CARTE_DIFFEREE = /(D[ée]penses|Virement) Carte X\d/i;

/**
 * Juge d'une carte à débit différé : Σ achats = montant prélevé imprimé, et le relevé porte une ligne de débit de même date et
 * même montant (la ligne ventilée). Raisons SANS montant (journal public).
 * @param {ReturnType<typeof lireCartesDifferees>} blocs @param {{ date: string, montant: number, libelle: string, rang: number }[]} ops lignes du relevé
 */
export function jugerCartesDifferees(blocs, ops) {
  const ecarts = []; const ventilees = [];
  for (const [i, b] of blocs.entries()) {
    if (b.preleve === null || !b.preleveLe) { ecarts.push(`carte ${i + 1} : montant prélevé illisible`); ventilees.push(null); continue; }
    if (!b.ops.length) ecarts.push(`carte ${i + 1} : aucun achat lu`);
    // règle 1 : Σ parts = ligne ; sinon la ligne n'est pas ventilée (elle reste entière, à classer)
    if (b.ops.reduce((s, o) => s + o.montant, 0) !== b.preleve) { ecarts.push(`carte ${i + 1} : somme des achats ≠ montant prélevé`); ventilees.push(null); continue; }
    const l = ops.filter((o) => o.date === b.preleveLe && o.montant === b.preleve && /\bCarte X\d/i.test(o.libelle) && !ventilees.includes(o.rang));
    if (l.length !== 1) { ecarts.push(`carte ${i + 1} : ligne de prélèvement du relevé ${l.length ? 'en double' : 'introuvable'}`); ventilees.push(null); } else ventilees.push(l[0].rang);
  }
  // sens inverse : toute ligne « … Carte X… » de prélèvement ou de versement d'une carte différée a son détail
  for (const o of ops) if (MOTIF_CARTE_DIFFEREE.test(o.libelle) && !ventilees.includes(o.rang)) ecarts.push(`ligne ${o.rang} : carte à débit différé sans détail lu`);
  // ventilees[i] = rang de la ligne ventilée par la carte i (null si non reliée)
  return { ok: !ecarts.length, ecarts, ventilees };
}
