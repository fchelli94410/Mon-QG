// Lot ouverture-entites-2026-1 (23/12/2026) : ouverture d'une société au 1er janvier N+1 tirée du grand livre du cabinet de N, quand son FEC
// n'a pas été reçu, puis comparée au bilan 2033-A de la plaquette de N. Fonctions pures.
//  - soldes imprimés du jeu « gl-<e> » → faits de même forme qu'un FEC → moteur commun compta/faits/journal.js › aNouveauxDuFec (PCG art.
//    112-2 : bilan d'ouverture = bilan de clôture avant répartition) ; le grand livre imprime le collectif ET ses tiers : seuls les tiers
//    sont repris, le collectif sert de contrôle ;
//  - cases par compta/faits/inventaire-entite.js › liasseN1Entite (comparaison déjà en place, additionnée par compte général).
// Grand livre et plaquette viennent du même cabinet : « repris-egal » = copie fidèle, pas des comptes justes. Aucune preuve de dépôt n'est
// lue : « depot » vaut toujours « non-prouve ». Cas : docs/lancements/LOT-ouverture-entites-2026-1.json.
import { aNouveauxDuFec } from '../faits/journal.js';
import { liasseN1Entite } from '../faits/inventaire-entite.js';

export const VERSION_OUVERTURE_ENTITE = 'ouverture-entite-1';
export const STATUTS = Object.freeze(['repris-egal', 'repris-incomplet', 'non-controle', 'ecart']);
/** arrêts : aucune ouverture rangée ou résultat faux (grand-livre-absent sans résultat rangé : dit, non bloquant) */
export const ARRETS = Object.freeze(['societe-inconnue', 'annee-illisible', 'grand-livre-absent', 'grand-livre-a-prouver', 'grand-livre-illisible', 'compte-illisible', 'tiers-differents-du-collectif', 'plaquette-illisible', 'ouverture-retouchee', 'ecart-plaquette', 'lecture-ratee', 'ecriture-refusee', 'ecriture-ratee']);
/** raisons qui empêchent « repris-egal » */
export const RAISONS = Object.freeze(['ecritures-a-prouver', 'plaquette-absente', 'compte-sans-case', 'case-non-lue', 'case-non-comparee', 'aucune-case-jugee']);
/** faits dits à part, sans effet sur le statut */
export const DITS = Object.freeze(['resultat-anterieur-non-affecte', 'tiers-de-sens-contraires', 'fec-range']);

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
/** comptes du résultat de l'exercice d'une société (120 bénéfice, 129 perte), tels qu'en ligne dans ouvertureEntite avant ce lot : une seule définition, aussi pour controleAnouveaux */
export const RESULTAT_ENTITE = Object.freeze({ benefice: '120000', perte: '129000' });

/**
 * Soldes imprimés → faits { compte_fec, champs } sans les collectifs, ou { erreur }. Jamais une reprise partielle.
 * @param {any} gl valeur du jeu gl-<e> @param {Record<string, string>} tiers lettre → collectif @param {Record<string, string>} correspondance compte de l'appli → compte du cabinet
 * @returns {{ erreur: string } | { faits: any[], comptes: string[] }}
 */
export function faitsDuGrandLivre(gl, tiers, correspondance) {
  if (!objet(gl) || !objet(gl.totaux) || !Array.isArray(gl.a_prouver) || !Array.isArray(gl.docs)) return { erreur: 'grand-livre-illisible' };
  if (!gl.docs.length) return { erreur: 'grand-livre-absent' };
  if (gl.a_prouver.length) return { erreur: 'grand-livre-a-prouver' };
  const totaux = Object.entries(/** @type {Record<string, any>} */ (gl.totaux));
  if (!totaux.length || totaux.some(([, t]) => !objet(t) || ![t.debit, t.credit, t.solde].every(Number.isSafeInteger) || t.solde !== t.debit - t.credit)) return { erreur: 'grand-livre-illisible' };
  const collectifs = new Set(Object.values(tiers)), faits = [], comptes = [];
  /** @type {Map<string, number>} */ const parCollectif = new Map();
  for (const [c, t] of totaux) {
    if (collectifs.has(c)) continue;
    let general = c, aux = null;
    if (!/^[1-7]\d{5}$/.test(c)) {
      const col = /^[A-Z][A-Z0-9]+$/.test(c) ? tiers[c[0]] : undefined, generaux = Object.keys(correspondance || {}).filter((k) => correspondance[k] === col);
      if (!col || generaux.length !== 1) return { erreur: 'compte-illisible' };
      general = generaux[0]; aux = c;
      parCollectif.set(col, (parCollectif.get(col) || 0) + t.solde);
    }
    comptes.push(c);
    faits.push({ compte_fec: general, champs: { debit: t.debit, credit: t.credit, aux_num: aux, aux_lib: aux && typeof t.lib === 'string' ? t.lib : null } });
  }
  // collectif et tiers vont ensemble, au centime
  for (const col of collectifs) {
    const t = gl.totaux[col];
    if (!t !== !parCollectif.has(col) || (t && t.solde !== parCollectif.get(col))) return { erreur: 'tiers-differents-du-collectif' };
  }
  return faits.reduce((s, f) => s + f.champs.debit - f.champs.credit, 0) === 0 ? { faits, comptes } : { erreur: 'grand-livre-illisible' };
}

/** @param {any[]} faits @param {number} an exercice clos ; le statut « prouve » du moteur n'est pas repris */
function lignesDe(faits, an) {
  const lignes = (/** @type {any[]} */ f) => aNouveauxDuFec(f).map((x) => ({ compte: x.compte, tiers: x.aux, debit: x.debit, credit: x.credit, date: `${an + 1}-01-01` }));
  const bilan = faits.filter((f) => !/^[67]/.test(f.compte_fec)), gestion = faits.filter((f) => /^[67]/.test(f.compte_fec));
  return [...lignes(bilan), ...lignes(gestion).map((x) => ({ ...x, resultat_exercice: true }))];
}

/**
 * @param {{ an: number, gl: any, liasse: any, fecRange: boolean, tiers: Record<string, string>, correspondance: Record<string, string>, reglesLiasse: any }} e
 *   an : exercice clos N ; gl, liasse : valeurs des jeux actifs gl-<e> et liasse-<e> de N ; fecRange : un FEC de N est rangé
 */
export function ouvertureEntite({ an, gl, liasse, fecRange, tiers, correspondance, reglesLiasse }) {
  const lu = faitsDuGrandLivre(gl, tiers, correspondance);
  if ('erreur' in lu) return lu;
  if (liasse !== null && !(objet(liasse) && Array.isArray(liasse.a_prouver) && objet(liasse.cases) && Object.values(liasse.cases).every(objet))) return { erreur: 'plaquette-illisible' };
  const { faits, comptes } = lu, lignes = lignesDe(faits, an);
  if (!lignes.length) return { erreur: 'grand-livre-illisible' };
  /** @type {Set<string>} */ const raisons = new Set(), dits = new Set();
  const egaux = new Set(objet(gl.ecritures) && Array.isArray(gl.ecritures.egaux) ? gl.ecritures.egaux : []);
  if (comptes.some((c) => !egaux.has(c))) raisons.add('ecritures-a-prouver');

  const r = liasseN1Entite(faits.map((f) => ({ general: f.compte_fec, compte: f.champs.aux_num || f.compte_fec, solde: f.champs.debit - f.champs.credit })), liasse, reglesLiasse, { resultat: RESULTAT_ENTITE });
  const n = (/** @type {string} */ etat) => r.cases.filter((c) => c.etat === etat).length, sansCase = r.nonClasses || [];
  // case illisible : lue sur la plaquette elle-même ; liasseN1Entite dit « non-comparee » d'une case hors calcul, qu'elle soit vide ou illisible
  const illisibles = new Set(!r.lue ? [] : Object.entries(/** @type {Record<string, any>} */ (liasse.cases)).filter(([k, c]) => k.startsWith('2033-A|') && c.type === 'montant' && c.etat !== 'vide-ancre' && !(c.etat === 'imprime' && Number.isInteger(c.centimes))).map(([k]) => k.slice(7)));
  const nonComparees = r.cases.filter((c) => c.etat === 'non-comparee' && !illisibles.has(c.case));
  if (!r.lue) raisons.add('plaquette-absente');
  else {
    if (sansCase.length) raisons.add('compte-sans-case');
    if (illisibles.size) raisons.add('case-non-lue');
    if (nonComparees.some((c) => c.liasse || c.appli)) raisons.add('case-non-comparee');
    if (!n('egale') && !n('ecart')) raisons.add('aucune-case-jugee');
  }

  if (lignes.some((l) => 'resultat_exercice' in l) && lignes.some((l) => /^12/.test(l.compte) && !('resultat_exercice' in l))) dits.add('resultat-anterieur-non-affecte');
  const sens = (/** @type {'debit' | 'credit'} */ k) => new Set(lignes.filter((l) => l.tiers && l[k]).map((l) => l.compte)), credits = sens('credit');
  if ([...sens('debit')].some((c) => credits.has(c))) dits.add('tiers-de-sens-contraires');
  if (fecRange) dits.add('fec-range');

  const total = (/** @type {'debit' | 'credit'} */ k) => lignes.reduce((s, l) => s + l[k], 0);
  return { version: VERSION_OUVERTURE_ENTITE, exercice_clos: an, date: `${an + 1}-01-01`, statut: n('ecart') ? 'ecart' : !r.lue ? 'non-controle' : raisons.size ? 'repris-incomplet' : 'repris-egal', depot: 'non-prouve',
    note: 'grand livre et plaquette viennent du même cabinet : une égalité montre une copie fidèle, pas des comptes justes ; aucun accusé de dépôt du bilan trouvé',
    raisons: [...raisons], dits: [...dits], lignes, total_debit: total('debit'), total_credit: total('credit'), cases: r.cases, comptes_sans_case: sansCase,
    compteurs: { lignes: lignes.length, egales: n('egale'), zero: n('zero'), ecarts: n('ecart'), non_lues: illisibles.size, non_comparees: nonComparees.length } };
}

const COMPTEURS = ['lignes', 'egales', 'zero', 'ecarts', 'non_lues', 'non_comparees'];
const permis = (/** @type {any} */ l, /** @type {readonly string[]} */ liste) => (Array.isArray(l) ? l : []).map((x) => (liste.includes(x) ? x : 'autre'));

/** ligne du robot (journal public) : codes de listes fermées et nombres, jamais un montant, un compte ni un nom @param {any} r réponse de op=ouvertureentite */
export function messageOuvertureEntite(r) {
  const n = r && r.compteurs, code = r && ARRETS.includes(r.code) ? r.code : null, textes = [];
  const lisible = objet(n) && COMPTEURS.every((k) => Number.isSafeInteger(n[k]) && n[k] >= 0) && STATUTS.includes(r.statut) && r.depot === 'non-prouve';
  if (lisible) textes.push(`${r.deja === true ? 'déjà rangée, ' : ''}reprise du cabinet : ${r.statut}, ${n.lignes} lignes ; plaquette : ${n.egales} cases égales, ${n.zero} à zéro, ${n.ecarts} écart(s), ${n.non_lues} non lue(s), ${n.non_comparees} non comparée(s) ; dépôt du bilan non prouvé ; raisons : ${[...permis(r.raisons, RAISONS), ...permis(r.dits, DITS)].join(', ') || 'aucune'}`);
  if (r && r.ok === true && !r.code && lisible) return { ecart: false, textes };
  if (r && r.ok === true && code === 'grand-livre-absent') return { ecart: false, textes: ['pas calculée (grand-livre-absent)'] };
  return { ecart: true, textes: [...textes, r && r.ok === false && code ? code : 'réponse illisible'] };
}

/**
 * Lot chelsy-an-controle-1 (24/12/2026) : à-nouveaux de l'exercice, tels qu'écrits au journal (donc après le renommage cfg.reprise), comparés
 * case par case au bilan 2033-A de la plaquette N-1 du cabinet, par la comparaison déjà en place (liasseN1Entite). Signale, ne corrige rien :
 * aucune écriture, aucun statut. Seule l'écriture d'origine « ouverture » est lue (jamais les extournes du 1er janvier, origine « od »).
 * Une égalité montre une copie fidèle du cabinet, pas des comptes justes. Cas : docs/lancements/LOT-chelsy-an-controle-1.json. Fonction pure.
 * @param {{ ecritures: any[], liasse: any, source: string | null, reglesLiasse: any }} e liasse : valeur du jeu liasse-<e> N-1 ou null ; source : sa clé
 */
export function controleAnouveaux({ ecritures, liasse, source, reglesLiasse }) {
  const tete = { version: 'controle-an-1', source: source || null, note: 'à-nouveaux comparés à la plaquette N-1 du cabinet : une égalité montre une copie fidèle, pas des comptes justes ; rien n\'est corrigé' };
  const non = (/** @type {string} */ raison) => ({ ...tete, lue: false, raison, statut: 'non-controle', cases: [], compteurs: {}, comptes_sans_case: [] });
  const an = (Array.isArray(ecritures) ? ecritures : []).filter((x) => x && x.origine === 'ouverture');
  if (!an.length) return non('aucune écriture d\'à-nouveaux au journal');
  const lignes = an.flatMap((x) => (Array.isArray(x.lignes) ? x.lignes : []));
  if (!lignes.length || lignes.some((l) => !/^\d{3,}$/.test(String(l && l.compte)) || !Number.isInteger(l.debit) || !Number.isInteger(l.credit))) return non('ligne d\'à-nouveau illisible');
  if (liasse !== null && liasse !== undefined && !(objet(liasse) && Array.isArray(liasse.a_prouver) && objet(liasse.cases) && Object.values(liasse.cases).every(objet))) return non('plaquette de l\'exercice précédent illisible');
  const r = liasseN1Entite(lignes.map((l) => ({ general: String(l.compte), solde: l.debit - l.credit })), liasse || null, reglesLiasse, { resultat: RESULTAT_ENTITE });
  if (!r.lue) return non(String(r.raison));
  return { ...tete, lue: true, raison: null, statut: r.compteurs.ecarts ? 'ecart' : 'sans-ecart', cases: r.cases, compteurs: r.compteurs, comptes_sans_case: r.nonClasses || [] };
}

/**
 * Lot chelsy-an-controle-1 : contrôle actif seulement pour une société qui a le réglage pieces.<E>.liasse_precedente et SANS inventaire
 * (une société avec inventaire compare déjà ses à-nouveaux là, lot FCI-32ter-1 : jamais deux chemins).
 * @param {string} E @param {any} J config/journal-entites.json @param {any} C config/classement-entites.json
 */
export function controleAnouveauxActif(E, J, C) {
  return !!(J && J.pieces && J.pieces[E] && J.pieces[E].liasse_precedente) && !(C && C.entites && C.entites[E] && C.entites[E].inventaire);
}

/**
 * Ligne du robot pour ce contrôle, nombres et codes seuls (dépôt public) ; null si le journal ne le porte pas.
 * @param {number} an @param {string} entite @param {any} j réponse de op=journalentite @param {boolean} plaquetteN1EnErreur
 */
export function ligneControleOuverture(an, entite, j, plaquetteN1EnErreur) {
  const k = j && j.controleOuverture, titre = `à-nouveaux ${entite} ${an} contre la plaquette ${an - 1}`;
  if (j && j.fige && j.controleNonRefait) return `${titre} : journal validé : contrôle des à-nouveaux non refait`;
  if (!k) return plaquetteN1EnErreur ? `::warning::plaquette ${entite} ${an - 1} non rangée à ce passage (à-nouveaux non comparés à ce passage)` : null;
  if (plaquetteN1EnErreur && !(j && j.fige)) return `::error::${titre} : plaquette non rangée à ce passage`;
  if (!k.lue) return `::warning::${titre} : non contrôlés (plaquette absente ou illisible, ou à-nouveaux illisibles)`;
  const n = (/** @type {any} */ x) => (Number.isInteger(x) && x >= 0 ? x : 0);
  const t = `${titre} : ${n(k.egales)} égales, ${n(k.zero)} à zéro, ${n(k.ecarts)} écart(s), ${n(k.nonLues)} non lue(s), ${n(k.nonComparees)} non comparée(s), ${n(k.sansCase)} compte(s) sans case`;
  return n(k.ecarts) || n(k.sansCase) ? `::warning::${t} (copie du cabinet, rien corrigé)` : t;
}
