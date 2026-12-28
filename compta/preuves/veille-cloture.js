// Lot veille-cloture-3 (étape 77, reste de g3 ; fiche docs/lancements/LOT-veille-cloture-3.json) : achats de carte de l'exercice clos
// débités en janvier. Ce module n'écrit rien et ne décide aucune charge : il liste, compte par compte, les opérations de janvier qui
// peuvent être un achat de l'exercice clos, toutes « à prouver », avec les pièces qu'il voit, et dit si janvier est entièrement lu.
//  - « lu » : chaque compte suivi de l'entité a ses relevés de janvier couverts, équilibrés, enchaînés, sans raison qui les nomme, et
//    toutes leurs lignes reçues (nombre = opérations du jeu « releves », rangs 1..n, lecteur en vigueur) ; résultat de dette-carte.js lisible ;
//  - « inconnu » : quoi que ce soit manque ou se contredit (raisons dites, compte et relevé nommés) ; jamais « lu » par défaut.
// Formes des libellés en liste fermée par banque (config/veille-cloture.json) : une forme absente laisse la ligne « à prouver ».
// Une raison d'un relevé qui n'est pas de janvier n'empêche pas la lecture de janvier (elle concerne un autre mois).
// Réponse sans montant, libellé ni vendeur ; un journal public ne reçoit que l'état et des nombres. Fonction pure, montants en centimes.
import { NORMAL_EN_COURS } from './dette-carte.js';
import { VERSION_LECTEUR, avecAnnee } from './releves.js';
import { VERSION_RELEVES, REGLES_JEU_RELEVES } from '../faits/releves.js';
import { motsDuVendeur, vendeurDans } from './joindre.js';
import { pieceVerifiee } from './piece-verifiee.js'; // lot achats-decembre-carte-1 : règle unique (essai compta-lot-piece-verifiee-2)

export const VERSION_VEILLE = 'veille-cloture-3'; // lot raisons-veille-1 : raisons exactes des pièces vues ; lot achats-decembre-carte-1 : liens groupés et illisibles, intérêts gardés, MOYEN 1 et 2
/** motifs des opérations « à prouver » (liste fermée, nommée dans le journal) */
export const MOTIFS_ACHATS = ['aucune-facture-trouvee', 'achat-date', 'frais-de-change', 'forme-non-reconnue', 'jour-non-imprime', 'date-illisible', 'interets'];
const A_ECRIRE = new Set(['facture-de-l-exercice', 'facture-annee-suivante']);
const MODES = ['jour-imprime', 'jour-non-imprime', 'sans-carte'];
const TYPES_CANDIDATS = ['facture', 'ticket'];
// lot raisons-veille-1 : pourquoi une pièce vue n'est pas retenue pour un débit ; aucune cause = retenue (même condition qu'avant, écrite une
// fois). Toutes les causes, dans cet ordre : type, montant vérifié, devise, montant. « Même vendeur » = mots du vendeur dans le libellé (vendeurDans).
/** @param {any} p pièce @param {any} l ligne de banque (débit négatif) @returns {string[]} */
export function causesPiece(p, l) {
  const c = [];
  if (!TYPES_CANDIDATS.includes(p.type)) c.push(typeof p.type === 'string' && p.type ? 'type hors facture et ticket' : 'type illisible');
  if (!pieceVerifiee(p)) c.push('montant non vérifié');
  if (p.devise !== 'EUR') c.push(typeof p.devise === 'string' && p.devise ? 'devise autre que EUR' : 'devise absente');
  if (!Number.isSafeInteger(p.montant)) c.push('montant illisible'); else if (p.montant !== -l.montant) c.push('montant différent');
  return c;
}
/** raison d'un achat dont les pièces vues ne donnent pas une seule pièce retenue ; « au même chiffre » = montant entier égal au débit
 * @param {any} l @param {any[]} vues @param {any[]} ex retenues */
function raisonVues(l, vues, ex) {
  if (vues.length === 1) return `une seule pièce du vendeur dans la fenêtre : ${causesPiece(vues[0], l).join(', ')}`;
  const tete = ex.length === 1 ? 'plusieurs pièces du même vendeur : une seule retenue égale au centime' : ex.length > 1 ? 'plusieurs pièces retenues égales au centime' : 'pièces du même vendeur : aucune retenue égale au centime';
  const ecartees = vues.filter((p) => !ex.includes(p) && Number.isSafeInteger(p.montant) && p.montant === -l.montant);
  if (!ecartees.length) return tete;
  const vus = new Set(ecartees.flatMap((p) => causesPiece(p, l))), ordre = ['type illisible', 'type hors facture et ticket', 'montant non vérifié', 'devise absente', 'devise autre que EUR'];
  return `${tete} ; dont ${ecartees.length} au même chiffre ${ecartees.length > 1 ? 'écartées' : 'écartée'} : ${ordre.filter((x) => vus.has(x)).join(', ')}`;
}
const estDate = (/** @type {unknown} */ d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const plusJours = (/** @type {string} */ d, /** @type {number} */ n) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const court = (/** @type {any} */ e) => String(e ?? '').slice(0, 8) || '?';
/** @param {any} s @param {string} [f] */
const regex = (s, f = 'u') => { if (typeof s !== 'string' || !s) return null; try { return new RegExp(s, f); } catch { return null; } };
const listeRegex = (/** @type {any} */ l) => Array.isArray(l) && l.every((x) => regex(x));

/** erreurs des réglages (config/veille-cloture.json) @param {any} r @returns {string[]} */
export function erreursReglesVeille(r) {
  if (!objet(r)) return ['réglages absents'];
  const err = [];
  if (typeof r.version !== 'string' || !r.version) err.push('version attendue');
  if (!regex(r.interets)) err.push('forme des intérêts débiteurs illisible');
  if (!objet(r.banques) || !Object.keys(r.banques).length) return [...err, 'banques attendues'];
  for (const [b, x] of Object.entries(r.banques)) {
    if (!objet(x) || !MODES.includes(x.carte)) { err.push(`${b} : mode de carte hors liste`); continue; }
    if (!listeRegex(x.pas_carte) || !listeRegex(x.frais_change)) err.push(`${b} : listes pas_carte et frais_change attendues`);
    if (x.carte === 'jour-imprime' && (!regex(x.forme_carte) || !/\(\?<j>/.test(x.forme_carte) || !/\(\?<m>/.test(x.forme_carte) || !regex(x.dates, 'gu'))) err.push(`${b} : forme de carte avec groupes j et m, et forme des dates, attendues`);
    if (x.carte === 'sans-carte' && !regex(x.forme_carte)) err.push(`${b} : forme de carte attendue`);
  }
  return err;
}

/**
 * Contrat du branchement : code à poser sur le journal.
 * @param {any} etat @param {any} nombre @returns {{ code: string, nombre?: number } | null}
 */
export function signalAchatsDecembre(etat, nombre) {
  if (etat !== 'lu' || !Number.isSafeInteger(nombre) || nombre < 0) return { code: 'achats-de-decembre-non-lus' };
  return nombre > 0 ? { code: 'achats-de-decembre-a-prouver', nombre } : null;
}

/**
 * Lot achats-decembre-carte-1 : codes du journal pour les achats de carte de décembre débités en janvier. Veille illisible ou pas « lu » :
 * non-lus (bloquant) ; facture de l'exercice ou de l'année suivante, carte à débit différé : à écrire (bloquant) ; dette déjà écrite : hors
 * des comptes ; tout le reste : à prouver (en attente), compté ; rien : carte-lus.
 * @param {any} r résultat de veilleCloture @returns {{ code: string, nombre?: number }[]}
 */
export function codesAchatsDecembre(r) {
  if (!objet(r) || r.etat !== 'lu' || !Array.isArray(r.operations) || !r.operations.every(objet)) return [{ code: 'achats-de-decembre-non-lus' }];
  const ops = r.operations.filter((o) => o.statut !== 'dette-deja-ecrite');
  const ecrire = ops.filter(achatAEcrire).length, prouver = ops.length - ecrire;
  const out = [...(ecrire ? [{ code: 'achats-de-decembre-a-ecrire', nombre: ecrire }] : []), ...(prouver ? [{ code: 'achats-de-decembre-a-prouver', nombre: prouver }] : [])];
  return out.length ? out : [{ code: 'achats-de-decembre-carte-lus' }];
}

/** opération à écrire (facture unique de l'exercice ou de l'année suivante, carte à débit différé) : bloquante, jamais comptée « à prouver » */
export const achatAEcrire = (/** @type {any} */ o) => A_ECRIRE.has(o.statut) || o.source === 'dette-carte';
/** motif de comptage d'une opération à prouver (liste fermée) */
export const motifAchat = (/** @type {any} */ o) => (o.statut === 'aucune-facture-trouvee' ? 'aucune-facture-trouvee' : String(o.motif));

const jeuLisible = (/** @type {any} */ j) => objet(j) && Array.isArray(j.comptes) && Array.isArray(j.a_prouver)
  && j.comptes.every((/** @type {any} */ c) => objet(c) && typeof c.compte === 'string' && Array.isArray(c.releves) && c.releves.every(objet))
  && j.a_prouver.every(objet);
const jeuAJour = (/** @type {any} */ j) => j.version_code === VERSION_RELEVES && j.regles_jeu === REGLES_JEU_RELEVES;

/** date d'achat imprimée d'une ligne de carte, ou null @returns {{ date: string | null, annee?: string }} */
function dateImprimee(/** @type {any} */ m, /** @type {string} */ dateOp) {
  const { j, m: mo, a } = m.groups || {};
  if (!j || !mo) return { date: null };
  let date, annee;
  if (a) { date = `${a.length === 2 ? dateOp.slice(0, 2) : ''}${a}-${mo}-${j}`; annee = 'imprimee'; } else { date = avecAnnee(`${j}/${mo}`, dateOp); annee = 'regle-du-lecteur'; }
  if (!estDate(date) || /** @type {string} */ (date) > dateOp || /** @type {string} */ (date) < plusJours(dateOp, -31)) return { date: null };
  return { date: /** @type {string} */ (date), annee };
}

/**
 * @param {number} an exercice clos
 * @param {{ aujourdhui: string, regles: any, entite: string, comptes: any[], clos: any, suivant: any, lignes: any[],
 *   pieces: { clos: any[], suivant: any[] }, liens: any[] | null, detteCarte: any, dettesEcrites?: string[] }} e
 *   comptes : config/comptes-suivis.json › comptes (tous) ; clos, suivant : jeux « releves » de an et an + 1 ; lignes : compta_lignes des
 *   relevés qui touchent janvier (toutes dates, montant en centimes) ; pieces : pièces de l'entité ({ cle, type, vendeur, montant,
 *   montant_verifie, devise, date }) ; liens : liens pièce-ligne (null = non lus) ; detteCarte : résultat de detteCarte(an, …)
 */
export function veilleCloture(an, e) {
  const du = `${Number(an) + 1}-01-01`, au = `${Number(an) + 1}-01-31`;
  const reponse = (/** @type {string[]} */ raisons, plus = {}) => ({ an, version: VERSION_VEILLE, etat: 'inconnu', periode: { du, au }, comptes: [], operations: [], interets: 0, pas_carte: 0, nombre_a_prouver: 0, raisons, ...plus });
  if (!Number.isSafeInteger(an) || !objet(e)) return reponse(['exercice ou entrées illisibles']);
  if (!estDate(e.aujourdhui)) return reponse(['date du jour illisible']);
  if (e.aujourdhui <= `${an}-12-31`) return reponse(['exercice pas fini']);
  if (e.aujourdhui <= au) return reponse(['janvier pas fini']);
  const errR = erreursReglesVeille(e.regles);
  if (errR.length) return reponse(errR.map((x) => `réglages : ${x}`));
  if (!objet(e.pieces) || !Array.isArray(e.pieces.clos) || !Array.isArray(e.pieces.suivant)) return reponse(['pièces de l\'exercice clos ou de l\'année suivante non fournies']);
  const pieces = [...e.pieces.clos, ...e.pieces.suivant];
  if (!pieces.every((p) => objet(p) && typeof p.cle === 'string' && p.cle)) return reponse(['pièce illisible']);
  if (!jeuLisible(e.suivant)) return reponse(['relevés de l\'année suivante non rangés ou illisibles']);
  if (e.clos != null && !jeuLisible(e.clos)) return reponse(['relevés de l\'exercice clos illisibles']);
  if (!jeuAJour(e.suivant) || (e.clos && !jeuAJour(e.clos))) return reponse(['jeu « releves » d\'une autre version']);
  if (!Array.isArray(e.comptes) || !e.comptes.every((c) => objet(c) && typeof c.id === 'string' && Array.isArray(c.entites)) || typeof e.entite !== 'string') return reponse(['comptes suivis illisibles']);
  if (!Array.isArray(e.lignes) || !e.lignes.every(objet)) return reponse(['lignes du journal de banque non fournies']);

  /** @type {string[]} */ const raisons = [];
  const interets = /** @type {RegExp} */ (regex(e.regles.interets));
  const connus = new Set(e.comptes.map((c) => c.id));
  const jeux = [['clos', e.clos], ['suivant', e.suivant]].filter(([, j]) => j);
  const empreintes = new Set(jeux.flatMap(([, j]) => j.comptes.flatMap((/** @type {any} */ c) => c.releves.map((/** @type {any} */ r) => String(r.doc ?? '').split(':')[1]))).filter(Boolean));
  for (const l of e.lignes) {
    if (typeof l.releve !== 'string' || !l.releve || !empreintes.has(l.releve)) raisons.push(`ligne d'un relevé absent des deux jeux (relevé ${court(l.releve)})`);
    if (!connus.has(String(l.compte))) raisons.push(`compte ${String(l.compte)} vu dans les lignes et absent des comptes suivis`);
  }
  const suivis = e.comptes.filter((c) => c.entites.includes(e.entite)).sort((a, b) => a.id.localeCompare(b.id));
  if (!suivis.length) raisons.push(`aucun compte suivi pour ${e.entite}`);

  const comptes = [], operations = [];
  let nInterets = 0, nPasCarte = 0;
  /** @type {{ op: any, ligne: any }[]} */ const datees = [];
  for (const c of suivis) {
    const rc = /** @type {string[]} */ ([]);
    const dit = (/** @type {string} */ x) => rc.push(x);
    if ((estDate(c.debut) && c.debut > `${an}-12-31`) || (estDate(c.fin) && c.fin < du)) { comptes.push({ compte: c.id, etat: 'hors-controle', releves: 0, raisons: ['compte ouvert après l\'exercice clos ou fermé avant janvier : hors du contrôle'] }); continue; }
    const regle = Object.hasOwn(e.regles.banques, String(c.banque)) ? e.regles.banques[c.banque] : null;
    if (!regle) dit(`banque ${String(c.banque)} absente des réglages`);
    // relevés de janvier, pris une fois, des deux jeux
    /** @type {Map<string, { r: any, jeu: string }>} */ const parDoc = new Map();
    let chaineOk = true;
    for (const [nom, j] of jeux) {
      const jc = j.comptes.find((/** @type {any} */ x) => x.compte === c.id);
      if (!jc) { if (nom === 'suivant') dit('compte absent des relevés de l\'année suivante'); continue; }
      if (jc.releves.some((/** @type {any} */ r) => !estDate(r.du) || !estDate(r.au))) dit(`relevé aux dates illisibles (${nom === 'clos' ? 'exercice clos' : 'année suivante'})`); // MOYEN 2 de veille-cloture-3
      const touche = jc.releves.filter((/** @type {any} */ r) => estDate(r.du) && estDate(r.au) && r.du <= au && r.au >= du);
      if (touche.length && jc.chaine !== true) chaineOk = false;
      for (const r of touche) if (!parDoc.has(String(r.doc)) || nom === 'clos') parDoc.set(String(r.doc), { r, jeu: parDoc.has(String(r.doc)) ? 'clos' : nom });
    }
    const janv = [...parDoc.values()].sort((a, b) => a.r.du.localeCompare(b.r.du) || a.r.au.localeCompare(b.r.au));
    const debutVoulu = estDate(c.debut) && c.debut > du ? c.debut : du, finVoulue = estDate(c.fin) && c.fin < au ? c.fin : au;
    if (!janv.length) dit('aucun relevé de janvier');
    else {
      if (janv[0].r.du > debutVoulu) dit(e.clos ? 'début de janvier non couvert' : 'début de janvier non couvert : relevé à cheval attendu dans le jeu de l\'exercice clos, absent');
      if (janv[janv.length - 1].r.au < finVoulue) dit('fin de janvier non couverte');
      janv.forEach((x, i) => { if (i && x.r.du > plusJours(janv[i - 1].r.au, 1)) dit(`relevé manquant avant le relevé ${court(String(x.r.doc).split(':')[1])}`); });
      for (const x of janv) if (x.r.equilibre !== true) dit(`relevé ${court(String(x.r.doc).split(':')[1])} non équilibré`);
      if (!chaineOk) dit('soldes des relevés non enchaînés');
    }
    const docsJanv = new Set(janv.map((x) => String(x.r.doc)));
    const empJanv = new Set(janv.map((x) => String(x.r.doc).split(':')[1]));
    if (e.lignes.some((l) => String(l.compte) === c.id && estDate(l.date_op) && l.date_op >= du && l.date_op <= au && !empJanv.has(String(l.releve)))) dit('ligne de janvier hors des relevés retenus'); // MOYEN 2 de veille-cloture-3
    const depuisClos = janv.some((x) => x.jeu === 'clos');
    for (const [nom, j] of jeux) for (const a of j.a_prouver.filter((/** @type {any} */ x) => x.compte === c.id)) {
      if (a.doc != null && docsJanv.has(String(a.doc))) dit(`relevé ${court(String(a.doc).split(':')[1])} à prouver : ${String(a.raison)}`);
      else if (a.doc == null && nom === 'suivant' && !NORMAL_EN_COURS.has(String(a.raison))) dit(`relevés de l'année suivante à prouver : ${String(a.raison)}`);
      else if (a.doc == null && nom === 'clos' && depuisClos) dit(`relevés de l'exercice clos à prouver : ${String(a.raison)}`);
    }
    // lignes de chaque relevé de janvier : toutes reçues, lecteur en vigueur
    const lues = [];
    for (const x of janv) {
      const emp = String(x.r.doc).split(':')[1], ls = e.lignes.filter((l) => l.releve === emp), n = court(emp);
      const rangs = ls.map((l) => l.rang);
      if (!Number.isSafeInteger(x.r.operations) || ls.length !== x.r.operations) { dit(`relevé ${n} : lignes reçues incomplètes ou en trop`); continue; }
      if (new Set(rangs).size !== rangs.length || !rangs.every((k) => Number.isSafeInteger(k) && k >= 1 && k <= ls.length)) { dit(`relevé ${n} : rangs en double ou manquants`); continue; }
      if (!ls.every((l) => l.version_lecteur === VERSION_LECTEUR && estDate(l.date_op) && Number.isSafeInteger(l.montant) && typeof l.libelle === 'string')) { dit(`relevé ${n} : ligne illisible ou d'une autre version du lecteur`); continue; }
      lues.push(...ls.filter((l) => l.date_op >= du && l.date_op <= au).sort((a, b) => a.date_op.localeCompare(b.date_op) || a.rang - b.rang));
    }
    if (regle && !rc.length) {
      const carte = regex(regle.forme_carte), dates = regle.dates ? regex(regle.dates, 'gu') : null;
      const pasCarte = regle.pas_carte.map((/** @type {string} */ s) => regex(s)), frais = regle.frais_change.map((/** @type {string} */ s) => regex(s));
      for (const l of lues) {
        const lib = l.libelle;
        const o = { id: typeof l.id === 'string' && l.id ? l.id : `${l.releve}#${l.rang}`, compte: c.id, source: 'banque', date: /** @type {string | null} */ (null), sens: l.montant < 0 ? 'debit' : 'credit', statut: 'a-prouver', a_prouver: true, motif: '', pieces: /** @type {string[]} */ ([]) };
        if (interets.test(lib)) { nInterets++; operations.push({ ...o, motif: 'interets' }); continue; } // lot achats-decembre-carte-1 : jamais perdus
        if (frais.some((/** @type {RegExp} */ f) => f.test(lib))) { operations.push({ ...o, motif: 'frais-de-change' }); continue; }
        if (pasCarte.some((/** @type {RegExp} */ p) => p.test(lib))) { nPasCarte++; continue; }
        if (regle.carte === 'sans-carte') {
          if (carte && carte.test(lib)) { dit('forme de carte sur un compte réglé « sans carte »'); continue; }
          operations.push({ ...o, motif: 'forme-non-reconnue' }); continue;
        }
        if (regle.carte === 'jour-non-imprime') { operations.push({ ...o, motif: 'jour-non-imprime' }); continue; }
        const m = carte ? carte.exec(lib) : null;
        if (!m) { operations.push({ ...o, motif: 'forme-non-reconnue' }); continue; }
        if ((lib.match(/** @type {RegExp} */ (dates)) || []).length !== 1) { operations.push({ ...o, motif: 'date-illisible' }); continue; }
        const d = dateImprimee(m, l.date_op);
        if (!d.date) { operations.push({ ...o, motif: 'date-illisible' }); continue; }
        if (d.date >= du) continue; // carte datée de janvier
        const op = { ...o, date: d.date, annee: d.annee, motif: 'achat-date' };
        operations.push(op);
        datees.push({ op, ligne: l });
      }
    }
    if (rc.length) comptes.push({ compte: c.id, etat: 'inconnu', releves: janv.length, raisons: rc });
    else comptes.push({ compte: c.id, etat: 'lu', releves: janv.length, raisons: [] });
  }
  // achats datés de l'exercice clos : pièces vues
  const fenetreDu = `${an}-12-21`, fenetreAu = `${an + 1}-01-10`;
  const exactes = (/** @type {any} */ l, /** @type {any[]} */ vues) => vues.filter((p) => !causesPiece(p, l).length);
  // pièce à date ou vendeur illisible : peut-être dans la fenêtre ou du même vendeur, donc vue et citée (jamais « aucune facture »)
  const dateLue = (/** @type {any} */ p) => estDate(p.date), vendeurLu = (/** @type {any} */ p) => typeof p.vendeur === 'string' && motsDuVendeur(p.vendeur).length > 0;
  const illisible = (/** @type {any} */ p) => !dateLue(p) || !vendeurLu(p);
  const vuesDe = (/** @type {any} */ l) => pieces.filter((p) => (!dateLue(p) || (p.date >= fenetreDu && p.date <= fenetreAu)) && (!vendeurLu(p) || vendeurDans(motsDuVendeur(p.vendeur), l.libelle)));
  // lot achats-decembre-carte-1 : liens non lus ou illisibles = janvier inconnu ; lien groupé (champ lignes) = chacune de ses lignes
  const lienLisible = (/** @type {any} */ x) => objet(x) && typeof x.piece === 'string' && x.piece && 'ligne' in x && (x.ligne === null || typeof x.ligne === 'string' || typeof x.ligne === 'number')
    && (x.lignes === undefined || (Array.isArray(x.lignes) && x.lignes.every((/** @type {any} */ y) => typeof y === 'string' || typeof y === 'number')));
  if (!Array.isArray(e.liens)) raisons.push('liens non lus');
  else if (!e.liens.every(lienLisible)) raisons.push('liens illisibles');
  const sansPart = (/** @type {any} */ x) => String(x).replace(/#\d+$/, '');
  /** lignes reliées à une pièce, sans la part « #n » */
  const lignesDe = (/** @type {any} */ x) => [x.ligne, ...(Array.isArray(x.lignes) ? x.lignes : [])].filter((y) => y != null).map(sansPart);
  const dettes = new Set(Array.isArray(e.dettesEcrites) ? e.dettesEcrites.map(String) : []);
  for (const { op, ligne } of datees) {
    const vues = vuesDe(ligne).sort((a, b) => a.cle.localeCompare(b.cle));
    op.pieces = vues.map((p) => p.cle);
    if (!vues.length) { op.statut = 'aucune-facture-trouvee'; continue; }
    if (vues.some(illisible)) { op.raison = 'pièce à date ou vendeur illisible'; continue; }
    const ex = exactes(ligne, vues);
    if (ex.length !== 1 || vues.length !== 1) { op.raison = raisonVues(ligne, vues, ex); continue; }
    const p = ex[0];
    if (!Array.isArray(e.liens) || !e.liens.every(lienLisible)) { op.raison = Array.isArray(e.liens) ? 'liens illisibles' : 'liens non lus'; continue; }
    const ici = sansPart(ligne.id ?? `${ligne.releve}#${ligne.rang}`);
    if (/** @type {any[]} */ (e.liens).some((x) => x.piece === p.cle && ((lignesDe(x).length && !lignesDe(x).includes(ici)) || !!x.gerant))) { // gérant : payée par lui (relecture 1, MOYEN 1)
      op.raison = 'pièce reliée à un autre paiement'; continue; }
    if (datees.some((x) => x.ligne !== ligne && exactes(x.ligne, vuesDe(x.ligne)).includes(p))) { op.raison = 'une facture pour plusieurs débits'; continue; }
    op.statut = dettes.has(p.cle) ? 'dette-deja-ecrite' : p.date <= `${an}-12-31` ? 'facture-de-l-exercice' : 'facture-annee-suivante';
  }
  // carte à débit différé : repris de dette-carte.js, jamais rejugé
  const dc = e.detteCarte;
  if (!objet(dc) || dc.an !== an || !['nulle', 'sans-carte', 'a-ecrire'].includes(dc.etat) || !Array.isArray(dc.comptes)) raisons.push('dette de carte à débit différé inconnue, non fournie ou illisible');
  else if (dc.etat === 'a-ecrire') {
    const ids = new Set(suivis.map((c) => c.id));
    for (const c of dc.comptes) {
      if (!objet(c) || typeof c.compte !== 'string' || !c.compte) { raisons.push('dette de carte illisible (entrée sans compte)'); continue; } // MOYEN 1 de veille-cloture-3
      if (!ids.has(c.compte)) continue;
      if (!Array.isArray(c.achats)) { raisons.push(`dette de carte illisible (${String(c.compte)})`); continue; }
      for (const a of c.achats) operations.push({ id: String(a && a.fait), compte: String(c.compte), source: 'dette-carte', date: estDate(a && a.date) ? a.date : null, sens: 'non-lu', statut: 'a-prouver', a_prouver: true, motif: 'carte-a-debit-differe', pieces: [] });
    }
  }
  const inconnu = raisons.length > 0 || comptes.some((c) => c.etat === 'inconnu');
  const toutes = [...new Set(raisons), ...comptes.filter((c) => c.etat === 'inconnu').flatMap((c) => c.raisons.map((/** @type {string} */ r) => `${c.compte} : ${r}`))];
  return reponse(toutes, { etat: inconnu ? 'inconnu' : 'lu', comptes, operations, interets: nInterets, pas_carte: nPasCarte, nombre_a_prouver: operations.length });
}
