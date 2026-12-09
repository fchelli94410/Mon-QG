// Cœur de Mon QG — DC09 (TAC12, TAC13 ; spec technique § 15.1) : ce qui range les cartes d'un jour, gardé avec chaque carte.
//   - priorité (haute, normale, basse) et durée (minutes) d'une tâche, estimées à sa création : par le modèle d'IA du rangement
//     quand il les donne (api/_coeur/oral.js, Gemini gratuit, 0 € de plus), sinon par une règle simple sur les mots du titre ;
//     gardées dans le cœur (qg_etat « estim:<id> », sans nouvelle colonne : aucune migration de la base à faire) ;
//   - place à la main d'une relance ou d'une échéance dans son jour (qg_etat « ordre:<id> », même code que le champ `ordre`
//     des tâches : AAAAMMJJ × 1000 + place). Seul l'écran l'écrit (geste de Franck) ; aucun robot ni Claude n'écrit une place.
// avecRangs recopie ces valeurs sur les tâches et relances lues : l'écran, les 8 jours et Claude (ma_journee) rangent pareil.
// Tests : tests/orga-liste-ordre.test.js, tests/huit-jours.test.js.

export const ESTIM = 'estim:';
export const ORDRE = 'ordre:';
export const PRIORITES = ['haute', 'normale', 'basse'];

const HAUTE = /\b(urgent|urgence|impôts?|impots?|amende|payer|paiement|régler|regler|retard|résili|resili|date limite|avant le|aujourd|ce soir|dernier délai)/i;
const BASSE = /\b(un jour|quand je peux|idée|idee|ranger|trier|lire|regarder|acheter|commander|classer|nettoyer)\b/i;
const COURTE = /\b(appeler|téléphoner|telephoner|répondre|repondre|envoyer|payer|confirmer|valider|relancer|signer|commander|réserver|reserver|prendre rendez-vous|sortir)\b/i;
const LONGUE = /\b(préparer|preparer|rédiger|rediger|relire|faire le point|ranger|trier|nettoyer|déclar|declar|monter|peindre|réparer|reparer|déménag|demenag)\b/i;

/** Règle de secours, sans IA ni réseau : jamais de priorité haute sans un mot qui la justifie. */
export function estimerRegle(titre, detail = '') {
  const t = `${titre || ''} ${detail || ''}`;
  const priorite = HAUTE.test(t) ? 'haute' : BASSE.test(t) ? 'basse' : 'normale';
  const duree_min = COURTE.test(t) && !LONGUE.test(t) ? 10 : LONGUE.test(t) ? 30 : 15;
  return { priorite, duree_min, par: 'regle' };
}

/** Une estimation donnée par l'IA, nettoyée ; null si elle est absente ou douteuse. */
export function estimationValide(e) {
  if (!e || typeof e !== 'object') return null;
  const priorite = PRIORITES.includes(e.priorite) ? e.priorite : null;
  const d = Math.round(Number(e.duree_min));
  const duree_min = Number.isFinite(d) && d >= 1 && d <= 480 ? d : null;
  return priorite && duree_min ? { priorite, duree_min, par: e.par || 'ia' } : null;
}

/** À la création d'une tâche (api/_coeur/index.js) : l'IA si elle a répondu, sinon la règle. Une seule écriture. */
export async function estimerALaCreation(base, t, ia = null) {
  if (!t || !t.id || !base || typeof base.etatEcrire !== 'function') return null;
  const e = estimationValide(ia) || estimerRegle(t.titre, t.detail);
  await base.etatEcrire(ESTIM + t.id, { ...e, le: new Date().toISOString() });
  return e;
}

/** Place à la main d'une relance ou d'une échéance (geste de Franck sur les 8 jours) ; null = ordre automatique. */
export async function placerRelance(base, id, code) {
  await base.etatEcrire(ORDRE + id, { ordre: code == null ? null : Number(code), le: new Date().toISOString() });
}

/**
 * Recopie priorité, durée (tâches) et place à la main (relances) sur les éléments lus, sans écrire. Illisible : rien n'est
 * ajouté (ordre de création, jamais une erreur qui bloque la journée).
 * @param {any} base @param {{ taches?: any[], relances?: any[], questions?: any[] }} d @returns {Promise<any>} d, modifié sur place
 */
export async function avecRangs(base, d) {
  const lire = (p) => Promise.resolve().then(() => base.etats(p)).catch(() => ({}));
  const [estim, ordres] = await Promise.all([lire(ESTIM), lire(ORDRE)]);
  for (const t of d.taches || []) {
    const e = estim && estim[t.id];
    if (e && t.priorite == null) t.priorite = e.priorite || null;
    if (e && t.duree_min == null) t.duree_min = e.duree_min ?? null;
  }
  for (const r of d.relances || []) {
    const o = ordres && ordres[r.id];
    if (o && o.ordre != null && r.ordre == null) r.ordre = o.ordre;
  }
  return d;
}
