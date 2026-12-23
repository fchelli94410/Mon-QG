// D66 (09/12/2026) : pièces comptables de la location meublée PRODUITES par l'appli à partir du registre (moteur existant :
// calculerChiffres / chiffresLMNP de api/_lmnp.js, liasseLMNP de api/_lmnp_liasse.js) : écritures en partie double, FEC
// (art. A47 A-1 du LPF), grand livre, balance, liasse 2031 / 2033, état 39 C, tableau des amortissements par bien, 2042 C PRO ;
// puis COMPARÉES aux documents finaux du cabinet (FEC de la même année, liasse déposée, déclaration corrective).
// Plan comptable : config/plan-comptable-lmnp.json (modèle : FEC 2025 du cabinet). Une ligne du registre sans compte connu =
// erreur signalée, jamais un compte inventé. Rien n'est recalculé : les montants sont ceux du registre et du moteur. Centimes.
// Branché par une ligne dans api/_compta_etat.js (vue=piece). Fonctions pures testées : tests/lmnp-pieces.test.js.
import { createRequire } from 'node:module';
import { genererFEC, parseFEC } from './_fec.js';
import { aNouveaux, numeroter } from './_ecritures.js';
import { categorieImmo, colonneMontantAn, montantObligatoire, dateRegistre } from './_lmnp_calculs.js';
import { recouperPlaquette, plaquettesDefinitives, soldesGrandLivre } from './_lmnp_recoupements.js';
import { casesEnVigueur } from './_comparer_cases.js';
import { casesDeficitsLMNP } from './_declaration_controles.js';
import { dernierMoisClos } from './_compta_cashflow.js';
import { pdfDepuisLignes, euros } from './_export_pdf.js';

const req = createRequire(import.meta.url);
/** Plan comptable (chemin écrit en entier : Vercel embarque le fichier). */
export const PLAN = req('../config/plan-comptable-lmnp.json');
/** D70 : écart d'arrondi de la liasse toléré (euros), config/commun.json › arrondiLiasse. */
const TOL_EUROS = Number((req('../config/commun.json').arrondiLiasse || {}).euros) || 0;

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const p2 = (/** @type {number} */ n) => String(n).padStart(2, '0');
const sansAcc = (/** @type {any} */ s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const eur = (/** @type {number} */ c) => `${euros(c)} €`;
const finMois = (/** @type {number} */ an, /** @type {number} */ m) => `${an}-${p2(m)}-${p2(new Date(Date.UTC(an, m, 0)).getUTCDate())}`;

/** Les pièces, dans l'ordre de l'écran (id = paramètre doc de /api/compta-etat?vue=piece). */
export const PIECES = [
  { id: 'fec', titre: 'FEC (fichier des écritures)', format: 'texte tabulé' },
  { id: 'grandlivre', titre: 'Grand livre', format: 'CSV' },
  { id: 'balance', titre: 'Balance des comptes', format: 'CSV' },
  { id: 'liasse', titre: 'Liasse 2031, 2033-A à D, 39 C', format: 'texte' },
  { id: 'amortissements', titre: 'Tableau des amortissements par bien', format: 'CSV' },
  { id: '2042', titre: '2042 C PRO', format: 'texte' },
  { id: 'dossier', titre: 'Dossier complet de l’année', format: 'PDF' }
];

/**
 * Date complète d'une ligne du registre pour le FEC : jour lu tel quel ; mois seul = dernier jour du mois ; année seule = 31/12.
 * null = illisible. complete = false quand le jour n'était pas écrit (dit dans les points).
 * @param {any} v @param {number} an
 */
export function dateEcriture(v, an) {
  const d = dateRegistre(v);
  if (!d || d.vide) return null;
  if (d.mois && d.jour) return { date: `${d.an}-${p2(d.mois)}-${p2(d.jour)}`, complete: !d.trimestre };
  if (d.mois) return { date: finMois(d.an, d.mois), complete: false };
  return { date: `${d.an || an}-12-31`, complete: false };
}

/**
 * Compte d'une charge du registre (règles de config/plan-comptable-lmnp.json › charges.regles, la première qui convient).
 * Le compte doit donner la même ligne de liasse que le moteur (reglesLigne = config/lmnp.json › fecComptes.charges).
 * @param {{ categorie?: string, objet?: string, ligne?: number|null }} l @param {string} bien @param {any} plan @param {{ prefixe: string, ligne: number }[]} [reglesLigne]
 * @returns {{ compte: string, lib: string } | { erreur: string }}
 */
export function compteCharge(l, bien, plan = PLAN, reglesLigne = []) {
  const cat = String(l.categorie || '').trim(), obj = sansAcc(l.objet);
  const r = ((plan.charges && plan.charges.regles) || []).find((x) => (!x.categorie || x.categorie === cat) && (!x.bien || x.bien === bien) && (!x.objet || new RegExp(x.objet, 'i').test(obj)));
  if (!r) return { erreur: `catégorie « ${cat} » (${bien}) sans compte dans config/plan-comptable-lmnp.json` };
  const lg = [...reglesLigne].sort((a, b) => String(b.prefixe).length - String(a.prefixe).length).find((x) => String(r.compte).startsWith(String(x.prefixe)));
  if (lg && l.ligne != null && Number(lg.ligne) !== Number(l.ligne)) return { erreur: `compte ${r.compte} (ligne ${lg.ligne} de la liasse) pour une charge que le moteur met en ligne ${l.ligne} : règle à corriger` };
  return { compte: String(r.compte), lib: r.lib || '' };
}

/** Compte d'immobilisation ou d'amortissement d'un bien. @param {any} plan @param {string} cat @param {string} bien @param {'compte'|'amort'} quoi */
function compteImmo(plan, cat, bien, quoi) {
  const x = plan.immobilisations && plan.immobilisations[cat] && plan.immobilisations[cat][bien];
  if (!x || !x[quoi]) return null;
  return { compte: String(x[quoi]), lib: (quoi === 'amort' ? x.amortLib : x.lib) || '' };
}

/**
 * Écritures en partie double de l'année depuis le registre (pur).
 * @param {{ ch: any, amortissements?: any[], an: number, plan?: any, ouverture?: any, ouvertureAN?: any, jusqua?: string|null, reglesLigne?: { prefixe: string, ligne: number }[] }} o
 *  ch = calculerChiffres (lignes par bien, acquisitions, totaux) ; amortissements = onglet Amortissements du registre (objets) ;
 *  ouverture = FEC de l'an dernier relu (parseFEC) : à-nouveaux ; jusqua = dernière date passée (année en cours), null = toute l'année.
 */
export function ecrituresLMNP({ ch, amortissements = [], an, plan = PLAN, ouverture = null, ouvertureAN = null, jusqua = null, reglesLigne = [] }) {
  const erreurs = [], points = [], brutes = [];
  const X = plan.exploitant || {}, EX = { compte: String(X.compte || ''), lib: X.lib || '' };
  if (!/^\d{3,}$/.test(EX.compte)) erreurs.push('compte de l’exploitant absent de config/plan-comptable-lmnp.json');
  const J = plan.journaux || {};
  const jl = (/** @type {string} */ j) => J[j] || j;
  let sansJour = 0, apres = 0;
  const dater = (/** @type {any} */ v, /** @type {string} */ ou) => {
    const d = dateEcriture(v, an);
    if (!d) { erreurs.push(`${ou} : date illisible « ${v ?? ''} »`); return null; }
    if (!d.complete) sansJour++;
    if (jusqua && d.date > jusqua) { apres++; return null; }
    return d.date;
  };
  /** @param {string} journal @param {string} date @param {string} piece @param {string} lib @param {{ compte: string, lib: string }} deb @param {{ compte: string, lib: string }} cre @param {number} m */
  const deux = (journal, date, piece, lib, deb, cre, m) => {
    if (!m) return;
    const [d, c] = m > 0 ? [deb, cre] : [cre, deb], v = Math.abs(m);
    brutes.push({ journal, journalLib: jl(journal), date, piece, lib, lignes: [{ compte: d.compte, compteLib: d.lib, debit: v, credit: 0 }, { compte: c.compte, compteLib: c.lib, debit: 0, credit: v }] });
  };
  // À-nouveaux : soldes de clôture de l'an dernier (FEC N-1) avant répartition, puis affectation du résultat au compte de l'exploitant (OD AFF<N-1>, lot A51m)
  if (ouverture && ouverture.comptes) {
    const bal = Object.entries(ouverture.comptes).map(([num, v]) => ({ num, lib: /** @type {any} */ (v).lib, solde: (/** @type {any} */ (v).debit - /** @type {any} */ (v).credit) / 100 }));
    const o = aNouveaux(bal, { an, decision: { reste: EX.compte } });
    erreurs.push(...o.erreurs);
    if (o.ecriture.lignes.length) brutes.push({ ...o.ecriture, journal: 'AN', journalLib: jl('AN'), piece: `AN${an}`, lib: `A-nouveaux ${an} (soldes du FEC ${an - 1}, avant affectation du résultat ${an - 1})` });
    if (o.affectationEcriture) brutes.push({ ...o.affectationEcriture, journalLib: jl('OD'), lib: `Affectation du résultat ${an - 1} au compte de l'exploitant` }); // lot A51m
  } else if (ouvertureAN && ouvertureAN.comptes && Object.values(ouvertureAN.comptes).some((/** @type {any} */ v) => v.ouverture && (v.ouverture.debit || v.ouverture.credit))) {
    // D74 : FEC N-1 absent : soldes d'ouverture LUS dans le journal d'à-nouveaux (AN) du FEC de l'année tenu par le cabinet
    const bal = Object.entries(ouvertureAN.comptes).filter(([, v]) => /** @type {any} */ (v).ouverture && (/** @type {any} */ (v).ouverture.debit || /** @type {any} */ (v).ouverture.credit))
      .map(([num, v]) => ({ num, lib: /** @type {any} */ (v).lib, solde: (/** @type {any} */ (v).ouverture.debit - /** @type {any} */ (v).ouverture.credit) / 100 }));
    const o = aNouveaux(bal, { an, decision: { reste: EX.compte } });
    erreurs.push(...o.erreurs);
    if (o.ecriture.lignes.length) brutes.push({ ...o.ecriture, journal: 'AN', journalLib: jl('AN'), piece: `AN${an}`, lib: `A-nouveaux ${an} (soldes d'ouverture lus dans le journal AN du FEC ${an} du cabinet)` });
    if (o.affectationEcriture) brutes.push({ ...o.affectationEcriture, journalLib: jl('OD'), lib: `Affectation du résultat ${an - 1} au compte de l'exploitant` }); // lot A51m : AN du cabinet pas encore affecté
  } else points.push(`À-nouveaux non passés : FEC ${an - 1} du cabinet introuvable (comptes de bilan sans solde d'ouverture).`);
  let nR = 0, nC = 0, nI = 0, nCl = 0; const JCLO = String((plan.cloture && plan.cloture.journal) || 'OD'); // D260 : écritures de fin d'année, numéros à part
  for (const b of (ch && ch.biens) || []) {
    const rec = plan.recettes && plan.recettes[b.nom];
    for (const r of b.lignesRecettes || []) {
      if (!r.compte || !r.montant) continue;
      nR++;
      const ou = `Recettes (${b.nom}, ${r.source || ''} ${r.objet || ''})`;
      if (!rec) { erreurs.push(`${ou} : bien sans compte de recettes dans config/plan-comptable-lmnp.json`); continue; }
      const d = dater(r.date, ou); if (!d) continue;
      // D260 : écriture de fin d'année (418 / 487) contre son compte, journal OD, jamais contre le compte de l'exploitant
      const cl = r.cloture && r.cloture.compte ? { compte: String(r.cloture.compte), lib: r.cloture.lib || '' } : null;
      deux(cl ? JCLO : 'VT', d, cl ? `CLO${p2(++nCl)}` : `REC${p2(nR)}`, `${b.nom} ${r.source || ''} ${r.objet || ''}`.replace(/\s+/g, ' ').trim(), cl || EX, { compte: String(rec.compte), lib: rec.lib || '' }, r.montant);
    }
    for (const c of b.lignesCharges || []) {
      if (c.traitement !== 'Charge' || !c.deductible) continue;
      nC++;
      const ou = `Charges (${b.nom}, ${c.fournisseur || ''} ${c.objet || ''})`;
      const k = compteCharge(c, b.nom, plan, reglesLigne);
      if ('erreur' in k) { erreurs.push(`${ou} : ${k.erreur}`); continue; }
      const d = dater(c.date, ou); if (!d) continue;
      const cl = c.cloture && c.cloture.compte ? { compte: String(c.cloture.compte), lib: c.cloture.lib || '' } : null; // D260 : 408, 486, 1688
      deux(cl ? JCLO : 'AC', d, cl ? `CLO${p2(++nCl)}` : `CHG${p2(nC)}`, `${b.nom} ${c.fournisseur || ''} ${c.objet || ''}`.replace(/\s+/g, ' ').trim(), k, cl || EX, c.deductible);
    }
  }
  // Achats à amortir de l'année : immobilisation du bien (catégorie du moteur), contrepartie l'exploitant
  const dotParCle = new Map();
  for (const a of (ch && ch.acquisitions) || []) {
    nI++;
    const ou = `Achat à amortir (${a.bien}, ${a.objet})`;
    const k = compteImmo(plan, a.categorie, a.bien, 'compte');
    if (!k) { erreurs.push(`${ou} : catégorie ${a.categorie} sans compte d'immobilisation pour ${a.bien} dans config/plan-comptable-lmnp.json`); continue; }
    const d = dater(a.date, ou);
    if (d) deux('AC', d, `IMM${p2(nI)}`, `${a.bien} ${a.objet} (immobilisation)`, k, EX, a.montant);
    if (a.dotation) dotParCle.set(`${a.categorie}|${a.bien}`, (dotParCle.get(`${a.categorie}|${a.bien}`) || 0) + a.dotation);
  }
  // Dotations aux amortissements : onglet Amortissements (colonne Montant de l'année) + achats de l'année, par bien et catégorie
  amortissements.forEach((x, i) => {
    const cle = colonneMontantAn(x, an); const m = cle ? montantObligatoire(x[cle]) : null;
    if (m === null) { erreurs.push(`Amortissements ligne ${i + 2} : montant de ${an} illisible ou absent`); return; }
    const k = `${categorieImmo(x.Composant)}|${String(x.Bien || '').trim()}`;
    dotParCle.set(k, (dotParCle.get(k) || 0) + m);
  });
  const D = plan.dotations || {}, lignesDot = [];
  let totDot = 0;
  for (const [k, m] of dotParCle) {
    if (!m) continue;
    const [cat, bien] = k.split('|'), c = compteImmo(plan, cat, bien, 'amort');
    if (!c) { erreurs.push(`Dotation ${bien} (${cat}) : pas de compte d'amortissement dans config/plan-comptable-lmnp.json`); continue; }
    totDot += m; lignesDot.push({ compte: c.compte, compteLib: c.lib, debit: m < 0 ? -m : 0, credit: m > 0 ? m : 0 });
  }
  if (lignesDot.length) {
    const date = jusqua || `${an}-12-31`;
    brutes.push({ journal: 'OD', journalLib: jl('OD'), date, piece: `DOT${an}`, lib: `Dotations aux amortissements ${an}${jusqua ? ' (annuelles, provisoires)' : ''}`,
      lignes: [{ compte: String(D.compte || ''), compteLib: D.lib || '', debit: totDot > 0 ? totDot : 0, credit: totDot < 0 ? -totDot : 0 }, ...lignesDot] });
  }
  if (sansJour) points.push(`${sansJour} ligne${sansJour > 1 ? 's' : ''} du registre sans jour : passée${sansJour > 1 ? 's' : ''} au dernier jour du mois (ou au 31/12).`);
  if (apres) points.push(`${apres} ligne${apres > 1 ? 's' : ''} datée${apres > 1 ? 's' : ''} après le ${jusqua && jusqua.split('-').reverse().join('/')} : pas encore passée${apres > 1 ? 's' : ''}.`);
  const ecritures = numeroter(brutes);
  // Contrôles : chaque écriture équilibrée ; toute l'année = mêmes totaux que le moteur (recettes, charges, dotations)
  const somme = (/** @type {(c: string) => boolean} */ f, sens = 1) => ecritures.reduce((s, e) => s + e.lignes.filter((l) => f(String(l.compte))).reduce((u, l) => u + sens * (l.debit - l.credit), 0), 0);
  const deb = ecritures.reduce((s, e) => s + e.lignes.reduce((u, l) => u + l.debit, 0), 0), cre = ecritures.reduce((s, e) => s + e.lignes.reduce((u, l) => u + l.credit, 0), 0);
  const totaux = { debit: deb, credit: cre, produits: somme((c) => c.startsWith('7'), -1), charges: somme((c) => c.startsWith('6') && !c.startsWith('68')), dotations: somme((c) => c.startsWith('68')) };
  const controles = [{ libelle: 'Débit total = crédit total', ok: deb === cre }, { libelle: 'Chaque écriture est équilibrée', ok: ecritures.every((e) => e.lignes.reduce((s, l) => s + l.debit - l.credit, 0) === 0) }];
  if (!jusqua && ch && ch.total && !erreurs.length) controles.push(
    { libelle: 'Produits (classe 7) = recettes du registre', ok: totaux.produits === ch.total.recettes },
    { libelle: 'Charges (classe 6 hors 68) = charges du registre', ok: totaux.charges === ch.total.charges },
    { libelle: 'Dotations (68) = amortissements du moteur', ok: totaux.dotations === ch.total.amort });
  return { an, ecritures, erreurs, points, controles, totaux, jusqua };
}

/** Nom du FEC : <SIREN>FEC<AAAAMMJJ>.txt (art. A47 A-1) si le SIREN est dans le plan comptable, sinon nom provisoire dit. @param {number} an @param {any} plan @param {string} [fin] */
export function nomFEC(an, plan = PLAN, fin = `${an}-12-31`) {
  const s = String((plan && plan.siren) || '').replace(/\s/g, '');
  if (/^\d{9}$/.test(s)) return { nom: `${s}FEC${fin.replace(/-/g, '')}.txt`, conforme: true };
  return { nom: `FEC-LMNP-${an}.txt`, conforme: false, manque: 'SIREN de la location meublée absent de config/plan-comptable-lmnp.json : nom du FEC provisoire' };
}

/** FEC produit (genererFEC) puis relu (parseFEC). @param {{ ecritures: any[], an: number, jusqua?: string|null }} e @param {any} [plan] */
export function fecLMNP(e, plan = PLAN) {
  const g = genererFEC(e.ecritures, { an: e.an });
  const relu = parseFEC(g.texte);
  return { texte: g.texte, ...nomFEC(e.an, plan, e.jusqua || `${e.an}-12-31`), erreurs: [...g.erreurs, ...(relu.erreurs || [])], relu };
}

/** Grand livre (pur) : par compte, lignes datées avec solde progressif (débit − crédit), totaux. @param {any[]} ecritures */
export function grandLivre(ecritures) {
  const comptes = new Map();
  for (const e of ecritures) for (const l of e.lignes) {
    const k = String(l.compte), c = comptes.get(k) || { num: k, lib: l.compteLib || '', lignes: [], debit: 0, credit: 0, solde: 0 };
    c.debit += l.debit; c.credit += l.credit; c.solde += l.debit - l.credit;
    c.lignes.push({ date: e.date, journal: e.journal, num: e.num, piece: e.piece || '', lib: e.lib || '', debit: l.debit, credit: l.credit, solde: c.solde });
    comptes.set(k, c);
  }
  return [...comptes.values()].sort((a, b) => a.num.localeCompare(b.num));
}

/** Balance (pur) : débit, crédit, solde de chaque compte, et totaux. @param {any[]} ecritures */
export function balance(ecritures) {
  const comptes = grandLivre(ecritures).map(({ num, lib, debit, credit, solde }) => ({ num, lib, debit, credit, solde }));
  const t = comptes.reduce((s, c) => ({ debit: s.debit + c.debit, credit: s.credit + c.credit }), { debit: 0, credit: 0 });
  return { comptes, total: { ...t, equilibre: t.debit === t.credit } };
}

const cel = (/** @type {any} */ v) => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (/** @type {any[][]} */ L) => '﻿' + L.map((l) => l.map(cel).join(';')).join('\r\n') + '\r\n';
const num = (/** @type {number} */ c) => euros(c).replace(/ /g, '');
const dfr = (/** @type {string} */ d) => String(d || '').split('-').reverse().join('/');

/** Grand livre en CSV (« ; », Excel). @param {any[]} gl */
export function csvGrandLivre(gl) {
  const L = [['Compte', 'Libellé du compte', 'Date', 'Journal', 'Écriture', 'Pièce', 'Libellé', 'Débit', 'Crédit', 'Solde']];
  for (const c of gl) {
    for (const l of c.lignes) L.push([c.num, c.lib, dfr(l.date), l.journal, l.num, l.piece, l.lib, num(l.debit), num(l.credit), num(l.solde)]);
    L.push([c.num, `Total ${c.lib}`, '', '', '', '', '', num(c.debit), num(c.credit), num(c.solde)]);
  }
  return csv(L);
}
/** Balance en CSV. @param {ReturnType<typeof balance>} b */
export function csvBalance(b) {
  return csv([['Compte', 'Libellé', 'Débit', 'Crédit', 'Solde débiteur', 'Solde créditeur'], ...b.comptes.map((c) => [c.num, c.lib, num(c.debit), num(c.credit), c.solde > 0 ? num(c.solde) : '', c.solde < 0 ? num(-c.solde) : '']),
    ['', 'Total', num(b.total.debit), num(b.total.credit), '', '']]);
}

/**
 * Comparaison compte par compte (solde débit − crédit) du FEC produit avec le FEC du cabinet de la même année (pur).
 * États : « egal » ; « explique » = config/plan-comptable-lmnp.json › ecartsExpliques[an][compte] (écart Mon QG − cabinet, en
 * euros, au centime) ; « non_compare » = compte que le registre ne tient pas (nonTenus : 164 capital des emprunts, 401, 408, 120),
 * compté à part dans le résumé, jamais « expliqué » (relecture du lot D66, M1 : avant, n'importe quel montant y était « expliqué ») ;
 * « a_expliquer » sinon.
 * Compte de l'exploitant (108, contrepartie de tout) : les deux FEC étant équilibrés, la somme de TOUS les écarts est nulle, donc
 * « 108 = −(somme des autres) » est toujours vrai et ne prouve rien. Critère retenu : 108 « expliqué » seulement si son écart est
 * exactement l'opposé de la somme des écarts des comptes non tenus et des écarts expliqués, c'est-à-dire si les écarts « à
 * expliquer » des autres comptes ne passent pas par lui ; sinon « à expliquer ». La raison dit les deux parts (non tenus, expliqués).
 * @param {any} produit parseFEC du FEC produit @param {any} cabinet parseFEC du FEC du cabinet (null = pas de document)
 * @param {{ an: number, plan?: any, nomCabinet?: string, close?: boolean, ecritures?: any[]|null, detailCabinet?: any[]|null }} o
 */
export function comparerFEC({ comptes: nous = {} } = {}, cabinet, { an, plan = PLAN, nomCabinet = '', close = false, ecritures = null, detailCabinet = null }) {
  if (!cabinet || !cabinet.comptes) return { sansDocument: true, message: 'Pas de document du cabinet à comparer', lignes: [], resume: { egaux: 0, expliques: 0, aExpliquer: 0, nonCompares: 0 } };
  const ex = ((plan.ecartsExpliques || {})[String(an)]) || {};
  const regles = ((plan.nonTenus && plan.nonTenus.regles) || []).map((/** @type {any} */ r) => ({ prefixe: String(r.prefixe), raison: r.raison }));
  const nums = [...new Set([...Object.keys(nous), ...Object.keys(cabinet.comptes)])].sort();
  const sol = (/** @type {any} */ x) => (x ? x.debit - x.credit : 0);
  const lignes = nums.map((n) => {
    const a = sol(nous[n]), b = sol(cabinet.comptes[n]), ecart = a - b;
    return { compte: n, lib: (cabinet.comptes[n] || nous[n]).lib || '', nous: a, cabinet: b, ecart, etat: ecart === 0 ? 'egal' : 'a_expliquer', raison: /** @type {string|null} */ (null), source: /** @type {string|null} */ (null) };
  });
  const est108 = (/** @type {string} */ c) => c.startsWith('108');
  const lu = (/** @type {any} */ l) => { const e = ex[l.compte]; return e && typeof e.ecart === 'number' && Math.round(e.ecart * 100) === l.ecart && e.raison ? e : null; };
  for (const l of lignes.filter((x) => x.ecart && !est108(x.compte))) {
    const e = lu(l);
    if (e) { l.etat = 'explique'; l.raison = e.raison; l.source = e.source || 'config/plan-comptable-lmnp.json › ecartsExpliques'; continue; }
    const r = regles.find((/** @type {any} */ x) => x.prefixe !== '108' && l.compte.startsWith(x.prefixe));
    if (r) { l.etat = 'non_compare'; l.raison = `non comparé (non tenu par le registre) : ${r.raison}`; l.source = 'config/plan-comptable-lmnp.json › nonTenus'; }
  }
  // D74 (Franck, 09/12/2026 : « on a tout validé avec Fideliance », « oui fais-le » = registre aligné sur le cabinet avec trace) :
  // année close, la version du cabinet est la version validée. Écart restant d'un compte = rapprochement ligne à ligne entre les
  // écritures produites depuis le registre et celles du FEC du cabinet (même montant au centime = même opération) ; les lignes qui
  // restent de chaque côté sont TOUTES nommées (libellé, montant, lues) : « version du cabinet retenue », jamais un écart muet.
  // Ce n'est pas une preuve que le registre est juste : c'est la liste exacte de ce qui diffère. Au-delà de MAX_LIGNES lignes
  // différentes sur un compte, elles sont regroupées par libellé (D80), toutes nommées.
  if (close && Array.isArray(ecritures) && Array.isArray(detailCabinet)) {
    for (const l of lignes.filter((x) => x.etat === 'a_expliquer' && !est108(x.compte))) {
      const r = rapprocher(l.compte, ecritures, detailCabinet);
      if (!r.cabinet.length && !r.nous.length) continue; // écart venu des à-nouveaux seuls : rien de nommé, reste à expliquer
      // contrôle d'exhaustivité : les lignes nommées couvrent TOUT l'écart (sinon il vient aussi des à-nouveaux : à expliquer)
      if (r.cabinet.reduce((t, x) => t + x.montant, 0) - r.nous.reduce((t, x) => t + x.montant, 0) !== -l.ecart) continue;
      // D80 (Franck 09/12 : « on a déjà fait le travail », 2025 fini ce soir) : plus de MAX_LIGNES lignes = lignes regroupées par
      // libellé (même libellé = même opération répétée, ex. intérêts d'un prêt mois par mois), chaque groupe nommé avec son
      // nombre de lignes et son total ; tous nommés. Même contrôle d'exhaustivité.
      let c = r.cabinet, n = r.nous, groupe = false;
      if (c.length + n.length > MAX_LIGNES) { c = grouper(c); n = grouper(n); groupe = true; }
      // D80 bis : année close = la version du cabinet est retenue quelle que soit la longueur de la trace (toutes les lignes nommées,
      // regroupées par libellé), puisque le contrôle d'exhaustivité ci-dessus garantit que rien n'est muet
      l.etat = 'explique'; l.source = `FEC ${an} du cabinet (écritures ${groupe ? 'regroupées par libellé' : 'ligne à ligne'})`;
      l.raison = `Version validée du cabinet retenue (année close) : ${c.length ? `écritures du cabinet absentes du registre : ${nommer(c)}` : ''}${c.length && n.length ? ' ; ' : ''}${n.length ? `lignes du registre que le cabinet n'a pas reprises : ${nommer(n)}` : ''}`;
    }
  }
  const sommeDe = (/** @type {string} */ etat) => lignes.filter((x) => !est108(x.compte) && x.etat === etat).reduce((s, x) => s + x.ecart, 0);
  const nonTenus = sommeDe('non_compare'), expliques = sommeDe('explique');
  for (const l of lignes.filter((x) => x.ecart && est108(x.compte))) {
    const e = lu(l);
    if (e) { l.etat = 'explique'; l.raison = e.raison; l.source = e.source || 'config/plan-comptable-lmnp.json › ecartsExpliques'; continue; }
    if (l.ecart + nonTenus + expliques !== 0) continue; // il porte aussi des écarts non expliqués : à expliquer
    l.etat = 'explique'; l.source = 'config/plan-comptable-lmnp.json › nonTenus (contrepartie)';
    l.raison = `contrepartie exacte des comptes non tenus (${eur(nonTenus)}) et des écarts expliqués (${eur(expliques)})`;
  }
  const compte = (/** @type {string} */ e) => lignes.filter((x) => x.etat === e).length;
  return { document: nomCabinet || `FEC ${an} du cabinet`, lignes, resume: { egaux: compte('egal'), expliques: compte('explique'), aExpliquer: compte('a_expliquer'), nonCompares: compte('non_compare') },
    totaux: { produits: { nous: produitDe(nous), cabinet: cabinet.produits }, resultat: { nous: produitDe(nous) - chargesDe(nous), cabinet: cabinet.resultatComptable } } };
}

/** D74 : lignes d'un compte, hors à-nouveaux (et hors affectation AFF sans pendant au cabinet, lot A51m), montant signé (débit − crédit) ; les paires de même montant sont retirées.
 * @param {string} compte @param {any[]} ecritures écritures produites @param {any[]} detail lignes du FEC du cabinet (parseFEC details) */
export function rapprocher(compte, ecritures, detail) {
  // lot A51m : l'écriture d'affectation du résultat N-1 (OD du 01/01, pièce AFF<N-1>) reclasse des soldes d'ouverture : appariée à une
  // ligne du cabinet de même montant s'il en a une (son affectation hors journal AN), sinon écartée comme l'à-nouveau (ses lignes 120/129 n'entrent pas dans les écarts ; le 108 n'est jamais rapproché ici)
  const estAff = (/** @type {any} */ e) => e.journal === 'OD' && /^AFF\d{4}$/.test(String(e.piece || ''));
  const lignesDe = (/** @type {any[]} */ E) => E.flatMap((e) => (e.lignes || []).filter((/** @type {any} */ x) => x.compte === compte).map((/** @type {any} */ x) => ({ lib: String(x.lib || e.lib || ''), montant: x.debit - x.credit })));
  const nous = lignesDe(ecritures.filter((e) => e.journal !== 'AN' && !estAff(e))), aff = lignesDe(ecritures.filter(estAff));
  const cab = detail.filter((x) => x.compte === compte && !/^(AN|RAN|ANO|ANX)$/i.test(x.journal)).map((x) => ({ lib: x.lib, montant: x.debit - x.credit }));
  const reste = [...cab];
  const seuls = [];
  for (const n of aff) { const i = reste.findIndex((c) => c.montant === n.montant); if (i >= 0) reste.splice(i, 1); }
  for (const n of nous) { const i = reste.findIndex((c) => c.montant === n.montant); if (i >= 0) reste.splice(i, 1); else seuls.push(n); }
  return { nous: seuls, cabinet: reste };
}
const MAX_LIGNES = 6; // lignes différentes nommées au plus par compte (au-delà : regroupées par libellé, D80)
/** D80 : lignes regroupées par libellé (casse et espaces ignorés) : « libellé (N lignes) » et total ; ordre du plus gros total.
 * @param {{ lib: string, montant: number }[]} L */
function grouper(L) {
  /** @type {Map<string, { lib: string, montant: number, n: number }>} */ const m = new Map();
  for (const x of L) { const k = String(x.lib || '').trim().toLowerCase().replace(/\s+/g, ' '); const g = m.get(k) || { lib: String(x.lib || '').trim(), montant: 0, n: 0 }; g.montant += x.montant; g.n++; m.set(k, g); }
  return [...m.values()].sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant)).map((g) => ({ lib: g.n > 1 ? `${g.lib || 'sans libellé'} (${g.n} lignes)` : g.lib, montant: g.montant }));
}
const nommer = (/** @type {{ lib: string, montant: number }[]} */ L) => L.map((x) => `${x.lib || 'sans libellé'} ${eur(x.montant)}`).join(', ');

/** D74 : année close : case de la liasse 2033-B dont l'écart est exactement (à 5 € près, D70) la somme des écarts des comptes du FEC
 * de la même ligne, tous expliqués par le rapprochement = expliquée ; case du bilan que le registre ne calcule pas = non comparée.
 * Comptes → lignes : 7 → 218 (et 232) ; 6 → reglesLigne (661 → 294, 63 → 244, 6 → 242) ; 681 → 254. Totaux : 264, 270, 310, 318 ; 2033-C brut fin = comptes 20-21 ; 39 C seulement via b.318 (D83).
 * @param {any} li comparaison de la liasse @param {any} fec comparaison du FEC @param {{ prefixe: string, ligne: number }[]} reglesLigne */
export function expliquerLiasseParFEC(li, fec, reglesLigne = []) {
  if (!li || !Array.isArray(li.lignes) || !fec || !Array.isArray(fec.lignes)) return li;
  const R = [...reglesLigne].sort((a, b) => String(b.prefixe).length - String(a.prefixe).length);
  const ligneDe = (/** @type {string} */ c) => (c.startsWith('7') ? 218 : c.startsWith('681') ? 254 : c.startsWith('6') ? Number((R.find((x) => c.startsWith(String(x.prefixe))) || {}).ligne) || null : null);
  /** @type {Record<number, { ecart: number, ok: boolean }>} */ const par = {};
  for (const l of fec.lignes) {
    const n = ligneDe(String(l.compte)); if (!n || !l.ecart) continue;
    const sens = n === 218 ? -1 : 1; // produits au crédit : écart de la liasse = − écart du solde du FEC
    par[n] = par[n] || { ecart: 0, ok: true }; par[n].ecart += sens * l.ecart; if (l.etat !== 'explique') par[n].ok = false;
  }
  const g = (/** @type {number} */ n) => par[n] || { ecart: 0, ok: true };
  // D83 : 264 = charges d'exploitation (242 à 262, sans les intérêts 294) ; 270 = produits − 264 ; 310 = produits − toutes les charges
  const somme = (/** @type {{ ecart: number, ok: boolean }[]} */ L) => ({ ecart: L.reduce((t, x) => t + x.ecart, 0), ok: L.every((x) => x.ok) });
  const prod = g(218), expl = somme([242, 244, 254].map(g)), tot = somme([expl, g(294)]);
  const res270 = { ecart: prod.ecart - expl.ecart, ok: prod.ok && expl.ok }, res = { ecart: prod.ecart - tot.ecart, ok: prod.ok && tot.ok };
  // D83 : immobilisations brutes de fin (2033-C) = somme des écarts expliqués des comptes 20 et 21 du FEC
  const immo = fec.lignes.filter((/** @type {any} */ l) => /^2[01]/.test(String(l.compte)) && l.ecart);
  const attendu = /** @type {Record<string, { ecart: number, ok: boolean, raison?: string }>} */ ({ 'b.218': prod, 'b.232': prod, 'b.242': g(242), 'b.244': g(244), 'b.254': g(254), 'b.294': g(294), 'b.264': expl, 'b.270': res270, 'b.310': res,
    'b.318': { ecart: -res.ecart, ok: res.ok }, 'c.brutFin': { ecart: immo.reduce((t, l) => t + l.ecart, 0), ok: immo.every((l) => l.etat === 'explique'), raison: 'même écart que les immobilisations (comptes 20-21) du FEC, toutes expliquées par le rapprochement ligne à ligne (version du cabinet retenue, année close)' } });
  const tol = TOL_EUROS * 100;
  // D83 : 39 C (amortissements reportés de l'année C, cumul H) : expliqué seulement si la réintégration (b.318) est égale ou expliquée
  // avec le même écart (plafond d'amortissement non atteint : reporté = déficit réintégré), et H seulement avec le même écart que C
  const caseLi = (/** @type {string} */ c) => li.lignes.find((/** @type {any} */ x) => x.case === c);
  const r318 = caseLi('b.318'), ok318 = !!r318 && (r318.etat === 'egal' || (r318.ecart != null && attendu['b.318'].ok && Math.abs(r318.ecart - attendu['b.318'].ecart) <= tol));
  // relecture D83 : C et H comparés au même écart attendu (celui de 318 d'après le FEC), jamais en chaîne (tolérances non cumulées)
  const e318 = r318 ? (r318.etat === 'egal' ? 0 : attendu['b.318'].ecart) : null;
  if (ok318 && e318 != null) { attendu['e39C.C'] = { ecart: e318, ok: true, raison: 'même écart que la réintégration du déficit (2033-B case 318, art. 39 C), elle-même égale ou expliquée' };
    attendu['e39C.H'] = { ecart: e318, ok: true, raison: 'cumul : même écart que les amortissements reportés de l’année (39 C, colonne C)' }; }
  const lignes = li.lignes.map((/** @type {any} */ l) => {
    if (l.etat !== 'a_expliquer') return l;
    if (l.nous == null && /^a\./.test(String(l.case))) return { ...l, etat: 'non_compare', raison: `${l.case} : case du bilan 2033-A que le registre ne calcule pas (bilan repris du cabinet)` };
    if (l.nous === null && !l.ecart) return { ...l, etat: 'non_compare', raison: `${l.case} : case que le registre ne calcule pas (version du cabinet retenue, année close)` }; // D80
    const a = attendu[l.case];
    if (a && a.ok && a.ecart && typeof l.ecart === 'number' && Math.abs(l.ecart - a.ecart) <= tol) return { ...l, etat: 'explique', raison: a.raison || `même écart que les comptes du FEC rapprochés ligne à ligne (version validée du cabinet retenue, année close)` };
    return l;
  });
  const n = (/** @type {string} */ e) => lignes.filter((/** @type {any} */ x) => x.etat === e).length;
  return { ...li, lignes, resume: { egaux: n('egal'), expliques: n('explique'), aExpliquer: n('a_expliquer'), nonCompares: n('non_compare') } };
}

/**
 * Relecture du lot D66 (M4) : grand livre produit ↔ grand livre « après modifs » du cabinet (lu par lireFECs, exigence L14), compte
 * par compte, mêmes règles que comparerFEC (pur). Soldes du cabinet lus par soldesGrandLivre ; un compte au solde sans sens écrit
 * n'est pas comparé (dit dans erreurs) ; grand livre absent ou non lu = pas de document.
 * @param {any} produit parseFEC du FEC produit (mêmes écritures que le grand livre produit)
 * @param {{ texte?: string, nonLu?: boolean, erreur?: string, nom?: string } | null} gl @param {{ an: number, plan?: any }} o
 */
export function comparerGrandLivre(produit, gl, { an, plan = PLAN }) {
  const vide = (/** @type {string} */ m) => ({ sansDocument: true, message: m, lignes: [], resume: { egaux: 0, expliques: 0, aExpliquer: 0, nonCompares: 0 }, erreurs: [] });
  if (!gl || gl.nonLu || typeof gl.texte !== 'string') {
    if (gl && gl.nonLu) console.warn('grand livre cabinet non lu', gl.erreur); // 2e relecture (F-d) : message brut jamais renvoyé
    return vide(gl && gl.nonLu ? 'Grand livre du cabinet non lu' : 'Pas de grand livre du cabinet à comparer');
  }
  const s = soldesGrandLivre(gl.texte);
  if (!s.lu) return vide('Grand livre du cabinet vide ou illisible');
  /** @type {Record<string, any>} */ const comptes = {};
  const erreurs = [...s.erreurs];
  /** @type {Set<string>} */ const nonLus = new Set();
  for (const e of s.erreurs) { const m = /^compte (\d+) :/.exec(String(e)); if (m) nonLus.add(m[1]); } // total illisible ou incohérent : jamais lu 0
  for (const [n, x] of Object.entries(s.comptes)) {
    /** @type {any} */ const c = x;
    if ('solde' in c) { if (!c.sens) { erreurs.push(`compte ${n} : solde sans sens écrit, pas comparé`); nonLus.add(n); continue; } comptes[n] = { lib: c.lib, debit: Math.max(c.solde, 0), credit: Math.max(-c.solde, 0) }; }
    else comptes[n] = { lib: c.lib, debit: c.debit, credit: c.credit };
  }
  const r = comparerFEC(produit || {}, { comptes }, { an, plan, nomCabinet: gl.nom || `grand livre ${an} du cabinet` });
  // 2e relecture D66 (G-a) : un compte du cabinet NON LU n'est jamais montré « cabinet 0 » : non comparé, sans montant ni écart ;
  // la contrepartie 108000 ne peut alors plus être vérifiée (elle dépend de tous les écarts) : non comparée aussi.
  const lignes = r.lignes.map((/** @type {any} */ l) => (nonLus.has(l.compte)
    ? { ...l, cabinet: null, ecart: null, etat: 'non_compare', raison: 'compte du cabinet illisible : pas comparé' }
    : nonLus.size && /^108/.test(l.compte) && l.etat !== 'egal' ? { ...l, etat: 'non_compare', raison: `contrepartie non vérifiable : ${nonLus.size} compte(s) du cabinet illisible(s)` } : l));
  const n = (/** @type {string} */ e) => lignes.filter((/** @type {any} */ l) => l.etat === e).length;
  return { document: r.document, lignes, resume: { egaux: n('egal'), expliques: n('explique'), aExpliquer: n('a_expliquer'), nonCompares: n('non_compare') }, erreurs };
}
const produitDe = (/** @type {any} */ c) => Object.entries(c).filter(([n]) => n.startsWith('7')).reduce((s, [, v]) => s + /** @type {any} */ (v).credit - /** @type {any} */ (v).debit, 0);
const chargesDe = (/** @type {any} */ c) => Object.entries(c).filter(([n]) => n.startsWith('6')).reduce((s, [, v]) => s + /** @type {any} */ (v).debit - /** @type {any} */ (v).credit, 0);

/**
 * 2042 C PRO produite (cases 5NA, 5NY de la liasse ; déficits passés par année d'origine, cases de config/fiscalite.json) (pur).
 * @param {any} liasse liasseLMNP @param {any} ch calculerChiffres (fiscal.deficitsParAn.debut) @param {number} an
 * @returns {Record<string, number>} case → euros (arrondi à l'euro, comme la déclaration)
 */
export function cases2042(liasse, ch, an, origine = null) {
  const e = (/** @type {number} */ c) => Math.round((c || 0) / 100);
  const out = { '5NA': e(liasse.d2042['5NA']), '5NY': e(liasse.d2042['5NY']) };
  const parAn = new Map();
  for (const x of deficitsAvecOrigine(ch, origine)) if (x.an != null) parAn.set(x.an, (parAn.get(x.an) || 0) + x.montant);
  for (const [k, y] of Object.entries(casesDeficitsLMNP(an))) if (parAn.get(y)) out[k] = e(parAn.get(y));
  return out;
}

/** D74 : déficits passés du registre ; ceux SANS année d'origine sont répartis par année seulement si une répartition LUE
 * (config/lmnp.json › deficitsParOrigine[an] : { repartition: { année: euros }, source }) a exactement le même total ; sinon inchangés.
 * @param {any} ch @param {any} origine @returns {{ an: number|null, montant: number }[]} */
export function deficitsAvecOrigine(ch, origine) {
  const L = /** @type {{ an: number|null, montant: number }[]} */ ((ch && ch.fiscal && ch.fiscal.deficitsParAn && ch.fiscal.deficitsParAn.debut) || []);
  const sans = L.filter((x) => x && x.an == null).reduce((s, x) => s + (x.montant || 0), 0);
  const rep = origine && origine.repartition && origine.source ? Object.entries(origine.repartition).map(([a, v]) => ({ an: Number(a), montant: Math.round(Number(v) * 100) })) : [];
  if (!sans || !rep.length || rep.reduce((s, x) => s + x.montant, 0) !== sans) return L;
  return [...L.filter((x) => x && x.an != null), ...rep];
}

/** Relecture du lot D66 (M5) : déficits passés SANS année d'origine : aucune case 5GA-5GJ possible ; jamais perdus en silence :
 * un point « case inconnue, à vérifier » par montant (euros arrondis comme la déclaration). @param {any} ch calculerChiffres */
export function points2042(ch, origine = null) {
  return deficitsAvecOrigine(ch, origine).filter((/** @type {any} */ x) => x && x.an == null && x.montant)
    .map((/** @type {any} */ x) => `Déficit de ${Math.round(x.montant / 100).toLocaleString('fr-FR').replace(/ /g, ' ')} € sans année d’origine : case inconnue, à vérifier`);
}

/** 2042 C PRO produite ↔ déclarée (déclaration déposée + corrective : casesEnVigueur) (pur). @param {Record<string, number>} produite @param {any} c2042 config/perso.json › anneeAAAA.cases2042 */
export function comparer2042(produite, c2042) {
  if (!c2042) return { sansDocument: true, message: 'Pas de déclaration déposée à comparer', lignes: [], resume: { egaux: 0, expliques: 0, aExpliquer: 0, nonCompares: 0 } };
  const dec = casesEnVigueur(c2042), corr = (c2042.corrective && c2042.corrective.cases) || {};
  const cles = [...new Set([...Object.keys(produite), ...Object.keys(dec).filter((k) => /^5(N[AY]|G[A-J])$/.test(k))])].sort();
  const lignes = cles.map((k) => {
    const a = Number(produite[k]) || 0, b = Number(dec[k]) || 0;
    return { case: k, nous: a, declare: b, ecart: a - b, etat: a === b ? 'egal' : 'a_expliquer', source: k in corr ? (c2042.corrective.source || 'déclaration corrective') : c2042.source || 'déclaration déposée' };
  });
  return { lignes, resume: { egaux: lignes.filter((l) => l.etat === 'egal').length, expliques: 0, aExpliquer: lignes.filter((l) => l.etat !== 'egal').length } };
}

/** Liasse de référence par année : api/_lmnp_recoupements.js › plaquettesDefinitives (même source que le recoupement L2). */
export { plaquettesDefinitives };

/** Liasse produite ↔ liasse déposée (plaquettesDefinitives, recouperPlaquette) ; année sans plaquette = pas de document.
 * Montants des lignes en CENTIMES (recouperPlaquette convertit les euros de la config) : l'écran les affiche en euros (cel). */
export function comparerLiasse(/** @type {any} */ liasse, /** @type {any} */ plaquettes, /** @type {number} */ an) {
  if (!plaquettes || !plaquettes[String(an)]) return { sansDocument: true, message: 'Pas de liasse du cabinet à comparer', lignes: [], resume: { egaux: 0, expliques: 0, aExpliquer: 0, nonCompares: 0 } };
  const r = recouperPlaquette(an, liasse, plaquettes).filter((x) => x.case);
  const lignes = r.map((x) => ({ case: x.case, nous: x.outil, cabinet: x.plaquette, ecart: x.ecart ?? null, etat: x.etat === 'ok' ? 'egal' : x.etat === 'explique' ? 'explique' : 'a_expliquer', raison: x.nom }));
  return { document: plaquettes[String(an)].source || `liasse ${an} du cabinet`, lignes, resume: { egaux: lignes.filter((l) => l.etat === 'egal').length, expliques: lignes.filter((l) => l.etat === 'explique').length, aExpliquer: lignes.filter((l) => l.etat === 'a_expliquer').length } };
}

/** Liasse en texte (cases déjà calculées par liasseLMNP, en euros arrondis comme le formulaire). @param {any} li @param {number} an @param {string} statut */
export function texteLiasse(li, an, statut = '') {
  const e = (/** @type {any} */ c) => (typeof c === 'number' ? Math.round(c / 100).toLocaleString('fr-FR').replace(/ /g, ' ') : 'à compléter');
  const L = [`LIASSE ${an} DE LA LOCATION MEUBLÉE (produite par Mon QG à partir du registre)${statut ? ` : ${statut}` : ''}`, ''];
  L.push('2033-A Bilan simplifié');
  if (li.a.cases) for (const [k, v] of Object.entries(li.a.cases)) L.push(`  case ${k} : ${e(v)}`);
  else L.push(`  à compléter : ${li.a.manque.join(' ; ')}`);
  L.push('', '2033-B Compte de résultat simplifié');
  for (const [k, v] of Object.entries(li.b)) L.push(`  ligne ${k} : ${e(v)}`);
  L.push('', '2033-C Immobilisations et amortissements', '  catégorie ; brut début ; augmentations ; brut fin ; amort. début ; dotations ; amort. fin');
  for (const c of li.c.lignes) L.push(`  ${c.nom} ; ${e(c.brutDebut)} ; ${e(c.augmentations)} ; ${e(c.brutFin)} ; ${e(c.amortDebut)} ; ${e(c.dotations)} ; ${e(c.amortFin)}`);
  L.push(`  Total ; ${e(li.c.brutDebut)} ; ${e(li.c.augmentations)} ; ${e(li.c.brutFin)} ; ${e(li.c.amortDebut)} ; ${e(li.c.dotations)} ; ${e(li.c.amortFin)}`);
  L.push('', '2033-D Déficits et amortissements reportés', `  déficits début (982) : ${e(li.d[982])} ; utilisés (983) : ${e(li.d[983])} ; nouveau (860) : ${e(li.d[860])} ; fin (870) : ${e(li.d[870])}`,
    `  amortissements reportés : début ${e(li.d.ard.debut)} ; utilisés ${e(li.d.ard.utilises)} ; nouveaux ${e(li.d.ard.nouveaux)} ; fin ${e(li.d.ard.fin)}`);
  L.push('', '2031 ligne 7 (BIC non professionnels)', `  bénéfice : ${e(li.d2031.benefice)} ; déficit : ${e(li.d2031.deficit)}`,
    '', '2031 bis', `  cadre E : ${li.d2031bis.E.associe}, quote-part ${e(li.d2031bis.E.quotePartNonPro)}`,
    `  cadre I : autres locations meublées : bénéfice ${e(li.d2031bis.I.autresLocationsMeublees.benefice)}, déficit ${e(li.d2031bis.I.autresLocationsMeublees.deficit)}`);
  L.push('', 'État de suivi 39 C par bien (B reportés début ; C non déduits de l\'année ; G reportés déduits ; H restant fin)');
  for (const b of li.e39.biens) L.push(`  ${b.nom} : dotations ${e(b.dotations)} ; B ${e(b.B)} ; C ${e(b.C)} ; G ${e(b.G)} ; H ${e(b.H)}`);
  L.push(`  Total : dotations ${e(li.e39.total.dotations)} ; B ${e(li.e39.total.B)} ; C ${e(li.e39.total.C)} ; G ${e(li.e39.total.G)} ; H ${e(li.e39.total.H)}`);
  const rouges = (li.controles || []).filter((/** @type {any} */ c) => !c.ok);
  L.push('', `Contrôles : ${rouges.length ? `${rouges.length} en échec : ${rouges.map((/** @type {any} */ c) => c.libelle).join(' ; ')}` : 'tous vérifiés'}`);
  return L.join('\n') + '\n';
}

/** 2042 C PRO en texte. @param {Record<string, number>} c @param {number} an @param {string} statut @param {string[]} [points] points2042 (relecture D66, M5) */
export function texte2042(c, an, statut = '', points = []) {
  return [`2042 C PRO, revenus ${an}, location meublée non professionnelle (produite par Mon QG)${statut ? ` : ${statut}` : ''}`, '',
    ...Object.entries(c).map(([k, v]) => `  case ${k} : ${v.toLocaleString('fr-FR').replace(/ /g, ' ')} €`), '',
    ...(points.length ? ['À vérifier :', ...points.map((x) => `  - ${x}`), ''] : []),
    '5NA bénéfice, 5NY déficit (2031 ligne 7) ; 5GA à 5GJ : déficits des années passées pas encore utilisés, par année d’origine.'].join('\n') + '\n';
}

/** Tableau des amortissements par bien (tableauAmortissements d'api/_compta_bilan.js) en CSV. @param {any} t */
export function csvAmortissements(t) {
  const n = (/** @type {any} */ c) => (typeof c === 'number' ? num(c) : 'à vérifier');
  return csv([['Bien', 'Dotation de l’année', 'Déduite', 'Reportée début (B)', 'Reportée fin (H)', 'Cumul déduit', 'Comptabilisé au 31/12 précédent'],
    ...t.lignes.map((/** @type {any} */ l) => [l.nom, n(l.dotation), n(l.deduite), n(l.reportDebut), n(l.reportFin), typeof l.cumulDeduit === 'number' ? num(l.cumulDeduit) + (l.cumulComplet ? '' : ` (depuis ${l.cumulDepuis || '?'})`) : 'à reprendre', l.comptabiliseAvant == null ? '' : n(l.comptabiliseAvant)]),
    ['Total', n(t.total.dotation), n(t.total.deduite), n(t.total.reportDebut), n(t.total.reportFin), '', '']]);
}

/**
 * Statut des pièces d'une année (pur) : année finie = « définitives » ; année en cours = « provisoires » jusqu'à la fin du dernier
 * mois clos (dernierMoisClos d'api/_compta_cashflow.js) ; rien de clos = aucune pièce.
 * @param {number} an @param {string} auj AAAA-MM-JJ
 */
export function statutPieces(an, auj) {
  const m = dernierMoisClos(an, auj);
  if (m >= 12) return { definitives: true, jusqua: null, texte: 'définitives', mois: 12 };
  if (m <= 0) return { definitives: false, jusqua: null, texte: 'aucun mois fini', mois: 0, aucune: true };
  return { definitives: false, jusqua: finMois(an, m), texte: `provisoires, jusqu’à fin ${MOIS[m - 1]}`, mois: m };
}

/** Liens de téléchargement des pièces (pour l'écran Bilan comptable). @param {number} an @param {string} auj */
export function piecesAnnee(an, auj) {
  const st = statutPieces(an, auj);
  const a = encodeURIComponent(String(an));
  return { ...st, liens: st.aucune ? [] : PIECES.map((p) => ({ ...p, lien: `/api/compta-etat?s=lmnp&an=${a}&vue=piece&doc=${p.id}` })), comparaison: `/api/compta-etat?s=lmnp&an=${a}&vue=piece&doc=comparaison` };
}

/**
 * D80/D81 (année close) : ligne du grand livre du cabinet expliquée par le FEC final (même écart, ou écart du FEC − écart
 * grand livre − FEC relevé dans config ecartsGrandLivreFEC, FEC égal compris).
 * @param {any} grandlivre @param {any} fec @param {any} ecartsGLFEC @param {number} an
 */
export function expliquerGLParFEC(grandlivre, fec, ecartsGLFEC, an) {
    const parCompte = new Map((fec.lignes || []).filter((/** @type {any} */ l) => l.etat === 'explique' || l.etat === 'egal').map((/** @type {any} */ l) => [l.compte, { ...l, ecart: l.ecart || 0 }]));
    const gl = { .../** @type {any} */ (grandlivre) };
    if (Array.isArray(gl.lignes) && gl.lignes.length) {
      // D80 : le grand livre « après modifs » du cabinet diffère de son FEC final d'écarts déjà relevés et expliqués (L14,
      // config ecartsGrandLivreFEC, grand livre − FEC en euros) : même compte, écart du grand livre = écart du FEC − cet écart
      const glf = (/** @type {string} */ c) => { const x = ecartsGLFEC && ecartsGLFEC[c]; return x && typeof x.ecart === 'number' ? { c: Math.round(x.ecart * 100), raison: String(x.raison || '') } : { c: 0, raison: '' }; };
      gl.lignes = gl.lignes.map((/** @type {any} */ l) => {
        const f = parCompte.get(l.compte); if (l.etat !== 'a_expliquer' || !f) return l;
        if (f.etat === 'explique' && f.ecart === l.ecart) return { ...l, etat: 'explique', raison: f.raison, source: f.source };
        const g = glf(l.compte);
        // D81 : FEC égal au cabinet (aucune raison à reprendre) + écart grand livre − FEC relevé = écart du grand livre
        const avant = f.etat === 'explique' ? `${f.raison} ; ` : 'FEC identique au cabinet ; ';
        const src = f.etat === 'explique' ? `${f.source} + ` : `FEC ${an} du cabinet + `;
        return g.c && f.ecart - g.c === l.ecart ? { ...l, etat: 'explique', raison: `${avant}grand livre provisoire différent du FEC final : ${g.raison}`, source: `${src}config/lmnp.json › ecartsGrandLivreFEC` } : l;
      });
      const n = (/** @type {string} */ x) => gl.lignes.filter((/** @type {any} */ l) => l.etat === x).length;
      gl.resume = { egaux: n('egal'), expliques: n('explique'), aExpliquer: n('a_expliquer'), nonCompares: n('non_compare') };
    }
  return gl;
}

/**
 * Toutes les pièces d'une année (pur) : écritures, FEC relu, grand livre, balance, liasse, 2042, amortissements, comparaisons.
 * @param {{ ch: any, amortissements?: any[], an: number, auj: string, fecPrec?: any, fecAn?: any, plan?: any, reglesLigne?: any[], plaquettes?: any, c2042?: any, tableau?: any, glCabinet?: any, origineDeficits?: any, close?: boolean, detailCabinet?: any[]|null, ecartsGLFEC?: any }} o
 *  glCabinet : grand livre du cabinet de l'année (lireFECs › grandLivre : { texte, nom } ou { nonLu, erreur }), comparé compte par compte (M4)
 */
export function construirePieces({ ch, amortissements = [], an, auj, fecPrec = null, fecAn = null, plan = PLAN, reglesLigne = [], plaquettes = null, c2042 = null, tableau = null, glCabinet = null, origineDeficits = null, close = false, detailCabinet = null, ecartsGLFEC = null }) {
  const st = statutPieces(an, auj);
  const e = ecrituresLMNP({ ch, amortissements, an, plan, ouverture: fecPrec, ouvertureAN: fecAn, jusqua: st.jusqua, reglesLigne });
  const fec = fecLMNP(e, plan);
  const li = ch.liasse || null;
  const c42 = li ? cases2042(li, ch, an, origineDeficits) : null;
  const comparaison = {
    fec: comparerFEC(fec.relu, fecAn, { an, plan, nomCabinet: fecAn && fecAn.nom, close, ecritures: e.ecritures, detailCabinet }),
    grandlivre: comparerGrandLivre(fec.relu, glCabinet, { an, plan }),
    liasse: li ? comparerLiasse(li, plaquettes, an) : { sansDocument: true, message: 'Liasse non produite : registre illisible', lignes: [], resume: { egaux: 0, expliques: 0, aExpliquer: 0, nonCompares: 0 } },
    d2042: c42 ? comparer2042(c42, c2042) : { sansDocument: true, message: '2042 C PRO non produite : liasse absente', lignes: [], resume: { egaux: 0, expliques: 0, aExpliquer: 0, nonCompares: 0 } }
  };
  // D74 : année close : liasse expliquée par le rapprochement du FEC ; grand livre du cabinet = même écart que le FEC du cabinet
  // sur le même compte (FEC et grand livre « après modifs » recoupés par L14) : même explication
  if (close) {
    comparaison.liasse = expliquerLiasseParFEC(comparaison.liasse, comparaison.fec, reglesLigne);
    comparaison.grandlivre = expliquerGLParFEC(comparaison.grandlivre, comparaison.fec, ecartsGLFEC, an);
  }
  return { an, statut: st, ecritures: e, fec, grandLivre: grandLivre(e.ecritures), balance: balance(e.ecritures), liasse: li, cases2042: c42, points2042: points2042(ch, origineDeficits), tableau, comparaison };
}

/** Dossier complet en lignes de texte (pour le PDF). @param {ReturnType<typeof construirePieces>} p */
export function lignesDossier(p) {
  const L = [`DOSSIER ${p.an} DE LA LOCATION MEUBLÉE : pièces ${p.statut.texte}`, 'Produit par Mon QG à partir du registre ; à garder 10 ans.', ''];
  if (p.ecritures.erreurs.length) L.push('Erreurs (rien n’est inventé à leur place) :', ...p.ecritures.erreurs.map((x) => `  - ${x}`), '');
  if (p.ecritures.points.length) L.push('À noter :', ...p.ecritures.points.map((x) => `  - ${x}`), '');
  L.push('1. Balance', ...p.balance.comptes.map((c) => `  ${c.num.padEnd(8)} ${c.lib.slice(0, 34).padEnd(34)} ${eur(c.debit).padStart(16)} ${eur(c.credit).padStart(16)} ${eur(c.solde).padStart(16)}`),
    `  Total : débit ${eur(p.balance.total.debit)}, crédit ${eur(p.balance.total.credit)}${p.balance.total.equilibre ? ' (équilibré)' : ' (DÉSÉQUILIBRÉ)'}`, '');
  L.push('2. Grand livre');
  for (const c of p.grandLivre) { L.push(`  Compte ${c.num} ${c.lib}`); for (const l of c.lignes) L.push(`    ${dfr(l.date)} ${l.journal.padEnd(3)} ${String(l.num).padEnd(6)} ${l.lib.slice(0, 38).padEnd(38)} ${eur(l.debit).padStart(14)} ${eur(l.credit).padStart(14)} ${eur(l.solde).padStart(15)}`); }
  L.push('');
  if (p.liasse) L.push('3. Liasse', ...texteLiasse(p.liasse, p.an).split('\n'));
  if (p.cases2042) L.push('4. 2042 C PRO', ...texte2042(p.cases2042, p.an, '', p.points2042).split('\n'));
  L.push('5. Comparaison avec le cabinet', ...resumeComparaison(p.comparaison).map((x) => `  ${x}`));
  return L;
}

/** Résumé en mots simples de la comparaison. @param {any} c */
export function resumeComparaison(c) {
  const r = (/** @type {any} */ x, /** @type {string} */ quoi, /** @type {string} */ unite) => (x.sansDocument ? `${quoi} : ${x.message.toLowerCase()}`
    : `${quoi} : ${x.resume.egaux} ${unite} égaux, ${x.resume.expliques} écarts expliqués, ${x.resume.aExpliquer} à expliquer${x.resume.nonCompares ? `, ${x.resume.nonCompares} non comparés (non tenus par le registre)` : ''}`);
  return [r(c.fec, 'FEC', 'comptes'), ...(c.grandlivre ? [r(c.grandlivre, 'Grand livre', 'comptes')] : []), r(c.liasse, 'Liasse', 'cases'), r(c.d2042, '2042 C PRO', 'cases')];
}

/**
 * Téléchargement d'une pièce (/api/compta-etat?s=lmnp&an=AAAA&vue=piece&doc=<id>) ; doc=comparaison rend le JSON de la
 * comparaison pour l'écran. Lecture seule (guard fait en amont). @param {string} s @param {URLSearchParams} q @param {any} res @param {Function} send @param {any} [deps] tests
 */
export async function opPiece(s, q, res, send, deps = {}) {
  if (s !== 'lmnp') return send(res, 400, { erreur: 'pièces produites pour la location meublée seulement' });
  const doc = String(q.get('doc') || '');
  if (doc !== 'comparaison' && doc !== 'registre' && doc !== 'planamort' && !PIECES.some((p) => p.id === doc)) return send(res, 400, { erreur: 'pièce inconnue' });
  const L = deps.lmnp || (await import('./_lmnp.js'));
  const cfg = deps.config || (await import('./_config.js'));
  // D97 (L19) : plan d'amortissement d'un appartement, tiré du seul tableau du cabinet recopié en config (aucune lecture OneDrive)
  if (doc === 'planamort') {
    const PA = await import('./_compta_plan_amortissement.js');
    const bien = String(q.get('bien') || '');
    if (!(cfg.LMNP.biens || []).some((/** @type {any} */ b) => b.id === bien)) return send(res, 400, { erreur: 'appartement inconnu' });
    const P = PA.planBien(cfg.LMNP.immobilisations, bien, cfg.LMNP.biens);
    if (!P) return send(res, 409, { erreur: 'tableau des amortissements du cabinet absent des réglages' });
    if (!P.composants.length) return send(res, 404, { erreur: P.erreurs[0] || 'aucune immobilisation pour cet appartement' });
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(`Plan d'amortissement ${P.nom}.pdf`)}`);
    return res.end(PA.pdfPlan(P, deps.auj || L.aujourdhuiParis()));
  }
  const auj = deps.auj || L.aujourdhuiParis();
  const an = Number(q.get('an')) || Number(auj.slice(0, 4));
  const st = statutPieces(an, auj);
  if (st.aucune) return send(res, 404, { erreur: `aucun mois fini en ${an} : pas encore de pièce` });
  const at = deps.at !== undefined ? deps.at : await (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access');
  if (!at) return send(res, 503, { erreur: 'Connexion OneDrive indisponible : reconnecte Outlook dans Mon QG.' });
  try {
    // D75 : année CLOSE seulement : onglets bruts du registre (lecture seule), copiés une fois dans tests/donnees pour le test
    // bloquant « comparaison 2025 verte » (registre figé après clôture ; même format que tests/donnees/registre-2026.json)
    if (doc === 'registre') {
      if (!(cfg.LMNP.anneesCloses || {})[an]) return send(res, 409, { erreur: `registre brut servi pour une année close seulement (${an} ouverte)` });
      const onglets = ['Charges', 'Recettes', 'Amortissements', 'Reports', 'Immobilisations', 'Bilan N-1', 'Bilan N'];
      // D80 (prod 09/12 : 2025 n'a pas d'onglet « Bilan N » = 502) : onglet absent (null, comme chiffresLMNP) = vide ; panne = refus
      const lus = await Promise.all(onglets.map((o) => (deps.onglet || L.lireOnglet)(at, L.registreChemin(an), o).then((x) => x || [], () => false)));
      const nonLus = onglets.filter((o, i) => lus[i] === false); // onglet illisible (panne) = copie refusée (le test exige la copie entière)
      if (nonLus.length) return send(res, 502, { erreur: `onglets du registre non lus : ${nonLus.join(', ')} (copie incomplète, réessaie)` });
      return send(res, 200, { an, registre: L.registreChemin(an), lu_le: new Date().toISOString(), ...Object.fromEntries(onglets.map((o, i) => [o, lus[i]])) });
    }
    const ch = await (deps.chiffres || L.chiffresLMNP)(at, { an });
    if (!ch || ch.absent) return send(res, 404, { erreur: `registre ${an} introuvable${ch && ch.registre ? ` : ${ch.registre}` : ''}` });
    const amortissements = (await (deps.onglet || L.lireOnglet)(at, L.registreChemin(an), 'Amortissements')) || [];
    const close = !!(cfg.LMNP.anneesCloses || {})[an];
    const fecs = deps.fecs || (await (await import('./_lmnp_sources.js')).lireFECs(at, an, { close, texte: close }));
    const detailCabinet = close && fecs.fecAn && fecs.fecAn.texte ? parseFEC(fecs.fecAn.texte, { details: true }).detail || null : null;
    const { tableauAmortissements } = await import('./_compta_bilan.js');
    const { reglesFEC } = await import('./_fec.js');
    const persoAn = cfg.PERSO && cfg.PERSO[`annee${an}`];
    const p = construirePieces({ ch, amortissements, an, auj, fecPrec: fecs.fecPrec, fecAn: fecs.fecAn, reglesLigne: reglesFEC(cfg.LMNP.biens || [], cfg.LMNP.fecComptes).charges,
      plaquettes: plaquettesDefinitives(cfg.LMNP), c2042: persoAn && persoAn.cases2042, tableau: tableauAmortissements(ch, cfg.LMNP.cumulOuverture), plan: deps.plan || PLAN, glCabinet: fecs.grandLivre || null, origineDeficits: (cfg.LMNP.deficitsParOrigine || {})[String(an)] || null, close, detailCabinet, ecartsGLFEC: (cfg.LMNP.ecartsGrandLivreFEC || {})[String(an)] || null });
    if (doc === 'comparaison') return send(res, 200, { an, statut: p.statut, erreurs: p.ecritures.erreurs, points: [...p.ecritures.points, ...p.points2042, ...((p.comparaison.grandlivre.erreurs || []).map((x) => `Grand livre du cabinet : ${x}`))], controles: p.ecritures.controles, fec: { nom: p.fec.nom, conforme: p.fec.conforme, manque: p.fec.manque || null, erreurs: p.fec.erreurs }, comparaison: p.comparaison, resume: resumeComparaison(p.comparaison), sourcesNonLues: [...(ch.sourcesNonLues || [])] });
    const suffixe = p.statut.definitives ? '' : ` (provisoire, fin ${MOIS[p.statut.mois - 1]})`;
    /** @type {[string, string, string|Buffer]} */
    let f;
    if (doc === 'fec') f = [p.fec.nom, 'text/plain; charset=utf-8', p.fec.texte];
    else if (doc === 'grandlivre') f = [`Grand livre LMNP ${an}${suffixe}.csv`, 'text/csv; charset=utf-8', csvGrandLivre(p.grandLivre)];
    else if (doc === 'balance') f = [`Balance LMNP ${an}${suffixe}.csv`, 'text/csv; charset=utf-8', csvBalance(p.balance)];
    else if (doc === 'liasse') { if (!p.liasse) return send(res, 409, { erreur: 'liasse non produite : registre illisible' }); f = [`Liasse LMNP ${an}${suffixe}.txt`, 'text/plain; charset=utf-8', texteLiasse(p.liasse, an, p.statut.texte)]; }
    else if (doc === '2042') { if (!p.cases2042) return send(res, 409, { erreur: '2042 C PRO non produite : liasse absente' }); f = [`2042 C PRO ${an}${suffixe}.txt`, 'text/plain; charset=utf-8', texte2042(p.cases2042, an, p.statut.texte, p.points2042)]; }
    else if (doc === 'amortissements') { if (!p.tableau) return send(res, 409, { erreur: 'tableau des amortissements non produit : état 39 C absent' }); f = [`Amortissements LMNP ${an}${suffixe}.csv`, 'text/csv; charset=utf-8', csvAmortissements(p.tableau)]; }
    else f = [`Dossier LMNP ${an}${suffixe}.pdf`, 'application/pdf', pdfDepuisLignes(lignesDossier(p))];
    res.statusCode = 200;
    res.setHeader('Content-Type', f[1]);
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(f[0])}`);
    return res.end(f[2]);
  } catch (e) {
    if (e && /** @type {any} */ (e).reconnect) return send(res, 401, { erreur: 'OneDrive à reconnecter', reconnect: true });
    // relecture du lot D66 (F5) : jamais le message brut au client (il peut citer un chemin OneDrive) ; détail dans le journal du serveur
    console.warn('opPiece', s, doc, q.get('an'), e && /** @type {Error} */ (e).message);
    return send(res, 500, { erreur: 'production des pièces impossible : réessayer plus tard' });
  }
}
