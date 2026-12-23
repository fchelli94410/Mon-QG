// D125 (lot P3) : onglet Résultats de la page Perso = revenus de l'année par nature et impôt. Fonction pure (tests/compta-perso-p3.test.js).
// Année close : lignes de revenus recopiées de la déclaration déposée (config/perso.json › anneeAAAA.revenus) et revenu imposable lu ;
// année en cours : lignes et revenu imposable de l'estimation (api/_perso.js › etatPerso().anEstime), toujours « provisoire ».
// Impôt : le même objet que la carte du haut (api/_compta_impot_perso.js, D72 : un chiffre, une source), jamais recalculé ici.
// Comparaison avec l'année d'avant : seulement le revenu imposable et l'impôt LUS (avis et déclaration de N-1). Rien deviné.
import { tauxFiscal } from './_fiscalite.js';

/**
 * D133 (P11, R11) : nom d'écran d'une ligne de revenus, le même les deux années : titre avant la parenthèse ; si un nom simple des
 * réglages (nomsCases2042, mêmes noms que le Bilan) commence le titre, ce nom est le titre et la suite passe en précision. Rien inventé :
 * aucun nom des réglages = titre tel quel. @param {any} P config/perso.json @param {string} l
 */
export function nommer(P, l) {
  const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(String(l || '')), titre = m ? m[1] : String(l || 'revenu'), prec = m ? [m[2]] : [];
  const noms = Object.entries((P && P.nomsCases2042) || {}).filter(([k, v]) => !k.startsWith('_') && typeof v === 'string' && v).map(([, v]) => v);
  const n = noms.find((v) => titre !== v && titre.startsWith(`${v} `));
  const reste = n ? titre.slice(n.length).trim() : '';
  const precision = [reste, ...prec].filter(Boolean).join(' · ');
  return { libelle: n || titre, ...(precision ? { precision } : {}) };
}

/**
 * @param {{ an: number, perso: any, etat: any, impot: any }} o
 */
export function resultatsPerso({ an, perso, etat, impot }) {
  const P = perso || {}, a = P[`annee${an}`] || {}, e = etat || {};
  const num = (/** @type {any} */ v) => typeof v === 'number' && isFinite(v);
  const out = /** @type {any} */ ({ an, statut: 'aVerifier', lignes: [], revenuImposable: null, impot: impot || null, source: null, precedente: null, aVerifier: [] });
  const lu = (n) => { // chiffres lus d'une année close : revenu imposable et impôt de l'avis
    const x = P[`annee${n}`] || {};
    return num(x.revenuImposable) && x.avis && num(x.avis.impot) ? { an: n, revenuImposable: x.revenuImposable, impot: x.avis.impot } : null;
  };
  if (Array.isArray(a.revenus) && a.revenus.length && num(a.revenuImposable)) {
    out.statut = 'lu';
    // D133 (P11, R11, R12) : même découpe qu'en année en cours (titre court, précision entre parenthèses en petit gris), mêmes noms
    out.lignes = a.revenus.filter((x) => x && num(x.montant)).map((x) => ({ ...nommer(P, String(x.libelle || 'revenu')), montant: x.montant }));
    out.revenuImposable = a.revenuImposable;
    const src = Array.isArray(a.sources) ? a.sources.map((x) => String(x).split('/').pop()).filter((x) => /declaration revenus|avis/i.test(x)) : [];
    out.source = src.length ? `lus sur : ${src.join(' ; ')}` : (a.cases2042 && a.cases2042.source) ? `déclaration de revenus déposée : ${a.cases2042.source}` : 'déclaration de revenus recopiée dans les réglages (config/perso.json)';
    out.precedente = lu(an - 1);
    return out;
  }
  const E = e.anEstime, S = E && E.sansSalaire;
  if (Number(e.annee) === an && S && num(S.revenuImposable)) {
    out.statut = 'estime';
    // D128 (P6, R2) : libellés courts, mêmes noms qu'en année close ; date en petit gris (precision) ; règles de l'estimation
    // dans « Comment c'est calculé » (regles). Les libellés des réglages sont coupés à leur parenthèse, jamais réécrits.
    out.regles = [];
    const coupe = (/** @type {string} */ l) => {
      const m = /^(.*?)\s*\(([^()]*)\)\s*(?:,\s*(.*))?$/.exec(String(l || ''));
      if (!m) return { libelle: String(l || 'revenu') };
      const regle = /^estimation/i.test(m[2]);
      if (regle) out.regles.push(`${m[1]} : ${m[2]}`);
      return { libelle: m[1], ...(m[3] || !regle ? { precision: [regle ? '' : m[2], m[3] || ''].filter(Boolean).join(' · ') } : {}) };
    };
    if (num(S.revenuGerant)) { out.lignes.push({ libelle: 'Revenus de gérant', precision: 'case 1GB', montant: Math.round(S.revenuGerant) }); out.regles.push('Revenus de gérant : estimés avant le plan retraite payé par la société'); }
    if (num(E.per) && E.per) out.lignes.push({ libelle: 'Plan retraite payé par la société', montant: -Math.round(E.per) }); // D133 (P11) : le signe moins dit « déduit »
    for (const x of Array.isArray(E.connus) ? E.connus : []) if (x && num(x.montant)) { const c = coupe(x.libelle), n = nommer(P, c.libelle); out.lignes.push({ libelle: n.libelle, ...(n.precision || c.precision ? { precision: [n.precision, c.precision].filter(Boolean).join(' · ') } : {}), montant: Math.round(x.montant) }); }
    if (num(S.deduction) && S.deduction) { out.lignes.push({ libelle: 'Déduction de 10 %', montant: -Math.round(S.deduction) }); out.regles.push('Déduction de 10 % : calculée par l’appli sur les revenus qui y ont droit'); }
    out.revenuImposable = S.revenuImposable;
    // Relecture D125 : les lignes doivent retomber sur le revenu imposable estimé ; sinon on le dit, sans explication supposée
    const somme = out.lignes.reduce((s, x) => s + x.montant, 0);
    const ecart = Math.round(S.revenuImposable - somme);
    out.source = `estimation de l’appli (page Mes comptes perso) : revenus de l’année connus dans les réglages (config/perso.json), déduction de ${tauxFiscal('deduction10', 'taux')} et barème de config/fiscalite.json`;
    out.aVerifier = impot && Array.isArray(impot.aVerifier) ? [...impot.aVerifier] : [];
    if (ecart !== 0) out.aVerifier.push({ texte: 'Écart à vérifier', detail: `la somme des lignes diffère du revenu imposable estimé de ${ecart} € : à vérifier sur la page Mes comptes perso` });
    out.precedente = lu(an - 1);
    return out;
  }
  out.aVerifier.push({ texte: 'Revenus pas lus', detail: `aucune déclaration ${an} recopiée ni estimation dans les réglages (config/perso.json › annee${an}) : déclaration à fournir` });
  return out;
}
