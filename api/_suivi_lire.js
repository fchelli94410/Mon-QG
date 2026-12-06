// Tableau d'avancement (SUI1, 06/12/2026) : lecture des documents de méthode, sans rien écrire en dur.
//  - Exigences : docs/MATRICE-EXIGENCES.md (colonne « État » = état Code).
//  - 10 étapes : tableau « La méthode » de docs/PROMPT-CADRAGE-COMPTA.md (nom, livrable) et registre docs/DECISIONS.md
//    (« étape N fermée » = validée, « étape N … ouverte » = en cours, avec la date et le numéro de la décision).
import { readFileSync } from 'node:fs';

// Chemins écrits en entier : l'outil de mise en ligne Vercel voit ainsi chaque fichier et l'embarque.
const DOCS = {
  matrice: () => readFileSync(new URL('../docs/MATRICE-EXIGENCES.md', import.meta.url), 'utf8'),
  methode: () => readFileSync(new URL('../docs/PROMPT-CADRAGE-COMPTA.md', import.meta.url), 'utf8'),
  decisions: () => readFileSync(new URL('../docs/DECISIONS.md', import.meta.url), 'utf8')
};

/** Textes des documents ; un document illisible vaut null (l'écran le dit). @returns {{ matrice: string|null, methode: string|null, decisions: string|null }} */
export function lireDocuments() {
  const lu = (f) => {
    try {
      return f();
    } catch {
      return null;
    }
  };
  return { matrice: lu(DOCS.matrice), methode: lu(DOCS.methode), decisions: lu(DOCS.decisions) };
}

/** Lignes d'un tableau Markdown : cellules nettoyées, en-tête et séparateur exclus par le filtre donné. */
const cellules = (ligne) => ligne.split('|').slice(1, -1).map((c) => c.trim());

/**
 * Exigences de la matrice.
 * @param {string} texte contenu de docs/MATRICE-EXIGENCES.md
 * @returns {{ id: string, exigence: string, code: string, tests: string[], prio: string }[]}
 */
export function lireMatrice(texte) {
  return String(texte || '').split('\n')
    .filter((l) => /^\| [A-Z]+\d+ \|/.test(l))
    .map(cellules)
    .map((c) => ({
      id: c[0],
      exigence: c[1],
      code: c[2],
      tests: (c[3] || '').split(',').map((x) => x.trim()).filter(Boolean),
      prio: c[6] || ''
    }));
}

/**
 * Les étapes de la méthode (nom et livrable), lues dans le tableau qui suit le titre « La méthode ».
 * @param {string} texte contenu de docs/PROMPT-CADRAGE-COMPTA.md
 * @returns {{ n: number, nom: string, livrable: string, valideQuand: string }[]}
 */
export function lireMethode(texte) {
  const t = String(texte || '');
  const debut = t.search(/^## .*La méthode/m);
  if (debut < 0) return [];
  const section = t.slice(debut).split(/\n## /)[0];
  return section.split('\n')
    .filter((l) => /^\| \d+ \|/.test(l))
    .map(cellules)
    .map((c) => ({ n: Number(c[0]), nom: c[1], livrable: c[2], valideQuand: c[3] || '' }));
}

/**
 * Ce que le registre des décisions dit de chaque étape.
 * @param {string} texte contenu de docs/DECISIONS.md
 * @returns {Map<number, { fermee?: { le: string, decision: string }, ouverte?: { le: string, decision: string } }>}
 */
export function lireDecisionsEtapes(texte) {
  const parEtape = new Map();
  for (const l of String(texte || '').split('\n')) {
    if (!/^\| D\d+ \|/.test(l)) continue;
    const [decision, le, contenu] = cellules(l);
    for (const m of contenu.matchAll(/étape (\d+)(?: \([^)]*\))? (fermée|ouverte)/gi)) {
      const n = Number(m[1]), e = parEtape.get(n) || {};
      const cle = m[2].toLowerCase() === 'fermée' ? 'fermee' : 'ouverte';
      if (!e[cle] || versIso(le) > versIso(e[cle].le)) e[cle] = { le, decision };
      parEtape.set(n, e);
    }
  }
  return parEtape;
}

/** « 05/12/2026 » → « 2026-12-05 » (pour comparer deux dates du registre). */
export const versIso = (d) => String(d || '').split('/').reverse().join('-');

/**
 * État de chaque étape : « validée » (fermée par une décision), « en cours » (ouverte, pas fermée), « à faire ».
 * @param {string} methode @param {string} decisions
 */
export function etapes(methode, decisions) {
  const dec = lireDecisionsEtapes(decisions);
  return lireMethode(methode).map((e) => {
    const d = dec.get(e.n) || {};
    if (d.fermee) return { ...e, etat: 'validée', le: d.fermee.le, decision: d.fermee.decision };
    if (d.ouverte) return { ...e, etat: 'en cours', le: d.ouverte.le, decision: d.ouverte.decision };
    return { ...e, etat: 'à faire', le: null, decision: null };
  });
}
