// Lot A25 (22/12/2026, action 25) : ce qui prouve les nuits louées d'un bien sur une année entière. Fonctions pures.
//  - preuveAnnuelle : les séjours lus d'une plateforme sont comparés à la ligne du bien dans le relevé fiscal annuel de cette
//    plateforme (DAC7) ; année prouvée seulement si les nuits ET le nombre de séjours sont égaux, sans séjour douteux ni à cheval sur
//    deux années ; sinon le relevé reste une comparaison (écart dit avec les deux nombres), jamais un total recopié ;
//  - nuitsDirectes : séjours loués sans plateforme, déclarés en config par année (config/lmnp.json › biens[].nuits.directs) : nuits
//    « à prouver », hors du total ; une nuit déjà occupée n'est pas comptée deux fois.
import { ecartJours, jourSuivant } from '../../api/_lmnp_nuits.js';

const nuitsDe = (/** @type {any} */ s, /** @type {number} */ an) => { const l = []; for (let j = s.arrivee; j < s.depart; j = jourSuivant(j)) if (j.startsWith(`${an}-`)) l.push(j); return l; };
/** pièces lues d'une plateforme ; même contenu déposé deux fois = une pièce @param {any[]} pieces @param {string} sorte @param {string} plateforme */
export const piecesDe = (pieces, sorte, plateforme) => pieces.filter((p, i) => p.sorte === sorte && p.plateforme === plateforme && (!p.doc || pieces.findIndex((x) => x.sorte === sorte && x.plateforme === plateforme && x.doc === p.doc) === i));

/**
 * @param {{ an: number, plateforme: string, nom: string, pieces: any[], estDuBien: (reference: string) => boolean, sejours: any[], lus: boolean, doutes: boolean }} e
 *   sejours : réservations du bien sur cette plateforme qui touchent l'année ; lus : les séjours viennent d'une pièce lue en entier ;
 *   doutes : au moins une ligne de cette plateforme n'a pas pu être rattachée ou lue
 * @returns {{ plateforme: string, prouvee: boolean, nuits_lues: number, sejours_lus: number, nuits_relevees: number | null, sejours_releves: number | null, a_fournir?: string, raison?: string | null }}
 */
export function preuveAnnuelle({ an, plateforme, nom, pieces, estDuBien, sejours, lus, doutes }) {
  const annuels = piecesDe(pieces, 'annuel', plateforme);
  const periode = `01/01/${an} - 31/12/${an}`;
  const lignes = annuels.flatMap((p) => p.faits.map((/** @type {[string, any]} */ [, v]) => v)).filter((v) => estDuBien(String(v.reference)) && (!v.periode_imprimee || v.periode_imprimee === periode));
  const surs = sejours.filter((s) => s.etat === 'ok');
  const base = { plateforme, prouvee: false, nuits_lues: surs.reduce((t, s) => t + nuitsDe(s, an).length, 0), sejours_lus: surs.length, nuits_relevees: /** @type {number | null} */ (null), sejours_releves: /** @type {number | null} */ (null) };
  const non = (/** @type {string} */ a_fournir, /** @type {string | null} */ raison = null) => ({ ...base, a_fournir, raison });
  if (annuels.some((p) => p.illisible)) return non(`relevé fiscal annuel ${nom} ${an} : fichier illisible, à redéposer`);
  if (!lignes.length) return non(`relevé fiscal annuel ${nom} ${an} (jours loués par bien) avec une ligne pour ce bien`);
  if (lignes.length > 1) return non(`relevé fiscal annuel ${nom} ${an} : une seule ligne pour ce bien (${lignes.length} lues)`);
  Object.assign(base, { nuits_relevees: lignes[0].champs.nuits, sejours_releves: lignes[0].champs.sejours });
  if (!lus) return non(`réservations ${nom} ${an} du bien : aucune pièce lue en entier`);
  if (doutes || sejours.some((s) => !['ok', 'annulee'].includes(s.etat) || (s.nuitsLues > 0 && s.etat === 'ok' && s.nuitsLues !== ecartJours(s.arrivee, s.depart)))) return non(`réservations ${nom} ${an} : lignes à vérifier, non comparées au relevé annuel`);
  // un départ le 1er janvier suivant est compté par la plateforme dans l'autre année
  const cheval = [...(surs.some((s) => s.arrivee < `${an}-01-01`) ? [an - 1] : []), ...(surs.some((s) => s.depart > `${an}-12-31`) ? [an + 1] : [])];
  if (cheval.length) return non(`séjour à cheval sur deux années : réservations et relevé fiscal annuel ${nom} ${cheval.join(' et ')}`);
  if (base.nuits_lues !== base.nuits_relevees || base.sejours_lus !== base.sejours_releves) {
    return non(`réservations ${nom} ${an} complètes (écart avec le relevé fiscal annuel)`, `${nom} : ${base.nuits_lues} nuit(s) et ${base.sejours_lus} séjour(s) lus, relevé fiscal annuel ${base.nuits_relevees} et ${base.sejours_releves}`);
  }
  return { ...base, prouvee: true };
}

/** séjours directs utiles à une année (lot nuits-directes-2026-1) : sa liste telle quelle, même vide ; des autres années, les seuls séjours qui
 * la touchent (départ au 1er janvier exclu). Déclarer une année ne change donc pas les réglages rangés des autres @param {any} directs @param {number} an */
export const directsDe = (directs, an) => Object.fromEntries(Object.entries(directs || {}).map(([a, l]) => [a, a === String(an) || !Array.isArray(l) ? l : l.filter((s) => s && s.arrivee <= `${an}-12-31` && s.depart > `${an}-01-01`)])
  .filter(([a, l]) => a === String(an) || !Array.isArray(l) || l.length));

/** nuits à prouver des séjours directs qui touchent l'année ; null = année non déclarée (un séjour rangé sous une autre année ne la déclare pas)
 * @param {any} directs { <année> : [{ arrivee, depart, raison }] } @param {number} an @param {any[]} sejours réservations non annulées du bien */
export function nuitsDirectes(directs, an, sejours) {
  if (!directs || !Array.isArray(directs[String(an)])) return null;
  const l = Object.values(directsDe(directs, an)).filter(Array.isArray).flat();
  const jour = (/** @type {any} */ d) => /^\d{4}-\d\d-\d\d$/.test(String(d));
  if (l.some((s) => !s || !jour(s.arrivee) || !jour(s.depart) || !(ecartJours(s.arrivee, s.depart) > 0) || !s.raison)) throw new Error('séjour direct déclaré illisible (config/lmnp.json › biens[].nuits.directs : arrivee, depart, raison)');
  const prises = new Set(sejours.filter((s) => s.etat !== 'annulee' && ecartJours(s.arrivee, s.depart) > 0).flatMap((s) => nuitsDe(s, an)));
  return new Set(l.flatMap((s) => nuitsDe(s, an)).filter((j) => !prises.has(j))).size;
}
