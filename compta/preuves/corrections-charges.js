// Lot corrections-charges-2 (24/12/2026, reprise de corrections-charges-1, étape 64b, morceau a) : écriture proposée pour chaque écart prouvé d'un exercice clos qui est une charge comptée
// en trop : cas 1, 2 et 4 du choix « correction-erreur-comptable » (config/decisions-compta.json). Fonctions pures, montants en centimes, rien n'est
// passé ni enregistré. Cas réels, pannes et méthode : docs/lancements/LOT-corrections-charges-2.json.
// Cas 1 et 2 : une pièce payée au total (exercice clos + exercice de correction) plus que sa juste dépense n'est pas une erreur d'écriture mais
// une créance sur le fournisseur : aucune écriture au 108. Un des deux paiements pas lu : écriture permise par le choix, marquée « double-paiement-pas-verifie ».
// Une correction déjà passée dans l'exercice clos n'est jamais cherchée par son montant : le programme dresse la liste de TOUS les mouvements du FEC qui
// peuvent en être une (aLire) et exige que les faits les aient tous lus. Un seul oublié = aucune écriture.
// Dans les faits, null = pas lu ; 0, false et [] = lu, il n'y en a pas. Zéro cas ou un doute = aucune écriture, avec la raison.
import { lireListe, classeDe } from './ecarts-constates.js';
import { lireLigneFec } from './ligne-fec.js';

export const VERSION_FAITS = 'corrections-faits-3';
const PRODUIT = '772000';
/** ce que ce programme ne voit pas, rendu avec chaque résultat */
export const LIMITES = ['correction cachée dans un crédit 706 (ventes)', 'correction cachée dans une charge comptée pour son net',
  'troisième charge de la même pièce, groupée ou découpée', 'équilibre entre les lignes citées et le 108 non contrôlé', 'correction déjà passée dans l\'exercice suivant non cherchée',
  'faits et mouvements lus hors du programme : leur lecture n\'est pas refaite', 'FEC reçu contrôlé équilibré, pas contrôlé complet',
  'cas 4 : une autre charge du même montant dans l\'exercice clos (appels de fonds égaux) bloque l\'écriture, à prouver à la main', 'choix « pas un écart » de l\'écran non reçu (64c)'];

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const texte = (/** @type {any} */ x) => typeof x === 'string' && x.trim() !== '';
/** lettres liées que la décomposition Unicode ne sépare pas */
const LIEES = /** @type {Record<string, string>} */ ({ 'œ': 'oe', 'Œ': 'oe', 'æ': 'ae', 'Æ': 'ae', 'ß': 'ss', 'ẞ': 'ss', 'ø': 'o', 'Ø': 'o', 'đ': 'd', 'Đ': 'd', 'ł': 'l', 'Ł': 'l' });
/** nom de pièce ou de bien, comparé sans majuscule, accent, ligature, espace ni ponctuation @param {string} x */
const nom = (x) => x.normalize('NFKD').replace(/[œŒæÆßẞøØđĐłŁ]/g, (c) => LIEES[c]).toLowerCase().replace(/[^a-z0-9]/g, '');
const nomLisible = (/** @type {any} */ x) => texte(x) && nom(x) !== '';
const centimes = (/** @type {any} */ x) => Number.isSafeInteger(x) && x >= 0;
const cles = (/** @type {any} */ x, /** @type {string[]} */ k) => objet(x) && Object.keys(x).sort().join() === [...k].sort().join();
const ouNul = (/** @type {any} */ x, /** @type {(v: any) => boolean} */ f) => x === null || f(x);
const total = (/** @type {any[]} */ xs, /** @type {string} */ k) => xs.reduce((s, x) => s + x[k], 0);
const uniques = (/** @type {any[]} */ xs) => new Set(xs).size === xs.length;
const bool = (/** @type {any} */ x) => typeof x === 'boolean';
const listeDe = (/** @type {any} */ v, /** @type {(x: any) => boolean} */ f) => Array.isArray(v) && v.length > 0 && v.every(f) && uniques(v);

const partLisible = (/** @type {any} */ l) => cles(l, ['ligne', 'compte', 'part', 'en_trop']) && texte(l.ligne) && texte(l.compte) && centimes(l.part) && l.part > 0
  && centimes(l.en_trop) && l.en_trop <= l.part;
const parts = (/** @type {any} */ v) => ouNul(v, (x) => Array.isArray(x) && x.every((l) => partLisible(l)) && uniques(x.map((l) => l.ligne)));

/** paiements de l'exercice clos et de l'exercice de correction : rien de lu = preuves null ; lu sans aucun paiement = liste vide ;
 * un paiement lu porte les clés de ses faits (compte rendu, ligne de banque) @param {any} p */
const payeProuve = (p) => (p.clos === null && p.correction === null ? p.preuves === null
  : (p.clos ?? 0) + (p.correction ?? 0) === 0 ? Array.isArray(p.preuves) && p.preuves.length === 0 : listeDe(p.preuves, texte));

/** forme stricte d'un fait : champ inconnu, manquant ou mal écrit = illisible @param {any} f */
function faitLisible(f) {
  if (!texte(f.id) || !texte(f.nature)) return false;
  if (f.nature !== 'depense') return cles(f, ['id', 'nature']);
  return cles(f, ['id', 'nature', 'piece', 'bien', 'rattachement', 'exploitant', 'charge', 'immobilisation', 'juste', 'paye', 'du_cloture', 'entretien'])
    && nomLisible(f.piece) && ouNul(f.bien, nomLisible) && texte(f.exploitant) && ouNul(f.rattachement, (r) => ['clos', 'correction', 'les-deux'].includes(r))
    && parts(f.charge) && parts(f.immobilisation)
    && cles(f.juste, ['charge', 'immobilisation']) && ouNul(f.juste.charge, centimes) && ouNul(f.juste.immobilisation, centimes)
    && cles(f.paye, ['clos', 'correction', 'preuves']) && ouNul(f.paye.clos, centimes) && ouNul(f.paye.correction, centimes) && payeProuve(f.paye)
    && ouNul(f.du_cloture, bool) && ouNul(f.entretien, bool);
}

/** un mouvement lu : les pièces qu'il vise, les lignes du FEC qu'il annule, ou la part privée qu'il retire (bien et comptes de charge de sa base) @param {any} m */
const mouvementLisible = (m) => cles(m, ['ligne', 'pieces', 'lignes', 'part_privee']) && texte(m.ligne) && ouNul(m.pieces, (v) => listeDe(v, nomLisible)) && ouNul(m.lignes, (v) => listeDe(v, texte))
  && ouNul(m.part_privee, (p) => cles(p, ['bien', 'comptes']) && ouNul(p.bien, nomLisible) && ouNul(p.comptes, (v) => listeDe(v, (c) => texte(c) && /^6/.test(c))));

/** FEC de l'exercice clos : ligne illisible ou négative, clé en double, écriture sans numéro, charge ou produit en à-nouveau, aucune ligne de
 * l'exercice ou écriture déséquilibrée = tout est illisible @param {any} lignes @param {number} exercice */
function lireFec(lignes, exercice) {
  if (!Array.isArray(lignes) || !lignes.length) return null;
  const parCle = new Map();
  for (const brut of lignes) {
    const { ligne, raisons } = lireLigneFec(brut);
    if (!ligne || raisons.length || !texte(ligne.cle) || parCle.has(ligne.cle) || !texte(ligne.champs?.ecriture_num) || ligne.debit < 0 || ligne.credit < 0) return null;
    if (ligne.journal === 'AN' && /^[67]/.test(ligne.compte)) return null;
    parCle.set(ligne.cle, { ...ligne, ecriture: `${ligne.journal} ${ligne.champs.ecriture_num}` });
  }
  const toutes = [...parCle.values()];
  if (!toutes.some((x) => x.date.startsWith(`${exercice}-`))) return null;
  /** @type {Map<string, any[]>} */ const ecritures = new Map();
  for (const x of toutes) ecritures.set(x.ecriture, [...(ecritures.get(x.ecriture) || []), x]);
  return [...ecritures.values()].every((e) => total(e, 'debit') === total(e, 'credit')) ? { parCle, toutes, ecritures } : null;
}

const immobilisation = (/** @type {string} */ compte) => /^2(?!8|9)/.test(compte);
/** les mouvements qui peuvent être une correction déjà passée, ou une immobilisation que les faits auraient oubliée @param {any} fec @returns {any[]} */
const aLire = (fec) => fec.toutes.filter((/** @type {any} */ x) => x.journal !== 'AN' && (
  (x.credit > 0 && (/^6/.test(x.compte) || (/^7/.test(x.compte) && !/^706/.test(x.compte))))
  || (immobilisation(x.compte) && (x.credit > 0 || x.debit > 0))
  || (/^108/.test(x.compte) && x.debit > 0 && !fec.ecritures.get(x.ecriture).some((/** @type {any} */ y) => /^706/.test(y.compte) && y.credit > 0))));

/** une ligne annulée touche une ligne citée : c'est elle, ou sa contrepartie (toute ligne de la même écriture hors charge et produit)
 * @param {any} fec @param {string} annulee @param {string} citee */
const touche = (fec, annulee, citee) => {
  const a = fec.parCle.get(annulee), c = fec.parCle.get(citee);
  return annulee === citee || (!!c && a.ecriture === c.ecriture && !/^[67]/.test(a.compte));
};

/** ce que les mouvements lus empêchent pour cet écart @param {any} f @param {any[]} mouvements @param {any} fec @returns {string[]} */
function empechements(f, mouvements, fec) {
  const citees = [...f.charge, ...f.immobilisation], comptes = f.charge.map((/** @type {any} */ l) => l.compte), piece = nom(f.piece);
  // chaque immobilisation citée est lue avec la pièce de l'écart, sinon c'est peut-être un autre achat
  const autre = f.immobilisation.some((/** @type {any} */ l) => !mouvements.some((m) => m.ligne === l.ligne && (m.pieces || []).some((/** @type {string} */ y) => nom(y) === piece)));
  return [...(autre ? ['immobilisation-d-une-autre-piece'] : []), ...mouvements.flatMap((m) => {
    const x = fec.parCle.get(m.ligne), p = m.part_privee, r = [];
    if (!m.pieces && !m.lignes && !p) return ['mouvement-non-lu'];
    if ((m.pieces || []).some((/** @type {string} */ y) => nom(y) === piece)) {
      if (!(immobilisation(x.compte) && x.debit > 0)) r.push('deja-corrige');
      else if (!f.immobilisation.some((/** @type {any} */ l) => l.ligne === m.ligne)) r.push('immobilisation-oubliee');
    }
    // un débit d'immobilisation dont la pièce n'est pas lue est peut-être cet achat : jamais pris pour un autre
    else if (!m.pieces && immobilisation(x.compte) && x.debit > 0 && !f.immobilisation.some((/** @type {any} */ l) => l.ligne === m.ligne)) r.push('immobilisation-piece-non-lue');
    if ((m.lignes || []).some((/** @type {string} */ y) => citees.some((l) => touche(fec, y, l.ligne)))) r.push('deja-corrige');
    if (p && (p.bien === null || p.comptes === null)) r.push('part-privee-non-lue');
    // la base comparée comprend le compte crédité par le mouvement lui-même
    else if (p && [...p.comptes, x.compte].some((/** @type {string} */ c) => comptes.includes(c)) && (f.bien === null || nom(f.bien) === nom(p.bien))) r.push('part-privee-du-meme-bien');
    return r;
  })];
}

/** conditions d'un cas : une valeur pas lue (null) n'est jamais prise pour une réponse @param {[string, any, (v: any) => boolean][]} cs */
const manques = (cs) => cs.flatMap(([quoi, v, ok]) => (v === null ? [`${quoi}-non-lu`] : ok(v) ? [] : [quoi]));

/** ce qui manque à chaque cas pour s'appliquer (liste vide = il s'applique) @param {any} f @returns {{ cas: number, manque: string[] }[]} */
function casDe(f) {
  const c = f.charge, im = f.immobilisation, C = c || [], compte = total(C, 'part'), trop = total(C, 'en_trop'), garde = total(im || [], 'part');
  const est = (/** @type {any} */ v) => (/** @type {any} */ x) => x === v, vide = (/** @type {any[]} */ x) => x.length === 0;
  return [
    { cas: 1, manque: manques([
      ['exercice-de-la-charge', f.rattachement, est('clos')], ['deux-lignes-de-charge-egales', c, (x) => x.length === 2 && x[0].part === x[1].part],
      ['une-gardee-une-en-trop', c, () => C.some((l) => l.en_trop === 0) && C.some((l) => l.en_trop === l.part)],
      ['aucune-immobilisation', im, vide], ['juste-charge', f.juste.charge, est(compte - trop)], ['juste-immobilisation', f.juste.immobilisation, est(0)]]) },
    { cas: 2, manque: manques([
      ['exercice-de-la-charge', f.rattachement, est('clos')], ['une-charge-en-trop-en-entier', c, (x) => x.length === 1 && trop === compte],
      ['immobilisation-gardee', im, (x) => x.length > 0 && total(x, 'en_trop') === 0], ['meme-montant', im, () => garde === compte],
      ['juste-charge', f.juste.charge, est(0)], ['juste-immobilisation', f.juste.immobilisation, est(garde)], ['pas-de-l-entretien', f.entretien, est(false)]]) },
    { cas: 4, manque: manques([
      ['charge-de-l-exercice-de-correction', f.rattachement, est('correction')], ['une-charge-en-trop-en-entier', c, (x) => x.length === 1 && trop === compte],
      ['aucune-immobilisation', im, vide], ['juste-charge', f.juste.charge, est(0)], ['juste-immobilisation', f.juste.immobilisation, est(0)],
      ['rien-paye-a-la-cloture', f.paye.clos, est(0)], ['paye-apres-la-cloture', f.paye.correction, est(compte)], ['rien-du-a-la-cloture', f.du_cloture, est(false)]]) }
  ];
}

/** une ligne citée : au FEC, dans l'exercice, hors à-nouveaux, au bon compte, au débit seul, assez grande ; dans une écriture avec l'exploitant et sans tiers,
 * banque ni autre compte de capitaux (sinon le 108 n'est peut-être pas sa contrepartie)
 * @param {any} fec @param {number} exercice @param {any} l @param {RegExp} classe @param {string} exploitant @returns {string[]} */
function ligneCitee(fec, exercice, l, classe, exploitant) {
  const x = fec.parCle.get(l.ligne);
  if (!x) return ['ligne-introuvable'];
  if (!x.date.startsWith(`${exercice}-`) || x.journal === 'AN') return ['ligne-hors-exercice'];
  if (!classe.test(x.compte) || x.compte !== l.compte || x.credit !== 0 || l.part > x.debit) return ['ligne-differente'];
  const e = fec.ecritures.get(x.ecriture);
  return [...(e.some((/** @type {any} */ y) => y.compte === exploitant) ? [] : ['ecriture-sans-exploitant']),
    ...(e.some((/** @type {any} */ y) => /^[1345]/.test(y.compte) && y.compte !== exploitant) ? ['ecriture-avec-un-tiers'] : []),
    ...(e.some((/** @type {any} */ y) => /^2[89]/.test(y.compte)) ? ['ecriture-avec-amortissement-ou-depreciation'] : [])];
}

/** @param {any} f @param {any} fec @param {any[]} mouvements @param {number} exercice @returns {any} */
function depense(f, fec, mouvements, exercice) {
  const essais = casDe(f), bons = essais.filter((e) => !e.manque.length);
  if (bons.length !== 1) {
    const proche = Math.min(...essais.map((e) => e.manque.length));
    return { raisons: ['hors-de-ce-lot', ...essais.filter((e) => e.manque.length === proche).map((e) => `cas-${e.cas} : ${e.manque.join(', ')}`)] };
  }
  const { cas } = bons[0], juste = f.juste.charge + f.juste.immobilisation;
  // payée plus que sa juste dépense, à la clôture ou ensuite : le trop-payé est une créance sur le fournisseur, jamais un débit de l'exploitant
  const paye = (f.paye.clos ?? 0) + (f.paye.correction ?? 0), nonLu = f.paye.clos === null || f.paye.correction === null;
  if (cas !== 4 && paye > juste) return { raisons: ['paye-deux-fois'] };
  // lu, et payée par personne : la dépense elle-même est à prouver
  if (cas !== 4 && !nonLu && paye === 0) return { raisons: ['aucun-paiement'] };
  const x = f.exploitant, trop = total(f.charge, 'en_trop'), citees = f.charge.map((/** @type {any} */ l) => l.ligne), montants = f.charge.map((/** @type {any} */ l) => l.part);
  const raisons = [...(/^108/.test(x) ? [] : ['compte-exploitant']),
    ...f.charge.flatMap((/** @type {any} */ l) => ligneCitee(fec, exercice, l, /^6/, x)), ...f.immobilisation.flatMap((/** @type {any} */ l) => ligneCitee(fec, exercice, l, /^2(?!8|9)/, x)),
    ...empechements(f, mouvements, fec),
    ...(fec.toutes.some((/** @type {any} */ y) => /^6/.test(y.compte) && !citees.includes(y.cle) && montants.includes(y.debit)) ? ['autre-charge-du-meme-montant'] : [])];
  // la charge normale du cas 4 n'est pas écrite ici : elle vient avec sa ligne de banque de l'exercice de correction
  return raisons.length ? { raisons: [...new Set(raisons)] } : { cas, lignes: [{ compte: x, debit: trop, credit: 0 }, { compte: PRODUIT, debit: 0, credit: trop }],
    paiement: f.paye.preuves, ...(cas !== 4 && nonLu ? { verification: 'double-paiement-pas-verifie' } : {}), ...(cas === 4 ? { reste: 'charge-de-l-exercice-de-correction' } : {}) };
}

/** @param {any} r @param {string[]} raisons */
const sans = (r, raisons) => ({ id: r.id, effet: r.effet, cas: null, lignes: null, raisons });

/** Une somme n'est corrigée qu'une fois : même pièce, ligne gardée par l'un et corrigée par l'autre sans place pour les deux, ou parts citées plus grandes que
 * la ligne = aucune des écritures concernées @param {any[]} rendus @param {Map<string, any>} faits @param {any} fec
 * @param {any[]} tous tous les faits, écarts refusés compris */
function doublons(rendus, faits, fec, tous) {
  /** @type {Map<string, { id: string, part: number }[]>} */ const par = new Map(), refus = new Set();
  const ajoute = (/** @type {string} */ k, /** @type {string} */ id, /** @type {number} */ part) => par.set(k, [...(par.get(k) || []), { id, part }]);
  for (const r of rendus.filter((y) => y.lignes)) {
    const f = faits.get(r.id);
    if (tous.some((x) => x.id !== r.id && nomLisible(x.piece) && nom(x.piece) === nom(f.piece))) refus.add(r.id);
    for (const l of [...f.charge, ...f.immobilisation]) ajoute(l.ligne, r.id, l.part);
  }
  for (const [k, vs] of par) if (total(vs, 'part') > fec.parCle.get(k).debit) vs.forEach((v) => refus.add(v.id));
  return rendus.map((r) => (refus.has(r.id) ? sans(r, ['somme-corrigee-deux-fois']) : r));
}

/** copie simple des faits : accesseur, Proxy ou tableau à trous ne passent jamais tels quels @param {any} v */
const copie = (v) => {
  // un nombre non fini deviendrait null (« pas lu ») à la copie : il rend tout illisible
  try { return JSON.parse(JSON.stringify(v, (_k, x) => { if (typeof x === 'number' && !Number.isFinite(x)) throw new Error('nombre'); return x; })); } catch { return null; }
};

/**
 * @param {{ liste: any, fec: any, faits: any, biens: string[], entite: string, individuel: boolean, exercice: number }} e liste rangée « ecarts-constates » ; lignes du FEC de l'exercice clos
 *   ({ cle, journal_fec, date, compte_fec, champs }) ; faits { version, entite, exercice, mouvements, faits } ; biens : nom de chaque bien loué, un seul par nom ; individuel : location meublée d'un exploitant individuel, seule visée par le choix
 * @returns {{ ok: false, code: string, lignes?: string[] } | { ok: true, statut: 'proposee', limites: string[], ecarts: any[], avec: number, sans: number, paiements_non_verifies: number, hors: { a_prouver: number, sans_effet: number, info: number }, faits_sans_ecart: string[] }}
 *   lignes : mouvements du FEC que les faits n'ont pas lus, ou en trop ; faits_sans_ecart : faits dont l'écart n'est pas rangé ici (à prouver, retiré ou inconnu)
 */
export function corrigerCharges({ liste: rangee, fec: lignesFec, faits: recus, biens, entite, individuel, exercice } = /** @type {any} */ ({})) {
  if (!Number.isInteger(exercice) || !texte(entite) || !Array.isArray(biens) || !biens.every(nomLisible)) return { ok: false, code: 'demande-illisible' };
  if (individuel !== true) return { ok: false, code: 'entite-hors-du-choix' };
  const l = lireListe(rangee), fec = lireFec(lignesFec, exercice), F = copie(recus);
  if (!l.ok) return { ok: false, code: l.code };
  if (l.illisibles) return { ok: false, code: 'liste-illisible' };
  if (!fec) return { ok: false, code: 'fec-illisible' };
  if (!cles(F, ['version', 'entite', 'exercice', 'mouvements', 'faits']) || F.version !== VERSION_FAITS || !Array.isArray(F.faits) || !F.faits.every(objet)
    || !Array.isArray(F.mouvements) || !F.mouvements.every(mouvementLisible)) return { ok: false, code: 'faits-illisibles' };
  if (F.entite !== entite || F.exercice !== exercice) return { ok: false, code: 'faits-d-un-autre-exercice' };
  const voulus = aLire(fec).map((x) => x.cle), lus = F.mouvements.map((/** @type {any} */ m) => m.ligne);
  const ecartes = [...voulus.filter((k) => !lus.includes(k)), ...lus.filter((/** @type {string} */ k, /** @type {number} */ i) => !voulus.includes(k) || lus.indexOf(k) !== i)];
  if (ecartes.length) return { ok: false, code: 'mouvements-pas-tous-lus', lignes: ecartes };
  if (F.mouvements.some((/** @type {any} */ m) => (m.lignes || []).some((/** @type {string} */ k) => !fec.parCle.has(k) || k === m.ligne))) return { ok: false, code: 'faits-illisibles' };
  // un compte ou un bien de part privée mal écrit ne bloquerait plus rien : comptes présents au FEC, bien de la liste reçue
  const comptesFec = new Set(fec.toutes.map((/** @type {any} */ x) => x.compte)), connus = biens.map(nom), connu = (/** @type {any} */ b) => b === null || connus.includes(nom(b));
  if (F.mouvements.some((/** @type {any} */ m) => m.part_privee && (!connu(m.part_privee.bien) || (m.part_privee.comptes || []).some((/** @type {string} */ c) => !comptesFec.has(c))))) return { ok: false, code: 'part-privee-inconnue' };
  const vises = l.lignes.filter((x) => x.entite === entite && x.annee === exercice), prouves = vises.filter((x) => classeDe(x) === 'prouve');
  const info = vises.filter((x) => classeDe(x) === 'info').length, justes = prouves.filter((x) => x.effet_resultat);
  /** @type {Map<string, any>} */ const pris = new Map();
  const ecarts = doublons(justes.map((x) => {
    const r = { id: x.id, effet: x.effet_resultat }, fs = F.faits.filter((/** @type {any} */ f) => f.id === x.id), f = fs[0];
    if (fs.length !== 1) return sans(r, [fs.length ? 'faits-en-double' : 'faits-absents']);
    if (!faitLisible(f)) return sans(r, ['faits-illisibles']);
    if (f.nature === 'depense' && f.bien !== null && (!connu(f.bien) || (nomLisible(x.bien) && nom(f.bien) !== nom(x.bien)))) return sans(r, ['bien-inconnu-ou-different-de-la-liste']);
    const c = f.nature === 'depense' ? depense(f, fec, F.mouvements, exercice) : { raisons: ['hors-de-ce-lot', f.nature] };
    if (c.raisons) return sans(r, c.raisons);
    if (c.lignes[1].credit !== x.effet_resultat) return sans(r, ['effet-different']);
    pris.set(x.id, f);
    return { ...r, ...c, raisons: [] };
  }), pris, fec, F.faits), avec = ecarts.filter((e) => e.lignes).length;
  return { ok: true, statut: 'proposee', limites: LIMITES, ecarts, avec, sans: ecarts.length - avec, paiements_non_verifies: ecarts.filter((e) => e.verification === 'double-paiement-pas-verifie').length, hors: { a_prouver: vises.length - prouves.length - info, sans_effet: prouves.length - justes.length, info },
    faits_sans_ecart: F.faits.map((/** @type {any} */ f) => (texte(f.id) ? f.id : 'illisible')).filter((/** @type {string} */ id) => !ecarts.some((e) => e.id === id)) };
}
