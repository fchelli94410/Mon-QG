// Calendrier des dates limites (05/12, faille A12) : chaque déclaration de Franck, du LMNP, de FCI et de Chelsy a sa date,
// calculée par la règle de la loi quand le calendrier fiscal n'est pas publié (alors marquée « à confirmer »).
// Ce qui est en retard ou à moins de 30 jours sort dans « Ma journée » et sur l'écran perso : c'est le rappel.

const JOUR = 86400000;
const iso = (d) => d.toISOString().slice(0, 10);

/** Dimanche de Pâques (calcul de Meeus), en UTC. @param {number} an */
function paques(an) {
  const a = an % 19, b = Math.floor(an / 100), c = an % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(an, mois - 1, jour);
}

/** Jours fériés de France métropolitaine. @param {number} an */
export function feries(an) {
  const p = paques(an);
  return new Set([`${an}-01-01`, `${an}-05-01`, `${an}-05-08`, `${an}-07-14`, `${an}-08-15`, `${an}-11-01`, `${an}-11-11`, `${an}-12-25`,
    iso(new Date(p + JOUR)), iso(new Date(p + 39 * JOUR)), iso(new Date(p + 50 * JOUR))]);
}

// 05/12 (R3, spécifications RT1) : années où la DGFiP a publié le délai de 15 jours du dépôt en ligne. Une année absente : on vise
// la date légale (sans les 15 jours). À compléter dès la publication du calendrier fiscal (config/calendrier.json › delaiEnLignePublie).
import { CALENDRIER, PRENOM } from './_config.js';
import { developper, REGLES_SOCIETES, applicabiliteRecalculee } from './_agenda_societes.js';
const enLignePublie = (an) => (CALENDRIER.delaiEnLignePublie || []).includes(an);
const ouvre = (t, f) => { const d = new Date(t); return d.getUTCDay() !== 0 && d.getUTCDay() !== 6 && !f.has(iso(d)); };

/**
 * Date limite des liasses (2031, 2065, 2033) d'un exercice clos le 31/12 : 2e jour ouvré après le 1er mai de `an`,
 * + 15 jours en ligne seulement si la DGFiP les a publiés pour cette année.
 * @param {number} an année du dépôt
 * @param {{ enLigne?: boolean }} [opts]
 */
export function dateLiasse(an, { enLigne = enLignePublie(an) } = {}) {
  const f = feries(an);
  let t = Date.UTC(an, 4, 1), ouvres = 0;
  while (ouvres < 2) {
    t += JOUR;
    const d = new Date(t);
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6 && !f.has(iso(d))) ouvres++;
  }
  return iso(new Date(t + (enLigne ? 15 * JOUR : 0)));
}

/** Solde d'IS (2572) d'un exercice clos le 31/12 : 15 mai de `an`, reporté au jour ouvré suivant (spécifications RS9). @param {number} an */
export function dateSoldeIS(an) {
  const f = feries(an);
  let t = Date.UTC(an, 4, 15);
  while (!ouvre(t, f)) t += JOUR;
  return iso(new Date(t));
}

/** Date ISO reportée au jour ouvré suivant si elle tombe un samedi, un dimanche ou un jour férié. @param {string} jour AAAA-MM-JJ */
export function jourOuvre(jour) {
  let t = Date.parse(jour);
  const f = feries(new Date(t).getUTCFullYear());
  while (!ouvre(t, f)) t += JOUR;
  return iso(new Date(t));
}

// Action 75 (22/12/2026) : obligation due chaque mois au même jour (« regle » : « mensuelle »). « {mois} » dans « quoi » et « titreEcran »
// est remplacé par le mois déclaré (le mois précédent). « mois » limite les mois de dépôt ; « faits » = { mois: date du dépôt }.
// Règle mal écrite (jour, mois ou année) : l'échéance ressort sans date (contrôle « sansDate »), jamais une date inventée.
const NOMS_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** @param {any} e échéance de config/calendrier.json (regle « mensuelle ») @returns {any[]} */
export function lignesMensuelles(e) {
  const mois = e.mois === undefined ? NOMS_MOIS.map((_, i) => i + 1) : e.mois;
  const entier = (/** @type {any} */ v, /** @type {number} */ min, /** @type {number} */ max) => Number.isInteger(v) && v >= min && v <= max;
  if (!entier(e.annee, 2000, 2100) || !entier(e.jour, 1, 28) || !Array.isArray(mois) || !mois.length || !mois.every((m) => entier(m, 1, 12))) return [{ ...e, date: undefined }];
  const debut = String(e.id).replace(new RegExp(`-${e.annee}$`), '');
  return mois.map((/** @type {number} */ m) => {
    const mm = String(m).padStart(2, '0'), periode = `${NOMS_MOIS[(m + 10) % 12]} ${m === 1 ? e.annee - 1 : e.annee}`;
    const texte = (/** @type {string} */ t) => String(t).replaceAll('{mois}', periode);
    return { ...e, serie: debut, id: `${debut}-${mm}-${e.annee}`, quoi: texte(e.quoi), ...(e.titreEcran ? { titreEcran: texte(e.titreEcran) } : {}), date: `${e.annee}-${mm}-${String(e.jour).padStart(2, '0')}`, fait: (e.faits || {})[m] || null };
  });
}

// 06/12 (T12, Agenda 2) : « applicabilite » d'une échéance conditionnelle : « s'applique » (par défaut), « sans objet » ou
// « à confirmer » ; les deux dernières portent leur « condition » et leur « raison » et peuvent n'avoir aucune date.
const MOTIVEE = new Set(['sans objet', 'à confirmer']);
const motivee = (e) => MOTIVEE.has(e.applicabilite) && Boolean(e.raison);
const resume = (e) => ({ id: e.id, quoi: e.quoi, qui: e.qui || [], obligation: e.obligation || null, condition: e.condition || null, raison: e.raison || null, source: e.source || null });

/**
 * Échéances datées, triées, avec leur état : en retard, proche (≤ `proche` jours), à venir ; faites à part.
 * Les points du foyer qui ont une échéance (config/perso.json › anneeAAAA.points[].echeance) sont repris.
 * Règles de société (TVA, acomptes d'IS) : api/_agenda_societes.js ; leurs alertes sont rappelées en tête.
 * @param {{ echeances: any[] }} cal
 * @param {string} aujourdhui AAAA-MM-JJ
 * @param {{ perso?: Record<string, any>, proche?: number, societes?: Record<string, any>, donnees?: any }} [opts] donnees : données de l'année par société (api/_agenda_societes.js applicabiliteRecalculee)
 */
export function echeances(cal, aujourdhui, { perso, proche = 30, societes, donnees } = {}) {
  const t = Date.parse(aujourdhui);
  const alertes = [];
  const liste = (cal?.echeances || []).flatMap((e) => {
    if (REGLES_SOCIETES.has(e.regle)) {
      const r = developper(e, { aujourdhui, societes, dateLiasse, jourOuvre });
      alertes.push(...r.alertes);
      return r.lignes;
    }
    if (e.regle === 'mensuelle') return lignesMensuelles(e);
    return [{ ...applicabiliteRecalculee(e, donnees, jourOuvre), ...(e.regle === 'liasse' ? { date: dateLiasse(e.annee) } : e.regle === 'soldeIS' ? { date: dateSoldeIS(e.annee) } : {}) }]; // 07/12 (T12, DC24) : « sans objet » recalculé sur les données de l'année
  });
  for (const [k, y] of Object.entries(perso || {})) {
    if (!/^annee\d{4}$/.test(k)) continue;
    for (const p of y.points || []) if (p.echeance && !/^Réglé/.test(String(p.action || ''))) liste.push({ id: `perso-${p.id}`, quoi: `${p.titre} : ${p.action || ''}`.trim(), qui: [p.qui || `${PRENOM}`], date: p.echeance, confirmee: true, source: `config/perso.json › ${k}`, fait: null });
  }
  const res = liste.filter((e) => e.date && e.applicabilite !== 'sans objet').map((e) => {
    const jours = Math.round((Date.parse(e.date) - t) / JOUR);
    // 06/12 (relecture T12) : une ligne « à confirmer » n'est jamais une obligation ferme : ni rouge ni orange, jamais « confirmée »,
    // et son texte le dit (« à confirmer : <raison> ») ; proche ou passée, elle est rappelée comme une question à trancher.
    const doute = (e.applicabilite || "s'applique") !== "s'applique";
    const etat = e.fait ? 'faite' : doute ? 'à confirmer' : jours < 0 ? 'en retard' : jours <= proche ? 'proche' : 'à venir';
    const confirmee = Boolean(e.confirmee) && !doute;
    return { id: e.id, quoi: e.quoi, qui: e.qui || [], date: e.date, jours, etat, confirmee, estimee: !confirmee, source: e.source || null,
      applicabilite: e.applicabilite || "s'applique", ...(doute ? { aConfirmer: `à confirmer : ${e.raison || e.condition || 'condition non écrite'}` } : {}),
      ...(e.condition ? { condition: e.condition } : {}), ...(e.raison ? { raison: e.raison } : {}), ...(e.obligation ? { obligation: e.obligation } : {}), ...(e.sourcePeriodicite ? { sourcePeriodicite: e.sourcePeriodicite } : {}), ...(e.serie ? { serie: e.serie } : {}),
      ...(e.titreEcran ? { titreEcran: e.titreEcran } : {}), ...(doute && e.noteEcran ? { noteEcran: e.noteEcran } : {}) }; // D115 (F5) : titre et note en mots simples pour /compta
  }).sort((a, b) => a.date.localeCompare(b.date));
  // action 75 : mois en retard d'une même obligation mensuelle = un seul rappel, le plus ancien, qui dit combien d'autres mois manquent
  /** @type {Map<string, any[]>} */ const retards = new Map();
  for (const e of res) if (e.serie && e.etat === 'en retard') retards.set(e.serie, [...(retards.get(e.serie) || []), e]);
  const grouper = (/** @type {any} */ e) => {
    const l = (e.etat === 'en retard' && retards.get(e.serie)) || [e];
    return l[0] !== e ? [] : l.length > 1 ? [{ ...e, quoi: `${e.quoi} (et ${l.length - 1} autre${l.length > 2 ? 's' : ''} mois en retard)` }] : [e];
  };
  const sansDate = liste.filter((e) => !e.date && !motivee(e)).map((e) => e.id);
  return {
    echeances: res,
    aRappeler: [...alertes.map((a) => ({ ...a, alerte: true })), ...res.filter((e) => e.etat === 'en retard' || e.etat === 'proche' || (e.etat === 'à confirmer' && e.jours <= proche))
      .map((e) => (e.etat === 'à confirmer' ? { ...e, quoi: `À confirmer avant le ${e.date.split('-').reverse().join('/')} : ${e.quoi} (${e.aConfirmer})` } : e)).flatMap(grouper)],
    alertes,
    sansObjet: liste.filter((e) => e.applicabilite === 'sans objet').map(resume),
    aConfirmer: liste.filter((e) => !e.date && e.applicabilite === 'à confirmer').map(resume),
    sansDate
  };
}

/**
 * Année d'imposition suivie à une date (règle unique, 06/12 : écrans « feuille » et « suivi ») : jusqu'à fin juin, celle
 * qu'on déclare (année d'avant) ; à partir de juillet, l'année en cours.
 * @param {string} aujourdhui AAAA-MM-JJ
 */
export function anneeSuivie(aujourdhui) {
  const [y, m] = String(aujourdhui).split('-').map(Number);
  return m <= 6 ? y - 1 : y;
}

export const PREMIERE_ANNEE = 2020;
/** Dernière année qu'un écran peut demander : l'année en cours + 1. @param {string} aujourdhui AAAA-MM-JJ */
export const anneeMax = (aujourdhui) => Number(String(aujourdhui).slice(0, 4)) + 1;

/**
 * Année demandée par un écran (paramètre « an ») : absente → anneeSuivie ; autre chose que 4 chiffres, ou hors de
 * PREMIERE_ANNEE … anneeMax → erreur (l'appel répond 400).
 * @param {string|null} brut valeur du paramètre @param {string} aujourdhui AAAA-MM-JJ
 * @returns {{ an: number } | { erreur: string }}
 */
export function anneeDemandee(brut, aujourdhui) {
  if (brut == null || brut === '') return { an: anneeSuivie(aujourdhui) };
  const an = Number(brut), max = anneeMax(aujourdhui);
  if (!/^\d{4}$/.test(String(brut)) || an < PREMIERE_ANNEE || an > max) return { erreur: `année ${String(brut).slice(0, 10)} hors de ${PREMIERE_ANNEE} à ${max}` };
  return { an };
}
