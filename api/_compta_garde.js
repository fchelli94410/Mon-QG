// Lot 9.1 (21/12/2026, étape 9, méthode v3 § 7.1, relecture 3 : M-A, M-B, M-C, F-4) : op « gardecompta » de /api/compta,
// réservée à .github/workflows/compta-garde.yml de main (api/_compta_acces.js). LECTURE SEULE : rien n'est écrit.
//   mode=version                      { ok, mode, commit } : commit = VERCEL_GIT_COMMIT_SHA (40 hexadécimaux) ou null
//   mode=mesure&quoi=<demande>&an=AAAA { ok, mode, mesures: [{ nom, cles, octets, ms, code?, plafond? }] }
// Une demande = UN préfixe lu (M-B : un appel par préfixe, appelé par compta/garde/garde.mjs) :
//   doc               toutes les clés doc:                     → nom « doc »
//   fins              fin: lu en entier, gardé fin:<robot>:<an>: → un nom « fin/<robot> » par robot de l'an (liste LUE en base)
//   faits             fait: lu en entier                       → un nom « fait/<type> » par type (liste LUE en base)
//   fait/<type>       fait:<type>:                             → « fait/<type> »
//   jeu/<robot>       jeu:<robot>:<an>:                        → « jeu/<robot> »
//   fin/<robot>       fin:<robot>:<an>: (fin/gel : coût de la lecture du gel, F-h) → « fin/<robot> »
//   jeuactif/<robot>  durée de l'actuel jeuActif(robot, an) et taille du jeu rendu (absent = code « absent »)
//   faitsjeu/<robot>  faits des documents du jeu actif (valeur.doc, valeur.docs[].doc), lus par faitsDuDoc(<robot>, …)
// octets = clé + valeur JSON (UTF-8) ; ms = durée mesurée sur le serveur. Plafond explicite (PLAFOND_MESURE, comme
// faitsFecActifs) : atteint = code « plafond » avec le plafond, compteurs à 0 (jamais une lecture coupée en silence).
// Réponse en SCHÉMA FERMÉ (M-A), contrôlé ici avant l'envoi : clés en liste blanche, noms « <préfixe>/<robot ou type> »,
// entiers, codes d'une liste fermée ; toute chaîne avec « : », une clé complète jeu:/fin: (FORME de api/_faits.js) ou 64
// hexadécimaux fait échouer l'appel. Toute erreur rend { ok: false, code: 'erreur' } sans message (F-4).
import { FORME } from './_faits.js';

export const PLAFOND_MESURE = 200000;
export const CODES = Object.freeze(['egal', 'ecart', 'absent', 'gel-absent', 'jeu-nouveau', 'deploiement-non-vu', 'lent', 'erreur', 'plafond']);
const MODES = ['version', 'mesure'];
const MOT = '[a-z][a-z0-9-]{0,39}';
/** nom d'une mesure (réponse) */
export const NOM_MESURE = new RegExp(`^(doc|fins|faits|(fait|jeu|fin|jeuactif|faitsjeu)/${MOT})$`);
const DEMANDE = new RegExp(`^(doc|fins|faits|(fait|jeu|fin|jeuactif|faitsjeu)/(${MOT}))$`);

const faute = (/** @type {string} */ m) => { throw new Error('schéma fermé : ' + m); };
const objetSimple = (/** @type {any} */ o) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype;
const entier = (/** @type {any} */ x) => Number.isInteger(x) && x >= 0;
/** toute chaîne de la réponse : ni « : » (clé), ni clé complète jeu:/fin:, ni 64 hexadécimaux (empreinte) */
function chainesSures(/** @type {any} */ v) {
  if (typeof v === 'string') { if (v.includes(':') || FORME.jeu.test(v) || FORME.fin.test(v) || /[0-9a-f]{64}/i.test(v)) faute('chaîne refusée (clé ou empreinte)'); return; }
  if (v === null || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) return;
  if (Array.isArray(v)) { v.forEach(chainesSures); return; }
  if (objetSimple(v)) { Object.keys(v).forEach(chainesSures); Object.values(v).forEach(chainesSures); return; }
  faute('valeur non JSON');
}
function clesPermises(/** @type {any} */ o, /** @type {string[]} */ permises, /** @type {string[]} */ requises) {
  if (!objetSimple(o)) faute('objet attendu');
  for (const k of Object.keys(o)) if (!permises.includes(k)) faute('clé hors liste');
  for (const k of requises) if (!Object.hasOwn(o, k)) faute('clé manquante');
}
/** Contrôle la réponse avant l'envoi ; rend la même réponse ou lève une erreur. @param {any} r */
export function controlerReponse(r) {
  chainesSures(r);
  if (!objetSimple(r) || typeof r.ok !== 'boolean') faute('ok booléen attendu');
  if (r.ok === false) {
    clesPermises(r, ['ok', 'mode', 'code'], ['ok', 'code']);
    if (Object.hasOwn(r, 'mode') && !MODES.includes(r.mode)) faute('mode inconnu');
    if (!CODES.includes(r.code)) faute('code hors liste');
    return r;
  }
  if (r.mode === 'version') {
    clesPermises(r, ['ok', 'mode', 'commit'], ['ok', 'mode', 'commit']);
    if (r.commit !== null && !/^[0-9a-f]{40}$/.test(String(r.commit))) faute('commit = 40 hexadécimaux ou null');
    return r;
  }
  if (r.mode !== 'mesure') faute('mode inconnu');
  clesPermises(r, ['ok', 'mode', 'mesures'], ['ok', 'mode', 'mesures']);
  if (!Array.isArray(r.mesures) || r.mesures.length > 10000) faute('mesures = liste');
  for (const m of r.mesures) {
    clesPermises(m, ['nom', 'cles', 'octets', 'ms', 'code', 'plafond'], ['nom', 'cles', 'octets', 'ms']);
    if (typeof m.nom !== 'string' || !NOM_MESURE.test(m.nom)) faute('nom hors liste');
    if (!entier(m.cles) || !entier(m.octets) || !entier(m.ms)) faute('compteurs entiers attendus');
    if (Object.hasOwn(m, 'code') && !CODES.includes(m.code)) faute('code hors liste');
    if (Object.hasOwn(m, 'plafond') && !(Number.isInteger(m.plafond) && m.plafond > 0)) faute('plafond entier attendu');
  }
  return r;
}

const octets = (/** @type {string} */ k, /** @type {any} */ v) => Buffer.byteLength(String(k)) + Buffer.byteLength(JSON.stringify(v ?? null));
/** plafond d'une lecture par tranche atteint (api/_faits.js lève alors une erreur) : rend le plafond lu, sinon null */
const plafondAtteint = (/** @type {any} */ e) => { const m = /plafond de (\d+) lignes atteint/.exec(String(e && e.message)); return m ? Number(m[1]) : null; };

/**
 * Une mesure, lue en base (faits = creerFaits(stockage) de api/_faits.js ; seules tranche, jeuActif et faitsDuDoc servent).
 * @param {any} faits @param {string} quoi @param {number} an
 * @param {{ plafond?: number, horloge?: () => number }} [o]
 */
export async function mesurer(faits, quoi, an, { plafond = PLAFOND_MESURE, horloge = () => performance.now() } = {}) {
  const d = DEMANDE.exec(String(quoi));
  if (!d) throw new Error('demande de mesure hors liste');
  if (!/^\d{4}$/.test(String(an))) throw new Error('année invalide');
  const t0 = horloge();
  const ms = () => Math.max(0, Math.round(horloge() - t0));
  const mesures = /** @type {any[]} */ ([]);
  const sorte = d[2] || d[1], nom = d[3] || null;
  const plafonne = (/** @type {string} */ n, /** @type {number} */ p) => ({ ok: true, mode: 'mesure', mesures: [{ nom: n, cles: 0, octets: 0, ms: ms(), code: 'plafond', plafond: p }] });
  const lire = async (/** @type {string} */ prefixe) => {
    try { return await faits.tranche(prefixe, { max: plafond }); } catch (e) { if (plafondAtteint(e) === null) throw e; return null; }
  };
  if (['doc', 'fait', 'jeu', 'fin'].includes(sorte)) {
    const prefixe = sorte === 'doc' ? 'doc:' : sorte === 'fait' ? `fait:${nom}:` : `${sorte}:${nom}:${an}:`;
    const n = sorte === 'doc' ? 'doc' : `${sorte}/${nom}`;
    const l = await lire(prefixe);
    if (!l) return plafonne(n, plafond);
    mesures.push({ nom: n, cles: l.length, octets: l.reduce((s, x) => s + octets(x.cle, x.valeur), 0), ms: ms() });
  } else if (sorte === 'fins' || sorte === 'faits') {
    const l = await lire(sorte === 'fins' ? 'fin:' : 'fait:');
    if (!l) return plafonne(sorte, plafond);
    const forme = sorte === 'fins' ? new RegExp(`^fin:(${MOT}):${an}:`) : new RegExp(`^fait:(${MOT}):`);
    /** @type {Map<string, { cles: number, octets: number }>} */ const groupes = new Map();
    for (const x of l) {
      const m = forme.exec(String(x.cle));
      if (!m) continue;
      const g = groupes.get(m[1]) || { cles: 0, octets: 0 };
      g.cles++; g.octets += octets(x.cle, x.valeur); groupes.set(m[1], g);
    }
    const duree = ms();
    for (const [k, g] of [...groupes].sort(([a], [b]) => (a < b ? -1 : 1))) mesures.push({ nom: `${sorte === 'fins' ? 'fin' : 'fait'}/${k}`, ...g, ms: duree });
  } else {
    let actif;
    try { actif = await faits.jeuActif(nom, an); } catch (e) { const p = plafondAtteint(e); if (p === null) throw e; return plafonne(`${sorte}/${nom}`, p); }
    if (!actif) return { ok: true, mode: 'mesure', mesures: [{ nom: `${sorte}/${nom}`, cles: 0, octets: 0, ms: ms(), code: 'absent' }] };
    if (sorte === 'jeuactif') mesures.push({ nom: `jeuactif/${nom}`, cles: 1, octets: octets(actif.cle, actif.valeur), ms: ms() });
    else {
      const v = actif.valeur || {};
      const docs = [...new Set([v.doc, ...(Array.isArray(v.docs) ? v.docs.map((/** @type {any} */ x) => x && x.doc) : [])].filter((x) => FORME.doc.test(String(x))))];
      let cles = 0, taille = 0;
      for (const doc of docs) {
        let l;
        try { l = await faits.faitsDuDoc(nom, doc, { max: plafond }); } catch (e) { if (plafondAtteint(e) === null) throw e; return plafonne(`faitsjeu/${nom}`, plafond); }
        cles += l.length; taille += l.reduce((/** @type {number} */ s, /** @type {[string, any]} */ [k, x]) => s + octets(k, x), 0);
      }
      mesures.push({ nom: `faitsjeu/${nom}`, cles, octets: taille, ms: ms() });
    }
  }
  return { ok: true, mode: 'mesure', mesures };
}

/**
 * Réponse de l'op gardecompta : { statut, corps } ; le corps passe toujours par controlerReponse. Rien de la demande n'est
 * renvoyé ; une erreur rend le code « erreur » seul.
 * @param {{ mode?: any, quoi?: any, an?: any }} p @param {{ faits: any, env?: Record<string, string | undefined> }} o
 */
export async function repondreGarde(p, { faits, env = process.env }) {
  const mode = MODES.includes(String(p.mode)) ? String(p.mode) : null;
  try {
    if (mode === 'version') {
      const c = String(env.VERCEL_GIT_COMMIT_SHA || '').trim();
      return { statut: 200, corps: controlerReponse({ ok: true, mode, commit: /^[0-9a-f]{40}$/.test(c) ? c : null }) };
    }
    if (mode === 'mesure') {
      if (!DEMANDE.test(String(p.quoi)) || !/^\d{4}$/.test(String(p.an))) return { statut: 400, corps: { ok: false, mode, code: 'erreur' } };
      return { statut: 200, corps: controlerReponse(await mesurer(faits, String(p.quoi), Number(p.an))) };
    }
    return { statut: 400, corps: { ok: false, code: 'erreur' } };
  } catch {
    return { statut: 500, corps: mode ? { ok: false, mode, code: 'erreur' } : { ok: false, code: 'erreur' } };
  }
}
