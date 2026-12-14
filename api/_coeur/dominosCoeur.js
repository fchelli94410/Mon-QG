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
// du geste d'origine (sinon double note, et D2 impossible côté Notion).
// Limites : le cœur n'a pas la colonne « Lien QG » : seule la règle prudente de lies() joue (contact + mot d'attente, ou même
// texte que l'attente). Les échéances (genre « echeance ») ne sont jamais touchées (une date limite ne suit pas une tâche).
// D4 (dossier fini) reste dans index.js finirDossier (attentes fermées, tâches laissées à Franck) ; D4b et D5 : rien (C121).
import { effetsItem, effetsRelance } from '../../public/dominos.js';

export const RAISON = 'tache_liee'; // « tache » est déjà prise (C119 : attente devenue tâche)
const REPERE = 'dominos:';

/** Tâche du cœur → fiche de dominos.js. @param {any} t */
export const versItem = (t) => ({ id: t.id, title: t.titre || '', type: 'Tâche', archived: t.statut !== 'ouverte', date: t.date ? { start: t.date } : null, parent: t.dossier_id || null });
/** Attente du cœur → relance de dominos.js (notes : repère « [id] » de la tâche qui l'a close, pour D2). @param {any} r @param {string} [notes] */
export const versRelance = (r, notes = '') => ({ id: r.id, statut: r.statut === 'ouverte' ? (r.nb_relances ? 'Relancé' : 'En attente') : r.ferme_raison === 'reponse' ? 'Répondu' : 'Clos',
  dossier: r.objet || '', contact: r.contact || '', prochaine_relance: r.prochaine || null, nombre_relances: r.nb_relances || 0, notes, lienQG: '', projet: '' });
const attente = (r) => r && r.genre !== 'echeance';

/** @param {any} base @param {string} id */
const repere = async (base, id) => (await base.etats(REPERE + id).catch(() => ({})))[''] || null;
/** @param {any} base @param {string} id @param {any} v */
const ecrireRepere = (base, id, v) => base.etatEcrire(REPERE + id, v);
const noter = (base, table, id, action, avant, apres) => base.inserer('qg_historique', { table_nom: table, element_id: id, action, avant, apres, par: 'dominos', quand: new Date().toISOString() });

// Remise d'une ligne fermée (D2 : attente ; D7 : tâche effacée), sans domino. Une tâche cochée faite ne revient jamais.
async function rouvrir(base, table, id) {
  const x = await base.un(table, 'id', id);
  if (!x || x.statut === 'ouverte' || (table === 'qg_taches' && x.statut !== 'supprimee')) return null;
  const patch = table === 'qg_taches' ? { statut: 'ouverte', fait_le: null } : { statut: 'ouverte', ferme_raison: null, ferme_par: null, ferme_le: null };
  const apres = await base.modifier(table, id, patch, x.version);
  await noter(base, table, id, 'rouverte', { statut: x.statut }, { statut: 'ouverte' });
  return apres;
}

/**
 * Applique les effets calculés par dominos.js, un seul niveau. k = { base, aujourdhui, fermerRelance, reporterRelance, supprimerTache }.
 * @param {any} k @param {any[]} effets @param {any} [origine] la tâche ou l'attente dont vient le geste
 */
async function appliquer(k, effets, origine = null) {
  const faits = [];
  for (const e of effets || []) {
    try {
      if (e.k === 'relance' && e.set.statut === 'Clos') {
        await k.fermerRelance(e.id, RAISON, null, { dominos: false });
        await ecrireRepere(k.base, e.id, { taches: [], par: origine && origine.id, le: k.aujourdhui() }); // fermée par une tâche : rien à remettre (D7)
      } else if (e.k === 'relance' && e.set.statut) await rouvrir(k.base, 'qg_relances', e.id);
      else if (e.k === 'relance' && 'prochaine' in e.set) await k.reporterRelance(e.id, e.set.prochaine, { dominos: false });
      else if (e.k === 'item' && e.set.archived === true) await k.supprimerTache(e.id, { dominos: false });
      else continue; // D4b, D5 : rien dans le cœur
      faits.push(e);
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
    if (!ferme && !rouvre && !deplace) return [];
    let relances;
    if (rouvre) {
      const rep = await repere(k.base, apres.id);
      const ids = (rep && rep.relances) || [];
      relances = (await Promise.all(ids.map((id) => k.base.un('qg_relances', 'id', id)))).filter((r) => r && r.statut === 'fermee' && r.ferme_raison === RAISON).map((r) => versRelance(r, '[' + apres.id + ']'));
    } else relances = (await k.base.lire('qg_relances', { statut: 'ouverte' })).filter(attente).map((r) => versRelance(r));
    const faits = await appliquer(k, effetsItem(A, B, { items: [], relances, aujourdhui: k.aujourdhui() }), apres);
    const closes = faits.filter((e) => e.k === 'relance' && e.set.statut === 'Clos').map((e) => e.id);
    if (ferme && closes.length) await ecrireRepere(k.base, apres.id, { relances: closes, le: k.aujourdhui() });
    if (rouvre) await ecrireRepere(k.base, apres.id, { relances: [], le: k.aujourdhui() }); // repère consommé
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
    await ecrireRepere(k.base, apres.id, { taches: faits.filter((e) => e.k === 'item').map((e) => e.id), le: k.aujourdhui() });
    return faits;
  } catch (e) { console.warn('dominos du cœur (attente) :', /** @type {any} */ (e).message); return []; }
}

/**
 * D7 : une attente du cœur vient d'être rouverte par écriture directe (huitJours « désarchiver », faitSeul « Annuler ») :
 * les tâches rangées avec elle à sa DERNIÈRE fermeture reviennent (celles cochées faites, non). Ne lève jamais.
 * @param {any} base @param {string} id de l'attente (cœur) @param {string} [jour]
 */
export async function attenteRouverte(base, id, jour = '') {
  try {
    const rep = await repere(base, id);
    const ids = (rep && rep.taches) || [];
    const remises = [];
    for (const tid of ids) {
      try { if (await rouvrir(base, 'qg_taches', tid)) remises.push(tid); } catch (e) { console.warn('domino du cœur raté (D7)', tid, /** @type {any} */ (e).message); }
    }
    if (ids.length) await ecrireRepere(base, id, { taches: [], le: jour || null }); // repère consommé
    return remises;
  } catch (e) { console.warn('dominos du cœur (attente rouverte) :', /** @type {any} */ (e).message); return []; }
}
