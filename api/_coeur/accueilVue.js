// Cœur de Mon QG — chiffres de l'accueil v4 (lot 1, maquette v4 validée par Franck le 08/12, cahier v1.5).
// Fonctions pures, appelées par la vue « jour » (api.js) et lues telles quelles par les tests :
//   - faites_jour : les tâches cochées aujourd'hui (jour de Paris), pour la partie « Faites » et l'anneau N/M (ECR8) ;
//   - en_retard : les lignes de la journée en retard (ECR11, compteur rouge) ;
//   - attends : les attentes ouvertes (ECR11 « J'attends » ; les échéances n'en sont pas) ;
//   - reponses_pretes : les brouillons Outlook liés à une tâche encore ouverte, lus dans le cœur (qg_etat « brouillon: »,
//     écrits par brouillons.js) ; l'ancien circuit Notion « Réponse prête » n'est plus compté (cahier § 5 ter, ECR11) ;
//   - prenom : lu dans les réglages (config/profil.json, PRENOM de api/_config.js), jamais écrit dans le code.
// Une valeur illisible donne null : l'écran affiche « ? » ou rien, jamais 0 (DON1, ECR11, ECR20).

import { jourParis } from './dates.js';
import { ANCIENNE_TACHE_ROBOT } from './technique.js';

// TAC2 (C85) : une tâche de robot sortie de la liste au passage du soir (marquée faite) n'est pas une tâche faite par l'utilisateur
const deRobot = (t) => t.source === 'robot' || (t.source === 'garde' && ANCIENNE_TACHE_ROBOT.test(String(t.source_id || '')));

/** Tâches faites aujourd'hui (heure de Paris), la plus récente d'abord : [{ id, titre }]. Illisible : null. */
export function faitesDuJour(faites, aujourdhui) {
  if (!Array.isArray(faites)) return null;
  return faites
    .filter((t) => t && t.fait_le && !deRobot(t) && jourParis(new Date(t.fait_le)) === aujourdhui)
    .sort((a, b) => String(b.fait_le).localeCompare(String(a.fait_le)))
    .map((t) => ({ id: t.id, titre: String(t.titre || '').trim() || 'Tâche sans titre' }));
}

/** Lignes de la journée en retard (au moins un jour). Illisible : null. */
export const enRetard = (lignes) => (Array.isArray(lignes) ? lignes.filter((l) => l && Number(l.retard) > 0).length : null);

/** Attentes ouvertes (« J'attends ») ; une échéance n'est pas une attente. Illisible : null. */
export const attentesOuvertes = (relances) => (Array.isArray(relances)
  ? relances.filter((r) => r && (r.statut || 'ouverte') === 'ouverte' && r.genre !== 'echeance').length : null);

/**
 * Brouillons Outlook liés à une tâche encore ouverte (ni envoyés, ni supprimés). Illisible : null.
 * @param {Record<string, any> | null} liens qg_etat « brouillon:<id Outlook> » → { tache, traite?, abandonne? }
 * @param {any[]} tachesOuvertes
 */
export function reponsesPretes(liens, tachesOuvertes) {
  if (!liens || typeof liens !== 'object' || !Array.isArray(tachesOuvertes)) return null;
  const ouvertes = new Set(tachesOuvertes.filter((t) => t && (t.statut || 'ouverte') === 'ouverte').map((t) => t.id));
  return Object.values(liens).filter((l) => l && l.tache && !l.traite && !l.abandonne && ouvertes.has(l.tache)).length;
}

/** Le prénom des réglages, ou null (l'écran dit alors « Belle journée. » sans prénom). */
export const prenomAffiche = (p) => { const s = String(p ?? '').replace(/\s+/g, ' ').trim(); return s ? s.slice(0, 40) : null; };

/**
 * DON1, ECR11 : un chiffre de l'accueil illisible (« ? » à l'écran) est dit en clair dans « À savoir ».
 * @param {{ fait?: any, reponses_pretes?: any }} a ce que renvoie vueAccueil
 */
export function manqueAccueil(a) {
  const illisibles = [a.fait == null ? 'tâches faites' : '', a.reponses_pretes == null ? 'réponses prêtes' : ''].filter(Boolean);
  if (!illisibles.length) return [];
  const quoi = illisibles.join(' et ');
  return [{ source: 'D3', texte: `${quoi.charAt(0).toUpperCase()}${quoi.slice(1)} : illisibles pour l’instant (« ? » à l’écran, jamais un faux 0).` }];
}

/**
 * Tous les champs ajoutés à la vue « jour » par le lot 1.
 * @param {{ faites?: any, lignes?: any, relances?: any, taches?: any, liens?: any, prenom?: any }} d
 * @param {string} aujourdhui AAAA-MM-JJ (jour de Paris)
 */
export function vueAccueil(d, aujourdhui) {
  const faites_jour = faitesDuJour(d.faites, aujourdhui);
  return {
    faites_jour,
    fait: faites_jour ? faites_jour.length : null,
    en_retard: enRetard(d.lignes),
    attends: attentesOuvertes(d.relances),
    reponses_pretes: reponsesPretes(d.liens, d.taches),
    prenom: prenomAffiche(d.prenom)
  };
}
