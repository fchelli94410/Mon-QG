// Feuille de contrôle (05/12/2026, lot 2 de l'étape 6, exigences FC1 et FC2 ; docs/SPECIFICATIONS-COMPTA.md § 3).
// Une ligne par case à saisir sur impots.gouv, dans l'ordre de l'écran de saisie (config/efi.json) : numéro officiel, mots simples,
// montant en euros, pièce source, contrôles qui touchent la case, montant de l'an dernier. Empreinte de la version (sha256 de toutes
// les lignes) ; « Je signe » refusé si un contrôle bloquant est rouge (FCR2) ; un chiffre changé après la signature l'annule (FCR4).
// Règles pures, sans réseau (tests/feuille.test.js). Le calcul (liasse) est en centimes ; la feuille montre des euros arrondis.
import { createHash } from 'node:crypto';
import { ecartNotable } from './_ecart_n1.js'; // 06/12 (DC4) : seuil N/N-1 unique (config/commun.json › seuilsEcartN1)
import { imprimesLus } from './_config.js'; // lot imprimes-81-8 : statuts des imprimés officiels, lecture protégée

// Lot imprimes-81-8 : imprimés officiels pas encore relus. Les revenus de l'année an se déclarent sur les imprimés du millésime an + 1 :
// une feuille de l'année an n'est signable que si chacun de ses formulaires est « paru, relu » dans la liste de parution de
// config/imprimes-<an>.json (nom traduit par correspondance_feuilles.noms, jamais par ressemblance) ; millésime non listé : bloque ;
// année avant le premier millésime listé : rien (api/_config.js › imprimesLus).
const DIT_REFUS = /accès refusé|(^|[^\d])403([^\d]|$)/i;
/** Statut affiché d'un imprimé de la liste de parution ; null si le statut n'est pas écrit. Rien n'est deviné : « pas encore paru » ou
 * « paru, accès refusé » seulement si la raison lue le dit en toutes lettres. @param {any} x */
export function libelleParution(x) {
  const s = x && typeof x.statut === 'string' ? x.statut.trim() : '', r = x && typeof x.raison === 'string' ? x.raison : '';
  if (!s) return null;
  if (!s.startsWith('en attente')) return s;
  if (/pas encore paru/i.test(r)) return 'pas encore paru';
  if (/(^|[^\p{L}])paru([^\p{L}]|$)/iu.test(r) && DIT_REFUS.test(r)) return 'paru, accès refusé';
  return DIT_REFUS.test(r) ? 'parution inconnue (accès refusé)' : 'parution inconnue';
}
const raisonLue = (/** @type {any} */ x) => (x && typeof x.raison === 'string' && x.raison.trim() ? x.raison : 'raison non écrite');
const quand = (/** @type {any} */ d) => (typeof d === 'string' && d.trim() ? `(contrôlé le ${d.trim()})` : '(date du contrôle non écrite)');
/** « <nom> : parution <N> : <statut> : <raison> (contrôlé le <date>) », ou null si « paru, relu ». @param {string} nom @param {any} x @param {number} m millésime lu */
function texteParution(nom, x, m) {
  if (!x) return `${nom} : parution ${m + 1} : absent de la liste de parution`;
  const l = libelleParution(x);
  return l === 'paru, relu' ? null : `${nom} : parution ${m + 1} : ${l || 'statut non écrit'} : ${raisonLue(x)} ${quand(x.date)}`;
}
const LUE_SANS_PDF = 'liste lue deux fois, non recomptée sur le PDF'; // lot imprimes-81-10 : statut fermé de statuts_81
const RECOMPTEE = 'liste recomptée sur le PDF de la notice'; // lot imprimes-81-12 : statut fermé de statuts_81
/** Liste recomptée bien formée : source, raison, date et empreinte écrites, chaque case avec son libellé et sa partie, nombre = cases aux codes tous différents, rien à relire, codes hors notice expliqués et jamais
 * aussi dans les cases. @param {any} x */
function recompteeJuste(x) {
  const ob = (/** @type {any} */ o) => !!o && typeof o === 'object' && !Array.isArray(o);
  if (!Array.isArray(x.cases) || !x.cases.length || !Array.isArray(x.a_relire) || x.a_relire.length || !ob(x.ecarts) || Object.keys(x.ecarts).length || !ob(x.hors_notice)) return false;
  const dit = (/** @type {any} */ t) => typeof t === 'string' && !!t.trim();
  if (![x.source, x.raison, x.controle_le].every(dit) || !x.cases.every((/** @type {any} */ c) => c && dit(c.code) && dit(c.libelle) && dit(c.partie))) return false;
  const codes = new Set(x.cases.map((/** @type {any} */ c) => c.code));
  return /^[a-p]{64}$/.test(x.empreintePdf || '') && x.nombre === x.cases.length && codes.size === x.nombre
    && Object.entries(x.hors_notice).every(([c, r]) => !codes.has(c) && typeof r === 'string' && r.trim().length > 20);
}
/** « <nom> : liste <millésime> non écrite, <statut> : <raison> (contrôlé le <date>) » pour une entrée de statuts_81 ; « liste <millésime>
 * lue : N lues pareil deux fois, K à relire : … » si l'entrée (ou celle de meme_imprime) porte ce statut ET des cases : point rouge. Liste recomptée sur
 * son PDF et bien formée : null, plus rien à relire (comme la 2044) ; mal formée : point rouge « non écrite ». */
function texte81(/** @type {string} */ nom, /** @type {any} */ st, /** @type {number} */ m) {
  const x = Object.hasOwn(st, nom) ? st[nom] : null;
  if (!x) return null;
  const s = typeof x.statut === 'string' && x.statut.trim() ? x.statut.trim() : 'statut non écrit', fin = `${raisonLue(x)} ${quand(x.controle_le)}`;
  if (s === RECOMPTEE) return recompteeJuste(x) ? null : `${nom} : liste ${m} non écrite, recomptage incomplet dans la config : ${fin}`;
  if (s !== LUE_SANS_PDF) return `${nom} : liste ${m} non écrite, ${s} : ${fin}`;
  const l = !x.meme_imprime ? x : Object.hasOwn(st, x.meme_imprime) ? st[x.meme_imprime] : null;
  if (!l || l.statut !== LUE_SANS_PDF || !Array.isArray(l.cases) || !l.cases.length || !Array.isArray(l.a_relire)) return `${nom} : liste ${m} non écrite, cases absentes de la config : ${fin}`;
  return `${nom} : liste ${m} lue : ${l.cases.length} lues pareil deux fois, ${l.a_relire.length + Object.keys(l.ecarts || {}).length} à relire : ${fin}`;
}
/** État d'un autre millésime passé par erreur : traité comme absent (bloque). @param {any} I @param {number} an */
export const etatDeLAnnee = (I, an) => {
  const autre = I && ((typeof I.millesime === 'number' && I.millesime !== an) || (I.avant && !(an < I.premier)));
  return autre ? { erreur: 'absente', texte: `statuts des imprimés absents de la config (état d'une autre année donné pour les revenus ${an})` } : I;
};
const panneImprimes = (/** @type {any} */ I) => (I && (I.erreur || I.hors) && I.texte ? I.texte : 'statuts des imprimés absents de la config');
/** Points de l'écran perso (textes, tous rouges) ; null : rien à montrer pour l'année, ou état non fourni (undefined, anciens essais).
 * La vraie route (api/_perso.js › etatPerso) le fournit toujours (imprimesLus). null fourni = config absente. @param {any} I état de l'année an */
export function imprimesDuFoyer(I) {
  if (I === undefined || (I && I.avant)) return null;
  if (!I || I.erreur || I.hors) return [panneImprimes(I)];
  return I.foyer.flatMap((/** @type {string} */ n) => [texte81(n, I.statuts_81, I.millesime), texteParution(n, I.parution[n], I.millesime)]).filter(Boolean);
}
/** Raisons qui bloquent une feuille dont les formulaires sont donnés. @param {any} I état de l'année (imprimesLus) @param {string[]} formulaires */
export function raisonsImprimes(I, formulaires) {
  if (I && I.avant) return [];
  if (!I || I.erreur || I.hors) return [panneImprimes(I)];
  const N = I.millesime + 1, t = I.correspondance || {}, liste = I.parution;
  return [...new Set(formulaires)].flatMap((f) => {
    const n = Object.hasOwn(t, f) ? t[f] : null;
    if (typeof n !== 'string' || !Object.hasOwn(liste, n)) return [`imprimé ${N} non trouvé dans la liste : ${f}`];
    const x = texteParution(n, liste[n], I.millesime);
    return x ? [`imprimé ${N} non relu : ${x}`] : [];
  });
}

const valeurDe = (obj, chemin) => {
  if (Array.isArray(chemin)) return chemin.reduce((s, c) => { const neg = c.startsWith('-'); const v = valeurDe(obj, neg ? c.slice(1) : c); return v == null || s == null ? null : s + (neg ? -v : v); }, 0);
  let v = obj;
  for (const k of String(chemin).split('.')) { if (v == null) return null; v = v[k]; }
  return typeof v === 'number' ? v : null;
};
/** Valeur telle qu'écrite dans le calcul (texte compris) : une valeur illisible ne doit pas passer pour absente. */
const valeurBrute = (/** @type {any} */ obj, /** @type {string} */ chemin) => String(chemin).split('.').reduce((/** @type {any} */ v, k) => (v == null ? null : v[k]), obj);
const vide = (/** @type {any} */ v) => v == null || v === 0 || v === false || v === '';
/** Lot imprimes-81-11 : case vue sur la déclaration en ligne jusqu'à une année seulement (config/efi.json › jusqu_aux_revenus). */
const passee = (/** @type {any} */ x, /** @type {number} */ an) => Number.isInteger(x.jusqu_aux_revenus) && an > x.jusqu_aux_revenus;
const eurosDeCentimes = (c) => (c == null ? null : Math.round(c / 100));
const echappe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Chemins des cases calculées par une liasse LMNP (b, a.cases, c, d, d2031, d2042) : pour vérifier qu'aucune ne manque à efi.json. */
export function casesCalculees(l) {
  const out = [];
  const num = (o, pre) => Object.keys(o || {}).forEach((k) => { if (typeof o[k] === 'number') out.push(`${pre}.${k}`); });
  num(l.b, 'b');
  if (l.a && l.a.cases) num(l.a.cases, 'a.cases');
  if (l.c) ['brutDebut', 'augmentations', 'brutFin', 'amortDebut', 'dotations', 'amortFin'].forEach((k) => { if (typeof l.c[k] === 'number') out.push(`c.${k}`); });
  if (l.d) Object.keys(l.d).filter((k) => /^\d+$/.test(k)).forEach((k) => out.push(`d.${k}`));
  if (l.d2031) num(l.d2031, 'd2031');
  if (l.d2042) Object.keys(l.d2042).filter((k) => k !== 'deficitsPasses').forEach((k) => out.push(`d2042.${k}`));
  return out;
}
/** Chemins des cases calculées par une liasse IS (api/_liasse_is.js) : a.cases, b.cases, c, d, d2065, d2572. */
export function casesCalculeesIS(l) {
  const out = [];
  const num = (o, pre) => Object.keys(o || {}).forEach((k) => { if (typeof o[k] === 'number') out.push(`${pre}.${k}`); });
  num(l.a && l.a.cases, 'a.cases'); num(l.b && l.b.cases, 'b.cases'); num(l.c, 'c'); num(l.d, 'd'); num(l.d2065, 'd2065');
  ['impot', 'reductionsImputees', 'acomptes', 'solde'].forEach((k) => { if (l.d2572 && typeof l.d2572[k] === 'number') out.push(`d2572.${k}`); });
  return out;
}

/**
 * @param {{ id: string, declaration: string, lignes: any[], totaux?: any[], unite?: string, masquerZeros?: boolean }} efi ordre de saisie (config/efi.json › lmnp)
 * @param {any} calc calcul de la déclaration (liasse, en centimes), avec ses contrôles [{ libelle, ok }]
 * @param {{ an: number, sources: Record<string, { nom: string, lien?: string }[]>, n1?: any, maintenant?: string, imprimes?: any }} o imprimes : état de l'année lu (api/_config.js › imprimesLus), remplacé par les essais
 */
export function construireFeuille(efi, calc, { an, sources = {}, n1 = null, maintenant = new Date().toISOString(), imprimes = imprimesLus(an) }) {
  // 05/12 (FC1 sociétés) : la liasse IS est déjà en euros (efi.unite) ; ses cases à zéro ne sont pas à saisir (efi.masquerZeros)
  const euros = efi.unite === 'euros' ? (c) => (c == null ? null : Math.round(c)) : eurosDeCentimes, cent = efi.unite === 'euros' ? 100 : 1;
  const controles = (calc.controles || []).map((c) => ({ nom: c.libelle || c.nom, ok: !!c.ok, ...(c.case ? { case: c.case, formulaire: c.formulaire } : {}) }));
  // 06/12 (DC4) : un contrôle qui porte sa case (écart N/N-1) ne marque que la ligne de cette case
  const touche = (c, x) => (c.case ? c.case === x.case && (!c.formulaire || c.formulaire === x.formulaire)
    : c.nom.includes(x.formulaire) || (/^\w+$/.test(x.case) && new RegExp(`(^|[^\\w])${echappe(x.case)}([^\\w]|$)`).test(c.nom)));
  // lot imprimes-81-11 : après sa dernière année, une case n'est plus proposée ; une valeur (même illisible) reste montrée et bloque
  const horsAnnee = efi.lignes.filter((/** @type {any} */ x) => passee(x, an) && !vide(valeurBrute(calc, x.valeur)));
  const lignes = efi.lignes.filter((x) => (passee(x, an) ? horsAnnee.includes(x) : !efi.masquerZeros || valeurDe(calc, x.valeur) || (n1 && valeurDe(n1, x.valeur)))).map((x, i) => {
    const c = valeurDe(calc, x.valeur), avant = n1 ? valeurDe(n1, x.valeur) : null;
    const ecart = c != null && avant != null && ecartNotable((c * cent) / 100, (avant * cent) / 100);
    return { n: i + 1, formulaire: x.formulaire, case: x.case, clair: x.clair, montant: euros(c), sources: sources[x.source] || [], controles: controles.filter((k) => touche(k, x)), n1: euros(avant), ecartN1: !!ecart };
  });
  const sansSource = lignes.filter((x) => !x.sources.length).map((x) => ({ n: x.n, formulaire: x.formulaire, case: x.case }));
  const rouges = controles.filter((c) => !c.ok);
  const totaux = (efi.totaux || []).map((t) => ({ nom: t.nom, montant: euros(valeurDe(calc, t.valeur)) }));
  const imp = raisonsImprimes(etatDeLAnnee(imprimes, an), efi.lignes.map((/** @type {any} */ x) => x.formulaire)); // lot imprimes-81-8 : imprimé non relu = bloque
  const empreinte = createHash('sha256').update(JSON.stringify({ d: efi.id, an, l: lignes.map((x) => [x.formulaire, x.case, x.montant]) })).digest('hex');
  return {
    declaration: efi.id, titre: efi.declaration, an, version: maintenant, empreinte, lignes, totaux,
    existe: sansSource.length === 0, sansSource, // FCR1 : sans pièce pour chaque case, pas de feuille
    signable: sansSource.length === 0 && rouges.length === 0 && imp.length === 0 && horsAnnee.length === 0, // FCR2 ; lots imprimes-81-8 et 81-11
    raisons: [...(sansSource.length ? [`${sansSource.length} case(s) sans pièce source`] : []), ...rouges.map((c) => `contrôle rouge : ${c.nom}`),
      ...horsAnnee.map((/** @type {any} */ x) => `case ${x.case} remplie, mais vue seulement jusqu'à la déclaration des revenus ${x.jusqu_aux_revenus} : à revoir`), ...imp]
  };
}

/** FCR3 : « Je signe » → qui, quand, empreinte. Refusé si la feuille n'est pas signable. */
export function signer(feuille, { qui, quand }) {
  if (!feuille.signable) throw new Error('signature refusée : ' + feuille.raisons.join(' ; '));
  return { declaration: feuille.declaration, an: feuille.an, qui, quand, empreinte: feuille.empreinte };
}

/** FCR4 : la signature vaut pour la version signée seulement. */
export function etatSignature(feuille, signature) {
  if (!signature) return 'non signée';
  return signature.empreinte === feuille.empreinte && signature.an === feuille.an && signature.declaration === feuille.declaration ? 'signée' : 'à resigner';
}
