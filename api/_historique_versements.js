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
// LISTES BLANCHES (4e relecture du 07/12, tests/col12-listes-blanches.test.js) : ce qui n'est pas permis rend le fichier
// « non lu » : caractères autour d'un nombre (lireNombres), mots d'une ligne de versement (NEUTRES + nom du logement), statut
// (payé / versé / paid / sent / completed / effectué) ; comptes masqués retirés avec leurs chiffres ; en-têtes de colonnes ignorés.
// 5e RELECTURE (07/12, tests/col12-relecture5.test.js) : un fichier TEXTE n'est « lu » que si la somme des versements lus égale
// AU CENTIME son total annoncé (ou chacun de ses totaux par mois) ; sans total ou somme différente = non lu « range le CSV de la
// plateforme » ; Total brut / frais / commission ignorés (seul le total versé contrôle) ; « + » positif ; Paiement, Payment sent, Reversement,
// Transfer to <nom> lus ; CSV : cellules ≠ en-tête ou ni Type ni colonne de versement = non lu ; cellule xlsx « nombre:… »
// (api/_compta.js, mode colonnes) et date Excel en n° de série lues ; plus de 200 nombres ou 5000 caractères sur une ligne = non lu.
// 6e RELECTURE (07/12, tests/col12-relecture6.test.js) : en texte (PDF), un montant à milliers par espace (normal, insécable, fin)
// est TOUJOURS ambigu (« Versement 2 100,00 » : 2 nuits et 100,00 ? le total peut additionner aussi les nuits) : non lu, range le
// CSV ; seuls ≤ 999,99 ou milliers par point collés (« 2.450,00 ») ; le total reste contrôlé en plus. Date seule sur sa ligne :
// rattachée seulement si toute la mise en page le prouve (chaque date seule suivie de son versement, aucun versement daté sur
// sa ligne) ; « Total <autre bien connu> » = non lu. CSV : Type à mots permis seuls, mots d'échec / d'attente (failed, returned,
// reversed, rejeté, échoué, retourné, on hold, in transit, en cours, pending, en attente) = ligne ignorée avec mention (mentions).
// 7e RELECTURE (07/12, tests/col12-relecture7.test.js) : colonne Description TOUJOURS lue, en liste blanche (vide, ou seulement
// mots de versement effectué et mots neutres : référence, n°, logement connu, dates) ; tout autre mot (refusé, échec, non
// effectué, not sent, bounced, manuel…) = ligne ignorée avec mention ; en PDF, montant ≥ 1 000 sans milliers par point
// (« 1450,00 », « €1,300.00 ») = non lu.
// Pur (tests/col12-historique-versements.test.js, tests/col12-listes-blanches.test.js).

const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const MOIS = { janv: 1, janvier: 1, jan: 1, january: 1, fevr: 2, fevrier: 2, fev: 2, feb: 2, february: 2, mars: 3, mar: 3, march: 3,
  avr: 4, avril: 4, apr: 4, april: 4, mai: 5, may: 5, juin: 6, jun: 6, june: 6, juil: 7, juillet: 7, jul: 7, july: 7, aout: 8, aug: 8,
  august: 8, sept: 9, septembre: 9, sep: 9, september: 9, oct: 10, octobre: 10, october: 10, nov: 11, novembre: 11, november: 11,
  dec: 12, decembre: 12, december: 12 };
const p2 = (n) => String(n).padStart(2, '0');
const valide = (a, m, j) => m >= 1 && m <= 12 && j >= 1 && j <= new Date(Date.UTC(a, m, 0)).getUTCDate();
const iso = (a, m, j) => (valide(a, m, j) ? `${a}-${p2(m)}-${p2(j)}` : null);
const MOT_VERSEMENT = /\bverse(e|s|es)?\b|versement|payout|paid out|virement|transfer|paiement|payment|reversement/;
const MOT_ANNULE = /annul|rembours|refund|cancel|reversal|contre-?passation/;
const MOT_PREVU = /prevu|a venir|en attente|planifie|programme|pending|scheduled|upcoming|estime/;
const MOT_AUTRE = /frais|reservation|commission|ajustement|\bfees?\b|taxe|\btax\b|adjust|loyers?/; // « Resolution Payout » Airbnb : un vrai versement
const MOT_DEBIT = /\bdebit/;
const TITRE = /historique|releve|recapitulatif|edit|genere|export|imprime|etabli|liste/; // en-tête daté (« édité le 31/12/2026 »)
const AUTRE_DEVISE = /\b(usd|gbp|chf|cad|aud|jpy)\b|\$|£/;
const MONNAIE_MOT = /€|\beuros?\b|\beur\b/;

// Montant (une cellule ou un jeton) → centimes signés, ou null s'il ne se lit pas sans deviner
export function montantVerse(v) {
  let t = plat(v).replace(/[\s\u00a0\u202f]/g, '').replace(/[–—−]/g, '-');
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
/** @param {string} s @param {string} [marque] remplace chaque date */
function datesDe(s, marque = ' ') {
  const M = ` ${marque} `;
  const dates = [];
  let reste = ` ${s} `;
  const mois = (m) => MOIS[String(m).replace(/\.$/, '')];
  const surIso = (_, a, m, j) => { dates.push({ iso: iso(+a, +m, +j) }); return M; };
  reste = reste.replace(/(?<!\d)(20\d\d)-(\d\d)-(\d\d)(?:t\d\d:\d\d(?::\d\d)?)?(?!\d)/g, surIso);
  reste = reste.replace(/(?<!\d)(20\d\d)\/(\d\d)\/(\d\d)(?!\d)/g, surIso);
  reste = reste.replace(/(?<![\d.,])(\d{1,2})([/.-])(\d{1,2})\2(20\d\d|\d\d)(?![\d.,]\d)/g, (_, x, _s, y, a) => { dates.push({ a: a.length === 2 ? 2000 + +a : +a, x: +x, y: +y }); return M; });
  reste = reste.replace(/\b(\d{1,2})(?:er)? ([a-z]{3,9}\.?) (20\d\d)\b/g, (t, j, m, a) => { if (!mois(m)) return t; dates.push({ iso: iso(+a, mois(m), +j) }); return M; });
  reste = reste.replace(/\b([a-z]{3,9}\.?) (\d{1,2}),? (20\d\d)\b/g, (t, m, j, a) => { if (!mois(m)) return t; dates.push({ iso: iso(+a, mois(m), +j) }); return M; });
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
const COL_MONTANT = /^(versee?s?|paid out|payout|montant (du |net )?(versement|verse|vire)|payout amount|amount paid out|montant net verse|net verse|net amount|net payout|montant net)$/; // Booking « Net amount », « Net versé »
const COL_DEVISE = /^(devise|currency|monnaie)$/;
const COL_STATUT = /^(statut|status|etat|state)$/;
const STATUT_PAYE = /^(paye|payee|verse|versee|paid|sent|completed|effectue|effectuee)$/; // liste blanche : tout autre statut = pas versé
const ENTETE_VERSEMENT = /vers|vire|paid|payout|paiement|payment/; // colonne qui dit « versement » (pas « Montant net » d'une réservation)
const court = (x) => { const t = String(x == null ? '' : x); return t.length > 100 ? t.slice(0, 100) + '…' : t; }; // texte recopié dans un message
const NOMBRE_XLSX = /^nombre:(-?\d+(?:\.\d+)?(?:e-?\d+)?)$/; // cellule numérique d'un classeur (api/_compta.js texteXlsx, colonnes)
const COL_DESCRIPTION = /^(description|details|detail|libelle|objet|nature|operation)$/;
// 6e relecture : versement non effectué (échec, retour, attente) : ligne ignorée avec mention, jamais un versement
const ECHEC = /fail|return|revers(?!ement)|rejet|reject|echou|echec|refus|retourn|on hold|in transit|en cours|pending|en attente|attente|bloque|suspend|partiel|partial|bounce/;
const TYPE_PERMIS = new Set(('versement versements payout payouts paid out virement virements transfer transfert resolution reversement reversements '
  + 'paiement paiements payment payments sent completed effectue effectuee verse versee proprietaire owner host hote de du au aux a vers to bancaire bank').split(' '));

/** 7e relecture : Description payée seulement si vide ou faite de mots permis (versement effectué, neutres, logement connu) */
function descriptionPermise(texte, permis) {
  const t = plat(texte).replace(MASQUE, ' ').replace(IBAN, ' ').replace(NOMME_VERS, ' $1 ');
  const reste = datesDe(t).reste.replace(REFERENCE, ' ').replace(CODE, ' ').replace(/\d+/g, ' ');
  return (reste.match(/[a-z]+/g) || []).every((w) => permis.has(w));
}
/** @param {string[]} lignes @param {string} sep @param {string[]} [neutres] */
function lireCSV(lignes, sep, neutres = []) {
  const permisDesc = new Set([...NEUTRES, ...TYPE_PERMIS, 'claim', 'reclamation', ...neutres.flatMap((n) => plat(n).match(/[a-z]+/g) || [])]);
  const tete = cellules(lignes[0], sep).map(plat);
  const iMontant = tete.findIndex((h) => COL_MONTANT.test(h));
  let iDate = tete.findIndex((h) => COL_DATE_VERS.test(h));
  if (iDate < 0) iDate = tete.findIndex((h) => h === 'date');
  if (iMontant < 0 || iDate < 0) return { erreur: 'colonnes de date et de montant versé introuvables' };
  const iType = tete.findIndex((h) => h === 'type'), iDevise = tete.findIndex((h) => COL_DEVISE.test(h)), iDesc = tete.findIndex((h) => COL_DESCRIPTION.test(h));
  const iGenre = iType >= 0 ? iType : iDesc, iStatut = tete.findIndex((h) => COL_STATUT.test(h));
  // 5e relecture : ni colonne Type / Description, ni colonne qui dise « versement » (liste de réservations « Montant net ») : pas un historique
  if (iGenre < 0 && !ENTETE_VERSEMENT.test(tete[iMontant]) && !COL_DATE_VERS.test(tete[iDate])) return { erreur: "pas un historique de versements (ni colonne Type, ni colonne de versement) : range l'historique des versements de la plateforme" };
  const rangs = [], totaux = [], toutes = [], mentions = [];
  const ignorer = (k, quoi) => { if (mentions.length < 50) mentions.push(`ligne ${k + 1} : ${quoi} : pas versé, ligne ignorée`); };
  for (let k = 1; k < lignes.length; k++) {
    const c = cellules(lignes[k], sep);
    if (c.every((x) => !x)) continue;
    // 5e relecture : « 03/15/2026,Payout,1 450,50 » (montant français non protégé dans un CSV à virgules) : cellules ≠ en-tête = non lu
    if (c.length !== tete.length) return { erreur: `ligne ${k + 1} : ${c.length} cellules pour ${tete.length} colonnes d'en-tête (montant à virgule non protégé ?) : fichier non lu` };
    const nx = (j) => NOMBRE_XLSX.exec(String(c[j] || ''));
    const serie = nx(iDate); // date Excel en numéro de série (jours depuis le 30/12/1899)
    if (serie) { const n = Number(serie[1]); if (!Number.isInteger(n) || n < 30000 || n > 80000) return { erreur: `ligne ${k + 1} : date Excel illisible` }; c[iDate] = new Date(Date.UTC(1899, 11, 30 + n)).toISOString().slice(0, 10); }
    toutes.push(...datesDe(plat(c[iDate] || '')).dates);
    const montant = String(c[iMontant] || '').trim();
    // relecture 3 : total / somme / solde / cumul : dans le type, la 1re cellule ou la date = ligne de total (jamais un versement) ;
    // dans une autre colonne de texte (« Studio Total Confort ») = non lu
    const tetes = [c[0], c[iDate], iGenre >= 0 ? c[iGenre] : ''].map(plat), autres = c.filter((_, j) => ![0, iDate, iGenre, iMontant, iDevise, iStatut].includes(j)).map(plat);
    if (tetes.some((x) => CUMUL.test(x))) continue;
    if (tetes.some((x) => TOTAL.test(x))) { const t = montantVerse(montant); if (t == null) return { erreur: `ligne ${k + 1} : total illisible` }; totaux.push(t); continue; }
    if (autres.some((x) => TOTAL.test(x) || CUMUL.test(x))) return { erreur: `ligne ${k + 1} : « total », « solde » ou « cumul » hors des colonnes de type : ligne ambiguë` };
    if (iGenre >= 0 && plat(c[iGenre])) {
      const t = plat(c[iGenre]), v = MOT_VERSEMENT.test(t), a = MOT_AUTRE.test(t);
      if (ECHEC.test(t)) { ignorer(k, `« ${court(c[iGenre])} » (versement non effectué)`); continue; }
      // 6e relecture : colonne Type : versement seulement si TOUS ses mots sont permis (« Versement partiel » : pas versé)
      if (v && iGenre === iType && (t.match(/[a-z]+/g) || []).some((w) => !TYPE_PERMIS.has(w)) && !a && !MOT_ANNULE.test(t) && !MOT_PREVU.test(t)) { ignorer(k, `type « ${court(c[iType])} » hors de la liste des versements`); continue; }
      if (MOT_ANNULE.test(t) || MOT_PREVU.test(t) || (a && !v)) continue; // annulé, remboursé, prévu, frais, réservation, commission : jamais un versement
      if (v && MOT_DEBIT.test(t)) { if (montant) return { erreur: `ligne ${k + 1} : « ${court(c[iGenre])} » : versement débité` }; continue; }
      if (v && a) { if (montant) return { erreur: `ligne ${k + 1} : « ${court(c[iGenre])} » : versement et frais mêlés` }; continue; }
      if (!v) { if (montant && iType >= 0) return { erreur: `ligne ${k + 1} : type « ${court(c[iType])} » inconnu avec un montant versé` }; if (!montant) continue; }
    } else if (iType >= 0) { if (montant) return { erreur: `ligne ${k + 1} : type vide avec un montant versé` }; continue; }
    else if (!montant) continue;
    // 7e relecture : Description toujours lue (Type présent ou non) : tout mot hors liste blanche = pas versé, ligne ignorée
    if (iDesc >= 0 && plat(c[iDesc]) && (ECHEC.test(plat(c[iDesc])) || !descriptionPermise(c[iDesc], permisDesc))) { ignorer(k, `description « ${court(c[iDesc])} » (versement effectué non prouvé)`); continue; }
    if (iStatut >= 0 && (!STATUT_PAYE.test(plat(c[iStatut])) || ECHEC.test(plat(c[iStatut])))) { ignorer(k, `statut « ${court(c[iStatut])} »`); continue; } // hors liste blanche : pas versé
    if (iDevise >= 0 && !/^(eur|€|euro|euros)$/.test(plat(c[iDevise]))) return { erreur: `ligne ${k + 1} : devise « ${court(c[iDevise])} » (seul l'euro se lit)` };
    if (AUTRE_DEVISE.test(plat(montant))) return { erreur: `ligne ${k + 1} : montant en autre devise` };
    const xm = nx(iMontant), cx = xm ? Math.round(Number(xm[1]) * 100) : null; // cellule numérique : « 450.5 » = 450,50 €
    if (xm && Math.abs(Number(xm[1]) * 100 - /** @type {number} */ (cx)) > 1e-6) return { erreur: `ligne ${k + 1} : montant à plus de 2 décimales` };
    const d = datesDe(plat(c[iDate] || '')).dates, m = xm ? cx : montantVerse(montant);
    if (d.length !== 1) return { erreur: `ligne ${k + 1} : date du versement illisible` };
    if (m === 0) continue; // « 0,00 » : jamais un versement
    if (m == null || m <= 0) return { erreur: `ligne ${k + 1} : montant du versement illisible, négatif ou de signe incertain` };
    rangs.push({ d: d[0], m, k });
  }
  const r = dater(rangs, toutes);
  if ('erreur' in r) return r;
  const f = fin(r.versements, totaux, 'csv');
  if ('erreur' in f) return mentions.length ? { erreur: `${f.erreur} (${mentions[0]}${mentions.length > 1 ? ` et ${mentions.length - 1} autre(s)` : ''})` } : f;
  return { ...f, mentions };
}

// LISTES BLANCHES (4e relecture du 07/12) : seul ce qui est permis compte, tout le reste rend la ligne douteuse (« non lu »).
// Masques de compte (****1234, •••• 4512, IBAN même masqué) retirés AVEC leurs chiffres avant toute lecture, sans rendre la ligne
// douteuse ; « (EUR) » est une étiquette ; codes (HM4501XYZ, HA-1234AB, G-4512), références (n°, réf, id) et heures sont neutres.
// seuls blancs admis autour d'un nombre : espace ordinaire, insécable, fine insécable
const INVISIBLES = /[\u00ad\u200b-\u200f\u2060\ufeff]/;
const MASQUE = /[*•●]{2,}(?:[ \u00a0]?[*•●]{2,})*[ \u00a0]?(\d*)/g; // fin de compte : 0 ou 4 chiffres, rien de collé après, sinon douteux
const IBAN = /\b[a-z]{2}\d{2}(?:[ \u00a0]?[a-z0-9*]{4}){2,7}(?:[ \u00a0]?[a-z0-9*]{1,3})?(?![\w*]|[.,]\d)/g;
const HEURE = /(?<![\w.,])\d{1,2} ?[:h] ?\d{2}(?::\d{2})?(?![\d.,]?\d)/g;
const REFERENCE = /(?:\bn°|\bno\.?(?= ?\d)|#|\bref\b\.?|\breference\b|\bnumero\b|\bid\b|\bcode\b) ?:? ?[a-z0-9-]+/g;
const CODE = /(?<![\w.,])(?:[a-z]+[-_]?\d[a-z0-9-]*|\d+[a-z][a-z0-9-]*)(?![\w])/g; // hm4501xyz, g-4512 ; « 450,00cr » laisse « 450, » : douteux
const LONG = /(?<![\w.,])\d{7,}(?![\w.,])/g; // numéro de réservation ou de virement (7 chiffres et plus, sans signe ni décimale)
const DATE_MARQUE = '';
const MOT_VERSE = /\b(versements?|reversements?|verse(?:e|s|es)?|vire(?:e|s|es)?|virements?|payouts?|paid|sent|transferts?|transfers?|payee?s?|paiements?|payments?)\b/;
const NEUTRES = new Set(("lundi mardi mercredi jeudi vendredi samedi dimanche monday tuesday wednesday thursday friday saturday sunday "
  + 'du de des d le la l les au aux a en sur vers to on your votre vos compte account bancaire banque bank iban rib '
  + 'transfert transferts transfer virement virements versement versements verse versee verses versees vire viree vires virees payout '
  + 'payouts paid out sent completed effectue effectuee effectues effectuees emis emise paye payee resolution net montant amount date '
  + 'ref reference numero no n id eur euro euros par of for the et and reversement reversements paiement paiements payment payments '
  + 'airbnb booking abritel vrbo cleerz proprietaire proprietaires').split(' '));
const CUMUL = /cumul|\bsoldes?\b|\bbalance\b|\bytd\b|year to date|\bsub-?total|sous-?total/;
const TOTAL = /total|totaux|\bsommes?\b|\bsum\b/;
const TOTAL_AUTRE = /brut|frais|gross|\bfees?\b|commission|taxe|\btax|reservation|loyer|encaiss|menage|cleaning/; // « Total brut », « Total frais » : ignorés
const MOIS_AN = /\b(janv|janvier|fevr|fevrier|mars|avr|avril|mai|juin|juil|juillet|aout|sept|septembre|oct|octobre|nov|novembre|dec|decembre|jan|feb|mar|apr|may|jun|jul|aug|sep|november|december|january|february|march|april|june|july|august|september|october)\.? (20\d\d)\b|(?<![\d/])(\d{1,2})\/(20\d\d)\b/;
const NOMME_VERS = /\b(transfer to|transfert vers|virement vers|virement a|vers)\b[^,(\d€*•]{0,60}/g; // « Transfer to Franck Dupont, … » : le nom du titulaire
const PAS_VERSE = /annul|rembours|refund|cancel|reversal|contre-?passation|prevu|a venir|en attente|attendu|futur|planifie|programme|pending|scheduled|upcoming|estime|expected|in transit|en cours|on hold|failed|echou|rejet|retourn|returned|rejected/;
const STATUT = /\b(statut|status|etat|state)\b/;
const PAYE = /\b(paye|payee|verse|versee|paid|sent|completed|effectue|effectuee)\b/;
const COMPTES = /(?<![\w.,])\d+ (nuits?|nights?|versements?|payouts?|reservations?|personnes?|voyageurs?|guests?|jours?|days?|transactions?|lignes?|sejours?)\b/g;
const JOUR_MOIS = /\b\d{1,2}(?:er)? (?:janv|janvier|fevr|fevrier|mars|avr|avril|mai|juin|juil|juillet|aout|sept|septembre|oct|octobre|nov|novembre|dec|decembre|jan|feb|mar|apr|may|jun|jul|aug|sep|nov|dec)\b\.?/g;
const PAGE = /\b(?:page|p\.) ?\d+(?: ?(?:sur|of|\/) ?\d+)?|(?<![\w.,])\d+ ?(?:sur|of|\/) ?\d+(?![\w.,])/g;

/**
 * Une ligne aplatie, dates remplacées par DATE_MARQUE → montants stricts et doutes, par listes blanches.
 * @param {string} t @param {{ anneesLibres?: boolean }} [o] ligne sans date : une année seule (« Historique 2026 ») n'est rien
 * @returns {{ montants: { c: number, neg: boolean, incertain: boolean }[], douteux: string, mots: string[], presque: number }}
 */
function lireNombres(t, { anneesLibres = false } = {}) {
  const montants = [];
  let douteux = '', presque = 0; // presque : nombres en forme de montant écartés (décimales, devise, milliers ambigus, signe)
  const reperes = [];
  let compte = 0;
  for (const m of t.matchAll(/\d(?:[\d.,]|[ \u00a0\u202f](?=\d))*/g)) {
    if (++compte > 200) { douteux = 'plus de 200 nombres sur la ligne'; presque++; break; } // borne : jamais de coût au carré
    const run = m[0], brut = run, i = /** @type {number} */ (m.index);
    reperes.push([i, i + brut.length]);
    if (anneesLibres && /^(19|20)\d\d$/.test(run) && !/(€|\beur)[ \u00a0\u202f]*$/.test(t.slice(0, i)) && !/^[ \u00a0\u202f]*(€|eur\b|euros?\b)/.test(t.slice(i + run.length))) continue;
    // avant : blancs admis, puis € / EUR facultatif, puis : début, marque de date, lettre, « : » ou « ( » (négatif) ; rien d'autre
    let av = t.slice(0, i).replace(/[ \u00a0\u202f]+$/, '');
    const monnaieAvant = /(€|\beur)$/.test(av);
    if (monnaieAvant) av = av.replace(/(€|eur)$/, '').replace(/[ \u00a0\u202f]+$/, '');
    let c0 = av.slice(-1);
    if (c0 === '+') { av = av.slice(0, -1).replace(/[ \u00a0\u202f]+$/, ''); c0 = av.slice(-1); if (/[-–—−‐‑‒﹣－⁻+(]/.test(c0)) { douteux ||= 'signes contradictoires devant le nombre'; continue; } }
    let neg = false, incertain = false;
    if (c0 === '(') neg = true;
    else if (c0 && c0 !== DATE_MARQUE && c0 !== ':' && !/[a-z0-9]/.test(c0)) {
      douteux ||= /[-–—−‐‑‒﹣－⁻+]/.test(c0) ? `montant du versement négatif ou de signe incertain : « ${c0} » devant le nombre`
        : `versement sans montant strict lisible : caractère « ${c0} » devant le nombre`;
      if (/[.,]\d/.test(run) || monnaieAvant) presque++;
      continue;
    }
    if (/\bmoins$/.test(av)) neg = true;
    // après : blancs, € / EUR facultatif, puis fin, lettre, chiffre ou marque de date ; « ) », tiret = négatif ; D, DB, CR = incertain
    let ap = t.slice(i + brut.length);
    ap = ap.replace(/^[ \u00a0\u202f]+/, '');
    const monnaieApres = /^(€|eur\b|euros?\b)/.test(ap);
    if (monnaieApres) ap = ap.replace(/^(€|eur|euros?)/, '').replace(/^[ \u00a0\u202f]+/, '');
    const c1 = ap.charAt(0);
    if (c1 === ')' || /^[-–—−‐‑‒﹣－⁻]/.test(ap)) neg = true;
    else if (/^(d|db|cr|debit)\b/.test(ap)) incertain = true;
    else if (c1 && c1 !== DATE_MARQUE && !/[a-z0-9]/.test(c1)) { douteux ||= `versement sans montant strict lisible : caractère « ${c1} » après le nombre`; if (/[.,]\d/.test(run)) presque++; continue; }
    const monnaie = monnaieAvant || monnaieApres;
    const fr = /^\d{1,3}(?:[ \u00a0\u202f.]\d{3})*,\d{2}$|^\d+,\d{2}$/.test(run);
    const en = /^\d{1,3}(?:,\d{3})*\.\d{2}$|^\d+\.\d{2}$/.test(run), entier = /^\d{1,3}(?:[ \u00a0\u202f]\d{3})*$|^\d+$/.test(run);
    if (!(fr || ((en || entier) && monnaie)) || /^k/.test(ap)) { douteux ||= `versement sans montant strict lisible : « ${run} » (virgule et 2 décimales, ou € attaché)`; if (/[.,]\d/.test(run) || monnaie) presque++; continue; }
    // 6e relecture : milliers par espace (normal, insécable, fin : « Versement 2 100,00 ») TOUJOURS ambigus : colonne nuits ou
    // milliers ? le total ne tranche pas (il peut additionner aussi les nuits) ; seuls « 2.450,00 » ou ≤ 999,99 se lisent
    if (/[ \u00a0\u202f]/.test(run)) { douteux ||= `« ${run} » : milliers par espace, ou nombre puis montant ? ambigu : range le CSV de la plateforme`; presque++; continue; }
    // 7e relecture : ≥ 1 000 sans milliers par point (« 1450,00 », « 2100€ », « 1,300.00 ») : nuits collées au montant ? ambigu
    if (/^\d{4,}/.test(run) || (en && /,/.test(run))) { douteux ||= `« ${run} » : montant de 1 000 ou plus sans point des milliers (« 1.450,00 ») : ambigu : range le CSV de la plateforme`; presque++; continue; }
    montants.push({ c: /** @type {number} */ (montantVerse(run.replace(/[ \u00a0\u202f]/g, ''))), neg, incertain });
  }
  let r = t;
  for (const [a, b] of reperes.reverse()) r = r.slice(0, a) + ' ' + r.slice(b);
  const mots = (r.replace(/€|\(?\beuros?\b\)?|\beur\b/g, ' ').match(/[a-z]+/g) || []).filter((w) => !/^(cr|db|d|debit|moins)$/.test(w));
  return { montants, douteux, mots, presque };
}

/** Ligne de texte → { dates, nb (lireNombres), s (aplatie), sansDate, invisible, entete (aucun nombre hors années, comptes, pages, jours) } */
function ligneTexte(brute) {
  const s0 = plat(brute).slice(0, 5000); // borne : une ligne de plus de 5000 caractères est coupée (et non lue si chiffrée, plus bas)
  const invisible = INVISIBLES.test(s0);
  let masqueDouteux = false;
  const s = s0.replace(MASQUE, (m, d, i, tout) => { if (![0, 4].includes(d.length) || /^[\d.,]/.test(tout.slice(i + m.length))) masqueDouteux = true; return ' '; })
    .replace(IBAN, ' ').replace(/\(\s*(eur|euros?|€)\s*\)/g, ' ');
  const dd = datesDe(s, DATE_MARQUE);
  // « réf 4 450,00 » : référence 4 et 450,00, ou référence et 4 450,00 ? ambigu
  const surRef = (m, i, tout) => { if (/\d$/.test(m) && /^[ \u00a0]\d{3}(?![\d])/.test(tout.slice(i + m.length))) masqueDouteux = true; return ' '; };
  const t = dd.reste.replace(HEURE, ' ').replace(REFERENCE, surRef).replace(LONG, ' ').replace(/(€|\beur)(?=\d)/g, '$1 ').replace(/(\d)(€|eur\b|euros?\b)/g, '$1 $2').replace(CODE, ' ')
    .replace(NOMME_VERS, ' $1 ');
  const nb = lireNombres(t, { anneesLibres: !dd.dates.length });
  const nbTotal = lireNombres(t.replace(COMPTES, ' '), { anneesLibres: true }); // « Total (12 versements) : 450,00 »
  const reste = t.split(DATE_MARQUE).join(' ').replace(COMPTES, ' ').replace(JOUR_MOIS, ' ').replace(PAGE, ' ').replace(/(?<![\w.,])(19|20)\d\d(?![\w.,]?\d)/g, ' ');
  if (masqueDouteux) nb.douteux ||= 'chiffres collés à un numéro de compte masqué ou à une référence : montant impossible à isoler';
  if (String(brute).length > 5000 && /\d/.test(s0)) nb.douteux ||= 'ligne de plus de 5000 caractères';
  const mm = MOIS_AN.exec(dd.reste), mois = !mm ? null : mm[2] ? `${mm[2]}-${String(MOIS[mm[1]] || 0).padStart(2, '0')}` : `${mm[4]}-${mm[3].padStart(2, '0')}`;
  return { s, dates: dd.dates, nb, nbTotal, invisible, mois, sansNombre: !/\d/.test(reste), vide: !/[a-z0-9]/.test(dd.reste.split(DATE_MARQUE).join('')) };
}

const motsDe = (n) => plat(n).match(/[a-z0-9]+/g) || [];
/** @param {string[]} lignes @param {string[]} neutres mots neutres en plus (nom du logement connu) @param {string[]} autres noms des autres biens */
function lireTexte(lignes, neutres = [], autres = []) {
  const rangs = [], totaux = [], toutes = [], mensuels = [];
  const seules = [], liees = new Set(); // 6e relecture : dates seules sur leur ligne, et celles rattachées à la ligne suivante
  let datees = 0;
  const propres = new Set(neutres.flatMap(motsDe)), nommes = autres.map(motsDe).filter((m) => m.length && m.some((w) => !propres.has(w)));
  const nommeAutre = (s) => { const w = new Set(s.match(/[a-z0-9]+/g) || []); return nommes.some((m) => m.every((x) => w.has(x))); };
  const permis = new Set([...NEUTRES, ...neutres.flatMap((n) => plat(n).match(/[a-z]+/g) || [])]);
  let dateSeule = null; // ligne précédente qui ne porte qu'une date (PDF : date et opération sur deux lignes)
  const non = (k, pourquoi) => ({ erreur: `ligne ${k + 1} : ${pourquoi}` });
  for (let k = 0; k < lignes.length; k++) {
    const L = ligneTexte(lignes[k]), { s, nb } = L;
    let { dates } = L;
    toutes.push(...dates);
    const precedente = dateSeule;
    dateSeule = dates.length === 1 && L.vide ? { d: dates[0], k } : null;
    if (dateSeule) { seules.push(k); continue; }
    if (L.invisible && /\d/.test(s)) return non(k, 'caractère invisible sur une ligne chiffrée : signe ou montant impossible à lire sans deviner');
    const n = nb.montants.length, propre = n === 1 && !nb.douteux && !nb.montants[0].neg && !nb.montants[0].incertain;
    if (CUMUL.test(s)) continue; // cumul, solde, balance, sous-total, depuis le début de l'année : jamais un versement
    if (TOTAL.test(s) || s.replace(/[^a-z]/g, '').includes('total')) { // « Total », « T O T A L », « totalisé », « somme », « sum »
      if (TOTAL_AUTRE.test(s)) continue; // « Total brut », « Total frais » : pas le total des versements, ignoré
      if (nommeAutre(s)) return non(k, `total qui nomme un autre bien : pas le total de ce fichier${' : range le CSV de la plateforme'}`);
      const T = L.nbTotal, m0 = T.montants[0];
      if (T.montants.length === 1 && !T.douteux && !m0.neg && !m0.incertain) { if (L.mois && !dates.length) mensuels.push([L.mois, m0.c]); else totaux.push(m0.c); continue; }
      if (T.montants.length || T.presque) return non(k, `total illisible${T.douteux ? ` (${T.douteux})` : ''}`);
      continue;
    }
    if (STATUT.test(s) && !PAYE.test(s) && (PAS_VERSE.test(s) || /\d/.test(s))) return non(k, 'statut qui ne dit pas « payé / versé » : versement peut-être pas effectué');
    if (PAS_VERSE.test(s)) continue; // annulé, prévu, en attente, échoué, rejeté : pas versé
    const v = MOT_VERSE.test(s);
    const titre = TITRE.test(s) || (dates.length === 2 && /\bdu\b.*\bau\b/.test(s));
    // en-tête (« Montant brut Frais Net versé », « Versements effectués du 1 janv. au 31 déc. ») : aucun montant, aucun nombre
    // hors années / comptes / pages / jours, aucune date d'opération, aucun montant en lettres
    if (!n && L.sansNombre && !MONNAIE_MOT.test(s) && (!dates.length || titre)) continue;
    if (!v) {
      if (MOT_AUTRE.test(s)) continue; // frais, réservation, commission : jamais un versement
      if (n || nb.presque) return non(k, dates.length ? "opération datée qu'on ne sait pas classer (aucun mot de versement)" : 'montant orphelin (sans date ni mot de versement)');
      continue;
    }
    if (MOT_AUTRE.test(s)) return non(k, 'versement et frais sur la même ligne, montant versé impossible à isoler sans deviner');
    if (MOT_DEBIT.test(s)) return non(k, 'versement « débité » : sens incertain');
    if (dates.length) datees++;
    else if (precedente) { dates = [precedente.d]; liees.add(precedente.k); }
    if (!n && !nb.douteux && !MONNAIE_MOT.test(s) && dates.length) return non(k, 'versement daté sans montant lisible');
    if (!dates.length) return non(k, 'versement sans date');
    if (AUTRE_DEVISE.test(s)) return non(k, 'versement en autre devise');
    if (nb.douteux) return non(k, nb.douteux);
    if (!n) return non(k, 'versement sans montant strict lisible (virgule et 2 décimales, ou € attaché)');
    if (dates.length > 1 || n > 1) return non(k, 'plusieurs dates ou montants sur la ligne : versement impossible à isoler sans deviner');
    if (!propre) return non(k, 'montant du versement négatif ou de signe incertain');
    const inconnu = nb.mots.find((w) => !permis.has(w));
    if (inconnu) return non(k, `mot « ${inconnu} » hors de la liste des mots permis sur une ligne de versement`);
    if (nb.montants[0].c === 0) continue; // « 0,00 » : jamais un versement
    rangs.push({ d: dates[0], m: nb.montants[0].c, k });
  }
  // 6e relecture : une date seule n'est rattachée au versement de la ligne suivante que si la mise en page le prouve : chaque date
  // seule suivie de son versement, et aucun versement daté sur sa propre ligne ; sinon (date orpheline, en fin de fichier, avant
  // un total, schéma mêlé) : non lu
  const orpheline = seules.find((k) => !liees.has(k));
  if (orpheline !== undefined) return non(orpheline, 'date seule sur sa ligne sans versement juste après : rattachement impossible sans deviner : range le CSV de la plateforme');
  if (liees.size && datees) return non(seules[0], 'dates tantôt seules sur leur ligne, tantôt sur la ligne du versement : mise en page qui ne prouve pas le rattachement : range le CSV de la plateforme');
  const r = dater(rangs, toutes);
  if ('erreur' in r) return r;
  // 5e relecture : un fichier texte (PDF) n'est lu que si la somme des versements lus égale AU CENTIME son total annoncé
  // (ou chacun de ses totaux par mois) ; sans total, ou somme différente : non lu, le CSV de la plateforme le remplace
  const CSV = ' : range le CSV de la plateforme';
  if (!r.versements.length) return fin(r.versements, totaux, 'texte');
  if (!totaux.length && !mensuels.length) return { erreur: `aucun total annoncé dans ce fichier texte : montants lus impossibles à vérifier${CSV}` };
  if (mensuels.length) {
    const lu = new Map(), dit = new Map();
    for (const v of r.versements) lu.set(v.date.slice(0, 7), (lu.get(v.date.slice(0, 7)) || 0) + v.centimes);
    for (const [m, c] of mensuels) { if (dit.has(m) && dit.get(m) !== c) return { erreur: `deux totaux différents pour ${m}${CSV}` }; dit.set(m, c); }
    for (const m of new Set([...lu.keys(), ...dit.keys()])) {
      if (!dit.has(m)) return { erreur: `versements de ${m} sans total du mois (les autres mois en ont un)${CSV}` };
      if ((lu.get(m) || 0) !== dit.get(m)) return { erreur: `total de ${m} annoncé (${(/** @type {number} */ (dit.get(m)) / 100).toFixed(2)} €) différent des versements lus (${((lu.get(m) || 0) / 100).toFixed(2)} €)${CSV}` };
    }
  }
  const f = fin(r.versements, totaux, 'texte');
  return 'erreur' in f && /total annoncé|totaux annoncés/.test(f.erreur) ? { erreur: f.erreur + CSV } : f;
}

/**
 * @param {string|null|undefined} texte texte du fichier (texteDe) ; absent = non lu
 * @param {{ neutres?: string[], autres?: string[] }} [o] neutres : noms permis sur une ligne de versement (nom du logement connu) ;
 *   autres : noms des autres biens (« Total <autre bien> » = non lu)
 * @returns {{ versements: { date: string, centimes: number }[], total: number, totalAnnonce: number|null, source: string, mentions?: string[] } | { erreur: string }}
 */
export function lireHistoriqueVersements(texte, { neutres = [], autres = [] } = {}) {
  if (texte == null || !String(texte).trim()) return { erreur: 'fichier vide ou non lu' };
  const lignes = String(texte).replace(/^\ufeff/, '').split(/\r?\n/).filter((l) => !/^=== (Page|Feuille) /.test(l)).filter((l) => l.trim());
  if (!lignes.length) return { erreur: 'fichier vide' };
  const sep = separateur(lignes[0]);
  if (sep) { const tete = cellules(lignes[0], sep).map(plat); if (tete.some((h) => COL_MONTANT.test(h)) && tete.some((h) => h === 'date' || COL_DATE_VERS.test(h))) return lireCSV(lignes, sep, neutres); }
  return lireTexte(lignes, neutres, autres);
}

/**
 * Appariement d'entrées bancaires et de versements DE MÊME MONTANT (jamais départagé au plus petit écart).
 * Une entrée est SÛRE seulement si elle a un seul versement possible à ±marge jours ET que ce versement n'a qu'elle pour entrée
 * possible ; dès qu'une entrée a plusieurs versements possibles ou un versement plusieurs entrées, toutes les entrées concernées
 * sont ambiguës (question). ok(i, j) (facultatif) : l'entrée i peut-elle aller avec le versement j (4e relecture : un seul
 * appariement pour TOUS les historiques et toutes les années, l'entrée devant être rattachée au bien du fichier). Tri, recherche
 * dichotomique, arrêt au 2e candidat : 1000 × 1000 bien sous 1 s.
 * @param {number[]} jE jours des entrées @param {number[]} jV jours des versements
 * @param {{ marge?: number, ok?: ((i: number, j: number) => boolean) | null }} [o]
 * @returns {{ sures: Map<number, number>, ambigues: Set<number> }}
 */
export function pairesSures(jE, jV, { marge = 5, ok = null } = {}) {
  const tri = (xs) => xs.map((j, i) => ({ j, i })).sort((a, b) => a.j - b.j);
  const E = tri(jE), V = tri(jV);
  const borne = (T, x) => { let lo = 0, hi = T.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (T[mid].j < x) lo = mid + 1; else hi = mid; } return lo; };
  /** au plus 2 candidats de T à ±marge du jour j qui passent f */
  const candidats = (T, j, f) => {
    const out = [];
    for (let k = borne(T, j - marge); k < T.length && T[k].j <= j + marge && out.length < 2; k++) if (f(T[k].i)) out.push(T[k].i);
    return out;
  };
  const sures = new Map(), ambigues = new Set();
  jE.forEach((j, i) => {
    const vs = candidats(V, j, (jj) => !ok || ok(i, jj));
    if (!vs.length) return;
    if (vs.length === 1 && candidats(E, jV[vs[0]], (ii) => !ok || ok(ii, vs[0])).length === 1) { sures.set(i, vs[0]); return; }
    ambigues.add(i);
  });
  return { sures, ambigues };
}
