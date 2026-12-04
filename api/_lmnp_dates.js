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
const FORMULAIRES = new Set([2031, 2033, 2035, 2065, 2072]);
export function anneesCitees(nom) {
  const reste = nfc(nom).replace(PREFIXE_DATE, '').replace(/\.[a-z0-9]{2,4}$/i, '');
  return [...new Set([...reste.matchAll(/(?<!\d)(20\d\d)(?!\d)/g)].map((m) => +m[1]).filter((a) => !FORMULAIRES.has(a)))];
}
// Nom sans date au début mais qui cite une seule année (« Othenys - Comptes annuels 2025.pdf ») : cette année-là
export function anneeDuNom(nom) {
  if (dateDuNom(nom)) return null;
  const a = anneesCitees(nom);
  return a.length === 1 ? { an: a[0], mois: null, jour: null } : null;
}
// Période citée dans le nom (« Releve_Poulet_2025_05 », « relevé de gérance novembre 2025 », « … mars ») : { an, mois } ou null
function periodeCitee(nom, d) {
  const reste = nfc(nom).replace(PREFIXE_DATE, '').replace(/\.[a-z0-9]{2,4}$/i, '');
  let m = /(?<!\d)(20\d\d)[-_. ](0[1-9]|1[0-2])(?![\d])/.exec(reste);
  if (m) return { an: +m[1], mois: +m[2] };
  m = /(?<![\d/_.-])(0[1-9]|1[0-2])[-_. /](20\d\d)(?!\d)/.exec(reste);
  if (m) return { an: +m[2], mois: +m[1] };
  m = new RegExp(`(?<![a-zà-ÿ])(${MOIS_LONGS.join('|')})(?![a-zà-ÿ])(?:\\s+(20\\d\\d))?`, 'i').exec(reste);
  if (m) {
    const mois = MOIS_LONGS.findIndex((x) => new RegExp(`^${x}$`, 'i').test(m[1])) + 1;
    if (m[2]) return { an: +m[2], mois };
    if (d && d.mois) return { an: mois <= d.mois ? d.an : d.an - 1, mois };
  }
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
// Année des revenus d'un document « reçu en N+1 » (attestation d'intérêts…) : reçu au 1er semestre de N+1, ou plus tard si le nom
// cite N (« 2026-11 - BRED - Attestation intérêts prêt 2025 ») ; nom sans date qui cite une seule année : cette année (audit chain-H5)
export function recuPour(nom, d, source = 'nom') {
  if (!d) return null;
  if (source === 'cite') return d.an;
  if (source === 'nom' && anneesCitees(nom).includes(d.an - 1)) return d.an - 1;
  return (d.mois || 1) <= 6 ? d.an - 1 : null;
}
// Exercice d'un papier de clôture (liasse, bilan) : source 'nom' (date au début du nom), 'cite' (année citée seule), 'modif' (classé par Franck)
// - nom daté avec un mois (AAAA-MM…) = date de réception → exercice précédent s'il est reçu de janvier à juillet ;
// - année seule au début (« 2025 - Bilan … ») = année de l'exercice ; nom daté au 31/12 = date de clôture ;
// - reçu après juillet : seulement si le nom cite l'exercice ; 04/12 (audit) : un nom qui cite un exercice plus ancien
//   (« 2026-11-25 - Liasse corrigée 2024 ») est cet exercice-là, jamais celui d'avant la réception.
export function exerciceDe(nom, d, source = 'nom') {
  if (!d) return null;
  if (source === 'modif') return d.an - 1;
  if (source === 'cite') return d.an;
  if (!/^\s*20\d\d[-_. ](0[1-9]|1[0-2])(?!\d)/.test(nfc(nom))) return d.an;
  if (d.mois === 12 && d.jour === 31) return d.an;
  const cites = anneesCitees(nom);
  if (cites.includes(d.an - 1)) return d.an - 1;
  const anciens = cites.filter((a) => a < d.an - 1);
  if (anciens.length === 1 && !cites.includes(d.an)) return anciens[0];
  if (d.mois <= 7) return d.an - 1;
  return null;
}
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
