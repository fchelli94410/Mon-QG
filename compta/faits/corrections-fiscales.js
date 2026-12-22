// Lot C2-2b3a (22/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c2-2b3a.md v2 relu « pro ») : lignes des corrections
// fiscales de la 2033-B dues aux SCI à l'IR dont l'entité est associée (cases 330 réintégrations diverses et 350 déductions diverses).
// Fonction pure, aucune donnée propre à une entité (SCI et comptes en config journal-entites › od.sci).
//   ligne « sci-n » : quote-part du résultat de l'exercice de la SCI clos en N (jeu « sci-<e> », quotePartSci) : bénéfice → 330,
//     perte → 350, nulle → ligne à 0 sans case ;
//   ligne « sci-n1 » : quote-part de N-1 passée au journal en N (OD « qp-<sci> », montant lu dans l'écriture) : produit → 350 (déduite),
//     charge → 330 (réintégrée) ; résultat N-1 lu nul → aucune ligne (avant tout autre cas) ; journal absent, journal calculé sur un
//     autre jeu sci, OD absente → ligne sans montant (null) avec la raison.
// Une ligne sans montant n'est jamais lue pour 0 ; aucune ligne n'est « prouvée » dans ce lot (raisons ci-dessous).
import { ligneSci, quotePartSci } from './od-fin.js';

const RAISON_N = 'montant comptable de la SCI ; part imposable au titre de l\'exercice de clôture de la SCI (CGI art. 8 et 238 bis K-I ; BOI-BIC-CHAMP-70-20-10-20 § 260-270) ; quote-part fiscale selon les règles IS de l\'associé non lue ; statuts non lus (répartition)';
const RAISON_N1 = 'imposition en N-1 non contrôlée (2033-B N-1 non lue)';

/**
 * @param {{ an: number, cfg: any, journal: any, sci: { sci: any[], a_prouver: string[] } | null, sciCle: string | null }} e
 * @returns {{ lignes: { sci: string, motif: 'sci-n' | 'sci-n1', case: '330' | '350' | null, centimes: number | null, raison: string }[] }}
 */
export function correctionsFiscales({ an, cfg, journal, sci, sciCle }) {
  /** @type {{ sci: string, motif: 'sci-n' | 'sci-n1', case: '330' | '350' | null, centimes: number | null, raison: string }[]} */ const lignes = [];
  const S = cfg && cfg.od && cfg.od.sci;
  if (!S) return { lignes };
  for (const s of S.liste) {
    const g = ligneSci(sci, s.id, an);
    // N
    if (!g.x) lignes.push({ sci: s.id, motif: 'sci-n', case: null, centimes: null, raison: /** @type {string} */ (g.raison) });
    else {
      const q = quotePartSci(g.x, 'resultat_n');
      if (q.centimes === undefined) lignes.push({ sci: s.id, motif: 'sci-n', case: null, centimes: null, raison: /** @type {string} */ (q.raison) });
      else lignes.push({ sci: s.id, motif: 'sci-n', case: q.centimes > 0 ? '330' : q.centimes < 0 ? '350' : null, centimes: Math.abs(q.centimes), raison: RAISON_N });
    }
    // N-1
    if (g.x && g.x.resultat_n1 === 0) continue;
    const pas = (/** @type {string} */ r) => lignes.push({ sci: s.id, motif: 'sci-n1', case: null, centimes: null, raison: r });
    if (!journal) { pas('journal de l\'exercice absent'); continue; }
    if (((journal.sources && journal.sources.sci) || null) !== (sciCle || null)) { pas('journal calculé sur un autre jeu sci : relancer le robot'); continue; }
    const od = (journal.ecritures || []).filter((/** @type {any} */ x) => x.source === `qp-${s.id}`);
    if (od.length === 1) {
      const l = od[0].lignes, p = l.find((/** @type {any} */ x) => x.compte === S.produit), c = l.find((/** @type {any} */ x) => x.compte === S.charge);
      const r = `${(l.find((/** @type {any} */ x) => x.raison) || {}).raison || 'écriture de quote-part'} ; ${RAISON_N1}`;
      if (p && !c) lignes.push({ sci: s.id, motif: 'sci-n1', case: '350', centimes: p.credit - p.debit, raison: r });
      else if (c && !p) lignes.push({ sci: s.id, motif: 'sci-n1', case: '330', centimes: c.debit - c.credit, raison: r });
      else pas('écriture de quote-part sans compte de produit ou de charge unique');
      continue;
    }
    if (od.length > 1) { pas('plusieurs écritures de quote-part pour la SCI'); continue; }
    const st = (journal.statuts || []).find((/** @type {any} */ x) => x.quoi === `quote-part SCI ${s.id}`);
    pas(st && st.raison ? st.raison : 'quote-part N-1 non calculée');
  }
  return { lignes };
}
