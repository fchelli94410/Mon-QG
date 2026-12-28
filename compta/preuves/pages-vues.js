// Lot constat-pages-1 (28/12/2026, docs/lancements/LOT-constat-pages-1.json) : pages qu'un robot n'a pas lues (vierges, ou non lues
// par l'OCR) vues À L'ŒIL par deux agents et rangées en fait « pages-vues » (compta/faits/fait-enregistre.js, clé
// enregistre:lmnp:<an>:pages-vues:<empreinte>). Fonctions pures, sans réseau. Une pièce n'est couverte que page par page :
// chaque numéro rendu par relireParOcr (pagesVierges, pagesNonLues) doit être dans le fait de SA empreinte, et les listes doivent avoir
// la longueur des compteurs (une page non lue sans numéro, nombre de pages inconnu, n'est jamais couverte). Couverte ne veut pas dire
// « texte vérifié » : le texte lu par OCR reste du texte OCR (pieces-classement.mjs garde y.ocr et y.complet de la machine).
import { faitEnregistre, lireCle } from '../faits/fait-enregistre.js';

const numeros = (/** @type {any} */ l) => Array.isArray(l) && l.every((x) => Number.isInteger(x) && x >= 1);

/**
 * @param {any} lec lecture d'un PDF (lecture.mjs › lirePdf) @param {number[] | Set<number> | undefined} pages pages du fait de son empreinte
 * @returns {boolean} vrai seulement si au moins une page était en cause et que toutes sont dans le fait
 */
export function pieceCouverte(lec, pages) {
  if (!lec || typeof lec !== 'object' || !pages) return false;
  const v = Number.isInteger(lec.vierges) ? lec.vierges : 0, n = lec.nonLues;
  if (!Number.isInteger(n) || !numeros(lec.pagesVierges) || !numeros(lec.pagesNonLues)) return false;
  if (lec.pagesVierges.length !== v || lec.pagesNonLues.length !== n || v + n === 0) return false;
  const vues = pages instanceof Set ? pages : new Set(Array.isArray(pages) ? pages : []);
  return [...lec.pagesVierges, ...lec.pagesNonLues].every((p) => vues.has(p));
}

/**
 * Faits « pages-vues » de l'entité lmnp pour l'an, revalidés un par un (faitEnregistre : deux agents, accord, dates, champs).
 * @param {any[]} rangs [{ cle, valeur }] lus en base @param {number} an @param {Date} [maintenant]
 * @returns {{ parEmpreinte: Map<string, number[]>, refuses: number }}
 */
export function pagesVuesDeFaits(rangs, an, maintenant = new Date()) {
  const parEmpreinte = new Map();
  let refuses = 0;
  for (const r of Array.isArray(rangs) ? rangs : []) {
    const k = lireCle(r && r.cle);
    if (!k || k.entite !== 'lmnp' || k.exercice !== an || k.sorte !== 'pages-vues') { refuses++; continue; }
    const f = faitEnregistre([r], 'lmnp', an, 'pages-vues', k.empreinte, maintenant);
    if (f.raison || !f.valeurs || !numeros(f.valeurs.pages)) { refuses++; continue; }
    parEmpreinte.set(k.empreinte, [...f.valeurs.pages]);
  }
  return { parEmpreinte, refuses };
}
