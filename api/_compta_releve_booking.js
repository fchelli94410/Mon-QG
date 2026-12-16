// Lecteur PUR du relevé de versements Booking (CSV « Booking - Relevé de versements AAAA (export …).csv »).
// But : prouver chaque loyer du registre LMNP par la pièce de la plateforme (puis par le crédit bancaire du versement).
// Règle (vérifiée par Franck sur son registre, ex. Arles janvier 2026 : 549,87 − 28,87 = 521,00) :
//   loyer du registre = Montant brut + Taxe de séjour (la taxe est négative dans le relevé) ;
//   retenues = −(Commission + Frais de service de paiement), en positif ;
//   loyer − retenues = Montant payable de la ligne ; Σ Montant payable d'un versement = Montant du versement.
// Rien n'est deviné : montant illisible, TVA ou taxes non nulles, devise autre que EUR, écart de somme → erreurs.
// Sortie : { source, versements: [{ ref, date, centimes }], lignes: [{ cleBien, mois, loyer, retenues, ref, numero }],
//            autres: [{ ref, nature, cleBien, numero, centimes }], erreurs } (centimes entiers, dates AAAA-MM-JJ).
// « autres » = mouvements d'un versement qui ne sont pas un séjour (ajustement de commission, dépôt de garantie) : gardés
// pour que Σ lignes (loyer − retenues) + Σ autres = versement tombe juste, jamais comptés comme loyer.
import { lireCSV } from './_lmnp_nuits.js';

const sansAccent = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, "'").trim();
const colonne = (ligne, ...noms) => { for (const n of noms) { const k = Object.keys(ligne).find((x) => sansAccent(x) === sansAccent(n)); if (k !== undefined) return ligne[k]; } return undefined; };
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const dateValide = (s) => { const m = ISO.exec(String(s || '')); if (!m) return false; const [y, mo, d] = [+m[1], +m[2], +m[3]]; return mo >= 1 && mo <= 12 && d >= 1 && d <= new Date(Date.UTC(y, mo, 0)).getUTCDate(); };
// Montant « 549.87 » / « -28.87 » → centimes ; « - » ou vide = absent (0 seulement si facultatif) ; autre forme = null (illisible)
const centimes = (s, facultatif = false) => {
  const t = String(s ?? '').trim();
  if (t === '' || t === '-') return facultatif ? 0 : null;
  const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(t);
  if (!m) return null;
  const v = Number(m[2]) * 100 + Number((m[3] || '').padEnd(2, '0'));
  return m[1] ? -v : v;
};
const TYPE = ['Type/Type de transaction', 'Type de transaction'];
const OBLIGATOIRES = [TYPE, ['Libellé de relevé'], ['Numéro de référence'], ['Date de départ'], ["Identifiant de l'établissement"], ['Montant brut'], ['Taxe de séjour'], ['Commission'], ['Frais de service de paiement'], ['Montant payable'], ['Montant du versement'], ['Date du versement']];
const AUTRES = { 'ajustement de la commission': 'ajustement de commission', 'depot de garantie': 'dépôt de garantie' };

/** @param {string} texte contenu du CSV @param {string} [fichier] nom du fichier (pour les messages) */
export function lireReleveBooking(texte, fichier = '') {
  const res = { source: /** @type {'booking'} */ ('booking'), versements: /** @type {{ref:string,date:string,centimes:number}[]} */ ([]), lignes: /** @type {{cleBien:string,mois:string,loyer:number,retenues:number,ref:string,numero:string}[]} */ ([]), autres: /** @type {{ref:string,nature:string,cleBien:string,numero:string,centimes:number}[]} */ ([]), erreurs: /** @type {string[]} */ ([]) };
  const lignes = lireCSV(texte);
  const manque = OBLIGATOIRES.filter((noms) => !noms.some((n) => lignes.entetes.some((x) => sansAccent(x) === sansAccent(n)))).map((noms) => noms[0]);
  if (manque.length) { res.erreurs.push(`${fichier} : colonne(s) introuvable(s) : ${manque.join(', ')}`); return res; }
  const payable = new Map(); // ref → Σ Montant payable lu (centimes)
  for (const [i, l] of lignes.entries()) {
    const ou = `${fichier} ligne ${i + 2}`, typeLu = colonne(l, ...TYPE) || '', type = sansAccent(typeLu), ref = colonne(l, 'Libellé de relevé') || '';
    const devise = colonne(l, 'Devise de la transaction', 'Devise de versement');
    if (devise && devise !== '-' && devise.toUpperCase() !== 'EUR') { res.erreurs.push(`${ou} : devise « ${devise} » (seul EUR est lu)`); continue; }
    if (!ref || ref === '-') { res.erreurs.push(`${ou} : libellé de relevé absent`); continue; }
    if (type === '(payout)') {
      const date = colonne(l, 'Date du versement'), c = centimes(colonne(l, 'Montant du versement'));
      if (!dateValide(date) || c === null) { res.erreurs.push(`${ou} : versement illisible`); continue; }
      res.versements.push({ ref, date: /** @type {string} */ (date), centimes: c });
      continue;
    }
    const cleBien = colonne(l, "Identifiant de l'établissement") || '', numero = colonne(l, 'Numéro de référence') || '';
    const net = centimes(colonne(l, 'Montant payable'));
    if (AUTRES[type]) {
      if (net === null || !cleBien) { res.erreurs.push(`${ou} : ${typeLu} illisible`); continue; }
      res.autres.push({ ref, nature: AUTRES[type], cleBien, numero, centimes: net });
      payable.set(ref, (payable.get(ref) || 0) + net);
      continue;
    }
    if (type !== 'reservation') { res.erreurs.push(`${ou} : type de ligne inconnu « ${typeLu} »`); continue; }
    const depart = colonne(l, 'Date de départ'), brut = centimes(colonne(l, 'Montant brut')), taxe = centimes(colonne(l, 'Taxe de séjour'), true);
    const commission = centimes(colonne(l, 'Commission'), true), frais = centimes(colonne(l, 'Frais de service de paiement'), true);
    const tva = centimes(colonne(l, 'TVA'), true), taxes = centimes(colonne(l, 'Taxes'), true);
    if (!cleBien || !dateValide(depart) || [brut, taxe, commission, frais, net, tva, taxes].includes(null)) { res.erreurs.push(`${ou} : réservation ${numero} illisible`); continue; }
    if (tva || taxes) { res.erreurs.push(`${ou} : réservation ${numero} : TVA ou taxes non nulles, règle non vérifiée (à vérifier)`); continue; }
    const loyer = /** @type {number} */ (brut) + /** @type {number} */ (taxe), retenues = -(/** @type {number} */ (commission) + /** @type {number} */ (frais));
    if (loyer - retenues !== net) { res.erreurs.push(`${ou} : réservation ${numero} : loyer − retenues ≠ Montant payable (à vérifier)`); continue; }
    res.lignes.push({ cleBien, mois: /** @type {string} */ (depart).slice(0, 7), loyer, retenues, ref, numero });
    payable.set(ref, (payable.get(ref) || 0) + /** @type {number} */ (net));
  }
  // Preuve : Σ des lignes d'un versement = montant du versement
  for (const v of res.versements) {
    const s = payable.get(v.ref) || 0;
    if (s !== v.centimes) res.erreurs.push(`${fichier} : versement ${v.ref} du ${v.date} : ${(v.centimes / 100).toFixed(2)} € versés, ${(s / 100).toFixed(2)} € lus dans ses lignes`);
  }
  for (const ref of payable.keys()) if (!res.versements.some((v) => v.ref === ref)) res.erreurs.push(`${fichier} : lignes du relevé ${ref} sans ligne « (Payout) »`);
  return res;
}
