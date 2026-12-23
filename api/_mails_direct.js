// Recherche des mails directement dans Outlook (lot mails-direct-1, 23/12/2026) : plus besoin de la copie de la base.
// Lecture seule : que des GET vers Outlook, plus la conversion d'identifiant (idFixe), sans effet sur la boîte.
// Une réponse coupée, ratée ou venue de la copie n'est JAMAIS présentée comme entière : complet = faux, avec la raison.
// Retour arrière : QG_MAILS_DIRECT=non sur Vercel, tout relit la copie comme avant.
import { jetonServeur } from './_tri.js';
import { objetNu } from './_liens.js';
import { ligneMail, dossiersMail, idFixe, etatLire, lireMemoire, coupe } from './_souvenirs.js';
import { motsForts, MOTS_VIDES } from './_recherche.js';

const G = 'https://graph.microsoft.com/v1.0';
export const DUREE_MS = 12000, APPEL_MS = 8000, PAR_DOSSIER = 100, ESSAIS_MAX = 4;
import { DOSSIER_INCONNU } from './_fermeture.js';
const JOUR = 86400000, TEXTE_MAX = 3500, EXTRAIT = 400;
const CHAMPS = 'id,subject,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,parentFolderId,conversationId,webLink,isDraft,bodyPreview,body,hasAttachments';
const PIECES = '&$expand=' + encodeURIComponent('attachments($select=name)');
const ENTETES = { Prefer: 'outlook.body-content-type="text", IdType="ImmutableId"' };

export const directActif = () => String(process.env.QG_MAILS_DIRECT || '').trim().toLowerCase() !== 'non';
export const estMail = (/** @type {string} */ s) => /^mail_/.test(s);
const erreur = (/** @type {string} */ texte, status = 0) => Object.assign(new Error(texte), { status });

// ---------- Appels (au plus 2 à la fois par serveur, 8 s chacun, jamais au-delà de l'échéance) ----------
const DE_FRONT = 2, file = /** @type {(() => void)[]} */ ([]);
let enCours = 0;
const dormir = (/** @type {number} */ ms) => new Promise((ok) => setTimeout(ok, ms));
/** Réponse d'une promesse avant l'échéance, sinon erreur. @template T @param {Promise<T>} p @param {number} finA @returns {Promise<T>} */
async function avant(p, finA) {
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
      const r = await fetch(G + chemin, { headers: { Authorization: 'Bearer ' + at, ...ENTETES }, signal: AbortSignal.timeout(Math.min(APPEL_MS, reste)) });
      if (r.ok) return await r.json(); // JSON coupé = erreur, jamais « aucun mail »
      const attente = Number(r.headers.get('retry-after') || 1) * 1000;
      if ((r.status === 429 || r.status === 503) && !essai && attente <= 2000 && finA - Date.now() > attente) { await dormir(attente); continue; }
      throw erreur('Outlook ' + r.status, r.status);
    }
  } finally { const suivant = file.shift(); if (suivant) suivant(); else enCours--; }
}

// ---------- Question → recherche Outlook ----------
/** Texte sans accent ni majuscule, de même longueur que l'original (les positions restent justes). @param {any} s */
export const nu = (s) => Array.from({ length: String(s || '').length }, (_, i) => (String(s)[i].normalize('NFD')[0] || ' ').toLowerCase()[0]).join('');
const ADRESSE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g;
/** Mots d'une question : minuscules, sans signe, 2 lettres au moins, adresses entières, mots vides retirés sauf s'il n'y a qu'eux. @param {any} q */
export function motsDe(q) {
  const s = String(q || '').normalize('NFC').toLowerCase();
  const adresses = s.match(ADRESSE) || [];
  const mots = [...new Set(s.replace(ADRESSE, ' ').split(/[^\p{L}\p{N}]+/u).filter((m) => m.length > 1))];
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
/** Mail d'Outlook → même forme que la copie, avec plus de texte. @param {any} m @param {any} d */
function ligneDe(m, d) {
  const l = ligneMail(m, d), pj = l.meta.pieces_jointes || [];
  if (!d['nom:' + m.parentFolderId] && !d[m.parentFolderId]) l.meta.dossier = DOSSIER_INCONNU;
  if (l.source !== 'mail_pub') l.texte = coupe((pj.length ? 'Pièces jointes : ' + pj.join(', ') + '\n' : '') + ((m.body && m.body.content) || m.bodyPreview || ''), TEXTE_MAX);
  return l;
}
/** Passage du texte où il y a le plus de mots cherchés. @param {string} texte @param {string[]} mots */
export function extraitAutour(texte, mots) {
  const t = nu(texte), l = mots.map((m) => nu(debutDe(m)));
  const places = l.flatMap((m) => { const out = []; for (let i = t.indexOf(m); i >= 0 && out.length < 20; i = t.indexOf(m, i + 1)) out.push(i); return out; }).sort((a, b) => a - b);
  let mieux = 0, meilleur = -1;
  for (const p of places) { const f = t.slice(p, p + EXTRAIT - 60), n = l.filter((m) => f.includes(m)).length; if (n > meilleur) { meilleur = n; mieux = p; } }
  const debut = mieux > 60 ? mieux - 40 : 0;
  return coupe((debut ? '…' : '') + texte.slice(debut), EXTRAIT);
}

// ---------- Recherche ----------
const LIEUX = [{ chemin: '/me/messages', nom: 'boîte' }, { chemin: '/me/mailFolders/deleteditems/messages', nom: 'corbeille' }];
/** Une liste d'Outlook. suite = il en reste. @param {string} at @param {string} chemin @param {string} fin @param {number} finA */
async function liste(at, chemin, fin, finA) {
  const d = await lire(at, `${chemin}?$top=${PAR_DOSSIER}&$select=${CHAMPS}${fin}`, finA);
  if (!d || !Array.isArray(d.value)) throw erreur('réponse d’Outlook illisible');
  return { mails: d.value, suite: !!d['@odata.nextLink'] };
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
  const lus = await Promise.allSettled(LIEUX.map((x) => cherche(at, x.chemin, mots, b, sources.length === 1 && sources[0] === 'mail_envoye', finA)));
  const rates = /** @type {PromiseRejectedResult[]} */ (lus.filter((x) => x.status === 'rejected'));
  if (rates.length === lus.length) throw rates[0].reason;
  const notes = lus.flatMap((x, i) => (x.status === 'rejected' ? [`${LIEUX[i].nom} non lue (${x.reason.message})`] : []));
  const parId = new Map();
  for (const x of lus) if (x.status === 'fulfilled') for (const m of x.value.mails) if (m && m.id && !m.isDraft && d[m.parentFolderId] !== 'drafts' && !parId.has(m.id)) parId.set(m.id, m);
  const lignes = [...parId.values()].map((m) => ({ ...ligneDe(m, d), brut: m }))
    .filter((l) => sources.includes(l.source) && (b.de === null || dateDe(l) >= b.de) && (b.a === null || dateDe(l) <= b.a));
  const coupee = lus.some((x) => x.status === 'fulfilled' && x.value.suite);
  return { lignes, notes, coupee };
}
// Noms des pièces jointes déjà lus (un mail reçu ne change plus) : la même attente retrouve souvent les mêmes mails.
const LUES = /** @type {Map<string, Promise<any[]> | null>} */ (new Map());
export const oublierPieces = () => LUES.clear();
/** @param {string} at @param {string} id @param {number} finA @returns {Promise<any[]>} */
function piecesDe(at, id, finA) {
  const deja = LUES.get(id);
  if (deja) return avant(deja, finA);
  const p = lire(at, `/me/messages/${encodeURIComponent(id)}?$select=id${PIECES}`, finA).then((m) => { if (!Array.isArray(m.attachments)) throw erreur('pièces illisibles'); return m.attachments; });
  if (LUES.size >= 1000) LUES.clear();
  LUES.set(id, p); p.catch(() => LUES.set(id, null)); // lecture ratée : relue la fois suivante
  return p;
}
/** Même mail : même identifiant fixe, ou mêmes objet et minute. @param {any} a @param {any} b */
const memeMail = (a, b) => a.id === b.id || (objetNu(a.titre) === objetNu(b.titre) && String(a.quand).slice(0, 16) === String(b.quand).slice(0, 16));
/** Dossiers liés dans la base, par identifiants exacts. @param {string[]} ids @returns {Promise<Map<string, string>>} */
export async function liensDe(ids) {
  const out = new Map();
  for (let i = 0; i < ids.length; i += 25) {
    const l = ids.slice(i, i + 25).map((x) => '"' + String(x).replace(/["\\]/g, '') + '"').join(',');
    for (const r of (await lireMemoire(`qg_memoire?select=id,fiche_id&fiche_id=not.is.null&id=in.(${encodeURIComponent(l)})`, { signal: AbortSignal.timeout(APPEL_MS) })) || []) if (r.fiche_id) out.set(r.id, r.fiche_id);
  }
  return out;
}

/**
 * Mails trouvés dans Outlook, à la forme des lignes de la base. Lève si Outlook n'a rien pu lire : l'appelant passe à la copie.
 * copie = lecture de la copie pour les 2 derniers jours (mail tout juste arrivé, pas encore visible dans la recherche d'Outlook).
 * @param {string} at @param {string} question
 * @param {{ sources: string[], depuis?: any, jusqua?: any, limite: number, finA: number, elargir?: boolean, pieces?: boolean, copie?: (depuis: string) => Promise<any[]> }} o
 */
export async function mailsOutlook(at, question, { sources, depuis, jusqua, limite, finA, elargir = true, pieces = true, copie }) {
  const mots = motsDe(question);
  if (String(question || '').trim() && !mots.length) return { lignes: [], total: 0, complet: true, panne: false, notes: [], elargi: false };
  const d = await dossiers(at, finA), b = bornes(depuis, jusqua);
  const notes = /** @type {string[]} */ ([]);
  const recents = copie && (b.a === null || b.a > Date.now() - 2 * JOUR) ? copie(jour(Math.max(b.de || 0, Date.now() - 2 * JOUR))).then((l) => ({ l, ratee: false }), () => ({ l: [], ratee: true })) : null;
  const listes = [mots, ...(elargir && mots.length > 1 ? motsForts(question).map(motsDe) : [])];
  const essais = [...new Map(listes.filter((l) => l.length).map((l) => [[...l].sort().join(' '), l])).values()].slice(0, ESSAIS_MAX);
  if (!essais.length) essais.push([]);
  /** @type {{ lignes: any[], notes: string[], coupee: boolean }} */ let r = { lignes: [], notes: [], coupee: false };
  let cherches = mots, coupee = false; const rates = new Set(entiers(d) ? [] : ['dossiers non lus : publicités et brouillons peut-être mal reconnus']);
  for (const [i, l] of essais.entries()) {
    try { r = await essai(at, d, l, sources, b, finA); } catch (e) { if (!i) throw e; rates.add(`recherche élargie non faite (${/** @type {any} */ (e).message})`); break; }
    for (const n of r.notes) rates.add(n);
    coupee = coupee || r.coupee; cherches = l;
    if (r.lignes.length) break;
  }
  let lignes = r.lignes;
  const elargi = !!lignes.length && cherches.length < mots.length;
  if (recents) {
    const c = await avant(recents, finA).catch(() => ({ l: /** @type {any[]} */ ([]), ratee: true }));
    if (c.ratee) rates.add('mails des 2 derniers jours non recoupés');
    lignes = [...lignes, ...c.l.filter((x) => estMail(x.source || '') && !lignes.some((y) => memeMail(x, y)))];
  }
  // les mots dans le titre ou les personnes d'abord, puis les plus récents
  const clefs = cherches.map((m) => nu(debutDe(m)));
  const rang = (/** @type {any} */ l) => { const t = nu(`${l.titre} ${l.personnes}`); return clefs.length && clefs.every((m) => t.includes(m)) ? 0 : 1; };
  const tries = lignes.map((l) => ({ l, k: rang(l) })).sort((x, y) => x.k - y.k || dateDe(y.l) - dateDe(x.l)).map((x) => x.l);
  const gardes = tries.slice(0, limite);
  // noms des pièces jointes, lus par identifiant (la liste ne les donne pas)
  let sansPieces = 0;
  await Promise.all(gardes.filter((l) => pieces && l.brut && l.brut.hasAttachments).map(async (l) => {
    try { Object.assign(l, ligneDe({ ...l.brut, attachments: await piecesDe(at, l.brut.id, finA) }, d)); } catch { sansPieces++; }
  }));
  if (sansPieces) rates.add(`pièces jointes non lues pour ${sansPieces} mail(s)`);
  const liens = await avant(liensDe(gardes.map((l) => l.id)), Math.max(finA, Date.now() + 1000)).catch(() => null);
  if (!liens) notes.push('liens avec les dossiers non lus');
  if (elargi && cherches.length === 1) notes.push(`recherche élargie au mot « ${cherches[0]} »`);
  if (coupee || tries.length > gardes.length) notes.push('liste coupée : préciser la question');
  return {
    lignes: gardes.map(({ brut, ...l }) => ({ ...l, extrait: brut ? extraitAutour(l.texte, cherches) : l.extrait, meta: { ...l.meta, ...(liens && liens.get(l.id) ? { fiche_id: liens.get(l.id) } : {}) } })),
    total: tries.length, complet: !rates.size && !coupee && tries.length <= gardes.length, panne: !!rates.size, notes: [...rates, ...notes], elargi
  };
}

// ---------- Un mail entier ----------
/** Identifiant qui ne change pas quand le mail est déplacé ; tout autre début (AAMk, AQMk…) = ancien. @param {string} id */
const estFixe = (id) => /^AAkA/.test(id);
const COMPLET_MAX = 12000;
/** @param {any} at @param {any} m @param {any} d */
const entier = (at, m, d) => { const l = ligneDe(m, d), pj = l.meta.pieces_jointes || []; return { ...l, texte: coupe((pj.length ? 'Pièces jointes : ' + pj.join(', ') + '\n' : '') + ((m.body && m.body.content) || m.bodyPreview || ''), COMPLET_MAX) }; };
/**
 * Mail lu dans Outlook par son identifiant « mail:… ». Copie rendue avec un avertissement si Outlook ne répond pas ; « absent d'Outlook »
 * seulement après un 404 sur l'identifiant fixe ; null (introuvable) seulement si la copie n'existe pas non plus.
 * @param {string} id @param {() => Promise<any>} copie @param {{ finA?: number }} [o]
 */
export async function mailEntier(id, copie, { finA = Date.now() + DUREE_MS } = {}) {
  const brut = String(id).replace(/^mail:/, '');
  const secours = async (/** @type {string} */ avertissement, /** @type {string} */ sansCopie) => { const c = await copie(); return c ? { ...c, avertissement } : { id, non_verifie: true, avertissement: sansCopie }; };
  const at = await acces(finA);
  if (!at) return secours('copie de l’appli : ' + sansAcces(finA), 'mail non vérifié, Outlook injoignable');
  let fixe = brut;
  try {
    fixe = await avant(idFixe(at, brut), finA);
    const d = await dossiers(at, finA);
    const m = await lire(at, `/me/messages/${encodeURIComponent(fixe)}?$select=${CHAMPS}${PIECES}`, finA);
    if (!m || !m.id) throw erreur('réponse d’Outlook illisible');
    if (m.isDraft) return null;
    const l = entier(at, m, d), lien = await liensDe([l.id, String(id)]).catch(() => null);
    const fiche = lien && (lien.get(l.id) || lien.get(String(id)));
    return { ...l, meta: { ...l.meta, ...(fiche ? { fiche_id: fiche } : {}) } };
  } catch (e) {
    if (/** @type {any} */ (e).status !== 404) return secours(`copie de l’appli : Outlook n’a pas répondu (${/** @type {any} */ (e).message})`, 'mail non vérifié, Outlook injoignable');
  }
  const c = await copie();
  if (estFixe(fixe)) return c ? { ...c, avertissement: 'absent d’Outlook : copie de l’appli' } : null;
  const retrouve = c && await parObjetEtMinute(at, c, finA).catch(() => null);
  if (retrouve) return retrouve;
  return c ? { ...c, avertissement: 'non retrouvé dans Outlook, peut-être déplacé : copie de l’appli' } : { id, non_verifie: true, avertissement: 'mail non retrouvé avec cet ancien identifiant, peut-être déplacé' };
}
/** Ancien identifiant : le seul mail de même objet et de même minute, sinon rien. @param {string} at @param {any} c @param {number} finA */
async function parObjetEtMinute(at, c, finA) {
  const t = dateDe(c);
  if (!t) return null;
  const champ = c.source === 'mail_envoye' ? 'sentDateTime' : 'receivedDateTime';
  const f = `${champ} ge ${new Date(t - 60000).toISOString()} and ${champ} le ${new Date(t + 60000).toISOString()}`;
  const [d, r] = [await dossiers(at, finA), await liste(at, '/me/messages', '&$filter=' + encodeURIComponent(f), finA)];
  const l = r.mails.filter((/** @type {any} */ m) => !m.isDraft).map((/** @type {any} */ m) => entier(at, m, d)).filter((/** @type {any} */ x) => memeMail(x, { ...c, id: '' }));
  return l.length === 1 && !r.suite ? l[0] : null;
}

/** Mail relié à un dossier : la ligne est créée si elle manque ; aucune ligne modifiée = erreur. @param {string} mailId @param {string} ficheId */
export async function lierMail(mailId, ficheId) {
  const poser = async (/** @type {string} */ id) => { const r = await lireMemoire(`qg_memoire?id=eq.${encodeURIComponent('mail:' + id)}&select=id`, { method: 'PATCH', body: { fiche_id: ficheId, lien_score: 1 }, prefer: 'return=representation' }); return Array.isArray(r) && r.length > 0; };
  if (await poser(mailId)) return { relie: true };
  const finA = Date.now() + DUREE_MS;
  const at = await acces(finA);
  if (!at) throw erreur('non relié : ' + sansAcces(finA));
  const fixe = await avant(idFixe(at, mailId), finA);
  if (fixe !== mailId && await poser(fixe)) return { relie: true };
  const m = await lire(at, `/me/messages/${encodeURIComponent(fixe)}?$select=${CHAMPS}${PIECES}`, finA).catch((e) => { throw erreur('non relié : ' + e.message, e.status); });
  if (!m || !estFixe(m.id || '') || m.isDraft) throw erreur('non relié : mail ou identifiant fixe non lu dans Outlook'); // sous un ancien identifiant, la ligne ferait un doublon
  if (m.id !== fixe && await poser(m.id)) return { relie: true };
  const l = { ...ligneMail(m, await dossiers(at, finA)), fiche_id: ficheId, lien_score: 1, maj: new Date().toISOString() };
  const r = await lireMemoire('qg_memoire?on_conflict=id&select=id', { method: 'POST', body: [l], prefer: 'resolution=merge-duplicates,return=representation' });
  if (!Array.isArray(r) || !r.length) throw erreur('non relié : ligne non écrite');
  return { relie: true };
}
