// 04/12 : garde-fou des brouillons. Avant de proposer un mail, Claude voit les derniers échanges avec le destinataire
// (ce qui a déjà été demandé, envoyé ou réglé, et qui a posé la question). Né d'une erreur : demander à Fideliance
// un justificatif de 240 € alors que c'était Fideliance qui avait posé la question le 16/04/2026.

import { PRENOM } from './_config.js';
const jourParis = (/** @type {any} */ iso) => { const d = new Date(String(iso || '')); return iso && !isNaN(d.getTime()) ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(d) : ''; };
export const CONSIGNE_ECHANGES = `AVANT D'EN PARLER À ${PRENOM.toUpperCase()}, relis deja_echange : si un point du brouillon a déjà été demandé, déjà reçu, déjà réglé, ou si c'est le destinataire lui-même qui a posé la question, corrige le brouillon (nouveau brouillon_mail) et dis-le à ${PRENOM}.`;

/** Derniers échanges (reçus et envoyés) avec une adresse, du plus récent au plus ancien, sans les brouillons.
 * @param {any[]} messages messages Graph (subject, from, toRecipients, ccRecipients, receivedDateTime, bodyPreview, isDraft)
 * @param {string} adresse @param {number} [max] */
export function echangesAvec(messages, adresse, max = 12) {
  const a = String(adresse || '').trim().toLowerCase();
  if (!a) return [];
  const adr = (/** @type {any} */ x) => String(((x || {}).emailAddress || {}).address || '').toLowerCase();
  return (messages || [])
    .filter((m) => m && !m.isDraft)
    .filter((m) => adr(m.from) === a || [...(m.toRecipients || []), ...(m.ccRecipients || [])].some((r) => adr(r) === a))
    .sort((x, y) => String(y.receivedDateTime || '').localeCompare(String(x.receivedDateTime || '')))
    .slice(0, max)
    .map((m) => ({
      ...(m.id ? { id: m.id } : {}), // 18/12 : pour répondre dans ce fil (repondreA) ; un mail envoyé par soi = réponse à tous sans soi (api/_ms.js createDraft)
      date: jourParis(m.receivedDateTime), // 18/12 (relecture) : jour de Paris, pas UTC
      sens: adr(m.from) === a ? 'reçu' : 'envoyé',
      sujet: m.subject || '',
      extrait: String(m.bodyPreview || '').replace(/\s+/g, ' ').trim().slice(0, 300)
    }));
}

/** Va chercher dans Outlook les échanges avec l'adresse (un an). Ne lève jamais : [] si Outlook ne répond pas, sauf
 * strict = true (18/12 : brouillon_mail doit savoir si la recherche a échoué). @param {string} at jeton Graph @param {string} adresse
 * @param {{ strict?: boolean }} [o] */
export async function chercherEchanges(at, adresse, { strict = false } = {}) {
  try {
    const a = String(adresse || '').trim();
    if (!at || !/@/.test(a)) return [];
    const q = encodeURIComponent('"participants:' + a.replace(/"/g, '') + '"');
    const r = await fetch(`https://graph.microsoft.com/v1.0/me/messages?$search=${q}&$top=40&$select=id,subject,from,toRecipients,ccRecipients,receivedDateTime,bodyPreview,isDraft`, { headers: { Authorization: 'Bearer ' + at } });
    if (!r.ok) { if (strict) throw new Error('Outlook ' + r.status); return []; }
    return echangesAvec((await r.json()).value || [], a);
  } catch (e) { if (strict) throw e; return []; }
}
