// PORTE UNIQUE des modifications de Mon QG (serveur). Toute modification d'une fiche ou d'une attente passe ici :
// 1. on lit l'état d'avant, 2. on écrit le changement, 3. on calcule les dominos (public/dominos.js, mêmes règles que l'écran),
// 4. on les applique tout de suite (avant de répondre), 5. les rappels Outlook suivent en arrière-plan.
// Utilisé par /api/home (écran, op=coeur) et le connecteur Claude (mcp) ; routes de l’ancien écran retirées (RET5, C89). Jamais de suppression.
import { notion, withRetry, config, toItem, patchItem } from './_lib.js';
import { relancesDs, relance as versRelance, getRelance, relanceProps, isDay, STATUTS } from './_relances.js';
import { effetsItem, effetsRelance, OUVERTE } from '../public/dominos.js';
import { waitUntil } from '@vercel/functions';
import { syncRappels } from './_rappels.js';
import { PRENOM } from './_config.js';
import { sansNotion, COUPEE } from './_coeur/copieNotion.js'; // RET3 (C91) : copie vers Notion coupée = cette porte n'écrit plus

const dayParis = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const clip = (s, n = 1900) => String(s || '').slice(0, n);
const fin = (s, n = 1900) => { s = String(s || ''); return s.length > n ? s.slice(s.length - n) : s; }; // garde la fin (notes : le plus récent)
const txt = (p) => ((p && (p.title || p.rich_text)) || []).map((t) => t.plain_text || (t.text && t.text.content) || '').join('').trim();

// rappels Outlook : resynchronisés en arrière-plan après un changement (remplaçable dans les tests)
let suiteRappels = (raison) => waitUntil(syncRappels({ force: true }).catch((e) => console.warn('rappels (' + raison + ') :', e.message)));
export function brancherRappels(fn) { suiteRappels = fn; }
const rappelsApres = (raison) => { if (suiteRappels) suiteRappels(raison); };

// relance lue avec sa colonne « Lien QG » (si elle existe)
const relanceDe = (page) => versRelance(page); // lienQG compris

async function toutes(ds, filter) {
  const out = [];
  let cursor;
  for (let i = 0; i < 20; i++) {
    const d = await withRetry(() => notion(`data_sources/${ds}/query`, 'POST', { page_size: 100, ...(filter ? { filter } : {}), ...(cursor ? { start_cursor: cursor } : {}) }));
    out.push(...(d.results || []).filter((r) => !r.in_trash));
    if (!d.has_more) break;
    cursor = d.next_cursor;
  }
  return out;
}

// Ce que les règles ont besoin de voir. Lu seulement si le changement peut avoir des dominos (sinon 0 appel en plus).
async function monde({ items = false, relances = false, fermeesAvec = null } = {}) {
  const m = { items: /** @type {any[]} */ ([]), relances: /** @type {any[]} */ ([]), aujourdhui: dayParis(new Date()) };
  const jobs = [];
  if (items) jobs.push(toutes(config().dataSource, { property: 'Archivé', checkbox: { equals: false } }).then((l) => { m.items = l.map(toItem); }));
  if (relances) {
    jobs.push(toutes(relancesDs(), { or: [{ property: 'Statut', select: { equals: 'En attente' } }, { property: 'Statut', select: { equals: 'Relancé' } }] }).then((l) => { m.relances.push(...l.map(relanceDe)); }));
  }
  if (fermeesAvec) {
    jobs.push(toutes(relancesDs(), { and: [{ property: 'Statut', select: { equals: 'Clos' } }, { property: 'Notes', rich_text: { contains: fermeesAvec } }] }).then((l) => { m.relances.push(...l.map(relanceDe)); }).catch(() => {}));
  }
  await Promise.all(jobs);
  return m;
}

// Ce changement de fiche peut-il entraîner des dominos ?
function besoins(avant, body) {
  const b = body || {};
  const ferme = 'archived' in b && !!b.archived !== !!avant.archived;
  const date = 'date' in b;
  const renomme = 'title' in b && avant.type === 'Projet';
  const projetFerme = ferme && (avant.type === 'Projet' || b.type === 'Projet');
  return {
    relances: ferme || date || renomme,
    items: projetFerme,
    fermeesAvec: ferme && avant.archived ? avant.id : null,
    rappels: ferme || date || 'title' in b || 'type' in b || 'duration' in b
  };
}

// Applique une liste d'effets (calculée par dominos.js). Chaque effet est indépendant : un raté n'empêche pas les autres.
export async function appliquer(effets) {
  const faits = [];
  const today = dayParis(new Date());
  for (const e of effets) {
    try {
      if (e.k === 'item') {
        await withRetry(() => patchItem(e.id, e.set));
      } else if (e.k === 'relance') {
        const props = {};
        if (e.set.statut) props.Statut = { select: { name: e.set.statut } };
        if (e.set.prochaine) props['Prochaine relance'] = { date: { start: e.set.prochaine } };
        if (e.set.projet) props.Projet = { rich_text: [{ text: { content: clip(e.set.projet, 200) } }] };
        if (e.set.note) {
          const cur = await withRetry(() => notion('pages/' + e.id));
          const avant = txt((cur.properties || {}).Notes);
          props.Notes = { rich_text: [{ text: { content: fin((avant ? avant + '\n' : '') + today + ' : ' + e.set.note) } }] };
        }
        await withRetry(() => notion('pages/' + e.id, 'PATCH', { properties: props }));
      }
      faits.push(e);
    } catch (err) {
      console.warn('domino raté', e.k, e.id, err.message);
    }
  }
  return faits;
}

// ---------- modifier une fiche (tâche, rendez-vous, dossier, idée, habitude) ----------
export async function modifierItem(id, body, { dominos = true } = {}) {
  if (sansNotion()) return { item: null, effets: [], coupe: COUPEE }; // RET3 : le cœur a déjà fait le changement ; Notion n'est plus copié
  const out = {};
  // 18/11 (chrono) : les attentes ouvertes sont lues PENDANT l'écriture de la fiche (avant : après) quand le changement peut
  // les toucher (fait, date, titre) ; la fiche n'écrit rien dans les attentes, donc la lecture est la même.
  const b0 = body || {};
  const relancesP = dominos && ('archived' in b0 || 'date' in b0 || 'title' in b0) ? monde({ relances: true }) : null;
  if (relancesP) relancesP.catch(() => {});
  const item = await withRetry(() => patchItem(id, body, out));
  const avant = out.avant;
  // 04/12 : un dossier changé depuis l'écran est recopié dans le cœur (les fiches y sont lues)
  if (item && item.type === 'Projet') await (await import('./_coeur/fiches.js')).recopier(id).catch((e) => console.warn('fiche cœur', e.message));
  // 18/11 : « Effacer » (TAC10, 08/12 : nom d'avant « abandon ») = rangée (Archivé) sans « Fait le » ; la fiche le dit en clair pour que Claude ne la croie pas faite
  if (body && body.effacer === true && item.archived) {
    await withRetry(() => notion(`blocks/${id}/children`, 'PATCH', { children: [{ object: 'block', type: 'paragraph', paragraph: { rich_text: [{ type: 'text', text: { content: 'Mon QG ' + dayParis(new Date()) + ` : effacée par ${PRENOM}, PAS faite (plus d’actualité).` } }] } }] })).catch((e) => console.warn('note effacée', e.message));
  }
  let effets = [];
  if (dominos && avant) {
    const bz = besoins(avant, body);
    if (bz.relances || bz.items) {
      const m = relancesP && !bz.items && !bz.fermeesAvec ? await relancesP : await monde(bz);
      effets = await appliquer(effetsItem(avant, item, m));
      if (effets.some((e) => e.k === 'item')) bz.rappels = true;
    }
    // dossier fermé : on note dans sa fiche les tâches rangées avec lui ; rouvert : elles reviennent (sauf celles faites)
    if (item.type === 'Projet' && !avant.archived && item.archived) {
      const ids = effets.filter((e) => e.k === 'item').map((e) => '[t:' + e.id + ']');
      if (ids.length) await withRetry(() => notion(`blocks/${id}/children`, 'PATCH', { children: [{ object: 'block', type: 'paragraph', paragraph: { rich_text: [{ type: 'text', text: { content: clip('Mon QG ' + dayParis(new Date()) + ' : tâches rangées avec le dossier : ' + ids.join(' ')) } }] } }] })).catch((e) => console.warn('repère dossier', e.message));
    } else if (item.type === 'Projet' && avant.archived && !item.archived) {
      const kids = await withRetry(() => notion(`blocks/${id}/children?page_size=100`)).catch(() => ({ results: [] }));
      const textes = (kids.results || []).map((b) => ((b.paragraph && b.paragraph.rich_text) || []).map((t) => t.plain_text || (t.text && t.text.content) || '').join('')).filter((t) => t.includes('tâches rangées avec le dossier'));
      const ids = [...String(textes[textes.length - 1] || '').matchAll(/\[t:([0-9a-f-]{32,36})\]/gi)].map((x) => x[1]);
      const rouvrir = [];
      for (const tid of [...new Set(ids)]) {
        try { const t = toItem(await withRetry(() => notion('pages/' + tid))); if (t.archived && !t.faitLe) rouvrir.push({ k: 'item', id: tid, set: { archived: false }, pourquoi: 'dossier rouvert' }); } catch { /* introuvable */ }
      }
      const faits = await appliquer(rouvrir);
      effets.push(...faits);
      if (faits.length) bz.rappels = true;
    }
    if (bz.rappels) rappelsApres('fiche ' + id);
  }
  return { item, effets };
}

// ---------- modifier une attente (base Relances) ----------
// action : relance | repondu | recu | clos | retour | date | tard
export async function changerRelance(id, action, opts = {}) {
  if (sansNotion()) return { relance: null, effets: [], coupe: COUPEE }; // RET3 : idem pour une attente
  const row = opts.row || await getRelance(id);
  const cur = await withRetry(() => notion('pages/' + row.id));
  const avant = relanceDe(cur);
  const today = dayParis(new Date());
  const props = {};
  if (action === 'relance') Object.assign(props, relanceProps(avant, today, opts.prochaine));
  else if (action === 'repondu' || action === 'recu') props.Statut = { select: { name: 'Répondu' } };
  else if (action === 'clos') props.Statut = { select: { name: 'Clos' } };
  else if (action === 'tard' && opts.prochaine === null) props['Prochaine relance'] = { date: null }; // 10/11 : « Sans date » (bande du glissement à gauche)
  else if (action === 'date' || action === 'tard') {
    if (!isDay(opts.prochaine)) throw Object.assign(new Error('Date invalide.'), { status: 400 });
    props['Prochaine relance'] = { date: { start: opts.prochaine } };
  } else if (action === 'retour') {
    const a = opts.avant || {};
    if (!STATUTS.includes(a.statut)) throw Object.assign(new Error('Statut inconnu.'), { status: 400 });
    props.Statut = { select: { name: a.statut } };
    if (isDay(a.envoye_le)) props['Envoyé le'] = { date: { start: a.envoye_le } };
    if (isDay(a.prochaine_relance)) props['Prochaine relance'] = { date: { start: a.prochaine_relance } };
    if (Number.isInteger(a.nombre_relances) && a.nombre_relances >= 0) props['Nombre de relances'] = { number: a.nombre_relances };
    // REL2 (api/_coeur/faitSeul.js) : Annuler d'une fermeture seule remet les Notes d'avant (la preuve écrite s'en va)
    if (typeof opts.remettreNotes === 'string') props.Notes = { rich_text: opts.remettreNotes ? [{ text: { content: fin(opts.remettreNotes) } }] : [] };
  } else if (action !== 'notes') throw Object.assign(new Error('Action inconnue.'), { status: 400 });
  if (opts.notes) props.Notes = { rich_text: [{ text: { content: fin((avant.notes ? avant.notes + '\n' : '') + today + ' : ' + opts.notes) } }] };
  if (isDay(opts.prochaine) && action !== 'relance' && !props['Prochaine relance']) props['Prochaine relance'] = { date: { start: opts.prochaine } };
  if (!Object.keys(props).length) throw Object.assign(new Error('Rien à modifier.'), { status: 400 });
  const page = await withRetry(() => notion('pages/' + row.id, 'PATCH', { properties: props }));
  const apres = relanceDe(page);
  let effets = [];
  if (opts.dominos === false) return { relance: apres, avant, effets };
  if (OUVERTE(avant) && !OUVERTE(apres)) {
    const m = await monde({ items: true });
    effets = await appliquer(effetsRelance(avant, apres, m));
    if (effets.length) {
      // repère des tâches rangées avec cette attente : « Annuler » / rouverture les remettra
      const reperes = effets.filter((e) => e.k === 'item').map((e) => '[t:' + e.id + ']').join(' ');
      await withRetry(() => notion('pages/' + row.id, 'PATCH', { properties: { Notes: { rich_text: [{ text: { content: fin((apres.notes ? apres.notes + '\n' : '') + today + ' : tâches rangées avec : ' + reperes) } }] } } })).catch((e) => console.warn('repère', e.message));
      rappelsApres('relance ' + id);
    }
  } else if (!OUVERTE(avant) && OUVERTE(apres)) {
    // attente rouverte (Annuler) : les tâches rangées avec elle reviennent (seulement celles qui n'ont pas été cochées faites)
    // la DERNIÈRE fermeture seulement : si elle venait d'une tâche (« Fermée avec … »), aucune tâche n'est à remettre
    const lignes = String(avant.notes || '').split('\n').filter((l) => l.includes('tâches rangées avec') || l.includes('Fermée avec'));
    const derniere = String(lignes[lignes.length - 1] || '');
    const ids = derniere.includes('tâches rangées avec') ? [...derniere.matchAll(/\[t:([0-9a-f-]{32,36})\]/gi)].map((x) => x[1]) : [];
    const rouvrir = [];
    for (const tid of [...new Set(ids)]) {
      try { const t = toItem(await withRetry(() => notion('pages/' + tid))); if (t.archived && !t.faitLe) rouvrir.push({ k: 'item', id: tid, set: { archived: false }, pourquoi: 'attente rouverte' }); } catch { /* fiche introuvable */ }
    }
    effets = await appliquer(rouvrir);
    if (effets.length) rappelsApres('relance ' + id);
  }
  return { relance: apres, avant, effets };
}
