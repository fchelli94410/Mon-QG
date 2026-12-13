// D96 (point 5, Franck 13/12/2026) : simulation de plus-value à la vente d'un appartement, SEULE fonction de ce calcul (écran Bilan
// comptable et tests). Règles reçues du serveur (config/fiscalite.json › plusValueImmo et lmp151septies, avec leur source) ;
// données de départ lues par le serveur (api/_simulations.js › departPlusValue : prix de l'acte, cumul des amortissements déduits).
// Rien n'est enregistré. Montants en centimes, règles en euros. Une donnée manquante = null et « à saisir » / « à vérifier ».
(function (racine) {
  const vraieDate = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(d || '')); if (!m) return null; const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return t.getUTCMonth() === +m[2] - 1 && t.getUTCDate() === +m[3] ? { a: +m[1], m: +m[2], j: +m[3] } : null; };
  /** Années pleines de détention entre deux dates (anniversaire atteint). */
  function ansPleins(de, a) {
    const x = vraieDate(de), y = vraieDate(a); if (!x || !y) return null;
    let n = y.a - x.a; if (y.m < x.m || (y.m === x.m && y.j < x.j)) n -= 1; return n;
  }
  /** Abattement pour durée (art. 150 VC ; CSS L136-7) : part de 0 à 1. */
  function abattements(n, R) {
    const ir = n >= 22 ? 1 : Math.max(0, n - 5) * R.abattementIR.de6a21;
    let ps;
    if (n >= 30) ps = 1;
    else if (n <= 21) ps = Math.max(0, n - 5) * R.abattementPS.de6a21;
    else ps = 16 * R.abattementPS.de6a21 + R.abattementPS.an22 + (n - 22) * R.abattementPS.de23a30;
    const r = (v) => Math.round(Math.min(1, v) * 10000) / 10000;
    return { ir: r(ir), ps: r(ps) };
  }
  /** Taxe sur les plus-values de plus de 50 000 € (CGI 1609 nonies G), PV imposable à l'IR en centimes. */
  function surtaxe(pvCts, R) {
    const pv = pvCts / 100, T = (R.surtaxe && R.surtaxe.tranches) || [];
    for (const [de, a, taux, coef, borne] of T) if (pv > de && (a == null || pv <= a)) return Math.max(0, Math.round((pv * taux - (coef ? (borne - pv) * coef : 0)) * 100));
    return 0;
  }
  /**
   * Plus-value des particuliers (LMNP) : prix d'achat minoré des amortissements DÉDUITS (art. 150 VB III), frais d'achat et travaux
   * au réel s'ils sont tapés, sinon forfaits 7,5 % et 15 % (ce dernier après 5 ans), abattements pour durée, IR 19 %, PS 17,2 %,
   * taxe au-delà de 50 000 €. e = { prixVente, dateVente, prixAchat, dateAchat, cumulDeduit, fraisAchat?, travaux? } (centimes).
   */
  function plusValueParticulier(e, R) {
    const manque = [];
    if (!(e.prixVente > 0)) manque.push('prix de vente');
    if (!vraieDate(e.dateVente)) manque.push('date de vente');
    if (!(e.prixAchat > 0)) manque.push('prix d’achat');
    if (!vraieDate(e.dateAchat)) manque.push('date d’achat (acte)');
    if (typeof e.cumulDeduit !== 'number') manque.push('amortissements déduits (suivi par appartement)');
    if (manque.length) return { manque };
    for (const [k, lib] of [['fraisAchat', 'frais d’achat'], ['travaux', 'travaux'], ['cumulDeduit', 'amortissements déduits']]) if (typeof e[k] === 'number' && e[k] < 0) manque.push(`${lib} négatifs`);
    if (manque.length) return { manque };
    const n = ansPleins(e.dateAchat, e.dateVente);
    if (n == null || n < 0) return { manque: ['date de vente avant la date d’achat'] };
    if (R.depuis && e.dateVente < R.depuis) return { manque: [`vente avant le ${R.depuis.split('-').reverse().join('/')} : ancienne règle, hors de cette simulation`] };
    // relecture D96 (M4) : forfait travaux si la vente a lieu PLUS de 5 ans après l'achat (5 ans et 1 jour suffisent)
    const x = vraieDate(e.dateAchat), apres5 = n > R.forfaitTravauxApresAns || (n === R.forfaitTravauxApresAns && e.dateVente !== `${x.a + n}-${String(x.m).padStart(2, '0')}-${String(x.j).padStart(2, '0')}`);
    const frais = typeof e.fraisAchat === 'number' ? { montant: e.fraisAchat, forfait: false } : { montant: Math.round(e.prixAchat * R.forfaitFraisAchat), forfait: true };
    const trav = typeof e.travaux === 'number' ? { montant: e.travaux, forfait: false }
      : apres5 ? { montant: Math.round(e.prixAchat * R.forfaitTravaux), forfait: true } : { montant: 0, forfait: false };
    const prixCorrige = e.prixAchat - e.cumulDeduit + frais.montant + trav.montant;
    const brute = e.prixVente - prixCorrige;
    const ab = abattements(n, R);
    const baseIR = Math.max(0, Math.round(brute * (1 - ab.ir))), basePS = Math.max(0, Math.round(brute * (1 - ab.ps)));
    const ir = Math.round(baseIR * R.tauxIR), ps = Math.round(basePS * R.tauxPS), tx = surtaxe(baseIR, R);
    return { ans: n, fraisAchat: frais, travaux: trav, cumulDeduit: e.cumulDeduit, prixCorrige, brute, abattementIR: ab.ir, abattementPS: ab.ps,
      baseIR, basePS, impotIR: ir, prelevements: ps, surtaxe: tx, total: brute > 0 ? ir + ps + tx : 0, net: e.prixVente - (brute > 0 ? ir + ps + tx : 0) };
  }
  /**
   * LMP (CGI 151 septies) : plus-value professionnelle exonérée en totalité si l'activité a au moins 5 ans et les recettes sont sous
   * 90 000 € ; en partie jusqu'à 126 000 € (part exonérée = (126 000 − recettes) / 36 000). La base (prix − valeur nette comptable)
   * n'est pas calculée ici : valeur nette par appartement non tenue. e = { debutActivite, dateVente, recettes } (recettes en centimes).
   */
  function exonerationLMP(e, R) {
    const manque = [];
    if (!vraieDate(e.debutActivite)) manque.push('date de début de l’activité');
    if (!vraieDate(e.dateVente)) manque.push('date de vente');
    if (typeof e.recettes !== 'number') manque.push('recettes');
    if (manque.length) return { manque };
    const ans = ansPleins(e.debutActivite, e.dateVente), r = e.recettes / 100;
    if (ans < 0) return { manque: ['date de vente avant le début de l’activité'] };
    if (ans < R.ansActivite) return { ans, part: 0, texte: `activité de moins de ${R.ansActivite} ans : pas d’exonération` };
    if (r < R.exonerationTotale) return { ans, part: 1, texte: `exonérée en totalité (recettes sous ${eu(R.exonerationTotale)}, activité de ${ans} ans)` };
    if (r < R.exonerationPartielle) { const p = Math.round((R.exonerationPartielle - r) / (R.exonerationPartielle - R.exonerationTotale) * 10000) / 10000; return { ans, part: p, texte: `exonérée à ${Math.round(p * 100)} %` }; }
    return { ans, part: 0, texte: `recettes au-dessus de ${eu(R.exonerationPartielle)} : pas d’exonération` };
  }
  const eu = (n) => `${new Intl.NumberFormat('fr-FR').format(n).replace(/\u202f/g, ' ')} €`;
  const api = { ansPleins, abattements, surtaxe, plusValueParticulier, exonerationLMP };
  racine.ComptaSimul = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
