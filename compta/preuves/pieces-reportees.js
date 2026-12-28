// Lot virements-2026-1 (étape 43, 28/12/2026) : factures lues sous l'année d'avant et payées après sa dernière ligne de banque. Les liens de
// N-1 les laissent sans ligne (« fenêtre de paiement au-delà ») ; elles sont proposées ici aux lignes de N qui n'ont aucune pièce au montant.
// Le lien reste celui de compta/preuves/joindre.js. Les pièces, liens et verdicts de N déjà trouvés ne changent jamais ; N-1 n'est que lu.
// Lectures reçues en paramètre (lire : une clé de la base ; lirePieces : pièces d'une année) : une lecture ratée lève, rien n'est écrit.
import { AU_DELA, APRES_LA_FIN, joindre, net } from './joindre.js';
import { AUCUNE_PIECE, VERDICTS } from './verdicts.js';

export const REPETE = 'paiement répété au même montant : sans date de prélèvement ni référence, la facture de l\'année d\'avant ne peut pas être reliée',
  BANQUE_ABSENTE = 'aucune ligne de banque lue sur ce compte les 30 et 31 décembre de l\'année d\'avant : paiement déjà fait non exclu, sans date de prélèvement ni référence la facture ne peut pas être reliée';
/** règles qui tiennent sur une date de prélèvement, une référence de paiement ou de contrat imprimée */
const IMPRIMEES = /^(prelevement|ref_paiement|contrat)\b/;
const lignesDe = (/** @type {any} */ x) => (Array.isArray(x.lignes) && x.lignes.length ? x.lignes : [x.ligne]);
/** lien de N-1 encore ouvert : aucune ligne, aucun gérant, paiement attendu après la fin des lignes lues */
const ouvert = (/** @type {any} */ x) => !!x && !x.ligne && !x.gerant && typeof x.raison === 'string' && (x.raison === AU_DELA || x.raison.startsWith(APRES_LA_FIN));
const ouvertes = (/** @type {any} */ l) => new Set((l && Array.isArray(l.liens) ? l.liens : []).filter(ouvert).map((/** @type {any} */ x) => String(x.piece)));

/** pièces proposées : jamais celle qui est aussi rangée dans l'année (même clé, même fichier, ou même vendeur, date et montant) */
export function aReporter(/** @type {any[]} */ avant, /** @type {Set<string>} */ cles, /** @type {any[]} */ pieces) {
  const memes = (/** @type {any} */ p, /** @type {any} */ q) => p.cle === q.cle || (!!p.empreinte_fichier && p.empreinte_fichier === q.empreinte_fichier) || (p.montant === q.montant && p.date === q.date && net(p.vendeur) === net(q.vendeur));
  return avant.filter((p) => cles.has(String(p.cle)) && !pieces.some((q) => memes(p, q)));
}

/**
 * @param {{ an: number, pieces: any[], lignes: any[], liens: any[], options: any, juger: (liens: any[], pieces: any[]) => any,
 *   lire: (cle: string) => Promise<any>, lirePieces: (an: number) => Promise<any[]> }} e juger : jugerLignes de l'année, réglages posés
 * @returns {Promise<{ verdicts: any, reportees: { piece: string, lignes: string[], regle: string, exercice: number }[] }>}
 */
export async function relierReportees({ an, pieces, lignes, liens, options, juger, lire, lirePieces }) {
  const v = juger(liens, pieces), cles = ouvertes(await lire(`base-liens:${an - 1}`));
  if (!cles.size) return { verdicts: v, reportees: [] };
  const proposees = aReporter(await lirePieces(an - 1), cles, pieces);
  if (!proposees.length) return { verdicts: v, reportees: [] };
  // seules les lignes sans aucune pièce de l'année au montant ; la recherche se fait sur toutes les lignes encore libres, pour voir les doutes
  const seules = new Set(v.verdicts.filter((/** @type {any} */ x) => x.verdict === 'a-prouver' && x.raison.startsWith(AUCUNE_PIECE)).map((/** @type {any} */ x) => x.ligne));
  const prises = new Set(liens.filter((x) => x && x.ligne).flatMap(lignesDe));
  let trouves = joindre(proposees, lignes.filter((l) => l && !prises.has(l.id)), options);
  const parId = new Map(lignes.map((l) => [l.id, l]));
  if (trouves.some((x) => x.ligne && !IMPRIMEES.test(String(x.regle)))) {
    // abonnement au même prix : la ligne de janvier peut être celle d'une facture de l'année pas encore rangée
    // tout débit égal des deux années compte, quels que soient son compte et sa règle ; banque de N-1 absente ou arrêtée avant fin décembre sur ce compte : rien n'est relié ainsi
    const b = await lire(`base-banque:${an - 1}`), avant = b && Array.isArray(b.lignes) ? b.lignes : [], toutes = [...avant, ...lignes];
    /** compte lu en N-1 jusqu'aux deux derniers jours de décembre */ const lue = (/** @type {string} */ id) => avant.some((/** @type {any} */ m) => m && m.compte === parId.get(id).compte && String(m.date) >= `${an - 1}-12-30`);
    const repetee = (/** @type {string} */ id) => { const l = parId.get(id); return toutes.some((m) => m && m.montant === l.montant && !(m.id === id && m.date === l.date)); };
    trouves = trouves.map((x) => (x.ligne && !IMPRIMEES.test(String(x.regle)) && lignesDe(x).some((/** @type {string} */ id) => !lue(id) || repetee(id)) ? { piece: x.piece, ligne: null, regle: null, raison: lignesDe(x).every(lue) ? REPETE : BANQUE_ABSENTE } : x));
  }
  const autre = (/** @type {any} */ x) => x.ligne && !lignesDe(x).every((/** @type {string} */ id) => seules.has(id)); // ligne d'une autre nature (prêt, privé…) : pas jugée sur pièce
  trouves = trouves.filter((x) => !autre(x));
  const gardees = new Set(trouves.map((x) => x.piece)), w = juger([...liens, ...trouves], [...pieces, ...proposees.filter((p) => gardees.has(p.cle))]);
  // le verdict dit quelles pièces viennent de N-1 : le journal vérifie leur date et leur présence avant d'en faire une charge
  const parLigne = (/** @type {any} */ x) => trouves.filter((t) => t.ligne && lignesDe(t).includes(x.ligne)).map((t) => t.piece);
  const neufs = new Map(w.verdicts.map((/** @type {any} */ x) => [x.ligne, x.pieces.length && parLigne(x).length ? { ...x, reportees: parLigne(x) } : x])), verdicts = v.verdicts.map((/** @type {any} */ x) => (seules.has(x.ligne) ? neufs.get(x.ligne) : x));
  const compte = Object.fromEntries(VERDICTS.map((k) => [k, verdicts.filter((/** @type {any} */ x) => x.verdict === k).length]));
  return { verdicts: { ...v, compte, verdicts }, reportees: trouves.filter((x) => x.ligne).map((x) => ({ piece: x.piece, lignes: lignesDe(x), regle: String(x.regle), exercice: an - 1 })) };
}

/**
 * Pièces de N-1 citées par les verdicts de N, pour le journal de N. Une facture reliée depuis en N-1 (relevé ou gérant tardif) n'est plus rendue :
 * sa ligne de N redevient à prouver (« pièce introuvable »), une facture ne prouve jamais deux paiements.
 * @param {{ an: number, cles: string[], lire: (cle: string) => Promise<any>, lirePieces: (an: number) => Promise<any[]> }} e
 */
export async function piecesDAvant({ an, cles, lire, lirePieces }) {
  if (!cles.length) return [];
  const libres = ouvertes(await lire(`base-liens:${an - 1}`)), voulues = new Set(cles.filter((c) => libres.has(c)));
  return voulues.size ? (await lirePieces(an - 1)).filter((p) => voulues.has(String(p.cle))) : [];
}
