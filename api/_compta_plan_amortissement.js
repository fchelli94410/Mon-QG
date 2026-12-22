// D97 (point 6 des 7 améliorations LMNP, Franck 13/12/2026) : plan d'amortissement par appartement, en PDF.
// Source unique : config/lmnp.json › immobilisations = lignes lues une à une sur l'« Edition des dotations » du cabinet (valeur,
// durée, date de début, amortissements au 31/12 de l'année du tableau). Années suivantes : linéaire, prorata en jours sur une
// année de 360 jours (règle du cabinet, vérifiée sur ses lignes de 1re année ; 365 jours donne des écarts), dernière annuité = reste
// (calculée, jamais lue). Un composant déjà fini avant l'année du tableau n'a pas d'année de fin inventée : « fini avant ». Terrain jamais
// amorti. Rien n'est deviné : une ligne illisible est écartée et nommée ; un achat après le tableau n'y est pas (dit sur le PDF).
// Montants en centimes ; la config est en euros.

import { pdfDepuisLignes, euros } from './_export_pdf.js';

const cts = (/** @type {any} */ x) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 100) : null);
const DATE = /^(\d{4})-(\d\d)-(\d\d)$/;

/** Part de l'année `an` amortie pour un début au `debut` (AAAA-MM-JJ), jour de début compris : année de 360 jours (cabinet) par
 * défaut ; joursReels (lot A28a, règle lmnp-prorata-jours) : jours du calendrier / 365 ou 366. @param {any} debut @param {number} an @param {{ joursReels?: boolean }} [o] */
export function prorata(debut, an, { joursReels = false } = {}) {
  if (joursReels) { const j = joursAmortis(debut, an); return j && j.jours / j.annee; }
  const m = DATE.exec(String(debut || '')); if (!m) return null;
  const a = +m[1], mo = +m[2], j = Math.min(+m[3], 30);
  if (a < an) return 1;
  if (a > an) return 0;
  return ((30 - j + 1) + (12 - mo) * 30) / 360;
}

/** jours réels amortis dans l'année `an` et jours de cette année ; null si la date n'existe pas @param {any} debut @param {number} an */
function joursAmortis(debut, an) {
  const t = DATE.test(String(debut || '')) ? Date.parse(`${debut}T00:00:00Z`) : NaN;
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== debut) return null;
  const annee = (Date.UTC(an + 1, 0, 1) - Date.UTC(an, 0, 1)) / 864e5;
  return { jours: Math.max(0, Math.min(annee, (Date.UTC(an + 1, 0, 1) - t) / 864e5)), annee };
}

/** Annuité d'une ligne (centimes), arrondie au centime AVANT le prorata (règle du cabinet, lot 25 : redonne toutes les dotations
 * de son tableau au centime ; arrondir après le prorata en manquait 2 d'un centime). @param {any} l */
export function annuite(l) {
  const v = cts(l.valeur);
  return v == null || !(l.duree > 0) ? null : Math.round(v / l.duree);
}

/** Dotation théorique d'une ligne pour l'année `an` (centimes) avant plafonnement au reste : annuité × prorata. Seule fonction
 * de calcul d'une dotation (juge de fin d'année et plan des années suivantes). joursReels (lot A28a) : valeur × jours réels /
 * (jours de l'année × durée), un seul arrondi au centime. @param {any} l @param {number} an @param {{ joursReels?: boolean }} [o] */
export function dotationTheorique(l, an, { joursReels = false } = {}) {
  if (joursReels) {
    const v = cts(l.valeur), j = joursAmortis(l.debut, an);
    return v == null || !(l.duree > 0) || !j ? null : Math.round((v * j.jours) / (j.annee * l.duree));
  }
  const a = annuite(l), p = prorata(l.debut, an);
  if (a == null || p == null) return null;
  return Math.round(a * p);
}

/**
 * Plan d'une ligne : à partir de l'état lu au 31/12 de l'année du tableau (amortFin), années suivantes jusqu'à la fin.
 * @param {any} l ligne de config @param {number} anTableau @returns {{ ok: boolean, raison?: string, finiAvant?: boolean, annees: { an: number, dotation: number, cumul: number, vnc: number }[], fin: number|null }}
 */
export function planLigne(l, anTableau) {
  const v = cts(l.valeur), fin0 = cts(l.amortFin), dot0 = cts(l.dotation);
  if (v == null || fin0 == null || dot0 == null || !(l.duree > 0) || !DATE.test(String(l.debut || ''))) return { ok: false, raison: `ligne ${l.numero || '?'} illisible`, annees: [], fin: null };
  if (fin0 > v || fin0 < 0 || dot0 > fin0) return { ok: false, raison: `ligne ${l.numero || '?'} : amortissements lus incohérents avec la valeur`, annees: [], fin: null };
  if (fin0 === v && dot0 === 0) return { ok: true, finiAvant: true, annees: [{ an: anTableau, dotation: 0, cumul: fin0, vnc: 0 }], fin: null };
  const annees = [{ an: anTableau, dotation: dot0, cumul: fin0, vnc: v - fin0 }];
  let cumul = fin0, an = anTableau;
  while (cumul < v && an < anTableau + 200) {
    an += 1;
    const p = prorata(l.debut, an); if (!p) continue;
    const d = Math.min(/** @type {number} */ (dotationTheorique(l, an)), v - cumul);
    cumul += d; annees.push({ an, dotation: d, cumul, vnc: v - cumul });
  }
  const derniere = annees.filter((x) => x.dotation > 0).pop();
  return { ok: true, finiAvant: false, annees, fin: cumul >= v && derniere ? derniere.an : null };
}

/**
 * Plan d'un appartement : composants (lignes du tableau), terrain, et totaux par année. @param {any} I config immobilisations
 * @param {string} bienId @param {any[]} biens config LMNP.biens
 */
export function planBien(I, bienId, biens = []) {
  if (!I || !Array.isArray(I.lignes) || !DATE.test(String(I.au || ''))) return null;
  const anT = Number(String(I.au).slice(0, 4)), b = (biens || []).find((x) => x.id === bienId) || null;
  const lignes = I.lignes.filter((l) => l.bien === bienId);
  if (!lignes.length) return { bien: bienId, nom: b ? b.nomCourt || b.nom : bienId, anTableau: anT, composants: [], annees: [], erreurs: [`aucune immobilisation au tableau du cabinet pour ce bien`] };
  const erreurs = [], composants = [];
  for (const l of lignes) {
    const p = planLigne(l, anT);
    if (!p.ok) { erreurs.push(/** @type {string} */ (p.raison)); continue; }
    composants.push({ numero: l.numero, compte: l.compte, nature: l.nature, designation: l.designation, debut: l.debut, valeur: cts(l.valeur), duree: l.duree,
      amortFin: cts(l.amortFin), annuite: annuite(l), finAmortissement: p.fin, finiAvant: !!p.finiAvant, annees: p.annees });
  }
  const parAn = new Map();
  for (const c of composants) for (const a of c.annees) {
    const x = parAn.get(a.an) || { an: a.an, dotation: 0, cumul: 0, vnc: 0 };
    x.dotation += a.dotation; parAn.set(a.an, x);
  }
  const valeur = composants.reduce((s, c) => s + /** @type {number} */ (c.valeur), 0);
  const annees = [...parAn.values()].sort((x, y) => x.an - y.an);
  let cumul = composants.reduce((s, c) => s + /** @type {number} */ (c.amortFin), 0) - (annees[0] ? annees[0].dotation : 0);
  for (const a of annees) { cumul += a.dotation; a.cumul = cumul; a.vnc = valeur - cumul; }
  const terrain = (I.terrains || []).filter((t) => t.bien === bienId).reduce((s, t) => s + (cts(t.valeur) || 0), 0);
  const nat = (/** @type {string} */ n) => composants.filter((c) => c.nature === n).reduce((s, c) => s + /** @type {number} */ (c.valeur), 0);
  return { bien: bienId, nom: b ? b.nomCourt || b.nom : bienId, anTableau: anT, terrain, valeur, parNature: { construction: nat('construction'), agencements: nat('agencements'), mobilier: nat('mobilier') },
    composants, annees: annees.filter((a) => a.dotation > 0 || a.an === anT), erreurs, source: I.source || null };
}

const col = (/** @type {any} */ v, /** @type {number} */ n, droite = false) => { const s = String(v ?? '').slice(0, n); return droite ? s.padStart(n) : s.padEnd(n); };
const dfr = (/** @type {string} */ d) => String(d || '').split('-').reverse().join('/');
const NAT = { construction: 'Construction', agencements: 'Agencements', mobilier: 'Mobilier' };

/** Lignes du PDF (pur, testé). @param {any} P planBien @param {string} le date du jour (AAAA-MM-JJ) */
export function lignesPlan(P, le) {
  const l = [`PLAN D’AMORTISSEMENT : ${P.nom}`, `Fait le ${dfr(le)} par Mon QG. Montants en euros. Mode linéaire.`, ''];
  const src = P.source ? `${String(P.source.fichier || '').split('/').pop()} (${P.source.page || ''})` : 'tableau du cabinet';
  l.push(`Source : ${src}, état au 31/12/${P.anTableau}. Années suivantes calculées : annuité = valeur / durée,`, '  1re année au prorata des jours (année de 360 jours), dernière année = reste.', '');
  if (P.erreurs.length) l.push('À vérifier :', ...P.erreurs.map((/** @type {string} */ e) => `  - ${e}`), '');
  l.push('1. Ce qui est amorti', `${col('Terrain (jamais amorti)', 40)} ${col(euros(P.terrain), 14, true)}`);
  for (const k of ['construction', 'agencements', 'mobilier']) l.push(`${col(NAT[/** @type {'construction'} */ (k)], 40)} ${col(euros(P.parNature[k]), 14, true)}`);
  l.push(`${col('Total amortissable', 40)} ${col(euros(P.valeur), 14, true)}`, '');
  l.push('2. Plan par année', `${col('Année', 6)} ${col('Dotation', 14, true)} ${col('Cumul', 14, true)} ${col('Reste à amortir', 16, true)}`);
  for (const a of P.annees) l.push(`${col(a.an + (a.an === P.anTableau ? '*' : ''), 6)} ${col(euros(a.dotation), 14, true)} ${col(euros(a.cumul), 14, true)} ${col(euros(a.vnc), 16, true)}`);
  l.push(`* ${P.anTableau} : dotation et cumul lus sur le tableau du cabinet.`, '');
  l.push('3. Détail par composant', `${col('N°', 7)} ${col('Désignation', 30)} ${col('Début', 10)} ${col('Valeur', 12, true)} ${col('Durée', 5, true)} ${col('Annuité', 11, true)} ${col('Fin', 5, true)}`);
  for (const c of P.composants) l.push(`${col(c.numero, 7)} ${col(c.designation, 30)} ${col(dfr(c.debut), 10)} ${col(euros(c.valeur), 12, true)} ${col(c.duree + ' a', 5, true)} ${col(euros(c.annuite), 11, true)} ${col(c.finiAvant ? `< ${P.anTableau}` : c.finAmortissement ?? '?', 5, true)}`);
  l.push(`Fin « < ${P.anTableau} » : composant déjà fini avant ${P.anTableau} (tableau du cabinet). Années après ${P.anTableau} : calculées.`);
  l.push('', `Achats à amortir après le 31/12/${P.anTableau} : pas encore dans ce plan (registre de l’année, puis tableau du cabinet).`);
  l.push('Amortissement comptable : la part qui baisse l’impôt suit l’article 39 C (jamais de déficit créé ; le reste est reporté).');
  return l;
}

/** PDF du plan (Buffer). @param {any} P @param {string} le */
export function pdfPlan(P, le) { return pdfDepuisLignes(lignesPlan(P, le)); }

/**
 * Résumé pour l'écran Bilan comptable : une ligne par appartement qui a des immobilisations, avec le lien du PDF.
 * @param {any} I config immobilisations @param {any[]} biens @returns {null|{ au: string, lignes: any[], erreurs: string[] }}
 */
export function resumePlans(I, biens = []) {
  if (!I || !Array.isArray(I.lignes)) return null;
  const lignes = [], erreurs = [];
  for (const b of biens || []) {
    const P = planBien(I, b.id, biens);
    if (!P || !P.composants.length) continue;
    const a0 = P.annees.find((a) => a.an === P.anTableau);
    const fins = P.composants.map((c) => c.finAmortissement).filter((x) => x != null);
    erreurs.push(...P.erreurs.map((/** @type {string} */ e) => `${P.nom} : ${e}`));
    lignes.push({ bien: b.id, nom: P.nom, terrain: P.terrain, valeur: P.valeur, cumul: a0 ? a0.cumul : null, vnc: a0 ? a0.vnc : null,
      finMobilier: (() => { const m = P.composants.filter((c) => c.nature === 'mobilier'); if (!m.length) return null;
        const f = Math.max(0, ...m.map((c) => c.finAmortissement || 0)); return f || (m.every((c) => c.finiAvant) ? `avant ${P.anTableau}` : null); })(),
      fin: fins.length ? Math.max(...fins) : null, lien: `/api/compta-etat?s=lmnp&vue=piece&doc=planamort&bien=${encodeURIComponent(b.id)}` });
  }
  return { au: I.au, lignes, erreurs };
}
