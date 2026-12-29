// Lot 30 (21/12/2026, étape 6, case 156 de la 2033-A) : capital restant dû de chaque prêt à la fin de l'exercice, LU sur le
// tableau d'amortissement de la banque (règle 6 du plan : jamais recalculé), comparé au solde de ses comptes 164 du FEC du cabinet.
// Texte « pdftotext -layout » des tableaux rangé par le robot « Classement » (base-juge-prets:<an>, api/_compta_liasse_juge.js).
// Fonctions pures.
import { refusPart, partCentimes, borneEcriture } from './quote-part.js';

export const NB = /^\d{1,3}(?:[ \u00a0]\d{3})*,\d{2}$/;
export const cent = (/** @type {string} */ s) => Math.round(Number(s.replace(/[ \u00a0]/g, '').replace(',', '.')) * 100);
/** colonnes d'une ligne de tableau : séparées par 2 espaces ou plus (le séparateur de milliers est un espace seul) */
export const colonnes = (/** @type {string} */ l) => l.trim().split(/\s{2,}/);
/** lot A-4 : montant débloqué imprimé en tête d'un tableau LCL (« MONTANT TOTAL DEBLOQUE : EUR … ») : restant d'avant la 1re échéance */
export const montantDebloque = (/** @type {string} */ texte) => {
  const m = /MONTANT TOTAL DEBLOQUE\s*:\s*EUR\s+(\d{1,3}(?:[ \u00a0]\d{3})*,\d{2})\b/.exec(String(texte || ''));
  return m ? cent(m[1]) : null;
};
/** lot A-4 : début d'une ligne d'échéance LCL numérotée (« 001 jj/mm/aaaa … », nouveau prêt sans colonne d'intérêts différés) */
export const DEBUT_NUM = /^\s*(\d{3})\s+(\d\d)\/(\d\d)\/(\d{4})\s/;

/** lot prets-montevrain-1 : tableau LCL réédité en cours de prêt : la 1re ligne « ECH jj/mm/aaaa … » rappelle la dernière échéance passée */
const DEBUT_AVENANT = /^\s*(ECH|\d{3})\s+(\d\d)\/(\d\d)\/(\d{4})\s/, RAPPEL = /^\s*(ECH)\s+(\d\d)\/(\d\d)\/(\d{4})\s/m;
/** montants d'une ligne, séparés par un ou plusieurs espaces ; tout autre texte sur la ligne = aucun montant (ligne illisible) */
const montantsSeuls = (/** @type {string} */ s) => { const re = /(?<!\S)\d{1,3}(?:[ \u00a0]\d{3})*,\d\d(?!\S)/g; return s.replace(re, '').trim() ? [] : s.match(re) || []; };

/** lot A-4c : montant des intérêts de franchise capitalisés imprimé en tête d'un tableau LCL ; null si absent */
export const interetsCapitalises = (/** @type {string} */ texte) => {
  const m = /MONTANT DES INTERETS CAPITALISES AU COURS DE LA FRANCHISE\s*:\s*EUR\s+(\d{1,3}(?:[ \u00a0]\d{3})*,\d{2})\b/.exec(String(texte || ''));
  return m ? cent(m[1]) : null;
};
/** lot A-4c : tableau BRED : montant du prêt (« Montant : … EUR », restant d'avant la 1re ligne) et montant de l'échéance imprimé */
const montantPretBred = (/** @type {string} */ texte) => {
  const m = /^\s*Montant\s*:\s*(\d{1,3}(?:[ \u00a0]\d{3})*,\d{2})\s*EUR/m.exec(String(texte || ''));
  return m ? cent(m[1]) : null;
};
const MONTANT_ECHEANCE_BRED = /Montant de l['’]échéance\s*:\s*(\d{1,3}(?:[ \u00a0]\d{3})*,\d{2})\s*EUR/;
/** mises en page de tableaux connues (config/liasses-deposees.json › prets › lecteur) */
export const LECTEURS = ['ca', 'lcl', 'lcl-num', 'lcl-avenant', 'bred'];
/** lot A-4b : documents de prêt qui ne sont pas des tableaux : attestation annuelle des intérêts de la banque (total du prêt) ;
 * relecture A-19b : jamais lue comme tableau du restant dû (case 156) */
export const LECTEURS_ATTESTATION = ['attestation-interets'];
/** relecture A-4 (G1) : ligne datée « jj/mm/aaaa » portant au moins 2 montants « n,nn » : une échéance possible, jamais sautée */
const ligneDatee = (/** @type {string} */ l) => /\d\d\/\d\d\/\d{4}/.test(l) && (l.match(/\d,\d\d(?!\d)/g) || []).length >= 2;
const iso = (/** @type {RegExpExecArray} */ m, /** @type {number} */ j) => `${m[j + 2]}-${m[j + 1]}-${m[j]}`;
const dateReelle = (/** @type {string} */ d) => { const t = Date.parse(`${d}T00:00:00Z`); return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d; };

/** montants « n,nn » d'une ligne après la position donnée, avec la position de fin de chaque nombre (alignement des colonnes) */
const montantsPos = (/** @type {string} */ l, /** @type {number} */ depuis) => [...l.slice(depuis).matchAll(/(?<!\S)\d{1,3}(?:[ \u00a0]\d{3})*,\d\d(?!\S)/g)]
  .map((x) => ({ v: cent(x[0]), fin: depuis + /** @type {number} */ (x.index) + x[0].length }));
/**
 * Tableau CA : fins des colonnes « capital » et « intérêts exigibles » sur la page de la ligne (pages séparées par « \f »), lues sur
 * les échéances complètes de la page (montant = capital + intérêts, restant imprimé).
 * @param {string[]} lignes @param {number} i
 */
function colonnesPage(lignes, i) {
  let a = Math.max(i, 0), b = i < 0 ? lignes.length - 1 : i; // i < 0 : tout le tableau
  if (i >= 0) {
    while (a > 0 && !lignes[a].includes('\f')) a--;
    while (b + 1 < lignes.length && !lignes[b + 1].includes('\f')) b++;
  }
  /** @type {{ capital: number[], interets: number[] }} */ const col = { capital: [], interets: [] };
  for (const l of lignes.slice(a, b + 1)) {
    const m = /^\s*ECHEANCE\s+\d\d\/\d\d\/\d{4}\s/.exec(l.replace(/^\f/, ''));
    if (!m) continue;
    const p = montantsPos(l, l.indexOf(m[0].trim()) + m[0].trim().length);
    if (p.length === 4 && p[0].v === p[1].v + p[2].v) { col.capital.push(p[1].fin); col.interets.push(p[2].fin); }
  }
  return col;
}
/**
 * Colonne (capital ou intérêts) d'un nombre finissant à la position donnée : celles de la page, sinon celles de tout le tableau ;
 * null si elle n'est pas située sans doute (aucune ou les deux).
 * @param {string[]} lignes @param {number} i @param {number} fin
 * @returns {{ capital: boolean, finInterets: number } | null}
 */
function situer(lignes, i, fin) {
  for (const col of [colonnesPage(lignes, i), colonnesPage(lignes, -1)]) {
    if (!col.capital.length) continue;
    const k = col.capital.some((f) => Math.abs(f - fin) <= 1), t = col.interets.some((f) => Math.abs(f - fin) <= 1);
    return k === t ? null : { capital: k, finInterets: Math.max(...col.interets) };
  }
  return null;
}
/** @typedef {{ date: string, capital: number, interets: number, differes: number, crd: number, capitalises?: number, total?: number, assurance?: number, frais?: number }} Ligne */
/**
 * Lot A-4, relecture M5 : SEUL lecteur des tableaux d'amortissement, pour la case 156 (restant dû) comme pour la case 294 (intérêts).
 * Lignes d'échéance contrôlées une à une (échéance = somme des colonnes, restant enchaîné) ; une ligne datée portant au moins
 * 2 montants qui n'est pas reconnue (hors « PAUSE » des tableaux CA) rend le tableau entier illisible (relecture G1 : jamais sautée).
 * ca : « ECHEANCE[ DE] jj/mm/aaaa taux montant capital intérêts … restant » (montant = capital + intérêts ; la baisse du restant
 *   au-delà du capital rembourse des intérêts différés, au plus ceux dus et au plus les intérêts de la ligne ; une ligne à un seul
 *   montant (capital OU intérêts) est tranchée par l'enchaînement du restant : une seule lecture possible, sinon illisible) ;
 *   « ECHEANCE DIFFEREE jj/mm/aaaa taux différé restant » (restant = précédent + différé) ; « REALISATION jj/mm/aaaa taux
 *   [montant] restant » (déblocage : restant = précédent + montant, ou inchangé sans montant) ; « PAUSE » = information.
 * lcl : « ECH|NNN jj/mm/aaaa amortissement intérêts assurance frais échéance restant différés total » (échéance = somme des 4
 *   premiers, total = restant + différés, restant = précédent − amortissement ; NNN = échéances à venir numérotées) ;
 *   « DBL jj/mm/aaaa » = déblocage (5 premières colonnes nulles, restant qui monte).
 * lcl-num : « NNN jj/mm/aaaa amortissement intérêts assurance frais échéance restant » (sans différés ; 1re ligne enchaînée au
 *   montant débloqué imprimé en tête).
 * lcl-avenant, lot prets-montevrain-1 : tableau réédité en cours de prêt (modification financière) : mêmes six montants que lcl-num,
 *   séparés par un espace ou plus ; « ECH » admis seulement en 1re ligne (dernière échéance passée = restant d'avant).
 * lcl, lot A-4c : capitalisation des intérêts différés de la franchise : ligne sans amortissement, intérêts ni frais (assurance
 *   seule permise, relecture G1) dont le restant monte du montant
 *   « INTERETS CAPITALISES AU COURS DE LA FRANCHISE » imprimé en tête, différés remis à 0 alors qu'ils étaient dus juste avant (au
 *   plus le montant capitalisé) ; une seule fois par tableau ; le montant capitalisé est une charge (champ capitalises).
 * bred, lot A-4c : « N jj/mm/aaaa capital franchise intérêts-à-percevoir intérêts assurance commission restant charges » ; montant
 *   de l'échéance imprimé avant les lignes (« Montant de l'échéance : … EUR ») = somme des 6 premières colonnes ; restant =
 *   précédent − capital (1re ligne : montant du prêt imprimé « Montant : … EUR ») ; charges restantes = précédentes − franchise ;
 *   intérêts à percevoir non nuls = mise en page non vue (illisible) ; intérêts = colonne « intérêts de l'échéance » ; la franchise
 *   amortie (intérêts d'une franchise passée) n'est ni du capital ni une charge de l'exercice.
 * premierControle : restant de la 1re échéance contrôlé (déblocage ou montant débloqué avant elle) ; deblocages : dates des
 * déblocages (un déblocage après la dernière échéance retenue change le restant).
 * @param {string} texte @param {string} lecteur
 * @returns {{ ok: true, lignes: Ligne[], debloque: number|null, premierControle: boolean, deblocages: string[], details: any[] } | { ok: false, raison: string }}
 */
export function lireEcheances(texte, lecteur) {
  if (!LECTEURS.includes(lecteur)) return { ok: false, raison: 'mise en page de tableau inconnue' };
  /** @type {Ligne[]} */ const lignes = [];
  /** @type {string[]} */ const deblocages = [];
  // lot prets-differes-2 : détail de chaque échéance lue (même ordre que lignes) : restant d'avant (prec du lecteur), taux de la ligne
  // en millionièmes de point (ca), différé nouveau et remboursement de différés (ca), type de ligne ; deblocagesAvant : restant d'avant
  /** @type {any[]} */ const details = [];
  const debloque = lecteur === 'lcl-num' ? montantDebloque(texte) : lecteur === 'bred' ? montantPretBred(texte) : null;
  const capImprime = lecteur === 'lcl' ? interetsCapitalises(texte) : null;
  let capVue = false, montantEch = /** @type {number|null} */ (null), charges = /** @type {number|null} */ (null);
  /** @type {number|null} */ let prec = debloque, premierControle = debloque !== null;
  let dus = 0; // ca : intérêts différés dus (somme des différés moins les remboursements)
  const ko = (/** @type {string} */ d, /** @type {string} */ r) => ({ ok: /** @type {false} */ (false), raison: `échéance du ${d} : ${r} : tableau illisible` });
  const echeance = (/** @type {Ligne} */ x, /** @type {any} */ det = {}) => { if (!lignes.length) premierControle = prec !== null; details.push({ prec, ...det }); lignes.push(x); prec = x.crd; };
  const lignesTexte = String(texte || '').split('\n');
  for (let numero = 0; numero < lignesTexte.length; numero++) {
    const l = lignesTexte[numero];
    if (lecteur === 'ca') {
      const m = /^\s*(ECHEANCE DIFFEREE|ECHEANCE DE|ECHEANCE|REALISATION)\s+(\d\d)\/(\d\d)\/(\d{4})\s/.exec(l);
      if (!m) { if (!/^\s*PAUSE\s/.test(l) && ligneDatee(l)) return { ok: false, raison: 'ligne datée avec montants non reconnue : tableau illisible' }; continue; }
      const d = iso(m, 2), pos = montantsPos(l, m[0].length), n = pos.map((x) => x.v);
      if (!dateReelle(d)) return ko(d, 'date impossible');
      // dernière échéance : « montant capital intérêts » sans restant imprimé (prêt soldé : restant 0)
      const solde = m[1] === 'ECHEANCE' && n.length === 3 && n[2] > 0 && n[0] === n[1] + n[2];
      const crd = solde ? 0 : n[n.length - 1], mil = solde ? n : n.slice(0, -1);
      if (crd === undefined) return ko(d, 'restant non lu');
      if (m[1] === 'REALISATION') {
        if (mil.length > 1 || crd !== (prec ?? 0) + (mil[0] || 0) || (!mil.length && prec === null)) return ko(d, 'réalisation : restant ≠ précédent + montant réalisé');
        prec = crd; deblocages.push(d); continue;
      }
      if (m[1] === 'ECHEANCE DIFFEREE') {
        if (mil.length !== 1) return ko(d, 'échéance différée sans un seul montant');
        if (prec !== null && crd !== prec + mil[0]) return ko(d, 'restant ≠ précédent + différé');
        dus += mil[0]; echeance({ date: d, capital: 0, interets: 0, differes: dus, crd }, { type: 'differee', taux: tauxCa(l) }); continue;
      }
      /** @type {Array<[number, number]>} */ let lectures;
      let nouveau = 0; // intérêts de l'échéance différés à nouveau (colonne « intérêts et frais différés » d'une ligne ECHEANCE)
      if (mil.length === 3 && mil[0] === mil[1] + mil[2]) lectures = [[mil[1], mil[2]]];
      else if (mil.length === 3 && mil[0] === mil[1] && !solde) {
        // « montant x différé » : x est le capital OU les intérêts exigibles, tranché par la colonne de x sur la page (fin du nombre
        // alignée sur celle du capital ou des intérêts des échéances complètes de la même page), jamais deviné
        const c = situer(lignesTexte, numero, pos[1].fin);
        if (!c || pos[2].fin <= c.finInterets + 3) return ko(d, 'montant et un différé : colonne du montant non située sur la page');
        lectures = [c.capital ? [mil[1], 0] : [0, mil[1]]]; nouveau = mil[2];
      } else if (mil.length === 2 && mil[0] === mil[1]) lectures = [[mil[0], 0], [0, mil[0]]];
      else return ko(d, mil.length === 3 ? 'montant ≠ capital + intérêts' : 'colonnes non reconnues');
      // remboursement de différés = baisse du restant − capital + différé nouveau ; sans ligne précédente : aucun différé dû
      const p0 = prec;
      let ok = lectures.map(([k, i]) => ({ k, i, r: p0 === null ? 0 : p0 - crd - k + nouveau })).filter((x) => x.r >= 0 && x.r <= dus && x.r <= x.i);
      if (ok.length === 2) { // un seul montant, l'enchaînement ne tranche pas (1re ligne) : colonne du montant sur la page
        const c = situer(lignesTexte, numero, pos[1].fin);
        ok = c ? ok.filter((x) => (c.capital ? x.k : x.i) !== 0) : ok;
      }
      if (ok.length !== 1) return ko(d, ok.length ? 'capital ou intérêts : lecture ambiguë' : 'restant non enchaîné à l’échéance d’avant');
      dus += nouveau - ok[0].r; echeance({ date: d, capital: ok[0].k, interets: ok[0].i, differes: dus, crd }, { type: 'echeance', taux: tauxCa(l), nouveau, rembourse: ok[0].r }); continue;
    }
    if (lecteur === 'bred') {
      const me = MONTANT_ECHEANCE_BRED.exec(l);
      if (me) { montantEch = cent(me[1]); continue; }
      const mb = /^\s*(\d{1,3})\s+(\d\d)\/(\d\d)\/(\d{4})\s/.exec(l);
      if (!mb) { if (ligneDatee(l)) return { ok: false, raison: 'ligne datée avec montants non reconnue : tableau illisible' }; continue; }
      const d = iso(mb, 2), c = colonnes(l.slice(mb[0].length));
      if (!dateReelle(d)) return ko(d, 'date impossible');
      if (c.length !== 8 || !c.every((x) => NB.test(x))) return ko(d, 'montants illisibles (colonnes non séparées)');
      const v = c.map(cent);
      if (montantEch === null || v.slice(0, 6).reduce((t, x) => t + x, 0) !== montantEch) return ko(d, 'montant de l’échéance imprimé absent ou ≠ somme des colonnes');
      if (v[2] !== 0) return ko(d, 'intérêts à percevoir non nuls (mise en page non vue)');
      if (prec === null) return ko(d, 'montant du prêt non lu en tête du tableau');
      if (v[6] !== prec - v[0]) return ko(d, lignes.length ? 'restant ≠ précédent − capital amorti' : 'premier restant ≠ montant du prêt − capital amorti');
      if (charges !== null && v[7] !== charges - v[1]) return ko(d, 'charges restantes ≠ précédentes − franchise amortie');
      charges = v[7];
      echeance({ date: d, capital: v[0], interets: v[3], differes: 0, crd: v[6], total: montantEch, assurance: v[4], frais: v[1] + v[5] }); continue;
    }
    const m = lecteur === 'lcl' ? /^\s*(ECH|DBL|\d{3})\s+(\d\d)\/(\d\d)\/(\d{4})\s/.exec(l) : lecteur === 'lcl-avenant' && !lignes.length ? DEBUT_AVENANT.exec(l) : DEBUT_NUM.exec(l);
    if (!m) { if (ligneDatee(l)) return { ok: false, raison: 'ligne datée avec montants non reconnue : tableau illisible' }; continue; }
    const d = iso(m, 2), c = lecteur === 'lcl-avenant' ? montantsSeuls(l.slice(m[0].length)) : colonnes(l.slice(m[0].length));
    if (!dateReelle(d)) return ko(d, 'date impossible');
    if (c.length !== (lecteur === 'lcl' ? 8 : 6) || !c.every((x) => NB.test(x))) return ko(d, 'montants illisibles (colonnes non séparées)');
    const v = c.map(cent);
    if (v[4] !== v[0] + v[1] + v[2] + v[3]) return ko(d, 'échéance ≠ amortissement + intérêts + assurance + frais');
    const differes = lecteur === 'lcl' ? v[6] : 0;
    if (lecteur === 'lcl' && v[7] !== v[5] + v[6]) return ko(d, 'total ≠ restant + intérêts différés');
    if (m[1] === 'DBL') {
      if (v.slice(0, 5).some((x) => x !== 0) || (prec !== null && v[5] < prec)) return ko(d, 'déblocage avec échéance non nulle ou restant qui baisse');
      prec = v[5]; deblocages.push(d); continue;
    }
    // lot A-4c : capitalisation des différés de la franchise (montant imprimé en tête, une fois, différés dus juste avant) ;
    // relecture G1 : amortissement, intérêts et frais nuls (seule l'assurance peut être payée) : les intérêts du mois sont DANS le
    // montant capitalisé, jamais comptés en plus
    const dus0 = lignes.length ? lignes[lignes.length - 1].differes : 0;
    if (lecteur === 'lcl' && prec !== null && !capVue && capImprime !== null && capImprime > 0 && v[0] === 0 && v[1] === 0 && v[3] === 0
      && differes === 0 && v[5] - prec === capImprime && dus0 > 0 && dus0 <= capImprime) {
      capVue = true; echeance({ date: d, capital: 0, interets: 0, differes: 0, crd: v[5], capitalises: capImprime, total: v[4], assurance: v[2], frais: v[3] }); continue;
    }
    if (prec !== null && v[5] !== prec - v[0]) return ko(d, lignes.length ? 'restant ≠ précédent − amortissement' : 'premier restant ≠ montant débloqué − amortissement');
    if (prec === null && lecteur === 'lcl-num') return ko(d, 'montant débloqué non lu en tête du tableau');
    echeance({ date: d, capital: v[0], interets: v[1], differes, crd: v[5], total: v[4], assurance: v[2], frais: v[3] }); // lot A-19b : montant de l'échéance, assurance et frais imprimés (contrôle banque)
  }
  if (!lignes.length) return { ok: false, raison: 'aucune échéance lue sur le tableau' };
  for (let i = 1; i < lignes.length; i++) if (lignes[i].date < lignes[i - 1].date) return { ok: false, raison: 'échéances lues hors de l’ordre des dates' };
  // lot A-4b (MOYEN 2) : deux échéances à la même date seraient comptées deux fois (intérêts, capital) : jamais additionnées
  for (let i = 1; i < lignes.length; i++) if (lignes[i].date === lignes[i - 1].date) return { ok: false, raison: `deux échéances à la même date (${lignes[i].date}) : tableau illisible` };
  return { ok: true, lignes, debloque, premierControle, deblocages, details };
}
/** lot prets-differes-2 : taux imprimé après la date d'une ligne « ca » (4 décimales), en millionièmes de point ; null s'il manque */
function tauxCa(/** @type {string} */ l) {
  const m = /^\s*(?:ECHEANCE DIFFEREE|ECHEANCE DE|ECHEANCE|REALISATION)\s+\d\d\/\d\d\/\d{4}\s+(\d{1,2}),(\d{4})(?=\s)/.exec(l);
  return m ? Number(m[1]) * 1000000 + Number(m[2]) * 100 : null;
}
/** taux écrit « e,dddddd » en millionièmes de point @param {string} e @param {string} d */
const millioniemes = (e, d) => Number(e) * 1000000 + Number(d);
/**
 * lot prets-differes-2 : intérêts d'un mois sur une base (centimes) à un taux annuel (millionièmes de point) : base × taux / 1200, au
 * centime le plus proche, demi-centime vers le haut, calcul en entiers (règle lmnp-echeance-pret, critère « frais »).
 * @param {number} base @param {number} taux
 */
export const interetsDuMois = (base, taux) => Math.floor((2 * base * taux + 1200000000) / 2400000000);
const NOMBRE = String.raw`\d{1,3}(?:[ \u00a0]\d{3})*,\d{2}`;
/** taux unique d'un tableau « lcl » : étiquettes de la liste fermée (« Taux d'intérêt : », « TAUX DEBITEUR EN COURS : »), toutes égales,
 * et chaque période « MENSUELLE x % » égale ; TAEG, TEG, taux de retard jamais lus ; null sinon @param {string} texte */
function tauxLcl(texte) {
  const lus = [...texte.matchAll(/(?:Taux d['’]intérêt\s*:|TAUX DEBITEUR EN COURS\s*:)\s*(\d{1,2}),(\d{6})(?!\d)/g)].map((m) => millioniemes(m[1], m[2]));
  const periodes = [...texte.matchAll(/MENSUELLE\s+(\d{1,2}),(\d{6})\s*%/g)].map((m) => millioniemes(m[1], m[2]));
  if (!lus.length || lus.some((t) => t !== lus[0]) || periodes.some((t) => t !== lus[0])) return null;
  return lus[0];
}
/** tableau « ca » : en-têtes de frais présents et nuls, titre « depuis son origine », montant du prêt imprimé une seule fois ; sinon null
 * @param {string} texte @returns {{ montant: number } | null} */
function enTeteCa(texte) {
  const gestion = [...texte.matchAll(/Frais de gestion\s+(\S+)\s*%/g)].map((m) => m[1]);
  const realisation = [...texte.matchAll(/Frais réalisation différés\s+(\S+)\s*EUR/g)].map((m) => m[1]);
  if (!gestion.length || gestion.some((x) => x !== '0,0000') || !realisation.length || realisation.some((x) => x !== '0')) return null;
  if (!/TABLEAU D['’]AMORTISSEMENT DEPUIS SON ORIGINE/i.test(texte)) return null;
  const montants = [...texte.matchAll(new RegExp(`Montant\\s+(${NOMBRE})\\s*EUR`, 'g'))].map((m) => cent(m[1]));
  return montants.length === 1 ? { montant: montants[0] } : null;
}
/**
 * lot prets-differes-2 : dates des échéances dont la variation des intérêts différés est prouvée sans frais par le tableau lui-même :
 * origine du stock prouvée (ca : 1re ligne REALISATION, ou ECHEANCE sans capital au restant égal au montant imprimé ; lcl : différés
 * imprimés à 0), chaque hausse égale à interetsDuMois(restant d'avant hors différés, taux) et chaque baisse d'un stock dont toutes les
 * hausses depuis le dernier zéro sont prouvées, lignes des années d'avant comprises ; différé nouveau d'une ligne ECHEANCE (ca) prouvé si
 * intérêts du mois (exigibles − différés remboursés + différé nouveau) = interetsDuMois ; une ligne qui rembourse des différés aussi
 * (avis de l'expert, réserve 1 : des frais ajoutés au remboursement passeraient sinon) ; une hausse non prouvée, un différé nouveau non
 * prouvé ou un déblocage pendant que des différés sont dus garde le doute jusqu'au retour du stock à zéro (jamais sans origine).
 * Rien n'est supposé : en-tête, taux ou montant absent = aucune date.
 * @param {string} texte @param {string} lecteur @returns {Set<string>}
 */
export function differesProuves(texte, lecteur) {
  /** @type {Set<string>} */ const out = new Set();
  if (lecteur !== 'ca' && lecteur !== 'lcl') return out;
  const t = String(texte || ''), r = /** @type {any} */ (lireEcheances(t, lecteur));
  if (!r.ok) return out;
  const tete = lecteur === 'ca' ? enTeteCa(t) : null, taux = lecteur === 'lcl' ? tauxLcl(t) : null;
  if (lecteur === 'ca' ? !tete : taux === null) return out;
  const { lignes, details, deblocages } = r;
  let origine = false;
  if (lecteur === 'ca') {
    const d0 = details[0], x0 = lignes[0];
    origine = d0.prec !== null || (d0.type === 'echeance' && x0.capital === 0 && d0.rembourse === 0 && d0.nouveau === 0 && x0.crd === /** @type {any} */ (tete).montant);
  }
  let doute = !origine;
  lignes.forEach((/** @type {any} */ x, /** @type {number} */ i) => {
    const d = details[i], avant = i ? lignes[i - 1].differes : (lecteur === 'ca' ? 0 : null), dateAvant = i ? lignes[i - 1].date : '';
    if (lecteur === 'lcl') {
      if (avant === null) { doute = x.differes !== 0; if (!doute) out.add(x.date); return; }
      if (deblocages.some((/** @type {string} */ b) => b > dateAvant && b <= x.date) && avant > 0) doute = true;
      const hausse = x.differes - avant;
      if (hausse > 0 && !(x.capital === 0 && x.interets === 0 && x.frais === 0 && d.prec !== null && interetsDuMois(d.prec, /** @type {number} */ (taux)) === hausse)) doute = true;
      if (hausse < 0 && (d.prec === null || interetsDuMois(d.prec, /** @type {number} */ (taux)) !== x.interets + hausse)) doute = true;
      if (x.frais) doute = true;
      if (!doute) out.add(x.date);
      if (x.differes === 0) doute = false;
      return;
    }
    if (deblocages.some((/** @type {string} */ b) => b > dateAvant && b <= x.date) && /** @type {number} */ (avant) > 0) doute = true;
    const base = d.prec === null ? null : d.prec - /** @type {number} */ (avant), mois = base === null || d.taux === null ? null : interetsDuMois(base, d.taux);
    if (d.type === 'differee' && (mois === null || mois !== x.differes - /** @type {number} */ (avant))) doute = true;
    if (d.type === 'echeance' && (d.nouveau > 0 || d.rembourse > 0) && (mois === null || mois !== x.interets - d.rembourse + d.nouveau)) doute = true;
    if (!doute) out.add(x.date);
    if (x.differes === 0 && origine) doute = false;
  });
  return out;
}
/**
 * lot A-4 : tableaux déclarés d'un prêt (config/liasses-deposees.json › prets) : l'entrée du prêt lui-même (pret = id) ou ses
 * documents successifs (pretDe = id, chacun avec sa période { du?, au? } : tableau remplacé en cours d'année par un report ou un
 * nouveau prêt), dans l'ordre de la config.
 * @param {any[]} tableaux @param {string} id
 */
export const tableauxDuPret = (tableaux, id) => (tableaux || []).filter((x) => x && (x.pret === id || x.pretDe === id));
/** la période d'un tableau contient-elle la date ? (bornes absentes = ouvertes) @param {any} t @param {string} d */
export const dansPeriode = (t, d) => { const p = (t && t.periode) || {}; return (!p.du || p.du <= d) && (!p.au || d <= p.au); };
/**
 * lot A-4 : contrôles communs aux cases 156 et 294 sur une entrée de tableau : quote-part prouvée, texte rangé = tableau déclaré.
 * @returns {{ statut: string, cause: string } | null} null = entrée utilisable
 */
export function entreeInvalide(/** @type {any} */ t, /** @type {any} */ lus, /** @type {any} */ quotesParts, sansQuotePart = false) {
  const qp = sansQuotePart ? null : quotePartInvalide(t, quotesParts);
  if (qp) return qp;
  if (!t.lecteur) return { statut: 'a-prouver', cause: String(t.raison || 'tableau d’amortissement sans mise en page déclarée') };
  const l = lus && lus[t.pret];
  if (!l || typeof l.texte !== 'string') return { statut: 'illisible', cause: `tableau ${t.pret} pas encore lu par le robot « Classement »` };
  if ((l.fichier || null) !== (t.fichier || t.item || null)) return { statut: 'illisible', cause: `tableau ${t.pret} rangé ≠ tableau déclaré (config changée) : à relire par le robot « Classement »` };
  // relecture M4 : nouveau prêt : la période déclarée commence le lendemain de la date de départ imprimée sur le tableau
  if (t.lecteur === 'lcl-num') {
    const dep = dateDepart(l.texte);
    if (!dep) return { statut: 'illisible', cause: `tableau ${t.pret} : date de départ du prêt non lue en tête du tableau` };
    if (((t.periode || {}).du || null) !== lendemain(dep)) return { statut: 'illisible', cause: `tableau ${t.pret} : début de période déclaré ≠ lendemain de la date de départ imprimée (${dep}) (config/liasses-deposees.json › prets › periode)` };
  }
  // lot prets-montevrain-1 : tableau réédité : la période déclarée commence le lendemain de l'échéance rappelée en 1re ligne
  const rappel = t.lecteur === 'lcl-avenant' ? RAPPEL.exec(l.texte) : null;
  if (rappel && ((t.periode || {}).du || null) !== (dateReelle(iso(rappel, 2)) ? lendemain(iso(rappel, 2)) : null)) return { statut: 'illisible', cause: `tableau ${t.pret} : début de période déclaré ≠ lendemain de l'échéance rappelée en première ligne (${iso(rappel, 2)}) (config/liasses-deposees.json › prets › periode)` };
  return null;
}
/**
 * lot A-4c : quote-part de l'entrée non prouvée (taux entre 0 et 1 absent de la config) ; null = prouvée ou sans quote-part.
 * @param {any} t @param {any} quotesParts @returns {{ statut: string, cause: string } | null}
 */
export function quotePartInvalide(t, quotesParts) {
  if (!t || !t.quotePart) return null;
  const q = (quotesParts || {})[t.quotePart], refus = refusPart(q); // lot A-19b : fraction { num, den } (quote-part.js)
  if (refus) return { statut: 'a-prouver', cause: `quote-part du bien dans le prêt non prouvée en base (config quotesParts › ${t.quotePart} : ${refus}${q && q.raison ? ` : ${q.raison}` : ''})` };
  return null;
}
/** relecture M4 : « DATE DE DEPART DU PRET : jj.mm.aaaa » (ou jj/mm/aaaa) imprimée en tête d'un tableau LCL ; null si absente */
export const dateDepart = (/** @type {string} */ texte) => {
  const m = /DATE DE D[EÉ]PART DU PR[EÊ]T\s*:\s*(\d\d)[./](\d\d)[./](\d{4})/i.exec(String(texte || ''));
  const d = m ? `${m[3]}-${m[2]}-${m[1]}` : null;
  return d && dateReelle(d) ? d : null;
};
/** jour suivant (aaaa-mm-jj) */
export const lendemain = (/** @type {string} */ d) => new Date(Date.parse(`${d}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
/**
 * relecture M1 : écart avec une cause écrite : admis (« a-corriger ») seulement s'il est non nul et dans le sens écrit en config
 * (sens « tableau>fec » ou « tableau<fec ») ; sinon la cause ne colle plus à l'écart : « a-prouver ».
 * @param {number} ecart tableau − FEC @param {any} sens @param {string} champ nom du champ de sens dans la config
 * @returns {string|null} raison du refus, null = sens tenu
 */
export function sensRefuse(ecart, sens, champ) {
  if (sens !== 'tableau>fec' && sens !== 'tableau<fec') return `cause écrite sans sens attendu de l’écart (config › ${champ} : « tableau>fec » ou « tableau<fec »)`;
  if (ecart === 0) return 'écart nul alors qu’une cause d’écart est écrite : la cause ne colle plus';
  if ((ecart > 0) !== (sens === 'tableau>fec')) return `écart de sens contraire à la cause écrite (${sens} attendu)`;
  return null;
}
/** relecture M2 du lot A-4c : natures d'écart qu'une raison écrite (raison_ecart) peut porter (config › nature_ecart), liste fermée */
export const NATURES_ECART = ['arrondi'];
/**
 * Relecture M2 du lot A-4c : la raison écrite d'un écart de la case 156 (raison_ecart) colle-t-elle à l'écart ? Même contrôle de sens
 * que cause_ecart (sens_ecart), nature dans NATURES_ECART, et taille : « arrondi » = taux de quote-part arrondi au dernier chiffre
 * écrit en config et solde du FEC arrondi à l'euro par le cabinet : solde du FEC multiple de 100 centimes et |écart| ≤ restant lu ×
 * demi-unité du dernier chiffre du taux (0 sans quote-part ou pour une fraction exacte, lot A-19b) + 50 (arrondi à l'euro) + 1 (notre
 * arrondi au centime).
 * @param {number} ecart @param {any} t @param {number} brut restant lu (prêt entier, centimes) @param {any} q quote-part (null = sans) @param {number} fec
 * @returns {string | null} null = raison retenue
 */
export function refusRaison(ecart, t, brut, q, fec) {
  const sens = sensRefuse(ecart, t.sens_ecart, 'sens_ecart');
  if (sens) return sens;
  if (!NATURES_ECART.includes(t.nature_ecart)) return `nature de l’écart non déclarée (config › nature_ecart : ${NATURES_ECART.join(', ')})`;
  if (fec % 100 !== 0) return 'solde du FEC non arrondi à l’euro : l’arrondi du cabinet n’explique pas l’écart';
  // lot A-19b : borne de l'écriture de la part (fraction exacte : 0 ; ancien taux décimal : demi-unité du dernier chiffre)
  const b0 = borneEcriture(brut, q);
  if (b0 === null) return 'taux de quote-part sans écriture décimale lisible : borne de l’arrondi inconnue';
  const borne = b0 + 51;
  if (Math.abs(ecart) > borne) return `écart hors de la borne de l’arrondi (${borne} centimes au plus)`;
  return null;
}
// Lot FCI-164-controle-1 : même règle et mêmes refus, sur les faits d'un tableau rangé (prêts d'une société) : compta/preuves/restant-du-entite.js ›
// restantAu31 (pas de mise en commun : ici un texte relu par lireEcheances, là des faits ; concordance testée par tests/fci-164-controle.test.js).
/**
 * Capital restant dû au 31/12 de l'exercice : dernière échéance datée de l'exercice ou avant, à condition que le tableau
 * continue après le 31/12 (sinon il peut s'arrêter avant la fin : illisible), ou que le restant soit nul (prêt soldé).
 * @param {string} texte @param {string} lecteur @param {number} an
 * @returns {{ ok: true, crd: number, differes: number, date: string } | { ok: false, raison: string }}
 */
export function lireCapitalRestant(texte, lecteur, an) {
  const r = lireEcheances(texte, lecteur); // relecture M5 : même lecteur que les intérêts (case 294)
  if (!r.ok) return r;
  const fin = `${an}-12-31`, avant = r.lignes.filter((x) => x.date <= fin), apres = r.lignes.filter((x) => x.date > fin);
  if (!avant.length) return { ok: false, raison: 'aucune échéance de l’exercice ou d’avant sur le tableau' };
  const der = avant[avant.length - 1];
  if (r.deblocages.some((d) => d > der.date && d <= fin)) return { ok: false, raison: `déblocage après l’échéance du ${der.date} et avant le 31/12 : restant du 31/12 non lu sur une échéance` };
  if (!apres.length && der.crd !== 0) return { ok: false, raison: 'tableau arrêté avant la fin de l’exercice (aucune échéance après le 31/12)' };
  // restant retenu contrôlé : enchaîné à l'échéance d'avant (lireEcheances), ou 1re échéance enchaînée à un déblocage imprimé
  if (avant.length === 1 && !r.premierControle) return { ok: false, raison: 'aucune échéance avant celle retenue : restant non contrôlable' };
  return { ok: true, crd: der.crd, differes: der.differes, date: der.date };
}

/**
 * Contrôle de la case 156 prêt par prêt. prets = config/classement.json › prets ({ id, comptes }) ; tableaux = config des tableaux
 * de l'exercice (config/liasses-deposees.json › prets : { pret, lecteur, quotePart?, cause_ecart?, sens_ecart? }) ; lus = textes rangés
 * ({ [pret]: { texte, sha256 } }) ; soldes = solde créditeur de chaque compte du FEC (centimes) ; quotesParts = config/classement.json.
 * Statut par prêt : prouvee (restant lu = FEC au centime), a-corriger (écart expliqué par la cause écrite dans la config, avec sa
 * source), a-prouver (écart sans cause, tableau non déclaré, quote-part non prouvée, prêt sans compte au FEC), illisible.
 * @param {{ an: number, prets: any[], tableaux: any[], lus: Record<string, any>, soldes: Record<string, number>, quotesParts: Record<string, any> }} e
 */
export function controlePrets({ an, prets, tableaux, lus, soldes, quotesParts }) {
  return (prets || []).map((p) => {
    const comptes = Array.isArray(p.comptes) ? p.comptes : [];
    const fec = comptes.length ? comptes.reduce((t, c) => t + (soldes[c] || 0), 0) : null; // compte absent du FEC = solde nul
    const base = { pret: p.id, comptes, fec };
    if (!comptes.length) return { ...base, statut: 'a-prouver', cause: 'prêt sans compte d’emprunt au FEC du cabinet (absent du bilan) : part du bien à prouver' };
    // lot A-4 : plusieurs tableaux successifs : celui dont la période contient le 31/12
    const tous = tableauxDuPret(tableaux, p.id).filter((x) => !LECTEURS_ATTESTATION.includes(x.lecteur)), t = tous.find((x) => dansPeriode(x, `${an}-12-31`));
    if (!t) return { ...base, statut: 'a-prouver', cause: tous.length ? 'aucun tableau déclaré dont la période contient le 31/12' : 'tableau d’amortissement non déclaré (config/liasses-deposees.json › prets)' };
    const inv = entreeInvalide(t, lus, quotesParts);
    if (inv) return { ...base, ...inv };
    const l = lus[t.pret];
    const r = lireCapitalRestant(l.texte, t.lecteur, an);
    if (!r.ok) return { ...base, statut: 'illisible', cause: r.raison };
    const q = t.quotePart ? quotesParts[t.quotePart] : null; // lot A-19b : part calculée en un seul endroit (quote-part.js)
    const crd = q ? partCentimes(r.crd, q) : r.crd, ecart = crd - (fec || 0);
    const lu = { ...base, crd, date: r.date, differes: r.differes, ecart, sha256: l.sha256 || null };
    if (t.cause_ecart && t.source) {
      const refus = sensRefuse(ecart, t.sens_ecart, 'sens_ecart');
      return refus ? { ...lu, statut: 'a-prouver', cause: `${refus} ; cause écrite : ${t.cause_ecart}` } : { ...lu, statut: 'a-corriger', cause: String(t.cause_ecart), source: String(t.source) };
    }
    if (ecart === 0) return { ...lu, statut: 'prouvee', cause: 'capital restant dû lu sur le tableau = solde du FEC au centime' };
    // lot A-4c : écart expliqué par une raison écrite SANS pièce qui la prouve : reste « a-prouver », avec la raison ; relecture M2 :
    // la raison n'est montrée que si l'écart a le sens écrit et tient dans la borne de sa nature (refusRaison), sinon raison générique
    if (t.raison_ecart) {
      const refus = refusRaison(ecart, t, r.crd, q, fec || 0);
      return { ...lu, statut: 'a-prouver', cause: refus ? `capital restant dû lu sur le tableau ≠ solde du FEC, écart sans cause écrite (raison écrite non retenue : ${refus})` : `capital restant dû lu sur le tableau ≠ solde du FEC ; écart sans cause prouvée par une pièce : ${t.raison_ecart}` };
    }
    return { ...lu, statut: 'a-prouver', cause: 'capital restant dû lu sur le tableau ≠ solde du FEC, écart sans cause écrite' };
  });
}
