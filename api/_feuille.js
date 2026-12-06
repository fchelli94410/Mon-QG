// Feuille de contrôle (05/12/2026, lot 2 de l'étape 6, exigences FC1 et FC2 ; docs/SPECIFICATIONS-COMPTA.md § 3).
// Une ligne par case à saisir sur impots.gouv, dans l'ordre de l'écran de saisie (config/efi.json) : numéro officiel, mots simples,
// montant en euros, pièce source, contrôles qui touchent la case, montant de l'an dernier. Empreinte de la version (sha256 de toutes
// les lignes) ; « Je signe » refusé si un contrôle bloquant est rouge (FCR2) ; un chiffre changé après la signature l'annule (FCR4).
// Règles pures, sans réseau (tests/feuille.test.js). Le calcul (liasse) est en centimes ; la feuille montre des euros arrondis.
import { createHash } from 'node:crypto';
import { ecartNotable } from './_ecart_n1.js'; // 06/12 (DC4) : seuil N/N-1 unique (config/commun.json › seuilsEcartN1)

const valeurDe = (obj, chemin) => {
  if (Array.isArray(chemin)) return chemin.reduce((s, c) => { const neg = c.startsWith('-'); const v = valeurDe(obj, neg ? c.slice(1) : c); return v == null || s == null ? null : s + (neg ? -v : v); }, 0);
  let v = obj;
  for (const k of String(chemin).split('.')) { if (v == null) return null; v = v[k]; }
  return typeof v === 'number' ? v : null;
};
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
 * @param {{ an: number, sources: Record<string, { nom: string, lien?: string }[]>, n1?: any, maintenant?: string }} o
 */
export function construireFeuille(efi, calc, { an, sources = {}, n1 = null, maintenant = new Date().toISOString() }) {
  // 05/12 (FC1 sociétés) : la liasse IS est déjà en euros (efi.unite) ; ses cases à zéro ne sont pas à saisir (efi.masquerZeros)
  const euros = efi.unite === 'euros' ? (c) => (c == null ? null : Math.round(c)) : eurosDeCentimes, cent = efi.unite === 'euros' ? 100 : 1;
  const controles = (calc.controles || []).map((c) => ({ nom: c.libelle || c.nom, ok: !!c.ok, ...(c.case ? { case: c.case, formulaire: c.formulaire } : {}) }));
  // 06/12 (DC4) : un contrôle qui porte sa case (écart N/N-1) ne marque que la ligne de cette case
  const touche = (c, x) => (c.case ? c.case === x.case && (!c.formulaire || c.formulaire === x.formulaire)
    : c.nom.includes(x.formulaire) || (/^\w+$/.test(x.case) && new RegExp(`(^|[^\\w])${echappe(x.case)}([^\\w]|$)`).test(c.nom)));
  const lignes = efi.lignes.filter((x) => !efi.masquerZeros || valeurDe(calc, x.valeur) || (n1 && valeurDe(n1, x.valeur))).map((x, i) => {
    const c = valeurDe(calc, x.valeur), avant = n1 ? valeurDe(n1, x.valeur) : null;
    const ecart = c != null && avant != null && ecartNotable((c * cent) / 100, (avant * cent) / 100);
    return { n: i + 1, formulaire: x.formulaire, case: x.case, clair: x.clair, montant: euros(c), sources: sources[x.source] || [], controles: controles.filter((k) => touche(k, x)), n1: euros(avant), ecartN1: !!ecart };
  });
  const sansSource = lignes.filter((x) => !x.sources.length).map((x) => ({ n: x.n, formulaire: x.formulaire, case: x.case }));
  const rouges = controles.filter((c) => !c.ok);
  const totaux = (efi.totaux || []).map((t) => ({ nom: t.nom, montant: euros(valeurDe(calc, t.valeur)) }));
  const empreinte = createHash('sha256').update(JSON.stringify({ d: efi.id, an, l: lignes.map((x) => [x.formulaire, x.case, x.montant]) })).digest('hex');
  return {
    declaration: efi.id, titre: efi.declaration, an, version: maintenant, empreinte, lignes, totaux,
    existe: sansSource.length === 0, sansSource, // FCR1 : sans pièce pour chaque case, pas de feuille
    signable: sansSource.length === 0 && rouges.length === 0, // FCR2
    raisons: [...(sansSource.length ? [`${sansSource.length} case(s) sans pièce source`] : []), ...rouges.map((c) => `contrôle rouge : ${c.nom}`)]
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
