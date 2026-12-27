// Lot ouverture-source-1 (étape 77, a3 ; fiche docs/lancements/LOT-ouverture-source-1.json) : d'où vient le solde d'ouverture de chaque
// compte de banque au 1er janvier. Le jeu « releves » le calcule (comptes.js › soldeFinAnnee) : ancien solde imprimé du relevé qui
// contient le 1er janvier + opérations de ce relevé datées avant. Ce module cite le relevé, la place du solde imprimé et les rangs et
// pages de ces opérations, après avoir refait les deux sommes. Il ne change aucun montant.
//  - « bonne » : relevé juste, sans aucun doute rangé dans le jeu, et sommes égales au centime ;
//  - « sans-ouverture » : compte ouvert après le 1er janvier ; « inconnue » : tout le reste, avec les raisons.
// La page du solde imprimé n'est pas rangée : page_solde reste null et complete reste false, jamais une page déduite.
// Jamais de montant, de libellé ni de numéro de compte dans la réponse. Fonctions pures.
import { VERSION_RELEVES, REGLES_JEU_RELEVES } from '../faits/releves.js';

/** à changer avec les règles de ce module : le journal qui range sa réponse se dit alors périmé (lot ouverture-source-2) */
export const VERSION_OUVERTURE_SOURCE = 'ouverture-source-1';
const LIMITES = ['place du solde imprimé dans le texte lu : page non rangée', 'dates des opérations non vérifiées autrement'];
// doutes normaux d'un compte ouvert en cours d'année (textes exacts du jeu ; un autre texte = « inconnue », jamais « sans ouverture »)
const PARTIEL = ['début d\'année non couvert', 'compte ouvert ou fermé en cours d\'année : solde au 31/12 pas encore codé'];
const estDate = (/** @type {unknown} */ d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(`${d}T00:00:00Z`));
const entier = (/** @type {unknown} */ n) => Number.isSafeInteger(n);
const objets = (/** @type {any} */ l) => Array.isArray(l) && l.every((x) => x && typeof x === 'object');
const lisible = (/** @type {any} */ j) => !!j && typeof j === 'object' && objets(j.comptes) && objets(j.docs) && objets(j.a_prouver) && j.comptes.every((/** @type {any} */ c) => typeof c.compte === 'string' && objets(c.releves));
/** relevés d'un compte qui contiennent le 1er janvier, le premier arrêté d'abord @param {number} an @param {any} c */
const aCheval = (an, c) => c.releves.filter((/** @type {any} */ r) => estDate(r.du) && estDate(r.au) && r.du <= `${an}-01-01` && r.au >= `${an}-01-01`)
  .sort((/** @type {any} */ a, /** @type {any} */ b) => (a.au < b.au ? -1 : a.au > b.au ? 1 : 0));

/** documents à lire : par compte, le relevé retenu @param {number} an @param {any} jeu @returns {string[]} */
export const docsOuverture = (an, jeu) => (lisible(jeu) ? [...new Set(jeu.comptes.flatMap((/** @type {any} */ c) => aCheval(an, c).slice(0, 1).map((/** @type {any} */ r) => String(r.doc))))] : []);

/** « 1 à 4, 6 » @param {number[]} ns entiers triés */
const suites = (ns) => {
  /** @type {number[][]} */ const s = [];
  for (const n of ns) { const d = s[s.length - 1]; if (d && n === d[1] + 1) d[1] = n; else s.push([n, n]); }
  return s.map(([a, b]) => (a === b ? `${a}` : `${a} à ${b}`)).join(', ');
};

/**
 * @param {number} an
 * @param {{ cle: string | null, jeu: any, precedent: any, config: any, docs: Map<string, any>, faits: Map<string, [string, any][]>, lignes: Map<string, { page: number | null, rang: number, date: string, montant: number }[]> }} e
 *   jeu et precedent : jeux « releves » de an et an − 1 ; config : réglage des comptes d'aujourd'hui (configReleves) ; docs, faits
 *   « releve » et lignes : par document retenu (docsOuverture)
 */
export function ouvertureSource(an, { cle, jeu, precedent, config, docs, faits, lignes }) {
  const canon = (/** @type {any} */ v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
  const rien = (/** @type {string} */ raison) => ({ an, jeu: cle, ok: false, raisons: [raison], comptes: [] });
  if (!Number.isSafeInteger(an)) return rien('exercice illisible');
  if (!jeu) return rien('relevés de l\'exercice non rangés');
  if (!lisible(jeu) || !jeu.comptes.length) return rien('jeu des relevés illisible');
  if (jeu.version_code !== VERSION_RELEVES || jeu.regles_jeu !== REGLES_JEU_RELEVES || !jeu.config || canon(jeu.config) !== canon(config)) return rien('jeu des relevés calculé avec d\'autres règles ou d\'autres comptes');
  const comptes = jeu.comptes.map((/** @type {any} */ c) => jugerCompte(an, c, { jeu, precedent, docs, faits, lignes }));
  return { an, jeu: cle, ok: comptes.every((/** @type {any} */ c) => c.etat !== 'inconnue'), raisons: comptes.flatMap((/** @type {any} */ c) => c.raisons.map((/** @type {string} */ r) => `${c.compte} : ${r}`)), comptes };
}

/** @param {number} an @param {any} c @param {any} e */
function jugerCompte(an, c, { jeu, precedent, docs, faits, lignes }) {
  const deb = `${an}-01-01`, banque = typeof c.banque === 'string' && c.banque ? c.banque : null, vus = aCheval(an, c), r = vus[0] || null;
  const base = { compte: c.compte, banque, etat: 'inconnue', releve: /** @type {string | null} */ (null), arrete: /** @type {string | null} */ (null), place_solde: /** @type {number | null} */ (null), page_solde: null, complete: false,
    rangs: /** @type {number[]} */ ([]), pages: /** @type {number[] | null} */ (null), limites: /** @type {string[]} */ ([]), piece: /** @type {string | null} */ (null), raisons: /** @type {string[]} */ ([]) };
  const non = (/** @type {string[]} */ ...raisons) => ({ ...base, raisons });
  // même clé que relevesDuJournal : la banque
  if (!banque || jeu.comptes.filter((/** @type {any} */ x) => x.banque === banque).length !== 1 || jeu.comptes.filter((/** @type {any} */ x) => x.compte === c.compte).length !== 1) return non('banque absente, ou partagée par deux comptes');
  const reglage = ((jeu.config && jeu.config.comptes) || []).find((/** @type {any} */ x) => x && x.id === c.compte);
  if (reglage && estDate(reglage.debut) && reglage.debut > deb) {
    // le réglage seul ne suffit pas : les relevés ne doivent pas montrer que le compte existait avant
    if (!c.releves.length) return non('compte dit ouvert après le 1er janvier, mais aucun relevé lu');
    if (c.releves.some((/** @type {any} */ x) => !estDate(x.du) || !estDate(x.au) || x.du < reglage.debut)) return non('compte dit ouvert après le 1er janvier, mais un relevé commence avant ou a des dates illisibles');
    const premiers = c.releves.filter((/** @type {any} */ x) => !c.releves.some((/** @type {any} */ y) => y.du < x.du));
    if (!premiers.every((/** @type {any} */ x) => x.ancien === 0)) return non('compte dit ouvert après le 1er janvier, mais son premier relevé ne part pas de zéro');
    if (lisible(precedent) && precedent.comptes.some((/** @type {any} */ x) => x.compte === c.compte && x.releves.length)) return non('compte dit ouvert après le 1er janvier, mais l\'exercice précédent a ses relevés');
    // tout doute compte ici, même rattaché à un relevé : c'est le premier relevé qui prouve l'ouverture
    return jeu.a_prouver.some((/** @type {any} */ x) => x.compte === c.compte && !PARTIEL.includes(x.raison)) ? non('compte à prouver dans le jeu des relevés') : { ...base, etat: 'sans-ouverture' };
  }
  if (!entier(c.solde_ouverture)) return non('ouverture non calculée par le jeu des relevés');
  if (!r) return non('aucun relevé ne contient le 1er janvier');
  if (vus.filter((/** @type {any} */ x) => x.au === r.au).length !== 1) return non('deux relevés arrêtés le même jour');
  // un doute rangé sur le compte entier, sur ce relevé, ou sur un relevé qui aurait pu être le bon
  const suspects = new Set(c.releves.filter((/** @type {any} */ x) => !estDate(x.du) || !estDate(x.au)).concat(vus).map((/** @type {any} */ x) => x.doc));
  if (jeu.a_prouver.some((/** @type {any} */ x) => x.compte === c.compte && (!x.doc || suspects.has(x.doc)))) return non('relevé ou compte à prouver dans le jeu des relevés');
  if (r.equilibre !== true || !entier(r.ancien) || !entier(r.nouveau) || !entier(r.operations)) return non('soldes du relevé non justes');
  const doc = String(r.doc), m = /^doc:([0-9a-f]{64}):[^:]+$/.exec(doc), fiches = jeu.docs.filter((/** @type {any} */ x) => x.doc === doc), fiche = docs.get(doc);
  if (!m || fiches.length !== 1 || !fiche || typeof fiche.texte_sha !== 'string' || fiche.texte_sha !== fiches[0].texte_sha) return non('fiche du relevé absente ou d\'un autre texte');
  const anciens = (faits.get(doc) || []).filter(([, v]) => v && v.champs && v.champs.etiquette === 'ancien'), place = anciens.length === 1 ? /:o(\d+):/.exec(anciens[0][0]) : null;
  if (!place || anciens[0][1].texte_sha !== fiche.texte_sha || anciens[0][1].montant !== r.ancien) return non('solde imprimé absent, en double ou différent du jeu des relevés');
  const ls = [...(lignes.get(m[1]) || [])].sort((a, b) => a.rang - b.rang);
  if (ls.length !== r.operations || !ls.every((l, i) => l.rang === i + 1 && estDate(l.date) && entier(l.montant))) return non('opérations du relevé manquantes, en double ou illisibles');
  const somme = (/** @type {any[]} */ l) => l.reduce((s, x) => s + x.montant, 0), avant = ls.filter((l) => l.date < deb);
  if (r.ancien + somme(ls) !== r.nouveau) return non('solde imprimé et opérations ne refont pas le nouveau solde');
  if (r.ancien + somme(avant) !== c.solde_ouverture) return non('solde imprimé et opérations d\'avant le 1er janvier ne refont pas l\'ouverture');
  const veille = lisible(precedent) ? precedent.comptes.filter((/** @type {any} */ x) => x.compte === c.compte && entier(x.solde_31_12)) : [];
  if (veille.length && veille.some((/** @type {any} */ x) => x.solde_31_12 !== c.solde_ouverture)) return non('ouverture différente de la clôture de l\'exercice précédent');
  const pages = avant.length && avant.every((l) => entier(l.page) && Number(l.page) >= 1) ? [...new Set(avant.map((l) => Number(l.page)))].sort((a, b) => a - b) : null;
  const rangs = avant.map((l) => l.rang), image = fiche.origine === 'ocr', ops = rangs.length > 1 ? 'opérations' : 'opération';
  const limites = [...LIMITES, ...(veille.length ? [] : ['clôture de l\'exercice précédent non rangée']), ...(avant.length && !pages ? ['page d\'une opération non lue'] : []), ...(image ? ['texte lu par image'] : [])];
  const piece = `${banque}, relevé arrêté le ${r.au.split('-').reverse().join('/')}, solde imprimé${rangs.length ? ` + ${ops} ${suites(rangs)}` : ' tel quel'}${pages ? ` (${ops} p. ${suites(pages)})` : ''}${image ? ', lu par image' : ''}`;
  return { ...base, etat: 'bonne', releve: m[1], arrete: r.au, place_solde: Number(place[1]), rangs, pages, limites, piece };
}
