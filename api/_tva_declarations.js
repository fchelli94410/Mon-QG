// S7 (06/12/2026) : déclarations de TVA de FCI comparées à la balance de l'exercice.
//  - Déclarations chargées dans qg_etat « tva-declarations:<société>:<an> » (liste de { periode, collectee, deductible,
//    netAPayer } en euros, une par déclaration déposée), lues avec listeEtat (api/_etat.js).
//  - Comparaison sur les MOUVEMENTS de l'année (hors à-nouveaux), au centime :
//      TVA collectée déclarée = crédits des comptes 4457x ; TVA déductible = débits des comptes 4456x (hors 44567, crédit à
//      reporter, qui n'est pas de la TVA de l'année) ; net à payer = crédits du compte 44551.
//  - Aucune déclaration chargée : état « inconnu » (jamais vert). Périodicité (config › tva › periodicite) inconnue ou
//    période manquante : « a_completer ». Société non assujettie (Chelsy) : tâche « confirmer au SIE », jamais cochée ici.
import { listeEtat } from './_etat.js';

/** @param {string} op @param {number} an @param {(k: string) => Promise<any>} [lire] */
export function declarationsTVA(op, an, lire) {
  return listeEtat(`tva-declarations:${op}:${an}`, lire);
}

const POSTES = [
  { id: 'collectee', nom: 'TVA collectée', champ: 'collectee', comptes: '4457x (crédits)', garde: (/** @type {string} */ n) => n.startsWith('4457'), sens: 'credit' },
  { id: 'deductible', nom: 'TVA déductible', champ: 'deductible', comptes: '4456x hors 44567 (débits)', garde: (/** @type {string} */ n) => n.startsWith('4456') && !n.startsWith('44567'), sens: 'debit' },
  { id: 'netAPayer', nom: 'TVA nette à payer', champ: 'netAPayer', comptes: '44551 (crédits)', garde: (/** @type {string} */ n) => n.startsWith('44551'), sens: 'credit' }
];
const ATTENDUES = { mensuelle: 12, trimestrielle: 4, annuelle: 1 };
const cts = (/** @type {any} */ v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) : null);

/** tâche : charger les déclarations de TVA de l'année @param {string} op @param {number} an */
const tacheCharger = (op, an) => ({ source_id: `tva-declarations:${op}:${an}`, titre: `${an} : charger les déclarations de TVA ${an} de ${op.toUpperCase()} dans Mon QG`, detail: `Montants de chaque déclaration (TVA collectée, déductible, nette à payer) pris sur impots.gouv (espace professionnel) : sans elles, la TVA ${an} reste « inconnue ».`, faite: false, manuelle: true });
/** tâche : confirmer le non-assujettissement au SIE @param {any} t bloc tva @param {string} op @param {string} [nom] */
export const tacheSIE = (t, op, nom = '') => ({ source_id: `tva-sie:${op}`, titre: `Confirmer au SIE que ${nom || op.toUpperCase()} n’est pas assujettie à la TVA`, detail: (t && t.aConfirmer) || 'à confirmer auprès du service des impôts des entreprises', faite: false, manuelle: true });

/**
 * @param {any} cfg config de la société (bloc tva)
 * @param {Record<string, any> | null} comptes comptes du FEC de l'année (centimes, avec ouverture)
 * @param {any[]} declarations
 * @param {{ an: number, op?: string, nom?: string, depuisBalance?: boolean }} o
 */
export function rapprocherTVA(cfg, comptes, declarations, { an, op = 'fci', nom = '', depuisBalance = false }) {
  const t = (cfg && cfg.tva) || null;
  if (!t) return { etat: 'inconnu', ok: null, lignes: [], taches: [], points: [{ titre: 'TVA : règle absente de la configuration', detail: 'bloc « tva » manquant' }] };
  if (t.assujettie === false) {
    const confirme = !!(t.confirmationSIE && t.confirmationSIE.date && t.confirmationSIE.source);
    return { etat: confirme ? 'non_assujettie' : 'non_assujettie_a_confirmer', ok: confirme ? true : null, lignes: [], taches: confirme ? [] : [tacheSIE(t, op, nom)], points: confirme ? [] : [{ titre: 'Non-assujettissement à la TVA : à confirmer au SIE', detail: t.aConfirmer || '' }] };
  }
  const decl = declarations || [];
  if (!decl.length) return { etat: 'inconnu', ok: null, lignes: [], taches: [tacheCharger(op, an)], points: [{ titre: `TVA ${an} : aucune déclaration chargée`, detail: 'Comparaison avec la balance impossible : état inconnu (pas vert).' }] };
  const illisibles = decl.filter((d) => !d || !d.periode || POSTES.some((p) => cts(d[p.champ]) === null));
  if (illisibles.length) return { etat: 'illisible', ok: false, lignes: [], taches: [], points: [{ titre: `TVA ${an} : ${illisibles.length} déclaration(s) illisible(s)`, detail: 'période ou montant manquant ou non chiffré : rien n’est compté à zéro' }] };
  if (!comptes || depuisBalance) return { etat: 'inconnu', ok: null, lignes: [], taches: [], points: [{ titre: `TVA ${an} : mouvements de l’année inconnus`, detail: 'Balance seule (soldes) : il faut le FEC ou les écritures de l’année pour comparer.' }] };
  const lignes = POSTES.map((p) => {
    const cpt = Object.entries(comptes).filter(([n]) => p.garde(n));
    const balance = cpt.reduce((s, [, c]) => s + (p.sens === 'credit' ? (c.credit || 0) - ((c.ouverture && c.ouverture.credit) || 0) : (c.debit || 0) - ((c.ouverture && c.ouverture.debit) || 0)), 0);
    const declare = decl.reduce((s, d) => s + /** @type {number} */ (cts(d[p.champ])), 0);
    return { id: p.id, nom: p.nom, comptes: p.comptes, declare, balance, ecart: declare - balance, ok: declare === balance };
  });
  const attendues = ATTENDUES[/** @type {keyof typeof ATTENDUES} */ (t.periodicite)] || null;
  const periodes = [...new Set(decl.map((d) => String(d.periode)))].filter((p) => p.startsWith(String(an)));
  const points = lignes.filter((l) => !l.ok).map((l) => ({ titre: `${l.nom} ${an} : déclarations ≠ balance`, detail: `déclaré ${(l.declare / 100).toFixed(2)} €, balance ${(l.balance / 100).toFixed(2)} € (${l.comptes}), écart ${(l.ecart / 100).toFixed(2)} €` }));
  let complet = null;
  if (!attendues) points.push({ titre: 'Périodicité des déclarations de TVA inconnue', detail: 'À écrire dans la configuration (tva › periodicite : mensuelle, trimestrielle ou annuelle) : sans elle, rien ne prouve que toutes les déclarations sont là.' });
  else { complet = periodes.length >= attendues; if (!complet) points.push({ titre: `TVA ${an} : ${periodes.length} déclaration(s) sur ${attendues}`, detail: `périodes chargées : ${periodes.join(', ') || 'aucune'}` }); }
  const egal = lignes.every((l) => l.ok);
  const etat = !egal ? 'ecart' : complet ? 'egal' : 'a_completer';
  return { etat, ok: etat === 'egal', lignes, periodes, attendues, taches: complet ? [] : [tacheCharger(op, an)], points };
}
