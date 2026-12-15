// Cœur de Mon QG — lot 2 de la refonte : vue « fiche » d'une tâche (spec É3, maquette v4 écran 04) et « Changer de dossier ».
// Sources : cahier TAC8 (Monter / Descendre : le jour même, jamais au-dessus d'une échéance due en tête), ECR7 (« N'oublie
// pas » si le réglage est allumé), DON1 (nom de dossier illisible dit en clair, jamais une ligne vide), AGE1 (heure d'un
// rendez-vous pas encore dans Outlook : « Rendez-vous prévu à HH h MM »), MES1 (cree_par_monqg), DOS5 (« dossier »),
// décisions Q6 (dossier changé dans le cœur puis vers Notion par _cascade.modifierItem, jamais par un PATCH direct), Q9.
// Une relance ou une échéance n'a pas encore de fiche v4 (lot 3) : { genre, renvoi: true }, l'écran garde sa feuille.
// Test : tests/lot2-fiche.test.js (base en mémoire, faux Notion, faux _cascade).
import { maJournee } from './regles.js';
import { ajouterJours } from './dates.js';
import { creeParMonQG } from './raisons.js';
import { cleDossier } from './dossiersVue.js';
import { carteClaire } from './carteClaire.js'; // C153

import { INTROUVABLE, heureDe, changerDossier } from './ligneInfos.js';
export { INTROUVABLE, heureDe, changerDossier }; // écrits une seule fois (liste « À faire » et fiche)

/**
 * Liste du jour que l'écran renvoie avec ordonner_liste (P8) : les lignes de la journée dans l'ordre TAC8, sans les échéances
 * dues gardées en tête (elles ne bougent pas, la place des autres se compte sans elles).
 * @param {any[]} lignes lignes de maJournee @param {string} auj
 */
export function idsRangeables(lignes, auj) {
  return lignes.filter((l, i) => !(l.genre === 'echeance' && l.echeance_le && l.echeance_le <= auj && i < 3)).map((l) => l.id);
}

/**
 * @param {any} c le cœur @param {{ taches: any[], relances: any[] }} d données D3 (ouvertes) @param {string} id @param {string} auj
 * @param {{ projets?: (() => Promise<Array<{ id: string, titre: string }>>) | null, nOubliePas?: boolean }} [o]
 */
export async function vueFiche(c, d, id, auj, { projets = null, nOubliePas = true } = {}) {
  const manque = [];
  const t = id ? await c.base.un('qg_taches', 'id', id) : null;
  if (!t || t.statut === 'supprimee') {
    const r = id ? await c.base.un('qg_relances', 'id', id).catch(() => null) : null;
    if (r) return { id, genre: r.genre === 'echeance' ? 'echeance' : 'relance', renvoi: true };
    return { id, introuvable: true, message: INTROUVABLE };
  }
  // dossier : nom lu dans les fiches (cœur, sinon Notion) ; ids avec ou sans tirets (C34)
  let dossier = null;
  if (t.dossier_id) {
    dossier = { id: t.dossier_id, nom: /** @type {string | null} */ (null) };
    try {
      const liste = projets ? await projets() : [];
      const p = (liste || []).find((x) => cleDossier(x.id) === cleDossier(t.dossier_id));
      if (p) dossier.nom = p.titre || null;
      else manque.push({ source: 'D2', texte: 'Dossier lié : nom illisible pour l’instant.' });
    } catch {
      manque.push({ source: 'D2', texte: 'Dossier lié : nom illisible pour l’instant.' });
    }
  }
  // ECR7 : seulement si le réglage est allumé ; illisible = groupe absent et dit dans « manque »
  let noublie = null;
  if (nOubliePas) {
    try {
      const x = { genre: 'tache', id: t.id };
      await (await import('./noublie.js')).avecNoublie(c.base, [x]);
      noublie = x.noublie || null;
    } catch {
      manque.push({ source: 'D3', texte: '« N’oublie pas » : je n’arrive pas à le lire.' });
    }
  }
  // TAC8 : Monter / Descendre valent pour le jour même (tâche du jour ou en retard)
  let place = null, ids = null, lignes = [];
  if (t.statut === 'ouverte' && t.date && t.date <= auj) {
    lignes = maJournee(d, auj).lignes;
    ids = idsRangeables(lignes, auj);
    place = ids.indexOf(t.id);
    if (place < 0) { place = null; ids = null; }
  }
  const clair = carteClaire(t);
  const protegeeAuDessus = place === 0 && !!lignes[0] && lignes[0].id !== t.id;
  return {
    id: t.id,
    genre: 'tache',
    titre: clair.titre,
    detail: clair.faire ? [...clair.infos, 'À faire : ' + clair.faire].join('\n') : (t.detail || ''),
    date: t.date || null,
    statut: t.statut,
    en_retard: !!(t.statut === 'ouverte' && t.date && t.date < auj),
    retard: t.statut === 'ouverte' && t.date && t.date < auj ? Math.round((Date.parse(auj) - Date.parse(t.date)) / 864e5) : 0,
    heure: heureDe(t.detail),
    dossier,
    n_oublie_pas: nOubliePas ? noublie : null,
    noublie_allume: !!nOubliePas,
    cree_par_monqg: creeParMonQG(t),
    place,
    ids_jour: ids,
    peut_monter: place != null && place > 0,
    peut_descendre: place != null && ids != null && place < ids.length - 1,
    raison_monter: protegeeAuDessus ? 'Une échéance due reste en tête : rien ne passe au-dessus' : null,
    aujourdhui: auj,
    demain: ajouterJours(auj, 1),
    dans_une_semaine: ajouterJours(auj, 7), // Q9 : date calculée ici (jour de Paris), jamais par l'écran
    manque
  };
}
