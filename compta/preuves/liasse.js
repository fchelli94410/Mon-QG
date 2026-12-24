// Lot 28 (étape 6 « fin d'année » du plan docs/PLAN-RECONSTRUCTION.md ; demande du coordinateur du 21/12/2026). Fonction pure,
// sans IA, sans réseau. Méthode relue (3e relecture « pro ») : /mnt/project-files/cause-profonde/etape-6/methode-liasse-lot28.md.
// Juge du plan : « chaque case de la liasse 2025 = liasse déposée ». Ce lot couvre le compte de résultat 2033-B (cadres A et B) ;
// le reste est écrit dans HORS_LOT_LIASSE avec sa raison.
//  1. juge LU sur la page 2033-B de la plaquette déposée (texte « pdftotext -layout » envoyé par le robot, empreinte des octets
//     contrôlée) : lireCases2033B. Colonnes lues sur la page elle-même (en-têtes « Exercice N clos » et « Exercice N-1 clos ») ;
//     une case sans nombre en colonne N = 0 (« vide ») ; deux nombres en colonne N pour une case = « illisible » ; totaux lus
//     contrôlés (232, 264, 270, 310, 312/314, 352/354) à l'arrondi près, sinon ces cases sont « illisible » ;
//  2. cases du cabinet = comptes de son FEC de l'exercice (à-nouveaux exclus) classés par api/_liasse_is.js › classer (règles
//     config/liasse_is.json, formulaire 2033-SD 2026), la règle (débiteur / créditeur) choisie sur le solde complet du compte ;
//     arrondi à l'euro = case déposée, sinon « correspondance-a-verifier » ;
//  3. preuve par compte (base-ecarts, ecarts-4) : écriture rapprochée d'une ligne de banque SEULEMENT si cette ligne a le verdict
//     « reliee » (sa pièce, lot 20) ; écriture rapprochée d'une pièce reliée à un paiement : prouvée ; écriture d'une source de
//     l'étape 3 : prouvée seulement si la source n'a aucun écart « a-prouver » inscrit (compta/ecarts-acceptes.json) ; amortissements
//     et dotations (28, 68) : « lu-cabinet » (tableau du cabinet recalculé au lot 25, pas prouvé par pièces) ; bien dont la quote-part
//     n'est pas prouvée : « a-prouver » ; écarts du lot 22-24 avec leur statut ; somme non expliquée : « a-prouver » ;
//  4. statut d'une case = le pire de ses comptes et de ses contrôles (ORDRE_STATUTS) ; les totaux et la partie fiscale héritent du
//     pire de leurs composantes ; aucun montant non prouvé n'est compté « prouvé » ;
//  5. partie fiscale : 312/314 depuis 310 ; 318 = amortissements non déductibles de l'exercice (CGI art. 39 C, II : l'amortissement
//     ne peut pas créer ou augmenter un déficit) = dotation − part déductible (api/_lmnp_calculs.js › fiscalite) ; 352/354.
import { classer } from '../../api/_liasse_is.js';
import { fiscalite } from '../../api/_lmnp_calculs.js';
import { controleInterets } from './prets-interets.js';
import { verdictVerifie } from './piece-verifiee.js';

export const VERSION_LIASSE = 'liasse-10'; // liasse-10 = lot A22a : case à 0 sans écriture (2033-A, C, D) ou sans compte au FEC (2033-B) = « lu-cabinet », plus « prouvee » ; liasse-9 = lot A26d : quote-part demandée seulement hors comptes de produit (classe 7) ; liasse-8 = lot AOUV : colonne début de la 2033-C jugée sur la 2033-C de l'an dernier et l'ouverture du FEC (statut ouverture-n-1) ; liasse-7 = lot A-19b : part du bien en fraction exacte (quote-part.js), attestation LCL en contrôle par bloc, contradiction attestation ↔ tableaux « a-prouver », échéances débitées en banque ; liasse-6 = action 27 : case 195 lue sur les tableaux de prêt ; liasse-5 = lot A-4c : capitalisation LCL, tableaux enchaînés, tableau BRED et attestation en contrôle, raison de l'écart 156 ; liasse-4 = lot A-4b : attestation d'intérêts lue, raison sans pièce = a-prouver, dates en double refusées ; liasse-3 : relecture A-4 (M3) : intérêts et restant dû lus par un seul lecteur, sens des causes, références des prêts
// le pire d'abord
export const ORDRE_STATUTS = ['hors-lot', 'illisible', 'juge-a-verifier', 'correspondance-a-verifier', 'controle-different', 'a-prouver', 'lu-cabinet', 'a-corriger', 'explique', 'ouverture-n-1', 'prouvee'];
export const HORS_LOT_LIASSE = [
  '2033-E, F, G et 2042 C PRO : pas des chiffres de la tenue (identification, valeur ajoutée, composition du capital, report sur la déclaration du foyer)',
  'état 39 C par bien : absent des liasses déposées (un seul état pour l’ensemble)',
  'version d’origine de la liasse 2025 (déposée le 29/05/2026) : remplacée par la version du 02/12/2026, dont l’accusé de dépôt est lu',
  '2033-A : à-nouveaux de l’an dernier non reconstruits depuis la banque (chaque case « a-prouver »)',
  '2033-C : immobilisations d’avant l’exercice non prouvées par leurs pièces (tableau du cabinet recalculé au lot 25 : « lu-cabinet »)',
  'seuil d’immobilisation et durées sourcés, inventaire, charges à payer ; quote-part Saint-Maurice (question à Franck)',
];
// Formulaire 2033-B-SD 2026 (n° 15948*08) : numéros de cases du compte de résultat (cadre A) et du résultat fiscal (cadre B).
// Cases imprimées dans la 2e colonne de l'exercice N (déficit, déductions) : CODES_COL2.
export const PRODUITS = ['210', '214', '218', '222', '224', '226', '230'];
export const CHARGES = ['234', '236', '238', '240', '242', '244', '250', '252', '254', '256', '262'];
export const REINTEGRATIONS = ['316', '318', '322', '324', '330'];
export const DEDUCTIONS = ['342', '350'];
export const CODES_2033B = new Set([...PRODUITS, '209', '215', '217', '232', ...CHARGES, '239', '243', '247', '248', '249', '251', '255', '259', '260', '264', '270',
  '280', '290', '294', '300', '302', '306', '310', '312', '314', ...REINTEGRATIONS, ...DEDUCTIONS, '344', '345', '346', '347', '348', '352', '354', '356', '360', '370', '372', '380', '997', '998', '999']);
export const CODES_COL2 = new Set(['314', '342', '350', '354', '360', '372', '997']);

/** euros (entier) arrondis : demi-euro loin de zéro (choix écrit : la notice 2033-NOT-SD demande des montants arrondis à l'euro sans fixer le sens du demi-euro) */
export const arrondiEuro = (/** @type {number} */ c) => (c < 0 ? -1 : 1) * Math.floor((Math.abs(c) + 50) / 100);
const somme = (/** @type {Record<string, number>} */ o, /** @type {string[]} */ ks) => ks.reduce((t, k) => t + (o[k] || 0), 0);
const MONTANT = /^\(?-?\d{1,3}(?: \d{3})*\)?$/;
const valeur = (/** @type {string} */ t) => { const n = Number(t.replace(/[() ]/g, '')); return /^\(.*\)$/.test(t) ? -n : n; };

/**
 * Cases de l'exercice N lues sur la page 2033-B (texte -layout). → { cases: { code: euros }, vides: string[], illisibles: string[], erreur? }
 * @param {string} texte
 */
export function lireCases2033B(texte) {
  const lignes = String(texte || '').split('\n');
  if (!lignes.some((l) => /2033-B-SD/.test(l))) return { cases: {}, vides: [], illisibles: [], erreur: 'page 2033-B introuvable' };
  const hn = lignes.map((l) => l.indexOf('Exercice N clos')).find((i) => i >= 0), hn1 = lignes.map((l) => l.indexOf('Exercice N-1 clos')).find((i) => i >= 0);
  if (hn === undefined || hn1 === undefined || hn1 <= hn) return { cases: {}, vides: [], illisibles: [], erreur: 'en-têtes des colonnes N et N-1 introuvables' };
  // champs séparés par deux espaces au moins (mise en page en colonnes)
  const champs = lignes.map((l) => [...l.matchAll(/\S+(?: \S+)*/g)].map((m) => ({ t: m[0], d: /** @type {number} */ (m.index), f: /** @type {number} */ (m.index) + m[0].length })));
  // bord droit de la colonne N lu sur la page : fin la plus fréquente des nombres entre les deux en-têtes (nombres alignés à droite ;
  // les parenthèses d'un négatif décalent la fin de deux caractères au plus)
  /** @type {Map<number, number>} */ const fins = new Map();
  for (const ch of champs) for (const c of ch) if (MONTANT.test(c.t) && c.f > hn && c.f <= hn1) fins.set(c.f, (fins.get(c.f) || 0) + 1);
  const E = [...fins].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? hn1;
  const enN = (/** @type {{ f: number }} */ c) => Math.abs(c.f - E) <= 2;
  /** @type {Record<string, number>} */ const cases = {};
  /** @type {Set<string>} */ const vus = new Set(), illisibles = new Set();
  for (const ch of champs) {
    /** @type {{ code: string, col2: boolean, montants: { v: number, n: boolean }[] }[]} */ const codes = [];
    for (const c of ch) {
      // nombre de la colonne N (aligné sur son bord droit) ou d'une colonne à droite de l'en-tête N
      if (MONTANT.test(c.t) && (enN(c) || (c.d >= hn && !(CODES_COL2.has(c.t))))) { if (codes.length) codes[codes.length - 1].montants.push({ v: valeur(c.t), n: enN(c) }); continue; }
      // champ au bord de la colonne N qui n'est pas un nombre lisible (deux nombres collés, signe inconnu) : la case est illisible
      if (enN(c) && /\d/.test(c.t) && codes.length && !codes[codes.length - 1].col2) { codes[codes.length - 1].montants.push({ v: NaN, n: true }, { v: NaN, n: true }); continue; }
      // case imprimée dans la 2e colonne de l'exercice N (déficit, déductions) : jamais au bord droit de la colonne N
      if (c.d >= hn && CODES_COL2.has(c.t)) { codes.push({ code: c.t, col2: true, montants: [] }); continue; }
      const fin = c.t.match(/(?:^|[^\d\s]\s?|\s)(\d{3})$/);
      if (fin && CODES_2033B.has(fin[1]) && c.f < hn) codes.push({ code: fin[1], col2: false, montants: [] });
    }
    for (const x of codes) {
      vus.add(x.code);
      const n = x.col2 ? x.montants.slice(0, 1) : x.montants.filter((m) => m.n);
      if (n.length > 1) illisibles.add(x.code);
      else cases[x.code] = n.length ? n[0].v : 0;
    }
  }
  // contrôles des totaux lus (chaque case est arrondie : tolérance d'un demi-euro par composante, arrondie à l'euro supérieur)
  const tol = (/** @type {number} */ k) => Math.ceil(k / 2);
  const ctl = (/** @type {string} */ k, /** @type {number} */ attendu, /** @type {number} */ n) => { if (k in cases && Math.abs(cases[k] - attendu) > tol(n)) illisibles.add(k); };
  ctl('232', somme(cases, PRODUITS), PRODUITS.length);
  ctl('264', somme(cases, CHARGES), CHARGES.length);
  ctl('270', (cases['232'] || 0) - (cases['264'] || 0), 2);
  ctl('310', (cases['232'] || 0) + somme(cases, ['280', '290']) - (cases['264'] || 0) - somme(cases, ['294', '300', '306']), 6);
  ctl('312', Math.max(0, cases['310'] || 0), 1); ctl('314', Math.max(0, -(cases['310'] || 0)), 1);
  const fisc = (cases['310'] || 0) + somme(cases, REINTEGRATIONS) - somme(cases, DEDUCTIONS);
  ctl('352', Math.max(0, fisc), 8); ctl('354', Math.max(0, -fisc), 8);
  for (const k of illisibles) delete cases[k];
  const vides = [...vus].filter((k) => cases[k] === 0).sort();
  return { cases, vides, illisibles: [...illisibles].sort() };
}

const pire = (/** @type {string[]} */ ss) => ORDRE_STATUTS.find((s) => ss.includes(s)) || 'prouvee';
// lot A22a (action 22) : case sans aucun compte au FEC : son 0 ne vient que du cabinet (règles 4 et 5 de REFERENCE.md)
const ZERO_CABINET = { cause: '0 lu au FEC du cabinet seulement (aucun compte de cette case n’a d’écriture dans l’exercice) : aucune source indépendante (relevés, pièces, papiers du gérant) ne dit 0' };

/**
 * @param {{ an: number, fec: any[], ecarts: any, verdicts: { ligne: string, verdict: string, montant_ocr?: boolean, biens?: (string|null)[], pieces?: string[] }[], lignes: any[], pieces: any[], acceptes: { source: string, statut: string }[],
 *   juge: { texte: string, fichier: string, sha256: string, accuse?: string|null, plus_recentes?: string[] } | null, biensQuotePart?: string[], journauxOuverture?: string[], regles: any[],
 *   sources?: Record<string, { prouvee: boolean, raison: string }>,
 *   fiscal?: { ard: number|null, regime: string|null, reintegrer: number|null, deduire: number|null } | null,
 *   prets?: { prets: any[], tableaux: any[], lus: Record<string, any>, quotesParts: Record<string, any>, regles?: any[] } | null }} e
 * prets (lot A-4) : entrées du contrôle des intérêts par prêt (api/_compta_liasse_juge.js › pretsPourLiasse) ; absent = 661 à prouver
 * fiscal (lot 29) : ard = stock d'amortissements non déduits au début (ligne H de l'état 39 C de l'an dernier, lu sur la plaquette
 * N-1, euros) ; regime = régime d'imposition lu sur l'accusé de dépôt ; reintegrer / deduire = totalisations lues sur les annexes
 * « Divers à réintégrer / à déduire » du juge (null = non lues).
 */
export function liasse2033B({ an, fec, ecarts, verdicts, lignes, pieces, acceptes, juge, biensQuotePart = [], journauxOuverture = [], regles, sources = {}, fiscal: fis = null, prets = null }) {
  const aDe = (/** @type {string} */ d) => String(d || '').startsWith(`${an}-`), ouv = new Set(journauxOuverture);
  // comptes du FEC de l'exercice (à-nouveaux exclus), au format de classer
  /** @type {Record<string, { debit: number, credit: number, lib: string }>} */ const comptes = {};
  for (const l of fec || []) {
    if (!l || !aDe(l.date) || ouv.has(l.journal) || !/^[67]/.test(String(l.compte)) || !Number.isInteger(l.debit) || !Number.isInteger(l.credit)) continue;
    const c = comptes[l.compte] || (comptes[l.compte] = { debit: 0, credit: 0, lib: String(l.libelle_compte || '') });
    c.debit += l.debit; c.credit += l.credit;
  }
  const cl = classer(comptes, regles, (n) => /^[67]/.test(n));
  // preuve par compte
  const verdictDe = new Map((verdicts || []).map((v) => [v.ligne, v]));
  const bienLigne = new Map((lignes || []).map((l) => [l.id, l.bien || null])), bienPiece = new Map((pieces || []).map((p) => [p.cle, p.bien || null]));
  const qp = new Set(biensQuotePart);
  const sourcesAProuver = new Set((acceptes || []).filter((x) => x && x.statut === 'a-prouver').map((x) => x.source));
  const parCompte = new Map(((ecarts && ecarts.comptes) || []).map((/** @type {any} */ x) => [x.compte, x]));
  // lot A-4 : intérêts d'emprunt (661) jugés avec leur prêt : tableau d'amortissement contre les écritures attribuées au prêt
  const interets = prets ? controleInterets({ an, ...prets, fec, banque: lignes || null }) : null; // lot A-19b : lignes de banque (échéances débitées)
  const pretDe = new Map(interets ? interets.prets.flatMap((/** @type {any} */ x) => x.ecritures.map((/** @type {string} */ c) => [c, x])) : []);
  /** @type {Map<string, { statuts: string[], causes: any[], nonProuve: number }>} */ const preuve = new Map();
  const ajout = (/** @type {string} */ c, /** @type {string} */ statut, /** @type {any} */ cause, /** @type {number} */ montant) => {
    const p = preuve.get(c) || { statuts: [], causes: [], nonProuve: 0 }; preuve.set(c, p);
    p.statuts.push(statut); if (statut !== 'prouvee') { p.causes.push({ ...cause, statut, montant }); p.nonProuve += montant; }
  };
  for (const c of Object.keys(comptes)) {
    const solde = comptes[c].debit - comptes[c].credit;
    let couvert = 0;
    const pc = parCompte.get(c);
    if (pc) {
      for (const r of pc.rapprochees || []) {
        couvert += r.montant;
        const vo = verdictDe.get(r.ligne), v = vo && vo.verdict;
        // lot A26c : bien de la ligne ET biens de ses pièces (verdict.biens, pièces reliées) ; montant de la pièce vérifié sur son texte
        const bienQp = [bienLigne.get(r.ligne), ...(vo && Array.isArray(vo.biens) ? vo.biens : []), ...(vo && Array.isArray(vo.pieces) ? vo.pieces.map((/** @type {string} */ p) => bienPiece.get(p)) : [])].find((b) => b != null && qp.has(b));
        if (v !== 'reliee') ajout(c, 'a-prouver', { ligne: r.ligne, cause: `ligne de banque rapprochée sans pièce reliée (verdict ${v || 'absent'})` }, r.montant);
        else if (!vo || !verdictVerifie(vo)) ajout(c, 'a-prouver', { ligne: r.ligne, cause: 'pièce reliée, montant de la pièce non vérifié sur son texte (lu par OCR seulement, ou contrôle absent)' }, r.montant);
        // lot A26d : la quote-part répartit les CHARGES d'un local mixte (CGI art. 39-1) ; un produit encaissé entre en entier (CGI art. 38-1)
        else if (bienQp && !/^7/.test(c)) ajout(c, 'a-prouver', { ligne: r.ligne, cause: `quote-part du bien ${bienQp} non prouvée` }, r.montant);
      }
      for (const x of pc.pieces || []) {
        couvert += x.montant;
        if (qp.has(bienPiece.get(x.piece))) ajout(c, 'a-prouver', { piece: x.piece, cause: `quote-part du bien ${bienPiece.get(x.piece)} non prouvée` }, x.montant);
      }
      // écritures annulées entre elles (passée puis annulée) : somme nulle, comptée dans « egal » sans ligne ; un autre reste = non expliqué
      const reste = pc.egal - (pc.rapprochees || []).reduce((t, /** @type {any} */ r) => t + r.montant, 0) - (pc.pieces || []).reduce((t, /** @type {any} */ x) => t + x.montant, 0);
      if (reste !== 0) ajout(c, 'a-prouver', { cause: 'rapprochement sans ligne ni pièce gardée (ecarts-4)' }, reste);
      couvert += reste;
    }
    for (const x of ((ecarts && ecarts.ecarts) || []).filter((/** @type {any} */ y) => y.compte === c && y.sens === 'fec')) {
      couvert += x.montant;
      const cause = { ecriture: x.cle, libelle: x.libelle, cause: x.cause };
      const pr = x.statut === 'autre-etape' ? pretDe.get(x.cle) : null;
      if (pr) ajout(c, pr.statut, { ...cause, pret: pr.pret, cause: `prêt ${pr.pret} : ${pr.cause}` }, pr.statut === 'prouvee' ? 0 : x.montant);
      else if (x.statut === 'autre-etape') {
        if (/^(28|68)/.test(c)) ajout(c, 'lu-cabinet', cause, x.montant);
        // source de l'étape 3 : jeu actif complet et égal au FEC de ses comptes (sources), sans écart « a-prouver » inscrit ; chaque
        // écriture du FEC est prise par une seule source (ecarts.js › source) : deux sources d'un même bien ne s'additionnent jamais
        else if (x.source && !sourcesAProuver.has(x.source) && sources[x.source] && sources[x.source].prouvee === true) ajout(c, 'prouvee', cause, 0);
        else ajout(c, 'a-prouver', { ...cause, cause: !x.source ? x.cause : sourcesAProuver.has(x.source) ? `source ${x.source} : écart(s) « à prouver » inscrits (compta/ecarts-acceptes.json)`
          : `source ${x.source} : ${(sources[x.source] && sources[x.source].raison) || 'jeu de la source absent'}` }, x.montant);
      } else ajout(c, x.statut === 'a-prouver' ? 'a-prouver' : x.statut, cause, x.montant);
    }
    // lignes de banque classées sur ce compte sans écriture du cabinet : le compte n'est pas prouvé en entier
    for (const x of ((ecarts && ecarts.ecarts) || []).filter((/** @type {any} */ y) => y.compte === c && y.sens === 'banque')) ajout(c, 'a-prouver', { ligne: x.cle, libelle: x.libelle, cause: x.cause }, 0);
    if (couvert !== solde) ajout(c, 'a-prouver', { cause: 'somme des écritures du cabinet non expliquée par les rapprochements et les écarts' }, solde - couvert);
  }
  /** @type {{ cases: Record<string, number>, vides: string[], illisibles: string[], erreur?: string }} */ const jugeLu = juge && juge.texte ? lireCases2033B(juge.texte) : { cases: {}, vides: [], illisibles: [], erreur: 'plaquette déposée pas encore lue par le robot' };
  /** @type {Record<string, number>} */ const C = { ...cl.centimes };
  /** @type {Record<string, number>} */ const P = {};
  for (const [k, ds] of Object.entries(cl.details)) P[k] = /** @type {any[]} */ (ds).reduce((t, d) => t + d.montant - (preuve.get(d.num) || { nonProuve: 0 }).nonProuve * (d.montant === comptes[d.num].debit - comptes[d.num].credit ? 1 : -1), 0);
  /** @type {Record<string, string[]>} */ const st = {};
  /** @type {Record<string, any[]>} */ const causes = {};
  for (const [k, ds] of Object.entries(cl.details)) {
    st[k] = /** @type {any[]} */ (ds).map((d) => pire((preuve.get(d.num) || { statuts: ['prouvee'] }).statuts));
    causes[k] = /** @type {any[]} */ (ds).flatMap((d) => (preuve.get(d.num) || { causes: [] }).causes.map((x) => ({ compte: d.num, ...x })));
  }
  const tot = (/** @type {string} */ k, /** @type {string[]} */ plus, /** @type {string[]} */ moins) => {
    C[k] = somme(C, plus) - somme(C, moins); P[k] = somme(P, plus) - somme(P, moins); st[k] = [...plus, ...moins].map((x) => pire(st[x] || ['lu-cabinet'])); causes[k] = []; // lot A22a : composante sans compte au FEC = 0 du cabinet seul
  };
  // compte du FEC qu'aucune règle ne classe : les totaux ne peuvent pas être comparés
  const nonClasse = cl.nonClasses.length ? ['correspondance-a-verifier'] : [];
  tot('232', PRODUITS, []); tot('264', CHARGES, []); tot('270', ['232'], ['264']); tot('310', ['232', '280', '290'], ['264', '294', '300', '306']);
  // partie fiscale (CGI art. 39 C, II) : dotation de l'exercice (case 254) déductible dans la limite du résultat avant amortissements ;
  // le stock des amortissements non déduits des exercices passés (ard, état 39 C de l'an dernier) s'impute ensuite (G de l'état 39 C)
  const ardC = fis && Number.isFinite(fis.ard) ? Math.round(/** @type {number} */ (fis.ard) * 100) : null;
  const impot = Object.entries(comptes).filter(([n]) => /^69[5-8]/.test(n)).reduce((t, [, c]) => t + c.debit - c.credit, 0);
  /** @type {Record<string, { g: number, ard: number|null }>} */ const g39 = {};
  const fiscal = (/** @type {Record<string, number>} */ X, /** @type {string} */ nom) => {
    const A = X['254'] || 0, avant = (X['310'] || 0) + A, f = fiscalite(avant, A, 0, ardC || 0);
    const deduit = -/** @type {any} */ (f.etapes[0]).montant || 0, g = -/** @type {any} */ (f.etapes[1]).montant || 0;
    g39[nom] = { g, ard: ardC };
    X['312'] = Math.max(0, X['310'] || 0); X['314'] = Math.max(0, -(X['310'] || 0)); X['318'] = A - deduit;
    for (const k of ['316', '322', '330', '342']) X[k] = 0;
    X['324'] = impot; X['350'] = g;
    const r = (X['310'] || 0) + somme(X, REINTEGRATIONS) - somme(X, DEDUCTIONS); X['352'] = Math.max(0, r); X['354'] = Math.max(0, -r);
    // régime IR : les déficits antérieurs s'imputent sur le revenu global ou les BIC non professionnels du foyer (CGI art. 156,
    // I-1° ter ; 2042 C PRO), jamais sur la liasse : 360 = 0
    X['360'] = 0; X['370'] = X['352'] - X['360']; X['372'] = X['354'];
  };
  for (const k of ['232', '264', '270', '310']) st[k].push(...nonClasse);
  fiscal(C, 'fec'); fiscal(P, 'prouve');
  const s310 = pire(st['310']), s254 = pire(st['254'] || ['lu-cabinet']), depasse = (C['310'] || 0) > 0;
  const ardStatut = ardC === null ? 'a-prouver' : 'lu-cabinet';
  const annexe = (/** @type {number|null|undefined} */ t) => (t === null || t === undefined ? 'illisible' : t === 0 ? 'lu-cabinet' : 'a-prouver');
  for (const k of ['312', '314']) { st[k] = [s310]; causes[k] = []; }
  // 318 ne dépend du stock de l'an dernier que si le résultat avant amortissements dépasse la dotation
  st['318'] = [s310, s254, ...(depasse ? [ardStatut] : [])];
  causes['318'] = depasse && ardC === null ? [{ cause: 'stock d’amortissements non déduits de l’an dernier (état 39 C N-1) non lu' }] : [];
  for (const k of ['316', '322', '330']) { st[k] = [annexe(fis && fis.reintegrer)]; causes[k] = [{ cause: fis && fis.reintegrer ? 'annexe « Divers à réintégrer » du juge non vide : source de chaque ligne à fournir' : 'aucune réintégration lue (annexe « Divers à réintégrer » du juge)' }]; }
  st['342'] = [annexe(fis && fis.deduire)]; causes['342'] = [{ cause: 'déductions lues sur l’annexe « Divers à déduire » du juge' }];
  st['324'] = [impot ? 'a-prouver' : 'lu-cabinet']; causes['324'] = [{ cause: 'impôt sur les bénéfices (comptes 695 à 698 du FEC), réintégré (notice 2033-NOT-SD)' }];
  // imputation des amortissements différés (G de l'état 39 C) : déduite ; case non tranchée par une source lue dans ce lot
  const gC = g39.fec.g;
  st['350'] = gC > 0 ? ['a-prouver'] : [s310, s254, ardStatut, annexe(fis && fis.deduire)];
  causes['350'] = gC > 0 ? [{ cause: 'imputation des amortissements non déduits des exercices passés (G de l’état 39 C) : case de la 2033-B à confirmer sur l’annexe « Divers à déduire »' }] : [];
  for (const k of ['352', '354']) { st[k] = [s310, ...['316', '318', '322', '324', '330', '342', '350'].map((x) => pire(st[x]))]; causes[k] = []; }
  const reg = fis && fis.regime;
  st['360'] = [reg === 'IR' ? 'lu-cabinet' : 'a-prouver']; // régime déclaré par le cabinet, recopié sur l'accusé : jamais une preuve
  causes['360'] = [{ cause: reg === 'IR' ? 'régime IR lu sur l’accusé de dépôt : déficits antérieurs imputés hors liasse (CGI art. 156, I-1° ter)' : 'régime d’imposition non lu sur un accusé de dépôt' }];
  for (const k of ['370', '372']) { st[k] = [pire(st['352']), pire(st['354']), pire(st['360'])]; causes[k] = []; }
  // cases sans écriture tenue ici (exonérations, zones, plus-values à long terme, report) : rien n'est calculé, le juge doit être vide
  for (const k of [...CODES_2033B].filter((x) => x >= '316' && !(x in st))) { st[k] = ['lu-cabinet']; causes[k] = [{ cause: 'aucune écriture tenue pour cette case : le juge doit la laisser vide' }]; }
  const codes = [...new Set([...Object.keys(C), ...Object.keys(jugeLu.cases), ...jugeLu.illisibles, ...Object.keys(st)])].filter((k) => CODES_2033B.has(k)).sort();
  const cases = codes.map((k) => {
    const cab = k in C ? arrondiEuro(C[k]) : 0, j = k in jugeLu.cases ? jugeLu.cases[k] : null;
    const s = [...(st[k] || ['lu-cabinet'])]; // lot A22a : case sans compte au FEC = 0 du cabinet seul, jamais « prouvee »
    if (jugeLu.erreur || jugeLu.illisibles.includes(k)) s.push('illisible');
    else if (j === null) s.push('illisible');
    else if (juge && ((juge.plus_recentes || []).length || !juge.accuse)) s.push('juge-a-verifier');
    else if (j !== cab) s.push('correspondance-a-verifier');
    const statut = pire(s), c = causes[k] || (k in st ? [] : [ZERO_CABINET]);
    const det = k === '294' ? { tableau_centimes: interets ? interets.tableau_centimes : null, prets: interets ? interets.prets : [] } : {};
    return { formulaire: '2033-B', case: k, cabinet: cab, juge: j, prouve_centimes: P[k] ?? 0, fec_centimes: C[k] ?? 0, statut, causes: c.slice(0, 30), nb_causes: c.length, ...det };
  });
  /** @type {Record<string, number>} */ const compte = Object.fromEntries(ORDRE_STATUTS.map((s) => [s, 0]));
  for (const x of cases) compte[x.statut]++;
  return { version: VERSION_LIASSE, an, juge: juge ? { fichier: juge.fichier, sha256: juge.sha256, depot: juge.accuse ? `accusé de dépôt lu : ${juge.accuse}` : 'à vérifier : aucun accusé de dépôt de cette version lu', ...(jugeLu.erreur ? { erreur: jugeLu.erreur } : {}), plus_recentes: juge.plus_recentes || [], vides: jugeLu.vides, illisibles: jugeLu.illisibles } : null,
    non_classes: cl.nonClasses.map((x) => x.num), cases, compte, hors_lot: HORS_LOT_LIASSE,
    // lot 29 : éléments de l'état 39 C (euros) calculés avec la 2033-B
    etat39c: { b: ardC === null ? null : arrondiEuro(ardC), c: arrondiEuro(C['318'] || 0), g: arrondiEuro(gC), statut_b: ardStatut, statut_c: pire(st['318']), statut_g: pire(st['350']) } };
}
