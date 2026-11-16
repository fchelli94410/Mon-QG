// 16/11 (flux Mails, étape 1 ; 22 h 15 : la boîte de réception se range vite, l'appli garde la liste)
// - « Plus tard » (glissé à gauche) : le mail devient une tâche (drapeau + catégorie « Tâche Mon QG ») ;
//   l'id du mail est noté dans la colonne « Id Outlook » de la tâche ; cocher la tâche dans l'appli passe le mail « terminé ».
// - « Retirer » : la ligne sort de la liste Mails ; le mail reste rangé dans Outlook. Rien n'est jamais supprimé.
import { notion, withRetry } from './_lib.js';
import crypto from 'node:crypto';

// 16/11 23 h : clé courte d'un mail (12 caractères) pour relier « pièce jointe rangée » (Journal) et la ligne du journal des mails
export const cleCourte = (id) => crypto.createHash('sha1').update(String(id || '')).digest('hex').slice(0, 12);
// « Question » de la ligne Journal « Pièces jointes enregistrées » : une ligne « clé|chemin » par fichier
export const liensVersTexte = (liens) => (liens || []).map((l) => cleCourte(l.mid) + '|' + l.chemin).join('\n').slice(0, 1990);
export function texteVersLiens(t, carte = {}) {
  for (const l of String(t || '').split('\n')) { const k = l.indexOf('|'); if (k === 12) { const c = l.slice(0, 12); if (!carte[c]) carte[c] = l.slice(13); } }
  return carte;
}

export const CAT_TACHE = 'Tâche Mon QG';
export const CAT_RETIRE = 'Retiré Mon QG'; // plus posée depuis le 16/11 22 h 15 ; retirée des mails qui deviennent une tâche
const G = 'https://graph.microsoft.com/v1.0/me/messages/';
const MARQUE_ID = /^[A-Za-z0-9_=+\/-]{20,}$/; // id Outlook (jamais un texte libre)

const entetes = (at) => ({ Authorization: `Bearer ${at}`, 'Content-Type': 'application/json', Prefer: 'IdType="ImmutableId"' });

// catégories actuelles du mail + celle à ajouter (Outlook remplace toute la liste à chaque écriture)
export function avecCategorie(actuelles, cat, sans = []) {
  const l = (actuelles || []).filter((c) => c !== cat && !sans.includes(c));
  return [...l, cat];
}

async function categories(at, id) {
  const r = await fetch(G + encodeURIComponent(id) + '?$select=categories', { headers: entetes(at) });
  if (!r.ok) throw new Error('Outlook ' + r.status);
  return (await r.json()).categories || [];
}

async function patch(at, id, corps) {
  const r = await fetch(G + encodeURIComponent(id), { method: 'PATCH', headers: entetes(at), body: JSON.stringify(corps) });
  if (!r.ok) throw new Error('Outlook ' + r.status);
}

// 16/11 22 h 30 : notification « Infos mails » effacée par Franck = catégorie « Vu Mon QG » + lu ; le mail reste là où il est rangé
export const CAT_VU = 'Vu Mon QG';
export async function effacerNotif(at, id) {
  const cats = await categories(at, id);
  await patch(at, id, { isRead: true, categories: avecCategorie(cats, CAT_VU) });
}

// ---------- 16/11 23 h (décision de Franck) : un mail n'est jamais une action ; mail à traiter = TÂCHE ----------
// Le tri crée la tâche (titre = l'action à faire, colonne « Id Outlook » = le mail) ; le mail garde son drapeau
// (il reste dans la boîte de réception). La tâche se coche toute seule quand Franck a répondu (Envoyés) ou a mis
// le drapeau « terminé » dans Outlook ; le mail passe alors « terminé » et part se ranger.
const dayParis = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const liste = () => (process.env.NOTION_DATA_SOURCE_ID || '53bab60e-ece1-4f9e-b5fd-c5f0b4957d0f').trim();
const txtProp = (p) => ((p && (p.title || p.rich_text)) || []).map((t) => t.plain_text || (t.text && t.text.content) || '').join('').trim();
export function titreTacheMail(action, de, sujet) {
  const qui = String(de || '').replace(/<.*$/, '').replace(/["']/g, '').trim().split(/\s+/).slice(0, 2).join(' ');
  const quoi = String(action || '').trim() || ('Traiter le mail « ' + String(sujet || '').replace(/^\s*((re|tr|fw|fwd)\s*:\s*)+/i, '').trim() + ' »');
  return (quoi.replace(/[.\s]+$/, '') + (qui && !quoi.toLowerCase().includes(qui.toLowerCase().split(' ')[0]) ? ' (' + qui + ')' : '')).slice(0, 68);
}
export async function tacheDuMail(m, action) {
  const ds = liste();
  const deja = await withRetry(() => notion(`data_sources/${ds}/query`, 'POST', { page_size: 1, filter: { and: [{ property: 'Id Outlook', rich_text: { equals: String(m.id).slice(0, 1900) } }, { property: 'Archivé', checkbox: { equals: false } }] } })).catch(() => ({ results: [] }));
  if ((deja.results || []).length) return { deja: true, id: deja.results[0].id };
  const de = ((m.from || {}).emailAddress || {});
  const props = {
    'Élément': { title: [{ text: { content: titreTacheMail(action, de.name || de.address, m.subject) } }] },
    Type: { select: { name: 'Tâche' } },
    Date: { date: { start: dayParis(new Date()) } },
    'Id Outlook': { rich_text: [{ text: { content: String(m.id).slice(0, 1900) } }] },
    'Détail': { rich_text: [{ text: { content: ('Mail de ' + (de.name || de.address || '') + ' : « ' + String(m.subject || '') + ' »').slice(0, 200) } }] }
  };
  const page = await withRetry(() => notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: ds }, properties: props }));
  return { id: page.id };
}
// Tâches « mail » encore ouvertes : cochées si Franck a répondu dans la conversation ou a terminé le mail dans Outlook
export async function cocherTachesRepondues(at, { max = 15 } = {}) {
  const ds = liste();
  const d = await withRetry(() => notion(`data_sources/${ds}/query`, 'POST', { page_size: max, filter: { and: [{ property: 'Id Outlook', rich_text: { is_not_empty: true } }, { property: 'Archivé', checkbox: { equals: false } }] } }));
  const G2 = 'https://graph.microsoft.com/v1.0';
  const h = { Authorization: `Bearer ${at}`, Prefer: 'IdType="ImmutableId"' };
  const faites = [];
  for (const t of d.results || []) {
    const id = txtProp((t.properties || {})['Id Outlook']);
    if (!MARQUE_ID.test(id)) continue;
    const r = await fetch(G2 + '/me/messages/' + encodeURIComponent(id) + '?$select=conversationId,receivedDateTime,flag', { headers: h });
    if (!r.ok) continue; // mail introuvable (supprimé) : la tâche reste, Franck décide
    const m = await r.json();
    let fini = !!(m.flag && m.flag.flagStatus === 'complete');
    if (!fini && m.conversationId) {
      const s = await fetch(G2 + '/me/mailFolders/sentitems/messages?$top=5&$select=sentDateTime&$filter=' + encodeURIComponent(`conversationId eq '${String(m.conversationId).replace(/'/g, "''")}'`), { headers: h });
      if (s.ok) fini = ((await s.json()).value || []).some((x) => x.sentDateTime > m.receivedDateTime);
      if (fini) await patch(at, id, { flag: { flagStatus: 'complete' } }).catch(() => {});
    }
    if (!fini) continue;
    const { modifierItem } = await import('./_cascade.js');
    await modifierItem(t.id, { archived: true, faitLe: dayParis(new Date()) }).catch((e) => console.warn('tâche mail cochée', e.message));
    faites.push(txtProp((t.properties || {})['Élément']));
  }
  return faites;
}

// « Retirer de la liste » : drapeau enlevé et marqué lu (il ne revient ni dans « Mails à traiter » ni dans « À lire ») ;
// le mail reste là où le tri l'a rangé, rien n'est supprimé
export async function retirerMail(at, id) {
  const cats = (await categories(at, id)).filter((c) => c !== CAT_TACHE);
  await patch(at, id, { flag: { flagStatus: 'notFlagged' }, isRead: true, categories: cats });
}

// « Plus tard » : reste dans la boîte avec drapeau + catégorie Tâche Mon QG ; l'id du mail va dans la colonne « Id Outlook »
// de la tâche (la même colonne que les cartes « Lire la réponse de … » des relances : un seul lien tâche -> mail)
export async function garderMail(at, id, tacheId) {
  const cats = await categories(at, id);
  await patch(at, id, { flag: { flagStatus: 'flagged' }, categories: avecCategorie(cats, CAT_TACHE, [CAT_RETIRE]) });
  if (tacheId) {
    await withRetry(() => notion('pages/' + tacheId, 'PATCH', { properties: { 'Id Outlook': { rich_text: [{ text: { content: String(id).slice(0, 1900) } }] } } }));
  }
}

// Tâche cochée (règle 8 : tâche cochée = mail lié « Traité ») : si sa fiche porte un mail lié (colonne « Id Outlook »),
// ce mail passe « terminé » et perd la catégorie Tâche Mon QG (il partira se ranger)
export async function fermerMailDeTache(at, tacheId) {
  const page = await withRetry(() => notion('pages/' + tacheId));
  const p = (page.properties || {})['Id Outlook'];
  const id = ((p && p.rich_text) || []).map((x) => x.plain_text || (x.text && x.text.content) || '').join('').trim();
  if (!id || !MARQUE_ID.test(id)) return false;
  const cats = (await categories(at, id)).filter((c) => c !== CAT_TACHE);
  await patch(at, id, { flag: { flagStatus: 'complete' }, isRead: true, categories: cats });
  return true;
}
