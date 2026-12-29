// Lot virements-2026-1 (étape 43, 28/12/2026) : factures lues sous l'année d'avant et payées après sa dernière ligne de banque. Les liens de
// N-1 les laissent sans ligne (« fenêtre de paiement au-delà ») ; elles sont proposées ici aux lignes de N qui n'ont aucune pièce au montant.
// Le lien reste celui de compta/preuves/joindre.js. Les pièces, liens et verdicts de N déjà trouvés ne changent jamais ; N-1 n'est que lu.
// Lectures reçues en paramètre (lire : une clé de la base ; lirePieces : pièces d'une année) : une lecture ratée lève, rien n'est écrit.
import { AU_DELA, APRES_LA_FIN, AVANT_J, joindre, net } from './joindre.js';
import { AUCUNE_PIECE, VERDICTS } from './verdicts.js';

export const REPETE = 'paiement répété au même montant : sans date de prélèvement ni référence, la facture de l\'année d\'avant ne peut pas être reliée',
  BANQUE_ABSENTE = 'relevés de ce compte non lus en entier jusqu\'au 31 décembre de l\'année d\'avant : paiement déjà fait non exclu, sans date de prélèvement ni référence la facture ne peut pas être reliée';
/** règles qui tiennent sur une date de prélèvement, une référence de paiement ou de contrat imprimée */
const IMPRIMEES = /^(prelevement|ref_paiement|contrat)\b/;
const lignesDe = (/** @type {any} */ x) => (Array.isArray(x.lignes) && x.lignes.length ? x.lignes : [x.ligne]);
/** lien de N-1 encore ouvert : aucune ligne, aucun gérant, paiement attendu après la fin des lignes lues */
const ouvert = (/** @type {any} */ x) => !!x && !x.ligne && !x.gerant && typeof x.raison === 'string' && (x.raison === AU_DELA || x.raison.startsWith(APRES_LA_FIN));
const ouvertes = (/** @type {any} */ l) => new Set((l && Array.isArray(l.liens) ? l.liens : []).filter(ouvert).map((/** @type {any} */ x) => String(x.piece)));

const JOUR_MS = 864e5, dateOk = (/** @type {any} */ d) => /^\d{4}-\d\d-\d\d$/.test(String(d ?? '')) && Number.isFinite(Date.parse(String(d))) && new Date(Date.parse(String(d))).toISOString().startsWith(String(d));
const plus = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(d) + n * JOUR_MS).toISOString().slice(0, 10);

/**
 * Lot liens-2026-2 : chaque jour de « du » au 31 décembre est dans un relevé du compte lu en entier (toutes ses opérations, une opération partagée comptée une fois, somme = nouveau solde moins
 * ancien, au centime ; lignes des deux années pour un relevé à cheval), relevés enchaînés solde à solde. null = aucun relevé connu de ce compte.
 * @param {any} jeu jeu actif « releves » de N-1 @param {string} compte @param {string} du @param {string} fin 31 décembre @param {any[]} toutes lignes de N-1 et N
 * @returns {boolean | null}
 */
export function relevesCouvrent(jeu, compte, du, fin, toutes) {
  const cs = (jeu && Array.isArray(jeu.comptes) ? jeu.comptes : []).filter((/** @type {any} */ c) => c && c.banque === compte && Array.isArray(c.releves) && c.releves.length);
  if (!cs.length) return null;
  if (cs.length > 1) return false;
  const lignes = [...new Map(toutes.filter((l) => l && l.compte === compte).map((l) => [String(l.id), l])).values()];
  const justes = cs[0].releves.filter((/** @type {any} */ r) => {
    const m = /^doc:([^:]+):[^:]+$/.exec(String(r && r.doc));
    if (!m || !dateOk(r.du) || !dateOk(r.au) || r.du > r.au || !Number.isSafeInteger(r.ancien) || !Number.isSafeInteger(r.nouveau)) return false;
    const siennes = lignes.filter((l) => String(l.id).startsWith(`${compte}|${m[1]}|`));
    return new Set(siennes.map((l) => String(l.id).split('#')[0])).size === r.operations && siennes.reduce((s, l) => s + l.montant, 0) === r.nouveau - r.ancien;
  });
  /** d'un relevé au suivant : même solde @param {any} r @returns {boolean} */
  const suite = (r) => r.au >= fin || justes.some((/** @type {any} */ s) => s.au > r.au && s.du <= plus(r.au, 1) && s.ancien === r.nouveau && suite(s));
  return justes.some((/** @type {any} */ r) => r.du <= du && r.au >= du && suite(r));
}

/** pièces proposées : jamais celle qui est aussi rangée dans l'année (même clé, même fichier, ou même vendeur, date et montant) */
export function aReporter(/** @type {any[]} */ avant, /** @type {Set<string>} */ cles, /** @type {any[]} */ pieces) {
  const memes = (/** @type {any} */ p, /** @type {any} */ q) => p.cle === q.cle || (!!p.empreinte_fichier && p.empreinte_fichier === q.empreinte_fichier) || (p.montant === q.montant && p.date === q.date && net(p.vendeur) === net(q.vendeur));
  return avant.filter((p) => cles.has(String(p.cle)) && !pieces.some((q) => memes(p, q)));
}

/**
 * @param {{ an: number, pieces: any[], lignes: any[], liens: any[], options: any, juger: (liens: any[], pieces: any[]) => any,
 *   lire: (cle: string) => Promise<any>, lirePieces: (an: number) => Promise<any[]>, lireReleves?: (an: number) => Promise<any> }} e juger : jugerLignes de l'année, réglages posés ;
 *   lireReleves : jeu « releves » d'une année, null s'il n'y en a pas
 * @returns {Promise<{ verdicts: any, reportees: { piece: string, lignes: string[], regle: string, exercice: number }[], refusees: { piece: string, refusee: string }[] }>} refusees : lien trop tardif d'une facture de N-1, sa ligne reste réservée
 */
export async function relierReportees({ an, pieces, lignes, liens, options, juger, lire, lirePieces, lireReleves = async () => null }) {
  const v = juger(liens, pieces), cles = ouvertes(await lire(`base-liens:${an - 1}`));
  if (!cles.size) return { verdicts: v, reportees: [], refusees: [] };
  const proposees = aReporter(await lirePieces(an - 1), cles, pieces);
  if (!proposees.length) return { verdicts: v, reportees: [], refusees: [] };
  // seules les lignes sans aucune pièce de l'année au montant ; la recherche se fait sur toutes les lignes encore libres, pour voir les doutes
  const seules = new Set(v.verdicts.filter((/** @type {any} */ x) => x.verdict === 'a-prouver' && x.raison.startsWith(AUCUNE_PIECE)).map((/** @type {any} */ x) => x.ligne));
  const prises = new Set(liens.filter((x) => x && x.ligne).flatMap(lignesDe).concat(liens.flatMap((x) => (x && x.refusee ? [x.refusee] : [])))); // ligne au lien refusé : réservée
  let trouves = joindre(proposees, lignes.filter((l) => l && !prises.has(l.id)), options);
  const parId = new Map(lignes.map((l) => [l.id, l])), refusees = trouves.flatMap((x) => (x.refusee ? [{ piece: x.piece, refusee: x.refusee }] : []));
  if (trouves.some((x) => x.ligne && !IMPRIMEES.test(String(x.regle)))) {
    // abonnement au même prix : la ligne de janvier peut être celle d'une facture de l'année pas encore rangée
    // tout débit égal des deux années compte, quels que soient son compte et sa règle ; banque de N-1 absente ou pas lue en entier sur ce compte : rien n'est relié ainsi
    const b = await lire(`base-banque:${an - 1}`), avant = b && Array.isArray(b.lignes) ? b.lignes : [], toutes = [...avant, ...lignes];
    const jeu = await lireReleves(an - 1), fin = `${an - 1}-12-31`, dates = new Map(proposees.map((p) => [p.cle, String(p.date)]));
    /** paiement déjà fait en N-1 exclu : fenêtre de la facture ouverte en N, ou relevés de N-1 lus en entier depuis son début ; aucun relevé connu de ce compte : ligne des deux derniers jours de décembre */
    const lue = (/** @type {string} */ id, /** @type {string} */ piece) => {
      const compte = parId.get(id).compte, du = plus(String(dates.get(piece)), -AVANT_J);
      if (!avant.some((/** @type {any} */ m) => m && m.compte === compte)) return false; // répétition invérifiable
      if (du > fin) return true;
      return relevesCouvrent(jeu, compte, du, fin, toutes) ?? avant.some((/** @type {any} */ m) => m && m.compte === compte && String(m.date) >= `${an - 1}-12-30`);
    };
    const repetee = (/** @type {string} */ id) => { const l = parId.get(id); return toutes.some((m) => m && m.montant === l.montant && !(m.id === id && m.date === l.date)); };
    trouves = trouves.map((x) => (x.ligne && !IMPRIMEES.test(String(x.regle)) && lignesDe(x).some((/** @type {string} */ id) => !lue(id, x.piece) || repetee(id)) ? { piece: x.piece, ligne: null, regle: null, raison: lignesDe(x).every((/** @type {string} */ id) => lue(id, x.piece)) ? REPETE : BANQUE_ABSENTE } : x));
  }
  const autre = (/** @type {any} */ x) => x.ligne && !lignesDe(x).every((/** @type {string} */ id) => seules.has(id)); // ligne d'une autre nature (prêt, privé…) : pas jugée sur pièce
  trouves = trouves.filter((x) => !autre(x));
  const gardees = new Set(trouves.map((x) => x.piece)), w = juger([...liens, ...trouves], [...pieces, ...proposees.filter((p) => gardees.has(p.cle))]);
  // le verdict dit quelles pièces viennent de N-1 : le journal vérifie leur date et leur présence avant d'en faire une charge
  const parLigne = (/** @type {any} */ x) => trouves.filter((t) => t.ligne && lignesDe(t).includes(x.ligne)).map((t) => t.piece);
  const neufs = new Map(w.verdicts.map((/** @type {any} */ x) => [x.ligne, x.pieces.length && parLigne(x).length ? { ...x, reportees: parLigne(x) } : x])), verdicts = v.verdicts.map((/** @type {any} */ x) => (seules.has(x.ligne) ? neufs.get(x.ligne) : x));
  const compte = Object.fromEntries(VERDICTS.map((k) => [k, verdicts.filter((/** @type {any} */ x) => x.verdict === k).length]));
  return { verdicts: { ...v, compte, verdicts }, reportees: trouves.filter((x) => x.ligne).map((x) => ({ piece: x.piece, lignes: lignesDe(x), regle: String(x.regle), exercice: an - 1 })), refusees };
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
