// Appel Gemini partagé de l'organisation (C117, 14/12 ; extrait de api/_tri_secours.js, règle MAI4).
// Un seul endroit pour la liste des modèles gratuits et pour l'état « tri-ia:etat » (qg_etat), lu et écrit par TOUS les appels
// Gemini de l'organisation : tri des mails, mails envoyés → attentes, résumé des mails, « Ce qu'il te dit », juge des
// doublons et choix du dossier, « Ajouter » à la voix, objectif d'un dossier.
// - Un modèle qui répond 404 (retiré) est mis de côté 7 jours pour tout le monde : essayé une fois, plus rappelé.
// - 429 sur tous les modèles essayés = Gemini en pause pour tout le monde (jusqu'à minuit heure du Pacifique si c'est le
//   quota du jour, sinon 1 h) : aucun appel pendant la pause, chaque appelant garde son repli habituel.
// - Écriture par fusion : l'état est relu juste avant d'écrire ; un modèle écarté ou une pause posés entre-temps par un
//   autre appel ne sont jamais effacés (seule une pause déjà finie est retirée).
// La compta (api/_secours.js › gemini) a sa propre liste et n'utilise pas ce fichier.

// Modèles gratuits vérifiés dans la documentation Google le 09/12/2026 (pages « Models » et « Pricing », tous « Stable »,
// niveau gratuit) ; chacun a son propre quota. gemini-2.5-flash-lite retiré (404 : réservé aux anciens utilisateurs).
export const MODELES = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
/** Les modèles « lite » d'abord (textes courts : résumés, juge, voix), puis les autres. */
export const MODELES_LEGERS = [...MODELES.filter((m) => /lite/.test(m)), ...MODELES.filter((m) => !/lite/.test(m))];
export const CLE_ETAT = 'tri-ia:etat';
const H = 3600e3;
export const MORT_MS = 7 * 24 * H; // modèle en 404 : plus appelé pendant 7 jours
export const PAUSE_MS = H; // 429 partout (quota à la minute) : pause d'1 h
export const BUDGET_GEMINI_MS = 35000; // tous les modèles ensemble (le tri a 60 s en tout)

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
/** Fin de la pause après un 429 partout. @param {string[]} corps textes des réponses 429 @param {number} maintenant */
export const finPause = (corps, maintenant) => (corps.some((c) => /PerDay/i.test(c)) ? minuitPacifique(maintenant) : maintenant + PAUSE_MS);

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

/** État partagé (modèles écartés, pause). @param {any} base */
export async function lireEtat(base) {
  const v = ((await base.etats(CLE_ETAT).catch(() => ({}))) || {})[''];
  return { ...(v && typeof v === 'object' ? v : {}), morts: { ...((v && v.morts) || {}) } };
}
/**
 * Écriture par fusion avec l'état relu juste avant : modèles écartés réunis (date la plus récente), pause la plus longue
 * gardée ; une pause n'est retirée que si elle est finie. Modèles écartés depuis plus de 7 jours oubliés.
 * @param {any} base @param {{ morts?: Record<string, string>, pauseJusqua?: string | null, pauseLe?: string, effacerPause?: boolean }} maj @param {number} maintenant
 */
export async function ecrireEtat(base, maj, maintenant) {
  // verrou atomique de qg_etat (1 s d'attente au plus) autour de « relire, fusionner, écrire » : deux écritures en même
  // temps passent l'une après l'autre ; verrou indisponible = écriture fusionnée quand même
  let pris = false;
  for (let i = 0; i < 20 && base.prendreVerrou; i++) {
    try { pris = await base.prendreVerrou(VERROU_ETAT, 10000); } catch { break; }
    if (pris) break;
    await new Promise((ok) => setTimeout(ok, 50));
  }
  try { await fusionner(base, maj, maintenant); } finally { if (pris) await base.lacherVerrou(VERROU_ETAT).catch(() => {}); }
}
const VERROU_ETAT = 'verrou:tri-ia-etat';
async function fusionner(base, maj, maintenant) {
  const n = await lireEtat(base);
  for (const [m, d] of Object.entries(maj.morts || {})) if (!n.morts[m] || Date.parse(n.morts[m]) < Date.parse(d)) n.morts[m] = d;
  for (const m of Object.keys(n.morts)) if (!(maintenant - Date.parse(n.morts[m]) < MORT_MS)) delete n.morts[m];
  if (maj.pauseJusqua) {
    if (!n.pauseJusqua || Date.parse(n.pauseJusqua) < Date.parse(maj.pauseJusqua)) { n.pauseJusqua = maj.pauseJusqua; n.pauseLe = maj.pauseLe; }
  } else if (maj.effacerPause && n.pauseJusqua && Date.parse(n.pauseJusqua) <= maintenant) delete n.pauseJusqua;
  await base.etatEcrire(CLE_ETAT, n);
}

/** Texte JSON de Gemini (accepte les balises ```json). @param {string} t */
export const json = (t) => JSON.parse(String(t).replace(/^```(json)?|```$/g, '').trim());

/** Un appel à un modèle. @returns {Promise<{ ok: true, out: any } | { ok: false, statut: number | string, corps?: string }>} */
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
    const out = (o.lire || json)(t);
    return out === undefined ? { ok: false, statut: 'réponse inutilisable' } : { ok: true, out };
  } catch (e) { return { ok: false, statut: e.message }; }
}

/**
 * Appel Gemini partagé : sauf pendant une pause ; modèles en 404 écartés ; budget en tout ; un délai dépassé compte comme
 * un 429 (tri des mails), sauf o.sansPause (autres appels, relecture des « à vérifier ») : seul un vrai 429 compte et un
 * budget épuisé n'écrit jamais de pause.
 * @param {string} texte consigne complète
 * @param {{ lire?: (t: string) => any, texteLibre?: boolean, maxTokens?: number, prefere?: (string | undefined)[], modeles?: string[],
 *   leger?: boolean, delaiMs?: number, budgetMs?: number, sansPause?: boolean, base?: any, maintenant?: number, cle?: string, fe?: any, nom?: string }} o
 *   lire : rend la réponse utile, ou undefined si elle ne sert pas (modèle suivant)
 * @returns {Promise<{ out: any, model: string } | { out: null, raison: string }>}
 */
export async function appelerGemini(texte, o = {}) {
  const maintenant = o.maintenant ?? Date.now();
  const cle = (o.cle ?? process.env.GEMINI_API_KEY ?? '').trim();
  if (!cle) return { out: null, raison: 'Gemini sans clé' };
  const base = o.base || await baseTri();
  const ia = await lireEtat(base);
  if (ia.pauseJusqua && Date.parse(ia.pauseJusqua) > maintenant) return { out: null, raison: `Gemini saturé, en pause jusqu'à ${heureParis(ia.pauseJusqua, maintenant)}` };
  const vivant = (m) => !(ia.morts[m] && maintenant - Date.parse(ia.morts[m]) < MORT_MS);
  const liste = [...new Set([...(o.prefere || []).map((x) => String(x || '').trim()), ...(o.modeles || (o.leger ? MODELES_LEGERS : MODELES))].filter(Boolean))].filter(vivant);
  const maj = { morts: /** @type {Record<string, string>} */ ({}), effacerPause: !!ia.pauseJusqua, pauseJusqua: /** @type {string | null} */ (null), pauseLe: '' };
  const nom = o.nom || 'gemini';
  const refus = []; let autres = 0;
  const finBudget = Date.now() + (o.budgetMs ?? BUDGET_GEMINI_MS);
  for (const model of liste) {
    const delai = Math.min(o.delaiMs ?? 30000, finBudget - Date.now());
    if (delai < 2000) { if (o.sansPause) autres++; else refus.push(''); break; } // sansPause : budget épuisé ≠ quota
    const r = await appelModele(model, texte, cle, o.fe || fetch, delai, o);
    if (r.ok) {
      if (maj.effacerPause || Object.keys(maj.morts).length) await ecrireEtat(base, maj, maintenant).catch(() => {});
      return { out: r.out, model };
    }
    console.warn(nom, model, r.statut);
    if (r.statut === 404) { maj.morts[model] = new Date(maintenant).toISOString(); console.warn(nom, ': modèle', model, 'retiré (404), mis de côté 7 jours'); }
    else if (r.statut === 429 || (r.statut === 'délai' && !o.sansPause)) refus.push(r.corps || ''); // sansPause : seul un vrai 429 compte
    else autres++;
  }
  if (refus.length && !autres) { maj.pauseJusqua = new Date(finPause(refus, maintenant)).toISOString(); maj.pauseLe = new Date(maintenant).toISOString(); }
  if (maj.effacerPause || maj.pauseJusqua || Object.keys(maj.morts).length) await ecrireEtat(base, maj, maintenant).catch((e) => console.warn(CLE_ETAT, e.message));
  return { out: null, raison: !liste.length ? 'aucun modèle Gemini disponible' : maj.pauseJusqua ? `Gemini saturé, en pause jusqu'à ${heureParis(maj.pauseJusqua, maintenant)}` : 'Gemini indisponible' };
}

/** Raccourci des appels « texte » de l'organisation : la réponse utile, ou null (repli de l'appelant). @param {string} texte @param {Parameters<typeof appelerGemini>[1]} o */
export async function demanderGemini(texte, o) {
  try { return (await appelerGemini(texte, { leger: true, sansPause: true, ...o })).out ?? null; } catch (e) { console.warn((o && o.nom) || 'gemini', e.message); return null; }
}
