// /api/mcp — porte d'entrée de Mon QG pour l'appli Claude (connecteur personnalisé, protocole MCP).
// V2 : lecture (journée, projets, journal) + écriture sur les tâches (ajouter, modifier, cocher fait).
// Jamais de suppression : « fait » = case Archivé cochée.
// Accès protégé par une clé secrète (réglage Vercel MCP_KEY), passée dans l'adresse : /api/mcp?key=...
import crypto from 'node:crypto';
import { config, notion, notionErrorMessage, toItem, toProperties, patchItem, withRetry, readBody, DEFAULT_JOURNAL, DOMAINS } from './_lib.js';

const TZ = 'Europe/Paris';
const PROTOCOL = '2025-06-18';
const dayParis = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const txt = (p) => ((p && (p.title || p.rich_text)) || []).map((t) => t.plain_text || '').join('').trim();
const sel = (p) => (p && p.select && p.select.name) || '';
const num = (p) => (p && typeof p.number === 'number' ? p.number : null);
const CASE_NAMES = { 1: 'Tout de suite', 2: 'Important pas pressé', 3: 'Vite fait', 4: 'Peut attendre' };

function keyOk(req) {
  const want = (process.env.MCP_KEY || '').trim();
  if (want.length < 20) return false;
  const url = new URL(req.url, 'http://x');
  const got = url.searchParams.get('key') || '';
  const a = crypto.createHash('sha256').update(got).digest();
  const b = crypto.createHash('sha256').update(want).digest();
  return crypto.timingSafeEqual(a, b);
}

async function allItems() {
  const { dataSource } = config();
  const items = [];
  let cursor; let n = 0;
  do {
    const page = await withRetry(() => notion(`data_sources/${dataSource}/query`, 'POST', {
      page_size: 100,
      filter: { property: 'Archivé', checkbox: { equals: false } },
      ...(cursor ? { start_cursor: cursor } : {})
    }));
    for (const r of page.results || []) if (r.object === 'page' && !r.in_trash) items.push(toItem(r));
    cursor = page.has_more ? page.next_cursor : null;
  } while (cursor && ++n < 30);
  return items;
}


const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// « 2026-11-03T14:00 » (heure de Paris) -> date Notion avec le bon décalage horaire.
function parisDate(s) {
  s = String(s || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})/);
  if (!m) throw Object.assign(new Error('Date invalide : ' + s), { status: 400 });
  const guess = new Date(`${m[1]}T${m[2]}:${m[3]}:00Z`);
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, timeZoneName: 'longOffset' }).formatToParts(guess);
  const off = ((parts.find((p) => p.type === 'timeZoneName') || {}).value || 'GMT+01:00').replace('GMT', '') || '+00:00';
  return `${m[1]}T${m[2]}:${m[3]}:00${off === '' ? '+00:00' : off}`;
}

async function findProject(name) {
  const q = norm(name);
  const projets = (await allItems()).filter((i) => i.type === 'Projet');
  return projets.find((p) => norm(p.title) === q) || projets.find((p) => norm(p.title).includes(q)) || null;
}

const clip = (t) => String(t || '').trim().slice(0, 1900);
const cleanId = (id) => String(id || '').replace(/-/g, '').toLowerCase();
const journalDs = () => (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim();
function nextWeekday(day) {
  const d = new Date(day + 'T12:00:00Z');
  do { d.setUTCDate(d.getUTCDate() + 1); } while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d.toISOString().slice(0, 10);
}

const DEFAULT_RELANCES = '6ec5c175-87f2-42dd-bfdb-7a022f097dec'; // base « Relances » (Notion > Mon QG 2026)
const relancesDs = () => (process.env.NOTION_RELANCES_ID || DEFAULT_RELANCES).trim();
const isDay = (t) => /^\d{4}-\d{2}-\d{2}$/.test(String(t || ''));
function addDays(day, n) { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function relance(page) {
  const p = page.properties || {};
  return {
    id: page.id, dossier: txt(p.Dossier), contact: txt(p.Contact) || null, statut: sel(p.Statut) || null, canal: sel(p.Canal) || null,
    envoye_le: (p['Envoyé le'] && p['Envoyé le'].date && p['Envoyé le'].date.start) || null,
    prochaine_relance: (p['Prochaine relance'] && p['Prochaine relance'].date && p['Prochaine relance'].date.start) || null,
    nombre_relances: num(p['Nombre de relances']) || 0, projet: txt(p.Projet) || null, notes: txt(p.Notes) || null, lien: page.url
  };
}

// ---------- Les outils ----------
const TOOLS = [
  {
    name: 'ma_journee',
    title: 'Ma journée',
    description: "Tâches et rendez-vous Notion de Franck pour aujourd'hui (ou une date donnée), plus les tâches en retard non faites. Triées par case : 1 Tout de suite, 2 Important pas pressé, 3 Vite fait, 4 Peut attendre. Lecture seule.",
    inputSchema: { type: 'object', properties: { date: { type: 'string', description: 'Jour voulu au format AAAA-MM-JJ. Par défaut : aujourd’hui (heure de Paris).' } } },
    annotations: { readOnlyHint: true },
    async run(args) {
      const day = /^\d{4}-\d{2}-\d{2}$/.test(String(args.date || '')) ? args.date : dayParis(new Date());
      const items = await allItems();
      const projets = Object.fromEntries(items.filter((i) => i.type === 'Projet').map((i) => [i.id, i.title]));
      const short = (i) => ({
        id: i.id, titre: i.title, type: i.type, domaine: i.domain || null,
        date: i.date ? i.date.start : null,
        case: i.case ? `${i.case} ${CASE_NAMES[i.case]}` : null,
        duree_min: i.duration, projet: i.parent ? (projets[i.parent] || null) : null, lien: i.url
      });
      const dated = items.filter((i) => i.date && ['Tâche', 'Agenda', 'À trier'].includes(i.type));
      const ofDay = dated.filter((i) => i.date.start.slice(0, 10) === day).sort((a, b) => (a.case || 9) - (b.case || 9));
      const late = dated.filter((i) => i.type !== 'Agenda' && i.date.start.slice(0, 10) < day);
      return { jour: day, du_jour: ofDay.map(short), en_retard: late.map(short), note: 'Rendez-vous Outlook : utiliser le connecteur Microsoft 365.' };
    }
  },
  {
    name: 'mes_projets',
    title: 'Mes projets',
    description: 'Projets Notion de Franck non archivés, avec leur état (À lancer, En cours, En attente), leur domaine et leurs tâches restantes. Lecture seule.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    async run() {
      const items = await allItems();
      const projets = items.filter((i) => i.type === 'Projet');
      return {
        projets: projets.map((p) => {
          const taches = items.filter((t) => t.parent === p.id && t.type !== 'Projet');
          return {
            titre: p.title, etat: p.projState || null, domaine: p.domain || null, lien: p.url,
            id: p.id,
            taches_restantes: taches.map((t) => ({ id: t.id, titre: t.title, date: t.date ? t.date.start : null }))
          };
        })
      };
    }
  },
  {
    name: 'mon_journal',
    title: 'Mon journal',
    description: 'Dernières lignes du Journal Mon QG (bilans du soir, objectifs en cours, activité, mails à valider) des 8 derniers jours. Lecture seule.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    async run() {
      const ds = journalDs();
      const since = dayParis(new Date(Date.now() - 8 * 86400000));
      const d = await withRetry(() => notion(`data_sources/${ds}/query`, 'POST', {
        page_size: 60,
        sorts: [{ property: 'Quand', direction: 'descending' }],
        filter: { or: [
          { property: 'Quand', date: { on_or_after: since } },
          { and: [{ property: 'Type', select: { equals: 'Objectif' } }, { property: 'Statut', select: { equals: 'En cours' } }] }
        ] }
      }));
      return {
        lignes: (d.results || []).map((r) => {
          const p = r.properties || {};
          return {
            id: r.id, type: sel(p.Type), quand: (p.Quand && p.Quand.date && p.Quand.date.start) || null,
            titre: txt(p.Titre), resume: txt(p['Résumé']) || null, statut: sel(p.Statut) || null,
            serie: num(p['Série'])
          };
        })
      };
    }
  },
  {
    name: 'ajouter_tache',
    title: 'Ajouter une tâche',
    description: "Crée une tâche dans Notion (base Liste) pour Franck. Choisis toi-même la case : 1 Tout de suite, 2 Important pas pressé, 3 Vite fait, 4 Peut attendre ; et le domaine : Personnel, Immobilier, Professionnel, Formation. Pour un rendez-vous saisi à la main, type « Agenda ». Confirme ensuite en une phrase.",
    inputSchema: {
      type: 'object',
      required: ['titre'],
      properties: {
        titre: { type: 'string', description: 'Ce qu’il faut faire, court.' },
        date: { type: 'string', description: 'AAAA-MM-JJ, ou AAAA-MM-JJTHH:MM pour une heure précise (heure de Paris).' },
        domaine: { type: 'string', enum: DOMAINS },
        case: { type: 'integer', minimum: 1, maximum: 4 },
        duree_min: { type: 'number', description: 'Durée estimée en minutes.' },
        projet: { type: 'string', description: 'Nom (ou début du nom) du projet parent, si la tâche en fait partie.' },
        type: { type: 'string', enum: ['Tâche', 'Agenda'], description: 'Par défaut : Tâche.' }
      }
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    async run(a) {
      const input = { title: a.titre, type: a.type === 'Agenda' ? 'Agenda' : 'Tâche' };
      if (a.date) input.date = { start: parisDate(a.date) };
      if (a.domaine) input.domain = a.domaine;
      if (a.case) input.case = a.case;
      if (a.duree_min) input.duration = a.duree_min;
      let projetTrouve = null;
      if (a.projet) {
        const p = await findProject(a.projet);
        if (p) { input.parent = p.id; projetTrouve = p.title; }
      }
      const { dataSource } = config();
      const created = await withRetry(() => notion('pages', 'POST', {
        parent: { type: 'data_source_id', data_source_id: dataSource },
        properties: toProperties(input)
      }));
      const it = toItem(created);
      return { cree: true, id: it.id, titre: it.title, date: it.date ? it.date.start : null, case: it.case, domaine: it.domain || null,
        projet: projetTrouve, projet_non_trouve: a.projet && !projetTrouve ? a.projet : undefined, lien: it.url };
    }
  },
  {
    name: 'modifier_tache',
    title: 'Modifier ou cocher une tâche',
    description: "Modifie une tâche existante de Franck : la marquer faite (fait=true coche « Archivé », rien n'est supprimé), changer sa date, sa case, son domaine ou son titre. Donne l'id (vu dans ma_journee ou mes_projets) ; sinon donne le titre et l'outil cherche parmi les tâches non faites. Si plusieurs tâches correspondent, il renvoie la liste : demande alors laquelle à Franck.",
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        titre_recherche: { type: 'string', description: 'Mots du titre, si pas d’id.' },
        fait: { type: 'boolean' },
        nouveau_titre: { type: 'string' },
        date: { type: 'string', description: 'AAAA-MM-JJ ou AAAA-MM-JJTHH:MM ; chaîne vide pour retirer la date.' },
        case: { type: 'integer', minimum: 1, maximum: 4 },
        domaine: { type: 'string', enum: DOMAINS }
      }
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    async run(a) {
      let id = a.id;
      if (!id) {
        const q = norm(a.titre_recherche || '');
        if (!q) throw new Error('Il faut un id ou des mots du titre.');
        const found = (await allItems()).filter((i) => i.type !== 'Projet' && norm(i.title).includes(q));
        if (!found.length) return { modifie: false, raison: 'Aucune tâche non faite ne correspond à « ' + a.titre_recherche + ' ».' };
        if (found.length > 1) return { modifie: false, raison: 'Plusieurs tâches correspondent, demande laquelle.', choix: found.slice(0, 8).map((i) => ({ id: i.id, titre: i.title, date: i.date ? i.date.start : null })) };
        id = found[0].id;
      }
      const body = {};
      if (typeof a.fait === 'boolean') body.archived = a.fait;
      if (a.nouveau_titre) body.title = a.nouveau_titre;
      if (typeof a.date === 'string') body.date = a.date ? { start: parisDate(a.date) } : null;
      if (a.case) body.case = a.case;
      if (a.domaine) body.domain = a.domaine;
      const it = await withRetry(() => patchItem(id, body));
      return { modifie: true, id: it.id, titre: it.title, fait: it.archived, date: it.date ? it.date.start : null, case: it.case, domaine: it.domain || null };
    }
  },
  {
    name: 'noter_bilan',
    title: 'Noter le bilan du soir',
    description: "À la fin du bilan du soir avec Franck : écrit (ou met à jour) la ligne Bilan du Journal Mon QG pour le prochain jour de semaine, calcule la série de jours d'affilée, et ajoute la ligne Activité « Bilan fait avec Franck ».",
    inputSchema: {
      type: 'object', required: ['priorite_demain', 'resume'],
      properties: {
        priorite_demain: { type: 'string', description: 'Sa priorité pour demain, en une phrase.' },
        resume: { type: 'string', description: 'Constat court et bienveillant de la journée (et objectifs de la semaine le vendredi).' }
      }
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    async run(a) {
      const ds = journalDs();
      const today = dayParis(new Date());
      const target = nextWeekday(today);
      const d = await withRetry(() => notion(`data_sources/${ds}/query`, 'POST', {
        page_size: 5, sorts: [{ property: 'Quand', direction: 'descending' }],
        filter: { and: [{ property: 'Type', select: { equals: 'Bilan' } }, { property: 'Quand', date: { on_or_before: target } }] }
      }));
      const rows = (d.results || []).map((r) => ({ id: r.id, quand: ((r.properties.Quand || {}).date || {}).start || '', serie: num(r.properties['Série']) }));
      const same = rows.find((r) => r.quand.slice(0, 10) === target);
      const prev = rows.find((r) => r.quand.slice(0, 10) < target);
      const serie = same && same.serie ? same.serie : (prev && prev.quand.slice(0, 10) === today ? (prev.serie || 0) + 1 : 1);
      const props = {
        Titre: { title: [{ text: { content: clip(a.priorite_demain) } }] },
        'Résumé': { rich_text: [{ text: { content: clip(a.resume) } }] },
        Type: { select: { name: 'Bilan' } },
        Quand: { date: { start: target } },
        'Série': { number: serie }
      };
      if (same) await withRetry(() => notion('pages/' + same.id, 'PATCH', { properties: props }));
      else await withRetry(() => notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: ds }, properties: props }));
      await withRetry(() => notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: ds }, properties: {
        Titre: { title: [{ text: { content: 'Bilan fait avec Franck' } }] }, Type: { select: { name: 'Activité' } }, Quand: { date: { start: new Date().toISOString() } }
      } }));
      return { ok: true, pour_le: target, serie, ligne: same ? 'mise à jour' : 'créée' };
    }
  },
  {
    name: 'noter_journal',
    title: 'Noter dans le journal',
    description: "Écrit une ligne dans le Journal Mon QG : une Activité (ce qui vient d'être fait), ou un Objectif (nouvelle mission : Statut En cours, Étape 1 à 4, Tour 1 à 3, Résumé = où on en est). Pour mettre à jour un objectif existant, donne son id (vu dans mon_journal) ; Statut Terminé à la fin.",
    inputSchema: {
      type: 'object', required: ['type'],
      properties: {
        type: { type: 'string', enum: ['Activité', 'Objectif'] },
        id: { type: 'string', description: 'Ligne existante à mettre à jour (objectif).' },
        titre: { type: 'string' },
        resume: { type: 'string' },
        statut: { type: 'string', enum: ['En cours', 'Terminé'] },
        etape: { type: 'integer', minimum: 1, maximum: 4 },
        tour: { type: 'integer', minimum: 1, maximum: 3 }
      }
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    async run(a) {
      const ds = journalDs();
      const props = {};
      if (a.titre) props.Titre = { title: [{ text: { content: clip(a.titre) } }] };
      if (a.resume) props['Résumé'] = { rich_text: [{ text: { content: clip(a.resume) } }] };
      if (a.statut) props.Statut = { select: { name: a.statut } };
      if (a.etape) props['Étape'] = { number: a.etape };
      if (a.tour) props.Tour = { number: a.tour };
      if (a.id) {
        if (!/^[0-9a-f-]{32,36}$/i.test(a.id)) throw new Error('Identifiant invalide.');
        const cur = await withRetry(() => notion('pages/' + a.id));
        if (cleanId(cur.parent && cur.parent.data_source_id) !== cleanId(ds)) throw new Error('Cette ligne n’est pas dans le Journal Mon QG.');
        await withRetry(() => notion('pages/' + a.id, 'PATCH', { properties: props }));
        return { ok: true, id: a.id, ligne: 'mise à jour' };
      }
      if (!a.titre) throw new Error('Il faut un titre.');
      props.Type = { select: { name: a.type } };
      props.Quand = { date: { start: new Date().toISOString() } };
      if (a.type === 'Objectif' && !a.statut) props.Statut = { select: { name: 'En cours' } };
      const created = await withRetry(() => notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: ds }, properties: props }));
      return { ok: true, id: created.id, ligne: 'créée' };
    }
  },
  {
    name: 'mes_relances',
    title: 'Mes relances',
    description: "Dossiers où Franck attend une réponse (base Relances) : ceux à relancer aujourd'hui ou en retard d'abord, puis les autres en attente. Lecture seule.",
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    async run() {
      const today = dayParis(new Date());
      const d = await withRetry(() => notion(`data_sources/${relancesDs()}/query`, 'POST', {
        page_size: 100, sorts: [{ property: 'Prochaine relance', direction: 'ascending' }],
        filter: { or: [{ property: 'Statut', select: { equals: 'En attente' } }, { property: 'Statut', select: { equals: 'Relancé' } }] }
      }));
      const all = (d.results || []).map(relance);
      return { aujourdhui: today, a_relancer: all.filter((r) => r.prochaine_relance && r.prochaine_relance.slice(0, 10) <= today), en_attente: all.filter((r) => !r.prochaine_relance || r.prochaine_relance.slice(0, 10) > today) };
    }
  },
  {
    name: 'ajouter_relance',
    title: 'Suivre une relance',
    description: "Ajoute un dossier à suivre dans la base Relances (Franck attend une réponse de quelqu'un). Par défaut : envoyé aujourd'hui, prochaine relance dans 7 jours.",
    inputSchema: {
      type: 'object', required: ['dossier'],
      properties: {
        dossier: { type: 'string', description: 'Ce qu’on attend, court.' },
        contact: { type: 'string' },
        envoye_le: { type: 'string', description: 'AAAA-MM-JJ, par défaut aujourd’hui.' },
        prochaine_relance: { type: 'string', description: 'AAAA-MM-JJ, par défaut dans 7 jours.' },
        canal: { type: 'string', enum: ['Mail', 'Téléphone', 'Courrier', 'Autre'] },
        projet: { type: 'string' },
        notes: { type: 'string' }
      }
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    async run(a) {
      const envoye = isDay(a.envoye_le) ? a.envoye_le : dayParis(new Date());
      const props = {
        Dossier: { title: [{ text: { content: clip(a.dossier) } }] },
        'Envoyé le': { date: { start: envoye } },
        'Prochaine relance': { date: { start: isDay(a.prochaine_relance) ? a.prochaine_relance : addDays(envoye, 7) } },
        Statut: { select: { name: 'En attente' } },
        'Nombre de relances': { number: 0 }
      };
      if (a.contact) props.Contact = { rich_text: [{ text: { content: clip(a.contact) } }] };
      if (a.canal) props.Canal = { select: { name: a.canal } };
      if (a.projet) props.Projet = { rich_text: [{ text: { content: clip(a.projet) } }] };
      if (a.notes) props.Notes = { rich_text: [{ text: { content: clip(a.notes) } }] };
      const c = await withRetry(() => notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: relancesDs() }, properties: props }));
      return Object.assign({ cree: true }, relance(c));
    }
  },
  {
    name: 'modifier_relance',
    title: 'Mettre à jour une relance',
    description: "Met à jour un dossier de la base Relances : action « relance » (Franck vient de relancer : compteur +1, prochaine relance dans 7 jours sauf date donnée), « repondu » (la réponse est arrivée), « clos » (abandonné), ou simplement une nouvelle date. Donne l'id (vu dans mes_relances) ou des mots du dossier ; si plusieurs correspondent, demande lequel.",
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        recherche: { type: 'string', description: 'Mots du dossier ou du contact, si pas d’id.' },
        action: { type: 'string', enum: ['relance', 'repondu', 'clos', 'date'] },
        prochaine_relance: { type: 'string', description: 'AAAA-MM-JJ' },
        notes: { type: 'string' }
      }
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    async run(a) {
      let row;
      if (a.id) {
        const cur = await withRetry(() => notion('pages/' + a.id));
        if (cleanId(cur.parent && cur.parent.data_source_id) !== cleanId(relancesDs())) throw new Error('Cette fiche n’est pas dans la base Relances.');
        row = relance(cur);
      } else {
        const q = norm(a.recherche || '');
        if (!q) throw new Error('Il faut un id ou des mots du dossier.');
        const d = await withRetry(() => notion(`data_sources/${relancesDs()}/query`, 'POST', { page_size: 100,
          filter: { or: [{ property: 'Statut', select: { equals: 'En attente' } }, { property: 'Statut', select: { equals: 'Relancé' } }] } }));
        const found = (d.results || []).map(relance).filter((r) => norm(r.dossier + ' ' + (r.contact || '')).includes(q));
        if (!found.length) return { modifie: false, raison: 'Aucune relance en cours ne correspond à « ' + a.recherche + ' ».' };
        if (found.length > 1) return { modifie: false, raison: 'Plusieurs relances correspondent, demande laquelle.', choix: found.slice(0, 8) };
        row = found[0];
      }
      const today = dayParis(new Date());
      const props = {};
      if (a.action === 'relance') {
        props.Statut = { select: { name: 'Relancé' } };
        props['Envoyé le'] = { date: { start: today } };
        props['Nombre de relances'] = { number: (row.nombre_relances || 0) + 1 };
        props['Prochaine relance'] = { date: { start: isDay(a.prochaine_relance) ? a.prochaine_relance : addDays(today, 7) } };
      } else if (a.action === 'repondu' || a.action === 'clos') {
        props.Statut = { select: { name: a.action === 'repondu' ? 'Répondu' : 'Clos' } };
      }
      if (a.action !== 'relance' && isDay(a.prochaine_relance)) props['Prochaine relance'] = { date: { start: a.prochaine_relance } };
      if (a.notes) props.Notes = { rich_text: [{ text: { content: clip(((row.notes ? row.notes + '\n' : '') + today + ' : ' + a.notes)) } }] };
      if (!Object.keys(props).length) throw new Error('Rien à modifier.');
      const u = await withRetry(() => notion('pages/' + row.id, 'PATCH', { properties: props }));
      return Object.assign({ modifie: true }, relance(u));
    }
  }
];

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
      serverInfo: { name: 'mon-qg', title: 'Mon QG', version: '2.3.0' },
      instructions: "Mon QG : tâches, projets et journal de Franck (Notion). Réponses courtes en français. Tu peux ajouter, modifier et cocher des tâches, écrire dans le Journal (bilan, objectif, activité) et suivre les relances. Jamais de suppression."
    });
  }
  if (method === 'ping') return ok(id, {});
  if (method === 'tools/list') {
    return ok(id, { tools: TOOLS.map(({ run, ...t }) => t) });
  }
  if (method === 'tools/call') {
    const tool = TOOLS.find((t) => t.name === params.name);
    if (!tool) return fail(id, -32602, 'Outil inconnu : ' + params.name);
    try {
      const data = await tool.run(params.arguments || {});
      return ok(id, { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data });
    } catch (e) {
      return ok(id, { isError: true, content: [{ type: 'text', text: e.status ? notionErrorMessage(e) : 'Erreur : ' + e.message }] });
    }
  }
  return fail(id, -32601, 'Méthode inconnue : ' + method);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!keyOk(req)) { res.statusCode = 401; return res.end('Clé manquante ou incorrecte.'); }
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
