// Recherche des mails directement dans Outlook (lot mails-recherche-1, 23/12/2026), pour l'outil « memoire » seulement
// (api/_recherche_directe.js). Les relances, attentes, guichet et rendez-vous gardent la copie (chercher, api/_souvenirs.js).
// Lecture seule : que des GET vers Outlook, plus la conversion d'identifiant (idFixe), sans effet sur la boîte.
// Une réponse coupée, ratée ou venue de la copie n'est JAMAIS présentée comme entière : complet = faux, avec la raison.
// Retour arrière : QG_MAILS_DIRECT=non sur Vercel, l'outil relit la copie.
import { jetonServeur } from './_tri.js';
import { objetNu } from './_liens.js';
import { ligneMail, dossiersMail, idFixe, etatLire, lireMemoire, coupe, motsForts, MOTS_VIDES } from './_souvenirs.js';
import { DIT } from './_mails_texte.js';

const G = 'https://graph.microsoft.com/v1.0';
export const DUREE_MS = 12000, APPEL_MS = 8000, PAR_DOSSIER = 100, ESSAIS_MAX = 4;
export const DOSSIER_INCONNU = 'dossier inconnu', HORS_OUTLOOK = 'copie de l’appli, non vu dans cette recherche Outlook';
const JOUR = 86400000, TEXTE_MAX = 200000, EXTRAIT = 400, MOTS_MAX = 10;
const CHAMPS = 'id,subject,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,parentFolderId,conversationId,webLink,isDraft,bodyPreview,hasAttachments';
const CHAMPS_ENTIER = CHAMPS + ',body'; // le texte n'est demandé que pour les mails gardés
const PIECES = '&$expand=' + encodeURIComponent('attachments($select=name)');
const ENTETES = { Prefer: 'outlook.body-content-type="text", IdType="ImmutableId"' };

export const directActif = () => String(process.env.QG_MAILS_DIRECT || '').trim().toLowerCase() !== 'non';
export const estMail = (/** @type {string} */ s) => /^mail_/.test(s);
const erreur = (/** @type {string} */ texte, status = 0) => Object.assign(new Error(texte), { status, propre: true });
/** Raison montrable : jamais le message d'une bibliothèque, qui peut recopier un bout de mail. @param {any} e */
export const dite = (e) => (e && e.propre ? e.message : 'lecture ratée');

// ---------- Appels (au plus 2 à la fois par serveur, 8 s chacun, jamais au-delà de l'échéance) ----------
const DE_FRONT = 2, file = /** @type {(() => void)[]} */ ([]);
let enCours = 0;
const dormir = (/** @type {number} */ ms) => new Promise((ok) => setTimeout(ok, ms));
/** Réponse d'une promesse avant l'échéance, sinon erreur. @template T @param {Promise<T>} p @param {number} finA @returns {Promise<T>} */
export async function avant(p, finA) {
  /** @type {any} */ let minuteur;
  const trop = new Promise((_, ko) => { minuteur = setTimeout(() => ko(erreur('délai dépassé')), Math.max(0, finA - Date.now())); });
  try { return await /** @type {Promise<T>} */ (Promise.race([p, trop])); } finally { clearTimeout(minuteur); }
}
/** Accès à Outlook, ou null (à reconnecter). Sans Notion (démonstration, essais), aucun accès n'est cherché. @param {number} finA */
export async function acces(finA) {
  if (!(process.env.NOTION_TOKEN || process.env.NOTION_API_KEY || '').trim()) return null;
  return avant(jetonServeur(), finA).catch(() => null);
}
/** Pourquoi acces n'a rien rendu. @param {number} finA */
export const sansAcces = (finA) => (Date.now() >= finA ? 'délai dépassé' : 'Outlook à reconnecter');
/** @param {string} at @param {string} chemin @param {number} finA @returns {Promise<any>} */
async function lire(at, chemin, finA) {
  if (enCours >= DE_FRONT) await new Promise((ok) => file.push(() => ok(null))); else enCours++;
  try {
    for (let essai = 0; ; essai++) {
      const reste = finA - Date.now();
      if (reste <= 0) throw erreur('délai dépassé');
      const r = await fetch(G + chemin, { headers: { Authorization: 'Bearer ' + at, ...ENTETES }, signal: AbortSignal.timeout(Math.min(APPEL_MS, reste)) }).catch(() => { throw erreur('Outlook ne répond pas'); });
      if (r.ok) return await r.json().catch(() => { throw erreur('réponse d’Outlook illisible'); }); // JSON coupé = erreur, jamais « aucun mail »
      const attente = Number(r.headers.get('retry-after') || 1) * 1000;
      if ((r.status === 429 || r.status === 503) && !essai && attente <= 2000 && finA - Date.now() > attente) { await dormir(attente); continue; }
      throw erreur('Outlook ' + r.status, r.status);
    }
  } finally { const suivant = file.shift(); if (suivant) suivant(); else enCours--; }
}

// ---------- Question → recherche Outlook ----------
/** Texte sans accent ni majuscule, de même longueur que l'original (les positions restent justes). @param {any} s */
export const nu = (s) => Array.from({ length: String(s || '').length }, (_, i) => (String(s)[i].normalize('NFD')[0] || ' ').toLowerCase()[0]).join('');
const ADRESSE = /[a-z0-9][a-z0-9._%+-]*@[a-z0-9][a-z0-9.-]*\.[a-z]{2,}/g; // jamais un signe en tête : « -x » exclut dans la recherche d'Outlook
/** Mots d'une question : minuscules, sans signe, 2 lettres au moins, adresses entières, mots vides retirés sauf s'il n'y a qu'eux. @param {any} q */
export function motsDe(q) {
  const s = String(q || '').normalize('NFC').toLowerCase().replace(/[\uFE00-\uFE0F\u20E3]/g, ''); // restes d'emoji
  const adresses = s.match(ADRESSE) || [];
  const mots = [...new Set(s.replace(ADRESSE, ' ').split(/[^\p{L}\p{N}\p{M}]+/u).filter((m) => m.length > 1))];
  const pleins = mots.filter((m) => !MOTS_VIDES.has(m));
  return [...new Set([...adresses, ...(pleins.length || adresses.length ? pleins : mots)])];
}
/** Début cherché d'un mot : le pluriel (s ou x final, 5 lettres ou plus) est retiré. @param {string} m */
export const debutDe = (m) => (m.length >= 5 && !m.includes('@') && /[sx]$/.test(m) ? m.slice(0, -1) : m);
/** @param {string[]} mots @param {string} [periode] */
export const requete = (mots, periode = '') => [...mots.map((m) => (m.includes('@') ? `(${m} OR participants:${m})` : `(${debutDe(m)}* OR participants:${debutDe(m)}* OR attachment:${debutDe(m)}*)`)), ...(periode ? [periode] : [])].join(' AND ');
const jour = (/** @type {number} */ ms) => new Date(ms).toISOString().slice(0, 10);
/** Bornes en millisecondes ; « jusqu'au jour J » garde toute la journée. @param {any} depuis @param {any} jusqua */
function bornes(depuis, jusqua) {
  const lue = (/** @type {any} */ d, /** @type {string} */ fin) => { const t = d ? Date.parse(/^\d{4}-\d\d-\d\d$/.test(String(d)) ? d + fin : String(d)) : NaN; return Number.isFinite(t) ? t : null; };
  return { de: lue(depuis, 'T00:00:00Z'), a: lue(jusqua, 'T23:59:59.999Z') };
}

// ---------- Dossiers d'Outlook ----------
/** @type {{ v: any, exp: number } | null} */ let DOSSIERS = null;
export const oublierDossiers = () => { DOSSIERS = null; };
const FIXES = ['inbox', 'sentitems', 'junkemail', 'drafts'];
const entiers = (/** @type {any} */ v) => !!v && FIXES.every((k) => Object.values(v).includes(k));
/** Une liste lue à moitié sert une fois, jamais gardée (entiers le dit à l'appelant). @param {string} at @param {number} finA */
async function dossiers(at, finA) {
  if (DOSSIERS && DOSSIERS.exp > Date.now()) return DOSSIERS.v;
  let v = await avant(etatLire('mails'), finA).then((e) => e.dossiers, () => null);
  if (!entiers(v)) v = { ...(v || {}), ...(await avant(dossiersMail(at), finA).catch(() => null)) };
  if (entiers(v)) DOSSIERS = { v, exp: Date.now() + 10 * 60000 };
  return v || {};
}
/** Mail d'Outlook → même forme que la copie, avec tout son texte (l'extrait est pris avant toute coupe). @param {any} m @param {any} d */
function ligneDe(m, d) {
  const l = ligneMail(m, d), pj = l.meta.pieces_jointes || [], corps = coupe((m.body && m.body.content) || m.bodyPreview || '', TEXTE_MAX);
  const { garder_texte, ...meta } = /** @type {any} */ (l.meta); // marque de la copie, sans objet ici
  if (!d['nom:' + m.parentFolderId] && !d[m.parentFolderId]) meta.dossier = DOSSIER_INCONNU;
  return { ...l, meta, corps, tc: l.texte, texte: (pj.length ? 'Pièces jointes : ' + pj.join(', ') + '\n' : '') + corps };
}
/** Passage du texte où il y a le plus de mots cherchés, ou null si aucun n'y est. @param {string} texte @param {string[]} mots */
export function extraitAutour(texte, mots) {
  const t = nu(texte), l = mots.map((m) => nu(debutDe(m)));
  const places = l.flatMap((m) => { const out = []; for (let i = t.indexOf(m); i >= 0 && out.length < 20; i = t.indexOf(m, i + 1)) out.push(i); return out; }).sort((a, b) => a - b);
  if (mots.length && !places.length) return null;
  let mieux = 0, meilleur = -1;
  for (const p of places) { const f = t.slice(p, p + EXTRAIT - 60), n = l.filter((m) => f.includes(m)).length; if (n > meilleur) { meilleur = n; mieux = p; } }
  const debut = mieux > 60 ? mieux - 40 : 0;
  return coupe((debut ? '…' : '') + texte.slice(debut), EXTRAIT);
}
/** Extrait d'une ligne lue dans Outlook : si aucun mot n'est dans le texte, dit où il est, ou que le passage n'est pas montré. @param {any} l @param {string[]} mots */
function extraitDe(l, mots) {
  const e = extraitAutour(l.corps, mots);
  if (e !== null) return e;
  const ailleurs = nu(`${l.titre} ${l.personnes} ${(l.meta.pieces_jointes || []).join(' ')}`);
  const ou = mots.some((m) => ailleurs.includes(nu(debutDe(m)))) ? 'mot trouvé dans les personnes, le titre ou une pièce jointe' : 'passage non montré';
  return coupe(`[${ou}] ${l.texte}`, EXTRAIT);
}

// ---------- Recherche ----------
const LIEUX = [{ chemin: '/me/messages', nom: 'boîte' }, { chemin: '/me/mailFolders/deleteditems/messages', nom: 'corbeille' }];
const ENVOIS = { chemin: '/me/mailFolders/sentitems/messages', nom: 'éléments envoyés' }; // envoyés seuls : sinon noyés dans les reçus
/** Une liste d'Outlook. suite = il en reste. @param {string} at @param {string} chemin @param {string} fin @param {number} finA */
async function liste(at, chemin, fin, finA) {
  const d = await lire(at, `${chemin}?$top=${PAR_DOSSIER}&$select=${CHAMPS}${fin}`, finA);
  if (!d || !Array.isArray(d.value)) throw erreur('réponse d’Outlook illisible');
  return { mails: d.value, suite: !!d['@odata.nextLink'] || d.value.length >= PAR_DOSSIER };
}
const dateDe = (/** @type {any} */ l) => Date.parse(l.quand || '') || 0;
/**
 * Mails d'un lieu pour ces mots. Avec une période : filtre dans Outlook, élargi d'un jour ; refusé (400) ou vide : même recherche sans
 * date, et « rien » ne vaut que si la liste est lue jusqu'au début de la période.
 * @param {string} at @param {string} chemin @param {string[]} mots @param {{ de: number | null, a: number | null }} b @param {boolean} envois @param {number} finA
 */
async function cherche(at, chemin, mots, b, envois, finA) {
  if (!mots.length) {
    const f = [b.de !== null && `receivedDateTime ge ${new Date(b.de - JOUR).toISOString()}`, b.a !== null && `receivedDateTime le ${new Date(b.a + JOUR).toISOString()}`].filter(Boolean).join(' and ');
    return liste(at, chemin, `&$orderby=${encodeURIComponent('receivedDateTime desc')}${f ? '&$filter=' + encodeURIComponent(f) : ''}`, finA);
  }
  const parMots = (/** @type {string} */ p) => liste(at, chemin, '&$search=' + encodeURIComponent('"' + requete(mots, p) + '"'), finA);
  const champ = envois ? 'sent' : 'received';
  const periode = [b.de !== null && `${champ}>=${jour(b.de - JOUR)}`, b.a !== null && `${champ}<=${jour(b.a + JOUR)}`].filter(Boolean).join(' AND ');
  if (!periode) return parMots('');
  try { const r = await parMots(periode); if (r.mails.length) return r; } catch (e) { if (/** @type {any} */ (e).status !== 400) throw e; }
  const r = await parMots('');
  const plusVieux = Math.min(...r.mails.map((/** @type {any} */ m) => Date.parse(m.sentDateTime || m.receivedDateTime) || Infinity));
  return { mails: r.mails, suite: r.suite && !(b.de !== null && plusVieux < b.de) };
}
/** Un essai complet (boîte et corbeille). @param {string} at @param {any} d @param {string[]} mots @param {string[]} sources @param {any} b @param {number} finA */
async function essai(at, d, mots, sources, b, finA) {
  const envois = sources.length === 1 && sources[0] === 'mail_envoye', lieux = envois ? [...LIEUX, ENVOIS] : LIEUX;
  const lus = await Promise.allSettled(lieux.map((x) => cherche(at, x.chemin, mots, b, envois, finA)));
  const rates = /** @type {PromiseRejectedResult[]} */ (lus.filter((x) => x.status === 'rejected'));
  if (rates.length === lus.length) throw rates[0].reason;
  const notes = lus.flatMap((x, i) => (x.status === 'rejected' ? [`${lieux[i].nom} : non lu (${dite(x.reason)})`] : []));
  const parId = new Map();
  for (const x of lus) if (x.status === 'fulfilled') for (const m of x.value.mails) if (m && m.id && !m.isDraft && d[m.parentFolderId] !== 'drafts' && !parId.has(m.id)) parId.set(m.id, m);
  const lignes = [...parId.values()].map((m) => ({ ...ligneDe(m, d), brut: m }))
    .filter((l) => sources.includes(l.source) && (b.de === null || dateDe(l) >= b.de) && (b.a === null || dateDe(l) <= b.a));
  const coupee = lus.some((x) => x.status === 'fulfilled' && x.value.suite);
  return { lignes, notes, coupee };
}
/** Mail entier, avec les noms de ses pièces jointes. @param {string} at @param {string} id @param {number} finA */
async function lireEntier(at, id, finA) {
  const m = await lire(at, `/me/messages/${encodeURIComponent(id)}?$select=${CHAMPS_ENTIER}${PIECES}`, finA);
  if (!m || !m.id) throw erreur('réponse d’Outlook illisible');
  return m;
}
/** Adresse de l'expéditeur : première des personnes d'une ligne. @param {any} l */
const expediteur = (l) => (/<([^<>\s]+@[^<>\s]+)>/.exec(String(l.personnes || '')) || [])[1]?.toLowerCase() || ''; // un nom peut avoir une virgule
/** Même mail : même identifiant fixe, ou mêmes objet, minute et expéditeur (deux alertes jumelles d'expéditeurs différents restent deux). @param {any} a @param {any} b */
const memeMail = (a, b) => a.id === b.id || (objetNu(a.titre) === objetNu(b.titre) && String(a.quand).slice(0, 16) === String(b.quand).slice(0, 16) && !!expediteur(a) && expediteur(a) === expediteur(b));
export const SANS_MOT = 'question sans mot utilisable : rien n’a été cherché';
const LIENS_MAX = 200;
/** @param {any} m */ const signe = (m) => /@/.test(String(((m.from || {}).emailAddress || {}).address || ''));
/** @param {any} t */ const instant = (t) => { const n = Date.parse(String(t || '')); return Number.isFinite(n) ? n : 0; };
/** @param {any} l @param {any} conv */ const cleMail = (l, conv) => JSON.stringify([conv, instant(l.quand), l.titre, l.personnes]);
/**
 * Dossiers liés dans la base. L'identifiant exact gagne toujours ; Outlook en rend souvent un autre que la copie (vu en ligne le 23/12/2026) : alors
 * même conversation, instant, titre, personnes et pièces jointes, et aucun doute entre plusieurs lignes ou plusieurs mails. Sinon aucun lien, jamais deviné.
 * @param {any[]} lignes { id, autre?, titre, personnes, quand, meta, lu?, tc? } : lu = pièces et texte lus dans Outlook, expéditeur connu ; tc = texte à la forme de la copie
 * @param {number} fin @param {any[]} [tous] tous les mails trouvés, même non montrés ou non lus : les jumeaux y sont comptés @returns {Promise<Map<string, string>>}
 */
export async function liensDe(lignes, fin, tous = lignes) {
  const out = new Map(), entre = (/** @type {any[]} */ l) => l.map((x) => '"' + String(x).replace(/["\\]/g, '') + '"').join(',');
  for (let i = 0; i < lignes.length; i += 25) {
    const lot = lignes.slice(i, i + 25), quands = [...new Set(lot.filter((l) => l.lu && instant(l.quand)).map((l) => new Date(instant(l.quand)).toISOString()))];
    const ou = `(id.in.(${entre(lot.flatMap((l) => [l.id, ...(l.autre ? [l.autre] : [])]))})${quands.length ? `,quand.in.(${entre(quands)})` : ''})`;
    const signal = AbortSignal.timeout(Math.max(1, Math.min(APPEL_MS, fin - Date.now())));
    const rows = (await lireMemoire(`qg_memoire?select=id,fiche_id,titre,personnes,quand,texte,conv:meta->>conv,pj:meta->pieces_jointes,retire:meta->>texte_retire&source=in.(mail_recu,mail_envoye,mail_pub)&or=${encodeURIComponent(ou)}&limit=${LIENS_MAX + 1}`, { signal })) || [];
    if (rows.length > LIENS_MAX) throw erreur('trop de lignes de même heure');
    for (const l of lot) {
      const exacts = rows.filter((/** @type {any} */ r) => r.id === l.id || r.id === l.autre);
      const f = exacts.length ? unSeul(exacts) : parCle(l, rows, tous);
      if (f) out.set(l.id, f);
    }
  }
  return out;
}
/** Le dossier, s'il n'y en a qu'un parmi les lignes liées. @param {any[]} rows @returns {string | null} */
const unSeul = (rows) => { const f = [...new Set(rows.map((r) => r.fiche_id).filter(Boolean))]; return f.length === 1 ? f[0] : null; };
/** @param {any} l @param {any[]} rows @param {any[]} tous @returns {string | null} */
function parCle(l, rows, tous) {
  const conv = (l.meta || {}).conv;
  if (!l.lu || !conv || !instant(l.quand) || !l.titre || l.titre === '(sans objet)') return null;
  const cle = cleMail(l, conv), texte = (/** @type {any} */ r) => (r.retire ? '' : String(r.texte || '')), pieces = (/** @type {any} */ x) => JSON.stringify(x || []);
  const memes = rows.filter((r) => cleMail(r, r.conv) === cle);
  if (tous.filter((x) => (x.meta || {}).conv && cleMail(x, x.meta.conv) === cle).length > memes.length) return null; // un mail d'Outlook n'est pas dans la copie : on ne sait pas lequel
  // autres pièces ou autre texte = autre message ; texte coupé à deux longueurs (vieux mails) : le plus court, fini par « … », doit être le début de l'autre
  const pareil = (/** @type {string} */ x, /** @type {string} */ y) => { const [k, g] = x.length <= y.length ? [x, y] : [y, x]; return x === y || (k.endsWith('…') && g.startsWith(k.slice(0, -1))); };
  const c = memes.filter((r) => pieces(r.pj) === pieces(l.meta.pieces_jointes) && !(l.tc && texte(r) && !pareil(texte(r), l.tc)));
  if (c.every((r) => r.fiche_id) || c.every((r) => texte(r) && texte(r) === texte(c[0]))) return unSeul(c);
  return null;
}

/**
 * Mails trouvés dans Outlook, à la forme des lignes de la base, complétés par la copie (mail supprimé pour de bon, ou tout juste arrivé).
 * Lève si Outlook n'a rien pu lire : l'appelant passe à la copie seule.
 * @param {string} at @param {string} question
 * @param {{ sources: string[], depuis?: any, jusqua?: any, limite: number, finA: number, copie: Promise<{ lignes: any[], coupee: boolean, approchants: any[] }> }} o copie = lignes de la base qui ont TOUS les mots, même période ; approchants = seulement une partie des mots
 */
export async function mailsOutlook(at, question, { sources, depuis, jusqua, limite, finA, copie }) {
  const mots = motsDe(question);
  if (String(question || '').trim() && !mots.length) return { lignes: [], complet: false, notes: [SANS_MOT] };
  const d = await dossiers(at, finA), b = bornes(depuis, jusqua);
  const rates = new Set(entiers(d) ? [] : ['dossiers non lus : publicités et brouillons peut-être mal reconnus']);
  const premier = mots.slice(0, MOTS_MAX);
  const essais = [...new Map([premier, ...(mots.length > 1 ? motsForts(question).map(motsDe) : [])].filter((l) => l.length).map((l) => [[...l].sort().join(' '), l])).values()].slice(0, ESSAIS_MAX);
  if (!essais.length) essais.push([]);
  let r = await essai(at, d, essais[0], sources, b, finA), cherches = essais[0], coupee = r.coupee;
  for (const n of r.notes) rates.add(n);
  // la copie est jugée avant d'élargir : un mail supprimé d'Outlook qui a tous les mots vaut mieux qu'une recherche plus vague
  // copie lente : Outlook a trouvé, donc garder 4 s pour lire les textes
  const c = await avant(copie, r.lignes.length ? Math.max(Date.now(), finA - 4000) : finA).catch(() => null);
  if (!c) rates.add('copie non recoupée');
  const deCopie = c ? [...c.lignes] : [], approchants = c ? c.approchants : [];
  for (const l of r.lignes.length || deCopie.length ? [] : essais.slice(1)) {
    try { r = await essai(at, d, l, sources, b, finA); } catch (e) { rates.add(`recherche élargie non faite (${dite(e)})`); break; }
    for (const n of r.notes) rates.add(n);
    coupee = coupee || r.coupee; cherches = l;
    if (r.lignes.length) break;
  }
  const elargi = !!r.lignes.length && cherches.length < mots.length;
  const faute = !r.lignes.length && !deCopie.length && approchants.length > 0; // rien d'exact nulle part : les approchants, dits comme tels
  if (faute) deCopie.push(...approchants);
  const lignes = [...r.lignes, ...deCopie.filter((x) => !r.lignes.some((y) => memeMail(x, y))).map((x) => ({ ...x, note: HORS_OUTLOOK }))];
  // les mots dans le titre ou les personnes d'abord, puis les plus récents
  const clefs = cherches.map((m) => nu(debutDe(m)));
  const rang = (/** @type {any} */ l) => { const t = nu(`${l.titre} ${l.personnes}`); return clefs.length && clefs.every((m) => t.includes(m)) ? 0 : 1; };
  const tries = lignes.map((l) => ({ l, k: rang(l) })).sort((x, y) => x.k - y.k || dateDe(y.l) - dateDe(x.l)).map((x) => x.l), gardes = tries.slice(0, limite);
  // texte et pièces jointes lus par identifiant, pour les seuls mails gardés
  let sansTexte = 0;
  const finis = await Promise.all(gardes.map(async (l) => {
    if (!l.brut) return l;
    try { const e = ligneDe({ ...l.brut, ...(await lireEntier(at, l.brut.id, finA)) }, d); return { ...e, lu: signe(l.brut), extrait: extraitDe(e, cherches) }; } catch { sansTexte++; return { ...l, extrait: coupe(l.texte, EXTRAIT) }; }
  }));
  if (sansTexte) rates.add(`texte et pièces jointes non lus pour ${sansTexte} mail(s)`);
  const liens = await liensDe(finis, Math.max(finA, Date.now() + 1000), tries).catch(() => null);
  const plein = coupee || !!(c && c.coupee) || tries.length > gardes.length || mots.length > MOTS_MAX;
  return {
    lignes: finis.map(({ brut, corps, texte, tc, lu, ...l }) => ({ ...l, meta: { ...l.meta, ...(liens && liens.get(l.id) ? { fiche_id: liens.get(l.id) } : {}) } })),
    complet: !rates.size && !plein && !elargi && !faute, // moins de mots que la question = jamais dit complet
    notes: [...rates, ...(liens ? [] : ['liens avec les dossiers non lus']), ...(elargi ? [cherches.length === 1 ? `recherche élargie au mot « ${cherches[0]} »` : 'recherche élargie : pas tous les mots'] : []),
      ...(faute ? ['mails approchants de la copie : pas tous les mots'] : approchants.length ? ['copie : des mails approchants ne sont pas montrés'] : []), ...(plein ? ['liste coupée : préciser la question'] : [])]
  };
}

// ---------- Un mail entier ----------
/** Identifiant qui ne change pas quand le mail est déplacé ; tout autre début (AAMk, AQMk…) = ancien. @param {string} id */
const estFixe = (id) => /^AAkA/.test(id);
const COMPLET_MAX = 12000, LIEN_NON_LU = 'lien avec le dossier non lu';
/** Avertissement mis devant celui que la ligne porte déjà. @param {any} c @param {string} texte */
const dire = (c, texte) => ({ ...c, avertissement: [texte, c.avertissement].filter(Boolean).join('. ') });
/** @param {any} m @param {any} d */
const entier = (m, d) => { const { corps, tc, ...l } = ligneDe(m, d), long = l.texte.length > COMPLET_MAX; return { ...l, texte: coupe(l.texte, COMPLET_MAX), ...(long ? { texte_coupe: true, avertissement: 'texte coupé, suite dans Outlook (lien_pc)' } : {}) }; };
/**
 * Mail lu dans Outlook par son identifiant « mail:… ». Copie rendue avec un avertissement si Outlook ne répond pas ; « absent d'Outlook »
 * seulement après un 404 sur l'identifiant fixe ; null (introuvable) seulement si la copie n'existe pas non plus.
 * @param {string} id @param {() => Promise<any>} copie @param {{ finA?: number }} [o]
 */
export async function mailEntier(id, copie, { finA = Date.now() + DUREE_MS } = {}) {
  const brut = String(id).replace(/^mail:/, '');
  if (!/^[A-Za-z0-9_=-]{20,}$/.test(brut)) return { invalide: true, id };
  const secours = async (/** @type {string} */ avertissement, /** @type {string} */ sansCopie) => { const c = await lie(await copie()); return c ? dire(c, avertissement + ((c.meta || {}).texte_retire ? '. ' + DIT : '')) : { id, non_verifie: true, avertissement: sansCopie }; };
  /** Copie rendue : le lien de sa propre ligne (elementComplet ne le lit pas). @param {any} c */
  const lie = async (c) => {
    if (!c) return c;
    const f = await liensDe([{ id: String(id) }], Math.max(finA, Date.now() + 1000)).catch(() => undefined), fiche = f && f.get(String(id));
    return { ...c, ...(fiche ? { meta: { ...c.meta, fiche_id: fiche } } : {}), ...(f ? {} : { avertissement: [c.avertissement, LIEN_NON_LU].filter(Boolean).join('. ') }) };
  };
  const at = await acces(finA);
  if (!at) return secours('copie de l’appli : ' + sansAcces(finA), 'mail non vérifié, Outlook injoignable');
  let fixe = brut;
  try {
    fixe = await avant(idFixe(at, brut), finA);
    const d = await dossiers(at, finA);
    const m = await lireEntier(at, fixe, finA);
    if (m.isDraft) return null;
    const l = entier(m, d), lien = await liensDe([{ ...ligneDe(m, d), autre: String(id), lu: signe(m) }], Math.max(finA, Date.now() + 1000)).catch(() => null), fiche = lien && lien.get(l.id);
    return { ...l, meta: { ...l.meta, ...(fiche ? { fiche_id: fiche } : {}) }, ...(lien ? {} : { avertissement: [l.avertissement, LIEN_NON_LU].filter(Boolean).join('. ') }) };
  } catch (e) {
    if (/** @type {any} */ (e).status !== 404) return secours(`copie de l’appli : Outlook n’a pas répondu (${dite(e)})`, 'mail non vérifié, Outlook injoignable');
  }
  const c = await copie();
  if (estFixe(fixe)) return c ? dire(await lie(c), 'absent d’Outlook : copie de l’appli' + ((c.meta || {}).texte_retire ? ', texte plus gardé' : '')) : null;
  const retrouve = c && await parObjetEtMinute(at, c, finA).catch(() => null);
  if (retrouve) return lie(retrouve);
  return c ? dire(await lie(c), 'non retrouvé dans Outlook, peut-être déplacé : copie de l’appli' + ((c.meta || {}).texte_retire ? ', texte plus gardé' : '')) : { id, non_verifie: true, avertissement: 'mail non retrouvé avec cet ancien identifiant, peut-être déplacé' };
}
/** Ancien identifiant : le seul mail de même objet et de même minute, sinon rien. @param {string} at @param {any} c @param {number} finA */
async function parObjetEtMinute(at, c, finA) {
  const t = dateDe(c);
  if (!t) return null;
  const champ = c.source === 'mail_envoye' ? 'sentDateTime' : 'receivedDateTime';
  const f = `${champ} ge ${new Date(t - 60000).toISOString()} and ${champ} le ${new Date(t + 60000).toISOString()}`;
  const [d, r] = [await dossiers(at, finA), await liste(at, '/me/messages', '&$filter=' + encodeURIComponent(f), finA)];
  const l = r.mails.filter((/** @type {any} */ m) => !m.isDraft && memeMail(ligneMail(m, d), { ...c, id: '' }));
  return l.length === 1 && !r.suite ? entier(await lireEntier(at, l[0].id, finA), d) : null;
}
