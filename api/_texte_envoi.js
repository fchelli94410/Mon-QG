// C157 (REL8) : une attente tirée d'un mail envoyé a une preuve : la phrase où l'utilisateur demande quelque chose, retrouvée dans ce
// qu'il a écrit lui-même (jamais dans le mail transféré ou cité dessous). Pas de phrase = pas de carte. Fonctions pures.
// Test : tests/attente-demande-ecrite.test.js.
import { sansAcc } from './_relances.js';

const ENTETE = /^\s*[>*\s]*(de|from|exp[ée]diteur)\s*:\s*\S/i;
const SUITE = /^\s*[>*\s]*(envoy[ée]|date|sent|[àa]|to|objet|subject|cc)\s*:/i;
const COUPURE = /^\s*(_{10,}|-{2,}\s*(message d.origine|original message|message transf[ée]r[ée]|forwarded message)|(d[ée]but du message (transf[ée]r[ée]|r[ée]exp[ée]di[ée])|begin forwarded message)\s*:)/i;
// « Le 14 déc. 2026 à 20:02, X a écrit : », « X <a@b> a écrit le 14/12 : » : sur 1 à 4 lignes, avec une date ou une adresse et « : » à la fin
// (« Le syndic m'a écrit : il refuse » est une phrase à lui : gardée)
const CITE = /(a [ée]crit|wrote)\b.{0,60}:\s*$/i, DEBUT_CITE = /^\s*(le|on|lun|mar|mer|jeu|ven|sam|dim)\b/i, ADRESSE = /<[^<>\s]+@[^<>\s]+>/;
const citation = (l, i) => (DEBUT_CITE.test(l[i]) || ADRESSE.test(l[i])) && [1, 2, 3, 4].some((n) => { const g = l.slice(i, i + n), s = g.join(' ');
  return s.length < 500 && CITE.test(s) && (/\d/.test(s) || ADRESSE.test(s)) && !g.slice(1).some((y) => DEBUT_CITE.test(y)); });

/** Ce que l'utilisateur a écrit lui-même : le mail, coupé au premier message cité ou transféré. @param {any} m mail envoyé (Graph) */
export function texteEcrit(m) {
  const body = m && m.body;
  let t = String((body && body.content) || '').slice(0, 60000);
  if (body && /html/i.test(body.contentType || '')) t = t.replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/(p|div|tr|li)>|<hr[^>]*>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&(#39|rsquo);/g, '’').replace(/&amp;/g, '&');
  if (!t.trim()) t = String((m && m.bodyPreview) || '');
  const l = t.replace(/\r/g, '').replace(/[ \t\u00a0\ufeff]+/g, ' ').slice(0, 20000).split('\n').filter((x) => !/^\s*>/.test(x)); // lignes « > » : citées
  const fin = l.findIndex((x, i) => COUPURE.test(x)
    || (ENTETE.test(x) && (SUITE.test(l.slice(i + 1).find((y) => y.trim()) || '') || /\b(envoy[ée]|sent|date)\s*:/i.test(x)))
    || citation(l, i));
  return (fin < 0 ? l : l.slice(0, fin)).join('\n').replace(/[ \t\u00a0\ufeff]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

/** C158 : une réponse reçue, sans le mail cité ; « mes réponses ci-dessous / en rouge » : le mail entier. @param {any} m */
export const texteReponse = (m) => { const t = texteEcrit(m); return /ci[- ]dessous|en (rouge|bleu|vert)\b|dans (le|votre|ton) (mail|texte)/i.test(t) && m.body && !/html/i.test(m.body.contentType || '') ? String(m.body.content || '').slice(0, 20000) : t; };

/** Mail que l'utilisateur s'envoie à lui-même (note, code…) : jamais une attente, jamais lu par l'IA. @param {any} m @param {RegExp} moi */
export const aSoiMeme = (m, moi) => { const a = [...((m && m.toRecipients) || []), ...((m && m.ccRecipients) || [])].map((r) => String(((r || {}).emailAddress || {}).address || '')); return a.length > 0 && a.every((x) => moi.test(x.trim())); };

const net = (s) => sansAcc(s).replace(/[^a-z0-9]+/g, ' ').trim();
/** La phrase de demande donnée par l'IA est-elle vraiment dans ce qu'il a écrit ? (2 mots au moins, recopiée telle quelle) */
export function demandeEcrite(x, m) {
  const d = net((x && x.demande) || '');
  return d.split(' ').length >= 2 && (' ' + net(texteEcrit(m)) + ' ').includes(' ' + d + ' ');
}

/** Titre compréhensible : la phrase de l'IA (3 mots au moins), sinon la demande avec ses propres mots ; jamais l'objet « TR: … ». */
export function quoiClair(x) {
  const q = String((x && x.quoi) || '').replace(/\s+/g, ' ').trim();
  if (q.split(' ').length >= 3 && !/^(tr|re|fw|fwd)\s*:/i.test(q)) return q;
  const d = String((x && x.demande) || '').replace(/\s+/g, ' ').trim();
  return d.length > 90 ? d.slice(0, 89).trim() + '…' : d;
}
