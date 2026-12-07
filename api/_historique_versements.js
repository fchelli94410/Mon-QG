// Historique annuel des versements d'une plateforme (Airbnb, Booking, Abritel, Cleerz), relu dans le fichier (07/12/2026, COL12).
// Avant : le simple rangement du fichier dans le bien du compte classait toutes les entrées de la plateforme, sans le relire.
// Ici : texte du fichier (texteDe de api/_compta.js : PDF, CSV, tableur) → versements { date, centimes } et total.
// Règles (jamais un montant deviné) :
// - CSV (« ; », « , » ou tabulation) : colonne de date (date de versement, payout date, sinon « Date ») et colonne du montant
//   versé (Versé, Paid Out, Montant du versement, Payout amount…) ; colonne « Type » : seules les lignes de versement
//   (payout, versement, virement) ; ligne de versement dont la date ou le montant ne se lit pas = fichier non lu ;
// - texte (PDF, tableur) : une ligne = un versement seulement si elle porte une seule date et un seul montant (au centime) ;
//   ligne de versement à plusieurs montants (brut, commission, net) = fichier non lu (on ne choisit pas) ;
// - date jj/mm/aaaa (ou aaaa-mm-jj, ou « 12 mars 2026 ») ; en-têtes anglais (mm/jj possible) : format déduit des dates
//   (un jour > 12) ; toutes les dates ambiguës = fichier non lu ;
// - montant « 1 234,56 », « 1,234.56 », « 1234.56 € » ; « 1,234 » ou « 1.234 » seul (milliers ou décimales ?) = illisible ;
// - ligne « Total » : total annoncé ; différent de la somme des versements lus = fichier non lu ;
// - aucun versement lu = fichier non lu. Pur (tests/col12-historique-versements.test.js).

const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const MOIS = { janv: 1, janvier: 1, jan: 1, fevr: 2, fevrier: 2, fev: 2, feb: 2, mars: 3, mar: 3, avr: 4, avril: 4, apr: 4, mai: 5, may: 5, juin: 6, jun: 6, juil: 7, juillet: 7, jul: 7, aout: 8, aug: 8, sept: 9, septembre: 9, sep: 9, oct: 10, octobre: 10, nov: 11, novembre: 11, dec: 12, decembre: 12 };
const p2 = (n) => String(n).padStart(2, '0');
const valide = (a, m, j) => m >= 1 && m <= 12 && j >= 1 && j <= new Date(Date.UTC(a, m, 0)).getUTCDate();
const iso = (a, m, j) => (valide(a, m, j) ? `${a}-${p2(m)}-${p2(j)}` : null);

// Montant → centimes, ou null s'il ne se lit pas sans deviner
export function montantVerse(v) {
  let t = String(v ?? '').replace(/[\s  ]/g, '').replace(/€|eur$|^eur|\$|£/gi, '');
  if (!t) return null;
  const neg = /^-|^\(.*\)$/.test(t);
  t = t.replace(/^[-+]|^\(|\)$/g, '');
  if (!/^\d[\d.,]*$/.test(t)) return null;
  const v1 = t.lastIndexOf(','), p1 = t.lastIndexOf('.');
  let ent, dec = '';
  if (v1 >= 0 && p1 >= 0) { // « 1.234,56 » ou « 1,234.56 » : le dernier signe est la virgule décimale, l'autre sépare les milliers
    const s = v1 > p1 ? ',' : '.', autre = s === ',' ? '.' : ',', i = t.lastIndexOf(s);
    ent = t.slice(0, i); dec = t.slice(i + 1);
    if (!new RegExp(`^\\d{1,3}(\\${autre}\\d{3})+$`).test(ent) || !/^\d{1,2}$/.test(dec)) return null;
    ent = ent.split(autre).join('');
  }
  else if (v1 >= 0 || p1 >= 0) {
    const s = v1 >= 0 ? ',' : '.', parts = t.split(s);
    if (parts.length === 2 && /^\d{1,2}$/.test(parts[1])) { ent = parts[0]; dec = parts[1]; }
    else return null; // « 1,234 », « 1.234.567 » : milliers ou décimales ? jamais deviné
  } else ent = t;
  if (!/^\d+$/.test(ent) || !/^\d{0,2}$/.test(dec)) return null;
  const c = Number(ent) * 100 + Number((dec + '00').slice(0, 2));
  return neg ? -c : c;
}

// Dates trouvées dans un texte → [{ brut, a, x, y, iso? }] (x/y : les deux premiers nombres d'une date à barres)
function datesDe(s) {
  const out = [];
  for (const m of String(s).matchAll(/\b(20\d\d)-(\d\d)-(\d\d)\b/g)) out.push({ iso: iso(+m[1], +m[2], +m[3]) });
  for (const m of String(s).matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d)\b/g)) out.push({ a: +m[3], x: +m[1], y: +m[2] });
  for (const m of plat(s).matchAll(/\b(\d{1,2})(?:er)? ([a-z]{3,9})\.? (20\d\d)\b/g)) if (MOIS[m[2]]) out.push({ iso: iso(+m[3], MOIS[m[2]], +m[1]) });
  return out;
}
const resoudre = (d, ordre) => (d.iso !== undefined ? d.iso : ordre === 'mj' ? iso(d.a, d.x, d.y) : iso(d.a, d.y, d.x));
// ordre des dates à barres : 'jm' (jj/mm), 'mj' (mm/jj), ou null si rien ne permet de trancher
function ordreDe(dates, anglais) {
  const barres = dates.filter((d) => d.iso === undefined);
  if (!anglais || !barres.length) return 'jm';
  const jm = barres.some((d) => d.x > 12), mj = barres.some((d) => d.y > 12);
  if (jm && !mj) return 'jm';
  if (mj && !jm) return 'mj';
  if (barres.every((d) => d.x === d.y)) return 'jm';
  return null;
}

const MONTANTS = /(?:^|[\s(;€$])(-?\d{1,3}(?:[   .,]\d{3})*(?:[.,]\d{2})|-?\d+[.,]\d{2})(?=$|[\s);€$]|\s?eur)/gi;
const lu = (versements, total, source) => {
  if (!versements.length) return { erreur: 'aucun versement lu dans le fichier' };
  const somme = versements.reduce((t, v) => t + v.centimes, 0);
  if (total != null && total !== somme) return { erreur: `total annoncé (${(total / 100).toFixed(2)} €) différent de la somme des versements lus (${(somme / 100).toFixed(2)} €)` };
  return { versements, total: somme, totalAnnonce: total, source };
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
const VERSEMENT = /payout|versement|virement|transfer/;

function lireCSV(lignes, sep) {
  const tete = cellules(lignes[0], sep).map(plat);
  const iMontant = tete.findIndex((h) => COL_MONTANT.test(h));
  let iDate = tete.findIndex((h) => COL_DATE_VERS.test(h));
  if (iDate < 0) iDate = tete.findIndex((h) => h === 'date');
  if (iMontant < 0 || iDate < 0) return { erreur: 'colonnes de date et de montant versé introuvables' };
  const iType = tete.findIndex((h) => h === 'type');
  const anglais = /paid out|payout|amount|date of/.test(tete.join(' ')) && !/vers[e]|montant/.test(tete.join(' '));
  const rangs = [];
  let total = null;
  for (let k = 1; k < lignes.length; k++) {
    const c = cellules(lignes[k], sep);
    if (c.every((x) => !x)) continue;
    if (c.some((x) => /^total\b/i.test(plat(x)))) { const t = montantVerse(c[iMontant]); if (t == null) return { erreur: `ligne ${k + 1} : total illisible` }; total = t; continue; }
    if (iType >= 0 && !VERSEMENT.test(plat(c[iType]))) continue;
    if (iType < 0 && !c[iMontant] && !c[iDate]) continue;
    const d = datesDe(c[iDate] || ''), m = montantVerse(c[iMontant]);
    if (d.length !== 1 || m == null || m <= 0) return { erreur: `ligne ${k + 1} : ${d.length !== 1 ? 'date' : 'montant'} du versement illisible` };
    rangs.push({ d: d[0], m, k });
  }
  const ordre = ordreDe(rangs.map((r) => r.d), anglais);
  if (!ordre) return { erreur: 'dates ambiguës (jour et mois ≤ 12 partout) : format jj/mm ou mm/jj impossible à trancher' };
  const versements = [];
  for (const r of rangs) { const date = resoudre(r.d, ordre); if (!date) return { erreur: `ligne ${r.k + 1} : date du versement illisible` }; versements.push({ date, centimes: r.m }); }
  return lu(versements, total, 'csv');
}

function lireTexte(lignes) {
  const rangs = [];
  let total = null;
  const versementDoc = VERSEMENT.test(plat(lignes.join(' ')));
  if (!versementDoc) return { erreur: 'aucun mot « versement » ou « payout » dans le fichier' };
  for (let k = 0; k < lignes.length; k++) {
    const s = lignes[k], d = datesDe(s), ms = [...` ${s} `.matchAll(MONTANTS)].map((m) => montantVerse(m[1]));
    if (/^\s*total\b/i.test(plat(s))) { if (ms.length === 1 && ms[0] != null) { total = ms[0]; continue; } return { erreur: `ligne ${k + 1} : total illisible` }; }
    if (!d.length || !ms.length) continue;
    if (d.length > 1 || ms.length > 1) return { erreur: `ligne ${k + 1} : plusieurs dates ou montants sur la ligne, versement impossible à isoler sans deviner` };
    if (ms[0] == null || ms[0] <= 0) return { erreur: `ligne ${k + 1} : montant du versement illisible` };
    rangs.push({ d: d[0], m: ms[0], k });
  }
  const ordre = ordreDe(rangs.map((r) => r.d), /payout|paid out/.test(plat(lignes.join(' '))) && !/versement/.test(plat(lignes.join(' '))));
  if (!ordre) return { erreur: 'dates ambiguës : format jj/mm ou mm/jj impossible à trancher' };
  const versements = [];
  for (const r of rangs) { const date = resoudre(r.d, ordre); if (!date) return { erreur: `ligne ${r.k + 1} : date du versement illisible` }; versements.push({ date, centimes: r.m }); }
  return lu(versements, total, 'texte');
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
