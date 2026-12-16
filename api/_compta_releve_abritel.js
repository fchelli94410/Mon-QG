// D340 (Franck 15/12/2026 12 h 21 : « tout chiffre … une preuve incontestable : pièce + mouvement bancaire ») : lecteur PUR
// du relevé des versements Abritel (CSV « ; »), pour prouver chaque loyer Abritel du registre LMNP par la pièce de la plateforme
// (puis par le crédit bancaire du versement, api/_compta_paiements.js › rapprocherLoyers, étape 0).
// Deux formes lues, vues sur les fichiers réels de 2026 :
//  - export « Récapitulatif paiements et frais » du site : « N° de propriété », « N° de réservation », « Date de paiement »,
//    « Montant brut de la réservation », « Déductions » (positives), « Montant du paiement », « Devise de paiement » ;
//  - relevé « Versements des 12 derniers mois » recopié de la page Abritel (une 1re ligne « Lu sur … » avant les en-têtes) :
//    « Hébergement », « Réservation », « Date de versement », « Montant brut », « Déductions » (négatives), « Paiement ».
// Une ligne = une réservation payée en un versement : loyer = montant brut ; retenues = déductions (en positif) ;
// loyer − retenues = paiement, sinon erreur. Mois du loyer = mois du versement (le registre range Abritel au mois du versement).
// Rien n'est deviné : réservation annulée ou à 0 nuit (remboursement possible après le versement), en-tête manquant, date ou montant illisible, devise autre que EUR, taxe de séjour retenue, réservation en
// double dans un même fichier → erreur citant la réservation (son versement ne prouve rien).
// Sortie (comme _compta_releve_airbnb.js) : { source, versements: [{ ref, date, centimes }], lignes: [{ cleBien, mois, loyer,
// retenues, ref }], erreurs }. ref = n° de réservation : le même versement lu dans deux fichiers n'est compté qu'une fois.

const sansAccent = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
const MOIS = { janv: 1, janvier: 1, jan: 1, fevr: 2, fevrier: 2, feb: 2, mars: 3, mar: 3, avr: 4, avril: 4, apr: 4, mai: 5, may: 5, juin: 6, jun: 6, juil: 7, juillet: 7, jul: 7, aout: 8, aug: 8, sept: 9, septembre: 9, sep: 9, oct: 10, octobre: 10, nov: 11, novembre: 11, dec: 12, decembre: 12 };
// « 6 avr. 2026 », « 6 avril 2026 », « 1 janvier 2026 » → 2026-04-06 ; autre forme ou jour impossible = null
const dateFr = (s) => {
  const m = /^(\d{1,2})\s+([a-z]+)\.?\s+(\d{4})$/.exec(sansAccent(s)); if (!m) return null;
  const mo = MOIS[/** @type {keyof typeof MOIS} */ (m[2])], y = Number(m[3]), d = Number(m[1]);
  if (!mo || d < 1 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};
// « 1166,00 », « 1166.00 », « -116,47 », « 1 049,53 € » → centimes ; vide = 0 si facultatif ; autre forme = null
const centimes = (s, facultatif = false) => {
  const t = String(s ?? '').replace(/€/g, '').replace(/[\s  ]/g, '');
  if (t === '') return facultatif ? 0 : null;
  const m = /^(-?)(\d+)(?:[.,](\d{1,2}))?$/.exec(t); if (!m) return null;
  const v = Number(m[2]) * 100 + Number((m[3] || '').padEnd(2, '0'));
  return m[1] ? -v : v;
};
// CSV « ; » (guillemets doubles possibles) ; lignes vides ignorées
const lignesCSV = (texte) => {
  const t = String(texte || '').replace(/^﻿/, ''), out = []; let champ = '', ligne = [], q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { champ += '"'; i++; } else q = false; } else champ += c; continue; }
    if (c === '"') q = true; else if (c === ';') { ligne.push(champ); champ = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; ligne.push(champ); out.push(ligne); ligne = []; champ = ''; } else champ += c;
  }
  if (champ !== '' || ligne.length) { ligne.push(champ); out.push(ligne); }
  return out.filter((l) => l.some((x) => String(x).trim() !== '')).map((l) => l.map((x) => String(x).trim()));
};
// Colonnes de chaque forme : [nom lu, …alias] ; signe des déductions : +1 positives, −1 négatives
const FORMES = [
  { bien: 'N° de propriété', ref: 'N° de réservation', date: 'Date de paiement', brut: 'Montant brut de la réservation', deductions: 'Déductions', paiement: 'Montant du paiement', devise: 'Devise de paiement', statut: 'Statut de réservation', nuits: 'Nuitées', signe: 1, taxes: ['Lodging Tax Owner Remits', 'Impôts retenus'] },
  { bien: 'Hébergement', ref: 'Réservation', date: 'Date de versement', brut: 'Montant brut', deductions: 'Déductions', paiement: 'Paiement', devise: null, statut: null, nuits: 'Nuits', signe: -1, taxes: [] }
];

/** @param {string} texte contenu du CSV @param {string} [fichier] nom du fichier (pour les messages) */
export function lireReleveAbritel(texte, fichier = '') {
  const res = { source: /** @type {'abritel'} */ ('abritel'), versements: /** @type {{ref:string,date:string,centimes:number}[]} */ ([]), lignes: /** @type {{cleBien:string,mois:string,loyer:number,retenues:number,ref:string}[]} */ ([]), erreurs: /** @type {string[]} */ ([]) };
  const L = lignesCSV(texte);
  // en-têtes : la 1re ligne qui porte toutes les colonnes d'une forme (le relevé recopié commence par « Lu sur … »)
  let forme = null, k = -1;
  for (let i = 0; i < Math.min(L.length, 5) && !forme; i++) {
    const t = L[i].map(sansAccent);
    // relecture D340 : statut, nuitées et devise exigés quand la forme les a (sinon une annulation passerait sans contrôle)
    const f = FORMES.find((x) => [x.bien, x.ref, x.date, x.brut, x.deductions, x.paiement, x.statut, x.nuits, x.devise].filter(Boolean).every((n) => t.includes(sansAccent(/** @type {string} */ (n)))));
    if (f) { forme = f; k = i; }
  }
  if (!forme) { res.erreurs.push(`${fichier} : en-têtes du relevé Abritel introuvables`); return res; }
  const t = L[k].map(sansAccent), col = (/** @type {string[]} */ l, /** @type {string|null} */ n) => (n ? l[t.indexOf(sansAccent(n))] : undefined);
  const vus = new Map();
  for (const [j, l] of L.slice(k + 1).entries()) {
    const ou = `${fichier} ligne ${k + j + 2}`, ref = col(l, forme.ref) || '';
    const devise = col(l, forme.devise);
    if (devise && devise.toUpperCase() !== 'EUR') { res.erreurs.push(`${ou} : réservation ${ref} : devise « ${devise} » (seul EUR est lu)`); continue; }
    if (forme.taxes.some((n) => t.includes(sansAccent(n)) && (centimes(col(l, n), true) || 0) !== 0)) { res.erreurs.push(`${ou} : réservation ${ref} : taxe retenue par Abritel (pas lue)`); continue; }
    // réservation annulée ou à 0 nuit : vue en 2026 remboursée au voyageur APRÈS le versement (HA-… de juillet : versé 638,21 le
    // 07/07, remboursé −731,69 le 11/07, repris sur les versements suivants) : le relevé ne dit pas ce qui reste, rien n'est prouvé
    const statut = sansAccent(col(l, forme.statut)), nuits = col(l, forme.nuits);
    if (/annul|rembours/.test(statut) || (nuits !== undefined && String(nuits).trim() === '0')) {
      const pv = centimes(col(l, forme.paiement)), pb = centimes(col(l, forme.brut)), e = (/** @type {number|null} */ v) => (v ? `${(v / 100).toFixed(2).replace('.', ',')} €` : '');
      res.erreurs.push(`${ou} : bien ${col(l, forme.bien) || '?'} : réservation ${ref}${pv || pb ? ` (brut ${e(pb)}, versement ${e(pv)})` : ''} annulée ou à 0 nuit : remboursement possible après le versement (à vérifier)`); continue;
    }
    const cleBien = col(l, forme.bien) || '', date = dateFr(col(l, forme.date));
    const brut = centimes(col(l, forme.brut)), ded = centimes(col(l, forme.deductions), true), paye = centimes(col(l, forme.paiement));
    if (!ref || !cleBien || !date || brut === null || ded === null || paye === null) { res.erreurs.push(`${ou} : réservation ${ref || '?'} illisible`); continue; }
    const retenues = forme.signe * ded;
    if (brut <= 0 || paye <= 0 || retenues < 0 || brut - retenues !== paye) { res.erreurs.push(`${ou} : réservation ${ref} : montant brut − déductions ≠ paiement (à vérifier)`); continue; }
    if (vus.has(ref)) { res.erreurs.push(`${ou} : réservation ${ref} deux fois dans le fichier (à vérifier)`); continue; }
    vus.set(ref, true);
    res.versements.push({ ref, date, centimes: paye });
    res.lignes.push({ cleBien, mois: date.slice(0, 7), loyer: brut, retenues, ref });
  }
  // réservation en double : ni elle ni son versement ne restent
  const doubles = new Set(res.erreurs.map((e) => /réservation (\S+) deux fois/.exec(e)).filter(Boolean).map((m) => /** @type {RegExpExecArray} */ (m)[1]));
  if (doubles.size) { res.versements = res.versements.filter((v) => !doubles.has(v.ref)); res.lignes = res.lignes.filter((x) => !doubles.has(x.ref)); }
  return res;
}
