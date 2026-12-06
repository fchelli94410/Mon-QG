// S7 (06/12/2026) : déclarations de TVA de FCI comparées aux écritures de l'exercice (relecture du 06/12 prise en compte).
//  - Déclarations chargées dans qg_etat « tva-declarations:<société>:<an> » (liste de { periode, collectee, deductible,
//    netAPayer } en euros, une par déclaration déposée), lues avec listeEtat (api/_etat.js).
//  - Comparaison au centime sur les LIGNES du FEC de l'année (à-nouveaux exclus). Écriture de liquidation = écriture qui
//    touche 4455x (TVA à décaisser), 44567 (crédit à reporter) ou 44583 (remboursement demandé) : elle solde la TVA d'une
//    période déjà déclarée, elle n'en crée pas.
//      TVA collectée (TVA brute) = crédits − débits des comptes 4457x et 4452 (TVA autoliquidée) hors liquidations : les
//        avoirs (débits) sont déduits ;
//      TVA déductible = débits − crédits des comptes 4456x hors 44567, hors liquidations ;
//      net à payer = crédits du compte 44551 dans les liquidations. Une liquidation est datée après sa période (TVA de
//        décembre liquidée en janvier N+1) : la date de l'écriture ne dit pas la période → un écart sur ce poste est
//        « à vérifier », jamais compté comme un écart prouvé.
//  - Aucune déclaration chargée, ou lignes du FEC indisponibles : « inconnu » (jamais vert). Périodicité (config › tva ›
//    periodicite) inconnue ou période manquante : « a_completer ». Société non assujettie (Chelsy) : tâche SIE, jamais cochée.
import { listeEtat } from './_etat.js';
import { COLONNES_FEC, montantCentimes } from './_fec.js';

/** @param {string} op @param {number} an @param {(k: string) => Promise<any>} [lire] */
export function declarationsTVA(op, an, lire) {
  return listeEtat(`tva-declarations:${op}:${an}`, lire);
}

const OUVERTURE = ['AN', 'RAN', 'ANO', 'ANX'];
const estLiquidation = (/** @type {string} */ n) => n.startsWith('4455') || n.startsWith('44567') || n.startsWith('44583');
/**
 * Lignes d'un FEC (texte, tabulation ou « | ») utiles à la TVA ; null si le texte manque ou est illisible.
 * @param {string | null | undefined} texte
 * @returns {{ ecriture: string, compte: string, debit: number, credit: number, liquidation: boolean }[] | null}
 */
export function lignesTVA(texte) {
  const l = String(texte || '').replace(/^﻿/, '').split(/\r?\n/).filter((x) => x !== '');
  if (!l.length) return null;
  const sep = l[0].includes('\t') ? '\t' : l[0].includes('|') ? '|' : null;
  if (!sep) return null;
  const en = l[0].split(sep), ix = Object.fromEntries(COLONNES_FEC.map((k) => [k, en.indexOf(k)]));
  if (['JournalCode', 'EcritureNum', 'CompteNum', 'Debit', 'Credit'].some((k) => ix[k] < 0)) return null;
  const lignes = [];
  for (const x of l.slice(1)) {
    const c = x.split(sep), d = montantCentimes(c[ix.Debit]), k = montantCentimes(c[ix.Credit]);
    if (d === null || k === null) return null;
    if (OUVERTURE.includes(String(c[ix.JournalCode]).trim().toUpperCase())) continue;
    lignes.push({ ecriture: `${c[ix.JournalCode]}|${c[ix.EcritureNum]}`, compte: String(c[ix.CompteNum]).trim(), debit: d, credit: k, liquidation: false });
  }
  const liq = new Set(lignes.filter((x) => estLiquidation(x.compte)).map((x) => x.ecriture));
  for (const x of lignes) x.liquidation = liq.has(x.ecriture);
  return lignes;
}

const POSTES = [
  { id: 'collectee', nom: 'TVA collectée (brute)', champ: 'collectee', comptes: '4457x et 4452, crédits − débits, hors liquidations', mesure: (/** @type {any} */ x) => (!x.liquidation && (x.compte.startsWith('4457') || x.compte.startsWith('4452')) ? x.credit - x.debit : 0) },
  { id: 'deductible', nom: 'TVA déductible', champ: 'deductible', comptes: '4456x hors 44567, débits − crédits, hors liquidations', mesure: (/** @type {any} */ x) => (!x.liquidation && x.compte.startsWith('4456') && !x.compte.startsWith('44567') ? x.debit - x.credit : 0) },
  { id: 'netAPayer', nom: 'TVA nette à payer', champ: 'netAPayer', comptes: '44551, crédits des liquidations', mesure: (/** @type {any} */ x) => (x.liquidation && x.compte.startsWith('44551') ? x.credit : 0), periodeIncertaine: true }
];
const ATTENDUES = { mensuelle: 12, trimestrielle: 4, annuelle: 1 };
const cts = (/** @type {any} */ v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) : null);
const e2 = (/** @type {number} */ c) => (c / 100).toFixed(2);

/** tâche : charger les déclarations de TVA de l'année @param {string} op @param {number} an @param {string} [nom] */
const tacheCharger = (op, an, nom = '') => ({ source_id: `tva-declarations:${op}:${an}`, titre: `${an} : charger les déclarations de TVA ${an} de ${nom || op.toUpperCase()} dans Mon QG`, detail: `Montants de chaque déclaration (TVA collectée, déductible, nette à payer) pris sur impots.gouv (espace professionnel) : sans elles, la TVA ${an} reste « inconnue ».`, faite: false, manuelle: true });
/** tâche : confirmer le non-assujettissement au SIE @param {any} t bloc tva @param {string} op @param {string} [nom] */
export const tacheSIE = (t, op, nom = '') => ({ source_id: `tva-sie:${op}`, titre: `Confirmer au SIE que ${nom || op.toUpperCase()} n’est pas assujettie à la TVA`, detail: (t && t.aConfirmer) || 'à confirmer auprès du service des impôts des entreprises', faite: false, manuelle: true });

/**
 * @param {any} cfg config de la société (bloc tva)
 * @param {string | null} fecTexte FEC de l'année (texte) ; null : lignes indisponibles
 * @param {any[]} declarations
 * @param {{ an: number, op?: string, nom?: string }} o
 */
export function rapprocherTVA(cfg, fecTexte, declarations, { an, op = 'fci', nom = '' }) {
  const t = (cfg && cfg.tva) || null;
  if (!t) return { etat: 'inconnu', ok: null, lignes: [], taches: [], points: [{ titre: 'TVA : règle absente de la configuration', detail: 'bloc « tva » manquant' }] };
  if (t.assujettie === false) {
    const confirme = !!(t.confirmationSIE && t.confirmationSIE.date && t.confirmationSIE.source);
    return { etat: confirme ? 'non_assujettie' : 'non_assujettie_a_confirmer', ok: confirme ? true : null, lignes: [], taches: confirme ? [] : [tacheSIE(t, op, nom)], points: confirme ? [] : [{ titre: 'Non-assujettissement à la TVA : à confirmer au SIE', detail: t.aConfirmer || '' }] };
  }
  const decl = declarations || [];
  if (!decl.length) return { etat: 'inconnu', ok: null, lignes: [], taches: [tacheCharger(op, an, nom)], points: [{ titre: `TVA ${an} : aucune déclaration chargée`, detail: 'Comparaison avec les écritures impossible : état inconnu (pas vert).' }] };
  const illisibles = decl.filter((d) => !d || !d.periode || POSTES.some((p) => cts(d[p.champ]) === null));
  if (illisibles.length) return { etat: 'illisible', ok: false, lignes: [], taches: [], points: [{ titre: `TVA ${an} : ${illisibles.length} déclaration(s) illisible(s)`, detail: 'période ou montant manquant ou non chiffré : rien n’est compté à zéro' }] };
  const fec = lignesTVA(fecTexte);
  if (!fec) return { etat: 'inconnu', ok: null, lignes: [], taches: [], points: [{ titre: `TVA ${an} : lignes du FEC indisponibles`, detail: 'Balance seule ou FEC du cabinet non gardé en texte : il faut les écritures de l’année pour comparer.' }] };
  const lignes = POSTES.map((p) => {
    const ecritures = fec.reduce((s, x) => s + p.mesure(x), 0);
    const declare = decl.reduce((s, d) => s + /** @type {number} */ (cts(d[p.champ])), 0);
    const ecart = declare - ecritures;
    return { id: p.id, nom: p.nom, comptes: p.comptes, declare, ecritures, ecart, ok: ecart === 0, aVerifier: ecart !== 0 && !!p.periodeIncertaine };
  });
  const attendues = ATTENDUES[/** @type {keyof typeof ATTENDUES} */ (t.periodicite)] || null;
  const periodes = [...new Set(decl.map((d) => String(d.periode)))].filter((p) => p.startsWith(String(an)));
  const points = lignes.filter((l) => !l.ok).map((l) => ({ titre: `${l.nom} ${an} : déclarations ≠ écritures${l.aVerifier ? ' (à vérifier)' : ''}`,
    detail: `déclaré ${e2(l.declare)} €, écritures ${e2(l.ecritures)} € (${l.comptes}), écart ${e2(l.ecart)} €${l.aVerifier ? ' : une liquidation est datée après sa période (décembre liquidé en janvier N+1) ; rapprocher déclaration par déclaration' : ''}` }));
  let complet = null;
  if (!attendues) points.push({ titre: 'Périodicité des déclarations de TVA inconnue', detail: 'À écrire dans la configuration (tva › periodicite : mensuelle, trimestrielle ou annuelle) : sans elle, rien ne prouve que toutes les déclarations sont là.' });
  else { complet = periodes.length >= attendues; if (!complet) points.push({ titre: `TVA ${an} : ${periodes.length} déclaration(s) sur ${attendues}`, detail: `périodes chargées : ${periodes.join(', ') || 'aucune'}` }); }
  const ecartProuve = lignes.some((l) => !l.ok && !l.aVerifier), aVerifier = lignes.some((l) => l.aVerifier);
  const etat = ecartProuve ? 'ecart' : aVerifier ? 'a_verifier' : complet ? 'egal' : 'a_completer';
  return { etat, ok: etat === 'egal', lignes, periodes, attendues, taches: complet ? [] : [tacheCharger(op, an, nom)], points };
}
