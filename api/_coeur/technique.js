// Cœur de Mon QG — journal technique (TAC2 ; décision G18 ; spec § É7 ; spec technique § 6).
// Les tâches que les robots font pour eux-mêmes (robot en panne, colonne à ajouter, secret trouvé dans la sauvegarde…)
// ne vont plus dans la liste : `source = 'robot'` → une ligne ici (qg_etat, clé `journal-technique`), jamais dans qg_taches,
// donc jamais dans la journée, la liste, Notion ni les réponses de Claude. Même clé (source_id, sinon le titre) = même
// ligne, mise à jour et rouverte (jamais deux) ; « fermer » la garde, marquée faite (rien n'est supprimé, 200 lignes au plus).
// C110 et C146 : secret de la sauvegarde et panne de robot n'ont plus de tâche, seulement leur ligne ici.
export const CLE_JOURNAL_TECHNIQUE = 'journal-technique';
export const MAX_LIGNES = 200;
// Anciennes tâches des robots restées dans la liste avant le 08/12 (source « garde »). Relecture G3 (08/12/2026) : seules les
// colonnes à ajouter sortent ; la panne d'un robot (alerte:) et le secret trouvé dans la sauvegarde (signal:) restent des
// tâches visibles tant que l'écran du journal technique (MES4) n'existe pas.
// C146 (15/12, utilisateur : « c'est tes tâches, faut pas voir ici ») : les pannes (alerte:) sortent aussi ; Claude les lit dans lire_en_premier.
// C110 (13/12) : les anciennes tâches « secret trouvé » (signal:) sortent aussi de la liste (au journal technique, faites).
export const ANCIENNE_TACHE_ROBOT = /^(colonne|signal|alerte):/;
/** LA règle « tâche de robot » (TAC2, C85), seule copie, lue par la liste, l'accueil, les métriques et les mesures : source
 *  « robot », ou ancienne tâche « garde » d'une colonne à ajouter. Secrets (signal:) au journal depuis C110, pannes (alerte:) depuis C146. */
export const tacheDeRobot = (/** @type {any} */ t) => !!t && (t.source === 'robot' || (t.source === 'garde' && ANCIENNE_TACHE_ROBOT.test(String(t.source_id || ''))));
/** C154 (15/12, utilisateur : « sors tout ce que les robots ont mis ») : plus aucune carte écrite par un robot dans la liste (RIB à changer,
 *  papiers, points à trancher, contrôles, documents déposés sur un site, suites d'une attente fermée). Elle reste ouverte (le robot la
 *  retrouve et la referme) et Claude la lit dans lire_en_premier. Les mails mis par l'utilisateur dans « À traiter » restent ses cartes. */
const ROBOTS = new Set(['garde', 'site', 'fermeture']);
export const travailDeClaude = (/** @type {any} */ t) => !!t && ROBOTS.has(t.source) && !tacheDeRobot(t);
/** LA règle « pas une carte de l'utilisateur » : travail d'un robot ou de Claude. */
export const horsListe = (/** @type {any} */ t) => tacheDeRobot(t) || travailDeClaude(t);
/** C157 (15/12, utilisateur : « tu ne crées plus jamais rien si ce n'est pas complètement clair ») : « Documents pour « dossier » » est une attente
 *  écrite par Claude (documentsAttente.js, source_id « docs: »), pas une carte de l'utilisateur. Ouverte en base, lue par Claude ci-dessous. */
export const attenteDeClaude = (/** @type {any} */ r) => !!r && r.source === 'dossier' && String(r.source_id || '').startsWith('docs:');
/** Les attentes que l'utilisateur voit. @template T @param {T} l @returns {T} */
export const attentesVisibles = (l) => /** @type {any} */ (Array.isArray(l) ? l.filter((r) => !attenteDeClaude(r)) : l);
/** Le travail de Claude encore ouvert, pour lire_en_premier. @param {any} base */
export const travailPourClaude = async (base) => {
  const [taches, relances] = await Promise.all([base.lire('qg_taches', { statut: 'ouverte' }), base.lire('qg_relances', { statut: 'ouverte' }).catch(() => null)]);
  return [...taches.filter(travailDeClaude).map((/** @type {any} */ t) => ({ id: t.id, titre: t.titre, detail: String(t.detail || '') })),
    ...(relances ? [] : [{ id: null, titre: 'Attentes de documents : illisibles pour l’instant', detail: 'Réessaie avec mes_relances.' }]),
    ...(relances || []).filter(attenteDeClaude).map((/** @type {any} */ r) => ({ id: r.id, titre: r.objet, detail: 'Encore attendu : ' + (r.elements || []).filter((/** @type {any} */ e) => e && e.etat === 'ouvert').map((/** @type {any} */ e) => e.libelle).join(' ; ') }))];
};
// M1 : un seul écrivain à la fois sur la clé du journal (lecture puis réécriture de toute la liste)
const VERROU = 'verrou:' + CLE_JOURNAL_TECHNIQUE;
/** @template T @param {any} base @param {() => Promise<T>} fn @returns {Promise<T>} */
async function sousVerrou(base, fn) {
  let pris = false;
  if (base && typeof base.prendreVerrou === 'function') {
    for (let i = 0; i < 20 && !pris; i++) {
      pris = await base.prendreVerrou(VERROU, 15000).catch(() => false);
      if (!pris) await new Promise((r) => setTimeout(r, 150));
    }
  }
  try { return await fn(); } finally { if (pris) await base.lacherVerrou(VERROU).catch(() => {}); }
}

/** @param {any} base @returns {Promise<any[]>} */
export async function lignesTechniques(base) {
  const v = (await base.etats(CLE_JOURNAL_TECHNIQUE).catch(() => ({})))[''];
  return Array.isArray(v && v.lignes) ? v.lignes : [];
}
/** @param {any} base @returns {Promise<any[]>} */
export const ouvertesTechniques = async (base) => (await lignesTechniques(base)).filter((l) => l.statut === 'ouverte');

/** C146 : les pannes de robots encore ouvertes, pour Claude (lire_en_premier) ; l'écran a son bandeau rouge (pannesEcran, D398). @param {any} base */
export const pannesPourClaude = async (base) => (await ouvertesTechniques(base)).filter((l) => /^alerte:/.test(String(l.source_id || ''))).map((l) => ({ panne: l.titre, detail: l.detail, depuis: l.cree_le ? String(l.cree_le).slice(0, 10) : l.date }));
/** Nom du robot dans une alerte, et fichier du robot si l'alerte est celle d'un robot arrêté exprès, raté avant l'arrêt (null = vraie panne) :
 *  une seule règle pour l'écran et le bilan de nuit (29/12, lot boite-lue-1). « :en cours » = état qui dure, jamais un robot.
 *  @param {any} l */
export const nomAlerte = (l) => (/« (.+?) »/.exec(String(l.titre || '')) || [])[1] || String(l.titre || 'robot').slice(0, 60);
/** @param {any} l @param {number} maintenant @param {import('../_departs_robots.js').Suspension} [suspendus] */
export const fichierArrete = async (l, maintenant, suspendus) => (/^alerte:(?!.*:en cours$)/.test(String(l.source_id || '')) ? (await import('../_departs_robots.js')).arreteExpres(nomAlerte(l), Date.parse(String(l.maj_le || l.cree_le)), maintenant, suspendus) : null);
/** D398 (17/12, ordre écrit de l'utilisateur : « si un robot de contrôle tombe, affiche une alerte rouge visible sur l'écran, sans
 *  passer par Claude ») : les pannes encore ouvertes, une par robot (la plus ancienne date), pour le bandeau rouge de l'accueil.
 *  Ce n'est pas une tâche (C146 tient) : un bandeau qui part tout seul quand le robot repasse au vert.
 *  23/12 (lot alertes-justes) : `genre` dit la vraie situation, sans retirer une ligne : « regler » = état qui dure (place de la base),
 *  pas un robot ; « arrete » = robot arrêté exprès (api/_departs_robots.js › arreteExpres), raté avant l'arrêt ; sinon « panne ».
 *  @param {any} base @param {{ maintenant?: number, suspendus?: import('../_departs_robots.js').Suspension }} [o]
 *  @returns {Promise<{ robot: string, depuis: string | null, genre: 'panne' | 'regler' | 'arrete' }[]>} */
export const pannesEcran = async (base, { maintenant = Date.now(), suspendus } = {}) => {
  /** @type {Map<string, { depuis: string | null, genre: 'panne' | 'regler' | 'arrete' }>} */
  const par = new Map();
  // lecture sans filet (lignesTechniques rend [] si la base ne répond pas) : illisible = erreur, dite à l'écran, jamais « aucune panne »
  const v = (await base.etats(CLE_JOURNAL_TECHNIQUE))[''];
  /** @type {string[] | null | undefined} */
  let repris; // robots repassés depuis l'arrêt (robots:etat) : lus une fois, seulement si un arrêt est en cause ; null = illisible
  for (const l of Array.isArray(v && v.lignes) ? v.lignes.filter((/** @type {any} */ x) => x && x.statut === 'ouverte') : []) {
    if (!/^alerte:/.test(String(l.source_id || ''))) continue;
    const robot = nomAlerte(l);
    const depuis = l.date ? String(l.date).slice(0, 10) : l.cree_le ? String(l.cree_le).slice(0, 10) : null; // date de l'alerte (jour de Paris)
    /** @type {'panne' | 'regler' | 'arrete'} */
    let genre = /:en cours$/.test(String(l.source_id)) ? 'regler' : 'panne';
    const fichier = await fichierArrete(l, maintenant, suspendus);
    if (fichier) {
      if (repris === undefined) repris = await base.etats('robots:').then((/** @type {any} */ e) => ((e.etat && e.etat.repris) || {}).robots || [], () => null);
      if (repris && !repris.includes(fichier)) genre = 'arrete';
    }
    const avant = par.get(robot);
    par.set(robot, { depuis: avant && (!depuis || (avant.depuis && avant.depuis <= depuis)) ? avant.depuis : depuis, genre: avant && GRAVITE.indexOf(avant.genre) < GRAVITE.indexOf(genre) ? avant.genre : genre });
  }
  return [...par].map(([robot, x]) => ({ robot, ...x })).sort((a, b) => String(a.depuis || '').localeCompare(String(b.depuis || '')) || a.robot.localeCompare(b.robot));
};
const GRAVITE = ['panne', 'regler', 'arrete'];

/** @param {any[]} lignes */
function garder(lignes) {
  if (lignes.length <= MAX_LIGNES) return lignes;
  const trop = lignes.length - MAX_LIGNES;
  const faites = lignes.filter((l) => l.statut !== 'ouverte').slice(0, trop).map((l) => l.id);
  return lignes.filter((l) => !faites.includes(l.id)).slice(-MAX_LIGNES);
}
async function ecrire(base, lignes) { await base.etatEcrire(CLE_JOURNAL_TECHNIQUE, { lignes: garder(lignes) }); }

// Rend la même forme que creerTache ({ action, tache }) avec technique: true, pour que l'appelant ne la copie nulle part.
/** @param {any} base @param {{ titre: string, detail?: string | null, date?: string | null, source_id?: string | null, par?: string, cible?: string | null }} d cible : ce que l'alerte vise (api/_cible_alerte.js) */
export const noterTechnique = (base, d, maintenant = new Date().toISOString()) => sousVerrou(base, async () => {
  const lignes = await lignesTechniques(base);
  const cle = String(d.source_id || d.titre);
  const i = lignes.findIndex((l) => l.cle === cle);
  const champs = { titre: String(d.titre || '').slice(0, 160), detail: d.detail ? String(d.detail).slice(0, 400) : null, date: d.date || maintenant.slice(0, 10), statut: 'ouverte', maj_le: maintenant, ...(d.cible ? { cible: d.cible } : {}) };
  if (i > -1) {
    lignes[i] = { ...lignes[i], ...champs, fois: (lignes[i].fois || 1) + 1 };
    await ecrire(base, lignes);
    return { action: 'maj', tache: lignes[i], raison: 'meme_source', technique: true };
  }
  const l = { id: 'jt:' + cle, cle, source: 'robot', source_id: d.source_id || null, par: d.par || null, cree_le: maintenant, fois: 1, ...champs };
  await ecrire(base, [...lignes, l]);
  return { action: 'cree', tache: l, technique: true };
});
/** @param {any} base @param {string} id @param {{ titre?: string, detail?: string, journal?: string }} x */
export const modifierTechnique = (base, id, x) => sousVerrou(base, async () => {
  const lignes = await lignesTechniques(base);
  const l = lignes.find((y) => y.id === id);
  if (!l) return null;
  Object.assign(l, x.titre ? { titre: x.titre } : {}, x.detail !== undefined ? { detail: x.detail } : {}, x.journal ? { journal: x.journal } : {}, { maj_le: new Date().toISOString() });
  await ecrire(base, lignes);
  return l;
});
/** @param {any} base @param {(l: any) => boolean} choisir @returns {Promise<number>} lignes fermées */
export const fermerTechnique = (base, choisir, maintenant = new Date().toISOString()) => sousVerrou(base, async () => {
  const lignes = await lignesTechniques(base);
  let n = 0;
  for (const l of lignes) if (l.statut === 'ouverte' && choisir(l)) { l.statut = 'faite'; l.faite_le = maintenant; delete l.journal; n++; } // rouverte un jour : de nouveau écrite au Journal
  if (n) await ecrire(base, lignes);
  return n;
});

// Une fois, au passage du soir : les anciennes tâches des robots encore ouvertes dans la liste passent au journal
// technique et sortent de la liste (marquées faites, copie Notion marquée faite comme retabli, api/_garde.js).
/** @param {{ base: any, terminerTache: Function, copier?: Function }} k @returns {Promise<number>} */
export async function sortirTachesRobots(k) {
  const vieilles = (await k.base.lire('qg_taches', { statut: 'ouverte' })).filter(tacheDeRobot);
  for (const t of vieilles) {
    await noterTechnique(k.base, { titre: t.titre, detail: t.detail, date: t.date, source_id: t.source_id, par: 'liste' });
    try {
      const r = await k.terminerTache(t.id, { dominos: false }); // C121 : geste de robot = aucun domino
      const copier = k.copier || (await import('./miroir.js')).copierTache;
      await copier(r && r.tache, 'faite', { dominos: false }).catch(() => {});
    } catch (e) { console.warn('journal technique', /** @type {any} */ (e).message); }
  }
  return vieilles.length;
}
