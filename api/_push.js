// Point 34 (V4, 07/12/2026) : le résumé du jour (bilan de nuit, classé par gravité) arrive en notification sur le téléphone,
// par la notification web de l'appli installée sur l'écran d'accueil (iPhone : iOS 16.4 et plus). Aucune bibliothèque ajoutée.
//  - L'envoi est une notification SANS contenu : le service de notification d'Apple, de Google ou de Mozilla ne voit aucun
//    chiffre ; à sa réception, le téléphone (public/sw.js) relit le résumé dans l'appli, avec la session de l'utilisateur.
//  - Signature VAPID (RFC 8292, ES256) avec node:crypto. Clés : QG_VAPID_PUBLIC et QG_VAPID_PRIVE dans Vercel si elles y sont ;
//    sinon (14/12, point 34) le serveur crée lui-même la paire au premier besoin et la garde dans qg_etat « push:secret-vapid »
//    (nom de clé « secret » : jamais copiée dans la sauvegarde ni l'export, api/_garde.js ligneGardee). La clé privée ne sort
//    jamais du serveur : personne (ni l'utilisateur, ni Claude) n'a à la voir ou la recopier.
//  - Abonnements gardés dans qg_etat « push:abonnements » (adresse du service seulement) ; adresse refusée (404, 410) = retirée.
//  - Adresse d'abonnement acceptée seulement chez un service de notification connu (jamais une adresse quelconque).
import crypto from 'node:crypto';
import { guard, send, readBody } from './_lib.js';

export const CLE_ABONNEMENTS = 'push:abonnements';
const SERVICES = /^https:\/\/([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)(\/|$)/;
const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64u = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

/** Adresse d'abonnement acceptable (service connu, https). @param {any} a */
export const adresseValide = (a) => typeof a === 'string' && a.length < 1000 && SERVICES.test(a);

/** Clé privée VAPID (d, base64url) + point public (base64url, 65 octets) → objet clé de node. */
export function clePrivee(prive, publique) {
  const p = deB64u(publique);
  if (p.length !== 65 || p[0] !== 4) throw new Error('clé publique VAPID illisible');
  return crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: b64u(deB64u(prive)), x: b64u(p.subarray(1, 33)), y: b64u(p.subarray(33)) }, format: 'jwk' });
}

/** Jeton VAPID signé (ES256) pour le service d'une adresse. @param {string} adresse @param {{ prive: string, publique: string, sujet: string, maintenant?: number }} o */
export function jetonVapid(adresse, { prive, publique, sujet, maintenant = Date.now() }) {
  const aud = new URL(adresse).origin;
  const tete = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const corps = b64u(JSON.stringify({ aud, exp: Math.floor(maintenant / 1000) + 12 * 3600, sub: sujet }));
  const sig = crypto.sign('sha256', Buffer.from(`${tete}.${corps}`), { key: clePrivee(prive, publique), dsaEncoding: 'ieee-p1363' });
  return `${tete}.${corps}.${b64u(sig)}`;
}

/** Nouvelle paire de clés VAPID (pour scripts/cles-vapid.mjs). */
export function nouvellesCles() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const j = privateKey.export({ format: 'jwk' }), pub = publicKey.export({ format: 'jwk' });
  return { prive: /** @type {string} */ (j.d), publique: b64u(Buffer.concat([Buffer.from([4]), deB64u(/** @type {string} */ (pub.x)), deB64u(/** @type {string} */ (pub.y))])) };
}

export const CLE_VAPID = 'push:secret-vapid';
/**
 * Paire de clés VAPID : Vercel d'abord (QG_VAPID_PUBLIC + QG_VAPID_PRIVE) ; sinon celle gardée par le serveur ; sinon créée,
 * gardée, puis RELUE. Deux tout premiers appels en même temps peuvent rendre deux paires : un téléphone abonné avec la
 * paire remplacée reçoit alors 403, dit par le bilan de nuit (notification.erreurs), et son bouton refait l'abonnement.
 * @param {{ env?: Record<string, string|undefined>, lire: (k: string) => Promise<any>, ecrire: (k: string, v: any) => Promise<any> }} o
 * @returns {Promise<{ publique: string, prive: string, source: 'vercel'|'serveur' }>}
 */
export async function clesVapid({ env = process.env, lire, ecrire }) {
  if (env.QG_VAPID_PRIVE && env.QG_VAPID_PUBLIC) return { publique: env.QG_VAPID_PUBLIC, prive: env.QG_VAPID_PRIVE, source: 'vercel' };
  const { valeurEtat } = await import('./_etat.js');
  const bonne = (/** @type {any} */ v) => v && typeof v.publique === 'string' && typeof v.prive === 'string' && Buffer.from(v.publique, 'base64url').length === 65;
  let v = valeurEtat(await lire(CLE_VAPID));
  if (!bonne(v)) {
    const n = nouvellesCles();
    await ecrire(CLE_VAPID, { ...n, cree: new Date().toISOString() });
    v = valeurEtat(await lire(CLE_VAPID));
    if (!bonne(v)) throw new Error('clés de notification non gardées par la base');
  }
  return { publique: v.publique, prive: v.prive, source: 'serveur' };
}

/**
 * Envoie une notification sans contenu à chaque abonnement ; retire ceux que le service refuse pour toujours (404, 410).
 * @param {{ env?: Record<string, string|undefined>, lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any>, envoyer?: typeof fetch, maintenant?: number }} [o]
 * @returns {Promise<{ ok: boolean, envoyes: number, retires: number, erreurs: string[], attente?: string }>}
 */
export async function notifierTelephones(o = {}) {
  const env = o.env || process.env;
  const s = o.lire && o.ecrire ? null : await import('./_souvenirs.js');
  const lire = o.lire || /** @type {any} */ (s).etatLire, ecrire = o.ecrire || /** @type {any} */ (s).etatEcrire;
  const { prive, publique } = await clesVapid({ env, lire, ecrire });
  const { listeDe } = await import('./_etat.js');
  const liste = listeDe(await lire(CLE_ABONNEMENTS)).filter((x) => x && adresseValide(x.adresse));
  if (!liste.length) return { ok: true, envoyes: 0, retires: 0, erreurs: [], attente: 'aucun téléphone abonné : bouton « Recevoir le résumé du jour sur ce téléphone » dans l’appli' };
  const envoyer = o.envoyer || fetch, gardes = [], erreurs = [];
  let envoyes = 0, retires = 0;
  for (const ab of liste) {
    try {
      const r = await envoyer(ab.adresse, { method: 'POST', headers: { TTL: '43200', Urgency: 'normal', 'Content-Length': '0', Authorization: `vapid t=${jetonVapid(ab.adresse, { prive, publique, sujet: env.QG_VAPID_SUJET || 'https://mon-qg.vercel.app', maintenant: o.maintenant })}, k=${publique}` } });
      if (r.status === 404 || r.status === 410) { retires++; continue; }
      gardes.push(ab);
      if (r.status >= 200 && r.status < 300) envoyes++; else erreurs.push(`service ${new URL(ab.adresse).host} : ${r.status}`);
    } catch (e) { gardes.push(ab); erreurs.push(`service ${new URL(ab.adresse).host} : ${String(/** @type {any} */ (e).message).slice(0, 80)}`); }
  }
  if (retires) await ecrire(CLE_ABONNEMENTS, gardes);
  return { ok: !erreurs.length, envoyes, retires, erreurs };
}

/** Résumé court pour la notification (relu par le téléphone). @param {any} nuit état « nuit:<date> » */
export function texteNotification(nuit, date) {
  if (!nuit || !Array.isArray(nuit.bloquantes)) return { titre: 'Mon QG', corps: `Pas de résumé de nuit pour le ${date} : à vérifier.` };
  const b = nuit.bloquantes.length, m = (nuit.mineures || []).length;
  const titre = b ? `Mon QG : ${b} alerte${b > 1 ? 's' : ''} bloquante${b > 1 ? 's' : ''}` : 'Mon QG : nuit sans alerte bloquante';
  const corps = [...nuit.bloquantes.slice(0, 3), ...(b > 3 ? [`et ${b - 3} autre(s)`] : []), ...(m ? [`${m} mineure${m > 1 ? 's' : ''}`] : [])].join(' · ').slice(0, 300) || 'Rien à signaler.';
  return { titre, corps };
}

/**
 * op=push : GET quoi=cle (clé publique pour s'abonner) ; GET quoi=resume (texte du dernier résumé, lu par public/sw.js) ;
 * POST { adresse } (abonnement de ce téléphone) ; POST { retirer: adresse }. Session de l'utilisateur obligatoire.
 * @param {any} req @param {any} res @param {{ lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any>, env?: Record<string, string|undefined> }} [d]
 */
export async function opPush(req, res, d = {}) {
  if (!guard(req, res)) return;
  const u = new URL(req.url, 'http://x');
  const s = d.lire && d.ecrire ? { etatLire: d.lire, etatEcrire: d.ecrire } : await import('./_souvenirs.js');
  const { listeDe, valeurEtat } = await import('./_etat.js');
  if (req.method === 'GET' && u.searchParams.get('quoi') === 'cle') return send(res, 200, { cle: (await clesVapid({ lire: s.etatLire, ecrire: s.etatEcrire, ...(d.env ? { env: d.env } : {}) })).publique });
  if (req.method === 'GET') {
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
    const at = valeurEtat(await s.etatLire('atoi:alerte').catch(() => null)); // D225 : une demande « À toi de faire » de moins de 30 min passe avant le résumé
    if (at && at.titre && Date.now() - Date.parse(at.le) < 30 * 60e3) return send(res, 200, { titre: at.titre, corps: at.corps, lien: at.lien });
    return send(res, 200, texteNotification(valeurEtat(await s.etatLire(`nuit:${date}`).catch(() => null)), date));
  }
  const corps = await readBody(req);
  const adresse = String((corps && (corps.adresse || corps.retirer)) || '');
  if (!adresseValide(adresse)) return send(res, 400, { erreur: 'adresse de notification refusée (service inconnu)' });
  const liste = listeDe(await s.etatLire(CLE_ABONNEMENTS)).filter((x) => x && x.adresse !== adresse);
  if (!corps.retirer) liste.push({ adresse, depuis: new Date().toISOString() });
  const gardes = liste.slice(-5); // 5 appareils au plus
  await s.etatEcrire(CLE_ABONNEMENTS, gardes);
  return send(res, 200, { ok: true, abonnes: gardes.length });
}
