// Lot A-3a (21/12/2026, feuille de route actions 55 et 56) : jeu « taxe-tva » de l'exercice (taxe de séjour par bien × plateforme,
// statut TVA de chaque bien, tests bloquants « 0 taxe de séjour dans le 706 » et « 0 compte 445 en LMNP sauf bien assujetti
// prouvé ») rangé en faits par le robot « Classement » APRÈS l'op basebanque (POST /api/compta?op=taxefaits&an=AAAA).
// Entrées : jeux ACTIFS « airbnb », « abritel », des factures configurées, « classement » et « fec », et les faits des lignes des
// exports (lus en base, jamais téléchargés). Lot A-55-56 (22/12/2026) : + relevés de taxe des plateformes (config/taxe-tva.json › pieces),
// listés dans OneDrive à chaque passage et lus une fois (api/_compta_pieces_nuits.js), et pièces du jeu « nuits ». Panne = rien d'écrit. Calcul dans compta/faits/taxe-tva.js (fonction pure). Lu une fois : si le jeu actif
// « taxe-tva » a été calculé sur les mêmes jeux, la même config et la même version, rien n'est lu ni écrit.
// Réponse en comptes seulement (journal public des robots, aucun montant).
import { createRequire } from 'node:module';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { jeuTaxeTva, VERSION_TAXE_TVA } from '../compta/faits/taxe-tva.js';
import { directsDe } from '../compta/faits/preuve-nuits.js';
import { faitsPaiementsAbritel, faitsTaxeAbritel, faitsVersementsBooking, VERSION_PAIEMENT_ABRITEL, VERSION_TAXE_ABRITEL, VERSION_VERSEMENT_BOOKING } from '../compta/faits/releves-taxe.js';
import { faitsExportBooking, VERSION_EXPORT_BOOKING } from '../compta/faits/export-booking.js';
import { faitsAirbnb, VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { LMNP_BRUT as LMNP } from './_brut.js';
import { listerPiecesNuits, lirePiecesNuits, memesPieces, typeDe } from './_compta_pieces_nuits.js';

const req = createRequire(import.meta.url);
const TAXE_TVA = req('../config/taxe-tva.json');
const LECTEURS = req('../config/lecteurs.json');
const canon = (/** @type {any} */ x) => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const INTER = req('../config/intermediaires.json');
const PAQUET = 100;

/** sorte de pièce (config/taxe-tva.json › pieces.sources) → type de fait, version et lecteur */
const SORTES = /** @type {Record<string, { type: string, version: string, lire: (f: any) => any }>} */ ({
  'taxe-abritel': { type: 'taxe-abritel', version: VERSION_TAXE_ABRITEL, lire: faitsTaxeAbritel },
  'paiements-abritel': { type: 'paiement-abritel', version: VERSION_PAIEMENT_ABRITEL, lire: faitsPaiementsAbritel },
  'versements-booking': { type: 'versement-booking', version: VERSION_VERSEMENT_BOOKING, lire: faitsVersementsBooking },
  'export-booking': { type: 'export-booking', version: VERSION_EXPORT_BOOKING, lire: faitsExportBooking },
  'airbnb-autre-profil': { type: 'airbnb', version: VERSION_AIRBNB, lire: faitsAirbnb }
});
/** lecteur donné à api/_compta_pieces_nuits.js ; garde le bien du dossier et la date écrite dans le nom (motif « jour », groupe 1) */
export const LECTEUR_TAXE = {
  sortes: Object.keys(SORTES), typeDe: (/** @type {string} */ s) => SORTES[s].type, versionDe: (/** @type {string} */ s) => SORTES[s].version, lire: (/** @type {any} */ f, /** @type {any} */ fichier) => SORTES[f.sorte].lire(fichier),
  garder: (/** @type {any} */ s, /** @type {string} */ nom) => ({ ...(s.bien ? { bien: s.bien } : {}), ...(s.jour ? { jour: (new RegExp(s.jour).exec(nom) || [])[1] || null } : {}) })
};

/** règles lues dans la config (gardées dans le jeu : il se refait depuis son seul contenu) ; an : une source qui commence plus tard (« depuis ») est
 * écartée, la configuration d'une année d'avant ne bouge pas @param {any} [lmnp] @param {any} [cfg] @param {any} [lecteurs] @param {any} [inter] @param {number} [an] */
export function configTaxeTva(lmnp = LMNP, cfg = TAXE_TVA, lecteurs = LECTEURS, inter = INTER, an = 0) {
  const src = (/** @type {string} */ id) => (inter.sources || []).find((/** @type {any} */ s) => s.id === id) || {}, ab = src('abritel'), pn = inter.piecesNuits || {};
  return {
    biens: (lmnp.biens || []).filter((/** @type {any} */ b) => b.type === 'bien').map((/** @type {any} */ b) => ({ id: b.id, nom: b.nomCourt || b.nom || b.id, ...(b.nuits ? { nuits: Object.fromEntries(['abritel', 'airbnb', 'booking', 'conciergerie', 'manque', 'directs'].filter((k) => b.nuits[k] !== undefined).map((k) => [k, k === 'directs' && an ? directsDe(b.nuits[k], an) : b.nuits[k]])) } : {}) })),
    taxe: cfg.taxeSejour, tva: cfg.tva, versions: { airbnb: lecteurs.airbnb, abritel: lecteurs.abritel },
    // règles déjà écrites pour les nuits et les exports, réutilisées telles quelles
    lecture: { devise: ab.devise ?? null, proprietes: ab.proprietes ?? {}, statutsAbritel: (ab.nuits && ab.nuits.statuts) || {}, statutsBooking: pn.statuts || {}, codes_postaux: pn.codes_postaux || {}, typesAirbnb: src('airbnb').types || {} },
    pieces: cfg.pieces ? { sources: cfg.pieces.sources.filter((/** @type {any} */ s) => !s.depuis || an >= s.depuis) } : null
  };
}

/** comptes du jeu « taxe-tva » pour la réponse (journal public : aucun montant) @param {any} c contenu du jeu */
export function comptes(c) {
  const compte = (/** @type {string} */ s) => c.taxe_sejour.filter((/** @type {any} */ x) => x.statut === s).length;
  const tva = (/** @type {string} */ s) => c.tva.filter((/** @type {any} */ x) => x.statut === s).length;
  return { ok: true, couples: c.taxe_sejour.length, plateforme: compte('plateforme'), utilisateur: compte('utilisateur'), aProuver: compte('a-prouver'), sansObjet: compte('sans-objet'), dans706: c.taxe_dans_706.length, aProuver706: c.a_prouver_706.length, directsNonDeclares: (c.directs_non_declares || []).length,
    tvaBiens: c.tva.length, tvaAssujettis: tva('assujetti'), tvaFranchise: tva('franchise'), tvaAutres: (c.tva_autres || []).filter((/** @type {any} */ x) => x.statut === 'a-prouver').length, tvaAProuver: tva('a-prouver'), tvaManquants: c.tva_manquants.length, comptes445: c.comptes_445.length, fec445: c.fec_445 };
}

/** jeux de factures nommés par la config (booking, conciergerie, total perçu, autoliquidation) @param {any} taxe @param {any} tva */
const jeuxFactures = (taxe, tva) => [...new Set([...(taxe.autresProfils || []).map((/** @type {any} */ x) => x.total.jeu), ...((tva.autoliquidation && tva.autoliquidation.regles) || []).map((/** @type {any} */ x) => x.jeu), ...Object.values(taxe.plateformes).filter((/** @type {any} */ p) => p.type === 'facture').flatMap((/** @type {any} */ p) => [...(p.jeux || []), ...Object.values(p.parBien || {}).flat()])])].map(String).sort();

/**
 * @param {number} an @param {{ faits?: ReturnType<typeof creerFaits>, config?: ReturnType<typeof configTaxeTva>, maintenant?: Date, at?: string, lister?: any, telecharger?: any, base?: boolean }} [d]
 *   at : jeton OneDrive, obligatoire dès que la config a des pièces, sauf base
 *   base : relevés des plateformes repris du jeu actif, sans OneDrive (lot recalcul-base) ; le nouveau jeu dit « liste_reprise »
 */
export async function rangerTaxeTva(an, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const t0 = Date.now();
  const faits = d.faits || creerFaits(stockageQgEtat());
  const config = d.config || configTaxeTva(undefined, undefined, undefined, undefined, an);
  const exportsCfg = Object.values(config.taxe.plateformes).filter((/** @type {any} */ p) => p.type === 'export').map((/** @type {any} */ p) => String(p.jeu));
  const ids = [...new Set([...exportsCfg, ...jeuxFactures(config.taxe, config.tva), 'classement', 'fec', 'nuits', 'taxe-tva'])];
  const actifs = Object.fromEntries(await Promise.all(ids.map(async (id) => /** @type {[string, any]} */ ([id, await faits.jeuActif(id, an)]))));
  const cles = Object.fromEntries(ids.filter((id) => id !== 'taxe-tva').map((id) => [id, actifs[id] ? actifs[id].cle : null]));
  // paiements Abritel des années voisines : un séjour à cheval peut y être payé (absent du jeu de l'exercice)
  /** @type {any[]} */ const voisins = [];
  for (const id of exportsCfg.filter((x) => x !== 'airbnb')) for (const a of [an - 1, an + 1]) { const v = await faits.jeuActif(id, a); cles[`${id}:${a}`] = v ? v.cle : null; if (v) voisins.push({ id, an: a, v }); }
  // réservations Booking des années voisines : même raison
  /** @type {{ an: number, v: any }[]} */ const nuitsVoisines = [];
  for (const a of [an - 1, an + 1]) { const x = await faits.jeuActif('nuits', a); cles[`nuits:${a}`] = x ? x.cle : null; if (x) nuitsVoisines.push({ an: a, v: x }); }
  if (config.pieces && !d.at && !d.base) throw new Error('taxe de séjour : jeton OneDrive absent, relevés des plateformes non listés');
  const dp = { ...d, piecesNuits: config.pieces, lecteur: LECTEUR_TAXE }, at = String(d.at);
  const v = actifs['taxe-tva'] && actifs['taxe-tva'].valeur, avant = /** @type {any[]} */ ((v && v.entrees && v.entrees.pieces) || []);
  const reprise = !!config.pieces && d.base === true;
  if (reprise && (!v || canon((v.config || {}).pieces) !== canon(config.pieces) || !avant.every((p) => SORTES[p.sorte] && p.version === SORTES[p.sorte].version))) {
    return { ok: false, erreur: 'relevés des plateformes jamais lus, ou leur liste ou leur lecteur a changé : passage complet nécessaire' };
  }
  const liste = config.pieces && !reprise ? await listerPiecesNuits(at, an, dp) : [];
  if (v && v.version_code === VERSION_TAXE_TVA && canon(v.config) === canon(JSON.parse(JSON.stringify(config))) && canon(v.cles_jeux) === canon(cles) && (reprise || (memesPieces(liste, avant) && !v.entrees.liste_reprise))) {
    return { ...comptes(v), deja: true, ecrites: 0, ms: Date.now() - t0 }; // comptes relus dans le jeu rangé (ligne du journal complète)
  }
  /** @type {any} */ const entrees = { factures: {}, cles };
  for (const id of exportsCfg) {
    const a = actifs[id];
    if (!a) continue;
    const lignes = /** @type {any[]} */ (a.valeur.lignes || []);
    const doutes = /** @type {any[]} */ (a.valeur.a_prouver || []), ks = [...new Set([...lignes, ...doutes].map((l) => l.fait).filter(Boolean))];
    /** @type {Record<string, any>} */ const fx = {};
    for (let i = 0; i < ks.length; i += PAQUET) for (const [k, x] of await faits.lire(ks.slice(i, i + PAQUET))) fx[k] = x;
    entrees[id] = { jeu: a.cle, lignes, a_prouver: doutes, faits: fx, hors_exercice: a.valeur.hors_exercice || 0 };
    // documents entiers : toutes les années de l'export (séjours à cheval sur deux exercices)
    const lire = async (/** @type {any} */ x) => ({ ...x, faits: await faits.faitsDuDoc(id, x.doc, { max: 50000 }) }), docs = a.valeur.docs || [];
    if (id === 'airbnb') {
      const c = a.valeur.config || {}, x = docs[0] ? await lire(docs[0]) : null; // export cumulé : le plus récent, premier de la liste
      if (x && x.faits.length) entrees[id].document = { faits: x.faits, annonces: c.annonces || {}, jour: ((c.date_export && new RegExp(c.date_export).exec(String(x.nom || ''))) || [])[1] || null };
      else entrees[id].document_perdu = true;
    } else {
      entrees[id].annees_voisines = voisins.filter((x) => x.id === id).map((x) => x.an);
      entrees[id].documents = await Promise.all([...new Map([...docs, ...voisins.filter((x) => x.id === id).flatMap((x) => x.v.valeur.docs || [])].map((x) => [x.doc, x])).values()].map(lire));
    }
  }
  for (const id of jeuxFactures(config.taxe, config.tva)) if (actifs[id]) entrees.factures[id] = { jeu: actifs[id].cle, lignes: actifs[id].valeur.lignes || [], a_prouver: actifs[id].valeur.a_prouver || [], revenu: actifs[id].valeur.revenu || null };
  // pièces du jeu « nuits » : réservations et relevés fiscaux annuels déjà rangés, relus en base
  const piecesDe = async (/** @type {any} */ jeu, /** @type {(p: any) => boolean} */ garder, /** @type {(sorte: string) => string} */ type = typeDe) => {
    const pieces = [];
    for (const p of ((jeu.entrees && jeu.entrees.pieces) || []).filter(garder)) pieces.push({ ...p, faits: p.doc ? await faits.faitsDuDoc(type(p.sorte), p.doc) : [] });
    return pieces;
  };
  if (actifs.nuits) {
    entrees.nuits = { jeu: actifs.nuits.cle, pieces: await piecesDe(actifs.nuits.valeur, () => true) };
  }
  entrees.nuits_voisines = [];
  for (const x of nuitsVoisines) entrees.nuits_voisines.push({ an: x.an, jeu: x.v.cle, pieces: await piecesDe(x.v.valeur, (p) => p.sorte === 'sejours') });
  const lues = reprise ? { pieces: await piecesDe(v, () => true, LECTEUR_TAXE.typeDe), paires: [] } : await lirePiecesNuits(at, liste, avant, faits, dp);
  entrees.pieces = lues.pieces;
  if (reprise) entrees.liste_reprise = true;
  if (actifs.classement) entrees.classement = { jeu: actifs.classement.cle, lignes: actifs.classement.valeur.lignes || [] };
  if (actifs.fec) {
    const fec = await faits.faitsDuDoc('fec', actifs.fec.valeur.doc, { max: 200000 });
    entrees.fec = { jeu: actifs.fec.cle, comptes445: fec.filter(([, x]) => new RegExp(config.tva.comptes).test(String(x.compte_fec || ''))).length };
  }
  const { jeu, fin } = jeuTaxeTva(an, entrees, config, d.maintenant || new Date());
  const base = comptes(jeu[1]);
  if (actifs['taxe-tva'] && actifs['taxe-tva'].cle === jeu[0]) return { ...base, deja: true, ecrites: 0, ms: Date.now() - t0 };
  const r = await faits.ajouter([...lues.paires, jeu, fin]);
  return { ...base, deja: false, ecrites: r.ecrites, ms: Date.now() - t0 };
}
