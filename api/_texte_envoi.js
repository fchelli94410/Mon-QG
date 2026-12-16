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

/** Le mail entier en lignes de texte (sans balises ni lignes « > »). @param {any} m */
function lignes(m) {
  const body = m && m.body;
  let t = String((body && body.content) || '').slice(0, 60000);
  if (body && /html/i.test(body.contentType || '')) t = t.replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/(p|div|tr|li)>|<hr[^>]*>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&(#39|rsquo);/g, '’').replace(/&amp;/g, '&');
  if (!t.trim()) t = String((m && m.bodyPreview) || '');
  return t.replace(/\r/g, '').replace(/[ \t\u00a0\ufeff]+/g, ' ').slice(0, 20000).split('\n').filter((x) => !/^\s*>/.test(x)); // lignes « > » : citées
}
const coller = (l) => l.join('\n').replace(/[ \t\u00a0\ufeff]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
/** C160 : le mail entier, messages cités et transférés compris. @param {any} m */
export const texteEntier = (m) => coller(lignes(m));

/** Ce que l'utilisateur a écrit lui-même : le mail, coupé au premier message cité ou transféré. @param {any} m mail envoyé (Graph) */
export function texteEcrit(m) {
  const l = lignes(m);
  const fin = l.findIndex((x, i) => COUPURE.test(x)
    || (ENTETE.test(x) && (SUITE.test(l.slice(i + 1).find((y) => y.trim()) || '') || /\b(envoy[ée]|sent|date)\s*:/i.test(x)))
    || citation(l, i));
  return coller(fin < 0 ? l : l.slice(0, fin));
}

// C175 : échange recopié à la main dans le mail (« Leur réponse : », « Moi : », « Voici sa réponse : »), seul sur sa ligne.
// « Ma question : » et « Ma demande : » s'adressent au destinataire : gardées.
const RECOPIE = /^[\s*]*(?:(?:voici|ci-joint|ci-dessous|et)\s+)?(?:(?:leur|sa|son)\s+(?:derni[èe]re?\s+)?(?:r[ée]ponse|retour|message|mail|courrier)|moi|(?:ma|mon)\s+(?:r[ée]ponse|message|mail)\s+(?:[àa]|au|aux)\s+[^:]{2,60})\s*:[\s*]*$/i;
/** C175 : ce que l'utilisateur demande au destinataire de CE mail : son texte, coupé aussi à l'échange recopié. Mails envoyés seulement. @param {any} m */
export function texteDemande(m) {
  const l = texteEcrit(m).split('\n'), fin = l.findIndex((x) => RECOPIE.test(x));
  return coller(fin < 0 ? l : l.slice(0, fin));
}

/** C158 : une réponse reçue, sans le mail cité ; « mes réponses ci-dessous / en rouge » : le mail entier. @param {any} m */
export const texteReponse = (m) => { const t = texteEcrit(m); return /ci[- ]dessous|en (rouge|bleu|vert)\b|dans (le|votre|ton) (mail|texte)/i.test(t) && m.body && !/html/i.test(m.body.contentType || '') ? String(m.body.content || '').slice(0, 20000) : t; };

/** Mail que l'utilisateur s'envoie à lui-même (note, code…) : jamais une attente, jamais lu par l'IA. @param {any} m @param {RegExp} moi */
export const aSoiMeme = (m, moi) => { const a = [...((m && m.toRecipients) || []), ...((m && m.ccRecipients) || [])].map((r) => String(((r || {}).emailAddress || {}).address || '')); return a.length > 0 && a.every((x) => moi.test(x.trim())); };

const net = (s) => sansAcc(s).replace(/[^a-z0-9]+/g, ' ').trim();
/** La phrase de demande donnée par l'IA est-elle vraiment dans ce qu'il a écrit ? (2 mots au moins, recopiée telle quelle) */
export function demandeEcrite(x, m) {
  const d = net((x && x.demande) || '');
  return d.split(' ').length >= 2 && (' ' + net(texteDemande(m)) + ' ').includes(' ' + d + ' ');
}

/** C160 : la phrase recopiée par l'IA est-elle vraiment dans ce texte ? (3 mots au moins) @param {any} phrase @param {any} texte */
export const phraseTrouvee = (phrase, texte) => { const p = net(phrase || ''); return p.split(' ').length >= 3 && (' ' + net(texte || '') + ' ').includes(' ' + p + ' '); };
const VAGUES = new Set('recevoir obtenir recuperer avoir une des les aux son sa ses leur leurs de du la le l un d en par pour sur avec reponse retour nouvelles message mail service gestion contact suite part chose choses quelque information informations document documents element elements demande demandes demandee demandees accord ecrit precise question questions dossier demain bientot rapidement prochainement lundi mardi mercredi jeudi vendredi samedi dimanche'.split(' '));
/** C160 : titre d'attente clair = « Recevoir <quoi> … » avec au moins un mot précis (ni « la réponse du service X », ni une décision à prendre). @param {any} quoi @param {any} qui expéditeur */
export function attenteClaire(quoi, qui) {
  const m = net(quoi || '').split(' '), deLui = new Set(net(qui || '').split(' '));
  return /^(recevoir|obtenir|recuperer|avoir)$/.test(m[0]) && m.length >= 3 && m.some((x) => x.length >= 3 && !VAGUES.has(x) && !deLui.has(x));
}

const MOIS = ['jan', 'fev|feb', 'mar', 'avr|apr', 'mai|may', 'juin|jun', 'juil|jul', 'aou|aug', 'sep', 'oct', 'nov', 'dec'];
/** C160 : le jour ET le mois de cette date sont-ils écrits dans la phrase ? (« 5 janvier », « 05/01 », « 1er janv. », « January 5 », « 2027-01-05 ») @param {any} phrase @param {string} date AAAA-MM-JJ */
export function dateEcrite(phrase, date) {
  const p = sansAcc(phrase || '').replace(/\s+/g, ' '), j = Number(date.slice(8, 10)), n = Number(date.slice(5, 7)), nom = `(?:${MOIS[n - 1]})[a-z]*\\.?`;
  return new RegExp(`(^|\\D)0?${j}(?:er|st|nd|rd|th)? ?(?:${nom}|[/.-] ?0?${n}(?!\\d))|${nom} 0?${j}(?!\\d)|(^|\\D)0?${n}-0?${j}(?!\\d)`).test(p);
}
// présent ou futur de l'expéditeur (« je vous envoie », « nous vous enverrons », « le service vous transmettra ») ou « vous recevrez / aurez »
const FAIRE = '(?:envoie|envoyons|enverr|adresse|transmet|fourni[rst]|fournissons|communiqu|donne|retourne|rembours|livr|prepar|etabli|fera|ferai|ferons|ferez|fais|faisons|fait parvenir|expedi|depos)';
const PROMET = new RegExp(`\\b(je|j|nous|on|il|elle|ils|elles|celui ci|service|collegue|comptable)\\b( \\w+){0,3} ${FAIRE}\\w*|\\b(vais|allons|va|vont)\\b( \\w+){0,2} (envoyer|adresser|transmettre|fournir|communiquer|donner|retourner|rembourser|livrer|preparer|etablir|faire|expedier|deposer)\\b|\\bvous (recevrez|aurez)\\b|\\b(sera|seront|serez|vous (parviendra|parviendront|sera|seront))\\b( \\w+){0,2} (envoy|adress|transmis|fourni|communiqu|donn|retourn|rembours|livr|etabli|expedi|depos)\\w*|\\bvous parviendr`);
const PAS_PROMESSE = /\b(merci de|veuillez|pouvez|pourriez|priere|svp|il faut|il faudra|vous devez|devrez|n oubliez pas|nous (envoyer|retourner|fournir|transmettre)|m envoyer|si necessaire|si besoin|en cas de besoin|le cas echeant|accus\w* (bonne )?reception|bien recu|(ai|avons|a|ont) (deja )?(envoye|transmis|adresse|fourni|retourne|rembourse|expedie|recu))\b/;
/** C160 : l'expéditeur promet-il quelque chose dans cette phrase ? (ni demande faite à l'utilisateur, ni accusé de réception, ni « si nécessaire ») @param {any} phrase */
export const promesse = (phrase) => { const p = net(phrase || ''); return PROMET.test(p) && !PAS_PROMESSE.test(p.replace(/merci de (votre|ta|la|l) /g, '')); };

/** Titre compréhensible : la phrase de l'IA (3 mots au moins), sinon la demande avec ses propres mots ; jamais l'objet « TR: … ». */
export function quoiClair(x) {
  const q = String((x && x.quoi) || '').replace(/\s+/g, ' ').trim();
  if (q.split(' ').length >= 3 && !/^(tr|re|fw|fwd)\s*:/i.test(q)) return q;
  const d = String((x && x.demande) || '').replace(/\s+/g, ' ').trim();
  return d.length > 90 ? d.slice(0, 89).trim() + '…' : d;
}
