// 05/12 (COL5, faille vue le 05/12) : le robot de pointage déclarait d'office « sans facture » tous les débits de FCI et Chelsy :
// aucun débit de société n'était jugé. Ici, chaque débit des relevés d'une société reçoit un statut (mêmes statuts que la
// banque LMNP, api/_banque_juge.js) :
// - décidé : Franck (ou Claude avec preuve) a tranché, clé banque|<compte>|<date>|<montant> ;
// - sans facture : la règle du relevé dit que le papier n'est pas une facture (prêt, virement interne, frais de banque…) ;
// - justifié : papier annuel du contrat (r.annuel, 06/12) ; ou un fichier de la société porte ce montant dans son nom, daté à 45 jours au plus (un fichier = un débit) ;
//   ou, à défaut, porte le nom du fournisseur, daté à 31 jours au plus (approx) ;
//   06/12 (COL9) : ou une facture pour 2 à 3 débits (montant du fichier = leur somme), ou 2 fichiers pour 1 débit (somme des 2
//   = le débit) ; chaque fois daté à 45 jours au plus de chaque débit et avec un mot du fournisseur commun ; un fichier ne sert qu'une fois ;
// - à justifier : rien de tout cela.
// Règle pure, sans réseau (tests/banque-societe.test.js).
import { jugerBanque } from './_banque_juge.js';

const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const jour = (d) => Date.parse(`${d}T12:00:00Z`) / 86400000;
const cents = (x) => Math.round(Number(x) * 100);
export const cleBanque = (o) => `banque|${o.compte}|${o.date}|${Number(o.montant).toFixed(2)}`;
// montants écrits dans un nom de fichier : « 23,00 € », « 1 234,56 EUR », « 23.00€ »
// montant avec centimes (« 23,00 € ») ou rond (« 1000 € », 06/12 : reçu de don)
export const montantsDuNom = (nom) => [...String(nom).matchAll(/(?<![\d,.-])(\d{1,3}(?:[  .]\d{3})*|\d+)(?:[,.](\d{2}))?\s*(?:€|eur\b)/gi)].map((m) => Number(m[1].replace(/[  .]/g, '')) * 100 + Number(m[2] || 0));
// date de paiement écrite dans le nom (« PAYEE 27-10-2026 ») : une facture payée longtemps après sa date
const payeDuNom = (nom) => { const m = /pay[ée]e?\s*(\d\d)[-_. ](\d\d)[-_. ](20\d\d)/i.exec(String(nom)); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
const dateDuNom = (nom) => { const m = /(20\d\d)[-_. ]?(\d\d)(?:[-_. ]?(\d\d))?/.exec(String(nom)); return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${m[1]}-${m[2]}-${m[3] && Number(m[3]) >= 1 && Number(m[3]) <= 31 ? m[3] : '15'}` : null; };
const MOTS_VIDES = /^(carte|prlv|prelevement|europeen|sepa|virement|vers|inst|instantane|web|facture|frais|paiement|cb|achat|from|pour|sarl|fci|sas|ste|des|les|the|com|prl|vir|web|gs|sg|eur|chelli|franck|ech|pret|avec|sur)$/;

const motsDe = (lib) => (plat(lib).match(/[a-z]{3,}/g) || []).filter((w) => !MOTS_VIDES.test(w));
const dateRef = (f) => f.paye || f.date;
const proche = (f, l) => !!dateRef(f) && Math.abs(jour(dateRef(f)) - jour(l.date)) <= 45;
const commun = (f, l) => motsDe(l.libelle).some((w) => f.plat.includes(w));
// 06/12 (COL9) : rapprochements « une facture pour plusieurs débits » et « deux factures pour un débit », sur les débits restés à justifier
function rapprocherGroupes(lignes, fs, pris) {
  const restants = () => lignes.filter((l) => l.statut === 'à justifier');
  const justifier = (l, extra) => { const i = lignes.indexOf(l); const { compteProbable, lib, ...b } = l; lignes[i] = { ...b, statut: 'justifié', ...extra }; };
  // 1) une facture = somme de 2 ou 3 débits
  for (const f of fs) {
    if (pris.has(f) || !f.montants.length) continue;
    const c = restants().filter((l) => proche(f, l) && commun(f, l)).slice(0, 30);
    let trouve = null;
    for (let a = 0; a < c.length && !trouve; a++) for (let b = a + 1; b < c.length && !trouve; b++) {
      const s2 = cents(c[a].montant) + cents(c[b].montant);
      if (f.montants.includes(s2)) { trouve = [c[a], c[b]]; break; }
    }
    for (let a = 0; a < c.length && !trouve; a++) for (let b = a + 1; b < c.length && !trouve; b++) for (let d = b + 1; d < c.length; d++) {
      if (f.montants.includes(cents(c[a].montant) + cents(c[b].montant) + cents(c[d].montant))) { trouve = [c[a], c[b], c[d]]; break; }
    }
    if (!trouve) continue;
    pris.add(f);
    const cles = trouve.map((l) => l.cle);
    for (const l of trouve) justifier(l, { justif: f.nom, plusieursDebits: cles });
  }
  // 2) un débit = somme de 2 fichiers
  for (const l of restants()) {
    const m = cents(l.montant);
    const c = fs.filter((f) => !pris.has(f) && f.montants.length && proche(f, l) && commun(f, l));
    let paire = null;
    for (let a = 0; a < c.length && !paire; a++) for (let b = a + 1; b < c.length; b++) {
      if (c[a].montants.some((x) => c[b].montants.includes(m - x))) { paire = [c[a], c[b]]; break; }
    }
    if (!paire) continue;
    paire.forEach((f) => pris.add(f));
    justifier(l, { justif: paire.map((f) => f.nom).join(' + '), justifs: paire.map((f) => f.nom) });
  }
}

/**
 * @param {{ operations: any[], fichiers: { nom: string, lien?: string }[], regles?: any[], decisions?: Record<string, string>, maintenant?: number }} o
 * operations : [{ compte, date, libelle, montant, sens }] lues sur les relevés ; regles : règles « releves » de la société (première qui répond gagne)
 */
export function jugerDebitsSociete({ operations, fichiers, regles = [], decisions = {}, maintenant = Date.now() }) {
  const debits = (operations || []).filter((o) => o && o.sens === 'debit').sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const fs = (fichiers || []).map((f) => ({ ...f, montants: montantsDuNom(f.nom), date: dateDuNom(f.nom), paye: payeDuNom(f.nom), plat: plat(f.nom) }));
  const pris = new Set(), lignes = [];
  const regleDe = (o) => regles.find((r) => r && r.re && (!r.comptes || r.comptes.includes(o.compte)) && (!r.sens || r.sens === 'debit') && (r.re instanceof RegExp ? r.re : new RegExp(r.re, 'i')).test(o.libelle));
  for (const o of debits) {
    const cle = cleBanque(o), base = { cle, compte: o.compte, date: o.date, montant: o.montant, libelle: o.libelle, sens: 'debit' };
    if (decisions[cle]) { lignes.push({ ...base, statut: 'décidé', raison: decisions[cle] }); continue; }
    const r = regleDe(o);
    if (r && r.piece === false) { lignes.push({ ...base, statut: 'sans facture', raison: r.raison || r.lib }); continue; }
    // 06/12 : contrat payé chaque mois (prévoyance, mutuelle, loyer) : un papier de l'année du contrat (attestation annuelle,
    // bail, échéancier) couvre tous ses prélèvements de l'année ; r.annuel = mots du nom de ce papier
    if (r && r.annuel) {
      const re = r.annuel instanceof RegExp ? r.annuel : new RegExp(r.annuel, 'i'), an = String(o.date).slice(0, 4);
      const f = fs.find((x) => re.test(x.nom) && (x.date ? x.date.slice(0, 4) === an : String(x.nom).includes(an)));
      if (f) { lignes.push({ ...base, statut: 'justifié', justif: f.nom, annuel: true }); continue; }
    }
    // contrat permanent (convention de bureau signée une fois) : le contrat daté d'avant le débit le couvre, quelle que soit l'année
    if (r && r.contrat) {
      const re = r.contrat instanceof RegExp ? r.contrat : new RegExp(r.contrat, 'i');
      const f = fs.find((x) => re.test(x.nom) && (!x.date || x.date <= o.date));
      if (f) { lignes.push({ ...base, statut: 'justifié', justif: f.nom, contrat: true }); continue; }
    }
    const m = cents(o.montant);
    const ecart = (f) => (f.paye ? Math.abs(jour(f.paye) - jour(o.date)) : f.date ? Math.abs(jour(f.date) - jour(o.date)) : 46);
    const parMontant = fs.filter((f) => !pris.has(f) && f.montants.includes(m) && (f.paye ? ecart(f) <= 10 : ecart(f) <= 45))
      .sort((a, b) => ecart(a) - ecart(b))[0];
    if (parMontant) { pris.add(parMontant); lignes.push({ ...base, statut: 'justifié', justif: parMontant.nom }); continue; }
    const mots = motsDe(o.libelle);
    const parNom = mots.length && fs.find((f) => !pris.has(f) && !f.montants.length && f.date && Math.abs(jour(f.date) - jour(o.date)) <= 31 && mots.some((w) => f.plat.includes(w)));
    if (parNom) { pris.add(parNom); lignes.push({ ...base, statut: 'justifié', justif: parNom.nom, approx: true }); continue; }
    lignes.push({ ...base, statut: 'à justifier', ...(r ? { compteProbable: r.compte, lib: r.lib } : {}) });
  }
  rapprocherGroupes(lignes, fs, pris);
  const juge = jugerBanque(lignes, maintenant);
  return { ...juge, aJustifier: lignes.filter((l) => l.statut === 'à justifier'), lignes };
}
