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
// 2e relecture : run en cours compté seulement si la tâche du robot tourne vraiment (un run du jour qui ne fera rien n'affiche
// pas « En cours… ») ; tâches illisibles = « État non lisible », jamais « En panne » ; tâches des runs terminés gardées 5 min.
export const TACHES_ROBOT = { 'robots-sites.yml': ['sites', 'alerte'], 'robot-ohm.yml': ['ohm', 'alerte'] };
export const CACHE_MS = 5 * 60 * 1000;
const cacheTaches = new Map(); // id du run terminé → { t, quand }
export const viderCacheVoyants = () => cacheTaches.clear();
async function tachesEnCache(r, tachesDe, maintenant) {
  const c = r.status === 'completed' ? cacheTaches.get(r.id) : null;
  if (c && maintenant - c.quand < CACHE_MS) return c.t;
  const t = await tachesDe(r.id).catch(() => null);
  const ok = t && Array.isArray(t.jobs) ? t : null;
  if (ok && r.status === 'completed') cacheTaches.set(r.id, { t: ok, quand: maintenant });
  return ok;
}
/**
 * @param {string} workflow @param {any[]} runs runs GitHub, du plus récent au plus ancien
 * @param {(id: number) => Promise<any>} tachesDe lecture de /actions/runs/{id}/jobs
 * @returns {Promise<{ runs: any[], illisible: boolean }>} illisible : un run illisible est plus récent que le dernier passage réel
 */
export async function runsReels(workflow, runs, tachesDe, maintenant = Date.now()) {
  const noms = TACHES_ROBOT[workflow];
  if (!noms) return { runs: runs || [], illisible: false };
  const garde = [];
  let reel = false, reussi = false, illisible = false;
  const liste = runs || [];
  for (let i = 0; i < liste.length && !(reel && reussi); i += 10) {
    const lot = liste.slice(i, i + 10);
    const taches = await Promise.all(lot.map((r) => tachesEnCache(r, tachesDe, maintenant)));
    for (let k = 0; k < lot.length && !(reel && reussi); k++) {
      const r = lot[k], t = taches[k];
      // 3e relecture : run illisible = on ne sait pas s'il a tourné ; l'état est « non lisible » s'il est plus récent que le dernier
      // passage réel, mais on continue de chercher dans les runs suivants (la date d'un dernier succès plus ancien est gardée)
      if (!t) { if (!garde.length) illisible = true; continue; }
      const robot = t.jobs.filter((j) => noms.includes(j.name));
      if (r.status !== 'completed') { if (robot.some((j) => j.status === 'in_progress' || (j.status === 'completed' && j.conclusion !== 'skipped'))) garde.push(r); continue; }
      if (!robot.some((j) => j.conclusion && j.conclusion !== 'skipped')) continue; // jour sans passage
      garde.push(r); reel = true; if (r.conclusion === 'success') reussi = true;
    }
  }
  return { runs: garde, illisible };
}
/** Voyant d'un robot lancé chaque jour : seuls les runs où il a vraiment tourné ; tâches illisibles = « État non lisible ». */
export async function voyantRobot(workflow, runs, tachesDe, maintenant = Date.now()) {
  const { runs: l, illisible } = await runsReels(workflow, runs, tachesDe, maintenant);
  const v = voyant(l);
  if (illisible) return { etat: 'inconnu', texte: 'État non lisible (tâches GitHub illisibles)', quand: null, reussi: v.reussi || null };
  if (!l.length && (runs || []).length) return { etat: 'jamais', texte: `Aucun passage réel dans les ${runs.length} derniers lancements`, quand: null, reussi: null };
  return v;
}
/**
 * Bilans des robots de l'année et de la précédente (passage du 1er janvier), le dernier succès gardé par robot (COL13 :
 * l'agenda ne rattrape un robot que s'il n'a pas réussi depuis son passage prévu). Lecture en panne : levée (l'agenda rattrape).
 * @param {(an: number) => Promise<any>} lire @param {number} an
 */
export async function bilansFusionnes(lire, an) {
  const [avant, cette] = await Promise.all([lire(an - 1), lire(an)]);
  const recent = (x, y) => ((x || '') > (y || '') ? x : y) || null;
  /** @type {Record<string, any>} */
  const r = {};
  for (const b of [avant || {}, cette || {}]) for (const [site, x] of Object.entries(b)) {
    const n = x && typeof x === 'object' ? x : {}, s = r[site] || (r[site] = { reussi: null });
    s.reussi = recent(n.reussi, s.reussi);
    for (const k of ['traite', 'code']) if (n[k]) s[k] = recent(n[k], s[k]);
    // D482 : dates du dernier refus et de la dernière connexion, par compte, sur les deux années (un refus de décembre tient en janvier)
    for (const [bien, d] of Object.entries(n.acces || {})) { s.acces = s.acces || {}; const v = s.acces[bien] || {}; s.acces[bien] = { refus: recent(d.refus, v.refus), ok: recent(d.ok, v.ok) }; }
  }
  return r;
}
// Bilan d'un site après un passage (pur, testable ; COL7) : la date du dernier passage réussi est gardée quand celui-ci échoue.
// D482 : traite = dernier essai allé jusqu'au bout (connecté, refusé ou code demandé) ; code = dernier code demandé ; acces = refus et connexion réussie par compte.
export function bilanSuivant(ancien, b, quand) {
  const erreur = String((b && b.erreur) || '').slice(0, 200), sansAcces = !!(b && b.sansAcces), nb = (x) => Number(b && b[x]) || 0;
  const acces = new Map(Object.entries((ancien && ancien.acces) || {}));
  for (const [bien, e] of Object.entries((b && b.acces) || {}).slice(0, 12)) if (e === 'ok' || e === 'refus') acces.set(String(bien).slice(0, 60), { ...acces.get(bien), [e]: quand });
  const garde = (k) => { const d = (b && b[k] === true ? quand : ancien && ancien[k]) || null; return d ? { [k]: d } : {}; };
  return {
    quand, ranges: nb('ranges'), deja: nb('deja'), erreur, sansAcces, reussi: !erreur && !sansAcces ? quand : (ancien && ancien.reussi) || null,
    ...(nb('pasRanges') ? { pasRanges: nb('pasRanges') } : {}), ...(nb('rates') ? { rates: nb('rates') } : {}), ...garde('traite'), ...garde('code'), ...(acces.size ? { acces: Object.fromEntries(acces) } : {})
  };
}
// D482 : comment finit un compte ouvert : '' = réussi (au moins un document rangé ou reconnu), sinon la raison. L'erreur d'origine
// (mot de passe refusé, code demandé…) passe toujours avant « aucun document ».
export function finDeCompte({ ranges = 0, deja = 0, recus = 0, rates = 0, erreur = '' }) {
  if (erreur) return erreur;
  if (ranges + deja > 0) return '';
  return recus || rates ? `aucun document rangé : ${recus} reçu(s), ${rates} téléchargement(s) raté(s)` : 'aucun document trouvé';
}
/** Date du refus si ce compte a été refusé et que rien n'a changé depuis (ni connexion réussie, ni mot de passe retapé), sinon null. */
export function accesRefuse(acces, compte) {
  const a = (acces || {})[compte.bien];
  return a && a.refus && a.refus > (a.ok || '') && a.refus > (compte.saisi || '') ? a.refus : null;
}
