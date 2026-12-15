// D228 (15/12/2026) : demandes du robot du PC vers l'écran « À toi de faire » (COL24, D225), signées avec la clé du PC
// (coffre de Windows, pc/cle-pc.mjs). Le robot ne demande que ce que Franck seul peut faire : valider sur son téléphone,
// donner un code SMS, faire un captcha, ranger de nouveau un mot de passe que le site refuse. Cause absente de la liste de
// api/_a_toi.js : rien n'est envoyé.
// Appelé par pc/factures.mjs (preveneur) : pendant l'attente d'un geste (en direct, alerte tout de suite), ou à l'arrêt du site.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { messagePc, signerPc } from '../api/_cle_pc.js';
import { validerDemande } from '../api/_a_toi.js';

export const URL_A_TOI = 'https://mon-qg.vercel.app/api/home?op=a-toi';
const QUOI = {
  mot_de_passe_refuse: (nom) => `Range de nouveau le mot de passe de ${nom} : le site le refuse`,
  validation_telephone: (nom) => `Valide la connexion à ${nom} sur ton téléphone`,
  sms: (nom) => `Donne le code reçu par SMS pour ${nom}`,
  captcha: (nom) => `Fais le contrôle « je ne suis pas un robot » de ${nom} sur ton PC`,
};

/** Cause permise d'après ce que le robot a vu ; null = rien à demander. @param {string} raison @param {{ telephone?: boolean }} [s] */
export function causeDe(raison, s = {}) {
  if (raison === 'captcha') return 'captcha';
  if (raison === 'refuse') return 'mot_de_passe_refuse';
  if (raison === 'telephone') return 'validation_telephone';
  if (raison === 'code') return s.telephone ? 'validation_telephone' : 'sms';
  return null;
}

/**
 * Demande prête à envoyer, ou null. Sujet stable tant que le blocage dure (date du début) : jamais deux fois la même demande ;
 * un geste attendu en direct a son propre sujet, un par jour et par site.
 * @param {{ site: { id: string, nom: string, telephone?: boolean }, raison: string, depuis: string, enDirect?: boolean }} o
 */
export function demandeDuRobot({ site, raison, depuis, enDirect = false }) {
  const cause = causeDe(raison, site);
  if (!cause) return null;
  return { sujet: `site:${site.id}:${cause}:${String(depuis).slice(0, 10)}${enDirect ? ':direct' : ''}`, cause, quoi: QUOI[cause](site.nom),
    pourquoi: enDirect ? 'Le robot attend ton geste maintenant pour prendre tes documents' : 'Sans ce geste, le robot ne peut pas prendre tes documents sur ce site',
    minutes: cause === 'mot_de_passe_refuse' ? 2 : 1, lien: '/sites', enDirect, source: 'robot du PC',
    voies: [{ voie: 'sites_pc', resultat: cause === 'mot_de_passe_refuse' ? 'le robot a essayé une fois le mot de passe du coffre : refusé' : enDirect ? 'le robot a ouvert le site et attend' : 'le robot a ouvert le site et s’est arrêté là' }] };
}

/** Texte signé, tous les champs compris : une seule définition, celle du serveur (api/_cle_pc.js). */
export const messageDemande = (demande, ts, nonce) => messagePc({ action: 'demande', demande }, ts, nonce);
/** @param {any} demande @param {crypto.KeyObject} prive @param {{ maintenant?: number, nonce?: string }} [o] */
export const signerDemande = (demande, prive, o = {}) => signerPc({ action: 'demande', demande }, prive, o);

/** Envoi signé commun ; ne lève jamais. @returns {Promise<{ status?: number, raison?: string }>} */
async function poster(corps, { cle, fetch = globalThis.fetch, url = URL_A_TOI, maintenant = Date.now() }) {
  if (!cle) return { raison: 'clé du PC absente : pc\\cle-pc.bat' };
  let prive;
  try { prive = crypto.createPrivateKey({ key: Buffer.from(cle, 'base64'), format: 'der', type: 'pkcs8' }); } catch { return { raison: 'clé du PC illisible : pc\\cle-pc.bat' }; }
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(signerPc(corps, prive, { maintenant })), signal: AbortSignal.timeout(15000) });
    const b = r.ok ? {} : await r.json().catch(() => ({}));
    return { status: r.status, raison: String(b.erreur || b.error || `réponse ${r.status}`).slice(0, 160) };
  } catch (e) { return { raison: `Mon QG injoignable (${String((e && e.name) || 'erreur')})` }; }
}

/**
 * Envoie la demande. Ne lève jamais et n'arrête jamais le robot. La clé n'est écrite nulle part.
 * @param {{ cle: string | null, demande: any, fetch?: any, url?: string, maintenant?: number }} o
 * @returns {Promise<{ etat: 'envoyée' | 'déjà demandée' | 'rien à demander' | 'pas envoyée', raison?: string }>}
 */
export async function envoyerDemande({ demande, ...o }) {
  if (!demande) return { etat: 'rien à demander' };
  const defauts = validerDemande(demande);
  if (defauts.length) return { etat: 'pas envoyée', raison: defauts.join(' ; ').slice(0, 160) };
  const r = await poster({ action: 'demande', demande }, o);
  return r.status === 200 ? { etat: 'envoyée' } : r.status === 409 ? { etat: 'déjà demandée' } : { etat: 'pas envoyée', raison: r.raison };
}

/**
 * D280 : geste fait, vu par le robot (le site l'a laissé entrer) : la demande se ferme. 404 = plus ouverte (déjà close) : fini aussi.
 * @param {{ cle: string | null, sujet: string, fetch?: any, url?: string, maintenant?: number }} o
 * @returns {Promise<{ etat: 'close' | 'déjà close' | 'pas close', raison?: string }>}
 */
export async function cloreDemande({ sujet, ...o }) {
  const r = await poster({ action: 'fait', sujet }, o);
  return r.status === 200 ? { etat: 'close' } : r.status === 404 ? { etat: 'déjà close' } : { etat: 'pas close', raison: r.raison };
}

/**
 * Pour un site : prevenir(raison, { enDirect, depuis }), puis prevenir.clore() quand le site a laissé entrer le robot.
 * Un geste déjà demandé en direct n'est pas redemandé à l'arrêt du même passage. Les sujets créés sont gardés dans `fichier`
 * (par site) tant que la demande n'est pas close : une panne de réseau est rattrapée à la connexion suivante.
 * Rien n'arrête le robot ; le journal dit ce qui est parti.
 * @param {{ cle: string | null, site: any, log: (t: string) => void, fichier: string, envoyer?: typeof envoyerDemande, fermer?: typeof cloreDemande }} o
 */
export function preveneur({ cle, site, log, fichier, envoyer = envoyerDemande, fermer = cloreDemande }) {
  let direct = false, /** @type {Promise<any>} */ enCours = Promise.resolve();
  const lire = () => { try { return JSON.parse(fs.readFileSync(fichier, 'utf8')); } catch { return {}; } };
  const garder = (sujets) => { const t = lire(); if (sujets.length) t[site.id] = sujets; else delete t[site.id]; try { fs.writeFileSync(fichier, JSON.stringify(t, null, 1)); } catch (e) { log(`[${site.id}] À toi de faire : suivi pas écrit (${e.code || 'erreur'})`); } };
  const faire = async (raison, { enDirect = false, depuis = new Date().toISOString() } = {}) => {
    if (direct && raison !== 'refuse') return null;
    const demande = demandeDuRobot({ site, raison, depuis, enDirect }), r = await envoyer({ cle, demande });
    if (demande && (r.etat === 'envoyée' || r.etat === 'déjà demandée')) { if (enDirect) direct = true; garder([...new Set([...(lire()[site.id] || []), demande.sujet])]); }
    if (r.etat !== 'rien à demander') log(`[${site.id}] À toi de faire : demande ${r.etat}${r.raison ? ` (${r.raison})` : ''}`);
    return r;
  };
  // l'un après l'autre : le serveur refuse un envoi plus ancien que le dernier reçu
  const prevenir = (raison, o = {}) => (enCours = enCours.catch(() => {}).then(() => faire(raison, o)));
  prevenir.clore = async () => {
    await enCours.catch(() => {});
    const restent = [];
    for (const sujet of lire()[site.id] || []) {
      const r = await fermer({ cle, sujet });
      if (r.etat === 'pas close') restent.push(sujet);
      log(`[${site.id}] À toi de faire : demande ${r.etat}${r.raison ? ` (${r.raison})` : ''}`);
    }
    if (lire()[site.id]) garder(restent);
  };
  return prevenir;
}
