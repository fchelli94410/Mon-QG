// Lot A-5a-2b1, action 24 (feuille de route LMNP 2025 : clôture ; docs/PLAN-RECONSTRUCTION.md, étape 6). Fonction pure, sans
// réseau ni IA ; non branchée (branchement à un lot suivant, avec l'adaptateur des séjours lus et des échéances des tableaux de
// prêt). Règles et LISTE FERMÉE des raisons : config/fin-lmnp.json › regularisation ; toute raison passe par R('…') (test
// config ↔ code dans les deux sens, sans filtre). Rien n'est deviné : tout séjour ou échéance fourni qui n'entre dans aucun cas
// prévu produit une cause, jamais « egal » 0 en silence.
//  - 418 : séjour fini dans l'exercice (date de fin lue), net lu > 0, non annulé, dont le versement lu tombe après le 31/12 ;
//  - 1688 : intérêts lus de l'échéance qui couvre le 31/12 (du ≤ 31/12 < au), courus du début de l'échéance au 31/12 (prorata) ;
//    tout prêt fourni (liste prets ou prêt d'une échéance) sans échéance qui couvre le 31/12 = cause par prêt, sauf capital
//    restant dû LU à 0 sur une échéance finie au plus tard le 31/12 (prêt remboursé).
// Comptes calculés : cfg.comptes_traites ; les autres sont marqués non-traite-ce-lot (jamais égaux).
// Comparaison : solde au 31/12 du même compte dans le FEC du cabinet (toutes lignes, à-nouveaux compris) ; écriture de clôture du
// cabinet (datée du 31/12, d'un journal de journaux_cloture si la liste n'est pas vide, hors ouverture) ↔ élément de l'appli :
// même montant ET un mot de 4 lettres au moins du libellé (bien, plateforme, référence du prêt), jamais le montant seul.
// À-nouveau sur un compte extourné à l'ouverture : extourne non émise par ce module (extourne-non-branchee). Les éléments
// deviennent des écritures « od » pour le moteur commun compta/faits/journal.js (aucun 2e moteur).
import { createRequire } from 'node:module';
import { lireLigneFec, codeJournal, dateOk } from './ligne-fec.js';
import { motsDuVendeur, net } from './joindre.js';
import { MOTS_METIER } from './ecarts.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').regularisation;
export const VERSION_REGULARISATION = 'regularisation-3';
const own = (/** @type {any} */ o, /** @type {string} */ k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
/** raison de la liste fermée (jette si absente : jamais une raison hors config) @param {string} k */
const R = (k) => { if (!own(CFG.raisons, k)) throw new Error(`raison hors liste fermée : ${k}`); return k; };
const jour = (/** @type {string} */ d) => Date.parse(`${d}T00:00:00Z`) / 864e5;
const motsDe = (/** @type {any[]} */ xs) => [...new Set(xs.filter(Boolean).flatMap((x) => motsDuVendeur(String(x).split('(')[0])).filter((m) => m.length >= 4 && !MOTS_METIER.has(m)))];
const nom = (/** @type {any} */ x) => net(x).replace(/ /g, '');
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const cleOk = (/** @type {any} */ k) => typeof k === 'string' && k.trim() !== '';
/** clés présentes plus d'une fois dans une liste @param {any[]} xs */
const doublons = (xs) => {
  /** @type {Map<string, number>} */ const n = new Map();
  for (const x of xs) if (objet(x) && cleOk(x.cle)) n.set(x.cle, (n.get(x.cle) || 0) + 1);
  return new Set([...n].filter(([, v]) => v > 1).map(([k]) => k));
};

/**
 * @param {{ an: number, fec: any[] | null, journauxOuverture: string[] | null, sejours: any[] | null, echeances: any[] | null,
 *   prets: string[] | null, biens?: any[], quotePart: string[] | null, cfg?: any }} e
 *   sejours : { cle, bien, plateforme, fin, net, verse_le, lu, annule } ; echeances : { cle, pret, ref, du, au, interets, crd }
 *   (crd : capital restant dû lu après l'échéance) ; prets : prêts connus (tableaux d'amortissement rangés) ; quotePart : biens dont
 *   la quote-part n'est pas prouvée. Aucune source n'a de valeur par défaut : absente (undefined ou null) = source-non-fournie.
 */
export function regularisationLmnp({ an, fec, journauxOuverture, sejours, echeances, prets, biens = [], quotePart, cfg = CFG }) {
  const fin = `${an}-12-31`, debut = `${an}-01-01`;
  /** @type {string[]} */ const raisons = [];
  if (!Array.isArray(fec)) raisons.push(R('fec-absent'));
  else if (!fec.length) raisons.push(R('fec-vide'));
  const lues = (Array.isArray(fec) ? fec : []).map(lireLigneFec);
  if (lues.some((x) => x.raisons.length)) raisons.push(R('fec-illisible'));
  const ok = lues.filter((x) => !x.raisons.length).map((x) => /** @type {any} */ (x.ligne));
  const jo = Array.isArray(journauxOuverture) ? journauxOuverture.map(codeJournal) : [];
  if (!jo.length || jo.some((j) => !j)) raisons.push(R('journaux-ouverture-absents'));
  const ouv = new Set(jo.filter(Boolean));
  const jc = new Set((Array.isArray(cfg.journaux_cloture) ? cfg.journaux_cloture : []).map(codeJournal).filter(Boolean));
  if (!Array.isArray(quotePart)) raisons.push(R('source-non-fournie'));
  const qp = new Set((Array.isArray(quotePart) ? quotePart : []).map(nom));
  for (const b of biens || []) if (b && [b.id, b.nom, b.nomCourt].some((n) => n && qp.has(nom(n)))) for (const n of [b.id, b.nom, b.nomCourt]) if (n) qp.add(nom(n));
  const enQp = (/** @type {any} */ b) => !!b && qp.has(nom(b));
  const prorataLu = !!(cfg.prorata && cfg.prorata.lue === true), defLue = cfg.comptes_source_lue === true;
  const traites = new Set(Array.isArray(cfg.comptes_traites) ? cfg.comptes_traites : []);
  const COMPTES = Object.keys(cfg.comptes);
  /** @type {Record<string, any[]>} */ const el = Object.fromEntries(COMPTES.map((c) => [c, []]));
  /** @type {Record<string, any[]>} */ const causes = Object.fromEntries(COMPTES.map((c) => [c, []]));
  const cause = (/** @type {string} */ c, /** @type {string} */ r, /** @type {any} */ x = {}) => causes[c].push({ raison: r, ...x });
  const elem = (/** @type {string} */ c, /** @type {any} */ x, /** @type {string[]} */ rs0) => {
    if (!Number.isSafeInteger(x.montant) || x.montant <= 0) return; // part nulle (0 jour couru) : pas d'écriture
    const rs = [...new Set([...rs0, ...(defLue ? [] : [R('definition-source-non-lue')])])];
    el[c].push({ ...x, statut: rs.length ? 'a-prouver' : 'prouve', raisons: rs });
  };

  // 418 : séjours finis dans l'exercice, versés après le 31/12
  if (!Array.isArray(sejours)) cause('418', R('source-non-fournie'));
  else {
    const dbl = doublons(sejours);
    for (const s of sejours) {
      if (!objet(s)) { cause('418', R('sejour-non-lu')); continue; }
      if (dbl.has(s.cle)) { cause('418', R('cle-en-double'), { cle: s.cle }); continue; }
      if (s.lu !== true || !cleOk(s.cle) || !dateOk(s.fin) || !Number.isSafeInteger(s.net)) { cause('418', R('sejour-non-lu'), { cle: s.cle }); continue; }
      const v = s.verse_le, vOk = dateOk(v);
      if (v != null && !vOk) { cause('418', R('sejour-non-lu'), { cle: s.cle }); continue; }
      // cas prévus hors exercice, sans cause : séjour de l'exercice suivant non versé au 31/12 ; séjour d'avant soldé au 31/12
      if (s.fin > fin && (v == null || v > fin)) continue;
      if (s.fin < debut && vOk && v <= fin) continue;
      if ((s.annule != null && s.annule !== false) || s.net <= 0) { cause('418', R('sejour-annule'), { cle: s.cle }); continue; }
      if (v == null) { cause('418', R('versement-absent'), { cle: s.cle, montant: s.net }); continue; }
      if (s.fin >= debut && s.fin <= fin) {
        if (v > fin) elem('418', { cle: s.cle, piece: s.cle, montant: s.net, mots: motsDe([s.bien, s.plateforme]), contrepartie: null }, enQp(s.bien) ? [R('quote-part-a-prouver')] : []);
        continue; // versé au plus tard le 31/12 : pas de produit à recevoir
      }
      cause('418', R('sejour-hors-cas'), { cle: s.cle, montant: s.net });
    }
  }

  // 1688 : intérêts courus de l'échéance qui couvre le 31/12, prêt par prêt
  if (!Array.isArray(echeances) || !Array.isArray(prets)) cause('1688', R('source-non-fournie'));
  if (Array.isArray(echeances)) {
    const dbl = doublons(echeances);
    /** @type {Map<string, any[]>} */ const parPret = new Map();
    for (const p of Array.isArray(prets) ? prets : []) if (cleOk(p)) parPret.set(p, []);
    for (const e of echeances) {
      if (objet(e) && cleOk(e.pret) && !parPret.has(e.pret)) parPret.set(e.pret, []);
      if (objet(e) && dbl.has(e.cle)) { cause('1688', R('cle-en-double'), { cle: e.cle }); continue; }
      if (!objet(e) || !cleOk(e.cle) || !cleOk(e.pret) || !dateOk(e.du) || !dateOk(e.au) || e.du >= e.au || !Number.isSafeInteger(e.interets) || e.interets < 0) {
        cause('1688', R('echeance-illisible'), { cle: objet(e) ? e.cle : undefined }); continue;
      }
      /** @type {any[]} */ (parPret.get(e.pret)).push(e);
    }
    for (const [pret, es] of parPret) {
      const couvre = es.filter((e) => e.du <= fin && e.au > fin);
      if (couvre.length > 1) { cause('1688', R('echeance-chevauchement'), { pret }); continue; }
      if (!couvre.length) {
        if (!es.some((e) => e.au <= fin && e.crd === 0)) cause('1688', R('echeance-31-12-absente'), { pret });
        continue;
      }
      const e = couvre[0];
      const m = Math.round(e.interets * (jour(fin) - jour(e.du)) / (jour(e.au) - jour(e.du)));
      elem('1688', { cle: e.cle, piece: e.cle, montant: m, mots: motsDe([e.ref, e.pret]), contrepartie: cfg.compte_interets }, prorataLu ? [] : [R('prorata-source-non-lue')]);
    }
  }

  // comparaison au FEC : solde au 31/12 ; écritures de clôture appariées par montant ET mot du libellé
  const comptes = Object.entries(cfg.comptes).map(([c, d]) => {
    const du = ok.filter((l) => d.prefixes.some((/** @type {string} */ p) => l.compte.startsWith(p)) && l.date <= fin);
    const signe = d.sens === 'credit' ? -1 : 1, v = (/** @type {any} */ l) => signe * (l.debit - l.credit);
    const fecSolde = Array.isArray(fec) ? du.reduce((s, l) => s + v(l), 0) : null;
    const cs = [...raisons.map((r) => ({ raison: r }))];
    if (!traites.has(c)) {
      cs.push({ raison: R('non-traite-ce-lot') });
      return { compte: c, nom: d.nom, fec: fecSolde, appli: 0, statut: 'ecart', causes: cs, elements: [] };
    }
    cs.push(...causes[c]);
    const clotures = du.filter((l) => l.date === fin && !ouv.has(l.journal) && (!jc.size || jc.has(l.journal)) && v(l) > 0);
    if (d.extourne === true && du.some((l) => ouv.has(l.journal) && l.debit - l.credit !== 0)) cs.push({ raison: R('extourne-non-branchee') });
    const libre = new Set(clotures.map((l) => l.cle));
    for (const x of el[c]) {
      const f = clotures.find((l) => libre.has(l.cle) && v(l) === x.montant && x.mots.some((/** @type {string} */ m) => ` ${net(l.libelle)} `.includes(` ${m} `)));
      if (f) { libre.delete(f.cle); x.ecriture = f.cle; } else x.ecriture = null;
      if (x.statut !== 'prouve') cs.push({ raison: x.raisons[0], cle: x.cle, montant: x.montant });
      else if (!f) cs.push({ raison: R('piece-sans-ecriture-cabinet'), cle: x.cle, montant: x.montant });
    }
    for (const l of clotures) if (libre.has(l.cle)) cs.push({ raison: R('ecriture-cabinet-sans-piece'), cle: l.cle, montant: v(l) });
    const appli = el[c].filter((x) => x.statut === 'prouve').reduce((s, x) => s + x.montant, 0);
    if (!cs.length && fecSolde !== appli) cs.push({ raison: R('ecart-montant') });
    return { compte: c, nom: d.nom, fec: fecSolde, appli, statut: !cs.length && fecSolde === appli ? 'egal' : 'ecart', causes: cs,
      elements: el[c].map(({ mots: _m, ...x }) => x) };
  });
  // écritures de clôture pour le moteur commun (date de clôture ; contrepartie lue, sinon compte d'attente)
  const od = Object.entries(cfg.comptes).flatMap(([c, d]) => el[c].map((x) => {
    const contre = x.contrepartie || cfg.compte_attente, m = x.montant, st = x.statut === 'prouve' ? 'prouve' : 'a-prouver';
    const reg = { compte: d.compte_od, debit: d.sens === 'debit' ? m : 0, credit: d.sens === 'credit' ? m : 0, statut: st };
    const cp = { compte: contre, debit: d.sens === 'credit' ? m : 0, credit: d.sens === 'debit' ? m : 0, statut: st === 'prouve' && x.contrepartie ? 'prouve' : 'a-prouver' };
    return { journal: cfg.journal_od, date: fin, piece: x.piece, lib: `${d.nom}`, source: `regul-${c}-${x.cle}`, lignes: [reg, cp] };
  }));
  return { version: VERSION_REGULARISATION, an, raisons, comptes, od,
    compte: { egaux: comptes.filter((x) => x.statut === 'egal').length, comptes: comptes.length, a_prouver: comptes.reduce((s, x) => s + x.elements.filter((/** @type {any} */ e) => e.statut !== 'prouve').length, 0) } };
}

/**
 * Test bloquant (action 24) : chaque compte de la config présent une fois ; « egal » seulement au centime, sans cause, pour un
 * compte traité ; sinon « ecart » avec au moins une cause de la liste fermée ; appli recalculé depuis les éléments prouvés ; tout
 * élément prouvé a sa pièce et un montant > 0 en centimes. Rend la liste des manquements (vide = conforme).
 * @param {any} r résultat de regularisationLmnp @param {{ cfg?: any }} [o]
 */
export function controlerRegularisation(r, { cfg = CFG } = {}) {
  /** @type {string[]} */ const err = [];
  const dans = (/** @type {any} */ k) => typeof k === 'string' && own(cfg.raisons, k);
  const traites = new Set(Array.isArray(cfg.comptes_traites) ? cfg.comptes_traites : []);
  for (const k of (r && r.raisons) || []) if (!dans(k)) err.push(`raison hors liste fermée : ${k}`);
  const vus = ((r && r.comptes) || []).map((/** @type {any} */ c) => c && c.compte);
  for (const c of Object.keys(cfg.comptes)) if (vus.filter((/** @type {any} */ x) => x === c).length !== 1) err.push(`${c} : compte absent ou en double`);
  for (const c of (r && r.comptes) || []) {
    const els = Array.isArray(c.elements) ? c.elements : [], cs = Array.isArray(c.causes) ? c.causes : [];
    const somme = els.filter((/** @type {any} */ e) => e.statut === 'prouve').reduce((s, /** @type {any} */ e) => s + e.montant, 0);
    if (c.appli !== somme) err.push(`${c.compte} : total de l'appli différent de la somme des éléments prouvés`);
    if (c.statut === 'egal') {
      if (!traites.has(c.compte)) err.push(`${c.compte} : compte non traité à ce lot dit égal`);
      if (!Number.isSafeInteger(c.fec) || c.fec !== c.appli || cs.length) err.push(`${c.compte} : égal sans égalité au centime`);
    } else if (c.statut !== 'ecart') err.push(`${c.compte} : statut inconnu`);
    else if (!cs.length) err.push(`${c.compte} : écart sans cause`);
    for (const x of cs) if (!x || !dans(x.raison)) err.push(`${c.compte} : cause hors liste fermée (${x && x.raison})`);
    for (const e of els) {
      const ers = Array.isArray(e.raisons) ? e.raisons : [];
      if (!Number.isSafeInteger(e.montant) || e.montant <= 0) err.push(`${c.compte} ${e.cle} : montant illisible ou négatif`);
      if (e.statut === 'prouve' && (!e.piece || ers.length)) err.push(`${c.compte} ${e.cle} : prouvé sans pièce`);
      if (e.statut !== 'prouve' && !ers.length) err.push(`${c.compte} ${e.cle} : à prouver sans raison`);
      for (const x of ers) if (!dans(x)) err.push(`${c.compte} ${e.cle} : raison hors liste fermée (${x})`);
    }
  }
  return err;
}
