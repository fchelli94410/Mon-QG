// Coffre des accès des robots LMNP (09/11, demande de Franck : saisir ses identifiants dans l'appli, sans GitHub ni .bat).
// Les mots de passe sont chiffrés (AES-256-GCM, clé dérivée d'un secret du serveur) et gardés dans une ligne du Journal Notion.
// L'appli ne les relit jamais : seuls les robots GitHub de Franck (jeton GitHub vérifié) les reçoivent.
import crypto from 'node:crypto';
import { notion, withRetry, DEFAULT_JOURNAL } from './_lib.js';
import { LMNP as CONFIG_LMNP } from './_config.js';

const NOM = 'Coffre LMNP (robots)';
const journalDs = () => (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim();
const cle = () => crypto.createHash('sha256').update('mon-qg-coffre-lmnp-v1|' + (process.env.MICROSOFT_CLIENT_SECRET || '') + '|' + (process.env.APP_PASSWORD || '')).digest();
export const SITES = {
  ohm: 'OHM Énergie', orange: 'Orange', redsfr: 'RED by SFR', cleerz: 'Cleerz', airbnb: 'Airbnb', abritel: 'Abritel',
  etcgestion: 'ETC Gestion (syndic)', axa: 'AXA'
};
const BIENS = ['Tous', ...CONFIG_LMNP.biens.filter((b) => b.type === 'bien').map((b) => b.nomCourt)]; // config/lmnp.json // « Tous » = un seul compte pour plusieurs biens

function chiffre(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', cle(), iv);
  const data = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
}
function dechiffre(b64) {
  try {
    const b = Buffer.from(b64, 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', cle(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
  } catch { return null; }
}
const morceaux = (s) => { const out = []; for (let i = 0; i < s.length; i += 1900) out.push({ type: 'text', text: { content: s.slice(i, i + 1900) } }); return out; };

async function ligne() {
  const d = await notion(`data_sources/${journalDs()}/query`, 'POST', { page_size: 1, filter: { and: [{ property: 'Type', select: { equals: 'Tâche auto' } }, { property: 'Titre', title: { equals: NOM } }] } });
  let row = (d.results || [])[0];
  if (!row) row = await notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: journalDs() }, properties: { Titre: { title: [{ text: { content: NOM } }] }, Type: { select: { name: 'Tâche auto' } }, 'Résumé': { rich_text: [{ text: { content: 'Accès chiffrés des robots LMNP (ne pas modifier).' } }] } } });
  const kids = await notion(`blocks/${row.id}/children?page_size=20`);
  const bloc = (kids.results || []).find((b) => b.type === 'code');
  const texte = bloc ? (bloc.code.rich_text || []).map((t) => t.plain_text || (t.text && t.text.content) || '').join('') : '';
  const coffre = texte ? dechiffre(texte) : {};
  // 04/12 (audit LMNP-M12) : un coffre qui ne se déchiffre plus (clé du serveur changée, bloc abîmé) n'est JAMAIS pris pour un coffre
  // vide : sinon le prochain enregistrement effacerait tous les accès des robots. Erreur bloquante, rien n'est écrit.
  return { rowId: row.id, blocId: bloc && bloc.id, coffre: coffre || {}, illisible: !coffre };
}

// Ce que l'appli peut afficher : sites, biens, identifiants masqués (jamais les mots de passe)
const ILLISIBLE = 'Coffre des accès illisible (clé du serveur changée ou bloc abîmé) : rien n\'est enregistré, pour ne pas effacer les accès existants.';
export async function resumeCoffre() {
  const { coffre, illisible } = await ligne();
  if (illisible) return { erreur: ILLISIBLE, catalogue: CONFIG_LMNP.robots.ecran, sites: [] };
  return { catalogue: CONFIG_LMNP.robots.ecran, sites: Object.entries(SITES).map(([id, nom]) => ({ id, nom, comptes: (coffre[id] || []).map((c) => ({ bien: c.bien, identifiant: String(c.identifiant).replace(/^(.{3}).*(.{3})$/, '$1…$2'), le: c.le })) })) };
}

// Enregistre (ou remplace) les comptes d'un site ; un mot de passe vide garde l'ancien
export async function enregistrerCoffre(site, comptes) {
  if (!SITES[site]) return { erreur: 'site inconnu' };
  const L = await ligne();
  if (L.illisible) return { erreur: ILLISIBLE };
  const anciens = L.coffre[site] || [];
  const propres = [];
  for (const c of comptes || []) {
    const bien = String(c.bien || '').trim(); const id = String(c.identifiant || '').trim(); let mdp = String(c.motdepasse || '');
    if (!BIENS.includes(bien)) continue;
    if (!id) { const garde = anciens.find((a) => a.bien === bien); if (garde) propres.push(garde); continue; } // champ laissé vide : on garde l'ancien compte
    if (!mdp) mdp = (anciens.find((a) => a.bien === bien && a.identifiant === id) || {}).motdepasse || '';
    if (!mdp) continue; // identifiant pré-rempli sans mot de passe : bien ignoré
    // D482 : « saisi » = instant où ce mot de passe a été tapé (gardé si le champ est resté vide) : un refus d'avant ne bloque plus
    const avant = anciens.find((a) => a.bien === bien && a.identifiant === id) || {}, maintenant = new Date().toISOString();
    propres.push({ bien, identifiant: id, motdepasse: mdp, le: maintenant.slice(0, 10), saisi: c.motdepasse ? maintenant : avant.saisi || avant.le });
  }
  L.coffre[site] = propres;
  const code = { rich_text: morceaux(chiffre(L.coffre)), language: 'plain text' };
  if (L.blocId) await withRetry(() => notion(`blocks/${L.blocId}`, 'PATCH', { code }));
  else await withRetry(() => notion(`blocks/${L.rowId}/children`, 'PATCH', { children: [{ object: 'block', type: 'code', code }] }));
  return { ok: true, comptes: propres.length };
}

// Pour les robots seulement (appel vérifié par jeton GitHub)
export async function comptesPourRobot(site) {
  const { coffre, illisible } = await ligne();
  if (illisible) return { erreur: ILLISIBLE, comptes: [] };
  return { comptes: (coffre[site] || []).map(({ bien, identifiant, motdepasse, saisi, le }) => ({ bien, identifiant, motdepasse, saisi: saisi || le || '' })) };
}
