// Cœur de Mon QG — la page Dossiers (spec É5, § 4.6 ; DOS2, DOS3, DOS4), calculée à l'affichage depuis les tâches et les
// attentes du cœur (spec technique § 6 : « groupes, barre et 8 jours de DOS4 calculés à l'affichage »). Fonctions pures,
// sauf poserQuestionsEtape (passe par le guichet, seule porte d'entrée des questions).
//   - DOS2 : 3 groupes, chaque dossier dans UN seul : « En cours » (au moins une tâche à faire, même s'il attend aussi
//     quelqu'un), « En attente » (seulement des attentes), « Pas commencés » (rien à faire ni à attendre).
//   - DOS3 : barre = étapes faites / étapes prévues (tâches et attentes du dossier).
//   - DOS4 : sans prochaine étape (ni tâche ni attente ouverte), question « On ajoute une étape ? » le 8e jour, compté depuis
//     la dernière étape finie ou la création du dossier ; une seule fois (clé etape:<id>, sujet unique du guichet, QUE3).
import { cartesVisibles } from './carteClaire.js'; // C153
import { ecartJours, jourParis } from './dates.js';
import { texteEtape } from './questionsForme.js';

// l'id d'un dossier, avec ou sans tirets, en minuscules (C34 : « tirets ignorés »)
export const cleDossier = (id) => String(id || '').replace(/-/g, '').toLowerCase();
/** Les écritures possibles d'un même id de dossier (telle quelle, sans tirets, avec tirets), pour lire la base sans tout relire. */
export function formesId(id) {
  const k = cleDossier(id);
  const tirets = /^[0-9a-f]{32}$/.test(k) ? k.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5') : k;
  return [...new Set([String(id || ''), k, tirets].filter(Boolean))];
}
const jourDe = (iso) => (iso ? (String(iso).length > 10 ? jourParis(new Date(iso)) : String(iso).slice(0, 10)) : null);
const nomSeul = (c) => String(c || '').replace(/<[^>]*>/g, '').replace(/\s*[(;–,].*$/, '').trim();

// Une tâche effacée et une attente abandonnée ne sont plus des étapes (ni faites ni prévues).
const tacheCompte = (t) => t.statut === 'ouverte' || t.statut === 'faite';
const attenteCompte = (r) => r.statut === 'ouverte' || (r.statut === 'fermee' && !['abandon', 'tache_liee'].includes(r.ferme_raison)); // C121 : close avec sa tâche = la tâche compte

/** Étapes d'un dossier : { faites, total, taches (ouvertes), attentes (ouvertes), derniere (jour de la dernière étape finie) }. */
export function etapesDossier(id, taches = [], relances = []) {
  const k = cleDossier(id);
  const t = taches.filter((x) => cleDossier(x.dossier_id) === k && tacheCompte(x));
  const r = relances.filter((x) => cleDossier(x.dossier_id) === k && attenteCompte(x));
  const finies = [...t.filter((x) => x.statut === 'faite').map((x) => jourDe(x.fait_le)), ...r.filter((x) => x.statut === 'fermee').map((x) => jourDe(x.ferme_le))];
  return {
    faites: finies.length,
    total: t.length + r.length,
    taches: t.filter((x) => x.statut === 'ouverte'),
    attentes: r.filter((x) => x.statut === 'ouverte'),
    derniere: finies.filter(Boolean).sort().pop() || null
  };
}

/** DOS3 : la barre { faites, total, pct } ; aucune étape = 0 %. */
export const barre = (e) => ({ faites: e.faites, total: e.total, pct: e.total ? Math.round((e.faites / e.total) * 100) : 0 });

/** DOS2 : le groupe d'un dossier, d'après ses étapes ouvertes. */
export const groupeDe = (e) => (e.taches.length ? 'en_cours' : e.attentes.length ? 'en_attente' : 'pas_commences');

// La prochaine chose à faire ou à attendre, en mots simples
function prochaine(e, auj) {
  const t = [...e.taches].sort((a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999')))[0];
  if (t) return t.titre;
  const r = [...e.attentes].sort((a, b) => String(a.envoye_le || a.cree_le || '').localeCompare(String(b.envoye_le || b.cree_le || '')))[0];
  if (!r) return null;
  const depuis = jourDe(r.envoye_le || r.cree_le);
  const n = depuis ? Math.max(0, ecartJours(depuis, auj)) : null;
  const qui = nomSeul(r.contact);
  return `Attend ${qui || 'une réponse'}${n != null ? ` depuis ${n} jour${n > 1 ? 's' : ''}` : ''}`;
}

/**
 * La page Dossiers : { en_cours, en_attente, pas_commences }, chaque dossier { id, titre, objectif, barre, prochaine, lien }.
 * @param {any[]} projets fiches ouvertes (lireProjets) @param {any[]} taches toutes les tâches @param {any[]} relances toutes les attentes
 * @param {string} auj @param {Record<string, any>} [objectifs] qg_etat « objectif: »
 */
export function grouperDossiers(projets, taches, relances, auj, objectifs = {}) {
  /** @type {Record<string, any[]>} */
  const groupes = { en_cours: [], en_attente: [], pas_commences: [] };
  for (const p of projets || []) {
    const e = etapesDossier(p.id, taches, relances);
    groupes[groupeDe(e)].push({ id: p.id, titre: p.titre, objectif: (objectifs[p.id] && objectifs[p.id].texte) || null, lien: p.lien || null,
      barre: barre(e), prochaine: prochaine(e, auj) });
  }
  return groupes;
}

/**
 * DOS4 : dossiers sans prochaine étape depuis 7 jours pleins (le 8e jour) : depuis la dernière étape finie, sinon depuis la
 * création du dossier (p.cree, sinon le premier jour où Mon QG l'a vu sans étape : vus[id]).
 * @returns {{ id: string, titre: string, depuis: string, jours: number }[]}
 */
export function dossiersSansEtape(projets, taches, relances, auj, vus = {}) {
  const out = [];
  for (const p of projets || []) {
    if (/^\s*·/.test(p.titre || '') || /termin|clos|archiv|abandon/i.test(p.etat || '')) continue;
    const e = etapesDossier(p.id, taches, relances);
    if (e.taches.length || e.attentes.length) continue;
    const depuis = e.derniere || jourDe(p.cree) || (vus[cleDossier(p.id)] && vus[cleDossier(p.id)].le) || null;
    if (!depuis) continue;
    const jours = ecartJours(depuis, auj);
    if (jours >= 7) out.push({ id: p.id, titre: p.titre, depuis, jours });
  }
  return out;
}

const CLE_JOUR = 'dossiers-etape:jour';
const CLE_VU = 'dossier-sans-etape:';
export const MAX_ETAPES_JOUR = 3; // au plus 3 nouvelles questions « prochaine étape » par jour (relecture 08/12)
const court = (s, n = 60) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };

/**
 * DOS4 : une fois par jour, pose « On ajoute une étape au dossier D ? » pour chaque dossier sans étape depuis le 8e jour.
 * Mêmes action et choix que l'ancienne question du dimanche (Oui = « Choisir la prochaine action » demain, Non = rien, C24).
 * @param {any} c cœur @param {{ projets: () => Promise<any[]>, aujourdhui?: string, forcer?: boolean }} o
 */
export async function poserQuestionsEtape(c, { projets, aujourdhui = jourParis(), forcer = false }) {
  if (!forcer && ((await c.base.etats(CLE_JOUR))[''] || {}).le === aujourdhui) return { deja: true };
  const [tous, taches, relances, vusBruts, finis] = await Promise.all([projets(), c.base.lire('qg_taches').then(cartesVisibles), c.base.lire('qg_relances'), c.base.etats(CLE_VU), c.base.etats('dossier-fini:')]);
  const liste = (tous || []).filter((p) => !finis[p.id]); // « Dossier fini » : plus jamais demandé
  const vus = Object.fromEntries(Object.entries(vusBruts || {}).map(([k, v]) => [cleDossier(k), v]));
  // premier jour vu sans étape (dossier sans date de création ni étape finie) : noté une fois, jamais réécrit
  for (const p of liste) {
    const e = etapesDossier(p.id, taches, relances);
    if (!e.taches.length && !e.attentes.length && !e.derniere && !p.cree && !vus[cleDossier(p.id)]) await c.base.etatEcrire(CLE_VU + cleDossier(p.id), { le: aujourdhui });
  }
  // une question « etape:<id> » déjà posée (même ancienne, « etape:<id>:<semaine> » de la revue du dimanche) et encore ouverte : pas de 2e
  const ouvertes = new Set((await c.base.lire('qg_questions', { statut: 'ouverte' })).map((q) => /^etape:([^:]+)/.exec(q.cle || '')).filter(Boolean).map((m) => cleDossier(m[1])));
  let posees = 0;
  for (const d of dossiersSansEtape(liste, taches, relances, aujourdhui, vus)) {
    if (posees >= MAX_ETAPES_JOUR) break;
    if (ouvertes.has(cleDossier(d.id))) continue;
    const { nouvelle } = await c.poserQuestion({
      cle: 'etape:' + d.id,
      texte: texteEtape(court(d.titre)),
      choix: ['Autre action', 'Rien'],
      action: { type: 'etape_dossier', dossier: d.id, titre: court(d.titre) },
      contexte: { titre: court(`Dossier ${d.titre}`, 70), dossier_id: d.id, depuis: d.depuis }
    });
    if (nouvelle) posees++;
  }
  await c.base.etatEcrire(CLE_JOUR, { le: aujourdhui, posees });
  return { posees };
}

/** ECR4 : le dossier d'une tâche qu'on vient de finir n'a plus rien d'ouvert → { id } (barre pleine), sinon null. */
export function dossierFini(dossierId, taches, relances) {
  if (!dossierId) return null;
  const e = etapesDossier(dossierId, taches, relances);
  return e.total && !e.taches.length && !e.attentes.length ? { id: dossierId, barre: barre(e) } : null;
}
