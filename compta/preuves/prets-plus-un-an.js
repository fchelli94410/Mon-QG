// Action 27 (22/12/2026) : dettes à plus d'un an à la clôture (2033-A, renvoi 4, case 195) lues sur les tableaux d'amortissement.
// Règle : capital dont l'échéance tombe après le 31/12 de l'exercice suivant = capital restant dû imprimé après la dernière échéance de
// l'exercice suivant, sur le tableau en vigueur à la clôture (part du bien appliquée, arrondi au centime par prêt). Texte : imprimé
// 2033-A-SD, renvoi (4) « Dont dettes à plus d'un an ». Le tableau dit ce qui est dû à la clôture : une dette née ou changée après
// (déblocage, pause, différé nouveau) rend le restant de l'année suivante inutilisable : « a-prouver ». Fonction pure.
import { lireEcheances, lireCapitalRestant, tableauxDuPret, dansPeriode, entreeInvalide, LECTEURS_ATTESTATION } from './prets-bilan.js';
import { partCentimes } from './quote-part.js';

const jours = (/** @type {string} */ a, /** @type {string} */ b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

/**
 * Événement postérieur à la clôture visible sur le tableau (raison) ; null = aucun.
 * @param {{ lignes: any[], deblocages: string[] }} r @param {number} an
 */
function changeApres(r, an) {
  const fin = `${an}-12-31`, fin1 = `${an + 1}-12-31`;
  if (r.deblocages.some((d) => d > fin && d <= fin1)) return 'déblocage après la clôture';
  const k = r.lignes.filter((x) => x.date <= fin).length - 1;
  const suite = [r.lignes[k], ...r.lignes.slice(k + 1).filter((x) => x.date <= fin1)], apres = r.lignes.find((x) => x.date > fin1);
  if (suite.some((x, i) => i && x.capitalises)) return 'intérêts capitalisés après la clôture';
  if (suite.some((x, i) => i && x.differes > suite[i - 1].differes)) return 'intérêts différés nouveaux après la clôture';
  const dates = [...suite, ...(apres ? [apres] : [])];
  if (dates.some((x, i) => i && (jours(dates[i - 1].date, x.date) < 27 || jours(dates[i - 1].date, x.date) > 32))) return 'rythme mensuel des échéances rompu après la clôture (pause ou report)';
  const amorties = suite.slice(1).findIndex((x) => x.capital > 0);
  if (amorties >= 0 && suite.slice(1).slice(amorties).some((x) => x.capital === 0)) return 'amortissement interrompu après la clôture';
  if (suite[suite.length - 1].differes) return 'intérêts différés encore dus à la fin de l’exercice suivant : échéance non lue';
  return null;
}

/**
 * Part à plus d'un an, prêt par prêt. Mêmes entrées que controlePrets (compta/preuves/prets-bilan.js).
 * total = somme en centimes, null dès qu'un prêt ou un autre emprunt n'est pas prouvé ; total_lu = somme des seuls montants lus.
 * @param {{ an: number, prets: any[], tableaux: any[], lus: Record<string, any>, soldes: Record<string, number>, quotesParts: Record<string, any> }} e
 */
export function dettesPlusUnAn({ an, prets, tableaux, lus, soldes, quotesParts }) {
  const lignes = (prets || []).map((p) => {
    const base = { pret: String(p.id), montant: /** @type {number | null} */ (null), date: /** @type {string | null} */ (null) };
    const t = tableauxDuPret(tableaux, p.id).find((x) => !LECTEURS_ATTESTATION.includes(x.lecteur) && dansPeriode(x, `${an}-12-31`));
    if (!t) return { ...base, statut: 'a-prouver', cause: 'aucun tableau d’amortissement déclaré en vigueur au 31/12' };
    const inv = entreeInvalide(t, lus, quotesParts);
    if (inv) return { ...base, ...inv };
    const l = lus[t.pret], r = lireEcheances(l.texte, t.lecteur);
    if (!r.ok) return { ...base, statut: 'illisible', cause: r.raison };
    const clot = lireCapitalRestant(l.texte, t.lecteur, an), suiv = lireCapitalRestant(l.texte, t.lecteur, an + 1);
    if (!clot.ok) return { ...base, statut: 'illisible', cause: clot.raison };
    if (!suiv.ok) return { ...base, statut: 'illisible', cause: `exercice suivant : ${suiv.raison}` };
    const evt = changeApres(r, an);
    if (evt) return { ...base, statut: 'a-prouver', cause: `${evt} : la part à plus d’un an à la clôture ne se lit pas sur ce tableau` };
    const montant = t.quotePart ? partCentimes(suiv.crd, quotesParts[t.quotePart]) : suiv.crd; // lot A27b : part calculée en un seul endroit (fraction ou ancien taux)
    const lu = { ...base, montant, date: suiv.date, sha256: l.sha256 || null };
    if (t.quotePart && t.raison_ecart) return { ...lu, statut: 'a-prouver', cause: 'capital restant dû lu après la dernière échéance de l’exercice suivant ; part du bien encore à trancher (même réserve que la case 156)' };
    return { ...lu, statut: 'prouvee', cause: 'capital restant dû lu sur le tableau de la banque après la dernière échéance de l’exercice suivant' };
  });
  // autres emprunts et comptes d'associés créditeurs : échéance non lue ; 1648 et 1688 (intérêts courus) : dus à la prochaine échéance
  const connus = new Set((prets || []).flatMap((p) => (Array.isArray(p.comptes) ? p.comptes.map(String) : [])));
  const autres = Object.keys(soldes || {}).filter((c) => /^(16|17|45)/.test(c) && !/^16[48]8/.test(c) && !connus.has(c) && soldes[c] > 0).sort();
  const total_lu = lignes.reduce((s, x) => s + (x.montant || 0), 0);
  const complet = lignes.length > 0 && !autres.length && lignes.every((x) => x.statut === 'prouvee');
  return { prets: lignes, autres, total: complet ? total_lu : null, total_lu };
}
