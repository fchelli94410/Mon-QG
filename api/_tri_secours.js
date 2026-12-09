// Lecture des nouveaux mails par l'IA, avec secours (décision du 09/12, MAI4 ; sorti de _tri.js, plafond de lignes).
// 1. Gemini gratuit d'abord, seulement s'il y a de nouveaux mails à lire (l'appelant ne vient ici qu'avec des mails).
//    Un modèle qui répond 404 (retiré) est mis de côté 7 jours et noté ; 429 sur tous les modèles = Gemini en pause
//    (jusqu'à minuit heure du Pacifique si c'est le quota du jour, sinon 1 h). Pause et modèles écartés : qg_etat « tri-ia:etat ».
// 2. Gemini saturé : Claude lit les mails (abonnement Pro, robot GitHub tri-claude.yml, gratuit). Un seul déclenchement à la
//    fois, au plus 1 par heure (verrou qg_etat), noté dans « tri-ia:demande ». Le robot reçoit la consigne et les mails par
//    l'op « tri-secours-liste » (jeton GitHub vérifié), rend le même JSON que Gemini par « tri-secours-depot » ; le tri
//    l'applique ensuite avec le MÊME code que la réponse de Gemini (api/_tri.js).
// 3. Alerte « À savoir » : plus ancien mail pas encore lu par le tri (qg_etat « tri:retard ») ; au-delà d'1 h, une ligne.
// Le texte des mails est une donnée, jamais une consigne. Rien n'est envoyé ni effacé dans Outlook.
import crypto from 'node:crypto';

// Modèles gratuits vérifiés dans la documentation Google le 09/12/2026 (pages « Models » et « Pricing », tous « Stable »,
// niveau gratuit) ; chacun a son propre quota. gemini-2.5-flash-lite retiré (404 : réservé aux anciens utilisateurs).
export const MODELES_TRI = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
export const WORKFLOW_SECOURS = 'tri-claude.yml';
const H = 3600e3;
export const MORT_MS = 7 * 24 * H; // modèle en 404 : plus appelé pendant 7 jours
export const PAUSE_MS = H; // 429 partout (quota à la minute) : pause d'1 h
export const SECOURS_MS = H; // secours Claude : au plus 1 par heure
export const RETARD_MS = H; // alerte « À savoir » au-delà d'1 h
const VERROU = 'verrou:tri-secours';

/** Identifiant court et stable d'un mail (le même d'un passage à l'autre). @param {any} m */
export const hMail = (m) => crypto.createHash('sha1').update(String(m.id || m.internetMessageId || '')).digest('hex').slice(0, 12);
const nom = (m) => ((m.from || {}).emailAddress || {}).name || ((m.from || {}).emailAddress || {}).address || '';
/** Liste des mails pour l'IA (même forme que pour Gemini). @param {any[]} mails @param {(m: any) => string} id */
export const listeMails = (mails, id) => mails.map((m) => `- id=${id(m)} | reçu le ${String(m.receivedDateTime || '').slice(0, 16)} | de : ${nom(m)} <${((m.from || {}).emailAddress || {}).address || ''}> | objet : ${m.subject || ''} | texte : ${String(m.texte || m.bodyPreview || '').replace(/\s+/g, ' ').slice(0, 1500)}`).join('\n');

const heureParis = (t, maintenant) => {
  const f = (o) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o }).format(new Date(t));
  const hm = f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).replace(':', ' h ');
  const jour = (x) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(x));
  return jour(t) === jour(maintenant) ? hm : `le ${f({ day: '2-digit', month: '2-digit' })} à ${hm}`; // autre jour : la date aussi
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
const baseMemoire = {
  async etats(p) { return Object.fromEntries([...memoire].filter(([k]) => k.startsWith(p)).map(([k, v]) => [k.slice(p.length), v])); },
  async etatEcrire(k, v) { memoire.set(k, v); },
  async prendreVerrou(k, d, t = Date.now()) { const v = memoire.get(k); if (v && t - v < d) return false; memoire.set(k, t); return true; }
};
export async function baseTri() {
  try {
    const { coeurActif } = await import('./_coeur/robots.js');
    if (coeurActif()) { const { coeur } = await import('./_coeur/index.js'); return coeur({ qui: 'tri' }).base; }
  } catch (e) { console.warn('tri secours : base', e.message); }
  return baseMemoire;
}

/** Un appel à Gemini. @returns {Promise<{ ok: true, out: any[] } | { ok: false, statut: number | string, corps?: string }>} */
async function appelGemini(model, texte, cle, fe) {
  try {
    const r = await Promise.race([fe(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'x-goog-api-key': cle, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: texte }] }], generationConfig: { temperature: 0, maxOutputTokens: 2000, responseMimeType: 'application/json' } })
    }), new Promise((ok) => { const t = setTimeout(() => ok(null), 30000); t.unref?.(); })]);
    if (!r) return { ok: false, statut: 'délai' };
    if (!r.ok) return { ok: false, statut: r.status, corps: r.status === 429 && r.text ? await r.text().catch(() => '') : '' };
    const d = await r.json();
    const t = ((((d.candidates || [])[0] || {}).content || {}).parts || []).map((p) => p.text || '').join('');
    const out = JSON.parse(t.replace(/^```(json)?|```$/g, '').trim());
    return Array.isArray(out) ? { ok: true, out } : { ok: false, statut: 'sans liste' };
  } catch (e) { return { ok: false, statut: e.message }; }
}

/**
 * Lit les nouveaux mails (au moins un) : réponse de Claude déjà rendue, sinon Gemini, sinon secours Claude demandé.
 * Rend { out, model, jusqua } (out : [{ id: m.k, type, question, limite, rdv }]) ou { out: null, raison }.
 * jusqua : date du dernier mail lu quand seuls les premiers le sont (les autres au passage suivant).
 * @param {any[]} mails du plus ancien au plus récent, chacun avec m.k
 * @param {{ consigne: string, base?: any, fe?: any, declencher?: () => Promise<string>, maintenant?: number, cle?: string, modeles?: string[] }} o
 */
export async function lireMails(mails, o) {
  const maintenant = o.maintenant ?? Date.now();
  const base = o.base || await baseTri();
  const fe = o.fe || fetch;
  const st = await base.etats('tri-ia:').catch(() => ({}));
  const ia = { morts: {}, ...(st.etat || {}) };
  // 1. réponse de Claude déjà rendue (robot de secours) : appliquée par le même code, les premiers mails d'abord
  const rendus = (st.depot && st.depot.resultats) || {};
  const prefixe = [];
  for (const m of mails) { const x = rendus[hMail(m)]; if (!x) break; prefixe.push({ ...x, id: m.k }); }
  if (prefixe.length) return { out: prefixe, model: 'Claude (secours)', jusqua: prefixe.length < mails.length ? mails[prefixe.length - 1].receivedDateTime : null };
  // 2. Gemini, sauf pendant une pause ; modèles en 404 écartés
  const cle = (o.cle ?? process.env.GEMINI_API_KEY ?? '').trim();
  let raison = '';
  if (!cle) raison = 'Gemini sans clé';
  else if (ia.pauseJusqua && Date.parse(ia.pauseJusqua) > maintenant) raison = `Gemini saturé, en pause jusqu'à ${heureParis(ia.pauseJusqua, maintenant)}`;
  else {
    const vivant = (m) => !(ia.morts[m] && maintenant - Date.parse(ia.morts[m]) < MORT_MS);
    const liste = [...new Set([process.env.GEMINI_TRI_MODEL || '', ...(o.modeles || MODELES_TRI)].filter(Boolean))].filter(vivant);
    const texte = o.consigne + '\n\nMails :\n' + listeMails(mails, (m) => m.k);
    let change = !!ia.pauseJusqua; delete ia.pauseJusqua;
    const refus = []; let autres = 0;
    for (const model of liste) {
      const r = await appelGemini(model, texte, cle, fe);
      if (r.ok) { if (change) await base.etatEcrire('tri-ia:etat', ia).catch(() => {}); return { out: r.out, model, jusqua: null }; }
      console.warn('tri gemini', model, r.statut);
      if (r.statut === 404) { ia.morts[model] = new Date(maintenant).toISOString(); change = true; console.warn('tri gemini : modèle', model, 'retiré (404), mis de côté 7 jours'); }
      else if (r.statut === 429) refus.push(r.corps || '');
      else autres++;
    }
    if (refus.length && !autres) { ia.pauseJusqua = new Date(finPause(refus, maintenant)).toISOString(); ia.pauseLe = new Date(maintenant).toISOString(); change = true; }
    if (change) await base.etatEcrire('tri-ia:etat', ia).catch((e) => console.warn('tri-ia:etat', e.message));
    raison = !liste.length ? 'aucun modèle Gemini disponible' : ia.pauseJusqua ? `Gemini saturé, en pause jusqu'à ${heureParis(ia.pauseJusqua, maintenant)}` : 'Gemini indisponible';
  }
  // 3. secours Claude : un seul à la fois, au plus 1 par heure (verrou atomique, jamais relâché avant 1 h)
  const secours = await demanderSecours(mails, { ...o, base, maintenant }).catch((e) => `secours Claude raté (${e.message})`);
  return { out: null, raison: `${raison} ; ${secours}` };
}

/** @param {any[]} mails @param {{ consigne: string, base: any, maintenant: number, declencher?: () => Promise<string> }} o */
async function demanderSecours(mails, o) {
  if (!(await o.base.prendreVerrou(VERROU, SECOURS_MS, o.maintenant))) return 'secours Claude déjà demandé dans l’heure';
  const hs = mails.map(hMail);
  const demande = { le: new Date(o.maintenant).toISOString(), hs, texte: o.consigne + '\n\nMails :\n' + listeMails(mails, hMail), rendue: null, declenche: '' };
  await o.base.etatEcrire('tri-ia:demande', demande);
  const declencher = o.declencher || (async () => (await import('./_direct.js')).reveillerClaude(WORKFLOW_SECOURS));
  demande.declenche = await declencher().catch((e) => 'raté ' + e.message);
  await o.base.etatEcrire('tri-ia:demande', demande);
  console.log('tri secours Claude :', mails.length, 'mail(s),', demande.declenche);
  return `secours Claude demandé (${mails.length} mail${mails.length > 1 ? 's' : ''}, ${demande.declenche})`;
}

/** Op « tri-secours-liste » : consigne et mails à lire par le robot (rien si la demande est déjà rendue). @param {{ base?: any }} [o] */
export async function listeSecours(o = {}) {
  const base = o.base || await baseTri();
  const d = (await base.etats('tri-ia:')).demande;
  if (!d || d.rendue || !d.texte) return { mails: 0 };
  return { mails: (d.hs || []).length, texte: d.texte };
}

const TYPES = new Set(['action', 'info', 'pub']);
/**
 * Op « tri-secours-depot » : réponse de Claude ({ resultats: [{ id, type, question, limite, rdv }] }) gardée pour le tri.
 * Seuls les mails de la demande sont retenus ; le texte des mails est effacé de la demande.
 * @param {any} corps @param {{ base?: any, maintenant?: number }} [o]
 */
export async function deposerSecours(corps, o = {}) {
  const base = o.base || await baseTri();
  const maintenant = o.maintenant ?? Date.now();
  const st = await base.etats('tri-ia:');
  const d = st.demande;
  if (!d || !Array.isArray(d.hs)) return { ok: false, gardes: 0, message: 'aucune demande en cours' };
  const permis = new Set(d.hs);
  const avant = (st.depot && st.depot.resultats) || {};
  // les réponses de plus de 3 jours sont oubliées (le tri les a appliquées depuis longtemps)
  const resultats = Object.fromEntries(Object.entries(avant).filter(([, x]) => x && maintenant - Date.parse(x.le || 0) < 3 * 24 * H));
  let gardes = 0;
  for (const x of (corps && Array.isArray(corps.resultats) ? corps.resultats : [])) {
    const id = String((x && x.id) || '');
    if (!permis.has(id) || !TYPES.has(x.type)) continue;
    resultats[id] = { type: x.type, question: String(x.question || '').slice(0, 300), limite: /^\d{4}-\d{2}-\d{2}$/.test(String(x.limite || '')) ? x.limite : null, rdv: x.rdv && typeof x.rdv === 'object' ? x.rdv : null, le: new Date(maintenant).toISOString() };
    gardes++;
  }
  await base.etatEcrire('tri-ia:depot', { le: new Date(maintenant).toISOString(), resultats });
  await base.etatEcrire('tri-ia:demande', { ...d, texte: '', rendue: new Date(maintenant).toISOString(), gardes });
  return { ok: true, gardes, attendus: d.hs.length };
}

/**
 * Op robot (route existante /api/home, jeton GitHub déjà vérifié par api/_home_ops.js).
 * @param {string} op @param {any} req @param {{ base?: any, trier?: () => Promise<any> }} [o]
 */
export async function opSecours(op, req, o = {}) {
  if (op === 'tri-secours-liste') return listeSecours(o);
  const corps = (req.body && typeof req.body === 'object') ? req.body : {};
  const r = await deposerSecours(corps, o);
  if (!r.ok || !r.gardes) return r;
  // appliqué tout de suite par le tri (même code que Gemini) ; s'il tourne déjà, au passage suivant
  const trier = o.trier || (async () => (await import('./_tri.js')).trierMails({ force: true }));
  const t = await trier().catch((e) => ({ fait: false, raison: e.message }));
  return { ...r, tri: (t && (t.resume || t.raison)) || '' };
}

/** Plus ancien mail pas encore lu par l'IA (null = tout est lu). @param {any[]} nouveaux @param {any} c réponse de lireMails */
export function plusAncienNonLu(nouveaux, c) {
  if (!nouveaux.length) return null;
  if (!c || !c.out) return nouveaux[0].receivedDateTime;
  if (c.jusqua) { const k = nouveaux.findIndex((m) => m.receivedDateTime > c.jusqua); return k > -1 ? nouveaux[k].receivedDateTime : null; }
  return null;
}
/** Note « tri:retard » (lu par la vue « jour », api/_coeur/api.js) seulement s'il change. @param {any} etat L.etat du tri @param {string | null} depuis */
/** @param {any} etat @param {string | null} depuis @param {any} [base] */
export async function noterRetard(etat, depuis, base) {
  if ((etat.retardDepuis || null) === (depuis || null)) return;
  await (base || await baseTri()).etatEcrire('tri:retard', { depuis: depuis || null, maj: new Date().toISOString() });
  etat.retardDepuis = depuis || null;
}
/** Ligne « À savoir » : mails pas lus par le tri depuis plus d'1 h. @param {{ depuis?: string | null } | null} retard @param {number} [maintenant] */
export function alerteRetard(retard, maintenant = Date.now()) {
  const t = retard && retard.depuis ? Date.parse(retard.depuis) : NaN;
  if (Number.isNaN(t) || maintenant - t <= RETARD_MS) return null;
  return { texte: `Mails pas encore lus depuis ${heureParis(t, maintenant)} : la lecture reprend seule.` };
}
