// Fiches dossiers dans le cœur (04/12/2026, travail prévu avec Franck) : la vérité est dans Supabase (qg_etat, clé « fiche:<id> »),
// Notion ne reçoit plus qu'une copie lisible, faite après chaque écriture (une copie ratée ne bloque rien).
// L'id d'une fiche reste l'id de sa page Notion : les tâches et attentes du cœur (dossier_id) et les liens gardent la même valeur.
// La fiche est gardée sous la forme d'une page Notion (properties) : versDossier, propsMiseAJour, effetReponse… n'ont pas changé.
// Sans base branchée (tests sans cœur, dépannage) : lecture et écriture directes dans Notion, comme avant.
// RET3 (G54, C91) : copie vers Notion COUPÉE par défaut (copieNotion.js) : une fiche (dossier ou idée) naît, se lit et s'écrit
// SEULEMENT dans le cœur (nouvel id sans Notion, lien vide) ; rien n'est relu dans Notion. Seule exception : la copie unique des
// idées encore dans Notion (importerIdees, une fois, marque « idees:import »). Réglage de secours copie = true : comme avant.
import { baseActive, baseMemoire } from './base.js';
import { sansNotion, lectureCoeur } from './copieNotion.js';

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
const IDEES = 'idees:import';
const estIdee = (v) => /^Idée/.test(((((v || {}).properties || {}).Type || {}).select || {}).name || '');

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
  if (lectureCoeur()) return null; // RET3 : pas dans le cœur = introuvable, jamais relue dans Notion
  const pg = await (await lib()).appel('pages/' + id);
  if (b && pg && !pg.in_trash) await b.etatEcrire(CLE + pg.id, deLaPage(pg));
  return pg;
}

// RET3 : lue dans le cœur = la mémoire (index lu par mon_dossier, liens mail → fiche) suit la fiche du cœur, plus la page Notion.
async function indexer(v) {
  if (!v || !lectureCoeur()) return;
  try {
    const { config } = await import('../_lib.js');
    await (await import('../_souvenirs.js')).indexerPage({ object: 'page', parent: { data_source_id: config().dataSource }, ...versPage(v) });
  } catch (e) { console.warn('index de la fiche', e.message); }
}

// Copie Notion : faite après l'écriture dans le cœur ; ratée = signalée dans les logs, jamais bloquante.
async function copieNotion(id, props) {
  if (sansNotion()) return false; // RET3
  try { await (await lib()).appel('pages/' + id, 'PATCH', { properties: props }); return true; }
  catch (e) { console.warn('copie Notion de la fiche', id, e.message); return false; }
}

// Écrit des propriétés (forme Notion) sur une fiche ; renvoie la fiche à jour (forme page).
export async function modifier(id, props) {
  id = idFiche(id);
  const b = await base();
  if (!b) return (await lib()).appel('pages/' + id, 'PATCH', { properties: props });
  const lue = (await lireCoeur(b, id)) || (lectureCoeur() ? null : deLaPage(await (await lib()).appel('pages/' + id)));
  if (!lue) throw Object.assign(new Error('Fiche introuvable dans Mon QG'), { status: 404 }); // RET3 : jamais relue dans Notion
  const avant = lue;
  const apres = { ...avant, edite: new Date().toISOString(), properties: { ...avant.properties, ...normaliser(props) } };
  await b.etatEcrire(CLE + id, apres);
  await copieNotion(id, props);
  await indexer(apres);
  return versPage(apres);
}

// Nouvelle fiche : la page Notion est créée d'abord (elle donne l'id et le lien), puis gardée dans le cœur.
export async function creer(properties) {
  if (sansNotion()) { // RET3 : la fiche naît dans le cœur (id neuf, pas de lien Notion)
    const b = await base();
    if (!b) throw new Error('Le cœur de Mon QG ne répond pas : fiche pas créée');
    const { randomUUID } = await import('node:crypto');
    const quand = new Date().toISOString();
    const pg = { id: randomUUID(), url: null, created_time: quand, last_edited_time: quand, in_trash: false, properties: normaliser(properties) };
    await b.etatEcrire(CLE + pg.id, deLaPage(pg));
    await indexer(deLaPage(pg));
    return pg;
  }
  const n = await lib();
  const pg = await n.appel('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: n.dataSource() }, properties });
  const b = await base();
  if (b) await b.etatEcrire(CLE + pg.id, deLaPage(pg));
  if (b) await indexer(deLaPage(pg));
  return pg;
}

// Toutes les fiches de Notion recopiées dans le cœur (première fois, puis chaque nuit pour celles créées dans Notion à la main).
// Une fiche déjà dans le cœur n'est pas écrasée (le cœur est la vérité).
export async function importer({ tout = false } = {}) {
  const b = await base();
  if (!b) return { importees: 0 };
  // RET3 : lue dans le cœur = plus de reprise de Notion chaque nuit (M3b) ; seule la première reprise (marque absente) a lieu
  if (lectureCoeur() && (await b.etats(IMPORT))['']) return { importees: 0, deja: true };
  return reprendre(b, IMPORT, (pg, deja) => !pg.in_trash && (tout || !deja[pg.id]), { property: 'Type', select: { equals: 'Projet' } });
}

// Reprise de Notion (fiches ou idées) : la marque n'est posée qu'après une lecture complète ; au-delà de 20 pages de 100,
// rien n'est marqué et la limite est dite (F1 de la relecture) : la reprise suivante reprend ce qui manque.
async function reprendre(b, marque, garder, filter) {
  const n = await lib();
  const deja = await b.etats(CLE);
  let cursor, tours = 0, importees = 0;
  do {
    const r = await n.appel(`data_sources/${n.dataSource()}/query`, 'POST', { page_size: 100, filter, ...(cursor ? { start_cursor: cursor } : {}) });
    const neuves = (r.results || []).filter((pg) => garder(pg, deja));
    for (let i = 0; i < neuves.length; i += 10) await Promise.all(neuves.slice(i, i + 10).map((pg) => b.etatEcrire(CLE + pg.id, deLaPage(pg))));
    importees += neuves.length;
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor && ++tours < 20);
  if (cursor) { console.warn('reprise Notion', marque, ': plus de 2 000 fiches, à finir au passage suivant'); return { importees, limite: true }; }
  await b.etatEcrire(marque, { le: new Date().toISOString(), importees });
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
  if (!b || sansNotion()) return false; // RET3 : Notion n'est plus relu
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
  const v = (await lireCoeur(b, id)) || (lectureCoeur() ? null : deLaPage(await (await lib()).appel('pages/' + id)));
  if (!v) return false; // RET3 : fiche absente du cœur, jamais relue dans Notion
  const avant = typeof v.references === 'string' ? v.references : '';
  const references = (ajouter && avant ? avant + '\n' + texte : texte).slice(-8000);
  await b.etatEcrire(CLE + id, { ...v, references, edite: new Date().toISOString() });
  return true;
}

// RET3 (G2 de la 2e relecture) : reprise UNIQUE des références encore rangées seulement dans le corps des pages Notion des
// dossiers (fiches recopiées avant le 04/12 sans leurs références), sur le modèle de importerIdees : la marque « references:import »
// n'est posée qu'après une reprise réussie de TOUTES ; une reprise ratée est dite (erreur), jamais une réponse vide.
// lire(id) = texte du corps de la page Notion (api/_outils_aides.js referencesNotion).
const REFS = 'references:import';
// 3e relecture : une page Notion disparue (404, object_not_found, corbeille) = « aucune référence » (''), la reprise continue ;
// seules les vraies pannes (5xx, 429 après un nouvel essai, réseau) font échouer la reprise (marque pas posée).
// 4e relecture : seulement 404 ou object_not_found (jamais un 400, quel que soit son message) ; et si plus de la moitié des fiches
// lues (au moins 3) répondent ainsi, c'est sans doute l'accès de l'intégration à la base qui est perdu : rien n'est écrit, pas de marque.
const disparue = (e) => !!e && (e.status === 404 || e.code === 'object_not_found');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
/** @param {(id: string) => Promise<string>} lire @param {string} id */
async function lireUne(lire, id) {
  for (let essai = 0; ; essai++) {
    try { return String(await lire(id)); }
    catch (e) {
      if (disparue(e)) return null;
      if (e && e.status === 429 && essai === 0) { const s = e.retryAfter === undefined || e.retryAfter === null || e.retryAfter === '' ? 1 : Number(e.retryAfter);
        await pause(Math.min(10, Number.isFinite(s) && s >= 0 ? s : 1) * 1000); continue; } // F3 : un seul nouvel essai
      throw e;
    }
  }
}
/** @param {(id: string) => Promise<string>} lire */
export async function importerReferences(lire) {
  const b = await base();
  if (!b) return { reprises: 0 };
  if ((await b.etats(REFS))['']) return { reprises: 0, deja: true };
  const a_reprendre = Object.values(await b.etats(CLE)).filter((v) => v && v.id && v.url && estProjet(v) && typeof v.references !== 'string');
  let reprises = 0;
  const ratees = [];
  const disparues = [];
  const garder = async (v, t) => {
    const a = (await lireCoeur(b, v.id)) || v; // relue : une référence ajoutée entre-temps n'est pas écrasée
    await b.etatEcrire(CLE + v.id, { ...a, references: typeof a.references === 'string' ? a.references : t });
    reprises++;
  };
  for (let i = 0; i < a_reprendre.length; i += 5) {
    await Promise.all(a_reprendre.slice(i, i + 5).map(async (v) => {
      try {
        const t = await lireUne(lire, v.id);
        if (t === null) disparues.push(v); else await garder(v, t);
      } catch (e) { ratees.push((((v.properties || {})['Élément'] || {}).title || []).map((x) => x.plain_text || '').join('') || v.id); console.warn('références Notion', v.id, e.message); }
    }));
  }
  if (ratees.length) throw new Error(`références de ${ratees.length} dossier(s) pas encore reprises de Notion (${ratees.slice(0, 3).join(', ')}) : réessayer plus tard`);
  if (a_reprendre.length >= 3 && disparues.length * 2 > a_reprendre.length) {
    throw new Error(`${disparues.length} page(s) Notion sur ${a_reprendre.length} introuvables : accès Notion perdu ? Références pas reprises, rien n'est marqué ; réessayer quand l'accès à la base est rendu`);
  }
  for (const v of disparues) await garder(v, ''); // vraiment supprimées : aucune référence
  await b.etatEcrire(REFS, { le: new Date().toISOString(), reprises });
  return { reprises };
}
/** La reprise unique des références est-elle faite (ou inutile, sans base) ? */
export async function referencesReprises() {
  const b = await base();
  return !b || !!(await b.etats(REFS))[''];
}

// RET3 (IDE1, C78) : les idées vivent dans le cœur, comme les fiches (même clé « fiche:<id> », type « Idée »).
// Copie unique de celles encore dans Notion (une seule lecture, la première fois ; marque « idees:import »), puis plus jamais.
export async function importerIdees() {
  const b = await base();
  if (!b) return { importees: 0 };
  if ((await b.etats(IDEES))['']) return { importees: 0, deja: true };
  return reprendre(b, IDEES, (pg, deja) => !pg.in_trash && estIdee(pg) && !deja[pg.id], { property: 'Archivé', checkbox: { equals: false } });
}
/** Idées ouvertes (non archivées), forme page ; null sans base (l'appelant lit Notion, comme avant). */
export async function idees() {
  const b = await base();
  if (!b) return null;
  await importerIdees();
  return Object.values(await b.etats(CLE)).filter((v) => v && v.id && estIdee(v) && !archivee(v)).map((v) => /** @type {NonNullable<ReturnType<typeof versPage>>} */ (versPage(v)));
}
/** Nouvelle idée dictée (C78) : fiche « Idée » du cœur. @param {{ titre: string, detail?: string | null }} t */
export async function creerIdee(t) {
  const { toProperties } = await import('../_lib.js');
  return creer(toProperties({ title: t.titre, type: 'Idée', ...(t.detail ? { detail: t.detail } : {}) }));
}
/** Même forme que _cascade.modifierItem ({ item }) pour une fiche du cœur (revue des idées) : rien n'est écrit dans Notion. */
export async function modifierItemCoeur(id, body) {
  const { toProperties, toItem } = await import('../_lib.js');
  return { item: toItem(await modifier(id, toProperties(body))), effets: [] };
}
/** Fiche relue dans le cœur, forme toItem ; null si absente. */
export async function lireItemCoeur(id) {
  const pg = await page(id);
  return pg ? (await import('../_lib.js')).toItem(pg) : null;
}

// Pour les tests : un cœur en mémoire
export const baseDeTest = () => baseMemoire();
