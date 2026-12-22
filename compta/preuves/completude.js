// Lot A-5a-4 (22/12/2026, action 23 : acquisitions LMNP) : complétude des relevés bancaires et des comptes rendus des gérants lue sur
// les preuves déjà rangées, jamais reçue d'un appelant. Fonctions pures, sans réseau. Règles : config/fin-lmnp.json › acquisitions.completude.
//  - relevés (relevesJusquau) : jeu actif « releves » de l'exercice (lot base 4a, compta/faits/releves.js : chaîne des soldes et des
//    périodes, couverture du 01/01 au 31/12) complet ; chaque compte suivi de l'entité ouvert pendant l'exercice y est chaîné ; sa fin =
//    date « au » du dernier relevé chaîné (au plus tôt le 31/12) ; relevés complets jusqu'à la plus petite de ces fins ;
//  - comptes rendus (comptesRendusJusquau) : jeu actif de chaque source de gérant sans point « à prouver » (mois absent ou en double,
//    facture annuelle absente : posés par les lecteurs), compteurs du lecteur de gérant à 0, fréquence connue ; source dont le compte
//    rendu imprime un solde reporté : chaînée de mois en mois (report du mois = un solde du mois d'avant, même sens et montant) ; fin =
//    dernier jour du dernier mois chaîné ; plus petite fin ; aucune source = aucun compte rendu exigé (sans_gerant) ;
//  - FEC : aucune preuve programmée (acquisitions.completude.fec.pourquoi) : rien ici.
// Rien n'est deviné : toute preuve absente ou illisible rend null avec sa raison.
import { createRequire } from 'node:module';
import { dateOk } from './ligne-fec.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').acquisitions.completude;
export const VERSION_COMPLETUDE = CFG.version;
const SUIVIS = req(`../../${CFG.releves.fichier}`).comptes;
const deux = (/** @type {number} */ n) => String(n).padStart(2, '0');
/** dernier jour du mois AAAA-MM @param {number} an @param {number} m */
const finDeMois = (an, m) => new Date(Date.UTC(an, m, 0)).toISOString().slice(0, 10);

/**
 * Relevés complets jusqu'à quelle date : plus petite fin de dernier relevé chaîné des comptes suivis de l'entité ouverts pendant
 * l'exercice ; null avec sa raison sinon.
 * @param {any} jeu valeur du jeu actif « releves » de l'exercice @param {number} an @param {any[]} [suivis] comptes suivis (config), filtrés sur
 *   l'entité de la config (acquisitions.completude.releves.entite)
 * @returns {{ date: string | null, raison: string | null, par_compte: Record<string, string | null> }}
 */
export function relevesJusquau(jeu, an, suivis = SUIVIS) {
  /** @type {Record<string, string | null>} */ const par = {};
  const non = (/** @type {string} */ raison) => ({ date: null, raison, par_compte: par });
  if (!jeu || typeof jeu !== 'object' || jeu.complet !== true || !Array.isArray(jeu.comptes)) return non('jeu « releves » de l\'exercice absent ou non complet');
  const ouverts = (suivis || []).filter((c) => c && typeof c.id === 'string' && Array.isArray(c.entites) && c.entites.includes(CFG.releves.entite) && (!c.debut || c.debut <= `${an}-12-31`) && (!c.fin || c.fin >= `${an}-01-01`));
  if (!ouverts.length) return non('aucun compte suivi de l\'entité pendant l\'exercice');
  for (const c of ouverts) {
    const x = jeu.comptes.filter((/** @type {any} */ y) => y && y.compte === c.id);
    const aus = x.length === 1 && Array.isArray(x[0].releves) ? x[0].releves.map((/** @type {any} */ r) => (r ? r.au : null)) : [];
    const ok = x.length === 1 && x[0].chaine === true && x[0].debut_couvert === true && x[0].fin_couverte === true && aus.length > 0 && aus.every(dateOk);
    const fin = ok ? [...aus].sort().at(-1) : null;
    par[c.id] = fin && fin >= `${an}-12-31` ? fin : null;
  }
  const manque = Object.entries(par).filter(([, d]) => !d).map(([k]) => k);
  if (manque.length) return non(`compte(s) non chaîné(s) jusqu'au 31/12 dans le jeu : ${manque.join(', ')}`);
  return { date: /** @type {string} */ (Object.values(par).sort()[0]), raison: null, par_compte: par };
}

/** fin chaînée d'une source (dernier jour du dernier mois prouvé), ou null @param {any} v valeur du jeu @param {any} f faits de la source
 * @param {number} an @returns {string | null} */
function finSource(v, f, an) {
  if (!v || typeof v !== 'object' || !Array.isArray(v.a_prouver) || v.a_prouver.length || !Array.isArray(v.lignes)) return null;
  if (!CFG.comptes_rendus.frequences.includes(f.frequence)) return null;
  if (f.type === CFG.comptes_rendus.type_gerant && !['hors_section', 'sans_sens', 'hors_colonne'].every((k) => v[k] === 0)) return null;
  if (!f.ouverture) return `${an}-12-31`;
  // solde reporté imprimé : chaîne de mois en mois (report du mois = un solde du mois d'avant, sens et montant)
  const du = (/** @type {number} */ m, /** @type {string} */ classe) => v.lignes.filter((/** @type {any} */ l) => l && l.periode === `${an}-${deux(m)}` && l.classe === classe
    && Number.isSafeInteger(l.montant) && (l.sens === 'credit' || l.sens === 'debit'));
  let dernier = 0;
  for (let m = 1; m <= 12; m++) {
    if (!du(m, 'solde').length) break;
    if (m > 1) { const prec = du(m - 1, 'solde'), rep = du(m, 'report');
      if (!rep.length || !rep.every((r) => prec.some((s) => s.sens === r.sens && s.montant === r.montant))) break; }
    dernier = m;
  }
  return dernier ? finDeMois(an, dernier) : null;
}

/**
 * Comptes rendus des gérants complets jusqu'à quelle date : plus petite fin chaînée des sources ; aucune source = sans_gerant.
 * @param {Record<string, any>} jeux valeur du jeu actif de l'exercice par id de source (null : aucun jeu) @param {any[]} sources sources
 *   de config/intermediaires.json à faits.bien @param {number} an
 * @returns {{ date: string | null, sans_gerant: boolean, raison: string | null, par_source: Record<string, string | null> }}
 */
export function comptesRendusJusquau(jeux, sources, an) {
  const ss = (sources || []).filter((s) => s && typeof s.id === 'string' && s.faits && typeof s.faits === 'object');
  if (!ss.length) return { date: null, sans_gerant: true, raison: null, par_source: {} };
  /** @type {Record<string, string | null>} */ const par = Object.fromEntries(ss.map((s) => [s.id, finSource((jeux || {})[s.id], s.faits, an)]));
  const manque = Object.entries(par).filter(([, d]) => !d).map(([k]) => k);
  if (manque.length) return { date: null, sans_gerant: false, raison: `source(s) sans compte rendu chaîné prouvé : ${manque.join(', ')}`, par_source: par };
  return { date: /** @type {string} */ (Object.values(par).sort()[0]), sans_gerant: false, raison: null, par_source: par };
}
