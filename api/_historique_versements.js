// Historique annuel des versements d'une plateforme (Airbnb, Booking, Abritel, Cleerz), relu dans le fichier (07/12/2026, COL12).
// Avant : le simple rangement du fichier dans le bien du compte classait toutes les entrées de la plateforme, sans le relire.
// Ici : texte du fichier (texteDe de api/_compta.js : PDF, CSV, tableur) → versements { date, centimes } et total.
// Règles (jamais un montant deviné ; au moindre doute le fichier entier est « non lu ») — relectures 1 et 2 du 07/12 :
// - CSV (« ; », « , » ou tabulation) : colonne de date (date de versement, payout date, sinon « Date ») et colonne du montant
//   versé (Versé, Paid Out, Montant du versement, Payout amount…) ; colonne « Type » (sinon « Description ») : versement
//   (payout, versement, virement) = versement ; annulé, remboursé, refund = jamais ; frais, réservation, commission = jamais ;
//   versement + frais dans le même type = non lu ; autre type avec un montant = non lu ; sans type ni description, la colonne
//   Versé suffit ; devise autre que EUR = non lu ; ligne « total » : 1re cellule, date ou type qui commence par « total » ;
// - texte (PDF, tableur) : une ligne datée (ou une ligne sous une ligne qui ne porte qu'une date) ne compte que si elle porte
//   un mot de versement ; annulé, remboursé = ignorée ; frais, réservation, commission sans mot de versement = ignorée ; mot de
//   versement + frais = non lu ; ligne datée avec montant sans l'un ni l'autre = non lu ; ligne de versement : UN montant lu
//   en euros, positif, sinon non lu (montant illisible « x450,00 », négatif, signe incertain, autre devise, plusieurs
//   montants) ; « Versement 450,00 » sans date = non lu ;
// - ignorés comme montants : heure (10:32), pourcentage (3%), n°3, #A12, réf 123456, IBAN masqué, compte (« 3 nuits »,
//   « 12 versements ») et année seule sans euro ni décimales (2026) ;
// - montant « 1 234,56 », « 1,234.56 », « 1234.56 € », « 450 », « 300,00EUR », « EUR450.00 », « €450.00 » ; « (18,00) »,
//   « -18 », « –18 », « 18- » = négatif ; « CR » / « DB » = signe incertain (non lu) ; « 1,234 » ou « 1.234 » seul = illisible ;
// - dates : aaaa-mm-jj, « 12 mars 2026 », « Mar 15, 2026 », jj/mm/aa (20aa) ; jj/mm ou mm/jj seulement si le fichier le
//   prouve (un nombre > 12 en 1re ou 2e place) ; sans preuve = non lu, même avec des en-têtes français ;
// - ligne qui porte le mot « total » : total annoncé, jamais un versement ; différent de la somme des versements lus = non lu ;
// - aucun versement lu = non lu. Appariement des entrées aux versements : pairesSures (bas du fichier).
// Pur (tests/col12-historique-versements.test.js).

const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const MOIS = { janv: 1, janvier: 1, jan: 1, january: 1, fevr: 2, fevrier: 2, fev: 2, feb: 2, february: 2, mars: 3, mar: 3, march: 3, avr: 4, avril: 4, apr: 4, april: 4, mai: 5, may: 5, juin: 6, jun: 6, june: 6, juil: 7, juillet: 7, jul: 7, july: 7, aout: 8, aug: 8, august: 8, sept: 9, septembre: 9, sep: 9, september: 9, oct: 10, octobre: 10, october: 10, nov: 11, novembre: 11, november: 11, dec: 12, decembre: 12, december: 12 };
const p2 = (n) => String(n).padStart(2, '0');
const valide = (a, m, j) => m >= 1 && m <= 12 && j >= 1 && j <= new Date(Date.UTC(a, m, 0)).getUTCDate();
const iso = (a, m, j) => (valide(a, m, j) ? `${a}-${p2(m)}-${p2(j)}` : null);
const MOT_VERSEMENT = /\bverse(e|s|es)?\b|versement|payout|paid out|virement|transfer/;
const MOT_ANNULE = /annul|rembours|refund|cancel|reversal|contre-?passation/;
const MOT_AUTRE = /frais|reservation|commission|ajustement|\bfees?\b|taxe|\btax\b|adjust|resolution/;
const AUTRE_DEVISE = /\b(usd|gbp|chf|cad|aud|jpy)\b|\$|£/;
const TOTAL = /\btotal\b/;
const TIRET = /^[-–—−]$/;
const EN_TETE = /historique|releve|\bedite|genere|\bexport|periode|\bdu .* au\b/;

// Montant (une cellule ou un jeton) → centimes signés, ou null s'il ne se lit pas sans deviner
export function montantVerse(v) {
  let t = plat(v).replace(/[\s  ]/g, '').replace(/[–—−]/g, '-');
  if (!t) return null;
  if (/(cr|db)$/.test(t)) return null; // crédit / débit : signe incertain
  let neg = false;
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
  t = t.replace(/^(€|euros?|eur)/, '');
  if (/^-/.test(t)) { neg = true; t = t.slice(1); } else if (/^\+/.test(t)) t = t.slice(1);
  t = t.replace(/^(€|euros?|eur)/, '').replace(/(€|euros?|eur)$/, '');
  if (/-$/.test(t)) { if (neg) return null; neg = true; t = t.slice(0, -1); }
  t = t.replace(/(€|euros?|eur)$/, '');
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
  let reste = ` ${s} `;
  const mois = (m) => MOIS[String(m).replace(/\.$/, '')];
  reste = reste.replace(/(?<!\d)(20\d\d)-(\d\d)-(\d\d)(?!\d)/g, (_, a, m, j) => { dates.push({ iso: iso(+a, +m, +j) }); return ' '; });
  reste = reste.replace(/(?<![\d.,])(\d{1,2})([/.-])(\d{1,2})\2(20\d\d|\d\d)(?![\d.,]\d)/g, (_, x, _s, y, a) => { dates.push({ a: a.length === 2 ? 2000 + +a : +a, x: +x, y: +y }); return ' '; });
  reste = reste.replace(/\b(\d{1,2})(?:er)? ([a-z]{3,9}\.?) (20\d\d)\b/g, (t, j, m, a) => { if (!mois(m)) return t; dates.push({ iso: iso(+a, mois(m), +j) }); return ' '; });
  reste = reste.replace(/\b([a-z]{3,9}\.?) (\d{1,2}),? (20\d\d)\b/g, (t, m, j, a) => { if (!mois(m)) return t; dates.push({ iso: iso(+a, mois(m), +j) }); return ' '; });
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

// Bruit retiré avant de chercher les montants : heure, pourcentage, référence, IBAN masqué, compte (« 3 nuits »)
const BRUIT = [
  /(?<![\d.,])\d{1,2}[:h]\d{2}(?::\d{2})?(?![\d.,]\d)/g,
  /[-+]?\d+(?:[.,]\d+)?\s?%/g,
  /(?:\bn°|\bno\.?(?=\s*\d)|#|\bref\b\.?|\breference\b|\bcode\b|\bid\b)\s*:?\s*[a-z0-9-]+/g,
  /\b[a-z]{2}\d{2}(?:\s?[\d*x]{4}){2,}\b/g,
  /(?<![\d.,])\d+\s+(nuits?|nights?|versements?|payouts?|reservations?|personnes?|voyageurs?|guests?|jours?|days?|transactions?|lignes?|sejours?)\b/g
];
// Montants d'un texte aplati (sans ses dates) → { montants: (centimes | null)[], devise: autre devise vue }
/** @param {string} reste @param {{ annees?: string[] }} [o] */
function montantsDe(reste, { annees = [] } = {}) {
  let t = reste;
  for (const re of BRUIT) t = t.replace(re, ' ');
  // milliers séparés par des espaces : « 1 234,56 » → « 1234,56 »
  t = t.replace(/(?<![\d.,])(\d{1,3})((?:[   ]\d{3})+)(?![\d])/g, (_, a, b) => a + b.replace(/[   ]/g, ''));
  const morceaux = t.split(/\s+/).filter(Boolean).map((m) => m.replace(/^[:;]+|[:;!?]+$/g, '').replace(/,$/, ''));
  const montants = [];
  morceaux.forEach((m, k) => {
    if (!/\d/.test(m)) return;
    if (/^[(]?[-–—−+]?(€|eur|euros)?[-–—−]?[\d.,]+(€|eur|euros)?[-–—−]?[)]?$/.test(m)) {
      if (/^(19|20)\d\d$/.test(m) && morceaux[k + 1] !== '€' && !/^(eur|euros)$/.test(morceaux[k + 1] || '') && (annees.includes(m) || !annees.length)) return; // année seule
      let v = montantVerse(m);
      if (v != null && k > 0 && TIRET.test(morceaux[k - 1])) v = v > 0 ? -v : null; // « - 450,00 »
      const apres = (morceaux[k + 1] === '€' || /^(eur|euros)$/.test(morceaux[k + 1] || '')) ? morceaux[k + 2] : morceaux[k + 1];
      if (v != null && apres != null && (TIRET.test(apres) || /^(cr|db)$/.test(apres))) v = null; // « 450,00 € – », « 450,00 CR » : signe incertain
      montants.push(v);
      return;
    }
    if (AUTRE_DEVISE.test(m)) { montants.push(null); return; }
    if (/[a-z]/.test(m) && /\d[.,]\d{2}$|^\D+\d+([.,]\d{1,2})?$/.test(m)) montants.push(null); // « x450,00 » : montant collé à des lettres, illisible
    // sinon : code (hm123…) sans allure de montant, ignoré
  });
  return { montants, devise: AUTRE_DEVISE.test(t) };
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
const COL_DESCRIPTION = /^(description|details|detail|libelle|objet|nature|operation)$/;

function lireCSV(lignes, sep) {
  const tete = cellules(lignes[0], sep).map(plat);
  const iMontant = tete.findIndex((h) => COL_MONTANT.test(h));
  let iDate = tete.findIndex((h) => COL_DATE_VERS.test(h));
  if (iDate < 0) iDate = tete.findIndex((h) => h === 'date');
  if (iMontant < 0 || iDate < 0) return { erreur: 'colonnes de date et de montant versé introuvables' };
  const iType = tete.findIndex((h) => h === 'type'), iDevise = tete.findIndex((h) => COL_DEVISE.test(h)), iDesc = tete.findIndex((h) => COL_DESCRIPTION.test(h));
  const iGenre = iType >= 0 ? iType : iDesc;
  const rangs = [], totaux = [], toutes = [];
  for (let k = 1; k < lignes.length; k++) {
    const c = cellules(lignes[k], sep);
    if (c.every((x) => !x)) continue;
    toutes.push(...datesDe(plat(c[iDate] || '')).dates);
    const montant = String(c[iMontant] || '').trim();
    // relecture 2 : « total » seulement en 1re cellule, dans la date ou en tête du type (pas « Studio Total Confort »)
    if ([c[0], c[iDate], iType >= 0 ? c[iType] : ''].some((x) => /^total\b/.test(plat(x)))) { const t = montantVerse(montant); if (t == null) return { erreur: `ligne ${k + 1} : total illisible` }; totaux.push(t); continue; }
    if (iGenre >= 0 && plat(c[iGenre])) {
      const t = plat(c[iGenre]), v = MOT_VERSEMENT.test(t), a = MOT_AUTRE.test(t);
      if (MOT_ANNULE.test(t) || (a && !v)) continue; // annulé, remboursé, frais, réservation, commission : jamais un versement
      if (v && a) { if (montant) return { erreur: `ligne ${k + 1} : « ${c[iGenre]} » : versement et frais mêlés` }; continue; }
      if (!v) { if (montant && iType >= 0) return { erreur: `ligne ${k + 1} : type « ${c[iType]} » inconnu avec un montant versé` }; if (!montant) continue; }
    } else if (iType >= 0) { if (montant) return { erreur: `ligne ${k + 1} : type vide avec un montant versé` }; continue; }
    else if (!montant) continue;
    if (iDevise >= 0 && !/^(eur|€|euro|euros)$/.test(plat(c[iDevise]))) return { erreur: `ligne ${k + 1} : devise « ${c[iDevise]} » (seul l'euro se lit)` };
    if (AUTRE_DEVISE.test(plat(montant))) return { erreur: `ligne ${k + 1} : montant en autre devise` };
    const d = datesDe(plat(c[iDate] || '')).dates, m = montantVerse(montant);
    if (d.length !== 1) return { erreur: `ligne ${k + 1} : date du versement illisible` };
    if (m == null || m <= 0) return { erreur: `ligne ${k + 1} : montant du versement illisible, négatif ou de signe incertain` };
    rangs.push({ d: d[0], m, k });
  }
  const r = dater(rangs, toutes);
  return 'erreur' in r ? r : fin(r.versements, totaux, 'csv');
}

function lireTexte(lignes) {
  const rangs = [], totaux = [], toutes = [];
  let dateSeule = null; // ligne précédente qui ne porte qu'une date (PDF : date et opération sur deux lignes)
  for (let k = 0; k < lignes.length; k++) {
    const s = plat(lignes[k]), dd = datesDe(s);
    let { dates } = dd;
    toutes.push(...dates);
    const annees = dates.map((d) => String(d.iso !== undefined ? String(d.iso).slice(0, 4) : d.a));
    const { montants: ms, devise } = montantsDe(dd.reste, { annees });
    const mots = dd.reste.replace(/[^a-z]+/g, '');
    const precedente = dateSeule;
    dateSeule = dates.length === 1 && !mots && !ms.length ? { d: dates[0], k } : null;
    if (dateSeule) continue;
    if (TOTAL.test(s)) { if (ms.length === 1 && ms[0] != null) { totaux.push(ms[0]); continue; } if (!ms.length) continue; return { erreur: `ligne ${k + 1} : total illisible` }; }
    const v = MOT_VERSEMENT.test(s), a = MOT_AUTRE.test(s);
    if (!dates.length && precedente && v) dates = [precedente.d];
    if (MOT_ANNULE.test(s)) continue; // annulé, remboursé : jamais un versement
    if (!dates.length) { if (v && !a && ms.length) return { erreur: `ligne ${k + 1} : versement sans date` }; continue; }
    if (a && !v) continue; // frais, réservation, commission : jamais un versement
    if (!v) { if (ms.length) return { erreur: `ligne ${k + 1} : opération datée qu'on ne sait pas classer (aucun mot de versement)` }; continue; }
    if (a) return { erreur: `ligne ${k + 1} : versement et frais sur la même ligne, montant versé impossible à isoler sans deviner` };
    if (devise) return { erreur: `ligne ${k + 1} : versement en autre devise` };
    if (!ms.length) { if (EN_TETE.test(s)) continue; return { erreur: `ligne ${k + 1} : versement daté sans montant lisible` }; } // en-tête « Historique des versements, édité le … » : pas une opération
    if (dates.length > 1 || ms.length > 1) return { erreur: `ligne ${k + 1} : plusieurs dates ou montants sur la ligne, versement impossible à isoler sans deviner` };
    if (ms[0] == null || ms[0] <= 0) return { erreur: `ligne ${k + 1} : montant du versement illisible, négatif ou de signe incertain` };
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
 * Appariement d'entrées bancaires et de versements DE MÊME MONTANT (relecture 2 : temps quasi linéaire). Points triés par date ;
 * programmation dynamique sur l'ensemble des points « en attente » de la fenêtre de ±marge jours (une entrée ou un versement
 * qui sera apparié plus tard) : tous les appariements sont couverts, croisés compris. Objectif : le plus de paires, puis le plus
 * petit total d'écarts. Une paire est possible si un appariement optimal la contient ; une entrée est SÛRE si elle a exactement
 * une paire possible et qu'aucun appariement optimal ne la laisse seule ; sinon ambiguë (question). Fenêtre trop chargée
 * (plus de maxEtats états) : tout le groupe ambigu, jamais deviné.
 * @param {number[]} jE jours des entrées @param {number[]} jV jours des versements @param {{ marge?: number, maxEtats?: number }} [o]
 * @returns {{ sures: Map<number, number>, ambigues: Set<number> }}
 */
export function pairesSures(jE, jV, { marge = 5, maxEtats = 4000 } = {}) {
  const pts = [...jE.map((j, i) => ({ j, e: true, i })), ...jV.map((j, i) => ({ j, e: false, i }))].sort((a, b) => a.j - b.j || Number(b.e) - Number(a.e));
  const N = pts.length, GROS = 1e7;
  const sures = new Map(), ambigues = new Set();
  if (!jE.length) return { sures, ambigues };
  const cle = (S) => S.join(',');
  const valide = (S, t) => t >= N ? !S.length : S.every((q) => pts[t].j - pts[q].j <= marge);
  // transitions au point t depuis l'état S (S déjà valide pour t) → [{ S2, gain, quoi }]
  const transitions = (S, t) => {
    const out = [{ S2: S, gain: 0, quoi: 'seul' }, { S2: [...S, t], gain: 0, quoi: 'attente' }];
    for (const q of S) if (pts[q].e !== pts[t].e) out.push({ S2: S.filter((x) => x !== q), gain: GROS - Math.abs(pts[t].j - pts[q].j), quoi: q });
    return out;
  };
  const couches = [new Map([['', { S: [], v: 0 }]])];
  for (let t = 0; t < N; t++) {
    const suiv = new Map();
    for (const { S, v } of couches[t].values()) for (const tr of transitions(S, t)) {
      const S2 = tr.S2; // un point en attente qui sort de la fenêtre ne sera jamais apparié : état refusé
      if (!valide(S2, t + 1)) continue;
      const k = cle(S2), x = suiv.get(k);
      if (!x || x.v < v + tr.gain) suiv.set(k, { S: S2, v: v + tr.gain });
    }
    if (suiv.size > maxEtats) { jE.forEach((_, i) => ambigues.add(i)); return { sures, ambigues }; }
    couches.push(suiv);
  }
  const opt = couches[N].has('') ? /** @type {any} */ (couches[N].get('')).v : 0;
  const B = Array.from({ length: N + 1 }, () => new Map());
  B[N].set('', 0);
  const partenaires = jE.map(() => new Set()), seulPossible = jE.map(() => false);
  for (let t = N - 1; t >= 0; t--) {
    for (const [k, { S, v }] of couches[t]) {
      let best = -Infinity;
      for (const tr of transitions(S, t)) {
        const S2 = tr.S2; // un point en attente qui sort de la fenêtre ne sera jamais apparié : état refusé
        if (!valide(S2, t + 1)) continue;
        const b = B[t + 1].get(cle(S2));
        if (b === undefined) continue;
        best = Math.max(best, tr.gain + b);
        if (v + tr.gain + b !== opt) continue;
        const p = pts[t];
        if (tr.quoi === 'seul' && p.e) seulPossible[p.i] = true;
        if (typeof tr.quoi === 'number') { const q = pts[tr.quoi], [en, ve] = p.e ? [p, q] : [q, p]; partenaires[en.i].add(ve.i); }
      }
      if (best > -Infinity) B[t].set(k, best);
    }
  }
  partenaires.forEach((ps, i) => { if (ps.size === 1 && !seulPossible[i]) sures.set(i, [...ps][0]); else if (ps.size) ambigues.add(i); });
  return { sures, ambigues };
}
