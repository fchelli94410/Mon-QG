// D100 (13/12/2026, maquette « À jour au … » validée par Franck) : jusqu'où l'appli est à jour, source par source.
// Sources lues, jamais déduites : le dernier pointage déposé (« Pointage bancaire.json » : maj et relevés lus par compte) et le
// dernier passage terminé de chaque robot GitHub (config/fraicheur.json). Une source jamais vue ou illisible est en retard.
import { createRequire } from 'node:module';
import { etatRuns } from './_orga_robots.js';
import { SUSPENDUS, suspendu } from './_departs_robots.js';
const req = createRequire(import.meta.url);
/** Chemin écrit en entier : Vercel voit le fichier et l'embarque (comme api/_config.js). */
// D429 (lot 4 de l'audit « outil pro », B3) : réglages illisibles = panne dite en rouge, jamais « aucun robot » en silence
export const REGLES_FRAICHEUR = (() => { try { return req('../config/fraicheur.json'); } catch (e) { return { robots: [], illisible: String((e && /** @type {any} */ (e).message) || e).slice(0, 120) }; } })();
const JOUR = 864e5, HEURE = 36e5;
const finMois = (m) => { const [a, mo] = m.split('-').map(Number); return new Date(Date.UTC(a, mo, 0)).toISOString().slice(0, 10); };

/** Fin de la période lue d'un relevé (au, sinon fin du mois) ; null si le robot n'a compris aucun mois (couvre) ou rien de lisible.
 *  Jamais la date du nom : une date d'export n'est pas une période lue (relecture D100, GRAVE 1). @param {any} r */
export function dateReleve(r) {
  if (!r || r.couvre) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(r.au || '')) return r.au;
  if (/^\d{4}-\d{2}$/.test(r.mois || '')) return finMois(r.mois);
  return null;
}

/**
 * @param {{ pointage: any, runs: Record<string, any>, regles: any, comptes?: { compte: string, ferme?: string }[], serveur?: Record<string, any>, maintenant?: number, suspendus?: import('./_departs_robots.js').Suspension }} o
 *   runs[workflow] = derniers passages terminés (liste GitHub) ou { erreur } ; comptes = comptes attendus (réglages) ; serveur = valeurs qg_etat
 * @returns {{ aJourAu: string|null, retards: number, robots: number, groupes: { titre: string, lignes: { nom: string, date: string|null, quand: string|null, retard: boolean, action: string|null, robot?: boolean }[] }[] }}
 */
export function fraicheur({ pointage, runs, regles, comptes = [], serveur = {}, maintenant = Date.now(), suspendus = SUSPENDUS }) {
  const jr = Number(regles.joursReleve) || 40, jp = Number(regles.joursPointage) || 35;
  const auj = new Date(maintenant).toISOString().slice(0, 10);
  // relevés : le plus récent de chaque compte ; chaque compte attendu et pas fermé a sa ligne, même sans relevé lu
  const parCompte = new Map();
  for (const c of comptes || []) if (c && c.compte && !(c.ferme && c.ferme <= auj)) parCompte.set(String(c.compte), null);
  for (const r of (pointage && Array.isArray(pointage.releves) ? pointage.releves : [])) {
    const d = dateReleve(r);
    if (!r || !r.compte) continue;
    if (!parCompte.has(r.compte)) parCompte.set(r.compte, null);
    if (d && (!parCompte.get(r.compte) || parCompte.get(r.compte) < d)) parCompte.set(r.compte, d);
  }
  const releves = [...parCompte].sort((a, b) => a[0].localeCompare(b[0])).map(([nom, d]) => {
    if (!d) return { nom, date: null, quand: null, retard: true, action: 'aucun relevé lu : dépose-le dans OneDrive' };
    const retard = maintenant - Date.parse(d + 'T12:00:00Z') > jr * JOUR;
    return { nom, date: d, quand: null, retard, action: retard ? `relevé suivant pas encore lu (plus de ${jr} jours) : le robot du PC lit les opérations en ligne, en lecture seule (D372)` : null };
  });
  if (!releves.length) releves.push({ nom: 'Aucun relevé lu', date: null, quand: null, retard: true, action: 'pointage jamais déposé : lance le pointage' });
  // relevés déposés mais pas compris par le robot (PDF illisible, période introuvable…) : un par fichier, avec sa raison
  const nonLus = (pointage && Array.isArray(pointage.relevesNonLus) ? pointage.relevesNonLus : []).filter((x) => x && x.nom)
    .map((x) => ({ nom: `${x.compte || 'Compte ?'} : ${x.nom}`, date: null, quand: null, retard: true, action: `relevé non lu : ${x.raison || 'raison non dite'}` }));
  // pointage
  const pm = pointage && pointage.maj && !Number.isNaN(Date.parse(pointage.maj)) ? pointage.maj : null;
  const calc = [{ nom: 'Pointage des dépenses', date: null, quand: pm, retard: !pm || maintenant - Date.parse(pm) > jp * JOUR, action: !pm ? 'jamais déposé : lance le pointage' : maintenant - Date.parse(pm) > jp * JOUR ? `pas refait depuis plus de ${jp} jours : lance le pointage` : null }];
  // robots : même règle que l'écran des robots (etatRuns : annulé, sauté écartés)
  const groupes = new Map([['Mails et papiers', /** @type {any[]} */ ([])], ['Calculs', calc]]);
  // D429 (B3) : réglages des robots illisibles ou vides = aucun robot suivi : une ligne rouge (panne), pas un écran tout vert
  if ((regles && regles.illisible) || !Array.isArray(regles && regles.robots) || !regles.robots.length) calc.push({ nom: 'Suivi des robots', date: null, quand: null, retard: true, action: `réglages des robots (config/fraicheur.json) ${regles && regles.illisible ? `illisibles : ${regles.illisible}` : 'vides'} : aucun robot suivi, panne à réparer` });
  for (const rb of regles.robots || []) {
    const liste = runs ? runs[rb.workflow] : null;
    let ligne;
    if (!Array.isArray(liste)) ligne = { retard: true, quand: null, action: 'GitHub ne répond pas : état inconnu' };
    else {
      const l = rb.seulPlanifie ? liste.filter((x) => x && x.event === 'schedule') : liste;
      const e = etatRuns(l);
      const sv = rb.etatServeur ? serveur[rb.etatServeur] : null;
      if (e.etat === 'inconnu') ligne = { retard: true, quand: e.quand, action: 'aucun passage terminé connu' };
      else if (e.etat === 'rouge') ligne = { retard: true, quand: e.quand, action: 'dernier passage en échec : à regarder' };
      else if (sv && sv.statut === 'Raté') ligne = { retard: true, quand: sv.quand || e.quand, action: 'dernier passage raté sur le serveur : à regarder' };
      else if (maintenant - Date.parse(String(e.quand)) > rb.maxHeures * HEURE) ligne = { retard: true, quand: e.quand, action: suspendu(rb.workflow, Date.parse(String(e.quand)), maintenant, suspendus) || `pas passé depuis plus de ${rb.maxHeures} h` };
      else ligne = { retard: false, quand: e.quand, action: null };
    }
    if (!groupes.has(rb.groupe)) groupes.set(rb.groupe, []);
    (groupes.get(rb.groupe) || []).push({ nom: rb.nom, date: null, robot: true, ...ligne }); // D134 (P12, C1) : robot de l'appli, pas une tâche de l'utilisateur
  }
  const tout = [{ titre: 'Relevés bancaires', lignes: releves }, ...(nonLus.length ? [{ titre: 'Relevés déposés mais pas lus', lignes: nonLus }] : []), ...[...groupes].map(([titre, lignes]) => ({ titre, lignes }))];
  // D134 (P12, C1) : retards = toutes les sources en retard (inchangé) ; robots = parmi elles, les robots de l'appli (rien à faire pour
  // l'utilisateur : l'écran les montre en gris, hors du rouge)
  const robots = tout.reduce((s, g) => s + g.lignes.filter((l) => l.retard && /** @type {any} */ (l).robot).length, 0);
  return { aJourAu: pm, retards: tout.reduce((s, g) => s + g.lignes.filter((l) => l.retard).length, 0), robots, groupes: tout };
}

/** Lecture réelle (OneDrive + GitHub + qg_etat) : toujours l'état d'aujourd'hui (pointage de l'année en cours, sinon de l'année
 *  d'avant en début d'année), quelle que soit l'année regardée à l'écran. @param {string} at @param {number} an année en cours @param {any} [deps] */
export async function lireFraicheur(at, an, deps = {}) {
  const L = deps.lmnp || (await import('./_lmnp.js'));
  const gh = deps.gh || (await import('./_orga_robots.js')).ghLire;
  const regles = deps.regles || REGLES_FRAICHEUR;
  const lire = (/** @type {number} */ a) => L.contenuJson(at, L.pointageChemin(a)).catch((/** @type {any} */ e) => { if (e && e.reconnect) throw e; return null; });
  const pointage = (await lire(an)) || (await lire(an - 1));
  const runs = Object.fromEntries(await Promise.all((regles.robots || []).map(async (/** @type {any} */ rb) => {
    const r = await Promise.resolve().then(() => gh(`/actions/workflows/${rb.workflow}/runs?per_page=10&status=completed`)).catch(() => null);
    return [rb.workflow, r && Array.isArray(r.workflow_runs) ? r.workflow_runs : null];
  })));
  const cles = (regles.robots || []).map((/** @type {any} */ rb) => rb.etatServeur).filter(Boolean);
  const serveur = deps.serveur || (cles.length ? await lireServeur(cles) : {});
  return fraicheur({ pointage, runs, regles, comptes: deps.comptes || L.comptesFraicheur(), serveur, maintenant: deps.maintenant || Date.now() });
}

/** Valeurs qg_etat (ex. tri:dernier) ; {} si la base n'est pas joignable (le robot reste jugé sur GitHub). @param {string[]} cles */
async function lireServeur(cles) {
  try {
    const { coeurActif } = await import('./_coeur/robots.js');
    if (!coeurActif()) return {};
    const b = (await import('./_coeur/base.js')).baseSupabase();
    /** @type {Record<string, any>} */ const out = {};
    for (const p of [...new Set(cles.map((k) => k.split(':')[0] + ':'))]) { const v = await b.etats(p); for (const [k, x] of Object.entries(v || {})) out[p + k] = x; }
    return out;
  } catch { return {}; }
}
