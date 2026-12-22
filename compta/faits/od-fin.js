// Lot C1, sous-lot 4 (21/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c1.md v3 relu « pro », feuille de route 37 et 79 (c′)) :
// règles d'OD de fin d'exercice, COMMUNES à toutes les entités, sur des valeurs LUES (relevé, facture, reçu, PV) passées avec leur
// source ; aucune valeur déduite. Une règle sans sa valeur lue n'écrit rien et rend « à prouver » avec la raison.
// Sortie : écritures au format de construireJournal (compta/faits/journal.js, entrée « od ») + statuts. Fonctions pures.

const jour = (/** @type {string} */ d) => Date.parse(`${d}T12:00:00Z`) / 864e5;
const dateOk = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(jour(d));

/**
 * Taux imprimé (« 2,15 % », « 2.15 ») → fraction exacte { num, den } (jamais un nombre à virgule).
 * @param {string} t
 */
export function tauxLu(t) {
  const m = /^\s*(\d+)(?:[.,](\d{1,6}))?\s*%?\s*$/.exec(String(t || ''));
  if (!m) return null;
  const dec = m[2] || '';
  return { num: Number(m[1] + dec), den: 100 * 10 ** dec.length };
}

/**
 * Intérêts courus non échus au jour d'arrêté : capital imprimé × taux imprimé × jours (du, au] / base imprimée, arrondi au centime
 * (PCG art. 513-4 ; indépendance des exercices). null si une valeur manque (« à prouver »).
 * @param {{ capital: number, taux: string, base: number, du: string, au: string }} v capital en centimes ; du = dernière date de calcul imprimée
 */
export function interetsCourus(v) {
  const t = tauxLu(v && v.taux);
  if (!v || !Number.isInteger(v.capital) || !t || !Number.isInteger(v.base) || v.base <= 0 || !dateOk(v.du) || !dateOk(v.au)) return null;
  const j = jour(v.au) - jour(v.du);
  if (j < 0) return null;
  return Math.round((v.capital * t.num * j) / (t.den * v.base));
}

/**
 * Part de l'exercice d'un montant payé pour une période imprimée [debut, fin] (bornes comprises) : montant × jours dans l'exercice
 * / jours de la période, arrondi au centime. null si la période n'est pas imprimée.
 * @param {{ montant: number, debut: string, fin: string }} v @param {number} an
 */
export function partExercice(v, an) {
  if (!v || !Number.isInteger(v.montant) || !dateOk(v.debut) || !dateOk(v.fin) || v.fin < v.debut) return null;
  const d = Math.max(jour(v.debut), jour(`${an}-01-01`)), f = Math.min(jour(v.fin), jour(`${an}-12-31`));
  const total = jour(v.fin) - jour(v.debut) + 1, dedans = Math.max(0, f - d + 1);
  return Math.round((v.montant * dedans) / total);
}

/**
 * Règles du 408 (feuille de route 37 ; PCG art. 512-1, 121-3, 511-3, 122-6). Clé = (fournisseur, exercice cité lu sur la pièce).
 * @param {{ an: number,
 *   factures: { id: string, fournisseur: string | null, date: string, exercice: number | null, montant: number }[],
 *   ouverture: { id: string, fournisseur: string | null, exercice: number, montant: number }[],
 *   comptes: { charge: string, fnp: string, fournisseur: string } }} e
 *   factures : montant TTC lu ; exercice = exercice cité dans le texte imprimé (null si aucun) ;
 *   ouverture : lignes de 408 du FEC de N-1 (montant crédit), fournisseur reconnu (auxiliaire ou alias en config) ou null
 * @returns {{ od: any[], statuts: { cle: string, cas: string, statut: string, raison: string | null, factures: string[], fnp: string[], ecart: number }[] }}
 */
export function regles408({ an, factures, ouverture, comptes }) {
  /** @type {any[]} */ const od = [];
  /** @type {{ cle: string, cas: string, statut: string, raison: string | null, factures: string[], fnp: string[], ecart: number }[]} */ const statuts = [];
  const D = (/** @type {string} */ c, /** @type {number} */ m, /** @type {any} */ x = {}) => ({ compte: c, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, ...x });
  // ouverture sans fournisseur reconnu : « à prouver », hors clé
  for (const o of ouverture.filter((x) => !x.fournisseur)) statuts.push({ cle: `?|${o.exercice}`, cas: '408 sans fournisseur', statut: 'a-prouver', raison: '408 d\'ouverture sans fournisseur reconnu', factures: [], fnp: [o.id], ecart: 0 });
  /** @type {Map<string, { f: any[], o: any[] }>} */ const cles = new Map();
  const prendre = (/** @type {string} */ k) => cles.get(k) || (cles.set(k, { f: [], o: [] }), /** @type {any} */ (cles.get(k)));
  for (const o of ouverture.filter((x) => x.fournisseur)) prendre(`${o.fournisseur}|${o.exercice}`).o.push(o);
  for (const f of factures) {
    const fAn = Number(String(f.date).slice(0, 4));
    if (!f.fournisseur || !f.exercice || !dateOk(f.date)) { statuts.push({ cle: `?|${f.id}`, cas: 'aucun', statut: 'a-prouver', raison: 'facture sans fournisseur ou sans exercice cité lu', factures: [f.id], fnp: [], ecart: 0 }); continue; }
    if (fAn === an + 1 && f.exercice === an) {
      // (1) facture de N+1 pour l'exercice N : charge de N en 408 (facture non parvenue)
      od.push({ journal: 'OD', date: `${an}-12-31`, piece: f.id, lib: 'Facture non parvenue', source: `fnp-${f.id}`, statut: 'prouve', lignes: [D(comptes.charge, f.montant), D(comptes.fnp, -f.montant, { aux: f.fournisseur })] });
      statuts.push({ cle: `${f.fournisseur}|${an}`, cas: '1', statut: 'prouve', raison: null, factures: [f.id], fnp: [], ecart: 0 });
    } else if (fAn === an && f.exercice === an - 1) prendre(`${f.fournisseur}|${f.exercice}`).f.push(f);
    else statuts.push({ cle: `${f.fournisseur}|${f.exercice}`, cas: 'aucun', statut: 'a-prouver', raison: 'facture hors des règles du 408', factures: [f.id], fnp: [], ecart: 0 });
  }
  for (const [cle, { f, o }] of [...cles.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const sf = f.reduce((s, x) => s + x.montant, 0), so = o.reduce((s, x) => s + x.montant, 0);
    const ids = f.map((x) => x.id), fnp = o.map((x) => x.id);
    if (!f.length) { statuts.push({ cle, cas: '4', statut: 'a-prouver', raison: '408 d\'ouverture non soldé par une facture au 31/12', factures: [], fnp, ecart: 0 }); continue; }
    const date = f.map((x) => x.date).sort().slice(-1)[0], fournisseur = f[0].fournisseur;
    const lignes = [];
    if (so) lignes.push(D(comptes.fnp, so, { aux: fournisseur }));
    if (sf - so) lignes.push(D(comptes.charge, sf - so));
    lignes.push(D(comptes.fournisseur, -sf, { aux: fournisseur, lettrage: ids.join('+') }));
    od.push({ journal: 'AC', date, piece: ids.join('+'), lib: o.length ? 'Factures soldant le 408' : 'Charge non provisionnée en N-1', source: `408-${cle}`, statut: 'prouve', lignes });
    statuts.push({ cle, cas: o.length ? '2' : '2-sans-408', statut: 'prouve', raison: null, factures: ids, fnp, ecart: sf - so });
  }
  return { od, statuts };
}

/**
 * Don à un organisme : charge de l'exercice du versement attesté par le reçu (BOI-BIC-RICI-20-30-20 § 10), dette au compte fixé
 * en config tant que la banque ne l'a pas débité. null sans reçu lu.
 * @param {{ an: number, recu: { id: string, date: string, montant: number } | null, comptes: { charge: string, dette: string, aux?: string | null }, debite?: string | null }} e
 *   debite : date de la ligne de banque du paiement si elle est dans l'exercice (alors le 512 est déjà la contrepartie : aucune OD)
 */
export function don({ an, recu, comptes, debite = null }) {
  if (!recu || !dateOk(recu.date) || !Number.isInteger(recu.montant)) return { od: [], statut: 'a-prouver', raison: 'reçu fiscal non lu' };
  if (!recu.date.startsWith(`${an}-`)) return { od: [], statut: 'a-prouver', raison: 'reçu daté d\'un autre exercice' };
  if (debite && debite.startsWith(`${an}-`)) return { od: [], statut: 'prouve', raison: null };
  return { od: [{ journal: 'OD', date: recu.date, piece: recu.id, lib: 'Don (reçu fiscal)', source: `don-${recu.id}`, statut: 'prouve',
    lignes: [{ compte: comptes.charge, debit: recu.montant, credit: 0 }, { compte: comptes.dette, ...(comptes.aux ? { aux: comptes.aux } : {}), debit: 0, credit: recu.montant, lettrage: recu.id }] }], statut: 'prouve', raison: null };
}

/**
 * Quotes-parts des SCI (feuille de route 37 et 79 (c′)) : une OD seulement avec le PV d'AG de la SCI ET ses comptes rangés
 * (résultat lu, % de parts lu) ; sinon aucune OD et « à prouver » par SCI.
 * @param {{ an: number, sci: { id: string, pv: string | null, comptes: string | null, resultat: number | null, parts: { num: number, den: number } | null,
 *   compte_courant: string, date: string | null }[], comptes: { produit: string, charge: string } }} e
 */
export function quotesParts({ an, sci, comptes }) {
  const od = [], statuts = [];
  for (const s of sci) {
    const manque = [!s.pv && 'PV d\'AG', !s.comptes && 'comptes', !Number.isInteger(s.resultat) && 'résultat lu', !(s.parts && s.parts.den > 0) && '% de parts', !(s.date && dateOk(s.date) && s.date.startsWith(`${an}-`)) && 'date d\'approbation dans l\'exercice'].filter(Boolean);
    if (manque.length) { statuts.push({ sci: s.id, statut: 'a-prouver', raison: `à prouver : ${manque.join(', ')} de la SCI` }); continue; }
    const p = /** @type {{ num: number, den: number }} */ (s.parts), qp = Math.round((/** @type {number} */ (s.resultat) * p.num) / p.den);
    if (qp) od.push({ journal: 'OD', date: s.date, piece: s.pv, lib: 'Quote-part de résultat de SCI', source: `qp-${s.id}`, statut: 'prouve',
      lignes: qp > 0 ? [{ compte: s.compte_courant, debit: qp, credit: 0 }, { compte: comptes.produit, debit: 0, credit: qp }] : [{ compte: comptes.charge, debit: -qp, credit: 0 }, { compte: s.compte_courant, debit: 0, credit: -qp }] });
    statuts.push({ sci: s.id, statut: 'prouve', raison: null });
  }
  return { od, statuts };
}

/** arrondi au centime, demi-centime éloigné de zéro des deux côtés (perte et bénéfice traités pareil) */
const arrondiSym = (/** @type {number} */ x) => Math.sign(x) * Math.round(Math.abs(x));

/**
 * Lot C2-2b3a : ligne d'une SCI dans le jeu « sci-<e> » (gardes communes au journal et aux corrections fiscales) : jeu présent, une
 * seule ligne de la SCI (sinon la raison du jeu), exercice clos le 31/12/N, régime IR (2072 imprimée).
 * @param {{ sci: any[], a_prouver: string[] } | null} jeu @param {string} id @param {number} an @returns {{ x?: any, raison?: string }}
 */
export function ligneSci(jeu, id, an) {
  if (!jeu) return { raison: 'comptes annuels des SCI non rangés (jeu sci)' };
  const r = jeu.sci.filter((x) => x.id === id), ap = jeu.a_prouver.filter((x) => String(x).startsWith(`SCI ${id} :`));
  if (r.length !== 1) return { raison: ap.length ? ap.join(' ; ') : 'comptes annuels de la SCI non lus' };
  const x = r[0];
  if (x.exercice !== `${an}-12-31`) return { raison: 'comptes de la SCI d\'un autre exercice' };
  if (x.ir !== true) return { raison: 'SCI sans déclaration 2072 imprimée (régime IR non prouvé)' };
  return { x };
}

/**
 * Lot C2-2b3a : quote-part de l'entité dans un résultat de la SCI (champ « resultat_n » ou « resultat_n1 » d'une ligne du jeu) :
 * résultat × parts / total, demi-centime éloigné de zéro ; montant ou raison (seul calcul de la quote-part, journal et liasse).
 * @param {any} x @param {'resultat_n' | 'resultat_n1'} champ @returns {{ centimes?: number, raison?: string }}
 */
export function quotePartSci(x, champ) {
  const r = x[champ];
  if (!Number.isInteger(r) || !Number.isInteger(x.parts) || !Number.isInteger(x.parts_total) || x.parts <= 0 || x.parts > x.parts_total) return { raison: `résultat ${champ === 'resultat_n' ? 'N' : 'N-1'} ou parts de la SCI illisibles` };
  return { centimes: arrondiSym((r * x.parts) / x.parts_total) };
}

/**
 * Lot C2-SCI-C (22/12/2026) : quotes-parts des SCI à l'IR depuis leurs comptes annuels lus par programme (jeu « sci-<e> »,
 * compta/faits/comptes-sci.js). Résultat de N-1 de la SCI × parts de l'entité / parts totales, passé dans l'exercice N où il est
 * attribué ; écriture seulement si les comptes de N sont lus (exercice clos le 31/12/N), régime IR (2072), parts sans mouvement
 * dans N, et affectation du résultat N-1 lue dans les capitaux propres de N (aucun report ni réserve) ; sinon aucune écriture et
 * « à prouver » avec la raison. Date : 31/12/N (la date de la décision d'affectation n'est pas lue, les statuts non plus).
 * Montant prouvé par les comptes lus, mais l'écriture reste « à prouver » : l'exercice de rattachement (N si l'attribution est
 * décidée par l'assemblée pendant N, N-1 si une clause des statuts l'attribue à la clôture de la SCI) dépend des statuts et de
 * la décision d'affectation, non lus (relecture 1 du lot, MOYEN).
 * Bénéfice : compte courant au débit / produit ; perte : charge / compte courant au crédit.
 * @param {{ an: number, comptes: { produit: string, charge: string }, sci: { id: string, compte_courant: string }[],
 *   jeu: { sci: any[], a_prouver: string[] } | null }} e
 */
export function quotesPartsLues({ an, comptes, sci, jeu }) {
  const od = [], statuts = [];
  for (const s of sci) {
    const pas = (/** @type {string} */ raison) => statuts.push({ sci: s.id, statut: 'a-prouver', raison });
    const g = ligneSci(jeu, s.id, an);
    if (!g.x) { pas(/** @type {string} */ (g.raison)); continue; }
    const x = g.x, q = quotePartSci(x, 'resultat_n1');
    if (q.centimes === undefined) { pas(/** @type {string} */ (q.raison)); continue; }
    if (x.affectation_lue !== true) { pas(`affectation du résultat N-1 non lue : ${x.raison_affectation || 'raison absente'}`); continue; }
    const qp = q.centimes;
    const raison = 'montant lu dans les comptes de la SCI ; exercice de rattachement (N ou N-1) à prouver : statuts et décision d\'affectation non lus';
    if (qp) od.push({ journal: 'OD', date: `${an}-12-31`, piece: `QP-${s.id}`, lib: 'Quote-part du résultat N-1 de SCI (comptes lus)', source: `qp-${s.id}`, statut: 'a-prouver', raison,
      lignes: qp > 0 ? [{ compte: s.compte_courant, debit: qp, credit: 0, preuve: x.fait || null }, { compte: comptes.produit, debit: 0, credit: qp }] : [{ compte: comptes.charge, debit: -qp, credit: 0 }, { compte: s.compte_courant, debit: 0, credit: -qp, preuve: x.fait || null }] });
    statuts.push({ sci: s.id, statut: 'a-prouver', raison });
  }
  return { od, statuts };
}
