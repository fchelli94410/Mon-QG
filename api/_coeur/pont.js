// Cœur de Mon QG — pont entre les outils de Claude et de l'oral (api/mcp.js ; la voix directe a été retirée le 03/12/2026) et le cœur.
// Pendant la transition, l'ancienne appli lit encore Notion : les outils écrivent toujours dans Notion comme avant,
// mais ils demandent d'abord au cœur si la chose existe déjà (mêmes règles anti-doublon que l'écran), puis
// inscrivent dans le cœur ce qu'ils viennent de créer ou de changer (lié par l'identifiant Notion).
// Le cœur ne bloque jamais un outil : s'il ne répond pas, l'outil fait comme avant et la synchro rattrape plus tard.

import { coeur } from './index.js';
import { baseActive } from './base.js';
import { comparer, cleTexte } from './texte.js';
import { jourParis } from './dates.js';
import { relanceDuCoeur } from './robots.js';
import { RE_REPERES_MOI as RE_MOI } from '../_config.js';

let baseImposee = null; // tests : base en mémoire
export const brancherBase = (b) => { baseImposee = b; };
const c = () => coeur({ qui: 'claude', ...(baseImposee ? { base: baseImposee } : {}) });
const actif = () => (baseImposee || baseActive()) && !process.env.COEUR_SANS_PONT;
const prudent = async (fn, defaut = /** @type {any} */ (null)) => { if (!actif()) return defaut; try { return await fn(); } catch (e) { console.warn('cœur (pont) :', e.message); return defaut; } };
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

// Après modifier_tache : on reporte dans le cœur ce qui a changé (fait, effacer, date, titre).
/**
 * @param {string} notionId
 * @param {{ fait?: boolean, effacer?: boolean, date?: string | null, titre?: string, dominos?: boolean }} [modifs] dominos false = sans domino (C121)
 */
export const tacheModifiee = (notionId, { fait, effacer, date, titre, dominos = true } = {}) => prudent(async () => {
  const k = c();
  const t = await tacheDuCoeur(notionId);
  if (!t) return null;
  const o = { dominos };
  if (effacer === true) return k.supprimerTache(t.id, o);
  if (fait === true) return k.terminerTache(t.id, o);
  if (fait === false && t.statut !== 'ouverte') await k.rouvrirTache(t.id, o);
  if (date !== undefined) await k.deplacerTache(t.id, jour(date), o);
  if (titre) await k.base.modifier('qg_taches', t.id, { titre, cle: cleTexte(titre) || t.cle });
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

// 05/12 (audit 12, M2) : la copie dans le cœur n'est plus avalée en silence : 3 essais, puis trace « copie-ratee:<notion_id> »
// (rattrapée par la synchro Notion → cœur) et { action: 'echec' } rendu à l'outil (avant : null, comme si tout allait bien).
export async function relanceCreee(row) {
  if (!actif()) return null;
  const donnees = { objet: row.dossier, contact: row.contact, envoye_le: row.envoye_le || jourParis(), prochaine: row.prochaine_relance || undefined, notion_id: row.id, source: 'claude', forcer: true };
  let err = null;
  for (let i = 0; i < 3; i++) { try { return await c().creerRelance(donnees); } catch (e) { err = e; } }
  const erreur = (err && err.message) || String(err);
  console.error('cœur (pont) : copie de la relance ratée', row.id, erreur);
  await c().base.etatEcrire('copie-ratee:' + row.id, { table: 'qg_relances', notion_id: row.id, objet: row.dossier || null, erreur, le: jourParis() }).catch((e) => console.error('cœur (pont) : trace de la copie ratée impossible', e.message));
  return { action: 'echec', erreur };
}

// Après modifier_relance : relancé (+1), répondu ou clos (fermée), nouvelle date.
export const relanceModifiee = (notionId, action, prochaine) => prudent(async () => {
  const k = c();
  const r = await relanceDuCoeur(k.base, notionId); // audit 12 (M2) : alias d'une fiche fusionnée suivi (Notion et cœur fermés ensemble)
  if (!r) return null;
  if (action === 'repondu') return k.fermerRelance(r.id, 'reponse');
  if (action === 'clos') return k.fermerRelance(r.id, 'abandon');
  if (action === 'relance') { await k.relanceEnvoyee(r.id); if (prochaine) await k.reporterRelance(r.id, prochaine); return true; }
  if (action === 'date' && prochaine) return k.reporterRelance(r.id, prochaine);
  return null;
});

// 04/12 (règle D) : Claude voit UNE question à la fois, la plus urgente de la file vérifiée par le guichet, avec qui / objet / date
// et ce que chaque choix déclenche ; il la pose à Franck et y répond avec repondre_question.
export const questionsOuvertes = (n = 1, { notion = false, budgetMs = 4000 } = {}) => prudent(async () => {
  const { presenter, fileQuestions } = await import('./api.js');
  const k = c();
  const [taches, relances] = await Promise.all([k.base.lire('qg_taches', { statut: 'ouverte' }), k.base.lire('qg_relances', { statut: 'ouverte' })]);
  const file = await fileQuestions(k, { taches, relances, questions: [] }, { force: true, notion, budgetMs, plan: true }); // QUE5 : une question donnée à Claude compte dans les 5 du jour
  const documents = await (await import('./inventaireDocs.js')).documentsPourVue(file.slice(0, n)); // DON2 : lu une fois
  const vue = (q) => { const p = presenter(q, { taches, relances, documents }); return { id: q.id, titre: p.titre, question: p.sous || q.texte, ...(p.avertissement ? { avertissement: p.avertissement } : {}), de: p.qui || 'Mon QG', objet: p.objet || null, quand: p.quand || null, choix: ['Oui', 'Non'], si_oui: p.oui, si_non: p.non }; };
  return { liste: file.slice(0, n).map(vue), en_attente: Math.max(0, file.length - n) };
}, { liste: [], en_attente: 0 });

// 04/12 (règle F) : une réponse donnée à Claude dans une discussion (retenir, maj_dossier, noter_journal) ferme la question
// correspondante (texte qui règle son point, sujet clos, ou id nommé). Jamais bloquant pour l'outil.
export const reglerParClaude = (args) => prudent(() => c().guichet().fermerParClaude(args), []);
export const poserParClaude = (d) => prudent(() => c().poserQuestion(d), null);

export async function repondreQuestion(id, choix) {
  if (!actif()) return { ok: false, message: 'Le cœur de Mon QG ne répond pas : réponds depuis l’accueil de l’appli.' };
  const { agir } = await import('./api.js');
  const k = coeur({ qui: 'claude', ...(baseImposee ? { base: baseImposee } : {}) });
  const q = await k.base.un('qg_questions', 'id', id);
  if (!q) return { ok: false, message: 'Question introuvable' };
  // Oui / Non seulement (04/12) ; l'ancien choix exact reste accepté
  // C119 : « À qui envoyer la relance … ? » accepte aussi l'adresse mail du destinataire (notée comme contact de l'attente)
  const adresse = (q.action || {}).type === 'adresse_relance' && /^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(String(choix).trim()) && !RE_MOI.test(String(choix)); // F5 : jamais sa propre adresse
  if (!adresse && !['Oui', 'Non', 'pas claire', ...(q.choix || [])].includes(choix)) return { ok: false, message: 'Réponds Oui ou Non' };
  return agir({ action: 'repondre', id, choix }, k);
}

// 28/11 : demandes dites au micro ou à Siri que seul Claude peut faire (mail à écrire, document à chercher…)
export const demandesPourClaude = () => prudent(async () => (await c().demandesPourClaude()).slice(0, 10).map((d) => ({ id: d.id, demande: d.texte, le: d.jour })), []);
export async function demandeFaite(id, compteRendu) {
  if (!actif()) return { ok: false, message: 'Le cœur de Mon QG ne répond pas.' };
  try { const r = await c().demandeFaite(id, compteRendu); return { ok: true, message: `Cochée : ${r.texte}` }; }
  catch (e) { return { ok: false, message: e.message }; }
}
