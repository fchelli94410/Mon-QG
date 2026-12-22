// Appel Gemini partagé de l'organisation (C117, 14/12 ; extrait de api/_tri_secours.js, règle MAI4).
// Un seul endroit pour la liste des modèles gratuits et pour l'état « tri-ia:etat » (qg_etat), lu et écrit par TOUS les appels
// Gemini de l'organisation : tri des mails, mails envoyés → attentes, résumé des mails, « Ce qu'il te dit », juge des
// doublons et choix du dossier, « Ajouter » à la voix, objectif d'un dossier.
// - Un modèle qui répond 404 (retiré) est mis de côté 7 jours pour tout le monde (« morts ») : essayé une fois, plus rappelé.
// - Un modèle qui répond 429 « quota du jour » (PerDay) est mis de côté jusqu'à minuit heure du Pacifique (« epuises »).
// - Pause commune (« pauseJusqua ») seulement après de VRAIS 429 sur tous les modèles essayés : jusqu'à minuit du Pacifique si
//   tous les modèles sont épuisés pour la journée (« pauseJour »), sinon courte (PAUSE_MS). Un succès retire une pause courte.
// - Délai dépassé ou temps épuisé du tri des mails : pause du TRI seulement (« pauseTri »), jamais lue par les autres appels.
// - Lecture de l'état plafonnée (LECTURE_MS ; au-delà : état vide, rien n'est écrit), gardée en mémoire de l'instance (CACHE_MS).
// - Écriture par fusion sous verrou : l'état est relu juste avant d'écrire (relecture ratée = rien écrit) ; un modèle écarté
//   ou une pause posés entre-temps par un autre appel ne sont jamais effacés. Après un succès, écriture en arrière-plan.
// La compta (api/_secours.js › gemini) prend la même liste de modèles (22/12) mais n'écrit pas cet état.
import { waitUntil } from '@vercel/functions';

// Modèles gratuits vérifiés dans la documentation Google le 09/12/2026 (pages « Models » et « Pricing », tous « Stable »,
// niveau gratuit) ; chacun a son propre quota. gemini-2.5-flash-lite retiré (404 : réservé aux anciens utilisateurs).
export const MODELES = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
/** Modèles « lite » seulement (appels légers : voix, juge, « Ce qu'il te dit », objectif). */
export const MODELES_LEGERS = MODELES.filter((m) => /lite/.test(m));
/** Les « lite » d'abord, puis les autres (résumé des mails, mails envoyés). */
export const MODELES_LITE_D_ABORD = [...MODELES_LEGERS, ...MODELES.filter((m) => !/lite/.test(m))];
export const CLE_ETAT = 'tri-ia:etat';
const H = 3600e3;
export const MORT_MS = 7 * 24 * H; // modèle en 404 : plus appelé pendant 7 jours
export const PAUSE_MS = 2 * 60e3; // 429 partout, pas le quota du jour : pause commune de 2 min
export const PAUSE_TRI_MS = H; // tri des mails trop lent (délai, temps épuisé) : le tri seul laisse Gemini 1 h
export const MUET_MS = 30 * 60e3; // C168 : modèle resté muet au tri : essayé en dernier pendant 30 min (jamais écarté)
export const BUDGET_GEMINI_MS = 35000; // tous les modèles ensemble (le tri a 60 s en tout)
export const LECTURE_MS = 800; // lecture de l'état : au-delà, état vide et rien d'écrit
export const CACHE_MS = 45e3; // état gardé en mémoire de l'instance

/** C164 (16/12) : temps laissé à un modèle. Au tri des mails, tant qu'un autre modèle peut répondre, 15 s au plus (jamais moins de 8 s) :
 *  un modèle muet prenait 30 s sur les 60 s du tri. Dernier modèle et autres appels : comme avant. @param {{ reste: number, max?: number, tri?: boolean, autres: number }} x */
export const delaiModele = ({ reste, max = 30000, tri = false, autres }) => Math.min(max, reste, tri && autres > 0 ? Math.max(8000, Math.min(15000, reste / 2)) : Infinity);

/** Heure de Paris courte (« 14 h 05 », ou « le 08/12 à 23 h 00 » un autre jour). */
export const heureParis = (t, maintenant) => {
  const f = (o) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o }).format(new Date(t));
  const hm = f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).replace(':', ' h ');
  const jour = (x) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(x));
  return jour(t) === jour(maintenant) ? hm : `le ${f({ day: '2-digit', month: '2-digit' })} à ${hm}`;
};

/** Prochain minuit heure du Pacifique (remise à zéro des quotas du jour de Google). @param {number} maintenant */
export function minuitPacifique(maintenant) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(new Date(maintenant)).map((x) => [x.type, x.value]));
  const ecoule = ((Number(p.hour) * 60 + Number(p.minute)) * 60 + Number(p.second)) * 1000;
  return maintenant - ecoule + 24 * H; // à l'heure près les jours de changement d'heure : sans gravité
}
const parJour = (c) => /PerDay/i.test(String(c || ''));
/** Fin d'une pause après des 429. @param {string[]} corps textes des réponses 429 @param {number} maintenant */
export const finPause = (corps, maintenant) => (corps.length && corps.every(parJour) ? minuitPacifique(maintenant) : maintenant + PAUSE_MS);
/** Date lisible et encore à venir ? @param {any} iso @param {number} t */
export const actif = (iso, t) => { const d = Date.parse(iso); return Number.isFinite(d) && d > t; };

/** Base d'état : celle du cœur (qg_etat) ; sans cœur, une mémoire de l'instance. */
const memoire = new Map();
export const baseMemoire = {
  async etats(p) { return Object.fromEntries([...memoire].filter(([k]) => k.startsWith(p)).map(([k, v]) => [k.slice(p.length), v])); },
  async etatEcrire(k, v) { memoire.set(k, v); },
  async prendreVerrou(k, d, t = Date.now()) { const v = memoire.get(k); if (v && t - v < d) return false; memoire.set(k, t); return true; },
  async lacherVerrou(k) { memoire.delete(k); }
};
export async function baseTri() {
  try {
    const { coeurActif } = await import('./_coeur/robots.js');
    if (coeurActif()) { const { coeur } = await import('./_coeur/index.js'); return coeur({ qui: 'tri' }).base; }
  } catch (e) { console.warn('gemini : base', e.message); }
  return baseMemoire;
}

// État gardé en mémoire de l'instance pour la base implicite (appels légers) ; une base passée par l'appelant n'est pas gardée.
let cache = /** @type {{ t: number, etat: any } | null} */ (null);
/** Tests : oublie l'état gardé en mémoire. */
export const oublierEtat = () => { cache = null; };
const normal = (v) => ({ ...(v && typeof v === 'object' ? v : {}), morts: { ...((v && v.morts) || {}) }, epuises: { ...((v && v.epuises) || {}) }, muets: { ...((v && v.muets) || {}) } });
const borne = (p, ms) => Promise.race([p, new Promise((_, ko) => { const t = setTimeout(() => ko(new Error('état trop lent')), ms); t.unref?.(); })]);

/** Lecture stricte (lance une erreur si la base ne répond pas à temps). @param {any} base */
async function relire(base) { return normal(((await borne(base.etats(CLE_ETAT), LECTURE_MS)) || {})['']); }
/** État partagé (modèles écartés, pauses) ; sur = false si la lecture a raté (rien ne sera écrit). @param {any} base */
export async function lireEtat(base, { implicite = false } = {}) {
  if (implicite && cache && Date.now() - cache.t < CACHE_MS) return { ...normal(cache.etat), sur: true };
  try {
    const etat = await relire(base);
    if (implicite) cache = { t: Date.now(), etat };
    return { ...etat, sur: true };
  } catch (e) { console.warn(CLE_ETAT, e.message); return { ...normal(null), sur: false }; }
}

/**
 * Écriture par fusion avec l'état relu juste avant, sous le verrou atomique de qg_etat (20 essais espacés de 50 ms : ~1 s
 * d'attente en mémoire, jusqu'à ~3 s avec la base, chaque essai étant une requête ; verrou indisponible = écriture fusionnée quand même). Relecture ratée = rien écrit.
 * @param {any} base @param {{ morts?: Record<string, string>, epuises?: Record<string, string>, muets?: Record<string, string>, pauseJusqua?: string | null, pauseLe?: string, pauseJour?: boolean,
 *   pauseTri?: string | null, succesDepuis?: number, tri?: boolean }} maj succesDepuis : début d'un appel réussi (retire les pauses posées avant)
 * @param {number} maintenant @param {{ implicite?: boolean }} [o]
 */
export async function ecrireEtat(base, maj, maintenant, o = {}) {
  let pris = false;
  for (let i = 0; i < 20 && base.prendreVerrou; i++) {
    try { pris = await base.prendreVerrou(VERROU_ETAT, 10000); } catch { break; }
    if (pris) break;
    await new Promise((ok) => setTimeout(ok, 50));
  }
  try { return await fusionner(base, maj, maintenant, o); } finally { if (pris) await base.lacherVerrou(VERROU_ETAT).catch(() => {}); }
}
const VERROU_ETAT = 'verrou:tri-ia-etat';
async function fusionner(base, maj, maintenant, o) {
  const n = await relire(base); // M2 : relecture ratée = l'erreur remonte, rien n'est écrit
  const plusTard = (a, b) => !Number.isFinite(Date.parse(a)) || Date.parse(a) < Date.parse(b);
  for (const [m, d] of Object.entries(maj.morts || {})) if (plusTard(n.morts[m], d)) n.morts[m] = d;
  for (const [m, d] of Object.entries(maj.epuises || {})) if (plusTard(n.epuises[m], d)) n.epuises[m] = d;
  for (const [m, d] of Object.entries(maj.muets || {})) if (plusTard(n.muets[m], d)) n.muets[m] = d;
  for (const m of Object.keys(n.muets)) if (!actif(n.muets[m], maintenant)) delete n.muets[m];
  for (const m of Object.keys(n.morts)) if (!(maintenant - Date.parse(n.morts[m]) < MORT_MS)) delete n.morts[m];
  for (const m of Object.keys(n.epuises)) if (!actif(n.epuises[m], maintenant)) delete n.epuises[m];
  if (maj.pauseJusqua && (!actif(n.pauseJusqua, maintenant) || plusTard(n.pauseJusqua, maj.pauseJusqua))) Object.assign(n, { pauseJusqua: maj.pauseJusqua, pauseLe: maj.pauseLe, pauseJour: !!maj.pauseJour });
  if (maj.pauseTri && (!actif(n.pauseTri, maintenant) || plusTard(n.pauseTri, maj.pauseTri))) n.pauseTri = maj.pauseTri;
  const avant = (le) => maj.succesDepuis != null && !(Date.parse(le) >= maj.succesDepuis); // posée avant le début de l'appel réussi
  // pause commune retirée si finie ou illisible, ou si un succès la contredit (sauf quota du jour pour tous les modèles)
  if (n.pauseJusqua && (!actif(n.pauseJusqua, maintenant) || (!n.pauseJour && avant(n.pauseLe)))) { delete n.pauseJusqua; delete n.pauseJour; }
  if (n.pauseTri && (!actif(n.pauseTri, maintenant) || (maj.tri && avant(n.pauseTriLe)))) { delete n.pauseTri; delete n.pauseTriLe; }
  if (maj.pauseTri && n.pauseTri === maj.pauseTri) n.pauseTriLe = maj.pauseLe;
  await base.etatEcrire(CLE_ETAT, n);
  if (o.implicite) cache = { t: Date.now(), etat: n };
  return n;
}

/** Texte JSON de Gemini (accepte les balises ```json). @param {string} t */
export const json = (t) => JSON.parse(String(t).replace(/^```(json)?|```$/g, '').trim());

/** Un appel à un modèle. @returns {Promise<{ ok: true, out: any } | { ok: false, statut: number | string, corps?: string, illisible?: boolean }>} */
async function appelModele(model, texte, cle, fe, delai, o) {
  try {
    const gen = { temperature: 0, maxOutputTokens: o.maxTokens ?? 2000, ...(o.texteLibre ? {} : { responseMimeType: 'application/json' }) };
    const r = await Promise.race([fe(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'x-goog-api-key': cle, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: texte }] }], generationConfig: gen })
    }), new Promise((ok) => { const t = setTimeout(() => ok(null), delai); t.unref?.(); })]);
    if (!r) return { ok: false, statut: 'délai' };
    if (!r.ok) return { ok: false, statut: r.status, corps: r.status === 429 && r.text ? await r.text().catch(() => '') : '' };
    const d = await r.json();
    const t = ((((d.candidates || [])[0] || {}).content || {}).parts || []).map((p) => p.text || '').join('');
    let out;
    try { out = (o.lire || json)(t); } catch (e) { return { ok: false, statut: e.message, illisible: true }; } // C153 : il a répondu, mais rien de lisible
    return out === undefined ? { ok: false, statut: 'réponse inutilisable' } : { ok: true, out };
  } catch (e) { return { ok: false, statut: e.message }; }
}

const ecritures = new Set();
/** Tests : attend les écritures lancées en arrière-plan. */
export const ecrituresFinies = () => Promise.all([...ecritures]);
const enArriere = (p) => { ecritures.add(p); p.finally(() => ecritures.delete(p)); try { waitUntil(p); } catch { /* hors Vercel */ } };

/**
 * Appel Gemini partagé : sauf pendant une pause ; modèles en 404 ou épuisés pour la journée écartés ; temps total borné.
 * o.tri (tri des mails) : lit aussi la pause du tri ; un délai dépassé ou le temps épuisé posent la pause du tri (sauf o.sansPause,
 * relecture des « à vérifier »). Autres appels : seul un vrai 429 compte.
 * @param {string} texte consigne complète
 * @param {{ lire?: (t: string) => any, texteLibre?: boolean, maxTokens?: number, prefere?: (string | undefined)[], modeles?: string[],
 *   leger?: boolean, tri?: boolean, delaiMs?: number, budgetMs?: number, sansPause?: boolean, base?: any, maintenant?: number, cle?: string, fe?: any, nom?: string }} o
 *   lire : rend la réponse utile, ou undefined si elle ne sert pas (modèle suivant)
 * @returns {Promise<{ out: any, model: string } | { out: null, raison: string, illisible?: boolean }>}
 */
export async function appelerGemini(texte, o = {}) {
  const maintenant = o.maintenant ?? Date.now();
  const cle = (o.cle ?? process.env.GEMINI_API_KEY ?? '').trim();
  if (!cle) return { out: null, raison: 'Gemini sans clé' };
  const implicite = !o.base;
  const base = o.base || await baseTri();
  const ia = await lireEtat(base, { implicite });
  const pause = [ia.pauseJusqua, o.tri ? ia.pauseTri : null].filter((p) => actif(p, maintenant)).sort().pop();
  if (pause) return { out: null, raison: `Gemini saturé, en pause jusqu'à ${heureParis(pause, maintenant)}` };
  const vivant = (m) => !(ia.morts[m] && maintenant - Date.parse(ia.morts[m]) < MORT_MS) && !actif(ia.epuises[m], maintenant);
  const liste = [...new Set([...(o.prefere || []).map((x) => String(x || '').trim()), ...(o.modeles || (o.leger ? MODELES_LITE_D_ABORD : MODELES))].filter(Boolean))].filter(vivant);
  if (o.tri) liste.sort((a, b) => Number(actif(ia.muets[a], maintenant)) - Number(actif(ia.muets[b], maintenant))); // C168 : un modèle muet il y a peu passe après les autres
  const maj = { morts: /** @type {Record<string, string>} */ ({}), epuises: /** @type {Record<string, string>} */ ({}), muets: /** @type {Record<string, string>} */ ({}), tri: !!o.tri, pauseLe: new Date(maintenant).toISOString() };
  const nom = o.nom || 'gemini';
  const ecrire = (/** @type {any} */ m) => (ia.sur ? ecrireEtat(base, m, maintenant, { implicite }) : Promise.resolve());
  const refus = []; let lents = 0, autres = 0, illisible = false;
  const debut = Date.now(), finBudget = debut + (o.budgetMs ?? BUDGET_GEMINI_MS);
  for (const [i, model] of liste.entries()) {
    const delai = delaiModele({ reste: finBudget - Date.now(), max: o.delaiMs, tri: o.tri, autres: liste.length - 1 - i });
    if (delai < 2000) { if (o.tri && !o.sansPause) lents++; else autres++; break; } // temps épuisé : jamais une pause commune
    const r = await appelModele(model, texte, cle, o.fe || fetch, delai, o);
    if (r.ok) {
      // succès : écriture en arrière-plan (ne retarde pas la réponse) ; retire les pauses posées avant cet appel
      const aRetirer = ia.pauseJusqua || (o.tri && ia.pauseTri);
      if (aRetirer || Object.keys(maj.muets).length || Object.keys(maj.morts).length || Object.keys(maj.epuises).length) enArriere(ecrire({ ...maj, succesDepuis: maintenant - (Date.now() - debut) - 1 }).catch((e) => console.warn(CLE_ETAT, e.message)));
      return { out: r.out, model };
    }
    console.warn(nom, model, r.statut);
    if (r.illisible) illisible = true;
    if (r.statut === 'délai' && o.tri) maj.muets[model] = new Date(maintenant + MUET_MS).toISOString(); // C168
    if (r.statut === 404) { maj.morts[model] = new Date(maintenant).toISOString(); console.warn(nom, ': modèle', model, 'retiré (404), mis de côté 7 jours'); }
    else if (r.statut === 429) { refus.push(r.corps || ''); maj.epuises[model] = new Date(parJour(r.corps) ? minuitPacifique(maintenant) : maintenant + PAUSE_MS).toISOString(); } // quota du jour : jusqu'à minuit ; sinon 2 min
    else if (r.statut === 'délai' && o.tri && !o.sansPause) lents++;
    else autres++;
  }
  let raison = !liste.length ? 'aucun modèle Gemini disponible' : 'Gemini indisponible';
  if (refus.length && !lents && !autres) {
    // vrais 429 : chaque modèle refusé est mis de côté (2 min, ou jusqu'à minuit pour le quota du jour). Pause commune seulement
    // si plus AUCUN modèle n'est disponible (tous les MODELES et ceux de l'appelant, morts ou mis de côté) : jusqu'au premier
    // retour d'un modèle (minuit du Pacifique si tous sont épuisés pour la journée). Un appel léger (« lite » seulement) ne
    // bloque donc jamais le tri, qui passe aux « flash ».
    const mort = (m) => !!(ia.morts[m] && maintenant - Date.parse(ia.morts[m]) < MORT_MS) || !!maj.morts[m];
    const finDe = (m) => Math.max(Date.parse(maj.epuises[m] || '') || 0, actif(ia.epuises[m], maintenant) ? Date.parse(ia.epuises[m]) : 0);
    const restants = [...new Set([...MODELES, ...liste])].filter((m) => !mort(m));
    if (restants.length && restants.every((m) => finDe(m) > maintenant)) {
      const premier = Math.min(...restants.map(finDe));
      Object.assign(maj, { pauseJusqua: new Date(premier).toISOString(), pauseJour: premier >= minuitPacifique(maintenant) });
    }
  } else if (lents && !autres) maj.pauseTri = new Date(maintenant + PAUSE_TRI_MS).toISOString(); // tri trop lent : le tri seul
  const fin = maj.pauseJusqua || maj.pauseTri;
  if (fin) raison = `Gemini saturé, en pause jusqu'à ${heureParis(fin, maintenant)}`;
  if (fin || Object.keys(maj.muets).length || Object.keys(maj.morts).length || Object.keys(maj.epuises).length) await ecrire(maj).catch((e) => console.warn(CLE_ETAT, e.message));
  return { out: null, raison, ...(illisible ? { illisible } : {}) };
}

/** Raccourci des appels « texte » de l'organisation : la réponse utile, ou null (repli de l'appelant). @param {string} texte @param {Parameters<typeof appelerGemini>[1]} o */
export async function demanderGemini(texte, o) {
  try { return (await appelerGemini(texte, { leger: true, sansPause: true, ...o })).out ?? null; } catch (e) { console.warn((o && o.nom) || 'gemini', e.message); return null; }
}
