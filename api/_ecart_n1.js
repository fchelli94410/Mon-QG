// Contrôle d'écart N / N-1 (06/12/2026, DC4, demandé par Franck : bloquer une erreur imprévue).
// Générique (FCI, Chelsy, LMNP, toute année) : chaque poste de l'année N est comparé au même poste de N-1. Un écart notable
// (seuil unique de config/commun.json › seuilsEcartN1, le même que la feuille de contrôle), un poste nouveau ou disparu = alerte,
// sauf s'il a sa raison écrite dans config/commun.json › ecartsExpliques (même poste, même année N, écart réel entre 0,8 et 1,25 fois l'écrit).
// Second niveau non bloquant (« à vérifier ») : plus de 1 000 € OU plus de 20 % (seuilsEcartN1.verifier).
// Bloquant : le compte de résultat (2033-B), sauf l'impôt (306). Le bilan (2033-A) et l'impôt : points « à vérifier », non bloquants
// (un report à nouveau, un résultat ou une dette fiscale bougent normalement d'une année à l'autre).
// Attrape ce qu'aucun contrôle de calcul ne voit : une charge saisie deux fois, une recette oubliée, un compte nouveau.
// Règles pures, sans réseau (tests/ecart-n1.test.js). Montants en euros.
import { classer } from './_liasse_is.js';
import { LIASSE_IS, COMMUN } from './_config.js';
import { siLu } from './_prive.js';

/** @type {{ pourcent: number, euros: number, verifier: { pourcent: number, euros: number } }} */
export const SEUILS = /** @type {any} */ (COMMUN).seuilsEcartN1;
const EXPLICATIONS = siLu(() => /** @type {any} */ (COMMUN).ecartsExpliques || []);

/** Seuil unique (contrôle des liasses et feuille de contrôle) : écart d'au moins « euros » € ET de plus de « pourcent » (nouveau ou disparu : les euros seuls). */
export function ecartNotable(n, n1, seuils = SEUILS) {
  const e = Math.abs((n || 0) - (n1 || 0));
  return e >= seuils.euros && (!n1 || e / Math.abs(n1) > seuils.pourcent);
}
/** Second niveau, non bloquant (« à vérifier ») : plus de « verifier.euros » € OU plus de « verifier.pourcent ». */
export function ecartAVerifier(n, n1, seuils = SEUILS) {
  const e = Math.abs((n || 0) - (n1 || 0)), v = seuils.verifier;
  return e > 0 && (e > v.euros || !n1 || e / Math.abs(n1) > v.pourcent);
}

// Une explication vaut pour un écart si même poste (apostrophes confondues), même année, raison écrite, même signe et écart réel
// entre 0,8 et 1,25 fois le montant écrit (centimes) : « travaux 600 € » ne couvre pas 60 000 €, et une charge saisie deux fois
// (écart réel = 2 fois l'écrit) n'est pas couverte.
export function explicationValable(e, poste, an, ecartCentimes) {
  if (!e || norm(e.libelle) !== norm(poste) || (an != null && e.an !== an) || !String(e.cause || '').trim() || !Number.isInteger(e.ecart) || !e.ecart) return false;
  if (Math.sign(e.ecart) !== Math.sign(ecartCentimes)) return false;
  const r = Math.abs(ecartCentimes) / Math.abs(e.ecart);
  return r >= 0.8 && r <= 1.25;
}

// Noms en clair des cases 2033 comparées (les autres gardent leur seul numéro)
const NOMS = {
  210: 'ventes de marchandises', 214: 'production vendue (biens)', 218: 'production vendue (services, loyers)', 222: 'production stockée', 224: 'production immobilisée',
  226: 'subventions d’exploitation', 230: 'autres produits', 234: 'achats de marchandises', 236: 'variation de stock (marchandises)', 238: 'achats de matières',
  240: 'variation de stock (matières)', 242: 'autres charges externes', 244: 'impôts et taxes', 250: 'salaires', 252: 'charges sociales', 254: 'dotations aux amortissements',
  256: 'dotations aux provisions', 262: 'autres charges', 280: 'produits financiers', 290: 'produits exceptionnels', 294: 'charges financières', 300: 'charges exceptionnelles',
  306: 'impôt sur les bénéfices', '010': 'fonds commercial', '014': 'autres immobilisations incorporelles', '028': 'immobilisations corporelles', '040': 'immobilisations financières',
  '050': 'stocks de matières', '060': 'marchandises', '064': 'avances et acomptes versés', '068': 'créances clients', '072': 'autres créances', '080': 'valeurs mobilières de placement',
  '084': 'disponibilités', '092': 'charges constatées d’avance', 120: 'capital', 124: 'écarts de réévaluation', 126: 'réserve légale', 130: 'réserves réglementées',
  132: 'autres réserves', 134: 'report à nouveau', 136: 'résultat de l’exercice', 140: 'provisions réglementées', 154: 'provisions pour risques et charges',
  156: 'emprunts et dettes assimilées', 164: 'avances et acomptes reçus', 166: 'fournisseurs', 172: 'autres dettes', 173: 'dettes fiscales et sociales', 174: 'produits constatés d’avance', 175: 'dettes sur immobilisations'
};
const B_POSTES = ['210', '214', '218', '222', '224', '226', '230', '234', '236', '238', '240', '242', '244', '250', '252', '254', '256', '262', '280', '290', '294', '300', '306'];
const B_NON_BLOQUANTS = ['306']; // impôt sur les bénéfices : suit le résultat
const A_ACTIF = ['010', '014', '028', '040', '050', '060', '064', '068', '072', '080', '084', '092'];
const A_PASSIF = ['120', '124', '126', '130', '132', '134', '136', '140', '154', '156', '164', '166', '172', '173', '174', '175'];
export const CASES_LMNP = ['218', '242', '244', '254', '294']; // cases du 2033-B que le registre LMNP sait remplir
const nom = (f, c) => `${f} ${c}${NOMS[c] ? ` (${NOMS[c]})` : ''}`;
const norm = (s) => String(s || '').replace(/[’‘ʼ`]/g, '\'').replace(/\s+/g, ' ').trim().toLowerCase();
const anneeParis = () => Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric' }).format(new Date()));

/** Liste [{ libelle, montant }] ou objet { libelle: montant } → { libelle: total } (deux lignes au même libellé s'additionnent). */
function totaux(postes) {
  const out = {};
  const liste = Array.isArray(postes) ? postes.map((p) => [p && (p.libelle ?? p.poste), p && p.montant]) : Object.entries(postes || {});
  for (const [lib, m] of liste) {
    if (lib == null || typeof m !== 'number' || !Number.isFinite(m)) continue;
    out[String(lib)] = (out[String(lib)] || 0) + m;
  }
  return out;
}

/**
 * Compare les postes de N à ceux de N-1. Rend les alertes non expliquées : { poste, n, n1, ecart, pct, type }.
 * type = 'ecart' (écart notable), 'nouveau' (absent ou nul en N-1), 'disparu' (absent ou nul en N).
 * Explication (config/commun.json › ecartsExpliques, explicationValable) : même poste, même année N, raison écrite, même signe et
 * écart réel entre 0,8 et 1,25 fois le montant écrit. niveau 'a_verifier' : second seuil, non bloquant (ecartAVerifier).
 * @param {Record<string, number> | Array<{ libelle?: string, poste?: string, montant: number }>} postesN
 * @param {Record<string, number> | Array<{ libelle?: string, poste?: string, montant: number }>} postesN1
 * @param {Array<{ libelle: string, an?: number, ecart?: number, cause: string }>} [explications]
 * @param {{ an?: number, seuils?: typeof SEUILS, niveau?: 'bloquant' | 'a_verifier' }} [o]
 */
export function comparerAnnees(postesN, postesN1, explications = EXPLICATIONS, { an, seuils = SEUILS, niveau = 'bloquant' } = {}) {
  const N = totaux(postesN), N1 = totaux(postesN1);
  const alertes = [];
  for (const poste of [...new Set([...Object.keys(N), ...Object.keys(N1)])].sort()) {
    const n = Math.round((N[poste] || 0) * 100) / 100, n1 = Math.round((N1[poste] || 0) * 100) / 100;
    if (!(niveau === 'a_verifier' ? ecartAVerifier(n, n1, seuils) : ecartNotable(n, n1, seuils))) continue;
    const ecart = Math.round((n - n1) * 100) / 100;
    if ((explications || []).some((e) => explicationValable(e, poste, an, Math.round(ecart * 100)))) continue;
    alertes.push({ poste, n, n1, ecart, pct: n1 ? Math.round((ecart / Math.abs(n1)) * 1000) / 10 : null, type: !n1 ? 'nouveau' : !n ? 'disparu' : 'ecart' });
  }
  return alertes;
}

/** Phrase simple d'une alerte (pour l'écran et la feuille de contrôle). */
export function phraseAlerte(a) {
  const e = (x) => `${Math.round(x).toLocaleString('fr-FR')} €`;
  if (a.type === 'nouveau') return `Écart N/N-1 : ${a.poste} nouveau (${e(a.n)}, rien l’an dernier)`;
  if (a.type === 'disparu') return `Écart N/N-1 : ${a.poste} disparu (${e(a.n1)} l’an dernier, rien cette année)`;
  return `Écart N/N-1 : ${a.poste} ${e(a.n)} contre ${e(a.n1)} l’an dernier (${a.pct > 0 ? '+' : ''}${a.pct} %)`;
}

/** Alertes → contrôles bloquants (format des liasses), avec la case touchée (la feuille ne marque que cette ligne). */
export function controlesEcartN1(alertes) {
  return alertes.map((a) => {
    const m = /(2033-[AB]) (\d{3})/.exec(a.poste);
    return { nom: phraseAlerte(a), libelle: phraseAlerte(a), ok: false, bloquant: true, code: 'ecart_n1', ...(m ? { formulaire: m[1], case: m[2] } : {}),
      detail: `sans explication écrite : vérifier (poste doublé, oublié, mal classé ?) ou écrire la raison dans config/commun.json › ecartsExpliques (libellé « ${a.poste} », année, écart ${Math.round(a.ecart * 100)} centimes, cause)` };
  });
}

/** Postes d'une liasse IS (cases en euros). bloquants : 2033-B sauf 306 ; sinon : 306, 2033-A actif net et passif. @returns {Record<string, number>} */
export function postesLiasseIS(r, prefixe = '', { bloquants = true } = {}) {
  /** @type {Record<string, number>} */ const out = {};
  const B = (r && r.b && r.b.cases) || {}, net = (r && r.a && r.a.net) || {}, A = (r && r.a && r.a.cases) || {};
  for (const c of B_POSTES) if (B[c] && B_NON_BLOQUANTS.includes(c) !== bloquants) out[prefixe + nom('2033-B', c)] = B[c];
  if (bloquants) return out;
  for (const c of A_ACTIF) if (net[c]) out[prefixe + nom('2033-A', c)] = net[c];
  for (const c of A_PASSIF) if (A[c]) out[prefixe + nom('2033-A', c)] = A[c];
  return out;
}

/** Postes du compte de résultat d'une liasse LMNP (lignes b en centimes) → euros, seulement les cases du registre. @returns {Record<string, number>} */
export function postesLiasseLMNP(b, prefixe = '') {
  /** @type {Record<string, number>} */ const out = {};
  for (const c of CASES_LMNP) if (b && typeof b[c] === 'number' && b[c]) out[prefixe + nom('2033-B', c)] = b[c] / 100;
  return out;
}

/** Postes du compte de résultat lus dans un FEC (parseFEC) : comptes 6 et 7 classés dans les cases 2033-B. @returns {Record<string, number>} */
export function postesResultatFEC(fec, prefixe = '', cases = B_POSTES) {
  /** @type {Record<string, number>} */ const out = {};
  if (!fec || !fec.comptes) return out;
  const res = classer(fec.comptes, /** @type {any} */ (LIASSE_IS).resultat, (n) => /^[67]/.test(n));
  for (const c of cases) if (res.centimes[c]) out[prefixe + nom('2033-B', c)] = res.centimes[c] / 100;
  return out;
}

/**
 * Sociétés à l'IS : liasse N (r) comparée à la liasse N-1 (avant, null si absente). Rend r complété : contrôles rouges (2033-B),
 * points « à vérifier » (bilan, impôt), ou un point qui dit pourquoi rien n'est comparé.
 * @param {any} r @param {any} avant @param {number} an
 * @param {{ entite?: string, explications?: any[], raisonN1?: string | null }} [o] raisonN1 : pourquoi le FEC N-1 n'a pas été lu
 */
export function ecartN1Societe(r, avant, an, { entite = '', explications = EXPLICATIONS, raisonN1 = null } = {}) {
  if (!r || !r.a) return r;
  if (r.provisoire) return { ...r, points: [...(r.points || []), { titre: `Comparaison avec ${an - 1} à la clôture`, detail: `Année ${an} en cours : les écarts N/N-1 seront contrôlés quand l’année sera finie.` }] };
  const pre = entite ? `${entite} — ` : '';
  const nonLu = raisonN1 ? [{ titre: `FEC ${an - 1} non lu (${raisonN1})`, detail: avant ? `Comparaison N/N-1 faite avec la balance ${an - 1} de la configuration.` : 'Les écarts N/N-1 (poste doublé, oublié, nouveau) ne sont pas contrôlés cette fois.' }] : [];
  const postesN1 = avant ? postesLiasseIS(avant, pre) : {};
  if (!Object.keys(postesN1).length) {
    const raison = nonLu.length ? nonLu : [{ titre: `Comparaison avec ${an - 1} impossible`, detail: avant ? `Liasse ${an - 1} sans compte de résultat.` : `Ni FEC ni balance ${an - 1} : les écarts N/N-1 (poste doublé, oublié, nouveau) ne sont pas contrôlés cette fois.` }];
    return { ...r, points: [...(r.points || []), ...raison] };
  }
  const alertes = comparerAnnees(postesLiasseIS(r, pre), postesN1, explications, { an });
  const deja = new Set(alertes.map((a) => a.poste)), verif = { an, niveau: /** @type {'a_verifier'} */ ('a_verifier') };
  const aVerifier = [...comparerAnnees(postesLiasseIS(r, pre), postesN1, explications, verif).filter((a) => !deja.has(a.poste)),
    ...comparerAnnees(postesLiasseIS(r, pre, { bloquants: false }), postesLiasseIS(avant, pre, { bloquants: false }), explications, verif)];
  return { ...r, ecartsN1: alertes, ecartsN1AVerifier: aVerifier,
    controles: [...(r.controles || []), ...controlesEcartN1(alertes), ...(alertes.length ? [] : [{ nom: 'Écarts N/N-1 du compte de résultat : aucun sans explication', ok: true }])],
    points: [...(r.points || []), ...nonLu, ...aVerifier.map((a) => ({ titre: 'À vérifier (non bloquant)', detail: phraseAlerte(a) }))] };
}

/**
 * LMNP : compte de résultat de la liasse (cases 218, 242, 244, 254, 294) comparé au FEC N-1. Ajoute à la liasse les contrôles
 * rouges et les points (cases du FEC N-1 que le registre ne remplit pas, N-1 manquant, année en cours) ; rend les anomalies
 * { code, detail } pour l'autocontrôle. FEC N-1 sans aucune recette (aucun compte 7 : FEC partiel) = pas comparable.
 * @param {any} liasse @param {any} fecPrec @param {number} an
 * @param {{ explications?: any[], raisonN1?: string | null, enCours?: boolean }} [o]
 */
export function ecartN1LMNP(liasse, fecPrec, an, { explications = EXPLICATIONS, raisonN1 = null, enCours = an >= anneeParis() } = {}) {
  if (!liasse) return [];
  if (enCours) { liasse.points.push(`Comparaison avec ${an - 1} à la clôture : année ${an} en cours, les écarts N/N-1 seront contrôlés quand l'année sera finie.`); return []; }
  const recettes = Object.entries((fecPrec && fecPrec.comptes) || {}).some(([n, c]) => n.startsWith('7') && c.credit !== c.debit);
  if (!recettes) {
    liasse.points.push(`Comparaison avec ${an - 1} impossible (${raisonN1 ? `FEC ${an - 1} non lu : ${raisonN1}` : `FEC ${an - 1} absent ou sans recette`}) : les écarts N/N-1 (poste doublé, oublié, nouveau) ne sont pas contrôlés cette fois.`);
    return [];
  }
  const pN = postesLiasseLMNP(liasse.b, 'LMNP — '), pN1 = postesResultatFEC(fecPrec, 'LMNP — ', CASES_LMNP);
  const alertes = comparerAnnees(pN, pN1, explications, { an }), deja = new Set(alertes.map((a) => a.poste));
  for (const a of comparerAnnees(pN, pN1, explications, { an, niveau: 'a_verifier' })) if (!deja.has(a.poste)) liasse.points.push(`À vérifier (non bloquant) : ${phraseAlerte(a)}`);
  const autres = postesResultatFEC(fecPrec, 'LMNP — ', B_POSTES.filter((c) => !CASES_LMNP.includes(c)));
  for (const [p, m] of Object.entries(autres)) liasse.points.push(`À vérifier (non bloquant) : ${p} = ${Math.round(m).toLocaleString('fr-FR')} € en ${an - 1} (FEC), case que le registre ne remplit pas.`);
  liasse.controles.push(...controlesEcartN1(alertes).map((c) => ({ libelle: c.libelle, ok: false, formulaire: c.formulaire, case: c.case })));
  return alertes.map((a) => ({ code: 'ecart_n1', detail: phraseAlerte(a) }));
}
