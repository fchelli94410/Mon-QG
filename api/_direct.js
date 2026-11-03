// Mails en direct : Outlook prévient Mon QG à chaque nouveau mail (abonnement Microsoft Graph),
// le tri gratuit repère les mails qui demandent une action, puis Claude (abonnement Pro de Franck,
// sur GitHub Actions) prépare la réponse. Mon QG crée alors le BROUILLON dans Outlook. Jamais d'envoi.
import crypto from 'node:crypto';
import { notion, withRetry, DEFAULT_JOURNAL } from './_lib.js';

const G = 'https://graph.microsoft.com/v1.0';
const REPO = 'fchelli94410/Mon-QG';
const WORKFLOW = 'mails-claude.yml';
const AUD = 'mon-qg';
const journalDs = () => (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim();
const txt = (p) => ((p && (p.title || p.rich_text)) || []).map((t) => t.plain_text || '').join('').trim();

// ---------- Abonnement Outlook (créé ou renouvelé à chaque tri ; dure 3 jours, renouvelé avant) ----------
export const clientState = () => crypto.createHash('sha256').update('mon-qg-notif-v1|' + (process.env.MICROSOFT_CLIENT_SECRET || '')).digest('hex').slice(0, 64);
const NOTIF_URL = () => (process.env.MONQG_URL || 'https://mon-qg.vercel.app') + '/api/notif';

export async function garderAbonnement(at, etat) {
  const dans = (h) => new Date(Date.now() + h * 3600 * 1000).toISOString();
  const h = { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' };
  // un seul abonnement : on supprime les doublons (sinon Outlook prévient plusieurs fois pour le même mail)
  try {
    const l = await (await fetch(`${G}/subscriptions`, { headers: h })).json();
    const miens = (l.value || []).filter((x) => x.notificationUrl === NOTIF_URL())
      .sort((x, y) => (x.id === etat.subId ? -1 : y.id === etat.subId ? 1 : String(y.expirationDateTime).localeCompare(String(x.expirationDateTime))));
    if (miens.length) { etat.subId = miens[0].id; etat.subFin = miens[0].expirationDateTime; }
    for (const x of miens.slice(1)) await fetch(`${G}/subscriptions/${x.id}`, { method: 'DELETE', headers: h });
  } catch (e) { console.warn('abonnements', e.message); }
  if (etat.subId && etat.subFin && new Date(etat.subFin).getTime() - Date.now() > 24 * 3600 * 1000) return 'ok';
  if (etat.subId) {
    const r = await fetch(`${G}/subscriptions/${etat.subId}`, { method: 'PATCH', headers: h, body: JSON.stringify({ expirationDateTime: dans(70) }) });
    if (r.ok) { etat.subFin = (await r.json()).expirationDateTime; return 'renouvelé'; }
  }
  const r = await fetch(`${G}/subscriptions`, { method: 'POST', headers: h, body: JSON.stringify({
    changeType: 'created', notificationUrl: NOTIF_URL(), resource: "me/mailFolders('inbox')/messages",
    expirationDateTime: dans(70), clientState: clientState()
  }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { console.warn('abonnement outlook', r.status, d.error && d.error.message); return 'raté ' + r.status; }
  etat.subId = d.id; etat.subFin = d.expirationDateTime;
  return 'créé';
}

// ---------- Réveiller Claude sur GitHub ----------
export async function reveillerClaude() {
  const tok = (process.env.GITHUB_DISPATCH_TOKEN || '').trim();
  if (!tok) return 'pas de clé GitHub';
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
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

// ---------- Enregistrer les réponses de Claude : brouillon Outlook + ligne Mon QG ----------
const echappe = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const morceaux = (s) => { const out = []; for (let i = 0; i < s.length; i += 1900) out.push({ type: 'text', text: { content: s.slice(i, i + 1900) } }); return out; };
const insere = (html, t) => (/<body[^>]*>/i.test(html) ? html.replace(/<body[^>]*>/i, (b) => b + enHtml(t)) : enHtml(t) + html);
const enHtml = (t) => `<div style="font-family:'Century Gothic',sans-serif;font-size:12pt">${echappe(t).replace(/\n/g, '<br>')}</div><br>`;
export async function enregistrerReponses(at, reponses) {
  const h = { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json', Prefer: 'IdType="ImmutableId"' };
  let faits = 0;
  for (const x of (reponses || []).slice(0, 10)) {
    if (!x || !x.rowId) continue;
    const ref = await refMail(x.rowId).catch(() => null);
    let lien = null;
    if (ref && ref.mid && String(x.reponse || '').trim()) {
      const c = await fetch(`${G}/me/messages/${encodeURIComponent(ref.mid)}/createReply`, { method: 'POST', headers: h, body: '{}' });
      if (c.ok) {
        const d = await c.json();
        const html = String((d.body && d.body.content) || '');
        const corps = insere(html, x.reponse);
        const p = await fetch(`${G}/me/messages/${d.id}`, { method: 'PATCH', headers: h, body: JSON.stringify({ body: { contentType: 'HTML', content: corps } }) });
        if (p.ok) {
          lien = d.webLink || null;
          // garde la réponse et l'historique d'origine : Franck pourra corriger la réponse dans Mon QG (brouillon réécrit, jamais envoyé)
          if (html.length < 150000) {
            await withRetry(() => notion(`blocks/${x.rowId}/children`, 'PATCH', { children: [{ object: 'block', type: 'code', code: { language: 'plain text', rich_text: morceaux(JSON.stringify({ did: d.id, lien, texte: String(x.reponse), base: html })) } }] }))
              .catch((e) => console.warn('garde brouillon', e.message));
          }
        }
      } else console.warn('brouillon', c.status);
    }
    const props = { 'Étiquettes': { rich_text: [{ text: { content: 'Tri auto, Claude' } }] } };
    if (lien) props.Brouillon = { url: lien };
    if (x.question) props.Question = { rich_text: [{ text: { content: String(x.question).slice(0, 300) } }] };
    else if (x.resume) props.Question = { rich_text: [{ text: { content: ('Réponse prête : ' + String(x.resume)).slice(0, 300) } }] };
    await withRetry(() => notion('pages/' + x.rowId, 'PATCH', { properties: props })).catch((e) => console.warn('ligne', e.message));
    faits++;
  }
  return faits;
}

// ---------- Réponse modifiable dans Mon QG (écran plein écran) ----------
// Le brouillon est réécrit dans Outlook : réponse de Franck + historique d'origine. Jamais envoyé.
async function refBrouillon(rowId) {
  const kids = await notion(`blocks/${rowId}/children?page_size=20`);
  for (const b of kids.results || []) {
    if (b.type !== 'code') continue;
    try {
      const j = JSON.parse((b.code.rich_text || []).map((t) => t.plain_text || '').join(''));
      if (j && j.did) return { blocId: b.id, ...j };
    } catch { /* bloc d'un autre type */ }
  }
  return null;
}
export async function lireBrouillon(rowId) {
  const r = await refBrouillon(rowId);
  return r && r.base ? { modifiable: true, texte: r.texte || '', lien: r.lien || null } : { modifiable: false };
}
export async function ecrireBrouillon(at, rowId, texte) {
  const t = String(texte || '').trim();
  if (!t) throw Object.assign(new Error('La réponse est vide.'), { status: 400 });
  const r = await refBrouillon(rowId);
  if (!r || !r.base) throw Object.assign(new Error('Cette réponse se corrige dans Outlook.'), { status: 409 });
  const h = { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json', Prefer: 'IdType="ImmutableId"' };
  const p = await fetch(`${G}/me/messages/${encodeURIComponent(r.did)}`, { method: 'PATCH', headers: h, body: JSON.stringify({ body: { contentType: 'HTML', content: insere(r.base, t) } }) });
  if (p.status === 404) throw Object.assign(new Error('Brouillon introuvable dans Outlook (déjà envoyé ou supprimé ?).'), { status: 404 });
  if (!p.ok) throw Object.assign(new Error('Outlook refuse la modification (' + p.status + ').'), { status: 502 });
  await withRetry(() => notion(`blocks/${r.blocId}`, 'PATCH', { code: { language: 'plain text', rich_text: morceaux(JSON.stringify({ did: r.did, lien: r.lien, texte: t, base: r.base })) } }))
    .catch((e) => console.warn('garde brouillon', e.message));
  return { ok: true, lien: r.lien || null };
}
