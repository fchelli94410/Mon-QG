// Lot A-5a-4 (22/12/2026, action 23 : acquisitions LMNP) : complétude des relevés bancaires et des comptes rendus des gérants lue sur
// les preuves déjà rangées, jamais reçue d'un appelant. Fonctions pures, sans réseau. Règles : config/fin-lmnp.json › acquisitions.completude.
//  - relevés (relevesJusquau) : jeu actif « releves » de l'exercice (lot base 4a, compta/faits/releves.js : chaîne des soldes et des
//    périodes, couverture du 01/01 au 31/12) complet ; chaque compte suivi de l'entité ouvert pendant l'exercice y est chaîné ; sa fin =
//    date « au » du dernier relevé chaîné (exigée au plus tôt le 31/12), PLAFONNÉE au 31/12 sauf jeu N+1 prouvé (lot A-5a-5 : seules
//    les fins de N+1 comptent alors) ; relevés complets jusqu'à la plus petite de ces fins ;
//  - comptes rendus (comptesRendusJusquau) : jeu actif de chaque source de gérant sans point « à prouver » (mois absent ou en double,
//    facture annuelle absente : posés par les lecteurs), compteurs du lecteur de gérant à 0, fréquence connue ; source dont le compte
//    rendu imprime un solde reporté : chaînée de mois en mois (report du mois = un solde du mois d'avant, même sens et montant) ; fin =
//    dernier jour du dernier mois chaîné ; plus petite fin ; « sans gérant » seulement par déclaration positive sourcée (completude-2) ;
//  - FEC : aucune preuve programmée (acquisitions.completude.fec.pourquoi) : rien ici.
// Correction de la 1re relecture « non » (completude-2) : (M1) aucun bien n'est « sans gérant » par absence de source : chaque bien est
// couvert par une déclaration positive (acquisitions.completude.comptes_rendus.biens : sources de ses comptes rendus, ou sans_gerant avec
// sa source et sa date de lecture), sinon comptes rendus « à prouver » ; (M2) un jeu sans aucune ligne n'est jamais complet ;
// (FAIBLE) comptesSuivisEntite = SEULE définition des comptes suivis d'une entité ouverts pendant l'exercice (reprise par acquisitions.js).
// Lot A-5a-5 (completude-3) : jeux de l'exercice SUIVANT (N+1), même chaînage, mêmes preuves (config acquisitions.completude.*.suivant) :
//  - relevés : sans jeu N+1 prouvé, date plafonnée au 31/12 (les lignes de banque classées de l'exercice s'arrêtent au 31/12, règle 7 :
//    une date plus loin serait prouvée sans ses mouvements lus) ; jeu « releves » de N+1 : chaque compte suivi de l'entité (actif en N
//    ou en N+1) y est une fois, chaîné (chaine), début couvert (debut_couvert), chaque relevé équilibré, daté, au journal de banque avec
//    toutes ses lignes (nombre = operations du jeu), aucun point « à prouver » du compte sauf les raisons d'une année pas finie
//    (releves.suivant.raisons_permises, sans document), aucun document sans fait, journal lisible : fin = date « au » du dernier relevé ;
//    lignes de N+1 datées après le 31/12 rendues (lignes_suivantes) pour la règle de prudence ; un compte non prouvé = aucune extension ;
//  - comptes rendus : source prouvée jusqu'au 31/12, mensuelle, jeu N+1 lisible (compteurs du lecteur à 0) dont chaque point « à prouver »
//    porte une période AAAA-MM : mois de N+1 prouvés de janvier en suivant tant qu'aucun point n'est de ce mois ou avant, qu'il a des lignes
//    et (solde reporté imprimé) que son report égale un solde du mois d'avant (décembre lu dans le jeu de l'exercice) ; facture annuelle
//    jamais prolongée ; lignes des mois prouvés rendues (lignes_suivantes).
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
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const SHA = /^doc:([^:]+):/;

/**
 * Lot A-5a-5 : relevés du jeu « releves » de N+1 d'un compte prouvés de bout en bout, ou null @param {any} jeu valeur du jeu N+1
 * @param {any} journal { sha: lignes[] } @param {string} id compte @param {number} an exercice (N)
 * @returns {{ fin: string, lignes: any[] } | null}
 */
function suivantDuCompte(jeu, journal, id, an) {
  const permises = CFG.releves.suivant.raisons_permises;
  const x = jeu.comptes.filter((/** @type {any} */ y) => y && y.compte === id);
  if (x.length !== 1 || x[0].chaine !== true || x[0].debut_couvert !== true || !Array.isArray(x[0].releves) || !x[0].releves.length) return null;
  if (jeu.a_prouver.some((/** @type {any} */ a) => a && a.compte === id && !(a.doc === null && permises.includes(a.raison)))) return null;
  const lignes = [];
  let fin = null;
  for (const r of x[0].releves) {
    const m = r && typeof r.doc === 'string' ? SHA.exec(r.doc) : null;
    const ls = m && Object.prototype.hasOwnProperty.call(journal, m[1]) ? journal[m[1]] : null;
    if (!m || r.equilibre !== true || !dateOk(r.du) || !dateOk(r.au) || !Number.isSafeInteger(r.operations) || !Array.isArray(ls) || ls.length !== r.operations) return null;
    for (const l of ls) {
      if (!l || !dateOk(l.date_op) || !Number.isSafeInteger(l.montant) || !Number.isSafeInteger(l.rang)) return null;
      if (l.date_op > `${an}-12-31`) lignes.push({ id: `${id}|${m[1]}|${l.rang}`, compte: id, date: l.date_op, montant: l.montant, libelle: typeof l.libelle === 'string' ? l.libelle : '' });
    }
    if (!fin || r.au > fin) fin = r.au;
  }
  return fin ? { fin, lignes } : null;
}

/**
 * Relevés complets jusqu'à quelle date : plus petite fin de dernier relevé chaîné des comptes suivis de l'entité ouverts pendant
 * l'exercice ; null avec sa raison sinon.
 * @param {any} jeu valeur du jeu actif « releves » de l'exercice @param {number} an @param {any[]} [suivis] comptes suivis (config), filtrés sur
 *   l'entité de la config (acquisitions.completude.releves.entite)
 * @param {{ jeu: any, journal: Record<string, any[]> } | null} [suivant] lot A-5a-5 : valeur du jeu « releves » de N+1 et lignes du journal
 *   de banque de ses relevés par empreinte ; absent = date plafonnée au 31/12
 * @returns {{ date: string | null, raison: string | null, par_compte: Record<string, string | null>, lignes_suivantes: any[] }}
 */
export function relevesJusquau(jeu, an, suivis = SUIVIS, suivant = null) {
  /** @type {Record<string, string | null>} */ const par = {};
  const non = (/** @type {string} */ raison) => ({ date: null, raison, par_compte: par, lignes_suivantes: /** @type {any[]} */ ([]) });
  if (!jeu || typeof jeu !== 'object' || jeu.complet !== true || !Array.isArray(jeu.comptes)) return non('jeu « releves » de l\'exercice absent ou non complet');
  const ouverts = comptesSuivisEntite(suivis, CFG.releves.entite, an);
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
  // lot A-5a-5 : exercice seul = 31/12 (lignes de banque de l'exercice) ; au-delà, seulement par le jeu N+1 prouvé pour TOUS les comptes
  const fin31 = `${an}-12-31`;
  for (const k of Object.keys(par)) par[k] = fin31;
  const s = suivant && objet(suivant) ? suivant : null, j = s && objet(s.jeu) ? s.jeu : null;
  if (!j || !objet(s && s.journal) || !Array.isArray(j.comptes) || !Array.isArray(j.a_prouver) || j.docs_sans_fait !== 0
    || j.a_prouver.some((/** @type {any} */ a) => !a || typeof a.compte !== 'string')) return { date: fin31, raison: null, par_compte: par, lignes_suivantes: [] };
  const tous = [...new Set([...ouverts, ...comptesSuivisEntite(suivis, CFG.releves.entite, an + 1)].map((c) => c.id))];
  const parS = tous.map((id) => [id, suivantDuCompte(j, /** @type {any} */ (s).journal, id, an)]);
  if (parS.some(([, x]) => !x || /** @type {any} */ (x).fin <= fin31)) return { date: fin31, raison: null, par_compte: par, lignes_suivantes: [] };
  /** @type {Record<string, string | null>} */ const par2 = Object.fromEntries(parS.map(([id, x]) => [id, /** @type {any} */ (x).fin]));
  return { date: /** @type {string} */ (Object.values(par2).sort()[0]), raison: null, par_compte: par2, lignes_suivantes: parS.flatMap(([, x]) => /** @type {any} */ (x).lignes) };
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

/** lot A-5a-5 : fin prouvée d'une source par son jeu de N+1 (mois chaînés depuis décembre de l'exercice), lignes des mois prouvés ; null
 * si aucun mois @param {any} v jeu N+1 @param {any} vN jeu de l'exercice @param {any} f faits de la source @param {number} an exercice (N)
 * @returns {{ fin: string, lignes: any[] } | null} */
function suivantDeSource(v, vN, f, an) {
  if (f.frequence !== 'mensuelle' || !objet(v) || !Array.isArray(v.a_prouver) || !Array.isArray(v.lignes)) return null;
  if (f.type === CFG.comptes_rendus.type_gerant && !['hors_section', 'sans_sens', 'hors_colonne'].every((k) => v[k] === 0)) return null;
  if (v.a_prouver.some((/** @type {any} */ a) => !a || typeof a.periode !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(a.periode))) return null;
  const a1 = an + 1;
  const du = (/** @type {any[]} */ ls, /** @type {string} */ p, /** @type {string} */ classe) => ls.filter((/** @type {any} */ l) => l && l.periode === p && l.classe === classe
    && Number.isSafeInteger(l.montant) && (l.sens === 'credit' || l.sens === 'debit'));
  let dernier = 0;
  for (let m = 1; m <= 12; m++) {
    const p = `${a1}-${deux(m)}`;
    if (v.a_prouver.some((/** @type {any} */ a) => a.periode <= p) || !v.lignes.some((/** @type {any} */ l) => l && l.periode === p)) break;
    if (f.ouverture) {
      const prec = m > 1 ? du(v.lignes, `${a1}-${deux(m - 1)}`, 'solde') : du(vN.lignes, `${an}-12`, 'solde'), rep = du(v.lignes, p, 'report');
      if (!du(v.lignes, p, 'solde').length || !rep.length || !rep.every((r) => prec.some((/** @type {any} */ x) => x.sens === r.sens && x.montant === r.montant))) break;
    }
    dernier = m;
  }
  return dernier ? { fin: finDeMois(a1, dernier), lignes: v.lignes.filter((/** @type {any} */ l) => l && typeof l.periode === 'string' && l.periode <= `${a1}-${deux(dernier)}`) } : null;
}

/** déclaration « sans gérant » lisible : source écrite et date de lecture réelle (M1) @param {any} d */
const sansGerantLu = (d) => !!d && typeof d === 'object' && !!d.sans_gerant && typeof d.sans_gerant.source === 'string' && d.sans_gerant.source.trim() !== ''
  && dateOk(d.sans_gerant.lu_le);

/**
 * Comptes rendus des gérants complets jusqu'à quelle date : chaque bien de la couverture est déclaré (sources de ses comptes rendus, ou
 * sans gérant avec sa source) ; plus petite fin chaînée des sources ; tous les biens sans gérant déclarés et aucune source = sans_gerant.
 * Jamais « sans gérant » par absence de source (M1).
 * @param {Record<string, any>} jeux valeur du jeu actif de l'exercice par id de source (null : aucun jeu) @param {any[]} sources sources
 *   de config/intermediaires.json à faits.bien @param {number} an
 * @param {{ biens: string[], declarations: Record<string, any> }} [couverture] ids des biens de l'entité et déclarations par bien
 *   (config acquisitions.completude.comptes_rendus.biens) ; absente = rien de prouvé
 * @param {Record<string, any> | null} [suivants] lot A-5a-5 : valeur du jeu actif de N+1 par id de source (absent = date de l'exercice)
 * @returns {{ date: string | null, sans_gerant: boolean, raison: string | null, par_source: Record<string, string | null>, par_bien: Record<string, string>, lignes_suivantes: any[] }}
 */
export function comptesRendusJusquau(jeux, sources, an, couverture, suivants = null) {
  /** @type {Record<string, string>} */ const parBien = {};
  const non = (/** @type {string} */ raison, /** @type {Record<string, string | null>} */ par = {}) => ({ date: null, sans_gerant: false, raison, par_source: par, par_bien: parBien, lignes_suivantes: /** @type {any[]} */ ([]) });
  const ss = (sources || []).filter((s) => s && typeof s.id === 'string' && s.faits && typeof s.faits === 'object');
  const bs = couverture && Array.isArray(couverture.biens) ? couverture.biens.filter((b) => typeof b === 'string' && b) : null;
  const decl = couverture && couverture.declarations && typeof couverture.declarations === 'object' ? couverture.declarations : null;
  if (!bs || !bs.length || !decl) return non('aucune déclaration des comptes rendus par bien : jamais « sans gérant » déduit d\'une absence');
  /** @type {Set<string>} */ const exigees = new Set(ss.map((s) => s.id));
  const manque = [];
  for (const b of bs) {
    const d = Object.prototype.hasOwnProperty.call(decl, b) ? decl[b] : null;
    if (d && Array.isArray(d.sources) && d.sources.length && d.sources.every((x) => typeof x === 'string' && x)) { parBien[b] = 'sources'; for (const x of d.sources) exigees.add(x); }
    else if (sansGerantLu(d)) parBien[b] = 'sans-gerant';
    else { parBien[b] = 'non-declare'; manque.push(b); }
  }
  /** @type {Record<string, string | null>} */ const par = Object.fromEntries([...exigees].map((id) => { const s = ss.find((y) => y.id === id); return [id, s ? finSource((jeux || {})[id], s.faits, an) : null]; }));
  if (manque.length) return non(`bien(s) sans déclaration de comptes rendus ni « sans gérant » sourcé : ${manque.join(', ')}`, par);
  if (!exigees.size) return { date: null, sans_gerant: true, raison: null, par_source: {}, par_bien: parBien, lignes_suivantes: [] };
  const sans = Object.entries(par).filter(([, d]) => !d).map(([k]) => k);
  if (sans.length) return non(`source(s) sans compte rendu chaîné prouvé (ou absente de la config) : ${sans.join(', ')}`, par);
  // lot A-5a-5 : source prouvée jusqu'au 31/12 prolongée par son jeu de N+1 ; lignes des mois prouvés gardées pour la règle de prudence
  /** @type {any[]} */ const lignesS = [];
  for (const id of Object.keys(par)) {
    const s = ss.find((y) => y.id === id), v = objet(suivants) && Object.prototype.hasOwnProperty.call(suivants, id) ? /** @type {any} */ (suivants)[id] : null;
    const x = s && par[id] === `${an}-12-31` ? suivantDeSource(v, (jeux || {})[id], s.faits, an) : null;
    if (x) { par[id] = x.fin; lignesS.push(...x.lignes); }
  }
  return { date: /** @type {string} */ (Object.values(par).sort()[0]), sans_gerant: false, raison: null, par_source: par, par_bien: parBien, lignes_suivantes: lignesS };
}
