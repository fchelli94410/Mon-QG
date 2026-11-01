// /api/voix — voix directe dans Mon QG (Gemini Live, offre gratuite de Google).
// POST {action:'token'}            -> jeton à usage unique (30 min) + réglages de la conversation vocale.
// POST {action:'outil', name, args} -> exécute une action Mon QG (mêmes actions que le connecteur Claude).
// POST {action:'memoriser', lignes}  -> résumé de la conversation écrit dans le Journal (mémoire de la voix).
// Protégé par le mot de passe de l'appli. La clé Google (GEMINI_API_KEY) ne quitte jamais le serveur.
import crypto from 'node:crypto';
import { guard, send, readBody, notionErrorMessage, notion, withRetry } from './_lib.js';
import { TOOLS, parisDate } from './mcp.js';
import { readMsCookies, saveMsCookies, getMailToken, getInboxMails, getMsToken, createMsEvent, getMsEventsAuto, getFilesToken, searchDocs, readDoc } from './_ms.js';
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

// Recherche sur Internet : la voix pose sa question, le serveur cherche avec Tavily (gratuit, sans compte :
// accès « keyless » limité en débit ; réglage Vercel TAVILY_API_KEY possible plus tard = 1 000 recherches/mois gratuites),
// puis la voix résume elle-même. La recherche Google intégrée à Gemini n'est pas gratuite sur la clé de Franck (quota 0).
const SEARCH_NAMES = ['chercher_sur_internet', 'google_search', 'googleSearch'];
const SEARCH_TOOL = { name: 'chercher_sur_internet', description: "Cherche sur Internet une information à jour : trajets et transports, horaires, météo, actualité, prix, adresses, numéros, ouvertures, résultats… Donne une requête précise (lieux, date). Renvoie une réponse courte et quelques résultats, à résumer à l'oral.", parameters: { type: 'OBJECT', properties: { question: { type: 'STRING', description: 'La recherche, précise, en français.' }, actualite: { type: 'BOOLEAN', description: "true pour l'actualité récente." } }, required: ['question'] } };

async function searchTool(a) {
  const q = String(a.question || a.q || a.query || '').trim().slice(0, 380);
  if (!q) return { error: 'Question vide.' };
  const key = (process.env.TAVILY_API_KEY || '').trim();
  const headers = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = 'Bearer ' + key; else headers['X-Tavily-Access-Mode'] = 'keyless';
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch('https://api.tavily.com/search', {
      method: 'POST', signal: ctl.signal, headers,
      body: JSON.stringify({ query: q, search_depth: 'basic', include_answer: 'basic', max_results: 5, topic: a.actualite ? 'news' : 'general' })
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.warn('recherche :', r.status, JSON.stringify(d).slice(0, 300));
      return { error: "La recherche sur Internet est saturée pour le moment. Dis-le à Franck en une phrase et propose-lui de demander à Claude." };
    }
    const resultats = (d.results || []).slice(0, 4).map((x) => ({ titre: x.title, site: (() => { try { return new URL(x.url).hostname.replace(/^www\./, ''); } catch { return ''; } })(), extrait: String(x.content || '').replace(/\s+/g, ' ').slice(0, 450) }));
    return { result: { reponse: d.answer || null, resultats, consigne: "Résume à l'oral en 2 à 4 phrases, l'essentiel d'abord, avec les chiffres utiles. Si les résultats ne répondent pas, dis-le." } };
  } catch (e) {
    console.warn('recherche :', e.message);
    return { error: "La recherche sur Internet ne répond pas. Dis-le à Franck en une phrase et propose-lui de demander à Claude." };
  } finally { clearTimeout(timer); }
}

// Agenda Outlook : lire et ajouter des rendez-vous (jamais d'invités : une invitation part toute seule, c'est un envoi).
const AGENDA_TOOLS = [
  { name: 'mon_agenda', description: "Rendez-vous de l'agenda Outlook de Franck sur une période (par défaut : aujourd'hui et les 6 jours suivants). Pour savoir s'il est libre avant de placer un rendez-vous.", parameters: { type: 'OBJECT', properties: { du: { type: 'STRING', description: 'AAAA-MM-JJ' }, au: { type: 'STRING', description: 'AAAA-MM-JJ (inclus)' } } } },
  { name: 'ajouter_rdv_outlook', description: "Crée un rendez-vous dans l'agenda Outlook de Franck (sans invité). Heure de Paris. Avant de créer, répète-lui en une phrase le titre, le jour et l'heure ; crée seulement après son accord.", parameters: { type: 'OBJECT', properties: { titre: { type: 'STRING' }, debut: { type: 'STRING', description: 'AAAA-MM-JJTHH:MM (heure de Paris), ou AAAA-MM-JJ pour toute la journée.' }, fin: { type: 'STRING', description: 'AAAA-MM-JJTHH:MM ; par défaut 1 h après le début.' }, lieu: { type: 'STRING' } }, required: ['titre', 'debut'] } }
];
// Documents OneDrive (second cerveau) : chercher (nom + contenu) puis lire un document texte.
const DOC_TOOLS = [
  { name: 'mes_documents', description: "Cherche dans les documents OneDrive de Franck (son second cerveau : contrats, factures, notes, dossiers de ses biens et sociétés). Cherche dans les noms ET le contenu ; renvoie nom, dossier, date et un extrait. Cite le nom du document quand tu réponds.", parameters: { type: 'OBJECT', properties: { recherche: { type: 'STRING', description: 'Mots-clés précis (nom, sujet, bien, société, année).' } }, required: ['recherche'] } },
  { name: 'lire_document', description: "Lit en entier un document texte trouvé avec mes_documents (lisible_en_entier = true : notes .md, .txt, .csv). Donne son id.", parameters: { type: 'OBJECT', properties: { id: { type: 'STRING' } }, required: ['id'] } }
];

const RECONNECT = "Il faut reconnecter Outlook une fois pour me donner ce droit : Réglages, puis « Reconnecter Outlook », et accepte. Dis-le à Franck simplement.";
const dayParis = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

async function agendaTool(req, res, name, a) {
  const ck = readMsCookies(req);
  if (!ck.refresh && !ck.access) return { error: "Outlook n'est pas connecté sur cet appareil. " + RECONNECT };
  if (name === 'mon_agenda') {
    const du = /^\d{4}-\d{2}-\d{2}$/.test(a.du || '') ? a.du : dayParis(new Date());
    let au = /^\d{4}-\d{2}-\d{2}$/.test(a.au || '') ? a.au : null;
    if (!au) { const d = new Date(du + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 6); au = d.toISOString().slice(0, 10); }
    const fin = new Date(au + 'T12:00:00Z'); fin.setUTCDate(fin.getUTCDate() + 1);
    const r = await getMsEventsAuto(ck.access, ck.refresh, parisDate(du + 'T00:00'), parisDate(fin.toISOString().slice(0, 10) + 'T00:00'));
    if (r.tokens) saveMsCookies(res, r.tokens);
    if (r.expired) return { error: RECONNECT };
    if (r.error) return { error: 'Outlook : ' + r.error };
    const fmt = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    return { result: { du, au, rendez_vous: r.events.map((e) => ({ titre: e.title, debut: String(e.date.start).length <= 10 ? e.date.start + ' (journée)' : fmt.format(new Date(e.date.start)), fin: e.date.end && String(e.date.end).length > 10 ? fmt.format(new Date(e.date.end)) : null })) } };
  }
  // ajouter_rdv_outlook
  const titre = String(a.titre || '').trim().slice(0, 300);
  if (!titre) return { error: 'Il faut un titre.' };
  const start = parisDate(a.debut);
  const ev = { title: a.lieu ? `${titre} — ${String(a.lieu).slice(0, 120)}` : titre, start, end: a.fin ? parisDate(a.fin) : null, invites: [] };
  let r = ck.access ? await createMsEvent(ck.access, ev) : { expired: true };
  if (r.expired && ck.refresh) {
    const t = await getMsToken(ck.refresh);
    if (t && !t.invalid) { saveMsCookies(res, t); r = await createMsEvent(t.accessToken, ev); }
  }
  if (r.expired || r.forbidden) return { error: RECONNECT };
  if (r.error) return { error: 'Outlook : ' + r.error };
  return { result: { cree: true, titre: ev.title, debut: start, fin: ev.end } };
}

async function docTool(req, name, a) {
  const ck = readMsCookies(req);
  const t = await getFilesToken(ck.refresh);
  if (!t) return { error: 'OneDrive ne répond pas pour le moment.' };
  if (t.reconnect) return { error: RECONNECT };
  const r = name === 'mes_documents' ? await searchDocs(t.accessToken, a.recherche || '') : await readDoc(t.accessToken, a.id || '');
  if (r.reconnect) return { error: RECONNECT };
  return { result: r };
}

// ---------- Pont vers Claude (Claude Code sur le PC de Franck, avec son abonnement) ----------
// Le programme « pont » du PC (dossier MonQG-Pont) ouvre un tunnel Cloudflare et inscrit son adresse
// dans une page Notion technique ; la voix lui envoie les vraies questions, Claude répond, la voix lit.
const PONT_PAGE = (process.env.NOTION_PONT_PAGE || '40b5061e-c9b2-8111-baeb-e1a059bd9fef').trim();
const PONT_TITLE = 'Pont Claude (technique, ne pas modifier)';
const pontKey = () => (process.env.PONT_KEY || '').trim();
function pontKeyOk(req) {
  const want = pontKey();
  const got = String(req.headers['x-pont-key'] || '');
  if (want.length < 20) return false;
  const a = crypto.createHash('sha256').update(got).digest();
  const b = crypto.createHash('sha256').update(want).digest();
  return crypto.timingSafeEqual(a, b);
}
let PONT = { at: 0, url: null, seen: 0 };
async function pontUrl() {
  if (Date.now() - PONT.at < 20000) return PONT;
  const p = await withRetry(() => notion('pages/' + PONT_PAGE));
  const t = ((p.properties && (p.properties.title || p.properties.Titre)) || {}).title || [];
  const s = t.map((x) => x.plain_text || '').join('');
  const m = s.match(/\|\s*(https:\/\/[a-z0-9.-]+\.trycloudflare\.com)\s*\|\s*(\S+)/i);
  PONT = { at: Date.now(), url: m ? m[1] : null, seen: m ? Date.parse(m[2]) || 0 : 0 };
  return PONT;
}
async function pontEnregistrer(url) {
  if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(String(url || ''))) throw Object.assign(new Error('Adresse refusée.'), { code: 400 });
  await withRetry(() => notion('pages/' + PONT_PAGE, 'PATCH', { properties: { title: { title: [{ text: { content: `${PONT_TITLE} | ${url} | ${new Date().toISOString()}` } }] } } }));
  PONT = { at: Date.now(), url, seen: Date.now() };
}
const CLAUDE_TOOL = { name: 'demander_a_claude', description: "Pose la question à Claude, l'IA la plus fiable de Franck, qui tourne sur son PC avec ses outils (Internet, Notion, Outlook, OneDrive) et sa mémoire. À utiliser pour TOUTE vraie question : conseil, avis, décision, analyse, recherche, explication, rédaction, question subtile ou importante, et dès que tu n'es pas sûr à 100 %. Donne la question complète avec le contexte utile. Dis seulement « je demande à Claude » avant d’'appeler. Sa réponse t'arrive ensuite par morceaux, à lire mot pour mot.", parameters: { type: 'OBJECT', properties: { question: { type: 'STRING', description: 'La question complète de Franck, avec le contexte de la conversation.' } }, required: ['question'] } };

async function claudeTool(a) {
  const q = String(a.question || '').trim().slice(0, 4000);
  if (!q) return { error: 'Question vide.' };
  let p;
  try { p = await pontUrl(); } catch { p = { url: null }; }
  const off = "Claude n'est pas joignable : le PC de Franck est éteint ou le pont n'est pas lancé. Dis-le en une phrase, puis réponds toi-même au mieux en précisant que ce n'est pas Claude.";
  if (!p.url || Date.now() - p.seen > 15 * 60000) return { error: off };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 55000);
  try {
    const r = await fetch(p.url + '/ask', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', 'x-pont-key': pontKey() }, body: JSON.stringify({ question: q }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.reponse) { PONT.at = 0; return { error: d.error ? 'Claude : ' + d.error : off }; }
    return { result: { reponse_de_claude: d.reponse, consigne: "Lis cette réponse de Claude à Franck, fidèlement, sans la raccourcir ni la changer." } };
  } catch (e) {
    PONT.at = 0;
    return { error: e.name === 'AbortError' ? "Claude met trop de temps à répondre. Dis-le à Franck et propose de reposer la question." : off };
  } finally { clearTimeout(timer); }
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
    'Réponds en 1 à 3 phrases courtes, simples, chaleureuses, sans jargon, sans liste (sauf quand tu lis une réponse de Claude : là, lis-la en entier). Une seule question à la fois.',
    "Franck voit son tableau de bord pendant que vous parlez. S'il parle de « ce mail », « cette tâche » ou de ce qu'il voit, appelle ce_que_je_vois. Quand tu parles d'un élément précis, appelle montrer pour le surligner.",
    "Pour ses tâches, projets, journal, bilan et relances, utilise toujours les actions Mon QG au lieu de deviner. Dates au format AAAA-MM-JJ.",
    "Une tâche se range dans une case : 1 Tout de suite, 2 Important pas pressé, 3 Vite fait, 4 Peut attendre ; et un domaine : Personnel, Immobilier, Professionnel, Formation. Choisis-les toi-même.",
    "Quand Franck dit qu'une chose est faite, coche-la (fait). Ne supprime jamais rien, n'envoie jamais de mail.",
    "TRÈS IMPORTANT : tu es la voix ; le cerveau, c'est Claude. Pour toute vraie question (conseil, avis, décision, analyse, explication, rédaction, recherche, tout ce qui est subtil ou important, ou si tu n'es pas sûr), dis seulement « je demande à Claude » puis appelle demander_a_claude avec la question complète et le contexte utile, et lis ensuite sa réponse fidèlement, sans la résumer. Toi-même, tu ne gères que le rapide : tâches, agenda, journal, relances, lire les mails, ce qui est à l'écran.",
    "Si Claude n'est pas joignable, dis-le en une phrase, puis réponds au mieux en précisant que ce n'est pas Claude.",
    "Pour toute info à jour ou hors de ses affaires (trajet, transport, horaires, météo, actualité, prix, adresse, numéro), passe par demander_a_claude ; seulement si Claude n'est pas joignable, appelle chercher_sur_internet avec une recherche précise. Annonce-le en trois mots (« je regarde ça »), puis résume la réponse à l'oral.",
    "Son domicile est à Saint-Maurice (Val-de-Marne), mais il voyage souvent (Arles, Montpellier, Koh Samui, Valence) : si le lieu ou l'aéroport n'est pas clair, demande-le d'abord en une question.",
    "Ne fais jamais attendre Franck dans le vide : si une action échoue ou si tu ne peux pas répondre, dis-le tout de suite en une phrase et propose une autre solution.",
    "Pour lire ses mails, utilise mes_mails (résume : qui, quoi, ce qui demande une action ; ne lis pas tout mot à mot). Pour l'agenda Outlook : mon_agenda pour voir ses rendez-vous, ajouter_rdv_outlook pour en créer un (répète titre, jour et heure, crée après son « oui » ; pas d'invités : s'il veut inviter quelqu'un, dis que Claude prépare l'invitation). Pour ses documents (contrats, factures, notes, dossiers), mes_documents puis lire_document ; cite le nom du document. Pour répondre à un mail ou préparer un brouillon, dis-lui que Claude s'en occupe dans l'appli Claude.",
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
  // Le pont du PC s'inscrit avec sa propre clé (pas de mot de passe de l'appli).
  if (req.method === 'POST' && req.headers['x-pont-key']) {
    if (!pontKeyOk(req)) return send(res, 401, { error: 'cle' });
    const b = await readBody(req);
    if (b.action !== 'pont_enregistrer') return send(res, 400, { error: 'action' });
    try { await pontEnregistrer(b.url); return send(res, 200, { ok: true }); }
    catch (e) { return send(res, e.code || 500, { error: e.message }); }
  }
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
        tools: TOOLS.map((t) => ({ name: t.name, description: t.description, parameters: toGemini(t.inputSchema) })).concat([CLAUDE_TOOL, MAIL_TOOL, SEARCH_TOOL], AGENDA_TOOLS, DOC_TOOLS, SCREEN_TOOLS)
      });
    }
    if (body.action === 'memoriser') {
      try { return send(res, 200, await noterConversation(body.lignes)); }
      catch (e) { console.warn('voix : résumé non noté', e.message); return send(res, 200, { ok: false, message: e.message }); }
    }
    if (body.action === 'claude_flux') {
      // Relais au fil de l'eau : Claude (PC) -> navigateur, morceau par morceau.
      const q = String(body.question || '').trim().slice(0, 4000);
      let p; try { p = await pontUrl(); } catch { p = { url: null }; }
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      if (!q || !p.url || Date.now() - p.seen > 15 * 60000) { res.statusCode = 200; return res.end(JSON.stringify({ erreur: 'injoignable' }) + '\n'); }
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 58000);
      try {
        const r = await fetch(p.url + '/flux', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', 'x-pont-key': pontKey() }, body: JSON.stringify({ question: q }) });
        if (!r.ok || !r.body) { PONT.at = 0; res.statusCode = 200; return res.end(JSON.stringify({ erreur: 'injoignable' }) + '\n'); }
        res.statusCode = 200;
        const reader = r.body.getReader();
        for (;;) { const { done, value } = await reader.read(); if (done) break; res.write(Buffer.from(value)); }
        return res.end();
      } catch (e) {
        PONT.at = 0;
        return res.end(JSON.stringify({ erreur: e.name === 'AbortError' ? 'trop long' : 'injoignable' }) + '\n');
      } finally { clearTimeout(timer); }
    }
    if (body.action === 'outil' && body.name === 'demander_a_claude') {
      return send(res, 200, await claudeTool(body.args || {}));
    }
    if (body.action === 'pont_etat') {
      try { const p = await pontUrl(); return send(res, 200, { joignable: !!p.url && Date.now() - p.seen < 15 * 60000, vu: p.seen ? new Date(p.seen).toISOString() : null }); }
      catch (e) { return send(res, 200, { joignable: false, message: e.message }); }
    }
    if (body.action === 'outil' && SEARCH_NAMES.includes(body.name)) {
      return send(res, 200, await searchTool(body.args || {}));
    }
    if (body.action === 'outil' && AGENDA_TOOLS.some((t) => t.name === body.name)) {
      try { return send(res, 200, await agendaTool(req, res, body.name, body.args || {})); }
      catch (e) { return send(res, 200, { error: 'Agenda : ' + e.message }); }
    }
    if (body.action === 'outil' && DOC_TOOLS.some((t) => t.name === body.name)) {
      try { return send(res, 200, await docTool(req, body.name, body.args || {})); }
      catch (e) { return send(res, 200, { error: 'OneDrive : ' + e.message }); }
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
