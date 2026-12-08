// Cœur de Mon QG — QUE6 : une question qui parle d'un mail ou d'un document en donne le lien (spec É4, § 2 ; spec technique § 5).
// Le lien est rangé dans le contexte de la question (contexte.lien_ouvrir, contexte.lien_genre ; « contexte.lien » est déjà
// pris par les clés de passage du guichet). Un mail s'ouvre toujours par /api/home?op=ouvrirmail (appli Outlook de l'iPhone
// ou du PC, MAI1), jamais par Outlook web ; un document garde son lien OneDrive (l'appli OneDrive ou Fichiers l'ouvre).
import { lienPC, BASE_QG } from '../_outlookpc.js';

const WEB_OUTLOOK = /^https?:\/\/(outlook\.(office|office365|live)\.com|[^/]*\.outlook\.com)\//i;
const MSGID = /^<[^<>\s]{3,300}@[^<>\s]{1,200}>$/;

/** Lien qui ouvre l'appli Outlook pour un mail donné par son lien web, son id Graph ou son numéro de message (<…@…>). */
export function lienMail(ref) {
  const s = String(ref || '').trim();
  if (!s) return null;
  if (MSGID.test(s)) return BASE_QG() + '/api/home?op=ouvrirmail&msgid=' + encodeURIComponent(s);
  if (/\/api\/home\?op=ouvrirmail/.test(s)) return s;
  return lienPC(s);
}

/**
 * Le lien à ouvrir d'une question : { url, genre: 'mail' | 'document' } ou null (la question ne cite ni mail ni document).
 * @param {any} action @param {any} ctx contexte de la question
 */
export function lienAOuvrir(action = {}, ctx = {}) {
  const a = action || {}, c = ctx || {};
  if (c.lien_ouvrir) return { url: c.lien_ouvrir, genre: c.lien_genre || 'mail' };
  const doc = c.document || null;
  // un document (fichier) cité : son lien OneDrive ; un mail cité : l'appli Outlook
  if (doc && doc.genre === 'fichier' && doc.lien && !WEB_OUTLOOK.test(doc.lien)) return { url: doc.lien, genre: 'document' };
  const rel = a.relance && typeof a.relance === 'object' ? a.relance : {};
  const d = a.donnees || {};
  const refs = [doc && doc.genre === 'mail' ? doc.lien : null, c.mail_lien, c.mail_id, d.mail_lien, d.mail_internet_id, rel.mail_lien, rel.mail_internet_id,
    typeof a.mail === 'string' ? a.mail : null, a.mail && typeof a.mail === 'object' ? a.mail.id : null];
  for (const r of refs) { const url = lienMail(r); if (url) return { url, genre: 'mail' }; }
  return null;
}

/** La question parle-t-elle d'un mail ou d'un document ? (sert au test « 100 % des questions concernées ») */
export function parleDunMailOuDocument(action = {}, ctx = {}) {
  const a = action || {}, c = ctx || {}, d = a.donnees || {}, rel = a.relance && typeof a.relance === 'object' ? a.relance : {};
  return !!(c.document || c.mail_lien || c.mail_id || d.mail_lien || d.mail_internet_id || rel.mail_lien || rel.mail_internet_id || a.mail);
}
