// Lot ouverture-2026-1 (étape 66, 23/12/2026) : ouverture de la location meublée au 1er janvier N+1 = bilan N déposé, sans retouche.
// POST /api/compta?op=ouverturelmnp&an=N, corps { plaquette, accuse } (documents confirmés par le robot « Classement » dans ce passage).
// Lit par clé exacte le FEC de N (faits), la page 2033-A et l'accusé de dépôt de N déjà rangés ; aucun document relu. Calcul :
// compta/preuves/ouverture-suivante.js. Écrit une clé, toujours écrasée : base-ouverture:<N+1> { calcul, sources, erreur? | ouverture }.
// Source disparue ou illisible = l'erreur remplace l'ancien résultat ; lecture ratée = rien d'écrit. Une clé changée à la main est
// repérée (« ouverture-retouchee », bloquant) et refaite. Réponse : codes et nombres. Cas : docs/lancements/LOT-ouverture-2026-1.json.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { depotSupabase } from './_pieces.js';
import { porteEcriture } from './_porte.js';
import { lectureDuJuge } from '../compta/preuves/liasse-entiere.js';
import { VERSION_OUVERTURE } from '../compta/preuves/a-nouveaux.js';
import { VERSION_OUVERTURE_SUIVANTE, controlerOuverture, ouvertureSuivante } from '../compta/preuves/ouverture-suivante.js';

const req = createRequire(import.meta.url);
const LIASSE = req('../config/liasse_is.json'), FIN = req('../config/fin-lmnp.json').ouverture;
export const CLE_OUVERTURE = (/** @type {number} */ an) => `base-ouverture:${an + 1}`;

const canon = (/** @type {any} */ v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const sha = (/** @type {any} */ v) => createHash('sha256').update(canon(v) ?? 'null').digest('hex');
/** empreinte du contenu tel qu'il est rangé */
const empreinte = (/** @type {any} */ v) => sha([v.sources ?? null, v.erreur ?? null, v.ouverture ?? null]);

/** faits du FEC de N ; illisible = jeu introuvable, sans document ou au nombre de faits différent ; une panne de lecture lève @param {any} faits @param {number} an */
async function fecDe(faits, an) {
  /** @type {any} */ let jeu;
  try { jeu = await faits.jeuActif('fec', an); } catch (e) {
    if (/: jeu .* introuvable$/.test(String(e && /** @type {any} */ (e).message))) return { jeu: null, code: 'fec-illisible', faits: [] };
    throw e;
  }
  if (!jeu) return { jeu: null, code: 'fec-absent', faits: [] };
  if (!jeu.valeur || !jeu.valeur.doc) return { jeu: jeu.cle, code: 'fec-illisible', faits: [] };
  const fs = await faits.faitsDuDoc('fec', jeu.valeur.doc, { max: 50000 });
  return { jeu: jeu.cle, code: fs.length && fs.length === jeu.valeur.lignes ? null : 'fec-illisible', faits: fs.map((/** @type {[string, any]} */ [, v]) => v) };
}

/**
 * Calcule et range ; réponse { ok, code?, deja?, statut?, raisons?, dits?, compteurs? } sans montant, compte ni nom ; jamais une exception.
 * @param {number} an exercice clos @param {any} corps { plaquette, accuse } : true si le robot a confirmé le document dans ce passage
 * @param {{ depot?: any, faits?: any, controler?: any, porte?: () => Promise<any>, maintenant?: () => string }} [d] controler : remplacé par les tests seulement @returns {Promise<any>}
 */
export async function rangerOuvertureLmnp(an, corps, d = {}) {
  try { return await ranger(an, corps, d); } catch { return { ok: false, code: 'lecture-ratee' }; }
}

/** @param {number} an @param {any} corps @param {any} d */
async function ranger(an, corps, d) {
  if (!Number.isInteger(an) || an < 2000 || an > 2100) return { ok: false, code: 'annee-illisible' };
  const depot = d.depot || depotSupabase(), faits = d.faits || depot.faits || creerFaits(stockageQgEtat()), cle = CLE_OUVERTURE(an);
  const [fec, jg, ja, ancien] = await Promise.all([fecDe(faits, an), depot.etatLire(`base-juge-liasse:${an}`), depot.etatLire(`base-juge-accuse:${an}`), depot.etatLire(cle)]);
  const { acc, pages } = lectureDuJuge({ an, jg, jp: null, ja });
  const m = /(?:^|\/)(\d{4}-\d\d-\d\d)[^/]*$/.exec(String((jg && jg.fichier) || '')), confirme = !!corps && corps.plaquette === true && corps.accuse === true;
  const sources = { fec: fec.jeu, plaquette_sha: jg ? jg.sha256 ?? null : null, plus_recentes: jg ? jg.plus_recentes ?? null : null, accuse_sha: ja ? ja.sha256 ?? null : null, depot: acc.depot ?? null, confirme,
    config_sha: sha([LIASSE, FIN]), versions: [VERSION_OUVERTURE_SUIVANTE, VERSION_OUVERTURE] };
  const o = fec.code ? { erreur: fec.code } : ouvertureSuivante({ an, faits: fec.faits, page: (pages && pages['2033-A']) || null, plaquetteDu: m ? m[1] : null, accuse: acc, plusRecentes: jg ? jg.plus_recentes : null, confirme,
    journauxOuverture: LIASSE.journauxOuverture, reglesBilan: LIASSE.bilan });
  if ('erreur' in o && o.erreur === 'fec-absent' && !ancien) return { ok: true, code: 'fec-absent' }; // rien à remplacer
  const erreur = 'erreur' in o ? String(o.erreur) : null, contenu = erreur ? { sources, erreur } : { sources, ouverture: o }, calcul = empreinte(contenu);
  const juste = (/** @type {any} */ v) => !!v && v.calcul === calcul && empreinte(v) === calcul && (!!erreur || controlerOuverture(v.ouverture.lignes, fec.faits, an));
  // contrôle bloquant AVANT d'écrire : une ligne différente de la clôture du FEC n'est jamais rangée (étape 64)
  if (!erreur && !(d.controler || controlerOuverture)(/** @type {any} */ (o).lignes, fec.faits, an)) return { ok: false, code: 'ouverture-retouchee' };
  // la clé rangée ne correspond plus à sa propre empreinte : quelqu'un l'a changée hors de ce programme
  const retouchee = !!ancien && empreinte(ancien) !== ancien.calcul, deja = juste(ancien);
  if (!deja) {
    try { await (d.porte || porteEcriture)(); } catch { return { ok: false, code: 'ecriture-refusee' }; }
    try {
      await depot.etatEcrire(cle, { an: an + 1, exercice_clos: an, maj: (d.maintenant || (() => new Date().toISOString()))(), calcul, ...contenu });
      if (!juste(await depot.etatLire(cle))) return { ok: false, code: 'ecriture-ratee' };
    } catch { return { ok: false, code: 'ecriture-ratee' }; }
  }
  const code = retouchee ? 'ouverture-retouchee' : erreur || (/** @type {any} */ (o).statut === 'ecart' ? 'ecart-bilan-depose' : null);
  const suite = erreur ? {} : { deja, statut: /** @type {any} */ (o).statut, raisons: /** @type {any} */ (o).raisons, dits: /** @type {any} */ (o).dits, compteurs: /** @type {any} */ (o).compteurs };
  const disparu = code === 'fec-absent'; // un résultat était rangé, son FEC n'est plus là : bloquant
  return { ok: !code, ...(code ? { code } : {}), ...(disparu ? { disparu } : {}), ...suite };
}
