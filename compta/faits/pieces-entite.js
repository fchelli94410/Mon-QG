// Lot C1 (21/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c1.md v3 relu « pro ») : pièces d'une entité rangées en
// FAITS (api/_faits.js), une « sorte » à la fois, texte extrait par le robot (pdftotext -layout, OCR si scanné) :
//   gl  : grand livre du cabinet de l'exercice : une ligne « Total » par compte (débit, crédit, solde imprimés) ; le solde imprimé
//         doit valoir débit − crédit, sinon la ligne est refusée (« à prouver », jamais un chiffre réparé) ;
//   dat : relevé annuel du dépôt à terme : intérêts courus non échus imprimés (période + montant), intérêts versés imprimés ;
//   fac : facture d'honoraires d'un fournisseur (n°, date, lignes « libellé + montant H.T. » avec la date de clôture imprimée,
//         base, taux, TVA, totaux) ; Σ lignes = Total H.T., base × taux = TVA, H.T. + TVA = T.T.C., sinon facture refusée.
// Une valeur = un fait, position = début de sa ligne dans le texte reçu, empreinte du texte jointe. Rien d'autre n'est gardé.
// Le jeu « <sorte>-<entité> » de l'exercice porte ce que le robot calcule (totaux par compte, valeurs par étiquette, à prouver).
// Fonctions pures.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait, cleJeu, cleFin } from '../../api/_faits.js';
import { jugeLiasseA1, pageDe, ENTETES } from '../preuves/liasse-is-pages.js';
import { LIASSE_CASES } from './liasse-cases.js';
import { lireComptesSci } from './comptes-sci.js';
import { lireReleveCc } from './cc-sci.js';
import { lireAttestation, champsAttestation, lireStatuts, champsStatuts, lirePvAffectation, lirePvDecisions, champsPv, jeuJur } from './juridique.js';

const req = createRequire(import.meta.url);
const LECTEURS = req('../../config/lecteurs.json');
export const VERSIONS = { gl: LECTEURS['gl-entite'], dat: LECTEURS['dat-entite'], fac: LECTEURS['fac-entite'], not: LECTEURS['not-entite'], liasse: LECTEURS['liasse-entite'], sci: LECTEURS['sci-entite'], jur: LECTEURS['jur-entite'], cc: LECTEURS['cc-entite'] }; // cc : lot chelsy-cc-sci-3 (relevé du compte courant chez une SCI) ; sci : lot C2-SCI-A ; jur : lot C2-FG1a-1 (attestation de détention du capital)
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
  /** @type {ReturnType<typeof lireEcrituresGrandLivre> | null} */ let ecr = null; // lot FCI-B3-33-1e : lu une fois, seulement si besoin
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
  // lot total-classe-1 : « Total Classe n » n'est jamais le total d'un compte. Suite sans ligne datée ni montant du compte dont le total vient
  // d'être lu (même refusé) = déjà compté ; sinon son total manque : refusé, jamais perdu
  let i = -1, dernier = /** @type {string | null} */ (null), suiteVide = false;
  for (const l of lignes) {
    i++;
    const c = /^\s*Compte\s+([0-9A-Z]{2,12})\b\s*(.*)$/.exec(l), classe = /^\s+Total\s+Classe\b/i.test(l);
    if (c) { suiteVide = (!courant || suiteVide) && c[1] === dernier && /\(\s*Suite\s*\)\s*$/i.test(l); courant = { compte: c[1], lib: c[2].trim() }; }
    else if (classe) {
      if (courant && !suiteVide) refus.push({ position: pos, raison: `total du compte ${courant.compte} absent avant le total de classe` });
      courant = null;
    } else if (/^\s*\d\d\/\d\d\/\d{4}\s/.test(l) || new RegExp(MT).test(l)) suiteVide = false;
    const t = classe ? null : /^\s+Total\s+(?!des |du )(.*)$/.exec(l);
    if (t && courant) {
      const mm = [...l.matchAll(new RegExp(MT, 'g'))], m = mm.map((x) => centimes(x[0]));
      let d = null, k = null, s = null, garde = false;
      if (m.length === 3) [d, k, s] = m;
      else if (m.length === 2) {
        // deux montants : débit ou crédit selon la colonne imprimée du premier ; le second doit être dans la colonne du solde
        const f = colonnes(i), fin = (/** @type {RegExpMatchArray} */ x) => /** @type {number} */ (x.index) + x[0].length;
        let creditCol = false;
        if (f) {
          const a = fin(mm[0]), b = fin(mm[1]), pres = (/** @type {number} */ x, /** @type {number} */ c1, /** @type {number} */ c2) => Math.abs(x - c1) + 8 < Math.abs(x - c2);
          creditCol = pres(b, f[1], f[2]);
          if (pres(b, f[2], f[1])) {
            s = m[1];
            if (pres(a, f[0], f[1])) [d, k] = [m[0], 0];
            else if (pres(a, f[1], f[0]) && pres(a, f[1], f[2])) [d, k] = [0, m[0]];
          }
        }
        // lot FCI-B3-33-1e (gl-entite-v4) : colonnes non décisives (aucune ligne Total à 3 montants de même retrait, ou page aux
        // colonnes décalées) : SIGNE imprimé du solde (2e montant = 1er → débit seul ; = −1er → crédit seul), retenu seulement si les
        // écritures du compte lues par le solde progressif (au moins une, aucune refusée) ont le même débit et le même crédit au centime
        if ((d === null || k === null) && !creditCol && m[0] !== null && m[1] !== null && m[0] > 0 && (m[1] === m[0] || m[1] === -m[0])) {
          const [dd, kk] = m[1] === m[0] ? [m[0], 0] : [0, m[0]];
          ecr = ecr || lireEcrituresGrandLivre(texte);
          const es = ecr.ecritures.filter((x) => x.compte === courant.compte), nr = ecr.refus.filter((x) => x.compte === courant.compte).length;
          if (es.length && !nr && es.reduce((t, x) => t + x.debit, 0) === dd && es.reduce((t, x) => t + x.credit, 0) === kk) [d, k, s] = [dd, kk, m[1]];
          else garde = true;
        }
      }
      if (garde) refus.push({ position: pos, raison: `total du compte ${courant.compte} : solde imprimé par signe seul, écritures du compte ≠ total imprimé (ou absentes, ou refusées)` });
      else if (d === null || k === null || s === null || d - k !== s) refus.push({ position: pos, raison: `total du compte ${courant.compte} : solde imprimé ≠ débit − crédit ou montants illisibles` });
      else comptes.push({ ...courant, debit: d, credit: k, solde: s, position: pos });
      dernier = courant.compte;
      courant = null;
    }
    pos += l.length + 1;
  }
  return { comptes, refus };
}

/**
 * Lot GL-2 (22/12/2026, lecteur gl-entite-v2) : écritures du grand livre, une par ligne datée « jj/mm/aaaa » d'un bloc « Compte X »
 * (« (Suite) » continue le même compte). Débit ou crédit lu par le SOLDE PROGRESSIF imprimé (dernier montant de la ligne) : solde −
 * solde précédent = + montant (débit) ou − montant (crédit), montant = avant-dernier montant imprimé ; sinon ligne refusée (jamais
 * un sens supposé). Pièce, journal et libellé lus dans le texte avant le montant ; lettrage (lettres seules en fin) mis à part.
 * @param {string} texte
 */
export function lireEcrituresGrandLivre(texte) {
  /** @type {{ compte: string, date: string, piece: string | null, journal: string | null, libelle: string, lettrage: string | null, debit: number, credit: number, solde: number, position: number }[]} */ const ecritures = [];
  /** @type {{ compte: string, date: string | null, position: number, raison: string }[]} */ const refus = [];
  let pos = 0, compte = /** @type {string | null} */ (null), prec = 0;
  for (const l of String(texte).split('\n')) {
    const c = /^\s*Compte\s+([0-9A-Z]{2,12})\b\s*(.*)$/.exec(l);
    if (c) { if (!(/\(Suite\)\s*$/.test(l) && compte === c[1])) prec = 0; compte = c[1]; }
    else if (/^\s+Total\s+(?!des |du )/.test(l)) compte = null;
    else if (compte) {
      const e = /^(\d\d)\/(\d\d)\/(\d{4})\s+(.*)$/.exec(l);
      if (e) {
        const date = `${e[3]}-${e[2]}-${e[1]}`, mm = [...e[4].matchAll(new RegExp(MT, 'g'))];
        if (mm.length < 2) refus.push({ compte, date, position: pos, raison: `compte ${compte} : écriture du ${e[1]}/${e[2]} : montant ou solde illisible` });
        else {
          const m = centimes(mm[mm.length - 2][0]), sl = centimes(mm[mm.length - 1][0]);
          const avant = e[4].slice(0, mm[mm.length - 2].index).replace(/\s+$/, '');
          const let_ = /\s{3,}([A-Z]{1,3})$/.exec(avant), txt = let_ ? avant.slice(0, let_.index).trim() : avant.trim();
          const pj = /^(.+?)\s{2,}([A-Z][A-Z0-9]{0,4})\s{2,}(.*)$/.exec(txt);
          const d = sl - prec === m ? m : 0, k = prec - sl === m ? m : 0;
          if ((d === 0 && k === 0 && m !== 0) || (d !== 0 && k !== 0)) refus.push({ compte, date, position: pos, raison: `compte ${compte} : écriture du ${e[1]}/${e[2]} : solde progressif imprimé ≠ solde précédent ± montant` });
          else ecritures.push({ compte, date, piece: pj ? pj[1].trim() : null, journal: pj ? pj[2] : null, libelle: pj ? pj[3].trim() : txt, lettrage: let_ ? let_[1] : null, debit: d, credit: k, solde: sl, position: pos });
          prec = sl;
        }
      }
    }
    pos += l.length + 1;
  }
  return { ecritures, refus };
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
 * Facture d'honoraires : n°, date, lignes (libellé, montant H.T., date de clôture « clôturant au JJ/MM/AAAA » imprimée), taux et totaux.
 * Une ligne commence par une majuscule ; une ligne sans montant qui commence par une minuscule ou un chiffre la continue ; chaque
 * ligne porte un seul montant H.T. Contrôles : Σ lignes = Total H.T. = base, base × taux = TVA (au centime), H.T. + TVA = T.T.C.
 * @param {string} texte
 */
export function lireFactureHonoraires(texte) {
  const t = String(texte), refus = [];
  const num = /Facture N[°o]\s*(\d{6,})/.exec(t), dt = /\bDate\s*:\s*(\d\d\/\d\d\/\d{4})/.exec(t);
  const tot = (/** @type {string} */ lib) => { const m = new RegExp(String.raw`${lib}\s+(${MT})\s*€`).exec(t); return m ? centimes(m[1]) : null; };
  const ht = tot('Total H\\.T\\.'), tva = tot('Total T\\.V\\.A\\.'), ttc = tot('Total T\\.T\\.C\\.');
  const base = new RegExp(String.raw`^\s*(${MT})\s+(\d{1,2},\d{2})\s*%\s+(${MT})\s*$`, 'm').exec(t);
  const debut = t.search(/^[ \t]*Libellé\s.*Montant H\.T\./m), fin = t.search(/^[ \t]*Base H\.T\./m);
  /** @type {{ libelle: string, ht: number, cloture: string | null }[]} */ const lignes = [];
  if (debut >= 0 && fin > debut) {
    /** @type {{ texte: string[], montants: number[] } | null} */ let cour = null;
    const tous = [];
    for (const l of t.slice(debut, fin).split('\n').slice(1)) {
      const brut = l.trim();
      if (!brut) continue;
      const m = new RegExp(String.raw`(?:^|\s{2,})(${MT})\s*$`).exec(brut), sans = m ? brut.slice(0, m.index).trim() : brut;
      if (sans && /^[A-ZÀ-Ý]/.test(sans)) { cour = { texte: [sans], montants: [] }; tous.push(cour); } else if (sans && cour) cour.texte.push(sans);
      else if (sans && !cour) refus.push('texte avant la première ligne de facture');
      if (m) { if (!cour) { refus.push('montant sans libellé'); continue; } cour.montants.push(centimes(m[1])); }
    }
    for (const x of tous) {
      if (x.montants.length !== 1) { refus.push('ligne de facture sans montant unique'); continue; }
      const lib = x.texte.join(' ').replace(/\s+/g, ' '), c = /cl[ôo]turant au\s+(\d\d\/\d\d\/\d{4})/i.exec(lib);
      const nd = (lib.match(/\d\d\/\d\d\/\d{4}/g) || []).length;
      if (nd > 1) refus.push('ligne de facture avec plusieurs dates');
      if (nd === 1 && !c) refus.push('ligne de facture datée sans « clôturant au »');
      if (x.montants[0] === 0) refus.push('ligne de facture à montant nul');
      lignes.push({ libelle: lib, ht: x.montants[0], cloture: c ? isoPoints(c[1]) : null });
    }
  } else refus.push('tableau des lignes de facture non lu');
  if (lignes.some((l) => l.ht > 0) && lignes.some((l) => l.ht < 0)) refus.push('lignes de facture de signes différents (remise ou avoir mêlé)');
  if (!num) refus.push('n° de facture non imprimé');
  if (!dt) refus.push('date de facture non imprimée');
  if (ht === null || tva === null || ttc === null || !base) refus.push('totaux de la facture non lus');
  else {
    const b = centimes(base[1]), taux = Number(base[2].replace(',', '.')), mtva = centimes(base[3]);
    if (lignes.reduce((x, y) => x + y.ht, 0) !== ht || b !== ht) refus.push('Σ des lignes, base et Total H.T. différents');
    if (Math.round(b * taux / 100) !== mtva || mtva !== tva) refus.push('TVA imprimée ≠ base × taux');
    if (ht + tva !== ttc) refus.push('Total T.T.C. ≠ H.T. + TVA');
  }
  return { numero: num ? num[1] : null, date: dt ? isoPoints(dt[1]) : null, taux: base ? base[2] : null, ht, tva, ttc, lignes, refus: [...new Set(refus)] };
}

/**
 * Relevé de compte d'un notaire (pdftotext -layout) : date du relevé (« le JJ/MM/AAAA » de l'en-tête), lignes datées entre l'en-tête
 * « Date … Débits Crédits » et « Total final », chacune avec son montant en bout de ligne, classé débit ou crédit par sa colonne
 * (fin du montant avant le milieu des deux titres = débit) ; un montant qui finit avant la colonne « Débits » est un détail du libellé.
 * Contrôles : Σ débits et Σ crédits = « Total final » imprimé ; solde imprimé (« Compte Débiteur » débit | crédit) = différence.
 * @param {string} texte
 */
export function lireReleveNotaire(texte) {
  const t = String(texte || ''), refus = /** @type {string[]} */ ([]);
  const L = t.split('\n');
  const iTete = L.findIndex((l) => /\bDate\b.*D[ée]bits\s+Cr[ée]dits\s*$/.test(l)), iTot = L.findIndex((l) => /\bTotal final\b/.test(l));
  const dt = /\ble (\d\d\/\d\d\/\d{4})\b/.exec(t);
  /** @type {{ date: string, libelle: string, debit: number, credit: number }[]} */ const lignes = [];
  let totalD = null, totalC = null, soldeD = null, soldeC = null;
  if (iTete < 0 || iTot < iTete) refus.push('tableau du relevé (en-tête Débits / Crédits, Total final) non lu');
  else {
    const fD = L[iTete].search(/D[ée]bits/), milieu = (L[iTete].search(/D[ée]bits/) + 6 + L[iTete].search(/Cr[ée]dits/) + 7) / 2;
    /** @type {any} */ let cour = null;
    for (const l of L.slice(iTete + 1, iTot)) {
      if (/\bDate\b.*D[ée]bits\s+Cr[ée]dits\s*$/.test(l)) continue; // en-tête répété à un saut de page
      const d = /^(\d\d\/\d\d\/\d{4})\s+(.*)$/.exec(l);
      const m = new RegExp(String.raw`(?:^|\s)(${MT})\s*$`).exec(l), fin = m ? m.index + m[0].trimEnd().length : -1;
      const montant = m && fin > fD ? centimes(m[1]) : null;
      if (d) {
        cour = { date: /** @type {string} */ (isoPoints(d[1])), libelle: (montant !== null ? l.slice(0, /** @type {any} */ (m).index) : l).replace(/^\S+\s+/, '').trim(), debit: 0, credit: 0, vu: false };
        lignes.push(cour);
      } else if (cour && l.trim() && montant === null) cour.libelle += ' ' + l.trim();
      else if (montant !== null && !d) { refus.push('montant sans date de ligne'); continue; }
      if (montant !== null && cour) { if (cour.vu) refus.push('ligne du relevé à deux montants'); cour.vu = true; if (fin < milieu) cour.debit = montant; else cour.credit = montant; }
    }
    for (const x of lignes) delete /** @type {any} */ (x).vu;
    const tl = L[iTot], tm = [...tl.matchAll(new RegExp(MT, 'g'))];
    if (tm.length === 2) { totalD = centimes(tm[0][0]); totalC = centimes(tm[1][0]); } else refus.push('« Total final » non lu');
    const sl = L.slice(iTot + 1).find((l) => /Compte (D[ée]biteur|Cr[ée]diteur)/.test(l));
    const sm = sl ? [...sl.matchAll(new RegExp(MT, 'g'))] : [];
    if (sm.length === 2) { soldeD = centimes(sm[0][0]); soldeC = centimes(sm[1][0]); } else refus.push('solde du compte non lu');
    const sd = lignes.reduce((a, x) => a + x.debit, 0), sc = lignes.reduce((a, x) => a + x.credit, 0);
    if (totalD !== null && (sd !== totalD || sc !== totalC)) refus.push('Σ des lignes ≠ « Total final »');
    if (totalD !== null && soldeD !== null && totalC !== null && soldeC !== null && soldeD - soldeC !== totalD - totalC) refus.push('solde imprimé ≠ débits − crédits');
  }
  if (!dt) refus.push('date du relevé non imprimée');
  return { date: dt ? isoPoints(dt[1]) : null, lignes: lignes.filter((x) => x.debit || x.credit), total_debit: totalD, total_credit: totalC, solde_debiteur: soldeD, solde_crediteur: soldeC, refus };
}

/**
 * Faits d'une pièce. @param {'gl' | 'dat' | 'fac' | 'not' | 'liasse' | 'sci' | 'jur' | 'cc'} sorte @param {{ texte: string, nom: string, id: string, empreinte: string, modifie?: string | null, origine?: string, sci?: { id: string, an: number, siren_entite: string, siren_sci: string }, cc?: { id: string, an: number, compte: string } }} p
 */
/** Lot FCI-B2-3-3a-1 (gl-entite-v3) : libellé imprimé du compte, mention de suite de page « (Suite) » et espaces en trop retirés, rien d'autre */
export const libCompte = (/** @type {string} */ l) => String(l || '').replace(/\(\s*Suite\s*\)\s*$/i, '').replace(/\s+/g, ' ').trim();

export function faitsPiece(sorte, p) {
  const version = VERSIONS[sorte];
  if (!version) throw new Error('sorte de pièce inconnue');
  const ts = sha(p.texte);
  /** @type {[string, any][]} */ const faits = [];
  if (sorte === 'gl') {
    const { comptes, refus } = lireGrandLivre(p.texte);
    for (const c of comptes) faits.push([cleFait({ type: 'gl', sha: p.empreinte, position: c.position, version }), { libelle_imprime: `Compte ${c.compte}`, reference: c.compte, montant: c.solde, champs: { debit: c.debit, credit: c.credit, solde: c.solde, lib: libCompte(c.lib) }, texte_sha: ts }]);
    // lot GL-2 : chaque écriture (ou son refus) en fait, étiquette « ecriture » ; les totaux et leurs refus ne changent pas
    const ec = lireEcrituresGrandLivre(p.texte);
    for (const x of ec.ecritures) faits.push([cleFait({ type: 'gl', sha: p.empreinte, position: x.position, version }), { reference: x.compte, date: x.date, libelle_imprime: x.libelle, montant: x.debit || x.credit,
      champs: { etiquette: 'ecriture', piece: x.piece, journal: x.journal, lettrage: x.lettrage, debit: x.debit, credit: x.credit, solde: x.solde }, texte_sha: ts }]);
    for (const x of ec.refus) faits.push([cleFait({ type: 'gl', sha: p.empreinte, position: x.position, version }), { reference: x.compte, date: x.date, champs: { etiquette: 'ecriture', refus: x.raison }, texte_sha: ts }]);
    return { doc: docDe(p, version, ts), faits, refus };
  }
  if (sorte === 'fac') {
    const f = lireFactureHonoraires(p.texte);
    const k = (/** @type {number} */ i) => cleFait({ type: 'fac', sha: p.empreinte, position: i, version });
    const dateOk = (/** @type {string | null} */ d) => !!d && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
    if (f.refus.length || !dateOk(f.date)) {
      // facture refusée : un seul fait (position 0) qui garde les raisons imprimées, jamais un chiffre réparé
      const r = f.refus.length ? f.refus : ['date de facture impossible'];
      faits.push([k(0), { reference: f.numero, date: null, champs: { refus: r.join(' ; ') }, texte_sha: ts }]);
      return { doc: docDe(p, version, ts), faits, refus: r.map((raison) => ({ raison })) };
    }
    // facture lue : totaux en position 0, une ligne par fait (positions 1…n) avec sa date « clôturant au » imprimée (champ au_imprime :
    // un nom de champ contenant « lot » est refusé par la base)
    faits.push([k(0), { reference: f.numero, date: f.date, montant: f.ttc, champs: { ht: f.ht, tva: f.tva, taux: f.taux }, texte_sha: ts }]);
    f.lignes.forEach((l, i) => faits.push([k(i + 1), { reference: f.numero, date: f.date, libelle_imprime: l.libelle, montant: l.ht, champs: { au_imprime: l.cloture }, texte_sha: ts }]));
    return { doc: docDe(p, version, ts), faits, refus: [] };
  }
  if (sorte === 'liasse') return { doc: docDe(p, version, ts), faits: faitsLiasse(p, version, ts), refus: [] };
  if (sorte === 'sci') { // lot C2-SCI-A : comptes annuels d'une SCI (compta/faits/comptes-sci.js), un fait en position 0, id de la SCI réglée
    if (!p.sci) throw new Error('SCI de la pièce non réglée');
    const r = lireComptesSci(p.texte, p.sci);
    faits.push([cleFait({ type: 'sci', sha: p.empreinte, position: 0, version }), { reference: p.sci.id, date: r.exercice, montant: r.resultat_n1,
      champs: { sci: p.sci.id, resultat_n: r.resultat_n, resultat_n1: r.resultat_n1, ir: r.ir ? 'oui' : 'non', parts: r.parts, parts_total: r.parts_total, affectation_lue: r.affectation_lue ? 'oui' : 'non', raison_affectation: r.raison_affectation, rf_associe: r.rf_associe, raison_rf: r.raison_rf, ...(r.capitaux || {}), ...(r.refus.length ? { refus: r.refus.join(' ; ') } : {}) }, texte_sha: ts }]);
    return { doc: docDe(p, version, ts), faits, refus: r.refus.map((raison) => ({ raison })) };
  }
  if (sorte === 'cc') { // lot chelsy-cc-sci-3 : relevé du compte courant chez une SCI ; position 0 = tête (ou refus du relevé entier), puis une écriture par fait
    if (!p.cc) throw new Error('SCI du relevé non réglée');
    const r = lireReleveCc(p.texte, { an: p.cc.an, compte: p.cc.compte });
    const k = (/** @type {number} */ i) => cleFait({ type: 'cc', sha: p.empreinte, position: i, version });
    if (r.refus.length) { faits.push([k(0), { reference: p.cc.id, date: null, champs: { sci: p.cc.id, refus: r.refus.join(' ; ') }, texte_sha: ts }]); return { doc: docDe(p, version, ts), faits, refus: r.refus.map((raison) => ({ raison })) }; }
    const t = /** @type {{ debit: number, credit: number, solde: number }} */ (r.total);
    faits.push([k(0), { reference: p.cc.id, date: r.au, periode_imprimee: `${r.du}/${r.au}`, libelle_imprime: r.lib, montant: t.solde,
      champs: { sci: p.cc.id, denomination: r.denomination, compte: r.compte, du: r.du, au: r.au, debit: t.debit, credit: t.credit, solde: t.solde }, texte_sha: ts }]);
    for (const x of r.ecritures) faits.push([k(x.position), { reference: r.compte, date: x.date, libelle_imprime: x.libelle, montant: x.debit || x.credit,
      champs: { etiquette: 'ecriture', sci: p.cc.id, piece: x.piece, journal: x.journal, debit: x.debit, credit: x.credit, solde: x.solde }, texte_sha: ts }]);
    return { doc: docDe(p, version, ts), faits, refus: [] };
  }
  if (sorte === 'jur') { // lot C2-FG1a-1 / FG1a-3 : chaque pièce passée à TOUS les lecteurs (0 = attestation, 1 = statuts, 2 = PV à résolutions, 3 = PV de l'associé unique), refus dans les faits ;
    // le jeu classe la pièce par son nom actuel (un renommage ne demande aucune relecture) ; contrôles dans le jeu
    faits.push([cleFait({ type: 'jur', sha: p.empreinte, position: 0, version }), { date: null, champs: champsAttestation(lireAttestation(p.texte)), texte_sha: ts }]);
    faits.push([cleFait({ type: 'jur', sha: p.empreinte, position: 1, version }), { date: null, champs: champsStatuts(lireStatuts(p.texte)), texte_sha: ts }]);
    // lot C2-AFF : 2 = PV d'AG (approbation des comptes et affectation du résultat)
    faits.push([cleFait({ type: 'jur', sha: p.empreinte, position: 2, version }), { date: null, champs: champsPv(lirePvAffectation(p.texte)), texte_sha: ts }]);
    // lot C2-AFF2 : 3 = PV des décisions de l'associé unique (2e modèle ; le jeu prend le fait du modèle réglé)
    faits.push([cleFait({ type: 'jur', sha: p.empreinte, position: 3, version }), { date: null, champs: champsPv(lirePvDecisions(p.texte)), texte_sha: ts }]);
    return { doc: docDe(p, version, ts), faits, refus: [] };
  }
  if (sorte === 'not') {
    const r = lireReleveNotaire(p.texte);
    const k = (/** @type {number} */ i) => cleFait({ type: 'not', sha: p.empreinte, position: i, version });
    if (r.refus.length) { faits.push([k(0), { date: null, champs: { refus: r.refus.join(' ; ') }, texte_sha: ts }]); return { doc: docDe(p, version, ts), faits, refus: r.refus.map((raison) => ({ raison })) }; }
    // position 0 : date, totaux et solde imprimés ; positions 1…n : une ligne datée par fait (débit ou crédit imprimé)
    faits.push([k(0), { date: r.date, montant: r.total_debit, champs: { total_debit: r.total_debit, total_credit: r.total_credit, solde_debiteur: r.solde_debiteur, solde_crediteur: r.solde_crediteur }, texte_sha: ts }]);
    r.lignes.forEach((l, i) => faits.push([k(i + 1), { date: l.date, libelle_imprime: l.libelle, montant: l.debit || l.credit, champs: { sens: l.debit ? 'debit' : 'credit' }, texte_sha: ts }]));
    return { doc: docDe(p, version, ts), faits, refus: [] };
  }
  for (const x of lireDatAnnuel(p.texte)) faits.push([cleFait({ type: 'dat', sha: p.empreinte, position: x.position, version }), { libelle_imprime: x.libelle, periode_imprimee: `${x.du}/${x.au}`, date: x.au, montant: x.montant, champs: { etiquette: x.etiquette, du: x.du, au: x.au }, texte_sha: ts }]);
  return { doc: docDe(p, version, ts), faits, refus: [] };
}
const docDe = (/** @type {any} */ p, /** @type {string} */ version, /** @type {string} */ ts) => /** @type {[string, any]} */ ([cleDoc(p.empreinte, version), { nom: p.nom, sources: [p.id], modifie: p.modifie || null, pages: null, origine: p.origine === 'ocr' ? 'ocr' : 'texte', version_code: version, texte_sha: ts }]);

/**
 * Lot VR-1 : plusieurs grands livres différents pour la même société et la même année = aucun chiffre repris, jusqu'à ce qu'un seul reste.
 * @param {any} gl valeur du jeu gl-<e> (ou ses documents) @returns {string | null} la raison, ou null (un seul document, ou aucun)
 */
export function grandsLivresEnDoute(gl) {
  const n = gl && Array.isArray(gl.docs) ? gl.docs.length : 0;
  return n > 1 ? `${n} grands livres différents rangés : lequel fait foi n'est pas établi` : null;
}

/**
 * Jeu « <sorte>-<entité> » de l'exercice. gl : totaux par compte, aucun s'il y a plusieurs documents (lot VR-1) ; dat : courus au 31/12 de l'exercice et intérêts versés dans
 * l'exercice. Valeur absente ou en double = « à prouver ».
 * fac : factures lues sans refus (n°, date, T.T.C., taux, lignes) ; une facture refusée ou un n° en double = « à prouver ».
 * sci (lot C2-SCI-A) : une ligne par SCI attendue (attendus = ids réglés) ; aucune pièce, deux pièces ou une pièce refusée = « à prouver ».
 * cc (lot chelsy-cc-sci-3) : un relevé du compte courant par SCI attendue ; aucun, plusieurs ou refusé = « à prouver ».
 * @param {'gl' | 'dat' | 'fac' | 'not' | 'liasse' | 'sci' | 'jur' | 'cc'} sorte @param {string} entite @param {number} an @param {{ doc: [string, any], faits: [string, any][], refus: any[] }[]} lus @param {Date} maintenant @param {string[]} [attendus] @param {any} [jur] config jur (siren_entite, signes), lot C2-FG1a-1
 */
export function jeuPieces(sorte, entite, an, lus, maintenant, attendus = [], jur = null) {
  const mot = `${sorte}-${String(entite).toLowerCase()}`, version = VERSIONS[sorte];
  /** @type {string[]} */ const aProuver = [];
  let contenu;
  const doute = sorte === 'gl' ? grandsLivresEnDoute({ docs: lus }) : null;
  if (doute) {
    aProuver.push(doute);
    const tries = [...lus].sort((a, b) => a.doc[0].localeCompare(b.doc[0])); // l'ordre des noms de fichiers ne change pas le jeu
    // refus de lecture gardés document par document : le restant retrouve les siens, et seulement les siens
    contenu = { regle: 'plusieurs grands livres du cabinet différents pour l\'exercice : aucun total ni écriture repris tant qu\'un seul ne reste pas', version_code: version, docs: tries.map((x) => x.doc[0]), totaux: {}, a_prouver: aProuver,
      refus_par_doc: Object.fromEntries(tries.map((x) => [x.doc[0], x.refus.map((r) => r.raison)])) };
  } else if (sorte === 'gl') {
    /** @type {Record<string, { debit: number, credit: number, solde: number }>} */ const totaux = {};
    /** @type {Map<string, { debit: number, credit: number, n: number, refus: string[] }>} */ const parCompte = new Map();
    for (const { faits } of lus) for (const [, v] of faits) {
      if (v.champs && v.champs.etiquette === 'ecriture') { // lot GL-2 : écritures, à part des totaux
        const x = parCompte.get(v.reference) || { debit: 0, credit: 0, n: 0, refus: [] };
        if (v.champs.refus) x.refus.push(v.champs.refus); else { x.debit += v.champs.debit; x.credit += v.champs.credit; x.n++; }
        parCompte.set(v.reference, x); continue;
      }
      if (totaux[v.reference]) aProuver.push(`compte ${v.reference} imprimé deux fois`);
      totaux[v.reference] = { debit: v.champs.debit, credit: v.champs.credit, solde: v.champs.solde, ...(typeof v.champs.lib === 'string' && v.champs.lib ? { lib: v.champs.lib } : {}) };
    }
    for (const { refus } of lus) for (const r of refus) aProuver.push(r.raison);
    if (!lus.length) aProuver.push('grand livre de l\'exercice absent');
    // lot GL-2 : écritures d'un compte « égales » seulement si aucune n'est refusée et Σ débits / Σ crédits = total imprimé lu
    /** @type {string[]} */ const egaux = [], ecAProuver = [];
    let lues = 0;
    for (const [compte, x] of [...parCompte].sort(([a], [b]) => a.localeCompare(b))) {
      lues += x.n;
      const t = totaux[compte];
      if (x.refus.length) ecAProuver.push(...x.refus);
      else if (!t) ecAProuver.push(`compte ${compte} : écritures lues, total imprimé non lu`);
      else if (t.debit !== x.debit || t.credit !== x.credit) ecAProuver.push(`compte ${compte} : Σ des écritures ≠ total imprimé`);
      else egaux.push(compte);
    }
    for (const compte of Object.keys(totaux)) if (!parCompte.has(compte) && lus.some(({ faits }) => faits.some(([, v]) => v.champs && v.champs.etiquette === 'ecriture'))) ecAProuver.push(`compte ${compte} : total imprimé sans écriture lue`);
    contenu = { regle: 'totaux imprimés par compte du grand livre du cabinet (« Total »), solde = débit − crédit vérifié ; écritures (lecteur v2) lues par le solde progressif imprimé, Σ par compte = total imprimé', version_code: version, docs: lus.map((x) => x.doc[0]), totaux, a_prouver: aProuver,
      ...(parCompte.size ? { ecritures: { lues, egaux, a_prouver: ecAProuver } } : {}) };
  } else if (sorte === 'fac') {
    /** @type {any[]} */ const factures = [];
    for (const { doc, faits } of lus) {
      const pos = (/** @type {string} */ k) => Number(k.split(':')[3].slice(1)); // clé fait:fac:<sha>:o<position>:<version>
      const tete = faits.find(([k]) => pos(k) === 0);
      if (!tete) { aProuver.push(`facture ${doc[1].nom} : aucun fait lu`); continue; }
      const v = tete[1];
      if (v.champs.refus) { aProuver.push(`facture ${v.reference || doc[1].nom} : ${v.champs.refus}`); continue; }
      if (factures.some((x) => x.numero === v.reference)) { aProuver.push(`facture ${v.reference} rangée deux fois`); continue; }
      const lignes = faits.filter(([k]) => k !== tete[0]).sort(([a], [b]) => pos(a) - pos(b))
        .map(([kl, l]) => ({ libelle: l.libelle_imprime, ht: l.montant, cloture: l.champs.au_imprime, fait: kl }));
      factures.push({ numero: v.reference, date: v.date, ttc: v.montant, ht: v.champs.ht, taux: v.champs.taux, lignes, fait: tete[0] });
    }
    if (!factures.length) aProuver.push('aucune facture lue dans le dossier rangé');
    contenu = { regle: 'factures d\'honoraires lues (n°, date, lignes avec date de clôture imprimée, totaux contrôlés : Σ lignes = H.T., base × taux = TVA, H.T. + TVA = T.T.C.)', version_code: version, docs: lus.map((x) => x.doc[0]), factures, a_prouver: aProuver };
  } else if (sorte === 'liasse') {
    contenu = jeuLiasse(lus, version, aProuver);
  } else if (sorte === 'jur') {
    contenu = jeuJur(lus, an, jur, version, maintenant);
    aProuver.push(...contenu.a_prouver);
  } else if (sorte === 'sci') {
    /** @type {any[]} */ const sci = [];
    for (const id of attendus) {
      const ls = lus.filter((x) => x.faits.some(([, v]) => v.champs && v.champs.sci === id));
      if (ls.length !== 1) { aProuver.push(`SCI ${id} : ${ls.length ? 'plusieurs comptes annuels de l\'exercice' : 'comptes annuels de l\'exercice non rangés'}`); continue; }
      const [k, v] = /** @type {[string, any]} */ (ls[0].faits.find(([, y]) => y.champs && y.champs.sci === id));
      if (v.champs.refus) { aProuver.push(`SCI ${id} : ${v.champs.refus}`); continue; }
      sci.push({ id, doc: ls[0].doc[0], fait: k, exercice: v.date, resultat_n: v.champs.resultat_n, resultat_n1: v.champs.resultat_n1, ir: v.champs.ir === 'oui', parts: v.champs.parts, parts_total: v.champs.parts_total,
        affectation_lue: v.champs.affectation_lue === 'oui', raison_affectation: v.champs.raison_affectation,
        rf_associe: Number.isInteger(v.champs.rf_associe) ? v.champs.rf_associe : null, raison_rf: v.champs.raison_rf === undefined ? 'fait d\'une version sans ligne 28' : v.champs.raison_rf });
    }
    for (const x of lus) if (!x.faits.some(([, v]) => v.champs && attendus.includes(v.champs.sci))) aProuver.push(`pièce ${x.doc[1].nom} : SCI non réglée`);
    contenu = { regle: 'comptes annuels des SCI dont l\'entité est associée (lus par programme) : résultat N et N-1 en centimes, régime (2072), parts de l\'entité sans mouvement, affectation du résultat N-1 lue dans les capitaux propres ; aucune écriture', version_code: version, docs: lus.map((x) => x.doc[0]), sci, a_prouver: aProuver };
  } else if (sorte === 'cc') { // lot chelsy-cc-sci-3 : un relevé par SCI attendue ; aucun, plusieurs ou refusé = « à prouver »
    /** @type {any[]} */ const releves = [];
    const pos = (/** @type {string} */ k) => Number(k.split(':')[3].slice(1));
    for (const id of attendus) {
      const ls = lus.filter((x) => x.faits.some(([k, v]) => pos(k) === 0 && v.champs && v.champs.sci === id));
      if (ls.length !== 1) { aProuver.push(`SCI ${id} : ${ls.length ? 'plusieurs relevés du compte courant chez la SCI rangés' : 'relevé du compte courant chez la SCI non rangé'}`); continue; }
      const [kt, t] = /** @type {[string, any]} */ (ls[0].faits.find(([k]) => pos(k) === 0));
      if (t.champs.refus) { aProuver.push(`SCI ${id} : ${t.champs.refus}`); continue; }
      const ecritures = ls[0].faits.filter(([k]) => k !== kt).sort(([a], [b]) => pos(a) - pos(b))
        .map(([k, v]) => ({ date: v.date, piece: v.champs.piece, journal: v.champs.journal, libelle: v.libelle_imprime, debit: v.champs.debit, credit: v.champs.credit, solde: v.champs.solde, fait: k }));
      releves.push({ sci: id, doc: ls[0].doc[0], fait: kt, denomination: t.champs.denomination, lib: t.libelle_imprime, compte: t.champs.compte, du: t.champs.du, au: t.champs.au, debit: t.champs.debit, credit: t.champs.credit, solde: t.champs.solde, ecritures });
    }
    contenu = { regle: 'relevé du compte courant de l\'entité chez chaque SCI réglée (extrait du grand livre de la SCI : dénomination en tête, période = exercice, un compte, écritures lues par le solde progressif, Total = somme des lignes) ; aucune écriture', version_code: version, docs: lus.map((x) => x.doc[0]), releves, a_prouver: aProuver };
  } else if (sorte === 'not') {
    /** @type {any[]} */ const releves = [];
    const pos = (/** @type {string} */ k) => Number(k.split(':')[3].slice(1));
    for (const { doc, faits } of lus) {
      const tete = faits.find(([k]) => pos(k) === 0);
      if (!tete) { aProuver.push(`relevé du notaire ${doc[1].nom} : aucun fait lu`); continue; }
      if (tete[1].champs.refus) { aProuver.push(`relevé du notaire ${doc[1].nom} : ${tete[1].champs.refus}`); continue; }
      const lignes = faits.filter(([k]) => k !== tete[0]).sort(([a], [b]) => pos(a) - pos(b))
        .map(([kl, l]) => ({ date: l.date, libelle: l.libelle_imprime, debit: l.champs.sens === 'debit' ? l.montant : 0, credit: l.champs.sens === 'credit' ? l.montant : 0, fait: kl }));
      releves.push({ date: tete[1].date, solde_debiteur: tete[1].champs.solde_debiteur, solde_crediteur: tete[1].champs.solde_crediteur, lignes, fait: tete[0] });
    }
    releves.sort((a, b) => a.date.localeCompare(b.date));
    if (!releves.length) aProuver.push('aucun relevé du notaire lu dans le dossier rangé');
    contenu = { regle: 'relevés de compte du notaire lus (lignes datées au débit ou au crédit, Σ = « Total final », solde imprimé contrôlé)', version_code: version, docs: lus.map((x) => x.doc[0]), releves, a_prouver: aProuver };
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

// Lot C2-2a4a1 (21/12/2026, plan chelsy/plan-c2-2a4a1.md v2 relu « pro ») : plaquette IS du cabinet lue par le juge
// (compta/preuves/liasse-is-pages.js › jugeLiasseA1) et rangée en faits, une case par fait, valeur rangée SELON LE TYPE de la case et
// seulement si elle est lue (imprime ou vide-ancre). Le juge ne prouve rien : ces valeurs sont « lu-cabinet », à comparer.
// Version du lecteur = « <VERSION_JUGE_IS>.<version de config/liasse-cases.json> » : tout changement du juge, de ses imports directs
// (liasse-pages.js, liasse.js, compta/faits/liasse-cases.js) ou de cette mise en forme change VERSION_JUGE_IS (test d'empreintes).
const POSITION_RESUME_LIASSE = 9999;
/** totaux qui doivent être lus (choix prudent : au pire un a_prouver de trop, jamais une valeur) */
const TOTAUX_LIASSE = [['2033-A', [['110'], ['180']], 'total du bilan non lu sur 2033-A'], ['2033-B', [['264'], ['310', '312']], 'totaux du compte de résultat non lus sur 2033-B']];

/** @param {{ texte: string, empreinte: string }} p @param {string} version @param {string} ts */
function faitsLiasse(p, version, ts) {
  const j = jugeLiasseA1(p.texte);
  /** @type {[string, any][]} */ const faits = [];
  LIASSE_CASES.cases.forEach((c, position) => {
    const id = `${c.formulaire}|${c.case}`, x = j.cases[id] || { valeur: null, etat: 'illisible', raison: 'case non jugée' };
    const type = c.type || 'montant';
    /** @type {Record<string, any>} */ const champs = { etat: x.etat, raison: x.raison };
    /** @type {Record<string, any>} */ const v = { reference: id };
    const lu = x.etat === 'imprime' || x.etat === 'vide-ancre';
    if (lu && type === 'montant') {
      const cts = x.valeur * 100;
      if (Number.isFinite(cts) && Math.abs(cts - Math.round(cts)) < 1e-6) v.montant = Math.round(cts);
      else { champs.etat = 'illisible'; champs.raison = 'montant à plus de deux décimales'; }
    } else if (lu && type === 'nombre') champs.nombre = String(x.valeur).replace('.', ',');
    else if (lu && type === 'date' && x.etat === 'imprime') champs.date = x.valeur;
    else if (lu && type === 'coche' && x.etat === 'vide-ancre') champs.coche = 0;
    faits.push([cleFait({ type: 'liasse', sha: p.empreinte, position, version }), { ...v, champs, texte_sha: ts }]);
  });
  const absentes = Object.keys(ENTETES).filter((f) => !pageDe(p.texte, ENTETES[f]));
  faits.push([cleFait({ type: 'liasse', sha: p.empreinte, position: POSITION_RESUME_LIASSE, version }),
    { champs: { juge: j.version, controles_faux: j.controles.filter((/** @type {any} */ c) => !c.ok).length, nb_erreurs: j.erreurs.length, pages_absentes: absentes.join(',') }, texte_sha: ts }]);
  return faits;
}

/** @param {{ doc: [string, any], faits: [string, any][] }[]} lus @param {string} version @param {string[]} aProuver */
function jeuLiasse(lus, version, aProuver) {
  const base = { regle: 'plaquette IS du cabinet lue par le juge (cases imprimées, vides ancrées ou illisibles ; valeurs « lu-cabinet », à comparer)', version_code: version, docs: lus.map((x) => x.doc[0]) };
  if (lus.length !== 1) {
    aProuver.push(lus.length ? 'deux plaquettes rangées : laquelle fait foi n\'est pas sourcé' : 'plaquette de l\'exercice absente');
    return { ...base, juge: null, cases: {}, compte: { imprime: 0, 'vide-ancre': 0, illisible: 0 }, controles_faux: null, nb_erreurs: null, a_prouver: aProuver };
  }
  const pos = (/** @type {string} */ k) => Number(k.split(':')[3].slice(1));
  /** @type {Record<string, any>} */ const cases = {};
  const compte = { imprime: 0, 'vide-ancre': 0, illisible: 0 };
  let resume = null;
  for (const [k, f] of lus[0].faits) {
    if (pos(k) === POSITION_RESUME_LIASSE) { resume = f.champs; continue; }
    const c = LIASSE_CASES.cases[pos(k)];
    if (!c || `${c.formulaire}|${c.case}` !== f.reference) continue;
    const e = f.champs.etat;
    compte[/** @type {'imprime'} */ (e)] = (compte[/** @type {'imprime'} */ (e)] || 0) + 1;
    cases[f.reference] = { type: c.type || 'montant', etat: e, raison: f.champs.raison, fait: k,
      ...(f.montant !== undefined ? { centimes: f.montant } : {}), ...(f.champs.nombre !== undefined ? { nombre: f.champs.nombre } : {}),
      ...(f.champs.date !== undefined ? { date: f.champs.date } : {}), ...(f.champs.coche !== undefined ? { coche: f.champs.coche } : {}) };
  }
  if (Object.keys(cases).length !== LIASSE_CASES.cases.length || !resume) aProuver.push('faits de la plaquette incomplets');
  for (const f of String(resume && resume.pages_absentes || '').split(',').filter(Boolean)) aProuver.push(`formulaire ${f} : page introuvable ou en double dans la plaquette`);
  if (!compte.imprime) aProuver.push('aucune valeur imprimée lue : plaquette non reconnue');
  for (const [f, groupes, raison] of TOTAUX_LIASSE) {
    const ok = /** @type {string[][]} */ (groupes).every((g) => g.some((k) => cases[`${f}|${k}`] && cases[`${f}|${k}`].etat === 'imprime'));
    if (!ok) aProuver.push(/** @type {string} */ (raison));
  }
  return { ...base, juge: resume ? resume.juge : null, cases, compte, controles_faux: resume ? resume.controles_faux : null, nb_erreurs: resume ? resume.nb_erreurs : null, a_prouver: aProuver };
}
