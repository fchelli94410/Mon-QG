// Lot A-5a-1 (21/12/2026, feuille de route LMNP, action 57) : à-nouveaux de l'exercice = clôture du bilan de l'an dernier déposé
// (PCG art. 112-2). Fonction pure, aucune lecture réseau. Règles et liste FERMÉE des raisons : config/fin-lmnp.json › ouverture.
//  - ouverture = lignes des journaux d'ouverture du FEC de l'exercice (faits « fec »), solde débit − crédit par compte ;
//  - juge 1 (au centime) : FEC de l'an dernier rangé en faits → clôture par compte avec compta/faits/journal.js › aNouveauxDuFec
//    (moteur commun du journal, jamais un 2e calcul) ; le résultat de l'an dernier (comptes 12, 120 ou 129) est comparé en un bloc ;
//  - juge 2 (à l'euro) : page 2033-A de la plaquette de l'an dernier, colonne N (lecteurs de compta/preuves/liasse-pages.js) ;
//    comptes d'ouverture rangés dans les cases par api/_liasse_is.js › classer (règles config/liasse_is.json › bilan), arrondis comme
//    la liasse ; un compte n'est alors égal qu'à l'euro, par sa case (« centime-non-prouvable ») ;
//  - relecture 1 du lot A-5a-1a : juge 1 par compte ET tiers (n° auxiliaire) quand le FEC de l'exercice porte ses tiers (champ
//    aux_num), sinon périmètre « compte » écrit et tout compte à tiers de l'an dernier « à prouver » (tiers-non-compares) ; FEC de
//    l'an dernier illisible par le moteur commun = raison, jamais une exception ; juge 2 : plusieurs comptes dans une même case =
//    « jugé par la case » (juge-par-case), jamais égal au compte ;
//  - lot A-5a-1c3 (découpe du lot A-5a-1c) : toute ligne d'un journal d'ouverture compte, quelle que soit sa date : sans date lisible (AAAA-MM-JJ réelle) =
//    « fec-ligne-non-datee », datée d'un autre jour que le 1er jour de l'exercice = « a-nouveau-date » ; débit ou crédit qui n'est pas
//    un entier de centimes (ligne d'ouverture ou fait du FEC de l'an dernier) = « montant-illisible » : jamais « prouve » ;
//    compte (et case par la liasse) touché par un montant illisible, de l'exercice ou de l'an dernier = « a-prouver », raison
//    « montant-illisible », hors egaux_centime / egaux_euro (détecté avant aNouveauxDuFec, moteur inchangé) ;
//  - 2e relecture du lot A-5a-1c (GRAVE) : la case d'un compte touché est trouvée SANS dépendre de son solde (classer saute les soldes
//    nuls : classement avec un solde fictif débiteur puis créditeur, toutes les cases possibles) ; la case et tous ses comptes passent
//    « a-prouver » ; (FAIBLE) un compte touché absent de l'ouverture et de la clôture (solde nul) est listé « a-prouver » quand même ;
//  - relecture du lot A-5a-1c3 (« non ») : lignes du FEC lues par la lecture commune compta/preuves/ligne-fec.js (aussi pour les
//    cessions) : journal trimé en majuscules des deux côtés (« an », « AN  » = ouverture), compte trimé (illisible = « compte-illisible »),
//    élément null = « ligne-fec-illisible » ; un compte touché par une ligne sans date ou hors du 01/01 passe « a-prouver »
//    (« fec-ligne-non-datee », « a-nouveau-date »), ses cases possibles aussi, hors des compteurs d'égalité ; un compte touché a
//    `case` seulement si une seule case est possible, sinon `case: null` et `cases_possibles` (jamais une case choisie) ;
//  - lot A-5a-1d3 (remplace A-5a-1c3, 2e relecture « non ») : lecture stricte compta/preuves/ligne-fec.js › lireLigneFec, aussi pour
//    les faits du FEC de l'an dernier (compte_fec trimé) ; ligne au journal illisible = « journal-illisible », son compte et ses cases
//    possibles « a-prouver » ; compte touché inconnu (compte illisible, élément null, fait illisible) = aucun compte ni aucune case
//    égal, tous « a-prouver » ; un fait null ne crée aucune ligne de compte vide ;
//  - lot A-5a-1e (FAIBLE de la relecture du lot A-5a-1d3) : compte de classe 6 ou 7 au journal illisible listé « a-prouver » ;
//    montant illisible : ouverture (ou clôture de l'an dernier) affichée du compte, et ouverture_euros de ses cases possibles = null,
//    jamais une somme partielle ;
//  - lot A-57 (22/12/2026, REFERENCE règles 4 à 7) : le FEC et la liasse de l'an dernier sont des papiers du cabinet, comparés,
//    jamais une preuve à eux seuls : compte égal au centime au FEC de l'an dernier = « lu-cabinet » (plus « egal-centime », et
//    l'ouverture plus « prouve ») ; la page 2033-A de la plaquette de l'an dernier (bilan déposé) est comparée case par case à
//    l'euro dès qu'elle est lue, même quand le FEC de l'an dernier est rangé (case égale : raison « lu-cabinet ») ; compte de
//    trésorerie (classe 5) : son juge est le solde des relevés de banque au dernier jour de l'an dernier, non codé (aucun lien compte
//    du plan ↔ compte de banque en config) : « à prouver » (« tresorerie-sans-banque »), jamais égal par le cabinet seul ;
//  - aucun juge lu = « à prouver » ; jamais une valeur supposée. Piège connu (ancienne liasseIS) : les à-nouveaux ne sont jamais
//    des acquisitions de l'exercice (case 182) : ce module ne touche qu'au bilan d'ouverture.
import { createRequire } from 'node:module';
import { aNouveauxDuFec } from '../faits/journal.js';
import { lireLigneFec, codeJournal } from './ligne-fec.js';
import { classer } from '../../api/_liasse_is.js';
import { lireLignesCodes, lireColonnes, RANGEES_ACTIF, CODES_PASSIF } from './liasse-pages.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').ouverture;
export const VERSION_OUVERTURE = CFG.version;
// cases de détail du bilan : totaux (config/fin-lmnp.json › ouverture.cases_hors_ouverture, avec leur source) et « dont »
// (config/liasse_is.json › dont) exclus : ils se recalculent, ils ne s'ouvrent pas
const TOTAUX = new Set([...CFG.cases_hors_ouverture.totaux, ...(req('../../config/liasse_is.json').dont || []).map((/** @type {any} */ d) => String(d.case))]);
const CASES_ACTIF = RANGEES_ACTIF.flat().filter((k) => !TOTAUX.has(k));
const CASES_PASSIF = CODES_PASSIF.filter((k) => !TOTAUX.has(k));
const cent = (/** @type {any} */ v) => (Number.isInteger(v) ? v : 0); // illisible : raison « montant-illisible », jamais prouvé
const euros = (/** @type {number} */ c) => Math.round(c / 100); // même arrondi que api/_liasse_is.js
const cleCompte = (/** @type {string} */ c) => (/^12/.test(c) ? '12' : c); // résultat de l'an dernier : 120 / 129 en un bloc
const RANG = ['montant-illisible', 'journal-illisible', 'fec-ligne-non-datee', 'a-nouveau-date']; // raison gardée pour un compte ou une case touchés, la plus forte d'abord

/**
 * @param {{ an: number, fec: any[] | null, journauxOuverture: string[], reglesBilan: any[], fecPrec?: any[] | null, pagePrec?: string | null }} e
 *   fec : lignes du FEC de l'exercice { cle, journal, date, compte, debit, credit } (centimes) ; fecPrec : faits « fec » de l'an dernier
 *   { compte_fec, champs: { debit, credit } } ; pagePrec : texte « -layout » de la page 2033-A de la plaquette de l'an dernier
 */
export function aNouveauxLmnp({ an, fec, journauxOuverture, reglesBilan, fecPrec = null, pagePrec = null }) {
  const vide = (/** @type {string} */ r, /** @type {Iterable<string>} */ autres = []) => ({ version: VERSION_OUVERTURE, an, source: null, perimetre: null, statut: 'a-prouver', raisons: [...new Set([r, ...autres])], juges: [], comptes: [], cases: [], ecarts: [], compteurs: compter([], []) });
  if (!Array.isArray(fec)) return vide('fec-exercice-absent');
  // lot A-5a-1d3 (remplace A-5a-1c3) : lignes lues par la lecture stricte compta/preuves/ligne-fec.js › lireLigneFec (journal trimé en
  // majuscules des deux côtés, compte trimé de 3 chiffres au moins, date réelle, montants entiers) ; rien n'est ignoré en silence
  const ouv = new Set((journauxOuverture || []).map(codeJournal).filter((j) => j !== null)), jour1 = `${an}-01-01`;
  const lus = fec.map(lireLigneFec);
  /** @type {Set<string>} */ const raisons = new Set();
  // compte touché inconnu (élément illisible, compte illisible d'une ligne d'ouverture ou au journal illisible, fait de l'an dernier
  // illisible) : aucun compte ni aucune case ne reste égal, tous « a-prouver » (2e relecture du lot A-5a-1c3, FAIBLE)
  /** @type {string | null} */ let inconnu = null;
  const inconnuPar = (/** @type {string} */ r) => { raisons.add(r); if (!inconnu) inconnu = r; };
  if (lus.some((l) => !l.ligne)) inconnuPar('ligne-fec-illisible');
  const lisibles = lus.flatMap((l) => (l.ligne ? [l.ligne] : []));
  const dOuv = lisibles.filter((l) => l.journal !== null && ouv.has(l.journal));
  // 2e relecture du lot A-5a-1c3 (GRAVE) : journal illisible = peut-être une ligne d'ouverture : raison, son compte « a-prouver »
  const sansJournal = lisibles.filter((l) => l.journal === null);
  if (!dOuv.length && !sansJournal.length) return vide('aucun-a-nouveau', raisons);
  if (sansJournal.length) raisons.add('journal-illisible');
  if ([...dOuv, ...sansJournal].some((l) => l.compte === null)) inconnuPar('compte-illisible');
  const lignes = dOuv.filter((l) => l.compte !== null);
  // comptes touchés (raison la plus forte gardée) : montant illisible (exercice ou an dernier, repéré AVANT le moteur commun, qui
  // compte 0), journal illisible, ligne sans date ou hors du 01/01 : jamais « egal-centime » ni « egal-euro », ni leur case
  /** @type {Map<string, string>} */ const touches = new Map();
  const toucher = (/** @type {Map<string, string>} */ m, /** @type {string} */ k, /** @type {string} */ r) => { const p = m.get(k); if (!p || RANG.indexOf(r) < RANG.indexOf(p)) m.set(k, r); };
  const illisible = (/** @type {any} */ d, /** @type {any} */ c) => !Number.isInteger(d) || !Number.isInteger(c);
  /** comptes au montant illisible : ouverture (montIll) ou clôture de l'an dernier (precIll) affichée null @type {Set<string>} */ const montIll = new Set(), precIll = new Set();
  for (const l of lignes) {
    const k = cleCompte(/** @type {string} */ (l.compte));
    if (illisible(l.debit, l.credit)) { raisons.add('montant-illisible'); toucher(touches, k, 'montant-illisible'); montIll.add(k); }
    if (l.date === null) { raisons.add('fec-ligne-non-datee'); toucher(touches, k, 'fec-ligne-non-datee'); }
    else if (l.date !== jour1) { raisons.add('a-nouveau-date'); toucher(touches, k, 'a-nouveau-date'); }
  }
  for (const l of sansJournal) if (l.compte !== null) toucher(touches, cleCompte(l.compte), 'journal-illisible'); // lot A-5a-1e : classes 6 et 7 listées aussi
  // 2e relecture du lot A-5a-1c3 (MOYEN) : faits du FEC de l'an dernier lus aussi par lireLigneFec (compte_fec trimé), compte trimé et
  // montants entiers donnés au moteur commun (inchangé) ; un fait illisible (élément ou compte) : ce FEC n'est pas pris pour juge
  // (« fec-precedent-illisible ») et, le compte touché étant inconnu, aucun compte ne reste égal
  /** @type {any[]} */ const precLus = [];
  let precIllisible = false;
  if (Array.isArray(fecPrec)) for (const f of fecPrec) {
    const { ligne, raisons: rs } = lireLigneFec(f);
    if (!ligne || ligne.compte === null) { precIllisible = true; inconnuPar(ligne ? 'compte-illisible' : 'ligne-fec-illisible'); continue; }
    const k = /^[67]/.test(ligne.compte) ? '12' : cleCompte(ligne.compte);
    if (rs.includes('montant-illisible')) { raisons.add('montant-illisible'); toucher(touches, k, 'montant-illisible'); precIll.add(k); }
    precLus.push({ ...f, compte_fec: ligne.compte, champs: { ...f.champs, debit: cent(ligne.debit), credit: cent(ligne.credit) } });
  }
  const vu = (/** @type {string} */ k, /** @type {number} */ v) => (montIll.has(k) ? null : v); // ouverture affichée : null si un montant est illisible
  /** @type {Map<string, { comptes: Set<string>, solde: number }>} */ const ouverts = new Map();
  for (const l of lignes) {
    const c = /** @type {string} */ (l.compte);
    if (/^[67]/.test(c)) { raisons.add('a-nouveau-classe-6-7'); continue; }
    const k = cleCompte(c), x = ouverts.get(k) || { comptes: new Set(), solde: 0 };
    x.comptes.add(c); x.solde += cent(l.debit) - cent(l.credit); ouverts.set(k, x);
  }
  /** @type {any[]} */ let comptes = [], cases = [];
  /** @type {string | null} */ let source = null, perimetre = null;
  /** @type {any[] | null} */ let clotPrec = null;
  /** cases possibles d'un compte (voie liasse seulement) @type {((k: string) => string[]) | null} */ let casesDe = null;
  // relecture du lot A-5a-1c3 (GRAVE) : jamais une case choisie parmi plusieurs (ni tirée d'un solde partiel) : case seulement si une
  // seule est possible, sinon null et toutes les cases possibles
  const casesTouche = (/** @type {string} */ k) => { const cp = casesDe ? casesDe(k) : []; return { case: cp.length === 1 ? cp[0] : null, cases_possibles: cp }; };
  if (precIllisible) raisons.add('fec-precedent-illisible');
  else if (precLus.length) {
    try { clotPrec = aNouveauxDuFec(precLus); } catch { raisons.add('fec-precedent-illisible'); }
  }
  // lot A-57 : bilan déposé de l'an dernier (page 2033-A) comparé case par case dès qu'il est lu, FEC de l'an dernier rangé ou non
  /** @type {Map<string, string>} */ const caseDe = new Map();
  const liasseLue = typeof pagePrec === 'string' && /2033-A-SD/.test(pagePrec);
  if (liasseLue) {
    const jA = lireLignesCodes(pagePrec, RANGEES_ACTIF), jP = lireColonnes(pagePrec, CODES_PASSIF);
    /** @type {Record<string, { debit: number, credit: number, lib: string }>} */ const pourClasser = {};
    // un compte par clé (le bloc du résultat prend son 1er numéro : même case 136 pour 120 et 129)
    for (const [k, o] of ouverts) pourClasser[k === '12' ? [...o.comptes].sort()[0] : k] = { debit: o.solde > 0 ? o.solde : 0, credit: o.solde < 0 ? -o.solde : 0, lib: '' };
    const cl = classer(pourClasser, reglesBilan, (n) => /^[1-5]/.test(n));
    for (const [cs, d] of Object.entries(cl.details)) for (const x of /** @type {any[]} */ (d)) caseDe.set(cleCompte(x.num), cs);
    const lu = (/** @type {string} */ k) => (CASES_PASSIF.includes(k) ? jP : jA);
    casesDe = (k) => {
      /** @type {Set<string>} */ const s = new Set(caseDe.has(k) ? [String(caseDe.get(k))] : []);
      const n = k === '12' ? [...((ouverts.get('12') || { comptes: new Set(['120']) }).comptes)].sort()[0] : k;
      for (const [debit, credit] of [[1, 0], [0, 1]]) for (const cs of Object.keys(classer({ [n]: { debit, credit, lib: '' } }, reglesBilan, (m) => /^[1-5]/.test(m)).centimes)) s.add(cs);
      return [...s].sort();
    };
    /** @type {Map<string, string>} */ const casesTouchees = new Map();
    for (const [k, r] of touches) for (const cs of casesDe(k)) toucher(casesTouchees, cs, r);
    for (const k of [...CASES_ACTIF, ...CASES_PASSIF]) {
      const calc = k in cl.centimes ? euros(cl.centimes[k]) : null, j = lu(k), ill = casesTouchees.get(k);
      const illisible = j.illisibles.includes(k) || !(k in j.cases), juge = illisible ? null : j.cases[k];
      if (calc === null && !illisible && !ill && juge === 0) continue; // case illisible : toujours « à prouver » (relecture 1)
      const egal = !illisible && !ill && (calc ?? 0) === juge; // lot A-57 : case égale = « lu-cabinet » (papier du cabinet, pas une preuve)
      const raison = illisible ? 'case-illisible' : ill || (egal ? 'lu-cabinet' : calc === null || calc === 0 ? 'absent-ouverture' : 'ecart-montant');
      cases.push({ case: k, ouverture_euros: ill === 'montant-illisible' ? null : calc ?? 0, juge_euros: juge, statut: illisible || ill ? 'a-prouver' : egal ? 'egal-euro' : 'ecart', raison,
        ...(!egal && !illisible && !ill ? { ecart_euros: (calc ?? 0) - /** @type {number} */ (juge) } : {}) });
    }
  }
  if (clotPrec) {
    source = 'fec-precedent';
    // tiers : comparés seulement si chaque ligne d'ouverture de l'exercice porte le champ aux_num (lu du FEC)
    const tiersLus = lignes.every((l) => Object.prototype.hasOwnProperty.call(l, 'aux_num'));
    perimetre = tiersLus ? 'tiers' : 'compte';
    const cle = (/** @type {string} */ k, /** @type {any} */ aux) => `${k}|${tiersLus && k !== '12' ? String(aux || '') : ''}`;
    /** @type {Map<string, { compte: string, tiers: string | null, comptes: Set<string>, solde: number }>} */ const ouvT = new Map();
    for (const l of lignes) {
      const c = /** @type {string} */ (l.compte); if (/^[67]/.test(c)) continue;
      const k = cleCompte(c), q = cle(k, l.aux_num), x = ouvT.get(q) || { compte: k, tiers: tiersLus && k !== '12' ? l.aux_num || null : null, comptes: new Set(), solde: 0 };
      x.comptes.add(c); x.solde += cent(l.debit) - cent(l.credit); ouvT.set(q, x);
    }
    /** @type {Map<string, { compte: string, tiers: string | null, solde: number }>} */ const clot = new Map();
    /** @type {Set<string>} */ const aTiers = new Set(); // comptes à tiers dans le FEC de l'an dernier
    for (const o of clotPrec) {
      const k = cleCompte(o.compte), q = cle(k, o.aux), x = clot.get(q) || { compte: k, tiers: tiersLus && k !== '12' ? o.aux || null : null, solde: 0 };
      if (o.aux) aTiers.add(k);
      x.solde += o.debit - o.credit; clot.set(q, x);
    }
    for (const q of [...new Set([...ouvT.keys(), ...clot.keys()])].sort()) {
      const o = ouvT.get(q), p = clot.get(q), a = o ? o.solde : 0, b = p ? p.solde : 0, k = /** @type {any} */ (o || p).compte;
      const sansTiers = !tiersLus && aTiers.has(k), ill = touches.has(k);
      if (a === 0 && b === 0 && !sansTiers && !ill) continue;
      const tiers = /** @type {any} */ (o || p).tiers, base = { compte: k, ...(tiers ? { tiers } : {}), comptes: o ? [...o.comptes].sort() : [], ouverture: vu(k, a), cloture_precedente: precIll.has(k) ? null : b };
      if (ill) { comptes.push({ ...base, statut: 'a-prouver', raison: touches.get(k) }); continue; }
      // lot A-57 : égal au centime = « lu-cabinet » (FEC du cabinet, jamais une preuve seul) ; trésorerie : juge = banque, non codé
      const raison = a !== b ? (!o || a === 0 ? 'absent-ouverture' : !p || b === 0 ? 'absent-cloture' : 'ecart-montant') : /^5/.test(k) ? 'tresorerie-sans-banque' : sansTiers ? 'tiers-non-compares' : 'lu-cabinet';
      comptes.push({ ...base, statut: a !== b ? 'ecart' : raison === 'lu-cabinet' ? 'lu-cabinet' : 'a-prouver', raison, ...(a !== b ? { ecart: a - b } : {}) });
    }
  } else if (liasseLue) {
    source = 'liasse-precedente'; perimetre = 'case';
    const etatCase = new Map(cases.map((c) => [c.case, c]));
    /** @type {Map<string, number>} */ const nbParCase = new Map(); // comptes d'ouverture non nuls par case
    for (const [k, o] of ouverts) { const cs = caseDe.get(k); if (o.solde !== 0 && cs) nbParCase.set(cs, (nbParCase.get(cs) || 0) + 1); }
    for (const [k, o] of [...ouverts].sort(([a], [b]) => a.localeCompare(b))) {
      if (o.solde === 0 && !touches.has(k)) continue;
      const cs = caseDe.get(k), c = cs ? etatCase.get(cs) : null;
      if (touches.has(k)) { comptes.push({ compte: k, comptes: [...o.comptes].sort(), ouverture: vu(k, o.solde), ...casesTouche(k), statut: 'a-prouver', raison: touches.get(k) }); continue; }
      const plusieurs = !!cs && (nbParCase.get(cs) || 0) > 1; // des comptes d'une même case peuvent se compenser
      const tres = /^5/.test(k) && !!c && c.statut === 'egal-euro'; // lot A-57 : trésorerie, juge = banque (non codé)
      const statut = !c || tres ? 'a-prouver' : c.statut === 'egal-euro' ? (plusieurs ? 'juge-par-case' : 'egal-euro') : c.statut;
      const raison = !cs ? 'compte-sans-case' : !c ? 'case-illisible' : tres ? 'tresorerie-sans-banque' : c.statut === 'egal-euro' ? (plusieurs ? 'plusieurs-comptes-par-case' : 'centime-non-prouvable') : c.raison;
      comptes.push({ compte: k, comptes: [...o.comptes].sort(), ouverture: o.solde, case: cs || null, statut, raison });
    }
  } else {
    raisons.add('bilan-precedent-non-lu');
    comptes = [...ouverts].filter(([k, o]) => o.solde !== 0 || touches.has(k)).sort(([a], [b]) => a.localeCompare(b))
      .map(([k, o]) => ({ compte: k, comptes: [...o.comptes].sort(), ouverture: vu(k, o.solde), statut: 'a-prouver', raison: touches.get(k) || 'bilan-precedent-non-lu' }));
  }
  // 2e relecture du lot A-5a-1c (FAIBLE) : un compte touché par un montant illisible n'est jamais absent de la liste (solde nul des
  // deux côtés, ou absent de l'ouverture : le moteur commun écarte les soldes nuls)
  const listes = new Set(comptes.map((c) => c.compte));
  for (const k of [...touches.keys()].sort()) if (!listes.has(k)) {
    const o = ouverts.get(k);
    comptes.push({ compte: k, comptes: o ? [...o.comptes].sort() : [], ouverture: vu(k, o ? o.solde : 0), ...(casesDe ? casesTouche(k) : {}), statut: 'a-prouver', raison: touches.get(k) });
  }
  if (inconnu) { // compte touché inconnu : plus aucune égalité ni aucun écart affirmé
    const r = inconnu;
    const prudent = (/** @type {any} */ x) => { if (x.statut === 'a-prouver') return x; const { ecart: _e, ecart_euros: _f, ...y } = x; return { ...y, statut: 'a-prouver', raison: r }; };
    comptes = comptes.map(prudent); cases = cases.map(prudent);
  }
  const ecarts = [...comptes.filter((c) => c.statut === 'ecart').map((c) => ({ compte: c.compte, raison: c.raison, cause: `compte ${c.compte}${c.tiers ? ` (tiers ${c.tiers})` : ''} : ${CFG.raisons[String(c.raison)]}` })),
    ...cases.filter((c) => c.statut === 'ecart').map((c) => ({ case: c.case, raison: c.raison, cause: `case ${c.case} : ${CFG.raisons[String(c.raison)]}` }))];
  const tous = [...comptes, ...cases];
  if (!tous.length) raisons.add('aucun-solde-juge'); // relecture 1 : rien de jugé = rien de prouvé
  // lot A-57 : jamais « prouve » : au mieux « lu-cabinet » (FEC de l'an dernier au centime), sinon « egal-euro » (liasse seule)
  const statut = tous.some((x) => x.statut === 'ecart') ? 'ecart' : raisons.size || tous.some((x) => x.statut === 'a-prouver') ? 'a-prouver'
    : source === 'fec-precedent' ? 'lu-cabinet' : 'egal-euro';
  const juges = [...(source === 'fec-precedent' ? [source] : []), ...(liasseLue ? ['liasse-precedente'] : [])];
  return { version: VERSION_OUVERTURE, an, source, juges, perimetre, regle: CFG.regle, statut, raisons: [...raisons], comptes, cases, ecarts, compteurs: compter(comptes, cases) };
}

/** compteurs N/N @param {any[]} comptes @param {any[]} cases */
function compter(comptes, cases) {
  const n = (/** @type {any[]} */ l, /** @type {string} */ s) => l.filter((x) => x.statut === s).length;
  // lot A-57 : prouves = 0 : aucun juge de preuve (relevé de banque, pièce) n'est codé pour l'ouverture ; egaux_centime = « lu-cabinet »
  return { comptes: comptes.length, prouves: 0, egaux_centime: n(comptes, 'lu-cabinet'), egaux_euro: n(comptes, 'egal-euro'), juges_par_case: n(comptes, 'juge-par-case'), ecarts: n(comptes, 'ecart'), a_prouver: n(comptes, 'a-prouver'),
    cases: cases.length, cases_egales: n(cases, 'egal-euro'), cases_ecarts: n(cases, 'ecart'), cases_a_prouver: n(cases, 'a-prouver') };
}
