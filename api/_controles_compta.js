// Contrôles bloquants des déclarations (05/12/2026, lot 2 de l'étape 6 ; docs/SPECIFICATIONS-COMPTA.md RL9, RL10, RL16, RP8).
// Chaque contrôle rend { code, nom, ok, bloquant } : ok = false et bloquant = true empêche la signature de la feuille de contrôle.
// Règles pures, sans réseau (tests/controles-compta.test.js). Montants de la liasse en centimes, cases de la 2042 en euros.

const euros = (c) => (c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

/**
 * L7 : terrain jamais amorti (CP19) ; l'amortissement ne crée pas de déficit, art. 39 C (CP20) ; composants d'un bien = prix
 * d'achat hors terrain (RL9, écart de plus d'1 € bloque ; prix non renseigné = à renseigner, sans blocage).
 * @param {{ dotationsParCategorie?: Record<string, number>, avant: number, apresAmort: number, ard?: { utilise?: number },
 *   composants?: Record<string, number>, prixHorsTerrain?: Record<string, number> }} x
 *   avant : recettes − charges ; apresAmort : résultat fiscal après amortissements de l'année et reports utilisés (352 − 354)
 */
export function controlesAmortissement(x) {
  const res = [];
  const terrain = (x.dotationsParCategorie || {}).Terrains || 0;
  res.push({ code: 'terrain_amorti', nom: terrain ? `Un terrain est amorti (${euros(terrain)}) : un terrain ne s'amortit jamais` : 'Aucun terrain amorti', ok: !terrain, bloquant: true });
  const avant = Number(x.avant) || 0, apres = Number(x.apresAmort) || 0, ardUtilise = Number(x.ard && x.ard.utilise) || 0;
  const okDeficit = avant >= 0 ? apres >= 0 : apres === avant && ardUtilise === 0;
  res.push({ code: 'amortissement_cree_deficit', nom: okDeficit ? 'L\'amortissement ne crée pas de déficit (art. 39 C)' : `L'amortissement crée un déficit : résultat avant amortissement ${euros(avant)}, après ${euros(apres)} (art. 39 C)`, ok: okDeficit, bloquant: true });
  const prix = x.prixHorsTerrain || {};
  for (const [bien, total] of Object.entries(x.composants || {})) {
    if (prix[bien] == null) { res.push({ code: 'prix_a_renseigner', nom: `${bien} : prix d'achat hors terrain non renseigné, composants non vérifiés`, ok: true, bloquant: false }); continue; }
    const ecart = total - prix[bien];
    res.push({ code: 'composants_prix', nom: `${bien} : composants ${euros(total)} ${Math.abs(ecart) > 100 ? '≠' : '='} prix hors terrain ${euros(prix[bien])}`, ok: Math.abs(ecart) <= 100, bloquant: true });
  }
  return res;
}

/**
 * P6 : la case 5NA (bénéfice) ou 5NY (déficit) de la 2042 C PRO = résultat de la ligne 7 de la 2031 (avant déficits passés).
 * Les impôts arrondissent à l'euro : un écart d'1 € ou plus bloque.
 * @param {{ benefice: number, deficit: number }} d2031 centimes
 * @param {Record<string, any>} cases cases déclarées (euros)
 */
export function controle2042CPro(d2031, cases) {
  const attendu = (Number(d2031.benefice) || 0) - (Number(d2031.deficit) || 0);
  const declare = ((Number(cases && cases['5NA']) || 0) - (Number(cases && cases['5NY']) || 0)) * 100;
  const ok = Math.abs(declare - attendu) < 100;
  return { code: 'cpro_2031', nom: ok ? `2042 C PRO (5NA/5NY) = 2031 ligne 7 (${euros(attendu)})` : `2042 C PRO ${euros(declare)} ≠ 2031 ligne 7 ${euros(attendu)}`, ok, bloquant: true };
}

/**
 * P5 (CP29) : un compte déclaré sur le 3916 l'an passé qui n'est plus à déclarer cette année doit avoir une preuve de clôture
 * (compte clos avant l'année avec preuveCloture). Sinon alerte bloquante : 1 500 € d'amende par compte oublié (750 € en actifs numériques).
 * @param {string[]|undefined} declaresPrec noms déclarés l'an passé
 * @param {{ nom: string, ouvert?: number, clos?: number, aDeclarer?: boolean, crypto?: boolean, preuveCloture?: string }[]} comptes
 * @param {number} an
 */
export function disparus3916(declaresPrec, comptes, an) {
  const mot = (s) => String(s || '').trim().split(/[\s(]/)[0].toLowerCase();
  const liste = comptes || [];
  return (declaresPrec || []).map((n) => {
    const c = liste.find((x) => mot(x.nom) === mot(n));
    const actif = c && c.aDeclarer && (c.ouvert == null || c.ouvert <= an) && (c.clos == null || c.clos >= an);
    if (actif) return { code: '3916_suivi', nom: `${n} : déclaré en ${an - 1}, toujours sur la liste ${an}`, ok: true, bloquant: true };
    if (c && c.clos != null && c.clos < an && c.preuveCloture) return { code: '3916_clos', nom: `${n} : clos en ${c.clos} (preuve : ${c.preuveCloture})`, ok: true, bloquant: true };
    return { code: '3916_disparu', nom: `${n} : déclaré en ${an - 1}, absent de ${an} sans preuve de clôture (amende ${c && c.crypto ? '750' : '1 500'} € si oublié)`, ok: false, bloquant: true };
  });
}

/**
 * L13 (RL18, CP22, CP23) : seuils de la location meublée.
 * LMP si les recettes meublées du foyer DÉPASSENT 23 000 € ET dépassent les autres revenus d'activité du foyer (CGI art. 155, IV) :
 * passage en LMP = alerte bloquante (autre régime). Autres revenus inconnus : à renseigner, pas bloquant (sauf recettes ≤ 23 000 €,
 * LMNP sûr). Résidence principale louée (Saint-Maurice) : 100 nuits ou moins = ok ; 101 à 120 = alerte mineure ; plus de 120 =
 * bloquant. Nuits inconnues = à renseigner, pas bloquant.
 * Une donnée inconnue (autres revenus au-dessus de 23 000 €, nuits) = point à vérifier (ok = false, non bloquant), jamais caché.
 * @param {{ recettesMeublees: number, autresRevenusActivite?: number|null, autresRevenusAnPasse?: number|null, nuitsResidencePrincipale?: number|null, bienRP?: string }} x
 *   recettes et revenus en centimes ; autresRevenusAnPasse : indication seulement (jamais utilisée pour trancher)
 */
export const SEUIL_LMP = 2300000, NUITS_ALERTE = 100, NUITS_MAX = 120;
export function controlesSeuils(x) {
  /** @type {{ code: string, nom: string, ok: boolean, bloquant: boolean, bien?: string }[]} */
  const res = [];
  const r = Number(x.recettesMeublees) || 0, autres = x.autresRevenusActivite == null ? null : Number(x.autresRevenusActivite);
  if (r <= SEUIL_LMP) res.push({ code: 'lmnp', nom: `LMNP : recettes meublées ${euros(r)} ≤ 23 000 €`, ok: true, bloquant: true });
  else if (autres == null || !Number.isFinite(autres)) {
    const prec = x.autresRevenusAnPasse == null ? '' : ` ; l'an passé : ${euros(x.autresRevenusAnPasse)}${r > x.autresRevenusAnPasse ? ', les recettes les dépassent : risque de LMP' : ''}`;
    res.push({ code: 'lmp_a_verifier', nom: `Recettes meublées ${euros(r)} > 23 000 € : autres revenus d'activité du foyer de l'année à renseigner (LMP si les recettes les dépassent${prec})`, ok: false, bloquant: false });
  }
  else if (r > autres) res.push({ code: 'lmp', nom: `Passage en LMP : recettes meublées ${euros(r)} > 23 000 € et > autres revenus d'activité ${euros(autres)} (CGI art. 155, IV) : autre régime, ne pas déclarer en LMNP`, ok: false, bloquant: true });
  else res.push({ code: 'lmnp', nom: `LMNP : recettes meublées ${euros(r)} > 23 000 € mais ≤ autres revenus d'activité ${euros(autres)}`, ok: true, bloquant: true });
  const bien = x.bienRP || 'Saint-Maurice', n = x.nuitsResidencePrincipale, avant = res.length;
  if (n == null || !Number.isFinite(Number(n))) res.push({ code: 'nuits_a_renseigner', nom: `${bien} : nombre de nuits louées de l'année à renseigner (120 au plus)`, ok: false, bloquant: false });
  else if (n > NUITS_MAX) res.push({ code: 'nuits_depassees', nom: `${bien} : ${n} nuits louées, plus de ${NUITS_MAX} pour la résidence principale`, ok: false, bloquant: true });
  else if (n > NUITS_ALERTE) res.push({ code: 'nuits_alerte', nom: `${bien} : ${n} nuits louées, plus de ${NUITS_ALERTE} (maximum ${NUITS_MAX})`, ok: false, bloquant: false });
  else res.push({ code: 'nuits_ok', nom: `${bien} : ${n} nuits louées (${NUITS_MAX} au plus)`, ok: true, bloquant: true });
  res.slice(avant).forEach((c) => { c.bien = bien; });
  return res;
}

/**
 * Autres revenus d'activité du foyer (centimes) pour le seuil LMP : lignes « Salaires » / « Revenus de gérant » des revenus de
 * l'année (config/perso.json › anneeAAAA.revenus), sinon cases 1AJ, 1BJ, 1GB, 1HB de la 2042. null si rien n'est connu.
 * @param {any} perso PERSO[`annee${an}`]
 */
export function autresRevenusActivite(perso) {
  if (!perso) return null;
  const lignes = (perso.revenus || []).filter((l) => /salaire|g[ée]rant|traitement/i.test(l.libelle || '') && Number(l.montant) > 0);
  if (lignes.length) return lignes.reduce((s, l) => s + Math.round(Number(l.montant) * 100), 0);
  const c = (perso.cases2042 && perso.cases2042.cases) || {};
  const k = ['1AJ', '1BJ', '1GB', '1HB'].filter((x) => Number(c[x]) > 0);
  return k.length ? k.reduce((s, x) => s + Math.round(Number(c[x]) * 100), 0) : null;
}

/**
 * Nuits louées d'un bien dans l'année, lues dans les lignes de recettes comptées (« 12 nuits » ou « 12 nuitées » dans l'objet ou
 * la remarque). null si aucune ligne du bien ne le dit (à renseigner), jamais 0 inventé.
 * @param {any[]} recettes @param {RegExp} bienRe
 */
export function nuitsDuBien(recettes, bienRe) {
  let n = 0, vu = false;
  for (const r of recettes || []) {
    if (!bienRe.test(String(r.Bien || '')) || String(r['Compté'] || '').trim().toLowerCase() !== 'oui') continue;
    const m = /(\d{1,3})\s*nuit(?:s|[ée]es?)\b/i.exec(`${r.Objet || ''} ${r.Remarque || ''}`);
    if (m) { n += Number(m[1]); vu = true; }
  }
  return vu ? n : null;
}

/**
 * Seuils de l'année pour l'outil LMNP (chiffresLMNP) : recettes comptées (centimes), autres revenus de l'année et de l'an passé
 * (config/perso.json), nuits de Saint-Maurice lues dans les recettes.
 * @param {number} recettesMeublees @param {any[]} recettes lignes du registre @param {any} perso PERSO @param {number} an
 */
export function seuilsLMNP(recettesMeublees, recettes, perso, an) {
  const p = perso || {};
  return controlesSeuils({ recettesMeublees, autresRevenusActivite: autresRevenusActivite(p[`annee${an}`]), autresRevenusAnPasse: autresRevenusActivite(p[`annee${an - 1}`]), nuitsResidencePrincipale: nuitsDuBien(recettes, /saint[- ]?maurice/i), bienRP: 'Saint-Maurice' });
}
