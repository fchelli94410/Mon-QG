// D125 (lot P3) : onglet Résultats de la page Perso = revenus de l'année par nature et impôt. Fonction pure (tests/compta-perso-p3.test.js).
// Année close : lignes de revenus recopiées de la déclaration déposée (config/perso.json › anneeAAAA.revenus) et revenu imposable lu ;
// année en cours : lignes et revenu imposable de l'estimation (api/_perso.js › etatPerso().anEstime), toujours « provisoire ».
// Impôt : le même objet que la carte du haut (api/_compta_impot_perso.js, D72 : un chiffre, une source), jamais recalculé ici.
// Comparaison avec l'année d'avant : seulement le revenu imposable et l'impôt LUS (avis et déclaration de N-1). Rien deviné.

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
    out.lignes = a.revenus.filter((x) => x && num(x.montant)).map((x) => ({ libelle: String(x.libelle || 'revenu'), montant: x.montant }));
    out.revenuImposable = a.revenuImposable;
    const src = Array.isArray(a.sources) ? a.sources.map((x) => String(x).split('/').pop()).filter((x) => /declaration revenus|avis/i.test(x)) : [];
    out.source = src.length ? `lus sur : ${src.join(' ; ')}` : (a.cases2042 && a.cases2042.source) ? `déclaration de revenus déposée : ${a.cases2042.source}` : 'déclaration de revenus recopiée dans les réglages (config/perso.json)';
    out.precedente = lu(an - 1);
    return out;
  }
  const E = e.anEstime, S = E && E.sansSalaire;
  if (Number(e.annee) === an && S && num(S.revenuImposable)) {
    out.statut = 'estime';
    if (num(S.revenuGerant)) out.lignes.push({ libelle: 'Revenu de gérant estimé, avant plan retraite (case 1GB)', montant: Math.round(S.revenuGerant) });
    if (num(E.per) && E.per) out.lignes.push({ libelle: 'Plan retraite payé par la société (déduit)', montant: -Math.round(E.per) });
    for (const x of Array.isArray(E.connus) ? E.connus : []) if (x && num(x.montant)) out.lignes.push({ libelle: String(x.libelle || 'revenu'), montant: Math.round(x.montant) });
    if (num(S.deduction) && S.deduction) out.lignes.push({ libelle: 'Déduction de 10 % (calculée par l’appli)', montant: -Math.round(S.deduction) });
    out.revenuImposable = S.revenuImposable;
    // Relecture D125 : les lignes doivent retomber sur le revenu imposable estimé ; sinon on le dit, sans explication supposée
    const somme = out.lignes.reduce((s, x) => s + x.montant, 0);
    const ecart = Math.round(S.revenuImposable - somme);
    out.source = 'estimation de l’appli (page Mes comptes perso) : revenus de l’année connus dans les réglages (config/perso.json), déduction de 10 % et barème de config/fiscalite.json';
    out.aVerifier = impot && Array.isArray(impot.aVerifier) ? [...impot.aVerifier] : [];
    if (ecart !== 0) out.aVerifier.push({ texte: 'Écart à vérifier', detail: `la somme des lignes diffère du revenu imposable estimé de ${ecart} € : à vérifier sur la page Mes comptes perso` });
    out.precedente = lu(an - 1);
    return out;
  }
  out.aVerifier.push({ texte: 'Revenus pas lus', detail: `aucune déclaration ${an} recopiée ni estimation dans les réglages (config/perso.json › annee${an}) : déclaration à fournir` });
  return out;
}
