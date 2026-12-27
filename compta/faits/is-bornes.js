// Lot chelsyC2-isb (22/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c2-isb.md v2 relu « pro ») : borne HAUTE du résultat
// fiscal d'une entité à l'IS, pour établir un impôt nul sans connaître le résultat fiscal exact. Fonction pure, aucune donnée propre à
// une entité (comptes en config journal-entites › od.sci, od.don, od.is_bornes). Aucune donnée de la plaquette du cabinet.
//   RF_haut (centimes) = résultat avant IS du journal (classes 6 et 7 hors 695 / 699, comparaison du grand livre)
//     − quotes-parts comptables des SCI (produit − charge de od.sci, toutes leurs lignes venant d'une OD « qp-<sci> »)
//     + Σ résultat fiscal de l'associé imprimé à la 2072 de chaque SCI (ligne 28, catégorie IS : CGI art. 238 bis K-I)
//     + charge du don (réintégrée : CGI art. 238 bis)
//     + frais du notaire réintégrés (lot chelsy-notaire-v5 : corrections-fiscales.js › reintegrationNotaire).
//   Pourquoi une borne haute : seules restent non prouvées les écritures du don (réintégrée) et des SCI (remplacées par la part fiscale
//   imprimée) ; une ligne à prouver n'est admise que si elle ne peut pas cacher un produit (produit à prouver = surestimé au pire ;
//   sortie de banque classée au bilan = charge cachée au pire) ; toute autre situation → null avec la raison.
// RF_haut ≤ 0 → impôt nul établi (CGI art. 219 I : l'impôt porte sur le bénéfice imposable) ; le résultat fiscal exact reste à prouver.
import { ligneSci } from './od-fin.js';
import { arrondiEuro } from './comptes-sci.js';
import { VERSION_JOURNAL } from './journal.js';
import { reintegrationNotaire } from './corrections-fiscales.js';
import { REPRIS } from '../preuves/reprise-n1.js';
import { QUOI_SCI } from './compte-sci.js'; // lot chelsy-sci-compte-2

/**
 * @param {{ an: number, cfg: any, journal: any, sci: { sci: any[], a_prouver: string[] } | null, sciCle: string | null }} e
 * @returns {{ borne: number | null, etabli: boolean, raison: string | null, detail: Record<string, number> | null, appui?: string }} appui : lot reprise-n1-2, la borne tient sur des soldes de départ repris
 */
export function borneIs({ an, cfg, journal, sci, sciCle }) {
  const non = (/** @type {string} */ raison) => ({ borne: null, etabli: false, raison, detail: null });
  const od = (cfg && cfg.od) || {}, S = od.sci, D = od.don, B = od.is_bornes;
  if (!B || !Array.isArray(B.charges_admises) || !Array.isArray(B.titres_sci)) return non('réglage od.is_bornes absent');
  if (!journal) return non('journal de l\'exercice absent');
  if (!journal.controles || journal.controles.ok !== true) return non('contrôles du journal non verts (équilibre, lignes de banque, soldes)');
  if (journal.version_code !== VERSION_JOURNAL) return non(`journal d'une autre version (${journal.version_code}) : relancer le robot`);
  const r = journal.comparaison && journal.comparaison.resultat_avant_is;
  if (!r || !Number.isInteger(r.appli)) return non('résultat avant IS du journal absent (grand livre absent ?)');
  if (S && ((journal.sources && journal.sources.sci) || null) !== (sciCle || null)) return non('journal calculé sur un autre jeu sci : relancer le robot');
  const bal = journal.balance || {}, mvt = (/** @type {string} */ n) => !!bal[n] && (bal[n].debit !== 0 || bal[n].credit !== 0);
  // statuts : liste fermée
  const sciIds = S ? S.liste.map((/** @type {any} */ x) => x.id) : [];
  // lot chelsy-sci-compte-2 : classement du compte courant d'une SCI (bilan seulement, aucun effet sur le résultat)
  const permis = new Set(['don', ...sciIds.map((/** @type {string} */ i) => `quote-part SCI ${i}`), ...sciIds.map(QUOI_SCI)]);
  const st = (journal.statuts || []).filter((/** @type {any} */ x) => x.statut !== 'prouve' && !permis.has(x.quoi));
  if (st.length) return non(`statut non prouvé hors don et SCI : ${st.map((/** @type {any} */ x) => x.quoi).join(', ')}`);
  // comptes de charge : liste blanche (+ comptes du don et des SCI)
  const admis = new Set([...B.charges_admises.map(String), ...(D ? [String(D.charge)] : []), ...(S ? [String(S.charge)] : [])]);
  const hors = Object.keys(bal).filter((n) => /^6/.test(n) && mvt(n) && !admis.has(n) && !/^69[59]/.test(n));
  if (hors.length) return non(`compte de charge hors liste blanche mouvementé : ${hors.sort().join(', ')}`);
  const imp = Object.keys(bal).filter((n) => /^69[678]/.test(n) && mvt(n));
  // valeurs mobilières de placement : écarts de valeur liquidative d'OPCVM imposables sans écriture (CGI art. 209-0 A) : non géré
  const vmp = Object.keys(bal).filter((n) => /^50/.test(n) && mvt(n));
  if (vmp.length) return non(`valeurs mobilières de placement mouvementées (${vmp.join(', ')}) : écart de valeur liquidative non géré (CGI art. 209-0 A)`);
  if (imp.length) return non(`compte ${imp.join(', ')} mouvementé : non géré`);
  // lot chelsy-sci-compte-2 : comptes courants des SCI du jeu journal (compte choisi, 2674 compris) ; ancien journal : réglage brut
  const cc = new Set(Array.isArray(journal.comptes_sci) ? journal.comptes_sci.map(String) : S ? S.liste.map((/** @type {any} */ x) => String(x.compte_courant)) : []);
  // titres : seulement ceux des SCI réglées (liste des SCI présumée complète : limite écrite) ; un compte courant de SCI n'est pas un titre
  const titres = Object.keys(bal).filter((n) => /^26/.test(n) && mvt(n) && !B.titres_sci.map(String).includes(n) && !cc.has(n));
  if (titres.length) return non(`titres hors SCI réglées : ${titres.join(', ')}`);
  // lignes à prouver
  const mauvaises = (journal.controles.a_prouver || []).filter((/** @type {any} */ l) => {
    const src = String(l.source || ''), c = String(l.compte);
    if (src.startsWith('don-') || sciIds.some((/** @type {string} */ i) => src === `qp-${i}`)) return false;
    if (/^6/.test(c)) return true;
    // produit à prouver : un crédit déjà compté garde la borne haute ; un débit la ferait baisser
    if (/^7/.test(c)) return !(Number.isInteger(l.montant) && l.montant < 0);
    // compte courant d'une SCI réglée : un encaissement est un retrait de la part déjà imposée par la 2072 (CGI art. 8 et 238 bis K-I : l'associé est imposé sur sa part du résultat, pas sur les sommes retirées)
    if (cc.has(c)) return false;
    // autre compte de bilan : seule une sortie (débit) est admise, elle ne peut cacher qu'une charge, ce qui garde la borne haute
    return !(Number.isInteger(l.montant) && l.montant > 0);
  });
  if (mauvaises.length) return non(`ligne à prouver qui peut cacher un produit ou une charge : ${[...new Set(mauvaises.map((/** @type {any} */ l) => l.compte))].join(', ')}`);
  // quotes-parts comptables du journal : toutes d'une OD qp-<sci>
  let qp = 0;
  if (S) {
    const comptes = [String(S.produit), String(S.charge)];
    for (const e of journal.ecritures || []) for (const l of e.lignes || []) {
      if (!comptes.includes(String(l.compte))) continue;
      if (!sciIds.some((/** @type {string} */ i) => e.source === `qp-${i}`)) return non(`compte ${l.compte} mouvementé hors quote-part de SCI`);
      qp += (l.credit || 0) - (l.debit || 0);
    }
  }
  // part fiscale imprimée à la 2072
  let rf2072 = 0;
  for (const i of sciIds) {
    const g = ligneSci(sci, i, an);
    if (!g.x) return non(`SCI ${i} : ${g.raison}`);
    if (!Number.isInteger(g.x.rf_associe)) return non(`SCI ${i} : ${g.x.raison_rf || 'résultat fiscal de l\'associé non lu'}`);
    rf2072 += g.x.rf_associe * 100 + 50; // euros imprimés arrondis : + 50 centimes par SCI garde la borne haute
  }
  const don = D && bal[String(D.charge)] ? bal[String(D.charge)].debit - bal[String(D.charge)].credit : 0;
  // lot chelsy-notaire-v5 : frais du notaire réintégrés (correction d'erreur et frais d'un autre dossier), même calcul que la ligne 330
  const notaire = reintegrationNotaire(journal) || 0;
  const borne = r.appli - qp + rf2072 + don + notaire;
  return { borne: arrondiEuro(borne), etabli: borne <= 0, raison: borne <= 0 ? null : 'borne haute du résultat fiscal positive : un bénéfice est possible', detail: { rai: r.appli, quotes_parts: qp, part_fiscale_sci: rf2072, don, ...(notaire ? { notaire } : {}) }, ...(Object.values(bal).some((/** @type {any} */ x) => x.statut === REPRIS) ? { appui: 'borne appuyée sur des soldes repris des comptes de l\'exercice précédent approuvés' } : {}) };
}
