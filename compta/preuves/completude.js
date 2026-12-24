// Lot A-5a-4 (22/12/2026, action 23 : acquisitions LMNP) : complétude des relevés bancaires et des comptes rendus des gérants lue sur
// les preuves déjà rangées, jamais reçue d'un appelant. Fonctions pures, sans réseau. Règles : config/fin-lmnp.json › acquisitions.completude.
//  - relevés (relevesJusquau) : jeu actif « releves » de l'exercice (lot base 4a, compta/faits/releves.js : chaîne des soldes et des
//    périodes, couverture du 01/01 au 31/12) complet ; chaque compte suivi de l'entité ouvert pendant l'exercice y est chaîné ; sa fin =
//    date « au » du dernier relevé chaîné (exigée au plus tôt le 31/12), PLAFONNÉE au 31/12 (lot A-5a-5c) ; relevés complets jusqu'à la
//    plus petite de ces fins, donc au plus tard le 31/12 ;
//  - comptes rendus (comptesRendusJusquau) : jeu actif de chaque source de gérant sans point « à prouver » (mois absent ou en double,
//    facture annuelle absente : posés par les lecteurs), compteurs du lecteur de gérant à 0, fréquence connue ; source dont le compte
//    rendu imprime un solde reporté : chaînée de mois en mois (report du mois = un solde du mois d'avant, même sens et montant) ; fin =
//    dernier jour du dernier mois chaîné ; plus petite fin ; aucune source = aucun compte rendu exigé (sans_gerant) ;
//  - FEC : compta/preuves/fec-complet.js (lot A23a) : rien ici.
// Correction de la 1re relecture « non » (completude-2) : (M1) aucun bien n'est « sans gérant » par absence de source : chaque bien est
// couvert par une déclaration positive (acquisitions.completude.comptes_rendus.biens : sources de ses comptes rendus, ou sans_gerant avec
// sa source et sa date de lecture), sinon comptes rendus « à prouver » ; (M2) un jeu sans aucune ligne n'est jamais complet ;
// (FAIBLE) comptesSuivisEntite = SEULE définition des comptes suivis d'une entité ouverts pendant l'exercice (reprise par acquisitions.js).
// Lot A-5a-5c (completude-5) : seuls les jeux de l'exercice sont lus. Relevés plafonnés au 31/12 : les lignes de banque de l'exercice
// s'arrêtent au 31/12 et aucune ligne de N+1 n'est lue, une date plus loin serait « prouvée » sans ses mouvements lus (la base rendait la
// date du dernier relevé, à cheval sur N+1, sans lire janvier). Comptes rendus : fin au plus tard le 31/12 (mois de l'exercice seulement).
// L'extension par les jeux de N+1 (lots A-5a-5 / A-5a-5b) est retirée ; depuis le lot A23c, les acquisitions exigent le 31/12 (fenêtre par achat, acquisitions-fenetre.js).
// Rien n'est deviné : toute preuve absente ou illisible rend null avec sa raison.
import { createRequire } from 'node:module';
import { dateOk } from './ligne-fec.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').acquisitions.completude;
export const VERSION_COMPLETUDE = CFG.version;
const SUIVIS = req(`../../${CFG.releves.fichier}`).comptes;
/**
 * Comptes suivis d'une entité ouverts pendant l'exercice (config/comptes-suivis.json : entites, debut, fin) ; seule définition (lot A-5a-4).
 * @param {any[]} suivis @param {string} entite @param {number} an @returns {any[]}
 */
export function comptesSuivisEntite(suivis, entite, an) {
  return (Array.isArray(suivis) ? suivis : []).filter((c) => c && typeof c.id === 'string' && Array.isArray(c.entites) && c.entites.includes(entite)
    && (!c.debut || c.debut <= `${an}-12-31`) && (!c.fin || c.fin >= `${an}-01-01`));
}
const deux = (/** @type {number} */ n) => String(n).padStart(2, '0');
/** dernier jour du mois AAAA-MM @param {number} an @param {number} m */
const finDeMois = (an, m) => new Date(Date.UTC(an, m, 0)).toISOString().slice(0, 10);

/**
 * Relevés complets jusqu'à quelle date : plus petite fin de dernier relevé chaîné des comptes suivis de l'entité ouverts pendant
 * l'exercice, plafonnée au 31/12 (lot A-5a-5c) ; null avec sa raison sinon.
 * @param {any} jeu valeur du jeu actif « releves » de l'exercice @param {number} an @param {any[]} [suivis] comptes suivis (config), filtrés sur
 *   l'entité de la config (acquisitions.completude.releves.entite)
 * @returns {{ date: string | null, raison: string | null, par_compte: Record<string, string | null> }}
 */
export function relevesJusquau(jeu, an, suivis = SUIVIS) {
  /** @type {Record<string, string | null>} */ const par = {};
  const non = (/** @type {string} */ raison) => ({ date: null, raison, par_compte: par });
  if (!jeu || typeof jeu !== 'object' || jeu.complet !== true || !Array.isArray(jeu.comptes)) return non('jeu « releves » de l\'exercice absent ou non complet');
  const ouverts = comptesSuivisEntite(suivis, CFG.releves.entite, an);
  if (!ouverts.length) return non('aucun compte suivi de l\'entité pendant l\'exercice');
  for (const c of ouverts) {
    const x = jeu.comptes.filter((/** @type {any} */ y) => y && y.compte === c.id);
    const aus = x.length === 1 && Array.isArray(x[0].releves) ? x[0].releves.map((/** @type {any} */ r) => (r ? r.au : null)) : [];
    const ok = x.length === 1 && x[0].chaine === true && x[0].debut_couvert === true && x[0].fin_couverte === true && aus.length > 0 && aus.every(dateOk);
    const fin = ok ? [...aus].sort().at(-1) : null;
    // lot A-5a-5c : fin exigée au plus tôt le 31/12, rendue plafonnée au 31/12 (aucune ligne de banque de N+1 lue)
    par[c.id] = fin && fin >= `${an}-12-31` ? `${an}-12-31` : null;
  }
  const manque = Object.entries(par).filter(([, d]) => !d).map(([k]) => k);
  if (manque.length) return non(`compte(s) non chaîné(s) jusqu'au 31/12 dans le jeu : ${manque.join(', ')}`);
  return { date: /** @type {string} */ (Object.values(par).sort()[0]), raison: null, par_compte: par };
}

/** fin chaînée d'une source (dernier jour du dernier mois prouvé), ou null @param {any} v valeur du jeu @param {any} f faits de la source
 * @param {number} an @returns {string | null} */
function finSource(v, f, an) {
  // M2 : un jeu sans aucune ligne n'est jamais complet (fréquence annuelle comprise)
  if (!v || typeof v !== 'object' || !Array.isArray(v.a_prouver) || v.a_prouver.length || !Array.isArray(v.lignes) || !v.lignes.length) return null;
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

/** déclaration « sans gérant » lisible : source écrite, date de lecture réelle (M1) et exercice déclaré = celui jugé (lot A23c : une
 * déclaration ne vaut que pour son exercice) @param {any} d @param {number} an */
const sansGerantLu = (d, an) => !!d && typeof d === 'object' && !!d.sans_gerant && typeof d.sans_gerant.source === 'string' && d.sans_gerant.source.trim() !== ''
  && dateOk(d.sans_gerant.lu_le) && Number.isSafeInteger(an) && d.sans_gerant.exercice === an;

/**
 * Comptes rendus des gérants complets jusqu'à quelle date : chaque bien de la couverture est déclaré (sources de ses comptes rendus, ou
 * sans gérant avec sa source) ; plus petite fin chaînée des sources ; tous les biens sans gérant déclarés et aucune source = sans_gerant.
 * Jamais « sans gérant » par absence de source (M1).
 * @param {Record<string, any>} jeux valeur du jeu actif de l'exercice par id de source (null : aucun jeu) @param {any[]} sources sources
 *   de config/intermediaires.json à faits.bien @param {number} an
 * @param {{ biens: string[], declarations: Record<string, any> }} [couverture] ids des biens de l'entité et déclarations par bien
 *   (config acquisitions.completude.comptes_rendus.biens) ; absente = rien de prouvé
 * @returns {{ date: string | null, sans_gerant: boolean, raison: string | null, par_source: Record<string, string | null>, par_bien: Record<string, string> }}
 */
export function comptesRendusJusquau(jeux, sources, an, couverture) {
  /** @type {Record<string, string>} */ const parBien = {};
  const non = (/** @type {string} */ raison, /** @type {Record<string, string | null>} */ par = {}) => ({ date: null, sans_gerant: false, raison, par_source: par, par_bien: parBien });
  const ss = (sources || []).filter((s) => s && typeof s.id === 'string' && s.faits && typeof s.faits === 'object');
  const bs = couverture && Array.isArray(couverture.biens) ? couverture.biens.filter((b) => typeof b === 'string' && b) : null;
  const decl = couverture && couverture.declarations && typeof couverture.declarations === 'object' ? couverture.declarations : null;
  if (!bs || !bs.length || !decl) return non('aucune déclaration des comptes rendus par bien : jamais « sans gérant » déduit d\'une absence');
  /** @type {Set<string>} */ const exigees = new Set(ss.map((s) => s.id));
  const manque = [];
  for (const b of bs) {
    const d = Object.prototype.hasOwnProperty.call(decl, b) ? decl[b] : null;
    if (d && Array.isArray(d.sources) && d.sources.length && d.sources.every((x) => typeof x === 'string' && x)) { parBien[b] = 'sources'; for (const x of d.sources) exigees.add(x); }
    else if (sansGerantLu(d, an)) parBien[b] = 'sans-gerant';
    else { parBien[b] = 'non-declare'; manque.push(b); }
  }
  /** @type {Record<string, string | null>} */ const par = Object.fromEntries([...exigees].map((id) => { const s = ss.find((y) => y.id === id); return [id, s ? finSource((jeux || {})[id], s.faits, an) : null]; }));
  if (manque.length) return non(`bien(s) sans déclaration de comptes rendus ni « sans gérant » sourcé : ${manque.join(', ')}`, par);
  if (!exigees.size) return { date: null, sans_gerant: true, raison: null, par_source: {}, par_bien: parBien };
  const sans = Object.entries(par).filter(([, d]) => !d).map(([k]) => k);
  if (sans.length) return non(`source(s) sans compte rendu chaîné prouvé (ou absente de la config) : ${sans.join(', ')}`, par);
  return { date: /** @type {string} */ (Object.values(par).sort()[0]), sans_gerant: false, raison: null, par_source: par, par_bien: parBien };
}

/**
 * Lot A23a (MOYEN 1 de sa relecture) : les lignes de banque reçues sont celles des relevés du jeu : pour chaque compte du jeu, somme des
 * lignes (centimes) = solde au 31/12 − solde d'ouverture ; aucune ligne d'un compte hors du jeu. Une banque vide, partielle ou des seuls
 * débits n'est donc jamais « complète ». Ne se verrait pas : des lignes absentes d'un même compte dont la somme est nulle.
 * @param {any} valeur valeur du jeu « releves » @param {any} lignes lignes de banque classées de l'exercice ({ compte: banque, montant })
 */
export function banqueDuJeu(valeur, lignes) {
  const cs = valeur && Array.isArray(valeur.comptes) ? valeur.comptes : [];
  if (!cs.length || !Array.isArray(lignes)) return false;
  /** @type {Map<string, number>} */ const sommes = new Map(), noms = cs.map((/** @type {any} */ c) => c && c.banque);
  if (noms.some((/** @type {any} */ b) => typeof b !== 'string' || !b) || new Set(noms).size !== noms.length) return false;
  for (const l of lignes) {
    if (!l || !noms.includes(l.compte) || !Number.isSafeInteger(l.montant)) return false;
    sommes.set(l.compte, (sommes.get(l.compte) || 0) + l.montant);
  }
  return cs.every((/** @type {any} */ c) => Number.isSafeInteger(c.solde_31_12) && Number.isSafeInteger(c.solde_ouverture) && (sommes.get(c.banque) || 0) === c.solde_31_12 - c.solde_ouverture);
}
