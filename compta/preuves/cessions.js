// Lot A-5a-1 (21/12/2026, feuille de route LMNP, action 58) : cessions et sorties d'actifs de l'exercice. Fonction pure.
// Règle, motifs et liste FERMÉE des raisons : config/fin-lmnp.json › cessions.
//  - banque : chaque crédit de l'exercice dont le libellé (minuscules, sans accents) porte un motif de notaire ou de vente doit être
//    classé par une règle AUTORISÉE en config (cessions.classement_credit : types ou identifiants de règle, chacun ajouté avec sa
//    pièce lue ; une règle large perso / interne / intermédiaire ne suffit pas) et dont la catégorie n'attend pas sa pièce ; sinon
//    « non classé » ; tout crédit SANS règle (ou en attente de pièce) au-dessus du seuil de config (cessions.seuil_credit_non_classe,
//    avec sa source) est aussi « non classé », quel que soit son libellé (relecture 1 du lot A-5a-1a) ;
//  - une ligne de FEC ou un crédit de banque sans date lisible (AAAA-MM-JJ) n'est jamais ignoré : raison, pas d'« aucune cession » ;
//  - FEC de l'exercice hors à-nouveaux : une ligne sur un compte de sortie (675, 775) ou au crédit d'une immobilisation brute
//    = sortie d'actif, qui demande son acte (déclaré en config ; lecteur d'acte à coder avec la 1re pièce réelle) : tant qu'aucun
//    acte n'est lu par programme, toute sortie reste « à prouver » (aucun statut « sorties » prouvé) ;
//  - « aucune cession » seulement si les deux sources sont lues, 0 crédit non classé et 0 sortie ; la liasse déposée (renvoi
//    « cédées » de la 2033-A, diminutions de la 2033-C) est une comparaison : si elle imprime une cession, « aucune cession » tombe.
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').cessions;
export const VERSION_CESSIONS = CFG.version;
const MOTIFS = /** @type {string[]} */ (CFG.motifs_credit).map((m) => new RegExp(m, 'i'));
const simple = (/** @type {any} */ s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** date AAAA-MM-JJ réelle (mois 01-12, jour du mois) @param {any} d */
const dateOk = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(d ?? '')); if (!m) return false; const x = new Date(`${m[0]}T00:00:00Z`); return !Number.isNaN(x.getTime()) && x.toISOString().slice(0, 10) === m[0]; };
const commence = (/** @type {string} */ c, /** @type {string[]} */ l) => l.some((p) => c.startsWith(p));

/**
 * @param {{ an: number, lignes: any[] | null, fec: any[] | null, journauxOuverture: string[], actes?: any[],
 *   juge?: { cedees: number | null, diminutions: Record<string, number | null> } | null, autorises?: { types: string[], regles: string[] },
 *   seuil?: number }} e
 *   lignes : lignes de banque classées (base-banque : id, date, montant, libelle, regle, type, pcg) ; fec : lignes du FEC de
 *   l'exercice ; actes : actes de cession déclarés pour l'exercice ; juge : valeurs lues sur la liasse déposée (null = non lue)
 */
export function cessionsLmnp({ an, lignes, fec, journauxOuverture, actes = [], juge = null, autorises = CFG.classement_credit, seuil = CFG.seuil_credit_non_classe.centimes }) {
  const dansAn = (/** @type {any} */ d) => dateOk(d) && String(d).startsWith(`${an}-`);
  /** @type {string[]} */ const raisons = [];
  if (!Array.isArray(fec)) raisons.push('fec-exercice-absent');
  if (!Array.isArray(lignes)) raisons.push('banque-absente');
  if ((fec || []).some((l) => l && !dateOk(l.date))) raisons.push('fec-ligne-non-datee');
  if ((lignes || []).some((l) => l && l.montant > 0 && !dateOk(l.date))) raisons.push('banque-ligne-non-datee');
  const sansRegle = (/** @type {any} */ l) => !l.regle || !l.type || l.type === 'piece';
  const credits = (lignes || []).filter((l) => l && dansAn(l.date) && l.montant > 0)
    .map((l) => ({ l, motif: MOTIFS.some((re) => re.test(simple(l.libelle))) ? 'libelle' : sansRegle(l) && l.montant > seuil ? 'seuil' : null }))
    .filter((x) => x.motif)
    .map(({ l, motif }) => {
      const classe = !sansRegle(l) && (autorises.regles.includes(String(l.regle)) || autorises.types.includes(String(l.type)));
      return { id: l.id, date: l.date, regle: l.regle || null, type: l.type || null, pcg: l.pcg || null, motif, statut: classe ? 'classe' : 'non-classe', raison: classe ? null : 'credit-non-classe' };
    });
  const ouv = new Set(journauxOuverture), sansActe = actes && actes.length ? 'acte-non-lu' : 'acte-absent';
  const sorties = (fec || []).filter((l) => l && dansAn(l.date) && !ouv.has(String(l.journal))
    && (commence(String(l.compte), CFG.comptes_sortie) || (commence(String(l.compte), CFG.comptes_immobilisation) && (l.credit || 0) > (l.debit || 0))))
    .map((l) => ({ cle: l.cle || null, ecriture: l.ecriture ?? null, date: l.date, compte: String(l.compte), statut: 'a-prouver', raison: sansActe }));
  // banque : un crédit classé sur un compte de sortie ou d'immobilisation est aussi une sortie
  for (const c of credits) if (c.statut === 'classe' && c.pcg && (commence(c.pcg, CFG.comptes_sortie) || commence(c.pcg, CFG.comptes_immobilisation))) sorties.push({ cle: c.id, ecriture: null, date: c.date, compte: c.pcg, statut: 'a-prouver', raison: sansActe });
  const jl = juge ? { lu: true, cedees: juge.cedees ?? null, diminutions: juge.diminutions || {} } : { lu: false, cedees: null, diminutions: {} };
  const imprimee = jl.lu && ((jl.cedees || 0) !== 0 || Object.values(jl.diminutions).some((v) => (v || 0) !== 0));
  if (imprimee && !sorties.length) raisons.push('diminution-lue-sans-sortie');
  const nonClasses = credits.filter((c) => c.statut === 'non-classe').length;
  const statut = !raisons.length && !nonClasses && !sorties.length ? 'aucune-cession' : 'a-prouver';
  return { version: VERSION_CESSIONS, an, regle: CFG.regle, statut, raisons, credits, sorties, juge: jl,
    compteurs: { credits_notaire_vente: credits.length, non_classes: nonClasses, sorties: sorties.length, actes: (actes || []).length } };
}
