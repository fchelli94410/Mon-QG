// /api/voix — voix directe dans Mon QG (Gemini Live, offre gratuite de Google).
// POST {action:'token'}            -> jeton à usage unique (30 min) + réglages de la conversation vocale.
// POST {action:'outil', name, args} -> exécute une action Mon QG (mêmes actions que le connecteur Claude).
// POST {action:'memoriser', lignes}  -> résumé de la conversation écrit dans le Journal (mémoire de la voix).
// Protégé par le mot de passe de l'appli. La clé Google (GEMINI_API_KEY) ne quitte jamais le serveur.
import crypto from 'node:crypto';
import { guard, send, readBody, notionErrorMessage, notion, withRetry } from './_lib.js';
import { TOOLS, parisDate } from './mcp.js';
import { readMsCookies, saveMsCookies, getMailToken, getInboxMails, searchMails, readMail, getDraftToken, createDraft, getMsToken, createMsEvent, getMsEventsAuto, getFilesToken, searchDocs, readDoc } from './_ms.js';
import { memoireVoix, noterConversation, APPREND_PAGE } from './_memoire.js';
import { demanderClaude, claudeDispo } from './_claude.js';

export const VOICE_MODEL = 'models/gemini-3.8-live';
export const VOICE_NAME = 'Orus'; // voix d'homme, grave et ferme

// Actions jouées dans le navigateur (l'écran de Franck), pas sur le serveur.
const MAIL_TOOL = { name: 'mes_mails', description: "Mails de Franck dans Outlook. Sans recherche : les 10 derniers de la boîte de réception (nonLus pour seulement les non lus). Avec recherche (nom de personne, société, sujet, mot) : cherche dans TOUTE la boîte, tous dossiers et toutes années, reçus et envoyés ; du/au (AAAA-MM-JJ) pour une période, ex. « en 2025 » = du 2025-01-01 au 2025-12-31.", parameters: { type: 'OBJECT', properties: { nonLus: { type: 'BOOLEAN' }, recherche: { type: 'STRING' }, du: { type: 'STRING' }, au: { type: 'STRING' }, nombre: { type: 'INTEGER' } } } };

async function mailTool(req, a) {
  const ck = readMsCookies(req);
  const t = await getMailToken(ck.refresh);
  if (!t) return { error: 'Outlook ne répond pas pour le moment.' };
  if (t.reconnect) return { error: "Pour que je lise tes mails, il faut reconnecter Outlook une fois : Réglages, puis « Reconnecter Outlook »." };
  if (a.recherche) {
    const mails = await searchMails(t.accessToken, { recherche: a.recherche, du: a.du || '', au: a.au || '', top: Number(a.nombre) || 15 });
    return { result: { mails, note: mails.length ? `${mails.length} mail(s) trouvé(s) dans toute la boîte.` : 'Aucun mail trouvé dans toute la boîte, même en essayant chaque mot du nom séparément.' } };
  }
  return { result: { mails: await getInboxMails(t.accessToken, { top: Number(a.nombre) || 10, nonLus: !!a.nonLus, recherche: '' }) } };
}

// Recherche sur Internet : la voix pose sa question, le serveur cherche avec Tavily (gratuit, sans compte :
// accès « keyless » limité en débit ; réglage Vercel TAVILY_API_KEY possible plus tard = 1 000 recherches/mois gratuites),
// puis la voix résume elle-même. La recherche Google intégrée à Gemini n'est pas gratuite sur la clé de Franck (quota 0).
const SEARCH_NAMES = ['chercher_sur_internet', 'google_search', 'googleSearch'];
const SEARCH_TOOL = { name: 'chercher_sur_internet', description: "Cherche sur Internet une information à jour : trajets et transports, horaires, météo, actualité, prix, adresses, numéros, ouvertures, résultats… Donne une requête précise (lieux, date). Renvoie une réponse courte et quelques résultats, à résumer à l'oral.", parameters: { type: 'OBJECT', properties: { question: { type: 'STRING', description: 'La recherche, précise, en français.' }, actualite: { type: 'BOOLEAN', description: "true pour l'actualité récente." } }, required: ['question'] } };

// Serper = les vrais résultats Google (réglage Vercel SERPER_API_KEY, 2 500 recherches offertes puis ≈ 1 $ les 1 000).
// Si la clé manque ou si le crédit est épuisé, on repasse tout seul sur Tavily gratuit et on prévient Franck.
async function serperSearch(q, actu) {
  const key = (process.env.SERPER_API_KEY || '').trim();
  if (!key) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch('https://google.serper.dev/' + (actu ? 'news' : 'search'), {
      method: 'POST', signal: ctl.signal, headers: { 'X-API-KEY': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q, gl: 'fr', hl: 'fr', num: 6 })
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { console.warn('serper :', r.status, JSON.stringify(d).slice(0, 200)); return { epuise: r.status === 400 || r.status === 401 || r.status === 402 || r.status === 403 }; }
    const site = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
    const box = d.answerBox ? (d.answerBox.answer || d.answerBox.snippet || '') : '';
    const kg = d.knowledgeGraph ? [d.knowledgeGraph.title, d.knowledgeGraph.description].filter(Boolean).join(' : ') : '';
    const list = (d.organic || d.news || []).slice(0, 5).map((x) => ({ titre: x.title, site: site(x.link), extrait: String(x.snippet || '').slice(0, 400), ...(x.date ? { date: x.date } : {}) }));
    return { result: { reponse: box || kg || null, resultats: list, source: 'Google', consigne: "Résume à l'oral en 2 à 4 phrases, l'essentiel d'abord, avec les chiffres utiles. Si les résultats ne répondent pas, dis-le." } };
  } catch (e) { console.warn('serper :', e.message); return null; } finally { clearTimeout(timer); }
}

async function searchTool(a) {
  const q = String(a.question || a.q || a.query || '').trim().slice(0, 380);
  if (!q) return { error: 'Question vide.' };
  const g = await serperSearch(q, !!a.actualite);
  if (g && g.result) return g;
  const prevenir = g && g.epuise ? "Avant de répondre, dis en une phrase à Franck que les recherches Google gratuites sont épuisées et que tu passes sur le moteur de secours. " : '';
  const t = await tavilySearch(q, a);
  if (prevenir && t.result) t.result.consigne = prevenir + t.result.consigne;
  return t;
}

async function tavilySearch(q, a) {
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
// Les outils de Claude : tout ce que Mon QG sait faire avec les accès de Franck (mails, agenda, documents, tâches…).
const enMinuscules = (sch) => {
  if (!sch || typeof sch !== 'object') return sch;
  const o = {};
  for (const [k, v] of Object.entries(sch)) {
    if (k === 'type') o.type = String(v).toLowerCase();
    else if (k === 'properties') o.properties = Object.fromEntries(Object.entries(v).map(([n, s]) => [n, enMinuscules(s)]));
    else if (k === 'items') o.items = enMinuscules(v);
    else o[k] = v;
  }
  if (o.type === 'object' && !o.properties) o.properties = {};
  return o;
};
const CLAUDE_MAILS = [
  { name: 'chercher_mails', description: "Cherche dans toute la boîte Outlook de Franck (reçus ET envoyés, tous dossiers) : un nom de personne, une société, un sujet, un mot. Période possible (du/au, AAAA-MM-JJ). Renvoie date, expéditeur, destinataires, copie, sujet, aperçu et id.", input_schema: { type: 'object', properties: { recherche: { type: 'string', description: 'Mots à chercher (nom, société, sujet…).' }, du: { type: 'string', description: 'AAAA-MM-JJ' }, au: { type: 'string', description: 'AAAA-MM-JJ' }, nombre: { type: 'integer', description: 'Nombre maximum (25 max).' } } } },
  { name: 'lire_mail', description: 'Lit le texte complet d\'un mail trouvé avec chercher_mails (donne son id).', input_schema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } }
];
// Notion : recherche dans les pages partagées avec la connexion « Mon QG », puis lecture du texte d'une page.
const CLAUDE_NOTION = [
  { name: 'chercher_notion', description: 'Cherche dans le Notion de Franck (pages, notes, fiches, bases) par mots-clés. Renvoie titre, id, lien et date de modification.', input_schema: { type: 'object', properties: { recherche: { type: 'string' } }, required: ['recherche'] } },
  { name: 'lire_notion', description: 'Lit le texte d\'une page Notion trouvée avec chercher_notion (donne son id).', input_schema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } }
];
const titreNotion = (p) => {
  const props = p.properties || {};
  for (const v of Object.values(props)) if (v && v.type === 'title') return (v.title || []).map((t) => t.plain_text).join('');
  return ((p.title || []).map((t) => t.plain_text).join('')) || '(sans titre)';
};
async function chercherNotion(q) {
  const d = await withRetry(() => notion('search', 'POST', { query: String(q || '').slice(0, 200), page_size: 10 }));
  return { pages: (d.results || []).map((p) => ({ titre: titreNotion(p), id: p.id, type: p.object, lien: p.url, modifie: p.last_edited_time })) };
}
async function lireNotion(id) {
  const lignes = [];
  let cursor, n = 0;
  do {
    const d = await withRetry(() => notion(`blocks/${id}/children?page_size=100${cursor ? '&start_cursor=' + cursor : ''}`));
    for (const b of d.results || []) {
      const c = b[b.type] || {};
      const t = (c.rich_text || c.text || []).map((x) => x.plain_text).join('');
      if (t) lignes.push((b.type.startsWith('heading') ? '# ' : b.type.includes('list') || b.type === 'to_do' ? '- ' : '') + t);
      else if (b.type === 'child_page') lignes.push('[sous-page] ' + (c.title || '') + ' (id ' + b.id + ')');
      else if (b.type === 'child_database') lignes.push('[base] ' + (c.title || '') + ' (id ' + b.id + ')');
    }
    cursor = d.has_more ? d.next_cursor : null;
  } while (cursor && ++n < 4);
  return { texte: lignes.join('\n').slice(0, 15000) };
}

// Mémoire de la voix (notes « Ce que Claude apprend », dernier bilan, conversations récentes, tâches du jour), gardée 10 min.
let MEMO = { at: 0, texte: '' };
async function memoireClaude() {
  if (Date.now() - MEMO.at < 10 * 60000) return MEMO.texte;
  try { const m = await memoireVoix(TOOLS); MEMO = { at: Date.now(), texte: m.texte }; } catch { /* sans mémoire */ }
  return MEMO.texte;
}

// Écrire : brouillon de mail (jamais envoyé) et « retenir » une chose sur Franck (sa mémoire, page Notion).
const CLAUDE_PLUS = [
  { name: 'brouillon_mail', description: "Prépare un brouillon dans Outlook (jamais envoyé : Franck l'envoie lui-même). Réponse à un mail : donne repondreA (id du mail trouvé avec chercher_mails) et texte. Nouveau mail : a (adresse), sujet, texte.", input_schema: { type: 'object', properties: { repondreA: { type: 'string' }, a: { type: 'string' }, sujet: { type: 'string' }, texte: { type: 'string' } }, required: ['texte'] } },
  { name: 'retenir', description: "Note pour toujours une chose utile apprise sur Franck (préférence, habitude, contact, décision) dans sa mémoire « Ce que Claude apprend de Franck ». Une phrase courte.", input_schema: { type: 'object', properties: { fait: { type: 'string' } }, required: ['fait'] } }
];
async function retenir(fait) {
  const t = String(fait || '').trim().slice(0, 500);
  if (!t) return { erreur: 'Rien à retenir.' };
  const jour = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short' }).format(new Date());
  await withRetry(() => notion(`blocks/${APPREND_PAGE}/children`, 'PATCH', { children: [{ object: 'block', type: 'bulleted_list_item', bulleted_list_item: { rich_text: [{ type: 'text', text: { content: `${jour} — ${t}` } }] } }] }));
  MEMO.at = 0; // la mémoire sera relue à la prochaine question
  return { retenu: true };
}

const CLAUDE_DEFS = [
  ...TOOLS.map((t) => ({ name: t.name, description: t.description, input_schema: enMinuscules(t.inputSchema) })),
  ...CLAUDE_MAILS,
  ...CLAUDE_NOTION,
  ...CLAUDE_PLUS,
  ...AGENDA_TOOLS.concat(DOC_TOOLS).map((t) => ({ name: t.name, description: t.description, input_schema: enMinuscules(t.parameters) }))
];
function outilsClaude(req) {
  const sansCookie = { setHeader() {}, getHeader() {} }; // la réponse part déjà au fil de l'eau : pas de nouveau cookie
  return {
    defs: CLAUDE_DEFS,
    run: async (nom, a) => {
      if (nom === 'chercher_mails' || nom === 'lire_mail') {
        const t = await getMailToken(readMsCookies(req).refresh);
        if (!t || t.reconnect) return { erreur: "Outlook n'est pas connecté sur cet appareil : Franck doit faire Réglages, puis « Reconnecter Outlook »." };
        return nom === 'lire_mail' ? readMail(t.accessToken, a.id) : { mails: await searchMails(t.accessToken, { recherche: a.recherche || '', du: a.du || '', au: a.au || '', top: Number(a.nombre) || 15 }) };
      }
      if (nom === 'chercher_notion') return chercherNotion(a.recherche);
      if (nom === 'lire_notion') return lireNotion(String(a.id || '').replace(/[^a-f0-9-]/gi, ''));
      if (nom === 'brouillon_mail') {
        const t = await getDraftToken(readMsCookies(req).refresh);
        const recon = { erreur: "Pour les brouillons, Franck doit reconnecter Outlook une fois : Réglages, puis « Reconnecter Outlook »." };
        if (!t || t.reconnect) return recon;
        const r = await createDraft(t.accessToken, a);
        return r.reconnect ? recon : r;
      }
      if (nom === 'retenir') return retenir(a.fait);
      if (AGENDA_TOOLS.some((t) => t.name === nom)) return agendaTool(req, sansCookie, nom, a);
      if (DOC_TOOLS.some((t) => t.name === nom)) return docTool(req, nom, a);
      const tool = TOOLS.find((t) => t.name === nom);
      if (!tool) return { erreur: 'Outil inconnu : ' + nom };
      return tool.run(a);
    }
  };
}

const CLAUDE_TOOL = { name: 'demander_a_claude', description: "Pose la question à Claude, l'IA la plus fiable de Franck (il a accès à ses mails, son agenda, ses documents, ses tâches et à Internet). À utiliser pour TOUTE vraie question : conseil, avis, décision, analyse, recherche, explication, rédaction, question subtile ou importante, et dès que tu n'es pas sûr à 100 %. Donne la question complète avec le contexte utile. N'annonce pas que tu demandes à Claude : appelle-le directement, en silence. Sa réponse t'arrive ensuite par morceaux, à lire mot pour mot.", parameters: { type: 'OBJECT', properties: { question: { type: 'STRING', description: 'La question complète de Franck, avec le contexte de la conversation.' } }, required: ['question'] } };

async function claudeTool(req, a) {
  const q = String(a.question || '').trim().slice(0, 4000);
  if (!q) return { error: 'Question vide.' };
  const off = "Claude ne répond pas pour le moment. Dis-le à Franck en une phrase et propose de reposer la question.";
  if (!claudeDispo()) return { error: off };
  try {
    const reponse = await demanderClaude(q, null, null, outilsClaude(req), await memoireClaude());
    return reponse ? { result: { reponse_de_claude: reponse, consigne: "Lis cette réponse de Claude à Franck, fidèlement, sans la raccourcir ni la changer." } } : { error: off };
  } catch (e) {
    console.warn('claude :', e.status || '', e.message);
    return { error: off };
  }
}

const SCREEN_TOOLS = [
  { name: 'terminer', description: "Ferme la conversation vocale (comme le bouton Terminer). À appeler quand Franck veut arrêter de parler : « c'est terminé », « on a fini », « au revoir », « à plus », « merci c'est bon », « stop », « tu peux couper ». Dis d'abord une formule d'au revoir très courte, puis appelle terminer. ATTENTION : « c'est terminé » ou « c'est fait » à propos d'une tâche veut dire cocher la tâche, pas fermer la conversation ; en cas de doute, demande.", parameters: { type: 'OBJECT', properties: {} } },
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
    "BILAN DU SOIR : quand Franck veut faire son bilan (« bilan », « faire mon bilan »), c'est Claude qui le mène. Appelle tout de suite demander_a_claude, sans rien dire avant, avec « [Bilan] » suivi de ce que Franck a dit. Ensuite, PENDANT TOUT LE BILAN, transmets CHACUNE de ses réponses à demander_a_claude en commençant par « [Bilan] » et en recopiant ses mots, et lis la réponse de Claude mot pour mot. Ne pose aucune question toi-même et n'écris rien toi-même dans le journal pendant le bilan : Claude s'en occupe.",
    "Une tâche se range dans une case : 1 Tout de suite, 2 Important pas pressé, 3 Vite fait, 4 Peut attendre ; et un domaine : Personnel, Immobilier, Professionnel, Formation. Choisis-les toi-même.",
    "Quand Franck dit qu'une chose est faite, coche-la (fait). Ne supprime jamais rien, n'envoie jamais de mail.",
    "TRÈS IMPORTANT : tu es la voix ; le cerveau, c'est Claude. Pour toute vraie question (conseil, avis, décision, analyse, explication, rédaction, recherche, tout ce qui est subtil ou important, ou si tu n'es pas sûr), appelle directement demander_a_claude, sans annoncer que tu demandes à Claude (ni « je demande à Claude », ni « je transmets »), avec la question complète et le contexte utile, et lis ensuite sa réponse fidèlement, sans la résumer. Toi-même, tu ne gères que les actions sur ses données : tâches, agenda, journal, relances, lire les mails, ce qui est à l'écran. Tu ne donnes JAMAIS ton avis ni tes propres connaissances : tout le reste passe par Claude. Pour rédiger un mail : lis d'abord le mail concerné avec mes_mails, puis donne-le à Claude dans la question.",
    "Si Claude ne répond pas, dis-le en une phrase et propose de reposer la question ; ne réponds pas à sa place.",
    "Recherches simples sur Internet (météo, horaire, adresse, numéro, ouverture, prix, actualité, durée approximative d'un trajet) : appelle toi-même chercher_sur_internet avec une requête précise, annonce-le en trois mots (« je regarde ça »), puis résume la réponse à l'oral. Dès qu'il faut juger, comparer ou conseiller (meilleure solution pour rentrer de Roissy, quel choix faire…), passe par demander_a_claude.",
    "Son domicile est à Saint-Maurice (Val-de-Marne), mais il voyage souvent (Arles, Montpellier, Koh Samui, Valence) : si le lieu ou l'aéroport n'est pas clair, demande-le d'abord en une question.",
    "Ne fais jamais attendre Franck dans le vide : si une action échoue ou si tu ne peux pas répondre, dis-le tout de suite en une phrase et propose une autre solution.",
    "Mails : mes_mails SANS recherche seulement pour lire ses derniers mails ou ses non lus (résume : qui, quoi, ce qui demande une action). Pour CHERCHER quoi que ce soit dans ses mails (une personne, un sujet, un mail ancien, une année), dans ses documents OneDrive ou dans Notion : appelle directement demander_a_claude, sans l'annoncer, avec la demande exacte (Claude cherche dans toute la boîte, tous dossiers, toutes années, et sait corriger un nom mal entendu). Tu n'utilises mes_mails avec recherche et mes_documents que si Claude n'est pas joignable. Pour l'agenda Outlook : mon_agenda pour voir ses rendez-vous, ajouter_rdv_outlook pour en créer un (répète titre, jour et heure, crée après son « oui » ; pas d'invités : s'il veut inviter quelqu'un, passe par Claude). Pour répondre à un mail ou préparer un brouillon : passe par demander_a_claude.",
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
    // essai depuis le PC (banc de mesure) : même réponse de Claude que dans l'appli
    if (b.action === 'claude_flux') {
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      try { await demanderClaude(String(b.question || '').slice(0, 4000), b.fil, (t) => res.write(JSON.stringify({ t }) + '\n'), outilsClaude(req), await memoireClaude()); return res.end(JSON.stringify({ fin: true }) + '\n'); }
      catch (e) { return res.end(JSON.stringify({ erreur: (e.status || '') + ' ' + e.message }) + '\n'); }
    }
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
      MEMO = { at: Date.now(), texte: mem.texte }; // Claude s'en servira aussi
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
      // Claude (API, depuis ce serveur) -> navigateur, morceau par morceau : une ligne JSON {t} par bout de texte.
      const q = String(body.question || '').trim().slice(0, 4000);
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.statusCode = 200;
      if (!q || !claudeDispo()) return res.end(JSON.stringify({ erreur: 'injoignable' }) + '\n');
      try {
        await demanderClaude(q, body.fil, (t) => res.write(JSON.stringify({ t }) + '\n'), outilsClaude(req), await memoireClaude());
        return res.end(JSON.stringify({ fin: true }) + '\n');
      } catch (e) {
        console.warn('claude :', e.status || '', e.message);
        return res.end(JSON.stringify({ erreur: 'injoignable' }) + '\n');
      }
    }
    if (body.action === 'outil' && body.name === 'demander_a_claude') {
      return send(res, 200, await claudeTool(req, body.args || {}));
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
