// Lot base 3 (21/12/2026) : exports d'une plateforme (« abritel », compta/faits/abritel.js ; lot base 3g : « airbnb », compta/faits/airbnb.js) de l'exercice rangés en
// faits par api/_faits.js, sur demande du robot « Comptes intermédiaires » (POST /api/compta?op=plateformefaits&source=<id
// de config/intermediaires.json>&an=AAAA). Lu une fois :
// si le jeu actif a été calculé sur les mêmes fichiers (id + date de modification OneDrive), les mêmes règles de config et
// le même jeu « fec », rien
// n'est téléchargé ni écrit. Réponse en comptes seulement (aucun montant : journal public des robots).
import { creerFaits, stockageQgEtat } from './_faits.js';
import { faitsAbritel, jeuAbritel, VERSION_ABRITEL } from '../compta/faits/abritel.js';
import { faitsAirbnb, jeuAirbnb, VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { INTERMEDIAIRES, listerPieces, telechargerItem } from './_compta_intermediaires.js';

/** faits « fec » du jeu actif de l'exercice (ou null s'il n'y en a pas) */
export async function faitsFecActifs(/** @type {ReturnType<typeof creerFaits>} */ faits, /** @type {number} */ an) {
  const actif = await faits.jeuActif('fec', an);
  if (!actif) return { fec: null, jeuFec: null };
  return { fec: await faits.faitsDuDoc('fec', actif.valeur.doc, { max: 200000 }), jeuFec: actif.cle };
}

/** règles de config dont dépend le jeu (gardées dans le jeu : il se refait depuis son seul contenu) */
const reglesAbritel = (/** @type {any} */ s) => ({ annee: s.annee ?? null, proprietes: s.proprietes ?? null, fec: s.fec ?? null, devise: s.devise ?? null });
const reglesAirbnb = (/** @type {any} */ s) => ({ annee: s.annee ?? null, annonces: s.annonces ?? null, fec: s.fec ?? null, devise: s.devise ?? null, date_export: s.date_export ?? null, types_avec_frais: s.types_avec_frais ?? null });
/** lecteurs d'exports (CSV) rangés en faits : nom du lecteur (config/intermediaires.json › sources[].faits.lecteur, sinon l'id) → lecteur */
export const LECTEURS_PLATEFORMES = {
  abritel: { faits: faitsAbritel, jeu: jeuAbritel, version: VERSION_ABRITEL, regles: reglesAbritel },
  airbnb: { faits: faitsAirbnb, jeu: jeuAirbnb, version: VERSION_AIRBNB, regles: reglesAirbnb }
};
const lecteurDe = (/** @type {any} */ s) => { const n = String((s && s.faits && s.faits.lecteur) || (s && s.id) || ''); return Object.hasOwn(LECTEURS_PLATEFORMES, n) ? LECTEURS_PLATEFORMES[/** @type {keyof typeof LECTEURS_PLATEFORMES} */ (n)] : null; };
/**
 * Lot base 3g : sources lisibles par chercher_base (table « plateformes ») : celles de la config rangées en faits par un export
 * (type « plateforme ») ou par des factures (type « facture »). Nom dans q = l'id de la source ou le nom de son lecteur
 * (un nom de lecteur partagé par deux sources n'en désigne aucune : l'id est alors exigé).
 * @param {any[]} [sources] @returns {Record<string, string>} nom → id de source
 */
export function nomsPlateformes(sources = /** @type {any[]} */ (INTERMEDIAIRES.sources)) {
  const s = sources.filter((/** @type {any} */ x) => x.faits && ['plateforme', 'facture'].includes(x.faits.type));
  /** @type {Record<string, string>} */ const noms = {};
  const parLecteur = new Map();
  for (const x of s) { const l = String(x.faits.lecteur || x.id); parLecteur.set(l, [...(parLecteur.get(l) || []), x.id]); }
  for (const [l, ids] of parLecteur) if (ids.length === 1) noms[l] = ids[0];
  for (const x of s) noms[x.id] = x.id;
  return noms;
}
const canon = (/** @type {any} */ x) => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

/**
 * @param {string} at @param {number} an @param {string} id source de config/intermediaires.json qui a un lecteur en faits
 * @param {{ faits?: ReturnType<typeof creerFaits>, lister?: typeof listerPieces, telecharger?: typeof telechargerItem, source?: any, maintenant?: Date }} [d]
 */
export async function rangerPlateforme(at, an, id, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const t0 = Date.now();
  const source = d.source || INTERMEDIAIRES.sources.find((/** @type {any} */ s) => s.id === id);
  if (!source) return { ok: false, erreur: 'source absente de la configuration' };
  const lecteur = lecteurDe({ ...source, id });
  if (!lecteur) return { ok: false, erreur: 'source sans lecteur en faits' };
  const faits = d.faits || creerFaits(stockageQgEtat());
  const liste = await (d.lister || listerPieces)(at, an);
  const s0 = /** @type {any} */ ((liste.sources || []).find((/** @type {any} */ s) => s.id === id) || {});
  // exports de l'année et de l'année précédente : un paiement de l'exercice peut être dans l'export de l'an d'avant
  const vus = new Set();
  const fichiers = /** @type {{ id: string, nom: string, modifie?: string }[]} */ ([...(s0.annee || []), ...(s0.precedente || [])]).filter((f) => !vus.has(f.id) && vus.add(f.id));
  if (!fichiers.length) return { ok: false, erreur: 'aucun export de l\'exercice dans OneDrive' };
  const regles = lecteur.regles(source);
  const [actif, jeuFecActif] = await Promise.all([faits.jeuActif(id, an), faits.jeuActif('fec', an)]);
  const v = actif && actif.valeur;
  const memes = v && v.version_code === lecteur.version && v.jeu_fec === (jeuFecActif ? jeuFecActif.cle : null) && canon(v.config) === canon(regles) && v.docs.length === fichiers.length
    && fichiers.every((f) => f.modifie && v.docs.some((/** @type {any} */ x) => x.id === f.id && x.modifie === f.modifie));
  if (memes) return { ok: true, deja: true, fichiers: fichiers.length, lignes: v.lignes.length, telecharges: 0, ecrites: 0, ms: Date.now() - t0 };
  const exports = [];
  /** @type {Map<string, any>} */ const paires = new Map(); // deux fichiers au contenu identique : mêmes clés, envoyées une fois
  for (const f of fichiers) {
    const octets = await (d.telecharger || telechargerItem)(at, f.id);
    const { doc, faits: l } = lecteur.faits({ octets, nom: f.nom, id: f.id, modifie: f.modifie });
    if (!paires.has(doc[0]) && !(await faits.lire([doc[0]])).has(doc[0])) paires.set(doc[0], doc[1]);
    for (const [k, x] of l) paires.set(k, x);
    exports.push({ doc: doc[0], id: f.id, nom: f.nom, modifie: f.modifie || null, faits: l, courant: (s0.annee || []).some((/** @type {any} */ x) => x.id === f.id) });
  }
  if (exports.every((e) => !e.faits.length)) return { ok: false, erreur: 'exports sans aucune ligne : étape non tenue, rien écrit' };
  const fec = await faitsFecActifs(faits, an);
  const { jeu, fin } = lecteur.jeu(an, exports, { ...source, ...regles }, fec, d.maintenant || new Date());
  paires.set(jeu[0], jeu[1]);
  if (!(actif && actif.cle === jeu[0])) paires.set(fin[0], fin[1]);
  const r = await faits.ajouter([...paires]);
  const c = jeu[1].comparaison;
  return { ok: true, deja: false, fichiers: fichiers.length, telecharges: fichiers.length, lignes: jeu[1].lignes.length, doublons: jeu[1].doublons ?? 0, aProuver: jeu[1].a_prouver.length,
    horsExercice: jeu[1].hors_exercice, fecAbsent: !fec.fec, totauxEgauxFec: Object.values(c).filter((/** @type {any} */ x) => x.ecart === 0).length, totaux: Object.keys(c).length, ecrites: r.ecrites, ms: Date.now() - t0 };
}
/** @param {string} at @param {number} an @param {Parameters<typeof rangerPlateforme>[3]} [d] */
export const rangerAbritel = (at, an, d) => rangerPlateforme(at, an, 'abritel', d);

/** Lecture pour chercher_base (table « plateformes ») : vue à plat du jeu actif d'une source, sans aucun calcul nouveau */
export async function lignesPlateforme(/** @type {string} */ plateforme, /** @type {number} */ an, faits = creerFaits(stockageQgEtat())) {
  const actif = await faits.jeuActif(plateforme, an);
  if (!actif) return { lignes: [], jeu: null, comparaison: null, a_prouver: [], complet: false, biens: [] };
  const v = actif.valeur;
  // biens connus = ceux des règles gardées dans le jeu (un bien sans ligne dans l'exercice reste reconnu)
  const biens = Array.isArray(v.biens) ? v.biens : Object.values((v.config && v.config.proprietes) || {});
  // complet seulement si aucune ligne de l'exercice n'est restée « à prouver » (propriété inconnue, montants incohérents, sans date…)
  return { lignes: v.lignes, jeu: actif.cle, comparaison: v.comparaison, a_prouver: v.a_prouver, hors_exercice: v.hors_exercice, config: v.config, biens, revenu: v.revenu || null, libelle_revenu: v.libelle_revenu || null, complet: v.a_prouver.length === 0 };
}
