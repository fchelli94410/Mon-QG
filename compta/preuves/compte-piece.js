// Lot A77f (action 77, 23/12/2026) : compte de charge d'une dépense payée en banque et reliée à sa pièce, sans règle à compte fixe.
// Règle comptable : config/decisions-compta.json › lmnp-compte-sur-piece ; liste fermée des couples nature + type : config/journal-entites.json
// › lmnp.comptes_pieces. Le compte vient de la nature et du type notés à la lecture de la pièce ; tout doute = compte d'attente pour la
// ligne entière, avec sa raison. Le résultat n'est jamais « prouvé » : il porte toujours une réserve. Limites dites : un remboursement
// partiel et une remarque écrite autrement ne sont pas vus. Aucun document relu. Montant lu par OCR : admis si la banque le confirme (lot attente-ocr-1,
// règle lmnp-montant-ocr-banque), jamais pour une dette. Fonctions pures ; montants en centimes.
// Cas : docs/lancements/LOT-A77f.json.

import { pieceLueOcr, pieceVerifiee, verdictVerifie } from './piece-verifiee.js';

/** texte en mots séparés, sans accents ni majuscules, bordé d'espaces : « mot entier » = présence de ` mot ` */
const mots = (/** @type {any} */ s) => ` ${String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
const porte = (/** @type {string} */ texte, /** @type {string[]} */ liste) => liste.some((m) => texte.includes(mots(m)));
const net = (/** @type {any} */ s) => mots(s).replace(/ /g, '');
const dateOk = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const jours = (/** @type {string} */ de, /** @type {string} */ a) => (Date.parse(a) - Date.parse(de)) / 86400000;
const listeDeMots = (/** @type {any} */ l) => Array.isArray(l) && l.length > 0 && l.every((x) => typeof x === 'string' && net(x) !== '');
/** le texte porte un de ces mots entiers @param {any} texte @param {string[]} liste */
export const porteMot = (texte, liste) => porte(mots(texte), liste);
/** lot pieces-sans-usage-1 : seules raisons de jugerPiece qui ne parlent que de l'usage, de la nature, du bien, du dossier ou du destinataire */
export const DOUTES_USAGE = Object.freeze(['pièce notée « à vérifier » à la lecture', 'meuble ou équipement loué : charge ou immobilisation à trancher', 'nature de la pièce hors liste : usage à trancher', 'bien non noté sur la pièce', 'bien de la pièce différent du dossier où elle est rangée']);
const nieLaTaxe = / (?:pas|non|ni|aucune?|sans|hors|sauf)(?: [a-z0-9]+){0,4} taxes? foncieres? | taxes? foncieres? (?:non|pas) /;

/** erreurs du bloc comptes_pieces de la configuration @param {any} b @returns {string[]} */
export function erreursComptesPieces(b) {
  if (!b || typeof b !== 'object') return ['comptes_pieces : bloc attendu'];
  /** @type {string[]} */ const err = [];
  if (!(Number.isInteger(b.plafond_consommable) && b.plafond_consommable > 0)) err.push('comptes_pieces : plafond en centimes entiers attendu');
  if (!(Number.isInteger(b.delai_remboursement_jours) && b.delai_remboursement_jours > 0 && b.delai_remboursement_jours <= 366)) err.push('comptes_pieces : délai de remboursement en jours attendu');
  if (!listeDeMots(b.doutes) || !listeDeMots(b.natures_louees)) err.push('comptes_pieces : listes de mots attendues (doutes, natures_louees)');
  if (!Array.isArray(b.regles_en_attente) || !b.regles_en_attente.every((/** @type {any} */ x) => typeof x === 'string' && x !== '')) err.push('comptes_pieces : liste regles_en_attente attendue');
  if (!Array.isArray(b.couples) || !b.couples.length) return [...err, 'comptes_pieces : liste des couples attendue'];
  const vus = new Set();
  for (const c of b.couples) {
    const juste = c && net(c.nature) !== '' && listeDeMots(c.types) && /^6\d{5}$/.test(String(c.compte)) && typeof c.reserve === 'string' && c.reserve !== ''
      && (c.exclus === undefined || (listeDeMots(c.exclus) && typeof c.raison_exclus === 'string' && c.raison_exclus !== ''));
    if (!juste) err.push('comptes_pieces : couple incomplet ou compte hors classe 6');
    else if (vus.has(net(c.nature))) err.push('comptes_pieces : nature en double');
    else vus.add(net(c.nature));
  }
  return err;
}

/**
 * Entrées communes à toutes les lignes : pièces par clé, biens par nom, crédits qui peuvent rembourser un achat.
 * @param {{ an: number, cfg: any, pieces: any, biensConnus: any, quotes: Set<string> | null, credits: { date: string, montant: number }[] }} e
 *   cfg : bloc comptes_pieces ; pieces : piecesDeLAnnee, tous domaines ; biensConnus : biens de config/lmnp.json ; quotes : noms nets des
 *   biens à quote-part non prouvée ; credits : crédits qui ne sont ni un loyer ni un virement classé
 */
export function contextePieces({ an, cfg, pieces, biensConnus, quotes, credits }) {
  /** @type {Map<string, any[]>} */ const parCle = new Map();
  for (const p of Array.isArray(pieces) ? pieces : []) if (p && typeof p === 'object' && p.cle != null) parCle.set(String(p.cle), [...(parCle.get(String(p.cle)) || []), p]);
  /** @type {Map<string, string>} */ const biens = new Map();
  for (const b of Array.isArray(biensConnus) ? biensConnus : []) if (b && b.type === 'bien') for (const n of [b.id, b.nom, b.nomCourt]) if (n) biens.set(net(n), String(b.id));
  return { an, cfg, parCle: Array.isArray(pieces) ? parCle : null, biens: biens.size ? biens : null, quotes, credits };
}

/** une pièce : { compte, reserves, bien } ou { raison } ; ocrConfirme (lot attente-ocr-1) : montant lu par OCR et confirmé par la banque */
export function jugerPiece(/** @type {any} */ p, /** @type {ReturnType<typeof contextePieces>} */ x, ocrConfirme = false) {
  const { an, cfg } = x, dit = mots(p.remarque), ecrit = `${dit}${mots(p.vendeur)}`, nature = net(p.theme);
  if (p.domaine !== 'lmnp') return { raison: 'pièce d\'une autre entité' };
  if (porte(dit, cfg.doutes)) return { raison: 'pièce notée « à vérifier » à la lecture' };
  if (cfg.natures_louees.some((/** @type {string} */ n) => net(n) === nature)) return { raison: 'meuble ou équipement loué : charge ou immobilisation à trancher' };
  const c = cfg.couples.find((/** @type {any} */ y) => net(y.nature) === nature);
  if (!c) return { raison: 'nature de la pièce hors liste : usage à trancher' };
  if (!c.types.some((/** @type {string} */ t) => t === p.type)) return { raison: 'type de pièce hors liste pour cette nature' };
  if (c.taxe_fonciere && (!porte(dit, ['taxe foncière', 'taxes foncières']) || nieLaTaxe.test(dit))) return { raison: 'avis d\'impôt : taxe foncière non écrite' };
  if (c.exclus && porte(ecrit, c.exclus)) return { raison: c.raison_exclus };
  if (!x.biens) return { raison: 'liste des biens non fournie' };
  if (!p.bien) return { raison: 'bien non noté sur la pièce' };
  const bien = x.biens.get(net(p.bien));
  if (!bien) return { raison: 'bien inconnu de la configuration' };
  if (p.bien_du_dossier && x.biens.get(net(p.bien_du_dossier)) !== bien) return { raison: 'bien de la pièce différent du dossier où elle est rangée' };
  if (!dateOk(p.date) || !p.date.startsWith(`${an}-`)) return { raison: 'pièce d\'un autre exercice ou sans date : charge ou dette à trancher' };
  if (!Number.isInteger(p.montant) || p.montant <= 0 || !(pieceVerifiee(p) || (ocrConfirme && pieceLueOcr(p)))) return { raison: 'montant de la pièce absent ou non vérifié' };
  if (p.devise && p.devise !== 'EUR') return { raison: 'pièce dans une autre devise' };
  if (c.plafond && p.montant > cfg.plafond_consommable) return { raison: 'dépense au-dessus du plafond : immobilisation possible' };
  const reserves = [c.reserve], du = p.periode_du, au = p.periode_au;
  if ((dateOk(au) && au < `${an}-01-01`) || (dateOk(du) && du > `${an}-12-31`)) return { raison: 'période de la pièce hors de l\'exercice' };
  if (dateOk(du) && dateOk(au)) {
    if (du > au) return { raison: 'période de la pièce illisible' };
    if (du < `${an}-01-01` || au > `${an}-12-31`) reserves.push('période à répartir');
  } else if (c.periode) reserves.push('période non lue : charge d\'un autre exercice possible');
  if (!p.devise) reserves.push('devise non lue');
  if (!x.quotes) reserves.push('biens à quote-part non fournis');
  else if ([p.bien, bien].some((n) => /** @type {Set<string>} */ (x.quotes).has(net(n)))) reserves.push('part privée à retirer au 31/12');
  return { compte: String(c.compte), plafond: !!c.plafond, reserves };
}

/**
 * Compte de charge d'une facture encore due à la clôture (lot A77g) : même jugement de la pièce, sans ligne de banque ni verdict.
 * @param {any} cle clé de la pièce @param {any} montant montant de la dette @param {ReturnType<typeof contextePieces>} x
 * @returns {{ compte: string, reserves: string[], raison?: undefined } | { raison: string, compte?: undefined, reserves?: undefined }}
 */
export function compteDette(cle, montant, x) {
  if (!x.parCle) return { raison: 'pièces non fournies' };
  const ps = x.parCle.get(String(cle)) || [];
  if (ps.length !== 1) return { raison: ps.length ? 'même identifiant de pièce en double' : 'pièce introuvable' };
  const j = jugerPiece(ps[0], x);
  if (j.raison !== undefined) return { raison: j.raison };
  if (ps[0].montant !== montant) return { raison: 'montant de la dette différent de celui de la pièce' };
  return { compte: String(j.compte), reserves: [.../** @type {string[]} */ (j.reserves), 'avoir ou remboursement après la clôture non vérifié'] };
}

/**
 * Compte de charge d'une dépense reliée : { compte, reserves } ou { raison } (compte d'attente pour la ligne entière).
 * @param {any} u unité classée « piece-reliee » (montant signé, pieces : clés) @param {any[]} vs verdicts de la ligne @param {string} date
 *   date de la dépense (achat pour la carte) @param {ReturnType<typeof contextePieces>} x
 * @returns {{ compte: string, reserves: string[], raison?: undefined } | { raison: string, compte?: undefined, reserves?: undefined }}
 */
export function comptePiece(u, vs, date, x) {
  if (!(u.montant < 0)) return { raison: 'avoir ou remboursement relié : jamais une charge négative' };
  if (!x.parCle) return { raison: 'pièces non fournies' };
  if (x.cfg.regles_en_attente.includes(u.regle)) return { raison: 'prêt ou assurance de prêt selon sa règle : pas l\'assurance du bien loué' };
  const cles = (Array.isArray(u.pieces) ? u.pieces : []).map(String), v = vs.length === 1 ? vs[0] : null;
  if (!cles.length || new Set(cles).size !== cles.length) return { raison: 'pièces de la ligne absentes ou en double' };
  if (!v || v.verdict !== 'reliee' || !verdictVerifie(v) || !Array.isArray(v.pieces) || [...v.pieces].map(String).sort().join('|') !== [...cles].sort().join('|')) return { raison: 'verdict de la ligne absent, en double ou différent du classement' };
  /** @type {{ compte: string, plafond: boolean, reserves: string[] }[]} */ const jugees = [];
  let somme = 0;
  const une = cles.length === 1, confirme = une && v.ocr_confirme_banque === true;
  for (const c of cles) {
    const ps = x.parCle.get(c) || [];
    if (ps.length !== 1) return { raison: ps.length ? 'même identifiant de pièce en double' : 'pièce introuvable' };
    const j = jugerPiece(ps[0], x, confirme);
    if (j.raison !== undefined) return { raison: j.raison };
    // échéance d'un contrat d'assurance : la mensualité payée est la charge, jamais la cotisation entière ; toute autre nature : montant entier
    jugees.push(/** @type {any} */ (j)); somme += une && v.echeance === true && net(ps[0].theme) === 'assurance' ? -u.montant : ps[0].montant;
  }
  if (new Set(jugees.map((j) => j.compte)).size > 1) return { raison: 'pièces de comptes différents' };
  if (somme !== -u.montant) return { raison: 'somme des pièces différente du montant payé' };
  if (jugees.some((j) => j.plafond) && somme > x.cfg.plafond_consommable) return { raison: 'dépense au-dessus du plafond : immobilisation possible' };
  const delai = x.cfg.delai_remboursement_jours;
  if (x.credits.some((c) => c.montant === -u.montant && jours(date, c.date) >= 0 && jours(date, c.date) <= delai)) return { raison: 'remboursement possible : crédit du même montant dans les jours qui suivent' };
  const reserves = jugees.flatMap((j) => j.reserves);
  if (jours(date, `${x.an}-12-31`) < delai) reserves.push('remboursement après le 31/12 non vérifié');
  return { compte: jugees[0].compte, reserves: [...new Set(reserves)] };
}
