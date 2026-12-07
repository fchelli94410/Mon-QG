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
 * Séances à code de l'agenda dans la fenêtre [auj, auj + avance] (pur), chacune avec ses sources et ses papiers (passages « seance »).
 * @param {{ jours?: any[] }} agenda sortie de agendaCollecte @param {string} auj AAAA-MM-JJ (Paris) @param {number} [avance]
 * @returns {{ date: string, sources: string[], papiers: { module: string, source: string, nom: string, periode: string }[] }[]}
 */
export function seancesProches(agenda, auj, avance = AVANCE_JOURS) {
  const fin = plusJours(auj, avance);
  return (agenda.jours || []).filter((x) => x.seance && x.date >= auj && x.date <= fin).map((j) => {
    const ps = (j.passages || []).filter((p) => p.seance);
    const sources = [...new Set(ps.map((p) => nomSource(p.ou)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
    return { date: j.date, sources, papiers: ps.map((p) => ({ module: p.module, source: nomSource(p.ou), nom: p.nom, periode: p.periode })) };
  });
}
/** Première séance de la fenêtre, ou null (pur). @param {{ jours?: any[] }} agenda @param {string} auj @param {number} [avance] */
export const prochaineSeance = (agenda, auj, avance = AVANCE_JOURS) => seancesProches(agenda, auj, avance)[0] || null;

/** Texte de la tâche (pur) : titre ≤ 120, détail ≤ 200, clé stable par date. @param {ReturnType<typeof seancesProches>[number]} s */
export function tacheSeance(s) {
  const titre = court(`Séance codes SMS le ${jjmm(s.date)} : ${s.sources.join(', ')}`, 120);
  const detail = court(`Tu donnes le code SMS de chaque site, Claude télécharge. ${s.papiers.length} papier(s) : ${s.papiers.map((p) => `${p.source} : ${p.nom} ${p.periode}`).join(' ; ')}`, 200);
  return { titre, detail, date: s.date, source_id: `seance:${s.date}` };
}

// Marque du rappel retiré par la garde (séance plus dans l'agenda) : seul ce rappel-là est rouvert si la séance revient ; une
// tâche faite ou supprimée par Franck n'est jamais rouverte ni réécrite.
export const MARQUE_RETIREE = '[retirée par la garde : séance plus dans l’agenda]';

/**
 * Étape de nuit (garde quoi=seance) : une tâche par séance de la fenêtre ; texte d'une tâche ouverte remis à jour (le texte
 * suit l'agenda, comme signaler) ; rappel à venir dont la date n'est plus une séance de l'agenda = supprimé avec la marque.
 * deps remplaçables pour les tests : agenda, auj, k (cœur), copier (copie Notion, api/_coeur/miroir.js › copierTache).
 * @param {{ agenda?: any, auj?: string, k?: any, copier?: (t: any, quoi: string) => Promise<any> }} [deps]
 */
export async function seanceNuit(deps = {}) {
  const auj = deps.auj || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  // agenda complet (horizon par défaut) : une séance plus lointaine n'est jamais prise pour « retirée »
  const agenda = deps.agenda || (await import('./_agenda_collecte.js')).agendaCollecte({ auj });
  const proches = seancesProches(agenda, auj);
  const datesSeance = new Set((agenda.jours || []).filter((x) => x.seance).map((x) => x.date));
  let k = deps.k;
  if (!k) { const { coeurActif } = await import('./_coeur/robots.js'); if (!coeurActif()) return { ok: true, seances: [], inactif: true }; k = (await import('./_coeur/index.js')).coeur({ qui: 'garde' }); }
  const copier = deps.copier || (await import('./_coeur/miroir.js')).copierTache;
  const notion = async (t, quoi) => { const n = await copier(t, quoi).catch(() => null); if (quoi === 'creee' && n && n.id && t && t.id) await k.base.modifier('qg_taches', t.id, { notion_id: n.id }).catch(() => {}); };
  let retirees = 0;
  for (const t of await k.base.lire('qg_taches', { statut: 'ouverte' })) {
    const m = /^seance:(\d{4}-\d\d-\d\d)$/.exec(String(t.source_id || ''));
    if (!m || m[1] < auj || datesSeance.has(m[1])) continue;
    const apres = await k.base.modifier('qg_taches', t.id, { detail: `${MARQUE_RETIREE} ${t.detail || ''}`.slice(0, 600) }, t.version);
    const r = await k.supprimerTache(t.id);
    await notion((r && r.tache) || apres, 'supprimee');
    retirees++;
  }
  const actions = [];
  for (const s of proches) {
    const t = tacheSeance(s);
    const r = await k.creerTache({ titre: t.titre, detail: t.detail, date: t.date, source: 'garde', source_id: t.source_id, forcer: true });
    let action = r && r.action, x = r && r.tache;
    if (action === 'cree') await notion(x, 'creee');
    else if (x && x.statut === 'supprimee' && String(x.detail || '').startsWith(MARQUE_RETIREE)) {
      const o = await k.rouvrirTache(x.id); x = (o && o.tache) || x; action = 'rouverte';
      x = await k.base.modifier('qg_taches', x.id, { titre: t.titre, detail: t.detail, date: t.date }, x.version);
      await notion(x, 'rouverte');
    } else if (x && x.statut === 'ouverte' && (x.titre !== t.titre || x.detail !== t.detail || x.date !== t.date)) {
      await k.base.modifier('qg_taches', x.id, { titre: t.titre, detail: t.detail, date: t.date }, x.version);
      action = 'maj';
    } else action = 'deja';
    actions.push({ date: s.date, sources: s.sources, papiers: s.papiers.length, action });
  }
  return { ok: true, seances: actions, retirees };
}
