// /api/voix — voix directe dans Mon QG (Gemini Live, offre gratuite de Google).
// POST {action:'token'}            -> jeton à usage unique (30 min) + réglages de la conversation vocale.
// POST {action:'outil', name, args} -> exécute une action Mon QG (mêmes actions que le connecteur Claude).
// Protégé par le mot de passe de l'appli. La clé Google (GEMINI_API_KEY) ne quitte jamais le serveur.
import { guard, send, readBody, notionErrorMessage } from './_lib.js';
import { TOOLS } from './mcp.js';

export const VOICE_MODEL = 'models/gemini-3.8-live';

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

function instructions() {
  const now = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'full', timeStyle: 'short' }).format(new Date());
  return [
    "Tu es l'assistant personnel de Franck, dans son appli Mon QG. Tu parles français, à l'oral.",
    `Nous sommes le ${now} (heure de Paris).`,
    'Réponds en 1 à 3 phrases courtes, simples, chaleureuses, sans jargon, sans liste. Une seule question à la fois.',
    "Pour ses tâches, projets, journal, bilan et relances, utilise toujours les actions Mon QG au lieu de deviner. Dates au format AAAA-MM-JJ.",
    "Une tâche se range dans une case : 1 Tout de suite, 2 Important pas pressé, 3 Vite fait, 4 Peut attendre ; et un domaine : Personnel, Immobilier, Professionnel, Formation. Choisis-les toi-même.",
    "Quand Franck dit qu'une chose est faite, coche-la (fait). Ne supprime jamais rien, n'envoie jamais de mail.",
    "Pour les mails, l'agenda Outlook et les documents, dis-lui que Claude s'en occupe et qu'il peut le lui demander dans l'appli Claude.",
    "Après une action, confirme en une phrase."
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
      newSessionExpireTime: new Date(now + 2 * 60000).toISOString(),
      liveConnectConstraints: { model: VOICE_MODEL }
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
      const token = await makeToken();
      return send(res, 200, {
        token,
        model: VOICE_MODEL,
        instructions: instructions(),
        tools: TOOLS.map((t) => ({ name: t.name, description: t.description, parameters: toGemini(t.inputSchema) }))
      });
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
