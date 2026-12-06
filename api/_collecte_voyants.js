// Onglet « Collecte » de l'outil LMNP : voyant de chaque automatisme et bilan d'un site après un passage (règles pures, sans réseau).
// Sortis de api/_lmnp.js le 06/12/2026 (fichier au plafond de lignes) ; tests/collecte-sources.test.js.
// Voyant d'un automatisme d'après ses derniers passages GitHub (pur, testable)
export function voyant(runs) {
  const liste = runs || [];
  const enCours = liste.find((r) => r.status !== 'completed');
  const dernier = liste.find((r) => r.status === 'completed');
  if (enCours) return { etat: 'encours', texte: 'En cours…', quand: enCours.created_at, reussi: (liste.find((r) => r.status === 'completed' && r.conclusion === 'success') || {}).created_at || null };
  if (!dernier) return { etat: 'jamais', texte: 'Jamais lancé', quand: null, reussi: null };
  const ok = dernier.conclusion === 'success';
  // 05/12 (COL7) : date du dernier passage réussi, même si le dernier a échoué (null si aucun succès dans les passages lus)
  const reussi = (liste.find((r) => r.status === 'completed' && r.conclusion === 'success') || {}).created_at || null;
  return { etat: ok ? 'ok' : 'panne', texte: ok ? 'A marché' : 'En panne', quand: dernier.created_at, lien: dernier.html_url, reussi };
}
// COL13 (relecture du 06/12) : robots-sites.yml et robot-ohm.yml sont lancés chaque jour et ne font rien les jours sans
// passage (leur tâche robot est « skipped », le run finit « success ») : ces runs ne comptent pas. Seuls comptent les runs où
// la tâche du robot (ou la tâche « alerte ») a vraiment tourné ; on remonte jusqu'à trouver le dernier passage réel et le
// dernier passage réel réussi (vraie date gardée), par lots de 10 runs (une lecture des tâches par run).
export const TACHES_ROBOT = { 'robots-sites.yml': ['sites', 'alerte'], 'robot-ohm.yml': ['ohm', 'alerte'] };
/**
 * @param {string} workflow @param {any[]} runs runs GitHub, du plus récent au plus ancien
 * @param {(id: number) => Promise<any>} tachesDe lecture de /actions/runs/{id}/jobs
 */
export async function runsReels(workflow, runs, tachesDe) {
  const noms = TACHES_ROBOT[workflow];
  if (!noms) return runs || [];
  const garde = [];
  let reel = false, reussi = false;
  const liste = runs || [];
  for (let i = 0; i < liste.length && !(reel && reussi); i += 10) {
    const lot = liste.slice(i, i + 10);
    const taches = await Promise.all(lot.map((r) => (r.status !== 'completed' ? null : tachesDe(r.id).catch(() => null))));
    lot.forEach((r, k) => {
      if (r.status !== 'completed') { garde.push(r); return; } // en cours : montré « En cours… »
      const t = taches[k];
      // tâches illisibles : le run est gardé mais ne peut pas dire « A marché » (compté comme panne de lecture)
      if (!t || !Array.isArray(t.jobs)) { garde.push({ ...r, conclusion: 'illisible' }); reel = true; return; }
      if (!t.jobs.some((j) => noms.includes(j.name) && j.conclusion && j.conclusion !== 'skipped')) return; // jour sans passage
      garde.push(r); reel = true; if (r.conclusion === 'success') reussi = true;
    });
  }
  return garde;
}
/** Voyant d'un robot lancé chaque jour : seuls les runs où il a vraiment tourné. */
export async function voyantRobot(workflow, runs, tachesDe) {
  const l = await runsReels(workflow, runs, tachesDe);
  if (!l.length && (runs || []).length) return { etat: 'jamais', texte: `Aucun passage réel dans les ${runs.length} derniers lancements`, quand: null, reussi: null };
  return voyant(l);
}
// Bilan d'un site après un passage (pur, testable ; COL7) : la date du dernier passage réussi est gardée quand celui-ci échoue.
export function bilanSuivant(ancien, b, quand) {
  const erreur = String((b && b.erreur) || '').slice(0, 200), sansAcces = !!(b && b.sansAcces);
  return { quand, ranges: Number(b && b.ranges) || 0, deja: Number(b && b.deja) || 0, erreur, sansAcces, reussi: !erreur && !sansAcces ? quand : (ancien && ancien.reussi) || null };
}
