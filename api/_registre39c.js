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

// 06/12 (L6, ouverture) : cumul déduit au 31/12/2025 repris des liasses (config/lmnp.json › cumulOuverture, euros), « prec » de 2026.
// Bien au déduit inconnu (différés 39 C non ventilés par bien) = cumul inconnu ; reprise partielle = complet false, depuis = année de reprise.
/** @typedef {{ an: number, parBien: Record<string, Prec>, total: { comptabilise: number|null, differes: number|null, deduit: number|null, complet: boolean, depuis: number|null } | null }} Ouverture */
const cts = (x) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 100) : null);
/** Ouverture lue dans la config (euros → centimes) ; null sans config. @param {any} cfg @returns {Ouverture|null} */
export function ouvertureDe(cfg) {
  const an = cfg && /^(\d{4})-12-31$/.exec(String(cfg.au || ''));
  if (!an) return null;
  const parBien = Object.fromEntries(Object.entries(cfg.parBien || {}).map(([nom, b]) => {
    const cumul = cts(/** @type {any} */ (b).deduit);
    return [nom, cumul == null ? { cumul: null, complet: false, depuis: null } : { cumul, complet: /** @type {any} */ (b).complet === true, depuis: /** @type {any} */ (b).depuis ?? null }];
  }));
  const t = cfg.total;
  return { an: Number(an[1]), parBien, total: t ? { comptabilise: cts(t.comptabilise), differes: cts(t.differes39C), deduit: cts(t.deduit), complet: t.complet === true && cts(t.deduit) != null, depuis: t.depuis ?? null } : null };
}
/** Ouverture de config/lmnp.json (null si absente). */
export async function cumulOuverture() {
  const { LMNP } = await import('./_config.js');
  return ouvertureDe(/** @type {any} */ (LMNP).cumulOuverture);
}
/** Le plus parlant des deux : connu et complet, puis connu ; à égalité, l'ouverture (reprise des liasses). @param {Prec|undefined} o @param {Prec|undefined} r */
const plusParlant = (o, r) => { const rang = (/** @type {Prec|undefined} */ p) => (!p ? -1 : p.cumul == null ? 0 : p.complet ? 2 : 1); return rang(r) > rang(o) ? r : o; };
/** Cumul au 31/12 de `an - 1` par bien (registre de l'an passé, ou ouverture de la config pour l'année qui suit l'ouverture ; vide sinon).
 * @param {number} an @param {any} [lire] @param {Ouverture|null} [ouv] undefined = lue dans la config, null = aucune @returns {Promise<Record<string, Prec>>} */
export async function cumulDuRegistre(an, lire, ouv) {
  const lit = lire || (await import('./_souvenirs.js')).etatLire;
  const reg = precDe(await lit(`registre39c:${an - 1}`).catch(() => null));
  const o = ouv === undefined ? await cumulOuverture().catch(() => null) : ouv;
  if (!o || o.an !== an - 1) return reg;
  const noms = [...new Set([...Object.keys(o.parBien), ...Object.keys(reg)])];
  return Object.fromEntries(noms.map((n) => [n, /** @type {Prec} */ (plusParlant(o.parBien[n], reg[n]))]));
}
/** Constat « cumul gardé ≠ cumul affiché ». @param {string} nom @param {number} an @param {number} g @param {number} somme @param {string} quoi */
const ecart = (nom, an, g, somme, quoi) => ({ code: 'cumul_amortissements_ecart', bien: nom, periode: String(an), montant: (g - somme) / 100, detail: `${nom} : cumul gardé ${g / 100} € au 31/12/${an}, ${quoi} ${somme / 100} € (écart ${(g - somme) / 100} €)` });
/**
 * L6 : cumul des amortissements réellement déduits par bien = somme des années gardées (registres 39 C successifs).
 * Rend { parBien: { nom: { parAn: { an: centimes|null }, cumul: centimes|null, complet, depuis } }, constats }. Une année au déduit
 * inconnu (ancien format) ou une année absente rend le cumul inconnu (« à reprendre »), sans alerte d'écart inventée ; un cumul
 * gardé qui ne fait pas la somme d'années toutes connues = constat « cumul_amortissements_ecart » à vérifier.
 * Ouverture (cumul au 31/12 de ouv.an) : point de départ du bien avant son premier registre gardé ; registres jusqu'à ouv.an affichés, pas ajoutés ;
 * registre de ouv.an + 1 absent = trou.
 * @param {{ an: number, biens: any[] }[]} registres @param {Ouverture|null} [ouv]
 */
export function cumulAmortissements(registres, ouv = null) {
  /** @type {Record<string, { parAn: Record<string, number|null>, somme: number, connu: boolean, complet: boolean, depuis: number, ouverture?: number|null, ouv?: boolean }>} */
  const x = {}; const constats = []; let trou = false;
  const tries = [...(registres || [])].filter((r) => r && Array.isArray(r.biens)).sort((a, b) => a.an - b.an);
  if (ouv && tries.length && tries[0].an > ouv.an + 1) {
    trou = true;
    constats.push({ code: 'cumul_amortissements_ecart', periode: String(tries[0].an), detail: `registre 39 C de ${ouv.an + 1}${tries[0].an - 1 > ouv.an + 1 ? ` à ${tries[0].an - 1}` : ''} absent après le cumul d'ouverture au 31/12/${ouv.an} : cumul des amortissements déduits à reprendre` });
  }
  tries.forEach((r, k) => {
    if (k > 0 && r.an !== tries[k - 1].an + 1) {
      const couvert = !!ouv && r.an <= ouv.an + 1; // années manquantes toutes comprises dans le cumul d'ouverture
      if (!couvert) trou = true;
      Object.values(x).forEach((v) => { if (!(couvert && v.ouv)) { v.connu = false; v.complet = false; } });
      constats.push({ code: 'cumul_amortissements_ecart', periode: String(r.an), detail: `registre 39 C de ${tries[k - 1].an + 1}${r.an - 1 > tries[k - 1].an + 1 ? ` à ${r.an - 1}` : ''} absent : cumul des amortissements déduits à reprendre${couvert ? ' (sauf biens repris au cumul d\'ouverture)' : ''}` });
    }
    for (const b of r.biens) {
      // L6 (relecture 06/12) : l'ouverture s'applique avant le premier registre gardé du bien, même si des registres de l'année d'ouverture ou d'avant existent
      const p = ouv && r.an <= ouv.an + 1 ? ouv.parBien[b.nom] : undefined;
      const sansDebut = k === 0 && trou; // registre de l'année qui suit l'ouverture absent
      const v = x[b.nom] || (x[b.nom] = p ? { parAn: {}, somme: p.cumul ?? 0, connu: p.cumul != null, complet: p.complet, depuis: p.depuis ?? r.an, ouverture: p.cumul, ouv: true }
        : { parAn: {}, somme: 0, connu: !sansDebut, complet: b.cumulComplet === true, depuis: r.an });
      const d = deduitDe(b); v.parAn[r.an] = d;
      const g = b.cumulDeduit;
      if (v.ouv && ouv && r.an <= ouv.an) { // année déjà comprise dans l'ouverture : affichée, pas ajoutée ; cumul signé ≠ ouverture = à vérifier
        if (r.an === ouv.an && v.connu && Number.isInteger(g) && g !== v.somme) constats.push(ecart(b.nom, r.an, g, v.somme, 'cumul d\'ouverture'));
        continue;
      }
      if (d == null) { v.connu = false; continue; }
      if (!v.connu) continue;
      v.somme += d;
      if (Number.isInteger(g) && (v.ouv || b.cumulDepuis == null || b.cumulDepuis === v.depuis) && g !== v.somme) constats.push(ecart(b.nom, r.an, g, v.somme, 'somme des années'));
    }
  });
  const parBien = Object.fromEntries(Object.entries(x).map(([nom, v]) => [nom, { parAn: v.parAn, cumul: v.connu ? v.somme : null, complet: v.connu && v.complet && !trou, depuis: v.depuis, ...(v.ouverture !== undefined ? { ouverture: v.ouverture } : {}) }]));
  return { parBien, constats };
}
/** Registres 39 C gardés de `depuis` à `an - 1` (ceux qui existent). */
export async function registresGardes(an, lire, depuis = 2019) {
  const lit = lire || (await import('./_souvenirs.js')).etatLire;
  const l = await Promise.all(Array.from({ length: Math.max(0, an - depuis) }, (_, i) => lit(`registre39c:${depuis + i}`).catch(() => null)));
  return l.filter((r) => r && Array.isArray(r.biens));
}
/** Cumul avec l'année en cours (état 39 C calculé, pas encore signé) ajoutée aux registres gardés et au cumul d'ouverture.
 * Lecture injectable (tests). @param {number} an @param {any} e39 @param {any} [lire] @param {Ouverture|null} [ouv] undefined = lue dans la config, null = aucune */
export async function cumulAvecAnnee(an, e39, lire, ouv) {
  const o = ouv === undefined ? await cumulOuverture().catch(() => null) : ouv;
  const gardes = await registresGardes(an, lire).catch(() => []);
  const courant = e39 ? [registreDe(e39, an, {}, await cumulDuRegistre(an, async (/** @type {string} */ k) => gardes.find((g) => `registre39c:${g.an}` === k) ?? null, o))] : [];
  // 07/12 (L6) : suivi à part par bien et par année (calculé, déduit, ARD ; vérifié seulement sur liasse déposée), avec la config réelle
  const suivi = ouv === undefined ? await (await import('./_suivi_deduits.js')).suiviAvecConfig(an, [...gardes, ...courant]).catch(() => null) : null;
  const c = cumulAmortissements([...gardes, ...courant], o); // constats du suivi (liasse ≠ calcul, chaîne ARD rompue) : à vérifier
  return { ...c, constats: [...c.constats, ...(suivi ? suivi.constats : [])], depuis: gardes.length ? Math.min(...gardes.map((g) => g.an)) : an, ouverture: o ? { au: `${o.an}-12-31`, total: o.total } : null, suivi };
}
