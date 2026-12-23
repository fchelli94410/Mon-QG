// Lot fec-forme-1 (étape 71, 23/12/2026) : forme du FEC d'une société, tirée de son journal rangé (jeu « journal-<e> »).
// POST /api/compta?op=formefec&an=N&entite=E, robot « Journal de banque » après journalentite. Lit deux jeux par clé (journal de N, FEC de
// N-1 pour les libellés) ; aucun document relu. Calcul : compta/preuves/forme-fec.js. Écrit une clé, toujours écrasée :
// base-fec-forme:<e>:<N> { calcul, sources, erreur? | forme } : codes et nombres seulement, jamais une ligne, un compte ni un montant.
// Jeu déclaré mais introuvable = l'erreur remplace l'ancien résultat ; panne de lecture = rien d'écrit. Cas : docs/lancements/LOT-fec-forme-1.json.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { depotSupabase } from './_pieces.js';
import { porteEcriture } from './_porte.js';
import { chiffresSociete } from './_config.js';
import { journalDe } from '../compta/faits/journal.js';
import { VERSION_FORME_FEC, formeFec } from '../compta/preuves/forme-fec.js';

const req = createRequire(import.meta.url);
const COMMUNS = req('../config/journal-entites.json').journaux_communs;
export const CLE_FORME = (/** @type {string} */ entite, /** @type {number} */ an) => `base-fec-forme:${entite.toLowerCase()}:${an}`;

const canon = (/** @type {any} */ v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const sha = (/** @type {any} */ v) => createHash('sha256').update(canon(v) ?? 'null').digest('hex');
const empreinte = (/** @type {any} */ v) => sha([v.sources ?? null, v.erreur ?? null, v.forme ?? null]);

/** jeu actif ; introuvable = { perdu: true } ; une panne de lecture lève @param {any} faits @param {string} mot @param {number} an */
async function jeuDe(faits, mot, an) {
  try { return { jeu: await faits.jeuActif(mot, an), perdu: false }; } catch (e) {
    if (/: jeu .* introuvable$/.test(String(e && /** @type {any} */ (e).message))) return { jeu: null, perdu: true };
    throw e;
  }
}

/**
 * Calcule et range ; réponse { ok, code?, deja?, statut?, ecritures?, lignes?, erreurs?, alertes?, dits? } ; jamais une exception.
 * @param {number} an @param {string} entite @param {{ depot?: any, faits?: any, porte?: () => Promise<any>, maintenant?: () => string, siren?: string | null }} [d] @returns {Promise<any>}
 */
export async function rangerFormeFec(an, entite, d = {}) {
  try { return await ranger(an, entite, d); } catch { return { ok: false, code: 'lecture-ratee' }; }
}

/** @param {number} an @param {string} entite @param {any} d */
async function ranger(an, entite, d) {
  if (!Number.isInteger(an) || an < 2000 || an > 2100) return { ok: false, code: 'annee-illisible' };
  const E = String(entite || '').toUpperCase(), cfg = /^[A-Z][A-Z0-9]{1,19}$/.test(E) ? journalDe(E) : null;
  if (!cfg) return { ok: false, code: 'societe-inconnue' }; // la location meublée (autre journal, étapes 63 et 77) n'est pas dans « entites »
  const depot = d.depot || depotSupabase(), faits = d.faits || depot.faits || creerFaits(stockageQgEtat()), e = E.toLowerCase(), cle = CLE_FORME(E, an);
  const [j, f, ancien] = await Promise.all([jeuDe(faits, `journal-${e}`, an), jeuDe(faits, `fec-${e}`, an - 1), depot.etatLire(cle)]);
  if (!j.jeu && !j.perdu && !ancien) return { ok: true, code: 'journal-absent' };
  const v = j.jeu && j.jeu.valeur, doc = f.jeu && f.jeu.valeur && f.jeu.valeur.doc;
  const avant = doc ? (await faits.faitsDuDoc('fec', doc, { max: 50000 })).map((/** @type {[string, any]} */ [, x]) => x) : [];
  const objet = (/** @type {any} */ x) => !!x && typeof x === 'object';
  const lisible = objet(v) && Array.isArray(v.ecritures) && v.ecritures.length && v.ecritures.every((/** @type {any} */ x) => objet(x) && Array.isArray(x.lignes) && x.lignes.every(objet));
  const erreur = !lisible ? 'journal-illisible' : f.perdu || (f.jeu && !avant.length) ? 'fec-avant-illisible' : null;
  const soc = chiffresSociete(e), siren = d.siren !== undefined ? d.siren : (soc && soc.identite && soc.identite.siren) || null;
  const sources = { journal: j.jeu ? j.jeu.cle : null, fec_avant: f.jeu ? f.jeu.cle : null, config_sha: sha([cfg, COMMUNS, siren]), version: VERSION_FORME_FEC };
  const contenu = erreur ? { sources, erreur } : { sources, forme: formeFec({ an, journal: v, cfg, communs: COMMUNS, fecAvant: avant, siren }) }, calcul = empreinte(contenu);
  const juste = (/** @type {any} */ x) => !!x && x.calcul === calcul && empreinte(x) === calcul, deja = juste(ancien);
  if (!deja) {
    try { await (d.porte || porteEcriture)(); } catch { return { ok: false, code: 'ecriture-refusee' }; }
    try {
      await depot.etatEcrire(cle, { an, entite: E, maj: (d.maintenant || (() => new Date().toISOString()))(), calcul, ...contenu });
      if (!juste(await depot.etatLire(cle))) return { ok: false, code: 'ecriture-ratee' };
    } catch { return { ok: false, code: 'ecriture-ratee' }; }
  }
  if (erreur) return { ok: false, code: erreur };
  return { ok: true, deja, .../** @type {any} */ (contenu).forme };
}
