// Lecteur PUR de l'export Airbnb « Montant payé - toutes dates » (CSV), pour prouver chaque loyer du registre LMNP
// par la pièce de la plateforme (puis par le crédit bancaire du versement).
// Règle vérifiée sur l'export réel du 08/12/2026 : registre Saint-Maurice « Séjours janvier » 2026 = 439,00 =
// « Revenus bruts » du seul séjour parti en janvier (Montant 359,98 + Frais de service 79,02 ; ménage compris).
//   loyer = Revenus bruts ; retenues = Frais de service + Frais de Versement sur carte bancaire (en positif) ;
//   loyer − retenues = Montant de la ligne ; Σ Montant des lignes d'un « Payout » = Versé du Payout.
// Une ligne « Payout » est suivie, à la même date (colonne Date), des lignes qu'elle paie (prouvé : toutes les sommes
// de l'export tombent juste). Les « Régularisation de la résolution » / « Versement de résolution » portent un code de
// réservation et des dates : ce sont des lignes de loyer (souvent négatives) du séjour concerné.
// Dates de l'export au format MOIS/JOUR/ANNÉE (docs/ETUDE-NUITEES.md § 6). Montants « 54,50 » ou « 54.50 ».
// Rien n'est deviné : ligne illisible, devise autre que EUR, écart de somme → erreurs.
// Sortie : { source, versements: [{ ref, date, centimes }], lignes: [{ cleBien, mois, loyer, retenues, ref }], erreurs }.
import { lireCSV } from './_lmnp_nuits.js';

const sansAccent = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, "'").trim();
const colonne = (ligne, ...noms) => { for (const n of noms) { const k = Object.keys(ligne).find((x) => sansAccent(x) === sansAccent(n)); if (k !== undefined) return ligne[k]; } return undefined; };
const usDate = (s) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(s || '').trim()); if (!m) return null;
  const [y, mo, d] = [+m[3], +m[1], +m[2]];
  if (mo < 1 || mo > 12 || d < 1 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};
// « 2120.88 », « 54,50 », « -70.00 » → centimes ; vide = absent (0 seulement si facultatif) ; autre forme = null (illisible)
const centimes = (s, facultatif = false) => {
  const t = String(s ?? '').trim();
  if (t === '') return facultatif ? 0 : null;
  const m = /^(-?)(\d+)(?:[.,](\d{1,2}))?$/.exec(t);
  if (!m) return null;
  const v = Number(m[2]) * 100 + Number((m[3] || '').padEnd(2, '0'));
  return m[1] ? -v : v;
};
const OBLIGATOIRES = ['Date', 'Type', 'Code de confirmation', 'Date de fin', 'Logement', 'Code de référence', 'Montant', 'Versé', 'Frais de service', 'Revenus bruts'];
const TYPES_LOYER = ['reservation', 'regularisation de la resolution', 'versement de resolution'];

/** @param {string} texte contenu du CSV @param {string} [fichier] nom du fichier (pour les messages) */
export function lireReleveAirbnb(texte, fichier = '') {
  const res = { source: /** @type {'airbnb'} */ ('airbnb'), versements: /** @type {{ref:string,date:string,centimes:number}[]} */ ([]), lignes: /** @type {{cleBien:string,mois:string,loyer:number,retenues:number,ref:string|null,arrondi?:string}[]} */ ([]), erreurs: /** @type {string[]} */ ([]) };
  const lignes = lireCSV(texte);
  const manque = OBLIGATOIRES.filter((n) => !lignes.entetes.some((x) => sansAccent(x) === sansAccent(n)));
  if (manque.length) { res.erreurs.push(`${fichier} : colonne(s) introuvable(s) : ${manque.join(', ')}`); return res; }
  const sommes = new Map(); // ref → Σ Montant des lignes payées
  const rangs = new Map(); // D348 : date|montant → rang du versement sans référence
  /** @type {{ref:string,date:string,c:number}|null} */ let courant = null; // dernier Payout lu (ses lignes suivent, même date)
  for (const [i, l] of lignes.entries()) {
    const ou = `${fichier} ligne ${i + 2}`, typeLu = colonne(l, 'Type') || '', type = sansAccent(typeLu);
    const devise = colonne(l, 'Devise');
    if (devise && devise.toUpperCase() !== 'EUR') { res.erreurs.push(`${ou} : devise « ${devise} » (seul EUR est lu)`); courant = type === 'payout' ? null : courant; continue; }
    const date = usDate(colonne(l, 'Date'));
    if (type === 'payout') {
      // D348 : export d'un autre profil sans « Code de référence » sur les Payout : versement repéré par sa date, son montant et son rang
      // parmi les versements de même date et même montant (stable d'un export à l'autre, contrairement au n° de ligne)
      const c = centimes(colonne(l, 'Versé')), base = date && c !== null ? `${date}|${c}` : '';
      const ref = colonne(l, 'Code de référence') || (base ? `${base}#${(rangs.set(base, (rangs.get(base) || 0) + 1), rangs.get(base))}` : '');
      if (!ref || !date || c === null) { res.erreurs.push(`${ou} : versement illisible`); courant = null; continue; }
      res.versements.push({ ref, date, centimes: c }); courant = { ref, date, c };
      continue;
    }
    if (!TYPES_LOYER.includes(type)) { res.erreurs.push(`${ou} : type de ligne inconnu « ${typeLu} »`); continue; }
    const code = colonne(l, 'Code de confirmation') || '', cleBien = colonne(l, 'Logement') || '', depart = usDate(colonne(l, 'Date de fin'));
    const loyer = centimes(colonne(l, 'Revenus bruts')), net = centimes(colonne(l, 'Montant'));
    const fs = centimes(colonne(l, 'Frais de service'), true), fv = centimes(colonne(l, 'Frais de Versement sur carte bancaire'), true);
    if (!code || !cleBien || !depart || loyer === null || net === null || fs === null || fv === null) { res.erreurs.push(`${ou} : ${typeLu} ${code} illisible`); continue; }
    let retenues = fs + fv, arrondi = '';
    // D360 (coordinateur 16/12/2026 16 h 30) : frais arrondis par Airbnb à 1 centime près (brut 55,00 − frais 8,52 ≠ montant 46,47) :
    // pris seulement si le montant de la ligne = le versement « Payout » lu juste avant (même date, une seule ligne) ; la retenue réelle =
    // brut − montant versé, avec la mention écrite. Le crédit bancaire au centime reste exigé au rapprochement (étape 0, D248).
    if (loyer > 0 && net > 0 && loyer - retenues !== net && Math.abs(loyer - retenues - net) === 1 && courant && courant.date === date && courant.c === net && !sommes.has(courant.ref)) {
      arrondi = `frais Airbnb arrondis à ${(retenues / 100).toFixed(2).replace('.', ',')} dans leur fichier ; retenue déduite ${((loyer - net) / 100).toFixed(2).replace('.', ',')} = brut − montant versé`;
      retenues = loyer - net;
    }
    if (loyer - retenues !== net) { res.erreurs.push(`${ou} : ${typeLu} ${code} : Revenus bruts − frais ≠ Montant (à vérifier)`); continue; }
    const ref = courant && courant.date === date ? courant.ref : null;
    if (!ref) res.erreurs.push(`${ou} : ${typeLu} ${code} sans ligne « Payout » lue juste avant à la même date`);
    else sommes.set(ref, (sommes.get(ref) || 0) + net);
    res.lignes.push({ cleBien, mois: depart.slice(0, 7), loyer, retenues, ref, ...(arrondi ? { arrondi } : {}) });
  }
  // Preuve : Σ des lignes d'un versement = montant versé
  for (const v of res.versements) {
    const s = sommes.get(v.ref) || 0;
    if (s !== v.centimes) res.erreurs.push(`${fichier} : versement ${v.ref} du ${v.date} : ${(v.centimes / 100).toFixed(2)} € versés, ${(s / 100).toFixed(2)} € lus dans ses lignes`);
  }
  return res;
}
