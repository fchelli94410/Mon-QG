// Lot A-5a-6 (22/12/2026, action 23 : acquisitions LMNP) : lecture du BIEN, une seule définition pour acquisitions.js. Fonctions pures.
//  - lesBiens (déplacé d'acquisitions.js, lot A-5a-2a1b) : bien lu dans un texte = id, nom complet ou nom court en mots entiers
//    consécutifs, nom avec au moins un mot distinctif, un seul bien ; abréviations françaises « St »/« Ste » lues « Saint »/« Sainte »
//    (config/fin-lmnp.json › acquisitions.abreviations_noms, source écrite), des DEUX côtés (libellé et nom du bien), mot entier seulement ;
//    un texte est lu tel quel ET abréviations développées : les biens nommés sont la réunion (deux biens = bien inconnu, plus prudent).
//  - lecteurBienFec : bien d'une ligne du FEC = biens nommés par son libellé ET par les autres lignes de la MÊME écriture (journal + n°,
//    acquisitions.bien_ecriture_source) ; un seul bien = ce bien ; aucun ou plusieurs = inconnu. Jamais par montant ni par proximité.
//    Correction de la 1re relecture : écriture récapitulative (dates, dates de pièce ou PieceRef différentes) = rien propagé (M2) ;
//    lire.seul = libellé seul, pour ÉCARTER un mouvement inverse (M1).
import { pasVendeurDe } from './ecarts.js';

/** texte net (déjà passé par net) dont chaque mot abrégé est développé (mot entier) @param {string} t @param {Record<string, string>} ab */
export const developper = (t, ab) => t.split(' ').map((m) => (Object.hasOwn(ab, m) ? ab[m] : m)).join(' ');

/**
 * @param {any[]} biens @param {{ net: (x: any) => string, distinctif: (m: string) => boolean, abreviations: Record<string, string> }} o
 */
export function lesBiens(biens, { net, distinctif, abreviations }) {
  const ab = abreviations && typeof abreviations === 'object' ? abreviations : {};
  const bs = (Array.isArray(biens) ? biens : []).filter((b) => b && typeof b.id === 'string' && b.id);
  /** formes nettes d'un texte : telle quelle et abréviations développées @param {any} x */
  const formes = (x) => { const n = net(x); return [...new Set([n, developper(n, ab)])]; };
  const cle = (/** @type {string} */ x) => x.replace(/ /g, '');
  const noms = (/** @type {any} */ b) => [b.id, b.nom, b.nomCourt].filter((n) => typeof n === 'string');
  const idDe = (/** @type {any} */ x) => {
    if (x == null || net(x) === '') return null;
    const fx = new Set(formes(x).map(cle));
    const ids = new Set(bs.filter((b) => noms(b).some((n) => formes(n).some((f) => fx.has(cle(f))))).map((b) => b.id));
    return ids.size === 1 ? [...ids][0] : null;
  };
  const mots = new Map(bs.map((b) => [b.id, new Set(noms(b).flatMap(formes).filter((n) => n.split(' ').some(distinctif)))]));
  // mots des noms tels qu'écrits (exclusions de vendeur et du double passage inchangées : jamais plus permissif)
  const motsNoms = new Set(bs.flatMap(noms).flatMap((n) => net(n).split(' ')).filter(Boolean));
  const nommes = (/** @type {any} */ lib) => { const ls = formes(lib).map((f) => ` ${f} `);
    return [...mots].filter(([, s]) => [...s].some((n) => ls.some((l) => l.includes(` ${n} `)))).map(([id]) => id); };
  const duLibelle = (/** @type {any} */ lib) => { const t = nommes(lib); return t.length === 1 ? t[0] : null; };
  /** texte avec abréviations développées (recherche du nom du bien dans un libellé) @param {any} lib */
  const developpe = (lib) => developper(net(lib), ab);
  return { idDe, mots, noms: motsNoms, duLibelle, nommes, developpe, pasVendeur: pasVendeurDe(bs) };
}

/**
 * Lecteur du bien d'une ligne du FEC : libellé + autres lignes de la même écriture.
 * Correction de la 1re relecture du lot A-5a-6 (M2) : écriture récapitulative (ses lignes n'ont pas toutes la même date d'écriture, la même
 * date de pièce et la même PieceRef) : aucun bien propagé entre ses lignes, bien lu sur le libellé de la ligne seule.
 * (M1) lire.seul(l) : bien lu sur le SEUL libellé de la ligne (sert à écarter un mouvement inverse, jamais l'écriture).
 * @param {any[]} lignes lignes du FEC de l'exercice (hors ouverture) @param {any} B lesBiens @param {(l: any) => string | null} cleEcriture
 * @returns {{ (l: any): string | null, nommes: (l: any) => string[], seul: (l: any) => string | null }}
 */
export function lecteurBienFec(lignes, B, cleEcriture) {
  /** @type {Map<string, Set<string>>} */ const parEcriture = new Map();
  /** @type {Map<string, Set<string>>} */ const pieces = new Map();
  for (const l of Array.isArray(lignes) ? lignes : []) {
    const k = l ? cleEcriture(l) : null;
    if (!k) continue;
    const s = parEcriture.get(k) || new Set();
    for (const id of B.nommes(l.libelle)) s.add(id);
    parEcriture.set(k, s);
    const p = pieces.get(k) || new Set();
    p.add(JSON.stringify([l.date ?? null, l.piece_date ?? null, l.piece_ref ?? null]));
    pieces.set(k, p);
  }
  const nommes = (/** @type {any} */ l) => { const k = l ? cleEcriture(l) : null;
    const deLEcriture = k && (pieces.get(k) || new Set()).size === 1 ? [...(parEcriture.get(k) || [])] : [];
    return [...new Set([...B.nommes(l && l.libelle), ...deLEcriture])]; };
  const lire = (/** @type {any} */ l) => { const t = nommes(l); return t.length === 1 ? t[0] : null; };
  const seul = (/** @type {any} */ l) => B.duLibelle(l && l.libelle);
  return Object.assign(lire, { nommes, seul });
}
