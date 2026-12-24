// Contrôle des mails copiés (lot mails-controle-1, 23/12/2026) : dit au robot de sauvegarde quels mails sont encore dans Outlook.
// Lecture d'Outlook seulement : rien n'est écrit, ni dans Outlook, ni dans la base (tests/mails-controle.test.js le bloque).
// Trois demandes (op « garde », jeton GitHub signé) : dossiers, page, verifier. Une erreur de Microsoft ne sort jamais avec son texte.
import { jetonServeur } from './_tri.js';
import { G } from './_tri_boite.js';
import { DOSSIERS_CONNUS } from './_souvenirs.js';

// corbeille, indésirables, brouillons, boîte d'envoi : un mail qui s'y trouve peut disparaître seul
const A_PART = [...DOSSIERS_CONNUS.filter((k) => !['sentitems', 'inbox', 'archive'].includes(k)), 'outbox'];
const LISTE = G + '/me/messages?';
export const FIXE = 'IdType="ImmutableId"';
/** Forme de l'identifiant qui ne change pas quand le mail change de dossier. */
export const idFixeValable = (/** @type {any} */ id) => typeof id === 'string' && /^AAkA[\w=-]{20,}$/.test(id);
export const attendre = (/** @type {number} */ ms) => new Promise((ok) => setTimeout(ok, ms));

/** Appel à Microsoft ; 429 et 5xx : redemandé après l'attente dite, dans la limite de `fin`. @param {string} at @param {string} url @param {any} [o] @param {number} [fin] */
export async function appel(at, url, o = {}, fin = Date.now() + 40000) {
  for (;;) {
    const r = await fetch(url, { ...o, signal: AbortSignal.timeout(Math.max(1000, fin - Date.now())), headers: { Authorization: 'Bearer ' + at, Prefer: FIXE, ...(o.headers || {}) } }).catch(() => null);
    if (r && r.ok) { const d = await r.json().catch(() => null); if (d) return d; }
    const code = r ? r.status : 0;
    if (r && code !== 429 && code < 500 && !r.ok) throw new Error('Outlook ' + code);
    const pause = 1000 * (Number(r && r.headers && r.headers.get('retry-after')) || 3);
    if (Date.now() + pause > fin) throw new Error(code ? 'Outlook ' + code : 'Outlook muet');
    await attendre(pause);
  }
}
/** Toutes les pages d'une liste de dossiers. @param {string} at @param {string} url */
async function dossiersDe(at, url) {
  const out = [];
  for (let u = /** @type {string | null} */ (url), n = 0; u; n++) {
    if (n > 50) throw new Error('dossiers : trop de pages');
    const d = await appel(at, u);
    if (!Array.isArray(d.value) || d.value.some((/** @type {any} */ f) => !f || !f.id)) throw new Error('dossiers illisibles');
    out.push(...d.value); u = d['@odata.nextLink'] || null;
  }
  return out;
}
/** Dossiers où un mail compte comme présent. Corbeille, indésirables, brouillons, boîte d'envoi et tout ce qui est dessous : à part. */
export async function dossiersSurs(/** @type {string} */ at) {
  const q = '?$top=100&includeHiddenFolders=true&$select=id,childFolderCount';
  const part = new Set();
  for (const k of A_PART) {
    const d = await appel(at, `${G}/me/mailFolders/${k}?$select=id`);
    if (!d.id) throw new Error('dossier illisible');
    part.add(d.id);
  }
  const surs = /** @type {string[]} */ ([]);
  const file = (await dossiersDe(at, `${G}/me/mailFolders${q}`)).map((f) => ({ f, apart: part.has(f.id) }));
  if (![...part].every((id) => file.some((x) => x.f.id === id))) throw new Error('dossiers incomplets');
  while (file.length) {
    const { f, apart } = /** @type {{ f: any, apart: boolean }} */ (file.shift());
    if (!apart) surs.push(f.id);
    if (f.childFolderCount) for (const e of await dossiersDe(at, `${G}/me/mailFolders/${encodeURIComponent(f.id)}/childFolders${q}`)) file.push({ f: e, apart: apart || part.has(e.id) });
  }
  return { ok: true, surs: surs.sort(), a_part: part.size };
}
/** Une page (1000 mails, sauf `taille`) : [identifiant, dossier]. `suite` = adresse rendue par la page d'avant. @param {string} at @param {string} suite */
export async function pageMails(at, suite, taille = 1000) {
  if (suite && !suite.startsWith(LISTE)) throw new Error('suite refusée'); // le jeton ne part que vers la liste des mails chez Microsoft
  const d = await appel(at, suite || `${LISTE}$count=true&$top=${taille}&$select=id,parentFolderId`);
  if (!Array.isArray(d.value) || (!suite && !Number.isInteger(d['@odata.count']))) throw new Error('page illisible');
  const mails = d.value.map((/** @type {any} */ m) => {
    if (!m || !idFixeValable(m.id) || !m.parentFolderId) throw new Error('mail sans identifiant fixe ou sans dossier');
    return [m.id, m.parentFolderId];
  });
  return { ok: true, compte: suite ? null : d['@odata.count'], mails, suite: d['@odata.nextLink'] || null };
}
/** Mails redemandés un par un (20 au plus) : dossier où il est, 0 = absent d'Outlook (404), null = pas vérifié. @param {string} at @param {string[]} ids */
export async function verifierMails(at, ids) {
  if (!ids.length || ids.length > 20 || !ids.every(idFixeValable)) throw new Error('identifiants refusés');
  /** @type {(string | 0 | null)[]} */ const etats = ids.map(() => null);
  let reste = ids.map((_, i) => i), pause = 0;
  const fin = Date.now() + 45000;
  // Outlook sert peu de demandes à la fois pour une boîte : les refusées repartent après l'attente dite, tant qu'il reste du temps
  for (let n = 0; reste.length && n < 12 && Date.now() + pause < fin; n++) {
    if (pause) await attendre(pause);
    pause = 1000;
    const d = await appel(at, G + '/$batch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requests: reste.map((i) => ({ id: String(i), method: 'GET', url: `/me/messages/${encodeURIComponent(ids[i])}?$select=id,parentFolderId`, headers: { Prefer: FIXE } })) }) }, fin);
    for (const r of Array.isArray(d.responses) ? d.responses : []) {
      const i = Number(r.id), b = r.body || {};
      if (!reste.includes(i)) continue;
      if (r.status === 200 && b.id === ids[i] && b.parentFolderId) etats[i] = b.parentFolderId;
      else if (r.status === 404 && b.error && b.error.code === 'ErrorItemNotFound') etats[i] = 0;
      else pause = Math.max(pause, 1000 * (Number((r.headers || {})['Retry-After']) || 0));
    }
    reste = reste.filter((i) => etats[i] === null);
  }
  return { ok: true, etats };
}
/** @param {URLSearchParams} q */
export async function mailsControle(q) {
  const at = await jetonServeur();
  if (!at) throw new Error('connexion Outlook à refaire');
  const e = q.get('etape');
  if (e === 'dossiers') return dossiersSurs(at);
  if (e === 'page') return pageMails(at, q.get('suite') || '');
  if (e === 'verifier') return verifierMails(at, (q.get('ids') || '').split(',').filter(Boolean));
  throw new Error('étape inconnue');
}
