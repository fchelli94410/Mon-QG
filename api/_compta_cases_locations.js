// Lot cases-locations-1 (étape 48, cas : docs/lancements/LOT-cases-locations-1.json) : carte « Liasse · cases prouvées » de la location meublée
// (GET /api/compta-etat?s=lmnp&an=<année>&vue=cases-prouvees), écran 1 de la maquette validée le 28/12/2026. Lecture seule. Montants et lignes
// lus dans base-cases-lmnp:<an> (compta/preuves/cases-lmnp.js) ; mêmes lectures, même fraîcheur et mêmes refus que op=valider-annee.
// Aucune case n'est « juste », « calcul » ni « à 0 » ici : le contrôle « pièce ET banque » et l'état de la fin d'année ne sont pas rangés par case.
import { createRequire } from 'node:module';
import { CASE_DOTATIONS, CLES } from './_compta_journal_lmnp.js';
import { lireLmnp, recalculer } from './_compta_grand_livre.js';
import { MESSAGES } from './_compta_valider.js';
import { jourParis } from './_compta_veille.js';
import { DELAI_CASES_MS, ERREURS_CASES, sansEmpreinte } from './_compta_cases_prouvees.js';
import { depotSupabase } from './_pieces.js';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { grandLivre } from '../compta/faits/grand-livre.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';
import { etatGelLmnp, memesEcritures } from '../compta/preuves/journal-fige-lmnp.js';
import { VERSION_CASES_LMNP } from '../compta/preuves/cases-lmnp.js';

const req = createRequire(import.meta.url), FORMULAIRE = '2033-B';
const CASES = /** @type {string[]} */ (req('../config/journal-entites.json').lmnp.cases_journal);
const A_REFAIRE = 'La liasse, puis le journal, doivent d’abord être recalculés.';
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const entier = (/** @type {any} */ n) => Number.isSafeInteger(n), nombre = (/** @type {any} */ n) => entier(n) && n >= 0;
class Illisible extends Error {}
const exiger = (/** @type {any} */ ok) => { if (!ok) throw new Illisible(); };

/** une case rangée → ce que la carte montre ; forme inconnue ou nombres incohérents : lève @param {string} code @param {any} x */
function uneCase(code, x) {
  exiger(objet(x));
  const c = LIASSE_CASES.cases.find((/** @type {any} */ y) => y.formulaire === FORMULAIRE && y.case === code), tete = { case: code, formulaire: FORMULAIRE, libelle: c ? c.libelle : null, etat: 'a-prouver' };
  if (x.erreur !== undefined) return { ...tete, total_centimes: null, montant_dit: 'montant non calculé', lignes: null, lignes_a_prouver: null, raison: 'la somme de la case n’a pas pu être contrôlée au journal', autres: 0 };
  const restes = x.a_prouver, manques = x.manques ?? [], ecart = x.ecart_tableau ?? null;
  exiger((x.total === null || entier(x.total)) && entier(x.prouve) && nombre(x.lignes) && Array.isArray(restes) && Array.isArray(manques) && manques.every((/** @type {any} */ m) => typeof m === 'string')
    && restes.every((/** @type {any} */ r) => objet(r) && typeof r.raison === 'string' && nombre(r.nombre) && entier(r.montant)));
  const n = restes.reduce((/** @type {number} */ t, /** @type {any} */ r) => t + r.nombre, 0), somme = restes.reduce((/** @type {number} */ t, /** @type {any} */ r) => t + r.montant, x.prouve);
  exiger(n <= x.lignes && (x.total === null || somme === x.total));
  const reserve = manques.length > 0 || ecart !== null, raisons = [...manques, ...restes.map((/** @type {any} */ r) => r.raison)].map((r) => sansEmpreinte(r));
  const inconnu = x.total === null || (reserve && !x.lignes), vide = !inconnu && !x.lignes;
  const dit = inconnu ? 'montant non calculé' : vide ? 'aucune écriture' : !reserve ? null : ecart !== null || manques.some((/** @type {string} */ m) => /^prêt |non lues$/.test(m)) ? 'montant incomplet' : 'montant à contrôler';
  const seule = vide ? 'aucune écriture au journal, à contrôler' : code === CASE_DOTATIONS ? 'prouvé au journal, fin d’année pas encore contrôlée case par case' : 'prouvé au journal, pièce et banque pas encore contrôlées ensemble';
  return { ...tete, total_centimes: inconnu || vide ? null : x.total, montant_dit: dit, lignes: x.lignes, lignes_a_prouver: n, raison: raisons[0] ?? (ecart !== null ? 'écart avec le tableau des immobilisations' : seule), autres: Math.max(0, raisons.length - 1) };
}

/** phrases de la carte entière, une fois chacune @param {any} cases @param {boolean} sansLiasse */
function phrasesDe(cases, sansLiasse) {
  const { manques, non_rendues, sans_case } = cases;
  exiger([manques, non_rendues, sans_case].every(Array.isArray) && manques.every((/** @type {any} */ m) => typeof m === 'string') && sans_case.every((/** @type {any} */ x) => objet(x) && entier(x.solde)));
  const hors = sans_case.filter((/** @type {any} */ x) => x.solde !== 0).length, autres = non_rendues.length;
  return ['Montants du journal, pas encore ceux de la déclaration.', ...(sansLiasse ? ['Déclaration pas encore calculée.'] : []),
    ...manques.map((/** @type {string} */ m) => `Total pas définitif : ${/^compte d'attente/.test(m) ? 'le compte d’attente n’est pas à zéro' : sansEmpreinte(m)}.`),
    ...(hors ? [`Total pas définitif : ${hors} compte${hors > 1 ? 's' : ''} sans case.`] : []), ...(autres ? [`${autres} autre${autres > 1 ? 's' : ''} case${autres > 1 ? 's ont' : ' a'} des écritures, pas montrée${autres > 1 ? 's' : ''} ici.`] : [])];
}

/** ce que la carte montre pour une année lue, ou null si elle n'a ni journal ni cases @param {number} an @param {any} lus lireLmnp @param {any} gel */
function conclure(an, lus, gel) {
  const { journal: v, cases, comparaison } = lus;
  const refus = (/** @type {string} */ code) => ({ erreur: MESSAGES[code], code_erreur: code, statut_http: 409 });
  if (gel.etat === 'erreur') return refus('journal-valide-illisible');
  if (gel.etat === 'ok') {
    if (!memesEcritures(an, gel, v)) return refus('journal-valide-different');
    const g = grandLivre(gel.valide, an);
    return g.code ? refus(g.code) : { valide_le: jourParis(new Date(gel.fiche.le)), journal: true };
  }
  if (!v) return cases ? { a_refaire: true, a_jour: false, phrase: A_REFAIRE, journal: false } : null;
  if (v.erreur) return refus('journal-en-erreur');
  if (!v.calcul || !cases || cases.calcul !== v.calcul || cases.version !== VERSION_CASES_LMNP || (comparaison && comparaison.calcul !== v.calcul) || recalculer(lus)) return { a_refaire: true, a_jour: false, phrase: A_REFAIRE, journal: true };
  const g = grandLivre(v, an);
  if (g.code) return refus(g.code);
  exiger(objet(cases.cases) && !cases.erreur && CASES.length && CASES.every((k) => Object.hasOwn(cases.cases, k)) && !Number.isNaN(Date.parse(v.maj)));
  const liste = Object.keys(cases.cases).map((k) => uneCase(k, cases.cases[k]));
  return { a_jour: true, journal: true, calcule_le: jourParis(new Date(v.maj)), total: liste.length, compte: { juste: 0, a_prouver: liste.length }, sans_preuve: g.a_prouver, phrases: phrasesDe(cases, !lus.liasse), cases: liste };
}

/** @param {number} an @param {any} o */
async function lireAnnee(an, o) {
  const [lus, gel] = await Promise.all([lireLmnp(an, o, { comparaison: CLES(an)[1] }), etatGelLmnp(o.faits, an)]);
  return () => conclure(an, lus, gel);
}

/**
 * @param {number} an année demandée
 * @param {{ enCours: number, depot?: any, faits?: any, delaiMs?: number }} d enCours : année d'aujourd'hui (repli sur l'année d'avant pour elle seule)
 * @returns {Promise<any>} forme commune de la carte, genre « location » ; un refus porte « erreur », « an_liasse » et « statut_http »
 */
export async function etatCasesLocation(an, d) {
  const lu = { an }, tete = () => ({ entite: 'lmnp', genre: 'location', an, an_liasse: lu.an });
  const panne = (/** @type {keyof typeof ERREURS_CASES} */ sorte, statut = ERREURS_CASES[sorte][0]) => ({ ...tete(), erreur: sorte === 'illisible' ? 'Le calcul rangé est illisible.' : ERREURS_CASES[sorte][1], code_erreur: sorte, statut_http: statut });
  /** @type {any} */ let t;
  const limite = new Promise((ok) => { t = setTimeout(() => ok(panne('lente')), d.delaiMs ?? DELAI_CASES_MS); });
  const lire = async () => {
    /** @type {() => any} */ let fin; /** @type {any} */ let r = null;
    for (const a of an === d.enCours ? [an, an - 1] : [an]) {
      lu.an = a;
      try { const depot = d.depot || depotSupabase(); fin = await lireAnnee(a, { depot, faits: d.faits || depot.faits || creerFaits(stockageQgEtat()) }); } catch { return panne('lente'); }
      try { r = fin(); } catch { return panne('illisible'); }
      if (r) return { ...tete(), ...r };
    }
    lu.an = an;
    return { ...tete(), absente: true, note: 'Les cases de cette année n’ont pas encore été calculées.' };
  };
  try { return await Promise.race([lire(), limite]); } finally { clearTimeout(t); }
}
