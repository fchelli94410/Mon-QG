// 16/11 (brief Franck, flux Mails étape 1) : le mail ne quitte la boîte de réception que sur « Traité ».
// - « Plus tard » (glissé à gauche) : le mail devient une tâche ET reste dans la boîte (drapeau + catégorie « Tâche Mon QG »),
//   l'id du mail est noté dans la colonne « Id Outlook » de la tâche ; cocher la tâche dans l'appli passe le mail « terminé ».
// - « Retirer » : la ligne sort de la liste Mails, le mail reste dans la boîte (drapeau enlevé + catégorie « Retiré Mon QG »,
//   jamais rangé la nuit). Rien n'est jamais supprimé.
import { notion, withRetry } from './_lib.js';

export const CAT_TACHE = 'Tâche Mon QG';
export const CAT_RETIRE = 'Retiré Mon QG';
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

// « Retirer de la liste » : drapeau enlevé, reste dans la boîte
export async function retirerMail(at, id) {
  const cats = await categories(at, id);
  await patch(at, id, { flag: { flagStatus: 'notFlagged' }, categories: avecCategorie(cats, CAT_RETIRE, [CAT_TACHE]) });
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
