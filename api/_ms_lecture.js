// Connexion de l'appli de secours à OneDrive et Outlook, en LECTURE SEULE (lot secours-lecture-2, 24/12/2026). Une inscription Microsoft
// à elle, sans secret ni adresse de retour : l'utilisateur tape un code, une fois. L'ancienne connexion (api/_tri_boite.js) et son
// secret ne servent pas ici et ne changent pas. Ouverte par le seul programme de calcul des robots (scripts/calcul-a-part.mjs).
// Réglages : MICROSOFT_LECTURE_CLIENT_ID et MICROSOFT_LECTURE_TENANT_ID, chez l'hébergeur du secours seulement.
// Base (qg_etat) : ms-lecture-code = demande en cours (code à taper en clair, partie secrète chiffrée) ; ms-lecture = connexion chiffrée.
// Rien d'ici ne va dans un journal : les réponses sont des mots d'une liste fermée (compta/garde/acces.mjs › MOTS).
import crypto from 'node:crypto';
import { PROFIL } from './_config.js';

const DEMANDE = 'ms-lecture-code', CONNEXION = 'ms-lecture';
const DROITS = ['Files.Read.All', 'Mail.Read'], PORTEE = `openid profile offline_access ${DROITS.join(' ')}`;
const ADMIS = [...DROITS, 'openid', 'profile', 'email', 'offline_access', 'User.Read'].map((x) => x.toLowerCase());
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE_CODE = /^https:\/\/(?:www\.|login\.)?microsoft(?:online)?\.com\//;
const GARDE_MS = 30 * 60000, DOUZE_H = 12 * 3600e3, DELAI_MS = 15e3, FINIR_MS = 75e3; // fin de connexion : moins que les 90 s du robot

// Chargés à la demande : ce fichier est importé par _tri_boite, que _souvenirs importe lui-même (boucle), et le chiffrement
// vient d'un module qui charge la compta (absente de la copie d'une autre personne).
const coffre = () => import('./_compta_cache_robot.js');
/** La base, 15 s au plus par appel, et jamais après l'heure limite de la demande.
 * @param {'etatLire' | 'etatEcrireSi'} quoi @param {any[]} a @param {number} [limite] @returns {Promise<any>} */
async function base(quoi, a, limite = Infinity) {
  const m = /** @type {any} */ (await import('./_souvenirs.js')), reste = Math.min(DELAI_MS, limite - Date.now());
  if (reste <= 0) throw new Error('base muette');
  /** @type {any} */ let t;
  const trop = new Promise((_, non) => { t = setTimeout(() => non(new Error('base muette')), reste); });
  try { return await Promise.race([m[quoi](...a), trop]); } finally { clearTimeout(t); }
}

let ouverte = false;
/** Posé par le programme de calcul du secours, jamais ailleurs. */
export function activerLecture(oui = true) { ouverte = oui; }

/** aucune = comme avant ce lot ; active = lecture seule ; fermee = réglage à moitié posé ou mal écrit, aucun accès.
 * @returns {{ etat: 'aucune' | 'active' | 'fermee', app: string, annuaire: string }} */
export function reglageLecture(env = process.env) {
  const app = String(env.MICROSOFT_LECTURE_CLIENT_ID || '').trim(), annuaire = String(env.MICROSOFT_LECTURE_TENANT_ID || '').trim();
  return { app, annuaire, etat: !ouverte || (!app && !annuaire) ? 'aucune' : GUID.test(app) && GUID.test(annuaire) ? 'active' : 'fermee' };
}

/** vrai si la demande ne contient que des lectures admises ; absente = écriture. @param {any} scope */
export function estLecture(scope) {
  const l = String(scope || '').toLowerCase().split(/\s+/).filter(Boolean), lectures = DROITS.map((x) => x.toLowerCase());
  return l.some((x) => lectures.includes(x)) && l.every((x) => lectures.includes(x) || x === 'offline_access');
}

/** clé de chiffrement tirée de la clé de la base ET du mot de passe de l'appli (la copie de sauvegarde seule ne suffit pas) ; null s'il en manque un */
function cle(env = process.env) {
  const a = String(env.SUPABASE_SERVICE_KEY || env.SUPABASE_SECRET_KEY || '').trim(), b = String(env.APP_PASSWORD || '');
  return a && b ? crypto.createHash('sha256').update(`mon-qg-ms-lecture-v1|${a}|${b}`).digest() : null;
}

/** Adresses exactes de l'utilisateur (config › adresses) ; jamais son domaine ni un alias. @returns {string[]} */
function mesAdresses() {
  try { const a = PROFIL.adresses; return [a.boite, ...(a.moi || [])].map((x) => String(x || '').trim().toLowerCase()).filter((x) => x.includes('@')); } catch { return []; }
}

/** Appel à Microsoft : { corps } lisible, ou {} (panne, délai, réponse coupée). @param {string} chemin @param {Record<string, string>} champs */
async function microsoft(chemin, champs) {
  const { app, annuaire } = reglageLecture();
  try {
    const r = await fetch(`https://login.microsoftonline.com/${annuaire}/oauth2/v2.0/${chemin}`, { method: 'POST', body: new URLSearchParams({ client_id: app, ...champs }), signal: AbortSignal.timeout(DELAI_MS) });
    const d = await r.json();
    return d && typeof d === 'object' ? d : {};
  } catch { return {}; }
}

/** Droits rendus par Microsoft : null = les deux lectures et rien de trop. @param {any} scope */
function droitsRefuses(scope) {
  const l = String(scope || '').split(/\s+/).filter(Boolean).map((x) => x.replace(/^https:\/\/graph\.microsoft\.com\//i, '').toLowerCase());
  if (l.some((x) => !ADMIS.includes(x))) return 'droits-en-trop';
  return DROITS.every((x) => l.includes(x.toLowerCase())) ? null : 'droits-manquants';
}

/** Le compte qui vient d'accepter est celui de l'utilisateur, dans son annuaire (jeton d'identité reçu de Microsoft en direct). @param {any} idToken @param {string[]} adresses */
function bonCompte(idToken, adresses) {
  const { app, annuaire } = reglageLecture();
  try {
    const p = JSON.parse(Buffer.from(String(idToken).split('.')[1], 'base64url').toString('utf8'));
    return String(p.aud).toLowerCase() === app.toLowerCase() && String(p.tid).toLowerCase() === annuaire.toLowerCase() && adresses.includes(String(p.preferred_username || '').trim().toLowerCase());
  } catch { return false; }
}

// ---------- Jeton de lecture ----------
/** @type {{ p: Promise<{ at: string | null, raison?: string }>, fin: number } | null} */ let garde = null;
export function oublierLecture() { garde = null; }

/** Jeton de lecture, gardé 30 min au plus et partagé ; sinon la raison. @returns {Promise<{ at: string | null, raison?: string }>} */
function lire() {
  if (garde && garde.fin > Date.now()) return garde.p;
  const g = { p: neuf().catch(() => ({ at: null, raison: 'base-muette', duree: 0 })), fin: Date.now() + GARDE_MS };
  garde = g;
  g.p.then((r) => { if (r.at) g.fin = Math.min(g.fin, Date.now() + r.duree); else if (garde === g) garde = null; });
  return g.p;
}

/** @returns {Promise<{ at: string | null, raison?: string, duree: number }>} */
async function neuf() {
  const non = (/** @type {string} */ raison) => ({ at: null, raison, duree: 0 });
  const { _maj: maj, ...v } = await base('etatLire', [CONNEXION]);
  const { chiffrer, dechiffrer } = await coffre();
  if (!v.secret) return non('jamais-connecte');
  const k = cle(), s = k && dechiffrer(v.secret, k);
  if (v.etat || !s || !s.rt) return non('a-refaire');
  const ecrire = (/** @type {any} */ x) => base('etatEcrireSi', [CONNEXION, x, maj]).catch(() => false); // jamais par-dessus une connexion plus récente
  const d = await microsoft('token', { grant_type: 'refresh_token', refresh_token: s.rt, scope: PORTEE });
  if (['invalid_grant', 'interaction_required', 'consent_required'].includes(d.error)) {
    await ecrire({ ...v, etat: 'a-refaire', numero: Number((d.error_codes || [])[0]) || 0 });
    return non('a-refaire');
  }
  if (['invalid_client', 'unauthorized_client'].includes(d.error)) return non('reglage-refuse'); // inscription retirée ou mal réglée : la connexion n'y est pour rien
  if (!d.access_token) return non('microsoft-muet');
  const refus = droitsRefuses(d.scope);
  if (refus) { if (v.raison !== refus) await ecrire({ ...v, raison: refus }); return non(refus); }
  const suivant = typeof d.refresh_token === 'string' && d.refresh_token !== s.rt && Date.now() - Date.parse(v.le) > DOUZE_H && chiffrer({ rt: d.refresh_token }, /** @type {Buffer} */ (k));
  if (suivant || v.raison) { const { raison: _, ...x } = v; await ecrire(suivant ? { ...x, secret: suivant, le: new Date().toISOString() } : x); }
  return { at: d.access_token, duree: Math.max(0, (Number(d.expires_in) || 0) - 300) * 1000 };
}

/** Porte de jetonServeur quand la lecture est réglée : une écriture, ou un droit pas dit, n'obtient rien et n'appelle personne.
 * @param {any} scope @param {{ lecture?: boolean }} [o] @returns {Promise<string | null>} */
export async function jetonLecture(scope, { lecture = false } = {}) {
  if (reglageLecture().etat !== 'active' || !(lecture || estLecture(scope))) return null;
  return (await lire()).at;
}

// ---------- Connexion par code (op lecturecode) ----------
const non = (/** @type {string} */ etat) => ({ ok: false, etat });
const ACCEPTE = { ok: true, etat: 'acces-accepte' };
const attendre = (/** @type {number} */ ms) => new Promise((ok) => setTimeout(ok, ms));

/** @param {any} d demande du robot : { mode: 'demander' } | { mode: 'finir', id } | { mode: 'essayer' }
 * @param {{ pause?: (ms: number) => Promise<any>, maintenant?: number, adresses?: string[] }} [o] @returns {Promise<any>} */
export async function repondreLecture(d, { pause = attendre, maintenant = Date.now(), adresses = mesAdresses() } = {}) {
  const mode = d && d.mode;
  if (!['demander', 'finir', 'essayer'].includes(mode)) return non('demande-inconnue');
  const { etat } = reglageLecture();
  if (etat !== 'active') return non(etat === 'aucune' ? 'pas-branche' : 'reglage-illisible');
  if (mode === 'essayer') return essayer();
  const k = cle();
  if (!k) return non('cle-absente');
  if (!adresses.length) return non('compte-inconnu');
  return mode === 'demander' ? demander(k, maintenant) : finir(String(d.id || ''), k, { pause, maintenant, adresses });
}

async function demander(/** @type {Buffer} */ k, /** @type {number} */ maintenant) {
  const { chiffrer } = await coffre();
  let avant = (await base('etatLire', [DEMANDE]))._maj || null;
  const d = await microsoft('devicecode', { scope: PORTEE });
  const secret = d.device_code && d.user_code && PAGE_CODE.test(String(d.verification_uri)) ? chiffrer({ demande: d.device_code }, k) : null;
  if (!secret) return non('microsoft-muet');
  const id = crypto.randomUUID(), duree = Math.min(900, Number(d.expires_in) || 900);
  const demande = { id, code: String(d.user_code), adresse: String(d.verification_uri), fin: new Date(maintenant + duree * 1000).toISOString(), secret };
  // la version lue est exigée : une écriture d'avant, arrivée en retard, n'efface pas ce code ; elle est elle-même remplacée au second essai
  for (let i = 0; i < 2; i++) {
    if (await base('etatEcrireSi', [DEMANDE, demande, avant])) return { ok: true, etat: 'code-pret', id, attendre: Math.min(30, Math.max(5, Number(d.interval) || 5)) };
    avant = (await base('etatLire', [DEMANDE]))._maj || null;
  }
  return non('remplace');
}

/** @param {string} id @param {Buffer} k @param {{ pause: (ms: number) => Promise<any>, maintenant: number, adresses: string[] }} o */
async function finir(id, k, { pause, maintenant, adresses }) {
  const { chiffrer, dechiffrer } = await coffre(), limite = Date.now() + FINIR_MS;
  const lireEtat = (/** @type {string} */ cle) => base('etatLire', [cle], limite), ecrireSi = (/** @type {any[]} */ ...a) => base('etatEcrireSi', a, limite);
  const rangee = async () => !!id && (await lireEtat(CONNEXION)).id === id;
  /** connexion rangée : jeton d'avant oublié, code effacé de la base s'il y est encore */
  const accepte = async () => {
    oublierLecture();
    try { const v = await lireEtat(DEMANDE); if (v.id === id && v.code) await ecrireSi(DEMANDE, { id }, v._maj); } catch { /* il ne sert plus : consommé */ }
    return ACCEPTE;
  };
  if (await rangee()) return accepte(); // réponse perdue, ou attentes croisées
  const q = await lireEtat(DEMANDE);
  if (!id || q.id !== id) return non('remplace');
  if (q.resultat) return non(q.resultat);
  // fin de cette demande : code et partie secrète effacés, raison gardée ; jamais par-dessus une demande plus récente
  const conclure = async (/** @type {string} */ mot) => { await ecrireSi(DEMANDE, { id, resultat: mot }, q._maj); return non(mot); };
  if (!(Date.parse(q.fin) > maintenant)) return conclure('expire');
  const s = dechiffrer(q.secret, k);
  if (!s || !s.demande) return conclure('code-a-refaire');
  const d = await microsoft('token', { grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: s.demande });
  const numeros = Array.isArray(d.error_codes) ? d.error_codes : [];
  if (d.error === 'slow_down') return { ok: true, etat: 'attente', ralentir: true };
  if (['authorization_declined', 'access_denied'].includes(d.error)) return conclure('refuse');
  if (d.error === 'expired_token') return conclure('expire');
  if (d.error === 'consent_required' || numeros.some((/** @type {any} */ n) => [65001, 90094].includes(n))) return conclure('accord-administrateur');
  if (d.error === 'interaction_required') return conclure('refuse');
  if (['invalid_client', 'unauthorized_client', 'invalid_scope'].includes(d.error)) return conclure('reglage-refuse');
  if (['invalid_grant', 'bad_verification_code'].includes(d.error)) {
    // code déjà consommé : une autre attente range peut-être la connexion en ce moment
    for (let i = 0; i < 20 && Date.now() + 5000 < limite; i++) { await pause(3000); if (await rangee()) return accepte(); }
    return conclure('code-a-refaire');
  }
  if (!d.access_token) return { ok: true, etat: 'attente' }; // pas encore tapé, panne ou réponse coupée
  if (!d.refresh_token) return conclure('sans-jeton-durable');
  const refus = droitsRefuses(d.scope);
  if (refus) return conclure(refus);
  if (!bonCompte(d.id_token, adresses)) return conclure('autre-compte');
  const secret = chiffrer({ rt: d.refresh_token }, k);
  for (let i = 0; secret && i < 4; i++) {
    if (i) await pause(2000);
    try {
      if (i && await rangee()) return accepte(); // écriture passée malgré une réponse perdue ; dernier tour = relecture seule
      if (i === 3) break;
      if ((await lireEtat(DEMANDE)).id !== id) return non('remplace');
      if (!(await ecrireSi(CONNEXION, { id, le: new Date().toISOString(), secret }, (await lireEtat(CONNEXION))._maj || null))) continue;
      return accepte();
    } catch { /* base muette : nouvel essai */ }
  }
  return conclure('base-refuse').catch(() => non('base-refuse'));
}

/** Lecture réelle par la même porte que les robots : un élément OneDrive, un mail ; oui ou non, jamais ce qui est lu. */
async function essayer() {
  const { jetonServeur } = await import('./_tri_boite.js');
  const lit = async (/** @type {string | null} */ at, /** @type {string} */ chemin) => {
    if (!at) return false;
    try { const r = await fetch(`https://graph.microsoft.com/v1.0/me/${chemin}`, { headers: { Authorization: 'Bearer ' + at }, signal: AbortSignal.timeout(DELAI_MS) }); return r.ok && Array.isArray((await r.json()).value); } catch { return false; }
  };
  const af = await jetonServeur('Files.Read.All offline_access');
  if (!af) return { ok: false, etat: (await lire()).raison || 'microsoft-muet', fichiers: false, mails: false };
  const fichiers = await lit(af, 'drive/root/children?$top=1&$select=name');
  const mails = await lit(await jetonServeur('Mail.ReadWrite Files.ReadWrite offline_access', { lecture: true }), 'messages?$top=1&$select=id');
  return { ok: fichiers && mails, etat: fichiers && mails ? 'essai-reussi' : 'lecture-refusee', fichiers, mails };
}
