// Retrait du texte des vieux mails copiés (lot mails-texte-1, 23/12/2026), demandé par le robot « Sauvegarde de la base » seulement, lancé à
// la main, après une copie complète et un essai réussis. Outlook est lu, jamais modifié ; la base ne perd que le texte de sa propre copie.
//  - etape=compter : combien de textes seraient retirés parmi les identifiants reçus (rien n'est écrit) ;
//  - etape=retirer : une page d'Outlook relue à l'instant ; seuls les mails vus dans un dossier ordinaire sont donnés à la base.
// Une page rejouée ne change rien de plus. Réponses : des nombres seulement.
import { jetonServeur } from './_tri.js';
import { lireMemoire } from './_souvenirs.js';
import { dossiersSurs, idFixeValable, pageMails } from './_mails_controle.js';
import { regleTexte, REGLAGE } from './_mails_texte.js';
import { ETAPES, effacement } from './_mails_effacement.js';

const PAQUET = 100, PAGE = 300;
const CHAMPS = ['trouves', 'gardes', 'retires', 'caracteres', 'base'];

/** Jeton du robot (signature DÉJÀ vérifiée par vientDeGithub) : bon robot, sur main, lancé à la main. @param {any} req */
export function robotDuRetrait(req) {
  try {
    const p = JSON.parse(Buffer.from(String(req.headers.authorization).replace(/^Bearer\s+/i, '').split('.')[1], 'base64url').toString('utf8'));
    return typeof p.repository === 'string' && p.job_workflow_ref === `${p.repository}/.github/workflows/sauvegarde.yml@refs/heads/main` && p.event_name === 'workflow_dispatch';
  } catch { return false; }
}
/** Date du passage, la même partout : jamais plus récente que la règle, ni vieille de plus d'un jour. @param {any} t @param {number} maintenant */
function dates(t, maintenant) {
  const debut = Date.parse(String(t || ''));
  if (!(debut <= maintenant && debut > maintenant - 86400000)) throw new Error('date du passage refusée');
  return regleTexte(debut);
}
/** @param {string[]} ids @param {{ limite: string, envoyesDepuis: string }} r @param {boolean} ecrire @param {typeof lireMemoire} base */
async function demanderBase(ids, r, ecrire, base) {
  const total = /** @type {Record<string, number>} */ ({ trouves: 0, gardes: 0, retires: 0, caracteres: 0, base: 0 });
  for (let i = 0; i < ids.length; i += PAQUET) {
    const appel = () => base('rpc/qg_alleger_mails', { method: 'POST', body: { ids: ids.slice(i, i + PAQUET), limite: r.limite, envoyes_depuis: r.envoyesDepuis, ecrire }, signal: AbortSignal.timeout(15000) });
    let x; try { x = await appel(); } catch { x = await appel().catch((/** @type {any} */ e) => { throw new Error('base : ' + ((/mémoire (\d+)/.exec(String(e && e.message)) || [])[1] || 'muette')); }); }
    if (!x || !CHAMPS.every((k) => Number.isInteger(x[k]))) throw new Error('base : réponse illisible');
    for (const k of CHAMPS) total[k] = k === 'base' ? x[k] : total[k] + x[k];
    if (ecrire && x.base > REGLAGE.base_max_mo * 1e6) throw new Error('base trop grosse : arrêt');
  }
  return total;
}
/** Dossiers ordinaires, relus au plus toutes les 5 minutes. @param {string} at */
export async function surs(at) {
  if (!SURS.l || Date.now() - SURS.t > 300000) { const t = Date.now(); SURS = { l: new Set((await dossiersSurs(at)).surs), t }; }
  return /** @type {Set<string>} */ (SURS.l);
}
let SURS = { t: 0, l: /** @type {Set<string> | null} */ (null) }; // dossiers ordinaires, relus au plus toutes les 5 minutes
/** @param {any} req */
async function corps(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  const l = []; for await (const c of req) l.push(c);
  return JSON.parse(Buffer.concat(l).toString('utf8'));
}
/** @param {URLSearchParams} q @param {any} req @param {{ jeton?: () => Promise<any>, base?: typeof lireMemoire, maintenant?: number }} [deps] */
export async function mailsRetrait(q, req, { jeton = jetonServeur, base = lireMemoire, maintenant = Date.now() } = {}) {
  if (req.method !== 'POST' || !robotDuRetrait(req)) throw new Error('réservé au robot de sauvegarde, lancé à la main');
  const c = await corps(req), r = dates(c.debut, maintenant), e = q.get('etape');
  if (e === 'compter') {
    if (!Array.isArray(c.ids) || !c.ids.length || c.ids.length > 1000 || !c.ids.every(idFixeValable)) throw new Error('identifiants refusés');
    return { ok: true, ...(await demanderBase(c.ids, r, false, base)) };
  }
  if (e && ETAPES.includes(e)) return effacement(e, c, r, { jeton, base }); // lot mails-vieux-1
  if (e !== 'retirer') throw new Error('étape inconnue');
  const at = await jeton();
  if (!at) throw new Error('connexion Outlook à refaire');
  const ordinaires = await surs(at), p = await pageMails(at, String(c.suite || ''), PAGE);
  const bons = p.mails.filter(([, d]) => ordinaires.has(d)).map(([id]) => id);
  return { ok: true, lus: p.mails.length, envoyes: bons.length, ...(await demanderBase(bons, r, true, base)), suite: p.suite };
}
