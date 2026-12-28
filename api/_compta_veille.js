// Lot achats-decembre-carte-1 (étape 77, lot A) : données de la veille de clôture (compta/preuves/veille-cloture.js) pour le journal LMNP,
// toutes déjà rangées en base, aucun document relu : jeux « releves » de an et an + 1, lignes du journal de banque déjà lues (copie,
// avec l'id du compte suivi tiré du jeu des relevés), pièces du seul domaine de la location meublée de an et an + 1, liens pièce-ligne de
// an et an + 1, dette de carte à débit différé. Janvier de an + 1 pas fini (heure de Paris) : rien n'est lu, veille absente (non lus).
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { veilleCloture } from '../compta/preuves/veille-cloture.js';
import { VERSION_LECTEUR } from '../compta/preuves/releves.js';

const req = createRequire(import.meta.url), REGLES = req('../config/veille-cloture.json'), SUIVIS = req('../config/comptes-suivis.json');
const canon = (/** @type {any} */ v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const sha = (/** @type {any} */ v) => createHash('sha256').update(canon(v) ?? 'null').digest('hex');
/** date du jour à Paris (AAAA-MM-JJ) */
export const jourParis = (/** @type {Date} */ t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(t);
// forme d'une ligne reliée (compta/faits/classement.js › cleLigne, part « #n ») ; null = pièce sans paiement en banque
const FORME_LIGNE = /^[^|\s]+\|[0-9a-f]{64}\|\d+(#\d+)?$/;
const ligneLisible = (/** @type {any} */ y) => y === null || (typeof y === 'string' && FORME_LIGNE.test(y));

/** liens rangés (base-liens) de an et an + 1 au format du module ; lien hors forme = entrée illisible (veille inconnue) ; liste absente = null (non lus) */
export function liensVeille(/** @type {any[]} */ ...ranges) {
  if (!ranges.every((g) => g && Array.isArray(g.liens))) return null;
  return ranges.flatMap((g) => g.liens.map((/** @type {any} */ x) => {
    if (!x || typeof x !== 'object' || typeof x.piece !== 'string' || !ligneLisible(x.ligne ?? null) || (x.lignes !== undefined && !(Array.isArray(x.lignes) && x.lignes.every(ligneLisible)))) return { illisible: true };
    return { piece: x.piece, ligne: x.ligne ?? null, ...(Array.isArray(x.lignes) ? { lignes: x.lignes.filter((/** @type {any} */ y) => y !== null) } : {}), ...(x.gerant ? { gerant: true } : {}) };
  }));
}

/** lignes du journal de banque (lignesDuJournal) en copie, au format du module ; l'id du compte vient du jeu des relevés */
export function lignesVeille(/** @type {any[]} */ lignes, /** @type {any[]} */ jeux, /** @type {number} */ an) {
  /** @type {Map<string, string>} */ const parReleve = new Map();
  for (const j of jeux) for (const c of j && Array.isArray(j.comptes) ? j.comptes : []) for (const r of Array.isArray(c.releves) ? c.releves : []) { const e = String(r.doc ?? '').split(':')[1]; if (e) parReleve.set(e, String(c.compte)); }
  return lignes.filter((l) => typeof l.date === 'string' && l.date >= `${an}-12-01`).map((l) => ({
    id: `${l.compte}|${l.releve}|${l.rang}`, compte: parReleve.get(String(l.releve)) ?? `inconnu:${l.compte}`, releve: l.releve, rang: l.rang, date_op: l.date, montant: l.montant, libelle: l.libelle, version_lecteur: VERSION_LECTEUR
  }));
}

const CHAMPS_PIECE = ['cle', 'type', 'vendeur', 'montant', 'montant_verifie', 'montant_ocr', 'devise', 'date'];
const champsPiece = (/** @type {any} */ p) => Object.fromEntries(CHAMPS_PIECE.map((k) => [k, p[k] ?? null]));

/**
 * @param {{ an: number, faits: any, depot: any, lignes: any[] | null, clos: any, dettesEcrites: string[], maintenant?: Date,
 *   lirePieces: (an: number) => Promise<any[]>, lireLiens: (an: number) => Promise<any>, detteCarte: () => Promise<any> }} e
 * @returns {Promise<{ veille: any, sig: any }>} veille null = pas encore lue (janvier pas fini) ; sig : empreintes rangées dans les sources du journal, relues avant l'écriture
 */
export async function veilleDuJournal(e) {
  const { an } = e, jour = jourParis(e.maintenant || new Date());
  if (jour <= `${an + 1}-01-31` || !e.lignes) return { veille: null, sig: { releves_suivant: null, liens_suivant: null, pieces_suivant_sha: null, veille_sha: null } };
  const [suivant, piecesClos, piecesSuivant, liensClos, liensSuivant, dette] = await Promise.all([e.faits.jeuActif('releves', an + 1), e.lirePieces(an), e.lirePieces(an + 1), e.lireLiens(an), e.lireLiens(an + 1), e.detteCarte()]);
  const jeux = [e.clos && e.clos.valeur, suivant && suivant.valeur];
  const pieces = { clos: piecesClos.filter((p) => p && p.domaine === 'lmnp').map(champsPiece), suivant: piecesSuivant.filter((p) => p && p.domaine === 'lmnp').map(champsPiece) };
  const veille = veilleCloture(an, {
    aujourdhui: jour, regles: REGLES, entite: 'LMNP', comptes: SUIVIS.comptes, clos: jeux[0] ?? null, suivant: jeux[1] ?? null,
    lignes: lignesVeille(e.lignes, jeux, an), pieces, liens: liensVeille(liensClos, liensSuivant), detteCarte: dette, dettesEcrites: e.dettesEcrites
  });
  const sig = { releves_suivant: suivant ? suivant.cle ?? null : null, liens_suivant: [liensClos, liensSuivant].map((g) => (g ? g.maj ?? null : null)), pieces_suivant_sha: sha(pieces.suivant), veille_sha: sha(veille) };
  return { veille, sig };
}
