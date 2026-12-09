// Mails en direct : Outlook prévient Mon QG à chaque nouveau mail (abonnement Microsoft Graph),
// le tri gratuit repère les mails qui demandent une action, puis Claude (abonnement Pro de Franck,
// sur GitHub Actions) prépare la réponse, gardée dans Mon QG. Le brouillon Outlook n'est créé que quand Franck valide. Jamais d'envoi.
import crypto from 'node:crypto';
import { notion, withRetry, DEFAULT_JOURNAL } from './_lib.js'; import { DEPOT } from './_config.js';
import { htmlBrouillon, POLICE_BROUILLON } from './_coeur/relanceBrouillon.js';

const G = 'https://graph.microsoft.com/v1.0';
const REPO = DEPOT; // 07/12 (T13) : lu dans config/profil.json
const WORKFLOW = 'mails-claude.yml';
const AUD = 'mon-qg';
const journalDs = () => (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim();
const txt = (p) => ((p && (p.title || p.rich_text)) || []).map((t) => t.plain_text || '').join('').trim();

// ---------- Abonnement Outlook (créé ou renouvelé à chaque tri ; dure 3 jours, renouvelé avant) ----------
export const clientState = () => crypto.createHash('sha256').update('mon-qg-notif-v1|' + (process.env.MICROSOFT_CLIENT_SECRET || '')).digest('hex').slice(0, 64);
const NOTIF_URL = () => (process.env.MONQG_URL || 'https://mon-qg.vercel.app') + '/api/notif';
// 17/11 : 2e abonnement sur les mails ENVOYÉS (un mail envoyé à un contact est rattaché à sa fiche et coche sa tâche dès l'envoi)
const NOTIF_ENV_URL = () => (process.env.MONQG_URL || 'https://mon-qg.vercel.app') + '/api/notif-envoyes';

async function unAbonnement(at, etat, { url, resource, kId, kFin }) {
  const dans = (h) => new Date(Date.now() + h * 3600 * 1000).toISOString();
  const h = { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' };
  // un seul abonnement par adresse : on supprime les doublons (sinon Outlook prévient plusieurs fois pour le même mail)
  try {
    const l = await (await fetch(`${G}/subscriptions`, { headers: h })).json();
    const miens = (l.value || []).filter((x) => x.notificationUrl === url)
      .sort((x, y) => (x.id === etat[kId] ? -1 : y.id === etat[kId] ? 1 : String(y.expirationDateTime).localeCompare(String(x.expirationDateTime))));
    if (miens.length) { etat[kId] = miens[0].id; etat[kFin] = miens[0].expirationDateTime; }
    for (const x of miens.slice(1)) await fetch(`${G}/subscriptions/${x.id}`, { method: 'DELETE', headers: h });
  } catch (e) { console.warn('abonnements', e.message); }
  if (etat[kId] && etat[kFin] && new Date(etat[kFin]).getTime() - Date.now() > 24 * 3600 * 1000) return 'ok';
  if (etat[kId]) {
    const r = await fetch(`${G}/subscriptions/${etat[kId]}`, { method: 'PATCH', headers: h, body: JSON.stringify({ expirationDateTime: dans(70) }) });
    if (r.ok) { etat[kFin] = (await r.json()).expirationDateTime; return 'renouvelé'; }
  }
  const r = await fetch(`${G}/subscriptions`, { method: 'POST', headers: h, body: JSON.stringify({
    changeType: 'created', notificationUrl: url, resource, expirationDateTime: dans(70), clientState: clientState()
  }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { console.warn('abonnement outlook', resource, r.status, d.error && d.error.message); return 'raté ' + r.status; }
  etat[kId] = d.id; etat[kFin] = d.expirationDateTime;
  return 'créé';
}
export async function garderAbonnement(at, etat) {
  const recus = await unAbonnement(at, etat, { url: NOTIF_URL(), resource: "me/mailFolders('inbox')/messages", kId: 'subId', kFin: 'subFin' });
  const envoyes = await unAbonnement(at, etat, { url: NOTIF_ENV_URL(), resource: "me/mailFolders('sentitems')/messages", kId: 'subEnvId', kFin: 'subEnvFin' }).catch((e) => 'raté ' + e.message);
  return envoyes === 'ok' || envoyes === 'renouvelé' || envoyes === 'créé' ? recus : recus + ' (envoyés : ' + envoyes + ')';
}

// ---------- Réveiller Claude sur GitHub ----------
/** @param {string} [workflow] robot GitHub à lancer (09/12, MAI4 : aussi le secours du tri, tri-claude.yml) */
export async function reveillerClaude(workflow = WORKFLOW) {
  const tok = (process.env.GITHUB_DISPATCH_TOKEN || '').trim();
  if (!tok) return 'pas de clé GitHub';
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${workflow}/dispatches`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json', 'User-Agent': 'mon-qg', 'X-GitHub-Api-Version': '2022-11-28' },
    body: JSON.stringify({ ref: 'main' })
  });
  if (!r.ok) console.warn('github dispatch', r.status);
  return r.ok ? 'réveillé' : 'raté ' + r.status;
}

// ---------- Vérifier que l'appel vient bien du workflow GitHub de Franck (jeton OIDC signé par GitHub) ----------
let JWKS = null;
async function cleGithub(kid) {
  if (!JWKS || !JWKS.keys.some((k) => k.kid === kid)) {
    JWKS = await (await fetch('https://token.actions.githubusercontent.com/.well-known/jwks')).json();
  }
  const jwk = (JWKS.keys || []).find((k) => k.kid === kid);
  return jwk ? crypto.createPublicKey({ key: jwk, format: 'jwk' }) : null;
}
const b64url = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
export async function vientDeGithub(req) {
  try {
    const t = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const [h, p, s] = t.split('.');
    if (!h || !p || !s) return false;
    const head = JSON.parse(b64url(h).toString('utf8'));
    const pay = JSON.parse(b64url(p).toString('utf8'));
    if (head.alg !== 'RS256') return false;
    const key = await cleGithub(head.kid);
    if (!key) return false;
    const ok = crypto.verify('RSA-SHA256', Buffer.from(h + '.' + p), key, b64url(s));
    const now = Math.floor(Date.now() / 1000);
    return ok && pay.iss === 'https://token.actions.githubusercontent.com' && pay.aud === AUD
      && String(pay.repository).toLowerCase() === REPO.toLowerCase() && pay.ref === 'refs/heads/main'
      && pay.exp > now && pay.nbf <= now + 60;
  } catch { return false; }
}

// ---------- Mails qui attendent une réponse préparée par Claude ----------
async function refMail(rowId) {
  const kids = await notion(`blocks/${rowId}/children?page_size=5`);
  const b = (kids.results || []).find((x) => x.type === 'code');
  try { return b ? JSON.parse((b.code.rich_text || []).map((t) => t.plain_text || '').join('')) : null; } catch { return null; }
}
async function lignesSansReponse(max = 8) {
  const d = await notion(`data_sources/${journalDs()}/query`, 'POST', {
    page_size: 30,
    sorts: [{ property: 'Quand', direction: 'descending' }],
    filter: { and: [{ property: 'Type', select: { equals: 'Mail' } }, { property: 'Statut', select: { equals: 'À valider' } }] }
  });
  return (d.results || [])
    .map((r) => ({ id: r.id, et: txt(r.properties['Étiquettes']), question: txt(r.properties.Question), brouillon: r.properties.Brouillon && r.properties.Brouillon.url }))
    .filter((l) => /tri auto/i.test(l.et) && !/claude/i.test(l.et) && !l.brouillon)
    .slice(0, max);
}
export async function mailsPourClaude(at) {
  const out = [];
  for (const l of await lignesSansReponse()) {
    const ref = await refMail(l.id);
    if (!ref || !ref.mid) continue;
    const r = await fetch(`${G}/me/messages/${encodeURIComponent(ref.mid)}?$select=subject,from,toRecipients,ccRecipients,receivedDateTime,body`, {
      headers: { Authorization: 'Bearer ' + at, Prefer: 'IdType="ImmutableId", outlook.body-content-type="text"' }
    });
    if (!r.ok) continue;
    const m = await r.json();
    const adr = (x) => ((x || {}).emailAddress || {});
    out.push({
      rowId: l.id,
      de: `${adr(m.from).name || ''} <${adr(m.from).address || ''}>`,
      a: (m.toRecipients || []).map((x) => adr(x).address).join(', '),
      copie: (m.ccRecipients || []).map((x) => adr(x).address).join(', '),
      date: m.receivedDateTime,
      sujet: m.subject || '',
      action_attendue: l.question,
      texte: String((m.body && m.body.content) || '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').slice(0, 5000)
    });
  }
  return out;
}

// ---------- Enregistrer les réponses de Claude : gardées dans Mon QG, PAS dans Outlook ----------
// Décision du 03/11 : aucun brouillon Outlook tant que Franck n'a pas lu le mail et validé la réponse dans Mon QG
// (sinon Outlook affiche « [Brouillon] » sur le mail reçu et Franck croit qu'il est traité).
const morceaux = (s) => { const out = []; for (let i = 0; i < s.length; i += 1900) out.push({ type: 'text', text: { content: s.slice(i, i + 1900) } }); return out; };
const insere = (html, t) => (/<body[^>]*>/i.test(html) ? html.replace(/<body[^>]*>/i, (b) => b + enHtml(t)) : enHtml(t) + html);
// C79 (09/12/2026, IND1) : police lue dans config/organisation.json › police ; aucune imposée si rien n'est réglé.
/** @param {string} t @param {{style:string}} [p] */
export const enHtml = (t, p = POLICE_BROUILLON) => htmlBrouillon(t, p);
// une réponse avec un trou à remplir n'est pas « sûre » : on pose la question à la place
const aTrou = (t) => /\[\s*(À|A) COMPL[ÉE]TER/i.test(String(t || ''));
export async function enregistrerReponses(at, reponses) {
  let faits = 0;
  for (const x of (reponses || []).slice(0, 10)) {
    if (!x || !x.rowId) continue;
    const ref = await refMail(x.rowId).catch(() => null);
    const texte = String(x.reponse || '').trim();
    const question = String(x.question || '').trim();
    const sure = texte && !question && !aTrou(texte);
    if (sure && ref && ref.mid) await garderReponse(x.rowId, { mid: ref.mid, texte });
    const props = { 'Étiquettes': { rich_text: [{ text: { content: 'Tri auto, Claude' } }] } };
    if (question || (texte && aTrou(texte))) props.Question = { rich_text: [{ text: { content: (question || 'Que dois-je répondre ?').slice(0, 300) } }] };
    else if (sure) props.Question = { rich_text: [{ text: { content: ('Réponse prête : ' + String(x.resume || '')).slice(0, 300) } }] };
    await withRetry(() => notion('pages/' + x.rowId, 'PATCH', { properties: props })).catch((e) => console.warn('ligne', e.message));
    faits++;
  }
  return faits;
}
// la réponse préparée est gardée dans la ligne du Journal (bloc caché), une seule par ligne
async function garderReponse(rowId, data) {
  const r = await refBrouillon(rowId).catch(() => null);
  const rich = morceaux(JSON.stringify(data));
  if (r && r.blocId) return withRetry(() => notion(`blocks/${r.blocId}`, 'PATCH', { code: { language: 'plain text', rich_text: rich } })).catch((e) => console.warn('garde réponse', e.message));
  return withRetry(() => notion(`blocks/${rowId}/children`, 'PATCH', { children: [{ object: 'block', type: 'code', code: { language: 'plain text', rich_text: rich } }] })).catch((e) => console.warn('garde réponse', e.message));
}

// ---------- Réponse modifiable dans Mon QG (écran plein écran) ----------
// « Valider » crée le brouillon dans Outlook (1re fois) ou le réécrit. Jamais envoyé : c'est Franck qui envoie.
async function refBrouillon(rowId) {
  const kids = await notion(`blocks/${rowId}/children?page_size=20`);
  for (const b of kids.results || []) {
    if (b.type !== 'code') continue;
    try {
      const j = JSON.parse((b.code.rich_text || []).map((t) => t.plain_text || '').join(''));
      if (j && (j.did || j.texte !== undefined) && !j.cid) return { blocId: b.id, ...j };
    } catch { /* bloc d'un autre type */ }
  }
  return null;
}
export async function lireBrouillon(rowId) {
  const r = await refBrouillon(rowId);
  if (r && r.texte && (r.base || !r.did)) return { modifiable: true, texte: r.texte, lien: r.lien || null, dansOutlook: !!r.did };
  return { modifiable: false };
}
export async function ecrireBrouillon(at, rowId, texte) {
  const t = String(texte || '').trim();
  if (!t) throw Object.assign(new Error('La réponse est vide.'), { status: 400 });
  const r = await refBrouillon(rowId);
  if (!r) throw Object.assign(new Error('Cette réponse se corrige dans Outlook.'), { status: 409 });
  const h = { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json', Prefer: 'IdType="ImmutableId"' };
  let { did, lien, base } = r;
  if (!did) {
    // 1re validation : le brouillon naît maintenant dans Outlook (réponse + historique d'origine)
    const mid = r.mid || ((await refMail(rowId).catch(() => null)) || {}).mid;
    if (!mid) throw Object.assign(new Error('Mail d’origine introuvable dans Outlook.'), { status: 404 });
    const c = await fetch(`${G}/me/messages/${encodeURIComponent(mid)}/createReply`, { method: 'POST', headers: h, body: '{}' });
    if (c.status === 404) throw Object.assign(new Error('Mail d’origine introuvable dans Outlook (supprimé ?).'), { status: 404 });
    if (!c.ok) throw Object.assign(new Error('Outlook refuse le brouillon (' + c.status + ').'), { status: 502 });
    const d = await c.json();
    did = d.id; lien = d.webLink || null; base = String((d.body && d.body.content) || '');
  } else if (!base) throw Object.assign(new Error('Cette réponse se corrige dans Outlook.'), { status: 409 });
  const p = await fetch(`${G}/me/messages/${encodeURIComponent(did)}`, { method: 'PATCH', headers: h, body: JSON.stringify({ body: { contentType: 'HTML', content: insere(base, t) } }) });
  if (p.status === 404) throw Object.assign(new Error('Brouillon introuvable dans Outlook (déjà envoyé ou supprimé ?).'), { status: 404 });
  if (!p.ok) throw Object.assign(new Error('Outlook refuse la modification (' + p.status + ').'), { status: 502 });
  await withRetry(() => notion(`blocks/${r.blocId}`, 'PATCH', { code: { language: 'plain text', rich_text: morceaux(JSON.stringify({ mid: r.mid, did, lien, texte: t, base: base.length < 150000 ? base : '' })) } }))
    .catch((e) => console.warn('garde brouillon', e.message));
  if (lien) await withRetry(() => notion('pages/' + rowId, 'PATCH', { properties: { Brouillon: { url: lien } } })).catch((e) => console.warn('lien brouillon', e.message));
  return { ok: true, lien: lien || null };
}

// ---------- Bouton « Envoyer » de l'appli (appuyé par Franck, jamais par Claude) ----------
// Met d'abord la réponse relue dans le brouillon (création ou mise à jour), puis l'envoie.
export async function envoyerReponse(atServeur, atEnvoi, rowId, texte) {
  await ecrireBrouillon(atServeur, rowId, texte);
  const r = await refBrouillon(rowId);
  if (!r || !r.did) throw Object.assign(new Error('Brouillon introuvable.'), { status: 404 });
  const s = await fetch(`${G}/me/messages/${encodeURIComponent(r.did)}/send`, { method: 'POST', headers: { Authorization: 'Bearer ' + atEnvoi, Prefer: 'IdType="ImmutableId"' } });
  if (s.status === 401 || s.status === 403) throw Object.assign(new Error('Pour envoyer depuis l’appli, reconnecte Outlook une fois : Réglages, puis « Reconnecter Outlook ».'), { status: 403 });
  if (s.status === 404) throw Object.assign(new Error('Brouillon introuvable dans Outlook (déjà envoyé ?).'), { status: 404 });
  if (!s.ok) throw Object.assign(new Error('Outlook refuse l’envoi (' + s.status + ').'), { status: 502 });
  await withRetry(() => notion('pages/' + rowId, 'PATCH', { properties: { Statut: { select: { name: 'Traité' } } } })).catch((e) => console.warn('traité', e.message));
  await import('./_tri.js').then((t) => t.drapeauTermine(rowId, atServeur)).catch(() => {}); // domino : le mail répondu sort du compteur Mails
  return { ok: true, envoye: true };
}
