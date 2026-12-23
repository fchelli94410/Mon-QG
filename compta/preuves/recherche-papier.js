// Lot SJ-2b (23/12/2026) : résultat final de la recherche du papier de chaque ligne « pièce » du robot « Classement », pour que
// l'écran « Justificatifs manquants » dise la recherche effectuée. Module partagé par le robot (construire, envoyer) et le serveur
// (contrôler, api/_compta_recherche.js › recherche-papier:<an>). Rien n'est jugé ici : « etat » est le mot du juge des pièces
// (relier.js › jugerPieces : raison « à prouver », ou règle de lien), « complet » et « avec » le résultat de la fouille des mails,
// pièces jointes lues. avec > 0 : montant trouvé, jamais un nombre exact de mails (0 ou 1 après une pièce jointe), et « complet »
// ne compte alors plus. close faux : un mail peut encore arriver dans la fenêtre. Aucun libellé, montant ni nom de document.
import { cleFouille } from './cache-robot.js';

export const VERSION_RECHERCHE = 1;
export const LIBELLE_MAX = 500; // comme base-banque (compta/faits/classement.js) : l'empreinte se refait depuis la base
export const LIGNES_MAX = 5000;
export const CODES = ['schema', 'sauvegarde', 'refuse', 'ecriture', 'muet'];
const SANS_REESSAI = ['schema', 'sauvegarde', 'refuse'];
const ID = /^[^|#]{1,60}\|[0-9a-f]{64}\|\d{1,6}#\d{1,4}$/, SHA = /^[0-9a-f]{64}$/;

/** empreinte d'une ligne, celle que l'écran refait depuis base-banque @param {{ id: string, date: string, montant: number, libelle: string }} a */
export const cleLigne = (a) => cleFouille({ id: a.id, date: a.date, montant: a.montant, libelle: String(a.libelle || '').slice(0, LIBELLE_MAX) });

/**
 * @param {{ attendues: any[], verdicts: { ligne: string, raison?: string, regle?: string }[], mails: Map<string, { complet: boolean, avecMontant: number }>,
 *   dossiersComplets: boolean, pagesBlanches: number, requetes: string, closes: Set<string> }} o closes : lignes à la fenêtre de mails close le jour de la fouille
 */
export function construireRecherche({ attendues, verdicts, mails, dossiersComplets, pagesBlanches, requetes, closes }) {
  const mot = new Map(verdicts.map((x) => [x.ligne, x.raison || x.regle || '']));
  const lignes = attendues.map((a) => {
    const m = mails.get(a.id);
    return { id: a.id, ligne: cleLigne(a), etat: mot.get(a.id) || '', complet: m?.complet === true, close: !!m && closes.has(a.id), avec: m ? m.avecMontant : 0 };
  });
  return { v: VERSION_RECHERCHE, requetes, dossiers: dossiersComplets === true && pagesBlanches === 0, pages_blanches: pagesBlanches > 0, lignes };
}

const exact = (/** @type {any} */ o, /** @type {string[]} */ cles) => !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === cles.length && cles.every((k) => Object.hasOwn(o, k));
/** schéma fermé ; dernière barrière contre une fausse « recherche finie » @param {any} v @param {any} juge config/pieces-juge.json @returns {boolean} */
export function controlerRecherche(v, juge) {
  if (!exact(v, ['v', 'requetes', 'dossiers', 'pages_blanches', 'lignes']) || v.v !== VERSION_RECHERCHE || !Array.isArray(juge?.raisons) || !Array.isArray(juge?.regles)) return false;
  if (typeof v.requetes !== 'string' || !/^[A-Za-z0-9:._-]{1,100}$/.test(v.requetes) || typeof v.dossiers !== 'boolean' || typeof v.pages_blanches !== 'boolean' || (v.dossiers && v.pages_blanches)) return false;
  if (!Array.isArray(v.lignes) || v.lignes.length > LIGNES_MAX) return false;
  const mots = new Set([...juge.raisons, ...juge.regles].map((/** @type {any} */ x) => x.id));
  // le mot du juge et la fouille de la ligne se contredisent : refusé
  const accord = (/** @type {any} */ l) => (l.etat === 'aucune-piece' ? l.complet && l.avec === 0 && v.dossiers
    : l.etat === 'mails-non-finis' || l.etat === 'mails-non-fouilles' ? !l.complet && l.avec === 0 : l.etat !== 'montant-dans-un-mail' || l.avec > 0);
  const ok = (/** @type {any} */ l) => exact(l, ['id', 'ligne', 'etat', 'complet', 'close', 'avec']) && typeof l.id === 'string' && ID.test(l.id) && typeof l.ligne === 'string' && SHA.test(l.ligne)
    && mots.has(l.etat) && typeof l.complet === 'boolean' && typeof l.close === 'boolean' && Number.isInteger(l.avec) && l.avec >= 0 && l.avec <= 1e6 && accord(l);
  return v.lignes.every(ok) && new Set(v.lignes.map((/** @type {any} */ l) => l.id)).size === v.lignes.length;
}

/**
 * Envoi du robot : 3 essais au plus, chacun borné ; jamais d'exception ; code en liste fermée (CODES), jamais le texte du serveur.
 * @param {{ an: number, resultat: any, juge: any, appel: (q: string, corps?: any) => Promise<any>, delais?: { essai?: number, pauses?: number[] } }} o
 * @returns {Promise<{ ok: boolean, code: string | null }>}
 */
export async function envoyerRecherche({ an, resultat, juge, appel, delais = {} }) {
  if (!controlerRecherche(resultat, juge)) return { ok: false, code: 'schema' };
  const pauses = delais.pauses || [3000, 6000];
  let code = 'muet';
  for (let essai = 0; essai <= pauses.length; essai++) {
    if (essai) await new Promise((ok) => setTimeout(ok, pauses[essai - 1]));
    /** @type {any} */ let minuterie;
    const limite = new Promise((ok) => { minuterie = setTimeout(() => ok(null), delais.essai || 60000); });
    const r = /** @type {any} */ (await Promise.race([Promise.resolve().then(() => appel('op=recherchepapier', { an, resultat })).catch(() => null), limite]));
    clearTimeout(minuterie);
    if (r?.ok === true && r.lignes === resultat.lignes.length) return { ok: true, code: null };
    code = r?.ok === false && CODES.includes(r.code) ? r.code : 'muet';
    if (SANS_REESSAI.includes(code)) break;
  }
  return { ok: false, code };
}
