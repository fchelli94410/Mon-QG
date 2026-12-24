// Mails en direct : Outlook prévient Mon QG à chaque nouveau mail (abonnement Microsoft Graph), puis le tri gratuit
// repère les mails qui demandent une action et leur donne une tâche (api/_mailtache.js tacheDuMail).
// RET2 (09/12/2026, C84, G44) : les réponses préparées par Claude sont retirées (robot mails-claude, ops amails /
// reponses / secours-mails, bouton « Envoyer »). Restent l'abonnement Outlook, le réveil d'un robot GitHub
// nommé (secours du tri, tri-claude.yml) et la vérification du jeton des robots. Jamais d'envoi.
import crypto from 'node:crypto';
import { DEPOT } from './_config.js';
import { adresse } from './_adresse.js';

const G = 'https://graph.microsoft.com/v1.0';
const REPO = DEPOT; // 07/12 (T13) : lu dans config/profil.json
const AUD = 'mon-qg';

// ---------- Abonnement Outlook (créé ou renouvelé à chaque tri ; dure 3 jours, renouvelé avant) ----------
const SANS_SECRET = crypto.randomBytes(32).toString('hex'); // secret absent : signature au hasard, aucun avis reconnu (lot cles-absentes)
const secretAvis = () => { const s = process.env.MICROSOFT_CLIENT_SECRET || ''; return s.trim() ? s : SANS_SECRET; };
export const clientState = () => crypto.createHash('sha256').update('mon-qg-notif-v1|' + secretAvis()).digest('hex').slice(0, 64);
const NOTIF_URL = () => adresse() + '/api/notif';
// 17/11 : 2e abonnement sur les mails ENVOYÉS (un mail envoyé à un contact est rattaché à sa fiche et coche sa tâche dès l'envoi)
const NOTIF_ENV_URL = () => adresse() + '/api/notif-envoyes';
// 13/12 (C112, règle 4) : 3e abonnement sur le dossier « À traiter » (identifiant fixe noté par le tri, dossierStable) : un mail
// que Franck y met devient une tâche en moins d'une minute (api/_atraiter.js). Adresse à part : un abonnement par adresse.
const NOTIF_AT_URL = () => adresse() + '/api/notif-atraiter';

async function unAbonnement(at, etat, { url, resource, kId, kFin, kRes = '' }) {
  const dans = (h) => new Date(Date.now() + h * 3600 * 1000).toISOString();
  const h = { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' };
  // dossier suivi changé (« À traiter » recréé) : les anciens abonnements de cette adresse sont tous effacés (boucle des doublons), un nouveau est créé
  const perime = !!(kRes && etat[kRes] && etat[kRes] !== resource);
  if (perime) { delete etat[kId]; delete etat[kFin]; }
  // un seul abonnement par adresse : on supprime les doublons (sinon Outlook prévient plusieurs fois pour le même mail)
  try {
    const l = await (await fetch(`${G}/subscriptions`, { headers: h })).json();
    const miens = (l.value || []).filter((x) => x.notificationUrl === url)
      .sort((x, y) => (x.id === etat[kId] ? -1 : y.id === etat[kId] ? 1 : String(y.expirationDateTime).localeCompare(String(x.expirationDateTime))));
    if (miens.length && !perime) { etat[kId] = miens[0].id; etat[kFin] = miens[0].expirationDateTime; }
    for (const x of miens.slice(perime ? 0 : 1)) await fetch(`${G}/subscriptions/${x.id}`, { method: 'DELETE', headers: h });
    if (kRes) etat[kRes] = resource;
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
  etat[kId] = d.id; etat[kFin] = d.expirationDateTime; if (kRes) etat[kRes] = resource;
  return 'créé';
}
export async function garderAbonnement(at, etat) {
  const recus = await unAbonnement(at, etat, { url: NOTIF_URL(), resource: "me/mailFolders('inbox')/messages", kId: 'subId', kFin: 'subFin' });
  const envoyes = await unAbonnement(at, etat, { url: NOTIF_ENV_URL(), resource: "me/mailFolders('sentitems')/messages", kId: 'subEnvId', kFin: 'subEnvFin' }).catch((e) => 'raté ' + e.message);
  // « À traiter » : seulement si le tri connaît déjà le dossier ; un abonnement raté ne casse rien (l'étape « drapeaux » reste le filet)
  const idAT = (etat.dossiers || {})['À traiter'];
  const aTraiter = idAT ? await unAbonnement(at, etat, { url: NOTIF_AT_URL(), resource: `me/mailFolders('${idAT}')/messages`, kId: 'subATId', kFin: 'subATFin', kRes: 'subATRes' }).catch((e) => 'raté ' + e.message) : 'ok';
  const bon = (x) => x === 'ok' || x === 'renouvelé' || x === 'créé';
  return recus + (bon(envoyes) ? '' : ' (envoyés : ' + envoyes + ')') + (bon(aTraiter) ? '' : ' (à traiter : ' + aTraiter + ')');
}

// ---------- Réveiller Claude sur GitHub ----------
/** @param {string} workflow robot GitHub à lancer (09/12, MAI4 : le secours du tri, tri-claude.yml ; RET2 : plus de robot par défaut) */
export async function reveillerClaude(workflow) {
  if (!workflow) return 'aucun robot nommé';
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
    const lu = await (await fetch('https://token.actions.githubusercontent.com/.well-known/jwks')).json();
    if (!Array.isArray(lu && lu.keys)) return null; // 23/12 : réponse d'erreur jamais gardée, l'appel suivant relit
    JWKS = lu;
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


// ---------- RET2 : ops gelées dans api/home.js ----------
// api/home.js est gelé (empreinte vérifiée par les tests X-2 et AG-X) : ses ops amails, reponses et secours-mails
// importent encore ces deux noms. Ils ne font plus rien : aucune lecture de mail, aucune écriture, réponse vide.
/** @param {...any} _ignores arguments de l'ancien appel (jeton Outlook, réponses), ignorés */
export async function mailsPourClaude(..._ignores) { return []; }
/** @param {...any} _ignores */
export async function enregistrerReponses(..._ignores) { return 0; }
