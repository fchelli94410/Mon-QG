// V3 (5e relecture du 07/12) : lecture d'un relevé bancaire par le robot du pointage, règles pures (testées sur le RÉSULTAT,
// tests/fausses-donnees.test.js « V3 r5 ») :
// - periodeDuReleve : période écrite près de « relevé », « période », « arrêté » (ou « statement », « extrait ») EN HAUT du texte ;
//   une plage sans mot-clé ne compte pas (« COTISATION OFFRE du 01/01/2026 au 31/12/2026 »). Refusée si elle ne contient pas le
//   mois du nom du fichier, ou si elle dépasse 95 jours (sauf export cumulé : bunq, N26, Trade Republic). Formats : « du 28/04/2026
//   au 27/05/2026 », « du 28/04 au 27/05 » (année du nom), « du 1 au 31 mai 2026 », « du 1er janvier 2026 au 30 juin 2026 »,
//   « May 1, 2026 - May 31, 2026 », « 2026-01-01 - 2026-06-30 » ; une date impossible (américaine) est sautée, la recherche continue.
//   Export cumulé : la période peut aussi être dans le nom (« bunq Arles 2026-01-01_2026-06-30.pdf »).
// - règle unique du « lu » (6e relecture) : un relevé est lu si au moins une opération est lue (mais « non lu (lecture partielle) »
//   si les lignes date + montant vues sont plus du double des opérations lues, et au moins 2 de plus : 7e relecture). Sinon il n'est lu que si AUCUNE
//   ligne ne ressemble à une opération (une date et un montant sur la même ligne, hors lignes de solde) ET si l'ancien solde égale
//   le nouveau ou si « aucune opération / aucun mouvement » figure en haut, sur une ligne courte (zeroOperationAccepte).
//   Une période lue près d'un mot-clé qui ne contient pas le mois du nom = « non lu (période contraire au nom) » ; seul le refus
//   « plus de 95 jours » retombe sur le mois du nom. Toute fin de période est bornée à aujourd'hui.
// - 07/12 (relecture de DC24) : une période commence au plus tôt le 01/01 de l'année qui précède le nom et finit au plus tard à
//   la date d'export écrite en tête du nom (G1) ; une période écrite (en-tête, ou nom) garde sa fin (M2) ; écrite dans le nom
//   seulement, elle doit contenir toutes les opérations et la première à moins de 45 jours de son début, sinon relevé « partiel »
//   qui ne couvre aucun mois (M1) ; nom sans date d'export, ou export daté par le seul mois du nom : couvert jusqu'au mois de sa
//   dernière opération lue (aucun mois sans opération) ; nom d'export cumulé avec « au » mais période illisible = non lu (M3).
// - sousCompteBunq : un fichier bunq sans sous-compte dans le nom se range d'après l'EN-TÊTE (avant la 1re opération) ou l'IBAN du
//   sous-compte (config/pointage.json › bunqIbans), jamais d'après un nom trouvé dans le corps (« virement vers Arles »).
// - jugerReleve : décision complète pour un relevé lu (couverture, ou raison du « non lu »).

import { exportCumule } from '../api/_banque_juge.js';

const MOIS_FR = ['janv', 'fev', 'mars', 'avr', 'mai', 'juin', 'juil', 'aout', 'sept', 'oct', 'nov', 'dec'];
const MOIS_EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const moisMot = (w) => { const x = plat(w).replace(/\.$/, ''); if (x.length < 3) return 0; const i = MOIS_FR.findIndex((p) => x.startsWith(p)); return i >= 0 ? i + 1 : MOIS_EN.findIndex((p) => x.startsWith(p)) + 1; };
const an4 = (a) => (String(a).length === 2 ? `20${a}` : String(a));
const valide = (a, m, j) => { const d = new Date(Date.UTC(Number(a), Number(m) - 1, Number(j))); return d.getUTCFullYear() === Number(a) && d.getUTCMonth() === Number(m) - 1 && d.getUTCDate() === Number(j); };
const iso = (a, m, j) => (valide(an4(a), m, j) ? `${an4(a)}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}` : null);
const jours = (du, au) => Math.round((Date.parse(`${au}T12:00:00Z`) - Date.parse(`${du}T12:00:00Z`)) / 86400000) + 1;
// D66 (C4) : « DATE 01 janv. 2026 - 25 oct. 2026 » (en-tête Trade Republic) : mot DATE en capitales suivi d'un jour
const MOT_CLE = /relev[eé]|p[eé]riode|arr[eê]t[eé]|statement|extrait|period/i;
const MOT_DATE = /\bDATE\s+\d{1,2}\s/; // capitales seulement
const motCle = (/** @type {string} */ l) => MOT_CLE.test(l) || MOT_DATE.test(l);
const MOIS = '([a-zéûA-ZÉÛ]{3,9}\\.?)';
// motifs de plage : chacun rend [du, au] (ou null si une date est impossible), anDuNom sert aux dates sans année
/** @type {[RegExp, (m: RegExpMatchArray, an?: any, moisNom?: any) => (string|null)[] | null][]} */
const MOTIFS = [
  // D66 (C4) : N26 « 01.08.2026 jusqu'au 31.08.2026 »
  [/(?<![\d-])(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\s*(?:jusqu['’]au|au|à|a|to|-|–|—)\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})/g, (m) => [iso(m[3], m[2], m[1]), iso(m[6], m[5], m[4])]],
  [/(20\d\d)-(\d\d)-(\d\d)\s*(?:au|à|to|-|–|—|_)\s*(20\d\d)-(\d\d)-(\d\d)/g, (m) => [iso(m[1], m[2], m[3]), iso(m[4], m[5], m[6])]],
  // 07/12 : noms des exports de Franck : « (2026-07-06 au 26-10) » (fin = jour-mois, année du début, ou la suivante si plus tôt)
  // et « (2026-01 au 2026-12-05) » (début = 1er du mois)
  // 07/12 (G1) : « (2026-07-06 au 26-10-2026) » : fin jour-mois-année
  [/(?<![\d-])(20\d\d)-(\d\d)-(\d\d)\s*au\s*(\d{1,2})-(\d{1,2})-(20\d\d)(?!\d)/g, (m) => [iso(m[1], m[2], m[3]), iso(m[6], m[5], m[4])]],
  [/(?<![\d-])(20\d\d)-(\d\d)-(\d\d)\s*au\s*(\d{1,2})-(\d{1,2})(?![-\d])/g, (m) => { const du = iso(m[1], m[2], m[3]); let au = iso(m[1], m[5], m[4]); if (du && au && au < du) au = iso(Number(m[1]) + 1, m[5], m[4]); return [du, au]; }],
  [/(?<![\d-])(20\d\d)-(\d\d)\s*au\s*(20\d\d)-(\d\d)-(\d\d)/g, (m) => [iso(m[1], m[2], 1), iso(m[3], m[4], m[5])]],
  // D66 (C4) : « (2026-01 au 2026-10) » : mois entiers écrits (1er du premier mois, dernier jour du dernier) ; la date d'export en
  // tête du nom borne toujours la fin (G1 : « 2026-10-26 - … (2026-01 au 2026-10) » refusé, rien n'est raccourci ni deviné)
  [/(?<![\d-])(20\d\d)-(\d\d)\s*au\s*(20\d\d)-(\d\d)(?![-\d])/g, (m) => [iso(m[1], m[2], 1), /^\d\d$/.test(m[4]) && Number(m[4]) >= 1 && Number(m[4]) <= 12 ? new Date(Date.UTC(Number(m[3]), Number(m[4]), 0)).toISOString().slice(0, 10) : null]],
  [new RegExp(`(\\d{1,2})(?:er)?\\s+${MOIS}\\s+(20\\d\\d)\\s*(?:au|à|to|-|–|—)\\s*(\\d{1,2})(?:er)?\\s+${MOIS}\\s+(20\\d\\d)`, 'gi'), (m) => (moisMot(m[2]) && moisMot(m[5]) ? [iso(m[3], moisMot(m[2]), m[1]), iso(m[6], moisMot(m[5]), m[4])] : null)],
  [new RegExp(`${MOIS}\\s+(\\d{1,2}),?\\s+(20\\d\\d)\\s*(?:-|–|—|to|au)\\s*${MOIS}\\s+(\\d{1,2}),?\\s+(20\\d\\d)`, 'gi'), (m) => (moisMot(m[1]) && moisMot(m[4]) ? [iso(m[3], moisMot(m[1]), m[2]), iso(m[6], moisMot(m[4]), m[5])] : null)],
  [new RegExp(`\\bdu\\s+(\\d{1,2})(?:er)?\\s+au\\s+(\\d{1,2})\\s+${MOIS}\\s+(20\\d\\d)`, 'gi'), (m) => (moisMot(m[3]) ? [iso(m[4], moisMot(m[3]), m[1]), iso(m[4], moisMot(m[3]), m[2])] : null)],
  // sans année : celle du nom, reculée d'un an si la fin tombe après le mois du nom (« du 28/11 au 27/12 » sous « 2027-01 » = 2026)
  [/\bdu\s+(\d{1,2})[/.](\d{1,2})\s+au\s+(\d{1,2})[/.](\d{1,2})(?![/.]\d)/gi, (m, an, moisNom) => { if (!an) return null; const aAu = Number(m[4]) > moisNom ? an - 1 : an; return [iso(Number(m[2]) > Number(m[4]) ? aAu - 1 : aAu, m[2], m[1]), iso(aAu, m[4], m[3])]; }]
];

/** Date d'export écrite en tête du nom (« 2026-10-26 - Releve … » → 2026-10-26), ou null. @param {string} nom */
export const dateExportDuNom = (nom) => { const m = /^(20\d\d)-(\d\d)-(\d\d)(?!\d)/.exec(String(nom || '')); return m ? iso(m[1], m[2], m[3]) : null; };

/** Plages candidates d'un morceau de texte, dans l'ordre. @param {string} t @param {number} [an] année du nom (dates sans année) */
function plages(t, an, moisNom = 12) {
  const out = [];
  for (const [re, f] of MOTIFS) for (const m of t.matchAll(re)) { const r = f(m, an, moisNom); if (r && r[0] && r[1] && r[0] <= r[1]) out.push({ du: r[0], au: r[1], i: Number(m.index) }); }
  return out.sort((a, b) => a.i - b.i).map(({ du, au }) => ({ du, au }));
}

/**
 * Période d'un relevé : { periode } (lue), { contraire } (lue près d'un mot-clé mais sans le mois du nom : non lu) ou {} (aucune).
 * @param {string} nom @param {string} [texte] @param {{ cumule?: boolean }} [o] cumule : export cumulé reconnu (bunq, N26, Trade Republic)
 * @returns {{ periode?: { du: string, au: string }, source?: 'texte'|'nom', contraire?: { du: string, au: string } }}
 */
export function lirePeriode(nom, texte = '', { cumule = false } = {}) {
  const mn = /^(20\d\d)-(\d\d)/.exec(String(nom || '')), moisNom = mn ? `${mn[1]}-${mn[2]}` : null, an = mn ? Number(mn[1]) : 0;
  // 07/12 (G1) : jamais une période qui commence avant le 01/01 de l'année qui précède le nom, ni qui finit après la date
  // d'export écrite en tête du nom (« 2026-10-26 - … » : rien après le 26/10/2026)
  const exportLe = dateExportDuNom(nom);
  // 2e relecture (F3) : un export cumulé commencé avant le 01/01 de N-1 est ramené à cette date (pas refusé)
  const debutMin = an ? `${an - 1}-01-01` : '';
  const ramene = (/** @type {{ du: string, au: string }} */ p) => (cumule && debutMin && p.du < debutMin ? { du: debutMin, au: p.au } : p);
  const longueurOk = (p) => p.du <= p.au && (cumule || jours(p.du, p.au) <= 95) && (!debutMin || p.du >= debutMin) && (!exportLe || p.au <= exportLe);
  // 2e relecture (M1) : export cumulé daté en tête du nom : seule règle « fin ≤ date d'export » (un export du 02/11 jusqu'au 31/10,
  // ou l'annuel Trade Republic exporté en janvier, est juste) ; sinon la période doit contenir le mois du nom
  const duNom = (p) => (cumule && exportLe) || !moisNom || (p.du.slice(0, 7) <= moisNom && p.au.slice(0, 7) >= moisNom);
  // D66 (C4) : nom de banque sans date en tête mais avec une date AAAAMMJJ (LCL « COMPTEDEDEPOTS_<compte>_20260205.pdf », date
  // d'arrêté) : la période est la plage écrite dans le relevé (n'importe où) qui finit EXACTEMENT à cette date, 95 jours au plus
  // (« du 06.01.2026 au 05.02.2026 ») ; aucune telle plage = on continue (jamais la date du nom seule)
  const arrete = !mn && /(?<!\d)(20\d\d)(\d\d)(\d\d)(?!\d)/.exec(String(nom || ''));
  const finNom = arrete ? iso(arrete[1], arrete[2], arrete[3]) : null;
  if (finNom) { const p = plages(String(texte || ''), 0).find((x) => x.au === finNom && jours(x.du, x.au) <= 95); if (p) return { periode: p, source: 'texte' }; }
  // en haut du texte (40 lignes au plus), sur une ligne qui porte le mot-clé, ou la suivante ; la 1re plage de 95 jours au plus décide
  const lignes = String(texte || '').split('\n').slice(0, 40);
  for (let i = 0; i < lignes.length; i++) {
    if (!motCle(lignes[i])) continue;
    const p = plages(`${lignes[i]} ${lignes[i + 1] || ''}`, an, mn ? Number(mn[2]) : 12).map(ramene).find(longueurOk);
    if (p) return duNom(p) ? { periode: p, source: 'texte' } : { contraire: p };
  }
  if (cumule) { const p = plages(String(nom || '').replace(/_/g, ' - '), an).map(ramene).find(longueurOk); if (p) return duNom(p) ? { periode: p, source: 'nom' } : { contraire: p }; }
  return {};
}
/** Période lue (ou null : aucune, ou contraire au nom). @param {string} nom @param {string} [texte] @param {{ cumule?: boolean }} [o] */
export const periodeDuReleve = (nom, texte = '', o = {}) => lirePeriode(nom, texte, o).periode || null;

/** Montant « 1 234,56 » (ou « 1,234.56 ») d'une ligne, signé si « - » ou « débiteur ». @param {string} l */
function montantDe(l) {
  const m = /(-?\s?\d{1,3}(?:[ . ]\d{3})*,\d{2}|-?\s?\d{1,3}(?:,\d{3})*\.\d{2})/.exec(l);
  if (!m) return null;
  const s = m[1].replace(/\s| /g, '');
  const v = /,\d{2}$/.test(s) ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s.replace(/,/g, ''));
  return /d[eé]biteur|\bDB\b/i.test(l) ? -Math.abs(v) : v;
}
const RE_DATE_OP = /(?<!\d)(?:\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|20\d\d-\d\d-\d\d|\d{1,2}\s+(?:janv|fev|f[ée]v|mars|avr|mai|juin|juil|ao[uû]t|sept|oct|nov|d[ée]c|jan|feb|mar|apr|may|jun|jul|aug|sep|dec)[a-zéû]*\.?)(?!\d)/i;
// D66 (C4, 09/12) : un montant n'est jamais un morceau d'un nombre à points : « 27.08.2026 » (date), « 123.45.6789 » (numéro de
// compte BRED) faisaient lire « 7.08 », « 6.02 » comme des montants ; en-têtes de page, « Date de valeur », « Émis le » étaient
// comptés comme opérations « vues » (BRED « 13 vues, 4 lues », N26 « 166 vues, 72 lues » : relevés justes mis « non lus »).
// Montant : « 1 234,56 » (virgule) ou « 1,234.56 » / « 12.50 » (point) seul, sans point ni chiffre collé ; la date et le montant
// doivent être deux morceaux distincts de la ligne (« 12.50 » seul n'est pas à la fois la date et le montant).
const RE_MONTANT_G = /\d,\d{2}(?!\d)|(?<![\d.,])\d+(?:,\d{3})*\.\d{2}(?![\d.])/g;
const RE_DATE_OP_G = new RegExp(RE_DATE_OP.source, 'gi');
/** @param {string} l @param {RegExp} re @returns {[number, number][]} */
const morceaux = (l, re) => [...l.matchAll(re)].map((m) => [Number(m.index), Number(m.index) + m[0].length]);
/** Une date et un montant distincts sur la ligne. @param {string} l */
const dateEtMontant = (l) => { const ds = morceaux(l, RE_DATE_OP_G); return ds.length > 0 && morceaux(l, RE_MONTANT_G).some(([a, b]) => ds.some(([c, d]) => b <= c || d <= a)); };
/** Lignes qui ressemblent à une opération : une date et un montant sur la même ligne (hors lignes de solde ou de total). @param {string} texte */
export const lignesOperations = (texte) => String(texte || '').split('\n').filter((l) => dateEtMontant(l) && !/solde|balance|total|report/i.test(l));
/** 0 opération acceptée : aucune ligne d'opération ET (ancien solde = nouveau, ou « aucune opération » en haut sur une ligne courte).
 * @param {string} texte */
export function zeroOperationAccepte(texte) {
  const t = String(texte || '');
  if (lignesOperations(t).length) return false;
  const lignes = t.split('\n');
  // 3e relecture (M1) : « aucune opération en attente » (pending) ne dit rien des opérations passées
  if (lignes.slice(0, 40).some((l) => l.trim().length <= 60 && /aucune?\s+(?:op[ée]ration|mouvement|transaction)|pas\s+d['’]op[ée]ration|no\s+transactions?/i.test(l) && !/attente|pending|à venir|a venir|pr[ée]vue?s?/i.test(l))) return true;
  const ancien = lignes.find((l) => /(?:ancien|pr[ée]c[ée]dent|initial|d['’]ouverture|opening|solde\s+de\s+d[ée]but)/i.test(l) && /solde|balance/i.test(l) && montantDe(l) !== null);
  const nouveau = lignes.find((l) => /(?:nouveau|final|de\s+cl[oô]ture|closing|solde\s+de\s+fin)/i.test(l) && /solde|balance/i.test(l) && montantDe(l) !== null);
  return !!(ancien && nouveau && ancien !== nouveau && Math.abs(/** @type {number} */ (montantDe(ancien)) - /** @type {number} */ (montantDe(nouveau))) < 0.005);
}

/** Sous-compte bunq d'un fichier sans sous-compte dans le nom : en-tête (avant la 1re opération) ou IBAN ; null sinon.
 * @param {string} texte @param {string[]} sousComptes (« bunq Arles », « bunq LeHavre »…) @param {Record<string, string>} [ibans] */
export function sousCompteBunq(texte, sousComptes, ibans = {}) {
  const lignes = String(texte || '').split('\n');
  const premiere = lignes.findIndex((l) => /^\s*20\d\d-\d\d-\d\d\s+20\d\d-\d\d-\d\d/.test(l));
  const tete = lignes.slice(0, Math.min(premiere >= 0 ? premiere : 25, 25)).join(' ');
  const serre = (s) => plat(s).replace(/[^a-z0-9]/g, '');
  const parIban = sousComptes.filter((c) => ibans[c] && serre(tete).includes(serre(ibans[c]))); // l'IBAN : dans l'en-tête seulement
  if (parIban.length === 1) return parIban[0];
  const parTete = sousComptes.filter((c) => serre(tete).includes(serre(c.slice(5)))); // « Le Havre » = « LeHavre »
  return parTete.length === 1 ? parTete[0] : null;
}

// 3e relecture (M2) : solde daté seulement par « solde (d'ouverture|initial|au) <date> » (ou « solde (de clôture|final|au) <date> »
// pour la fin), la date juste après les mots ; jamais une ligne du sens contraire (clôture pour le début, ouverture pour la fin), ni
// une ligne qui nomme un autre sous-compte bunq ; en anglais (« opening balance on 01/03/2026 »), date jj/mm ou mm/jj ambiguë refusée
const DATE_SOLDE = '(20\\d\\d-\\d\\d-\\d\\d|\\d{1,2}[/.]\\d{1,2}[/.]20\\d\\d)';
const serre = (/** @type {string} */ x) => plat(x).replace(/[^a-z0-9]/g, '');
/** @param {string} d @param {boolean} anglais @returns {string|null} */
function dateSolde(d, anglais) {
  const i = /^(20\d\d)-(\d\d)-(\d\d)$/.exec(d);
  if (i) return iso(i[1], i[2], i[3]);
  const m = /^(\d{1,2})[/.](\d{1,2})[/.](20\d\d)$/.exec(d);
  if (!m) return null;
  const jm = iso(m[3], m[2], m[1]);
  if (!anglais) return jm;
  const mj = iso(m[3], m[1], m[2]);
  return jm && mj && jm !== mj ? null : jm || mj; // ambiguë : refusée
}
/**
 * Solde daté à une borne de la période. @param {string} texte @param {string} date AAAA-MM-JJ @param {'debut'|'fin'} sens
 * @param {string[]} [autres] autres comptes (« bunq LeHavre », « bunq principal ») : une ligne qui en nomme un est refusée
 */
export function soldeDate(texte, date, sens, autres = []) {
  const fr = sens === 'debut' ? /solde\s+(?:d['’]\s*ouverture|initial|au)\s*(?:du|le|au)?\s*:?\s*/ : /solde\s+(?:de\s+cl[oô]ture|final|au)\s*(?:du|le|au)?\s*:?\s*/;
  const en = sens === 'debut' ? /(?:opening\s+balance|balance)\s+(?:on|at|as\s+of)\s*:?\s*/ : /(?:closing\s+balance|balance)\s+(?:on|at|as\s+of)\s*:?\s*/;
  const contraire = sens === 'debut' ? /cl[oô]ture|closing|final|fin\b/i : /ouverture|initial|opening|d[ée]but/i;
  const noms = autres.map((c) => serre(String(c).replace(/^bunq\s*/i, ''))).filter(Boolean);
  const lignes = String(texte || '').split('\n');
  return lignes.some((l) => {
    if (contraire.test(l) || noms.some((n) => serre(l).includes(n))) return false;
    for (const [re, anglais] of /** @type {[RegExp, boolean][]} */ ([[fr, false], [en, true]])) {
      const m = new RegExp(re.source + DATE_SOLDE, 'i').exec(l);
      if (m && dateSolde(m[1], anglais) === date) return true;
    }
    return false;
  });
}
/** Solde daté au début de la période (« Solde au 2026-01-01: 0,00 € »). @param {string} texte @param {string} du @param {string[]} [autres] */
export const soldeAuDebut = (texte, du, autres = []) => soldeDate(texte, du, 'debut', autres);
const finMois = (m) => { const [a, n] = m.split('-').map(Number); return new Date(Date.UTC(a, n, 0)).toISOString().slice(0, 10); };
/**
 * Décision pour un relevé téléchargé et passé dans pdftotext : { lu: { compte, nom, du, au | mois, operations } },
 * { nonLu: { compte, nom, raison } } ou (D312) { autre: { compte, nom, raison } } pour un document qui n'est pas un relevé. rel : { compte, nom, bunq? } ; lues : opérations trouvées par le lecteur ; aujourdhui : AAAA-MM-JJ.
 * @param {{ rel: { compte: string, nom: string, bunq?: boolean }, texte: string, lues: any[], sousComptes?: string[], ibans?: Record<string, string>, aujourdhui?: string, nonReleve?: RegExp|null }} o
 */
export function jugerReleve({ rel, texte, lues, sousComptes = [], ibans = {}, aujourdhui = new Date().toISOString().slice(0, 10), nonReleve = null }) {
  let compte = rel.compte;
  if (rel.bunq && compte === 'bunq') {
    const c = sousCompteBunq(texte, sousComptes, ibans);
    if (!c) return { nonLu: { compte: 'bunq', nom: rel.nom, raison: 'fichier bunq sans sous-compte (ni dans le nom, ni dans l’en-tête, ni par l’IBAN) : à renommer « … bunq Arles … » (ou Courbevoie, LeHavre, Montevrain)' } };
    compte = c;
  }
  const non = (raison) => ({ nonLu: { compte, nom: rel.nom, raison } });
  // 3e relecture (M2) : autres comptes bunq (une ligne de solde qui en nomme un n'est pas celle de ce compte)
  const autres = /^bunq\b/i.test(compte) ? [...sousComptes, 'bunq principal'].filter((c) => c !== compte) : [];
  if (!String(texte || '').trim()) return non('PDF illisible (scanné, texte vide)');
  const ops = (lues || []).filter(Boolean);
  // lecture partielle (7e relecture) : nettement plus de lignes date + montant vues que d'opérations lues
  const vues = lignesOperations(texte).length;
  if (ops.length && vues > 2 * ops.length && vues - ops.length >= 2) return non(`lecture partielle : ${vues} vues, ${ops.length} lues`);
  // D312 (15/12) : document de banque qui n'est pas un relevé de compte (nom reconnu par config/pointage.json › documentsNonReleves)
  // ET aucune opération lue : dit à part, jamais « non lu » ; un fichier qui montre des opérations reste jugé comme un relevé
  if (!ops.length && nonReleve instanceof RegExp && nonReleve.test(plat(rel.nom)) && !/releve de compte|extrait de compte/.test(plat(rel.nom))) return { autre: { compte, nom: rel.nom, raison: 'pas un relevé de compte (document de la banque reconnu à son nom, aucune opération) : ignoré par le pointage' } };
  if (!ops.length && !zeroOperationAccepte(texte)) return non('aucune opération lue alors que le relevé en montre, ou sans « aucune opération » ni soldes égaux (mise en page changée ?)');
  const cumule = !!rel.bunq || exportCumule(compte); // F5 : une seule règle (api/_banque_juge.js)
  const lp = lirePeriode(rel.nom, texte, { cumule });
  if (lp.contraire) return non(`période contraire au nom (${lp.contraire.du} au ${lp.contraire.au})`);
  // M3 : export cumulé dont le nom annonce une période (« … au … ») qui ne se lit pas (ou refusée : G1) : jamais le mois du nom
  if (cumule && !lp.periode && /\bau\b/i.test(plat(rel.nom))) return non('période du nom illisible');
  const dates = ops.map((o) => String(o.date || '')).filter((d) => /^20\d\d-\d\d-\d\d$/.test(d)).sort();
  const premiere = dates[0], derniere = dates[dates.length - 1];
  const info = /** @type {any} */ ({ operations: ops.length, ...(premiere ? { premiere, derniere } : {}) }); // M5 : première opération (preuve d'ouverture)
  const borne = (/** @type {{ du: string, au: string }} */ p) => { const q = { du: p.du, au: [p.au, aujourdhui].sort()[0] }; return q.au < q.du ? null : q; };
  if (lp.periode) {
    let p = lp.periode;
    if (lp.source === 'nom') {
      // M1 : période écrite par Franck dans le nom : chaque opération dedans, la première à moins de 45 jours du début
      const hors = dates.filter((d) => d < p.du || d > p.au);
      // 2e relecture (M2) : un compte qui dort se prouve aussi : 0 opération acceptée (soldes égaux ou « aucune opération »), ou
      // solde daté au début de la période (« Solde au 2026-01-01 »), même si la première opération vient bien plus tard
      // 3e relecture (M1) : 0 opération sur une période du nom acceptée seulement pour un seul mois, ou avec un solde de début ET un
      // solde de fin datés aux bornes, du bon compte
      const deuxSoldes = soldeAuDebut(texte, p.du, autres) && soldeDate(texte, p.au, 'fin', autres);
      const partiel = !dates.length ? (zeroOperationAccepte(texte) && (p.du.slice(0, 7) === p.au.slice(0, 7) || deuxSoldes) ? null
        : `aucune opération datée pour prouver la période du nom (${p.du} au ${p.au}) ; 0 opération acceptée seulement sur un mois, ou avec un solde de début et un solde de fin datés`)
        : hors.length ? `${hors.length} opération(s) hors de la période du nom (${p.du} au ${p.au}), dont le ${hors[0]}`
          : jours(p.du, premiere) - 1 >= 45 && !soldeAuDebut(texte, p.du, autres) ? `première opération le ${premiere}, 45 jours ou plus après le début de la période du nom (${p.du})` : null;
      if (partiel) return { lu: { compte, nom: rel.nom, ...info, couvre: `aucun mois : relevé partiel (${partiel})`, partiel } };
      // M2 : fin écrite gardée si le nom porte sa date d'export (G1 la borne) ; sans elle, jusqu'au mois de la dernière opération
      // 3e relecture (faible 4) : fin gardée, mais dernière opération 45 jours ou plus avant elle, sans solde de fin daté : alerte
      if (derniere && dateExportDuNom(rel.nom) && jours(derniere, p.au) - 1 >= 45 && !soldeDate(texte, p.au, 'fin', autres)) info.alerteFin = `fin non prouvée : dernière opération le ${derniere}, période du nom jusqu'au ${p.au}, sans solde de fin daté`;
      if (!dateExportDuNom(rel.nom)) { if (!derniere) return { lu: { compte, nom: rel.nom, ...info, couvre: 'aucun mois : export sans opération ni date d’export en tête du nom (à renommer « AAAA-MM-JJ - … »)' } }; p = { du: p.du, au: [p.au, finMois(derniere.slice(0, 7))].sort()[0] }; }
    }
    const q = borne(p); // M2 : période écrite (en-tête ou nom) : sa fin est gardée, bornée à aujourd'hui
    if (!q) return { lu: { compte, nom: rel.nom, ...info, couvre: 'aucun mois : période future (fichier daté après aujourd’hui)' } };
    return { lu: { compte, nom: rel.nom, ...q, ...info } };
  }
  const mn = /^(20\d\d)-(\d\d)/.exec(rel.nom);
  if (!mn) return non(`période introuvable (ni dans le haut du texte ni dans le nom), ${ops.length} opérations lues`);
  const mois = `${mn[1]}-${mn[2]}`;
  if (!cumule) return borne({ du: `${mois}-01`, au: finMois(mois) }) ? { lu: { compte, nom: rel.nom, mois, ...info } } : { lu: { compte, nom: rel.nom, ...info, couvre: 'aucun mois : période future (fichier daté après aujourd’hui)' } };
  // M2 : export cumulé daté seulement par le mois du nom : jusqu'au mois de sa dernière opération lue ; sans opération, aucun mois
  if (!derniere) return { lu: { compte, nom: rel.nom, ...info, couvre: 'aucun mois : période absente du nom et aucune opération, à renommer avec sa période (« (AAAA-MM-JJ au JJ-MM) »)' } };
  const q = borne({ du: `${mois}-01`, au: [finMois(mois), finMois(derniere.slice(0, 7))].sort()[0] });
  return q ? { lu: { compte, nom: rel.nom, ...q, ...info } } : { lu: { compte, nom: rel.nom, ...info, couvre: 'aucun mois : période future (fichier daté après aujourd’hui)' } };
}

/**
 * 07/12 (M4) : fichier du dossier de l'année suivante (a > an) gardé pour l'année an : relevé de janvier suivant (fin décembre),
 * ou export cumulé (bunq, N26, Trade Republic) dont la période lue dans le nom touche l'année an (« 2027-01-10 - Releve bunq
 * principal (2026-10-27 au 10-01).pdf » sert aussi à 2026). @param {string} nom @param {string} compte (« bunq » : famille)
 * @param {number} an année demandée @param {number} a année du dossier
 */
export function garderReleveAnSuivant(nom, compte, an, a) {
  if (a <= an || String(nom || '').startsWith(`${a}-01`)) return true;
  if (!(compte === 'bunq' || exportCumule(compte))) return false;
  const p = lirePeriode(nom, '', { cumule: true }).periode;
  return !!p && p.du <= `${an}-12-31` && p.au >= `${an}-01-01`;
}

// D229 (G1 de l'audit expert-comptable du 15/12/2026 ; Franck : « la banque est le seul juge ») : pour chaque relevé lu, solde
// d'ouverture + mouvements lus = solde de clôture, au centime. Soldes lus sur les lignes « ancien solde / solde précédent / solde
// d'ouverture / solde initial / solde au <début> » et « nouveau solde / solde final / solde de clôture / solde au <fin> » ;
// « débiteur » ou signe moins = négatif. Une ligne de solde introuvable = null (« soldes non lus »), jamais un solde deviné.
const RE_OUV = /(?:ancien|pr[ée]c[ée]dent|initial|d['’]\s*ouverture|opening|de\s+d[ée]part|de\s+d[ée]but)/i;
const RE_CLO = /(?:nouveau|final|de\s+cl[oô]ture|closing|de\s+fin|solde\s+en\s+euros(?!\s+au\b))/i; // D246 : LCL « SOLDE EN EUROS » en fin de relevé
const RE_PAS_SOLDE = /interm[ée]diaire|report|total|sous[- ]total|en\s+attente|pending/i;
/** Relecture D229 : montant d'une ligne de solde = le DERNIER montant au format strict (« 1 234,56 », ou « 1,234.56 » sans
 * virgule décimale) ; une date « 31.03.2031 » n'est jamais un montant ; « débiteur » ou signe moins = négatif (pur). */
export function montantSolde(l) {
  const t = String(l || '');
  const fr = [...t.matchAll(/(-\s?)?(?<![\d.,])(\d{1,3}(?:[ .\u00a0\u202f]\d{3})*|\d+),(\d{2})(?![\d])/g)];
  const en = fr.length ? [] : [...t.matchAll(/(-\s?)?(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d+)\.(\d{2})(?![\d.])/g)];
  const m = (fr.length ? fr : en).pop();
  if (!m) return null;
  const v = Number(m[2].replace(/[^\d]/g, '') + '.' + m[3]) * (m[1] ? -1 : 1);
  return /d[eé]biteur|\bDB\b/i.test(t) ? -Math.abs(v) : v;
}
/** Soldes d'ouverture et de clôture du relevé, en centimes, ou null (pur). « autres » = noms des autres sous-comptes du même
 * fichier (une ligne de solde qui en nomme un n'est pas celle de ce compte). @param {string} texte @param {string[]} [autres]
 * @returns {{ ouverture: number, cloture: number, postes?: number } | null} */
export function soldesReleve(texte, autres = []) {
  const plat2 = (x) => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const tout = String(texte || '').split('\n');
  // D243 : sens lu à la colonne (BRED : « Solde précédent 1.085,18 » sous « Débit » = solde débiteur) : en-tête Débit/Crédit le plus proche au-dessus
  let tete = /** @type {{ d: number, c: number } | null} */ (null);
  const L = /** @type {{ l: string, v: number, col: boolean }[]} */ ([]);
  for (const l of tout) {
    const pd = plat2(l).search(/\bdebit\b/), pc = plat2(l).search(/\bcredit\b/);
    if (pd >= 0 && pc >= 0 && !/solde|balance/i.test(l)) { tete = { d: pd, c: pc }; continue; }
    if (!/solde|balance/i.test(l) || RE_PAS_SOLDE.test(l) || autres.some((a) => a && plat2(l).includes(plat2(a)))) continue;
    let v = montantSolde(l);
    if (v === null) continue;
    // relecture D243 : position du montant lui-même (pas de la fin de ligne), et seulement s'il est en colonne (3 espaces au moins avant)
    const mt = [...l.matchAll(/ {3,}(\d{1,3}(?:[ .\u00a0]\d{3})*,\d{2})(?![\d])/g)].pop();
    if (tete && v > 0 && mt && !/-\s?\d/.test(l) && !/cr[ée]diteur|d[ée]biteur/i.test(l)) { const fin = /** @type {number} */ (mt.index) + mt[0].length; if (tete.d < tete.c && fin > tete.d && fin <= tete.c) v = -v; }
    L.push({ l, v, col: !!mt });
  }
  const cents = (/** @type {number} */ x) => Math.round(x * 100);
  const ouv = L.filter((x) => RE_OUV.test(x.l) && !RE_CLO.test(x.l)), clo = L.filter((x) => RE_CLO.test(x.l) && !RE_OUV.test(x.l));
  // D243 : plusieurs postes dans le même fichier (BRED : poste principal + poste annexe), chacun « précédent … nouveau » : on les additionne,
  // car le lecteur lit les opérations de tous les postes ; seulement si chaque ouverture est suivie de sa clôture, dans l'ordre
  const paire = (/** @type {number} */ k) => L.indexOf(ouv[k]) < L.indexOf(clo[k]) && (k === 0 || L.indexOf(clo[k - 1]) < L.indexOf(ouv[k]));
  if (ouv.length >= 2 && ouv.length === clo.length && ouv.every((_, k) => paire(k)) && [...ouv, ...clo].every((x) => x.col)) { // postes = lignes du tableau, jamais un encadré de résumé
    const cle = ouv.map((x, k) => `${cents(x.v)}|${cents(clo[k].v)}`);
    const suite = ouv.every((x, k) => k === 0 || cents(x.v) === cents(clo[k - 1].v)); // même compte page après page : 1re ouverture, dernière clôture
    if (suite) return { ouverture: cents(ouv[0].v), cloture: cents(clo[clo.length - 1].v) };
    // résumé en double (mêmes soldes deux fois) ou enchaînement partiel = pas des postes distincts : « non lus », jamais additionnés au hasard
    if (new Set(cle).size !== cle.length || ouv.some((x, k) => k > 0 && cents(x.v) === cents(clo[k - 1].v))) return null;
    return { ouverture: ouv.reduce((a, x) => a + cents(x.v), 0), cloture: clo.reduce((a, x) => a + cents(x.v), 0), postes: ouv.length };
  }
  let o = ouv[0], c = clo[clo.length - 1];
  // « Solde au 2031-01-01 » … « Solde au 2031-01-31 » (bunq), « SOLDE CREDITEUR AU … » : la 1re et la dernière ligne datées
  const dates = L.filter((x) => /solde\s+(?:cr[ée]diteur\s+|d[ée]biteur\s+)?(?:en\s+euros\s+)?au\b/i.test(x.l) && !RE_OUV.test(x.l) && !RE_CLO.test(x.l));
  if (!o && dates.length >= 2) o = dates[0];
  if (!c && dates.length >= 2) c = dates[dates.length - 1];
  if (!o || !c || o === c) return null;
  return { ouverture: cents(o.v), cloture: cents(c.v) };
}
/** Contrôle des soldes : ouverture + crédits − débits lus = clôture (pur). @param {{ ouverture: number, cloture: number } | null} s
 * @param {{ montant: number, sens?: string }[]} ops @returns {{ ouverture: number, cloture: number, mouvements: number, ecart: number } | null} */
export function controleSoldes(s, ops) {
  if (!s) return null;
  const mouvements = (ops || []).filter((o) => !(/** @type {any} */ (o)).detailCarte).reduce((a, o) => a + Math.round(Math.abs(Number(o.montant) || 0) * 100) * (o.sens === 'credit' ? 1 : -1), 0);
  return { ...s, mouvements, ecart: s.cloture - (s.ouverture + mouvements) };
}
