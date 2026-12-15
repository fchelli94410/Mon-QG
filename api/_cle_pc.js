// 07/12 (V8) : authentification du robot du PC de Franck vers l'API, pour UNE seule action : noter un « passage » de site
// (op `sites`, action `passage`, api/_sites.js). Avant, seul le jeton des robots GitHub (vientDeGithub, OIDC audience
// mon-qg) l'acceptait : pc/factures.mjs --passage ne pouvait rien envoyer et le contrôle du contrôle disait « contrôle
// impossible » chaque mois.
// Méthode : signature Ed25519 (clé asymétrique).
// - La clé PRIVÉE est créée sur le PC (pc/cle-pc.mjs) et rangée seulement dans le coffre de Windows (« MonQG:clepc ») :
//   jamais dans le dépôt, un journal, OneDrive ni la console.
// - Le serveur ne connaît que la clé PUBLIQUE (variable Vercel QG_PC_CLE, base 64 SPKI) : elle ne permet pas de signer ;
//   la lire ne donne rien à un voleur (mieux qu'une empreinte d'un secret partagé, qu'il faudrait renvoyer à chaque appel).
// - Chaque envoi signe : version, action « passage », id, adresse de connexion, identifiant et mode vus, heure (ms) et
//   nombre au hasard. Refus par défaut : pas de clé publique, autre action, signature fausse, heure à plus de 5 min,
//   heure pas plus récente que le dernier envoi accepté (rejeu), empreinte de clé différente (comparée en temps constant).
// - D225 (15/12) : action `demande` aussi, mais seulement pour op=a-toi (verifierPc({ actions: ['demande'] }), champs de la demande
//   dans le message signé, anti-rejeu à part) ; op=sites n'accepte toujours que `passage`.
// - Portée : action `passage` en POST seulement ; aucune lecture (la réponse ne dit que ok ou la raison du refus).
import crypto from 'node:crypto';

export const VERSION_PC = 'mon-qg-pc-v1';
export const FENETRE_MS = 5 * 60 * 1000;
export const CLE_DERNIER_PC = 'sites:pc-dernier'; // qg_etat : heure du dernier envoi accepté (anti-rejeu)
const NONCE = /^[A-Za-z0-9_-]{16,64}$/;
const SIG = /^[A-Za-z0-9_-]{80,100}$/; // signature Ed25519 = 64 octets = 86 caractères base64url

/** D225 (15/12) : demande « À toi de faire » du PC, réduite aux champs signés (rien d'autre n'est gardé par le serveur). */
export function demandeSignee(d) {
  const x = d && typeof d === 'object' ? d : {}, t = (/** @type {any} */ v) => String(v ?? '');
  return { sujet: t(x.sujet), cause: t(x.cause), quoi: t(x.quoi), pourquoi: t(x.pourquoi), minutes: Number(x.minutes), lien: t(x.lien),
    voies: (Array.isArray(x.voies) ? x.voies : []).map((v) => ({ voie: t(v?.voie), resultat: t(v?.resultat) })), enDirect: !!x.enDirect, source: t(x.source) };
}
/** Texte signé d'une demande : même texte que pc/a-toi-qg.mjs (messageDemande, D228). */
function messageDemande(d, ts, nonce) {
  const x = demandeSignee(d);
  return JSON.stringify([VERSION_PC, 'demande', x.sujet, x.cause, x.quoi, x.pourquoi, x.minutes, x.lien, x.voies.map((v) => [v.voie, v.resultat]), x.enDirect, x.source, Number(ts), String(nonce ?? '')]);
}

/** Texte signé : un tableau JSON (aucune ambiguïté possible entre champs, même avec un retour à la ligne dedans). */
export function messagePc(corps, ts, nonce) {
  const c = corps && typeof corps === 'object' ? corps : {}, vu = c.vu && typeof c.vu === 'object' ? c.vu : {};
  if (c.action === 'demande') return messageDemande(c.demande, ts, nonce); // D225
  if (c.action === 'fait') return JSON.stringify([VERSION_PC, 'fait', String(c.sujet ?? ''), Number(ts), String(nonce ?? '')]); // D225 lot 3 : geste fait, vu par le robot
  return JSON.stringify([VERSION_PC, 'passage', String(c.id ?? ''), String(c.connexion ?? ''), String(vu.identifiant ?? ''), String(vu.mode ?? ''), Number(ts), String(nonce)]);
}

/** Clé publique Ed25519 lue de QG_PC_CLE (base 64 SPKI DER) ; absente ou illisible = null (refus). @param {Record<string, any>} [env] */
export function clePubliquePc(env = process.env) {
  const t = String((env && env.QG_PC_CLE) || '').replace(/\s+/g, '');
  if (!t) return null;
  try {
    const k = crypto.createPublicKey({ key: Buffer.from(t, 'base64'), format: 'der', type: 'spki' });
    return k.asymmetricKeyType === 'ed25519' ? k : null;
  } catch { return null; }
}

/** Empreinte courte d'une clé publique (16 caractères hexadécimaux du SHA-256 de la clé SPKI). @param {crypto.KeyObject} k */
export const empreintePc = (k) => crypto.createHash('sha256').update(k.export({ format: 'der', type: 'spki' })).digest('hex').slice(0, 16);

const egal = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

/**
 * Vérifie un envoi du PC. Ne lit ni n'écrit rien : `dernier` (heure du dernier envoi accepté) est fourni par l'appelant.
 * @param {any} corps @param {{ env?: Record<string, any>, maintenant?: number, dernier?: number, actions?: string[] }} [o] actions permises (défaut : passage seul ; D225 : « demande » pour op=a-toi)
 * @returns {{ ok: true, ts: number } | { ok: false, raison: string }}
 */
export function verifierPc(corps, o = {}) {
  const cle = clePubliquePc(o.env || process.env);
  if (!cle) return { ok: false, raison: 'clé du PC absente sur Vercel (QG_PC_CLE) : contrôle impossible' };
  const p = corps && typeof corps === 'object' && corps.pc && typeof corps.pc === 'object' ? corps.pc : null;
  if (!p) return { ok: false, raison: 'signature absente' };
  if (!(o.actions || ['passage']).includes(corps.action)) return { ok: false, raison: 'action non permise au PC' };
  if (!egal(p.kid, empreintePc(cle))) return { ok: false, raison: 'clé inconnue' };
  const ts = p.ts, maint = o.maintenant ?? Date.now();
  if (!Number.isSafeInteger(ts) || Math.abs(maint - ts) > FENETRE_MS) return { ok: false, raison: 'heure hors délai (5 min)' };
  if (typeof p.nonce !== 'string' || !NONCE.test(p.nonce) || typeof p.sig !== 'string' || !SIG.test(p.sig)) return { ok: false, raison: 'signature illisible' };
  let bon = false;
  try { bon = crypto.verify(null, Buffer.from(messagePc(corps, ts, p.nonce)), cle, Buffer.from(p.sig, 'base64url')); } catch { bon = false; }
  if (!bon) return { ok: false, raison: 'signature fausse' };
  if (Number.isFinite(o.dernier) && ts <= Number(o.dernier)) return { ok: false, raison: 'envoi déjà vu (rejeu)' };
  return { ok: true, ts };
}

/** Signe un envoi (utilisé par le PC, pc/passage-qg.mjs, et par les tests). @param {crypto.KeyObject} prive */
export function signerPc(corps, prive, { maintenant = Date.now(), nonce = crypto.randomBytes(18).toString('base64url') } = {}) {
  const pub = crypto.createPublicKey(prive);
  const sig = crypto.sign(null, Buffer.from(messagePc(corps, maintenant, nonce)), prive).toString('base64url');
  return { ...corps, action: ['demande', 'fait'].includes(corps.action) ? corps.action : 'passage', pc: { v: 1, kid: empreintePc(pub), ts: maintenant, nonce, sig } };
}
