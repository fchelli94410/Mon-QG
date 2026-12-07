// 07/12/2026 (point 4 de docs/LISTE-100.md, exigence COL7 « sites à SMS ») : la séance des sources à code (banques et sites qui
// demandent un code SMS) a sa date CALCULÉE par l'agenda de collecte (api/_agenda_collecte.js › seancesACode : au plus tard à la
// plus proche limite des cases couvertes). Avant, l'écran disait « séance du 10 » (date fixe, fausse) et personne ne prévenait
// Franck le jour venu. Ici : chaque nuit (garde « seance »), si une séance tombe dans les AVANCE_JOURS jours, une tâche datée du
// jour de la séance est créée une seule fois (clé « seance:<date> »), avec les sources et les papiers à prendre, tous lus dans
// l'agenda (jamais devinés). Une séance déplacée (config changée) = nouvelle tâche à la nouvelle date, l'ancienne est fermée.
// Aucun mot de passe ni code n'est gardé ni demandé ici (SEC4) : la tâche dit seulement quand se tenir prêt à taper les codes.

import { nomSource } from './_agenda_collecte.js';

export const AVANCE_JOURS = 7; // la tâche apparaît dans la liste une semaine avant le jour de la séance

const plusJours = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const jjmm = (iso) => iso.replace(/^(\d{4})-(\d\d)-(\d\d)$/, '$3/$2');
const court = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };

/**
 * Prochaine séance à code de l'agenda dans la fenêtre [auj, auj + avance] (pur). Sources et papiers = passages « seance » du jour.
 * @param {{ jours?: any[] }} agenda sortie de agendaCollecte @param {string} auj AAAA-MM-JJ (Paris) @param {number} [avance]
 * @returns {{ date: string, sources: string[], papiers: { module: string, source: string, nom: string, periode: string }[] } | null}
 */
export function prochaineSeance(agenda, auj, avance = AVANCE_JOURS) {
  const fin = plusJours(auj, avance);
  const j = (agenda.jours || []).find((x) => x.seance && x.date >= auj && x.date <= fin);
  if (!j) return null;
  const ps = (j.passages || []).filter((p) => p.seance);
  const sources = [...new Set(ps.map((p) => nomSource(p.ou)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  return { date: j.date, sources, papiers: ps.map((p) => ({ module: p.module, source: nomSource(p.ou), nom: p.nom, periode: p.periode })) };
}

/** Texte de la tâche (pur) : titre ≤ 120, détail ≤ 200, clé stable par date. @param {NonNullable<ReturnType<typeof prochaineSeance>>} s */
export function tacheSeance(s) {
  const titre = court(`Séance codes SMS le ${jjmm(s.date)} : ${s.sources.join(', ')}`, 120);
  const detail = court(`Tu donnes le code SMS de chaque site, Claude télécharge. ${s.papiers.length} papier(s) : ${s.papiers.map((p) => `${p.source} : ${p.nom} ${p.periode}`).join(' ; ')}`, 200);
  return { titre, detail, date: s.date, source_id: `seance:${s.date}` };
}

/**
 * Étape de nuit (garde quoi=seance). deps remplaçables pour les tests : agenda, auj, k (cœur : creerTache, base, terminerTache).
 * @param {{ agenda?: any, auj?: string, k?: any }} [deps]
 */
export async function seanceNuit(deps = {}) {
  const auj = deps.auj || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const agenda = deps.agenda || (await import('./_agenda_collecte.js')).agendaCollecte({ auj, horizon: AVANCE_JOURS + 1 });
  const s = prochaineSeance(agenda, auj);
  let k = deps.k;
  if (!k) { const { coeurActif } = await import('./_coeur/robots.js'); if (!coeurActif()) return { ok: false, erreur: 'cœur inactif' }; k = (await import('./_coeur/index.js')).coeur({ qui: 'garde' }); }
  // séance déplacée ou passée : les tâches « seance:<autre date> » encore ouvertes et à venir sont fermées (jamais deux rappels)
  const ouvertes = (await k.base.lire('qg_taches', { statut: 'ouverte' })).filter((t) => /^seance:\d{4}-\d\d-\d\d$/.test(String(t.source_id || '')));
  let fermees = 0;
  for (const t of ouvertes) {
    const d = String(t.source_id).slice(7);
    if ((!s || d !== s.date) && d >= auj) { await k.terminerTache(t.id); fermees++; }
  }
  if (!s) return { ok: true, seance: null, fermees };
  const t = tacheSeance(s);
  const r = await k.creerTache({ titre: t.titre, detail: t.detail, date: t.date, source: 'garde', source_id: t.source_id, forcer: true });
  if (r && r.action === 'maj' && r.tache && r.tache.statut === 'ouverte' && (r.tache.titre !== t.titre || r.tache.detail !== t.detail)) await k.base.modifier('qg_taches', r.tache.id, { titre: t.titre, detail: t.detail, date: t.date }, r.tache.version);
  return { ok: true, seance: s.date, sources: s.sources, papiers: s.papiers.length, action: r && r.action, fermees };
}
