// 05/12/2026 (audit 8) : sources lues par chiffresLMNP sans échec silencieux.
// Avant : seule la base de « Données communes » était gardée ; « incomplet » (fichier en 503), « ignorees » (correction
// « 6.392 » écartée) et une exception du contrôle étaient jetés → coherence calculée sur les chiffres de départ, tout vert.
// Désormais chaque source non lue (ou corrigée de travers) remonte dans sourcesNonLues : fiable = false, bandeau orange.
import { lireCommun, controleCommun } from './_commun.js';
import { g, cheminApi } from './_jsonsur.js';
import { fecAnnee } from './_compta.js';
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

// 05/12/2026 (audit 9) : FEC de N-1 (provisions) et de N (comparaison au centime) du LMNP. Absent = rien à dire ;
// FEC faux = constat « fec_rejete » ; OneDrive en panne = alerte (sourcesNonLues) : jamais « pas d'écart » ni provisions
// codées en dur prises en silence pour un FEC qui n'a pas pu être lu.
// 05/12 (audit 12, m3) : remarques d'un FEC utilisé (séparateur « ; ») → notesFEC, note orange à l'écran ; chiffres justes (fiable inchangé)
/** @returns {Promise<{ fecPrec: any, fecAn: any, fecRejetes: any[], alertes: string[], notesFEC: string[], fecPrecErreur: string | null }>} */
export async function lireFECs(at, an) {
  const lire = (a) => fecAnnee(at, a, { entite: 'LMNP' }).then((f) => /** @type {any} */ (f)).catch((e) => { if (e.reconnect) throw e; return { nonLu: true, erreur: e.message }; });
  const [prec, cour] = [await lire(an - 1), await lire(an)];
  const bon = (f) => (f && !f.rejete && !f.nonLu ? f : null);
  const alertes = [];
  if (prec && prec.nonLu) alertes.push(`FEC ${an - 1} non lu (${prec.erreur}) : provisions du 31/12/${an - 1} pas vérifiées (risque de charge déduite deux fois)`);
  if (cour && cour.nonLu) alertes.push(`FEC ${an} non lu (${cour.erreur}) : comparaison au centime avec Fideliance pas faite`);
  const fecRejetes = [prec, cour].filter((f) => f && f.rejete).map((f) => ({ code: 'fec_rejete', detail: `${f.nom} pas utilisé : ${f.anomalies.slice(0, 3).map((a) => a.detail).join(' ; ')}` }));
  const notesFEC = [bon(prec), bon(cour)].filter(Boolean).flatMap((f) => (f.remarques || []).map((r) => (r === SEP_NON_REGLEMENTAIRE
    ? `FEC non conforme : séparateur ; — à redemander au cabinet (${f.nom})` : `${f.nom} : ${r}`)));
  const fecPrecErreur = prec && prec.nonLu ? prec.erreur || 'erreur inconnue' : prec && prec.rejete ? `refusé : ${prec.anomalies.slice(0, 3).map((a) => a.detail).join(' ; ')}` : null;
  return { fecPrec: bon(prec), fecAn: bon(cour), fecRejetes, alertes, notesFEC, fecPrecErreur };
}

// 06/12 (DC4) : FEC lus, puis compte de résultat de la liasse comparé au FEC N-1 (api/_ecart_n1.js) : contrôles rouges ajoutés à la
// liasse, anomalies rendues dans ecartsN1 (autocontrôle), alertes de lecture ajoutées à sourcesNonLues. Une ligne d'appel dans chiffresLMNP.
/** @param {any} at @param {number} an @param {any} liasse @param {string[]} sourcesNonLues */
export async function lireFECsEtEcartN1(at, an, liasse, sourcesNonLues) {
  const r = await lireFECs(at, an);
  sourcesNonLues.push(...r.alertes);
  return { ...r, ecartsN1: ecartN1LMNP(liasse, r.fecPrec, an, { raisonN1: r.fecPrecErreur }) };
}
