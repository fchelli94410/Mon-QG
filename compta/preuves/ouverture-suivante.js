// Lot ouverture-2026-1 (étape 66, 23/12/2026) : ouverture de la location meublée au 1er janvier N+1 = clôture de l'exercice N déposé, sans
// aucune retouche (PCG art. 112-2 : bilan d'ouverture = bilan de clôture avant répartition ; CGI art. 38-4 bis). Fonctions pures.
//  - lignes = compta/faits/journal.js › aNouveauxDuFec (moteur commun du journal) sur les faits du FEC de N, au centime ;
//  - aucune correction n'est reçue : une erreur trouvée sur N se corrige par une écriture de N+1 ou une déclaration rectificative ;
//    controlerOuverture refuse toute ligne différente de la clôture (compte exact, tiers, débit, crédit, date, nombre) ;
//  - bilan déposé : cases de la page 2033-A de la plaquette de N, à l'euro et par case, par compta/preuves/a-nouveaux.js › aNouveauxLmnp,
//    SANS lui donner le FEC (il comparerait le moteur à lui-même) ni les tiers (contrôlés par controlerOuverture) ;
//  - « egal-depose » = copie fidèle du bilan déposé, jamais « prouvé » : FEC et plaquette sont des papiers du cabinet.
// Limites : l'accusé de dépôt ne porte ni montant ni empreinte (deux plaquettes du même jour ne se distinguent pas) ; à l'euro par case, deux
// erreurs d'une même case peuvent se compenser (nombre de comptes jugés par une case commune rangé).
// Cas : docs/lancements/LOT-ouverture-2026-1.json.
import { aNouveauxDuFec } from '../faits/journal.js';
import { aNouveauxLmnp } from './a-nouveaux.js';
import { codeJournal, lireLigneFec } from './ligne-fec.js';
import { CODES_PASSIF, MONTANT, RANGEES_ACTIF } from './liasse-pages.js';

export const VERSION_OUVERTURE_SUIVANTE = 'ouverture-suivante-2'; // lot ouverture-lmnp-2 : ligne du résultat de N marquée resultat_exercice
/** arrêts : aucune ouverture rangée ou résultat faux, écart bloquant du robot (fec-absent : dit, non bloquant) */
export const ARRETS_OUVERTURE = Object.freeze(['annee-illisible', 'fec-absent', 'fec-illisible', 'ouverture-retouchee', 'ecart-bilan-depose', 'lecture-ratee', 'ecriture-refusee', 'ecriture-ratee']);
/** raisons qui empêchent « egal-depose » */
export const RAISONS_OUVERTURE = Object.freeze(['fec-sans-a-nouveaux', 'bilan-depose-absent', 'juge-non-confirme', 'bilan-depose-remplace', 'depot-non-prouve', 'compte-sans-case', 'case-illisible', 'aucune-case-jugee', 'comparaison-a-prouver']);
/** faits dits à part, sans effet sur le statut */
export const DITS_OUVERTURE = Object.freeze(['resultat-anterieur-non-affecte', 'tresorerie-sans-banque']);

/**
 * Faits du FEC de N contrôlés un par un : compte nettoyé, date dans l'exercice, montants entiers, total débit = total crédit.
 * null si une seule ligne est illisible : jamais une ouverture partielle. @param {any} faits @param {number} an @returns {any[] | null}
 */
export function faitsLisibles(faits, an) {
  if (!Array.isArray(faits) || !faits.length) return null;
  const out = [];
  let debit = 0, credit = 0;
  for (const f of faits) {
    const { ligne, raisons } = lireLigneFec(f);
    if (!ligne || raisons.length || !String(ligne.date).startsWith(`${an}-`)) return null;
    debit += ligne.debit; credit += ligne.credit;
    out.push({ journal: ligne.journal, compte_fec: ligne.compte, champs: { debit: ligne.debit, credit: ligne.credit, aux_num: ligne.aux_num ?? null, aux_lib: null } });
  }
  return Number.isSafeInteger(debit) && Number.isSafeInteger(credit) && debit === credit ? out : null;
}

/**
 * clôture de N (faits déjà contrôlés) → lignes d'ouverture au 1er janvier N+1. Lot ouverture-lmnp-2 : la ligne du résultat de N, calculée et marquée
 * par aNouveauxDuFec sur les seules classes 6 et 7 du FEC, garde sa marque (resultat_exercice: true, comme les sociétés) ; jamais reposée d'après le compte.
 * @param {any[]} lisibles @param {number} an
 */
const lignesOuverture = (lisibles, an) => aNouveauxDuFec(lisibles).map((x) => ({ compte: x.compte, tiers: x.aux, debit: x.debit, credit: x.credit, date: `${an + 1}-01-01`,
  ...(x.resultat_n1 === true ? { resultat_exercice: true } : {}) }));

/**
 * Contrôle bloquant : les lignes données sont exactement la clôture de N, comparées en liste (deux lignes d'un même compte sont possibles).
 * @param {any} lignes @param {any} faits faits bruts du FEC de N @param {number} an @returns {boolean}
 */
export function controlerOuverture(lignes, faits, an) {
  const f = faitsLisibles(faits, an);
  if (!f || !Array.isArray(lignes)) return false;
  const cle = (/** @type {any} */ l) => JSON.stringify(l && [l.compte, l.tiers, l.debit, l.credit, l.date, l.resultat_exercice === true]); // marque comprise (lot ouverture-lmnp-2)
  const a = lignes.map(cle).sort(), b = lignesOuverture(f, an).map(cle).sort();
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/** codes de la 2033-A dont le montant porte un signe détaché (« -   1 300 », « (   1 300) », « 1 300) ») : signe perdu par les lecteurs @param {string} page */
export function signesIsoles(page) {
  const codes = new Set([...CODES_PASSIF, ...RANGEES_ACTIF.flat()]), out = new Set();
  const codeDe = (/** @type {string} */ t) => { const m = /(?:^|[^\d\s]\s+)(\d{3})$/.exec(t); return m && codes.has(m[1]) ? m[1] : null; };
  for (const l of String(page || '').split('\n')) {
    /** @type {string | null} */ let code = null;
    const ch = l.split(/ {2,}/).filter(Boolean);
    ch.forEach((t, i) => {
      const k = codeDe(t);
      if (k) { code = k; return; }
      if (!code) return;
      const suivant = ch[i + 1], montant = !!suivant && MONTANT.test(suivant) && !codeDe(suivant);
      if ((/^[-(\u2010-\u2015\u2212]$/.test(t) && montant) || (MONTANT.test(t) && t.startsWith('(') !== t.endsWith(')'))) out.add(code);
    });
  }
  return out;
}

const jour = (/** @type {any} */ t) => { const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(String(t || '')); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

/**
 * @param {{ an: number, faits: any[], page: string | null, plaquetteDu: string | null, accuse: any, plusRecentes: any, confirme: boolean, journauxOuverture: string[], reglesBilan: any[] }} e
 *   an : exercice clos N ; faits : tous les faits du FEC de N ; page : 2033-A de la plaquette de N ; plaquetteDu : AAAA-MM-JJ (nom du fichier) ;
 *   accuse : accusé de dépôt lu (lectureDuJuge › acc) ; confirme : plaquette et accusé relus ou reconnus par le robot dans ce passage
 */
export function ouvertureSuivante({ an, faits, page, plaquetteDu, accuse, plusRecentes, confirme, journauxOuverture, reglesBilan }) {
  const lisibles = faitsLisibles(faits, an);
  if (!lisibles) return { erreur: 'fec-illisible' };
  const lignes = lignesOuverture(lisibles, an);
  if (!lignes.length) return { erreur: 'fec-illisible' };
  /** @type {Set<string>} */ const raisons = new Set(), dits = new Set();
  const ouv = new Set((journauxOuverture || []).map(codeJournal));
  if (!lisibles.some((f) => ouv.has(f.journal))) raisons.add('fec-sans-a-nouveaux');

  // bilan déposé : la plaquette rangée est bien la dernière, et son dépôt est accepté
  if (confirme !== true || !Array.isArray(plusRecentes)) raisons.add('juge-non-confirme');
  else if (plusRecentes.length) raisons.add('bilan-depose-remplace');
  if (!accuse || accuse.ok !== true) {
    const depot = jour(accuse && accuse.depot), apres = !!depot && !!plaquetteDu && depot > plaquetteDu;
    if (apres) raisons.add('bilan-depose-remplace');
    if (!apres || (accuse.causes || []).length > 1) raisons.add('depot-non-prouve');
  }

  // cases de détail : même code que la liasse, aucun 2e calcul ; un compte de bilan sans case est dit, jamais oublié
  const lue = typeof page === 'string' && /2033-A-SD/.test(page), journal = (journauxOuverture || [])[0];
  const r = aNouveauxLmnp({ an: an + 1, fec: lignes.map((l) => ({ journal, date: l.date, compte: l.compte, debit: l.debit, credit: l.credit })), journauxOuverture, reglesBilan, fecPrec: null, pagePrec: lue ? page : null });
  const isoles = lue ? signesIsoles(/** @type {string} */ (page)) : new Set();
  const cases = !lue ? [] : r.cases.map((c) => (isoles.has(c.case) ? { case: c.case, ouverture_euros: c.ouverture_euros, juge_euros: null, statut: 'a-prouver', raison: 'case-illisible' } : c));
  const sansCase = !lue ? [] : r.comptes.filter((c) => c.raison === 'compte-sans-case').map((c) => c.compte);
  if (!lue) raisons.add('bilan-depose-absent');
  else {
    if (sansCase.length) raisons.add('compte-sans-case');
    if (cases.some((c) => c.statut === 'a-prouver')) raisons.add('case-illisible');
    if (!cases.some((c) => c.statut === 'egal-euro' || c.statut === 'ecart')) raisons.add('aucune-case-jugee');
    if (r.raisons.length) raisons.add('comparaison-a-prouver'); // raison de a-nouveaux.js non prévue ici : jamais « egal-depose »
  }

  // faits dits à part
  const resultat = lisibles.reduce((s, f) => (/^[67]/.test(f.compte_fec) ? s + f.champs.credit - f.champs.debit : s), 0);
  if (resultat !== 0 && aNouveauxDuFec(lisibles.filter((f) => /^12/.test(f.compte_fec))).length) dits.add('resultat-anterieur-non-affecte');
  const tresorerie = lignes.some((l) => /^5/.test(l.compte));
  if (tresorerie) dits.add('tresorerie-sans-banque');

  const ecarts = cases.filter((c) => c.statut === 'ecart').length;
  const total = (/** @type {'debit' | 'credit'} */ k) => lignes.reduce((s, l) => s + l[k], 0);
  return { version: VERSION_OUVERTURE_SUIVANTE, exercice_clos: an, date: `${an + 1}-01-01`, statut: ecarts ? 'ecart' : raisons.size ? 'a-prouver' : 'egal-depose',
    raisons: [...raisons], dits: [...dits], perimetre: lignes.some((l) => l.tiers) ? 'tiers' : 'compte', tresorerie_au_bilan: tresorerie, lignes, total_debit: total('debit'), total_credit: total('credit'),
    cases, comptes_sans_case: sansCase, compteurs: { lignes: lignes.length, cases: cases.length, cases_egales: cases.filter((c) => c.statut === 'egal-euro').length, cases_ecarts: ecarts,
      cases_a_prouver: cases.filter((c) => c.statut === 'a-prouver').length, comptes_a_case_commune: lue ? r.comptes.filter((c) => c.statut === 'juge-par-case').length : 0 } };
}

const entier = (/** @type {any} */ n) => (Number.isSafeInteger(n) && n >= 0 ? n : '?');
const permis = (/** @type {any} */ l, /** @type {readonly string[]} */ liste) => (Array.isArray(l) ? l : []).map((x) => (liste.includes(x) ? x : 'autre'));

/** lignes du robot (journal public) : codes de listes fermées et nombres, jamais un montant, un compte ni un nom @param {any} r réponse de op=ouverturelmnp */
export function messageOuverture(r) {
  const textes = [], n = r && r.compteurs, code = r && ARRETS_OUVERTURE.includes(r.code) ? r.code : 'autre';
  if (n) {
    const liste = [...permis(r.raisons, RAISONS_OUVERTURE), ...permis(r.dits, DITS_OUVERTURE)];
    textes.push(`ouverture LMNP suivante : ${r.deja === true ? 'déjà rangée, ' : ''}${entier(n.lignes)} comptes, ${entier(n.cases_egales)}/${entier(n.cases)} cases égales au bilan déposé, ${['egal-depose', 'ecart', 'a-prouver'].includes(r.statut) ? r.statut : 'autre'} ; raisons : ${liste.join(', ') || 'aucune'}`);
  }
  if (r && r.ok === true && n) return { ecart: false, textes };
  if (r && r.ok === true && code === 'fec-absent' && r.disparu !== true) return { ecart: false, textes: ['ouverture LMNP suivante : pas encore calculée (fec-absent)'] };
  return { ecart: true, textes: [...textes, `ÉCART ouverture LMNP suivante : ${code}${r && r.disparu === true ? ' (rangé avant, disparu)' : ''}`] };
}
