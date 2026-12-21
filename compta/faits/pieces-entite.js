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

const req = createRequire(import.meta.url);
const LECTEURS = req('../../config/lecteurs.json');
export const VERSIONS = { gl: LECTEURS['gl-entite'], dat: LECTEURS['dat-entite'], fac: LECTEURS['fac-entite'] };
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
 * Faits d'une pièce. @param {'gl' | 'dat' | 'fac'} sorte @param {{ texte: string, nom: string, id: string, empreinte: string, modifie?: string | null, origine?: string }} p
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
  for (const x of lireDatAnnuel(p.texte)) faits.push([cleFait({ type: 'dat', sha: p.empreinte, position: x.position, version }), { libelle_imprime: x.libelle, periode_imprimee: `${x.du}/${x.au}`, date: x.au, montant: x.montant, champs: { etiquette: x.etiquette, du: x.du, au: x.au }, texte_sha: ts }]);
  return { doc: docDe(p, version, ts), faits, refus: [] };
}
const docDe = (/** @type {any} */ p, /** @type {string} */ version, /** @type {string} */ ts) => /** @type {[string, any]} */ ([cleDoc(p.empreinte, version), { nom: p.nom, sources: [p.id], modifie: p.modifie || null, pages: null, origine: p.origine === 'ocr' ? 'ocr' : 'texte', version_code: version, texte_sha: ts }]);

/**
 * Jeu « <sorte>-<entité> » de l'exercice. gl : totaux par compte ; dat : courus au 31/12 de l'exercice et intérêts versés dans
 * l'exercice. Valeur absente ou en double = « à prouver ».
 * fac : factures lues sans refus (n°, date, T.T.C., taux, lignes) ; une facture refusée ou un n° en double = « à prouver ».
 * @param {'gl' | 'dat' | 'fac'} sorte @param {string} entite @param {number} an @param {{ doc: [string, any], faits: [string, any][], refus: any[] }[]} lus @param {Date} maintenant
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
