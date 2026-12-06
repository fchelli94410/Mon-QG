// Registre 39 C par bien (05/12/2026, étape 6 ; L5, RL13) : tenu d'une année sur l'autre dans qg_etat `registre39c:<an>`.
// À la signature de la feuille LMNP d'une année, le restant à déduire H de chaque bien est gardé, avec la date de mise en
// location du bien (config/lmnp.json › biens[].miseEnLocation, sinon « à renseigner ») ; l'année suivante, B de chaque bien
// = H gardé (plus de prorata). Stock au 31/12 = total de l'état 39 C (somme des H = amortissements reportés de fin).

// 06/12 (L6, RL14) : chaque bien garde aussi l'amortissement réellement déduit de l'année (dotations − C non déduits + G
// reportés imputés) et le cumul depuis le début du suivi (cumul de l'an passé + déduit de l'année), utile en cas de vente.
/** @param {any} e39 état 39 C (api/_lmnp_calculs.js etat39C) @param {number} an @param {Record<string, string>} [dates] nom du bien → AAAA-MM-JJ @param {Record<string, number>} [cumulPrec] cumul déduit au 31/12 de an − 1 par bien */
export function registreDe(e39, an, dates = {}, cumulPrec = {}) {
  const biens = e39.biens.map((b) => { const deduit = deduitDe(b); return { nom: b.nom, miseEnLocation: dates[b.nom] || null, B: b.B, C: b.C, G: b.G, H: b.H, dotations: b.dotations || 0, deduit, cumulDeduit: (cumulPrec[b.nom] || 0) + deduit }; });
  return { an, stock: e39.total.H, biens, sansDate: biens.filter((b) => !b.miseEnLocation).map((b) => b.nom), sommeOk: biens.reduce((s, b) => s + b.H, 0) + (e39.nonReparti?.H || 0) === e39.total.H };
}
/** B de chaque bien pour l'année `an` = H gardé au registre de `an - 1` (vide si pas de registre). */
export async function bDuRegistre(an, lire) {
  const lit = lire || (await import('./_souvenirs.js')).etatLire;
  const r = await lit(`registre39c:${an - 1}`).catch(() => null);
  return r && Array.isArray(r.biens) ? Object.fromEntries(r.biens.filter((b) => b.H).map((b) => [b.nom, b.H])) : {};
}
/** Dates de mise en location lues dans config/lmnp.json (par nom de bien). */
export async function datesMiseEnLocation() {
  const { LMNP } = await import('./_config.js');
  return Object.fromEntries((/** @type {any} */ (LMNP).biens || []).filter((b) => b.miseEnLocation).map((b) => [b.nom, b.miseEnLocation]));
}

/** Amortissement réellement déduit d'un bien dans l'année (ligne de l'état 39 C) : dotations − C + G. */
export const deduitDe = (b) => (b.dotations || 0) - (b.C || 0) + (b.G || 0);
/** Cumul déduit au 31/12 de `an - 1` par bien (registre de l'an passé ; vide s'il n'y en a pas). */
export async function cumulDuRegistre(an, lire) {
  const lit = lire || (await import('./_souvenirs.js')).etatLire;
  const r = await lit(`registre39c:${an - 1}`).catch(() => null);
  return r && Array.isArray(r.biens) ? Object.fromEntries(r.biens.filter((b) => Number.isInteger(b.cumulDeduit)).map((b) => [b.nom, b.cumulDeduit])) : {};
}
/**
 * L6 : cumul des amortissements réellement déduits par bien = somme des années gardées (registres 39 C successifs).
 * Rend { parBien: { nom: { parAn: { an: centimes }, cumul } }, constats } ; un cumul gardé qui ne fait pas la somme des
 * années (année manquante, registre retouché) = constat « cumul_amortissements_ecart » à vérifier.
 * @param {{ an: number, biens: { nom: string, deduit?: number, cumulDeduit?: number }[] }[]} registres
 */
export function cumulAmortissements(registres) {
  const parBien = {}; const constats = [];
  const tries = [...(registres || [])].filter((r) => r && Array.isArray(r.biens)).sort((a, b) => a.an - b.an);
  tries.forEach((r, k) => {
    if (k > 0 && r.an !== tries[k - 1].an + 1) constats.push({ code: 'cumul_amortissements_ecart', periode: String(r.an), detail: `registre 39 C de ${tries[k - 1].an + 1}${r.an - 1 > tries[k - 1].an + 1 ? ` à ${r.an - 1}` : ''} absent : le cumul des amortissements déduits saute une année` });
    for (const b of r.biens) {
      const x = parBien[b.nom] || (parBien[b.nom] = { parAn: {}, cumul: 0 });
      const d = Number.isInteger(b.deduit) ? b.deduit : deduitDe(b);
      x.parAn[r.an] = d; x.cumul += d;
      const g = b.cumulDeduit;
      if (typeof g === 'number' && Number.isInteger(g) && g !== x.cumul) constats.push({ code: 'cumul_amortissements_ecart', bien: b.nom, periode: String(r.an), montant: (g - x.cumul) / 100, detail: `${b.nom} : cumul gardé ${g / 100} € au 31/12/${r.an}, somme des années ${x.cumul / 100} € (écart ${(g - x.cumul) / 100} €)` });
    }
  });
  return { parBien, constats };
}
/** Registres 39 C gardés de `depuis` à `an - 1` (ceux qui existent). */
export async function registresGardes(an, lire, depuis = 2019) {
  const lit = lire || (await import('./_souvenirs.js')).etatLire;
  const l = await Promise.all(Array.from({ length: Math.max(0, an - depuis) }, (_, i) => lit(`registre39c:${depuis + i}`).catch(() => null)));
  return l.filter((r) => r && Array.isArray(r.biens));
}
/** Cumul avec l'année en cours (état 39 C calculé, pas encore signé) ajoutée aux registres gardés. Lecture injectable (tests). */
export async function cumulAvecAnnee(an, e39, lire) {
  const gardes = await registresGardes(an, lire).catch(() => []);
  const prec = gardes.find((x) => x.an === an - 1);
  const cumulPrec = prec ? Object.fromEntries(prec.biens.filter((b) => Number.isInteger(b.cumulDeduit)).map((b) => [b.nom, b.cumulDeduit])) : {};
  const courant = e39 ? [registreDe(e39, an, {}, cumulPrec)] : [];
  return { ...cumulAmortissements([...gardes, ...courant]), depuis: gardes.length ? Math.min(...gardes.map((x) => x.an)) : an };
}
