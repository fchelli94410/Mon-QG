// D96 (point 5 des 7 améliorations LMNP, Franck 13/12/2026 « on passe au cinq ») : simulations, en lecture seule, de l'onglet
// Bilan comptable : 1) micro-BIC contre réel pour l'année ; 2) données de départ de la simulation de plus-value (le calcul, qui
// dépend du prix et de la date de vente tapés à l'écran, est dans public/compta-simul.js, seule fonction) ; 3) CFE lue au registre.
// Règles (taux, plafonds, abattements) : config/fiscalite.json › microBIC, plusValueImmo, lmp151septies, avec leur source.
// Type de location par appartement : config/lmnp.json › biens[].micro (longue / tourisme, classé ou non, source). Rien n'est deviné :
// classement inconnu = compté « non classé » (la règle la moins favorable) et dit « à vérifier » ; donnée absente = null.
// Montants en centimes ; les règles sont en euros (config).

const eu = (/** @type {number} */ n) => `${new Intl.NumberFormat('fr-FR').format(n).replace(/\u202f/g, ' ')} €`;
/** Taux d'abattement micro-BIC d'un appartement. @param {any} m biens[].micro @param {any} R microBIC */
function tauxMicro(m, R) {
  if (!m || !m.type) return null;
  if (m.type === 'longue') return R.abattement.longue;
  return m.classe === true ? R.abattement.classe : R.abattement.nonClasse;
}

/**
 * Micro-BIC contre réel (CGI art. 50-0) pour l'année de `ch` (chiffresLMNP). Recettes de chaque appartement = registre (ch.biens).
 * Micro possible si recettes totales ≤ plafond de l'année ET recettes des meublés de tourisme non classés ≤ plafondNonClasse.
 * Réel = résultat imposable du moteur (ch.fiscal.imposable, art. 39 C). Passer au micro perd les amortissements reportés et les
 * déficits reportables (ch.fiscal.reportsFin) : ils sont nommés à côté.
 * @param {any} ch @param {any[]} biens config LMNP.biens @param {any} R FISCALITE.microBIC
 */
export function simulationMicro(ch, biens, R) {
  if (!ch || !Array.isArray(ch.biens) || !R || !R.parAnnee) return null;
  const an = Number(ch.an), P = R.parAnnee[String(an)];
  if (!P) return { an, erreur: `Plafonds du micro-BIC ${an} absents de config/fiscalite.json : à ajouter (loi de finances).` };
  const cfgDe = (/** @type {string} */ nom) => (biens || []).find((b) => b && b.micro && (b.nom === nom || b.nomCourt === nom)) || null;
  const aVerifier = [];
  const parBien = ch.biens.filter((b) => typeof b.recettes === 'number' && b.recettes > 0).map((b) => {
    const c = cfgDe(b.nom), m = c ? c.micro : null, taux = tauxMicro(m, R);
    if (!m) aVerifier.push(`${b.nom} : type de location inconnu (config/lmnp.json › micro)`);
    else if (m.type === 'tourisme' && m.classe !== true && m.classe !== false) aVerifier.push(`${b.nom} : classement en meublé de tourisme à vérifier`);
    if (m && m.aVerifier) aVerifier.push(`${b.nom} : ${m.aVerifier}`);
    return { bien: b.nom, type: m ? m.type : null, classe: m ? m.classe ?? null : null, recettes: b.recettes, taux,
      abattement: taux == null ? null : Math.round(b.recettes * taux), source: m ? m.source || null : null };
  });
  const somme = (/** @type {any[]} */ l, /** @type {string} */ k) => l.reduce((s, x) => s + x[k], 0);
  const recettes = somme(parBien, 'recettes');
  const nonClasse = somme(parBien.filter((x) => x.type === 'tourisme' && x.classe !== true), 'recettes');
  const inconnu = parBien.some((x) => x.taux == null);
  let possible = true, raison = '';
  if (recettes > P.plafond * 100) { possible = false; raison = `recettes au-dessus du plafond de ${eu(P.plafond)}`; }
  else if (nonClasse > P.plafondNonClasse * 100) { possible = false; raison = `meublés de tourisme non classés : recettes au-dessus de ${eu(P.plafondNonClasse)}`; }
  const abat = inconnu ? null : Math.max(somme(parBien, 'abattement'), Math.min(recettes, R.abattementMinimum * 100));
  const micro = abat == null ? null : recettes - abat;
  // Hypothèse « logements de tourisme classés » : abattement 50 % partout ; possible si sous le plafond général
  const abatClasse = inconnu ? null : Math.max(parBien.reduce((s, x) => s + Math.round(x.recettes * (x.type === 'longue' ? R.abattement.longue : R.abattement.classe)), 0), Math.min(recettes, R.abattementMinimum * 100));
  const f = ch.fiscal || null, reel = f && typeof f.imposable === 'number' ? f.imposable : null;
  const rf = f && f.reportsFin ? f.reportsFin : null;
  const perdus = { ard: rf && typeof rf.ard === 'number' ? rf.ard : null, deficits: rf && typeof rf.deficits === 'number' ? rf.deficits : null };
  const sitClasse = { possible: recettes <= P.plafond * 100, imposable: abatClasse == null ? null : recettes - abatClasse };
  let meilleur = null;
  // relecture D96 (G1) : « meilleur » seulement si le micro est vraiment possible ; sinon l'hypothèse « classés » reste une hypothèse
  if (reel != null && possible && micro != null) meilleur = reel <= micro ? 'réel' : 'micro';
  return {
    an, plafond: P.plafond, plafondNonClasse: P.plafondNonClasse, recettes, recettesNonClasse: nonClasse, parBien,
    possible, raison: possible ? null : raison, imposableMicro: possible ? micro : null,
    siClasses: possible ? null : sitClasse, imposableReel: reel, perdus, meilleur, aVerifier,
    regle: R.source
  };
}

/**
 * CFE de l'année lue au registre (charges dont l'objet ou le fournisseur cite la CFE) + contrôle L13 (cfe_exoneree / cfe_due).
 * Montant jamais calculé : la base dépend de la commune (avis de CFE). Aucune ligne = null, dit « avis non trouvé au registre ».
 * @param {any} ch
 */
export function cfeAnnee(ch) {
  if (!ch || !Array.isArray(ch.biens)) return null;
  const RE = /\bCFE\b|cotisation fonci[eè]re des entreprises/i;
  const lignes = ch.biens.flatMap((b) => (b.lignesCharges || []).filter((l) => !l.cloture && RE.test(`${l.objet || ''} ${l.fournisseur || ''}`)) /* D260 : la 408 double la ligne « À venir » */
    .map((l) => ({ bien: b.nom, date: l.date, objet: l.objet, montant: l.montant, deductible: l.deductible, justificatif: l.justificatif || null })));
  const s = ch.controles && Array.isArray(ch.controles.seuils) ? ch.controles.seuils.find((c) => /^cfe_/.test(c.code)) : null;
  return { an: ch.an, lignes, total: lignes.length ? lignes.reduce((t, l) => t + (Number(l.montant) || 0), 0) : null, controle: s ? { code: s.code, texte: s.nom } : null };
}

/**
 * Données de départ de la simulation de plus-value, par appartement (aucun calcul de plus-value ici) : prix lu sur l'acte
 * (prixAchatSource.prix, en euros dans la config ; « valeur d'entrée » = pas un prix d'achat → null), cumul des amortissements
 * DÉDUITS lu au suivi L6 (tableauAmortissements), date de mise en location (L5), statut LMNP / LMP de l'année (blocStatut).
 * @param {any} ch @param {any[]} biens @param {any} amort tableauAmortissements(ch) @param {any} statut blocStatut(ch) @param {any} F FISCALITE
 */
export function departPlusValue(ch, biens, amort, statut, F) {
  if (!ch || !Array.isArray(ch.biens)) return null;
  const lignes = (amort && amort.lignes) || [];
  const dml = ch.datesMiseEnLocation || {};
  const out = (biens || []).filter((b) => b && b.type === 'bien').map((b) => {
    const nom = b.nomCourt || b.nom, src = b.prixAchatSource || null;
    const acte = src && src.prix != null && (!src.nature || src.nature === 'acte') ? Math.round(Number(src.prix) * 100) : null;
    const l = lignes.find((x) => x.nom === nom || x.nom === b.nom) || null;
    const d = dml[nom] || dml[b.nom] || null;
    return { bien: nom, prixAchat: Number.isFinite(acte) ? acte : null, sourcePrix: src ? src.document || null : null,
      raisonPrix: acte == null ? (src && src.nature ? `${src.nature} : le prix d'achat d'origine est à saisir` : 'prix d’achat à saisir') : null,
      cumulDeduit: l && typeof l.cumulDeduit === 'number' ? l.cumulDeduit : null, cumulComplet: !!(l && l.cumulComplet), cumulDepuis: l ? l.cumulDepuis ?? null : null,
      miseEnLocation: d && d.date ? d.date : null };
  });
  // relecture D96 (M7) : une date de mise en location manquante = début d'activité inconnu (jamais la plus ancienne des dates connues)
  const dates = out.map((x) => x.miseEnLocation), sur = dates.length && dates.every(Boolean);
  return { an: ch.an, biens: out, statut: statut ? statut.statut : null, debutActivite: sur ? [...dates].sort()[0] : null,
    recettesAnnee: ch.total && typeof ch.total.recettes === 'number' ? ch.total.recettes : null,
    regles: { particuliers: F && F.plusValueImmo || null, lmp: F && F.lmp151septies || null } };
}
