// Lot ouverture-entites-2026-1 (23/12/2026) : ouverture d'une société au 1er janvier N+1 tirée du grand livre du cabinet de N.
// POST /api/compta?op=ouvertureentite&an=N&entite=E, robot « Journal de banque » après la lecture des pièces de N. Lit deux jeux par clé
// (gl-<e>, liasse-<e>) et l'existence d'un FEC de N ; aucun document relu. Calcul : compta/preuves/ouverture-entite.js. Écrit une clé,
// toujours écrasée : base-ouverture-<e>:<N+1> { calcul, sources, erreur? | ouverture }. Source disparue ou illisible = l'erreur remplace
// l'ancien résultat ; lecture ratée = rien d'écrit. Réponse : codes et nombres. Cas : docs/lancements/LOT-ouverture-entites-2026-1.json.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { depotSupabase } from './_pieces.js';
import { porteEcriture } from './_porte.js';
import { LIASSE_IS } from './_config.js';
import { journalDe } from '../compta/faits/journal.js';
import { VERSION_INVENTAIRE } from '../compta/faits/inventaire-entite.js';
import { VERSION_OUVERTURE_ENTITE, ouvertureEntite } from '../compta/preuves/ouverture-entite.js';

const req = createRequire(import.meta.url);
const TIERS = req('../config/ouverture-entites.json').tiers;
export const CLE_OUVERTURE_ENTITE = (/** @type {string} */ entite, /** @type {number} */ an) => `base-ouverture-${entite.toLowerCase()}:${an + 1}`;

const canon = (/** @type {any} */ v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const sha = (/** @type {any} */ v) => createHash('sha256').update(canon(v) ?? 'null').digest('hex');
const empreinte = (/** @type {any} */ v) => sha([v.an ?? null, v.exercice_clos ?? null, v.entite ?? null, v.sources ?? null, v.erreur ?? null, v.ouverture ?? null]);

/** jeu actif ; déclaré mais introuvable = { perdu: true } ; une panne de lecture lève @param {any} faits @param {string} mot @param {number} an */
async function jeuDe(faits, mot, an) {
  try { return { jeu: await faits.jeuActif(mot, an), perdu: false }; } catch (e) {
    if (/: jeu .* introuvable$/.test(String(e && /** @type {any} */ (e).message))) return { jeu: null, perdu: true };
    throw e;
  }
}

/**
 * Calcule et range ; réponse { ok, code?, deja?, statut?, depot?, raisons?, dits?, compteurs? } ; jamais une exception.
 * @param {number} an exercice clos @param {string} entite
 * @param {{ depot?: any, faits?: any, porte?: () => Promise<any>, maintenant?: () => string, tiers?: any, correspondance?: Record<string, string>, reglesLiasse?: any }} [d] tiers, correspondance, reglesLiasse : remplacés par les tests seulement
 * @returns {Promise<any>}
 */
export async function rangerOuvertureEntite(an, entite, d = {}) {
  try { return await ranger(an, entite, d); } catch { return { ok: false, code: 'lecture-ratee' }; }
}

/** @param {number} an @param {string} entite @param {any} d */
async function ranger(an, entite, d) {
  if (!Number.isInteger(an) || an < 2000 || an > 2100) return { ok: false, code: 'annee-illisible' };
  const E = String(entite || '').toUpperCase(), table = d.tiers || TIERS, tiers = Object.hasOwn(table, E) ? table[E] : null;
  const correspondance = d.correspondance || (tiers && (journalDe(E) || {}).correspondance);
  if (!tiers || !correspondance) return { ok: false, code: 'societe-inconnue' };
  const depot = d.depot || depotSupabase(), faits = d.faits || depot.faits || creerFaits(stockageQgEtat()), e = E.toLowerCase(), cle = CLE_OUVERTURE_ENTITE(E, an), regles = d.reglesLiasse || LIASSE_IS;
  const [gl, li, fec, ancien] = await Promise.all([jeuDe(faits, `gl-${e}`, an), jeuDe(faits, `liasse-${e}`, an), jeuDe(faits, `fec-${e}`, an), depot.etatLire(cle)]);
  const o = gl.perdu ? { erreur: 'grand-livre-illisible' } : !gl.jeu ? { erreur: 'grand-livre-absent' } : li.perdu ? { erreur: 'plaquette-illisible' }
    : ouvertureEntite({ an, gl: gl.jeu.valeur, liasse: li.jeu ? li.jeu.valeur : null, fecRange: !!fec.jeu || fec.perdu, tiers, correspondance, reglesLiasse: regles });
  const erreur = 'erreur' in o ? String(o.erreur) : null;
  if (erreur === 'grand-livre-absent' && !ancien) return { ok: true, code: erreur }; // rien à remplacer
  const sources = { gl: gl.jeu ? gl.jeu.cle : null, liasse: li.jeu ? li.jeu.cle : null, config_sha: sha([tiers, correspondance, regles]), versions: [VERSION_OUVERTURE_ENTITE, VERSION_INVENTAIRE] };
  const qui = { an: an + 1, exercice_clos: an, entite: E }, contenu = erreur ? { ...qui, sources, erreur } : { ...qui, sources, ouverture: o }, calcul = empreinte(contenu);
  const juste = (/** @type {any} */ v) => !!v && v.calcul === calcul && empreinte(v) === calcul;
  // la clé rangée ne correspond plus à sa propre empreinte : changée hors de ce programme ; dite, puis refaite
  const retouchee = !!ancien && empreinte(ancien) !== ancien.calcul, deja = juste(ancien);
  if (!deja) {
    try { await (d.porte || porteEcriture)(); } catch { return { ok: false, code: 'ecriture-refusee' }; }
    try {
      await depot.etatEcrire(cle, { maj: (d.maintenant || (() => new Date().toISOString()))(), calcul, ...contenu });
      if (!juste(await depot.etatLire(cle))) return { ok: false, code: 'ecriture-ratee' };
    } catch { return { ok: false, code: 'ecriture-ratee' }; }
  }
  if (erreur) return { ok: false, code: retouchee ? 'ouverture-retouchee' : erreur };
  const { statut, depot: preuveDepot, raisons, dits, compteurs } = /** @type {any} */ (o), code = retouchee ? 'ouverture-retouchee' : statut === 'ecart' ? 'ecart-plaquette' : null;
  return { ok: !code, ...(code ? { code } : {}), deja, statut, depot: preuveDepot, raisons, dits, compteurs };
}
