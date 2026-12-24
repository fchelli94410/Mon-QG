// Lot 63h (étape 63, 24/12/2026) : causes d'écart avec le cabinet que ni un calcul ni une règle ne tranche. Claude propose
// (fec-causes-proposees:<an>), la personne connectée valide (fec-causes-ecrites:<an>) ; seules les causes validées sortent pour
// comparerFec() (fec-comptes.js), qui reste le seul contrôle de leur contenu. Une cause ne change aucun chiffre, aucune écriture, aucun
// statut : « expliqué », jamais « prouvé ». Fonctions pures, montants en centimes. Cas : docs/lancements/LOT-63h-causes-ecrites.json.
import { sha256 } from './cache-robot.js';
import { trie } from './ecarts-constates.js';
import { motifEcrit } from './fec-comptes.js';
import { dateOk, lireLigneFec } from './ligne-fec.js';

export const VERSION_PROPOSEES = 'fec-causes-proposees-1', VERSION_ECRITES = 'fec-causes-ecrites-1', LOT_MAX = 60;
/** ce qu'une personne peut trancher ; les autres types de comparerFec se calculent */
const TYPES = ['oubli', 'double', 'mauvaise-annee', 'charge-ou-immobilisation', 'charge-et-immobilisation', 'classement'];
/** « calcul| » est réservé aux causes calculées */
const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/, CLE = /^(appli|cabinet):./;
/** comptes d'attente : le compte final est inconnu, un manque de l'appli ne s'explique pas */
const ATTENTE = /^47[1-5]/;
/** bilan ou résultat : une ligne de sens inverse y contre-passe l'écriture ; ailleurs (tiers) c'est souvent son paiement */
const GESTION = /^[267]/;
/** achat ou vente « oublié » par le cabinet, mais inscrit ailleurs, compte d'attente compris */
const AILLEURS = /^([267]|47[1-5])/;
const EXPLOITANT = /^108/;

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const texte = (/** @type {any} */ x) => typeof x === 'string' && x.trim() !== '';
const idLisible = (/** @type {any} */ x) => typeof x === 'string' && ID.test(x);
const uniques = (/** @type {any[]} */ l) => new Set(l).size === l.length;
const montantsOk = (/** @type {any} */ l) => [l.debit, l.credit].every((m) => Number.isSafeInteger(m) && m >= 0) && (l.debit === 0) !== (l.credit === 0);
const ligneLisible = (/** @type {any} */ l) => objet(l) && typeof l.cle === 'string' && CLE.test(l.cle) && typeof l.compte === 'string' && /^\d{3,}$/.test(l.compte) && dateOk(l.date) && montantsOk(l)
  && !(l.cle.startsWith('appli:') && ATTENTE.test(l.compte));
/** lignes du cabinet qui portent l'autre inscription du même achat : pour ce seul type @param {any} c */
const jumellesLisibles = (c) => (c.type !== 'charge-et-immobilisation' ? c.jumelles === undefined : Array.isArray(c.jumelles) && c.jumelles.length > 0 && c.jumelles.every((/** @type {any} */ l) => ligneLisible(l) && l.cle.startsWith('cabinet:')) && uniques([...c.lignes, ...c.jumelles].map((/** @type {any} */ l) => l.cle)));
/** lignes citées et jumelles @param {any} c @returns {any[]} */
const nommees = (c) => [...c.lignes, ...(c.jumelles || [])];
const causeLisible = (/** @type {any} */ c) => objet(c) && idLisible(c.id) && TYPES.includes(c.type) && motifEcrit(c.motif) && [c.piece, c.bien].every((x) => x === null || texte(x))
  && Array.isArray(c.lignes) && c.lignes.length > 0 && c.lignes.every(ligneLisible) && uniques(c.lignes.map((/** @type {any} */ l) => l.cle)) && jumellesLisibles(c);
/** toute la proposition compte : un mot changé demande un nouveau regard @param {any} c */
export const empreinteCause = (c) => sha256(trie(c));

/** Propositions rangées : absentes, illisibles et vides sont trois réponses ; une cause illisible est comptée, les autres gardées.
 * @param {any} v @param {number} an @returns {{ ok: true, causes: any[], illisibles: number, ids: Set<string> } | { ok: false, code: string }} ids : ceux des causes illisibles */
export function lireProposees(v, an) {
  if (v === null || v === undefined) return { ok: false, code: 'propositions-absentes' };
  if (!objet(v) || v.version !== VERSION_PROPOSEES || v.an !== an || !texte(v.maj) || !Array.isArray(v.causes)) return { ok: false, code: 'propositions-illisibles' };
  const ids = v.causes.filter((/** @type {any} */ c) => objet(c) && texte(c.id)).map((/** @type {any} */ c) => c.id);
  if (!uniques(ids)) return { ok: false, code: 'propositions-illisibles' };
  const causes = v.causes.filter(causeLisible), bons = new Set(causes.map((/** @type {any} */ c) => c.id));
  return { ok: true, causes, illisibles: v.causes.length - causes.length, ids: new Set(ids.filter((/** @type {string} */ id) => !bons.has(id))) };
}

const valideeLisible = (/** @type {any} */ v, /** @type {string} */ id) => objet(v) && texte(v.empreinte) && texte(v.le) && v.auteur === 'utilisateur' && causeLisible(v.cause) && v.cause.id === id;
/** Causes validées : absentes = aucune ; toute autre forme, ou une autre année = illisibles, jamais « aucune » @param {any} v @param {number} an
 * @returns {{ ok: true, causes: Record<string, any>, historique: any[] } | { ok: false }} */
export function lireEcrites(v, an) {
  if (v === null || v === undefined) return { ok: true, causes: {}, historique: [] };
  const suite = (/** @type {any} */ h) => objet(h) && texte(h.le) && texte(h.id) && [h.avant, h.apres].every((c) => c === null || valideeLisible(c, h.id));
  if (!objet(v) || v.version !== VERSION_ECRITES || v.an !== an || !objet(v.causes) || !Object.entries(v.causes).every(([id, c]) => valideeLisible(c, id)) || !Array.isArray(v.historique) || !v.historique.every(suite)) return { ok: false };
  return { ok: true, causes: v.causes, historique: v.historique };
}

const etat = (/** @type {any} */ c) => c && { le: c.le, empreinte: c.empreinte };
const de = (/** @type {Record<string, any>} */ causes, /** @type {string} */ id) => (Object.hasOwn(causes, id) ? causes[id] : null);

/** Réponse de la route. Les lignes citées ne sont pas relues ici : « validée » ne veut pas dire « expliquée ». @param {any} proposees @param {any} ecrites @param {number} an */
export function vueCauses(proposees, ecrites, an) {
  const p = lireProposees(proposees, an), e = lireEcrites(ecrites, an), rangees = e.ok ? e.causes : {}, bons = new Set(p.ok ? p.causes.map((c) => c.id) : []);
  // validées dont la proposition n'est plus montrée : gardées, visibles et annulables
  const partis = Object.entries(rangees).filter(([id]) => !bons.has(id)).map(([id, c]) => ({ id, etat: !p.ok ? 'propositions' : p.ids.has(id) ? 'illisible' : 'retiree', ...etat(c), cause: c.cause }));
  const base = { an, illisibles: p.ok ? p.illisibles : null, partis, lignes_controlees: false };
  if (!e.ok || !p.ok) return { code: !e.ok ? 'ecrites-illisibles' : /** @type {any} */ (p).code, ...base, proposees: null, comptes: null };
  const lignes = p.causes.map((cause) => { const empreinte = empreinteCause(cause), c = de(rangees, cause.id); return { cause, empreinte, validee: etat(c), a_revoir: !!c && c.empreinte !== empreinte }; });
  const validees = lignes.filter((l) => l.validee && !l.a_revoir).length;
  return { code: null, ...base, proposees: lignes, comptes: { a_voir: lignes.length - validees, validees } };
}

/** Demande lisible, ou null : { causes: [{ id, empreinte, vu }], annuler?: true } ; vu = validation affichée, ou null @param {any} b @returns {{ annuler: boolean, causes: { id: string, empreinte: string | null, vu: any }[] } | null} */
export function demandeCauses(b) {
  if (!objet(b) || !Array.isArray(b.causes) || !b.causes.length || b.causes.length > LOT_MAX || ![undefined, true].includes(b.annuler)) return null;
  const annuler = b.annuler === true, vuOk = (/** @type {any} */ v) => v === null || (objet(v) && texte(v.le) && texte(v.empreinte));
  if (!b.causes.every((/** @type {any} */ c) => objet(c) && idLisible(c.id) && vuOk(c.vu) && (annuler ? c.empreinte === undefined : texte(c.empreinte)))) return null;
  const causes = b.causes.map((/** @type {any} */ c) => ({ id: c.id, empreinte: annuler ? null : c.empreinte, vu: etat(c.vu) }));
  return uniques(causes.map((/** @type {any} */ c) => c.id)) ? { annuler, causes } : null;
}

/** Tout, ou rien : une cause refusée = rien à écrire. Le texte écrit est celui de la base. @param {{ demande: any, proposees: any, ecrites: any, an: number, le: string }} e
 * @returns {{ statut: number, code: string, id: string | null } | { valeur: any, entrees: any[] }} entrees : une par cause changée, vide si tout est déjà rangé */
export function appliquerCauses({ demande, proposees, ecrites, an, le }) {
  const e = lireEcrites(ecrites, an);
  if (!e.ok) return { statut: 500, code: 'ecrites-illisibles', id: null };
  const p = demande.annuler ? null : lireProposees(proposees, an);
  if (p && !p.ok) return { statut: 409, code: p.code, id: null };
  /** @type {any[]} */ const entrees = []; let causes = e.causes;
  for (const { id, empreinte, vu } of demande.causes) {
    const non = (/** @type {string} */ code) => ({ statut: 409, code, id }), avant = de(causes, id), cause = p && p.causes.find((c) => c.id === id);
    if (p && !cause) return non('proposition-retiree');
    if (cause && empreinteCause(cause) !== empreinte) return non('proposition-changee');
    if (cause ? avant && avant.empreinte === empreinte : !avant) continue;
    if (trie(etat(avant)) !== trie(vu)) return non('choix-change');
    const { [id]: _avant, ...autres } = causes, citees = new Set(Object.values(autres).flatMap((c) => nommees(c.cause).map((/** @type {any} */ l) => l.cle)));
    // comparerFec refuserait les deux causes
    if (cause && nommees(cause).some((/** @type {any} */ l) => citees.has(l.cle))) return non('ligne-deja-citee');
    const apres = cause ? { empreinte, le, auteur: 'utilisateur', cause } : null;
    causes = apres ? { ...autres, [id]: apres } : autres; entrees.push({ le, id, avant, apres });
  }
  return { valeur: { version: VERSION_ECRITES, an, causes, historique: [...e.historique, ...entrees] }, entrees };
}

/** Lignes du journal de l'appli et du FEC du cabinet, par l'identifiant qu'une cause cite dans comparerFec(), au compte brut (avant tout
 * remplacement par le compte de l'exploitant). Une seule ligne illisible = aucune. @param {any} journal @param {any} fec
 * @returns {{ ok: true, lignes: Map<string, { compte: string, date: string, debit: number, credit: number, ecriture: string }> } | { ok: false, code: string, lignes?: undefined }} */
export function lignesActuelles(journal, fec) {
  /** @type {Map<string, any>} */ const lignes = new Map();
  const poser = (/** @type {string} */ cle, /** @type {any} */ l, /** @type {any} */ date, /** @type {string} */ ecriture) => {
    const compte = String(l.compte);
    if (lignes.has(cle) || !dateOk(date) || !/^\d{3,}$/.test(compte) || ![l.debit, l.credit].every(Number.isSafeInteger)) throw new Error('ligne');
    lignes.set(cle, { compte, date, debit: l.debit, credit: l.credit, ecriture });
  };
  try {
    if (journal.erreur || !journal.ecritures.length) throw new Error('journal');
    for (const e of journal.ecritures) { if (!texte(e.source)) throw new Error('source'); e.lignes.forEach((/** @type {any} */ l, /** @type {number} */ i) => poser(`appli:${e.source}#${i}`, l, e.date, `appli:${e.source}`)); }
  } catch { return { ok: false, code: 'journal-illisible' }; }
  try {
    if (!fec.length) throw new Error('fec');
    for (const brut of fec) { const { ligne, raisons } = lireLigneFec(brut); if (!ligne || raisons.length || !texte(ligne.cle)) throw new Error('ligne'); poser(`cabinet:${ligne.cle}`, ligne, ligne.date, `cabinet:${ligne.journal}|${ligne.ecriture}`); }
  } catch { return { ok: false, code: 'fec-illisible' }; }
  return { ok: true, lignes };
}

/** écritures dont une autre, du même côté, porte exactement les lignes inverses (contre-passées), quels que soient les comptes @param {Map<string, any>} lignes */
function contrePassees(lignes) {
  /** @type {Map<string, any[]>} */ const par = new Map();
  for (const l of lignes.values()) { const g = par.get(l.ecriture); if (g) g.push(l); else par.set(l.ecriture, [l]); }
  const forme = (/** @type {string} */ e, /** @type {any[]} */ g, /** @type {string} */ d, /** @type {string} */ c) => e.split(':', 1)[0] + g.map((l) => [l.compte, l[d], l[c]].join('|')).sort().join(';');
  const formes = new Set([...par].map(([e, g]) => forme(e, g, 'debit', 'credit')));
  return new Set([...par].filter(([e, g]) => formes.has(forme(e, g, 'credit', 'debit'))).map(([e]) => e));
}

/** compte les lignes de même côté, compte et montant @param {Map<string, any>} lignes */
function compteur(lignes) {
  /** @type {Map<string, number>} */ const n = new Map(), annule = new Map(), passees = contrePassees(lignes);
  /** @type {Set<string>} */ const comptesCabinet = new Set();
  const k = (/** @type {string} */ cote, /** @type {string} */ compte, /** @type {number} */ d, /** @type {number} */ c) => `${cote}|${compte}|${d}|${c}`, plus = (/** @type {Map<string, number>} */ m, /** @type {string} */ x) => m.set(x, (m.get(x) || 0) + 1);
  for (const [cle, l] of lignes) {
    const cote = cle.split(':', 1)[0]; plus(n, k(cote, l.compte, l.debit, l.credit)); if (cote === 'cabinet') comptesCabinet.add(l.compte);
    // en bilan ou en résultat, toute ligne inverse annule ; ailleurs, seulement celle d'une écriture contre-passée en entier (sinon c'est un paiement)
    if (GESTION.test(l.compte) || passees.has(l.ecriture)) plus(annule, k(cote, l.compte, l.credit, l.debit));
  }
  const reste = (/** @type {string} */ cote, /** @type {string} */ compte, /** @type {number} */ d, /** @type {number} */ c) => (n.get(k(cote, compte, d, c)) || 0) - (annule.get(k(cote, compte, d, c)) || 0);
  return { comptesCabinet, reste, enTrop: (/** @type {string} */ cote, /** @type {string} */ compte, /** @type {number} */ d, /** @type {number} */ c) => reste(cote, compte, d, c) - (n.get(k(cote === 'appli' ? 'cabinet' : 'appli', compte, d, c)) || 0) };
}

/**
 * Causes validées à donner à comparerFec(), sur les lignes du moment. Une cause est entière ou rien : une ligne absente, changée, ou qui n'est
 * plus en trop de son côté (contrepartie apparue, écriture contre-passée, achat « oublié » inscrit dans un autre compte) = à revoir.
 * Charge et immobilisation : une jumelle annulée ne laisse qu'une inscription, et les deux inscriptions dans l'appli (mêmes comptes) sont son erreur : à revoir.
 * Cette erreur n'est dite que si la ligne citée n'est plus en trop : un autre achat du même montant, seul chez le cabinet, la cacherait.
 * Limite : une contre-passation ou un achat inscrits en plusieurs lignes, ou dans une ligne groupée, ne se voient pas ici.
 * @param {any} ecrites @param {number} an @param {ReturnType<typeof lignesActuelles>} actuelles
 * @returns {{ ok: boolean, code: string | null, causes: any[], a_revoir: { id: string, raison: string }[] }}
 */
export function causesPourComparaison(ecrites, an, actuelles) {
  const e = lireEcrites(ecrites, an), non = (/** @type {string} */ code) => ({ ok: false, code, causes: [], a_revoir: [] });
  if (!e.ok) return non('ecrites-illisibles');
  if (!actuelles.ok) return non(actuelles.code);
  const { lignes } = actuelles, { enTrop, reste, comptesCabinet } = compteur(lignes), cote = (/** @type {any} */ l) => l.cle.split(':', 1)[0];
  const cleTrop = (/** @type {any} */ l) => trie([cote(l), l.compte, l.debit, l.credit]), comparees = (/** @type {any} */ c) => c.lignes.filter((/** @type {any} */ l) => !EXPLOITANT.test(l.compte));
  const lues = Object.values(e.causes).map(({ cause }) => {
    const vues = nommees(cause).map((/** @type {any} */ l) => [l, lignes.get(l.cle)]);
    const raison = vues.some(([, v]) => !v) ? 'ligne absente' : vues.some(([l, v]) => l.compte !== v.compte || l.date !== v.date || l.debit !== v.debit || l.credit !== v.credit) ? 'ligne changée' : null;
    return { cause, raison };
  });
  /** @type {Map<string, number>} */ const citees = new Map();
  for (const { cause } of lues.filter((x) => !x.raison)) for (const l of comparees(cause)) citees.set(cleTrop(l), (citees.get(cleTrop(l)) || 0) + 1);
  const ailleurs = (/** @type {any} */ l) => GESTION.test(l.compte) && [...comptesCabinet].some((c) => c !== l.compte && AILLEURS.test(c) && enTrop('cabinet', c, l.debit, l.credit) > 0);
  const apparue = (/** @type {any} */ c) => comparees(c).some((/** @type {any} */ l) => enTrop(cote(l), l.compte, l.debit, l.credit) < (citees.get(cleTrop(l)) || 0) || (c.type === 'oubli' && ailleurs(l)));
  /** @type {Map<string, number>} */ const parJumelle = new Map();
  for (const { cause } of lues.filter((x) => !x.raison)) for (const l of cause.jumelles || []) parJumelle.set(cleTrop(l), (parJumelle.get(cleTrop(l)) || 0) + 1);
  const annulee = (/** @type {any} */ c) => (c.jumelles || []).some((/** @type {any} */ l) => reste('cabinet', l.compte, l.debit, l.credit) < (parJumelle.get(cleTrop(l)) || 0));
  const chezNous = (/** @type {any} */ c) => !!c.jumelles && [...comparees(c), ...c.jumelles].every((/** @type {any} */ l) => reste('appli', l.compte, l.debit, l.credit) > 0);
  const motif = (/** @type {any} */ c) => (annulee(c) ? 'jumelle annulée' : !apparue(c) ? null : chezNous(c) ? 'charge et immobilisation dans l’appli' : 'contrepartie apparue');
  const triees = lues.map((x) => ({ ...x, raison: x.raison || motif(x.cause) }));
  return { ok: true, code: null, a_revoir: triees.flatMap(({ cause, raison }) => (raison ? [{ id: cause.id, raison }] : [])),
    causes: triees.filter((x) => !x.raison).map(({ cause: c }) => ({ id: c.id, type: c.type, motif: c.motif, piece: c.piece, bien: c.bien, lignes: c.lignes.map((/** @type {any} */ l) => l.cle), ...(c.jumelles ? { jumelles: c.jumelles.map((/** @type {any} */ l) => l.cle) } : {}) })) };
}
