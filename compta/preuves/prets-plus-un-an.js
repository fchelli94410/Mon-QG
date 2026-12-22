// Action 27 (22/12/2026) : dettes à plus d'un an à la clôture (2033-A, renvoi 4, case 195) lues sur les tableaux d'amortissement.
// Règle : capital dont l'échéance tombe après le 31/12 de l'exercice suivant = capital restant dû imprimé après la dernière échéance de
// l'exercice suivant, sur le tableau en vigueur à la clôture (part du bien appliquée, arrondi au centime par prêt). Texte : imprimé
// 2033-A-SD, renvoi (4) « Dont dettes à plus d'un an ». Le tableau dit ce qui est dû à la clôture : une dette née ou changée après
// (déblocage, pause, différé nouveau) rend le restant de l'année suivante inutilisable : « a-prouver ». Fonction pure.
// Lot A27c : prêt privé absent du bilan déposé, déclaré par exercice (config/liasses-deposees.json › horsBilan, choix comptable « pro ») : 0,
// refusé dès qu'une dette inconnue existe au FEC ou que la case 156 déposée ne se recoupe pas avec les prêts connus.
import { lireEcheances, lireCapitalRestant, tableauxDuPret, dansPeriode, entreeInvalide, refusRaison, LECTEURS_ATTESTATION } from './prets-bilan.js';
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

/** intérêts courus : dus à la prochaine échéance, sans effet ici */
const COURUS = /^16[48]8/;
const connus = (/** @type {any[]} */ prets) => new Set((prets || []).flatMap((p) => (Array.isArray(p.comptes) ? p.comptes.map(String) : [])));

/**
 * Prêt déclaré hors du bilan de l'exercice (lot A27c) : null = pas de déclaration, sinon { choix, raison, refus } ; refus non vide =
 * déclaration non retenue. Règle générale : tout compte de dette financière (16, 17, 45, 467) inconnu des prêts, même soldé, la refuse.
 * @param {any} p @param {{ prets: any[], soldes: Record<string, number>, horsBilan?: any, choix?: any, case156?: number | null, fecComplet?: boolean }} e
 */
function declareHorsBilan(p, { prets, soldes, horsBilan, choix, case156, fecComplet }) {
  const ds = (Array.isArray(horsBilan) ? horsBilan : []).filter((d) => d && d.pret === p.id), d = ds[0];
  if (!d) return null;
  const ks = connus(prets), inconnus = Object.keys(soldes || {}).filter((c) => /^(16|17|45|467)/.test(c) && !COURUS.test(c) && !ks.has(c)).sort();
  const du = [...ks].reduce((t, c) => t + Math.max(0, (soldes || {})[c] || 0), 0);
  const c = (Array.isArray(choix) ? choix : []).find((x) => x && x.id === d.choix);
  const plein = (/** @type {any} */ x) => typeof x === 'string' && x.trim() !== '';
  const refus = ds.length > 1 || !plein(d.choix) || !plein(d.raison) ? 'déclaration mal formée ou en double'
    : !c || c.verdict !== 'pro' || !plein(c.source) ? 'choix comptable absent, sans source ou pas jugé « pro »'
      : Array.isArray(p.comptes) && p.comptes.length ? 'le prêt a un compte d’emprunt au classement'
        : fecComplet !== true || !Object.keys(soldes || {}).length ? 'FEC de l’exercice absent ou incomplet'
          : inconnus.length ? `compte de dette sans prêt connu au FEC : ${inconnus.join(', ')}`
            : !Number.isInteger(case156) || Math.abs(/** @type {number} */ (case156) - Math.round(du / 100)) > 1 ? 'emprunts du bilan déposé (156) non lus ou différents des prêts connus au FEC' : '';
  return { choix: d.choix, raison: d.raison, refus };
}

/** Part du bien sûre malgré la raison d'écart écrite pour la case 156 : fraction de l'acte, et écart nul ou simple arrondi à l'euro du solde
 * du cabinet accepté par refusRaison (lot A27c) @param {any} p @param {any} t @param {number} crd @param {any} q @param {Record<string, number>} soldes */
function arrondiSeul(p, t, crd, q, soldes) {
  if (t.nature_ecart !== 'arrondi' || !q || !Number.isInteger(q.num) || !Array.isArray(p.comptes) || !p.comptes.length) return false;
  const fec = p.comptes.reduce((/** @type {number} */ s, /** @type {any} */ c) => s + ((soldes || {})[c] || 0), 0), ecart = partCentimes(crd, q) - fec;
  return ecart === 0 || refusRaison(ecart, t, crd, q, fec) === null;
}

/**
 * Part à plus d'un an, prêt par prêt. Mêmes entrées que controlePrets (compta/preuves/prets-bilan.js).
 * total = somme en centimes, null dès qu'un prêt ou un autre emprunt n'est pas prouvé ; total_lu = somme des seuls montants lus.
 * horsBilan et choix (lot A27c) : prêts déclarés hors du bilan de l'exercice et choix comptables ; case156 : emprunts du bilan déposé (euros).
 * @param {{ an: number, prets: any[], tableaux: any[], lus: Record<string, any>, soldes: Record<string, number>, quotesParts: Record<string, any>,
 *   horsBilan?: any, choix?: any, case156?: number | null, fecComplet?: boolean }} e
 */
export function dettesPlusUnAn({ an, prets, tableaux, lus, soldes, quotesParts, horsBilan, choix, case156, fecComplet }) {
  const lignes = (prets || []).map((p) => {
    const base = { pret: String(p.id), montant: /** @type {number | null} */ (null), date: /** @type {string | null} */ (null) };
    const h = declareHorsBilan(p, { prets, soldes, horsBilan, choix, case156, fecComplet });
    if (h && h.refus) return { ...base, statut: 'a-prouver', cause: `déclaré hors du bilan de l’exercice, non retenu : ${h.refus}` };
    if (h) return { ...base, montant: 0, statut: 'hors-bilan', choix: h.choix, cause: `prêt hors du bilan de l’exercice, donc hors de cette case : ${h.raison} ; ses intérêts ne sont pas déductibles ici (charges financières, case 294, à vérifier)` };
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
    if (t.quotePart && t.raison_ecart && !arrondiSeul(p, t, clot.crd, quotesParts[t.quotePart], soldes)) return { ...lu, statut: 'a-prouver', cause: 'capital restant dû lu après la dernière échéance de l’exercice suivant ; part du bien encore à trancher (même réserve que la case 156)' };
    return { ...lu, statut: 'prouvee', cause: 'capital restant dû lu sur le tableau de la banque après la dernière échéance de l’exercice suivant' };
  });
  // autres emprunts et comptes d'associés créditeurs : échéance non lue ; 1648 et 1688 (intérêts courus) : dus à la prochaine échéance
  const ks = connus(prets);
  const autres = Object.keys(soldes || {}).filter((c) => /^(16|17|45)/.test(c) && !COURUS.test(c) && !ks.has(c) && soldes[c] > 0).sort();
  const total_lu = lignes.reduce((s, x) => s + (x.montant || 0), 0);
  // au moins un prêt lu : des déclarations seules ne prouvent jamais une case
  const complet = !autres.length && lignes.some((x) => x.statut === 'prouvee') && lignes.every((x) => x.statut === 'prouvee' || x.statut === 'hors-bilan');
  return { prets: lignes, autres, total: complet ? total_lu : null, total_lu };
}
