// Refonte agenda — « Un jour » (TAC4, TAC5, TAC6). Sources : cahier des charges TAC4 à TAC6 (G13, G27, G28) ; spécifications
// § 4.4 (« Sans date → Un jour. Une tâche en retard depuis plus de 7 jours calendaires (le 8e jour), sans date limite → Un jour,
// ligne « Fait seul » avec Annuler. Les relances et les échéances ne vont jamais dans Un jour. 30 jours dans Un jour (le 31e
// jour) → question « Je la remets dans une semaine ? », une seule fois par tâche ») et § 4.10 ; spec technique § 6 (« au premier
// passage du jour, avec une ligne qg_historique par changement »). Test : tests/orga-liste.test.js (fausse base, aucune vraie donnée).
//
// TAC4 : le passage écrit, pour chaque tâche déplacée, une ligne « Fait seul » (qg_historique, action fait_seul, table qg_taches)
// qui garde la date d'avant ; « Annuler » (annulerFaitSeul, faitSeul.js) remet cette date et note un refus : la même tâche à la
// même date n'est plus jamais déplacée seule (sinon le passage suivant la redéplacerait). Rien n'est supprimé.
// Tâche « liée à une échéance » (G13 : jamais déplacée, elle reste en retard) — choix écrit dans DECISIONS-AGENDA.md (serveur2) :
// tâche née d'une échéance, d'une attente ou d'un robot (source_id autre que mail:, outlook:, lire:, petit: ; source robot ou
// garde), ou rangée dans un dossier qui a une échéance ouverte.
import { ecartJours, jourParis } from './dates.js';
import { unJourAReproposer } from './regles.js';

export const JOURS_RETARD = 7; // plus de 7 jours de retard (le 8e jour) → « Un jour »
export const MAX_PAR_PASSAGE = 25; // copies Notion comprises, un passage reste sous les 60 s de Vercel ; le reste au passage suivant
export const ACTION = 'fait_seul';
export const ANNULE = 'fait_seul_annule';
export const REFUS = 'unjour:refus:'; // + id de la tâche : { date } remise par Annuler
const ORDINAIRES = /^(mail|outlook|lire|petit):/;
const court = (s, n = 48) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };

/** La tâche est-elle liée à une échéance (ou à une attente, ou à un robot) ? Alors elle n'est jamais déplacée seule. */
export function lieeAEcheance(t, dossiersEcheance = new Set()) {
  if (t.source_id && !ORDINAIRES.test(String(t.source_id))) return true;
  if (['robot', 'garde'].includes(String(t.source || ''))) return true;
  return !!(t.dossier_id && dossiersEcheance.has(t.dossier_id));
}

/** Tâches à passer dans « Un jour » aujourd'hui (pure). refus : { id: { date } } remis par Annuler. */
export function aPasserUnJour(taches, relances, aujourdhui, refus = {}) {
  const dossiersEcheance = new Set((relances || []).filter((r) => r.statut === 'ouverte' && r.genre === 'echeance' && r.dossier_id).map((r) => r.dossier_id));
  return (taches || []).filter((t) => t.statut === 'ouverte' && t.date && ecartJours(t.date, aujourdhui) > JOURS_RETARD
    && !lieeAEcheance(t, dossiersEcheance) && !(refus[t.id] && refus[t.id].date === t.date));
}

/**
 * TAC4 : retard de plus de 7 jours → « Un jour », une ligne « Fait seul » chacun. copier = copie Notion (miroir.js).
 * @param {{ base: any }} k
 * @param {{ aujourdhui?: string, copier?: (t: any, quoi: string) => Promise<any>, max?: number }} [o]
 */
export async function passerUnJour(k, { aujourdhui = jourParis(), copier, max = MAX_PAR_PASSAGE } = {}) {
  const { base } = k;
  const copie = copier || (async (t, quoi) => (await import('./miroir.js')).copierTache(t, quoi));
  const refus = await base.etats(REFUS).catch(() => ({}));
  const tous = aPasserUnJour(await base.lire('qg_taches', { statut: 'ouverte' }), await base.lire('qg_relances', { statut: 'ouverte' }), aujourdhui, refus);
  const bilan = { passees: 0, restantes: Math.max(0, tous.length - max), titres: /** @type {string[]} */ ([]) };
  for (const t of tous.slice(0, max)) {
    let apres;
    try { apres = await base.modifier('qg_taches', t.id, { date: null, un_jour_depuis: aujourdhui }, t.version); }
    catch (e) { if (e.concurrence) continue; throw e; } // changée entre-temps : revue au passage suivant
    await base.inserer('qg_historique', { table_nom: 'qg_taches', element_id: String(t.id), action: ACTION,
      avant: { date: t.date, un_jour_depuis: t.un_jour_depuis || null },
      apres: { genre: 'un_jour', titre: t.titre, retard: ecartJours(t.date, aujourdhui), un_jour_depuis: aujourdhui }, par: 'nuit', quand: new Date().toISOString() });
    await copie(apres, 'deplacee').catch(() => null);
    bilan.passees++; bilan.titres.push(court(t.titre, 60));
  }
  return bilan;
}

/**
 * « Annuler » d'une ligne TAC4 : la tâche revient à sa date d'avant (si elle est encore dans « Un jour »), refus noté.
 * @param {any} base @param {any} h la ligne « Fait seul » @param {{ par?: string, copier?: (t: any, quoi: string) => Promise<any> }} [o]
 */
export async function annulerUnJour(base, h, { par = 'ecran', copier } = {}) {
  const deja = (await base.lire('qg_historique', { element_id: h.element_id })).some((x) => x.action === ANNULE && String(x.apres && x.apres.de) === String(h.id));
  if (deja) return { ok: true, deja: true, message: 'Déjà annulé' };
  const a = h.avant || {};
  const t = await base.un('qg_taches', 'id', h.element_id);
  if (t && t.statut === 'ouverte' && !t.date && a.date) {
    const apres = await base.modifier('qg_taches', t.id, { date: a.date, un_jour_depuis: a.un_jour_depuis || null }, t.version);
    const copie = copier || (async (x, quoi) => (await import('./miroir.js')).copierTache(x, quoi));
    await copie(apres, 'deplacee').catch(() => null);
  }
  await base.etatEcrire(REFUS + h.element_id, { date: a.date || null, le: new Date().toISOString() });
  await base.inserer('qg_historique', { table_nom: 'qg_taches', element_id: h.element_id, action: ANNULE, avant: h.apres || null, apres: { de: h.id }, par, quand: new Date().toISOString() });
  return { ok: true, message: t && t.statut === 'ouverte' ? 'Remise : la tâche est revenue à sa date' : 'Rien à remettre : la tâche a déjà changé' };
}

/**
 * TAC6 : tâche « Un jour » depuis plus de 30 jours (le 31e jour) → « Je remets T dans ta liste dans une semaine ? », une seule
 * fois par tâche (le guichet ne repose jamais une tâche « Un jour » déjà répondue : questionsFile.js › sujetUnique, QUE3).
 * Le texte Oui / Non vient du modèle du guichet (guichet.js › ouiNon, spec § 4.10) : Oui = dans 7 jours ; Non = elle reste.
 * @param {{ base: any, poserQuestion: Function }} c @param {string} [aujourdhui]
 */
export async function poserUnJour(c, aujourdhui = jourParis()) {
  let n = 0;
  for (const t of unJourAReproposer(await c.base.lire('qg_taches', { statut: 'ouverte' }), aujourdhui)) {
    const { nouvelle } = await c.poserQuestion({
      cle: `unjour:${t.id}:${t.un_jour_depuis}`,
      texte: `« ${court(t.titre)} » attend dans « Un jour » depuis plus de 30 jours : on la date, on la jette ou on la garde ?`,
      choix: ['Demain', 'Dans une semaine', 'Poubelle', 'Garder'],
      action: { type: 'un_jour', tache: t.id },
      contexte: { titre: court(t.titre), sous: 'Dans « Un jour » depuis plus de 30 jours : on la date, on la jette ou on la garde ?' }
    });
    if (nouvelle) n++;
  }
  return n;
}
