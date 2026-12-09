// 05/12/2026 (audit 8) : sources lues par chiffresLMNP sans échec silencieux.
// Avant : seule la base de « Données communes » était gardée ; « incomplet » (fichier en 503), « ignorees » (correction
// « 6.392 » écartée) et une exception du contrôle étaient jetés → coherence calculée sur les chiffres de départ, tout vert.
// Désormais chaque source non lue (ou corrigée de travers) remonte dans sourcesNonLues : fiable = false, bandeau orange.
import { lireCommun, controleCommun } from './_commun.js';
import { g, cheminApi } from './_jsonsur.js';
import { fecAnnee, grandLivreAnnee } from './_compta.js';
import { SEP_NON_REGLEMENTAIRE } from './_fec.js';
import { ecartN1LMNP } from './_ecart_n1.js';

// Message lisible de l'état de la base commune (null si tout a été lu)
export function messageCommun(etat) {
  if (!etat) return null;
  const l = [];
  if (etat.incomplet) l.push('Base commune non lue (OneDrive ne répond pas) : contrôle fait sur les chiffres de départ');
  if ((etat.ignorees || []).length) l.push(`Correction de la base commune ignorée (montant illisible : ${etat.ignorees.map((i) => `« ${i.valeur} »`).join(', ')}) : chiffre de départ gardé`);
  if (etat.echec) l.push(`Contrôle avec la base commune en échec (${etat.echec}) : aucun chiffre commun vérifié`);
  return l.length ? l.join(' ; ') : null;
}

// Cohérence registre / base commune, avec l'état de lecture de la base. Une reconnexion OneDrive remonte telle quelle.
/** @returns {Promise<{ coherence: any[], sourceCommune?: any }>} */
export async function coherenceCommune(at, ch, an) {
  let lu;
  try { lu = await lireCommun(at); } catch (e) {
    if (e.reconnect) throw e;
    const etat = { echec: e.message };
    return { coherence: [], sourceCommune: { ...etat, message: messageCommun(etat) } };
  }
  let coherence = [], echec = null;
  try { coherence = controleCommun(ch, lu.base, an); } catch (e) { console.warn('commun', e.message); echec = e.message; }
  const etat = { ...(lu.incomplet ? { incomplet: true } : {}), ...((lu.ignorees || []).length ? { ignorees: lu.ignorees } : {}), ...(echec ? { echec } : {}) };
  return Object.keys(etat).length ? { coherence, sourceCommune: { ...etat, message: messageCommun(etat) } } : { coherence };
}

// Lecture d'un JSON facultatif : fichier absent (404) = null sans alerte ; OneDrive en panne = null AVEC alerte
// (avant : `.catch(() => null)` → panne prise pour « pas de fichier », contrôle sauté en silence).
/** @returns {Promise<{ v: any, alerte: string | null }>} */
export async function jsonFacultatif(at, chemin, nom, suite = 'contrôle sauté') {
  try { return { v: await g(at, cheminApi(chemin) + ':/content'), alerte: null }; } catch (e) {
    if (e.reconnect) throw e;
    return { v: null, alerte: `${nom} non lu (${e.message}) : ${suite}` };
  }
}

/** Grands livres des années closes déjà lus (an → { nom, texte }) : cache simple de l'instance. */
export const GL_CLOS = new Map();

// 05/12/2026 (audit 9) : FEC de N-1 (provisions) et de N (comparaison au centime) du LMNP. Absent = rien à dire ;
// FEC faux = constat « fec_rejete » ; OneDrive en panne = alerte (sourcesNonLues) : jamais « pas d'écart » ni provisions
// codées en dur prises en silence pour un FEC qui n'a pas pu être lu.
// 05/12 (audit 12, m3) : remarques d'un FEC utilisé (séparateur « ; ») → notesFEC, note orange à l'écran ; chiffres justes (fiable inchangé)
// 06/12 (L14) : FEC de N lu → grand livre de N cherché aussi (comparaison compte par compte) ; grand livre non lu = alerte.
// Année close : le grand livre lu une fois est gardé (GL_CLOS) et n'est plus cherché dans OneDrive.
/** @returns {Promise<{ fecPrec: any, fecAn: any, fecRejetes: any[], alertes: string[], notesFEC: string[], fecPrecErreur: string | null, grandLivre: any }>} */
export async function lireFECs(at, an, { close = false, texte = false } = {}) {
  // D73 : texte = garder le texte du FEC de l'année (rapprochement ligne à ligne des pièces avec le cabinet)
  const lire = (a) => fecAnnee(at, a, { entite: 'LMNP', garderTexte: texte && a === an }).then((f) => /** @type {any} */ (f)).catch((e) => { if (e.reconnect) throw e; return { nonLu: true, erreur: e.message }; });
  const [prec, cour] = [await lire(an - 1), await lire(an)];
  const bon = (f) => (f && !f.rejete && !f.nonLu ? f : null);
  const alertes = [];
  if (prec && prec.nonLu) alertes.push(`FEC ${an - 1} non lu (${prec.erreur}) : provisions du 31/12/${an - 1} pas vérifiées (risque de charge déduite deux fois)`);
  if (cour && cour.nonLu) alertes.push(`FEC ${an} non lu (${cour.erreur}) : comparaison au centime avec le cabinet pas faite`);
  const fecRejetes = [prec, cour].filter((f) => f && f.rejete).map((f) => ({ code: 'fec_rejete', detail: `${f.nom} pas utilisé : ${f.anomalies.slice(0, 3).map((a) => a.detail).join(' ; ')}` }));
  const notesFEC = [bon(prec), bon(cour)].filter(Boolean).flatMap((f) => (f.remarques || []).map((r) => (r === SEP_NON_REGLEMENTAIRE
    ? `FEC non conforme : séparateur ; — à redemander au cabinet (${f.nom})` : `${f.nom} : ${r}`)));
  const fecPrecErreur = prec && prec.nonLu ? prec.erreur || 'erreur inconnue' : prec && prec.rejete ? `refusé : ${prec.anomalies.slice(0, 3).map((a) => a.detail).join(' ; ')}` : null;
  const grandLivre = !bon(cour) ? null : close && GL_CLOS.has(an) ? GL_CLOS.get(an) : await grandLivreAnnee(at, an, { entite: 'LMNP' });
  if (close && grandLivre && !grandLivre.nonLu) GL_CLOS.set(an, grandLivre);
  if (grandLivre && grandLivre.nonLu) alertes.push(`Grand livre ${an} non lu (${grandLivre.erreur}) : comparaison grand livre ↔ FEC pas faite`);
  return { fecPrec: bon(prec), fecAn: bon(cour), fecRejetes, alertes, notesFEC, fecPrecErreur, grandLivre };
}

// 06/12 : une seule lecture des FEC par calcul, AVANT la liasse (recoupements L7, L14) ; ses alertes vont une fois dans sourcesNonLues.
/** @param {any} at @param {number} an @param {string[]} sourcesNonLues @param {{ close?: boolean }} [opts] */
export async function lireFECsLMNP(at, an, sourcesNonLues, opts = {}) {
  const r = await lireFECs(at, an, opts);
  sourcesNonLues.push(...r.alertes);
  return r;
}

// 06/12 (DC4) : APRÈS la liasse, compte de résultat comparé au FEC N-1 déjà lu (api/_ecart_n1.js) : contrôles rouges ajoutés à la
// liasse, anomalies rendues (autocontrôle). Aucune lecture, aucune alerte ici.
/** @param {any} liasse @param {{ fecPrec: any, fecPrecErreur: string | null }} fecs @param {number} an */
export function ecartN1Apres(liasse, fecs, an) {
  return ecartN1LMNP(liasse, fecs.fecPrec, an, { raisonN1: fecs.fecPrecErreur });
}
