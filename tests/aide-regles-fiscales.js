// Aide de tests/regles-fiscales.test.js (action 53, 23/12/2026) : juge la config fiscale et cherche les taux ou seuils restés dans le code.
// Trois recherches, commentaires retirés (tests/aide-code.js) : constante nommée SEUIL, PLAFOND, TAUX, ABATTEMENT, FRANCHISE ou BAREME qui
// vaut un nombre ; valeur de la config (1 000 et plus, en euros ou en centimes) réécrite dans une ligne fiscale ; texte « N % », « N € » ou
// « N ans » près d'un mot fiscal. Limite : un nombre nu sous un nom ordinaire, dans une ligne sans mot fiscal, n'est pas vu.
import { lignesDeCode } from './aide-code.js';
import { sourceOfficielle } from '../scripts/controle-lot.mjs';

/** Clés de config/fiscalite.json qui ne sont pas des règles en vigueur (loiFinances : loi en discussion, suivie par api/_veille.js). */
const PAS_UNE_REGLE = new Set(['version', 'note', 'gels', 'loiFinances']);
export const reglesDe = (/** @type {Record<string, any>} */ fisc) => Object.entries(fisc).filter(([k]) => !PAS_UNE_REGLE.has(k));

/** Date AAAA-MM-JJ qui existe au calendrier. @param {any} d */
const dateReelle = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;

/** Une phrase par défaut de la config. @param {Record<string, any>} fisc @param {Record<string, string>} noms @param {string} aujourdhui */
export function defautsConfig(fisc, noms, aujourdhui) {
  /** @type {string[]} */ const d = [];
  for (const [nom, v] of reglesDe(fisc)) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) { d.push(`${nom} : pas une règle (source, verifieLe, annees attendus)`); continue; }
    if (!sourceOfficielle(v.source)) d.push(`${nom} : source sans texte officiel et article (exemple : « CGI art. 219, I, b » ou un BOI complet)`);
    if (!dateReelle(v.verifieLe)) d.push(`${nom} : verifieLe absente ou impossible (${v.verifieLe})`);
    else if (v.verifieLe > aujourdhui) d.push(`${nom} : verifieLe dans le futur (${v.verifieLe})`);
    const annees = Array.isArray(v.annees) ? v.annees : Object.keys(v.parAnnee || {}).map(Number);
    if (!annees.length || annees.some((/** @type {any} */ a) => !Number.isInteger(a) || a < 2000 || a > 2100)) d.push(`${nom} : annees de revenus absentes ou illisibles`);
    if (!Object.hasOwn(noms, nom)) d.push(`${nom} : nom lisible absent de NOMS_REGLES (api/_veille.js)`);
  }
  return d;
}

/** Valeurs de 1 000 et plus écrites dans les règles, en euros et en centimes. @param {Record<string, any>} fisc @returns {Set<number>} */
export function valeursDe(fisc) {
  const s = new Set();
  const lire = (/** @type {any} */ v, /** @type {string} */ cle) => {
    if (/^annees?$/.test(cle)) return;
    if (typeof v === 'number') { if (v >= 1000) { s.add(v); s.add(v * 100); } } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) lire(x, k);
  };
  for (const [, v] of reglesDe(fisc)) lire(v, '');
  return s;
}

const NOMMEE = /\b[A-Z0-9_]*(?:SEUIL|PLAFOND|TAUX|ABATTEMENT|FRANCHISE|BAREME)[A-Z0-9_]*\s*[:=]\s*-?[\d.]/;
const FISCAL = /imp[ôo]t|\bTVA\b|\bCFE\b|\bIS\b|\bIR\b|\bCSG\b|fiscal|d[ée]ficit|abattement|cotisation|\bLMN?P\b|loueur|m[ée]c[ée]nat|amende|plus-value|acompte|honoraires|recettes|chiffre d.affaires|du capital|taux|forfait|bar[èe]me|seuil|plafond|report|par local/i;
const NOMBRE = /(?<![\w.,#-])\d[\d_ \u00a0\u202f]*(?![\w])/g;
const TEXTE = /(?<![\w.,#-])\d[\d\s\u00a0\u202f]*(?:,\d+)?[\s\u00a0\u202f]*(?:%|€|M€|premiers euros)/g;
const NUITS = /\b\d+\s+nuits\b/g; // limite de la résidence principale seulement (« plus de 30 nuits » = durée d'un séjour, pas une limite fiscale)
const DUREE = /(?:\b\d+|dix|cinq|vingt|trente)\s+ans\b/gi;

/**
 * Taux et seuils écrits dans un fichier de code.
 * @param {string} chemin @param {string} texte @param {Set<number>} valeurs valeursDe(config)
 * @returns {{ chemin: string, ligne: number, motif: string, extrait: string, code: string, ou: number }[]} code : ligne sans commentaire ; ou : place du nombre dans cette ligne
 */
export function seuilsDansCode(chemin, texte, valeurs) {
  /** @type {{ chemin: string, ligne: number, motif: string, extrait: string, code: string, ou: number }[]} */ const out = [];
  lignesDeCode(chemin, texte).forEach((/** @type {string} */ l, /** @type {number} */ i) => {
    const dire = (/** @type {string} */ motif, /** @type {number} */ ou) => out.push({ chemin, ligne: i + 1, motif, extrait: l.slice(Math.max(0, ou - 60), ou + 80).trim(), code: l, ou });
    const pres = (/** @type {number} */ ou, /** @type {RegExp} */ mots) => mots.test(l.slice(Math.max(0, ou - 120), ou + 120));
    const c = NOMMEE.exec(l); if (c) dire('constante', c.index);
    for (const m of l.matchAll(NOMBRE)) if (valeurs.has(Number(m[0].replace(/\D/g, ''))) && pres(m.index, FISCAL)) dire('valeur de la config', m.index);
    for (const m of l.matchAll(TEXTE)) if (!/^0\D*$/.test(m[0]) && pres(m.index, FISCAL)) dire('texte', m.index); // « 0 € » : un résultat, pas un seuil
    for (const m of l.matchAll(NUITS)) if (pres(m.index, /commune|r[ée]sidence principale|limite/i)) dire('texte', m.index);
    for (const m of l.matchAll(DUREE)) if (pres(m.index, /d[ée]ficit|report/i)) dire('durée', m.index);
  });
  return out;
}
