// Lot A58c (action 58) : équipements remplacés pendant l'exercice, jetés sans prix, lus sur la facture reliée à chaque achat immobilisé
// (dépose + élimination écrites sur la même page). Fonction pure, sans IA ni réseau. Règle et raisons : config/fin-lmnp.json › sorties.
// L'ancienne valeur n'est jamais devinée : chaque sortie reste « à prouver » ; aucune écriture, dotation ni case ne change ici.
import { createRequire } from 'node:module';
import { net } from './joindre.js';
import { texteDe } from './charges-avance.js';
import { dateOk } from './ligne-fec.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').sorties;
export const VERSION_SORTIES = CFG.version;
const AVANT = new RegExp(CFG.avant_exclu), OBJET = new RegExp(CFG.objet_exclu), SUITE = new RegExp(CFG.suite_exclue);
/** raison de la liste fermée (test config ↔ code) @param {string} x */
const R = (x) => x;

/** la page écrit-elle la dépose d'un ancien équipement ET son élimination à côté ? @param {any} texte @returns {boolean} */
export function deposeLue(texte) {
  // « déposé » (modèle, marque) n'est pas « dépose » : retiré avant que net() n'enlève les accents
  const t = `${net(typeof texte === 'string' ? texte.normalize('NFC').replace(/d[eé]pos[éÉ]e?s?/gi, ' ') : '')} `;
  const eliminations = [...t.matchAll(new RegExp(CFG.elimination, 'g'))].map((m) => m.index);
  return [...t.matchAll(new RegExp(CFG.depose, 'g'))].some((m) => {
    const fin = m.index + m[0].length, suite = t.slice(fin);
    return !AVANT.test(t.slice(0, m.index)) && !OBJET.test(suite) && !SUITE.test(suite.slice(0, CFG.suite_car))
      && eliminations.some((e) => Math.abs(e - m.index) <= CFG.elimination_car);
  });
}

/**
 * @param {{ an: number, acquisitions: any, pieces: any[] | null, textes: Map<string, any> | null }} e
 *   acquisitions : résultat contrôlé d'acquisitions.js ; pieces : pièces rangées ; textes : texte gardé par empreinte de fichier
 */
export function sortiesRemplacement({ an, acquisitions, pieces, textes }) {
  const ps = Array.isArray(pieces) ? pieces.filter(Boolean) : [];
  const achats = acquisitions.acquisitions.filter((/** @type {any} */ a) => a && a.source === 'fec' && a.montant > 0);
  /** @type {any[]} */ const sorties = [], /** @type {any[]} */ non_juges = [];
  for (const a of achats) {
    const id = { achat: a.cle, bien: a.bien ?? null }, xs = a.piece ? ps.filter((p) => p.cle === a.piece) : [];
    if (xs.length !== 1) { non_juges.push({ ...id, raison: R('facture-non-reliee') }); continue; }
    const p = xs[0];
    if (!dateOk(p.date) || !p.date.startsWith(`${an}-`)) { non_juges.push({ ...id, raison: R('facture-hors-exercice') }); continue; }
    const nb = ps.filter((q) => q.empreinte_fichier && q.empreinte_fichier === p.empreinte_fichier).length;
    const { texte } = texteDe(p, p.empreinte_fichier && textes ? textes.get(String(p.empreinte_fichier)) : null, nb);
    if (texte === null) { non_juges.push({ ...id, raison: R('texte-non-lu') }); continue; }
    if (deposeLue(texte)) sorties.push({ ...id, date: p.date, piece: p.cle, document: 'facture-lue', prix_lu: null, ancienne_valeur: null, statut: 'a-prouver', raison: R('ancienne-valeur-non-identifiee') });
  }
  return { version: VERSION_SORTIES, an, regle: CFG.regle, sorties, non_juges, compteurs: { achats: achats.length, sorties: sorties.length, non_juges: non_juges.length } };
}

/** entrée en panne ou calcul en panne = { erreur }, jamais « aucune sortie » @param {any} e @returns {any} */
export function sortiesSur(e) {
  if (!e.acquisitions || !Array.isArray(e.acquisitions.acquisitions)) return { erreur: 'sorties non calculées : acquisitions absentes ou en panne' };
  if (!e.textes) return { erreur: 'sorties non calculées : textes des pièces non lus' };
  try { return sortiesRemplacement(e); } catch (x) { return { erreur: `sorties en panne : ${String((x && /** @type {any} */ (x).message) || 'sans message').slice(0, 120)}` }; }
}
