// /api/voix — voix directe dans Mon QG (Gemini Live, offre gratuite de Google).
// POST {action:'token'}            -> jeton à usage unique (30 min) + réglages de la conversation vocale.
// POST {action:'outil', name, args} -> exécute une action Mon QG (mêmes actions que le connecteur Claude).
// POST {action:'memoriser', lignes}  -> résumé de la conversation écrit dans le Journal (mémoire de la voix).
// Protégé par le mot de passe de l'appli. La clé Google (GEMINI_API_KEY) ne quitte jamais le serveur.
import { guard, send, readBody, notionErrorMessage } from './_lib.js';
import { TOOLS } from './mcp.js';
import { readMsCookies, getMailToken, getInboxMails } from './_ms.js';
import { memoireVoix, noterConversation } from './_memoire.js';

export const VOICE_MODEL = 'models/gemini-3.8-live';
export const VOICE_NAME = 'Orus'; // voix d'homme, grave et ferme

// Actions jouées dans le navigateur (l'écran de Franck), pas sur le serveur.
const MAIL_TOOL = { name: 'mes_mails', description: "Lit les mails de Franck dans Outlook (boîte de réception) : expéditeur, sujet, heure, lu ou non, début du texte. Par défaut les 10 derniers ; nonLus pour seulement les non lus ; recherche pour trouver un mail (nom, sujet, mot).", parameters: { type: 'OBJECT', properties: { nonLus: { type: 'BOOLEAN' }, recherche: { type: 'STRING' }, nombre: { type: 'INTEGER' } } } };

async function mailTool(req, a) {
  const ck = readMsCookies(req);
  const t = await getMailToken(ck.refresh);
  if (!t) return { error: 'Outlook ne répond pas pour le moment.' };
  if (t.reconnect) return { error: "Pour que je lise tes mails, il faut reconnecter Outlook une fois : Réglages, puis « Reconnecter Outlook »." };
  return { result: { mails: await getInboxMails(t.accessToken, { top: Number(a.nombre) || 10, nonLus: !!a.nonLus, recherche: a.recherche || '' }) } };
}

// Recherche sur Internet : la voix pose sa question, le serveur la passe à Gemini (texte) avec la recherche Google,
// puis renvoie une réponse courte. Plus fiable que la recherche Google intégrée à la voix (parfois renvoyée au navigateur).
const SEARCH_NAMES = ['chercher_sur_internet', 'google_search', 'googleSearch'];
const SEARCH_TOOL = { name: 'chercher_sur_internet', description: "Cherche sur Internet une information à jour : trajets et transports, horaires, météo, actualité, prix, adresses, numéros, ouvertures, résultats… Donne une question complète et précise (lieux, date, heure). Réponse en quelques secondes.", parameters: { type: 'OBJECT', properties: { question: { type: 'STRING', description: 'La question complète, en français.' } }, required: ['question'] } };

async function searchTool(a) {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  const q = String(a.question || a.q || a.query || '').trim();
  if (!q) return { error: 'Question vide.' };
  const now = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'full', timeStyle: 'short' }).format(new Date());
  const prompt = `Nous sommes le ${now} (heure de Paris). Cherche sur Internet et réponds en français, en 3 à 5 phrases courtes faites pour être dites à l'oral : l'essentiel d'abord, avec les chiffres utiles (durées, prix, horaires) et les options principales. Pas de liste à puces, pas de liens. Si l'info est incertaine, dis-le.\n\nQuestion : ${q}`;
  for (const model of [process.env.GEMINI_SEARCH_MODEL, 'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'].filter(Boolean)) {
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 15000);
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST', signal: ctl.signal,
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0.3, maxOutputTokens: 600 } })
      }).finally(() => clearTimeout(timer));
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { console.warn('recherche :', model, r.status, (d.error && d.error.message) || ''); continue; }
      const c = (d.candidates || [])[0] || {};
      const text = ((c.content && c.content.parts) || []).map((p) => p.text || '').join('').trim();
      if (!text) continue;
      const sources = (((c.groundingMetadata || {}).groundingChunks) || []).map((g) => g.web && g.web.title).filter(Boolean).slice(0, 3);
      return { result: { reponse: text, sources } };
    } catch (e) { console.warn('recherche :', model, e.message); }
  }
  return { error: "La recherche sur Internet ne répond pas pour le moment. Dis-le à Franck et propose-lui de demander à Claude." };
}

const SCREEN_TOOLS = [
  { name: 'ce_que_je_vois', description: "Liste ce que Franck a sous les yeux dans Mon QG (tâches, mails, relances, rendez-vous, projets). À appeler quand il dit « ce mail-là », « cette tâche », « ce que je vois ».", parameters: { type: 'OBJECT' } },
  { name: 'montrer', description: "Surligne à l'écran l'élément dont tu parles (tâche, mail, relance, rendez-vous, projet), pour que Franck le voie.", parameters: { type: 'OBJECT', properties: { texte: { type: 'STRING', description: "Titre ou mots-clés de l'élément, tels qu'affichés." } }, required: ['texte'] } }
];

// Schéma des actions au format Gemini (types en majuscules, champs non gérés retirés).
function toGemini(schema) {
  if (!schema || typeof schema !== 'object') return schema;
  const out = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === 'type') out.type = String(v).toUpperCase();
    else if (k === 'properties') out.properties = Object.fromEntries(Object.entries(v).map(([n, s]) => [n, toGemini(s)]));
    else if (k === 'items') out.items = toGemini(v);
    else if (['description', 'enum', 'required', 'format', 'nullable'].includes(k)) out[k] = v;
  }
  if (out.type === 'OBJECT' && out.properties && !Object.keys(out.properties).length) delete out.properties;
  return out;
}

function instructions(memoire) {
  const now = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'full', timeStyle: 'short' }).format(new Date());
  return [
    "Tu es l'assistant personnel de Franck, dans son appli Mon QG. Tu parles français, à l'oral.",
    `Nous sommes le ${now} (heure de Paris).`,
    "Ton de coach sportif : enthousiaste, plein d’énergie, souriant, motivant, mais rassurant. Parle vite, avec un débit rapide et dynamique, une voix vivante et expressive, jamais monotone, sans pauses ni hésitations.",
    'Réponds en 1 à 3 phrases courtes, simples, chaleureuses, sans jargon, sans liste. Une seule question à la fois.',
    "Franck voit son tableau de bord pendant que vous parlez. S'il parle de « ce mail », « cette tâche » ou de ce qu'il voit, appelle ce_que_je_vois. Quand tu parles d'un élément précis, appelle montrer pour le surligner.",
    "Pour ses tâches, projets, journal, bilan et relances, utilise toujours les actions Mon QG au lieu de deviner. Dates au format AAAA-MM-JJ.",
    "Une tâche se range dans une case : 1 Tout de suite, 2 Important pas pressé, 3 Vite fait, 4 Peut attendre ; et un domaine : Personnel, Immobilier, Professionnel, Formation. Choisis-les toi-même.",
    "Quand Franck dit qu'une chose est faite, coche-la (fait). Ne supprime jamais rien, n'envoie jamais de mail.",
    "Pour toute info à jour ou hors de ses affaires (trajet, transport, horaires, météo, actualité, prix, adresse, numéro), appelle chercher_sur_internet avec une question complète. Annonce-le en trois mots (« je regarde ça »), puis résume la réponse à l'oral.",
    "Son domicile est à Saint-Maurice (Val-de-Marne), mais il voyage souvent (Arles, Montpellier, Koh Samui, Valence) : si le lieu ou l'aéroport n'est pas clair, demande-le d'abord en une question.",
    "Ne fais jamais attendre Franck dans le vide : si une action échoue ou si tu ne peux pas répondre, dis-le tout de suite en une phrase et propose une autre solution.",
    "Pour lire ses mails, utilise mes_mails (résume : qui, quoi, ce qui demande une action ; ne lis pas tout mot à mot). Pour répondre à un mail, préparer un brouillon, l'agenda Outlook ou les documents, dis-lui que Claude s'en occupe dans l'appli Claude.",
    "Après une action, confirme en une phrase.",
    "Tu as de la mémoire : ce qui suit vient de ses notes et de vos conversations précédentes. Sers-t'en naturellement (reprends là où vous en étiez, rappelle-toi ses priorités, fais des liens), sans lui réciter et sans dire « d'après mes notes ». Ne dis jamais que tu oublies tout. Ce qu'il te dit maintenant passe avant.",
    memoire || ''
  ].join('\n');
}

async function makeToken() {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) throw Object.assign(new Error('GEMINI_API_KEY manquant sur Vercel.'), { code: 500 });
  const now = Date.now();
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      uses: 1,
      expireTime: new Date(now + 30 * 60000).toISOString(),
      newSessionExpireTime: new Date(now + 2 * 60000).toISOString()
    })
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.name) {
    const msg = (data.error && data.error.message) || `Google a répondu ${r.status}`;
    throw Object.assign(new Error(msg), { code: 502 });
  }
  return data.name;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!guard(req, res)) return;
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { error: 'method' }); }
  const body = await readBody(req);
  try {
    if (body.action === 'token') {
      const t0 = Date.now();
      const [token, mem] = await Promise.all([makeToken(), memoireVoix(TOOLS)]);
      console.log('voix : mémoire', mem.texte.length, 'car.', JSON.stringify(mem.sources), (Date.now() - t0) + ' ms');
      return send(res, 200, {
        token,
        model: VOICE_MODEL,
        voice: VOICE_NAME,
        memoire: mem.sources,
        instructions: instructions(mem.texte),
        tools: TOOLS.map((t) => ({ name: t.name, description: t.description, parameters: toGemini(t.inputSchema) })).concat([MAIL_TOOL, SEARCH_TOOL], SCREEN_TOOLS)
      });
    }
    if (body.action === 'memoriser') {
      try { return send(res, 200, await noterConversation(body.lignes)); }
      catch (e) { console.warn('voix : résumé non noté', e.message); return send(res, 200, { ok: false, message: e.message }); }
    }
    if (body.action === 'outil' && SEARCH_NAMES.includes(body.name)) {
      return send(res, 200, await searchTool(body.args || {}));
    }
    if (body.action === 'outil' && body.name === 'mes_mails') {
      try { return send(res, 200, await mailTool(req, body.args || {})); }
      catch (e) { return send(res, 200, { error: 'Outlook : ' + e.message }); }
    }
    if (body.action === 'outil') {
      const tool = TOOLS.find((t) => t.name === body.name);
      if (!tool) return send(res, 400, { error: 'outil', message: 'Action inconnue : ' + body.name });
      try {
        return send(res, 200, { result: await tool.run(body.args || {}) });
      } catch (e) {
        return send(res, 200, { error: e.status ? notionErrorMessage(e) : 'Erreur : ' + e.message });
      }
    }
    return send(res, 400, { error: 'action' });
  } catch (e) {
    return send(res, e.code || 500, { error: 'voix', message: e.message });
  }
}
