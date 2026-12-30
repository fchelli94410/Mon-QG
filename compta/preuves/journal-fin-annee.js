// Lot A77c (action 77, 23/12/2026) : écritures de fin d'année du journal de la location meublée, pour l'entrée « od » de
// compta/preuves/journal-lmnp.js (même moteur commun). AUCUN montant n'est calculé ici : ils sont repris des modules qui les calculent
// (dotations-jours.js, interets-courus.js, sejours-a-recevoir.js, charges-avance.js, dettes-cloture.js), recoupés à leur total, puis écrits ou listés.
//  - une écriture est entière ou absente ; ce qui n'est pas écrit est dans « ecartees » avec sa raison, montant compté dans « ecarte » ;
//  - jamais plus prouvé que le résultat d'origine ; un résultat absent, en erreur ou d'un autre exercice n'est jamais lu comme zéro ;
//  - dette fournisseur (401, lot A77g) : charge d'après la pièce (compte-piece.js), règle lmnp-dette-facture-cloture ; soldée par son paiement ;
//  - « extournes » : écritures inverses au 1er janvier suivant des comptes « extourne » de la config, listées, jamais dans l'exercice ;
//  - ce que ce lot ne calcule pas est toujours dit (« non_calculees »).
// Cas : docs/lancements/LOT-A77c.json. Comptes : config/fin-lmnp.json › regularisation et config/plan-comptable-lmnp.json. Fonction pure.
import { createRequire } from 'node:module';
import { memeBien } from '../../api/_meme_bien.js';
import { compteDette, contextePieces } from './compte-piece.js';
import { compteLoyer } from './journal-plateformes.js';
import { CAUSES_418 } from './sejours-a-recevoir.js';

const req = createRequire(import.meta.url);
/** @type {any} */ const FIN = req('../../config/fin-lmnp.json'), REG = FIN.regularisation;
/** @type {any} */ const PLAN = req('../../config/plan-comptable-lmnp.json');
export const VERSION_FIN_ANNEE = 'journal-fin-annee-11'; // lot fin-annee-familles-1 : exports non cités contrôlés (11) ; lot attente-papiers-1 : famille « en attente de papiers » (10) ; lot causes-rangees-2 : causes des dotations à prouver (9) ; lot listes-fixes-1 : liste fixe vide, deux raisons toujours posées (8) ; lot b9-transit-avance-1 : produits constatés d'avance et versements en transit contrôlés, sans écriture (7) ; lot lmnp-date-piece-1 : date de pièce de la dette 401 (3) ; lot A77-b11 : jamais une dotation sans son immobilisation (4) ; lot A77-b12 : sorties de biens listées (5) ; lot sejour-compte-bien-1 : séjour au compte de son logement (6)

// lot listes-fixes-1 : plus aucun sujet non dit. Ceux de l'ancienne liste sont dits par leur famille ou une raison qui bloque (part-privee,
// gérants 411/487, dettes-ou-creances-ouvertes, echeances-de-pret-incompletes, produits-constates-avance) ou sont de l'exercice suivant ;
// les deux restants deviennent des raisons toujours posées (TOUJOURS), quel que soit l'état de la famille.
const NON_CALCULEES = /** @type {string[]} */ ([]);
/** famille → raison toujours posée, jamais levée par ce code : avances des locations directes (déclaration des séjours de l'année suivante
 *  payés avant la clôture, ou attestation de néant) ; factures non parvenues (date d'arrêté à choisir) */
const TOUJOURS = Object.freeze({ 'produits-constates-avance': 'avances-locations-directes-non-controlees', 'dettes-fournisseurs': 'factures-non-parvenues-408-non-calculees' });
/** lot attente-papiers-1 : liste fermée des papiers attendus (clé « <papier>:<clé de config> ») ; tout autre papier = raison de code */
export const PAPIERS = Object.freeze({ 'quote-part': 'pièce de la quote-part louée du bien (bail, surfaces, état descriptif de division)' });
const OU = ['onedrive', 'mails', 'base'], PAPIER_ILLISIBLE = 'papier attendu illisible';
const COMMISSION = PLAN.charges.regles.find((/** @type {any} */ x) => x.categorie === 'Commissions');
const SANS_COMPTE = 'compte de loyer du logement non trouvé : compte général gardé';
const TOTAL = 'total différent', DOUBLE = 'source en double';
// lot causes-rangees-2 : causes d'une dotation à prouver, posées depuis les codes du tableau (dotations-jours.js, avant enClair) et les textes fixes de ce fichier
const CODES_DOTATION = Object.freeze(/** @type {Record<string, string>} */ ({ 'mise-en-service-a-prouver': 'date-ou-duree-sans-source', 'duree-non-sourcee': 'date-ou-duree-sans-source' }));
/** compte d'immobilisation → compte de ses amortissements et bien du plan ; un terrain n'en a pas */
const AMORT = new Map(Object.values(PLAN.immobilisations).filter((c) => c && typeof c === 'object').flatMap((c) => Object.entries(c)).filter(([, /** @type {any} */ x]) => x && x.compte && x.amort).map(([bien, /** @type {any} */ x]) => [x.compte, { amort: x.amort, bien }]));

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const texte = (/** @type {any} */ x) => typeof x === 'string' && x.trim() !== '';
const centimes = (/** @type {any} */ x) => Number.isSafeInteger(x) && x >= 0;
const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);
const net = (/** @type {any} */ s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const enClair = (/** @type {any} */ codes, /** @type {any} */ mots) => (Array.isArray(codes) ? codes : []).map((c) => (Object.hasOwn(mots, String(c)) ? mots[c] : String(c)));
const jourReel = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const papierLu = (/** @type {any} */ p) => objet(p) && texte(p.cle) && Object.hasOwn(PAPIERS, p.papier) && p.cle.startsWith(`${p.papier}:`) && p.cle.length > p.papier.length + 1;
const papiersLus = (/** @type {any} */ x) => Array.isArray(x) && x.length > 0 && x.every(papierLu);
/** recherche finie : rangée pour ce papier, lieux de la liste fermée, résultat « introuvable », faite le jour de la dernière pièce rangée ou après
 *  (absente, mal formée ou plus ancienne = périmée ; jour des pièces avant l'exercice = périmé) @param {any} p @param {any} recherches @param {any} jourPieces @param {number} an */
const rechercheFinie = (p, recherches, jourPieces, an) => Array.isArray(recherches) && jourReel(jourPieces) && jourPieces >= `${an}-01-01` && recherches.some((/** @type {any} */ r) => objet(r) && r.cle === p.cle && r.papier === p.papier
  && Array.isArray(r.ou) && r.ou.length > 0 && r.ou.every((/** @type {any} */ o) => OU.includes(o)) && jourReel(r.le) && r.le >= jourPieces && r.resultat === 'introuvable');
const somme = (/** @type {any[]} */ xs, /** @type {(x: any) => number} */ f) => xs.reduce((s, x) => s + f(x), 0);

/**
 * famille à remplir : proposees = écritures valables, avant contrôle des sources en double ; recues = toutes les sources vues
 * @param {string} famille @returns {any}
 */
const nouvelle = (famille) => ({ famille, etat: 'complete', raisons: [], total: null, zeros: 0, proposees: [], ecartees: [], recues: [], non_comptes: [], papiers: [] });
/** @param {any} f @param {string} etat @param {string[]} raisons */
const fermer = (f, etat, raisons) => { f.etat = etat; f.raisons.push(...raisons); return f; };
const incomplet = (/** @type {any} */ f, /** @type {string} */ raison) => { f.etat = 'incomplete'; if (!f.raisons.includes(raison)) f.raisons.push(raison); };
/** raison ajoutée ; famille encore complète = incomplète, fermée (absente, refusée) = état gardé @param {any} f @param {string} raison */
const incompletOuDit = (f, raison) => { if (f.etat === 'complete' || f.etat === 'incomplete') incomplet(f, raison); else if (!f.raisons.includes(raison)) f.raisons.push(raison); };
const ecarter = (/** @type {any} */ f, /** @type {any} */ source, /** @type {any} */ montant, /** @type {string} */ raison) => { f.ecartees.push({ famille: f.famille, source: texte(source) ? source : '?', montant: centimes(montant) ? montant : null, raison }); };

/** résultat inutilisable : absent, en erreur, d'un autre exercice ; rend vrai si la famille est fermée @param {any} f @param {any} r @param {number} an */
function fermee(f, r, an) {
  if (!objet(r)) fermer(f, 'absente', ['résultat non fourni']);
  else if (r.erreur) fermer(f, 'absente', [`résultat en erreur : ${String(r.erreur).slice(0, 160)}`]);
  else if (r.an !== an) fermer(f, 'refusee', ['résultat d\'un autre exercice']);
  return f.etat !== 'complete';
}

/**
 * lot A77-b11 : raison d'écarter une dotation dont l'immobilisation n'est pas au journal, sinon null. imm : { achatsEcrits: Map cle → raison
 * (null = écrit), ouvertures: Set des comptes 21 à l'à-nouveau débiteur, ouverturesLues: boolean } ; absent = non fourni (tout écarté)
 * @param {any} l @param {number} an @param {any} imm
 */
function sansImmobilisation(l, an, imm) {
  if (!objet(imm) || !(imm.achatsEcrits instanceof Map) || !(imm.ouvertures instanceof Set)) return 'immobilisations du journal non fournies';
  const debut = texte(l.debut_retenu) ? l.debut_retenu : texte(l.debut) ? l.debut : null;
  if (texte(l.achat)) {
    if (!imm.achatsEcrits.has(l.achat)) return 'immobilisation absente du journal : achat de l\'exercice non lu';
    const r = imm.achatsEcrits.get(l.achat);
    return r === null ? null : `immobilisation absente du journal : ${r}`;
  }
  if (debut && debut >= `${an}-01-01`) return 'immobilisation absente du journal : achat de l\'exercice non relié';
  if (imm.ouverturesLues !== true) return 'immobilisation absente du journal : à-nouveaux absents';
  return imm.ouvertures.has(String(l.compte)) ? null : 'immobilisation absente du journal : à-nouveau absent pour ce compte';
}

/** dotations : une écriture par ligne du tableau, montant de dotations-jours.js @param {any} e */
function dotations({ an, dotations: r, biensQuotePart, acquisitionsLues, immobilisations }) {
  const f = nouvelle('dotations'), mots = FIN.dotations.raisons;
  if (fermee(f, r, an)) return f;
  if (!Array.isArray(r.raisons) || r.raisons.length) return fermer(f, 'absente', Array.isArray(r.raisons) ? enClair(r.raisons, mots) : ['raisons du tableau non lues']);
  if (!Array.isArray(r.lignes) || !r.lignes.every(objet) || !objet(r.sommes)) return fermer(f, 'refusee', ['tableau illisible']);
  const source = (/** @type {any} */ l) => (texte(l.numero) ? `dotation-${an}-${l.numero}` : '?'), lisible = (/** @type {any} */ l) => centimes(l.dotation);
  // total contrôlé sur les montants reçus ; une ligne sans montant (null) rend le total et la somme « à prouver » absents
  const de = (/** @type {string} */ s) => somme(r.lignes.filter((/** @type {any} */ l) => l.statut === s && lisible(l)), (l) => l.dotation), s = r.sommes;
  const manque = r.lignes.some((/** @type {any} */ l) => l.dotation === null), total = somme(r.lignes.filter(lisible), (l) => l.dotation);
  const juste = r.lignes.every((/** @type {any} */ l) => l.dotation === null || lisible(l)) && s.prouve === de('prouvee') && s.egal_cabinet === de('egal-cabinet')
    && (s.a_prouver === null ? manque : s.a_prouver === de('a-prouver')) && (manque ? s.total === null : s.total === total);
  if (!juste) { for (const l of r.lignes) ecarter(f, source(l), l.dotation, TOTAL); return fermer(f, 'refusee', [TOTAL]); }
  f.total = s.total;
  if (acquisitionsLues !== true || r.lignes.some((/** @type {any} */ l) => Array.isArray(l.raisons) && l.raisons.includes('acquisitions-absentes'))) incomplet(f, 'achats de l\'exercice non comparés au tableau');
  if (!Array.isArray(r.anomalies)) incomplet(f, 'anomalies du tableau non lues');
  else for (const c of [...new Set(r.anomalies.map((/** @type {any} */ a) => String(a && a.raison)))]) {
    const xs = r.anomalies.filter((/** @type {any} */ a) => String(a && a.raison) === c);
    incomplet(f, `${enClair([c], mots)[0]} : ${xs.length} (${xs.map((/** @type {any} */ a) => String((a && (a.numero ?? a.cle)) ?? '?')).sort(parTexte).join(', ')})`);
  }
  const quotes = Array.isArray(biensQuotePart) ? new Set(biensQuotePart.map(net)) : null;
  for (const l of r.lignes) {
    const src = source(l), rs = enClair(l.raisons, mots), dit = rs.join(' ; ');
    if (src !== '?') f.recues.push(src);
    if (l.dotation === null) { ecarter(f, src, null, dit || 'dotation sans montant'); continue; }
    if (l.dotation === 0) { f.zeros += 1; if (dit) ecarter(f, src, 0, dit); continue; }
    if (src === '?') { ecarter(f, src, l.dotation, 'numéro de ligne absent'); continue; }
    const plan = AMORT.get(l.compte);
    if (!plan) { ecarter(f, src, l.dotation, 'compte sans amortissement au plan comptable'); continue; }
    // lot A77-b11 : jamais de 28 sans son 21 au journal, ligne par ligne (achat de l'exercice écrit, sinon à-nouveau débiteur du même compte)
    const absente = sansImmobilisation(l, an, immobilisations);
    if (absente) { ecarter(f, src, l.dotation, absente); continue; }
    /** @type {string[]} */ const codes = Array.isArray(l.raisons) ? l.raisons.map((/** @type {any} */ c) => (typeof c === 'string' && Object.hasOwn(CODES_DOTATION, c) ? CODES_DOTATION[c] : 'cause-inconnue')) : [];
    const ajoute = (/** @type {string} */ t, /** @type {string} */ c) => { rs.push(t); codes.push(c); };
    if (!Array.isArray(l.raisons)) ajoute('raisons de la dotation non lues', 'controle-non-fait');
    if (l.statut === 'egal-cabinet') ajoute('base reprise du cabinet, non prouvée par ses pièces', 'reprise-cabinet');
    else if (l.statut !== 'prouvee' && !rs.length) ajoute('dotation à prouver selon son calcul', 'cause-inconnue');
    if (!quotes) ajoute('biens à quote-part non fournis', 'controle-non-fait');
    else if (!texte(l.bien)) ajoute('bien non lu : part privée possible', 'bien-non-lu');
    else {
      if (quotes.has(net(l.bien)) || quotes.has(net(plan.bien))) ajoute('part privée à répartir', 'part-privee');
      if (!memeBien(l.bien, plan.bien)) ajoute('bien de la ligne différent de celui de son compte', 'bien-non-lu');
    }
    const v = { statut: rs.length ? 'a-prouver' : 'prouve', raison: rs.join(' ; ') || null, ...(rs.length ? { causes: [...new Set(codes)].map((code) => ({ code, ref: src })) } : {}) };
    f.proposees.push({ montant: l.dotation, od: { journal: REG.journal_od, date: `${an}-12-31`, piece: `Tableau des amortissements, ligne ${l.numero}`, source: src, lib: `Dotation aux amortissements, ligne ${l.numero}`, statut: v.statut,
      lignes: [{ compte: PLAN.dotations.compte, debit: l.dotation, credit: 0, ...v }, { compte: plan.amort, debit: 0, credit: l.dotation, ...v }] } });
  }
  return f;
}

/** comptes et sens attendus d'une famille reprise, lus en config @param {string} c @param {number} an */
function attendus(c, an) {
  const d = REG.comptes[c], avant = d.compte_od_avant, bilan = avant && an < avant.exercice ? avant.compte : d.compte_od;
  // sens de chaque compte admis : « debit » ou « credit » ; commission facultative
  return d.compte_produit ? { bilan, obligatoires: { [bilan]: 'debit', [d.compte_produit]: 'credit' }, facultatifs: { [d.compte_commission]: 'debit' } }
    : { bilan, obligatoires: { [bilan]: 'credit', [REG.compte_interets]: 'debit' }, facultatifs: {} };
}

/** défaut d'une écriture reprise, sinon null @param {any} o @param {any} a @param {number} an */
function defaut(o, a, an) {
  if (!texte(o.source)) return 'source absente';
  if (o.journal !== REG.journal_od) return 'journal différent des opérations diverses';
  if (o.date !== `${an}-12-31`) return 'date différente du 31 décembre de l\'exercice';
  if (!Array.isArray(o.lignes) || !o.lignes.length || !o.lignes.every(objet)) return 'lignes illisibles';
  /** @type {Record<string, string>} */ const sens = { ...a.obligatoires, ...a.facultatifs };
  if (!o.lignes.every((/** @type {any} */ l) => centimes(l.debit) && centimes(l.credit))) return 'montant illisible ou négatif';
  const comptes = o.lignes.map((/** @type {any} */ l) => String(l.compte));
  if (!comptes.every((/** @type {string} */ c) => Object.hasOwn(sens, c))) return 'compte hors de la liste de cette écriture';
  if (new Set(comptes).size !== comptes.length || !Object.keys(a.obligatoires).every((c) => comptes.includes(c))) return 'compte manquant ou répété';
  if (!o.lignes.every((/** @type {any} */ l) => (sens[l.compte] === 'debit' ? l.debit > 0 && l.credit === 0 : l.credit > 0 && l.debit === 0))) return 'montant nul ou sens inversé';
  return somme(o.lignes, (l) => l.debit - l.credit) === 0 ? null : 'écriture déséquilibrée';
}

/**
 * éléments hors du total du module : prêts sans montant, intérêts différés encore dus, causes des séjours (toutes hors du total, versements en
 * transit compris). Les « causes » des intérêts sont des réserves sur des montants déjà écrits : jamais reprises ici
 * @param {any} r
 */
function oublis(r) {
  const l = (/** @type {any} */ x) => (Array.isArray(x) ? x.filter(objet) : []), entier = (/** @type {any} */ m) => (Number.isSafeInteger(m) ? m : null);
  const nom = (/** @type {any} */ x) => [x.plateforme, x.bien, ...(Array.isArray(x.codes) ? x.codes : [])].filter(texte).join(' ') || '?', prets = l(r.prets), connus = new Set(prets.map((x) => x.pret));
  const cle = (/** @type {any} */ x) => JSON.stringify([x.cle, x.raison, x.montant]);
  return [
    // lot attente-papiers-1 : un prêt qui n'attend qu'un papier nommé (bloque: false) ne bloque pas par lui-même
    ...prets.filter((x) => x.montant === null).map((x) => ({ cle: String(x.pret), montant: null, raison: texte(x.cause) ? x.cause : 'montant non calculé', incomplet: !(x.bloque === false && papiersLus(x.papiers)) })),
    ...prets.filter((x) => x.differes_dus_pret_entier).map((x) => ({ cle: String(x.pret), montant: entier(x.differes_dus_pret_entier), raison: 'intérêts différés encore dus (prêt entier), à ajouter à la dette', incomplet: true })),
    ...(Array.isArray(r.manquants) ? r.manquants : []).filter((/** @type {any} */ m) => !connus.has(m)).map((/** @type {any} */ m) => ({ cle: String(m), montant: null, raison: 'montant non calculé', incomplet: true })),
    ...(Array.isArray(r.sejours) ? l(r.causes) : []).map((x) => ({ cle: nom(x), montant: entier(x.montant), raison: texte(x.cause) ? x.cause : 'cause non dite', incomplet: x.incomplet !== false }))]
    .sort((a, b) => parTexte(cle(a), cle(b)));
}

/**
 * séjour à recevoir (lot sejour-compte-bien-1) : comptes du module → compte de loyer du logement et compte des commissions, comme les autres
 * séjours ; logement non trouvé = compte général gardé, « à prouver » avec sa raison. Séjour retrouvé par sa source exacte, une seule fois
 * @param {any} o écriture déjà contrôlée @param {any} r résultat du module @param {number} an @param {any} biensConnus @returns {{ comptes: Record<string, string>, raison: string | null }}
 */
function rangement(o, r, an, biensConnus) {
  const d = REG.comptes['418'], siens = (Array.isArray(r.sejours) ? r.sejours : []).filter((/** @type {any} */ s) => objet(s) && o.source === `regul-418-recevoir-${an}-${s.plateforme}-${s.code}`);
  const bien = siens.length === 1 && texte(siens[0].bien) ? siens[0].bien : null, loyer = bien && Array.isArray(biensConnus) ? compteLoyer(bien, biensConnus) : null;
  return { comptes: { [d.compte_commission]: String(COMMISSION.compte), ...(loyer ? { [d.compte_produit]: loyer } : {}) }, raison: loyer ? null : SANS_COMPTE };
}

/** écritures déjà faites par regularisation.js (intérêts courus, séjours) @param {string} nom @param {string} c @param {any} r @param {number} an @param {any} [biensConnus] */
function reprises(nom, c, r, an, biensConnus) {
  const f = nouvelle(nom);
  if (fermee(f, r, an)) return f;
  if (!Array.isArray(r.od) || !r.od.every(objet)) return fermer(f, 'refusee', ['écritures illisibles']);
  // montant reçu = ligne du compte de bilan, tout compte de sa famille, quel que soit son sens (le sens est jugé ensuite)
  const a = attendus(c, an), prefixes = /** @type {string[]} */ (REG.comptes[c].prefixes);
  const montant = (/** @type {any} */ o) => somme((Array.isArray(o.lignes) ? o.lignes : []).filter((/** @type {any} */ l) => objet(l) && prefixes.some((p) => String(l.compte).startsWith(p))), (l) => Math.max(centimes(l.debit) ? l.debit : 0, centimes(l.credit) ? l.credit : 0));
  if (r.od.length ? r.total_lu !== somme(r.od, montant) : r.total_lu !== null && r.total_lu !== 0) {
    for (const o of r.od) { const d = defaut(o, a, an); ecarter(f, o.source, montant(o), d ? `${TOTAL} ; ${d}` : TOTAL); }
    return fermer(f, 'refusee', [TOTAL]);
  }
  f.total = r.total_lu;
  // lot attente-papiers-1 : papiers attendus des prêts, un par clé ; une entrée mal formée = raison de code
  for (const x of (Array.isArray(r.prets) ? r.prets.filter(objet) : [])) {
    if (x.papiers === undefined) continue;
    if (!papiersLus(x.papiers)) { incomplet(f, PAPIER_ILLISIBLE); continue; }
    for (const p of x.papiers) if (!f.papiers.some((/** @type {any} */ y) => y.cle === p.cle)) f.papiers.push({ cle: p.cle, papier: p.papier });
  }
  const entier = r.complet === true && r.total_lu !== null;
  // total complet sauf les montants qui attendent un papier : jamais « prouvé » (entier reste faux), la famille dit ses papiers ensuite
  if (!entier && !(r.complet_hors_papiers === true && r.total_lu !== null && f.papiers.length > 0)) incomplet(f, 'total incomplet selon le module d\'origine');
  // ce que le module d'origine n'a pas pu compter : nommé ici, jamais dans « ecarte » (ce n'est pas dans le total)
  f.non_comptes.push(...oublis(r));
  if (f.non_comptes.some((/** @type {any} */ x) => x.incomplet)) incomplet(f, 'éléments non comptés par le module d\'origine');
  for (const o of r.od) {
    const d = defaut(o, a, an);
    if (texte(o.source)) f.recues.push(o.source);
    if (d) { ecarter(f, o.source, montant(o), d); continue; }
    const rang = c === '418' ? rangement(o, r, an, biensConnus) : { comptes: /** @type {Record<string, string>} */ ({}), raison: null };
    const prouve = !rang.raison && entier && r.statut === 'prouve' && (o.statut === undefined || o.statut === 'prouve') && o.lignes.every((/** @type {any} */ l) => l.statut === 'prouve' && !l.raison);
    const rs = [...new Set(enClair(o.lignes.map((/** @type {any} */ l) => l.raison).filter(texte), REG.raisons))];
    if (rang.raison) rs.push(rang.raison);
    const v = { statut: prouve ? 'prouve' : 'a-prouver', raison: prouve ? null : rs.join(' ; ') || 'montant à prouver selon le module d\'origine' };
    f.proposees.push({ montant: montant(o), regul: c, od: { journal: o.journal, date: o.date, piece: texte(o.piece) ? o.piece : o.source, source: o.source, lib: texte(o.lib) ? o.lib : REG.comptes[c].nom, statut: v.statut,
      lignes: o.lignes.map((/** @type {any} */ l) => ({ compte: rang.comptes[l.compte] || l.compte, debit: l.debit, credit: l.credit, ...v })) } });
  }
  return f;
}

/** charges payées d'avance : montant connu, compte de charge à diminuer jamais lu ; rien d'écrit, tout est listé @param {any} r @param {number} an */
function avances(r, an) {
  const f = nouvelle('charges-d-avance');
  if (fermee(f, r, an)) return f;
  if (![r.retenues, r.a_part].every((l) => Array.isArray(l) && l.every(objet))) return fermer(f, 'refusee', ['pièces illisibles']);
  incomplet(f, 'compte de charge des pièces non lu : aucune écriture');
  f.total = centimes(r.total) ? r.total : null;
  if (f.total !== null && f.total !== somme(r.retenues, (x) => (centimes(x.avance) ? x.avance : 0))) incomplet(f, TOTAL);
  if (objet(r.periode_absente) && r.periode_absente.nb) incomplet(f, `pièces sans période lue : ${r.periode_absente.nb}`);
  for (const x of r.retenues) ecarter(f, x.cle, x.avance, 'compte de charge de la pièce non lu');
  for (const x of r.a_part) ecarter(f, x.cle, null, (Array.isArray(x.raisons) ? x.raisons : []).map(String).join(' ; ') || 'pièce mise à part');
  return f;
}

/** lot A77-b12 : limites de la règle des sorties (config/fin-lmnp.json › sorties.regle), dites à chaque fois : la famille n'est jamais complète */
const LIMITES_SORTIES = 'sorties vues seulement par les factures reliées aux achats immobilisés et par les lignes du FEC et de la banque : bien jeté ou donné, facture passée en charge, vente sous libellé neutre, encaissée après le 31/12 ou hors des comptes suivis : non vus';
const DOTATION_SORTIE = 'dotation de l\'élément sorti peut-être non arrêtée à la date de sortie';
/** code de raison et son texte de config/fin-lmnp.json, sinon le code seul */
const raisonDe = (/** @type {any} */ cfg, /** @type {any} */ code) => (texte(code) && objet(cfg) && objet(cfg.raisons) && texte(cfg.raisons[code]) ? `${code} : ${cfg.raisons[code]}` : texte(code) ? code : 'raison illisible');
/** source inutilisable (absente, en erreur, autre exercice), sinon null */
const inutilisable = (/** @type {any} */ r, /** @type {string} */ nom, /** @type {number} */ an) => (!objet(r) ? `${nom} : résultat non fourni` : r.erreur ? `${nom} : résultat en erreur : ${String(r.erreur).slice(0, 160)}` : r.an !== an ? `${nom} : résultat d'un autre exercice` : null);
/** date de l'exercice ou non, dite en plus de la raison */
const horsExercice = (/** @type {any} */ d, /** @type {number} */ an) => (texte(d) && /^\d{4}-\d{2}-\d{2}$/.test(d) ? (d.startsWith(`${an}-`) ? '' : ' ; datée hors de l\'exercice') : ' ; sans date lisible');

/**
 * lot A77-b12 (étape 77, b12 ; étape 58) : sorties de biens. Aucune écriture : l'ancienne valeur (brute et cumul d'amortissement) d'un élément sorti
 * n'est jamais lue dans les données de l'exercice (PCG art. 511-2) ; chaque sortie (fin_lmnp.sorties) et chaque ligne de sortie des cessions (fin_lmnp.cessions.sorties)
 * est écartée, montant null, avec sa raison ; la famille n'est jamais complète (limites de la règle). Chaque source est jugée à part.
 * @param {any} e
 */
function sorties({ an, sorties: s, cessions: c }) {
  const f = nouvelle('sorties');
  try {
    incomplet(f, LIMITES_SORTIES); incomplet(f, DOTATION_SORTIE);
    const vues = new Set(), double = (/** @type {any} */ x, /** @type {string} */ src) => { const k = JSON.stringify(x); if (!vues.has(k)) { vues.add(k); return false; } incomplet(f, `source en double : ${src}`); return true; };
    const es = inutilisable(s, 'sorties', an), ec = inutilisable(c, 'cessions', an);
    if (es) incomplet(f, es);
    else {
      if (!Array.isArray(s.sorties)) incomplet(f, 'sorties : liste illisible');
      else for (const x of s.sorties) {
        if (!objet(x)) { incomplet(f, 'sorties : élément illisible'); continue; }
        const src = texte(x.achat) || texte(x.piece) ? `sortie-${an}-${texte(x.achat) ? x.achat : '?'}-${texte(x.piece) ? x.piece : '?'}` : '?';
        if (src !== '?' && double(['sortie', x], src)) continue;
        const v = x.ancienne_valeur, complete = objet(v) && texte(v.compte) && centimes(v.montant) && centimes(v.amortissements);
        const pourquoi = v !== null && v !== undefined ? (complete ? 'écriture de sortie non codée' : 'ancienne valeur sans compte ni amortissements lus')
          : x.raison === 'ancienne-valeur-non-identifiee' ? 'ancienne valeur non identifiée' : raisonDe(FIN.sorties, x.raison);
        ecarter(f, src, null, `sortie de bien : ${pourquoi}, aucune écriture${horsExercice(x.date, an)}`);
      }
      if (!Array.isArray(s.non_juges)) incomplet(f, 'sorties : achats non jugés illisibles');
      else {
        /** @type {Map<string, number>} */ const n = new Map();
        for (const x of s.non_juges) { const k = objet(x) ? (x.raison === 'facture-non-reliee' ? 'achats sans facture lue' : `achats, ${raisonDe(FIN.sorties, x.raison)}`) : 'achats non jugés illisibles'; n.set(k, (n.get(k) || 0) + 1); }
        for (const [k, nb] of [...n].sort((a, b) => parTexte(a[0], b[0]))) incomplet(f, `${k} : sortie non jugée : ${nb}`);
      }
    }
    if (ec) incomplet(f, ec);
    else {
      if (c.statut !== 'aucune-cession') incomplet(f, `cessions : ${texte(c.statut) ? c.statut : 'statut illisible'}`);
      if (!Array.isArray(c.raisons)) incomplet(f, 'cessions : raisons illisibles');
      else for (const r of c.raisons) incomplet(f, `cessions : ${raisonDe(FIN.cessions, r)}`);
      if (!Array.isArray(c.sorties)) incomplet(f, 'cessions : lignes de sortie illisibles');
      else for (const x of c.sorties) {
        if (!objet(x)) { incomplet(f, 'cessions : ligne de sortie illisible'); continue; }
        const src = texte(x.cle) ? `cession-${an}-${x.cle}` : '?';
        if (src !== '?' && double(['cession', x], src)) continue;
        ecarter(f, src, null, `ligne de sortie de l'exercice : ${raisonDe(FIN.cessions, x.raison)}, aucune écriture${horsExercice(x.date, an)}`);
      }
    }
    if (es && ec) fermer(f, [s, c].some((r) => objet(r) && !r.erreur && r.an !== an) ? 'refusee' : 'absente', []);
  } catch { fermer(f, 'refusee', ['sorties illisibles']); }
  return f;
}

/** factures de l'exercice payées après la clôture (dettes-cloture.js) : charge de la pièce contre 401 @param {any} e */
function dettesFournisseurs({ an, dettes: r, pieces, biensConnus, comptesPieces, piecesReliees, biensQuotePart }) {
  const f = nouvelle('dettes-fournisseurs'), compte = REG.comptes['401'].compte_od, fin = `${an}-12-31`;
  if (fermee(f, r, an)) return f;
  if (![r.dettes, r.comptes, r.a_part, r.annee_suivante].every((l) => Array.isArray(l) && l.every(objet)) || !objet(r.anterieures)) return fermer(f, 'refusee', ['dettes illisibles']);
  const source = (/** @type {any} */ d) => (texte(d.cle) ? `dette-${an}-${d.cle}` : '?'), lignes401 = r.comptes.filter((/** @type {any} */ c) => c.compte === '401');
  const calcul = lignes401.length === 1 ? lignes401[0].calcul : undefined, recu = somme(r.dettes.filter((/** @type {any} */ d) => d.compte === '401'), (d) => (centimes(d.montant) ? d.montant : 0));
  for (const x of r.a_part) f.non_comptes.push({ cle: texte(x.cle) ? x.cle : '?', montant: centimes(x.montant) ? x.montant : null, raison: (Array.isArray(x.raisons) ? x.raisons : []).map(String).join(' ; ') || 'pièce mise à part', incomplet: true });
  incomplet(f, 'total provisoire : d\'autres dettes peuvent manquer');
  if (r.a_part.length) incomplet(f, `factures mises à part : ${r.a_part.length}`);
  if (r.annee_suivante.length) incomplet(f, `factures de l'année suivante qui citent l'exercice : ${r.annee_suivante.length}`);
  if (r.anterieures.nb) incomplet(f, `factures plus anciennes sans paiement relié : ${r.anterieures.nb}`);
  if (calcul !== null && calcul !== recu) { for (const d of r.dettes) ecarter(f, source(d), d.montant, TOTAL); return fermer(f, 'refusee', [TOTAL]); }
  f.total = calcul;
  if (calcul === null) { incomplet(f, 'total non calculé : une source n\'est pas lue'); for (const d of r.dettes) ecarter(f, source(d), d.montant, 'total non calculé'); return f; }
  const quotes = Array.isArray(biensQuotePart) ? new Set(biensQuotePart.map(net)) : null, reliees = Array.isArray(piecesReliees) ? new Set(piecesReliees.map(String)) : null;
  const x = objet(comptesPieces) && Array.isArray(comptesPieces.couples) ? contextePieces({ an, cfg: comptesPieces, pieces, biensConnus, quotes, credits: [] }) : null;
  for (const d of r.dettes) {
    const src = source(d), paye = objet(d.paiement) ? String(d.paiement.date) : '';
    if (src !== '?') f.recues.push(src);
    const refus = src === '?' ? 'clé de la pièce absente' : d.compte !== '401' ? 'dette d\'un autre compte que le 401' : d.statut !== 'prouvee-par-le-paiement' ? 'dette non prouvée par son paiement'
      : !String(d.date).startsWith(`${an}-`) ? 'facture d\'un autre exercice' : !/^\d{4}-\d{2}-\d{2}$/.test(paye) || paye <= fin ? 'paiement absent ou avant la clôture' : !centimes(d.montant) || !d.montant ? 'montant illisible ou nul'
        : !reliees ? 'pièces reliées du classement non fournies' : reliees.has(String(d.cle)) ? 'pièce déjà reliée à un paiement de l\'exercice' : !x ? 'comptes des pièces non fournis' : null;
    const j = refus || !x ? { raison: String(refus) } : compteDette(d.cle, d.montant, x);
    if (j.compte === undefined) { ecarter(f, src, d.montant, String(j.raison)); continue; }
    const v = { statut: 'a-prouver', raison: ['compte choisi sur la pièce', ...j.reserves].join(' ; ') };
    f.proposees.push({ montant: d.montant, regul: '401', od: { journal: REG.journal_od, date: fin, piece: String(d.cle), pieceDate: String(d.date), source: src, lib: `Facture à payer : ${String(d.vendeur || '').slice(0, 100)}`, statut: v.statut,
      lignes: [{ compte: j.compte, debit: d.montant, credit: 0, ...v }, { compte, debit: 0, credit: d.montant, ...v }] } });
  }
  return f;
}

/**
 * lot b9-transit-avance-1 : produits constatés d'avance des plateformes (487/4191) et versements de l'exercice en transit au 31/12, contrôlés
 * sans écriture à partir de sejours-a-recevoir.js (b9). Jamais complètes tant que les exports que les séjours ne citent pas ne sont pas
 * contrôlés (exports-non-cites-non-lus, levée par b9.exports, lot fin-annee-familles-1) ; toute cause du 418 hors de sa liste fermée (CAUSES_418), ou sans code, les rend aussi incomplètes.
 * @param {any} r résultat de sejoursARecevoir @param {number} an @returns {any[]}
 */
function controlesPlateformes(r, an) {
  const fs = [nouvelle('produits-constates-avance'), nouvelle('versements-en-transit')];
  for (const f of fs) if (!fermee(f, r, an) && !objet(r.b9)) fermer(f, 'absente', ['contrôle des avances et du transit absent (calcul d\'avant ce lot)']);
  if (fs[0].etat === 'complete' && !['avances', 'transit', 'limites'].every((k) => Array.isArray(r.b9[k]))) for (const f of fs) fermer(f, 'refusee', ['contrôle des avances et du transit illisible']);
  if (fs[0].etat !== 'complete') return fs;
  const b9 = r.b9, causes = (Array.isArray(r.causes) ? r.causes : []).map((/** @type {any} */ c) => (objet(c) && texte(c.code) ? c.code : 'cause-sans-code')).filter((/** @type {string} */ c) => !CAUSES_418.includes(c));
  const codes = (/** @type {any} */ l) => (Array.isArray(l) ? l : []).map((/** @type {any} */ x) => (objet(x) ? x.code : 'ligne-illisible')).filter((/** @type {any} */ c) => c !== null).map((/** @type {any} */ c) => (texte(c) ? c : 'ligne-illisible'));
  // lot fin-annee-familles-1 : levée seulement si tous les documents des jeux d'export sont lus et cités (b9.exports de sejours-a-recevoir.js)
  const ex = b9.exports, exOk = objet(ex) && ex.lu === true && Array.isArray(ex.non_cites) && ex.non_cites.length === 0;
  const communes = [...(exOk ? [] : ['exports-non-cites-non-lus']), ...causes, ...codes(b9.limites)];
  for (const c of [...communes, ...codes(b9.avances)]) incomplet(fs[0], c);
  for (const c of [...communes, ...codes(b9.transit)]) incomplet(fs[1], c);
  // chaque ligne nommée avec son montant, comme les causes du 418 (sans écriture : montant à prouver)
  const nom = (/** @type {any} */ x) => [x.plateforme, x.bien, ...(Array.isArray(x.codes) ? x.codes : [])].filter(texte).join(' ') || '?';
  const lignes = (/** @type {any} */ l) => (Array.isArray(l) ? l : []).filter(objet)
    .map((/** @type {any} */ x) => ({ cle: nom(x), montant: Number.isSafeInteger(x.montant) ? x.montant : null, raison: x.code === null && x.statut === 'prouve' ? 'prouve-banque-suivante' : texte(x.code) ? x.code : 'ligne-illisible', incomplet: !(x.code === null && x.statut === 'prouve') }))
    .sort((/** @type {any} */ a, /** @type {any} */ b) => parTexte(JSON.stringify([a.cle, a.raison, a.montant]), JSON.stringify([b.cle, b.raison, b.montant])));
  const limites = (Array.isArray(b9.limites) ? b9.limites : []).filter(objet).map((/** @type {any} */ x) => ({ ...x, codes: [] }));
  const nonCites = (objet(ex) && Array.isArray(ex.non_cites) ? ex.non_cites : []).map((/** @type {any} */ x) => ({ cle: objet(x) ? `${x.type} ${x.doc}` : '?', montant: null, raison: 'export-non-cite', incomplet: true }));
  fs[0].non_comptes = [...lignes([...b9.avances, ...limites]), ...nonCites]; fs[1].non_comptes = [...lignes([...b9.transit, ...limites]), ...nonCites];
  return fs;
}

/** écriture inverse au 1er janvier suivant : mêmes comptes, statut et raison de l'origine @param {any} o @param {number} an */
const extourne = (o, an) => ({ ...o, date: `${an + 1}-01-01`, source: `extourne-${o.source}`, lib: `Extourne : ${o.lib}`, lignes: o.lignes.map((/** @type {any} */ l) => ({ ...l, debit: l.credit, credit: l.debit })) });

/** @param {any} e */
function assembler(e) {
  if (!e || !Number.isInteger(e.an)) throw new Error('exercice illisible');
  const { an } = e;
  const fs = [dotations(e), reprises('interets-courus', '1648', e.interetsCourus, an), reprises('sejours-a-recevoir', '418', e.sejours, an, e.biensConnus), avances(e.chargesAvance, an), dettesFournisseurs(e), sorties(e), ...controlesPlateformes(e.sejours, an)];
  for (const f of fs) if (Object.hasOwn(TOUJOURS, f.famille)) { const r = TOUJOURS[/** @type {keyof typeof TOUJOURS} */ (f.famille)]; if (f.etat === 'complete') incomplet(f, r); else if (!f.raisons.includes(r)) f.raisons.push(r); }
  /** @type {Map<string, number>} */ const vues = new Map();
  for (const s of fs.flatMap((f) => f.recues)) vues.set(s, (vues.get(s) || 0) + 1);
  /** @type {any[]} */ const od = [], extournes = [];
  const familles = fs.map((f) => {
    let ecrit = 0;
    for (const { montant, regul, od: o } of f.proposees) {
      if (/** @type {number} */ (vues.get(o.source)) > 1) ecarter(f, o.source, montant, DOUBLE);
      else { od.push(o); ecrit += montant; if (regul && REG.comptes[regul].extourne === true) extournes.push(extourne(o, an)); }
    }
    if (f.etat === 'complete' && f.ecartees.length) incomplet(f, 'écritures écartées');
    // lot attente-papiers-1 : « en attente de papiers » seulement sur une famille encore complète dont chaque papier a sa recherche finie ;
    // sinon la recherche est à faire (bloque) ; une famille déjà bloquée dit aussi ses papiers
    const papiers = (f.papiers || []).map((/** @type {any} */ p) => ({ ...p, recherche: rechercheFinie(p, e.recherchesPapiers, e.jourPieces, an) ? 'finie' : 'a-faire' }));
    const aFaire = papiers.filter((/** @type {any} */ p) => p.recherche === 'a-faire').length;
    if (papiers.length && f.etat === 'complete' && !aFaire) fermer(f, 'en-attente-papiers', [`en attente de papiers : ${papiers.length}`]);
    else if (aFaire) incompletOuDit(f, `recherche du papier à faire : ${aFaire}`);
    else if (papiers.length) f.raisons.push(`en attente de papiers : ${papiers.length}`);
    return { famille: f.famille, etat: f.etat, raisons: f.raisons.sort(parTexte), total: f.total, ecrit, ecarte: somme(f.ecartees, (x) => x.montant || 0), zeros: f.zeros, non_comptes: f.non_comptes, papiers };
  });
  const cle = (/** @type {any} */ x) => JSON.stringify([x.famille, x.source, x.raison, x.montant]);
  return { version: VERSION_FIN_ANNEE, an, od: od.sort((a, b) => parTexte(a.source, b.source)), extournes: extournes.sort((a, b) => parTexte(a.source, b.source)), familles, ecartees: fs.flatMap((f) => f.ecartees).sort((a, b) => parTexte(cle(a), cle(b))), non_calculees: [...NON_CALCULEES] };
}

/**
 * Écritures de fin d'année à passer à journalLmnp({ od }), ou { erreur, od: [] } : jamais une exception.
 * @param {{ an: number, dotations?: any, interetsCourus?: any, sejours?: any, chargesAvance?: any, biensQuotePart?: string[] | null, acquisitionsLues?: boolean,
 *   dettes?: any, sorties?: any, cessions?: any, pieces?: any[] | null, biensConnus?: any[] | null, comptesPieces?: any, piecesReliees?: string[] | null, immobilisations?: any,
 *   recherchesPapiers?: any[] | null, jourPieces?: string | null }} e
 *   recherchesPapiers, jourPieces (lot attente-papiers-1) : recherches rangées des papiers attendus { cle, papier, ou, le, resultat } et jour de la dernière pièce rangée de l'exercice ; absents = recherche à faire
 *   immobilisations (lot A77-b11) : { achatsEcrits: Map cle d'achat → null (écrit au journal) ou raison, ouvertures: Set des comptes 21 débiteurs à l'à-nouveau, ouverturesLues } ;
 *   absent = chaque dotation écartée (jamais un 28 sans son 21)
 *   dotations, sejours, chargesAvance : base-liasse › fin_lmnp (dotations, sejours_a_recevoir, charges_avance) ; interetsCourus : base-liasse ›
 *   interets_courus ; biensQuotePart : tous les biens à quote-part non prouvée (id, nom, nom court), avec ceux de quotesParts sans taux de config/classement.json ; acquisitionsLues : true seulement si les achats de l'exercice ont été comparés au tableau ;
 *   dettes : fin_lmnp.dettes_cloture ; pieces : pièces des dettes (piecesDeLAnnee) ; biensConnus : config/lmnp.json ; comptesPieces : config
 *   journal-entites › lmnp.comptes_pieces ; piecesReliees : clés des pièces déjà reliées à une ligne de banque de l'exercice (absentes = aucune dette écrite)
 * @returns {any}
 */
export function ecrituresFinAnnee(e) {
  try { return assembler(e); } catch (x) { return { version: VERSION_FIN_ANNEE, erreur: String((x && /** @type {any} */ (x).message) || x), od: [] }; }
}
