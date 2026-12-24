// Lot A26j-6 (étape 26, 24/12/2026) : abonnement mensuel (internet) prouvé mois par mois par sa facture et son prélèvement.
// La réserve « dette ou créance des à-nouveaux pas encore soldée » tombe quand la facture elle-même dit que le paiement est une charge de
// l'exercice : une seule facture de l'opérateur, du même montant, datée de février à novembre, payée dans le délai. Janvier et décembre
// restent à prouver : leur période peut toucher deux exercices (choix lmnp-journal-passage). Liste fermée de règles : config/journal-entites.json
// › lmnp.abonnements. Limites écrites : un remboursement après le 31/12 n'est pas vu ;
// une seconde facture du mois reliée à aucun prélèvement non plus. Fonctions pures, centimes. Cas : docs/lancements/LOT-A26j-6.json.

import { pieceVerifiee } from './piece-verifiee.js';

const mots = (/** @type {any} */ s) => ` ${String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
const dit = (/** @type {any} */ texte, /** @type {string[]} */ liste) => liste.some((m) => mots(texte).includes(mots(m)));
const net = (/** @type {any} */ s) => mots(s).replace(/ /g, '');
const dateOk = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const jours = (/** @type {string} */ de, /** @type {string} */ a) => (Date.parse(a) - Date.parse(de)) / 86400000;
const liste = (/** @type {any} */ l) => Array.isArray(l) && l.length > 0 && l.every((x) => typeof x === 'string' && net(x) !== '');

/** règles du classement dont chaque prélèvement est jugé sur sa facture ; [] si la configuration est absente ou mal formée @param {any} b @returns {string[]} */
export function reglesAbonnements(b) {
  if (!b || !Array.isArray(b.regles) || !liste(b.themes) || !liste(b.arrets) || !Number.isInteger(b.delai_jours) || b.delai_jours < 0) return [];
  return b.regles.filter((/** @type {any} */ r) => r && typeof r.regle === 'string' && liste(r.vendeur)).map((/** @type {any} */ r) => r.regle);
}

/**
 * Jugement de chaque prélèvement d'un abonnement de la liste : null = prouvé, sinon la raison. Une ligne absente du résultat n'est pas jugée ici.
 * @param {{ an: number, cfg: any, regles: Map<string, any>, unites: any[], verdicts: any, pieces: any, ouvertures: any[], deja: Set<number> }} e
 *   unites : lignes entières du classement ; pieces : contextePieces (pièces par clé, biens par nom, crédits) ; ouvertures : à-nouveaux ;
 *   deja : montants déjà en charge ou en dette dans les écritures reçues et les à-nouveaux
 * @returns {Map<string, string | null>}
 */
export function abonnementsPayes(e) {
  const { an, cfg } = e, b = cfg.abonnements, ids = new Set(reglesAbonnements(b)), /** @type {Map<string, string | null>} */ out = new Map();
  if (!ids.size || !e.verdicts || !e.verdicts.ok || !e.pieces.parCle || !e.pieces.biens) return out;
  const siennes = e.unites.filter((u) => u && ids.has(String(u.regle)) && Number.isInteger(u.montant) && u.montant < 0).map((u) => {
    const vs = e.verdicts.parLigne.get(String(u.id)) || [], cles = vs.flatMap((/** @type {any} */ v) => (v && v.verdict === 'reliee' && Array.isArray(v.pieces) ? v.pieces.map(String) : []));
    return { u, cles, trouvees: /** @type {any[]} */ (cles.flatMap((/** @type {string} */ c) => e.pieces.parCle.get(c) || [])) };
  });
  // même montant chaque mois : une copie, ou une facture reliée deux fois, prouverait le mois d'une autre
  /** @type {Map<string, number>} */ const parMois = new Map(), moisDe = (/** @type {any} */ u, /** @type {any} */ p) => `${u.regle}|${String(p.date).slice(0, 7)}`;
  for (const { u, trouvees } of siennes) for (const p of trouvees) parMois.set(moisDe(u, p), (parMois.get(moisDe(u, p)) || 0) + 1);
  /** @type {Map<string, number>} */ const parNumero = new Map(), numeroDe = (/** @type {any} */ u, /** @type {any} */ p) => `${u.regle}|${net(p.numero)}`;
  for (const { u, trouvees } of siennes) for (const p of trouvees) if (net(p.numero)) parNumero.set(numeroDe(u, p), (parNumero.get(numeroDe(u, p)) || 0) + 1);
  const dettes = e.ouvertures.filter((o) => o && /^(4|1648|1688)/.test(String(o.compte)));
  /** @type {Map<string, number>} */ const parTiers = new Map(), solde = (/** @type {any} */ o) => (o.debit || 0) - (o.credit || 0);
  for (const o of dettes) { const c = `${o.compte}|${o.aux || o.auxLib || ''}`; parTiers.set(c, (parTiers.get(c) || 0) + solde(o)); }
  const ouverts = new Set([...dettes.map(solde), ...parTiers.values()].map(Math.abs));
  for (const { u, cles, trouvees } of siennes) out.set(String(u.id), juger(u, cles, trouvees));
  return out;

  /** @param {any} u @param {string[]} cles @param {any[]} trouvees @returns {string | null} */
  function juger(u, cles, trouvees) {
    const r = b.regles.find((/** @type {any} */ x) => x && x.regle === u.regle), bien = ((e.regles.get(u.regle) || {}).categorie || {}).bien, ttc = -u.montant, p = trouvees[0];
    if (cles.length !== 1) return 'abonnement : une seule facture attendue pour le prélèvement';
    if (trouvees.length !== 1) return 'abonnement : facture introuvable ou en double';
    if (p.type !== 'facture') return 'abonnement : la pièce n\'est pas une facture';
    if (p.domaine !== 'lmnp') return 'abonnement : pièce d\'une autre entité';
    if (!b.themes.some((/** @type {string} */ t) => net(t) === net(p.theme))) return 'abonnement : nature de la pièce différente';
    if (!dit(p.vendeur, r.vendeur)) return 'abonnement : vendeur différent ou non lu';
    const memeBien = (/** @type {any} */ x) => !!bien && e.pieces.biens.get(net(x)) === e.pieces.biens.get(net(bien)) && e.pieces.biens.has(net(bien));
    if (!memeBien(p.bien) || (p.bien_du_dossier && !memeBien(p.bien_du_dossier))) return 'abonnement : facture d\'un autre bien ou sans bien';
    if (p.devise !== 'EUR') return 'abonnement : devise non lue ou autre que l\'euro';
    if (p.montant !== ttc || !pieceVerifiee(p)) return 'abonnement : montant de la facture différent ou non vérifié';
    if (!dateOk(p.date) || !p.date.startsWith(`${an}-`)) return 'abonnement : facture d\'un autre exercice ou sans date';
    if (['01', '12'].includes(p.date.slice(5, 7))) return 'abonnement : facture de janvier ou de décembre, période à cheval sur deux exercices possible';
    if (jours(p.date, u.date) < 0 || jours(p.date, u.date) > b.delai_jours) return 'abonnement : prélèvement hors du délai de la facture';
    if ([p.periode_du, p.periode_au].some((d) => d !== null && d !== undefined && !(dateOk(d) && d.startsWith(`${an}-`)))) return 'abonnement : période de la facture hors de l\'exercice ou illisible';
    if (dit(p.remarque, [...cfg.comptes_pieces.doutes, ...b.arrets]) || (mots(p.remarque).match(/\b20\d\d\b/g) || []).some((a) => a !== String(an))) return 'abonnement : remarque de lecture à trancher';
    if ((parMois.get(moisDe(u, p)) || 0) > 1) return 'abonnement : deux factures ou deux prélèvements pour le même mois';
    if (net(p.numero) && (parNumero.get(numeroDe(u, p)) || 0) > 1) return 'abonnement : même numéro de facture pour deux prélèvements';
    if (ouverts.has(ttc)) return 'abonnement : dette ou créance des à-nouveaux du même montant';
    if (dettes.some((o) => dit([o.aux, o.auxLib, o.lib, o.compteLib].filter(Boolean).join(' '), r.vendeur))) return 'abonnement : dette ou créance des à-nouveaux du même opérateur';
    if (e.deja.has(ttc)) return 'abonnement : charge ou dette du même montant déjà dans une autre écriture';
    if (e.pieces.credits.some((/** @type {any} */ c) => c.montant === ttc && jours(u.date, c.date) >= 0 && jours(u.date, c.date) <= cfg.comptes_pieces.delai_remboursement_jours)) return 'abonnement : crédit du même montant dans les jours qui suivent, remboursement possible';
    return null;
  }
}
