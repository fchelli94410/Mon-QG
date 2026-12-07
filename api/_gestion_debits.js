// Débits des sociétés, morceaux sortis de api/_gestion.js (07/12, plafond de taille) :
// - releveDecembre : récurrence décembre → janvier (COL20), relevé de décembre de l'année d'avant ;
// - contrôles des factures (COL21) : lecture pour le pointage, fichiers disparus et rappel de la moyenne BCE pour etat_gestion.
import { jugerDebitsSociete } from './_banque_societe.js';

const CACHE_DECEMBRE = new Map(); // compte|année d'avant → { t, l } : relevé de décembre lu (COL20)

/**
 * @param {{ at: any, rcfg: any, an: number, operations: any[], regles: any[], decisions: Record<string, string>, lire?: any }} o
 * @returns {Promise<{ debits: any[], lu: boolean, erreur?: string } | null>}
 */
export async function releveDecembre({ at, rcfg, an, operations, regles, decisions, lire = null }) {
  const { relevesComptes, lireReleveCA } = await import('./_releves.js');
  // récurrence décembre → janvier : s'il y a des débits en janvier, le dernier relevé du compte principal de l'année d'avant est lu
  // (un seul PDF) ; ses débits de décembre, jugés par les règles seules, ne servent qu'à la paire décembre-janvier
  const principal = ((rcfg.comptes || [])[0] || { compte: rcfg.compte }).compte;
  let precedent = /** @type {{ debits: any[], lu: boolean, erreur?: string } | null} */ (null);
  if (operations.some((o) => o.sens === 'debit' && o.compte === principal && String(o.date).startsWith(`${an}-01`))) {
    precedent = { debits: [], lu: false };
    const av = Number(an) - 1;
    try {
      // 06/12 (revue COL20) : le relevé de décembre ne change plus ; gardé 6 h en mémoire (lecture OneDrive réelle seulement)
      const cleDec = `${principal}|${av}|${JSON.stringify(rcfg.dossier || '')}`;
      const c = lire ? null : CACHE_DECEMBRE.get(cleDec);
      const l = c && Date.now() - c.t < 6 * 3600000 ? c.l : (await (lire || relevesComptes)(at, rcfg, av, { dernier: true, seulPrincipal: true }))[principal];
      if (!Array.isArray(l)) precedent.erreur = l ? `relevé de décembre ${av} non lu : ${l.erreur}` : `relevé de décembre ${av} absent : récurrence décembre → janvier non vérifiée`;
      else if (!l.length) precedent.erreur = `relevé de décembre ${av} absent : récurrence décembre → janvier non vérifiée`;
      else {
        // revue COL20 : seul un relevé vraiment lu ET qui va jusqu'en décembre compte (scan illisible ou relevé de novembre = dit)
        const ops = [], lus = [];
        for (const r of l) { const x = /** @type {any} */ (lireReleveCA(r.texte, { an: av })); if (x.du) { lus.push({ nom: r.nom, au: String(x.au) }); ops.push(...x.operations.filter((o) => String(o.date).startsWith(`${av}-12`)).map((o) => ({ ...o, compte: principal }))); } }
        const finAu = lus.map((x) => x.au).sort().pop() || '';
        if (!lus.length) precedent.erreur = `relevé de décembre ${av} illisible (${l.map((r) => r.nom).join(', ')}) : récurrence décembre → janvier non vérifiée`;
        else if (finAu < `${av}-12`) precedent.erreur = `relevé de décembre ${av} absent (dernier relevé rangé : ${lus.map((x) => x.nom).join(', ')}, jusqu'au ${finAu}) : récurrence décembre → janvier non vérifiée`;
        else {
          precedent.lu = true;
          precedent.debits = jugerDebitsSociete({ operations: ops, fichiers: [], regles, decisions }).lignes;
          if (!lire) CACHE_DECEMBRE.set(cleDec, { t: Date.now(), l });
        }
      }
    } catch (e) { if (/** @type {any} */ (e).reconnect) throw e; precedent.erreur = `relevé de décembre ${av} non lu : ${/** @type {any} */ (e).message}`; }
  }
  return precedent;
}

/** Contrôles des factures d'une société (qg_etat), undefined si la société n'a pas de contrôles (perso, participations). @param {string} id */
export async function controlesSociete(id) {
  const m = await import('./_facture_controle.js');
  return m.CONFIG.societes[id] ? m.controlesDeSociete(id) : undefined;
}
/** Contrôles pour le pointage : null (et c'est dit dans erreurs) si la lecture échoue. @param {{ controles?: () => Promise<any> }} deps @param {string[]} erreurs */
export async function controlesOuErreur(deps, erreurs) {
  if (!deps.controles) return undefined;
  try { return await deps.controles(); } catch (e) {
    if (/** @type {any} */ (e).reconnect) throw e;
    erreurs.push(`factures en devise non rapprochées : contrôles des factures non lus (${/** @type {any} */ (e).message})`);
    return null;
  }
}
/**
 * Pour etat_gestion (07/12, COL21) : fichiers disparus (facturesDisparues) et rappel de la moyenne BCE de l'année écoulée.
 * @param {Promise<any>} pCtl @param {{ lus: Map<string, any>, partout: any, partoutErreur: string|null, an: number, autresIds: string[], aujourdhui: string }} o
 */
export async function constatsFactures(pCtl, { aujourdhui, ...o }) {
  const m = await import('./_facture_controle.js');
  const ctl = await pCtl.catch(() => null);
  const rappel = ctl === undefined ? null : m.rappelTauxBce(aujourdhui);
  return { ...m.facturesDisparues(ctl, o), ...(rappel ? { rappelTauxBce: rappel } : {}) };
}
