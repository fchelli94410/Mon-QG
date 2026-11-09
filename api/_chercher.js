// Recherche d'un document dans TOUTES les sources de Franck en un seul appel (09/11, décision de Franck).
// Règle : aucun document ne se demande à Franck sans ce résultat, source par source.
// Mon QG fouille lui-même OneDrive, Outlook (mails + pièces jointes) et Notion (tâches, relances, journal, pages).
// Gmail et Google Drive ne sont pas reliés au serveur : le résultat le dit, Claude doit les fouiller avec ses connecteurs.
import { notion, withRetry } from './_lib.js';
import { jetonServeur } from './_tri.js';

const G = 'https://graph.microsoft.com/v1.0';
const net = (s) => String(s || '').replace(/['"]/g, ' ').replace(/\s+/g, ' ').trim();

async function graph(at, url, headers = {}) {
  const r = await fetch(G + url, { headers: { Authorization: 'Bearer ' + at, ...headers } });
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error('accès refusé'), { reconnect: true });
  if (!r.ok) throw new Error('Microsoft a répondu ' + r.status);
  return r.json();
}

async function oneDrive(at, q) {
  const d = await graph(at, `/me/drive/root/search(q='${encodeURIComponent(net(q))}')?$top=25&$select=name,webUrl,parentReference,file,lastModifiedDateTime`);
  return (d.value || []).filter((x) => x.file).map((x) => ({ nom: x.name, dossier: ((x.parentReference && x.parentReference.path) || '').replace(/^\/drive\/root:\/?/, ''), lien: x.webUrl, modifie: (x.lastModifiedDateTime || '').slice(0, 10) }));
}

async function outlook(at, q) {
  const d = await graph(at, `/me/messages?$search=${encodeURIComponent('"' + net(q) + '"')}&$top=15&$select=subject,from,receivedDateTime,hasAttachments,webLink`);
  return (d.value || []).map((m) => ({ sujet: m.subject, de: m.from && m.from.emailAddress && (m.from.emailAddress.name || m.from.emailAddress.address), date: (m.receivedDateTime || '').slice(0, 10), pj: !!m.hasAttachments, lien: m.webLink }));
}

async function notionCherche(q) {
  const d = await withRetry(() => notion('search', 'POST', { query: net(q), page_size: 15 }));
  return (d.results || []).map((p) => {
    const props = p.properties || {};
    const t = Object.values(props).find((v) => v && v.type === 'title');
    const titre = t ? (t.title || []).map((x) => x.plain_text).join('') : ((p.title || []).map((x) => x.plain_text).join('') || '(sans titre)');
    return { titre, lien: p.url, modifie: (p.last_edited_time || '').slice(0, 10) };
  });
}

// requetes : 1 à 4 formulations (ex. ["facture eau ACCM", "ACCM", "Saur"]) — chaque source est fouillée avec chacune
export async function chercherDocument(requetes) {
  const qs = [...new Set((Array.isArray(requetes) ? requetes : [requetes]).map(net).filter(Boolean))].slice(0, 4);
  if (!qs.length) throw new Error('Donne au moins un mot à chercher.');
  const at = await jetonServeur('Mail.ReadWrite Files.ReadWrite offline_access').catch(() => null);
  const fouille = async (nom, fn) => {
    const vus = new Set(), res = [];
    const erreurs = [];
    for (const q of qs) {
      try { for (const x of await fn(q)) { const k = x.lien || JSON.stringify(x); if (!vus.has(k)) { vus.add(k); res.push(x); } } } catch (e) { erreurs.push(`${q} : ${e.message}`); }
    }
    return { source: nom, cherche: qs, trouve: res.length, resultats: res.slice(0, 20), ...(erreurs.length ? { erreur: erreurs.join(' ; ') } : {}) };
  };
  const [od, ol, no] = await Promise.all([
    at ? fouille('OneDrive', (q) => oneDrive(at, q)) : { source: 'OneDrive', erreur: 'connexion Outlook/OneDrive à refaire dans Mon QG', trouve: null },
    at ? fouille('Outlook (mails et pièces jointes)', (q) => outlook(at, q)) : { source: 'Outlook', erreur: 'connexion à refaire', trouve: null },
    fouille('Notion (tâches, relances, journal, pages)', notionCherche)
  ]);
  const sources = [od, ol, no];
  return {
    cherche: qs,
    sources,
    a_fouiller_aussi_par_claude: ['Gmail (connecteur Gmail)', 'Google Drive (connecteur Google Drive)'],
    consigne: "Montre à Franck une ligne par source (y compris Gmail et Google Drive fouillés avec tes connecteurs). Si une source est en erreur ou pas fouillée, tu n'as PAS le droit de lui demander le document. Ne demande que s'il est introuvable partout ET indispensable."
  };
}
