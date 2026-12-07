// V5 fin (07/12/2026) : lecture d'un échéancier ou d'un contrat dans son TEXTE (pas dans son nom). Sans import : utilisé par
// api/_rapprochement.js (qui le réexporte), api/_echeanciers.js (LMNP) et le contrôle des pièces des sociétés
// (api/_facture_controle.js), sans import circulaire. Pur (tests/v5-fin.test.js).
const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const MOIS_FR = { janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12 };
const RE_MONTANT_ECH = /(?<![\d,.])(\d{1,3}(?:[  .]\d{3})*|\d+)[,.](\d{2})(?!\d)\s*(?:€|eur\b|euros?\b)?/i;
const enCentimes = (a) => Number(a[1].replace(/[  .]/g, '')) * 100 + Number(a[2]);
/**
 * Échéances lues dans le TEXTE d'un échéancier ou d'un contrat : chaque ligne qui porte une date (jj/mm/aaaa, jj.mm.aaaa,
 * aaaa-mm-jj ou « mars 2026 ») et un montant en euros est une échéance ; les lignes de total, de solde, de cumul, de reste à payer
 * ou de régularisation n'en sont pas (la facture de régularisation se rapproche de son propre débit). Contrat sans tableau :
 * « mensualité / cotisation mensuelle / prélèvement mensuel / échéance mensuelle / montant mensuel : 12,34 € » donne la mensualité.
 * Rien de lisible : aucune échéance (le débit reste une question).
 * @param {string} texte @returns {{ echeances: { date: string|null, mois: string, centimes: number }[], mensualite: number|null }}
 */
export function lireEcheancier(texte) {
  const echeances = [];
  let mensualite = null;
  for (const brut of String(texte || '').split('\n')) {
    const l = plat(brut);
    const mm = /(mensualite|cotisation mensuelle|prelevement mensuel|echeance mensuelle|montant mensuel)[^\d\n]{0,40}/.exec(l);
    if (mm && mensualite === null) { const a = RE_MONTANT_ECH.exec(l.slice(mm.index + mm[0].length)); if (a && enCentimes(a) > 0) mensualite = enCentimes(a); }
    if (/total|solde|cumul|regularisation|reste a payer|deja paye/.test(l)) continue;
    let date = null, mois = null;
    const d1 = /(?<!\d)(0[1-9]|[12]\d|3[01])[/.-](0[1-9]|1[0-2])[/.-](20\d\d)(?!\d)/.exec(l), d2 = /(?<!\d)(20\d\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?!\d)/.exec(l);
    const d3 = /\b(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\s+(20\d\d)\b/.exec(l);
    if (d1) date = `${d1[3]}-${d1[2]}-${d1[1]}`; else if (d2) date = `${d2[1]}-${d2[2]}-${d2[3]}`; else if (d3) mois = `${d3[2]}-${String(MOIS_FR[d3[1]]).padStart(2, '0')}`;
    const vu = d1 || d2 || d3;
    if (!vu) continue;
    const a = RE_MONTANT_ECH.exec(l.replace(vu[0], ' '));
    if (!a || !(enCentimes(a) > 0)) continue;
    echeances.push({ date, mois: date ? date.slice(0, 7) : String(mois), centimes: enCentimes(a) });
  }
  return { echeances, mensualite };
}
