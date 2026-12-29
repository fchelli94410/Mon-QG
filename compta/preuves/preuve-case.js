// Lot e48-calc (23/12/2026, fiche docs/lancements/LOT-e48-calc.json relue « pro ») : preuve banque + pièce de chaque case d'une
// liasse de société, écriture par écriture (calcul seul, aucun écran dans ce lot). Règle de l'utilisateur : un chiffre est prouvé par un document ET par
// la banque. Fonctions pures (aucune lecture) ; rien n'est deviné : une forme de preuve non lue ici = « à prouver ».
//  - « banque » : écriture de banque (origine banque) dont la contrepartie est reliée et dont la preuve cite un document lu en base
//    (jeton doc:<sha>:<lecteur> présent dans la base). Exclusions d'abord : preuve « total-annuel … », historique des titres,
//    relevé des cessions (à prouver même avec un jeton doc:) ; virement entre deux comptes de l'entité : à prouver (jumeau pas montré).
//  - « calcul » : écriture sans banque par nature, liste fermée par la source (intérêts courus, extourne, inventaire aux valeurs
//    imprimées), toutes ses lignes prouvées (vente encaissée : sa preuve cite le document de la facture émise = « banque ») ;
//  - lot e48-carte-5 : « reprise » = à-nouveau (origine ouverture) jugé sur les seules lignes des comptes de la case, toutes « prouve »
//    (repris de la clôture de l'an dernier, lue dans le FEC de l'exercice précédent : le bilan déposé n'est pas lu) ; « pv » = affectation
//    du résultat (source affectation-n1) dont toutes les lignes sont prouvées, le PV en base, et aucun à-nouveau à prouver sur ses comptes ;
//    toutes deux sans banque par nature, comptées à part avec « calcul », jamais « juste » ;
//  - tout le reste : « a-prouver », avec la raison.
// Case : « juste » si toutes ses écritures sont « banque » ; « calcul » (groupe « sans banque par nature ») si toutes sont « banque »,
// « calcul », « reprise » ou « pv » avec au moins une qui n'est pas « banque » ; « zero » (à 0 sans écriture, compté à part, jamais juste) si aucune écriture et montant 0 ; sinon « a-prouver ».

import { REPRIS } from './reprise-n1.js';

/** sources des écritures « par calcul » (liste fermée, compta/faits/journal-entite.js) */
export const SOURCES_CALCUL = [/^courus-/, /^extourne-/, /^inv-/];
/** lecteurs de documents dont la preuve n'est pas lue par cet écran (formes à ajouter dans un lot suivant) */
const LECTEURS_EXCLUS = [/^historique-titres/, /^releve-cessions/];
const DOC = /(?:^|\s)(doc:[0-9a-f]{8,}:[A-Za-z0-9._-]+)(?=\s|$|;)/g;

/** jetons doc: d'une preuve @param {any} p @returns {string[]} */
export function docsDe(p) { return typeof p === 'string' ? [...p.matchAll(DOC)].map((m) => m[1]) : []; }

/** preuve par le total imprimé de l'année, sans le versement @param {string} p */
export const estTotalAnnuel = (p) => /^total-annuel\b/.test(p);
/** preuve par l'historique des titres ou le relevé des cessions, que cet écran ne sait pas contrôler @param {string} p @param {string[]} docs ses jetons */
export const estTitres = (p, docs) => /(?:^|\s)fait:historique-titres:/.test(p) || docs.some((d) => LECTEURS_EXCLUS.some((r) => r.test(d.split(':')[2])));

/**
 * Classe une écriture du journal (forme rangée par api/_compta_journal_entite.js).
 * @param {any} e
 * @param {{ docs: Set<string>, virement: string | null, ouvNon?: Set<string> }} o docs = clés doc: présentes en base ; ouvNon = comptes dont une ligne d'à-nouveau n'est pas prouvée
 * @returns {{ etat: 'banque' | 'calcul' | 'reprise' | 'pv' | 'a-prouver', raison: string | null, pieces: string[], nonProuves?: Map<string, string> }}
 */
export function classerEcriture(e, o) {
  const lignes = Array.isArray(e.lignes) ? e.lignes : [];
  const src = String(e.source || '');
  if (e.origine === 'banque') {
    const c = lignes[1];
    if (!c) return { etat: 'a-prouver', raison: 'écriture de banque illisible (contrepartie absente)', pieces: [] };
    if (o.virement && c.compte === o.virement) return { etat: 'a-prouver', raison: 'virement interne : l\'autre ligne de banque pas encore montrée', pieces: [] };
    if (c.statut !== 'reliee') return { etat: 'a-prouver', raison: `écriture de banque sans pièce${c.raison ? ` : ${c.raison}` : ''}`, pieces: [] };
    const p = typeof c.preuve === 'string' ? c.preuve : '';
    const docs = docsDe(p);
    if (estTotalAnnuel(p)) return { etat: 'a-prouver', raison: `forme de preuve pas encore lue par l'écran (total annuel imprimé, versement non imprimé) : ${p}`, pieces: docs };
    if (estTitres(p, docs)) return { etat: 'a-prouver', raison: `forme de preuve pas encore lue par l'écran (titres) : ${p}`, pieces: docs };
    if (!docs.length) return { etat: 'a-prouver', raison: p ? `forme de preuve pas encore lue par l'écran : ${p}` : 'écriture de banque sans pièce (preuve non écrite)', pieces: [] };
    const absents = docs.filter((d) => !o.docs.has(d));
    if (absents.length) return { etat: 'a-prouver', raison: `document absent de la base : ${absents.join(' ')}`, pieces: docs };
    return { etat: 'banque', raison: null, pieces: docs };
  }
  if (e.origine === 'ouverture') {
    // lot e48-carte-5 : jugé par compte (etatPourCase) ; ligne non « prouve » = à prouver pour les cases de ce compte seulement
    if (!lignes.length) return { etat: 'a-prouver', raison: 'à-nouveau illisible (aucune ligne)', pieces: [] };
    /** @type {Map<string, string>} */ const nonProuves = new Map();
    for (const l of lignes) if (l.statut !== 'prouve' && l.statut !== REPRIS && !nonProuves.has(String(l.compte))) nonProuves.set(String(l.compte), `à-nouveau non prouvé${l.raison ? ` : ${l.raison}` : ' (ligne non prouvée)'}`);
    return { etat: 'reprise', raison: null, pieces: [], nonProuves };
  }
  if (src === 'affectation-n1') {
    const non = lignes.find((/** @type {any} */ l) => l.statut !== 'prouve');
    if (!lignes.length || non) return { etat: 'a-prouver', raison: `affectation du résultat non prouvée${non && non.raison ? ` : ${non.raison}` : ''}`, pieces: [] };
    const docs = [...new Set(lignes.flatMap((/** @type {any} */ l) => docsDe(l.preuve)))];
    if (!docs.length) return { etat: 'a-prouver', raison: 'affectation du résultat sans procès-verbal cité', pieces: [] };
    const absents = docs.filter((d) => !o.docs.has(d));
    if (absents.length) return { etat: 'a-prouver', raison: `document absent de la base : ${absents.join(' ')}`, pieces: docs };
    const appui = lignes.find((/** @type {any} */ l) => o.ouvNon && o.ouvNon.has(String(l.compte)));
    if (appui) return { etat: 'a-prouver', raison: `ventilation appuyée sur un à-nouveau à prouver (compte ${appui.compte})`, pieces: docs };
    return { etat: 'pv', raison: null, pieces: docs };
  }
  if (SOURCES_CALCUL.some((r) => r.test(src))) {
    const non = lignes.find((/** @type {any} */ l) => l.statut !== 'prouve' && l.statut !== 'reliee' && l.statut !== REPRIS);
    if (non) return { etat: 'a-prouver', raison: `écriture de calcul non prouvée${non.raison ? ` : ${non.raison}` : ''}`, pieces: [] };
    return { etat: 'calcul', raison: null, pieces: lignes.flatMap((/** @type {any} */ l) => docsDe(l.preuve)) };
  }
  if (/^fac-/.test(src)) return { etat: 'a-prouver', raison: 'facture sans ligne de banque sur ce compte (paiement sur le compte fournisseur, rapprochement pas encore montré)', pieces: [] };
  const p = lignes.map((/** @type {any} */ l) => l.preuve).filter((x) => typeof x === 'string' && x).join(' ');
  return { etat: 'a-prouver', raison: `écriture sans ligne de banque${p ? ` (forme de preuve pas encore lue par l'écran : ${p})` : ''}`, pieces: [] };
}

/** mots de chaque écriture sans banque par nature (raison de la case) */
const NATURE = /** @type {Record<string, string>} */ ({ calcul: 'calcul', reprise: 'à-nouveau repris de la clôture de l\'an dernier', repris: 'repris des comptes approuvés de l\'an dernier', pv: 'affectation prouvée par le procès-verbal' });

/**
 * État d'une écriture pour une case : un à-nouveau est jugé sur les seules lignes des comptes de la case (lot e48-carte-5).
 * @param {ReturnType<typeof classerEcriture>} k @param {string[]} comptes
 * @returns {{ etat: 'banque' | 'calcul' | 'reprise' | 'pv' | 'a-prouver', raison: string | null, pieces: string[] }}
 */
export function etatPourCase(k, comptes) {
  if (k.etat !== 'reprise' || !k.nonProuves) return k;
  const c = (comptes || []).map(String).find((x) => /** @type {Map<string, string>} */ (k.nonProuves).has(x));
  return c ? { etat: 'a-prouver', raison: /** @type {string} */ (/** @type {Map<string, string>} */ (k.nonProuves).get(c)), pieces: [] } : k;
}

/**
 * Classe les cases d'une liasse de société d'après les écritures du journal.
 * @param {{ ecritures: any[], preuves_lignes?: boolean }} journal @param {Record<string, { comptes?: string[], statut?: string }>} casesJeu cases du jeu de la liasse
 *   (seule une case « juste », ou « repris-n-1 » jamais montrée juste, peut être classée)
 * @param {{ docs: Set<string>, virement: string | null }} o
 * @param {Map<string, number | null>} montants montant de chaque case (euros, null = sans valeur)
 * @returns {{ cases: Map<string, { etat: 'juste' | 'calcul' | 'zero' | 'a-prouver', raison: string | null, ecritures: number[] }>, classes: ReturnType<typeof classerEcriture>[] }}
 *   ecritures = index dans journal.ecritures
 */
export function classerCases(journal, casesJeu, o, montants) {
  const ecr = Array.isArray(journal && journal.ecritures) ? journal.ecritures : [];
  // ancien rangement : liasse sans comptes par case, ou journal sans preuve des lignes = aucune case juste (raison dite)
  const sansComptes = !Object.values(casesJeu).some((c) => Array.isArray(c && c.comptes));
  const sansPreuves = !(journal && journal.preuves_lignes === true);
  /** @type {Set<string>} */ const ouvNon = new Set();
  for (const e of ecr) if (e && e.origine === 'ouverture') for (const l of e.lignes || []) if (l.statut !== 'prouve' && l.statut !== REPRIS) ouvNon.add(String(l.compte));
  const classes = ecr.map((e) => classerEcriture(e, { ...o, ouvNon }));
  /** @type {Map<string, number[]>} */ const parCompte = new Map();
  ecr.forEach((e, i) => { for (const l of e.lignes || []) { const k = String(l.compte); const t = parCompte.get(k) || []; if (!t.includes(i)) t.push(i); parCompte.set(k, t); } });
  /** @type {Map<string, { etat: 'juste' | 'calcul' | 'zero' | 'a-prouver', raison: string | null, ecritures: number[] }>} */ const out = new Map();
  const idxDe = (/** @type {any} */ c) => [...new Set(((c && c.comptes) || []).flatMap((/** @type {any} */ n) => parCompte.get(String(n)) || []))].sort((a, b) => a - b);
  for (const [id, c] of Object.entries(casesJeu)) {
    // lot e48-carte-3 : case non juste au calcul = toujours « a-prouver » (jamais juste, calcul ni zéro), avec ses écritures pour les montrer
    if (!c || (c.statut !== 'juste' && c.statut !== REPRIS)) { out.set(id, { etat: 'a-prouver', raison: `case à prouver au calcul${c && c.statut ? ` (statut « ${c.statut} »)` : ''}`, ecritures: sansPreuves ? [] : idxDe(c) }); continue; }
    if (sansComptes) { out.set(id, { etat: 'a-prouver', raison: 'comptes par case non rangés (calcul d\'une ancienne version) : passage du robot « Journal de banque » à faire', ecritures: [] }); continue; }
    if (sansPreuves) { out.set(id, { etat: 'a-prouver', raison: 'preuves non rangées dans le journal : passage du robot « Journal de banque » à faire', ecritures: [] }); continue; }
    const idx = idxDe(c);
    if (!idx.length) {
      out.set(id, montants.get(id) === 0 && c.statut === 'juste' ? { etat: 'zero', raison: 'à 0 sans écriture (ni banque ni pièce : compté à part)', ecritures: [] }
        : { etat: 'a-prouver', raison: 'aucune écriture du journal sur les comptes de la case', ecritures: [] });
      continue;
    }
    const eff = idx.map((i) => etatPourCase(classes[i], c.comptes || []));
    const non = eff.filter((k) => k.etat === 'a-prouver');
    if (non.length) { out.set(id, { etat: 'a-prouver', raison: `${non.length} écriture(s) sur ${idx.length} sans banque + pièce, dont : ${non[0].raison}`, ecritures: idx }); continue; }
    const sansB = eff.filter((k) => k.etat !== 'banque'), reste = sansB.length < eff.length ? ', le reste banque + pièce' : '';
    // lot reprise-n1-2 : une case reprise n'est jamais « juste », même si l'écran ne voit que des écritures de banque
    const rep = c.statut === REPRIS, natures = [...new Set([...sansB.map((k) => NATURE[rep && k.etat === 'reprise' ? 'repris' : k.etat]), ...(rep ? [NATURE.repris] : [])])];
    out.set(id, natures.length ? { etat: 'calcul', raison: `sans banque par nature (${natures.join(', ')})${reste}`, ecritures: idx } : { etat: 'juste', raison: null, ecritures: idx });
  }
  return { cases: out, classes };
}
