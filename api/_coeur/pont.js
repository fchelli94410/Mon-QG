// Cœur de Mon QG — pont entre les outils de Claude et de l'oral (api/mcp.js ; la voix directe a été retirée le 03/12/2026) et le cœur.
// Pendant la transition, l'ancienne appli lit encore Notion : les outils écrivent toujours dans Notion comme avant,
// mais ils demandent d'abord au cœur si la chose existe déjà (mêmes règles anti-doublon que l'écran), puis
// inscrivent dans le cœur ce qu'ils viennent de créer ou de changer (lié par l'identifiant Notion).
// Le cœur ne bloque jamais un outil : s'il ne répond pas, l'outil fait comme avant et la synchro rattrape plus tard.

import { coeur } from './index.js';
import { baseActive } from './base.js';
import { comparer, empreinte } from './texte.js';
import { jourParis } from './dates.js';

let baseImposee = null; // tests : base en mémoire
export const brancherBase = (b) => { baseImposee = b; };
const c = () => coeur({ qui: 'claude', ...(baseImposee ? { base: baseImposee } : {}) });
const actif = () => (baseImposee || baseActive()) && !process.env.COEUR_SANS_PONT;
const prudent = async (fn, defaut = null) => { if (!actif()) return defaut; try { return await fn(); } catch (e) { console.warn('cœur (pont) :', e.message); return defaut; } };
const jour = (d) => (d ? String(d).slice(0, 10) : null);

// Avant de créer une tâche : { verdict: 'meme' | 'doute' | 'nouveau', proche: { id, titre, date, notion_id } }
export const verdictTache = (titre) => prudent(async () => {
  const ouvertes = await c().base.lire('qg_taches', { statut: 'ouverte' });
  const v = comparer(titre, ouvertes);
  return { verdict: v.verdict, proche: v.element ? { id: v.element.notion_id || v.element.id, titre: v.element.titre, date: v.element.date } : null };
});

export const tacheCreee = (item, a = {}) => prudent(async () => {
  const k = c();
  const r = await k.creerTache({ titre: item.title, detail: a.detail || item.detail || null, date: jour(item.date && item.date.start), notion_id: item.id, source: 'claude', forcer: true });
  // même clé qu'une tâche déjà ouverte : la fiche Notion est retenue comme doublon de celle-ci (jamais recréée ensuite)
  if (r.tache && r.tache.notion_id !== item.id) await k.base.etatEcrire('alias:' + item.id, { table: 'qg_taches', id: r.tache.id });
  return r;
});

async function tacheDuCoeur(notionId) {
  const l = await c().base.lire('qg_taches', { notion_id: notionId });
  return l.find((t) => t.statut === 'ouverte') || l[0] || null;
}

// Après modifier_tache : on reporte dans le cœur ce qui a changé (fait, abandon, date, titre).
export const tacheModifiee = (notionId, { fait, abandon, date, titre } = {}) => prudent(async () => {
  const k = c();
  const t = await tacheDuCoeur(notionId);
  if (!t) return null;
  if (abandon === true) return k.supprimerTache(t.id);
  if (fait === true) return k.terminerTache(t.id);
  if (fait === false && t.statut !== 'ouverte') await k.rouvrirTache(t.id);
  if (date !== undefined) await k.deplacerTache(t.id, jour(date));
  if (titre) await k.base.modifier('qg_taches', t.id, { titre, cle: empreinte(titre) || t.cle });
  return true;
});

// Avant de créer une relance : même personne déjà attendue, ou même attente formulée autrement ?
export const verdictRelance = ({ dossier, contact }) => prudent(async () => {
  const { memeContact } = await import('./index.js');
  const ouvertes = (await c().base.lire('qg_relances', { statut: 'ouverte' })).filter((r) => r.genre === 'attente');
  const memePersonne = contact ? ouvertes.filter((r) => memeContact(r.contact, contact)) : [];
  const v = comparer(dossier, memePersonne.length ? memePersonne : ouvertes, (r) => r.objet);
  const verdict = v.verdict === 'meme' ? 'meme' : (v.verdict === 'doute' || memePersonne.length) ? 'doute' : 'nouveau';
  const p = v.element || memePersonne[0] || null;
  return { verdict, proche: p ? { id: p.notion_id || p.id, dossier: p.objet, contact: p.contact, prochaine_relance: p.prochaine } : null };
});

export const relanceCreee = (row) => prudent(() => c().creerRelance({
  objet: row.dossier, contact: row.contact, envoye_le: row.envoye_le || jourParis(), prochaine: row.prochaine_relance || undefined,
  notion_id: row.id, source: 'claude', forcer: true
}));

// Après modifier_relance : relancé (+1), répondu ou clos (fermée), nouvelle date.
export const relanceModifiee = (notionId, action, prochaine) => prudent(async () => {
  const k = c();
  const r = (await k.base.lire('qg_relances', { notion_id: notionId }))[0];
  if (!r) return null;
  if (action === 'repondu') return k.fermerRelance(r.id, 'reponse');
  if (action === 'clos') return k.fermerRelance(r.id, 'abandon');
  if (action === 'relance') { await k.relanceEnvoyee(r.id); if (prochaine) await k.reporterRelance(r.id, prochaine); return true; }
  if (action === 'date' && prochaine) return k.reporterRelance(r.id, prochaine);
  return null;
});

// 28/11 : Claude (appli Claude) voit les questions Oui/Non de Mon QG dans lire_en_premier et y répond
// pour Franck avec repondre_question : mêmes questions, même effet que sur l'écran (rendez-vous posé, doublon réuni…).
export const questionsOuvertes = (n = 5) => prudent(async () => {
  const { presenter } = await import('./api.js');
  const k = c();
  const [qs, taches, relances] = await Promise.all([k.base.lire('qg_questions', { statut: 'ouverte' }), k.base.lire('qg_taches', { statut: 'ouverte' }), k.base.lire('qg_relances', { statut: 'ouverte' })]);
  return qs.sort((a, b) => String(a.cree_le || a.posee_le).localeCompare(String(b.cree_le || b.posee_le)))
    .map((q) => ({ q, p: presenter(q, { taches, relances }) })).filter(({ p }) => !p.inutile).slice(0, n)
    .map(({ q, p }) => ({ id: q.id, sujet: p.titre, question: p.sous || q.texte, choix: q.choix || ['Oui', 'Non'] }));
}, []);

export async function repondreQuestion(id, choix) {
  if (!actif()) return { ok: false, message: 'Le cœur de Mon QG ne répond pas : réponds depuis l’accueil de l’appli.' };
  const { agir } = await import('./api.js');
  const k = coeur({ qui: 'claude', ...(baseImposee ? { base: baseImposee } : {}) });
  const q = await k.base.un('qg_questions', 'id', id);
  if (!q) return { ok: false, message: 'Question introuvable' };
  if (!(q.choix || ['Oui', 'Non']).includes(choix)) return { ok: false, message: `Choix possibles : ${(q.choix || ['Oui', 'Non']).join(', ')}` };
  return agir({ action: 'repondre', id, choix }, k);
}

// 28/11 : demandes dites au micro ou à Siri que seul Claude peut faire (mail à écrire, document à chercher…)
export const demandesPourClaude = () => prudent(async () => (await c().demandesPourClaude()).slice(0, 10).map((d) => ({ id: d.id, demande: d.texte, le: d.jour })), []);
export async function demandeFaite(id, compteRendu) {
  if (!actif()) return { ok: false, message: 'Le cœur de Mon QG ne répond pas.' };
  try { const r = await c().demandeFaite(id, compteRendu); return { ok: true, message: `Cochée : ${r.texte}` }; }
  catch (e) { return { ok: false, message: e.message }; }
}
