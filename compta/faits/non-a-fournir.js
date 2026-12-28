// Lot chelsy-c2-zero (28/12/2026, fiche docs/lancements/LOT-chelsy-c2-zero.json) : tableau 2033-E « non à fournir » quand la borne haute
// du chiffre d'affaires de l'exercice de 12 mois est au plus le seuil (notice 2033-NOT-SD 2026 l.1038-1039 : chiffre d'affaires « ramené
// à 12 mois » comparé au seuil ; BOI-CVAE-BASE-20-10 § 20, 30, 40). Règles : config/liasse_is.json ›
// valeur_ajoutee.non_a_fournir ; seuil : config/fiscalite.json › formulairesRSI.seuil2033E. Fonction pure, en centimes ; jamais un 0 :
// les cases « non à fournir » n'ont aucune valeur (null). Toute condition non prouvée = règle refusée, avec sa raison.
import { centimesFiscaux } from '../../api/_fiscalite.js';
import { arrondiEuro } from '../preuves/liasse.js';

const commence = (/** @type {string} */ n, /** @type {string[]} */ p) => (p || []).some((x) => String(n).startsWith(x));

/**
 * @param {{ an: number, entite: string | null, cfg: any, journal: any, liasse: any, regle: any, global: string[] }} e
 * @returns {null | { applique: boolean, raison: string, borne: number | null, seuil: number | null }} null : entité hors liste (règle inactive)
 */
export function nonAFournir({ an, entite, cfg, journal, liasse, regle, global }) {
  if (!regle || !regle.entites || !entite || regle.entites[entite] !== true) return null;
  const non = (/** @type {string} */ raison, /** @type {number | null} */ borne = null, /** @type {number | null} */ seuil = null) => ({ applique: false, raison, borne, seuil });
  /** @type {number} */ let seuil;
  try { seuil = centimesFiscaux('formulairesRSI', 'seuil2033E'); } catch { return non('seuil de config/fiscalite.json › formulairesRSI.seuil2033E illisible'); }
  if (!journal) return non('source illisible : journal de l\'exercice absent');
  if (!Array.isArray(journal.ecritures) || !journal.balance) return non('source illisible : écritures ou balance du journal absentes');
  if (!liasse || !liasse.cases) return non('source illisible : plaquette de l\'exercice absente');
  if (global.length) return non(`cause globale : ${[...new Set(global)].join(' ; ')}`);
  const ecr = /** @type {any[]} */ (journal.ecritures), balance = /** @type {Record<string, any>} */ (journal.balance);
  // exercice de 12 mois lu : à-nouveaux au 1er janvier, toutes les écritures datées dans l'année ; sinon premier exercice ou autre durée
  const ouv = ecr.filter((x) => x && x.origine === 'ouverture');
  if (!ouv.length || ouv.some((x) => x.date !== `${an}-01-01`) || ecr.some((x) => typeof x.date === 'string' && !x.date.startsWith(`${an}-`))) return non('exercice de 12 mois non lu (premier exercice, aucun à-nouveau au 1er janvier, ou autre durée) : prorata non utilisé');
  // commission sur vente (6222) : le chiffre d'affaires pourrait être brut d'un intermédiaire
  const com = Object.entries(balance).filter(([n, x]) => commence(n, regle.commission) && x.debit > 0).map(([n]) => n);
  if (com.length) return non(`commission sur vente au journal (compte ${com.join(', ')} débité)`);
  // crédit sans contrepartie (correction 2 de chelsy-zero-1)
  const banque = (/** @type {string} */ n) => commence(n, regle.banques) || Object.values((cfg && cfg.comptes) || {}).includes(n);
  /** @type {Map<string, number>} */ const enc = new Map();
  for (const x of ecr) {
    if (!x || x.origine === 'ouverture') continue;
    const ls = /** @type {any[]} */ (x.lignes || []);
    for (const l of ls) {
      if (!(l.credit > 0) || !commence(l.compte, regle.surveilles)) continue;
      const deb = ls.filter((y) => y !== l && y.debit > 0);
      if (deb.length && deb.every((y) => commence(y.compte, regle.charge_ou_actif))) continue;
      if (deb.some((y) => banque(y.compte))) { enc.set(l.compte, (enc.get(l.compte) || 0) + l.credit); continue; }
      return non(`crédit sans contrepartie : compte ${l.compte} crédité contre ${deb.map((y) => y.compte).join(', ') || 'aucun débit'}`);
    }
  }
  for (const [n, s] of enc) {
    let couvert = 0;
    for (const x of ecr) {
      if (!x || x.origine === 'ouverture') continue;
      const ls = /** @type {any[]} */ (x.lignes || []);
      if (!ls.some((y) => y.credit > 0 && y.compte !== n && (banque(y.compte) || commence(y.compte, regle.couverture)))) continue;
      for (const y of ls) if (y.compte === n) couvert += y.debit;
    }
    if (couvert < s) return non(`crédit sans contrepartie : encaissements du compte ${n} non rendus ni portés en produit dans l'exercice`);
  }
  // borne haute du chiffre d'affaires
  let borne = 0;
  const net = (/** @type {string} */ p) => Object.entries(balance).filter(([n]) => n.startsWith(p)).reduce((t, [, x]) => t + x.credit - x.debit, 0);
  for (const p of (regle.borne && regle.borne.nets) || []) borne += Math.max(0, net(p));
  for (const p of (regle.borne && regle.borne.entiers) || []) borne += Math.max(0, net(p));
  // statut non prouvé d'un compte 6 ou 7 : borne haute lue sur pièce, sinon refus (correction 3)
  for (const s of journal.statuts || []) {
    if (!s || s.statut === 'prouve' || !(s.comptes || []).some((/** @type {string} */ n) => /^[67]/.test(n))) continue;
    if (!Number.isInteger(s.borne_haute) || s.borne_haute < 0) return non(`statut « ${s.quoi} » non prouvé sur un compte 6 ou 7, sans borne lue sur pièce`);
    borne += s.borne_haute;
  }
  for (const [n, alt] of Object.entries((cfg && cfg.alternatives) || {})) if ([n, ...(/** @type {string[]} */ (alt) || [])].some((x) => /^7/.test(x))) return non(`compte ${n} à classement incertain touchant un produit (config alternatives), sans borne lue`);
  for (const n of Object.keys((cfg && cfg.comptes_a_prouver) || {})) if (/^7/.test(n)) return non(`compte ${n} à prouver en config, sans borne lue`);
  if (borne > seuil) return non(`borne haute du chiffre d'affaires ${arrondiEuro(borne)} € au-dessus du seuil de ${seuil / 100} € HT`, borne, seuil);
  // plaquette : comparaison seulement
  const imprime = (/** @type {string} */ id) => { const p = liasse.cases[id]; return p && p.etat === 'imprime' && Number.isInteger(p.centimes) ? /** @type {number} */ (p.centimes) : null; };
  const contre = (regle.cases || []).map((/** @type {string} */ k) => `2033-E|${k}`).filter((/** @type {string} */ id) => { const v = imprime(id); return v !== null && v !== 0; });
  if (contre.length) return non(`plaquette contredit la borne (montant imprimé en ${contre.join(', ')})`, borne, seuil);
  const ca = (regle.ca_plaquette || []).map(imprime);
  if (ca.some((/** @type {number | null} */ v) => v !== null) && ca.reduce((/** @type {number} */ t, /** @type {number | null} */ v) => t + (v || 0), 0) / 100 > arrondiEuro(borne)) return non('plaquette contredit la borne (chiffre d\'affaires imprimé au-dessus de la borne haute)', borne, seuil);
  return { applique: true, raison: `non à fournir : borne haute du chiffre d'affaires ${arrondiEuro(borne)} € au plus ${seuil / 100} € HT, exercice de 12 mois (notice 2033-NOT-SD 2026, tableau 2033-E ; BOI-CVAE-BASE-20-10 § 20, 30, 40)`, borne, seuil };
}
