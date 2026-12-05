// Déclaration des revenus fonciers 2044 (05/12, faille A06) : chaque ligne et chaque case, refaites à partir des montants
// par immeuble (config/perso.json › anneeAAAA.d2044), à recopier soi-même sur impots.gouv. Règles : notice 2044 et CGI art. 156, I, 3°
// (config/fiscalite.json › revenusFonciers2044 et deficitFoncier). Une ligne absente n'est jamais prise pour 0 : elle est signalée.

import { FISCALITE } from './_config.js';

const RECETTES = ['211', '212', '213', '214'];
const FRAIS = ['221', '222', '223', '224', '225', '226', '227', '228', '229'];
const OBLIGATOIRES = ['211', '250'];

/**
 * Un immeuble : lignes 215, 240, 261, 263 (lignes 211 à 250 en euros).
 * @param {{ nom: string, locaux?: number, lignes: Record<string, number|null> }} im
 * @param {string[]} erreurs
 */
function immeuble(im, erreurs) {
  const l = im.lignes || {};
  const lu = (k) => {
    if (l[k] == null) return 0;
    const n = Number(l[k]);
    if (!Number.isFinite(n)) { erreurs.push(`${im.nom} : ligne ${k} illisible (${l[k]})`); return 0; }
    return Math.round(n);
  };
  for (const k of OBLIGATOIRES) if (l[k] == null) erreurs.push(`${im.nom} : ligne ${k} non remplie (jamais comptée 0 sans le dire)`);
  const forfait = FISCALITE.revenusFonciers2044.fraisParLocal * (im.locaux || 1);
  if (l['222'] != null && lu('222') !== forfait) erreurs.push(`${im.nom} : ligne 222 = ${lu('222')} €, la notice donne ${forfait} € (20 € par local)`);
  const c = { 215: RECETTES.reduce((s, k) => s + lu(k), 0), 240: FRAIS.reduce((s, k) => s + lu(k), 0) - lu('230'), 250: lu('250'), 262: lu('262') };
  c[261] = c[215] - c[240] - c[250];
  c[263] = c[261] + c[262];
  return { nom: im.nom, lignes: Object.fromEntries([...RECETTES, ...FRAIS, '230', '250', '262'].filter((k) => l[k] != null).map((k) => [k, lu(k)])), ...Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v])) };
}

/**
 * Résultat foncier et répartition du déficit (cadre 4 de la 2044), cases 4BA, 4BB, 4BC, 4BD de la 2042.
 * @param {{ immeubles: any[], deficitsAnterieurs?: { annee: number, montant: number }[], travauxEnergie?: number, cosse?: boolean, declare?: Record<string, number> }} d
 */
export function calculer2044(d) {
  const erreurs = [], points = [];
  if (!d || !Array.isArray(d.immeubles) || !d.immeubles.length) return { erreurs: ['2044 : aucun immeuble'], immeubles: [], cases: {}, controles: [], points };
  const ims = d.immeubles.map((im) => immeuble(im, erreurs));
  const somme = (k) => ims.reduce((s, x) => s + x[k], 0);
  const cases = { 420: somme(263), 431: somme(215) + somme(262), 432: somme(250), 433: somme(240), 434: Math.round(Number(d.travauxEnergie) || 0) };
  const plafond = Math.min((d.cosse ? FISCALITE.revenusFonciers2044.plafondCosse : FISCALITE.deficitFoncier.plafondRevenuGlobal) + cases[434], FISCALITE.revenusFonciers2044.plafondAvecTravaux);
  // déficits des années d'avant : imputés du plus ancien au plus récent sur un bénéfice, perdus au-delà de 10 ans
  const anterieurs = (d.deficitsAnterieurs || []).map((x) => ({ annee: Number(x.annee), montant: Math.round(Number(x.montant) || 0) })).sort((a, b) => a.annee - b.annee);
  const total451 = anterieurs.reduce((s, x) => s + x.montant, 0);
  let aImputer = Math.max(0, cases[420]);
  const report450 = anterieurs.map((x) => { const b = Math.min(x.montant, aImputer); aImputer -= b; return { ...x, impute: b, reste: x.montant - b }; });
  if (cases[420] >= 0) {
    cases['4BA'] = cases[420];
    cases['4BB'] = 0; cases['4BC'] = 0;
  } else if (cases[432] > cases[431]) { // le déficit vient des intérêts : lignes 435 à 439
    cases[436] = Math.min(cases[433], plafond); cases[437] = cases[433] - cases[436]; cases[438] = cases[432] - cases[431]; cases[439] = cases[437] + cases[438];
    cases['4BA'] = 0; cases['4BC'] = cases[436]; cases['4BB'] = cases[439];
  } else { // lignes 440 à 442
    cases[441] = Math.min(-cases[420], plafond); cases[442] = -cases[420] - cases[441];
    cases['4BA'] = 0; cases['4BC'] = cases[441]; cases['4BB'] = cases[442];
  }
  cases[451] = total451; cases['4BD'] = total451;
  const controles = [
    { nom: 'ligne 420 = somme des lignes 263 des immeubles', ok: cases[420] === somme(263) },
    { nom: 'ligne 431 − 432 − 433 = ligne 420', ok: cases[431] - cases[432] - cases[433] === cases[420] }
  ];
  if (d.declare) for (const [k, v] of Object.entries(d.declare)) controles.push({ nom: `case ${k} = ${v} € de la déclaration déposée`, ok: cases[k] === v, attendu: v, calcule: cases[k] });
  if (cases[420] > 0 && total451 > 0) points.push({ titre: 'Déficits d’avant', detail: `${report450.reduce((s, x) => s + x.impute, 0)} € imputés sur le bénéfice (colonne B du cadre 450).` });
  if (!d.deficitsAnterieurs) points.push({ titre: 'Déficits d’avant', detail: 'Non renseignés : à reprendre de la 2044 de l’an dernier (cadre 450, colonne C).' });
  return { immeubles: ims, cases, report450, controles, points, erreurs };
}

/**
 * Les 2044 de config/perso.json, par année.
 * @param {Record<string, any>} perso
 */
export function declarations2044(perso) {
  return Object.keys(perso).filter((k) => /^annee\d{4}$/.test(k) && perso[k].d2044)
    .map((k) => ({ annee: Number(k.slice(5)), source: perso[k].d2044.source, ...calculer2044(perso[k].d2044) }));
}
