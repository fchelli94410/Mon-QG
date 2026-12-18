// 8e relecture V1 (07/12/2026) : un conflit entre pièces prouvées ne se lève plus que par un clic de Franck dans l'appli.
// Route de l'écran /api/home?op=trancher : GET = liste (garde de l'écran), POST = choix, seulement avec la session connectée de
// Franck (cookie de l'appli, isLoggedIn) : jamais la session robot en lecture seule, jamais un outil MCP (aucun outil n'importe
// ce fichier ; tests/verite-8.test.js le vérifie). On ne devine plus l'auteur d'un mail ou du journal.
// Historique : chaque décision garde qui (Franck), quand (heure du clic) et la valeur choisie ; l'ancienne va dans historique_decisions.
import { enFile } from './_porte.js';
import { noteProuvee } from './_verite.js';
import { noterChiffreDans, valeursAuChoix } from './_chiffres_connus.js';
import { PRENOM } from './_config.js';

const jourParis = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(t));
/** Valeurs prouvées d'une note, chacune avec sa pièce (nom, empreinte), sans doublon de montant. @param {any} n */
function valeursAvecPieces(n) {
  const l = [n, ...(n.conflit ? [n.conflit, ...(n.conflit.autres || [])] : []), ...((n.decision && n.decision.ecartees) || [])];
  const vus = new Set();
  return l.filter((x) => x && Number.isFinite(x.montant) && !vus.has(Math.abs(x.montant)) && vus.add(Math.abs(x.montant)))
    .map((x) => ({ montant: x.montant, piece: String(x.source || ''), ...(x.preuve && x.preuve.empreinte ? { empreinte: x.preuve.empreinte } : {}) }));
}
/** Chiffres que Franck peut trancher : conflit entre pièces prouvées, ou proposition de Claude. @param {any} notes */
export function aTrancher(notes) {
  const out = [];
  for (const [k, l] of Object.entries(notes || {})) if (/^annee20\d\d$/.test(k) && Array.isArray(l)) {
    for (const n of l) if (n && noteProuvee(n) && ((n.conflit && n.conflit.prouve) || n.proposition)) {
      const choix = new Set(valeursAuChoix(n).map((x) => Math.abs(x)));
      out.push({ an: Number(k.slice(5)), ...(n.cle ? { cle: n.cle } : {}), libelle: n.libelle, garde: n.montant, valeurs: valeursAvecPieces(n).filter((v) => choix.has(Math.abs(v.montant))),
        ...(n.proposition ? { proposition: n.proposition } : {}), ...(n.decision ? { decision: { par: n.decision.par, quand: n.decision.quand, montant: n.decision.montant } } : {}) });
    }
  }
  return out;
}
/**
 * Choix de Franck (clic dans l'appli) : la valeur doit être l'une des valeurs prouvées au choix. Écrit puis relit.
 * @param {{ an?: any, cle?: any, libelle?: any, montant?: any }} b @param {{ etatLire: Function, etatEcrire: Function }} m
 */
export async function trancher(b, m, quand = new Date().toISOString()) {
  const an = Number(b && b.an), montant = Number(b && b.montant), cle = b && b.cle ? String(b.cle) : null, libelle = String((b && b.libelle) || '');
  if (!Number.isInteger(an) || an < 2000 || an > 2100 || !Number.isFinite(montant)) return { erreur: 'année ou montant illisible' };
  return enFile('chiffres', async () => {
    for (let essai = 0; essai < 3; essai++) {
      const notes = await m.etatLire('chiffres_connus');
      const n = ((notes || {})[`annee${an}`] || []).find((x) => x && noteProuvee(x) && (cle ? x.cle === cle : String(x.libelle).toLowerCase() === libelle.toLowerCase()));
      if (!n) return { erreur: 'chiffre introuvable' };
      if (!valeursAuChoix(n).some((x) => Math.abs(x) === Math.abs(montant))) return { erreur: `valeur hors du choix (${valeursAuChoix(n).join(' € / ') || 'aucun conflit'})` };
      const c = n.cle || cle; // 9e relecture : la note garde toujours sa clé, même pour un POST sans clé
      (await import('./_porte.js')).refuserEcritureCompta(); // 18/12 : étape 0 du plan de reconstruction
      await m.etatEcrire('chiffres_connus', noterChiffreDans(notes, { an, cle: c, libelle: n.libelle, montant, decision: { par: `${PRENOM}`, via: 'écran', quand } }, jourParis(quand)));
      const relu = ((await m.etatLire('chiffres_connus')) || {})[`annee${an}`] || [];
      const g = relu.find((x) => x && (c ? x.cle === c : String(x.libelle).toLowerCase() === String(n.libelle).toLowerCase()) && x.decision && x.decision.quand === quand);
      if (g) return { ok: true, an, libelle: g.libelle, montant: g.montant, decision: g.decision };
    }
    return { erreur: 'choix pas enregistré (écritures en même temps) : réessaie' };
  });
}
/**
 * Route de l'écran. POST : session connectée de Franck exigée (cookie), sinon 401 ; la session robot en lecture seule est refusée.
 * @param {any} req @param {any} res @param {{ send: Function, guard: Function, isLoggedIn: Function, depot?: any }} o
 */
export async function opTrancher(req, res, { send, guard, isLoggedIn, depot }) {
  if (req.method === 'POST') {
    if (!isLoggedIn(req)) return send(res, 401, { error: 'login', message: `Seul ${PRENOM}, connecté à l’appli, peut trancher.` });
  } else if (!guard(req, res)) return;
  const m = depot || (await import('./_souvenirs.js'));
  try {
    if (req.method !== 'POST') return send(res, 200, { a_trancher: aTrancher(await m.etatLire('chiffres_connus')) });
    const b = (req.body && typeof req.body === 'object') ? req.body : {};
    const r = await trancher(b, m);
    if (!r.erreur) { const { viderCaches } = await import('./_gestion.js'); viderCaches(); }
    return send(res, r.erreur ? 400 : 200, r);
  } catch (e) { return send(res, 500, { error: 'serveur', message: String((e && /** @type {any} */ (e).message) || e).slice(0, 120) }); }
}
