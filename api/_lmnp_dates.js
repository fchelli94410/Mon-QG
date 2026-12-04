// Outil LMNP — lecture des dates et des périodes dans les NOMS de fichiers (04/12/2026, sorti de _lmnp.js : fichier trop gros).
// Mêmes règles pour les cases de « Ce qui manque », la recherche partout (trouverAilleurs) et les sociétés (_gestion.js).
// Fonctions pures, sans réseau (tests/audit-lmnp-0412.test.js).
// Date de dernière modification (fichier classé à la main dont le nom n'a pas de date)
// 04/12 (audit B7) : OneDrive donne l'heure UTC ; un fichier modifié le 31/12 à 23 h 30 à Paris est du 01/01 en UTC → date de Paris
export const dateModif = (iso) => {
  const s = String(iso || '');
  if (!/^20\d\d-\d\d-\d\d/.test(s)) return null;
  const t = /T\d\d:\d\d/.test(s) ? Date.parse(s) : NaN;
  const j = isFinite(t) ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(t)) : s.slice(0, 10);
  return { an: +j.slice(0, 4), mois: +j.slice(5, 7), jour: +j.slice(8, 10) };
};
// 04/12 (audit gestion-M9) : noms venus d'un Mac ou d'un iPhone en NFD (« e » + accent) : comparés en NFC
export const nfc = (s) => String(s == null ? '' : s).normalize('NFC');
// 04/12 (audit gestion-M7) : années citées dans le nom, hors date du début ; les numéros de formulaires fiscaux
// (2031, 2033, 2035, 2065, 2072) ne sont jamais des années (« Bilan et liasse 2072 »)
export const PREFIXE_DATE = /^\s*20\d\d(?:[-_. ]\d\d)?(?:[-_. ]\d\d)?(?!\d)/;
// 04/12 (audit 2) : aussi 2042, 2044, 2047 (déclarations perso) et 2050 à 2059 (liasse) : jamais des années
const FORMULAIRES = new Set([2031, 2033, 2035, 2042, 2044, 2047, 2050, 2051, 2052, 2053, 2054, 2055, 2056, 2057, 2058, 2059, 2065, 2072]);
// 04/12 (audit 3) : un montant dans le nom (« - 2040,00 € - », « 2 040 € », « 2025,00 € ») n'est pas une année :
// retiré avant toute lecture d'année ou de période (un montant ne change jamais la période d'un papier)
const MONTANT_VIRGULE = /(?<![\d,.])(?:\d{1,3}(?:[ \u00a0\u202f.]\d{3})+|\d+),\d\d(?!\d)(?:\s*(?:€|eur(?:os?)?\b))?/gi;
const MONTANT_EURO = /(?<![\d,.])(?:\d{1,3}(?:[ \u00a0\u202f.]\d{3})+|\d+)(?:[.,]\d\d)?\s*(?:€|eur(?:os?)?\b)/gi;
export const sansMontants = (s) => nfc(s).replace(MONTANT_VIRGULE, ' ').replace(MONTANT_EURO, ' ');
export function anneesCitees(nom) {
  const reste = sansMontants(nfc(nom).replace(PREFIXE_DATE, '')).replace(/\.[a-z0-9]{2,4}$/i, '');
  return [...new Set([...reste.matchAll(/(?<!\d)(20\d\d)(?!\d)/g)].map((m) => +m[1]).filter((a) => !FORMULAIRES.has(a)))];
}
// Nom sans date au début mais qui cite une seule année (« Othenys - Comptes annuels 2025.pdf ») : cette année-là
export function anneeDuNom(nom) {
  if (dateDuNom(nom)) return null;
  const a = anneesCitees(nom);
  return a.length === 1 ? { an: a[0], mois: null, jour: null } : null;
}
// Période citée dans le nom (« Releve_Poulet_2025_05 », « relevé de gérance novembre 2025 », « … mars ») : { an, mois } ou null
function periodeCitee(nom, d, moisSeul = true) {
  const reste = sansMontants(nfc(nom).replace(PREFIXE_DATE, '')).replace(/\.[a-z0-9]{2,4}$/i, '');
  let m = /(?<!\d)(20\d\d)[-_. ](0[1-9]|1[0-2])(?![\d])/.exec(reste);
  if (m) return { an: +m[1], mois: +m[2] };
  m = /(?<![\d/_.-])(0[1-9]|1[0-2])[-_. /](20\d\d)(?!\d)/.exec(reste);
  if (m) return { an: +m[2], mois: +m[1] };
  m = new RegExp(`(?<![a-zà-ÿ])(${MOIS_LONGS.join('|')})(?![a-zà-ÿ])(?:\\s+(20\\d\\d))?`, 'i').exec(reste);
  if (m) {
    const mois = MOIS_LONGS.findIndex((x) => new RegExp(`^${x}$`, 'i').test(m[1])) + 1;
    if (m[2]) return { an: +m[2], mois };
    if (moisSeul && d && d.mois) return { an: mois <= d.mois ? d.an : d.an - 1, mois };
  }
  return null;
}
// ---------- Règle unique : à quelle période appartient un document (04/12, audit 2) ----------
// Avant, cases(), fichierCouvreCase(), trouverAilleurs(), anneeRevenus(), exerciceDe() et demandeDe() avaient chacune leurs règles :
// un papier tardif qui cite son année (« Certificat de dépôt des comptes 2024 », « cotisations 2025 », « Décompte 2025 », « T2 2026 »)
// tombait dans l'année de sa date. Désormais toutes passent par periodeDuDocument :
//   1) année citée dans le nom : « exercice / revenus / cotisations / comptes AAAA » d'abord, sinon une seule année citée
//      (numéros de formulaires 2031, 2033, 2035, 2042, 2044, 2047, 2050-2059, 2065, 2072 exclus) → toujours cette année-là ;
//      sauf document annuel (avis, déclaration) qui cite « revenus AAAA » : il est de l'année AAAA + 1 ;
//   2) sinon la date, selon la sorte de document (clôture, revenus « apres », reçu en N+1, mois, trimestre, année).
const MARQUE = /\b(?:exercices?|revenus(?:\s+de\s+l.ann[ée]e)?|cotisations|comptes(?:\s+annuels)?)\s+(?:de\s+l.ann[ée]e\s+|du\s+|de\s+)?(20\d\d)(?!\d)/gi;
// Une date complète dans le nom (« du 02_01_2026 », « clos le 31_12_2025 ») est une date, pas l'année citée du document
const DATE_COMPLETE = /(?<!\d)(?:0?[1-9]|[12]\d|3[01])[_/.-](?:0?[1-9]|1[0-2])[_/.-]20\d\d(?!\d)/g;
export function anneesDuNom(nom) {
  const sansDates = sansMontants(nfc(nom).replace(PREFIXE_DATE, '')).replace(DATE_COMPLETE, ' ');
  const reste = sansDates.replace(/\.[a-z0-9]{2,4}$/i, '');
  const marquees = [...new Set([...reste.matchAll(MARQUE)].map((m) => +m[1]).filter((a) => !FORMULAIRES.has(a)))];
  const cites = anneesCitees(sansDates);
  const marquee = marquees.length === 1 ? marquees[0] : null;
  return { annee: marquee !== null ? marquee : marquees.length ? null : cites.length === 1 ? cites[0] : null, marquee, cites };
}
// Sorte de document : 'exercice' (clôture, liasse), 'revenus' (apres), 'recu' (an+1), 'mois', 'trimestre', 'an'
export const sorteDe = (doc = {}) => (doc.freq === 'an-1' || doc.cloture || doc.exerciceVu ? 'exercice' : doc.apres ? 'revenus' : doc.freq === 'an+1' ? 'recu' : doc.freq === 'mois' ? 'mois' : doc.freq === 'trimestre' ? 'trimestre' : 'an');
// 04/12 (audit 2) : trimestre cité dans le nom (« Estale AF T2 2026 », appel reçu en mars) : { an, q } ou null
export function trimestreCite(nom) {
  const m = /(?<![A-Za-z0-9])T([1-4])[\s_-]*(20\d\d)(?!\d)/.exec(sansMontants(nfc(nom).replace(PREFIXE_DATE, '')));
  return m ? { an: +m[2], q: +m[1] } : null;
}
// nom, date lue (dateDuNom / anneeDuNom / date de modification), doc (freq, cloture, apres, moisSuivant, couvrePrecedent),
// source 'nom' | 'cite' | 'modif' → { annee, mois?, trimestre? } ou null (période inconnue)
export function periodeDuDocument(nom, d, doc = {}, source = 'nom') {
  const s = sorteDe(doc);
  const { annee: Y0, marquee, cites } = anneesDuNom(nom);
  let Y = Y0;
  // papier de clôture daté (AAAA-MM…) qui cite seulement l'année de sa date, sans « exercice / comptes AAAA » : c'est l'année de
  // l'événement (« 2026-06-20 - PV AGO 2026 » approuve l'exercice 2025), pas l'exercice → règle de la date
  if (s === 'exercice' && marquee === null && d && source === 'nom' && Y === d.an && /^\s*20\d\d[-_. ](0[1-9]|1[0-2])(?!\d)/.test(nfc(nom))) Y = null;
  if (s === 'mois') {
    // date avec un mois : règle de moisCouvert (période citée seulement pour moisSuivant : « FAC-2026-02 » n'est pas un mois) ;
    // sans mois dans la date : mois cité dans le nom (« Relevé 2026-03 », « relevé de mars 2026 »)
    let p = d && d.mois ? moisCouvert(doc, d, nom) : periodeCitee(nom, d, !!doc.moisSuivant);
    if (!p) return null;
    if (Y !== null && p.an !== Y) p = { an: Y, mois: p.mois };
    return { annee: p.an, mois: p.mois };
  }
  if (s === 'trimestre') {
    const tq = trimestreCite(nom);
    if (tq) return { annee: tq.an, trimestre: tq.q };
    if (!d || !d.mois) return null;
    return { annee: Y !== null ? Y : d.an, trimestre: Math.ceil(d.mois / 3) };
  }
  // document annuel « sur les revenus 2025 » (avis, déclaration, avance de janvier) : papier de l'année 2026
  const rv = s === 'an' ? /\brevenus\s+(?:de\s+l.ann[ée]e\s+)?(20\d\d)(?!\d)/i.exec(sansMontants(nfc(nom).replace(PREFIXE_DATE, ''))) : null;
  if (rv && (Y === null || Y === +rv[1])) return { annee: +rv[1] + 1 };
  if (Y !== null) return { annee: Y };
  if (!d) return null;
  if (s === 'an') return { annee: d.an };
  if (s === 'revenus') {
    const avant = cites.filter((a) => a <= d.an);
    if (avant.length) return { annee: Math.max(...avant) };
    return { annee: d.mois && source !== 'cite' && d.mois <= (Number(doc.apres) || 6) ? d.an - 1 : d.an };
  }
  if (s === 'recu') {
    if (source === 'cite') return { annee: d.an };
    if (source === 'nom' && cites.includes(d.an - 1)) return { annee: d.an - 1 };
    return (d.mois || 1) <= 6 ? { annee: d.an - 1 } : null;
  }
  // exercice : nom daté avec un mois (AAAA-MM…) = date de réception → exercice précédent s'il est reçu de janvier à juillet ;
  // année seule au début (« 2025 - Bilan … ») = année de l'exercice ; nom daté au 31/12 = date de clôture ;
  // reçu après juillet : seulement si le nom cite l'exercice ; plusieurs années citées dont l'année d'avant : celle-ci
  if (source === 'modif') return { annee: d.an - 1 };
  if (source === 'cite') return { annee: d.an };
  if (!/^\s*20\d\d[-_. ](0[1-9]|1[0-2])(?!\d)/.test(nfc(nom))) return { annee: d.an };
  if (d.mois === 12 && d.jour === 31) return { annee: d.an };
  if (cites.includes(d.an - 1)) return { annee: d.an - 1 };
  const anciens = cites.filter((a) => a < d.an - 1);
  if (anciens.length === 1 && !cites.includes(d.an)) return { annee: anciens[0] };
  if (d.mois <= 7) return { annee: d.an - 1 };
  return null;
}
// Mois couvert par un fichier d'un document mensuel (même règle pour les cases et la recherche partout)
// couvrePrecedent (26/11, LCL) : relevé daté des premiers jours du mois (5 février) = relevé du mois précédent (janvier)
// 04/12 (audit LMNP-H1) : moisSuivant (relevé de gérance de novembre reçu début décembre) : un fichier nommé à sa date
// de réception (AAAA-MM-JJ, collecte des mails) couvre le mois précédent, sauf si le nom cite la période ;
// un nom AAAA-MM sans jour (robots : période du document) garde son mois.
const precedent = (d) => (d.mois === 1 ? { an: d.an - 1, mois: 12 } : { an: d.an, mois: d.mois - 1 });
export function moisCouvert(doc, d, nom) {
  if (!d || !d.mois) return d;
  if (doc.couvrePrecedent && d.jour && d.jour <= 12) return precedent(d);
  if (doc.moisSuivant && !doc.couvrePrecedent && d.jour) return periodeCitee(nom, d) || precedent(d);
  return d;
}
// Année d'un document « reçu en N+1 » (attestation d'intérêts…) et exercice d'un papier de clôture : règle unique (periodeDuDocument)
export const recuPour = (nom, d, source = 'nom') => { const p = periodeDuDocument(nom, d, { freq: 'an+1' }, source); return p ? p.annee : null; };
export const exerciceDe = (nom, d, source = 'nom') => { const p = periodeDuDocument(nom, d, { freq: 'an-1' }, source); return p ? p.annee : null; };
// Date lue au début du nom : « 2026-05-19 - … », « 2026-05 - … », « 2026 - … »
// 20/11 (audit) : nom avec l'année seule (« 2025 - Relevé n°12 du 31_12_2025 - … ») : le mois est lu dans
// « du JJ_MM_AAAA », « du JJ/MM/AAAA » ou « daté du JJ mois » (relevé du 31_12 = décembre).
const MOIS_LONGS = ['janvier', 'f[ée]vrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'ao[ûu]t', 'septembre', 'octobre', 'novembre', 'd[ée]cembre'];
const DU_DATE = /\bdu\s+(0?[1-9]|[12]\d|3[01])[_/.-](0?[1-9]|1[0-2])[_/.-](20\d\d)(?!\d)/i;
const DATE_DU_MOIS = new RegExp(`\\bdat[ée]e? du\\s+(0?[1-9]|[12]\\d|3[01])(?:er)?\\s+(${MOIS_LONGS.join('|')})(?:\\s+(20\\d\\d))?`, 'i');
export function dateDuNom(nom) {
  const s = String(nom || '');
  const m = /^\s*(20\d\d)(?:[-_. ](0[1-9]|1[0-2]))?(?:[-_. ](0[1-9]|[12]\d|3[01]))?(?!\d)/.exec(s);
  if (!m) return null;
  if (!m[2]) {
    const d = DU_DATE.exec(s);
    // 20/11 (contre-audit) : « 2025 - Relevé n°12 du 02_01_2026 » = relevé de décembre 2025 arrêté début janvier
    if (d && +d[3] === +m[1] + 1 && +d[2] === 1) return { an: +m[1], mois: 12, jour: null };
    if (d) return { an: +d[3], mois: +d[2], jour: +d[1] };
    const t = DATE_DU_MOIS.exec(s);
    if (t) return { an: t[3] ? +t[3] : +m[1], mois: MOIS_LONGS.findIndex((x) => new RegExp(`^${x}$`, 'i').test(t[2])) + 1, jour: +t[1] };
  }
  return { an: +m[1], mois: m[2] ? +m[2] : null, jour: m[3] ? +m[3] : null };
}
// Année passée par l'appli (route ou outil) : un entier de 2015 à 2100, sinon null
export function anValide(an) {
  const t = typeof an === 'number' ? String(an) : String(an == null ? '' : an).trim();
  return /^\d{4}$/.test(t) && +t >= 2015 && +t <= 2100 ? +t : null;
}
// ---------- Années d'une DEMANDE envoyée par mail (04/12, audit 3) ----------
// Avant, demandeDe lisait toutes les années du mail comme un nom de fichier : « Bonne année 2026 », « avant le 15 mai 2026 »,
// « ma demande du 4 novembre 2026 » faisaient d'une vraie demande du bilan 2025 une demande « pour une autre année ».
// Désormais seule compte une année collée aux mots du papier (« bilan 2024 », « liasse fiscale 2024 », « revenus 2025 »,
// « exercice clos le 31/12/2024 ») ; les dates écrites (« 15 mai 2026 », « 04/11/2026 ») et les vœux sont ignorés.
// Document annuel (avis, déclaration) « sur les revenus AAAA » : papier de l'année AAAA + 1, comme periodeDuDocument.
const sansAccents = (s) => nfc(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const MOIS_TXT = '(?:janv(?:ier)?|fevr?(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|aout|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|dec(?:embre)?)\\.?';
const DATE_MOTS = new RegExp(`(?<![\\d])\\d{1,2}(?:er)?[ \\t]+${MOIS_TXT}[ \\t]+(20\\d\\d)(?!\\d)`, 'g');
const DATE_CHIFFRES = /(?<!\d)\d{1,2}[/._-]\d{1,2}[/._-](20\d\d)(?!\d)/g;
const CLOS_LE = new RegExp(`\\b(?:clos|close|cloture|arrete)e?s?[ \\t]+(?:le|au)[ \\t]+(?:\\d{1,2}[/._-]\\d{1,2}[/._-]|\\d{1,2}(?:er)?[ \\t]+${MOIS_TXT}[ \\t]+)(20\\d\\d)(?!\\d)`, 'g');
const PAPIER_AN = /\b(?:bilans?|liasses?|fec|plaquettes?|releves?|attestations?|avis|declarations?|ifu|taxes?|appels?|decomptes?|factures?|comptes|exercices?|revenus|cotisations|clos|clotures?|impots?|grand[- ]livre|balance|approbation|pv|proces[- ]verbal)\b((?:[ \t]+[^\s.!?;:,()]+){0,3}?)[ \t]+(20\d\d)(?!\d)/g;
export function anneesDemandees(texte, doc = {}) {
  const t = sansAccents(texte)
    .replace(/(?:bonne|heureuse)[ \t]+annee[ \t]+20\d\d|v(?:oe|œ)ux[^\n.!]{0,40}?20\d\d/g, ' ')
    .replace(CLOS_LE, 'clos $1').replace(DATE_MOTS, ' ').replace(DATE_CHIFFRES, ' ');
  const annuel = sorteDe(doc) === 'an';
  const ans = new Set();
  for (const m of t.matchAll(PAPIER_AN)) {
    const a = +m[2];
    if (FORMULAIRES.has(a)) continue;
    ans.add(annuel && /revenus(?:[ \t]+de[ \t]+l.annee)?[ \t]*$/.test(m[0].slice(0, -4)) ? a + 1 : a);
  }
  return [...ans];
}
