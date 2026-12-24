// Lot cloture-exercice-1 (étape 77, e5 ; fiche docs/lancements/LOT-cloture-exercice-1.json, avis avant code « pro ») : fermer un exercice et
// tenir le verrou (docs/REFERENCE.md règle 15). La période de clôture est l'exercice. Un exercice se ferme quand il est fini, que son journal est
// validé et intact (e2, journal-fige.js), que plus aucune correction n'attend (e3, journal-corrections.js) et que l'année d'avant est close.
// Une clôture ne se défait pas : aucune fonction ne rouvre ; une erreur d'un exercice clos relève de l'étape 64. Un doute ne donne jamais
// « ouvert ». Module pur, pas branché : rien n'est lu ni rangé ici, aucun montant ni nom rendu. api/_cloture.js (clé « cloture:… ») est
// l'ancienne clôture, sur les chiffres d'avant la reconstruction : autre clé, jamais confondue.
import { empreinteEcritures } from './journal-fige.js';
import { proposerCorrections } from './journal-corrections.js';

export const VERSION_CLOTURE = 'cloture-exercice-1';
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/, H64 = /^[0-9a-f]{64}$/;
const objet = (/** @type {any} */ v) => !!v && typeof v === 'object' && !Array.isArray(v);
const annee = (/** @type {any} */ an) => Number.isInteger(an) && an >= 1000 && an <= 9999;
const instant = (/** @type {any} */ v) => typeof v === 'string' && ISO.test(v) && !Number.isNaN(Date.parse(v));
const jourParis = (/** @type {Date} */ d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(d);

/** @typedef {{ lu: boolean, presente: boolean, valeur?: any }} Cle clé lue par l'appelant : « lu » faux = pas pu lire, jamais « absente » */
/** @typedef {{ entite: string, an: number, cloture: Cle, gel: any, corrections: Cle }} Lecture gel : réponse d'etatGel (e2) pour cette entité et cette année */
/** @typedef {{ premiereAnnee: number, societes: string[] }} Reglages premiereAnnee à la racine de config/lmnp.json ou config/gestion.json ; societes : config/journal-entites.json */
/** @typedef {{ etat: 'ouvert' | 'clos' | 'a-prouver', raison: string | null, valide: boolean | null }} Etat */

/** Période de clôture : l'exercice entier, premier et dernier jour compris. @param {number} an */
export function periodeExercice(an) {
  if (!annee(an)) throw new Error('annee-illisible');
  return { debut: `${an}-01-01`, fin: `${an}-12-31` };
}

/** Clé de la fiche de clôture : une seule par entité et par exercice. @param {string} entite @param {number} an */
export const cleCloture = (entite, an) => `journal-clos:${String(entite).toLowerCase()}:${an}`;

/** Fiche de clôture lue : seule une clé absente veut dire « pas clos ». @param {boolean} presente @param {any} v @param {string} E @param {number} an */
export function lireCloture(presente, v, E, an) {
  if (!annee(an)) return { etat: 'illisible' };
  if (!presente) return { etat: 'absente' };
  const p = periodeExercice(an);
  const ok = objet(v) && v.version === VERSION_CLOTURE && v.entite === E && v.an === an && v.debut === p.debut && v.fin === p.fin && instant(v.le) && v.jour === jourParis(new Date(v.le))
    && v.jour > p.fin && v.auteur === 'utilisateur' && objet(v.valide) && typeof v.valide.cle === 'string' && H64.test(v.valide.empreinte) && instant(v.valide.le) && v.valide.le <= v.le
    && objet(v.corrections) && Number.isInteger(v.corrections.nombre) && v.corrections.nombre >= 0 && H64.test(v.corrections.empreinte);
  return ok ? { etat: 'ok', fiche: v } : { etat: 'illisible' };
}

/** entité, année et réglages ; null si tout est lisible @param {any} entite @param {any} an @param {any} reglages */
function refus(entite, an, reglages) {
  if (!annee(an)) return 'annee-illisible';
  if (!objet(reglages) || !annee(reglages.premiereAnnee) || !Array.isArray(reglages.societes)) return 'reglage-illisible';
  const E = typeof entite === 'string' ? entite.toUpperCase() : '';
  return E === 'LMNP' || (E !== '' && reglages.societes.some((/** @type {any} */ s) => String(s).toUpperCase() === E)) ? null : 'entite-inconnue';
}

/** journal validé : « absente », « ok » (fiche de la bonne entité et de la bonne année) ou « erreur » @param {any} gel @param {string} E @param {number} an */
function lireGel(gel, E, an) {
  if (objet(gel) && gel.etat === 'absente') return 'absente';
  return objet(gel) && gel.etat === 'ok' && objet(gel.fiche) && gel.fiche.entite === E && gel.fiche.an === an && instant(gel.fiche.le) && typeof gel.fiche.cle === 'string' && H64.test(gel.fiche.empreinte) && objet(gel.valide) ? 'ok' : 'erreur';
}

const cleLue = (/** @type {any} */ c) => objet(c) && c.lu === true && typeof c.presente === 'boolean';
const resumer = (/** @type {number} */ an, /** @type {any[]} */ corrections) => ({ nombre: corrections.length, empreinte: empreinteEcritures(an, corrections) });

/**
 * État d'un exercice, pour e3, le verrou et les écrans. « valide » : journal validé et intact ; null si on ne sait pas.
 * @param {Lecture} l @param {Reglages} reglages @returns {Etat}
 */
export function etatExercice(l, reglages) {
  try { return etat(l, reglages); } catch { return { etat: 'a-prouver', raison: 'lecture-illisible', valide: null }; }
}

/** @param {Lecture} l @param {Reglages} reglages @returns {Etat} */
function etat(l, reglages) {
  const doute = (/** @type {string} */ raison, /** @type {boolean | null} */ valide = null) => /** @type {Etat} */ ({ etat: 'a-prouver', raison, valide });
  const r = refus(l.entite, l.an, reglages);
  if (r) return doute(r);
  const E = l.entite.toUpperCase(), an = l.an;
  if (an < reglages.premiereAnnee) return { etat: 'clos', raison: 'annee-du-cabinet', valide: null };
  if (!cleLue(l.cloture)) return doute('cloture-non-lue');
  const g = lireGel(l.gel, E, an);
  if (g === 'erreur') return doute('journal-valide-illisible');
  const valide = g === 'ok';
  if (!cleLue(l.corrections)) return doute('corrections-non-lues', valide);
  if (l.corrections.presente && !Array.isArray(l.corrections.valeur)) return doute('corrections-illisibles', valide);
  const corrections = l.corrections.presente ? l.corrections.valeur : [];
  if (corrections.length && !valide) return doute('corrections-sans-journal-valide', false);
  // journal validé et chaîne des corrections lus par e3 lui-même, face au journal validé : aucune seconde lecture écrite ici
  if (valide) {
    const j = { entite: E, an, valeur: l.gel.valide }, x = proposerCorrections({ entite: E, an, valide: j, corrections, recalcul: j, jour: '', a_jour: false, cloture: 'clos' });
    if (x.etat === 'erreur') return x.erreur === 'corrections-illisibles' ? doute('corrections-illisibles', true) : doute('journal-valide-illisible');
  }
  const c = lireCloture(l.cloture.presente, l.cloture.valeur, E, an);
  if (c.etat === 'absente') return { etat: 'ouvert', raison: null, valide };
  if (c.etat !== 'ok') return doute('fiche-illisible', valide);
  if (!valide) return doute('journal-non-valide', false);
  const f = c.fiche, v = l.gel.fiche, n = resumer(an, corrections);
  if (f.valide.cle !== v.cle || f.valide.empreinte !== v.empreinte || f.valide.le !== v.le) return doute('journal-valide-change', true);
  if (f.corrections.nombre !== n.nombre || f.corrections.empreinte !== n.empreinte) return doute('corrections-changees', true);
  return { etat: 'clos', raison: null, valide: true };
}

/**
 * Année d'avant : close par l'appli, ou par le cabinet pour la première année tenue ici. La même règle vaut pour valider et pour fermer.
 * @param {{ entite: string, an: number, precedente: Lecture | null }} e @param {Reglages} reglages
 * @returns {{ ok: boolean, raison: string | null, precedente: 'cabinet' | 'close' | null }}
 */
export function anneeValidable(e, reglages) {
  const non = (/** @type {string} */ raison) => ({ ok: false, raison, precedente: null });
  if (!objet(e)) return non('lecture-illisible');
  const r = refus(e.entite, e.an, reglages);
  if (r) return non(r);
  if (e.an < reglages.premiereAnnee) return non('annee-du-cabinet');
  if (e.an === reglages.premiereAnnee) return { ok: true, raison: null, precedente: 'cabinet' };
  const p = e.precedente;
  if (!objet(p) || String(/** @type {any} */ (p).entite).toUpperCase() !== e.entite.toUpperCase() || /** @type {any} */ (p).an !== e.an - 1) return non('precedente-pas-close');
  return etatExercice(/** @type {Lecture} */ (p), reglages).etat === 'clos' ? { ok: true, raison: null, precedente: 'close' } : non('precedente-pas-close');
}

/**
 * Peut-on fermer l'exercice ? Toutes les raisons, chacune une fois, dans un ordre fixe ; la fiche à ranger si rien ne s'y oppose.
 * @param {{ lecture: Lecture, precedente: Lecture | null, auteur: string, maintenant: Date, entrees: { recalcul: { entite: string, an: number, valeur: any },
 *   comparaison?: any, a_jour: boolean, suivantOuvert?: boolean, versions?: any, raisons?: any[], remplacements?: any[], voisins?: any[] } }} e
 *   entrees : celles de proposerCorrections, telles quelles ; journal validé, corrections, jour et état viennent d'ici. maintenant : heure du serveur.
 * @param {Reglages} reglages @param {{ juger?: any }} [d] jugement du recalcul (essais)
 */
export function jugerCloture(e, reglages, d = {}) {
  try { return juger(e, reglages, d); } catch { return rendre([{ code: 'lecture-illisible' }]); }
}

const rendre = (/** @type {{ code: string, detail?: any }[]} */ raisons, /** @type {any} */ x = {}) => ({ closable: !raisons.length, raisons, precedente: x.precedente ?? null, ecarts: x.ecarts ?? null, signaux: x.signaux || [],
  cle: raisons.length ? null : x.cle, fiche: raisons.length ? null : x.fiche });

/** @param {any} e @param {Reglages} reglages @param {{ juger?: any }} d */
function juger(e, reglages, d) {
  const l = e.lecture, r = refus(l.entite, l.an, reglages);
  if (r) return rendre([{ code: r }]);
  const E = l.entite.toUpperCase(), an = l.an, { debut, fin } = periodeExercice(an), s = etatExercice(l, reglages);
  if (s.etat === 'clos') return rendre([{ code: s.raison || 'deja-clos' }]);
  /** @type {{ code: string, detail?: any }[]} */ const raisons = [];
  const non = (/** @type {string} */ code, /** @type {any} */ detail) => { if (!raisons.some((x) => x.code === code)) raisons.push(detail === undefined ? { code } : { code, detail }); };

  // 1. qui et quand
  if (e.auteur !== 'utilisateur') non('auteur-non-permis');
  const date = e.maintenant instanceof Date && !Number.isNaN(e.maintenant.getTime()) ? e.maintenant : null, jour = date ? jourParis(date) : null;
  if (!jour) non('instant-absent'); else if (jour <= fin) non('exercice-pas-fini');

  // 2. journal validé et état
  const g = lireGel(l.gel, E, an);
  if (g === 'absente') non('journal-non-valide'); else if (g === 'erreur') non('journal-valide-illisible', objet(l.gel) && typeof l.gel.erreur === 'string' ? l.gel.erreur : undefined);
  if (s.etat === 'a-prouver') non(/** @type {string} */ (s.raison));
  if (date && g === 'ok' && date.getTime() < Date.parse(l.gel.fiche.le)) non('cloture-avant-validation');

  // 3. année d'avant
  const avant = anneeValidable({ entite: E, an, precedente: e.precedente }, reglages);
  if (!avant.ok) non(/** @type {string} */ (avant.raison));

  // 4. plus aucune correction en attente : e3 appelé ici, sur le journal validé lu par e2, jamais une réponse toute faite
  /** @type {any} */ let p = null;
  if (g === 'ok' && s.etat === 'ouvert' && jour && jour > fin) {
    const x = e.entrees, c = objet(x) ? x.recalcul : null;
    if (!objet(c) || String(c.entite).toUpperCase() !== E || c.an !== an) non('corrections-illisibles', 'autre-journal');
    else {
      p = proposerCorrections({ entite: E, an, valide: { entite: E, an, valeur: l.gel.valide }, corrections: corrections(l), recalcul: c, ...('comparaison' in x ? { comparaison: x.comparaison } : {}), jour, a_jour: x.a_jour, cloture: 'ouvert',
        suivantOuvert: x.suivantOuvert, versions: x.versions, raisons: x.raisons, remplacements: x.remplacements, voisins: x.voisins }, d);
      if (p.etat === 'propose') non('corrections-en-attente', p.corrections.length);
      else if (p.etat === 'bloque') non('corrections-bloquees', p.compte_rendu.blocages);
      else if (p.etat !== 'rien') non('corrections-illisibles', p.erreur || p.etat);
    }
  }
  const lus = p && p.etat !== 'erreur', ecarts = lus ? Object.fromEntries(Object.entries(p.ecarts).map(([k, v]) => [k, Array.isArray(v) ? v.length : v])) : null;
  const signaux = [...(lus && p.decision_regle ? ['regle-changee'] : []), ...(jour && jour > periodeExercice(an + 1).fin ? ['cloture-tardive'] : [])];
  if (raisons.length) return rendre(raisons, { precedente: avant.precedente, ecarts, signaux });
  const v = l.gel.fiche;
  return rendre([], { precedente: avant.precedente, ecarts, signaux, cle: cleCloture(E, an), fiche: { version: VERSION_CLOTURE, entite: E, an, debut, fin, jour, le: /** @type {Date} */ (date).toISOString(), auteur: 'utilisateur',
    valide: { cle: v.cle, empreinte: v.empreinte, le: v.le }, corrections: resumer(an, corrections(l)) } });
}
const corrections = (/** @type {Lecture} */ l) => (l.corrections.presente ? l.corrections.valeur : []);

/**
 * Verrou : peut-on ranger cette écriture ? État et validation calculés ici, jamais donnés. Date de l'écriture, pas de la pièce.
 * @param {{ lecture: Lecture, nature: 'ecriture' | 'correction', date: string }} e @param {Reglages} reglages @returns {{ permis: boolean, raison: string | null }}
 */
export function permettreEcriture(e, reglages) {
  const non = (/** @type {string} */ raison) => ({ permis: false, raison });
  if (!objet(e) || !objet(e.lecture)) return non('lecture-illisible');
  const s = etatExercice(e.lecture, reglages);
  if (s.etat === 'clos') return non('exercice-clos');
  if (s.etat !== 'ouvert') return non('cloture-a-prouver');
  const { debut, fin } = periodeExercice(e.lecture.an), t = typeof e.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(e.date) ? new Date(`${e.date}T00:00:00Z`) : null;
  if (!t || Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== e.date || e.date < debut || e.date > fin) return non('date-hors-periode');
  if (e.nature === 'ecriture') return s.valide ? non('journal-valide') : { permis: true, raison: null };
  if (e.nature !== 'correction') return non('nature-inconnue');
  if (!s.valide) return non('journal-non-valide');
  return e.date === fin ? { permis: true, raison: null } : non('correction-pas-au-dernier-jour');
}
