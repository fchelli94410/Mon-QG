// Cœur de Mon QG — MES1 : la raison facultative, en un appui, quand l'utilisateur efface ou ferme (spec É3 ; spec technique § 9).
// Après Effacer, Abandonner, Reçu, ou Fait sur un élément créé par Mon QG, l'écran propose une ligne de raisons pendant 10 s.
// Une ligne qg_historique action « raison » est écrite tout de suite avec « non classé » (sans appui, rien d'autre : Claude la
// classe au contrôle) ; un appui ajoute une 2e ligne avec la raison choisie, qui l'emporte. Format lu par api/_mesures.js
// (raisonDe) : { table_nom, element_id, action: 'raison', apres: { raison, geste }, par, quand }.

export const NON_CLASSE = 'non classé';
// Liste de la spec É3, par type (« déjà répondu » après Reçu est ce que compte T1)
export const RAISONS = {
  qg_relances: ['déjà répondu', 'en double', 'mauvais dossier', 'pas claire'],
  qg_taches: ['en double', 'tâche fausse', 'mauvais dossier', 'pas claire']
};
// Ceux qui créent pour l'utilisateur quand il le dit (même liste que T8 dans api/_mesures.js) : un « Fait » sur leurs tâches ne demande rien
const PAR_UTILISATEUR = new Set(['ecran', 'oral', 'siri', 'claude', 'mcp', 'utilisateur']);
// Jamais de raison après « Fait » pour les tâches reprises de Notion (transfert-notion) ou gardées des anciens robots (garde) :
// elles viennent de l'utilisateur ou d'avant Mon QG, un « Fait » n'y corrige rien (relecture de 78d564a7, 08/12).
const SANS_RAISON_FAIT = new Set(['transfert-notion', 'garde']);
export const creeParMonQG = (el) => !!el && !PAR_UTILISATEUR.has(String(el.source || '')) && !SANS_RAISON_FAIT.has(String(el.source || ''));

const ecrire = (base, table, id, apres, par) => base.inserer('qg_historique', { table_nom: table, element_id: id, action: 'raison', avant: null, apres, par, quand: new Date().toISOString() });

/**
 * Après un geste qui efface ou ferme : écrit « non classé » et renvoie la liste à proposer (ou null si rien à demander).
 * @param {any} base @param {{ table: 'qg_taches'|'qg_relances', id: string, geste: string, element?: any, par?: string }} o
 */
export async function apresGeste(base, { table, id, geste, element = null, par = 'ecran' }) {
  if (!id || !RAISONS[table]) return null;
  if (geste === 'faite' && !creeParMonQG(element)) return null;
  await ecrire(base, table, id, { raison: NON_CLASSE, geste }, par).catch((e) => console.warn('raison non classée', e.message));
  return RAISONS[table];
}

/**
 * L'appui sur une raison : une seule par élément (un 2e appui ne compte pas). Raison hors liste = refusée.
 * @param {any} base @param {{ table: 'qg_taches'|'qg_relances', id: string, raison: string, par?: string }} o
 */
export async function noterRaison(base, { table, id, raison, par = 'ecran' }) {
  const liste = RAISONS[table];
  if (!liste || !id || !liste.includes(raison)) return { ok: false, message: 'Raison inconnue' };
  const deja = (await base.lire('qg_historique', { element_id: id })).some((h) => h.action === 'raison' && h.apres && h.apres.raison && h.apres.raison !== NON_CLASSE);
  if (deja) return { ok: true, message: 'Déjà noté' };
  await ecrire(base, table, id, { raison }, par);
  return { ok: true, message: 'Merci, c’est noté' };
}
