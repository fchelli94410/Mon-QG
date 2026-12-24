// Lot A-26-impots (22/12/2026, feuille de route LMNP, action 26, morceau « case 244 ») : impôts et taxes de l'exercice depuis les avis
// rangés (pièces « avis-impot ») et leurs débits en banque. Fonction pure : ni base, ni réseau, ni montant écrit ici.
// Règle, natures, biens à part et liste FERMÉE des raisons : config/fin-lmnp.json › impots_taxes.
//  - compté : avis de l'exercice, montant retrouvé dans son texte, somme de ses débits de l'exercice égale au centime, bien connu et loué
//    en entier (ou part du lot prouvée pour l'exercice : biens_a_part › parts › <année>, lot A-26-part) ; la cotisation foncière des entreprises compte sans bien (reconnue par la règle de son débit) ;
//  - tout le reste est listé « à prouver » avec sa raison et le montant de l'avis, jamais ajouté au total ;
//  - la case est « prouvee » seulement si rien ne reste à prouver et si les relevés sont complets ;
//  - bien à usage mixte (quotePart) : toujours à prouver ici. Quand sa clé sera prouvée (part-privee.js), le statut décide : en non
//    professionnel la charge reste entière et l'usage privé s'ajoute au résultat ; à écrire alors avec son test, jamais une clé recopiée ;
//  - FEC du cabinet : comparaison seulement, chaque écriture prise une fois.
import { FIN_LMNP_BRUT } from '../../api/_brut.js';
import { memeBien } from '../../api/_meme_bien.js';
import { partCentimes, refusPart } from './quote-part.js';
import { pieceVerifiee, pieceLueOcr } from './piece-verifiee.js';

const CFG = FIN_LMNP_BRUT.impots_taxes; // parts posées par le jeu privé (lot 72i) ; sans jeu, arrêt à la lecture d'une part
export const VERSION_IMPOTS = CFG.version;
const entier = (/** @type {any} */ x) => Number.isSafeInteger(x);
const somme = (/** @type {any[]} */ xs) => xs.reduce((t, x) => t + x.montant, 0);

/**
 * Part du lot loué écrite en config pour CET exercice : fraction d'entiers réduite, avec une source qui nomme cette année
 * et aucune autre (une entrée recopiée d'une année sur l'autre est refusée ; date de lecture : champ lu_le) ; sinon null
 * (année absente, parts mal formées, taux décimal, source vide) : jamais reprise d'une autre année.
 * @param {any} x entrée de biens_a_part @param {number} an @returns {{ num: number, den: number } | null}
 */
function partDeLAn(x, an) {
  const ps = x && typeof x === 'object' ? x.parts : null;
  const q = ps && typeof ps === 'object' && !Array.isArray(ps) && Object.hasOwn(ps, String(an)) ? ps[String(an)] : null;
  if (!q || q.num === undefined || refusPart(q) !== null) return null;
  const annees = typeof q.source === 'string' ? q.source.match(/(?<!\d)(?:19|20)\d{2}(?!\d)/g) || [] : [];
  return annees.length && annees.every((x) => x === String(an)) ? { num: q.num, den: q.den } : null;
}

/**
 * @param {{ an: number, pieces: any[] | null, liens: any[] | null, lignes: any[] | null, fec: any[] | null, journauxOuverture?: string[],
 *   biens: any[], quotePart: string[] | undefined, banqueComplete: boolean, cfg?: any }} e
 *   biens : biens loués { id, nom, nomCourt } (types communs déjà retirés) ; quotePart : biens à usage mixte (absente = tous)
 */
export function impotsTaxes({ an, pieces, liens, lignes, fec, journauxOuverture = [], biens, quotePart, banqueComplete, cfg = CFG }) {
  const deLAn = (/** @type {any} */ d) => String(d || '').startsWith(`${an}-`);
  const nature = (/** @type {any} */ l) => (Object.hasOwn(cfg.natures, String(l.regle)) ? cfg.natures[l.regle] : null);
  const banque = (lignes || []).filter((l) => l && deLAn(l.date) && entier(l.montant)), parId = new Map(banque.map((l) => [l.id, l]));
  const reliees = new Map((liens || []).filter((x) => x && x.ligne).map((x) => [x.piece, [...new Set(Array.isArray(x.lignes) && x.lignes.length ? x.lignes : [x.ligne])]]));
  const tous = (pieces || []).filter((p) => p && p.type === 'avis-impot');
  // copie = même numéro, montant, date et bien, sans débit à elle : un seul avis compte, celui qui est relié d'abord. Même numéro avec un
  // autre montant, une autre date, un autre bien ou un autre débit : aucun des deux n'est compté (relecture 1, GRAVE) ; un dégrèvement
  // porte souvent le numéro de son avis : il garde sa propre raison et l'avis reste jugé
  /** @type {Map<string, any>} */ const parNumero = new Map();
  /** @type {any[]} */ const avis = [], doublons = [];
  /** @type {Set<string>} */ const conflits = new Set();
  for (const p of tous.filter((x) => x.domaine === 'lmnp').sort((a, b) => Number(reliees.has(b.cle)) - Number(reliees.has(a.cle)) || String(a.cle).localeCompare(String(b.cle)))) {
    const n = String(p.numero || '').replace(/\W/g, '');
    const q = n && !(p.montant < 0) ? parNumero.get(n) : null;
    if (q) {
      const ds = reliees.get(q.cle) || [], autres = (reliees.get(p.cle) || []).some((/** @type {string} */ id) => !ds.includes(id));
      if (!autres && q.montant === p.montant && String(q.date) === String(p.date) && (memeBien(q.bien, p.bien) || (q.bien == null && p.bien == null))) { doublons.push({ piece: p.cle, de: q.cle }); continue; }
      conflits.add(p.cle).add(q.cle);
    } else if (n && !(p.montant < 0)) parNumero.set(n, p);
    avis.push(p);
  }
  const bienDe = (/** @type {any} */ p) => biens.find((b) => [b.id, b.nom, b.nomCourt].some((x) => memeBien(x, p.bien))) || null;
  const mixte = (/** @type {any} */ b) => !Array.isArray(quotePart) || quotePart.some((q) => [b.id, b.nom, b.nomCourt].some((x) => memeBien(x, q)));
  // un débit porté par deux avis différents ne prouve aucun des deux
  /** @type {Map<string, number>} */ const porte = new Map();
  for (const p of avis) for (const id of reliees.get(p.cle) || []) porte.set(id, (porte.get(id) || 0) + 1);
  /** avis foncier, ou dont aucun débit ne dit la nature */
  const foncierPossible = (/** @type {any} */ q) => !(reliees.get(q.cle) || []).some((id) => parId.has(id) && ['cfe', 'habitation'].includes(nature(parId.get(id))));
  /** @type {any[]} */ const prouvees = [], a_prouver = [];
  for (const p of avis) {
    const ls = (reliees.get(p.cle) || []).map((id) => parId.get(id)).filter(Boolean), nat = [...new Set(ls.map(nature))];
    const b = bienDe(p);
    const ligne = { piece: p.cle, numero: p.numero || null, nature: nat.length === 1 ? nat[0] : null, bien: b ? b.id : null, date: p.date || null,
      avis: entier(p.montant) ? p.montant : null, debits: ls.map((l) => l.id) };
    const refus = (/** @type {string} */ raison, /** @type {any} */ plus = {}) => a_prouver.push({ ...ligne, raison, ...plus });
    if (!entier(p.montant) || p.montant === 0 || !/^\d{4}-\d{2}-\d{2}/.test(String(p.date || ''))) { refus('avis-illisible'); continue; }
    if (!deLAn(p.date)) { if (ls.length) refus('autre-exercice'); continue; } // avis d'une autre année sans débit ici : hors de l'exercice
    if (p.montant < 0) { refus('degrevement'); continue; }
    if (conflits.has(p.cle)) { refus('numero-en-conflit'); continue; }
    if (!pieceVerifiee(p) && !pieceLueOcr(p)) { refus('avis-non-verifie'); continue; }
    if (!ls.length) { refus('sans-debit'); continue; }
    if (ls.some((l) => (porte.get(l.id) || 0) > 1)) { refus('debit-partage'); continue; }
    if (nat.length !== 1 || !nat[0]) { refus('nature-inconnue'); continue; }
    if (nat[0] === 'habitation') { refus('occupant-a-etablir'); continue; }
    if (ls.some((l) => l.montant >= 0) || -somme(ls) !== p.montant) { refus('montant-different', { debite: -somme(ls) }); continue; }
    const preuve = pieceVerifiee(p) ? 'texte' : 'ocr';
    if (nat[0] === 'cfe') { prouvees.push({ ...ligne, montant: p.montant, preuve }); continue; }
    if (!b) { refus('bien-non-identifie'); continue; }
    const cle = Object.keys(cfg.biens_a_part).find((k) => memeBien(k, b.id));
    if (mixte(b)) { refus('part-non-prouvee'); continue; }
    if (cle === undefined) { prouvees.push({ ...ligne, montant: p.montant, preuve }); continue; }
    // bien à part (lot A-26-part) : part de l'exercice seulement ; un second avis foncier de l'année la rend douteuse
    const part = partDeLAn(cfg.biens_a_part[cle], an), raison = cfg.biens_a_part[cle] && cfg.biens_a_part[cle].raison;
    if (!part) { refus('part-non-prouvee', { detail: raison }); continue; }
    if (avis.some((q) => q !== p && deLAn(q.date) && bienDe(q) === b && foncierPossible(q))) { refus('part-non-prouvee', { detail: 'plusieurs avis de l\'année pour ce bien : la part n\'est appliquée à aucun' }); continue; }
    prouvees.push({ ...ligne, montant: partCentimes(p.montant, part), preuve, part });
  }
  // débits et crédits d'impôt local qu'aucun avis n'explique ; avis d'un autre domaine relié = hors location meublée,
  // sauf la cotisation foncière, que la règle du débit classe en location meublée : contradiction dite
  const prises = new Set(avis.concat(doublons.map((d) => ({ cle: d.piece }))).flatMap((p) => reliees.get(p.cle) || []));
  const ailleurs = new Set(tous.filter((p) => p.domaine !== 'lmnp').flatMap((p) => reliees.get(p.cle) || [])), credit = new RegExp(cfg.credits.motif, 'i');
  for (const l of banque) {
    if (prises.has(l.id)) continue;
    const l0 = { piece: null, numero: null, nature: nature(l), bien: null, date: l.date, avis: null, debits: [l.id], debite: -l.montant };
    if (ailleurs.has(l.id)) { if (nature(l) === 'cfe') a_prouver.push({ ...l0, raison: 'avis-autre-domaine' }); continue; }
    if (l.montant < 0 && nature(l)) a_prouver.push({ ...l0, raison: nature(l) === 'habitation' ? 'occupant-a-etablir' : 'debit-sans-avis' });
    else if (l.montant > 0 && credit.test(String(l.libelle || ''))) a_prouver.push({ ...l0, raison: 'credit-impot' });
  }
  const sans = (/** @type {string} */ raison, /** @type {any} */ bien = null) => a_prouver.push({ piece: null, numero: null, nature: bien ? 'fonciere' : null, bien, date: null, avis: null, debits: [], raison });
  if (!avis.some((p) => deLAn(p.date))) sans('aucun-avis');
  for (const b of biens) if (!avis.some((p) => deLAn(p.date) && bienDe(p) === b && foncierPossible(p))) sans('avis-absent', b.id);
  if (banqueComplete !== true) sans('releves-incomplets');
  // comparaison avec le cabinet : une écriture au même montant qu'une ligne prouvée est prise une seule fois
  const compte = new RegExp(cfg.comptes_fec), ouv = new Set(journauxOuverture);
  const du63 = !Array.isArray(fec) ? null : fec.filter((l) => l && deLAn(l.date) && !ouv.has(l.journal) && compte.test(String(l.compte)));
  const ecritures = !du63 || du63.some((l) => !entier(l.debit) || !entier(l.credit)) ? null : du63 // une écriture illisible : aucune comparaison
    .map((l) => ({ cle: l.cle || null, compte: String(l.compte), libelle: String(l.libelle || ''), montant: l.debit - l.credit }));
  const restantes = ecritures ? [...ecritures] : [], sansEcriture = [];
  for (const x of prouvees) { const i = restantes.findIndex((y) => y.montant === x.montant); if (i >= 0) restantes.splice(i, 1); else sansEcriture.push({ piece: x.piece, montant: x.montant }); }
  const prouve = avis.some((p) => deLAn(p.date)) ? somme(prouvees) : null, cabinet = ecritures ? somme(ecritures) : null;
  return { version: VERSION_IMPOTS, an, case: '244', regle: cfg.regle, statut: a_prouver.length ? 'a-prouver' : 'prouvee', prouve_centimes: prouve, prouvees, a_prouver, doublons,
    cabinet: { role: 'comparaison', total_centimes: cabinet, ecart_centimes: cabinet === null || prouve === null ? null : prouve - cabinet, ecritures_sans_avis_prouve: restantes, avis_sans_ecriture: sansEcriture } };
}
