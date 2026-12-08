// V5 fin (07/12/2026) : échéanciers et contrats LMNP LUS pour le pointage bancaire (robots/pointage.mjs › pointer, option echeanciers).
// Une mensualité (eau, énergie, assurance) n'est justifiée que par SON échéance, lue dans le texte de l'échéancier ou du contrat,
// au centime (api/_rapprochement.js › lireEcheancier, echeanceExacte). Ici : choisir les papiers à lire (contrat, échéancier,
// mensualisation d'après leur nom : papierCouvrant ; les plus récents d'abord, années an et an - 1), les lire (lire(f) : { texte }),
// garder ceux où une échéance, une mensualité ou un nombre de fois est lu. Un papier non lu, illisible ou sans échéance n'est pas
// gardé : ses prélèvements restent des questions, jamais verts.
// Relecture du 07/12 (M3) : budget = min(15 s, temps restant de la requête sur 60 s depuis son début) ; 3 lectures à la fois au
// plus ; lecture par défaut (lireTexteEcheancier) : PDF à texte seulement, sans OCR, 6 premières pages au plus (F-4).
import { papierCouvrant, lireEcheancier, dateDuNom } from './_rapprochement.js';

export const BUDGET_MS = 15000, LIMITE_REQUETE_MS = 60000, MARGE_MS = 5000, EN_MEME_TEMPS = 3, PAGES_MAX = 6;

/** Budget de lecture : min(15 s, ce qui reste de la requête de 60 s, moins une marge pour répondre). */
export const budgetLecture = (debut = Date.now(), maintenant = Date.now()) => Math.max(0, Math.min(BUDGET_MS, LIMITE_REQUETE_MS - MARGE_MS - (maintenant - debut)));

/**
 * Lecture d'un échéancier sur OneDrive : PDF à texte seulement (unpdf, gratuit et rapide), JAMAIS d'OCR ; texte complet (pas
 * coupé à 4 000 caractères) ; papier d'un locataire refusé ; fichier trop gros refusé avant téléchargement.
 * @param {string} at @param {{ id: string, nom: string, dossier?: string }} f
 */
export async function lireTexteEcheancier(at, f) {
  if (!/\.pdf$/i.test(String(f.nom || ''))) return null;
  const { estLocataire } = await import('./_locataires.js');
  if (estLocataire({ nom: f.nom, dossier: f.dossier || '' })) return null;
  const { telechargerParId } = await import('./_pieces.js');
  const { contenu } = await telechargerParId(at, f);
  const texte = await textePDFPages(contenu);
  return texte ? { texte_complet: texte } : null;
}

/**
 * Relecture du 07/12 (F-4) : texte d'un PDF, PAGES_MAX premières pages au plus (un échéancier tient en 1 ou 2 pages ; un contrat
 * de 80 pages n'est pas lu en entier) ; une page sans vrai texte (scan) = null (pas d'OCR) ; lignes gardées (fin de ligne du PDF).
 * @param {Buffer|Uint8Array} buf @param {number} [max]
 * @returns {Promise<string|null>}
 */
export async function textePDFPages(buf, max = PAGES_MAX) {
  try {
    const { getDocumentProxy } = await import('unpdf'), { texteVrai } = await import('./_pj.js');
    const doc = await getDocumentProxy(new Uint8Array(buf));
    const pages = [];
    for (let i = 1; i <= Math.min(doc.numPages, max); i++) {
      const { items } = await (await doc.getPage(i)).getTextContent();
      const t = items.map((x) => ('str' in x ? x.str + (x.hasEOL ? '\n' : '') : '')).join('').replace(/[ \t]+/g, ' ').trim();
      if (!texteVrai(t)) return null;
      pages.push(t);
    }
    return pages.length ? pages.join('\n') : null;
  } catch { return null; }
}

/**
 * @param {{ nom: string, dossier?: string }[]} fichiers @param {(f: any) => string} chemin chemin du papier tel que le pointage le voit
 * @param {(f: any) => Promise<any>} lire @param {{ an?: number, max?: number, ms?: number, debut?: number }} [o]
 * @returns {Promise<{ echeanciers: Record<string, { echeances: any[], mensualite: number|null, nombre: number|null }>, lus: number, nonLus: string[] }>}
 */
export async function echeanciersLus(fichiers, chemin, lire, { an = new Date().getFullYear(), max = 12, ms = undefined, debut = Date.now() } = {}) {
  const budget = Math.min(ms ?? BUDGET_MS, budgetLecture(debut));
  const annee = (f) => Number(String(dateDuNom(`${f.dossier || ''}/${f.nom}`).date || '').slice(0, 4)) || 0;
  const cibles = (fichiers || []).filter((f) => f && papierCouvrant(f.nom) && annee(f) >= an - 1 && annee(f) <= an + 1)
    .sort((a, b) => annee(b) - annee(a)).slice(0, max);
  const echeanciers = {};
  let fini = false, suivant = 0;
  const ouvrier = async () => {
    while (!fini && suivant < cibles.length) {
      const f = cibles[suivant++];
      try {
        const lu = await lire(f);
        if (fini) return; // budget dépassé : rien d'ajouté après la réponse
        const e = lireEcheancier(String((lu && (lu.texte_complet || lu.texte)) || ''));
        if (e.echeances.length || e.mensualite || e.nombre || e.nombreDe) echeanciers[chemin(f)] = e;
      } catch { /* non lu : aucune échéance, les prélèvements restent des questions */ }
    }
  };
  const travail = Promise.all(Array.from({ length: Math.min(EN_MEME_TEMPS, cibles.length) }, ouvrier));
  let minuterie;
  await Promise.race([travail, new Promise((r) => { minuterie = setTimeout(r, budget); })]);
  clearTimeout(minuterie);
  fini = true;
  const garde = { ...echeanciers };
  return { echeanciers: garde, lus: Object.keys(garde).length, nonLus: cibles.filter((f) => !garde[chemin(f)]).map((f) => f.nom) };
}
