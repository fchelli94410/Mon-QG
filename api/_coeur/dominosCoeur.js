// Cœur de Mon QG — les dominos tâche ↔ attente appliqués DANS le cœur (décision C121 ; RET3 temps 2, cahier RET3, C91, G54).
// Mêmes règles que l'écran et que api/_cascade.js : public/dominos.js (effetsItem, effetsRelance), lu tel quel, jamais modifié.
// Les lignes du cœur (qg_taches, qg_relances) sont traduites dans la forme de dominos.js, avec un « monde » lu dans le cœur.
//   D1 tâche faite ou effacée → attente liée close (raison « tache_liee ») ;
//   D2 tâche remise → les attentes closes avec elle se rouvrent (repère « dominos:<id de la tâche> ») ;
//   D3 tâche déplacée à un jour → l'attente liée prend le même jour ;
//   D6 attente finie (reçue, close, abandonnée) → la tâche « relancer X » liée est rangée (effacée, pas faite) ;
//   D7 attente rouverte (Annuler, désarchiver) → les tâches rangées avec elle reviennent (repère « dominos:<id de l'attente> »).
// Un seul niveau : chaque effet est appliqué avec { dominos: false } (comme _cascade.appliquer) : jamais de cascade en chaîne.
// Chaque effet est indépendant : un raté est noté dans les journaux, il n'empêche ni les autres ni le geste d'origine.
// Les effets ne sont PAS recopiés vers Notion : la copie (miroir.js → _cascade.js) refait les mêmes dominos dans Notion à partir
// du geste d'origine (sinon double note, et D2 impossible côté Notion). Un geste de robot n'en fait aucun (index.js, qui « garde »).
// Repères : chaque id est gardé avec la version de sa ligne juste après le domino ; il n'est remis (D2, D7) que si la ligne n'a pas
// changé depuis (F1 de la relecture), et seul un id vraiment remis quitte le repère (M2).
// Limites : le cœur n'a pas la colonne « Lien QG » : seule la règle prudente de lies() joue (contact + mot d'attente, ou même
// texte que l'attente ; ce dernier cas ne joue pas pour D1 quand le titre n'a aucun mot d'attente : les attentes ne sont pas lues,
// F3). Les échéances (genre « echeance ») ne sont jamais touchées (une date limite ne suit pas une tâche).
// D4 (dossier fini) reste dans index.js finirDossier (attentes fermées, tâches laissées à Franck) ; D4b et D5 : rien (C121).
import { effetsItem, effetsRelance, sansAcc } from '../../public/dominos.js';

export const RAISON = 'tache_liee'; // « tache » est déjà prise (C119 : attente devenue tâche)
const REPERE = 'dominos:';
const VERBE = /\b(relancer|relance|rappeler|recontacter|attendre|nouvelles)\b/; // = VERBE_ATTENTE de public/dominos.js (non exportée)

/** Tâche du cœur → fiche de dominos.js. @param {any} t */
export const versItem = (t) => ({ id: t.id, title: t.titre || '', type: 'Tâche', archived: t.statut !== 'ouverte', date: t.date ? { start: t.date } : null, parent: t.dossier_id || null });
/** Attente du cœur → relance de dominos.js (notes : repère « [id] » de la tâche qui l'a close, pour D2). @param {any} r @param {string} [notes] */
export const versRelance = (r, notes = '') => ({ id: r.id, statut: r.statut === 'ouverte' ? (r.nb_relances ? 'Relancé' : 'En attente') : r.ferme_raison === 'reponse' ? 'Répondu' : 'Clos',
  dossier: r.objet || '', contact: r.contact || '', prochaine_relance: r.prochaine || null, nombre_relances: r.nb_relances || 0, notes, lienQG: '', projet: '' });
const attente = (r) => r && r.genre !== 'echeance';
/** Entrées d'un repère : [{ id, v }] (v = version de la ligne après le domino). @param {any[]} l */
const entrees = (l) => (l || []).map((x) => (typeof x === 'string' ? { id: x, v: null } : x)).filter((x) => x && x.id);

/** @param {any} base @param {string} id */
const repere = async (base, id) => (await base.etats(REPERE + id).catch(() => ({})))[''] || null;
/** @param {any} base @param {string} id @param {any} v */
const ecrireRepere = (base, id, v) => base.etatEcrire(REPERE + id, v);
const noter = (base, table, id, action, avant, apres) => base.inserer('qg_historique', { table_nom: table, element_id: id, action, avant, apres, par: 'dominos', quand: new Date().toISOString() });

/**
 * Remise d'une ligne fermée par un domino (D2 : attente ; D7 : tâche effacée), sans domino. Seulement si elle est restée comme le
 * domino l'a laissée (même version, garde vraie). Un essai de plus sur un conflit de version. Rend true si elle est rouverte.
 * @param {any} base @param {string} table @param {string} id @param {number | null} v @param {(x: any) => boolean} garde
 */
async function rouvrir(base, table, id, v, garde) {
  for (let essai = 0; essai < 2; essai++) {
    const x = await base.un(table, 'id', id);
    if (!x || x.statut === 'ouverte' || !garde(x) || (v != null && x.version !== v)) return false;
    const patch = table === 'qg_taches' ? { statut: 'ouverte', fait_le: null } : { statut: 'ouverte', ferme_raison: null, ferme_par: null, ferme_le: null };
    try {
      await base.modifier(table, id, patch, x.version);
      await noter(base, table, id, 'rouverte', { statut: x.statut }, { statut: 'ouverte' });
      return true;
    } catch (e) { if (!(/** @type {any} */ (e).concurrence) || essai) throw e; }
  }
  return false;
}
const tacheRangee = (x) => x.statut === 'supprimee'; // une tâche cochée faite ne revient jamais
const fermeeParTache = (x) => x.statut === 'fermee' && x.ferme_raison === RAISON;

/**
 * Remet les lignes d'un repère ; rend les ids remis. Ceux qui ne le sont pas restent dans le repère (M2). Ne lève pas.
 * @param {any} base @param {string} table @param {{ id: string, v: number | null }[]} l @param {(x: any) => boolean} garde
 */
async function remettre(base, table, l, garde) {
  const remis = [];
  for (const e of l) {
    try { if (await rouvrir(base, table, e.id, e.v, garde)) remis.push(e.id); } catch (err) { console.warn('domino du cœur raté (remise)', e.id, /** @type {any} */ (err).message); }
  }
  return remis;
}

/**
 * Applique les effets calculés par dominos.js, un seul niveau. k = { base, aujourdhui, fermerRelance, reporterRelance, supprimerTache }.
 * Rend les effets faits, chacun avec v = version de la ligne après l'effet.
 * @param {any} k @param {any[]} effets @param {any} [origine] la tâche ou l'attente dont vient le geste
 */
async function appliquer(k, effets, origine = null) {
  const faits = [];
  for (const e of effets || []) {
    try {
      let v = null;
      if (e.k === 'relance' && e.set.statut === 'Clos') {
        v = ((await k.fermerRelance(e.id, RAISON, null, { dominos: false })).relance || {}).version ?? null;
        await ecrireRepere(k.base, e.id, { taches: [], par: origine && origine.id, le: k.aujourdhui() }); // fermée par une tâche : rien à remettre (D7) ; par = pour M4
      } else if (e.k === 'relance' && 'prochaine' in e.set && !e.set.statut) await k.reporterRelance(e.id, e.set.prochaine, { dominos: false });
      else if (e.k === 'item' && e.set.archived === true) v = ((await k.supprimerTache(e.id, { dominos: false })).tache || {}).version ?? null;
      else continue; // D2 est fait par remettre() ; D4b, D5 : rien dans le cœur
      faits.push({ ...e, v });
    } catch (err) { console.warn('domino du cœur raté', e.k, e.id, /** @type {any} */ (err).message); }
  }
  return faits;
}

/** D1, D2, D3 : une tâche du cœur vient de changer (avant / après). Ne lève jamais. @param {any} k @param {any} avant @param {any} apres */
export async function apresTache(k, avant, apres) {
  try {
    if (!avant || !apres) return [];
    const A = versItem(avant), B = versItem(apres);
    const ferme = !A.archived && B.archived, rouvre = A.archived && !B.archived;
    const deplace = !B.archived && !!apres.date && (avant.date || null) !== apres.date;
    if (rouvre) {
      // D2 : la règle de dominos.js (notes « [id] ») sur les attentes du repère ; remises seulement si inchangées depuis
      const rep = await repere(k.base, apres.id);
      const l = entrees(rep && rep.relances);
      if (!l.length) return [];
      const lignes = (await Promise.all(l.map((e) => k.base.un('qg_relances', 'id', e.id)))).filter((r) => r && fermeeParTache(r));
      const effets = effetsItem(A, B, { items: [], relances: lignes.map((r) => versRelance(r, '[' + apres.id + ']')) }).filter((e) => e.k === 'relance' && e.set.statut);
      const a = new Set(effets.map((e) => e.id));
      const remis = await remettre(k.base, 'qg_relances', l.filter((e) => a.has(e.id)), fermeeParTache);
      const reste = l.filter((e) => !remis.includes(e.id));
      await ecrireRepere(k.base, apres.id, { relances: reste, le: k.aujourdhui() });
      return effets.filter((e) => remis.includes(e.id));
    }
    if (!deplace && !ferme) return []; // aucune lecture quand rien ne peut jouer (relecture 2 : la règle « même texte » de lies() joue aussi sans mot d’attente, ex. « Fait, j’attends »)
    const relances = (await k.base.lire('qg_relances', { statut: 'ouverte' })).filter(attente).map((r) => versRelance(r));
    const faits = await appliquer(k, effetsItem(A, B, { items: [], relances, aujourdhui: k.aujourdhui() }), apres);
    const closes = faits.filter((e) => e.k === 'relance' && e.set.statut === 'Clos').map((e) => ({ id: e.id, v: e.v }));
    if (ferme && closes.length) await ecrireRepere(k.base, apres.id, { relances: closes, le: k.aujourdhui() });
    return faits;
  } catch (e) { console.warn('dominos du cœur (tâche) :', /** @type {any} */ (e).message); return []; }
}

/** D6 : une attente du cœur vient de finir. Le repère des tâches rangées avec elle est réécrit (dernière fermeture). Ne lève jamais.
 * @param {any} k @param {any} avant @param {any} apres */
export async function apresRelance(k, avant, apres) {
  try {
    if (!avant || !apres || avant.statut !== 'ouverte' || apres.statut === 'ouverte' || !attente(apres)) return [];
    const items = (await k.base.lire('qg_taches', { statut: 'ouverte' })).map(versItem);
    const faits = await appliquer(k, effetsRelance(versRelance(avant), versRelance(apres), { items }), apres);
    const taches = faits.filter((e) => e.k === 'item').map((e) => ({ id: e.id, v: e.v }));
    // F3 : écrit seulement s'il y a des tâches, ou pour vider un repère d'une fermeture d'avant (la dernière fermeture fait foi)
    if (taches.length || entrees((await repere(k.base, apres.id) || {}).taches).length) await ecrireRepere(k.base, apres.id, { taches, le: k.aujourdhui() });
    return faits;
  } catch (e) { console.warn('dominos du cœur (attente) :', /** @type {any} */ (e).message); return []; }
}

/**
 * D7 : une attente du cœur vient d'être rouverte par écriture directe (huitJours « désarchiver », faitSeul « Annuler ») :
 * les tâches rangées avec elle à sa DERNIÈRE fermeture reviennent (inchangées depuis ; celles cochées faites, non).
 * M4 : close par une tâche (« tache_liee ») : elle quitte le repère de cette tâche (sa remise ne la refermera pas deux fois).
 * Rend les ids des tâches remises. Ne lève jamais.
 * @param {any} base @param {string} id de l'attente (cœur) @param {string} [jour]
 */
export async function attenteRouverte(base, id, jour = '') {
  try {
    const rep = await repere(base, id);
    if (!rep) return [];
    const l = entrees(rep.taches);
    const remis = await remettre(base, 'qg_taches', l, tacheRangee);
    if (l.length) await ecrireRepere(base, id, { ...rep, taches: l.filter((e) => !remis.includes(e.id)), le: jour || rep.le || null });
    if (rep.par) {
      const rt = await repere(base, rep.par);
      const lr = entrees(rt && rt.relances);
      if (lr.some((e) => e.id === id)) await ecrireRepere(base, rep.par, { ...rt, relances: lr.filter((e) => e.id !== id) });
    }
    return remis;
  } catch (e) { console.warn('dominos du cœur (attente rouverte) :', /** @type {any} */ (e).message); return []; }
}
