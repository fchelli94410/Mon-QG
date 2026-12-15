// Cœur de Mon QG — porte des outils de Claude (api/mcp.js) : phase 2 de la bascule (03/12/2026).
// Claude LIT et ÉCRIT d'abord dans le cœur (la vérité) ; Notion ne reçoit qu'une copie, faite ensuite par mcp.js.
// Une tâche ou une attente se retrouve par son id du cœur, par l'id de sa copie Notion, ou par un alias de doublon :
// les anciens ids (vus dans une discussion Claude plus ancienne) marchent donc toujours.

import { coeur } from './index.js';
import { baseActive } from './base.js';
import { sansAccents } from './texte.js';
import { jourParis } from './dates.js';
import { lienMail } from './regles.js';
import { lienPC } from '../_outlookpc.js';
import { carteClaire } from './carteClaire.js';

let baseImposee = null; // tests : base en mémoire
export const brancherBase = (b) => { baseImposee = b; };
export const actif = () => !!(baseImposee || baseActive()) && !process.env.COEUR_SANS_PONT;
export const k = () => coeur({ qui: 'claude', ...(baseImposee ? { base: baseImposee } : {}) });

const norm = (s) => sansAccents(String(s || '')).toLowerCase().replace(/\s+/g, ' ').trim();
const jour = (d) => (d ? String(d).slice(0, 10) : null);

async function parId(table, id) {
  if (!id) return null;
  const c = k();
  const direct = await c.base.un(table, 'id', id).catch(() => null);
  if (direct) return direct;
  const parNotion = (await c.base.lire(table, { notion_id: id })).sort((a, b) => (a.statut === 'ouverte' ? -1 : 1) - (b.statut === 'ouverte' ? -1 : 1))[0];
  if (parNotion) return parNotion;
  const alias = (await c.base.etats('alias:' + id))[''];
  return alias && alias.table === table ? c.base.un(table, 'id', alias.id) : null;
}
export const tacheParId = (id) => parId('qg_taches', id);
export const relanceParId = (id) => parId('qg_relances', id);

// Tâches ouvertes dont le titre contient ces mots
export async function chercherTaches(mots) {
  const q = norm(mots);
  if (!q) return [];
  return (await k().base.lire('qg_taches', { statut: 'ouverte' })).filter((t) => norm(t.titre).includes(q) || norm(carteClaire(t).titre).includes(q)); // C153 : aussi le titre vu à l'écran
}
export async function chercherRelances(mots) {
  const q = norm(mots);
  if (!q) return [];
  return (await k().base.lire('qg_relances', { statut: 'ouverte' })).filter((r) => norm(`${r.objet} ${r.contact || ''}`).includes(q));
}

// CLA1 (G55) : le lien du mail d'une tâche est celui qui ouvre l'appli (/api/home?op=ouvrirmail), jamais Outlook web
export const lienMailAppli = (t) => lienPC(lienMail(t) || '');
// Vue courte d'une tâche / d'une attente pour Claude (noms de dossiers fournis par l'appelant : fiches Notion)
export const courteTache = (t, dossiers = {}) => ({
  id: t.id, titre: t.titre, ...(carteClaire(t).titre !== t.titre ? { titre_ecran: carteClaire(t).titre } : {}), date: t.date || null, detail: t.detail || null,
  dossier: t.dossier_id ? (dossiers[t.dossier_id] || null) : null, ...(lienMailAppli(t) ? { mail: lienMailAppli(t) } : {})
});
export const courteRelance = (r, dossiers = {}) => ({
  id: r.id, genre: r.genre === 'echeance' ? 'échéance (date butoir)' : 'attente (j’attends une réponse)',
  dossier: r.objet, contact: r.contact || null, envoye_le: r.envoye_le || null, prochaine_relance: r.prochaine || null,
  nombre_relances: r.nb_relances || 0, ...(r.dossier_id ? { rattachee_a: dossiers[r.dossier_id] || null } : {})
});

// Journée : la liste ordonnée de l'écran (TAC8), puis tâches du jour, en retard, attentes et échéances arrivées à date
export async function journee(day = jourParis()) {
  const c = k();
  const { horsListe, attentesVisibles } = await import('./technique.js'); // C146 : les pannes de robots sont dans lire_en_premier
  const [taches, relances] = await Promise.all([c.base.lire('qg_taches', { statut: 'ouverte' }).then((l) => l.filter((t) => !horsListe(t))), c.base.lire('qg_relances', { statut: 'ouverte' }).then(attentesVisibles)]);
  // TAC8 : même ordre que l'écran (règle unique ordreListe, appliquée par maJournee)
  const { maJournee } = await import('./regles.js');
  await (await import('./estimations.js')).avecRangs(c.base, { taches, relances }); // TAC12, TAC13 : même ordre que l'écran
  const lignes = maJournee({ taches, relances }, day).lignes;
  const rang = new Map(lignes.map((l, i) => [l.id, i]));
  const ordre = (a, b) => (rang.get(a.id) ?? 1e9) - (rang.get(b.id) ?? 1e9);
  return {
    // LA liste de l'écran (« Tout voir ») : même contenu, même ordre (échéances de la veille comprises) ; à lire en premier
    liste: lignes.map((l) => ({ id: l.id, genre: l.genre, titre: l.genre === 'relance' ? (l.objet || l.titre) : l.titre, ...(l.contact ? { contact: l.contact } : {}),
      ...(l.detail ? { detail: l.detail } : {}), ...(l.retard > 0 ? { retard_jours: l.retard } : {}), ...(l.echeance_le ? { date_butoir: l.echeance_le } : {}) })),
    du_jour: taches.filter((t) => t.date === day).sort(ordre),
    en_retard: taches.filter((t) => t.date && t.date < day).sort(ordre),
    a_relancer: relances.filter((r) => r.prochaine && r.prochaine <= day).sort(ordre)
  };
}

export async function relancesOuvertes(day = jourParis()) {
  const l = await k().base.lire('qg_relances', { statut: 'ouverte' });
  return { a_relancer: l.filter((r) => r.prochaine && r.prochaine <= day), en_attente: l.filter((r) => !r.prochaine || r.prochaine > day) };
}

export async function tachesParDossier() {
  const out = {};
  for (const t of await k().base.lire('qg_taches', { statut: 'ouverte' })) if (t.dossier_id) (out[t.dossier_id] = out[t.dossier_id] || []).push(t);
  return out;
}

// Création par Claude : la vérification « déjà là ? » est faite avant (verdictTache / verdictRelance) ; ici on crée.
// Une tâche identique ouverte au même instant est retrouvée (clé unique) : { cree: false, tache }.
export async function creerTache({ titre, detail = null, date = null, heure = /** @type {string | null} */ (null), dossier_id = null, mail_lien = null, noublie = /** @type {string | null} */ (null) }) {
  const r = await k().creerTache({
    titre, detail: [detail, heure ? `Prévu à ${heure.replace(':', ' h ')}` : ''].filter(Boolean).join(' · ') || null,
    date: jour(date), dossier_id, mail_lien, source: 'claude', forcer: true
  });
  if (r.action === 'cree' && typeof noublie === 'string' && noublie.trim()) await (await import('./noublie.js')).noterNoublie(k().base, r.tache.id, noublie); // ECR7
  return { cree: r.action === 'cree', tache: r.tache };
}

// genre 'echeance' (03/12) : date butoir = prochaine ; le cœur vérifie les doublons (forcer seulement si Franck a confirmé).
export async function creerRelance({ objet, contact = null, envoye_le = null, prochaine = null, dossier_id = null, genre = 'attente', forcer = true }) {
  const echeance = genre === 'echeance';
  const r = await k().creerRelance({ objet, contact, envoye_le: jour(envoye_le) || jourParis(), prochaine: jour(prochaine) || undefined, dossier_id, source: 'claude',
    ...(echeance ? { genre: 'echeance' } : {}), forcer: echeance ? forcer : true });
  return { cree: r.action === 'cree', relance: r.relance || null, ...(r.action === 'question' ? { question: r.question } : {}) };
}

export async function lierNotion(table, id, notionId) {
  if (!id || !notionId) return;
  const c = k();
  const el = await c.base.un(table, 'id', id);
  if (el && !el.notion_id) await c.base.modifier(table, id, { notion_id: notionId }, el.version).catch(() => {});
}

// Modification par Claude : fait, effacer, date (null = « Un jour »), titre, détail.
/**
 * @param {any} t
 * @param {{ fait?: boolean, effacer?: boolean, date?: string | null, titre?: string, detail?: string | null, noublie?: string, dominos?: boolean }} [modifs] dominos false = sans domino (C121 : « Changer » tâche → attente)
 */
export async function modifierTache(t, { fait, effacer, date, titre, detail, noublie, dominos = true } = {}) {
  const c = k();
  if (typeof noublie === 'string') await (await import('./noublie.js')).noterNoublie(c.base, t.id, noublie); // ECR7 (vide = effacé)
  const o = { dominos };
  if (effacer === true) return (await c.supprimerTache(t.id, o)).tache;
  if (fait === true) return (await c.terminerTache(t.id, o)).tache;
  if (fait === false && t.statut !== 'ouverte') await c.rouvrirTache(t.id, o);
  if (date !== undefined) await c.deplacerTache(t.id, jour(date), o);
  const patch = {};
  if (titre) patch.titre = String(titre).trim().slice(0, 120);
  if (typeof detail === 'string') patch.detail = detail.trim() || null;
  if (Object.keys(patch).length) {
    const x = await c.base.un('qg_taches', 'id', t.id);
    try { await c.base.modifier('qg_taches', t.id, patch, x.version); }
    catch (e) { if (e.conflit) throw new Error('Une tâche avec ce titre est déjà ouverte : rien changé'); throw e; }
  }
  return c.base.un('qg_taches', 'id', t.id);
}

// action : relance (Franck vient de relancer) | repondu | clos | date | notes
export async function modifierRelance(r, action, { prochaine = null, notes = null } = {}) {
  const c = k();
  if (action === 'repondu') await c.fermerRelance(r.id, 'reponse');
  else if (action === 'clos') await c.fermerRelance(r.id, 'abandon');
  else if (action === 'relance') { await c.relanceEnvoyee(r.id); if (prochaine) await c.reporterRelance(r.id, jour(prochaine)); }
  else if (action === 'date' && prochaine) await c.reporterRelance(r.id, jour(prochaine));
  if (notes) await c.commenter('qg_relances', r.id, notes).catch(() => {});
  return c.base.un('qg_relances', 'id', r.id);
}


// Tout ce qui est ouvert dans un dossier (fiche Notion = id du dossier)
export async function duDossier(dossierId) {
  const c = k();
  const [taches, relances] = await Promise.all([c.base.lire('qg_taches', { statut: 'ouverte', dossier_id: dossierId }), c.base.lire('qg_relances', { statut: 'ouverte', dossier_id: dossierId })]);
  return { taches_ouvertes: taches.map((t) => courteTache(t)), attentes: relances.map((r) => courteRelance(r)) };
}

// Une échéance ou une attente traitée avec Claude est décalée dans la même action (id, id Notion ou mots)
export async function decalerRelance(cle, date) {
  const direct = /^[0-9a-f-]{20,}$/i.test(String(cle || '')) ? await relanceParId(cle) : null;
  const l = direct ? [direct] : (await chercherRelances(cle)).slice(0, 7);
  if (l.length !== 1) return { ok: false, trouve: l.length, choix: l.slice(0, 6).map((r) => courteRelance(r)) };
  await k().reporterRelance(l[0].id, date);
  return { ok: true, relance: l[0] };
}
