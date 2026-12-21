// Lot A-3a (21/12/2026, feuille de route actions 55 et 56) : jeu « taxe-tva » de l'exercice (taxe de séjour par bien × plateforme,
// statut TVA de chaque bien, tests bloquants « 0 taxe de séjour dans le 706 » et « 0 compte 445 en LMNP sauf bien assujetti
// prouvé ») rangé en faits par le robot « Classement » APRÈS l'op basebanque (POST /api/compta?op=taxefaits&an=AAAA).
// Entrées : jeux ACTIFS « airbnb », « abritel », des factures configurées, « classement » et « fec », et les faits des lignes des
// exports (lus en base, jamais téléchargés) ; calcul dans compta/faits/taxe-tva.js (fonction pure). Lu une fois : si le jeu actif
// « taxe-tva » a été calculé sur les mêmes jeux, la même config et la même version, rien n'est lu ni écrit.
// Réponse en comptes seulement (journal public des robots, aucun montant).
import { createRequire } from 'node:module';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { jeuTaxeTva, VERSION_TAXE_TVA } from '../compta/faits/taxe-tva.js';

const req = createRequire(import.meta.url);
const LMNP = req('../config/lmnp.json');
const TAXE_TVA = req('../config/taxe-tva.json');
const LECTEURS = req('../config/lecteurs.json');
const canon = (/** @type {any} */ x) => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const PAQUET = 100;

/** règles lues dans la config (gardées dans le jeu : il se refait depuis son seul contenu) */
export function configTaxeTva(lmnp = LMNP, cfg = TAXE_TVA, lecteurs = LECTEURS) {
  return {
    biens: (lmnp.biens || []).filter((/** @type {any} */ b) => b.type === 'bien').map((/** @type {any} */ b) => ({ id: b.id, nom: b.nomCourt || b.nom || b.id, ...(b.nuits ? { nuits: Object.fromEntries(['abritel', 'airbnb', 'booking', 'conciergerie', 'manque'].filter((k) => b.nuits[k] !== undefined).map((k) => [k, b.nuits[k]])) } : {}) })),
    taxe: cfg.taxeSejour, tva: cfg.tva, versions: { airbnb: lecteurs.airbnb, abritel: lecteurs.abritel }
  };
}

/** comptes du jeu « taxe-tva » pour la réponse (journal public : aucun montant) @param {any} c contenu du jeu */
export function comptes(c) {
  const compte = (/** @type {string} */ s) => c.taxe_sejour.filter((/** @type {any} */ x) => x.statut === s).length;
  const tva = (/** @type {string} */ s) => c.tva.filter((/** @type {any} */ x) => x.statut === s).length;
  return { ok: true, couples: c.taxe_sejour.length, plateforme: compte('plateforme'), utilisateur: compte('utilisateur'), aProuver: compte('a-prouver'), dans706: c.taxe_dans_706.length, aProuver706: c.a_prouver_706.length,
    tvaBiens: c.tva.length, tvaAssujettis: tva('assujetti'), tvaAProuver: tva('a-prouver'), tvaManquants: c.tva_manquants.length, comptes445: c.comptes_445.length, fec445: c.fec_445 };
}

/** jeux de factures nommés par la config (booking, conciergerie…) @param {any} taxe */
const jeuxFactures = (taxe) => [...new Set(Object.values(taxe.plateformes).filter((/** @type {any} */ p) => p.type === 'facture').flatMap((/** @type {any} */ p) => [...(p.jeux || []), ...Object.values(p.parBien || {}).flat()]))].map(String).sort();

/**
 * @param {number} an @param {{ faits?: ReturnType<typeof creerFaits>, config?: ReturnType<typeof configTaxeTva>, maintenant?: Date }} [d]
 */
export async function rangerTaxeTva(an, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const t0 = Date.now();
  const faits = d.faits || creerFaits(stockageQgEtat());
  const config = d.config || configTaxeTva();
  const exportsCfg = Object.values(config.taxe.plateformes).filter((/** @type {any} */ p) => p.type === 'export').map((/** @type {any} */ p) => String(p.jeu));
  const ids = [...new Set([...exportsCfg, ...jeuxFactures(config.taxe), 'classement', 'fec', 'taxe-tva'])];
  const actifs = Object.fromEntries(await Promise.all(ids.map(async (id) => /** @type {[string, any]} */ ([id, await faits.jeuActif(id, an)]))));
  const cles = Object.fromEntries(ids.filter((id) => id !== 'taxe-tva').map((id) => [id, actifs[id] ? actifs[id].cle : null]));
  const v = actifs['taxe-tva'] && actifs['taxe-tva'].valeur;
  if (v && v.version_code === VERSION_TAXE_TVA && canon(v.config) === canon(JSON.parse(JSON.stringify(config))) && canon(v.cles_jeux) === canon(cles)) {
    return { ...comptes(v), deja: true, ecrites: 0, ms: Date.now() - t0 }; // comptes relus dans le jeu rangé (ligne du journal complète)
  }
  /** @type {any} */ const entrees = { factures: {}, cles };
  for (const id of exportsCfg) {
    const a = actifs[id];
    if (!a) continue;
    const lignes = /** @type {any[]} */ (a.valeur.lignes || []);
    const ks = [...new Set(lignes.map((l) => l.fait).filter(Boolean))];
    /** @type {Record<string, any>} */ const fx = {};
    for (let i = 0; i < ks.length; i += PAQUET) for (const [k, x] of await faits.lire(ks.slice(i, i + PAQUET))) fx[k] = x;
    entrees[id] = { jeu: a.cle, lignes, faits: fx };
  }
  for (const id of jeuxFactures(config.taxe)) if (actifs[id]) entrees.factures[id] = { jeu: actifs[id].cle, lignes: actifs[id].valeur.lignes || [] };
  if (actifs.classement) entrees.classement = { jeu: actifs.classement.cle, lignes: actifs.classement.valeur.lignes || [] };
  if (actifs.fec) {
    const fec = await faits.faitsDuDoc('fec', actifs.fec.valeur.doc, { max: 200000 });
    entrees.fec = { jeu: actifs.fec.cle, comptes445: fec.filter(([, x]) => new RegExp(config.tva.comptes).test(String(x.compte_fec || ''))).length };
  }
  const { jeu, fin } = jeuTaxeTva(an, entrees, config, d.maintenant || new Date());
  const base = comptes(jeu[1]);
  if (actifs['taxe-tva'] && actifs['taxe-tva'].cle === jeu[0]) return { ...base, deja: true, ecrites: 0, ms: Date.now() - t0 };
  const r = await faits.ajouter([jeu, fin]);
  return { ...base, deja: false, ecrites: r.ecrites, ms: Date.now() - t0 };
}
