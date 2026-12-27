// Lot C2-2b3a (22/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c2-2b3a.md v2 relu « pro ») : lignes des corrections
// fiscales de la 2033-B dues aux SCI à l'IR dont l'entité est associée (cases 330 réintégrations diverses et 350 déductions diverses).
// Fonction pure, aucune donnée propre à une entité (SCI et comptes en config journal-entites › od.sci).
//   ligne « sci-n » : part de l'associé dans le résultat fiscal de la SCI clos en N (ligne 28 de la 2072, rf_associe, lot chelsyC2-rf28 ;
//     avant : résultat comptable × parts) : bénéfice → 330,
//     perte → 350, nulle → ligne à 0 sans case ;
//   ligne « sci-n1 » : quote-part de N-1 passée au journal en N (OD « qp-<sci> », montant lu dans l'écriture) : produit → 350 (déduite),
//     charge → 330 (réintégrée), raison + PV d'affectation de l'AG de N non lu (lot rf28) ; résultat N-1 lu nul → aucune ligne (avant tout autre cas) ; journal absent, journal calculé sur un
//     autre jeu sci, OD absente → ligne sans montant (null) avec la raison.
//   lot C2-2b3b-1 : ligne « don » (330, config od.don : OD « don-<id> » du journal, débit du compte de charge), « reduction-mecenat »
//     (350, voir C2-3a1 ci-dessous), « produit-impot » (350, null par compte 695… /
//     699… créditeur, nature non lue). Limites : un produit d'intégration fiscale (698) n'est pas vu ; un second reçu non lu sur son contenu est écarté par le journal (ligne don partielle possible).
//   lot C2-3a1 : ligne « reduction-mecenat » (350) à 0 LUE quand la balance du journal n'a aucun mouvement créditeur en 695 / 699
//     (rien en produit, rien à déduire) ; null si un tel mouvement existe sans solde net créditeur ; aucune si journal absent.
//   lot C2-2b3b-2 : ligne « journal » (case et montant null) si l'entité a des SCI ou un don et que le journal est absent ou calculé
//     sur un autre jeu sci : les cases 330 et 350 restent alors sans montant.
// Une ligne sans montant n'est jamais lue pour 0 ; aucune ligne n'est « prouvée » (raisons ci-dessous).
import { ligneSci } from './od-fin.js';

const RAISON_NOTAIRE = 'frais du notaire réintégrés (lot chelsy-notaire-v5, règle refaire-zero/chelsy/notaire-v4.md) : correction d\'erreur de frais imputés avant l\'exercice, charge d\'un exercice antérieur non déductible (BOI-BIC-CHG-10-30-10 § 80 ; rectification de l\'exercice antérieur : BOI-BIC-BASE-40-10 § 100) ; frais d\'un autre dossier imputés dans l\'exercice, intérêt de l\'entité non prouvé (BOI-BIC-CHG-10-20-20 § 10)';

/**
 * Lot chelsy-notaire-v5 : réintégration des frais du notaire (centimes) = débits des comptes 6 des OD « notaire-correction » et
 * « notaire-frais-transfert » du journal (un frais transféré daté de N-1 est dans la correction seulement : compté une fois). Seul calcul,
 * repris par la borne de l'impôt (is-bornes.js). null si aucune de ces OD. @param {any} journal @returns {number | null}
 */
export function reintegrationNotaire(journal) {
  const ods = journal ? (journal.ecritures || []).filter((/** @type {any} */ x) => x.source === 'notaire-correction' || x.source === 'notaire-frais-transfert') : [];
  if (!ods.length) return null;
  return ods.reduce((t, /** @type {any} */ x) => t + (x.lignes || []).filter((/** @type {any} */ y) => /^6/.test(String(y.compte))).reduce((u, /** @type {any} */ y) => u + (y.debit || 0) - (y.credit || 0), 0), 0);
}

const RAISON_N = 'ligne 28 de la 2072 de la SCI (résultat fiscal de l\'associé, euros imprimés) ; part imposable au titre de l\'exercice de clôture de la SCI (CGI art. 8 et 238 bis K-I ; BOI-BIC-CHAMP-70-20-10-20 § 260-270) ; calcul de la SCI non refait';
const RAISON_N1 = 'imposition en N-1 non contrôlée (2033-B N-1 non lue)';
const raisonPv = (/** @type {number} */ an) => `PV de l'AG ${an} sur les comptes ${an - 1} de la SCI non lu (exercice de rattachement)`;
const RAISON_DON = 'charge réintégrée : versement susceptible d\'ouvrir la réduction de CGI art. 238 bis, non déductible (art. 238 bis, 8) ; organisme éligible non vérifié (reçu lu par IA) ; parrainage déductible (CGI art. 39-1-7°) non exclu par lecture ; un second reçu non lu sur son contenu serait écarté par le journal';
// lot chelsy-don-fait : reçu lu par deux agents et recoupé par la banque (jambe de charge « prouve ») : plus « lu par IA »
export const RAISON_DON_LU = 'charge réintégrée : versement susceptible d\'ouvrir la réduction de CGI art. 238 bis, non déductible (art. 238 bis, 8) ; organisme éligible non vérifié ; parrainage déductible (CGI art. 39-1-7°) non exclu par lecture ; un second reçu non lu sur son contenu serait écarté par le journal';
const RAISON_REDUC = 'aucune réduction d\'impôt trouvée en 695 / 699 au journal de l\'appli (aucun mouvement créditeur) : rien à déduire en 350';
const RAISON_REDUC_DON = 'l\'appli ne passe pas encore l\'écriture de réduction (lot C2-3b) ; imputation de la réduction sur l\'IS de l\'exercice ou report du solde (CGI art. 220 E ; BOI-BIC-RICI-20-30-30 § 10) : à déterminer quand le résultat fiscal sera prouvé';
/** @typedef {{ motif: string, case: '330' | '350' | null, centimes: number | null, raison: string, sci?: string }} Ligne */

/**
 * @param {{ an: number, cfg: any, journal: any, sci: { sci: any[], a_prouver: string[] } | null, sciCle: string | null }} e
 * @returns {{ lignes: Ligne[] }}
 */
export function correctionsFiscales({ an, cfg, journal, sci, sciCle }) {
  /** @type {Ligne[]} */ const lignes = [];
  const S = cfg && cfg.od && cfg.od.sci;
  if (S || (cfg && cfg.od && cfg.od.don)) {
    if (!journal) lignes.push({ motif: 'journal', case: null, centimes: null, raison: 'journal de l\'exercice absent' });
    else if (S && ((journal.sources && journal.sources.sci) || null) !== (sciCle || null)) lignes.push({ motif: 'journal', case: null, centimes: null, raison: 'journal calculé sur un autre jeu sci : relancer le robot' });
  }
  for (const s of S ? S.liste : []) {
    const g = ligneSci(sci, s.id, an);
    // N
    if (!g.x) lignes.push({ sci: s.id, motif: 'sci-n', case: null, centimes: null, raison: /** @type {string} */ (g.raison) });
    else {
      // lot chelsyC2-rf28 : ligne 28 de la 2072 (part de l'associé, euros imprimés) ; jamais de repli sur le résultat comptable
      const rf = g.x.rf_associe;
      if (!Number.isInteger(rf)) lignes.push({ sci: s.id, motif: 'sci-n', case: null, centimes: null, raison: g.x.raison_rf || 'résultat fiscal de l\'associé non lu (ligne 28 de la 2072)' });
      else lignes.push({ sci: s.id, motif: 'sci-n', case: rf > 0 ? '330' : rf < 0 ? '350' : null, centimes: Math.abs(rf) * 100, raison: RAISON_N });
    }
    // N-1
    if (g.x && g.x.resultat_n1 === 0) continue;
    const pas = (/** @type {string} */ r) => lignes.push({ sci: s.id, motif: 'sci-n1', case: null, centimes: null, raison: r });
    if (!journal) { pas('journal de l\'exercice absent'); continue; }
    if (((journal.sources && journal.sources.sci) || null) !== (sciCle || null)) { pas('journal calculé sur un autre jeu sci : relancer le robot'); continue; }
    const od = (journal.ecritures || []).filter((/** @type {any} */ x) => x.source === `qp-${s.id}`);
    if (od.length === 1) {
      const l = od[0].lignes, p = l.find((/** @type {any} */ x) => x.compte === S.produit), c = l.find((/** @type {any} */ x) => x.compte === S.charge);
      // lot chelsy-qp-ag : PV de l'AG lu (ligne de produit ou de charge « prouve ») : plus « PV non lu », sa raison est reprise
      const lue = l.find((/** @type {any} */ x) => (x.compte === S.produit || x.compte === S.charge) && x.statut === 'prouve');
      const r = lue ? `${lue.raison || 'PV de l\'AG lu'} ; ${RAISON_N1}` : `${(l.find((/** @type {any} */ x) => x.raison) || {}).raison || 'écriture de quote-part'} ; ${RAISON_N1} ; ${raisonPv(an)}`;
      if (p && !c) lignes.push({ sci: s.id, motif: 'sci-n1', case: '350', centimes: p.credit - p.debit, raison: r });
      else if (c && !p) lignes.push({ sci: s.id, motif: 'sci-n1', case: '330', centimes: c.debit - c.credit, raison: r });
      else pas('écriture de quote-part sans compte de produit ou de charge unique');
      continue;
    }
    if (od.length > 1) { pas('plusieurs écritures de quote-part pour la SCI'); continue; }
    const st = (journal.statuts || []).find((/** @type {any} */ x) => x.quoi === `quote-part SCI ${s.id}`);
    pas(st && st.raison ? st.raison : 'quote-part N-1 non calculée');
  }
  lignes.push(...donEtImpot(cfg, journal));
  const rn = reintegrationNotaire(journal);
  if (rn !== null) lignes.push({ motif: 'notaire', case: '330', centimes: rn, raison: RAISON_NOTAIRE });
  return { lignes };
}

/**
 * Lot C2-2b3b-1 : lignes du don (330), de la réduction mécénat et des produits d'impôt (350).
 * @param {any} cfg @param {any} journal @returns {Ligne[]}
 */
export function donEtImpot(cfg, journal) {
  /** @type {Ligne[]} */ const l = [];
  const D = cfg && cfg.od && cfg.od.don;
  const credit = journal && journal.balance ? Object.entries(journal.balance).filter(([n, x]) => /^69[59]/.test(n) && /** @type {any} */ (x).credit - /** @type {any} */ (x).debit > 0).map(([n]) => n).sort() : [];
  if (D) {
    const don = (/** @type {number | null} */ c, /** @type {string} */ r) => l.push({ motif: 'don', case: '330', centimes: c, raison: r });
    const st = journal ? (journal.statuts || []).filter((/** @type {any} */ x) => x.quoi === 'don') : [];
    const ods = journal ? (journal.ecritures || []).filter((/** @type {any} */ x) => String(x.source).startsWith('don-')) : [];
    if (!journal) don(null, 'don non calculé (journal absent)');
    else if (st.length >= 2 || st.some((/** @type {any} */ x) => x.cas === 'plusieurs-recus')) don(null, 'plusieurs reçus de l\'exercice : un par un à relier');
    else if (!st.length) don(null, 'don non calculé');
    else if (st[0].cas === 'aucun-recu') don(null, st[0].raison || 'aucun reçu de l\'exercice lu');
    else if (ods.length > 1) don(null, 'plusieurs écritures de don');
    else if (!ods.length) don(null, 'aucune OD de don au journal (don payé dans l\'exercice ou reçu illisible) : charge non vérifiée, montant non relié au reçu');
    else {
      const d = ods[0].lignes.filter((/** @type {any} */ x) => x.compte === D.charge && x.debit > 0);
      if (d.length !== 1) don(null, 'écriture de don sans débit unique du compte de charge');
      else don(d[0].debit - d[0].credit, `${(ods[0].lignes.find((/** @type {any} */ x) => x.raison) || {}).raison || 'écriture de don'} ; ${d[0].statut === 'prouve' && st[0].statut === 'prouve' ? RAISON_DON_LU : RAISON_DON}`);
    }
    const R = (/** @type {number | null} */ c, /** @type {string} */ r) => l.push({ motif: 'reduction-mecenat', case: '350', centimes: c, raison: r });
    if (journal && !journal.balance) R(null, 'balance du journal absente : réduction mécénat non lue');
    else if (journal && !Object.keys(journal.balance).length) R(null, 'balance du journal vide : réduction mécénat non lue');
    else if (journal && !credit.length) {
      const mvt = Object.entries(journal.balance).filter(([n, x]) => /^69[59]/.test(n) && /** @type {any} */ (x).credit > 0).map(([n]) => n).sort();
      if (mvt.length) R(null, `mouvement créditeur au compte ${mvt.join(', ')}, solde net non créditeur : nature non lue`);
      else R(0, l.some((x) => x.motif === 'don' && Number.isInteger(x.centimes)) ? `${RAISON_REDUC} ; ${RAISON_REDUC_DON}` : RAISON_REDUC);
    }
  }
  for (const n of credit) l.push({ motif: 'produit-impot', case: '350', centimes: null, raison: `solde créditeur au compte ${n}, nature non lue (réduction, crédit d'impôt, dégrèvement ou report en arrière) : règle du lot C2-3` });
  return l;
}
