// Lot journal-validable-2 (action 77, e1) : un journal rangé (LMNP, société) est-il validable, et sinon toutes les raisons. Il réunit la liste
// des champs rangés (forme-journaux.js) et ce qu'une liste de champs ne peut pas dire : exercice fini, dates, compte d'attente et virements
// internes ligne par ligne, comptes suivis, intermédiaires, rubriques et prêts au complet. Règle : signal ou contrôle absent = bloque.
// Fonction pure : ne lit ni n'écrit rien, ne valide rien ; ce qui sort ne porte jamais un nom, un compte ni un texte libre, ni un montant hors
// de en_attente (lot attente-raisons-1 : lignes d'attente « papier attendu », comptées et additionnées à part, jamais prouvées).
import { createRequire } from 'node:module';
import { LISTE, attenduDe, jugerForme } from './forme-journaux.js';
import { ARRETS, RAISONS } from './journal-message.js';
import { JEUX_PLATEFORMES } from './journal-plateformes.js';
import { CAUSES_ECART, CODES_PAPIER, nuitsAvant } from './somme-due-plateformes.js';
import { REPRIS } from './reprise-n1.js';
import { controlerRecherche } from './recherche-papier.js';
import { MOTIFS_ACHATS } from './veille-cloture.js';
import { A_ECRIRE, A_PROUVER, LUES, NON_LUES } from './factures-dites.js';
import { prouvee } from '../faits/journal.js';
import { douteuse, RAISON_SANS_TIERS } from '../faits/journal-entite.js';
import { jugerPapiers, LIASSE_ATTENTE } from '../faits/liasse-etape38.js';

const req = createRequire(import.meta.url);
const JUGE_PIECES = req('../../config/pieces-juge.json'), CAUSES = Object.keys(req('../../config/causes.json').codes);
/**
 * Lot attente-raisons-1 : causes rangées d'une ligne d'attente (config/causes.json), en trois listes fermées. code : il manque au code de
 * ranger la preuve (piece-seule correspondra un jour à « papier attendu », aucun code ne le produit aujourd'hui : prudence) ; choix : un
 * rapprochement, un lettrage ou un classement à trancher ; papier : la pièce manque ou son montant n'est pas vérifié. Un code de causes.json
 * absent des deux premières listes va en code.
 */
const CHOIX = ['compte-a-confirmer', 'charge-ou-immobilisation', 'detail-a-sortir', 'periode-a-prouver', 'double-possible', 'remboursement-possible', 'bien-non-lu', 'part-privee', 'autre-regime', 'paiement-non-trouve', 'ouverture-non-soldee'];
const PAPIER = ['nature-non-lue', 'montant-incertain'];
/** lot attente-cherchee-1 : cause d'une ligne cherchée à la main jusqu'au bout → son constat au bilan du journal, ce qui en est dit en attente (dépense, entrée) */
const CHERCHE = { 'papier-cherche': { constat: 'papier-absent', debit: 'recherche finie, aucun papier : dépense', credit: 'recherche finie, aucun papier ni indice de loyer : entrée' }, 'loyer-non-exclu': { constat: 'loyer-non-exclu', debit: null, credit: 'recherche finie, un loyer n\'est pas exclu : entrée' },
  'lien-non-prouve': { constat: 'lien-non-prouve', debit: 'recherche finie, papier au même montant, lien ou logement non prouvé : dépense', credit: null }, 'retour-non-prouve': { constat: 'retour-non-prouve', debit: 'recherche finie, même montant parti puis revenu : dépense', credit: 'recherche finie, même montant parti puis revenu : entrée' } }; // lot attente-restes-1
const DITS_CHERCHE = Object.values(CHERCHE).flatMap((x) => [x.debit, x.credit]).filter((x) => x !== null);
export const CODES_ATTENTE = Object.freeze({ code: Object.freeze(CAUSES.filter((c) => !CHOIX.includes(c) && !PAPIER.includes(c) && !Object.hasOwn(CHERCHE, c))), choix: Object.freeze(CHOIX.filter((c) => CAUSES.includes(c))), papier: Object.freeze(PAPIER.filter((c) => CAUSES.includes(c))), cherche: Object.freeze(Object.keys(CHERCHE).filter((c) => CAUSES.includes(c))) });
const ATT = { code: 'compte d\'attente, référence de la ligne en face non rangée', choix: 'compte d\'attente, choix comptable à faire', recherche: 'compte d\'attente, recherche du papier à faire' };
// lot hors-suivis-a-prouver-1 : limite « opérations hors comptes suivis » à prouver, en attente sans montant mesuré (mesure: false)
const HORS = 'opérations sur des comptes non suivis : non vues, à prouver', HORS_CODES = { nouveau: 'operations-hors-comptes-suivis-a-prouver', ancien: 'operations-hors-comptes-suivis-non-lues' };
// lot achats-decembre-carte-1 : achats de carte de décembre débités en janvier, à prouver, en attente par motif (même mécanisme, montant non mesuré)
const ACHATS = 'achats de carte de décembre débités en janvier, à prouver';
const LIB_MOTIFS = { 'aucune-facture-trouvee': 'aucune facture trouvée', 'achat-date': 'pièce à confirmer', 'frais-de-change': 'frais de change', 'forme-non-reconnue': 'forme inconnue', 'jour-non-imprime': 'jour non imprimé', 'date-illisible': 'date illisible', interets: 'intérêts débiteurs' };
// lot factures-dites-1 : factures de l'exercice à prouver, même mécanisme
const FACTURES = 'factures de l\'exercice, à prouver';
// lot restes-plateformes-1 : somme due et écart des plateformes, conciergeries, à prouver, même mécanisme
const LIB_DU = /** @type {Record<string, string>} */ ({ 'tirage-non-imprime': 'date de tirage de l\'export', completude: 'liste des mois facturés', 'credits-sans-bien': 'bien du crédit', 'credits-sans-versement': 'versement imprimé d\'un crédit reçu' });
const LIB_ECART = /** @type {Record<string, string>} */ ({ 'nuits-avant': 'part des nuits de l\'année d\'avant', 'commission-facture': 'arrondi des commissions facturées', 'credits-sans-versement': 'crédits sans versement imprimé' });
const DU = (/** @type {string} */ c) => `somme due par la plateforme, papier manquant : ${LIB_DU[c]}`, ECART = (/** @type {string} */ c) => `écart du compte de la plateforme, expliqué, à prouver : ${LIB_ECART[c]}`;
const CONCIERGERIE = 'compte de la conciergerie refait depuis ses factures : relevé ou confirmation à fournir', ANNUELLE = 'compte de la conciergerie, facture annuelle seule : relevé des loyers encaissés et du net reversé à fournir';
const REGLE_AVANT = 'compte du gérant égal au calcul, solde du 1er janvier réglé l\'année d\'avant selon son compte rendu : relevé de banque de ce virement à fournir';
// lot attente-papiers-1 : familles de fin d'année qui n'attendent que des papiers nommés, recherche finie : en attente, montant non mesuré
const FIN_PAPIERS = 'fin d\'année : en attente de papiers';
const NON_MESURES = [...CODES_PAPIER.map(DU), ...CAUSES_ECART.map(ECART), CONCIERGERIE, ANNUELLE, REGLE_AVANT, HORS, FACTURES, FIN_PAPIERS, ...MOTIFS_ACHATS.map((k) => `${ACHATS} : ${LIB_MOTIFS[k]}`)];
const CODES_ACHATS = ['achats-de-decembre-non-lus', 'achats-de-decembre-a-prouver', 'achats-de-decembre-a-ecrire', 'achats-de-decembre-carte-lus'];
/** lot attente-papiers-1 : familles « en-attente-papiers » de la fin d'année = un seul code « fin-annee-en-attente-papiers » au même nombre ;
 *  sinon (code absent, en double, autre nombre, code sans famille) le signal est incohérent : bloque @param {any} v @param {Function} non @param {Function} ajouter */
function finAnneePapiers(v, non, ajouter) {
  const n = liste(champDe(champDe(v, 'fin_annee'), 'familles')).filter((x) => champDe(x, 'etat') === 'en-attente-papiers').length;
  const codes = liste(champDe(v, 'raisons')).filter((x) => champDe(x, 'code') === 'fin-annee-en-attente-papiers');
  if (!n && !codes.length) return;
  if (n > 0 && codes.length === 1 && champDe(codes[0], 'nombre') === n) ajouter(FIN_PAPIERS, 0, n);
  else non('.raisons[].code', 'familles en attente de papiers dites une fois, au même nombre', 'nombre de familles en attente de papiers différent du code', 1);
}
/** état des factures de l'exercice : un seul, cohérent, nombres égaux à la liste rangée ; un journal d'avant (ancien code des achats) bloque déjà */
function limitesFactures(/** @type {any} */ j, /** @type {(vu: string, n: number) => void} */ ajouterN, /** @type {(champ: string, exige: string, vu: string, n: number) => void} */ non) {
  const rs = liste(champDe(j, 'raisons')), C = '.journal.raisons[].code', vus = rs.filter((x) => [NON_LUES, A_ECRIRE, A_PROUVER, LUES].includes(champDe(x, 'code'))), k = vus.map((x) => champDe(x, 'code'));
  if (!vus.length) { if (!rs.some((x) => champDe(x, 'code') === 'achats-de-decembre-non-lus')) non(C, 'factures de décembre non payées dites', 'factures de décembre non payées non dites', 1); return; }
  if (k.length === 1 && k[0] === NON_LUES) return;
  const f = champDe(champDe(j, 'listes'), 'factures'), sorts = champDe(f, 'sorts'), nb = (/** @type {string} */ c) => { const x = vus.find((y) => champDe(y, 'code') === c); return x ? champDe(x, 'nombre') : 0; };
  const egal = (/** @type {string} */ c, /** @type {string} */ s) => Number.isSafeInteger(nb(c)) && (!k.includes(c) || nb(c) > 0) && nb(c) === (champDe(sorts, s) ?? 0) && nb(c) === liste(champDe(f, 'lignes')).filter((x) => champDe(x, 'sort') === s).length;
  if (new Set(k).size !== k.length || k.includes(NON_LUES) || (k.includes(LUES) && k.length > 1) || champDe(f, 'etat') !== 'lu' || !objet(sorts) || !Object.keys(sorts).length || champDe(sorts, 'calcul') || liste(champDe(f, 'lignes')).some((x) => champDe(x, 'sort') === 'calcul')
    || (champDe(sorts, 'achat-de-decembre') && !rs.some((x) => champDe(x, 'code') === 'achats-de-decembre-a-ecrire')) || !egal(A_ECRIRE, 'a-ecrire') || !egal(A_PROUVER, 'a-prouver')) {
    non(C, 'un seul état des factures de l\'exercice, nombres égaux à la liste', 'factures de l\'exercice contradictoires', 1); return;
  }
  if (nb(A_PROUVER)) ajouterN(FACTURES, nb(A_PROUVER));
}
/** codes des achats de décembre d'un journal LMNP : attente par motif, ou raison bloquante (non dits, contradictoires, factures non payées non dites) */
function limitesAchats(/** @type {any} */ j, /** @type {(vu: string, n: number) => void} */ ajouterN, /** @type {(champ: string, exige: string, vu: string, n: number) => void} */ non) {
  const rs = liste(champDe(j, 'raisons')), C = '.journal.raisons[].code';
  limitesFactures(j, ajouterN, non);
  const vus = rs.filter((x) => CODES_ACHATS.includes(champDe(x, 'code')));
  if (!vus.length) { non(C, 'achats de décembre dits', 'achats de décembre non dits', 1); return; }
  const k = vus.map((x) => champDe(x, 'code')), nb = (/** @type {any} */ x) => champDe(x, 'nombre'), bonNb = (/** @type {any} */ x) => Number.isSafeInteger(nb(x)) && nb(x) > 0;
  const contradiction = new Set(k).size !== k.length || (k.includes('achats-de-decembre-carte-lus') && k.length > 1) || (k.includes('achats-de-decembre-non-lus') && k.length > 1)
    || vus.some((x) => ['achats-de-decembre-a-prouver', 'achats-de-decembre-a-ecrire'].includes(champDe(x, 'code')) && !bonNb(x));
  if (contradiction) { non(C, 'un seul état des achats de décembre, nombre entier positif', 'achats de décembre contradictoires', 1); return; }
  const ap = vus.find((x) => champDe(x, 'code') === 'achats-de-decembre-a-prouver');
  if (!ap) return;
  const motifs = champDe(champDe(champDe(j, 'listes'), 'achats_decembre'), 'motifs'), es = objet(motifs) ? Object.entries(motifs) : null;
  if (!es || !es.every(([m, n]) => MOTIFS_ACHATS.includes(m) && Number.isSafeInteger(n) && n > 0) || es.reduce((t, [, n]) => t + /** @type {number} */ (n), 0) !== nb(ap)) { non(C, 'motifs des achats de décembre égaux au nombre dit', 'achats de décembre contradictoires', 1); return; }
  for (const m of MOTIFS_ACHATS) if (Object.hasOwn(motifs, m)) ajouterN(`${ACHATS} : ${LIB_MOTIFS[/** @type {keyof typeof LIB_MOTIFS} */ (m)]}`, motifs[m]);
}
const ENDROITS = Object.freeze(['dossiers lus', 'mails fouillés en entier', 'fenêtre close']);
const ATTENDU = 'papier attendu', PAP = ATTENDU, NON_VERIFIE = 'papier attendu, montant non vérifié sur la pièce (lu par OCR ou non lu), à confirmer';
/** ligne de banque « compte|relevé|rang », part de carte « #k » comprise : seule forme que le robot cherche */
const BANQUE = /^[^|#]{1,60}\|[0-9a-f]{64}\|\d{1,6}(#\d{1,4})?$/;
const REGLES = new Set(JUGE_PIECES.regles.map((/** @type {any} */ x) => x.id));
/** journaux : comptes et familles par entité ; prets : prêts déclarés ; courus : comptes des intérêts courus de fin d'année */
export const REGLAGES = Object.freeze({ journaux: req('../../config/journal-entites.json'), prets: req('../../config/classement.json').prets, courus: req('../../config/fin-lmnp.json').regularisation.comptes['1648'] });
/** rubriques de fin d'année écrites par journal-fin-annee.js : une rubrique qui manque peut cacher une dette ou une dotation */
const RUBRIQUES = ['dotations', 'interets-courus', 'sejours-a-recevoir', 'charges-d-avance', 'dettes-fournisseurs', 'sorties', 'produits-constates-avance', 'versements-en-transit', 'part-privee']; // lot b9-transit-avance-1 (2), lot a7-part-privee-1 (part-privee)
/** comptes transitoires ou d'attente (PCG, comptes 471 à 475), quel que soit le numéro des réglages : des à-nouveaux repris peuvent en porter un autre */
const ATTENTE = /^47[1-5]/, VIREMENT = /^58/, BANQUES = /^5(12|8)/, EMPRUNT = /^(164|1688)/;
/** valeur que la liste ne connaît pas : dite seulement si c'est un code écrit dans le code ; un texte rangé qui en a l'air (« nom-prenom ») n'est pas recopié */
const CODES = new Set([...ARRETS, ...RAISONS]), vuSur = (/** @type {string} */ vu) => { const x = /^hors liste \((.*)\)$/.exec(vu); return x && !CODES.has(x[1]) ? 'hors liste' : vu; };
const RANGS = ['général', 'journal', 'comparaison'];
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const liste = (/** @type {any} */ x) => (Array.isArray(x) ? x : []);
const champDe = (/** @type {any} */ x, /** @type {string} */ k) => (objet(x) && Object.hasOwn(x, k) ? x[k] : undefined);
const compteOk = (/** @type {any} */ c) => typeof c === 'string' && /^\d{3,}$/.test(c);
const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);
const jourOk = (/** @type {any} */ d) => { if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false; const t = new Date(`${d}T00:00:00Z`); return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d; };

/** réglages de l'entité, ou null si elle n'y est pas @param {string} E @param {any} R */
function reglagesDe(E, R) {
  const j = champDe(R, 'journaux'), c = E === 'LMNP' ? champDe(j, 'lmnp') : champDe(champDe(j, 'entites'), E);
  return E && objet(c) ? c : null;
}

/** compare deux listes de clés, une fois chacune : combien manquent, sont en trop, sont en double @param {string[]} vues @param {string[]} voulues */
function comparer(vues, voulues) {
  const v = new Set(vues), w = new Set(voulues);
  return { manquant: [...w].filter((x) => !v.has(x)).length, 'en trop': vues.filter((x) => !w.has(x)).length, 'en double': [...v].filter((x) => w.has(x)).reduce((t, x) => t + vues.filter((y) => y === x).length - 1, 0) };
}
const cle = (/** @type {any[]} */ ...x) => JSON.stringify(x.map((y) => (y === undefined ? null : y)));

/**
 * Lot lmnp-attente-en-face-1 : lignes d'attente dont l'autre ligne en face est rangée, location meublée seulement : clé compte|source de
 * chaque ligne d'un groupe lettré (lettrage-lmnp.js) du même compte, de deux sources différentes, chacune une seule fois au journal sur ce
 * compte et dans un seul groupe, somme nulle, vérifiée ici sur les écritures. Lettrage absent, en erreur ou illisible : aucune.
 * @param {any} lettrage @param {any[]} ecritures @returns {Set<string>}
 */
function enFaceRangee(lettrage, ecritures) {
  const ok = new Set();
  if (!objet(lettrage) || lettrage.erreur !== undefined) return ok;
  for (const c of liste(lettrage.comptes)) {
    if (!objet(c) || !compteOk(c.compte)) continue;
    /** @type {Map<string, number[]>} */ const par = new Map();
    for (const e of ecritures) for (const l of liste(champDe(e, 'lignes'))) if (champDe(l, 'compte') === c.compte) { const s = String(champDe(e, 'source')); par.set(s, [...(par.get(s) || []), Number.isSafeInteger(l.debit) && Number.isSafeInteger(l.credit) ? l.debit - l.credit : NaN]); }
    const groupes = liste(c.groupes).map((g) => liste(champDe(g, 'sources'))), vues = groupes.flat();
    for (const g of groupes) {
      const m = g.map((s) => par.get(s) || []);
      if (g.length === 2 && g.every((s) => typeof s === 'string') && g[0] !== g[1] && g.every((s) => vues.filter((y) => y === s).length === 1) && m.every((x) => x.length === 1) && m[0][0] + m[1][0] === 0) for (const s of g) ok.add(cle(c.compte, s));
    }
  }
  return ok;
}

/**
 * Lot attente-raisons-1 : raison d'une ligne d'attente non lettrée en paire (location meublée). Ordre : code, choix, recherche, papier.
 * « papier attendu » seulement si la recherche rangée (recherche-papier:<an>, contrôlée ; l'appelant passe celle de l'année) a fini : dossiers
 * lus, et pour toutes les lignes de recherche de la source rien dans un mail ; pièce absente : juge « aucune-piece », mails fouillés en entier,
 * fenêtre close ; montant non vérifié : pièce reliée par une règle du juge (les mails ne sont pas fouillés). Juges qui se contredisent : code.
 * Une recherche périmée ne peut que faire passer une ligne entre bloquante et en attente, jamais en prouvée.
 * @param {any} l ligne @param {string} s source de l'écriture @param {any} rech recherche contrôlée ou null
 * Lot attente-cherchee-1 : ligne cherchée à la main, sa cause seule, bilan recoupé (cherchees) : en attente, sans la recherche automatique.
 * @param {boolean} [cherchees] les lignes cherchées du journal se recoupent avec son bilan
 * @returns {{ vu: string, permanent?: true, montant?: number, cherchee?: true }} montant : seulement en attente
 */
function classerAttente(l, s, rech, cherchees = false) {
  const code = { vu: ATT.code, permanent: /** @type {true} */ (true) }, causes = champDe(l, 'causes'), d = champDe(l, 'debit'), c = champDe(l, 'credit');
  if (champDe(l, 'statut') !== 'a-prouver' || !Array.isArray(causes) || !causes.length) return code;
  const codes = causes.map((x) => champDe(x, 'code')), entier = (/** @type {any} */ n) => Number.isSafeInteger(n) && n >= 0;
  if (codes.some((x) => typeof x !== 'string' || !CAUSES.includes(x)) || !entier(d) || !entier(c) || (d > 0) === (c > 0)) return code;
  if (codes.some((x) => CODES_ATTENTE.code.includes(x))) return code;
  if (codes.some((x) => CODES_ATTENTE.cherche.includes(x))) { const vu = codes.length === 1 && cherchees && BANQUE.test(s) ? CHERCHE[/** @type {keyof typeof CHERCHE} */ (codes[0])][d > 0 ? 'debit' : 'credit'] : null; return vu ? { vu, montant: d + c, cherchee: true } : code; }
  // fiche, point 1 : source hors banque, deux causes papier mêlées et juges contradictoires vont en code avant tout choix
  const nature = codes.includes('nature-non-lue'), nonVerifie = codes.includes('montant-incertain');
  if (!BANQUE.test(s) || (nature && nonVerifie)) return code;
  const siennes = rech ? rech.lignes.filter((/** @type {any} */ x) => x.id === s || x.id.startsWith(`${s}#`)) : [];
  if ((nature || nonVerifie) && siennes.some((/** @type {any} */ x) => (nature ? REGLES.has(x.etat) : x.etat === 'aucune-piece'))) return code;
  if (codes.some((x) => CODES_ATTENTE.choix.includes(x))) return { vu: ATT.choix };
  const faite = !!rech && rech.dossiers === true && siennes.length > 0 && siennes.every((/** @type {any} */ x) => x.avec === 0
    && (nature ? x.etat === 'aucune-piece' && x.complet === true && x.close === true : REGLES.has(x.etat)));
  return faite ? { vu: nature ? PAP : NON_VERIFIE, montant: d + c } : { vu: ATT.recherche };
}

/**
 * Lot attente-cherchee-1 : les lignes cherchées à la main se recoupent-elles ? Toutes au compte d'attente réglé, une par source, et pour chaque
 * constat même nombre, même débit et même crédit que le bilan rangé (sans_justificatif.papiers_lus.cherchees). Un doute : aucune n'est levée.
 * @param {any} j @param {any} cfg @returns {boolean}
 */
function chercheesRecoupees(j, cfg) {
  const bilan = champDe(champDe(champDe(j, 'sans_justificatif'), 'papiers_lus'), 'cherchees'), constats = Object.entries(CHERCHE);
  if (!Array.isArray(bilan) || bilan.length !== constats.length) return false;
  const siennes = liste(j.ecritures).flatMap((e) => liste(champDe(e, 'lignes')).map((l) => ({ l, s: String(champDe(e, 'source')).replace(/#0$/, ''), codes: liste(champDe(l, 'causes')).map((x) => champDe(x, 'code')) }))).filter((x) => x.codes.some((c) => CODES_ATTENTE.cherche.includes(c)));
  if (!siennes.length || siennes.some(({ l }) => champDe(l, 'compte') !== cfg.attente) || new Set(siennes.map((x) => x.s)).size !== siennes.length) return false;
  return constats.every(([code, { constat }]) => {
    const b = bilan.filter((x) => champDe(x, 'constat') === constat), ls = siennes.filter((x) => x.codes.includes(code)), somme = (/** @type {string} */ k) => ls.reduce((t, { l }) => t + champDe(l, k), 0);
    return b.length === 1 && b[0].nombre === ls.length && b[0].debit === somme('debit') && b[0].credit === somme('credit');
  });
}

/** écritures : dates, compte d'attente, virements internes @param {any} j partie qui porte les écritures @param {string} racine @param {any} cfg @param {any} an @param {(champ: string, exige: string, vu: string, n: number, permanent?: boolean) => void} non @param {Set<string>} [enFace] location meublée : lignes d'attente lettrées en paire @param {{ rech: any, cherchees: boolean, ajouter: (vu: string, montant: number, n?: number, source?: string) => void } | null} [attenteLm] location meublée : raisons par cause (lot attente-raisons-1) */
function lignesEtDates(j, racine, cfg, an, non, enFace = new Set(), attenteLm = null) {
  const ecritures = liste(j.ecritures), dates = { absent: 0, illisible: 0, 'autre année': 0 };
  for (const e of ecritures) {
    const d = champDe(e, 'date');
    if (objet(e) && (d === undefined || d === null)) dates.absent++; else if (!jourOk(d)) dates.illisible++; else if (Number(d.slice(0, 4)) !== an) dates['autre année']++;
  }
  for (const [vu, n] of Object.entries(dates)) non(`${racine}.ecritures[].date`, 'un jour de l\'exercice', vu, n);

  const lignes = ecritures.flatMap((e) => liste(champDe(e, 'lignes'))), C = `${racine}.ecritures[].lignes[].compte`, B = `${racine}.balance.*`;
  const lisibles = lignes.filter((l) => compteOk(champDe(l, 'compte'))), vus = new Set(lisibles.map((l) => l.compte)), cles = objet(j.balance) ? Object.keys(j.balance) : [];
  non(C, 'un numéro de compte', 'illisible', lignes.length - lisibles.length);
  if (!compteOk(cfg.attente)) non('compte d\'attente', 'dit dans les réglages', 'attendu non fourni', 1);
  if (!compteOk(cfg.virement_interne)) non('compte de virement interne', 'dit dans les réglages', 'attendu non fourni', 1);

  // compte d'attente : une ligne n'est réglée que par l'opération qui lui répond, et aucune ligne du journal n'en range la référence ; ni un
  // solde nul, ni un montant égal, ni un statut ne la remplace
  const attente = (/** @type {string} */ c) => ATTENTE.test(c) || c === cfg.attente;
  // lot lmnp-attente-en-face-1 : seule exception, location meublée : ligne d'une paire lettrée du même compte, deux lignes, somme nulle
  const deLigne = ecritures.flatMap((e) => liste(champDe(e, 'lignes')).filter((l) => compteOk(champDe(l, 'compte'))).map((l) => ({ l, s: String(champDe(e, 'source')) })));
  const restantes = deLigne.filter(({ l, s }) => attente(l.compte) && !enFace.has(cle(l.compte, s))), E = 'aucune ligne au compte d\'attente';
  if (!attenteLm) non(C, E, ATT.code, restantes.length, true);
  else for (const { l, s } of restantes) { const k = classerAttente(l, s, attenteLm.rech, attenteLm.cherchees); if (k.montant !== undefined) attenteLm.ajouter(k.vu, k.montant, 1, k.vu === PAP ? s : undefined); else non(C, E, k.vu, 1, k.permanent); }
  non(B, 'aucun compte d\'attente', 'compte d\'attente sans ligne vue', cles.filter((c) => attente(c) && !vus.has(c)).length);

  // virements internes : dans chaque compte, chaque montant autant de fois au débit qu'au crédit
  const virement = (/** @type {string} */ c) => VIREMENT.test(c) || c === cfg.virement_interne, siennes = lisibles.filter((l) => virement(l.compte)), entier = (/** @type {any} */ n) => Number.isSafeInteger(n) && n >= 0;
  const bonnes = siennes.filter((l) => entier(l.debit) && entier(l.credit) && (l.debit > 0) !== (l.credit > 0)), restes = /** @type {Map<string, number>} */ (new Map());
  for (const l of bonnes) { const k = cle(l.compte, l.debit || l.credit); restes.set(k, (restes.get(k) || 0) + (l.debit ? 1 : -1)); }
  non(C, 'virement interne d\'un montant lisible', 'virement interne illisible', siennes.length - bonnes.length);
  non(C, 'virement interne prouvé', 'virement interne à prouver', siennes.filter((l) => l.statut !== 'prouve' && l.statut !== 'reliee' && l.statut !== REPRIS).length);
  non(C, 'chaque virement interne avec son autre côté, du même montant', 'virement interne sans son autre côté', [...restes.values()].reduce((t, n) => t + Math.abs(n), 0));
  non(B, 'aucun virement interne sans ligne', 'virement interne sans ligne vue', cles.filter((c) => virement(c) && !vus.has(c)).length);
  return new Set([...vus, ...cles]);
}

/**
 * Lot a-prouver-raisons-2 (location meublée) : « lignes-a-prouver » et « attente-non-soldee » (codes rangés par journal-lmnp.js) sont
 * retirées seulement si chaque ligne en cause est un papier attendu au sens de classerAttente (même juge, recherche finie), au débit, hors
 * paire lettrée, et que le journal se recoupe : chaque raison une seule fois ; lignes à prouver = jambes non prouvées (journal.js › prouvee)
 * dont la source n'est pas choisie (sans_justificatif, « X » = « X#0 », un choix = une jambe), en nombre égal au nombre rangé ; solde rangé
 * du compte d'attente réglé égal à la somme signée de ses lignes papier. Sinon rien n'est retiré ni ajouté. Les lignes levées hors compte
 * d'attente entrent dans en_attente (celles du compte d'attente y sont déjà, par lignesEtDates) ; jamais prouvées.
 * Lot attente-cherchee-1 : une ligne cherchée à la main (débit ou crédit) compte comme un papier attendu, même sans recherche automatique.
 * @param {any} j @param {any} cfg @param {any} rech recherche contrôlée ou null @param {Set<string>} enFace @param {boolean} cherchees
 * @param {(vu: string) => void} retirer @param {(vu: string, montant: number, n?: number, source?: string) => void} ajouter
 */
function leverPapiers(j, cfg, rech, enFace, cherchees, retirer, ajouter) {
  const ecritures = liste(j.ecritures);
  if (!(rech || cherchees) || !ecritures.every(objet)) return;
  /** @type {{ l: any, s: string }[]} */ const toutes = [];
  for (const e of ecritures) { const ls = liste(champDe(e, 'lignes')); if (!ls.every(objet)) return; for (const l of ls) toutes.push({ l, s: String(champDe(e, 'source')) }); }
  const rs = liste(champDe(j, 'raisons')), une = (/** @type {string} */ c) => rs.filter((x) => champDe(x, 'code') === c);
  // relecture du lot : une ligne de banque, de carte ou de virement interne non prouvée est une faute du moteur, jamais un papier
  const banque = new Set([...Object.values(objet(cfg.comptes) ? cfg.comptes : {}), cfg.carte, cfg.virement_interne]);
  const papier = (/** @type {{ l: any, s: string }} */ { l, s }) => {
    if (!compteOk(l.compte) || banque.has(l.compte) || VIREMENT.test(l.compte) || enFace.has(cle(l.compte, s))) return false;
    const k = classerAttente(l, s, rech, cherchees);
    return !!k.cherchee || (k.vu === PAP && l.debit > 0 && l.credit === 0);
  };
  // relecture du lot : deux lignes levées de la même source (même ligne de banque) ne sont jamais comptées deux fois : rien n'est levé
  const distinctes = (/** @type {{ s: string }[]} */ xs) => new Set(xs.map(({ s }) => s.replace(/#0$/, ''))).size === xs.length;
  const lap = une('lignes-a-prouver'), sj = champDe(j, 'sans_justificatif'), u = (/** @type {string} */ x) => x.replace(/#0$/, '');
  const choix = [...liste(champDe(sj, 'comptees')), ...liste(champDe(sj, 'non_comptees'))].map((x) => champDe(x, 'source'));
  if (lap.length === 1 && Number.isSafeInteger(lap[0].nombre) && lap[0].nombre > 0 && choix.every((x) => typeof x === 'string') && new Set(choix.map(u)).size === choix.length) {
    const nonProuvees = toutes.filter(({ l }) => !prouvee(l)), choisies = new Set(choix.map(u)), restes = nonProuvees.filter(({ s }) => !choisies.has(u(s)));
    if ([...choisies].every((c) => nonProuvees.filter(({ s }) => u(s) === c).length === 1) && restes.length === lap[0].nombre && restes.every(papier) && distinctes(restes)) {
      retirer('lignes-a-prouver');
      for (const x of restes) if (!(ATTENTE.test(x.l.compte) || x.l.compte === cfg.attente)) ajouter(PAP, x.l.debit, 1, x.s);
    }
  }
  const solde = champDe(champDe(champDe(j, 'balance'), cfg.attente), 'solde'), sur = toutes.filter(({ l, s }) => l.compte === cfg.attente && !enFace.has(cle(l.compte, s)));
  if (une('attente-non-soldee').length === 1 && compteOk(cfg.attente) && Number.isSafeInteger(solde) && sur.length && sur.every(papier) && distinctes(sur) && sur.reduce((t, { l }) => t + l.debit - l.credit, 0) === solde) retirer('attente-non-soldee');
}

/** forme demandée avant tout appel aux fonctions de l'étape 38 : listes, objets, comptes et montants lisibles @param {any} v */
function formeSociete(v) {
  const centimes = (/** @type {any} */ n) => Number.isSafeInteger(n) && n >= 0, tous = (/** @type {any} */ l, /** @type {(x: any) => boolean} */ f) => Array.isArray(l) && l.every((x) => objet(x) && f(x));
  return tous(champDe(v, 'ecritures'), (e) => tous(champDe(e, 'lignes'), (l) => compteOk(l.compte) && centimes(l.debit) && centimes(l.credit)))
    && tous(champDe(v, 'statuts'), (s) => champDe(s, 'comptes') === undefined || Array.isArray(s.comptes)) && tous(champDe(champDe(v, 'controles'), 'a_prouver'), () => true)
    && objet(champDe(v, 'balance')) && Object.values(v.balance).every(objet);
}

/**
 * Lot valider-societe-2 (société) : ce qui n'est « à prouver » que faute d'un papier nommé par la liste fermée de l'étape 38 va dans
 * en_attente et ne bloque plus, sans jamais devenir prouvé. Le jugement d'un papier est celui de liasse-etape38.js › jugerPapiers, sans
 * second calcul. Ici, en plus : le journal se recoupe (liste rangée = jambes douteuses), sinon rien n'est levé ; une jambe de banque, de carte
 * ou de virement interne n'est jamais un papier ; une pièce nommée ne cache pas une autre raison ; un compte cité sous son numéro du grand
 * livre l'est aussi ; une ligne de comparaison en écart reste bloquante.
 * @param {any} v journal @param {any} cfg réglages de la société @param {(champ: string, vu: string, n: number) => void} retirer
 * @param {(vu: string, montant: number | null, n: number) => void} ajouter montant nul : non mesuré
 */
function leverPapiersSociete(v, cfg, retirer, ajouter) {
  if (!formeSociete(v)) return;
  const reglage = (/** @type {string} */ k) => (objet(champDe(cfg, k)) ? cfg[k] : {}), AP = 'a-prouver';
  const jambes = v.ecritures.flatMap((/** @type {any} */ e) => e.lignes.filter(douteuse).map((/** @type {any} */ l) => ({ e, l, y: { num: e.num, source: e.source, compte: l.compte, montant: l.debit - l.credit, raison: l.raison } })));
  const cles = (/** @type {any[]} */ ys) => ys.map((y) => cle(y.num, y.source, y.compte, y.montant, y.raison)).sort().join('\n');
  if (cles(jambes.map((/** @type {any} */ x) => x.y)) !== cles(v.controles.a_prouver)) return;
  const J = jugerPapiers({ journal: v, comptes_a_prouver: reglage('comptes_a_prouver') });
  const dit = (/** @type {Set<string>} */ ids) => `${ATTENDU} : ${LIASSE_ATTENTE.papiers.filter((p) => ids.has(p.id)).map((p) => p.papier).join(' ; ')}`;
  const banques = new Set([...Object.values(reglage('comptes')), champDe(cfg.banque_cabinet, 'compte'), cfg.carte, cfg.virement_interne].map(String)), banque = (/** @type {string} */ c) => banques.has(c) || BANQUES.test(c);
  const seule = (/** @type {any} */ e) => v.ecritures.filter((/** @type {any} */ x) => String(x.source) === String(e.source)).length === 1;
  /** @type {Map<any, string>} */ const levees = new Map();
  for (const { e, l, y } of jambes) {
    if (l.statut !== AP || banque(l.compte) || (l.debit > 0) === (l.credit > 0)) continue;
    const r = J.jambe(y);
    if (r.bloque || (r.parCas && !(l.raison === RAISON_SANS_TIERS && seule(e) && champDe(e.pieceManque, 'compte') === l.compte))) continue;
    levees.set(l, dit(r.papiers));
  }
  // montants : une fois par écriture ; à-nouveaux : jambes sans lien entre elles, chacune comptée
  for (const e of v.ecritures) {
    const ls = e.lignes.filter((/** @type {any} */ l) => levees.has(l)), vus = [...new Set(ls.map((/** @type {any} */ l) => levees.get(l)))], somme = (/** @type {any[]} */ xs, /** @type {'debit' | 'credit'} */ k) => xs.reduce((t, l) => t + l[k], 0);
    for (const vu of vus) { const xs = ls.filter((/** @type {any} */ l) => levees.get(l) === vu), d = somme(xs, 'debit'), c = somme(xs, 'credit'); ajouter(vu, e.origine === 'ouverture' ? d + c : vus.length > 1 ? null : Math.max(d, c), xs.length); }
  }
  const aProuver = v.statuts.filter((/** @type {any} */ s) => s.statut !== 'prouve'), points = aProuver.filter((/** @type {any} */ s) => s.statut === AP && !J.point(s).bloque);
  for (const s of points) ajouter(dit(J.point(s).papiers), null, 1);
  const cites = new Set(aProuver.filter((/** @type {any} */ s) => !points.includes(s)).flatMap((/** @type {any} */ s) => liste(s.comptes).map(String)));
  const vers = Object.entries(reglage('correspondance')).map(([a, g]) => [a, String(g)]);
  /** le compte, son numéro du grand livre et les comptes de même correspondance @param {string} n */
  const memes = (n) => { const g = new Set([n, ...vers.filter(([a]) => a === n).map(([, x]) => x)]); return [...g, ...vers.filter(([, x]) => g.has(x)).map(([a]) => a)]; };
  const comptes = new Set(Object.entries(v.balance).filter(([n, b]) => b.statut === AP && !J.compte(n).bloque && !memes(n).some((x) => cites.has(x)) && jambes.every((/** @type {any} */ x) => x.l.compte !== n || levees.has(x.l))).map(([n]) => n));
  for (const n of comptes) if (typeof v.balance[n].raison === 'string' && v.balance[n].raison.trim()) ajouter(dit(J.juger(v.balance[n].raison, null, n).papiers), null, 1);
  // comparaison au cabinet : miroir du compte, jamais comptée une seconde fois
  const bon = (/** @type {any} */ s) => s === 'prouve' || s === REPRIS, compares = liste(champDe(v.comparaison, 'lignes')).filter(objet);
  const parent = (/** @type {any} */ x) => String(x).split('/')[0], statut = (/** @type {any} */ x) => champDe(champDe(v.balance, parent(x)), 'statut');
  const egales = compares.filter((c) => c.statut === AP && c.egal === true && !cites.has(String(c.gl)) && liste(c.appli).some((x) => comptes.has(parent(x))) && c.appli.every((/** @type {any} */ x) => comptes.has(parent(x)) || bon(statut(x))));
  const resultat = compares.filter((c) => /^[67]/.test(String(c.gl)));
  if (resultat.some((c) => egales.includes(c)) && resultat.every((c) => bon(c.statut) || egales.includes(c))) retirer('.comparaison.resultat_avant_is.statut', AP, 1);
  retirer('.comparaison.lignes[].statut', AP, egales.length); retirer('.balance.*.statut', AP, comptes.size); retirer('.statuts[].statut', AP, points.length); retirer('.ecritures[].lignes[].statut', AP, levees.size);
  if (jambes.length && levees.size === jambes.length) retirer('.controles.a_prouver', 'pas vide', 1);
  retirer('.ecritures[].lignes[].compte', ATT.code, [...levees.keys()].filter((l) => ATTENTE.test(l.compte) || l.compte === cfg.attente).length);
}

/**
 * Lot intermediaires-papier-1 (règle lmnp-gerant-solde-papier) : le compte de ce gérant est-il rapproché de ses comptes rendus ? Vrai
 * seulement si : une seule famille gérant de ce nom ; compte réglé pour ce seul intermédiaire et présent dans la balance ; 12 comptes rendus
 * lus dont les soldes se suivent ; solde imprimé de fin lu (le même que celui du reste) ; ouverture reprise (fait rangé par le journal des
 * gérants) ; virements rapprochés un pour un (sans récapitulatif) ou solde attendu des autres lots calculé ; solde attendu et solde entiers.
 * L'égalité elle-même est jugée à part (écart, non permanent). Ne refait aucun calcul : lit ce qui est rangé.
 * @param {any} r reste du compte @param {any} v journal rangé @param {any[]} parCompte comptes réglés des intermédiaires @returns {boolean}
 */
function gerantCompare(r, v, parCompte) {
  const fs = liste(champDe(v.gerants, 'familles')).filter((f) => objet(f) && f.famille === champDe(r, 'famille') && f.gerant === true);
  if (fs.length !== 1 || !objet(r)) return false;
  const f = fs[0], s = champDe(f, 'soldes'), bal = champDe(v.journal, 'balance'), ent = Number.isSafeInteger;
  if (!compteOk(r.compte) || parCompte.filter((c) => c === r.compte).length !== 1 || !objet(bal) || !Object.hasOwn(bal, r.compte)) return false;
  if (!objet(s) || s.mois !== 12 || s.controle !== 'egal' || !ent(s.fin) || r.imprime !== s.fin || f.ouverture_reprise !== true) return false;
  const lots = champDe(f, 'autres_lots'), vir = champDe(f, 'virements');
  const rapproches = lots !== undefined ? objet(lots) : objet(vir) && vir.absents_de_la_banque === 0 && vir.non_imprimes === 0;
  return rapproches && ent(f.attendu) && r.attendu === f.attendu && ent(r.solde) && typeof r.egal === 'boolean';
}

/** lot soldes-tiers-1 : mêmes conditions, l'ouverture étant réglée l'année d'avant selon le compte rendu (rien à reprendre) @param {any} r @param {any} v @param {any[]} parCompte */
function gerantRegleAvant(r, v, parCompte) {
  const fs = liste(champDe(v.gerants, 'familles')).filter((f) => objet(f) && f.famille === champDe(r, 'famille')), f = fs[0];
  if (fs.length !== 1 || f.ouverture_reglee_avant !== true || f.ouverture_reprise !== false || !objet(f.autres_lots)) return false;
  return gerantCompare(r, { ...v, gerants: { familles: [{ ...f, ouverture_reprise: true }] } }, parCompte);
}
/** lot restes-plateformes-1 : réserves d'une somme due « à prouver » qui ne sont que des papiers manquants, ou null @param {any} r @returns {string[] | null} */
function reservesPapier(r) {
  const c = champDe(r, 'du_codes');
  return Array.isArray(c) && c.length && new Set(c).size === c.length && c.every((x) => CODES_PAPIER.includes(x)) ? c : null;
}
/** écart entre le solde et la somme due, même nul, refait au centime par ses causes : leurs noms (aucune : liste vide), ou null @param {any} r reste @param {any} v journal rangé @returns {string[] | null} */
function ecartExplique(r, v) {
  const ent = Number.isSafeInteger, cs = champDe(r, 'ecart_causes'), nb = (/** @type {any} */ x, /** @type {string} */ k) => champDe(x, k);
  if (!Array.isArray(cs) || !ent(r.solde) || !ent(r.du) || r.solde - r.du !== r.ecart) return null;
  if (!cs.every((x) => CAUSES_ECART.includes(nb(x, 'cause')) && ent(nb(x, 'montant')) && x.montant !== 0 && ent(nb(x, 'nombre')) && x.nombre > 0) || new Set(cs.map((x) => x.cause)).size !== cs.length) return null;
  const de = (/** @type {string} */ c) => cs.find((x) => x.cause === c), avant = nuitsAvant(r.famille, [v.plateformes, v.autre_profil].flatMap((p) => liste(champDe(p, 'familles')).filter(objet))), com = de('commission-facture'), cr = de('credits-sans-versement');
  if (!avant || (de('nuits-avant') || { montant: 0 }).montant !== avant.montant) return null;
  if (com && (!String(r.famille).startsWith('booking') || Math.abs(com.montant) > com.nombre)) return null;
  if (cr ? cr.montant > 0 || !liste(r.du_codes).includes('credits-sans-versement') : liste(r.du_codes).includes('credits-sans-versement')) return null;
  return cs.reduce((t, x) => t + x.montant, 0) === r.ecart ? cs.map((x) => x.cause) : null;
}
/** compte d'une conciergerie refait depuis ses factures : { vu } en attente, { ecart } différent, null = pas comparable (règle lmnp-gerant-solde-papier)
 * @param {any} r @param {any} v @param {any[]} parCompte @returns {{ vu?: string, ecart?: boolean } | null} */
function conciergerieRefaite(r, v, parCompte) {
  const fs = liste(champDe(v.conciergerie, 'familles')).filter((f) => objet(f) && f.famille === champDe(r, 'famille')), bal = champDe(v.journal, 'balance'), ent = Number.isSafeInteger, f = fs[0];
  if (fs.length !== 1 || f.conciergerie !== true || !['complete', 'incomplete'].includes(f.etat) || !compteOk(r.compte) || parCompte.filter((c) => c === r.compte).length !== 1 || !objet(bal) || !Object.hasOwn(bal, r.compte) || !ent(r.solde) || champDe(bal[r.compte], 'solde') !== r.solde) return null;
  if (f.annuelle === true) return f.attendu === null && f.lignes === 1 && f.ecrites === 1 && f.ecartees === 0 && f.paiements === 0 && f.autres_mouvements === 0 && ent(f.ttc_ecrit) && f.ttc_ecrit > 0 ? (r.solde === -f.ttc_ecrit ? { vu: ANNUELLE } : { ecart: true }) : null;
  const ls = [f.paiements_sans_facture, f.factures_sans_paiement];
  if (!ent(f.attendu) || r.attendu !== f.attendu || !ls.every((l) => Array.isArray(l) && l.every((x) => ent(champDe(x, 'montant'))))) return null;
  const [p, s] = ls.map((l) => l.reduce((/** @type {number} */ t, /** @type {any} */ x) => t + x.montant, 0));
  return p - s !== f.attendu ? null : r.solde === f.attendu ? { vu: CONCIERGERIE } : { ecart: true };
}

/** ce qui n'existe que dans le journal de la location meublée @param {any} v @param {any} cfg @param {any} R @param {any} an @param {Set<string>} comptes @param {(champ: string, exige: string, vu: string, n: number, permanent?: boolean) => void} non @param {(vu: string, montant: number) => void} ajouter */
function locationMeublee(v, cfg, R, an, comptes, non, ajouter) {
  const ecarts = (/** @type {string} */ champ, /** @type {string} */ exige, /** @type {string[]} */ vues, /** @type {string[]} */ voulues) => { for (const [vu, n] of Object.entries(comparer(vues, voulues))) non(champ, exige, vu, n); };
  const cb = champDe(v.journal, 'controles_banque'), dates = liste(champDe(cb, 'soldes')).map((s) => champDe(s, 'date'));
  non('.journal.controles_banque.soldes[].date', 'dernier jour de l\'exercice', 'absent', dates.filter((d) => d === undefined || d === null).length);
  non('.journal.controles_banque.soldes[].date', 'dernier jour de l\'exercice', 'autre jour', dates.filter((d) => d !== undefined && d !== null && d !== `${an}-12-31`).length);
  const lus = new Set(liste(champDe(cb, 'releves')).filter((r) => ['juste', 'à cheval'].includes(champDe(r, 'etat'))).map((r) => champDe(r, 'compte')));
  non('.journal.controles_banque.releves[].compte', 'un relevé de l\'exercice au moins par compte suivi', 'compte suivi sans relevé de l\'exercice', Object.keys(objet(cfg.comptes) ? cfg.comptes : {}).filter((c) => !lus.has(c)).length);

  const inter = objet(cfg.intermediaires) ? cfg.intermediaires : {}, restes = liste(champDe(v.plateformes, 'restes')), famillesDe = (/** @type {any} */ p) => liste(champDe(p, 'familles')).map((f) => cle(champDe(f, 'famille')));
  if (!Object.keys(inter).length) non('comptes intermédiaires', 'dits dans les réglages', 'attendu non fourni', 1);
  ecarts('.plateformes.restes[].compte', 'chaque compte intermédiaire réglé, une fois, avec sa famille', restes.map((r) => cle(champDe(r, 'famille'), champDe(r, 'compte'))), Object.entries(inter).map(([f, c]) => cle(f, c)));
  ecarts('familles des intermédiaires', 'chaque intermédiaire réglé, une fois', [v.plateformes, v.gerants, v.conciergerie].flatMap(famillesDe), Object.keys(inter).map((f) => cle(f)));
  ecarts('.fin_annee.familles[].famille', 'chaque rubrique de fin d\'année, une fois', famillesDe(v.fin_annee), RUBRIQUES.map((f) => cle(f)));
  // plateforme : la somme due lue sur ses papiers égale le solde du compte ; autre intermédiaire : rien de rangé ne compare le solde au papier
  const estPlateforme = (/** @type {any} */ r) => JEUX_PLATEFORMES.includes(champDe(r, 'famille')), pf = restes.filter(estPlateforme);
  for (const r of pf) {
    const s = champDe(r, 'du_statut'), e = champDe(r, 'ecart'), papiers = s === 'a-prouver' ? reservesPapier(r) : null, causes = s === 'lue' || papiers ? ecartExplique(r, v) : null;
    if (papiers) papiers.forEach((c) => ajouter(DU(c), 0)); else if (s !== 'lue') non('.plateformes.restes[].du_statut', 'somme due lue sur les papiers de la plateforme', s === undefined ? 'absent' : s === 'a-prouver' || s === 'inconnue' ? s : 'hors liste', 1);
    if (causes && Number.isSafeInteger(e)) causes.forEach((c) => ajouter(ECART(c), 0));
    else if (e !== 0) non('.plateformes.restes[].ecart', 'vaut 0', e === undefined ? 'absent' : 'différent', 1);
    // écart nul : deux erreurs contraires peuvent s'annuler ; journal d'avant ce lot, sans causes : jugé comme avant
    else if (papiers || champDe(r, 'ecart_causes') !== undefined) non('.plateformes.restes[].ecart', 'causes connues qui refont l\'écart', 'écart nul par compensation, causes non expliquées', 1);
  }
  non('.plateformes.restes[].egal', 'jamais faux', 'false', pf.filter((r) => r.egal === false).length);
  // autre intermédiaire : seul un gérant rapproché de ses comptes rendus est comparé au papier (lot intermediaires-papier-1, règle
  // lmnp-gerant-solde-papier) ; conciergerie : refaite depuis ses factures, en attente (lot restes-plateformes-1) ; famille absente ou inconnue : rien
  const autres = restes.filter((r) => !estPlateforme(r)), parCompte = Object.values(inter);
  let pasCompare = 0;
  // solde imprimé rempli hors d'un gérant comparé : à trancher, comme la liste des champs le dit (config/forme-journaux.json)
  non('.plateformes.restes[].imprime', 'à trancher : bloque dès qu\'il est rempli, s\'il est présent', 'à trancher', restes.filter((r) => champDe(r, 'imprime') !== undefined && champDe(r, 'imprime') !== null && !(autres.includes(r) && (gerantCompare(r, v, parCompte) || gerantRegleAvant(r, v, parCompte)))).length);
  for (const r of autres) {
    const avant = gerantRegleAvant(r, v, parCompte), c = avant || gerantCompare(r, v, parCompte), k = c ? null : conciergerieRefaite(r, v, parCompte);
    if (k) { if (k.vu) ajouter(k.vu, 0); else non('.plateformes.restes[].egal', 'solde égal aux factures de la conciergerie', 'écart entre le solde du compte et les factures de la conciergerie', 1); } else if (!c) pasCompare++;
    else if (r.egal !== true || r.solde !== r.attendu) non('.plateformes.restes[].egal', 'solde égal au papier du gérant', 'écart entre le solde du compte et le papier du gérant', 1);
    else if (avant) ajouter(REGLE_AVANT, 0);
  }
  non('.plateformes.restes[].egal', 'solde comparé au papier de l\'intermédiaire', 'solde pas comparé au papier de l\'intermédiaire', pasCompare, true);

  const prets = liste(R.prets).filter((p) => objet(p) && typeof p.id === 'string' && Array.isArray(p.comptes)), courus = R.courus, comptesCourus = [champDe(courus, 'compte_od'), champDe(champDe(courus, 'compte_od_avant'), 'compte')].filter(compteOk);
  if (!prets.length || prets.length !== R.prets.length) { non('prêts réglés', 'dits dans les réglages', 'attendu non fourni', 1); return; }
  if (!comptesCourus.length) non('comptes des intérêts courus', 'dits dans les réglages', 'attendu non fourni', 1);
  const resumes = liste(champDe(v.journal, 'prets')), par = new Map(prets.map((p) => [p.id, p])), n = comparer(resumes.map((r) => cle(champDe(r, 'pret'))), prets.filter((p) => p.comptes.length).map((p) => cle(p.id)));
  non('.journal.prets[].pret', 'un résumé par prêt réglé avec un compte', 'manquant', n.manquant); non('.journal.prets[].pret', 'un résumé par prêt réglé avec un compte', 'en double', n['en double']);
  non('.journal.prets[].pret', 'un prêt réglé', 'en trop', resumes.filter((r) => !par.has(champDe(r, 'pret'))).length);
  const connus = resumes.filter((r) => par.has(champDe(r, 'pret'))), sans = connus.filter((r) => r.compte === undefined || r.compte === null);
  non('.journal.prets[].compte', 'le compte réglé du prêt', 'absent', sans.filter((r) => par.get(r.pret).comptes.length).length);
  non('.journal.prets[].compte', 'le compte réglé du prêt', 'autre compte que celui du prêt', connus.filter((r) => !sans.includes(r) && !par.get(r.pret).comptes.includes(r.compte)).length);
  const permis = new Set([...prets.flatMap((p) => [...p.comptes, p.compte_differes]), ...comptesCourus]);
  non('.journal.balance.*', 'chaque compte 164 ou 1688 à un prêt réglé ou aux intérêts courus', 'compte d\'emprunt sans prêt réglé', [...comptes].filter((c) => EMPRUNT.test(c) && !permis.has(c)).length);
}

/**
 * Ce journal rangé peut-il être validé ? Jamais une exception pour une valeur rangée ; une liste de champs mal formée lève.
 * @param {{ entite: string, an: number, jour: string, a_jour: boolean, journal: any, comparaison?: any, recherche?: any }} e
 *   entite : « LMNP » ou société ; jour : date du jour (AAAA-MM-JJ) ; a_jour : vrai seulement si l'appelant a vérifié jeux et versions du code ;
 *   journal : valeur rangée ; comparaison : celle au FEC du cabinet, LMNP seulement (une société la porte dans son journal) ; recherche :
 *   recherche-papier:<an> rangée, LMNP seulement (lot attente-raisons-1), comptée absente si son schéma est faux
 * @param {any} [R] REGLAGES @param {any} [formes] config/forme-journaux.json
 * @returns {{ validable: boolean, raisons: { ou: string, champ: string, exige: string, vu: string, nombre: number, permanent?: true }[], en_attente: { nombre: number, montant: number, par_raison: { vu: string, nombre: number, montant: number }[] }, pret: boolean }}
 *   permanent : aucun journal ne peut passer tant que le code ne range pas la preuve ; en_attente : lignes « papier attendu », jamais prouvées ;
 *   validable : aucune raison et rien en attente ; pret : aucune raison mais des lignes en attente (« prêt, avec N lignes en attente » : rien n'est validé)
 */
export function jugerJournal(e, R = REGLAGES, formes = LISTE) {
  const { entite, an, jour, a_jour, journal: v, comparaison, recherche } = /** @type {any} */ (e || {}), /** @type {Map<string, any>} */ m = new Map();
  /** @type {Map<string, { vu: string, nombre: number, montant: number }>} */ const enAttente = new Map();
  /** société : papiers nommés, mesurés ou non @type {Map<string, { vu: string, nombre: number, montant: number, mesure?: false }>} */ const nommes = new Map();
  /** @type {string[]} */ const papiers = [];
  const ajouter = (/** @type {string} */ vu, /** @type {number} */ montant, n = 1, /** @type {string | undefined} */ source = undefined) => { const x = enAttente.get(vu) || { vu, nombre: 0, montant: 0 }; x.nombre += n; x.montant += montant; enAttente.set(vu, x); if (source !== undefined) papiers.push(source); };
  const sortie = (/** @type {any[]} */ raisons) => {
    const par_raison = [PAP, NON_VERIFIE, ...DITS_CHERCHE, ...NON_MESURES].map((k) => enAttente.get(k)).filter((x) => !!x).map((x) => (NON_MESURES.includes(x.vu) ? { ...x, montant: 0, mesure: false } : { ...x })).concat([...nommes.keys()].sort(parTexte).map((k) => /** @type {any} */ (nommes.get(k)))), nombre = par_raison.reduce((t, x) => t + x.nombre, 0);
    // lot a-prouver-raisons-2 : chaque ligne « papier attendu » nommée par l'empreinte de ses lignes de recherche, jamais sa source (nom de la banque)
    const lignes = papiers.map((s) => ({ empreintes: rech.lignes.filter((/** @type {any} */ x) => x.id === s || x.id.startsWith(`${s}#`)).map((/** @type {any} */ x) => x.ligne).sort(parTexte), endroits: ENDROITS })).sort((a, b) => parTexte(a.empreintes[0], b.empreintes[0]));
    return { validable: !raisons.length && !nombre, raisons, en_attente: { nombre, montant: par_raison.reduce((t, x) => t + x.montant, 0), par_raison, ...(lignes.length ? { lignes } : {}) }, pret: !raisons.length && nombre > 0 };
  };
  const noter = (/** @type {string} */ ou, /** @type {string} */ champ, /** @type {string} */ exige, /** @type {string} */ vu, n = 1, permanent = false) => {
    if (!n) return;
    const k = cle(ou, champ, vu), x = m.get(k);
    if (x) x.nombre += n; else m.set(k, { ou, champ, exige, vu, nombre: n, ...(permanent ? { permanent: true } : {}) });
  };
  const E = typeof entite === 'string' ? entite.toUpperCase() : '', cfg = reglagesDe(E, R), lmnp = E === 'LMNP', rech = lmnp && controlerRecherche(recherche, JUGE_PIECES) ? recherche : null;
  if (!cfg) { noter('général', 'entité', 'dite dans les réglages', 'inconnue'); return sortie([...m.values()]); }
  if (a_jour !== true) noter('général', 'à jour', 'mêmes jeux et mêmes versions du code', a_jour === false ? 'périmé' : 'attendu non fourni');
  if (!Number.isInteger(an) || !jourOk(jour)) noter('général', 'exercice', 'fini : le jour est après le 31 décembre', 'attendu non fourni');
  else if (jour <= `${an}-12-31`) noter('général', 'exercice', 'fini : le jour est après le 31 décembre', 'pas fini');

  const attendu = { ...attenduDe(E, an, R.journaux), a_jour: true, calcul: champDe(v, 'calcul') };
  const forme = (/** @type {string} */ ou, /** @type {any} */ x, /** @type {string} */ nom, /** @type {any} */ a) => {
    const j = jugerForme(x, nom, a, formes);
    // solde des intermédiaires : jugé plus bas, plateforme par plateforme, plus strictement que la seule liste ; solde imprimé d'un gérant : jugé plus bas avec lui (lot intermediaires-papier-1)
    for (const b of j.bloquants) if (!(lmnp && (b.champ === '.plateformes.restes[].egal' || b.champ === '.plateformes.restes[].imprime'))) noter(ou, b.champ === 'journal' ? ou : b.champ, b.exige, vuSur(b.vu), b.nombre, b.permanent);
    for (const c of j.inconnus) noter(ou, c, 'champ connu de la liste', 'champ inconnu');
  };
  // société : les arrêtés de l'année sont toujours demandés ; l'entité qui ne les range pas le dit en une raison, pas en six champs absents
  const arretes = champDe(champDe(v, 'controles'), 'arretes'), total = champDe(arretes, 'total'), sansArretes = !lmnp && objet(v) && !attendu.arretes && !(Number.isSafeInteger(total) && total > 0);
  forme('journal', v, lmnp ? 'lmnp' : 'societe', sansArretes ? attendu : { ...attendu, arretes: true });
  if (sansArretes) noter('journal', '.controles.arretes', 'chaque relevé de l\'exercice contrôlé', 'relevés de l\'exercice non contrôlés un par un', 1, true);
  if (lmnp) forme('comparaison', comparaison, 'fec-lmnp', attendu);
  else if (comparaison !== undefined) noter('comparaison', 'comparaison', 'dans le journal de la société', 'inattendue');

  if (objet(v)) {
    const non = (/** @type {string} */ champ, /** @type {string} */ exige, /** @type {string} */ vu, /** @type {number} */ n, permanent = false) => noter('journal', champ, exige, vu, n, permanent);
    const racine = lmnp ? '.journal' : '', j = lmnp ? v.journal : v, suivis = objet(cfg.comptes) ? Object.entries(cfg.comptes) : [];
    if (objet(j)) {
      const enFace = lmnp ? enFaceRangee(v.lettrage, liste(j.ecritures)) : new Set(), cherchees = lmnp && chercheesRecoupees(j, cfg), comptes = lignesEtDates(j, racine, cfg, an, non, enFace, lmnp ? { rech, cherchees, ajouter } : null), S = lmnp ? '.journal.controles_banque.soldes' : '.controles.soldes_banque', soldes = liste(lmnp ? champDe(j.controles_banque, 'soldes') : champDe(j.controles, 'soldes_banque'));
      if (!suivis.length) non('comptes suivis', 'dits dans les réglages', 'attendu non fourni', 1);
      for (const [vu, n] of Object.entries(comparer(soldes.map((s) => cle(champDe(s, 'compte'), champDe(s, 'num'))), suivis.map(([c, num]) => cle(c, num))))) non(`${S}[].compte`, 'chaque compte suivi, une fois, avec son numéro', vu, n);
      if (!lmnp) leverPapiersSociete(v, cfg, (champ, vu, n) => { const k = cle('journal', champ, vu), x = m.get(k); if (x && n >= x.nombre) m.delete(k); else if (x) x.nombre -= n; },
        (vu, montant, n) => { const k = cle(vu, montant === null ? 1 : 0), x = nommes.get(k) || { vu, nombre: 0, montant: 0, ...(montant === null ? { mesure: /** @type {false} */ (false) } : {}) }; x.nombre += n; x.montant += montant || 0; nommes.set(k, x); });
      if (lmnp) locationMeublee(v, cfg, R, an, comptes, non, ajouter);
      if (lmnp) finAnneePapiers(v, non, ajouter);
      // lot hors-suivis-a-prouver-1 : la limite est en attente (jamais prouvée) ; ni elle ni l'ancien code : signal absent = bloque
      if (lmnp) { const rs = liste(champDe(j, 'raisons')).map((x) => champDe(x, 'code')); if (rs.includes(HORS_CODES.nouveau)) ajouter(HORS, 0); else if (!rs.includes(HORS_CODES.ancien)) non('.journal.raisons[].code', 'opérations hors comptes suivis dites (à prouver)', 'opérations hors comptes suivis non dites', 1); limitesAchats(j, (vu, n) => ajouter(vu, 0, n), non); leverPapiers(j, cfg, rech, enFace, cherchees, (vu) => { const k = cle('journal', '.journal.raisons[].code', vu), x = m.get(k); if (x && x.nombre === 1) m.delete(k); }, ajouter); }
    }
  }
  const rang = (/** @type {any} */ x) => (x.ou === 'général' ? (x.champ === 'à jour' ? 0 : 1) : x.champ === '.erreur' ? 2 : 2 + RANGS.indexOf(x.ou));
  const raisons = [...m.values()].sort((a, b) => rang(a) - rang(b) || RANGS.indexOf(a.ou) - RANGS.indexOf(b.ou) || parTexte(a.champ, b.champ) || parTexte(a.vu, b.vu));
  return sortie(raisons);
}
