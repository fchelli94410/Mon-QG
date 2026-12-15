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
// garde) ; tâche d'un mail avec date limite (échéance « echeance:outlook:<id> » ouverte, ou « date limite » écrite dans le détail
// comme le fait _mailtache.js › tacheDuMail quand la limite est à 7 jours ou moins) ; tâche rangée dans un dossier qui a une
// échéance ouverte ou une date butoir (passée ou future : un dossier en retard est urgent) (_dossiers.js › versDossier, champ echeance). Dans le doute (dossiers
// illisibles), une tâche de dossier n'est PAS déplacée (relecture du 08/12, G1).
import { ecartJours, jourParis } from './dates.js';
import { unJourAReproposer } from './regles.js';
import { horsListe } from './technique.js'; // C154

export const JOURS_RETARD = 7; // plus de 7 jours de retard (le 8e jour) → « Un jour »
export const MAX_PAR_PASSAGE = 20; // pas plus que les lignes « Fait seul » visibles sur l'accueil (faitSeul.js › faitsSeulsVue : 20)
export const ACTION = 'fait_seul';
export const ANNULE = 'fait_seul_annule';
export const REFUS = 'unjour:refus:'; // + id de la tâche : { date } remise par Annuler
const ORDINAIRES = /^(mail|outlook|lire|petit):/;
const court = (s, n = 48) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };

const idDossier = (x) => String(x || '').replace(/-/g, '').toLowerCase();
const DATE_LIMITE = /date limite|dernier délai/i; // texte écrit par _mailtache.js (« · date limite le JJ/MM ») ou dicté

/**
 * Ce qui rend une tâche « liée à une échéance ». dossiers = fiches lues ({ id, echeance }) ou null si illisibles (doute).
 * @param {any[]} relances @param {string} aujourdhui @param {{ id: string, echeance?: string | null }[] | null} [dossiers]
 */
export function contexteEcheances(relances, aujourdhui, dossiers = []) {
  const ouvertes = (relances || []).filter((r) => r.statut === 'ouverte' && r.genre === 'echeance');
  const dossiersEcheance = new Set(ouvertes.filter((r) => r.dossier_id).map((r) => idDossier(r.dossier_id)));
  for (const d of dossiers || []) if (d && d.echeance) dossiersEcheance.add(idDossier(d.id)); // passée ou future : un dossier en retard est urgent
  const mails = new Set(ouvertes.map((r) => String(r.source_id || '')).filter((s) => s.startsWith('echeance:')).map((s) => s.slice(9)));
  return { dossiersEcheance, mails, dossiersInconnus: dossiers === null };
}

/** La tâche est-elle liée à une échéance (ou à une attente, ou à un robot) ? Alors elle n'est jamais déplacée seule. */
export function lieeAEcheance(t, ctx = contexteEcheances([], '')) {
  if (ctx instanceof Set) ctx = { dossiersEcheance: new Set([...ctx].map(idDossier)), mails: new Set(), dossiersInconnus: false };
  if (t.source_id && !ORDINAIRES.test(String(t.source_id))) return true;
  if (['robot', 'garde'].includes(String(t.source || ''))) return true;
  if (t.source_id && ctx.mails.has(String(t.source_id))) return true; // mail à date limite lointaine : son échéance est ouverte
  if (DATE_LIMITE.test(String(t.detail || '')) || t.date_limite || t.echeance) return true;
  if (t.dossier_id) return ctx.dossiersInconnus || ctx.dossiersEcheance.has(idDossier(t.dossier_id));
  return false;
}

/**
 * Tâches à passer dans « Un jour » aujourd'hui (pure). refus : { id: { date } } remis par Annuler ; dossiers : null = illisibles.
 * @param {any[]} taches @param {any[]} relances @param {string} aujourdhui @param {Record<string, any>} [refus] @param {any[] | null} [dossiers]
 */
export function aPasserUnJour(taches, relances, aujourdhui, refus = {}, dossiers = []) {
  const ctx = contexteEcheances(relances, aujourdhui, dossiers);
  return (taches || []).filter((t) => t.statut === 'ouverte' && t.date && ecartJours(t.date, aujourdhui) > JOURS_RETARD
    && !lieeAEcheance(t, ctx) && !(refus[t.id] && refus[t.id].date === t.date));
}

// Fiches des dossiers (date butoir) ; null si elles ne se lisent pas : alors aucune tâche de dossier n'est déplacée.
const dossiersParDefaut = async () => (await import('../_dossiers.js')).dossiersOuverts().then((l) => (l || []).map((d) => ({ id: d.id, echeance: d.echeance || null }))).catch(() => null);

/**
 * TAC4 : retard de plus de 7 jours → « Un jour », une ligne « Fait seul » chacun. copier = copie Notion (miroir.js).
 * @param {{ base: any }} k
 * @param {{ aujourdhui?: string, copier?: (t: any, quoi: string) => Promise<any>, max?: number, dossiers?: () => Promise<any[] | null> }} [o]
 */
export async function passerUnJour(k, { aujourdhui = jourParis(), copier, max = MAX_PAR_PASSAGE, dossiers = dossiersParDefaut } = {}) {
  const { base } = k;
  const copie = copier || (async (t, quoi) => (await import('./miroir.js')).copierTache(t, quoi));
  const refus = await base.etats(REFUS).catch(() => ({}));
  const tous = aPasserUnJour(await base.lire('qg_taches', { statut: 'ouverte' }), await base.lire('qg_relances', { statut: 'ouverte' }), aujourdhui, refus, await dossiers().catch(() => null));
  const bilan = { passees: 0, restantes: Math.max(0, tous.length - max), titres: /** @type {string[]} */ ([]) };
  for (const t of tous.slice(0, max)) {
    // la ligne « Fait seul » d'abord (relecture du 08/12) : une tâche n'est jamais déplacée sans sa ligne et son « Annuler »
    const h = await base.inserer('qg_historique', { table_nom: 'qg_taches', element_id: String(t.id), action: ACTION,
      avant: { date: t.date, un_jour_depuis: t.un_jour_depuis || null },
      apres: { genre: 'un_jour', titre: t.titre, retard: ecartJours(t.date, aujourdhui), un_jour_depuis: aujourdhui }, par: 'nuit', quand: new Date().toISOString() });
    let apres;
    try { apres = await base.modifier('qg_taches', t.id, { date: null, un_jour_depuis: aujourdhui }, t.version); }
    catch (e) { // changée entre-temps : laissée (revue au passage suivant), la ligne est retirée de l'accueil par une ligne « annulé »
      await base.inserer('qg_historique', { table_nom: 'qg_taches', element_id: String(t.id), action: ANNULE, avant: null,
        apres: { de: h && h.id, echec: String((e && e.message) || e).slice(0, 200) }, par: 'nuit', quand: new Date().toISOString() });
      if (e && e.concurrence) continue;
      throw e;
    }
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
  for (const t of unJourAReproposer((await c.base.lire('qg_taches', { statut: 'ouverte' })).filter((t) => !horsListe(t)), aujourdhui)) {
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
