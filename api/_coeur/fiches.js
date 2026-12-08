// Fiches dossiers dans le cœur (04/12/2026, travail prévu avec Franck) : la vérité est dans Supabase (qg_etat, clé « fiche:<id> »),
// Notion ne reçoit plus qu'une copie lisible, faite après chaque écriture (une copie ratée ne bloque rien).
// L'id d'une fiche reste l'id de sa page Notion : les tâches et attentes du cœur (dossier_id) et les liens gardent la même valeur.
// La fiche est gardée sous la forme d'une page Notion (properties) : versDossier, propsMiseAJour, effetReponse… n'ont pas changé.
// Sans base branchée (tests sans cœur, dépannage) : lecture et écriture directes dans Notion, comme avant.
import { baseActive, baseMemoire } from './base.js';

const CLE = 'fiche:';
const IMPORT = 'fiches:import';
let baseImposee = null; // tests
let notionImpose = null; // tests : faux Notion
export const brancher = ({ base = null, notion = null } = {}) => { baseImposee = base; notionImpose = notion; };
const base = async () => baseImposee || (baseActive() ? (await import('./base.js')).baseSupabase() : null);
const lib = async () => {
  if (notionImpose) return notionImpose;
  const { notion, withRetry, config } = await import('../_lib.js');
  return { appel: (chemin, methode, corps) => withRetry(() => notion(chemin, methode, corps)), dataSource: () => config().dataSource };
};
export const coeurActif = () => !!(baseImposee || baseActive());

// Un morceau de texte écrit pour Notion ({ text: { content } }) se relit comme Notion le renvoie ({ plain_text })
const texte = (l) => (l || []).map((t) => ({ ...t, plain_text: t.plain_text ?? ((t.text && t.text.content) || '') }));
export function normaliser(props) {
  const out = {};
  for (const [k, v] of Object.entries(props || {})) {
    if (v && Array.isArray(v.rich_text)) out[k] = { ...v, rich_text: texte(v.rich_text) };
    else if (v && Array.isArray(v.title)) out[k] = { ...v, title: texte(v.title) };
    else out[k] = v;
  }
  return out;
}
// created_time gardé (DOS4 : départ des 8 jours d'un dossier sans étape)
const versPage = (v) => (v ? { id: v.id, url: v.url || null, created_time: v.cree || null, last_edited_time: v.edite || null, in_trash: false, properties: v.properties || {} } : null);
const deLaPage = (pg) => ({ id: pg.id, url: pg.url || null, cree: pg.created_time || null, edite: pg.last_edited_time || new Date().toISOString(), properties: normaliser(pg.properties || {}) });
const estProjet = (v) => ((((v.properties || {}).Type || {}).select || {}).name) === 'Projet';
const archivee = (v) => !!(((v.properties || {})['Archivé'] || {}).checkbox);

// id Notion avec ou sans tirets : toujours gardé avec tirets
export const idFiche = (id) => { const h = String(id || '').trim(); return /^[0-9a-f]{32}$/i.test(h) ? h.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5').toLowerCase() : h.toLowerCase(); };
async function lireCoeur(b, id) { return (await b.etats(CLE + idFiche(id)))[''] || null; }

// Une fiche (forme page Notion). Pas encore dans le cœur : lue dans Notion et recopiée.
export async function page(id) {
  const b = await base();
  if (b) {
    const v = await lireCoeur(b, id);
    if (v) return versPage(v);
  }
  const pg = await (await lib()).appel('pages/' + id);
  if (b && pg && !pg.in_trash) await b.etatEcrire(CLE + pg.id, deLaPage(pg));
  return pg;
}

// Copie Notion : faite après l'écriture dans le cœur ; ratée = signalée dans les logs, jamais bloquante.
async function copieNotion(id, props) {
  try { await (await lib()).appel('pages/' + id, 'PATCH', { properties: props }); return true; }
  catch (e) { console.warn('copie Notion de la fiche', id, e.message); return false; }
}

// Écrit des propriétés (forme Notion) sur une fiche ; renvoie la fiche à jour (forme page).
export async function modifier(id, props) {
  id = idFiche(id);
  const b = await base();
  if (!b) return (await lib()).appel('pages/' + id, 'PATCH', { properties: props });
  const avant = (await lireCoeur(b, id)) || deLaPage(await (await lib()).appel('pages/' + id));
  const apres = { ...avant, edite: new Date().toISOString(), properties: { ...avant.properties, ...normaliser(props) } };
  await b.etatEcrire(CLE + id, apres);
  await copieNotion(id, props);
  return versPage(apres);
}

// Nouvelle fiche : la page Notion est créée d'abord (elle donne l'id et le lien), puis gardée dans le cœur.
export async function creer(properties) {
  const n = await lib();
  const pg = await n.appel('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: n.dataSource() }, properties });
  const b = await base();
  if (b) await b.etatEcrire(CLE + pg.id, deLaPage(pg));
  return pg;
}

// Toutes les fiches de Notion recopiées dans le cœur (première fois, puis chaque nuit pour celles créées dans Notion à la main).
// Une fiche déjà dans le cœur n'est pas écrasée (le cœur est la vérité).
export async function importer({ tout = false } = {}) {
  const b = await base();
  if (!b) return { importees: 0 };
  const n = await lib();
  const deja = await b.etats(CLE);
  let cursor, tours = 0, importees = 0;
  do {
    const r = await n.appel(`data_sources/${n.dataSource()}/query`, 'POST', { page_size: 100, filter: { property: 'Type', select: { equals: 'Projet' } }, ...(cursor ? { start_cursor: cursor } : {}) });
    const neuves = (r.results || []).filter((pg) => !pg.in_trash && (tout || !deja[pg.id]));
    for (let i = 0; i < neuves.length; i += 10) await Promise.all(neuves.slice(i, i + 10).map((pg) => b.etatEcrire(CLE + pg.id, deLaPage(pg))));
    importees += neuves.length;
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor && ++tours < 20);
  await b.etatEcrire(IMPORT, { le: new Date().toISOString(), importees });
  return { importees };
}

// Fiches ouvertes (ou archivées), forme page Notion. Cœur pas encore rempli : import d'abord.
export async function liste({ archives = false } = {}) {
  const b = await base();
  if (!b) return null; // l'appelant lit Notion
  if (!(await b.etats(IMPORT))['']) await importer();
  return Object.values(await b.etats(CLE)).filter((v) => v && v.id && estProjet(v) && archivee(v) === !!archives).map((v) => /** @type {NonNullable<ReturnType<typeof versPage>>} */ (versPage(v)));
}

// Fiche changée directement dans Notion (écran : renommer, archiver, nouveau dossier) : recopiée dans le cœur (références gardées)
export async function recopier(id) {
  const b = await base();
  if (!b) return false;
  const pg = await (await lib()).appel('pages/' + idFiche(id));
  if (!pg || pg.in_trash) return false;
  const avant = await lireCoeur(b, pg.id);
  await b.etatEcrire(CLE + pg.id, { ...deLaPage(pg), ...(avant && typeof avant.references === 'string' ? { references: avant.references } : {}) });
  return true;
}

// Références de la fiche (n° client, contrat…) : gardées dans le cœur (texte) ; null = pas encore recopiées (lire Notion).
export async function references(id) {
  const b = await base();
  if (!b) return null;
  const v = await lireCoeur(b, id);
  return v && typeof v.references === 'string' ? v.references : null;
}
export async function garderReferences(id, texte, { ajouter = false } = {}) {
  const b = await base();
  if (!b) return false;
  id = idFiche(id);
  const v = (await lireCoeur(b, id)) || deLaPage(await (await lib()).appel('pages/' + id));
  const avant = typeof v.references === 'string' ? v.references : '';
  const references = (ajouter && avant ? avant + '\n' + texte : texte).slice(-8000);
  await b.etatEcrire(CLE + id, { ...v, references, edite: new Date().toISOString() });
  return true;
}

// Pour les tests : un cœur en mémoire
export const baseDeTest = () => baseMemoire();
