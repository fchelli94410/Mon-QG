// Lot ouverture-locations-1 (étape 48, cas : docs/lancements/LOT-ouverture-locations-1.json) : écritures d'une case de la location meublée, au clic.
// Lignes, ligne de relevé et raisons : celles du grand livre déjà contrôlé contre la balance (compta/faits/grand-livre.js) ; compte vers case et
// signe : ceux du calcul des cases (cases-lmnp.js) ; papier : verdict du juge des pièces, seulement « reliee », avec la clé que lit le journal
// (journal-lmnp.js), la même pour le grand livre (lot grand-livre-papiers-1). Aucun montant calculé : nombre et somme des lignes sont comparés à la case rangée, un écart lève. Fonctions pures.
import { createRequire } from 'node:module';
import { montantDeCase, regleDuCompte } from './cases-lmnp.js';
import { VERDICTS } from './verdicts.js';

export const PAPIER = { aucun: 'aucun papier relié', horsCharge: 'aucun papier relié ; cette écriture ne touche ni charge ni produit', fiche: 'papier relié, pas ouvrable ici', protege: 'papier protégé', revoir: 'papier à revoir', nonControle: 'papier non contrôlé ici', nonLus: 'papiers non lus : ferme puis rouvre la case', nonLusPage: 'papiers non lus : recharge la page' };
const SANS_RELEVE = 'aucune ligne de relevé dans cette écriture', A_REVOIR = 'ligne de relevé à revoir', RELEVE = 'ligne de relevé';
/** débuts exacts des références du journal écrites en phrase (journal-gerants.js, journal-gerants-lots.js, journal-conciergerie.js, journal-fin-annee.js) */
const REFERENCES = ['Compte rendu du gérant ', 'Récapitulatif du gérant ', 'Facture de la conciergerie ', 'Facture annuelle de la conciergerie, ', 'Tableau des amortissements, ligne '];
/** compte où aucune facture n'est attendue : comptes de banque, de la carte et de virement interne lus dans les réglages, capital d'emprunt (PCG, compte 164) */
const req = createRequire(import.meta.url);
const JOURNAL = req('../../config/journal-entites.json').lmnp, NEUTRES = new Set([...Object.values(JOURNAL.comptes), JOURNAL.carte, JOURNAL.virement_interne].map(String));
const sansFacture = (/** @type {string} */ c) => NEUTRES.has(c) || c.startsWith('164');
const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

/** raison du calcul en mots simples : ni identifiant, ni numéro de compte, ni champ du code @param {string} t */
export const direRaison = (t) => String(t).replace(/^dotation \S+( \(montant non lu\))? : /, 'amortissement d’un bien$1 : ').replace(/^prêt [^:]+, échéance du (\d{4})-(\d\d)-(\d\d) : /, 'prêt, échéance du $3/$2/$1 : ').replace(/^prêt [^:]+ : /, (m) => (/^prêt, /.test(m) || /échéance du \d\d\//.test(m) ? m : 'un prêt : '))
  .replace(/ : \d{6,} contre \d{6,}/g, '').replace(/ \(action \d+\)/g, '').replace(/ : raisons reprises dans [a-z_]+/g, '');

/** papiers d'une écriture : { ids } (fichiers reliés) ou { dit } @param {any} e écriture du journal @param {any} l sa ligne du grand livre @param {Map<string, any[]>} parLigne @param {string} carte code du journal des achats par carte */
function papierDe(e, l, parLigne, carte) {
  const cle = String(e.source ?? ''), vs = parLigne.get(cle.includes('#') ? cle : `${cle}#0`) || [], v = vs[0];
  if (vs.length > 1 || (v && !VERDICTS.includes(v.verdict))) return { dit: PAPIER.revoir };
  if (v && v.verdict === 'reliee') return Array.isArray(v.pieces) && v.pieces.length && v.pieces.every((/** @type {any} */ p) => typeof p === 'string' && p) ? { ids: [...new Set(v.pieces.map((/** @type {string} */ p) => p.split('#')[0]))] } : { dit: PAPIER.revoir };
  if (l.origine === RELEVE || l.journal === carte) return { dit: e.lignes.every((/** @type {any} */ x) => sansFacture(String(x.compte))) ? PAPIER.horsCharge : PAPIER.aucun };
  const r = l.reference || '', lisible = REFERENCES.some((d) => r.startsWith(d)) && !/[0-9a-f]{16,}|[|]|\b(?:doc|fait|jeu):/i.test(r);
  return { dit: lisible ? `Référence du journal, papier non contrôlé ici : ${r}` : PAPIER.nonControle };
}

/** papier de chaque écriture du grand livre, par numéro @param {{ g: any, journal: any, parLigne: Map<string, any[]>, carte: string }} e @returns {Record<string, any>} */
export function papiersDuLivre({ g, journal, parLigne, carte }) {
  const parNum = new Map(journal.ecritures.map((/** @type {any} */ e) => [e.num, e])), out = /** @type {Record<string, any>} */ ({});
  for (const c of g.comptes) for (const l of c.lignes) if (!Object.hasOwn(out, l.num)) out[l.num] = papierDe(parNum.get(l.num), l, parLigne, carte);
  return out;
}

/**
 * Écritures de chaque case qui a des lignes ; lève si une case ne retrouve pas son nombre de lignes ou sa somme.
 * @param {{ g: any, journal: any, cases: Record<string, any>, regles: any[], parLigne: Map<string, any[]>, carte: string, dire: (t: string) => string }} e
 *   g : grandLivre() de ce journal ; cases : cases rangées ; dire : raison sans empreinte ni clé
 * @returns {Record<string, any[]>} écriture : { num, date, lib, lignes: [{ compte, debit, credit, raison }], banque, banque_dit, papier }
 */
export function ecrituresDesCases({ g, journal, cases, regles, parLigne, carte, dire }) {
  const parNum = new Map(journal.ecritures.map((/** @type {any} */ e) => [e.num, e])), out = /** @type {Record<string, any[]>} */ ({});
  for (const [k, x] of Object.entries(cases)) {
    if (x.erreur !== undefined || !x.lignes) continue;
    /** @type {{ c: string, r: any, l: any }[]} */ const L = [];
    for (const c of g.comptes) { const r = /^[67]/.test(c.compte) ? regleDuCompte(regles, c.compte) : null; if (r && r.case === k) for (const l of c.lignes) L.push({ c: c.compte, r, l }); }
    const attendu = x.total === null ? x.a_prouver.reduce((/** @type {number} */ t, /** @type {any} */ y) => t + y.montant, x.prouve) : x.total;
    if (L.length !== x.lignes || L.reduce((t, { r, l }) => t + montantDeCase(r, l.debit - l.credit), 0) !== attendu) throw new Error('case différente de ses lignes');
    /** @type {Map<string, any>} */ const E = new Map();
    for (const { c, l } of L.sort((a, b) => parTexte(a.l.date, b.l.date) || parTexte(a.l.num, b.l.num))) {
      if (!E.has(l.num)) { const b = g.releves[l.num] || null; E.set(l.num, { num: l.num, date: l.date, lib: dire(l.libelle), lignes: [], banque: b && { date: b.date, debit: b.debit, credit: b.credit }, banque_dit: b ? null : l.origine === RELEVE ? A_REVOIR : SANS_RELEVE, papier: papierDe(parNum.get(l.num), l, parLigne, carte) }); }
      E.get(l.num).lignes.push({ compte: c, debit: l.debit, credit: l.credit, raison: l.raison ? direRaison(dire(l.raison)) : null });
    }
    out[k] = [...E.values()];
  }
  return out;
}
