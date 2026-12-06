// Tableau d'avancement (SUI1, 06/12/2026) : état « Réel » des exigences, mesuré sur les vraies données.
// Une exigence n'a un état Réel que si un indicateur existe ici ; sinon elle est « non mesuré » (jamais deviné).
// Chaque indicateur reçoit les données déjà lues (état du serveur, configuration) et rend { etat: 'vert'|'rouge', texte }.
import { reglesAVerifier, suiviLoiFinances } from './_veille.js';
import { gelsRompus } from './_regles_gel.js';
import { NUITS_VISEES } from './_bilan_nuit.js';
import { DECLARATIONS } from './_signature.js';
import { SAUVEGARDE_MAX_H } from './_porte.js';
import { existe, listeDe } from './_etat.js';

const H = 3600e3, J = 24 * H;

/** @typedef {{ etat: 'vert'|'rouge', texte: string }} Mesure */
/** @param {string} texte @returns {Mesure} */
const vert = (texte) => ({ etat: 'vert', texte });
/** @param {string} texte @returns {Mesure} */
const rouge = (texte) => ({ etat: 'rouge', texte });
const dateFr = (iso) => String(iso || '').slice(0, 10).split('-').reverse().join('/');
/** Valeur d'objet lue dans l'état du serveur ({} ou null = absente). */
const present = (v) => existe(v) && !Array.isArray(v);

/** Les clés de l'état du serveur dont les indicateurs ont besoin, pour l'année d'imposition `an`. @param {number} an */
export const clesEtat = (an) => ['sauvegarde', 'compteur-nuits', 'demandes-defaut', 'arrivee', ...DECLARATIONS.map((d) => `signature:${d}:${an}`)];

/**
 * @typedef {{ an: number, aujourdhui: string, maintenant: number, etat: Record<string, any>, fiscalite: Record<string, any>, echeances: { id: string, date: string }[], sansDate: string[], fraicheurJours?: number }} Contexte
 * `fraicheurJours` (config/suivi.json › seuils) : au-delà, une donnée de nuit est périmée (robot arrêté ?).
 * @type {Record<string, (c: Contexte) => { etat: 'vert'|'rouge'|'non mesuré', texte: string }>}
 */
export const INDICATEURS = {
  // T5 : la sauvegarde est restaurée chaque nuit (plus de SAUVEGARDE_MAX_H heures = en retard, même seuil que la porte d'écriture)
  T5: ({ etat, maintenant }) => {
    const t = present(etat.sauvegarde) ? Date.parse(etat.sauvegarde.quand) : NaN;
    if (!Number.isFinite(t)) return rouge('aucune restauration connue');
    const h = Math.round((maintenant - t) / H);
    return h <= SAUVEGARDE_MAX_H ? vert(`restaurée il y a ${h} h`) : rouge(`dernière restauration il y a ${h} h`);
  },
  // SUI2 : le compteur des nuits tourne (dernière nuit comptée il y a fraicheurJours jours au plus)
  SUI2: ({ etat, maintenant, fraicheurJours = 2 }) => {
    const c = etat['compteur-nuits'];
    if (!present(c) || !c.date) return rouge('compteur jamais lancé');
    const age = Math.floor((maintenant - Date.parse(c.date)) / J);
    const texte = `${c.n || 0} / ${NUITS_VISEES} nuits, dernière nuit le ${dateFr(c.date)}`;
    return age <= fraicheurJours ? vert(texte) : rouge(`${texte} (robot arrêté ?)`);
  },
  // SUI3 : demandes « défaut » des 30 derniers jours ; liste jamais écrite = « non mesuré » (jamais vert sans donnée)
  SUI3: ({ etat, maintenant }) => {
    if (!existe(etat['demandes-defaut'])) return { etat: 'non mesuré', texte: 'aucune demande classée enregistrée' };
    const liste = listeDe(etat['demandes-defaut']);
    const depuis = new Date(maintenant - 30 * J).toISOString().slice(0, 10);
    const n = liste.filter((d) => String(d.quand || '') >= depuis).length;
    return n ? rouge(`${n} demande${n > 1 ? 's' : ''} « défaut » en 30 j`) : vert('0 demande « défaut » en 30 j');
  },
  // T9 et SUI4 : la Ligne d'arrivée a été calculée sur les vraies données depuis 2 jours au plus
  T9: (c) => arrivee(c),
  SUI4: (c) => arrivee(c),
  // FC1 : les feuilles de contrôle de l'année sont signées
  FC1: ({ etat, an }) => {
    const signees = DECLARATIONS.filter((d) => present(etat[`signature:${d}:${an}`]) && etat[`signature:${d}:${an}`].quand);
    const texte = `${signees.length} / ${DECLARATIONS.length} feuilles ${an} signées`;
    return signees.length === DECLARATIONS.length ? vert(texte) : rouge(texte);
  },
  // R2 : règles de l'année gelées, et pas modifiées depuis
  R2: ({ fiscalite, an }) => {
    const gel = (fiscalite.gels || {})[String(an)];
    if (!gel) return rouge(`règles ${an} pas encore gelées`);
    return gelsRompus(fiscalite).some((g) => g.an === an) ? rouge(`règles ${an} modifiées après le gel du ${gel.date}`) : vert(`règles ${an} gelées le ${dateFr(gel.date)}`);
  },
  // L4 : loi de finances de l'année du dépôt publiée et intégrée
  L4: ({ fiscalite, an, aujourdhui }) => {
    const lf = fiscalite[`loiFinances${an + 1}`];
    if (!lf) return rouge(`loi de finances ${an + 1} non suivie`);
    const s = suiviLoiFinances(lf, aujourdhui);
    return s.statut === 'publiée' && !s.alertes.length ? vert(`loi de finances ${an + 1} publiée et intégrée`) : rouge(`loi de finances ${an + 1} : ${s.statut}`);
  },
  // T2 : règles fiscales sourcées, datées et confirmées pour l'année
  T2: ({ fiscalite, an, aujourdhui }) => {
    const n = reglesAVerifier(fiscalite, an, aujourdhui).length;
    return n ? rouge(`${n} règle${n > 1 ? 's' : ''} à revérifier pour ${an}`) : vert(`règles ${an} toutes sourcées et datées`);
  },
  // T1 : chaque échéance de l'année a sa date
  T1: ({ echeances, sansDate, an }) => {
    if (sansDate.length) return rouge(`${sansDate.length} échéance${sansDate.length > 1 ? 's' : ''} sans date`);
    return echeances.length ? vert(`${echeances.length} échéances ${an} datées`) : rouge(`aucune échéance ${an} dans le calendrier`);
  }
};

/** @param {Contexte} c */
function arrivee({ etat, maintenant, fraicheurJours = 2 }) {
  const a = etat.arrivee;
  if (!present(a) || !Array.isArray(a.lignes)) return rouge('Ligne d’arrivée jamais calculée sur les vraies données');
  const age = Math.floor((maintenant - Date.parse(a.quand)) / J);
  const texte = a.lignes.map((l) => `${l.nom} ${l.pct == null ? '?' : l.pct} %`).join(', ');
  return age <= fraicheurJours ? vert(texte) : rouge(`${texte} (lue le ${dateFr(a.quand)})`);
}

/**
 * État Réel d'une exigence.
 * @param {string} id @param {Contexte} contexte @param {Record<string, Function>} [indicateurs]
 * @returns {{ etat: 'vert'|'rouge'|'non mesuré', texte: string }}
 */
export function etatReel(id, contexte, indicateurs = INDICATEURS) {
  const f = indicateurs[id];
  if (!f) return { etat: 'non mesuré', texte: 'aucun indicateur sur les vraies données' };
  try {
    return f(contexte);
  } catch (e) {
    return rouge(`mesure impossible : ${e.message}`);
  }
}
