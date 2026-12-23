// Effacement des vieilles copies de mails sans dossier (lot mails-vieux-1, 23/12/2026, Franck : « virer un maximum de mails »), demandé par le
// robot « Sauvegarde de la base » seulement (api/_mails_retrait.js garde la porte), après copie complète et essai réussis. Outlook est lu, jamais modifié.
//  - etape=citations&morceau=0..12 : ce qui cite un mail (tâches, relances, questions, fiches, réglages…), complété par Outlook quand l'identifiant
//    est ancien (il change quand le mail change de dossier) ou que seul le numéro du message est connu ; non résolu = gardé par son titre ;
//  - etape=compter-copies : combien seraient effacées parmi les identifiants reçus (rien n'est écrit) ;
//  - etape=effacer : une page d'Outlook relue à l'instant ; seuls les mails vus dans un dossier ordinaire sont donnés à la base.
import { G } from './_tri_boite.js';
import { FIXE, appel, attendre, idFixeValable, pageMails } from './_mails_controle.js';
import { surs } from './_mails_retrait.js';
import { REGLAGE } from './_mails_texte.js';

export const ETAPES = ['citations', 'compter-copies', 'effacer'];
export const MORCEAUX = 13;
const PAQUET = 100, PAGE = 300, LOT = 4, TEMPS = 80000; // Outlook sert 4 demandes à la fois pour une boîte ; 300 s côté Vercel, 120 s côté robot
export const COMPTES = ['trouves', 'lies', 'envoyes', 'sans_marque', 'attente', 'cites', 'jumelles', 'effaces', 'base'];
const JETON = /^A[AQ](Mk|kA|Qk)[\w=-]{40,}$/;
/** Phrases d'arrêt de l'étape « citations », entières : rien de privé ne peut s'y glisser. La même liste est dans scripts/effacer-mails.mjs. */
export const ARRETS = /^(Outlook : citations non lues( \(\d{3}(, \d{3})*\))?|Outlook : citation illisible|Outlook (\d{3}|muet)|base : (\d{1,5}|muette|citations illisibles)|connexion Outlook à refaire)$/;
const SUIVIS = ['taches', 'relances', 'questions'];
const sujet = (/** @type {any} */ t) => String(t).trim().toLowerCase().replace(/^((re|tr|fw|fwd)\s*:\s*)+/, '');

/** Appel à la base, redemandé une fois ; l'erreur ne garde que son code. @param {any} base @param {string} f @param {any} body */
async function rpc(base, f, body) {
  const un = () => base('rpc/' + f, { method: 'POST', body, signal: AbortSignal.timeout(15000) });
  try { return await un(); } catch { return un().catch((/** @type {any} */ e) => { throw new Error('base : ' + ((/mémoire (\d+)/.exec(String(e && e.message)) || [])[1] || 'muette')); }); }
}
/**
 * Identifiants fixes et conversations d'Outlook pour d'anciens identifiants ou des numéros de message ; null = pas trouvé (peut-être déplacé), jamais « effacé ».
 * Mail trouvé sous une forme inattendue (conversation vide, autre identifiant) : null à la place de ce qui manque, le reste est rendu.
 * Outlook sans réponse pour un seul d'entre eux, ou refus = arrêt. @param {string} at @param {{ id?: string, numero?: string }[]} l @returns {Promise<((string | null)[] | null)[]>}
 */
export async function conversations(at, l, fin = Date.now() + TEMPS) {
  const out = /** @type {((string | null)[] | null | undefined)[]} */ (l.map(() => undefined));
  const adresse = (/** @type {any} */ x) => (x.id ? `/me/messages/${encodeURIComponent(x.id)}?$select=id,conversationId`
    : `/me/messages?$filter=${encodeURIComponent(`internetMessageId eq '<${x.numero.replace(/'/g, "''")}>'`)}&$select=id,conversationId&$top=10`);
  let pause = 0, codes = /** @type {number[]} */ ([]);
  for (let reste = l.map((_, i) => i); reste.length; reste = reste.filter((i) => out[i] === undefined)) {
    if (Date.now() + pause > fin) throw new Error('Outlook : citations non lues' + (codes.length ? ` (${codes.join(', ')})` : ''));
    if (pause) await attendre(pause);
    let attente = 0, vus = 0; codes = [];
    const d = await appel(at, G + '/$batch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requests: reste.slice(0, LOT).map((i) => ({ id: String(i), method: 'GET', url: adresse(l[i]), headers: { Prefer: FIXE } })) }) }, fin);
    for (const r of Array.isArray(d.responses) ? d.responses : []) {
      const i = Number(r.id), b = r.body || {}, x = l[i];
      if (!x || out[i] !== undefined) continue;
      if (r.status === 200) {
        const m = x.id ? [b] : b.value;
        if (!Array.isArray(m) || !m.every((y) => y && typeof y.id === 'string' && y.id)) throw new Error('Outlook : citation illisible');
        out[i] = m.length ? m.flatMap((y) => [idFixeValable(y.id) && JETON.test(y.id) ? y.id : null, JETON.test(y.conversationId) ? y.conversationId : null]) : null; vus++;
      } else if (r.status === 404 || (r.status === 400 && x.id)) { out[i] = null; vus++; } // 400 : identifiant coupé ou d'une autre boîte
      else if ([400, 401, 403].includes(r.status)) throw new Error('Outlook ' + r.status); // refus définitif : attendre n'y change rien
      else { if (Number.isInteger(r.status) && !codes.includes(r.status)) codes.push(r.status); attente = Math.max(attente, 1000 * (Number((r.headers || {})['Retry-After']) || 1)); }
    }
    pause = attente || (vus ? 0 : 1000); // un seul refus dans le lot : l'attente demandée est respectée
  }
  return /** @type {((string | null)[] | null)[]} */ (out);
}
/** @param {any} base @param {string} at @param {number} morceau */
async function citations(base, at, morceau) {
  if (!Number.isInteger(morceau) || morceau < 0 || morceau >= MORCEAUX) throw new Error('morceau refusé');
  const l = await rpc(base, 'qg_mails_cites', { morceau }), textes = (/** @type {any} */ t) => Array.isArray(t) && t.every((x) => typeof x === 'string');
  if (!Array.isArray(l) || !l.every((x) => x && typeof x.t === 'string' && textes(x.jetons) && textes(x.numeros) && textes(x.titres))) throw new Error('base : citations illisibles');
  const jetons = new Set(l.flatMap((x) => x.jetons.filter((/** @type {string} */ j) => JETON.test(j))));
  // à chercher dans Outlook : anciens identifiants et numéros de message ; identifiant abîmé = non résolu, gardé par son titre
  const cherches = new Map(), lignes = l.map((x) => ({ x, cles: [
    ...x.jetons.filter((/** @type {string} */ j) => /^A[AQ]Mk/.test(j) && JETON.test(j)).map((/** @type {string} */ id) => ({ id })),
    ...x.numeros.map((/** @type {string} */ numero) => ({ numero }))].map((c) => { const k = JSON.stringify(c); cherches.set(k, c); return k; }) }));
  const cles = [...cherches.keys()], rendus = await conversations(at, cles.map((k) => cherches.get(k))), par = new Map(cles.map((k, i) => [k, rendus[i]]));
  for (const c of rendus) for (const j of c || []) if (j) jetons.add(j);
  const titres = new Set(), n = { non_resolus: 0, sans_titre: 0, sans_titre_suivi: 0 };
  for (const { x, cles: k } of lignes) {
    if (k.every((c) => (par.get(c) || [null]).every(Boolean)) && x.jetons.every((/** @type {string} */ j) => JETON.test(j))) continue;
    n.non_resolus++;
    const t = x.titres.map(sujet).filter((/** @type {string} */ s) => s.length >= 10);
    for (const s of t) titres.add(s.slice(0, 500));
    if (!t.length) { n.sans_titre++; if (SUIVIS.includes(x.t)) n.sans_titre_suivi++; }
  }
  return { ok: true, lignes: l.length, jetons: [...jetons], titres: [...titres], ...n };
}
/** @param {any} base @param {string[]} ids @param {any} c @param {{ limite: string, envoyesDepuis: string }} r @param {boolean} ecrire */
async function demander(base, ids, c, r, ecrire) {
  const total = /** @type {Record<string, number>} */ (Object.fromEntries(COMPTES.map((k) => [k, 0])));
  for (let i = 0; i < ids.length; i += PAQUET) {
    const x = await rpc(base, 'qg_effacer_mails', { ids: ids.slice(i, i + PAQUET), cites: c.cites, titres: c.titres, limite: r.limite, envoyes_depuis: r.envoyesDepuis, ecrire });
    if (!x || !COMPTES.every((k) => Number.isInteger(x[k]))) throw new Error('base : réponse illisible');
    for (const k of COMPTES) total[k] = k === 'base' ? x[k] : total[k] + x[k];
    if (ecrire && x.base > REGLAGE.base_max_mo * 1e6) throw new Error('base trop grosse : arrêt');
  }
  return total;
}
/** @param {string} e @param {any} c corps reçu @param {{ limite: string, envoyesDepuis: string }} r @param {{ jeton: () => Promise<any>, base: any }} deps */
export async function effacement(e, c, r, { jeton, base }) {
  if (e !== 'citations') {
    if (!Array.isArray(c.cites) || c.cites.length > 20000 || !c.cites.every((/** @type {any} */ x) => typeof x === 'string' && JETON.test(x))) throw new Error('citations refusées');
    if (!Array.isArray(c.titres) || c.titres.length > 5000 || !c.titres.every((/** @type {any} */ x) => typeof x === 'string' && x.length <= 500)) throw new Error('titres refusés');
  }
  if (e === 'compter-copies') {
    if (!Array.isArray(c.ids) || !c.ids.length || c.ids.length > 1000 || !c.ids.every(idFixeValable)) throw new Error('identifiants refusés');
    return { ok: true, ...(await demander(base, c.ids, c, r, false)) };
  }
  const at = await jeton();
  if (e === 'citations') {
    // arrêt attendu : sa phrase fixe part au robot (scripts/effacer-mails.mjs, raisonArret), pour que la cause se lise dans son journal
    try { if (!at) throw new Error('connexion Outlook à refaire'); return await citations(base, at, c.morceau); }
    catch (x) { const arret = String(x instanceof Error && x.message); if (ARRETS.test(arret)) return { ok: false, arret }; throw x; }
  }
  if (!at) throw new Error('connexion Outlook à refaire');
  const ordinaires = await surs(at), p = await pageMails(at, String(c.suite || ''), PAGE);
  const bons = p.mails.filter(([, d]) => ordinaires.has(d)).map(([id]) => id);
  return { ok: true, lus: p.mails.length, ordinaires: bons.length, ...(await demander(base, bons, c, r, true)), suite: p.suite };
}
