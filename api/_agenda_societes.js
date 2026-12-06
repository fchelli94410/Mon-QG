// Agenda 2 (exigence T12, 06/12/2026) : à partir de 2027, Franck déclare FCI et Chelsy sans expert-comptable. Les échéances
// qui dépendent d'un chiffre de la société sont calculées ici, jamais inventées :
//  - « tva »        : TVA selon config/<société>.json › tva.periodicite (mensuelle, trimestrielle, annuelle) ; inconnue = alerte
//                     « à recopier depuis l'espace professionnel », bloquante dès le 01/01 de l'année (avant la 1re CA3) ;
//                     société non assujettie (tva.assujettie false) = « sans objet » ;
//  - « acomptesIS » : acompte du 15/03 jugé sur l'IS de « exerciceBase » (N-2), acomptes du 15/06 au 15/12 sur l'IS de N-1
//                     (connu après la liasse de mai) ; dus seulement au-delà de 3 000 € ; IS N-1 inconnu = ligne « à confirmer »
//                     datée du 15/06, visible ; IS N-2 inconnu = alerte.
// Les règles fixes (liasse, solde d'IS) restent dans api/_calendrier.js ; les dates fixes sont dans config/calendrier.json.
import { FCI, CHELSY } from './_config.js';

/** Sociétés par nom de déclarant (champ « qui » / « societe » de config/calendrier.json). */
export const SOCIETES = { FCI, Chelsy: CHELSY };
/** CGI art. 1668 ; BOI-IS-DECLA-20-10 § 380 : acomptes dus seulement si l'IS de référence dépasse ce montant. */
export const SEUIL_ACOMPTES_IS = 3000;
/** Règles calculées ici (les autres le sont par api/_calendrier.js). */
export const REGLES_SOCIETES = new Set(['tva', 'acomptesIS']);

const ISO_MOIS = (an, mois, jour) => `${an}-${String(mois).padStart(2, '0')}-${String(jour).padStart(2, '0')}`;
const prefixe = (e) => String(e.id).replace(new RegExp(`-${e.annee}$`), '');

/**
 * Lignes de TVA d'une année selon la périodicité. Jour exact (15 au 24 selon la société) : dans l'espace professionnel ;
 * l'outil vise le 15 (le plus tôt), reporté au jour ouvré suivant, et marque la date « estimée ».
 * @param {any} e échéance de config/calendrier.json (regle « tva ») @param {string|null} periodicite
 * @param {{ dateLiasse: (an: number) => string, jourOuvre: (iso: string) => string }} h
 */
function lignesTVA(e, periodicite, h) {
  const an = e.annee, p = prefixe(e), base = { qui: e.qui, obligation: e.obligation, confirmee: false, source: e.source, fait: null, applicabilite: "s'applique" };
  if (periodicite === 'mensuelle') return Array.from({ length: 12 }, (_, i) => ({ ...base, id: `${p}-${String(i + 1).padStart(2, '0')}-${an}`, quoi: `TVA de ${e.societe} : CA3 ${i ? 'du mois précédent' : 'de décembre ' + (an - 1)}`, date: h.jourOuvre(ISO_MOIS(an, i + 1, 15)) }));
  if (periodicite === 'trimestrielle') return [[1, `4e trimestre ${an - 1}`], [4, '1er trimestre'], [7, '2e trimestre'], [10, '3e trimestre']].map(([m, t]) => ({ ...base, id: `${p}-t${m}-${an}`, quoi: `TVA de ${e.societe} : CA3 du ${t}`, date: h.jourOuvre(ISO_MOIS(an, Number(m), 15)) }));
  if (periodicite === 'annuelle') return [
    { ...base, id: `${p}-ca12-${an}`, quoi: `TVA de ${e.societe} : CA12 de ${an - 1} (régime simplifié)`, date: h.dateLiasse(an) },
    { ...base, id: `${p}-acompte07-${an}`, quoi: `TVA de ${e.societe} : acompte de juillet (55 % de la TVA de la dernière CA12)`, date: h.jourOuvre(ISO_MOIS(an, 7, 15)) },
    { ...base, id: `${p}-acompte12-${an}`, quoi: `TVA de ${e.societe} : acompte de décembre (40 %)`, date: h.jourOuvre(ISO_MOIS(an, 12, 15)) }];
  return null;
}

/**
 * Développe une échéance à règle de société en lignes datées, en ligne « sans objet » ou « à confirmer », et en alertes.
 * @param {any} e échéance (regle « tva » ou « acomptesIS », champs societe, annee, exerciceBase)
 * @param {{ aujourdhui: string, societes?: Record<string, any>, dateLiasse: (an: number) => string, jourOuvre: (iso: string) => string }} o
 * @returns {{ lignes: any[], alertes: { id: string, quoi: string, qui: string[], bloquante: boolean, source: string|null }[] }}
 */
export function developper(e, { aujourdhui, societes = SOCIETES, dateLiasse, jourOuvre }) {
  const cfg = (societes || {})[e.societe] || {};
  const commun = { id: e.id, quoi: e.quoi, qui: e.qui, obligation: e.obligation, confirmee: false, source: e.source, fait: e.fait || null, condition: e.condition || null };
  if (e.regle === 'tva') {
    if (cfg.tva && cfg.tva.assujettie === false) return { lignes: [{ ...commun, applicabilite: 'sans objet', raison: `${e.societe} non assujettie à la TVA (config/${String(e.societe).toLowerCase()}.json › tva.assujettie)` }], alertes: [] };
    const periodicite = cfg.tva ? cfg.tva.periodicite : null;
    const lignes = lignesTVA(e, periodicite, { dateLiasse, jourOuvre });
    if (lignes) return { lignes, alertes: [] };
    const limite = `${e.annee}-01-01`; // la 1re CA3 de l'année peut tomber dès le 15/01 : il faut la périodicité avant
    return {
      lignes: [{ ...commun, applicabilite: 'à confirmer', raison: `périodicité de TVA de ${e.societe} inconnue (config/${String(e.societe).toLowerCase()}.json › tva.periodicite) : aucune date inventée` }],
      alertes: [{ id: `${e.id}-periodicite`, quoi: `Périodicité de TVA de ${e.societe} à recopier depuis l'espace professionnel (mensuelle, trimestrielle ou annuelle)`, qui: e.qui, bloquante: aujourdhui >= limite, source: e.source || null }]
    };
  }
  // acomptesIS : 15/03 sur l'IS de « exerciceBase » (N-2) ; 15/06, 15/09, 15/12 sur l'IS de N-1 (config/<société>.json › anneeAAAA.fiscal.impot)
  const lireIS = (an) => { const f = (cfg[`annee${an}`] || {}).fiscal || {}; return typeof f.impot === 'number' ? f.impot : null; };
  const p = prefixe(e), an1 = e.annee - 1;
  const acompte = (n, m, an, impot) => ({ ...commun, id: `${p}-${n}-${e.annee}`, quoi: `Acompte d'IS n° ${n} de ${e.societe} (2571), un quart de l'IS ${an}`, date: jourOuvre(ISO_MOIS(e.annee, m, 15)), confirmee: true, applicabilite: "s'applique", raison: `IS ${an} = ${impot} € (plus de ${SEUIL_ACOMPTES_IS} €)` });
  const lignes = [], alertes = [];
  const is0 = lireIS(e.exerciceBase);
  if (is0 === null) {
    lignes.push({ ...commun, id: `${p}-1-${e.annee}`, date: jourOuvre(ISO_MOIS(e.annee, 3, 15)), applicabilite: 'à confirmer', raison: `IS ${e.exerciceBase} de ${e.societe} inconnu : acompte du 15/03 impossible à juger` });
    alertes.push({ id: `${e.id}-is-inconnu`, quoi: `IS ${e.exerciceBase} de ${e.societe} à recopier (liasse) : il décide de l'acompte d'IS du 15/03/${e.annee}`, qui: e.qui, bloquante: false, source: e.source || null });
  } else if (is0 <= SEUIL_ACOMPTES_IS) lignes.push({ ...commun, id: `${p}-1-${e.annee}`, quoi: `Acompte d'IS du 15/03/${e.annee} de ${e.societe}`, applicabilite: 'sans objet', raison: `IS ${e.exerciceBase} de ${e.societe} = ${is0} € (pas plus de ${SEUIL_ACOMPTES_IS} €) : pas d'acompte au 15/03` });
  else lignes.push(acompte(1, 3, e.exerciceBase, is0));
  const is1 = lireIS(an1);
  if (is1 === null) lignes.push({ ...commun, id: `${p}-2a4-${e.annee}`, quoi: `Acomptes d'IS du 15/06 au 15/12/${e.annee} de ${e.societe}`, date: jourOuvre(ISO_MOIS(e.annee, 6, 15)), applicabilite: 'à confirmer', raison: `IS ${an1} de ${e.societe} inconnu tant que la liasse ${an1} n'est pas faite (mai ${e.annee}) : acomptes dus seulement s'il dépasse ${SEUIL_ACOMPTES_IS} €` });
  else if (is1 <= SEUIL_ACOMPTES_IS) lignes.push({ ...commun, id: `${p}-2a4-${e.annee}`, quoi: `Acomptes d'IS du 15/06 au 15/12/${e.annee} de ${e.societe}`, applicabilite: 'sans objet', raison: `IS ${an1} de ${e.societe} = ${is1} € (pas plus de ${SEUIL_ACOMPTES_IS} €) : pas d'acompte du 15/06 au 15/12` });
  else lignes.push(...[[2, 6], [3, 9], [4, 12]].map(([n, m]) => acompte(n, m, an1, is1)));
  return { lignes, alertes };
}
