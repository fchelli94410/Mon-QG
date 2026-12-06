// Registre 39 C par bien (05/12/2026, étape 6 ; L5, RL13) : tenu d'une année sur l'autre dans qg_etat `registre39c:<an>`.
// À la signature de la feuille LMNP d'une année, le restant à déduire H de chaque bien est gardé, avec la date de mise en
// location du bien (config/lmnp.json › biens[].miseEnLocation, sinon « à renseigner ») ; l'année suivante, B de chaque bien
// = H gardé (plus de prorata). Stock au 31/12 = total de l'état 39 C (somme des H = amortissements reportés de fin).
import { dateRegistre } from './_lmnp_calculs.js';

// 06/12 (L6, RL14) : chaque bien garde aussi l'amortissement réellement déduit de l'année (dotations − C non déduits + G
// reportés imputés) et le cumul depuis le début du suivi, utile en cas de vente. Relecture du 06/12 (G2) : un registre de l'ancien
// format (B, C, G, H sans dotations) = déduit inconnu, jamais un chiffre inventé ; le cumul gardé dit s'il est complet
// (cumulComplet : depuis la mise en location) et depuis quand (cumulDepuis) ; un cumul de l'an passé inconnu donne un cumul inconnu.
/** @typedef {{ cumul: number|null, complet: boolean, depuis: number|null }} Prec */
/** @param {any} e39 état 39 C (api/_lmnp_calculs.js etat39C) @param {number} an @param {Record<string, string>} [dates] nom du bien → AAAA-MM-JJ @param {Record<string, Prec>} [prec] cumul au 31/12 de an − 1 par bien (cumulDuRegistre) */
export function registreDe(e39, an, dates = {}, prec = {}) {
  const biens = e39.biens.map((b) => {
    const deduit = deduitDe(b), p = prec[b.nom];
    const cumul = deduit == null ? null : p ? (p.cumul == null ? null : p.cumul + deduit) : deduit;
    const dm = dateRegistre(dates[b.nom]), complet = cumul != null && (p ? p.complet : !!dm && !dm.vide && dm.an === an); // 2e relecture : date Excel lue ; mise en location après l'année ≠ complet
    return { nom: b.nom, miseEnLocation: dates[b.nom] || null, B: b.B, C: b.C, G: b.G, H: b.H, dotations: b.dotations, deduit, cumulDeduit: cumul, cumulComplet: complet, cumulDepuis: p ? p.depuis : an };
  });
  return { an, stock: e39.total.H, biens, sansDate: biens.filter((b) => !b.miseEnLocation).map((b) => b.nom), sommeOk: biens.reduce((s, b) => s + b.H, 0) + (e39.nonReparti?.H || 0) === e39.total.H };
}
/** Amortissement réellement déduit d'un bien dans l'année (ligne de l'état 39 C) : dotations − C + G ; null sans dotations (ancien format). */
export const deduitDe = (b) => (Number.isInteger(b.deduit) ? b.deduit : Number.isInteger(b.dotations) ? b.dotations - (b.C || 0) + (b.G || 0) : null);
/** Cumul d'un registre gardé, par bien → Prec (ancien format : cumul inconnu). */
const precDe = (r) => Object.fromEntries((r && Array.isArray(r.biens) ? r.biens : []).map((b) => [b.nom, Number.isInteger(b.cumulDeduit) ? { cumul: b.cumulDeduit, complet: b.cumulComplet === true, depuis: b.cumulDepuis ?? null } : { cumul: null, complet: false, depuis: null }]));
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

/** Cumul au 31/12 de `an - 1` par bien (registre de l'an passé ; vide s'il n'y en a pas). @returns {Promise<Record<string, Prec>>} */
export async function cumulDuRegistre(an, lire) {
  const lit = lire || (await import('./_souvenirs.js')).etatLire;
  return precDe(await lit(`registre39c:${an - 1}`).catch(() => null));
}
/**
 * L6 : cumul des amortissements réellement déduits par bien = somme des années gardées (registres 39 C successifs).
 * Rend { parBien: { nom: { parAn: { an: centimes|null }, cumul: centimes|null, complet, depuis } }, constats }. Une année au déduit
 * inconnu (ancien format) ou une année absente rend le cumul inconnu (« à reprendre »), sans alerte d'écart inventée ; un cumul
 * gardé qui ne fait pas la somme d'années toutes connues = constat « cumul_amortissements_ecart » à vérifier.
 * @param {{ an: number, biens: any[] }[]} registres
 */
export function cumulAmortissements(registres) {
  /** @type {Record<string, { parAn: Record<string, number|null>, somme: number, connu: boolean, complet: boolean, depuis: number }>} */
  const x = {}; const constats = []; let trou = false;
  const tries = [...(registres || [])].filter((r) => r && Array.isArray(r.biens)).sort((a, b) => a.an - b.an);
  tries.forEach((r, k) => {
    if (k > 0 && r.an !== tries[k - 1].an + 1) {
      trou = true; Object.values(x).forEach((v) => { v.connu = false; });
      constats.push({ code: 'cumul_amortissements_ecart', periode: String(r.an), detail: `registre 39 C de ${tries[k - 1].an + 1}${r.an - 1 > tries[k - 1].an + 1 ? ` à ${r.an - 1}` : ''} absent : cumul des amortissements déduits à reprendre` });
    }
    for (const b of r.biens) {
      const v = x[b.nom] || (x[b.nom] = { parAn: {}, somme: 0, connu: true, complet: b.cumulComplet === true, depuis: r.an });
      const d = deduitDe(b); v.parAn[r.an] = d;
      if (d == null) { v.connu = false; continue; }
      if (!v.connu) continue;
      v.somme += d;
      const g = b.cumulDeduit;
      if (Number.isInteger(g) && (b.cumulDepuis == null || b.cumulDepuis === v.depuis) && g !== v.somme) constats.push({ code: 'cumul_amortissements_ecart', bien: b.nom, periode: String(r.an), montant: (g - v.somme) / 100, detail: `${b.nom} : cumul gardé ${g / 100} € au 31/12/${r.an}, somme des années ${v.somme / 100} € (écart ${(g - v.somme) / 100} €)` });
    }
  });
  const parBien = Object.fromEntries(Object.entries(x).map(([nom, v]) => [nom, { parAn: v.parAn, cumul: v.connu ? v.somme : null, complet: v.connu && v.complet && !trou, depuis: v.depuis }]));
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
  const courant = e39 ? [registreDe(e39, an, {}, precDe(gardes.find((g) => g.an === an - 1)))] : [];
  return { ...cumulAmortissements([...gardes, ...courant]), depuis: gardes.length ? Math.min(...gardes.map((g) => g.an)) : an };
}
