// Historique annuel des versements d'une plateforme (Airbnb, Booking, Abritel, Cleerz), relu dans le fichier (07/12/2026, COL12).
// Avant : le simple rangement du fichier dans le bien du compte classait toutes les entrées de la plateforme, sans le relire.
// Ici : texte du fichier (texteDe de api/_compta.js : PDF, CSV, tableur) → versements { date, centimes } et total.
// RÈGLES DE PRINCIPE (3e relecture du 07/12 ; jamais un montant deviné, au moindre doute le fichier entier est « non lu ») :
// - montant (texte) STRICT seulement : chiffres, milliers en groupes de 3 exacts (espace insécable, espace ou point) derrière un
//   1er groupe de 1 à 3 chiffres qui ne suit pas un mot (« Studio 2 450,00 » : ambigu), ET virgule + 2 décimales ou €/EUR
//   attaché ; tout autre nombre n'est jamais un montant (page 2, lot 7, n°3, IBAN masqué d'abord, k€, heures, 3 nuits, 2/3,
//   codes) ; un nombre nu qui pourrait en être un (450, 450.5, 2026 sur une ligne datée) = douteux ;
// - signe : parenthèses (même espacées), « - », « – », moins final = négatif ; CR / DB = incertain ; négatif ou incertain sur
//   une ligne de versement = non lu ; jamais positif par défaut ;
// - ligne : une ligne qui porte un mot de versement est un versement complet (une date, sur la ligne ou seule sur la ligne
//   au-dessus, et EXACTEMENT un montant strict, positif, en euros, sans nombre douteux), ou un total / solde / cumul (« total »,
//   « totaux », « somme », « solde », « cumul » n'importe où : jamais un versement ; total/somme comparé à la somme lue), ou
//   annulé / remboursé / prévu / à venir / en attente (pas versé), ou un en-tête SANS AUCUN nombre hors dates et comptes
//   (« 12 versements ») ni montant en lettres ; sinon non lu ; versement + frais, ou « débité » = non lu ;
// - ligne sans mot de versement : frais, réservation, commission = ignorée ; montant strict sur une ligne datée = opération
//   inclassable, sur une ligne sans date = montant orphelin : non lu ;
// - CSV : colonnes date / montant versé / devise (autre que EUR = non lu) ; « Type » (sinon « Description ») décide ;
//   total/solde/cumul dans le type, la 1re cellule ou la date = ligne de total, dans une autre colonne de texte = non lu ;
// - dates : aaaa-mm-jj, aaaa/mm/jj, « 12 mars 2026 », « Mar 15, 2026 », jj/mm/aa (20aa) ; jj/mm ou mm/jj seulement si le
//   fichier le prouve (un nombre > 12 en 1re ou 2e place), sinon non lu ;
// - aucun versement lu = non lu. Appariement des entrées aux versements : pairesSures (bas du fichier).
// Pur (tests/col12-historique-versements.test.js).

const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const MOIS = { janv: 1, janvier: 1, jan: 1, january: 1, fevr: 2, fevrier: 2, fev: 2, feb: 2, february: 2, mars: 3, mar: 3, march: 3,
  avr: 4, avril: 4, apr: 4, april: 4, mai: 5, may: 5, juin: 6, jun: 6, june: 6, juil: 7, juillet: 7, jul: 7, july: 7, aout: 8, aug: 8,
  august: 8, sept: 9, septembre: 9, sep: 9, september: 9, oct: 10, octobre: 10, october: 10, nov: 11, novembre: 11, november: 11,
  dec: 12, decembre: 12, december: 12 };
const p2 = (n) => String(n).padStart(2, '0');
const valide = (a, m, j) => m >= 1 && m <= 12 && j >= 1 && j <= new Date(Date.UTC(a, m, 0)).getUTCDate();
const iso = (a, m, j) => (valide(a, m, j) ? `${a}-${p2(m)}-${p2(j)}` : null);
const MOT_VERSEMENT = /\bverse(e|s|es)?\b|versement|payout|paid out|virement|transfer/;
const MOT_ANNULE = /annul|rembours|refund|cancel|reversal|contre-?passation/;
const MOT_PREVU = /prevu|a venir|en attente|planifie|programme|pending|scheduled|upcoming|estime/;
const MOT_AUTRE = /frais|reservation|commission|ajustement|\bfees?\b|taxe|\btax\b|adjust|resolution/;
const MOT_DEBIT = /\bdebit/;
const MOT_TOTAL = /\b(total|totaux|sous-total|somme)\b/;
const TITRE = /historique|releve|recapitulatif|edit|genere|export|imprime|etabli|periode|liste/; // en-tête daté (« édité le 31/12/2026 »)
const MOT_SOLDE = /\b(solde|cumul)\b/;
const AUTRE_DEVISE = /\b(usd|gbp|chf|cad|aud|jpy)\b|\$|£/;
const MONNAIE_MOT = /€|\beuros?\b|\beur\b/;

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
  const surIso = (_, a, m, j) => { dates.push({ iso: iso(+a, +m, +j) }); return ' '; };
  reste = reste.replace(/(?<!\d)(20\d\d)-(\d\d)-(\d\d)(?:t\d\d:\d\d(?::\d\d)?)?(?!\d)/g, surIso);
  reste = reste.replace(/(?<!\d)(20\d\d)\/(\d\d)\/(\d\d)(?!\d)/g, surIso);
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

// IBAN / RIB masqués avant toute lecture ; nombres qui ne sont jamais des montants ; comptes (« 3 nuits », « 12 versements »)
const IBAN = /\b[a-z]{2}\d{2}(?:[ \u00a0]?[a-z0-9*]{4}){2,7}(?:[ \u00a0]?[a-z0-9*]{1,3})?(?![\w*]|[.,]\d)/g;
const COMPTES = /(?<![\w.,])\d+\s+(nuits?|nights?|versements?|payouts?|reservations?|personnes?|voyageurs?|guests?|jours?|days?|transactions?|lignes?|sejours?)\b/g;
const JAMAIS = [
  /(?<![\w.,])t?\d{1,2}\s?[:h]\s?\d{2}(?::\d{2})?(?![\d.,]?\d)/g, // heures : 10:32, 9 h 30
  /[-+]?\d+(?:[.,]\d+)?\s?%/g,
  /(?<![\d.,])\d+\s?\/\s?\d+(?![\d])/g, // 2/3
  /(?:\bn°|\bno\.?(?=\s*\d)|#|\blot\b|\bpage\b|\bp\.(?=\s*\d)|\bref\b\.?|\breference\b|\bcode\b|\bid\b)\s*:?\s*[a-z0-9-]+(?:\s+sur\s+\d+)?/g
];
const LIBRES = /(?:versements?|verse(?:e|s|es)?|payout|out|virement|transfer|montant|net|brut|de|du|d|total|totaux|somme)$/; // « total » étiquette un montant, ce n'est pas une quantité
const SEP = /[ \u00a0\u202f]/;
/**
 * Une ligne de texte aplatie (sans ses dates) → montants stricts (signés, incertains), présence d'un nombre douteux, d'un
 * chiffre hors comptes, d'un montant en lettres, d'une autre devise.
 * @param {string} reste @param {{ anneesLibres?: boolean }} [o] anneesLibres : ligne sans date, une année seule n'est pas douteuse
 */
function analyser(reste, { anneesLibres = false } = {}) {
  const sansComptes = ` ${reste} `.replace(JAMAIS[0], ' ').replace(COMPTES, ' ');
  const chiffres = /\d/.test(anneesLibres ? sansComptes.replace(/(?<![\w.,])(19|20)\d\d(?![\w.,]?\d)/g, ' ') : sansComptes); // IBAN compris : un en-tête n'a aucun nombre
  let t = sansComptes.replace(IBAN, ' ');
  for (const re of JAMAIS) t = t.replace(re, ' ');
  t = t.replace(/\b(?!eur\d)[a-z]+-?\d[a-z0-9-]*\b/g, ' '); // codes (hm4501, g-4512) ; « x450,00 » laisse « ,00 » : douteux
  t = t.replace(/(€|\beur)(?=[\d(+\-–—−])/g, '$1 ').replace(/(\d)(€|eur\b|euros?\b|cr\b|db\b|k€|k\b)/g, '$1 $2');
  const strict = [];
  let douteux = false;
  const reperes = [];
  for (const m of t.matchAll(/(?<![\w.,])\d(?:[\d.,\u00a0\u202f ]*\d)?(?![\w])/g)) {
    const run = m[0], i = /** @type {number} */ (m.index), avant = t.slice(0, i), apres = t.slice(i + run.length);
    reperes.push([i, i + run.length]);
    if (anneesLibres && /^(19|20)\d\d$/.test(run) && !/^\s?(€|eur)/.test(apres) && !/(€|eur)\s?$/.test(avant)) continue; // « Historique 2026 »
    const mb = /(\(|[-–—−+])?\s?((?:€|eur)\s?)?(\(|[-–—−+])?\s?$/.exec(avant) || [];
    const ma = /^\s?(?:(€|eur\b|euros?\b)\s?)?(\)|[-–—−](?!\s?\d)|cr\b|db\b|k€|k\b)?/.exec(apres) || [];
    const monnaie = !!(mb[2] || ma[1]), signes = [mb[1], mb[3]].filter(Boolean), fin = ma[2] || '';
    const fr = /^\d{1,3}(?:[ \u00a0\u202f.]\d{3})*,\d{2}$|^\d+,\d{2}$/.test(run);
    const en = /^\d{1,3}(?:,\d{3})*\.\d{2}$|^\d+\.\d{2}$/.test(run), entier = /^\d{1,3}(?:[ \u00a0\u202f]\d{3})*$|^\d+$/.test(run);
    let ok = fr || ((en || entier) && monnaie);
    if (ok && /^k/.test(fin)) ok = false; // 0,45 k€
    if (ok && SEP.test(run)) { const mot = /([a-z]+)\s*$/.exec(avant.replace(/[(\-–—−+€]|\beur\b/g, ' ')); if (mot && !LIBRES.test(mot[1])) ok = false; } // « Studio 2 450,00 »
    if (!ok) { douteux = true; continue; }
    const v = /** @type {number} */ (montantVerse(run.replace(/[ \u00a0\u202f]/g, '')));
    const neg = signes.some((x) => x !== '+') || fin === ')' || /^[-–—−]$/.test(fin);
    strict.push({ c: v, neg, incertain: /^(cr|db)$/.test(fin) || (signes.includes('(') !== (fin === ')')) });
  }
  let r = t;
  for (const [a, b] of reperes.reverse()) r = r.slice(0, a) + ' ' + r.slice(b);
  r = r.replace(/\b[a-z]+[-_]?\d[a-z0-9-]*\b/g, ' ').replace(/\b\d+[a-z][a-z0-9]*\b/g, ' '); // codes (hm4501, g-4512)
  if (/\d/.test(anneesLibres ? r.replace(/(?<![\w.,])(19|20)\d\d(?![\w.,]?\d)/g, ' ') : r)) douteux = true;
  return { strict, douteux, chiffres, lettres: MONNAIE_MOT.test(t) && !strict.length, devise: AUTRE_DEVISE.test(t) };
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
    // relecture 3 : total / somme / solde / cumul : dans le type, la 1re cellule ou la date = ligne de total (jamais un versement) ;
    // dans une autre colonne de texte (« Studio Total Confort ») = non lu
    const tetes = [c[0], c[iDate], iGenre >= 0 ? c[iGenre] : ''].map(plat), autres = c.filter((_, j) => ![0, iDate, iGenre, iMontant, iDevise].includes(j)).map(plat);
    if (tetes.some((x) => MOT_SOLDE.test(x))) continue;
    if (tetes.some((x) => MOT_TOTAL.test(x))) { const t = montantVerse(montant); if (t == null) return { erreur: `ligne ${k + 1} : total illisible` }; totaux.push(t); continue; }
    if (autres.some((x) => MOT_TOTAL.test(x) || MOT_SOLDE.test(x))) return { erreur: `ligne ${k + 1} : « total », « solde » ou « cumul » hors des colonnes de type : ligne ambiguë` };
    if (iGenre >= 0 && plat(c[iGenre])) {
      const t = plat(c[iGenre]), v = MOT_VERSEMENT.test(t), a = MOT_AUTRE.test(t);
      if (MOT_ANNULE.test(t) || MOT_PREVU.test(t) || (a && !v)) continue; // annulé, remboursé, prévu, frais, réservation, commission : jamais un versement
      if (v && MOT_DEBIT.test(t)) { if (montant) return { erreur: `ligne ${k + 1} : « ${c[iGenre]} » : versement débité` }; continue; }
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
  const non = (k, pourquoi) => ({ erreur: `ligne ${k + 1} : ${pourquoi}` });
  for (let k = 0; k < lignes.length; k++) {
    const s = plat(lignes[k]), dd = datesDe(s);
    let { dates } = dd;
    toutes.push(...dates);
    const a = analyser(dd.reste, { anneesLibres: !dates.length });
    const precedente = dateSeule;
    dateSeule = dates.length === 1 && !/[a-z0-9]/.test(dd.reste) ? { d: dates[0], k } : null;
    if (dateSeule) continue;
    const v = MOT_VERSEMENT.test(s), unSeul = a.strict.length === 1 && !a.douteux && !a.devise && !a.strict[0].neg && !a.strict[0].incertain;
    if (MOT_SOLDE.test(s)) continue; // solde, cumul : jamais un versement
    if (MOT_TOTAL.test(s)) { if (unSeul) { totaux.push(a.strict[0].c); continue; } if (a.strict.length || a.douteux) return non(k, 'total illisible'); continue; }
    if (MOT_ANNULE.test(s) || MOT_PREVU.test(s)) continue; // annulé, remboursé, prévu, à venir, en attente : pas versé
    if (!v) {
      if (MOT_AUTRE.test(s)) continue; // frais, réservation, commission : jamais un versement
      if (a.strict.length) return non(k, dates.length ? "opération datée qu'on ne sait pas classer (aucun mot de versement)" : 'montant orphelin (sans date ni mot de versement)');
      continue;
    }
    if (MOT_AUTRE.test(s)) return non(k, 'versement et frais sur la même ligne, montant versé impossible à isoler sans deviner');
    if (MOT_DEBIT.test(s)) return non(k, 'versement « débité » : sens incertain');
    if (!a.strict.length && !a.douteux && !a.chiffres && !a.lettres) { // en-tête sans aucun nombre (« Historique des versements »)
      if (dates.length && !TITRE.test(s)) return non(k, 'versement daté sans montant lisible'); // « 15/04/2026 Versement du jour » : jamais sauté
      continue;
    }
    if (!dates.length && precedente) dates = [precedente.d];
    if (!dates.length) return non(k, 'versement sans date');
    if (a.devise) return non(k, 'versement en autre devise');
    if (!a.strict.length) return non(k, 'versement sans montant strict lisible (virgule et 2 décimales, ou € attaché)');
    if (dates.length > 1 || a.strict.length > 1 || a.douteux) return non(k, 'plusieurs dates ou montants, ou nombre douteux sur la ligne : versement impossible à isoler sans deviner');
    if (!unSeul) return non(k, 'montant du versement négatif ou de signe incertain');
    rangs.push({ d: dates[0], m: a.strict[0].c, k });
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
 * Appariement d'entrées bancaires et de versements DE MÊME MONTANT (3e relecture : jamais départagé au plus petit écart).
 * Une entrée est SÛRE seulement si elle a un seul versement à ±marge jours ET que ce versement n'a qu'elle pour entrée possible ;
 * dès qu'une entrée a plusieurs versements possibles ou un versement plusieurs entrées, toutes les entrées concernées sont
 * ambiguës (question), sans recherche exhaustive. Tri et recherche dichotomique : O(n log n) (1000 × 1000 bien sous 1 s).
 * @param {number[]} jE jours des entrées @param {number[]} jV jours des versements @param {{ marge?: number }} [o]
 * @returns {{ sures: Map<number, number>, ambigues: Set<number> }}
 */
export function pairesSures(jE, jV, { marge = 5 } = {}) {
  const tri = (xs) => xs.map((j, i) => ({ j, i })).sort((a, b) => a.j - b.j);
  const E = tri(jE), V = tri(jV);
  const borne = (T, x) => { let lo = 0, hi = T.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (T[mid].j < x) lo = mid + 1; else hi = mid; } return lo; };
  const fenetre = (T, j) => [borne(T, j - marge), borne(T, j + marge + 1)];
  const sures = new Map(), ambigues = new Set();
  jE.forEach((j, i) => {
    const [a, b] = fenetre(V, j);
    if (b - a === 0) return;
    if (b - a === 1) { const [c, d] = fenetre(E, V[a].j); if (d - c === 1) { sures.set(i, V[a].i); return; } }
    ambigues.add(i);
  });
  return { sures, ambigues };
}
