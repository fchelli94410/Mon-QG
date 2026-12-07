// V5 fin (07/12/2026) : lecture d'un échéancier ou d'un contrat dans son TEXTE (pas dans son nom). Sans import : utilisé par
// api/_rapprochement.js (qui le réexporte), api/_echeanciers.js (LMNP) et le contrôle des pièces des sociétés
// (api/_facture_controle.js), sans import circulaire. Pur (tests/v5-fin.test.js).
const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const MOIS_FR = { janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12 };
// montant en euros : jamais un pourcentage (« 20,00 % »)
const MONTANT = String.raw`(\d{1,3}(?:[  .]\d{3})*|\d+)[,.](\d{2})(?!\d)(?!\s*%)`;
// relecture du 07/12 (F-2) : un montant précédé d'un « - » (avoir, remboursement) n'est jamais une échéance
const RE_MONTANT_ECH = new RegExp(String.raw`(?<![\d,.])(?<!-\s?)${MONTANT}`, 'i');
// relecture du 07/12 (M2) : la mensualité est le montant COLLÉ au mot-clé (« mensualité : 54,00 € », « mensualité de 54,00 € »)
const RE_MENSUALITE = new RegExp(String.raw`(?:mensualite|cotisation mensuelle|prelevement mensuel|echeance mensuelle|montant mensuel)s?\s*(?:[:=]\s*|de\s+|:\s*de\s+)?${MONTANT}`);
// lignes dont aucun montant n'est une échéance ni une mensualité : total, montant annuel, capital, TVA, numéro de contrat
const SANS_MONTANT = /total|annuel|capital|\btva\b|contrat\s*n|solde|cumul|regularisation|reste a payer|deja paye|avoir|rembours/;
const RE_D1 = /(?<!\d)(0[1-9]|[12]\d|3[01])[/.-](0[1-9]|1[0-2])[/.-](20\d\d)(?!\d)/g, RE_D2 = /(?<!\d)(20\d\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?!\d)/g;
const RE_D4 = /(?<![\d/.-])(0[1-9]|[12]\d|3[01])[/.-](0[1-9]|1[0-2])[/.-](\d\d)(?![\d/.-])/g; // jj.mm.aa (F-2)
const RE_D3 = /\b(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\s+(20\d\d)\b/g;
const enCentimes = (a) => Number(a[1].replace(/[  .]/g, '')) * 100 + Number(a[2]);
/**
 * Échéances lues dans le TEXTE d'un échéancier ou d'un contrat : une ligne qui porte une date (jj/mm/aaaa, jj.mm.aaaa, aaaa-mm-jj ou
 * « mars 2026 ») et un montant en euros est une échéance (la 1re date de la ligne ; toutes les dates sont retirées avant de chercher
 * le montant). Aucune ligne de total, de montant annuel, de capital, de TVA, de numéro de contrat, de solde, de cumul, de reste à
 * payer ou de régularisation ne donne de montant. Contrat sans tableau : « mensualité / cotisation mensuelle / prélèvement mensuel /
 * échéance mensuelle / montant mensuel » suivi DIRECTEMENT de son montant donne la mensualité. « en 10 fois » ou « nombre de
 * mensualités : 10 » donne le nombre d'échéances (nombre) ; « 10 mensualités de 54,00 € » donne nombreDe { n, centimes }.
 * Un montant précédé d'un « - », une ligne d'avoir ou de remboursement : pas d'échéance. Rien de lisible : aucune échéance.
 * @param {string} texte
 * @returns {{ echeances: { date: string|null, mois: string, centimes: number }[], mensualite: number|null, nombre: number|null, nombreDe: { n: number, centimes: number }|null }}
 */
export function lireEcheancier(texte) {
  const echeances = [];
  let mensualite = null, nombre = null, nombreDe = null;
  for (const brut of String(texte || '').split('\n')) {
    const l = plat(brut);
    // relecture du 07/12 (M-A) : seulement « en N fois », « nombre de mensualités : N » et « N mensualités de X € » (nombreDe,
    // comparé au montant du débit) ; « les 12 mensualités suivant la réception » ne dit pas un paiement en 12 fois
    const n = /\ben\s+(\d{1,2})\s+fois\b|nombre\s+de\s+mensualites\s*:\s*(\d{1,2})\b/.exec(l);
    if (n && nombre === null) nombre = Number(n[1] || n[2]);
    const nd = new RegExp(String.raw`(?<!\d)(\d{1,2})\s+mensualites\s+de\s+${MONTANT}`).exec(l);
    if (nd && nombreDe === null) nombreDe = { n: Number(nd[1]), centimes: enCentimes([null, nd[2], nd[3]]) };
    if (SANS_MONTANT.test(l)) continue;
    const dates = [];
    for (const m of l.matchAll(RE_D1)) dates.push({ i: m.index, date: `${m[3]}-${m[2]}-${m[1]}`, mois: null });
    for (const m of l.matchAll(RE_D2)) dates.push({ i: m.index, date: `${m[1]}-${m[2]}-${m[3]}`, mois: null });
    for (const m of l.matchAll(RE_D4)) dates.push({ i: m.index, date: `20${m[3]}-${m[2]}-${m[1]}`, mois: null });
    for (const m of l.matchAll(RE_D3)) dates.push({ i: m.index, date: null, mois: `${m[2]}-${String(MOIS_FR[m[1]]).padStart(2, '0')}` });
    const sansDates = l.replace(RE_D1, ' ').replace(RE_D2, ' ').replace(RE_D4, ' ').replace(RE_D3, ' ');
    const mm = RE_MENSUALITE.exec(sansDates);
    if (mm && mensualite === null && enCentimes([null, mm[1], mm[2]]) > 0) mensualite = enCentimes([null, mm[1], mm[2]]);
    if (!dates.length) continue;
    const a = RE_MONTANT_ECH.exec(sansDates);
    if (!a || !(enCentimes(a) > 0)) continue;
    const d = dates.sort((x, y) => x.i - y.i)[0];
    echeances.push({ date: d.date, mois: d.date ? d.date.slice(0, 7) : String(d.mois), centimes: enCentimes(a) });
  }
  return { echeances, mensualite, nombre, nombreDe };
}
