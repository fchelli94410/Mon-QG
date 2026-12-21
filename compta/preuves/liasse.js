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

export const VERSION_LIASSE = 'liasse-1';
// le pire d'abord
export const ORDRE_STATUTS = ['hors-lot', 'illisible', 'juge-a-verifier', 'correspondance-a-verifier', 'controle-different', 'a-prouver', 'lu-cabinet', 'a-corriger', 'explique', 'prouvee'];
export const HORS_LOT_LIASSE = [
  '2033-A (bilan) : à-nouveaux 2024 non reconstruits depuis la banque ; cases du FEC avec contrôles (soldes de banque, tableaux de prêts, sources) au lot suivant',
  '2033-C (immobilisations, amortissements) : tableau du cabinet recalculé au lot 25, immobilisations d’avant 2025 pas encore prouvées par leurs pièces',
  '2033-D à G, 2031 et 2042 C PRO : au lot suivant',
  'version d’origine de la liasse 2025 (déposée le 29/05/2026) : comparaison au lot suivant ; tant qu’aucun accusé de dépôt de la version jugée n’est lu, chaque case est « juge-a-verifier »',
  'corrections fiscales hors FEC (cases 316, 322, 324, 330, 342, 350, 356 à 372), résultat fiscal (352, 354) et 318 quand le résultat avant amortissements dépasse la dotation (stock 39 C 2024 nécessaire) : au lot suivant',
  'état de suivi 39 C : stock de début = état 39 C 2024 (plaquette 2024, tableau à colonnes) à lire au lot suivant ; amortissements non déductibles de l’exercice = case 318 ci-dessous ; répartition par bien absente des liasses déposées',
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

/**
 * @param {{ an: number, fec: any[], ecarts: any, verdicts: { ligne: string, verdict: string }[], lignes: any[], pieces: any[], acceptes: { source: string, statut: string }[],
 *   juge: { texte: string, fichier: string, sha256: string, accuse?: string|null, plus_recentes?: string[] } | null, biensQuotePart?: string[], journauxOuverture?: string[], regles: any[],
 *   sources?: Record<string, { prouvee: boolean, raison: string }> }} e
 */
export function liasse2033B({ an, fec, ecarts, verdicts, lignes, pieces, acceptes, juge, biensQuotePart = [], journauxOuverture = [], regles, sources = {} }) {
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
  const verdictDe = new Map((verdicts || []).map((v) => [v.ligne, v.verdict]));
  const bienLigne = new Map((lignes || []).map((l) => [l.id, l.bien || null])), bienPiece = new Map((pieces || []).map((p) => [p.cle, p.bien || null]));
  const qp = new Set(biensQuotePart);
  const sourcesAProuver = new Set((acceptes || []).filter((x) => x && x.statut === 'a-prouver').map((x) => x.source));
  const parCompte = new Map(((ecarts && ecarts.comptes) || []).map((/** @type {any} */ x) => [x.compte, x]));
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
        const v = verdictDe.get(r.ligne);
        if (v !== 'reliee') ajout(c, 'a-prouver', { ligne: r.ligne, cause: `ligne de banque rapprochée sans pièce reliée (verdict ${v || 'absent'})` }, r.montant);
        else if (qp.has(bienLigne.get(r.ligne))) ajout(c, 'a-prouver', { ligne: r.ligne, cause: `quote-part du bien ${bienLigne.get(r.ligne)} non prouvée` }, r.montant);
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
      if (x.statut === 'autre-etape') {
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
    C[k] = somme(C, plus) - somme(C, moins); P[k] = somme(P, plus) - somme(P, moins); st[k] = [...plus, ...moins].map((x) => pire(st[x] || ['prouvee'])); causes[k] = [];
  };
  // compte du FEC qu'aucune règle ne classe : les totaux ne peuvent pas être comparés
  const nonClasse = cl.nonClasses.length ? ['correspondance-a-verifier'] : [];
  tot('232', PRODUITS, []); tot('264', CHARGES, []); tot('270', ['232'], ['264']); tot('310', ['232', '280', '290'], ['264', '294', '300', '306']);
  // partie fiscale (CGI art. 39 C, II) : dotation de l'exercice (case 254) déductible dans la limite du résultat avant amortissements
  const fiscal = (/** @type {Record<string, number>} */ X) => {
    const A = X['254'] || 0, avant = (X['310'] || 0) + A, f = fiscalite(avant, A, 0, 0);
    const deduit = -/** @type {any} */ (f.etapes[0]).montant || 0;
    X['312'] = Math.max(0, X['310'] || 0); X['314'] = Math.max(0, -(X['310'] || 0)); X['318'] = A - deduit;
    const r = (X['310'] || 0) + X['318']; X['352'] = Math.max(0, r); X['354'] = Math.max(0, -r);
  };
  for (const k of ['232', '264', '270', '310']) st[k].push(...nonClasse);
  fiscal(C); fiscal(P);
  for (const k of ['312', '314', '318']) { st[k] = [pire(st['310']), pire(st['254'] || ['prouvee'])]; causes[k] = []; }
  // 318 sans stock 39 C de l'an dernier : juste seulement si le résultat avant amortissements ne dépasse pas la dotation
  if ((C['310'] || 0) + (C['254'] || 0) > (C['254'] || 0)) st['318'] = ['hors-lot'];
  for (const k of [...CODES_2033B].filter((x) => x >= '316' && x !== '318' && x !== '312' && x !== '314' && x < '997')) { st[k] = ['hors-lot']; causes[k] = []; }
  const codes = [...new Set([...Object.keys(C), ...Object.keys(jugeLu.cases), ...jugeLu.illisibles, ...Object.keys(st)])].filter((k) => CODES_2033B.has(k)).sort();
  const cases = codes.map((k) => {
    const cab = k in C ? arrondiEuro(C[k]) : 0, j = k in jugeLu.cases ? jugeLu.cases[k] : null;
    const s = [...(st[k] || ['prouvee'])];
    if (jugeLu.erreur || jugeLu.illisibles.includes(k)) s.push('illisible');
    else if (j === null) s.push('illisible');
    else if (juge && ((juge.plus_recentes || []).length || !juge.accuse)) s.push('juge-a-verifier');
    else if (j !== cab) s.push('correspondance-a-verifier');
    const statut = pire(s), c = causes[k] || [];
    return { case: k, cabinet: cab, juge: j, prouve_centimes: P[k] ?? 0, fec_centimes: C[k] ?? 0, statut, causes: c.slice(0, 30), nb_causes: c.length };
  });
  /** @type {Record<string, number>} */ const compte = Object.fromEntries(ORDRE_STATUTS.map((s) => [s, 0]));
  for (const x of cases) compte[x.statut]++;
  return { version: VERSION_LIASSE, an, juge: juge ? { fichier: juge.fichier, sha256: juge.sha256, depot: juge.accuse ? `accusé de dépôt lu : ${juge.accuse}` : 'à vérifier : aucun accusé de dépôt de cette version lu', ...(jugeLu.erreur ? { erreur: jugeLu.erreur } : {}), plus_recentes: juge.plus_recentes || [], vides: jugeLu.vides, illisibles: jugeLu.illisibles } : null,
    non_classes: cl.nonClasses.map((x) => x.num), cases, compte, hors_lot: HORS_LOT_LIASSE };
}
