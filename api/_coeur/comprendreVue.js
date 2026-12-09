// Cœur de Mon QG — lot 2 de la refonte : feuille Ajouter (spec É6, maquette v4 écran 05).
// 1) Action « comprendre » : la phrase devient des puces (« Je le range ainsi ») ; elle N'ÉCRIT RIEN (ni base, ni Outlook, ni Notion).
// 2) Aides de l'action « ajouter » (api.js) : repli en tâche quand rien n'est compris (« je le range en tâche »), dossier connu
//    trouvé dans la phrase (DOS5), rendez-vous dicté posé par poserRendezVous / rendezVousOutil avec le fuseau de l'appareil
//    (AGE1, AGE2 rappel 1 h avant), sinon gardé en tâche « Rendez-vous prévu à HH h MM (pas encore dans l'agenda Outlook : …) ».
// Le jour reste celui de Paris (G58, P1) : les dates des puces sont écrites en clair (« demain, mercredi 9 »).
// Décision Q5 (08/12) : jamais d'effacement d'un rendez-vous Outlook par l'appli (pas d'« Annuler » sur un rendez-vous).
// C78 (09/12) : une idée dictée devient une fiche « Idée » de Notion (ideeDictee), celle que lit la revue des idées (IDE1).
// Test : tests/lot2-ajouter.test.js (base en mémoire, faux Graph, IA simulée), tests/ajouter-idee.test.js.
import { ajouterJours, jourSemaine, lireQuand } from './dates.js';
import { versParis, rendezVousOutil } from './rdvHeure.js';
import { avantDelai } from './toutVue.js';

const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const LIMITE_IA_MS = 6000;
export const IDEES_MS = 2000; // C78 : contrôle de doublon d'une idée dictée
const sansAccents = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const fmt = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const hh = (h) => String(h || '').replace(':', ' h ').replace(' h 00', ' h');

/** « demain, mercredi 9 » ; « aujourd'hui, mardi 8 » ; « lundi 14 décembre » ; null sans date. */
export function dateLisible(date, auj) {
  if (!date) return null;
  const j = `${JOURS[jourSemaine(date)]} ${Number(date.slice(8, 10))}`;
  if (date === auj) return `aujourd’hui, ${j}`;
  if (date === ajouterJours(auj, 1)) return `demain, ${j}`;
  return `${j} ${MOIS[Number(date.slice(5, 7)) - 1]}`;
}

/** Repli : la phrase entière devient une tâche (date lue si elle est dite, sinon « Un jour »). */
export function repliTache(texte, auj) {
  const q = lireQuand(texte, auj);
  const mots = String(texte).trim().split(/\s+/);
  // le titre garde les mots d'origine (accents, majuscules) qui restent après la date
  const restants = new Set(q.reste.split(' '));
  const garde = (m) => { const n = sansAccents(m).replace(/[’'`]/g, ' ').replace(/[,;!?.]/g, ' ').trim(); return !!n && n.split(/\s+/).every((x) => restants.has(x)); };
  const titre = mots.filter(garde).join(' ') || String(texte).trim();
  return { genre: 'tache', titre: titre.replace(/^./, (x) => x.toUpperCase()).slice(0, 60), date: q.date || null, detail: null };
}

/** Rien de compris (IA muette, en panne ou trop lente) : une tâche, jamais une phrase perdue. */
export function avecRepli(texte, auj, compris) {
  const actions = (compris && compris.actions) || [];
  if (actions.length && actions.some((a) => a.genre !== 'inconnu')) return { actions, par: compris.par === 'regles' ? 'rapide' : 'ia', repli: false };
  return { actions: [repliTache(texte, auj)], par: 'rapide', repli: true };
}

/** Le dossier dont le nom est dans la phrase (4 lettres au moins), ou null. */
export function dossierDe(texte, projets) {
  const t = ` ${sansAccents(texte).replace(/[^a-z0-9]+/g, ' ')} `;
  const p = (projets || []).filter((x) => x && x.titre && sansAccents(x.titre).replace(/[^a-z0-9]+/g, ' ').trim().length >= 4)
    .sort((a, b) => b.titre.length - a.titre.length)
    .find((x) => t.includes(` ${sansAccents(x.titre).replace(/[^a-z0-9]+/g, ' ').trim()} `));
  return p ? { id: p.id, nom: p.titre } : null;
}

/** Comprendre sans attendre plus que la limite (l'IA peut essayer plusieurs modèles de 6 s). */
export async function comprendreVite(texte, auj, { ia = null, limite = LIMITE_IA_MS } = {}) {
  const { comprendre } = await import('./oral.js');
  const compris = await avantDelai(comprendre(texte, auj, ia ? { ia } : {}), limite).catch(() => null);
  return avecRepli(texte, auj, compris);
}

/**
 * Action « comprendre » (lecture seule) : { ok, puces, par, repli }.
 * @param {string} texte @param {string} auj
 * @param {{ ia?: any, fuseau?: string | null, projets?: (() => Promise<any[]>) | null, limite?: number }} [o]
 */
export async function comprendrePhrase(texte, auj, { ia = null, fuseau = null, projets = null, limite = LIMITE_IA_MS } = {}) {
  const t = String(texte || '').trim();
  if (!t) return { ok: false, message: 'Rien à ajouter', puces: [] };
  const [c, liste] = await Promise.all([comprendreVite(t, auj, { ia, limite }), projets ? projets().catch(() => null) : null]);
  const dossier = dossierDe(t, liste);
  const puces = c.actions.map((a) => {
    if (a.genre === 'rdv') {
      const p = versParis(a.date, a.heure, fuseau);
      return { genre: 'rdv', titre: a.titre, date: p.date, date_lisible: dateLisible(p.date, auj), heure: a.heure, heure_paris: p.heure, dossier };
    }
    if (a.genre === 'tache') return { genre: 'tache', titre: a.titre, date: a.date || null, date_lisible: dateLisible(a.date, auj), heure: null, dossier };
    if (a.genre === 'idee') return { genre: 'idee', titre: a.titre, date: null, date_lisible: null, heure: null, dossier: null }; // C78 : jamais « Un jour »
    if (a.genre === 'relance') return { genre: 'relance', titre: a.objet, date: a.date || null, date_lisible: dateLisible(a.date, auj), heure: null, dossier: null };
    if (a.genre === 'faite') return { genre: 'faite', titre: a.cible, date: null, date_lisible: null, heure: null, dossier: null };
    if (a.genre === 'pour_claude') return { genre: 'pour_claude', titre: a.demande, date: null, date_lisible: null, heure: null, dossier: null };
    return { genre: 'inconnu', titre: a.raison || 'pas compris', date: null, date_lisible: null, heure: null, dossier: null };
  });
  return { ok: true, puces, par: c.par, repli: c.repli };
}

/**
 * Un rendez-vous dicté (heure de l'appareil, fuseau envoyé par l'écran) : vrai rendez-vous Outlook (rappel 1 h avant), ou tâche
 * gardée avec l'heure et la raison. Renvoie { message, range?, question? }.
 * @param {any} c @param {{ titre: string, date: string, heure: string, duree_min?: number, lieu?: string | null }} a
 * @param {{ fuseau?: string | null, deps?: any, copier?: (t: any, quoi: string) => Promise<any> }} [o]
 */
export async function rdvDicte(c, a, { fuseau = null, deps, copier } = {}) {
  const p = versParis(a.date, a.heure, fuseau);
  const ailleurs = fuseau && fuseau !== 'Europe/Paris' && p.heure !== a.heure;
  const quand = `le ${fmt(p.date)} à ${ailleurs ? `${hh(a.heure)} (${hh(p.heure)} heure de Paris)` : `${hh(p.heure)}${fuseau ? '' : ' (heure de Paris)'}`}`;
  const r = await rendezVousOutil({ titre: a.titre, date: `${p.date}T${p.heure}`, duree_min: a.duree_min || 60, detail: a.lieu || undefined }, deps);
  if (r && r.cree) return { message: `C'est fait : rendez-vous ${r.titre}, ${quand}`, range: { genre: 'rdv', titre: r.titre, date: p.date, heure: p.heure } };
  if (r && r.deja) return { message: `Déjà dans l'agenda : ${a.titre}, ${quand}` };
  const detail = String((r && r.detail) || `Rendez-vous prévu à ${hh(p.heure)}`).replace(/^\s*·\s*/, '');
  const pourquoi = (/\(pas encore dans l’agenda Outlook : (.*)\)\s*$/.exec(detail) || [])[1] || 'Agenda Outlook injoignable';
  const n = await c.creerTache({ titre: a.titre.replace(/^./, (x) => x.toUpperCase()), date: p.date, detail, source: 'oral' });
  if (n.action === 'question') return { message: `Question en haut : « ${a.titre} » existe peut-être déjà`, question: true };
  if (n.action === 'cree' && copier) await copier(n.tache, 'creee').then(async (x) => { if (x && x.id) await c.base.modifier('qg_taches', n.tache.id, { notion_id: x.id }); }).catch(() => {});
  return { message: `Gardé en tâche : ${a.titre}, ${quand} (pas encore dans l’agenda Outlook : ${pourquoi})`, range: { genre: 'tache', titre: n.tache.titre, date: p.date, heure: p.heure, id: n.tache.id } };
}

/**
 * C78 (09/12) : une idée dictée devient une fiche « Idée » de Notion, celle que lit la revue des idées (IDE1).
 * Déjà notée (même titre) : rien n'est écrit. Notion injoignable : gardée en tâche « Un jour », jamais une phrase perdue.
 * Renvoie { message, range? }.
 * @param {any} c @param {{ titre: string, detail?: string | null }} a
 * @param {{ idees?: (() => Promise<any[]>) | null, creer: (t: any) => Promise<any>, copier?: (t: any, quoi: string) => Promise<any>, delai?: number }} o
 */
export async function ideeDictee(c, a, { idees = null, creer, copier, delai = IDEES_MS } = /** @type {any} */ ({})) {
  // lecture de toute la base : 2 s au plus ; au-delà, l'idée est créée sans contrôle de doublon (jamais d'attente)
  const liste = idees ? await avantDelai(Promise.resolve().then(idees), delai).catch(() => null) : null;
  if (liste && liste.length) {
    const { comparer } = await import('./texte.js');
    const v = comparer(a.titre, liste);
    if (v.verdict === 'meme') return { message: `Déjà dans tes idées : ${v.element.titre}` };
  }
  const page = await Promise.resolve(creer({ titre: a.titre, detail: a.detail || null })).catch(() => null);
  if (page && page.id) return { message: `C'est fait : idée « ${a.titre} »`, range: { genre: 'idee', titre: a.titre, notion_id: page.id } };
  const n = await c.creerTache({ titre: a.titre, date: null, detail: 'Idée notée (Notion injoignable : à remettre dans les idées)', source: 'oral' });
  if (n.action === 'question') return { message: `Question en haut : « ${a.titre} » existe peut-être déjà`, question: true };
  if (n.action !== 'cree') return { message: `Déjà dans ta liste : ${n.tache.titre}` };
  if (copier) await copier(n.tache, 'creee').then(async (x) => { if (x && x.id) await c.base.modifier('qg_taches', n.tache.id, { notion_id: x.id }); }).catch(() => {});
  return { message: `Gardé en tâche : ${a.titre} (Notion injoignable : idée non rangée)`, range: { genre: 'tache', titre: n.tache.titre, date: null, id: n.tache.id } };
}
