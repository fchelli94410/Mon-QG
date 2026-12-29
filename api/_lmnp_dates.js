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
// 04/12 (audit 6, C) : « 2026-Q1 - Appel de fonds » : l'année collée à un trimestre n'est pas une date du début (elle reste au trimestre)
export const PREFIXE_DATE = /^\s*20\d\d(?![-_. ]?[TQ][1-4](?![A-Za-z0-9]))(?:[-_. ]\d\d)?(?:[-_. ]\d\d)?(?!\d)/;
// 04/12 (audit 2) : aussi 2042, 2044, 2047 (déclarations perso) et 2050 à 2059 (liasse) : jamais des années
const FORMULAIRES = new Set([2031, 2033, 2035, 2042, 2044, 2047, 2050, 2051, 2052, 2053, 2054, 2055, 2056, 2057, 2058, 2059, 2065, 2072]);
// 04/12 (audit 3) : un montant dans le nom (« - 2040,00 € - », « 2 040 € », « 2025,00 € ») n'est pas une année :
// retiré avant toute lecture d'année ou de période (un montant ne change jamais la période d'un papier)
const MONTANT_VIRGULE = /(?<![\d,.])(?:\d{1,3}(?:[ \u00a0\u202f.]\d{3})+|\d+),\d\d(?!\d)(?:\s*(?:€|eur(?:os?)?\b))?/gi;
const MONTANT_EURO = /(?<![\d,.])(?:\d{1,3}(?:[ \u00a0\u202f.]\d{3})+|\d+)(?:[.,]\d\d)?\s*(?:€|eur(?:os?)?\b)/gi;
export const sansMontants = (s) => nfc(s).replace(MONTANT_VIRGULE, ' ').replace(MONTANT_EURO, ' ');
// ---------- Écritures d'une période ramenées à UNE forme (04/12, audit 5) ----------
// Avant, chaque lecteur (trimestreCite, moisAvecAnnee, periodeCitee) avait ses motifs : « 2025-Q4 », « 4T2025 », « déc 2025 »,
// « Dec. 2025 », « du 01-12-2025 au 31-12-2025 » n'étaient pas lus et la date de réception l'emportait (appel 2025-Q4 reçu
// en janvier compté au T1 2026). Désormais le nom est d'abord normalisé : trimestre → « T4 2025 », mois abrégé FR/EN →
// « décembre 2025 », plage d'un mois → « décembre 2025 », d'un trimestre → « T4 2025 », d'une année → « année 2025 ».
// Les montants sont retirés AVANT (sansMontants) : un montant n'est jamais lu comme une année.
const NOMS_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const ABREGES = [/^(?:janv?|january)$/i, /^(?:f[ée]vr?|feb|february)$/i, /^(?:mar|march)$/i, /^(?:avr|apr|april)$/i, /^may$/i, /^(?:jun|june)$/i,
  /^(?:juil|jul|july)$/i, /^(?:ao[ûu]|aug|august)$/i, /^(?:sept?|september)$/i, /^(?:oct|october)$/i, /^(?:nov|november)$/i, /^(?:d[ée]c|december)$/i];
const ABREGE = 'janv?|january|f[ée]vr?|feb|february|mar|march|avr|apr|april|may|jun|june|juil|jul|july|ao[ûu]|aug|august|sept?|september|oct|october|nov|november|d[ée]c|december';
// 05/12 (audit 12, M1) : une date écrite en MOTS (« 10 décembre 2025 », « 1er janvier 2026 », « 10 déc. 2025 », « 10 dec 2025 »,
// « 2 May 2026 ») est d'abord réécrite en chiffres (« 10.12.2025 ») AU TOUT DÉBUT de chaque lecture (lu) : ensuite une seule
// lecture, la même que pour « 10.12.2025 » (mot d'introduction propre / autre chose, retrait du texte, anneesCitees, sortes de dates).
// Avant, DATE_TEXTE ne lisait que les chiffres : « Bilan LMNP du 15 avril 2026 » citait l'année 2026 (exercice 2026 au lieu de 2025),
// « Relevé Poulet émis le 10 décembre 2025 » était lu « décembre 2025 » (période citée) au lieu de novembre.
const MOIS_LONGS = ['janvier', 'f[ée]vrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'ao[ûu]t', 'septembre', 'octobre', 'novembre', 'd[ée]cembre'];
const numMois = (x) => { const i = MOIS_LONGS.findIndex((r) => new RegExp(`^${r}$`, 'i').test(x)); return i >= 0 ? i + 1 : ABREGES.findIndex((r) => r.test(x)) + 1; };
// 05/12 (audit 13, M3) : un nombre après un mot de référence (lot, n°, réf, pièce, appt, appartement, bâtiment, porte, numéro) n'est
// pas un jour : « Relevé de gérance Lot 3 novembre 2025 » cite novembre 2025 (pas le 03.11.2025) ; même exclusion que DATE_TEXTE.
const REFERENCE = '(?:lots?|r[ée]f(?:[ée]rence)?s?|n[°o]|num(?:[ée]ro)?s?|pi[èe]ces?|appts?|appartements?|b[âa]t(?:iment)?s?|portes?)';
const DATE_EN_MOTS = new RegExp(`(?<!\\d)(?<!(?:^|[^a-zà-ÿ])${REFERENCE}\\.?[\\s_:-]*)(0?[1-9]|[12]\\d|3[01])(?:\\s?(?:er|ᵉʳ))?[\\s_-]+(${MOIS_LONGS.join('|')}|${ABREGE})\\.?(?![a-zà-ÿ])[\\s_-]*(20\\d\\d)(?!\\d)`, 'gi');
const deux = (n) => String(n).padStart(2, '0');
// Nom prêt à lire : NFC, dates en mots → « jj.mm.aaaa »
export const lu = (nom) => nfc(nom).replace(DATE_EN_MOTS, (x, j, m, a) => `${deux(j)}.${deux(numMois(m))}.${a}`);
const MOIS_ABREGE = new RegExp(`(?<![a-zà-ÿ])(${ABREGE})(?:\\.|(?![a-zà-ÿ]))[\\s_-]*(20\\d\\d)(?!\\d)`, 'gi');
const PLAGE = /(?:\bdu\s+)?(?<!\d)(0?[1-9]|[12]\d|3[01])([-_/. ])(0?[1-9]|1[0-2])\2(20\d\d)\s+(?:au|à|-)\s+(0?[1-9]|[12]\d|3[01])([-_/. ])(0?[1-9]|1[0-2])\6(20\d\d)(?!\d)/gi;
// ---------- Dates complètes : lues et RETIRÉES en une seule étape (04/12, audit 8) ----------
// Avant, une date complète n'était retirée que pour certains séparateurs (tirets, soulignés) : « du 15-12-2025 Q1 2026 » était
// retirée mais « 15.12.2025 Q1 2026 », « émis le 15/12/2025 » ou « du 05 02 2026 » laissaient leurs morceaux aux lecteurs de
// trimestre et de mois (« 2025 Q1 2026 » → T1 2025, « 02 2026 » → février). Désormais toute date « jj?mm?aaaa » ou « aaaa?mm?jj »
// (séparateur espace, -, _, . ou /, le même deux fois ; « du », « le », « émis le », « daté du » devant) est lue comme une date
// (datesCitees, pour moisCouvert) et retirée du texte AVANT toute lecture de trimestre, de mois ou d'année. Un numéro de pièce
// (« 15-12-2025-0045 », « FAC-2026-02-12-623 ») ou une date après un mot de référence (« lot 03 12 2025 ») n'est pas une date.
// 05/12 (audit 14, m3) : seulement si le mot de référence est suivi d'un NUMÉRO puis de la date, c.-à-d. date à espaces (« lot 03 12 2025 » :
// 03 peut être le numéro). Une date à points, tirets, barres ou soulignés n'est jamais un numéro : « appartement 30.11.2025 »,
// « Quittance appartement 01.12.2025 », « 2 pièces 15.03.2026 » gardent leur date (avant : plus de période, case « manque » + « à classer »).
const REF_AVANT = new RegExp(`(?:^|[^a-zà-ÿ])${REFERENCE}\\.?[\\s_:-]*$`, 'i');
const DATE_TEXTE = /(?:(?<![a-zà-ÿ])([ée]mise?s?\s+le|dat[ée]e?s?\s+du|arr[êe]t[ée]e?s?\s+au|clos(?:es?)?\s+le|du|au|le)\s+)?(?<![\d])(?:(20\d\d)([-_./ ])(0[1-9]|1[0-2])\3(0[1-9]|[12]\d|3[01])|(0?[1-9]|[12]\d|3[01])([-_./ ])(0?[1-9]|1[0-2])\7(20\d\d))(?!\d)(?![-_./]\d)/gi;
// 05/12 (audit 11) : la sorte d'une date dépend du mot qui la RATTACHE, pas de la présence d'un mot d'introduction.
// Date PROPRE du document : « du », « au », « arrêté au », « daté du », « émis le », « clos le », « le » seul, ou date NUE (dans un nom de
// fichier, une date nue est presque toujours celle du document : « Bilan LMNP 15.04.2026 », « Releve BRED 30.11.2025 »).
// Date d'une AUTRE chose (ignorée pour la période) : après un verbe ou un nom qui la rattache ailleurs : « né(e) le », « envoyé(e) le »,
// « payé(e) le », « reçu(e) le », « signé(e) le », « versé(e) le », « échéance (le|du|au) », « bail / prêt / emprunt / contrat / acte /
// avenant / promesse / compromis / naissance / jugement du » (« PV AGO du … » reste la date du PV). Toutes les dates sont retirées du
// texte : l'année d'une date, propre ou non, n'est JAMAIS relue comme une année citée (anneesCitees).
// (Audit 10 : « le » seul et date nue étaient ignorés → « Bilan LMNP 15.04.2026 » lu exercice 2026 par son année, relevés sans période.)
// 05/12 (audit 12, m1) : aussi les dates de PAIEMENT : « à régler / à payer (le|au|avant le) », « prélevé(e) le », « prélèvement (le|du|au) »,
// « virement (le|du|au) », « (date) limite », « valeur », « exigible », « avant le » (« 2025-12-10 - Relevé Poulet - à régler 31.12.2025 »
// = novembre par la tête de réception, pas décembre par une date d'arrêté).
// 05/12 (audit 13, M2) : plus « valeur » : « valeur au 31.12.2025 » est une date d'ARRÊTÉ (relevé de portefeuille, attestation
// d'intérêts) = date propre (« 2026-03-10 - Relevé portefeuille titres valeur au 31.12.2025 » = 2025, pas 2026).
// 05/12 (audit 13, M1) : les mots d'EXIGIBILITÉ (« exigible au », « (date) limite », « à payer / à régler (avant le) », « avant le »,
// « échéance ») sont mis à part : pour un APPEL DE FONDS (trimestriel), cette date est le 1er jour du trimestre appelé, donc la date
// propre (« 2025-12-15 - Appel de fonds Citya - exigible au 01.01.2026 » = T1 2026, comme « Appel de fonds Citya 01-10-2025 » = T4 2025).
// Pour les autres papiers (taxe foncière « à payer avant le 15-10-2026 », factures, relevés) elle reste la date d'une autre chose.
// Réglage par document : doc.exigibilitePropre (config).
// 05/12 (audit 14, m1) : par défaut seulement pour un APPEL DE FONDS (document trimestriel « copro », ou nom « appel de fonds /
// de provisions / de charges », « AF ») : avant, tout trimestriel (« Relevé excédent - échéance 31.03.2026 ») prenait son échéance
// pour sa date. Et même pour un appel, une exigibilité à PLUS DE 4 MOIS de la tête de réception (« 2025-11-05 - Appel de fonds
// travaux - échéance 01.04.2026 ») n'est pas le trimestre appelé : un appel trimestriel part au plus un trimestre (+ un mois de
// battement) avant son 1er jour ; au-delà, c'est un échéancier (travaux votés en AG) → date d'une autre chose, le papier se lit
// comme sans elle (tête de réception, T4 2025). Choix plutôt que « à classer » : même lecture que le même nom sans l'échéance.
const AUTRE_CHOSE_TOUJOURS = [
  '(?:n[ée]e?s?|envoy[ée]e?s?|pay[ée]e?s?|re[çc]ue?s?|sign[ée]e?s?|vers[ée]e?s?|pr[ée]lev[ée]e?s?)[\\s_-]+le',
  '(?:bail|baux|pr[êe]ts?|emprunts?|contrats?|actes?|avenants?|promesses?|compromis|naissance|jugement)[\\s_-]+du',
  '(?:pr[ée]l[èe]vements?|virements?)(?:[\\s_-]+(?:le|du|au|[àa]))?',
];
const EXIGIBILITE = [
  '[ée]ch[ée]ances?(?:[\\s_-]+(?:le|du|au))?',
  '[àa][\\s_-]+(?:r[ée]gler|payer)(?:[\\s_-]+(?:le|au|avant(?:[\\s_-]+le)?))?',
  '(?:exigibles?|(?:date[\\s_-]+)?limite)(?:[\\s_-]+(?:le|du|au|[àa]))?',
  'avant(?:[\\s_-]+le)?',
];
const autreChose = (l) => new RegExp('(?:^|[^a-zà-ÿ])(?:' + l.join('|') + ')[\\s_-]*$', 'i');
const AUTRE_CHOSE = autreChose([...AUTRE_CHOSE_TOUJOURS, ...EXIGIBILITE]), AUTRE_CHOSE_SAUF_EXIGIBLE = autreChose(AUTRE_CHOSE_TOUJOURS);
// La date d'exigibilité est-elle la date propre de ce document ? (appels de fonds : oui)
const APPEL_FONDS = /appels?[\s_-]+(?:de[\s_-]+|d['’][\s_-]*)?(?:fonds|provisions?|charges)|(?<![A-Za-z])AF(?![A-Za-z])/i;
const exigibilitePropre = (doc, nom = '') => !!doc && !!(doc.exigibilitePropre ?? (doc.freq === 'trimestre' && (doc.id === 'copro' || APPEL_FONDS.test(nfc(nom)))));
export const EXIGIBILITE_MOIS_MAX = 4;
// propres : date du document (pas d'une autre chose) ; nues : date propre sans aucun mot d'introduction (« Relevé LCL 15.01.2026 »)
function lireDates(s, exigible = false) {
  const autre = exigible ? AUTRE_CHOSE_SAUF_EXIGIBLE : AUTRE_CHOSE;
  const dates = [], propres = [], nues = [], exigibles = [];
  const texte = String(s).replace(DATE_TEXTE, (x, intro, a1, s1, m1, j1, j2, s2, m2, a2, pos, tout) => {
    if (!intro && (s1 || s2) === ' ' && REF_AVANT.test(tout.slice(0, pos))) return x; // « lot 03 12 2025 » : numéro, pas une date
    dates.push(a1 ? { an: +a1, mois: +m1, jour: +j1 } : { an: +a2, mois: +m2, jour: +j2 });
    const avant = tout.slice(0, pos) + (intro || '');
    const propre = !autre.test(avant);
    propres.push(propre);
    nues.push(propre && !intro);
    exigibles.push(propre && exigible && AUTRE_CHOSE.test(avant)); // propre seulement grâce à la règle d'exigibilité
    return ' ';
  });
  return { texte, dates, propres, nues, exigibles };
}
const lirePlages = (s) => String(s).replace(PLAGE, (x, j1, s1, m1, a1, j2, s2, m2, a2) => {
  if (a1 !== a2) return ' ';
  const [p, q] = [+m1, +m2];
  if (p === q) return ` ${NOMS_MOIS[p - 1]} ${a1} `;
  if (q === p + 2 && p % 3 === 1) return ` T${(p + 2) / 3} ${a1} `;
  // 05/12 (audit 11) : autre plage dans une même année (« du 05.07.2025 au 05.08.2025 ») : son année reste citée
  return p === 1 && q === 12 ? ` année ${a1} ` : ` ${a1} `;
});
// Dates complètes citées dans le nom, hors date du début et hors plages (« du 01-10-2025 au 31-12-2025 ») : [{ an, mois, jour }]
export const datesCitees = (nom) => lireDates(lirePlages(sansMontants(lu(nom).replace(PREFIXE_DATE, '')))).dates;
// Première date PROPRE du document écrite au milieu du nom (« du 30 11 2025 », « arrêté au 31.12.2025 », « émis le 05/02/2026 ») ou null
// 05/12 (audit 14, m1) : une date d'exigibilité à plus de EXIGIBILITE_MOIS_MAX mois après la tête de réception est sautée
const lirePropre = (nom, doc) => {
  const l = lireDates(lirePlages(sansMontants(lu(nom).replace(PREFIXE_DATE, ''))), exigibilitePropre(doc, nom));
  const t = TETE_JOUR.test(lu(nom)) ? dateDuNom(nom) : null;
  const loin = (d) => !!t && Date.UTC(d.an, d.mois - 1, d.jour) > Date.UTC(t.an, (t.mois || 1) - 1 + EXIGIBILITE_MOIS_MAX, t.jour || 1);
  const i = l.propres.findIndex((p, k) => p && !(l.exigibles[k] && loin(l.dates[k])));
  return i < 0 ? null : { date: l.dates[i], nue: l.nues[i] };
};
export const datePropre = (nom, doc) => { const p = lirePropre(nom, doc); return p ? p.date : null; };
const ORDINAUX_T = { premier: 1, deuxieme: 2, second: 2, troisieme: 3, quatrieme: 4 };
const sansAccent = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export function normaliserPeriodes(s) {
  return lireTrimestres(lireDates(lirePlages(s)).texte
    .replace(MOIS_ABREGE, (x, m, a) => ` ${NOMS_MOIS[ABREGES.findIndex((r) => r.test(m))]} ${a} `));
}
// ---------- Trimestres : une seule lecture (04/12, audit 7, M1) ----------
// Avant, quatre remplacements enchaînés (« T4 2025 », « 4T2025 », « 4e trimestre 2025 », puis « 2025-Q4 ») : selon leur ordre, une
// année isolée plus loin (« Appel de fonds 2025-Q4 - 2026-01-08 », « 2025 T4 - 2026 », « 2025T4 2026 ») passait pour celle du
// trimestre. Désormais on repère d'abord TOUS les jetons trimestre avec l'année collée avant et/ou après (séparateur -, _, espace
// ou rien), puis on tranche de gauche à droite : l'année la plus collée gagne (rien < - ou _ < espace < plus long : « 2025-Q4 2026 »
// et « 2025T4 2026 » → T4 2025 ; « solde 2025 - T1 2026 » → T1 2026). À écart égal, « Q » se lit à l'anglaise après l'année
// (« 2025 Q4 2026 » → T4 2025) et « T » à la française devant son année (« régul 2025 T1 2026 », vrai nom Citya → T1 2026). Une année prise
// par un trimestre précédent ne sert pas deux fois (« T2-2026 T1 2026 » → T2 2026 puis T1 2026).
// Formes : « T4 » / « Q4 » (année avant ou après), « 4T » (après), « 4e trimestre », « quatrième trim. » (après).
const ecart = (sep) => (sep === '' ? 0 : /^[-_]$/.test(sep) ? 1 : sep === ' ' ? 2 : 2 + sep.length);
const T_OU_Q = /(?:(?<![A-Za-z0-9])|(?<=(?<!\d)20\d\d))[TQ]([1-4])(?=[^A-Za-z0-9]|$|20\d\d(?!\d))|(?<![A-Za-z0-9])([1-4])\s?T(?=[\s_-]*20\d\d(?!\d))/g;
const ORDINAL_T = /(?<![\wà-ÿ])(?:([1-4])\s*(?:er|[eè]re|re|e|[eè]me|ᵉʳ|ᵉ)?|(premier|deuxi[eè]me|second|troisi[eè]me|quatri[eè]me))[\s_-]+trim(?:estre|\.)?(?:[\s_-]*de\s+l.ann[ée]e)?(?=[\s_-]*20\d\d(?!\d))/gi;
function lireTrimestres(s) {
  const jetons = [...[...s.matchAll(T_OU_Q)].map((m) => ({ debut: m.index, fin: m.index + m[0].length, q: +(m[1] || m[2]), avantPermis: !!m[1], q4: m[0][0] === 'Q' })),
    ...[...s.matchAll(ORDINAL_T)].map((m) => ({ debut: m.index, fin: m.index + m[0].length, q: m[1] ? +m[1] : ORDINAUX_T[sansAccent(m[2])], avantPermis: false, q4: false }))]
    .sort((a, b) => a.debut - b.debut).filter((t, i, l) => !l.slice(0, i).some((u) => t.debut < u.fin));
  const prises = new Set(), choix = [];
  for (const t of jetons) {
    const av = t.avantPermis ? /(?<!\d)(20\d\d)([\s_-]*)$/.exec(s.slice(0, t.debut)) : null;
    const ap = /^([\s_-]*)(20\d\d)(?!\d)/.exec(s.slice(t.fin));
    const iAp = ap ? t.fin + ap[1].length : -1;
    const cAv = av && !prises.has(av.index) && !choix.some((c) => av.index < c.fin) ? { an: av[1], debut: av.index, fin: t.fin, sep: ecart(av[2]), i: av.index } : null;
    const cAp = ap && !prises.has(iAp) ? { an: ap[2], debut: t.debut, fin: iAp + 4, sep: ecart(ap[1]), i: iAp } : null;
    const c = cAv && (!cAp || cAv.sep < cAp.sep || (cAv.sep === cAp.sep && t.q4)) ? cAv : cAp;
    if (!c) continue;
    prises.add(c.i);
    choix.push({ ...c, q: t.q });
  }
  let r = '', i = 0;
  for (const c of choix) { r += `${s.slice(i, c.debut)} T${c.q} ${c.an} `; i = c.fin; }
  return r + s.slice(i);
}
// Nom sans la date du début ni les montants, périodes normalisées : ce que lisent tous les lecteurs de période
// Mots propres d'un papier annuel pris l'année suivante (limiteAnSuivant, COL13)
export const ANNUEL_PROPRE = /\bexports?\b|historique des transactions|r[ée]gularisation|d[ée]compte annuel/i;
const resteDuNom = (nom) => normaliserPeriodes(sansMontants(lu(nom).replace(PREFIXE_DATE, '')));
// 05/12 (audit 11, G1) : toutes les dates complètes (propres ou d'une autre chose) sont retirées AVANT de chercher des années :
// « Bilan LMNP 15.04.2026 » ne cite pas l'année 2026, « Plaquette envoyée le 02 05 2026 » non plus (une plage garde son année)
export function anneesCitees(nom) {
  const reste = lireDates(lirePlages(sansMontants(lu(nom).replace(PREFIXE_DATE, '')))).texte.replace(/\.[a-z0-9]{2,4}$/i, '');
  return [...new Set([...reste.matchAll(/(?<!\d)(20\d\d)(?!\d)/g)].map((m) => +m[1]).filter((a) => !FORMULAIRES.has(a)))];
}
// Nom sans date au début mais qui cite une seule année (« Othenys - Comptes annuels 2025.pdf ») : cette année-là ;
// 05/12 (audit 11) : sinon sa date propre (« Releve BRED 30.11.2025 », « Bilan LMNP 15.04.2026 ») : le fichier reste daté
export function anneeDuNom(nom) {
  if (dateDuNom(nom)) return null;
  const a = anneesCitees(nom);
  return a.length === 1 ? { an: a[0], mois: null, jour: null } : datePropre(nom);
}
// Période citée dans le nom (« Releve_Poulet_2025_05 », « relevé de gérance novembre 2025 », « … mars ») : { an, mois } ou null
// 04/12 (audit 5) : un seul lecteur du mois avec son année (moisAvecAnnee), puis le mois seul (« relevé de mars »)
function periodeCitee(nom, d, moisSeul = true) {
  const c = moisAvecAnnee(nom);
  if (c) return c;
  const reste = resteDuNom(nom).replace(/\.[a-z0-9]{2,4}$/i, '');
  const m = new RegExp(`(?<![a-zà-ÿ])(${MOIS_LONGS.join('|')})(?![a-zà-ÿ])(?:\\s+(20\\d\\d))?`, 'i').exec(reste);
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
// Une date complète dans le nom (« du 02_01_2026 », « clos le 31 12 2025 ») est une date, pas l'année citée du document :
// déjà retirée par resteDuNom (audit 8, quel que soit le séparateur)
export function anneesDuNom(nom) {
  const sansDates = resteDuNom(nom);
  const reste = sansDates.replace(/\.[a-z0-9]{2,4}$/i, '');
  const marquees = [...new Set([...reste.matchAll(MARQUE)].map((m) => +m[1]).filter((a) => !FORMULAIRES.has(a)))];
  const cites = anneesCitees(sansDates);
  const marquee = marquees.length === 1 ? marquees[0] : null;
  return { annee: marquee !== null ? marquee : marquees.length ? null : cites.length === 1 ? cites[0] : null, marquee, cites };
}
// Sorte de document : 'exercice' (clôture, liasse), 'revenus' (apres), 'recu' (an+1), 'mois', 'trimestre', 'an'
// D134 (P12, C4) : papier des revenus (« apres ») reçu au plus tard à la fin du mois « rattache » (sinon « apres ») → revenus de l'année
// d'avant. « rattache » sépare la date de rangement de la date de collecte (« apres », agenda) : un justificatif fiscal reçu avant la
// déclaration de juin sert aux revenus de l'année d'avant (calendrier impots.gouv : déclaration en mai-juin N+1).
export const moisRattache = (doc = {}) => Number(doc.rattache || doc.apres) || 6;
export const sorteDe = (doc = {}) => (doc.freq === 'an-1' || doc.cloture || doc.exerciceVu ? 'exercice' : doc.apres ? 'revenus' : doc.freq === 'an+1' ? 'recu' : doc.freq === 'mois' ? 'mois' : doc.freq === 'trimestre' ? 'trimestre' : 'an');
// 04/12 (audit 2) : trimestre cité dans le nom (« Estale AF T2 2026 », appel reçu en mars) : { an, q } ou null
// 04/12 (audit 4) : aussi « 1er trimestre 2027 », « 2e trimestre 2026 », « troisième trimestre 2026 », « Q3 2026 »
// 04/12 (audit 5, G1) : toutes les écritures (« 2025-Q4 », « Q4 2025 », « 4T2025 », « 4e trim. 2025 », « du 01-10-2025 au 31-12-2025 »)
// sont d'abord ramenées à « T4 2025 » par normaliserPeriodes : un seul motif à lire ici
export function trimestreCite(nom) {
  const m = /(?<![A-Za-z0-9])T([1-4]) (20\d\d)(?!\d)/.exec(resteDuNom(nom));
  return m ? { an: +m[2], q: +m[1] } : null;
}
// 04/12 (audit 4, G1) : mois écrit À CÔTÉ d'une année dans le nom (« décembre 2026 », « 12/2026 », « 2026-12 ») : { an, mois } ou null.
// Un numéro de pièce (« FAC-2026-02-623 ») ou une date complète (« du 02_01_2026 ») n'est pas un mois cité.
function moisAvecAnnee(nom) {
  const reste = resteDuNom(nom).replace(/\.[a-z0-9]{2,4}$/i, '');
  let m = new RegExp(`(?<![a-zà-ÿ])(${MOIS_LONGS.join('|')})(?![a-zà-ÿ])[\\s_-]+(20\\d\\d)(?!\\d)`, 'i').exec(reste);
  if (m) { const x = m[1]; return { an: +m[2], mois: MOIS_LONGS.findIndex((r) => new RegExp(`^${r}$`, 'i').test(x)) + 1 }; }
  m = /(?<!\d)(20\d\d)[-_. ](0[1-9]|1[0-2])(?!\d)(?![-_./]\d)/.exec(reste);
  if (m) return { an: +m[1], mois: +m[2] };
  // 04/12 (audit 5, G2) : « Facture-11-2025 », « Releve_11_2025 » : un tiret ou un souligné avant le mois, sauf après un chiffre (date)
  // 04/12 (audit 6, D) : un numéro n'est pas un mois : ni après un mot de référence (« lot 03 2026 », « n°12 2025 », « réf. 01 2025 »)
  // ou un autre nombre qui n'est pas une année (« ref 0045 01 2025 »), ni suivi de -chiffres (« 11-2025-0045 », numéro de pièce)
  m = /(?<![\d/.])(?<!\d[-_])(?<!(?:^|\D)(?:\d{1,3}|\d{5,}|(?!20)\d{4})[ .])(?<!(?:^|[^a-zà-ÿ])(?:lots?|r[ée]f(?:[ée]rence)?s?|n[°o]|num(?:[ée]ro)?s?|pi[èe]ces?)\.?[\s_:-]*)(0[1-9]|1[0-2])[-_. /](20\d\d)(?!\d)(?![-_./]\d)/i.exec(reste);
  return m ? { an: +m[2], mois: +m[1] } : null;
}
// ---------- Une date complète = UNE date du document, quel que soit l'endroit où elle est écrite (04/12, audit 9) ----------
// Cause racine des 4 tours précédents : la période dépendait de l'ENDROIT où la date était écrite (en tête « 2025-11-30 - »,
// au milieu « du 30 11 2025 », derrière l'année seule « 2025 - … du 30 11 2025 ») car chaque endroit avait sa règle :
// « 2025 - Relevé de gérance Poulet du 30 11 2025 » donnait octobre, la même date sans « 2025 - » novembre ; « LCL attestation
// intérêts du 15 01 2026 » comptait pour 2026 et « 2026-01-15 - LCL attestation intérêts » pour 2025.
// Audit 9 : dateDuDocument lisait LA date complète du nom où qu'elle soit, et periodeDeDate (seule fonction) disait la période.
// 05/12 (audit 10) : excès corrigé. La règle dépend de la SORTE de date, pas de l'endroit ni du séparateur :
//  - DATE DE RÉCEPTION : date de modification (source 'modif') et tête « AAAA-MM-JJ - » (posée par les robots, repli sur le jour de
//    réception dans api/_boite.js dateDoc). moisSuivant : toujours le mois précédent, JAMAIS « 7 derniers jours = arrêté » (un relevé
//    Poulet rangé le 26/11 ou reçu le 26/11 n'est pas arrêté au 26/11 : il est d'octobre).
//  - DATE PROPRE DU DOCUMENT : date complète au milieu du nom introduite par « du », « au », « arrêté au », « daté du », « émis le »,
//    « clos le », « le » seul, date nue (05/12, audit 11), ou plage (lue par lirePlages). Elle l'emporte sur la tête de réception.
//    moisSuivant : ±7 jours du `jour` = émission → mois précédent ; 7 derniers jours = arrêté → son mois.
//  - date d'une AUTRE chose (« né le », « envoyée le », « payée le », « bail du »… : AUTRE_CHOSE) : ignorée pour la période (et retirée
//    du texte par resteDuNom et anneesCitees, comme toutes les dates).
//  - année seule en tête (« 2025 - … ») : règle d'année (audit 6, A : exercice / année du papier) ; une date propre au milieu ne
//    la remplace que si elle est COHÉRENTE (même année de période ; mois/trimestre : date ou période de cette année), sinon l'année gagne
//    (« 2024 - Liasse FCI du 02.05.2026 » = exercice 2024, pas 2025).
// Les périodes écrites dans le nom (« novembre 2025 », « T4 2025 », « exercice 2025 ») passent avant tout.
// Tête AAAA-MM sans jour : période du document posée par les robots (pas une date complète)
const TETE_MOIS = /^\s*20\d\d[-_. ](0[1-9]|1[0-2])(?!\d)/;
const TETE_JOUR = /^\s*20\d\d[-_. ](0[1-9]|1[0-2])[-_. ](0[1-9]|[12]\d|3[01])(?!\d)/;
const TETE_AN = /^\s*(20\d\d)(?![-_. ](?:0[1-9]|1[0-2])(?!\d))(?!\d)/;
// Date complète du document : { an, mois, jour, reception: true } (tête AAAA-MM-JJ) ou { an, mois, jour } (date propre au milieu) ou null
// 05/12 (audit 11, m1) : une date propre au milieu l'emporte sur la date de réception en tête (« 2026-01-05 - Relevé BRED 31.12.2025 »
// = décembre 2025 ; « 2026-01-08 - Appel de fonds Citya 01.10.2025 » = T4 2025)
// doc (facultatif) : règle d'exigibilité du document (appel de fonds : « exigible au 01.01.2026 » est sa date propre)
export function dateDuDocument(nom, doc) {
  const n = dateDuNom(nom);
  if (n && n.jour && TETE_JOUR.test(lu(nom))) return datePropre(nom, doc) || { ...n, reception: true }; // « 2025-11-30 - … » : date de réception
  if (n && n.mois && !n.jour) return null; // « 2025-11 - … » ; « 2025 - Relevé n°12 du 02_01_2026 » = décembre 2025 (contre-audit 20/11)
  // « … du 30 11 2025 », « 2025 - … arrêté au 30.11.2025 » ; « 2025 - … daté du 5 déc. » (lu par dateDuNom seulement)
  return datePropre(nom, doc) || (n && n.jour ? n : null);
}
// nom, date lue (dateDuNom / anneeDuNom / date de modification), doc (freq, cloture, apres, moisSuivant, couvrePrecedent),
// source 'nom' | 'cite' | 'modif' → { annee, mois?, trimestre? } ou null (période inconnue). Une date complète écrite dans le nom
// (dateDuDocument) remplace la date passée, selon sa sorte (réception ou propre) ; derrière « AAAA - », seulement si cohérente.
// 05/12 (audit 14, m3) : « appt 10 décembre 2025 », « lot 03 12 2025 » : le nombre après le mot de référence est un numéro OU un jour.
// Lecture par défaut : numéro (mois cité, audit 13 : « Lot 3 novembre 2025 » = novembre). Mais pour un document mensuel avec tête de
// réception, si le mois cité est POSTÉRIEUR au dernier mois que le papier peut couvrir à sa réception, cette lecture ferait passer
// au vert, en silence, une case pas encore reçue : on prend la lecture « jour » (« 2025-12-10 - Relevé gérance appt 10 décembre 2025 »,
// gérance jour 10 = date d'émission → novembre, comme la tête). Une erreur dans ce sens laisse une case « manque » visible.
const AMBIGU = new RegExp(`(?<![a-zà-ÿ])${REFERENCE}\\.?[\\s_:-]*(?=(?:0?[1-9]|[12]\\d|3[01])(?:(?:\\s?(?:er|ᵉʳ))?[\\s_-]+(?:${MOIS_LONGS.join('|')}|${ABREGE})\\.?(?![a-zà-ÿ])[\\s_-]*| (?:0?[1-9]|1[0-2]) )20\\d\\d(?!\\d))`, 'gi');
export function periodeDuDocument(nom, d, doc = {}, source = 'nom') {
  const p = periodeBrute(nom, d, doc, source);
  if (sorteDe(doc) !== 'mois' || !p || !p.mois) return p;
  const alt = nfc(nom).replace(AMBIGU, ' ');
  const n = dateDuNom(nom);
  if (alt === nfc(nom) || !n || !n.jour || !TETE_JOUR.test(lu(nom))) return p;
  const r = moisCouvert(doc, n, '', true);
  return p.annee * 12 + p.mois > r.an * 12 + r.mois ? periodeBrute(alt, d, doc, source) : p;
}
function periodeBrute(nom, d, doc, source) {
  const dc = dateDuDocument(nom, doc);
  if (!dc) return periodeLue(nom, d, doc, source);
  if (dc.reception) return periodeLue(nom, dc, doc, 'reception');
  const pd = periodeLue(nom, dc, doc, 'date');
  // 05/12 (audit 12, m1) : COHÉRENCE d'une date propre NUE avec la tête de réception (document mensuel) : un papier reçu le jour R ne
  // peut pas couvrir un mois postérieur à celui que la règle du document donne pour R (le dernier mois qu'il peut couvrir à cette date).
  // « 2026-01-05 - LCL relevé 15.01.2026 » : la date nue donnerait janvier 2026 (couvrePrecedent, jour > 12) mais un relevé reçu le
  // 05/01 couvre au plus décembre 2025 → incohérente, la tête de réception l'emporte (décembre 2025, comme sans la date). Une date
  // nue cohérente l'emporte toujours (« 2026-02-05 - LCL relevé 31.12.2025 » = décembre 2025).
  // 05/12 (audit 14, m2) : même contrôle pour une date INTRODUITE (« valeur au », « du », « le »…) : « 2026-02-28 - E-relevé frais
  // bancaires - valeur au 02.03.2026 » (jour 28) = janvier, pas février ; « 2026-01-28 - Relevé compte courant - valeur au 02.02.2026 »
  // = janvier. Avant, seule la date nue était contrôlée : une date de valeur postérieure à la réception passait une case au vert.
  // Les arrêtés reçus le jour même (ci-dessous) et les dates cohérentes (« Poulet du 30 11 2025 », LCL 31.12.2025) ne changent pas.
  const n = dateDuNom(nom);
  if (sorteDe(doc) === 'mois' && pd && pd.mois && n && n.jour && TETE_JOUR.test(lu(nom))) {
    // 05/12 (audit 13, m2) : date nue égale (à un jour près) à la tête de réception et dans les 7 derniers jours de son mois : relevé
    // ARRÊTÉ et reçu le jour même → son mois (« 2025-11-30 - Relevé gérance Poulet 30.11.2025 » = novembre, pas octobre par moisSuivant)
    // 05/12 (audit 15, M1) : ordre des règles = celui de moisCouvert : 1) date dans la fenêtre d'ÉMISSION (±7 j du `jour` de la config)
    // → mois précédent ; 2) seulement ensuite, arrêté. « 2025-12-28 - E-relevé des frais bancaires du 27 12 2025 » (jour 28) = novembre.
    const ecartJours = Math.abs(Date.UTC(dc.an, dc.mois - 1, dc.jour) - Date.UTC(n.an, (n.mois || 1) - 1, n.jour || 1)) / 864e5;
    if (ecartJours <= 1 && dateArrete(doc, dc) && !moisAvecAnnee(nom)) return { annee: dc.an, mois: dc.mois };
    const pr = periodeLue(nom, { ...n, reception: true }, doc, 'reception');
    if (pr && pr.mois && pd.annee * 12 + pd.mois > pr.annee * 12 + pr.mois) return pr;
  }
  const t = TETE_AN.exec(lu(nom));
  if (!t) return pd;
  const Y0 = +t[1];
  const pa = periodeLue(nom, { an: Y0, mois: null, jour: null }, doc, 'nom');
  const s = sorteDe(doc);
  const coherente = !!pd && (s === 'mois' || s === 'trimestre' ? pd.annee === Y0 || dc.an === Y0 : !pa || pd.annee === pa.annee);
  return coherente ? pd : pa;
}
function periodeLue(nom, d, doc, source) {
  const s = sorteDe(doc);
  const { annee: Y, marquee, cites } = anneesDuNom(nom);
  // papier de clôture daté qui cite seulement l'année de sa date, sans « exercice / comptes AAAA » : c'est l'année de
  // l'événement (« 2026-06-20 - PV AGO 2026 » approuve l'exercice 2025), pas l'exercice → exercice d'avant
  // 04/12 (audit 4, M4) : seulement pour les papiers qui nomment l'événement (doc.anneeEvenement dans config/gestion.json :
  // approbation, AGO, PV, dépôt au greffe) ; « 2027-03-15 - Acompte IS 2027 n°1 » est de l'exercice 2027, pas 2026
  // 04/12 (audit 5, M1) : même période quelle que soit la source de la date. Une autre année citée est l'exercice
  // (« 2026-06-28 - Procès-verbal de l'Assemblée 2025 », vrai nom vu dans OneDrive, tests/gestion.mjs)
  const evenement = s === 'exercice' && !!doc.anneeEvenement;
  if (evenement && marquee === null && Y !== null && d && Y === d.an) return { annee: Y - 1 };
  // daté au mois : date propre, date de réception (tête AAAA-MM-JJ ou modification) ou tête AAAA-MM
  const date = !!d && !!d.mois && (source === 'date' || source === 'modif' || source === 'reception' || (source === 'nom' && TETE_MOIS.test(lu(nom))));
  if (s === 'mois') {
    // 04/12 (audit 4, G1) : le nom cite le mois avec son année (« relevé de décembre 2026 » reçu le 05/01/2027) : cette période-là ;
    // sinon la date seule (année ET mois) : jamais l'année du nom avec le mois de la date ; sinon mois cité seul (« relevé de mars »)
    const c = moisAvecAnnee(nom);
    if (c) return { annee: c.an, mois: c.mois };
    if (d && d.mois) return periodeDeDate(doc, d, nom, cites, source);
    const p = periodeCitee(nom, d, !!doc.moisSuivant);
    return p ? { annee: p.an, mois: p.mois } : null;
  }
  if (s === 'trimestre') {
    // 04/12 (audit 4, G1) : trimestre cité (« T1 2027 », « 1er trimestre 2027 ») ; sinon la date seule (année ET trimestre)
    const tq = trimestreCite(nom);
    if (tq) return { annee: tq.an, trimestre: tq.q };
    return d && d.mois ? periodeDeDate(doc, d, nom, cites, source) : null;
  }
  // document annuel « sur les revenus 2025 » (avis, déclaration, avance de janvier) : papier de l'année 2026
  const rv = s === 'an' ? /\brevenus\s+(?:de\s+l.ann[ée]e\s+)?(20\d\d)(?!\d)/i.exec(resteDuNom(nom)) : null;
  if (rv && (Y === null || Y === +rv[1])) return { annee: +rv[1] + 1 };
  if (Y !== null) return { annee: Y };
  if (!d) return null;
  // COL13 (06/12) : relevé annuel dû l'année suivante (limiteAnSuivant, ex. export Airbnb de l'année N pris en janvier N + 1) :
  // daté au plus tard le mois de sa limite en N + 1, sans année citée → année N. 3e relecture : seulement un papier ANNUEL par ses
  // propres mots (export, historique des transactions, régularisation, décompte annuel) ; un versement, une facture ou un
  // échéancier de janvier N + 1 reste en N + 1 (sinon la case N passait au vert sur un papier de N + 1)
  if (s === 'an' && doc.limiteAnSuivant && d.mois && source !== 'cite' && d.mois <= (Number(doc.limite) || 1) && ANNUEL_PROPRE.test(resteDuNom(nom))) return { annee: d.an - 1 };
  if (s === 'revenus') {
    const avant = cites.filter((a) => a <= d.an);
    if (avant.length) return { annee: Math.max(...avant) };
  }
  if (date) return periodeDeDate(doc, d, nom, cites, source);
  // année seule (« 2025 - … ») ou citée sans date : règles d'année
  if (s === 'recu') return source === 'cite' ? { annee: d.an } : cites.includes(d.an - 1) || (d.mois || 1) <= 6 ? { annee: d.an - 1 } : null;
  // 04/12 (audit 6, A) : année seule en tête = exercice, SAUF papier de l'événement (« 2026 - PV AGO », « 2026 - Certificat de dépôt
  // greffe ») : l'année de l'événement passe avant → exercice d'avant, comme « PV AGO 2026 » et « 2026-06 - PV AGO »
  if (s === 'exercice') return { annee: evenement ? d.an - 1 : d.an };
  if (s === 'revenus') return { annee: d.mois && source !== 'cite' && d.mois <= moisRattache(doc) ? d.an - 1 : d.an };
  return { annee: d.an };
}
// ---------- LA règle d'une date : quelle période elle couvre selon le type de document (04/12, audit 9) ----------
// d = { an, mois, jour? } : date propre (source 'date'), de réception (tête AAAA-MM-JJ 'reception', modification 'modif'), ou tête
// AAAA-MM (jour null, 'nom')
//   mois       → moisCouvert (moisSuivant, couvrePrecedent, jour d'émission, sorte de date : voir plus bas) ;
//   trimestre  → trimestre de la date ;  an → année de la date ;
//   revenus    → date au plus tard à la fin du mois « apres » → année précédente, sinon l'année de la date ;
//   recu (N+1) → nom qui cite l'année d'avant ou date du 1er semestre → année précédente, sinon inconnue ;
//   exercice   → date de modification : exercice d'avant ; 31/12 = date de clôture → cette année ; nom qui cite l'année d'avant
//                (ou une seule plus ancienne) → celle-ci ; daté de janvier à juillet ou papier de l'événement (AGO, dépôt au
//                greffe : dépôt dans les deux mois de l'AGO) → exercice d'avant ; reçu plus tard sans exercice cité → inconnue.
// Les périodes écrites dans le nom (mois, trimestre, année citée) sont lues AVANT, par periodeDuDocument.
export function periodeDeDate(doc, d, nom, cites = anneesDuNom(nom).cites, source = 'date') {
  const s = sorteDe(doc), modif = source === 'modif';
  if (s === 'mois') { const p = moisCouvert(doc, d, nom, modif || source === 'reception'); return { annee: p.an, mois: p.mois }; }
  if (s === 'trimestre') return { annee: d.an, trimestre: Math.ceil(d.mois / 3) };
  if (s === 'an') return { annee: d.an };
  if (s === 'revenus') return { annee: d.mois <= moisRattache(doc) ? d.an - 1 : d.an };
  // 05/12 (audit 11) : date propre au 31/12 (« attestation au 31_12_2025 ») = arrêtée sur l'année même
  if (s === 'recu') return source === 'date' && d.mois === 12 && d.jour === 31 ? { annee: d.an } : (!modif && cites.includes(d.an - 1)) || d.mois <= 6 ? { annee: d.an - 1 } : null;
  if (modif) return { annee: d.an - 1 };
  if (d.mois === 12 && d.jour === 31) return { annee: d.an };
  if (cites.includes(d.an - 1)) return { annee: d.an - 1 };
  const anciens = cites.filter((a) => a < d.an - 1);
  if (anciens.length === 1 && !cites.includes(d.an)) return { annee: anciens[0] };
  if (d.mois <= 7 || doc.anneeEvenement) return { annee: d.an - 1 };
  return null;
}
// Mois couvert par une date d'un document mensuel (même règle pour les cases et la recherche partout), où que la date soit écrite.
// couvrePrecedent (26/11, LCL) : relevé daté des premiers jours du mois (≤ 12 : 5 février) = relevé du mois précédent (janvier).
// moisSuivant (relevé de gérance de novembre émis vers le 10 décembre ; frais bancaires de janvier émis le 28 février) : le nom
// qui cite la période passe avant ; sinon (04/12, audit 9, remplace la règle « jour ≤ 12 / > 12 » de l'audit 8), avec J = champ
// `jour` de la config (5 par défaut, comme l'échéance des cases) :
//   0) 05/12 (audit 10) : date de RÉCEPTION (tête AAAA-MM-JJ, date de modification) → toujours le mois précédent : le jour où le
//      papier est arrivé ou a été rangé n'est jamais une date d'arrêté (relevé Poulet rangé le 26/11 = octobre) ;
//   1) date propre à 7 jours au plus de J (« du 27 02 2026 », frais jour 28) = date d'ÉMISSION → mois précédent ;
//   2) sinon date propre dans les 7 derniers jours du mois (« Relevé de gérance du 30 11 2025 », jour 10) = date d'ARRÊTÉ → son mois ;
//   3) sinon (en retard ou en avance, en milieu de mois) → mois précédent.
// 7 jours : un relevé part au plus une semaine avant ou après son jour habituel ; une date d'arrêté est la fin du mois couvert.
// Un nom AAAA-MM sans jour (robots : période du document) garde son mois.
const precedent = (d) => (d.mois === 1 ? { an: d.an - 1, mois: 12 } : { an: d.an, mois: d.mois - 1 });
const joursDu = (an, mois) => new Date(Date.UTC(an, mois, 0)).getUTCDate();
export const FENETRE_EMISSION = 7;
// Date d'arrêté (fin du mois couvert, loin du jour d'émission) d'un document moisSuivant : true ; date d'émission ou de réception : false
export function dateArrete(doc, d) {
  const J = Math.min(Number(doc.jour) || 5, 28);
  if (Math.abs(d.jour - J) <= FENETRE_EMISSION) return false;
  return d.jour > joursDu(d.an, d.mois) - FENETRE_EMISSION;
}
export function moisCouvert(doc, d, nom, reception = false) {
  if (!d || !d.mois) return d;
  if (doc.couvrePrecedent && d.jour && d.jour <= 12) return precedent(d);
  if (doc.moisSuivant && !doc.couvrePrecedent && d.jour) return periodeCitee(nom, d) || (!reception && dateArrete(doc, d) ? { an: d.an, mois: d.mois } : precedent(d));
  return d;
}
// Année d'un document « reçu en N+1 » (attestation d'intérêts…) et exercice d'un papier de clôture : règle unique (periodeDuDocument)
export const recuPour = (nom, d, source = 'nom') => { const p = periodeDuDocument(nom, d, { freq: 'an+1' }, source); return p ? p.annee : null; };
export const exerciceDe = (nom, d, source = 'nom') => { const p = periodeDuDocument(nom, d, { freq: 'an-1' }, source); return p ? p.annee : null; };
// Date lue au début du nom : « 2026-05-19 - … », « 2026-05 - … », « 2026 - … »
// 20/11 (audit) : nom avec l'année seule (« 2025 - Relevé n°12 du 31_12_2025 - … ») : le mois est lu dans
// « du JJ_MM_AAAA », « du JJ/MM/AAAA » ou « daté du JJ mois » (relevé du 31_12 = décembre).
// 04/12 (audit 8) : tout séparateur (espace aussi), le même deux fois
const DU_DATE = /\bdu\s+(0?[1-9]|[12]\d|3[01])([-_/. ])(0?[1-9]|1[0-2])\2(20\d\d)(?!\d)/i;
// 04/12 (audit 5, G2) : « daté du 5 déc. 2025 », « daté du 3 sept » : mois abrégés FR/EN aussi (le « daté du » rend la lecture sûre)
const DATE_DU_MOIS = new RegExp(`\\bdat[ée]e? du\\s+(0?[1-9]|[12]\\d|3[01])(?:er)?\\s+(${MOIS_LONGS.join('|')}|${ABREGE})\\.?(?![a-zà-ÿ])(?:\\s+(20\\d\\d))?`, 'i');
export function dateDuNom(nom) {
  const s = lu(nom || '');
  const m = /^\s*(20\d\d)(?:[-_. ](0[1-9]|1[0-2]))?(?:[-_. ](0[1-9]|[12]\d|3[01]))?(?!\d)/.exec(s);
  if (!m) return null;
  if (!m[2]) {
    const d = DU_DATE.exec(s);
    // 20/11 (contre-audit) : « 2025 - Relevé n°12 du 02_01_2026 » = relevé de décembre 2025 arrêté début janvier
    if (d && +d[4] === +m[1] + 1 && +d[3] === 1) return { an: +m[1], mois: 12, jour: null };
    if (d) return { an: +d[4], mois: +d[3], jour: +d[1] };
    const t = DATE_DU_MOIS.exec(s);
    if (t) return { an: t[3] ? +t[3] : +m[1], mois: numMois(t[2]), jour: +t[1] };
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
const MOIS_TXT = '(?:janv(?:ier)?|fevr?(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|aout|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|dec(?:embre)?)\\.?';
const DATE_MOTS = new RegExp(`(?<![\\d])\\d{1,2}(?:er)?[ \\t]+${MOIS_TXT}[ \\t]+(20\\d\\d)(?!\\d)`, 'gi');
const DATE_CHIFFRES = /(?<!\d)\d{1,2}[/._-]\d{1,2}[/._-](20\d\d)(?!\d)/g;
const CLOS_LE = new RegExp(`\\b(?:clos|close|cloture|arrete)e?s?[ \\t]+(?:le|au)[ \\t]+(?:\\d{1,2}[/._-]\\d{1,2}[/._-]|\\d{1,2}(?:er)?[ \\t]+${MOIS_TXT}[ \\t]+)(20\\d\\d)(?!\\d)`, 'gi');
const PAPIER_AN = /\b(?:bilans?|liasses?|fec|plaquettes?|releves?|attestations?|avis|declarations?|ifu|taxes?|appels?|decomptes?|factures?|comptes|exercices?|revenus|cotisations|clos|clotures?|impots?|grand[- ]livre|balance|approbation|pv|proces[- ]verbal)\b((?:[ \t]+[^\s.!?;:,()]+){0,3}?)[ \t]+(20\d\d)(?!\d)/g;
// 04/12 (audit 4, B) : texte d'une demande prêt à lire : montants retirés (« facture de 2040 € » n'est pas une année), accents
// retirés (casse gardée : « IS »), vœux, dates écrites (« 15 mai 2026 », « 04/11/2026 ») retirés, « clos le 31/12/2024 » → « clos 2024 »
const texteDemande = (texte) => sansMontants(texte).normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/(?:bonne|heureuse)[ \t]+annee[ \t]+20\d\d|v(?:oe|œ)ux[^\n.!]{0,40}?20\d\d/gi, ' ')
  .replace(CLOS_LE, 'clos $1').replace(DATE_MOTS, ' ').replace(DATE_CHIFFRES, ' ');
// Mots qui détachent une année du papier : « le bilan, pour ma déclaration 2026 », « le FEC avant 2027 », « j'en ai besoin en 2026 »
const COUPE = /^(?:pour|avant|apres|depuis|dans|d['’]ici|jusqu\S*|et|ou|mais|car|puis|avec|sans|par|chez|que|qu['’]\S*|qui|quand|si|je|j['’]\S*|tu|vous|nous|il|elle|on|merci|besoin|vers|en|a|au|aux|-+|–|—|\/)$/i;
const MARQUEE_FIN = /(?:exercices?|comptes(?:[ \t]+annuels)?|clos|cloture)(?:[ \t]+(?:de[ \t]+l.annee|du|de))?$/i;
// Années collées aux mots du papier DEMANDÉ (doc.mail ou doc.mots de CE document, sur les 7 mots juste avant l'année, sans mot
// qui détache) ; « bilans 2024 et 2025 » : les deux. Chaque année est traduite en période comme les noms de fichiers.
function anneesAttachees(t, re, doc) {
  const annuel = sorteDe(doc) === 'an', ans = new Set();
  for (const bout of t.split(/[\n.!?;:,()«»"[\]]+/)) {
    const mots = bout.split(/\s+/).filter(Boolean), colle = new Set();
    mots.forEach((w, i) => {
      if (!/^20\d\d$/.test(w) || FORMULAIRES.has(+w)) return;
      if (i >= 2 && /^(?:et|ou|-|\/)$/i.test(mots[i - 1]) && colle.has(i - 2)) colle.add(i);
      let j = i;
      while (j > 0 && i - j < 7 && !COUPE.test(mots[j - 1]) && !/^20\d\d$/.test(mots[j - 1])) j--;
      const bribe = mots.slice(j, i).join(' ');
      if (!colle.has(i) && !(bribe && (re.test(bribe) || re.test(bribe.toLowerCase())))) return;
      colle.add(i);
      const a = +w;
      if (annuel && /revenus(?:[ \t]+de[ \t]+l.annee)?$/i.test(bribe)) ans.add(a + 1);
      else if (doc.anneeEvenement && !MARQUEE_FIN.test(bribe)) { ans.add(a); ans.add(a - 1); } // « AGO 2026 » approuve 2025
      else ans.add(a);
    });
  }
  return [...ans];
}
export function anneesDemandees(texte, doc = {}) {
  const re = doc && (doc.mail || doc.mots);
  if (re instanceof RegExp && String(re) !== '/./') return anneesAttachees(texteDemande(texte), new RegExp(re.source, re.flags.replace(/[gy]/g, '')), doc);
  const t = texteDemande(texte).toLowerCase();
  const annuel = sorteDe(doc) === 'an';
  const ans = new Set();
  for (const m of t.matchAll(PAPIER_AN)) {
    const a = +m[2];
    if (FORMULAIRES.has(a)) continue;
    ans.add(annuel && /revenus(?:[ \t]+de[ \t]+l.annee)?[ \t]*$/.test(m[0].slice(0, -4)) ? a + 1 : a);
  }
  return [...ans];
}

// 05/12 (audit 12, m2/m4) : année portée par le dossier (« LMNP25 », « 2025 », « Revenus 2025 ») ; null = dossier permanent du bien
export const anneeDuDossier = (chemin) => {
  for (const s of String(chemin || '').split('/').reverse().map((x) => nfc(x).trim())) {
    const m = /^LMNP\s?(\d\d)$/i.exec(s) || /^(?:(?:revenus|exercice|ann[ée]e)\s+)?(20\d\d)$/i.exec(s);
    if (m) return m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
  }
  return null;
};
/**
 * 29/12 (lot papier-sans-date-1) : année écrite dans un dossier que les réglages construisent avec {an} (« FRAIS {an} »), sous-dossiers compris.
 * null : dossier fixe, inconnu, ou déjà compris par anneeDuDossier (« Revenus 2026 », lu par plusieurs groupes : règle d'avant).
 * @param {any} soc @returns {(dossier: any) => number | null}
 */
export function anneeDossierDe(soc) {
  const modeles = soc.groupes.flatMap((/** @type {any} */ gr) => [...gr.dossiers, ...gr.docs.flatMap((/** @type {any} */ d) => d.dossiers || [])]).filter((/** @type {any} */ d) => typeof d === 'function');
  return (dossier) => {
    const chemin = String(dossier || '').normalize('NFC');
    if (anneeDuDossier(chemin) !== null) return null;
    for (const a of new Set((chemin.match(/20\d\d/g) || []).map(Number))) for (const m of modeles) {
      // l'année qui change avec la vue, jamais une année fixe du même chemin (« 2021-2026/FRAIS {an} »)
      if ([a - 1, a, a + 1].some((v) => { const x = String(m(v)).normalize('NFC'); return x.split(String(a)).length > String(m(v + 20)).split(String(a)).length && (chemin === x || chemin.startsWith(`${x}/`)); })) return a;
    }
    return null;
  };
}
