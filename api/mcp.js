// /api/mcp — porte d'entrée de Mon QG pour l'appli Claude (connecteur personnalisé, protocole MCP).
// V2 : lecture (journée, projets, journal) + écriture sur les tâches (ajouter, modifier, cocher fait).
// Jamais de suppression : « fait » = case Archivé cochée.
// Accès protégé par une clé secrète (réglage Vercel MCP_KEY), passée dans l'adresse : /api/mcp?key=...
// 04/12 (bonne pratique 3.4, fichier trop gros) : ce fichier garde le protocole ; les aides sont dans _outils_aides.js
// et les outils, par famille, dans _outils_journee.js (jour, tâches), _outils_notes.js (journal, mails, pièces jointes,
// LMNP, mémoire) et _outils_dossiers.js (documents, compta, sujets, relances). Même ordre et même contenu qu'avant.
import { AsyncLocalStorage } from 'node:async_hooks';
import { config, notionErrorMessage, readBody, oauth, WWW_AUTH, RAPPEL, PROTOCOL, keyOk } from './_outils_aides.js';
import { OUTILS as JOURNEE } from './_outils_journee.js';
import { OUTILS as NOTES } from './_outils_notes.js';
import { OUTILS as DOSSIERS } from './_outils_dossiers.js';
import { renommerOutils, nomOutil } from './_outils_noms.js';
import { PRENOM } from './_config.js';
import { AVANT_COUPURE_MS } from './_lib.js';
export { CAT_TACHE, marquerTraite, parisDate } from './_outils_aides.js';

// ---------- Les outils ----------
export const TOOLS = renommerOutils([...JOURNEE, ...NOTES, ...DOSSIERS]); // DOS5 : « dossier » partout (api/_outils_noms.js)
// 18/12, étape 0 de docs/PLAN-RECONSTRUCTION.md (ordre de Franck) : plus aucun outil du connecteur n'écrit un chiffre
// ou une ligne compta. Les outils restent dans le code (appels internes, tests) mais ne sont plus annoncés ni appelables.
export const OUTILS_COMPTA_RETIRES = ['ajouter_charge_lmnp', 'ajouter_recette_lmnp', 'corriger_ligne_lmnp', 'maj_report_lmnp',
  'noter_chiffre', 'noter_bilan', 'noter_tva', 'decider_lmnp', 'decider_gestion'];
export const TOOLS_CONNECTEUR = TOOLS.filter((t) => !OUTILS_COMPTA_RETIRES.includes(t.name));
// Règle 13 du plan : les outils qui lisent les anciens chiffres compta les disent non prouvés, à chaque réponse.
export const OUTILS_COMPTA_LECTURE = ['verifier_compta', 'chiffres_compta', 'etat_lmnp', 'etat_gestion'];
export const AVERTISSEMENT_COMPTA = 'Anciens chiffres compta, NON prouvés : comptabilité en reconstruction depuis la banque (docs/PLAN-RECONSTRUCTION.md). Ne jamais les donner comme sûrs.';

// 18/11 : chrono de chaque outil dans les journaux Vercel (temps total + appels réseau par service), pour voir où part le temps
// chaque demande a son propre compteur (plusieurs discussions peuvent appeler en même temps la même instance)
const COMPTEUR = new AsyncLocalStorage();
if (typeof globalThis.fetch === 'function' && !(/** @type {any} */ (globalThis.fetch)).__chrono) {
  const f0 = globalThis.fetch;
  const f = async (u, o) => {
    const cpt = COMPTEUR.getStore();
    if (!cpt) return f0(u, o);
    const { RESEAU, LENTS } = cpt;
    const h = (String(u).match(/^https?:\/\/([^/]+)/) || [])[1] || '?';
    const t = Date.now();
    try { return await f0(u, o); } finally {
      const ms = Date.now() - t; const c = RESEAU.get(h) || [0, 0]; c[0]++; c[1] += ms; RESEAU.set(h, c);
      if (ms > 1000 && LENTS.length < 5) LENTS.push(nomCourt(h) + ' ' + ((o && o.method) || 'GET') + ' ' + String(u).replace(/^https?:\/\/[^/]+/, '').split('?')[0].replace(/[0-9a-f-]{32,36}/gi, '…').slice(0, 50) + ' ' + ms + ' ms');
    }
  };
  f.__chrono = true;
  globalThis.fetch = f;
}
const nomCourt = (h) => (h.includes('notion') ? 'notion' : h.includes('graph.microsoft') ? 'outlook' : h.includes('login.microsoft') ? 'jeton' : h.includes('supabase') ? 'memoire' : h);

// ---------- Protocole (JSON-RPC, sans session) ----------
const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

async function handle(msg) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return fail(msg && msg.id !== undefined ? msg.id : null, -32600, 'Requête invalide');
  const isNotif = msg.id === undefined || msg.id === null;
  if (isNotif) return null; // notifications (ex. initialized) : rien à répondre
  const { id, method, params = {} } = msg;
  if (method === 'initialize') {
    return ok(id, {
      protocolVersion: PROTOCOL,
      capabilities: { tools: {} },
      serverInfo: { name: 'mon-qg', title: 'Mon QG', version: '2.4.0' },
      // 18/11 : règle de forme mise ici aussi (lue même si Claude répond sans appeler un seul outil)
      // 08/12 : CLA1 (G55) le lien du mail ou du document ; RET4 (G52) un document rédigé reste dans la fiche du dossier, plus en brouillon
      instructions: `RÉPONSES À ${PRENOM.toUpperCase()} : 3 lignes au plus, mots de tous les jours, la réponse dès la 1re ligne, avec le lien du mail ou du document dont tu parles (pour un mail : lien_pc de memoire ou le champ mail de ma_journee, lien /api/home?op=ouvrirmail qui ouvre l'appli, jamais un lien Outlook web ; pour un document : son lien OneDrive) ; relis avant d'envoyer et raccourcis tant que ça dépasse ; jamais « tu as raison », « parfait », « compris » ; ne lui donne pas raison par défaut. Mon QG : dossiers, tâches, agenda, mails et mémoire de ${PRENOM}. Au début de chaque discussion, appelle lire_en_premier et applique ses 5 règles. Message venu d'une carte Mon QG (« 📌 titre », parfois « 🧵 fil-… ») : appelle mon_dossier avec 2 ou 3 mots forts du titre (fiche complète du dossier) ET memoire avec ces mêmes mots courts, jamais la phrase entière (et l'id discussion:fil-… s'il y en a un), puis dis où en est la tâche et la prochaine étape, ou fais ce que ${PRENOM} a écrit dessous. GARDER LA MÉMOIRE (rien n'est enregistré tout seul depuis l'appli Claude ; AVANT TA RÉPONSE FINALE de CHAQUE discussion, même courte ou vocale, appelle retenir) : dès que ${PRENOM} donne une info (date, nom, montant, adresse) ou que tu rédiges un document (bail, contrat, lettre), appelle aussitôt maj_dossier (l'info dans la fiche du dossier, le texte du document dans references) ET retenir, avant de répondre.`
    });
  }
  if (method === 'ping') return ok(id, {});
  if (method === 'tools/list') {
    return ok(id, { tools: TOOLS_CONNECTEUR.map(({ run, ...t }) => t) });
  }
  if (method === 'tools/call') {
    const nom = nomOutil(params.name);
    if (OUTILS_COMPTA_RETIRES.includes(nom)) return fail(id, -32602, 'Outil retiré : compta en reconstruction (docs/PLAN-RECONSTRUCTION.md), aucun chiffre compta écrit par le connecteur.');
    const tool = TOOLS_CONNECTEUR.find((t) => t.name === nom); // ancien nom (mes_projets) accepté 30 jours
    if (!tool) return fail(id, -32602, 'Outil inconnu : ' + params.name);
    // 18/11 : chrono de l'outil (temps total + appels réseau de CETTE demande) dans les journaux Vercel
    return COMPTEUR.run({ RESEAU: new Map(), LENTS: [] }, () => appeler(id, tool, params));
  }
  return fail(id, -32601, 'Méthode inconnue : ' + method);
}
// Retire les images (_images) d'un résultat (et de ses « lus ») pour les rendre en contenu image MCP ; 4 au plus.
export function sortirImages(raw) {
  const out = [];
  const prendre = (o) => { if (o && Array.isArray(o._images)) { out.push(...o._images); delete o._images; } };
  if (raw && typeof raw === 'object') { prendre(raw); (Array.isArray(raw.lus) ? raw.lus : []).forEach(prendre); }
  return out.slice(0, 4);
}
// C149 (15/12) : Vercel coupe à 60 s sans rien dire (vu à 10 h 53, mémoire lente) : à 55 s, réponse lisible et nom de l'outil au journal.
// L'outil n'est pas annulé : une écriture a pu se faire, Claude vérifie avant de recommencer.
export const TROP_LONG = 'Erreur : Mon QG a mis trop de temps à répondre. Si cet outil écrit quelque chose, vérifie d’abord si c’est fait avant de recommencer ; sinon réessaie une fois avec une demande plus précise.';
export async function appeler(id, tool, params, ms = AVANT_COUPURE_MS) {
  {
    const { RESEAU, LENTS } = COMPTEUR.getStore() || { RESEAU: new Map(), LENTS: [] };
    const t0 = Date.now();
    const chrono = (etat) => console.log('outil', tool.name, Date.now() - t0, 'ms', etat, '|', [...RESEAU].map(([h, [n, ms]]) => nomCourt(h) + ' ' + n + '× ' + ms + ' ms').join(', '), LENTS.length ? '| lents : ' + LENTS.join(' ; ') : '');
    let minuteur;
    const trop = new Promise((r) => { minuteur = setTimeout(() => r(TROP_LONG), ms); });
    try {
      const raw = await Promise.race([tool.run(params.arguments || {}), trop]);
      if (raw === TROP_LONG) { chrono('trop long'); return ok(id, { isError: true, content: [{ type: 'text', text: TROP_LONG }] }); }
      chrono('ok');
      // 03/12 : un scan mal lu par l'OCR rend aussi ses pages en images (_images) : Claude les lit lui-même (forfait, gratuit).
      const images = sortirImages(raw);
      const data = tool.name === 'lire_en_premier' ? raw : Object.assign(OUTILS_COMPTA_LECTURE.includes(tool.name) ? { avertissement_compta: AVERTISSEMENT_COMPTA } : {}, raw, { rappel: RAPPEL });
      return ok(id, { content: [{ type: 'text', text: JSON.stringify(data) }, ...images.map((im) => ({ type: 'image', data: im.data, mimeType: im.mimeType }))], structuredContent: data });
    } catch (e) {
      chrono('erreur');
      return ok(id, { isError: true, content: [{ type: 'text', text: e.status ? notionErrorMessage(e) : 'Erreur : ' + e.message }] });
    } finally { clearTimeout(minuteur); }
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const op = new URL(req.url, 'http://x').searchParams.get('op');
  if (op) return oauth(req, res, op);
  if (!keyOk(req)) { res.statusCode = 401; res.setHeader('WWW-Authenticate', WWW_AUTH); return res.end('Clé manquante ou incorrecte.'); }
  if (req.method !== 'POST') { res.statusCode = 405; res.setHeader('Allow', 'POST'); return res.end(); }
  if (!config().token) { res.statusCode = 500; return res.end('NOTION_TOKEN manquant sur Vercel.'); }
  const body = await readBody(req);
  const batch = Array.isArray(body);
  const out = (await Promise.all((batch ? body : [body]).map(handle))).filter(Boolean);
  if (!out.length) { res.statusCode = 202; return res.end(); }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(batch ? out : out[0]));
}
