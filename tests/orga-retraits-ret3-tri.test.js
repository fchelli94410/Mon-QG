// RET3 (C91), G2 de la relecture : le tri des mails reconnaît la réponse à une attente QUI A une copie Notion comme à une attente
// née dans le cœur, que la copie vers Notion soit gardée (temps 1, réglage par défaut) ou coupée (temps 2). Parcours de bout en bout :
// mail envoyé, réponse dans le même fil, lecture par l'IA, attente fermée dans le cœur ; copie Notion « Répondu » seulement si la
// copie est gardée. La liste des attentes vient du cœur : la base Notion « Relances » n'est jamais relue.
// Faux Notion (tests/faux.js), fausse base (PostgREST simulé en mémoire), faux Outlook, fausse IA : aucune vraie donnée, aucun réseau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerMonde, installer, ajouterRelance, page, LISTE, RELANCES } from './faux.js';

const BASE = 'https://faux.supabase.local';
process.env.SUPABASE_URL = BASE;
process.env.SUPABASE_SERVICE_KEY = 'cle-' + 'inventee';
process.env.NOTION_TOKEN = 'x';
process.env.NOTION_DATA_SOURCE_ID = LISTE;
process.env.NOTION_RELANCES_ID = RELANCES;
process.env.GEMINI_API_KEY = 'g';

const C = await import('../api/_coeur/copieNotion.js');
const { suivreEnvois } = await import('../api/_tri_envois.js');

// ---------- PostgREST simulé ----------
let T = /** @type {Record<string, any[]>} */ ({});
let seq = 0;
const json = (x, status = 200) => new Response(x === undefined ? '' : JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
function garde(r, k, v) {
  const i = v.indexOf('.'); const op = v.slice(0, i), val = v.slice(i + 1);
  const x = r[k.split('->>')[0]];
  if (op === 'eq') return x != null && String(x) === val;
  if (op === 'in') return val.replace(/^\(|\)$/g, '').split(',').map((s) => s.replace(/^"|"$/g, '')).includes(String(x));
  if (op === 'gte') return x != null && String(x) >= val;
  if (op === 'lt') return x != null && String(x) < val;
  if (op === 'like') return String(x || '').startsWith(val.replace(/\*$/, ''));
  if (op === 'is') return val === 'null' ? x == null : true;
  return true;
}
const RESERVE = new Set(['select', 'order', 'offset', 'limit', 'on_conflict']);
function rest(url, o) {
  const u = new URL(url); const table = u.pathname.replace('/rest/v1/', '');
  if (table.startsWith('rpc/')) return json(null);
  const lignes = T[table] || (T[table] = []);
  const filtres = [...u.searchParams].filter(([k]) => !RESERVE.has(k));
  const choisies = () => lignes.filter((r) => filtres.every(([k, v]) => garde(r, k, v)));
  const m = (o.method || 'GET').toUpperCase();
  if (m === 'GET') { const off = Number(u.searchParams.get('offset') || 0), lim = Number(u.searchParams.get('limit') || 1000); return json(structuredClone(choisies().slice(off, off + lim))); }
  if (m === 'POST') {
    const out = [];
    for (const l of JSON.parse(o.body)) {
      const deja = u.searchParams.get('on_conflict') === 'cle' ? lignes.find((x) => x.cle === l.cle) : null;
      if (deja) { Object.assign(deja, l); out.push(deja); continue; }
      if (table === 'qg_etat' && lignes.some((x) => x.cle === l.cle)) return json({ code: '23505', details: 'Key (cle)=(' + l.cle + ') already exists.' }, 409);
      const n = { id: 'id-' + (++seq), version: 1, cree_le: new Date().toISOString(), ...l }; lignes.push(n); out.push(n);
    }
    return json(structuredClone(out), 201);
  }
  if (m === 'PATCH') { const l = choisies(); for (const r of l) Object.assign(r, JSON.parse(o.body)); return json(structuredClone(l)); }
  if (m === 'DELETE') { T[table] = lignes.filter((r) => !choisies().includes(r)); return json(undefined, 204); }
  return json({}, 400);
}

// ---------- Outlook et IA simulés ----------
const MAINTENANT = Date.now();
const iso = (ms) => new Date(ms).toISOString().replace('.000', '');
const ENVOYES = [
  { id: 'e1', subject: 'Devis de la toiture', sentDateTime: iso(MAINTENANT - 5 * 864e5), conversationId: 'fil-1', toRecipients: [{ emailAddress: { name: 'Paul', address: 'paul@toiture-exemple.fr' } }], bodyPreview: 'merci de m’envoyer le devis' },
  { id: 'e2', subject: 'Acte de vente', sentDateTime: iso(MAINTENANT - 5 * 864e5), conversationId: 'fil-2', toRecipients: [{ emailAddress: { name: 'Marie', address: 'marie@notaire-exemple.fr' } }], bodyPreview: 'merci de m’envoyer l’acte' }
];
const RECUS = [
  { id: 'r1', subject: 'RE: Devis de la toiture', receivedDateTime: iso(MAINTENANT - 3600e3), conversationId: 'fil-1', internetMessageId: '<r1@exemple>', from: { emailAddress: { name: 'Paul', address: 'paul@toiture-exemple.fr' } }, bodyPreview: 'Voici le devis demandé.', webLink: 'https://outlook.exemple/r1' },
  { id: 'r2', subject: 'RE: Acte de vente', receivedDateTime: iso(MAINTENANT - 3600e3), conversationId: 'fil-2', internetMessageId: '<r2@exemple>', from: { emailAddress: { name: 'Marie', address: 'marie@notaire-exemple.fr' } }, bodyPreview: 'Voici l’acte signé.', webLink: 'https://outlook.exemple/r2' }
];
function graph(url) {
  const u = decodeURIComponent(url);
  if (u.includes('/me/mailFolders/sentitems/messages') && u.includes('sentDateTime desc')) return json({ value: ENVOYES });
  if (u.includes('/me/mailFolders/sentitems/messages') && u.includes('conversationId eq')) { const c = /conversationId eq '([^']+)'/.exec(u)[1]; return json({ value: ENVOYES.filter((e) => e.conversationId === c) }); }
  if (u.includes('/me/messages?') && u.includes('receivedDateTime ge')) return json({ value: RECUS });
  return json({ value: [] });
}

function monde(copie) {
  const M = creerMonde();
  installer(M);
  const notionFetch = global.fetch;
  global.fetch = /** @type {any} */ (async (url, o = {}) => {
    const s = String(url);
    if (s.startsWith(BASE)) return rest(s, o);
    if (s.includes('generativelanguage')) return json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ genre: 'reponse', certitude: 99 }) }] } }] });
    if (s.startsWith('https://graph.microsoft.com/')) return graph(s);
    return notionFetch(url, o);
  });
  C.imposerCopie(copie); C.imposerLecture(true);
  const nid = ajouterRelance(M, { dossier: 'Devis toiture inventé', contact: 'Paul (Toitures Exemple)', envoye_le: iso(MAINTENANT - 5 * 864e5).slice(0, 10), statut: 'En attente', notes: 'cid:fil-1' });
  const commun = { statut: 'ouverte', genre: 'attente', envoye_le: iso(MAINTENANT - 5 * 864e5).slice(0, 10), prochaine: '2099-01-01', nb_relances: 0, version: 1, cree_le: iso(MAINTENANT - 5 * 864e5) };
  T = {
    qg_relances: [
      { id: 'rc-notion', ...commun, objet: 'Devis toiture inventé', contact: 'Paul (Toitures Exemple)', notion_id: nid, conversation_id: 'fil-1', destinataires: ['paul@toiture-exemple.fr'], elements: [{ libelle: 'devis', mots: ['devis'], type: 'document', etat: 'ouvert' }] },
      { id: 'rc-coeur', ...commun, objet: 'Acte de vente inventé', contact: 'Marie (Notaire Exemple)', notion_id: null, conversation_id: 'fil-2', destinataires: ['marie@notaire-exemple.fr'], elements: [{ libelle: 'acte', mots: ['acte'], type: 'document', etat: 'ouvert' }] }
    ],
    qg_etat: [{ cle: 'fiches:import', valeur: { le: 'x', importees: 0 } }, { cle: 'idees:import', valeur: { le: 'x', importees: 0 } }]
  };
  return { M, nid };
}
const silence = async (fn) => { const w = console.warn, l = console.log; console.warn = () => {}; console.log = () => {}; try { return await fn(); } finally { console.warn = w; console.log = l; } };
const lectureRelances = (M) => M.appels.filter((a) => a.url.includes('/data_sources/' + RELANCES));

for (const copie of [true, false]) {
  test(`G2 (RET3) : réponse reconnue pour l’attente avec copie Notion ET pour celle née dans le cœur — copie ${copie ? 'gardée (temps 1)' : 'coupée (temps 2)'}`, async () => {
    const { M, nid } = monde(copie);
    try {
      const r = await silence(() => suivreEnvois('AT', /** @type {any} */ ({ envoisJusqua: iso(MAINTENANT), envoisIds: [] }), [], MAINTENANT));
      const statut = (id) => T.qg_relances.find((x) => x.id === id).statut;
      assert.equal(statut('rc-notion'), 'fermee', 'attente avec copie Notion : réponse reconnue, fermée dans le cœur ' + JSON.stringify(r));
      assert.equal(statut('rc-coeur'), 'fermee', 'attente née dans le cœur : réponse reconnue');
      assert.deepEqual(lectureRelances(M).map((a) => a.method + ' ' + a.url), [], 'la base Notion Relances n’est jamais relue (liste lue dans le cœur)');
      const notion = page(M, nid).properties.Statut.select.name;
      if (copie) assert.equal(notion, 'Répondu', 'copie gardée : la compta voit « Répondu » dans Notion');
      else {
        assert.equal(notion, 'En attente', 'copie coupée : Notion n’est plus touché');
        assert.deepEqual(M.appels.filter((a) => a.url.startsWith('https://api.notion.com/') && (a.url.includes(nid.replace(/-/g, '')) || a.url.includes(nid))), [], 'aucun appel sur la fiche Notion');
      }
    } finally { C.imposerCopie(null); C.imposerLecture(null); }
  });
}
