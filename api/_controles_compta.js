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
