// Base Notion « Relances » (dossiers où l’utilisateur attend une réponse). Partagé par /api/mcp et /api/home (route de l’ancien écran retirée : RET5, C89).
// Jamais de suppression : une relance finie passe à « Répondu » ou « Clos ».
import { notion, withRetry } from './_lib.js';
import { lienPC } from './_outlookpc.js';
import { prochaineRelanceParDefaut } from './_coeur/regles.js'; // R3 : 5 jours ouvrés, la même règle partout
import { PRENOM } from './_config.js';

export const DEFAULT_RELANCES = '6ec5c175-87f2-42dd-bfdb-7a022f097dec'; // base « Relances » (Notion > Mon QG 2026)
export const relancesDs = () => (process.env.NOTION_RELANCES_ID || DEFAULT_RELANCES).trim();
export const STATUTS = ['En attente', 'Relancé', 'Répondu', 'Clos'];
export const isDay = (t) => /^\d{4}-\d{2}-\d{2}$/.test(String(t || ''));
export function addDays(day, n) { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export const cleanId = (id) => String(id || '').replace(/-/g, '').toLowerCase();

const txt = (p) => ((p && (p.title || p.rich_text)) || []).map((t) => t.plain_text || '').join('').trim();
const sel = (p) => (p && p.select && p.select.name) || '';
const num = (p) => (p && typeof p.number === 'number' ? p.number : null);
const day = (p) => (p && p.date && p.date.start) || null;

export function relance(page) {
  const p = page.properties || {};
  return {
    id: page.id, dossier: txt(p.Dossier), contact: txt(p.Contact) || null, statut: sel(p.Statut) || null, canal: sel(p.Canal) || null,
    envoye_le: day(p['Envoyé le']), prochaine_relance: day(p['Prochaine relance']),
    nombre_relances: num(p['Nombre de relances']) || 0, projet: txt(p.Projet) || null, notes: txt(p.Notes) || null, lien: page.url, lienQG: txt(p['Lien QG']) || '',
    cree_le: page.created_time ? String(page.created_time).slice(0, 10) : null // 04/12 : vraie date de départ (« Envoyé le » avance à chaque relance)
  };
}

// Relances en cours (« En attente » ou « Relancé »), la plus urgente d'abord.
export async function openRelances() {
  // audit 03/12 : toutes les pages (avant : 100 au plus, sans le dire)
  const out = [];
  let curseur;
  do {
    const d = await withRetry(() => notion(`data_sources/${relancesDs()}/query`, 'POST', {
      page_size: 100, sorts: [{ property: 'Prochaine relance', direction: 'ascending' }],
      filter: { or: [{ property: 'Statut', select: { equals: 'En attente' } }, { property: 'Statut', select: { equals: 'Relancé' } }] },
      ...(curseur ? { start_cursor: curseur } : {})
    }));
    out.push(...(d.results || []).map(relance));
    curseur = d.has_more ? d.next_cursor : null;
  } while (curseur && out.length < 1000);
  return out;
}

// Lit une fiche et vérifie qu'elle est bien dans la base Relances.
export async function getRelance(id) {
  if (!/^[0-9a-f-]{32,36}$/i.test(String(id || ''))) throw Object.assign(new Error('Identifiant invalide.'), { status: 400 });
  const cur = await withRetry(() => notion('pages/' + id));
  if (cleanId(cur.parent && cur.parent.data_source_id) !== cleanId(relancesDs())) {
    throw Object.assign(new Error('Cette fiche n’est pas dans la base Relances.'), { status: 403 });
  }
  return relance(cur);
}

// Propriétés Notion pour « je viens de relancer » (compteur +1, prochaine relance dans 5 jours ouvrés sauf date donnée).
export function relanceProps(row, today, next) {
  return {
    Statut: { select: { name: 'Relancé' } },
    'Envoyé le': { date: { start: today } },
    'Nombre de relances': { number: (row.nombre_relances || 0) + 1 },
    'Prochaine relance': { date: { start: isDay(next) ? next : prochaineRelanceParDefaut(today) } }
  };
}

// ---------- J'attends (V2) ----------
export const sansAcc = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const clip = (s, n = 1900) => String(s || '').slice(0, n);
const dayParis = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

// Projets non archivés de la base « Liste » (id, titre, état)
export async function projetsListe() {
  // 04/12 : fiches du cœur d'abord
  const duCoeur = await (await import('./_coeur/fiches.js')).liste().catch(() => null);
  if (duCoeur) return duCoeur.map((r) => ({ id: r.id, title: txt((r.properties || {})['Élément']), etat: sel((r.properties || {})['État projet']) }));
  if ((await import('./_coeur/copieNotion.js')).lectureCoeur()) throw new Error('Fiches des dossiers illisibles dans Mon QG'); // RET3 (C91) : pas de repli Notion
  const ds = (process.env.NOTION_DATA_SOURCE_ID || '53bab60e-ece1-4f9e-b5fd-c5f0b4957d0f').trim();
  const d = await withRetry(() => notion(`data_sources/${ds}/query`, 'POST', {
    page_size: 100,
    filter: { and: [{ property: 'Type', select: { equals: 'Projet' } }, { property: 'Archivé', checkbox: { equals: false } }] }
  }));
  return (d.results || []).map((r) => {
    const p = r.properties || {};
    return { id: r.id, title: txt(p['Élément']), etat: sel(p['État projet']) };
  });
}
// Le projet dont parle le texte « Projet » d'une relance (même nom, ou l'un contient l'autre)
export function projetDe(nom, projets) {
  const n = sansAcc(nom);
  if (!n) return null;
  return projets.find((p) => sansAcc(p.title) === n) || null; // nom exact seulement : jamais de lien au hasard
}

// Nouvelle attente (depuis « Ajouter » ou un mail envoyé)
export async function creerRelance(a) {
  const envoye = isDay(a.envoye_le) ? a.envoye_le : dayParis(new Date());
  const props = {
    Dossier: { title: [{ text: { content: clip(a.dossier, 200) || 'Réponse attendue' } }] },
    'Envoyé le': { date: { start: envoye } },
    'Prochaine relance': { date: { start: isDay(a.prochaine_relance) ? a.prochaine_relance : prochaineRelanceParDefaut(envoye) } },
    Statut: { select: { name: 'En attente' } },
    'Nombre de relances': { number: 0 }
  };
  if (a.contact) props.Contact = { rich_text: [{ text: { content: clip(a.contact, 200) } }] };
  if (a.canal) props.Canal = { select: { name: a.canal } };
  if (a.projet) props.Projet = { rich_text: [{ text: { content: clip(a.projet, 200) } }] };
  if (a.notes) props.Notes = { rich_text: [{ text: { content: clip(a.notes) } }] };
  const c = await withRetry(() => notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: relancesDs() }, properties: props }));
  return relance(c);
}

// La réponse est arrivée (bouton « Reçu » ou mail reçu) : la relance passe à « Répondu »,
// une carte « Lire la réponse de … : sujet » arrive dans le placard (tâche du jour, avec le mail relié),
// et le dossier lié repasse « En cours » (À moi). Rien n'est supprimé.
// 10/11 : passe par la porte unique (api/_cascade.js) -> la tâche « relancer X » liée est rangée aussi ;
// la carte est créée AVANT le statut « Répondu » (avant : si la carte ratait, elle n'était jamais recréée).
const marquerRepondu = async (row) => { const { changerRelance } = await import('./_cascade.js'); return changerRelance(row.id, 'recu', { row }); };
export async function reponseRecue(row, via = 'Reçu', { sansCarte = false, mail = /** @type {any} */ (null) } = {}) {
  if (sansCarte) { const r = await marquerRepondu(row); console.log(`réponse reçue, ${PRENOM} a déjà répondu :`, row.dossier); return { carte: false, effets: r.effets }; }
  let projet = null;
  try { projet = projetDe(row.projet, await projetsListe()); } catch (e) { console.warn('reçu projets', e.message); }
  const ds = (process.env.NOTION_DATA_SOURCE_ID || '53bab60e-ece1-4f9e-b5fd-c5f0b4957d0f').trim();
  // 05/11 : la carte dit qui a répondu et à quel mail (plus de « à toi de jouer » sans mail relié)
  const e = (mail && mail.from && mail.from.emailAddress) || {};
  const qui = e.name || e.address || row.contact || '';
  const titre = mail
    ? 'Lire la réponse de ' + qui + (mail.subject ? ' : ' + mail.subject : '')
    : 'Lire la réponse' + (row.contact ? ' de ' + row.contact : '') + ' : ' + (row.dossier || 'à voir');
  const props = {
    'Élément': { title: [{ text: { content: clip(titre, 68) } }] },
    Type: { select: { name: 'Tâche' } },
    Date: { date: { start: dayParis(new Date()) } }
  };
  if (mail && mail.id) props['Id Outlook'] = { rich_text: [{ text: { content: clip(mail.id, 1900) } }] };
  if (projet) props['Projet parent'] = { relation: [{ id: projet.id }] };
  const quand = mail && mail.receivedDateTime ? new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(mail.receivedDateTime)) : '';
  const lignes = [
    'Créée par : le tri des mails (Mon QG), ' + via + '.',
    'Relance : ' + (row.dossier || '') + (row.contact ? ' (' + row.contact + ')' : ''),
    mail ? 'Mail : « ' + (mail.subject || '') + ' » de ' + (e.address || qui) + (quand ? ', reçu le ' + quand : '') : 'Pas de mail relié (bouton « Reçu »).'
  ];
  const children = lignes.map((t) => ({ object: 'block', type: 'paragraph', paragraph: { rich_text: [{ type: 'text', text: { content: clip(t, 1900) } }] } }));
  if (mail && mail.webLink) children.push({ object: 'block', type: 'paragraph', paragraph: { rich_text: [{ type: 'text', text: { content: 'Ouvrir le mail', link: { url: lienPC(mail.webLink) || mail.webLink } } }] } });
  const creer = (pr) => withRetry(() => notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: ds }, properties: pr, children }));
  // 10/11 : carte déjà créée par un essai précédent (statut pas encore écrit) -> on ne la recrée pas
  const deja = await withRetry(() => notion(`data_sources/${ds}/query`, 'POST', { page_size: 1, filter: { and: [{ property: 'Élément', title: { equals: clip(titre, 68) } }, { property: 'Archivé', checkbox: { equals: false } }] } })).catch(() => ({ results: [] }));
  if ((deja.results || []).length) { const f = await marquerRepondu(row); return { projet: projet && projet.id, effets: f.effets, deja: true }; }
  await creer(props).catch(async (err) => { // colonne « Id Outlook » absente ou d'un autre type : la carte sort quand même
    if (!props['Id Outlook']) throw err;
    console.warn('carte reçue sans Id Outlook', err.message);
    delete props['Id Outlook'];
    await creer(props);
  });
  const fin = await marquerRepondu(row);
  if (projet && projet.etat !== 'En cours') {
    await withRetry(() => notion('pages/' + projet.id, 'PATCH', { properties: { 'État projet': { select: { name: 'En cours' } } } })).catch((e) => console.warn('reçu état', e.message));
  }
  console.log('réponse reçue (' + via + ') :', row.dossier);
  return { projet: projet && projet.id, effets: fin.effets };
}
