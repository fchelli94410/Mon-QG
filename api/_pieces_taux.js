// Taux de fiches des pièces (06/12/2026, exigence COL2 ; docs/MATRICE-EXIGENCES.md). Chaque nuit, après le robot des fiches
// (.github/workflows/pieces.yml, op=pieces-taux), pour chacun des 4 outils (LMNP, FCI, Chelsy, perso) : parmi les fichiers
// lisibles suivis (PDF, images : LISIBLE de api/_pieces.js), combien ont une fiche d'identité dans qg_pieces.
// - fichier illisible (scan sans texte ni OCR : « illisible ») : compté À PART, avec sa raison ;
// - fichier sans fiche (jamais lu, lecture en cours ou en échec passager, QUARANTAINE : trop gros, trop long, papier de
//   locataire) : listé, avec sa raison ; une quarantaine n'est jamais retirée du compte (elle n'a pas de fiche) ;
// - jusqu'au 30/06, l'année précédente est mesurée avec l'année en cours (ses papiers arrivent encore) ;
// - 07/12 (point 1, accord de Franck) : papier de locataire (SEC2 : jamais lu ni envoyé à une IA, api/_locataires.js) compté À
//   PART comme « protégé » (avant : « sans fiche », 100 % impossible par construction) ;
// - taux = avec fiche / (lisibles - illisibles - protégés), arrondi vers le BAS (99,95 % n'est jamais 100 %) ; aucun fichier = null.
// Mesure gardée dans qg_etat « pieces-taux:<outil> » ; lue par etat_lmnp et etat_gestion (lireTaux, api/_outils_notes.js).
// Sous 100 %, pas mesuré, mesure trop vieille ou illisible = alerte, jamais un vert inventé. Ne modifie pas api/_pieces.js.

import { LISIBLE, SOURCES, depotSupabase } from './_pieces.js';
import { valeurEtat } from './_etat.js';
import { estLocataire } from './_locataires.js';
import { IDS_SOCIETES } from './_config.js';

export const DOMAINES = ['lmnp', ...IDS_SOCIETES, 'perso']; // 07/12 (T13) : config/gestion.json
export const MAX_LISTE = 50; // fichiers listés au plus (le nombre exact est toujours dit)
export const VIEILLE_MS = 36 * 3600e3; // mesure de plus de 36 h : le robot de nuit n'est pas passé
const ILLISIBLE = /^illisible/; // 06/12 (relecture) : une quarantaine compte comme « sans fiche », pas à part
// 08/12 (point 1, relecture) : « illisible » qui attend encore le robot GitHub (voie lente) = « sans fiche », jamais un faux vert
const ATTEND_LENT = /\(lecture lente|^illisible : trop gros/;
export const cleTaux = (/** @type {string} */ domaine) => `pieces-taux:${domaine}`;

/**
 * Taux d'un outil (pur). fichiers : fichiers suivis { id, nom, dossier } ; fiches : Map id → ligne de qg_pieces.
 * @param {any[]} fichiers @param {Map<string, any>} fiches
 */
export function tauxFiches(fichiers, fiches) {
  const vus = new Set(), sansFiche = [], illisibles = [], proteges = [];
  let avec = 0;
  for (const f of fichiers || []) {
    if (!f || !f.id || vus.has(f.id) || !LISIBLE.test(String(f.nom || ''))) continue;
    vus.add(f.id);
    const fiche = fiches.get(f.id), ligne = { nom: f.nom, dossier: f.dossier || '' };
    if (estLocataire(f) && !(fiche && !fiche.erreur)) proteges.push({ ...ligne, raison: 'papier de locataire : jamais lu par une IA (SEC2)' });
    else if (!fiche) sansFiche.push({ ...ligne, raison: 'jamais lu' });
    else if (!fiche.erreur) avec++;
    else if (ILLISIBLE.test(String(fiche.erreur)) && !ATTEND_LENT.test(String(fiche.erreur))) illisibles.push({ ...ligne, raison: String(fiche.erreur) });
    else sansFiche.push({ ...ligne, raison: String(fiche.erreur) });
  }
  const comptes = vus.size - illisibles.length - proteges.length;
  const parNom = (a, b) => String(a.nom).localeCompare(String(b.nom));
  return {
    lisibles: vus.size, avec_fiche: avec, sans_fiche: sansFiche.length, illisibles: illisibles.length, proteges: proteges.length,
    taux: comptes > 0 ? Math.floor((avec * 1000) / comptes) / 10 : null,
    sans_fiche_liste: sansFiche.sort(parNom), illisibles_liste: illisibles.sort(parNom), proteges_liste: proteges.sort(parNom)
  };
}

/** Alerte d'un taux (pur) : null seulement à 100 %. @param {{ taux: number | null, sans_fiche: number }} r */
export function alerteTaux(r) {
  if (r.taux === null) return 'aucun fichier lisible trouvé : mesure impossible (dossiers à vérifier)';
  if (r.taux < 100) return `${r.sans_fiche} fichier${r.sans_fiche > 1 ? 's' : ''} lisible${r.sans_fiche > 1 ? 's' : ''} sans fiche (taux ${String(r.taux).replace('.', ',')} %) : liste dans sans_fiche_liste`;
  return null;
}

/** Années mesurées : celle demandée, sinon l'année en cours, plus l'année précédente jusqu'au 30/06 inclus. @param {any} an @param {string} jour AAAA-MM-JJ */
export function anneesMesurees(an, jour) {
  if (Number(an)) return [Number(an)];
  const y = Number(jour.slice(0, 4));
  return jour.slice(5) <= '06-30' ? [y - 1, y] : [y];
}

/**
 * Mesure de nuit d'un outil (op=pieces-taux) : fichiers suivis (liste gardée 30 min par le robot des fiches, sinon relue dans
 * OneDrive), fiches lues dans qg_pieces, résultat gardé dans qg_etat. Base ou OneDrive illisible = erreur levée (robot rouge).
 * @param {any} at @param {{ domaine?: string, an?: any, depot?: any, source?: (at: any, an: number) => Promise<any[]>, maintenant?: () => string }} [o]
 */
export async function mesurerDomaine(at, { domaine = 'lmnp', an, depot = depotSupabase(), source, maintenant = () => new Date().toISOString() } = {}) {
  if (!DOMAINES.includes(domaine)) throw new Error('outil inconnu : ' + domaine);
  const quand = maintenant(), jour = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(quand));
  const annees = anneesMesurees(an, jour);
  const fichiers = [];
  for (const a of annees) {
    let l = null;
    if (!source && depot.listeLire) { const v = await depot.listeLire(`pieces-liste:${domaine}:${a}`).catch(() => null); if (v && Array.isArray(v.fichiers)) l = v.fichiers; }
    fichiers.push(...(l || await (source || SOURCES[domaine])(at, a)));
  }
  const fiches = await depot.lire([...new Set(fichiers.map((f) => f.id).filter(Boolean))]);
  const r = tauxFiches(fichiers, fiches);
  const mesure = { ...r, sans_fiche_liste: r.sans_fiche_liste.slice(0, MAX_LISTE), illisibles_liste: r.illisibles_liste.slice(0, MAX_LISTE), proteges_liste: r.proteges_liste.slice(0, MAX_LISTE), an: annees[annees.length - 1], annees, mesure_le: quand };
  await depot.etatEcrire(cleTaux(domaine), mesure);
  return { domaine, ok: r.taux === 100, alerte: alerteTaux(r), ...mesure };
}

/**
 * Taux lu pour etat_lmnp et etat_gestion. Jamais d'exception : base illisible, pas mesuré ou trop vieux = alerte.
 * Outil sans fiches suivies (participations) → null.
 * @param {string} domaine @param {{ lire?: (k: string) => Promise<any>, maintenant?: () => number }} [o]
 */
export async function lireTaux(domaine, { lire, maintenant = Date.now } = {}) {
  if (!DOMAINES.includes(domaine)) return null;
  const vide = { taux: null, sans_fiche_liste: [], illisibles_liste: [] };
  let v;
  try { v = valeurEtat(await (lire || (await import('./_souvenirs.js')).etatLire)(cleTaux(domaine))); }
  catch (e) { return { ...vide, alerte: `taux des fiches illisible (${String((e && e.message) || e).slice(0, 120)})` }; }
  if (!v) return { ...vide, alerte: 'taux des fiches pas encore mesuré par le robot de nuit (pieces.yml)' };
  const { _maj, ...m } = v;
  const age = maintenant() - Date.parse(String(m.mesure_le || _maj || ''));
  const alertes = [alerteTaux({ taux: m.taux ?? null, sans_fiche: Number(m.sans_fiche) || 0 }), !(age <= VIEILLE_MS) ? 'mesure de plus de 36 h : le robot de nuit des fiches n’est pas passé' : null].filter(Boolean);
  return { ...m, alerte: alertes.length ? alertes.join(' ; ') : null };
}
