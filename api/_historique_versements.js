// Historique annuel des versements d'une plateforme (Airbnb, Booking, Abritel, Cleerz), relu dans le fichier (07/12/2026, COL12).
// Avant : le simple rangement du fichier dans le bien du compte classait toutes les entrées de la plateforme, sans le relire.
// Ici : texte du fichier (texteDe de api/_compta.js : PDF, CSV, tableur) → versements { date, centimes } et total.
// Règles (jamais un montant deviné ; au moindre doute le fichier entier est « non lu ») :
// - CSV (« ; », « , » ou tabulation) : colonne de date (date de versement, payout date, sinon « Date ») et colonne du montant
//   versé (Versé, Paid Out, Montant du versement, Payout amount…) ; colonne « Type » : versement (payout, versement, virement)
//   = versement ; frais, réservation, commission, remboursement… = jamais un versement ; autre type avec un montant = non lu ;
//   colonne devise autre que EUR = non lu ;
// - texte (PDF, tableur) : une ligne datée avec un montant ne compte que si elle porte un mot de versement (versé, versement,
//   payout, virement) et aucun mot de frais/réservation/commission/remboursement ; ligne de frais… = ignorée ; ligne datée avec
//   un montant sans l'un ni l'autre, ou avec les deux = non lu (opération qu'on ne sait pas lire) ; ligne de versement à
//   plusieurs dates ou montants, sans montant, ou en autre devise = non lu ;
// - montant « 1 234,56 », « 1,234.56 », « 1234.56 € », « 450 » ; « (18,00) » ou « -18,00 » = négatif (versement négatif = non
//   lu) ; « 1,234 » ou « 1.234 » seul (milliers ou décimales ?) = illisible ;
// - dates : aaaa-mm-jj, « 12 mars 2026 », ou jj/mm / mm/jj seulement si le fichier le prouve (un nombre > 12 en 1re ou 2e place,
//   ou jour = mois partout) ; sans preuve = non lu, même avec des en-têtes français (relecture du 07/12) ;
// - ligne qui porte le mot « total » (n'importe où, ex. « Montant total versé au 31/12/2026 : 450,00 ») : total annoncé, jamais
//   un versement ; différent de la somme des versements lus = non lu ;
// - aucun versement lu = non lu. Pur (tests/col12-historique-versements.test.js).

const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const MOIS = { janv: 1, janvier: 1, jan: 1, fevr: 2, fevrier: 2, fev: 2, feb: 2, mars: 3, mar: 3, avr: 4, avril: 4, apr: 4, mai: 5, may: 5, juin: 6, jun: 6, juil: 7, juillet: 7, jul: 7, aout: 8, aug: 8, sept: 9, septembre: 9, sep: 9, oct: 10, octobre: 10, nov: 11, novembre: 11, dec: 12, decembre: 12 };
const p2 = (n) => String(n).padStart(2, '0');
const valide = (a, m, j) => m >= 1 && m <= 12 && j >= 1 && j <= new Date(Date.UTC(a, m, 0)).getUTCDate();
const iso = (a, m, j) => (valide(a, m, j) ? `${a}-${p2(m)}-${p2(j)}` : null);
const MOT_VERSEMENT = /\bverse(e|s|es)?\b|versement|payout|paid out|virement|transfer/;
const MOT_AUTRE = /frais|reservation|commission|rembours|annulation|ajustement|refund|\bfees?\b|taxe|\btax\b|cancel|adjust|resolution/;
const AUTRE_DEVISE = /\b(usd|gbp|chf|cad|aud|jpy)\b|\$|£/;
const TOTAL = /\btotal\b/;

// Montant → centimes (signé), ou null s'il ne se lit pas sans deviner
export function montantVerse(v) {
  let t = String(v ?? '').replace(/[\s  ]/g, '').replace(/€|eur$|^eur/gi, '').replace(/−/g, '-');
  if (!t) return null;
  const neg = /^-|^\(.*\)$|^\(-/.test(t);
  t = t.replace(/^\(|\)$/g, '').replace(/^[-+]/, '');
  if (!/^\d[\d.,]*$/.test(t)) return null;
  const v1 = t.lastIndexOf(','), p1 = t.lastIndexOf('.');
  let ent, dec = '';
  if (v1 >= 0 && p1 >= 0) { // « 1.234,56 » ou « 1,234.56 » : le dernier signe est la virgule décimale, l'autre sépare les milliers
    const s = v1 > p1 ? ',' : '.', autre = s === ',' ? '.' : ',', i = t.lastIndexOf(s);
    ent = t.slice(0, i); dec = t.slice(i + 1);
    if (!new RegExp(`^\\d{1,3}(\\${autre}\\d{3})+$`).test(ent) || !/^\d{1,2}$/.test(dec)) return null;
    ent = ent.split(autre).join('');
  } else if (v1 >= 0 || p1 >= 0) {
    const s = v1 >= 0 ? ',' : '.', parts = t.split(s);
    if (parts.length === 2 && /^\d{1,2}$/.test(parts[1])) { ent = parts[0]; dec = parts[1]; }
    else return null; // « 1,234 », « 1.234.567 » : milliers ou décimales ? jamais deviné
  } else ent = t;
  if (!/^\d+$/.test(ent) || !/^\d{0,2}$/.test(dec)) return null;
  const c = Number(ent) * 100 + Number((dec + '00').slice(0, 2));
  return neg ? -c : c;
}

// Dates d'un texte aplati → { dates: [{ iso } | { a, x, y }], reste: texte sans les dates }
function datesDe(s) {
  const dates = [];
  let reste = String(s);
  reste = reste.replace(/\b(20\d\d)-(\d\d)-(\d\d)\b/g, (_, a, m, j) => { dates.push({ iso: iso(+a, +m, +j) }); return ' '; });
  reste = reste.replace(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d)\b/g, (_, x, y, a) => { dates.push({ a: +a, x: +x, y: +y }); return ' '; });
  reste = reste.replace(/\b(\d{1,2})(?:er)? ([a-z]{3,9})\.? (20\d\d)\b/g, (t, j, m, a) => { if (!MOIS[m]) return t; dates.push({ iso: iso(+a, MOIS[m], +j) }); return ' '; });
  return { dates, reste };
}
const resoudre = (d, ordre) => (d.iso !== undefined ? d.iso : ordre === 'mj' ? iso(d.a, d.x, d.y) : iso(d.a, d.y, d.x));
// ordre des dates à barres, d'après les seules preuves du fichier : 'jm', 'mj', ou null (rien ne permet de trancher)
function ordreDe(dates) {
  const barres = dates.filter((d) => d.iso === undefined);
  if (!barres.length) return 'jm';
  const jm = barres.some((d) => d.x > 12), mj = barres.some((d) => d.y > 12);
  if (jm && !mj) return 'jm';
  if (mj && !jm) return 'mj';
  if (!jm && !mj && barres.every((d) => d.x === d.y)) return 'jm';
  return null;
}

// Montants d'un texte aplati sans ses dates → [centimes signés | null] ; une année seule (2026, sans € ni décimales) est ignorée
const JETON = /(?<![\w.,])(\(\s*)?([-+−]\s?)?((?:\d{1,3}(?:[   ]\d{3})+|\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d{1,2})?)(\s*\))?(?!\w|[.,]\d)(\s?(?:€|eur\b))?/g;
function montantsDe(reste) {
  const out = [];
  for (const m of reste.matchAll(JETON)) {
    if (/^(19|20)\d\d$/.test(m[3]) && !m[5] && !m[1] && !m[2]) continue;
    const v = montantVerse(m[3]);
    out.push(v == null ? null : (m[1] && m[4]) || m[2] ? -Math.abs(v) : v);
  }
  return out;
}

/** @returns {{ versements: { date: string, centimes: number }[], total: number, totalAnnonce: number|null, source: string } | { erreur: string }} */
const fin = (versements, totaux, source) => {
  if (!versements.length) return { erreur: 'aucun versement lu dans le fichier' };
  if (new Set(totaux).size > 1) return { erreur: 'plusieurs totaux annoncés différents' };
  const somme = versements.reduce((t, v) => t + v.centimes, 0), total = totaux.length ? totaux[0] : null;
  if (total != null && total !== somme) return { erreur: `total annoncé (${(total / 100).toFixed(2)} €) différent de la somme des versements lus (${(somme / 100).toFixed(2)} €)` };
  return { versements, total: somme, totalAnnonce: total, source };
};
/** @returns {{ versements: { date: string, centimes: number }[] } | { erreur: string }} */
const dater = (rangs, toutes) => {
  const ordre = ordreDe(toutes);
  if (!ordre) return { erreur: 'dates jj/mm ou mm/jj : aucune date du fichier ne permet de trancher (jour et mois ≤ 12 partout)' };
  const versements = [];
  for (const r of rangs) { const date = resoudre(r.d, ordre); if (!date) return { erreur: `ligne ${r.k + 1} : date du versement illisible` }; versements.push({ date, centimes: r.m }); }
  return { versements };
};

function separateur(ligne) {
  /** @param {string} c */
  const n = (c) => ligne.split(c).length - 1;
  const c = [';', '\t', ','].sort((a, b) => n(b) - n(a))[0];
  return n(c) >= 1 ? c : null;
}
function cellules(ligne, sep) {
  const out = []; let cel = '', g = false;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i];
    if (g) { if (c === '"' && ligne[i + 1] === '"') { cel += '"'; i++; } else if (c === '"') g = false; else cel += c; continue; }
    if (c === '"') g = true; else if (c === sep) { out.push(cel.trim()); cel = ''; } else cel += c;
  }
  out.push(cel.trim());
  return out;
}

const COL_DATE_VERS = /^(date (du |de )?(versement|virement|paiement)|payout date|date of payout|paid out date|date versee?)$/;
const COL_MONTANT = /^(versee?s?|paid out|payout|montant (du |net )?(versement|verse|vire)|payout amount|amount paid out|montant net verse|net verse)$/;
const COL_DEVISE = /^(devise|currency|monnaie)$/;

function lireCSV(lignes, sep) {
  const tete = cellules(lignes[0], sep).map(plat);
  const iMontant = tete.findIndex((h) => COL_MONTANT.test(h));
  let iDate = tete.findIndex((h) => COL_DATE_VERS.test(h));
  if (iDate < 0) iDate = tete.findIndex((h) => h === 'date');
  if (iMontant < 0 || iDate < 0) return { erreur: 'colonnes de date et de montant versé introuvables' };
  const iType = tete.findIndex((h) => h === 'type'), iDevise = tete.findIndex((h) => COL_DEVISE.test(h));
  const rangs = [], totaux = [], toutes = [];
  for (let k = 1; k < lignes.length; k++) {
    const c = cellules(lignes[k], sep);
    if (c.every((x) => !x)) continue;
    toutes.push(...datesDe(plat(c[iDate] || '')).dates);
    if (c.some((x) => TOTAL.test(plat(x)))) { const t = montantVerse(c[iMontant]); if (t == null) return { erreur: `ligne ${k + 1} : total illisible` }; totaux.push(t); continue; }
    const montant = String(c[iMontant] || '').trim();
    if (iType >= 0) {
      const t = plat(c[iType]), v = MOT_VERSEMENT.test(t), a = MOT_AUTRE.test(t);
      if (a && !v) continue; // frais, réservation, commission, remboursement : jamais un versement
      if (!(v && !a)) { if (montant) return { erreur: `ligne ${k + 1} : type « ${c[iType]} » inconnu avec un montant versé` }; continue; }
    } else if (!montant) continue;
    if (iDevise >= 0 && !/^(eur|€|euro|euros)$/.test(plat(c[iDevise]))) return { erreur: `ligne ${k + 1} : devise « ${c[iDevise]} » (seul l'euro se lit)` };
    if (AUTRE_DEVISE.test(plat(montant))) return { erreur: `ligne ${k + 1} : montant en autre devise` };
    const d = datesDe(plat(c[iDate] || '')).dates, m = montantVerse(montant);
    if (d.length !== 1) return { erreur: `ligne ${k + 1} : date du versement illisible` };
    if (m == null || m <= 0) return { erreur: `ligne ${k + 1} : montant du versement illisible ou négatif` };
    rangs.push({ d: d[0], m, k });
  }
  const r = dater(rangs, toutes);
  return 'erreur' in r ? r : fin(r.versements, totaux, 'csv');
}

function lireTexte(lignes) {
  const rangs = [], totaux = [], toutes = [];
  for (let k = 0; k < lignes.length; k++) {
    const s = plat(lignes[k]), { dates, reste } = datesDe(s), ms = montantsDe(reste);
    toutes.push(...dates);
    if (TOTAL.test(s)) { if (ms.length === 1 && ms[0] != null) { totaux.push(ms[0]); continue; } if (!ms.length) continue; return { erreur: `ligne ${k + 1} : total illisible` }; }
    const v = MOT_VERSEMENT.test(s), a = MOT_AUTRE.test(s);
    if (!dates.length) { if (v && !a && ms.length) return { erreur: `ligne ${k + 1} : versement sans date` }; continue; }
    if (!ms.length) continue; // date sans montant (en-tête « édité le … ») : pas une opération ; montant illisible = jeton null, refusé plus bas
    if (a && !v) continue; // frais, réservation, commission, remboursement : jamais un versement
    if (!v || a) return { erreur: `ligne ${k + 1} : opération datée qu'on ne sait pas classer (ni seulement versement, ni seulement frais ou réservation)` };
    if (AUTRE_DEVISE.test(s)) return { erreur: `ligne ${k + 1} : versement en autre devise` };
    if (dates.length > 1 || ms.length > 1) return { erreur: `ligne ${k + 1} : plusieurs dates ou montants sur la ligne, versement impossible à isoler sans deviner` };
    if (ms[0] == null || ms[0] <= 0) return { erreur: `ligne ${k + 1} : montant du versement illisible ou négatif` };
    rangs.push({ d: dates[0], m: ms[0], k });
  }
  const r = dater(rangs, toutes);
  return 'erreur' in r ? r : fin(r.versements, totaux, 'texte');
}

/**
 * @param {string|null|undefined} texte texte du fichier (texteDe) ; absent = non lu
 * @returns {{ versements: { date: string, centimes: number }[], total: number, totalAnnonce: number|null, source: string } | { erreur: string }}
 */
export function lireHistoriqueVersements(texte) {
  if (texte == null || !String(texte).trim()) return { erreur: 'fichier vide ou non lu' };
  const lignes = String(texte).replace(/^﻿/, '').split(/\r?\n/).filter((l) => !/^=== (Page|Feuille) /.test(l)).filter((l) => l.trim());
  if (!lignes.length) return { erreur: 'fichier vide' };
  const sep = separateur(lignes[0]);
  if (sep) { const tete = cellules(lignes[0], sep).map(plat); if (tete.some((h) => COL_MONTANT.test(h)) && tete.some((h) => h === 'date' || COL_DATE_VERS.test(h))) return lireCSV(lignes, sep); }
  return lireTexte(lignes);
}

/**
 * Appariement complet (relecture du 07/12) : le plus de paires possibles, à égalité le plus petit total d'écarts (coût), par
 * chemins augmentants les moins chers (graphe biparti petit : entrées d'une plateforme × versements d'un historique).
 * @param {number} n entrées @param {number} m versements @param {{ i: number, j: number, c: number }[]} aretes
 * @returns {{ pairL: number[], taille: number, cout: number }}
 */
export function apparier(n, m, aretes) {
  const pairL = Array(n).fill(-1), pairR = Array(m).fill(-1), coutDe = new Map(aretes.map((a) => [`${a.i}|${a.j}`, a.c]));
  let taille = 0, cout = 0;
  for (;;) {
    const dL = Array(n).fill(Infinity), dR = Array(m).fill(Infinity), viaR = Array(m).fill(-1), viaL = Array(n).fill(-1);
    for (let i = 0; i < n; i++) if (pairL[i] < 0) dL[i] = 0;
    for (let tour = 0; tour <= n + m; tour++) {
      let change = false;
      for (const { i, j, c } of aretes) if (pairL[i] !== j && dL[i] + c < dR[j]) { dR[j] = dL[i] + c; viaR[j] = i; change = true; }
      for (let j = 0; j < m; j++) { const i = pairR[j]; if (i >= 0 && dR[j] - /** @type {number} */ (coutDe.get(`${i}|${j}`)) < dL[i]) { dL[i] = dR[j] - /** @type {number} */ (coutDe.get(`${i}|${j}`)); viaL[i] = j; change = true; } }
      if (!change) break;
    }
    let fin = -1;
    for (let j = 0; j < m; j++) if (pairR[j] < 0 && dR[j] < Infinity && (fin < 0 || dR[j] < dR[fin])) fin = j;
    if (fin < 0) break;
    cout += dR[fin]; taille++;
    for (let j = fin; ;) { const i = viaR[j], avant = viaL[i]; pairL[i] = j; pairR[j] = i; if (avant < 0) break; j = avant; }
  }
  return { pairL, taille, cout };
}

/**
 * Paires sûres : celles que tout appariement maximal de coût minimal garde. Une entrée appariée autrement dans un autre
 * appariement optimal est « ambiguë » (jamais classée : question).
 * @returns {{ sures: Map<number, number>, ambigues: Set<number> }}
 */
export function pairesSures(n, m, aretes) {
  const ref = apparier(n, m, aretes), sures = new Map(), ambigues = new Set();
  ref.pairL.forEach((j, i) => {
    if (j < 0) return;
    const autre = apparier(n, m, aretes.filter((a) => !(a.i === i && a.j === j)));
    if (autre.taille === ref.taille && autre.cout === ref.cout) ambigues.add(i); else sures.set(i, j);
  });
  return { sures, ambigues };
}
