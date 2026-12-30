// Lot C2-2b1b (22/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c2-2b1b.md v2 relu « pro », règles R1-R7 de plan-c2.md) :
// cases de la liasse IS d'une entité calculées depuis la balance du journal de l'appli (jeu « journal-<e> », moteur C1) et comparées à
// la plaquette du cabinet (jeu « liasse-<e> », lot 2a4 : « à comparer », jamais une preuve). Avant IS : les cases qui lisent
// l'écriture d'IS sont toujours « a-prouver » (lot C2-3). Fonction pure, sans IA ni réseau, aucune donnée propre à une société.
// Montants : api/_liasse_is.js › centimesIS (même calcul que liasseIS), arrondis par compta/preuves/liasse.js › arrondiEuro.
// Statuts R1, liste FERMÉE : juste, a-prouver, ecart, erreur-cabinet (jamais produit ici), illisible. Juge : champ séparé.
import { cfgSelonJournal, QUOI_SCI } from './compte-sci.js'; // lot chelsy-sci-compte-2 ; QUOI_SCI : lot chelsy-cause-455-1
import { createRequire } from 'node:module';
import { centimesIS, classer, centimesAnnexes, ligneImmobilisation, ligneProvision } from '../../api/_liasse_is.js';
import { arrondiEuro } from '../preuves/liasse.js';
import { REPRIS, EXERCICES_REPRIS } from '../preuves/reprise-n1.js';
import { LIASSE_CASES, compterCases, idCase } from './liasse-cases.js';
import { compterEtape38 } from './liasse-etape38.js';
import { conditionsPme } from './pme.js';
import { cadreC } from './cadre-c.js'; // lot is-cadre-c-1
import { centimesFiscaux, pourcentFiscal } from '../../api/_fiscalite.js';
import { casesValeurAjoutee, centimesValeurAjoutee, horsRegleValeurAjoutee } from './valeur-ajoutee.js';
import { motifsCadreB } from './lignes-cadre-b.js';
import { SANS_REGLE, raisonsSansRegle, reportsAProuver, effectifPlaquette, compteVu, raisonsCredits } from './cases-sans-regle.js'; // lots cases-sans-regle-1, liasse-cases-d-1
import { deficitsEntite, finCadreII, IDS_DEFICITS } from './deficits-entite.js'; // lot deficits-is-1
import { nonAFournir } from './non-a-fournir.js'; // lot liasse-chelsy-ameliorations-1

const req = createRequire(import.meta.url);
const FISCALITE = req('../../config/fiscalite.json'); // lot deficits-is-1 : reportDeficitsIS
const DEP = req('../../config/liasse-dependances.json');
/** lot liasse-chelsy-ameliorations-1 : règles de la liasse d'une entité à part de config/liasse_is.json (loyers, 2033-E non à fournir) */
export const REGLES_ENTITE = req('../../config/liasse-entite-regles.json');
for (const k of ['loyers', 'non_a_fournir']) if (!REGLES_ENTITE || !REGLES_ENTITE[k]) throw new Error(`config/liasse-entite-regles.json › ${k} absent : règles de la liasse non jugées`);

export const VERSION_LIASSE_ENTITE = 'liasse-entite-45'; // 45 : compteur de l'étape 38 sur la liste d'attente version 11 (dix papiers et contextes liés du groupe G3 : 2033-B 248, 249, 251, 318, 322, 2065 C4-outremer, 2033-D 982, 2033-E 020, 023, 024, 026, 128, 160, 186 en attente d'un papier nommé), aucun calcul nouveau, montants et statuts inchangés (lot des cases en attente n° 3) ; 44 : compteur de l'étape 38 sur la liste d'attente version 9 (P-QP-PAIEMENT et C-QP-RELEVE-CC retirés) et journal-10 (quote-part de SCI dont l'inscription est lue au relevé du compte courant chez la SCI : prouvée, règle chelsy-qp-sci-cc-releve) ; aucun calcul nouveau (chelsy-qp-prouve-1) ; 43 : cause « classement-different » d'une case en écart (2033-A 173 et « dont » 199) dont une ligne est un compte du cabinet qu'une décision « compte SCI » prouvée classe dans une autre case (correspondance de config) ; case jamais juste, avertissement, compteur.classements ; aucun montant ni statut changé (chelsy-cause-455-1) ; 42 : compteur de l'étape 38 sur la liste d'attente version 8 (papier P-QP-PAIEMENT, contexte lié C-QP-RELEVE-CC reconnu par « releve-cc-sci ») : case d'une quote-part dont l'inscription est lue au relevé du compte courant chez la SCI gardée « en attente » ; aucun calcul nouveau, montants et statuts inchangés (chelsy-cc-sci-3 ; 41 réservé par la fiche cause-455-1) ; 40 : compteur de l'étape 38 sur la liste d'attente version 7 : cause « banque reprise du cabinet » écrite en segment fixe (contexte lié C-BANQUE-REPRISE), un segment par contrôle faux et la pièce qui la lève avec la preuve de sa recherche ; compte d'attente à liste d'entrées par ligne lu par « dépend de compte <n> à prouver » seulement si toutes ses jambes de l'exercice (à-nouveau compris) sont à prouver avec leur pièce nommée, sinon cause d'origine bloquante (relecture 1 du lot -2, G1) ; texte unique refusé ; aucun calcul nouveau, montants et statuts inchangés (FCI-34-attente-cg-1 et -2) ; 39 : compteur de l'étape 38 sur la liste d'attente version 6 (preuve du PV des quotes-parts de SCI reconnue comme contexte lié de P-QP-CONTREPARTIE), aucun calcul nouveau (chelsy-qp-preuve-pv-1) ; 38 : compteur de l'étape 38 sur la liste d'attente version 5 (papier P-QP-CONTREPARTIE des quotes-parts de SCI), aucun calcul nouveau (chelsy-notaire-ordre-2) ; 37 : cause des écarts du 2033-E 125 (même cause que 2033-B 242 hors loyers listés) et 146 (loyer lu sur la pièce, absent de la plaquette) ; case en écart causée « ecarts-des-comptes » dont chaque ligne est « prouve » : « juste » avec avertissement (choix liasse-ecart-document-gagne), compteur.avertissements (liasse-ecarts-2) ; 36 : réunion de FCI-34-ecart-2 (35) et du lot cases en attente n° 2 (compteur sur la liste d'attente version 4), aucun calcul nouveau ; 35 : comparaison calculé / imprimé / écart en centimes par case, sur la case finale, case non due du 2033-E non comparée (sauf « comparees »), aucun statut changé (FCI-34-ecart-2) ; 34 : 2033-B 259 bloquée par 14, 687, 787 seulement (liasse-259-prefixes), loyer d'un compte 613 listé hors 125 (ligne 146) avec la pièce lue (liasse-125-loyer-piece), tableau 2033-E « non à fournir » sous le seuil, 125 calculée et comparée, jamais due (liasse-2033e-non-a-fournir) (liasse-chelsy-ameliorations-1) ; 33 : statut du journal à cases nommées (conditions de déduction de la prévoyance du gérant, CGI art. 62 et 39-1-1°) posé sur ces cases et leurs totaux, case inconnue = cause globale (FCI-34-471-2) ; 32 : causes globales avec la pièce qui les lève (banque reprise, compte d'attente), pièce entre deux auxiliaires du même collectif lu à l'ouverture posée sur les cases du collectif (FCI-34-causes-1) ; 31 : 2033-D 374, 378, 398, 399, 690 à 693, 780 avec la pièce nommée, 397 à 0 sans crédit de l'exercice sur le capital, « lot suivant » remplacé (liasse-cases-d-1) ; 30 : cases sans règle de compte (0 par absence de compte, reports du 2033-C, pièce nommée), effectifs lus en nombre (cases-sans-regle-1) ; 29 : déficits 2033-D cadre II et cases 346, 356, 360 calculés, 982 reprise de la 870 de la plaquette précédente (deficits-is-1) ; cadre C lu après les déficits ; 28 : taux réduit, chiffre d'affaires, durée et capital repris lus (pme-ca-libere-1) ; 27 : cadre C de la 2065 et impôt sur ce qui est lu (is-cadre-c-1) ; 26 : cause écrite d'une case dont une ligne est une écriture reprise des comptes N-1 approuvés, jamais dite prouvée (chelsy-cause-repris-1) ; 25 : compteur de l'étape 38, justes / en attente d'un papier nommé / bloquantes (chelsy-c2-compteur, statuts inchangés) ; 24 : lignes des corrections fiscales du cadre B tirées des comptes (rf-lignes-1) ; 23 : case appuyée sur un solde de départ repris, jamais juste (reprise-n1-2) ; 22 : cause d'une case relue avec les conditions du notaire (chelsy-cause-case-2) ; 21 : cause écrite d'une case de solde en écart (chelsy-cause-case) ; 20 : raison des cases sci-n1 quand le PV de l'AG de la SCI est lu (chelsy-qp-ag) ; 19 : résultat fiscal 312, 314, 352, 354, 370, 372 calculé (chelsy-rf-formules) ; 18 : montant de la plaquette repris à part, champ repris_depose (FCI-repris-depose-1, statuts inchangés) ; 17 : comptes de chaque case (e48-calc, aucun statut ni montant changé) ; 16 : lignes sci-n sur la ligne 28 de la 2072, motif du PV en sci-n1 (chelsyC2-rf28) ; 15 : impôt nul établi par borne haute du résultat fiscal (chelsyC2-isb) ; 14 : conditions PME capital libéré et détention (C2-FG1b-1) ; 13 : résultat avant IS comparé à la plaquette (C2-37f) ; 12 : effectifs du 2033-E à zéro prouvé (C2-2c6) ; 2 : lignes des corrections fiscales (lot C2-2b3a) ; 3 : don et impôt (2b3b-1) ; 4 : montant 330/350 (2b3b-2) ; 5 : réduction mécénat lue (C2-3a1) ; 6 : cause possible 350, sortie impot (C2-3a2) ; 7 : 2033-C I-II, 2033-D I-A (C2-2c1) ; 8 : 2033-E valeur ajoutée (C2-2d1) ; 9 : 2033-C III, 2033-D I-B à zéro prouvé (C2-2c2) ; 10 : cases une à une à zéro prouvé (C2-2c3) ; 11 : cases du dirigeant (C2-2c4)
export const STATUTS_R1 = ['juste', REPRIS, 'a-prouver', 'ecart', 'erreur-cabinet', 'illisible'];
/** lot FCI-34-ecart-2 : case 982 (870 de la plaquette précédente), reprise, jamais calculée */
const D982 = idCase('2033-D', '982');
/** lot liasse-ecarts-2 : cases de la cause du 2033-E (125 lue sur la cause de 2033-B 242, 146 sur les loyers listés) */
const B242 = idCase('2033-B', '242'), E125 = idCase('2033-E', '125'), E146 = idCase('2033-E', '146');
/** lot FCI-34-ecart-2 (fusion liasse-chelsy-ameliorations-1) : raison de la comparaison d'une case non due du 2033-E */
export const RAISON_NON_DUE = 'case non due, non comparée';
export const RAISON_982 = 'montant repris de la ligne 870 de la plaquette de l\'exercice précédent, pas calculé par l\'appli';
/** lot FCI-repris-depose-1 : source du montant repris de la plaquette (jamais une preuve ; l'accusé de dépôt n'est pas lu) */
export const SOURCE_REPRIS_DEPOSE = 'repris de la plaquette du cabinet, dépôt non prouvé ; jamais une preuve';
export const PHRASE_REPRIS_DEPOSE = 'montant de la plaquette du cabinet repris à part (repris_depose), dépôt non prouvé ; jamais compté juste ni prouvé : statuts et compteur des justes inchangés';
/** @type {string[]} */ export const ATTEND_IS = DEP.attend_is;
const TOTAUX = /** @type {Record<string, { plus?: string[], moins?: string[], comptes?: string[] }>} */ ({ ...DEP.totaux, ...Object.fromEntries(Object.entries(SANS_REGLE.report).map(([k, x]) => [k, { plus: [x.de] }])) });
const RAISON_IS = 'attend l\'écriture d\'IS et de réduction (lot C2-3) : une case de résultat net calculée avant l\'écriture d\'IS n\'est jamais juste';
const CORR_SCI = /** @type {Record<string, string[]>} */ (Object.fromEntries(Object.entries(DEP.corrections || {}).filter(([k]) => !k.startsWith('_'))));
// lot rf-lignes-1 : motifs des lignes du cadre B (config/liasse_is.json › cadre_b, une seule source) ajoutés aux motifs permis ; une
// ligne sans case (journal des SCI absent ou sur un autre jeu) ne touche que les cases d'origine (330, 350) ; « dont » d'une case mère
// lu dans resultat_fiscal_classement (« dont 2033-B|<mère> ») : la case « dont » somme les lignes qui la nomment, la mère toutes les siennes
const CORR = /** @type {Record<string, string[]>} */ ((() => { const m = { ...CORR_SCI }; for (const [id, l] of Object.entries(motifsCadreB())) m[id] = [...new Set([...(m[id] || []), ...l])]; return m; })());
const MERE = /** @type {Record<string, string>} */ (Object.fromEntries(Object.entries(DEP.resultat_fiscal_classement || {}).filter(([k, v]) => !k.startsWith('_') && typeof v === 'string' && v.startsWith('dont ')).map(([k, v]) => [k, v.slice(5).split('|')[1]])));
// lot C2-3a2 : taux de la réduction mécénat (BOI-BIC-RICI-20-30-20 § 1) et plafond fixe des versements (CGI art. 238 bis, 1 ;
// BOI-BIC-RICI-20-30-20 § 10), en centimes : seulement pour dire une cause POSSIBLE d'écart, jamais pour calculer un montant.
// Valeurs : config/fiscalite.json › mecenat.
const tauxMecenat = () => pourcentFiscal('mecenat', 'taux'), plafondMecenat = () => centimesFiscaux('mecenat', 'plafondFixe');
const DIVERS = { '330': 'autres réintégrations diverses non recherchées', '350': 'autres déductions diverses non recherchées ; un produit d\'intégration fiscale (698) n\'est pas vu' };
const RAISON_JUGE = 'accusé de dépôt de la liasse non lu : la plaquette du cabinet reste un juge « à vérifier »';
const GARDER = { bilan: (/** @type {string} */ n) => /^[1-5]/.test(n), resultat: (/** @type {string} */ n) => /^[67]/.test(n) };

/** cases où les règles PEUVENT classer un compte (solde de +1 puis −1 centime ; même fonction classer, aucun 2e moteur) */
function casesPossibles(/** @type {string} */ num, /** @type {any} */ regles) {
  const ids = new Set();
  for (const s of [1, -1]) {
    const comptes = { [num]: { lib: '', debit: s > 0 ? 1 : 0, credit: s < 0 ? 1 : 0 } };
    for (const [groupe, form, garder] of /** @type {const} */ ([['bilan', '2033-A', GARDER.bilan], ['dont', '2033-A', GARDER.bilan], ['resultat', '2033-B', GARDER.resultat], ['dontResultat', '2033-B', (/** @type {string} */ n) => /^6/.test(n)]])) {
      for (const k of Object.keys(classer(comptes, regles[groupe] || [], garder).centimes)) ids.add(idCase(form, k));
    }
  }
  // lot C2-2c1 : lignes des tableaux 2033-C (I, II) et 2033-D (I-A), même priorité que le calcul (les totaux suivent par le graphe R2)
  for (const x of casesAnnexes(num, regles)) ids.add(x);
  // lot C2-2d1 : lignes de règle ET de nature à prouver du cadre « Valeur ajoutée » (2033-E)
  for (const k of casesValeurAjoutee(num, regles.valeur_ajoutee)) ids.add(idCase('2033-E', k));
  return ids;
}

/**
 * Lot e48-calc : comptes de chaque case (numéros triés, uniques) ; une case sans compte n'a pas d'entrée.
 * @param {Record<string, { debit: number, credit: number }>} balance @param {any} c centimesIS @param {any} regles
 * @returns {Map<string, string[]>}
 */
export function comptesDesCases(balance, c, regles) {
  /** @type {Map<string, Set<string>>} */ const m = new Map();
  const mettre = (/** @type {string} */ id, /** @type {string} */ n) => { const s = m.get(id) || new Set(); s.add(String(n)); m.set(id, s); };
  for (const [groupe, form] of /** @type {const} */ ([['bilan', '2033-A'], ['dont', '2033-A'], ['resultat', '2033-B'], ['dontResultat', '2033-B']])) {
    for (const [k, l] of Object.entries((c.details || {})[groupe] || {})) for (const x of /** @type {any[]} */ (l)) mettre(idCase(form, k), x.num);
  }
  for (const [n, x] of Object.entries(balance)) {
    if (x.debit - x.credit === 0) for (const id of casesPossibles(n, regles)) mettre(id, n);
    for (const id of casesAnnexes(n, regles)) mettre(id, n);
    for (const k of casesValeurAjoutee(n, regles.valeur_ajoutee)) mettre(idCase('2033-E', k), n);
  }
  /** @type {Map<string, Set<string>>} */ const fini = new Map();
  const de = (/** @type {string} */ id, vus = new Set()) => {
    if (fini.has(id)) return /** @type {Set<string>} */ (fini.get(id));
    const s = new Set(m.get(id) || []);
    const d = TOTAUX[id];
    if (d && !vus.has(id)) {
      vus.add(id);
      for (const x of [...(d.plus || []), ...(d.moins || [])]) for (const n of de(x, vus)) s.add(n);
      for (const p of d.comptes || []) for (const n of Object.keys(balance)) if (n.startsWith(p)) s.add(n);
    }
    fini.set(id, s); return s;
  };
  /** @type {Map<string, string[]>} */ const out = new Map();
  for (const id of new Set([...m.keys(), ...Object.keys(TOTAUX)])) { const s = de(id); if (s.size) out.set(id, [...s].sort()); }
  return out;
}

/** cases 2033-C / 2033-D (I-A) de la ligne d'un compte @param {string} num @param {any} regles */
function casesAnnexes(num, regles) {
  const li = ligneImmobilisation(num, regles.immobilisations || []), lp = ligneProvision(num, regles.provisions || []);
  return [...(li ? li.cases.map((k) => idCase('2033-C', k)) : []), ...(lp ? lp.cases.map((k) => idCase('2033-D', k)) : [])];
}
// lot C2-2d1 (relecture 1) : cases hors 2033-E d'un compte ; un compte que seule la valeur ajoutée voit reste « sans case connue »
const horsE = (/** @type {string} */ num, /** @type {any} */ regles) => [...casesPossibles(num, regles)].some((id) => !id.startsWith('2033-E|'));
const ANNEXE = (/** @type {{ formulaire: string, cadre: string }} */ lc) => (lc.formulaire === '2033-C' && /^(I|II) - /.test(lc.cadre)) || (lc.formulaire === '2033-D' && lc.cadre.startsWith('I-A '));
const CADRE_VA = 'Valeur ajoutée';
// lot C2-2c2 : cadres prouvés à 0 par l'absence d'opération (config/liasse_is.json › zero_prouve)
const ZP = /** @type {{ formulaire: string, cadre: string, cessions?: boolean, p: string[], raison: string }[]} */ ((req('../../config/liasse_is.json').zero_prouve || {}).cadres || []);
// lot C2-2c3 : cases une à une prouvées à 0 par l'absence de tout compte de leurs préfixes (config/liasse_is.json › zero_prouve › cases)
const ZPC = /** @type {{ formulaire: string, cases: string[], p: string[], raison: string }[]} */ ((req('../../config/liasse_is.json').zero_prouve || {}).cases || []);
const zpDe = (/** @type {{ formulaire: string, cadre: string, case?: string }} */ lc) => ZP.find((z) => z.formulaire === lc.formulaire && z.cadre === lc.cadre) || ZPC.find((z) => z.formulaire === lc.formulaire && z.cases.includes(String(lc.case))) || SANS_REGLE.zero[idCase(lc.formulaire, String(lc.case))] || SANS_REGLE.credits[idCase(lc.formulaire, String(lc.case))] || null;
// cases du cadre jamais calculées (117, 128) et leur raison : config/liasse_is.json › valeur_ajoutee › non_calculees
const NON_CALC_VA = /** @type {Record<string, string>} */ ((req('../../config/liasse_is.json').valeur_ajoutee || {}).non_calculees || {});
const VA = (/** @type {{ formulaire: string, cadre: string, case?: string }} */ lc) => lc.formulaire === '2033-E' && lc.cadre === CADRE_VA && !(String(lc.case) in NON_CALC_VA);

// Lot FCI-34-causes-1 (fiche docs/lancements/LOT-FCI-34-causes-1.json, avis avant code M1 à M4)
const LEVE = 'pièce qui la lève', NON_NOMMEE = 'non nommée en config';
// lot FCI-34-attente-cg-1 : seule une liste d'entrées par ligne (compta/faits/journal-entite.js › poserPiecesAttente) est lue ; un texte unique
// ne nomme pas la pièce de CHAQUE ligne : refusé (« non nommée en config »)
const listeAttente = (/** @type {any} */ cfg, /** @type {string} */ n) => !!(cfg && cfg.leve_attente && Array.isArray(cfg.leve_attente[n]));
/**
 * Lot FCI-34-attente-cg-2, relecture 1 (G1) : la référence « dépend de compte <n> à prouver » n'est lue par compte() (liasse-etape38.js) que
 * sur les jambes à prouver ; elle n'est donc écrite que si TOUTES les jambes du compte d'attente de l'exercice (à-nouveau compris) sont
 * « a-prouver », une seule par écriture, et que l'écriture porte la pièce nommée pour ce compte (pieceManque.compte = n, cas écrit,
 * journal-entite.js › poserPiecesAttente). Une jambe prouvée, reliée, reprise ou sans pièce : faux (la cause bloquante d'origine reste).
 * @param {any} journal @param {string} n
 */
const jambesAttenteNommees = (journal, n) => {
  let nb = 0;
  for (const e of (journal && journal.ecritures) || []) {
    const ys = ((e && e.lignes) || []).filter((/** @type {any} */ y) => y && String(y.compte) === n);
    if (!ys.length) continue;
    const m = e.pieceManque;
    if (ys.length !== 1 || ys[0].statut !== 'a-prouver' || !m || typeof m.cas !== 'string' || !m.cas.trim() || String(m.compte) !== n) return false;
    nb++;
  }
  return nb > 0;
};
/**
 * Lot FCI-34-attente-cg-1 (fiche (a), avis M1, F1) : segments de la cause globale « banque reprise du cabinet » quand le statut porte ses
 * contrôles en champ structuré lisible : segment fixe (contexte lié), un segment par contrôle faux (hors liste, bloquant), le texte d'un
 * contrôle non vérifié tel quel (seul SOLDE_NON_VERIFIE est un contexte lié), puis la pièce qui la lève, « (recherche non notée) » sans
 * preuve de la recherche. Champ absent ou illisible : null (l'ancien texte entier est écrit, bloquant). @param {any} s @returns {string | null}
 */
function causeBanque(s) {
  const c = s.controles;
  if (s.quoi !== 'banque reprise du cabinet' || !Array.isArray(c) || !c.length || !c.every((/** @type {any} */ x) => x && typeof x.texte === 'string' && x.texte.trim() && !/[;]/.test(x.texte) && [true, false, null].includes(x.ok))) return null;
  const leve = typeof s.leve === 'string' && s.leve.trim() ? `${s.leve}${s.recherche_notee === true ? '' : ' (recherche non notée)'}` : NON_NOMMEE;
  return [SEGMENT_BANQUE, ...c.filter((/** @type {any} */ x) => x.ok !== true).map((/** @type {any} */ x) => (x.ok === null ? x.texte : `${FAUX_BANQUE} : ${x.texte}`)), `${LEVE} : ${leve}`].join(' ; ');
}
/** lot FCI-34-attente-cg-1 : segment fixe de la cause (texte du contexte lié C-BANQUE-REPRISE de la liste commune des papiers en attente) */
export const SEGMENT_BANQUE = 'banque reprise du cabinet : mouvements repris du grand livre du cabinet, non prouvés (aucun compte cité)';
const FAUX_BANQUE = 'contrôle de la banque reprise faux';
/** compte auxiliaire (code de tiers, pas un numéro du plan de comptes) @param {string} n */
const estAux = (n) => !/^\d+$/.test(n);
/**
 * Collectif d'un auxiliaire LU dans les lignes d'ouverture du journal (aux égal au texte exact), jamais pris dans un réglage ni déduit du nom.
 * @param {string} aux @param {any[]} ouvertures @returns {{ collectif: string | null, raison: string | null }}
 */
function collectifLu(aux, ouvertures) {
  const cols = new Set();
  for (const e of ouvertures) for (const l of (e && e.lignes) || []) if (l && l.aux !== null && l.aux !== undefined && String(l.aux) === aux) cols.add(String(l.compte));
  if (!cols.size) return { collectif: null, raison: 'collectif de l\'auxiliaire non lu' };
  if (cols.size > 1) return { collectif: null, raison: 'auxiliaire sur deux collectifs à l\'ouverture' };
  return { collectif: /** @type {string} */ ([...cols][0]), raison: null };
}
/**
 * Pièce limitable aux cases d'un collectif : lignes lues (compte non vide, montants entiers ≥ 0, un seul sens par ligne, mêmes comptes que le
 * statut), exactement deux lignes, un débit et un crédit égaux, deux auxiliaires distincts, chacun sur un seul collectif lu à l'ouverture, le
 * même (texte exact), qui a une case. Sinon la raison (la cause reste globale).
 * @param {any} s @param {any[]} ouvertures @param {any} regles @returns {{ collectif: string | null, raison: string | null }}
 */
function entreAuxiliaires(s, ouvertures, regles) {
  const non = (/** @type {string} */ raison) => ({ collectif: null, raison });
  const L = s.lignes;
  const lisible = Array.isArray(L) && L.length > 0 && L.every((/** @type {any} */ l) => l && typeof l.compte === 'string' && l.compte.trim() !== '' && Number.isInteger(l.debit) && Number.isInteger(l.credit) && l.debit >= 0 && l.credit >= 0 && (l.debit > 0) !== (l.credit > 0));
  if (!lisible) return non('lignes illisibles');
  const cites = new Set((s.comptes || []).map(String)), deL = new Set(L.map((/** @type {any} */ l) => l.compte));
  if (cites.size !== deL.size || [...cites].some((n) => !deL.has(n))) return non('lignes illisibles');
  if (L.length > 2) return non('plus de deux lignes');
  const d = L.find((/** @type {any} */ l) => l.debit > 0), c = L.find((/** @type {any} */ l) => l.credit > 0);
  if (L.length !== 2 || !d || !c) return non('pièce non équilibrée');
  if (d.debit !== c.credit) return non('montants inégaux');
  if (d.compte === c.compte) return non('deux auxiliaires distincts attendus');
  if (!estAux(d.compte) || !estAux(c.compte)) return non('ligne hors auxiliaire');
  const cd = collectifLu(d.compte, ouvertures), cc = collectifLu(c.compte, ouvertures);
  if (!cd.collectif) return non(/** @type {string} */ (cd.raison));
  if (!cc.collectif) return non(/** @type {string} */ (cc.raison));
  if (cd.collectif !== cc.collectif) return non('collectifs différents');
  if (!horsE(cd.collectif, regles)) return non('collectif sans case');
  return { collectif: cd.collectif, raison: null };
}

/** raison d'une case hors du périmètre calculé (jamais un 0 déduit) */
function raisonHors(/** @type {{ formulaire: string, cadre: string, case?: string }} */ c) {
  const sr = SANS_REGLE.raisons[idCase(c.formulaire, String(c.case))];
  if (sr) return sr;
  if (c.formulaire === '2033-A' || (c.formulaire === '2033-B' && c.cadre.startsWith('A'))) return 'aucune règle de compte pour cette case (config/liasse_is.json) : valeur non calculée';
  if (c.formulaire === '2033-B') return 'résultat fiscal : corrections fiscales (lot 2b3) et IS (lot C2-3)';
  if (c.formulaire === '2033-C' || c.formulaire === '2033-D') return 'case du 2033-C ou du 2033-D sans règle de compte : valeur non calculée';
  if (c.formulaire === '2033-E' && c.cadre === CADRE_VA && c.case && c.case in NON_CALC_VA) return NON_CALC_VA[c.case];
  if (c.formulaire === '2033-E') return 'case sans compte (R6) : effectifs, valeur ajoutée, CVAE à lire sur pièce';
  return 'IS et récapitulation de la 2065 : lot C2-3';
}

/**
 * @param {{ an: number, cfg: { comptes?: Record<string, string>, comptes_a_prouver?: Record<string, string>, alternatives?: Record<string, string[]>, od?: { is?: { compte?: string } } },
 *   journal: { balance: Record<string, { debit: number, credit: number, solde: number, statut: string, a_prouver?: number }>, statuts: { quoi: string, statut: string, raison?: string | null, comptes?: string[], cases?: string[], leve?: string | null, lignes?: { compte: string, debit: number, credit: number }[] }[], ecritures?: { origine?: string, source?: string, lignes?: { compte: string, debit: number, credit: number }[] }[],
 *     controles: { ok: boolean, a_prouver?: { compte: string }[], soldes_banque?: { compte: string, date: string, egal: boolean }[] } } | null,
 *   liasse: { cases: Record<string, { etat: string, centimes?: number }>, a_prouver?: string[] } | null, regles: any,
 *   corrections?: { lignes: { sci?: string, motif: string, case: string | null, centimes: number | null, raison: string }[] }, jur?: any,
 *   borne?: { borne: number | null, etabli: boolean, raison: string | null, detail: Record<string, number> | null } | null, raisonPlaquette?: string[] | null,
 *   n1?: { cases: Record<string, { etat: string, centimes?: number }>, a_prouver?: string[] } | null, transferts?: { montant: number, nombre: number } | null,
 *   entite?: string | null, pieces?: { sha: string, effet: string | null }[] | null, reglesEntite?: any, comparer?: boolean, regleDocument?: boolean }} e
 *   lot liasse-chelsy-ameliorations-1 : entite = identifiant de config/journal-entites.json ; pieces = pièces du loyer lues et contrôlées
 *   (api/_compta_liasse_entite.js, null = non lues) ; reglesEntite = config/liasse-entite-regles.json (essais : réglage inventé)
 *   comparer : false = sans le champ « comparaison » (lot FCI-34-ecart-2, jumeau de statut des tests)
 *   regleDocument : false = sans le passage à « juste » du choix liasse-ecart-document-gagne (lot liasse-ecarts-2, jumeau des tests deepEqual)
 */
export function casesEntite({ an, cfg: brut, journal, liasse, regles, corrections, jur = null, borne = null, raisonPlaquette = null, n1 = null, transferts = null, entite = null, pieces = null, reglesEntite = REGLES_ENTITE, comparer = true, regleDocument = true }) {
  // lot chelsy-sci-compte-2 : comptes courants des SCI décidés lus dans le jeu journal (jamais recalculés) ; journal sans décision : réglage brut
  const cfg = cfgSelonJournal(brut, journal);
  const balance = (journal && journal.balance) || {};
  /** @type {string[]} */ const global = [];
  /** @type {Map<string, string[]>} */ const raisons = new Map();
  const marquer = (/** @type {string} */ id, /** @type {string} */ r) => { const l = raisons.get(id) || []; if (!l.includes(r)) l.push(r); raisons.set(id, l); };
  const contaminer = (/** @type {string} */ num, /** @type {string} */ r) => { for (const id of casesPossibles(num, regles)) marquer(id, r); };
  // lot reprise-n1-2 : cases qui s'appuient sur un solde de départ repris : pas un doute, mais jamais « juste »
  /** @type {Map<string, Set<string>>} */ const reprises = new Map();
  const reprendre = (/** @type {string} */ id, /** @type {string} */ r) => { const s = reprises.get(id) || new Set(), n = s.size; reprises.set(id, s.add(r)); return s.size > n; };

  // montants (centimes) par la source unique
  /** @type {Record<string, { lib: string, debit: number, credit: number }>} */ const comptes = {};
  for (const [n, x] of Object.entries(balance)) comptes[n] = { lib: '', debit: x.debit, credit: x.credit };
  const c = centimesIS(comptes, regles);
  // lot C2-2c1 : à-nouveaux lus sur les écritures d'origine « ouverture » du journal (jamais déduits d'un solde)
  const ecr = (journal && journal.ecritures) || [];
  const ouvertures = ecr.filter((/** @type {any} */ e) => e.origine === 'ouverture');
  /** @type {Record<string, any>} */ const comptesO = {};
  for (const [n, x] of Object.entries(comptes)) comptesO[n] = { ...x, ouverture: { debit: 0, credit: 0 } };
  for (const e of ouvertures) for (const l of e.lignes || []) if (comptesO[l.compte]) { comptesO[l.compte].ouverture.debit += l.debit; comptesO[l.compte].ouverture.credit += l.credit; }
  const ann = centimesAnnexes(comptesO, regles);
  const VAR = regles.valeur_ajoutee || null;
  const va = centimesValeurAjoutee(comptes, VAR);
  // contributeurs d'une case (comptes de solde non nul classés dedans) : une case sans contributeur prouvée vaut 0 (R1 : aucune écriture
  // ni à-nouveau sur ses préfixes), sinon null
  /** @type {Map<string, number>} */ const contributeurs = new Map();
  for (const [groupe, form] of /** @type {const} */ ([['bilan', '2033-A'], ['dont', '2033-A'], ['resultat', '2033-B'], ['dontResultat', '2033-B']])) {
    for (const [k, l] of Object.entries(c.details[groupe] || {})) contributeurs.set(idCase(form, k), (contributeurs.get(idCase(form, k)) || 0) + /** @type {any[]} */ (l).length);
  }
  for (const n of Object.keys(balance)) for (const id of casesAnnexes(n, regles)) contributeurs.set(id, (contributeurs.get(id) || 0) + 1);
  for (const [k, nb] of Object.entries(va.contributeurs)) contributeurs.set(idCase('2033-E', k), (contributeurs.get(idCase('2033-E', k)) || 0) + nb);

  // causes globales (toutes les cases calculées à prouver)
  if (!journal) global.push('journal de l\'exercice absent');
  else {
    // lot FCI-34-causes-1 : statut qui porte le champ « leve » (pièce qui lève la cause, lue en config par le journal) : nommée, ou « non nommée en config »
    for (const s of journal.statuts || []) if (s.statut !== 'prouve' && !(Array.isArray(s.comptes) && s.comptes.length) && !(Array.isArray(s.cases) && s.cases.length)) global.push(causeBanque(s) || `${s.quoi} : ${s.raison || 'à prouver'} (aucun compte cité)${s.leve === undefined ? '' : ` ; ${LEVE} : ${typeof s.leve === 'string' && s.leve.trim() ? s.leve : NON_NOMMEE}`}`);
    if (!journal.controles || !journal.controles.ok) global.push('contrôles du journal faux (équilibre, lignes de banque, soldes, refus)');
    const soldes = (journal.controles && journal.controles.soldes_banque) || [];
    if (!Object.keys(cfg.comptes || {}).length) global.push('aucun compte de banque en réglage : soldes au 31/12 non contrôlés');
    for (const id of Object.keys(cfg.comptes || {})) if (!soldes.some((s) => s.compte === id && s.date === `${an}-12-31` && s.egal)) global.push(`compte de banque ${id} : solde du journal au 31/12 non égal au relevé ou absent`);
    const lignes = (journal.controles && journal.controles.a_prouver) || [];
    for (const [n, x] of Object.entries(balance)) {
      // lot FCI-34-causes-1 : cause toujours globale (la contrepartie peut être n'importe quel compte), avec la pièce qui la lève lue en config
      if (n.startsWith('47') && (x.solde !== 0 || x.statut !== 'prouve' || lignes.some((y) => y.compte === n))) global.push(listeAttente(brut, n) && jambesAttenteNommees(journal, n) ? `dépend de compte ${n} à prouver` : `compte d'attente ${n} : nature inconnue ; ${LEVE} : ${NON_NOMMEE}`); // lot FCI-34-attente-cg-1 : chaque ligne avec sa pièce, règle compte() de l'étape 38
      if (!/^[1-7]/.test(n)) global.push(`compte ${n} hors des classes 1 à 7 : aucune case`);
    }
  }
  const td = Object.values(balance).reduce((t, x) => t + x.debit, 0), tc = Object.values(balance).reduce((t, x) => t + x.credit, 0);
  const actifPassif = c.A['110'] - c.A['112'] - c.A['180'];
  const controles = { equilibre: td === tc, tous_classes: !c.nonClasses.bilan.length && !c.nonClasses.resultat.length, actif_passif: actifPassif === 0 };
  if (!controles.equilibre) global.push('balance déséquilibrée');
  if (!controles.tous_classes) global.push('compte sans case (config/liasse_is.json)');
  if (!controles.actif_passif) global.push('110 − 112 − 180 non nul avant IS');

  // causes par case
  if (journal) {
    const lignes = (journal.controles && journal.controles.a_prouver) || [];
    for (const [n, x] of Object.entries(balance)) {
      const doute = lignes.some((y) => y.compte === n);
      if (x.statut === 'prouve' && !doute) continue;
      if (!horsE(n, regles)) global.push(`compte ${n} à prouver sans case connue`);
      if (x.statut === REPRIS && !doute) { for (const id of casesPossibles(n, regles)) reprendre(id, `compte ${n} repris des comptes de l'exercice précédent approuvés`); continue; }
      contaminer(n, `compte ${n} à prouver`);
    }
    /** @type {{ aux: Set<string>, cause: string }[]} */ const entreAux = [];
    // lot FCI-34-471-2 (M3) : statut à cases nommées (champ « cases ») : posé sur chaque case connue, ses totaux suivent ; case inconnue = globale
    const IDS = new Set(LIASSE_CASES.cases.map((x) => idCase(x.formulaire, x.case)));
    for (const s of journal.statuts || []) {
      if (s.statut === 'prouve' || !Array.isArray(s.cases) || !s.cases.length) continue;
      for (const id of s.cases.map(String)) { if (IDS.has(id)) marquer(id, `${s.quoi} : ${s.raison || 'à prouver'}`); else global.push(`${s.quoi} : ${s.raison || 'à prouver'} (case ${id} inconnue de la liasse)`); }
    }
    for (const s of journal.statuts || []) {
      if (s.statut === 'prouve') continue;
      const quoi = `${s.quoi} : ${s.raison || 'à prouver'}`;
      for (const n of s.comptes || []) contaminer(n, quoi);
      // un statut qui ne touche aucune case connue (comptes que nulle règle ne classe) ne doit pas disparaître sans bruit ; lot FCI-34-causes-1 :
      // sauf une pièce entre deux auxiliaires du même collectif lu à l'ouverture (posée sur les cases du collectif, deux sens), sinon la raison est dite
      if (s.comptes && s.comptes.length && !(s.comptes.some((n) => horsE(n, regles)))) {
        const x = entreAuxiliaires(s, ouvertures, regles);
        if (!x.collectif) { global.push(`${quoi} (comptes cités sans case : ${x.raison})`); continue; }
        const cause = `${s.quoi} : écriture entre deux auxiliaires du même collectif ${x.collectif}, effet net nul sur le collectif ; acte de TUP ou annonce légale à fournir`;
        contaminer(x.collectif, cause);
        entreAux.push({ aux: new Set(s.comptes.map(String)), cause });
        continue;
      }
      // lot FCI-34-causes-1 : pièce lue (lignes recopiées par le journal) qui mêle comptes généraux et auxiliaires : un auxiliaire va aux cases de son
      // collectif lu à l'ouverture ; collectif non lu : cause globale (jamais un effet supposé)
      if (Array.isArray(s.lignes)) for (const n of (s.comptes || []).map(String)) {
        if (horsE(n, regles) || !estAux(n)) continue;
        const c = collectifLu(n, ouvertures);
        if (c.collectif && horsE(c.collectif, regles)) contaminer(c.collectif, quoi);
        else global.push(`${quoi} (compte ${n} sans case : ${c.raison || 'collectif sans case'})`);
      }
    }
    // M3 : toute autre pièce à prouver qui cite un auxiliaire d'une pièce entre auxiliaires reçoit aussi sa cause (créance douteuse du même client)
    for (const d of entreAux) for (const s of journal.statuts || []) {
      if (s.statut === 'prouve' || !(s.comptes || []).some((n) => d.aux.has(String(n))) || (s.comptes || []).every((n) => d.aux.has(String(n)))) continue;
      for (const n of (s.comptes || []).map(String)) {
        if (horsE(n, regles)) contaminer(n, d.cause);
        else if (estAux(n)) { const c = collectifLu(n, ouvertures); if (c.collectif) contaminer(c.collectif, d.cause); }
      }
    }
  }
  for (const [n, r] of Object.entries(cfg.comptes_a_prouver || {})) {
    const alt = (cfg.alternatives || {})[n];
    if (!alt || !alt.length) { global.push(`compte ${n} : classement incertain sans alternative en config (${r})`); continue; }
    for (const x of [n, ...alt]) contaminer(x, `compte ${n} : ${r}`);
  }
  // lot C2-2c1 : garde-fous des tableaux 2033-C / 2033-D (plan-c2-2c1.md v2)
  const C_ = (/** @type {string[]} */ l) => l.map((k) => idCase('2033-C', k));
  // comptes connus de toutes les sources (balance, statuts du journal, config à prouver et alternatives)
  const connus = new Set([...Object.keys(balance), ...((journal && journal.statuts) || []).flatMap((x) => x.comptes || []), ...Object.keys(cfg.comptes_a_prouver || {}), ...Object.values(cfg.alternatives || {}).flat()]);
  const IDS_C = LIASSE_CASES.cases.filter((x) => x.formulaire === '2033-C' && /^(I|II) - /.test(x.cadre)).map((x) => idCase(x.formulaire, x.case));
  for (const n of connus) if (/^2/.test(n) && !casesAnnexes(n, regles).length) for (const id of IDS_C) marquer(id, `compte ${n} de classe 2 sans ligne du tableau 2033-C (config/liasse_is.json)`);
  if ([...connus].some((n) => /^2[67]9/.test(n))) for (const id of C_(['480', '482', '484', '486'])) marquer(id, 'versements restant à effectuer (269 / 279) : non déduits des immobilisations financières');
  if ([...connus].some((n) => /^23[27]/.test(n))) for (const id of C_(['410', '412', '414', '416', '470', '472', '474', '476'])) marquer(id, 'immobilisation incorporelle en cours (232 / 237) classée en corporelle par la règle');
  // lot FCI-34-ecart-2 : cases des à-nouveaux absents, reconnues par cet ensemble (jamais par le texte de la raison) ; la comparaison y refuse le montant
  /** @type {Map<string, string>} */ const sansANouveaux = new Map();
  const sansAN = (/** @type {string} */ id, /** @type {string} */ r) => { marquer(id, r); if (!sansANouveaux.has(id)) sansANouveaux.set(id, r); };
  if (journal && !ouvertures.length) {
    for (const r of regles.immobilisations || []) for (const k of [r.brut, r.amort].filter(Boolean)) for (const i of [0, 3]) sansAN(idCase('2033-C', k[i]), 'à-nouveaux absents du journal');
    for (const r of regles.provisions || []) for (const i of [0, 3]) sansAN(idCase('2033-D', r.cases[i]), 'à-nouveaux absents du journal');
  }
  for (const e of ecr) {
    if (e.origine === 'ouverture') continue;
    /** @type {Map<string, { d: boolean, c: boolean, ids: string[] }>} */ const parTableau = new Map();
    for (const l of e.lignes || []) {
      const li = ligneImmobilisation(l.compte, regles.immobilisations || []), lp = ligneProvision(l.compte, regles.provisions || []);
      for (const [t, x, f] of /** @type {const} */ ([[li && li.type, li, '2033-C'], ['provision', lp, '2033-D']])) {
        if (!x || !t) continue;
        const g = parTableau.get(t) || { d: false, c: false, ids: [] };
        if (l.debit > 0) g.d = true; if (l.credit > 0) g.c = true;
        g.ids.push(idCase(f, x.cases[1]), idCase(f, x.cases[2])); parTableau.set(t, g);
      }
    }
    const extourne = String(e.source || '').startsWith('extourne-'); // préfixe des sources d'extourne écrit par compta/faits/journal-entite.js
    for (const g of parTableau.values()) if ((g.d && g.c) || extourne) for (const id of g.ids) marquer(id, extourne ? 'extourne sur un compte du tableau : mouvements bruts non séparés' : 'virement de poste à poste ou contre-passation : mouvements bruts non séparés');
  }
  // lot C2-2d1 : nature à prouver (colonne 3 du plan) et comptes 60-65 / 70-75 sans règle : jamais un 0 lu
  /** @type {Set<string>} */ const sansValeurVA = new Set();
  // lot FCI-34-ecart-2 : raison posée avec chaque refus du montant (la première), lue par la comparaison
  /** @type {{ va: Map<string, string>, zp: Map<string, string>, sm: Map<string, string> }} */ const raisonRefus = { va: new Map(), zp: new Map(), sm: new Map() };
  const refusRaison = (/** @type {'va' | 'zp' | 'sm'} */ k, /** @type {string} */ id, /** @type {string} */ r) => { if (!raisonRefus[k].has(id)) raisonRefus[k].set(id, r); };
  const IDS_VA = LIASSE_CASES.cases.filter((x) => VA(x)).map((x) => idCase(x.formulaire, x.case));
  const loyers = loyersEntite({ an, entite, pieces, regle: reglesEntite && reglesEntite.loyers, balance, lignes: (journal && journal.controles && journal.controles.a_prouver) || [] });
  if (VAR) for (const n of connus) {
    for (const nr of VAR.nature) if (nr.p.some((/** @type {string} */ x) => n.startsWith(x))) {
      // lot liasse-chelsy-ameliorations-1 : seule exception à la nature des loyers (ligne 146) : compte 613 listé, pièce prouvée
      if (nr.cases.includes('146') && loyers.lus.has(n)) continue;
      if (nr.cases.includes('146') && loyers.refus.has(n)) for (const k of nr.cases) marquer(idCase('2033-E', k), `compte ${n} : ${loyers.refus.get(n)}`);
      for (const k of nr.cases) marquer(idCase('2033-E', k), `compte ${n} : ${nr.raison}`);
      for (const k of nr.sans_valeur ? nr.cases : (nr.sans_valeur_cases || [])) { sansValeurVA.add(idCase('2033-E', k)); refusRaison('va', idCase('2033-E', k), `compte ${n} : ${nr.raison}`); }
    }
    if (horsRegleValeurAjoutee(n, VAR)) for (const id of IDS_VA) marquer(id, `compte ${n} sans ligne ni exclusion de la valeur ajoutée (config/liasse_is.json › valeur_ajoutee)`);
  }
  // lot C2-2c2 : signes d'opération (plan-c2-2c2.md v2) : tout le cadre à prouver, jamais un 0 lu
  for (const z of ZP) {
    const ids = LIASSE_CASES.cases.filter((x) => x.formulaire === z.formulaire && x.cadre === z.cadre).map((x) => idCase(x.formulaire, x.case));
    const m = (/** @type {string} */ r) => { for (const id of ids) { marquer(id, r); refusRaison('zp', id, r); } };
    for (const n of connus) if (z.p.some((x) => n.startsWith(x))) m(z.raison.replace('{n}', n));
    if (!z.cessions) continue;
    const mouv = ecr.filter((/** @type {any} */ e) => e.origine !== 'ouverture').flatMap((/** @type {any} */ e) => e.lignes || []);
    for (const l of mouv) {
      if (l.credit > 0 && /^2/.test(l.compte) && !/^2[89]/.test(l.compte)) m(`crédit sur l'immobilisation ${l.compte} dans l'année : sortie d'actif possible, plus et moins-values non calculées`);
      if (l.debit > 0 && /^28/.test(l.compte)) m(`débit sur l'amortissement ${l.compte} dans l'année : sortie d'actif possible`);
      const alt = (cfg.alternatives || {})[l.compte] || [];
      if (l.credit > 0 && alt.some((x) => /^2/.test(x) && !/^2[89]/.test(x))) m(`compte ${l.compte} crédité dans l'année, classement possible en ${alt.join(' / ')} (config alternatives) : remboursement = sortie d'actif possible`);
    }
    if (journal && !ecr.length && [...connus].some((n) => /^2/.test(n) || ((cfg.alternatives || {})[n] || []).some((x) => /^2/.test(x)))) m('écritures du journal absentes : mouvements des immobilisations non vus');
    if ([...connus].some((n) => /^27/.test(n)) && [...connus].some((n) => /^76/.test(n))) m('titres immobilisés (27) et produits financiers (76) : distribution ou répartition de fonds (régularisations) possible');
  }
  // un compte parent d'un préfixe peut le nourrir : il le voit aussi (compteVu)
  for (const z of ZPC) for (const n of connus) if (z.p.some((x) => compteVu(n, x))) for (const k of z.cases) { marquer(idCase(z.formulaire, k), z.raison.replace('{n}', n)); refusRaison('zp', idCase(z.formulaire, k), z.raison.replace('{n}', n)); }
  // relecture 1 : sans à-nouveaux, un solde ancien de bilan (classes 1 à 5) n'est pas vu : l'absence de compte ne prouve rien
  if (journal && !ouvertures.length) for (const z of ZPC) if (z.p.some((x) => /^[1-5]/.test(x))) for (const k of z.cases) sansAN(idCase(z.formulaire, k), 'à-nouveaux absents du journal : soldes anciens non vus');
  // lot cases-sans-regle-1 : à prouver sans montant dès qu'un compte peut nourrir la case (centimes de la case d'origine, avant arrondi)
  /** @type {Set<string>} */ const sansMontant = new Set();
  for (const x of raisonsSansRegle({ connus, ouvertures: ouvertures.length > 0, montant: (id) => ann.C[id.split('|')[1]] || 0,
    debits: ecr.filter((/** @type {any} */ e) => e.origine !== 'ouverture').flatMap((/** @type {any} */ e) => (e.lignes || []).filter((/** @type {any} */ l) => l.debit !== 0 || l.credit < 0).map((/** @type {any} */ l) => String(l.compte))) })) { marquer(x.id, x.raison); sansMontant.add(x.id); refusRaison('sm', x.id, x.raison); }
  // lot liasse-cases-d-1 : 0 seulement sans crédit de l'exercice sur les comptes de la case (statuts, réglages et alternatives compris)
  for (const x of raisonsCredits({ ecritures: ecr, cites: [...((journal && journal.statuts) || []).flatMap((/** @type {any} */ y) => y.comptes || []), ...Object.keys(cfg.comptes_a_prouver || {}), ...Object.values(cfg.alternatives || {}).flat()] })) { marquer(x.id, x.raison); sansMontant.add(x.id); refusRaison('sm', x.id, x.raison); }
  for (const id of ATTEND_IS) marquer(id, RAISON_IS);
  const calcule = new Set([...contributeurs.keys(), ...Object.keys(TOTAUX)]);
  for (const g of ['bilan', 'dont']) for (const r of regles[g] || []) calcule.add(idCase('2033-A', r.case));
  for (const g of ['resultat', 'dontResultat']) for (const r of regles[g] || []) calcule.add(idCase('2033-B', r.case));
  for (const k of Object.keys(ann.C)) calcule.add(idCase('2033-C', k));
  for (const k of Object.keys(ann.D)) calcule.add(idCase('2033-D', k));
  for (const k of Object.keys(va.cases)) calcule.add(idCase('2033-E', k));
  for (const lc of LIASSE_CASES.cases) if (zpDe(lc)) calcule.add(idCase(lc.formulaire, lc.case));
  /** @type {Map<string, { formulaire: string, cadre: string, case: string }>} */ const parId = new Map(LIASSE_CASES.cases.map((x) => [idCase(x.formulaire, x.case), x]));
  // case calculée = dans le périmètre 2033-A ou 2033-B cadre A ET classée par une règle, un compte ou un total ; toute autre case est
  // « a-prouver » sans valeur (R6) et un total qui la lit l'est aussi (R2) : jamais lue pour 0
  const estCalculee = (/** @type {string} */ id) => { const lc = parId.get(id); return !!lc && calcule.has(id) && (lc.formulaire === '2033-A' || (lc.formulaire === '2033-B' && lc.cadre.startsWith('A')) || ANNEXE(lc) || VA(lc) || !!zpDe(lc)); };
  // dépendances : un total qui lit une case à prouver ou non calculée est à prouver (jusqu'à stabilité)
  for (let change = true; change;) {
    change = false;
    for (const [id, d] of Object.entries(TOTAUX)) {
      const sources = [...(d.plus || []), ...(d.moins || [])].filter((x) => raisons.has(x) || !estCalculee(x));
      for (const x of [...(d.plus || []), ...(d.moins || [])]) if (reprises.has(x) && reprendre(id, `dépend de ${x} repris`)) change = true;
      if (d.comptes) for (const p of d.comptes) for (const [n, x] of Object.entries(balance)) if (n.startsWith(p) && x.statut !== 'prouve') {
        if (x.statut !== REPRIS) sources.push(`compte ${n}`); else if (reprendre(id, `dépend du compte ${n} repris`)) change = true;
      }
      for (const s of sources) { const r = `dépend de ${s} à prouver`; if (!(raisons.get(id) || []).includes(r)) { marquer(id, r); change = true; } }
    }
  }

  for (const x of reportsAProuver((id) => raisons.get(id))) { if (x.raison) marquer(x.id, x.raison); if (x.sans_montant) { sansMontant.add(x.id); if (x.raison) refusRaison('sm', x.id, x.raison); } }
  const valeur = (/** @type {string} */ id0) => { const id = SANS_REGLE.report[id0] ? SANS_REGLE.report[id0].de : id0; const [f, k] = id.split('|'); const v = zpDe(parId.get(id) || { formulaire: '', cadre: '' }) ? 0 : f === '2033-A' ? (k in c.A ? c.A[k] : c.dontA[k]) : f === '2033-C' ? ann.C[k] : f === '2033-D' ? ann.D[k] : f === '2033-E' ? va.cases[k] : (k in c.B ? c.B[k] : c.dontB[k]); return v || 0; };

  // valeur de l'appli : null pour une case à prouver dont rien n'est connu (journal absent, aucun compte, ou un total dont une
  // composante est null) ; jamais un 0 par défaut (R3)
  /** @type {Map<string, number | null>} */ const memo = new Map();
  const appliDe = (/** @type {string} */ id) => {
    if (memo.has(id)) return /** @type {number | null} */ (memo.get(id));
    memo.set(id, null);
    let v = /** @type {number | null} */ (arrondiEuro(valeur(id)));
    const aProuver = global.length > 0 || raisons.has(id);
    if (!journal || sansValeurVA.has(id) || sansMontant.has(id)) v = null;
    else if (aProuver && id in TOTAUX) { const d = TOTAUX[id]; if ([...(d.plus || []), ...(d.moins || [])].some((x) => !estCalculee(x) || appliDe(x) === null)) v = null; }
    else if (aProuver && !((contributeurs.get(id) || 0) > 0)) v = null;
    memo.set(id, v); return v;
  };
  /** @type {Record<string, any>} */ const cases = {};
  for (const lc of LIASSE_CASES.cases) {
    const id = idCase(lc.formulaire, lc.case);
    const p = liasse && liasse.cases ? liasse.cases[id] : null;
    const eff = SANS_REGLE.effectifs.includes(id) ? effectifPlaquette(p) : null; // comparé en nombre
    const lisible = eff && eff.nombre !== null ? true : !!p && (p.etat === 'imprime' || p.etat === 'vide-ancre') && Number.isInteger(p.centimes) && /** @type {number} */ (p.centimes) % 100 === 0;
    const imprime = eff && eff.nombre !== null ? eff.nombre : lisible ? /** @type {number} */ (p && p.centimes) / 100 : null;
    const base = { imprime, juge: 'a-verifier', raison_juge: RAISON_JUGE, cause: null };
    if (!estCalculee(id)) {
      cases[id] = { ...base, appli: null, statut: 'a-prouver', raison: raisonHors(lc) }; continue;
    }
    const r = [...global, ...(raisons.get(id) || [])];
    const appli = appliDe(id);
    if (r.length) { cases[id] = { ...base, appli, statut: 'a-prouver', raison: r.join(' ; ') }; continue; }
    if (!lisible) { cases[id] = { ...base, appli, statut: 'illisible', raison: eff && eff.raison ? eff.raison : liasse ? `case de la plaquette ${p ? p.etat : 'absente'} : non comparée` : 'plaquette de l\'exercice absente' }; continue; }
    const rep = reprises.get(id);
    if (appli === imprime) cases[id] = rep ? { ...base, appli, statut: REPRIS, raison: `égal à la plaquette, jamais prouvé : ${[...rep].join(' ; ')}` } : { ...base, appli, statut: 'juste', raison: null };
    else cases[id] = { ...base, appli, statut: 'ecart', raison: eff ? `effectif : appli ${appli}, plaquette ${imprime} : écart sans cause écrite` : `appli ${appli} €, plaquette ${imprime} € : écart sans cause écrite` };
  }
  // lot FCI-34-ecart-2 : cases dont le montant est réécrit après la boucle (corrections fiscales, résultat fiscal, déficits, cadre C)
  /** @type {Set<string>} */ const reecrites = new Set();
  const reecrire = (/** @type {Record<string, any>} */ o) => { for (const id of Object.keys(o)) { if (o[id] !== cases[id]) reecrites.add(id); cases[id] = o[id]; } };
  // lots C2-2b3a / 2b3b-2 : cases nourries par les corrections fiscales (config liasse-dependances › corrections) : toujours « a-prouver » ;
  // montant = somme des lignes de la case arrondie une fois, seulement si toutes sont chiffrées (entiers ≥ 0), aucune ligne de case
  // inconnue, aucun motif non permis ; sinon null (jamais 0). Raisons = causes globales + lignes + résultat ; plaquette = comparaison.
  if (corrections) {
    for (const [id, motifs] of Object.entries(CORR)) {
      const k = id.split('|')[1], x = cases[id];
      if (!x) continue;
      const mere = MERE[id] || null; // lot rf-lignes-1 : case « dont » : lignes de la mère qui la nomment
      const siens = (/** @type {any} */ l) => (mere ? l.case === mere && l.dont === k : l.case === k && !l.hors_mere); // « hors_mere » : dont entre parenthèses (249), hors de la somme de la mère
      const ls = corrections.lignes.filter((l) => siens(l) || (id in CORR_SCI && l.case === null && l.centimes === null));
      const hors = corrections.lignes.filter((l) => siens(l) && !motifs.includes(l.motif));
      const dela = corrections.lignes.filter((l) => siens(l)), inconnues = ls.filter((l) => l.case === null);
      const nonChiffree = dela.some((l) => !Number.isInteger(l.centimes) || /** @type {number} */ (l.centimes) < 0);
      const pas = !dela.length ? 'aucune ligne pour la case' : nonChiffree ? 'ligne sans montant ou montant négatif' : inconnues.length ? 'ligne de case inconnue' : hors.length ? 'motif non permis' : null;
      const appli = pas ? null : arrondiEuro(dela.reduce((s, l) => s + /** @type {number} */ (l.centimes), 0));
      const dons = corrections.lignes.filter((l) => l.motif === 'don' && Number.isInteger(l.centimes) && /** @type {number} */ (l.centimes) > 0);
      const D = dons.length === 1 ? /** @type {number} */ (dons[0].centimes) : null;
      const possible = k === '350' && appli !== null && x.imprime !== null && x.imprime > appli && D !== null && D <= plafondMecenat() && (D * tauxMecenat()) % 100 === 0 && x.imprime - appli === arrondiEuro(D * tauxMecenat() / 100);
      const ecartTxt = possible ? `appli ${appli} €, plaquette ${x.imprime} € : écart égal, à l'euro, à ${tauxMecenat()} % du don (taux de la réduction mécénat, BOI-BIC-RICI-20-30-20 § 1 et 10) : cause possible, non prouvée (écriture du cabinet non lue ; plafond seulement contrôlé sous le seuil fixe, reports de versements antérieurs et reçus non lus non vus) ; vérification à l'euro (double arrondi), pas au centime` : `appli ${appli} €, plaquette ${x.imprime} € : écart (à comparer)`;
      const cmp = appli === null ? `montant de la case : ${pas}` : `somme des lignes connues, arrondie à l'euro une fois (les lignes arrondies une à une peuvent différer d'un euro) ; ${k in DIVERS ? `${DIVERS[/** @type {'330' | '350'} */ (k)]} ; ` : ''}${x.imprime === null ? 'plaquette non comparée' : x.imprime === appli ? 'égal à la plaquette (à comparer, ne prouve rien)' : ecartTxt}`;
      const r = [...global, ...ls.map((l) => `${l.motif}${l.sci ? ` ${l.sci}` : ''} : ${l.raison}`), ...hors.map((l) => `motif ${l.motif} non permis pour la case`), cmp];
      cases[id] = { ...x, appli, statut: 'a-prouver', raison: [...new Set(r)].join(' ; '), cause: null };
      reecrites.add(id);
    }
  }
  // lot chelsy-rf-formules : résultat fiscal du cadre B (après les corrections fiscales, avant la reprise de la plaquette)
  const rf = resultatFiscal(cases, global);
  reecrire(rf);
  // lot deficits-is-1 : 352 / 354 → déficits (356, 360, 2033-D cadre II) → 370 / 372 → 860 / 870 (plaquette précédente n1 : jeu liasse-<e> de l'année d'avant)
  const df = finCadreII(resultatFiscal(deficitsEntite({ an, cases, n1, journal, fisc: FISCALITE.reportDeficitsIS, global, reprisAnnees: EXERCICES_REPRIS, transferts }), global), global);
  reecrire(df);
  // lot is-cadre-c-1 (après les déficits du lot deficits-is-1, pour lire 360, 370, 372 finaux) : cadre C de la 2065 (reprises du 2033-B et du 2033-C, ventilation du bénéfice) et impôt sur ce qui est lu
  const pme = conditionsPme({ an, cases, centimes: Object.fromEntries(['210', '214', '218', '230', '280'].map((k) => [k, valeur(`2033-B|${k}`)])), jur, journal }); // lot pme-ca-libere-1 : mêmes centimes que les cases
  // lot liasse-chelsy-ameliorations-1 : tableau 2033-E non à fournir (compta/faits/non-a-fournir.js : borne de pme, seuil de exige2033E).
  // Appliquée : chaque case du tableau a appli null (jamais 0), statut « juste », non_a_fournir true et sa raison ; elle compte parmi les
  // justes de l'étape 38 ; les totaux 137 et 152 suivent (non dus). La case « comparees » (125) garde son calcul, sa comparaison et son
  // statut, marquée non due (jamais bloquante à l'étape 38). Aucune case non due n'a de montant repris du cabinet (repris_depose).
  // Refusée ou inactive : aucune case changée, raison dans non_a_fournir.
  /** @type {Record<string, string>} */ const classes7 = {};
  for (const [k, l] of Object.entries(c.details.resultat || {})) for (const x of /** @type {any[]} */ (l)) if (/^7/.test(String(x.num))) classes7[x.num] = k;
  const naf = nonAFournir({ cfg, journal, liasse, global, pme, regle: reglesEntite && reglesEntite.non_a_fournir, connus, classes7 });
  /** @type {Set<string>} */ const nonDues = new Set(); // lot FCI-34-ecart-2 (fusion) : cases non dues hors « comparees », sans comparaison
  if (naf && naf.applique) {
    const comparees = new Set(((reglesEntite.non_a_fournir.comparees) || []).map((/** @type {string} */ k) => idCase('2033-E', k)));
    for (const lc of LIASSE_CASES.cases) {
      if (lc.formulaire !== '2033-E') continue;
      const id = idCase(lc.formulaire, lc.case), x = cases[id];
      if (!x) continue;
      if (!comparees.has(id)) nonDues.add(id);
      cases[id] = comparees.has(id)
        ? { ...x, non_a_fournir: true, raison: `${x.raison ? `${x.raison} ; ` : ''}case non due (tableau 2033-E non à fournir) : calculée et comparée à la plaquette comme contrôle seulement` }
        : { ...x, appli: null, statut: 'juste', cause: null, non_a_fournir: true, raison: `${naf.raison} ; ${x.imprime === null ? 'plaquette : case non lue, non comparée' : 'plaquette : montant imprimé non comparé (tableau non dû)'}` };
    }
  }
  const cadre = cadreC({ an, cases, global: [...new Set(global)], pme, borne, duree: pme.duree, resultatComptable: journal && controles.equilibre && controles.tous_classes ? arrondiEuro(c.B['310']) : null });
  reecrire(cadre.cases);
  // lot FCI-34-471-2 (M3) : cases calculées après la boucle (résultat fiscal, déficits, cadre C) : la cause d'un statut à cases nommées est
  // reposée sur chacune (jamais « juste », raison écrite), après ces calculs qui ne lisent pas les raisons par case
  if (journal) for (const s of journal.statuts || []) {
    if (s.statut === 'prouve' || !Array.isArray(s.cases)) continue;
    const r = `${s.quoi} : ${s.raison || 'à prouver'}`;
    for (const id of s.cases.map(String)) if (cases[id]) {
      const x = cases[id], deja = String(x.raison || '').split(' ; ').includes(r);
      cases[id] = { ...x, statut: 'a-prouver', raison: deja ? x.raison : [x.raison, r].filter(Boolean).join(' ; ') };
    }
  }
  // lot FCI-repris-depose-1 : avec le réglage liasse_repris seulement, chaque case porte à part le montant imprimé de la plaquette
  // (après les corrections fiscales) ; statut, raison et compteur des justes inchangés ; jamais 0 déduit, jamais une preuve
  let repris = /** @type {number | null} */ (null);
  if (/** @type {any} */ (cfg).liasse_repris === true) {
    repris = 0;
    const pas = liasse ? null : (Array.isArray(raisonPlaquette) && raisonPlaquette.length ? raisonPlaquette.join(' ; ') : 'plaquette non lue');
    for (const lc of LIASSE_CASES.cases) {
      const id = idCase(lc.formulaire, lc.case), x = cases[id];
      if (!x) continue;
      const p = liasse && liasse.cases ? liasse.cases[id] : null;
      /** @type {any} */ let rd;
      // relecture du lot liasse-chelsy-ameliorations-1 (MOYEN 1) : case non due (tableau 2033-E non à fournir) : aucun montant du cabinet repris, hors du compteur
      if (x.non_a_fournir === true) rd = { euros: null, repris_raison: 'case non due (tableau 2033-E non à fournir) : pas de reprise' };
      else if ((/** @type {any} */ (lc).type || 'montant') !== 'montant') rd = { euros: null, repris_raison: 'case non monétaire : pas de reprise' };
      else if (pas) rd = { euros: null, repris_raison: pas };
      else if (!p) rd = { euros: null, repris_raison: 'case absente de la plaquette lue' };
      else if (!(p.etat === 'imprime' || p.etat === 'vide-ancre') || !Number.isInteger(p.centimes) || /** @type {number} */ (p.centimes) % 100 !== 0) rd = { euros: null, repris_raison: `case de la plaquette ${p.etat} : non reprise` };
      else { rd = { euros: /** @type {number} */ (p.centimes) / 100, source: SOURCE_REPRIS_DEPOSE, lu: p.etat === 'vide-ancre' ? 'case vide, lue 0' : 'montant imprimé' }; repris++; }
      cases[id] = { ...x, repris_depose: rd };
    }
  }
  // lot e48-calc : comptes de chaque case, pour relier ses écritures à leur ligne de banque et à leur pièce (compta/preuves/preuve-case.js) ; aucun statut ni montant
  // n'en dépend. Comptes classés dans la case (soldes non nuls), comptes mouvementés à solde nul que les règles peuvent y classer,
  // comptes des lignes d'immobilisation, de provision et de valeur ajoutée, préfixes et composantes des totaux.
  for (const [id, l] of comptesDesCases(balance, c, regles)) if (cases[id]) cases[id] = { ...cases[id], comptes: l };
  // lot chelsy-cause-case : cause écrite d'une case en écart, seulement si chaque condition fermée est prouvée (causeEcartCase)
  const rfIds = new Set(RF.map(([k]) => k));
  // lot liasse-ecarts-2 : retour de causeEcartCase gardé par case (statuts des lignes, grand livre et écart en centimes, jamais affichés), un seul appel
  /** @type {Map<string, { cause: string, raison: string, statuts_lignes: { compte: string, statut: string }[], gl_centimes?: number, ecart_centimes?: number, avertissement?: string }>} */ const causesGardees = new Map();
  /** @type {string[]} */ const classements = []; // lot chelsy-cause-455-1 : cases « classement-different », à dire à l'utilisateur (règle 2)
  for (const [id, x] of Object.entries(cases)) {
    if (x.statut !== 'ecart' || x.cause || id in TOTAUX || id in CORR || rfIds.has(id) || IDS_DEFICITS.includes(id)) continue;
    const k = causeEcartCase({ id, imprime: x.imprime, journal, cfg, regles, c });
    if (k) { cases[id] = { ...x, cause: k.cause, raison: k.raison, ...(k.cause === 'classement-different' ? { avertissement: k.avertissement } : {}) }; causesGardees.set(id, k); if (k.cause === 'classement-different') classements.push(id); }
  }
  // lot liasse-ecarts-2 (A2, A3) : causes du 2033-E 125 et 146, après la boucle (cause de 242 gardée, 242 encore « ecart »), avant le passage à juste
  const VA_CAUSE = { cases, causesGardees, journal, balance, comptes, va, VAR, loyers };
  for (const [id, f] of /** @type {const} */ ([[E125, causeEcart125], [E146, causeEcart146]])) {
    const x = cases[id];
    if (!x || x.statut !== 'ecart' || x.cause) continue;
    const k = f(VA_CAUSE);
    if (k) { cases[id] = { ...x, cause: k.cause, raison: k.raison }; causesGardees.set(id, k); }
  }
  // lot liasse-ecarts-2 (B, choix liasse-ecart-document-gagne) : écart dont la cause « ecarts-des-comptes » couvre tout l'écart et dont chaque ligne
  // est « prouve » : « juste » au montant de l'appli, avertissement obligatoire, id dans compteur.avertissements ; lit seulement cause et statuts
  /** @type {string[]} */ const avertissements = [];
  if (regleDocument) for (const [id, k] of causesGardees) {
    const x = cases[id];
    if (!x || x.statut !== 'ecart' || x.cause !== k.cause || !justeParDocument(k)) continue;
    cases[id] = { ...x, statut: 'juste', avertissement: `écart avec la liasse du cabinet : appli ${x.appli} €, plaquette ${x.imprime} € ; ${x.raison} ; ${RAISON_A_PRESENTER(an)}` };
    avertissements.push(id);
  }
  // lot FCI-34-ecart-2 : comparaison calculé / imprimé / écart en centimes, posée sur la case FINALE, après toutes les passes ; aucun statut,
  // raison, montant ni compteur ne change (seul le champ « comparaison » est ajouté)
  if (comparer) {
    const refus = (/** @type {string} */ id) => {
      const x = cases[id], lc = parId.get(id);
      if (!journal) return { refus: 'journal', raison: 'journal absent : rien de calculé' };
      if (sansMontant.has(id)) return { refus: 'sans-montant', raison: `montant non calculé : ${raisonRefus.sm.get(id) || x.raison}` };
      if (sansValeurVA.has(id)) return { refus: 'sans-valeur-va', raison: `montant non calculé : ${raisonRefus.va.get(id) || x.raison}` };
      if (sansANouveaux.has(id)) return { refus: 'a-nouveaux', raison: `montant non calculé : ${sansANouveaux.get(id)}` };
      if (lc && zpDe(lc) && x.statut === 'a-prouver') return { refus: 'zero-a-prouver', raison: `montant non calculé : ${raisonRefus.zp.get(id) || x.raison}` };
      return null;
    };
    // première composante d'un total (ordre de TOTAUX, totaux de totaux descendus) refusée, ou sans montant de l'appli si sansMontantAussi
    const composante = (/** @type {string} */ id, /** @type {boolean} */ sansMontantAussi, /** @type {Set<string>} */ vus = new Set()) => {
      if (vus.has(id)) return null; vus.add(id);
      const d = TOTAUX[id];
      for (const k of [...(d.plus || []), ...(d.moins || [])]) {
        if (!cases[k] || refus(k) || (sansMontantAussi && (!estCalculee(k) || cases[k].appli === null))) return k;
        if (k in TOTAUX) { const r = composante(k, sansMontantAussi, vus); if (r) return r; }
      }
      return null;
    };
    const ent = (/** @type {any} */ v) => typeof v === 'number' && Number.isInteger(v);
    for (const lc of LIASSE_CASES.cases) {
      const id = idCase(lc.formulaire, lc.case), x = cases[id], type = /** @type {any} */ (lc).type || 'montant';
      if (!x) continue;
      const vide = { calcule: null, calcule_exact: null, imprime: null, ecart: null, partiel: false, aucune_ligne: false, repris: false };
      // fusion avec le lot liasse-chelsy-ameliorations-1 : case non due (tableau 2033-E non à fournir, hors « comparees »), montant ou non : pas de comparaison,
      // ce n'est pas un refus de montant (refus null) ; reconnue par l'ensemble posé à la réécriture, jamais par le texte de la raison
      if (nonDues.has(id)) { cases[id] = { ...x, comparaison: { ...vide, refus: null, raison: RAISON_NON_DUE } }; continue; }
      if (type !== 'montant') { cases[id] = { ...x, comparaison: { ...vide, refus: null, raison: `case qui n'est pas un montant (${type}) : pas d'écart en centimes` } }; continue; }
      // côté imprimé : lu sur la case finale (x.imprime), la raison d'un null dit pourquoi
      const { imprime, raison: raisonImp } = coteImprime(x, liasse, id);
      // côté calculé : les refus passent avant tout montant
      const re = reecrites.has(id);
      let calc = /** @type {number | null} */ (null), raisonCalc = /** @type {string | null} */ (null), k = /** @type {string | null} */ (null), aucune = false;
      const r0 = refus(id);
      const tot = !r0 && !re && id in TOTAUX ? composante(id, x.appli === null) : null;
      if (r0) { raisonCalc = r0.raison; k = r0.refus; }
      else if (tot) { raisonCalc = `total dont la case ${tot} n'a pas de montant de l'appli`; k = 'total'; }
      else if (!ent(x.appli)) {
        if (!re && !estCalculee(id)) raisonCalc = `case non calculée par l'appli : ${raisonHors(lc)}`;
        else if (!re && !(id in TOTAUX) && !((contributeurs.get(id) || 0) > 0)) { raisonCalc = 'aucune ligne de l\'appli dans cette case'; aucune = true; }
        else raisonCalc = `montant non calculé : ${x.raison || 'montant de la case absent'}`;
      } else calc = x.appli * 100;
      const repris = calc !== null && id === D982;
      const partiel = calc !== null && !repris && x.statut === 'a-prouver';
      const exact = calc === null || re ? null : arrondiEuro(valeur(id)) === x.appli ? valeur(id) : null;
      const ecart = calc !== null && imprime !== null ? calc - imprime : null;
      const raison = calc === null && imprime === null ? `pas de comparaison : ni montant de l'appli ni montant imprimé ; ${raisonCalc}`
        : calc === null ? raisonCalc
        : repris ? (imprime === null ? `${RAISON_982} ; ${raisonImp}` : RAISON_982)
        : imprime === null ? raisonImp
        : partiel ? 'montant des lignes connues seulement : la case est à prouver' : null;
      const z = (/** @type {number | null} */ v) => (v === 0 ? 0 : v); // jamais -0
      cases[id] = { ...x, comparaison: { calcule: z(calc), calcule_exact: z(exact), imprime: z(imprime), ecart: z(ecart), partiel, aucune_ligne: aucune, repris, refus: k, raison } };
    }
  }
  const compte = Object.fromEntries(STATUTS_R1.map((s) => [s, Object.values(cases).filter((x) => x.statut === s).length]));
  const compteur = { ...compterCases(Object.fromEntries(Object.entries(cases).map(([id, x]) => [id, { statut: x.statut, raison: x.raison || undefined }]))), par_statut: compte, sans_cause: Object.values(cases).filter((x) => x.statut === 'ecart' && !x.cause).length,
    avertissements, // lot liasse-ecarts-2 : cases justes par le document (choix liasse-ecart-document-gagne), avant l'étape 38
    ...(classements.length ? { classements } : {}), // lot chelsy-cause-455-1 : cases en écart de classement (jamais justes), absent sans elles
    // lot chelsy-c2-compteur : étape 38, justes / en attente d'un papier nommé (liste commune) / bloquantes, sur le journal et le réglage du calcul
    // relecture du lot liasse-chelsy-ameliorations-1 (MOYEN 3) : une case non due (125 comparée en écart ou à prouver comprise) ne bloque jamais l'étape 38 :
    // rangée parmi les justes, comme les autres cases du tableau non dû (statut de la case inchangé)
    etape38: compterEtape38(Object.fromEntries(Object.entries(cases).map(([id, x]) => [id, x.non_a_fournir === true ? { statut: 'juste', raison: x.raison } : { statut: x.statut, raison: x.raison }])), LIASSE_CASES, { journal, comptes_a_prouver: cfg.comptes_a_prouver || {} }) };
  if (repris !== null) Object.assign(compteur, { repris_depose: repris });
  const resultat_avant_is = resultatAvantIsPlaquette(cases, journal);
  const impot = statutImpot(cases, cfg, journal, pme, borne, cadre);
  return { version: VERSION_LIASSE_ENTITE, resultat_avant_is, controles, causes_globales: [...new Set(global)], cases, compteur, impot, ...(naf ? { non_a_fournir: naf } : {}), ...(corrections ? { corrections: corrections.lignes } : {}), a_prouver_plaquette: liasse ? [...(liasse.a_prouver || [])] : ['plaquette de l\'exercice absente'] };
}

/**
 * Lot liasse-chelsy-ameliorations-1, choix liasse-125-loyer-piece : comptes 613 de l'entité dont le loyer va hors 125 (ligne 146) d'après
 * la pièce lue (notice 2033-NOT-SD 2026, rubrique 146 ; BOI-CVAE-BASE-20-20 § 160) ; refus = raison qui s'ajoute à celle de la nature.
 * Borne plus stricte que le texte : début et date d'effet lus au plus tard le 30/06, aucune fin lue avant la clôture, sans sous-location.
 * @param {{ an: number, entite: string | null, pieces: { sha: string, effet: string | null }[] | null, regle: any, balance: Record<string, any>, lignes: { compte: string }[] }} e
 * @returns {{ lus: Set<string>, refus: Map<string, string> }}
 */
export function loyersEntite({ an, entite, pieces, regle, balance, lignes }) {
  const lus = new Set(), refus = new Map(), mi = `${an}-06-30`, date = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d);
  for (const x of (regle && regle.entites && entite ? regle.entites[entite] : null) || []) {
    const comptes = Array.isArray(x && x.comptes) ? x.comptes.map(String) : [];
    /** @type {string[]} */ const non = [];
    if (!comptes.length || comptes.some((n) => !n.startsWith('613'))) non.push('compte de loyer hors 613 ou absent du réglage (612 crédit-bail : à prouver)');
    if (x.bien_corporel !== true) non.push('bien corporel non lu sur la pièce');
    if (x.plus_de_six_mois !== true) non.push('durée de plus de six mois non lue sur la pièce');
    if (x.sous_location !== false) non.push('absence de sous-location non lue');
    if (!date(x.debut) || x.debut > mi) non.push(`début de la convention non lu au plus tard le 30/06/${an}`);
    if (x.fin !== null && (!date(x.fin) || x.fin <= `${an}-12-31`)) non.push('fin de la convention lue avant la clôture ou illisible');
    if (!Array.isArray(pieces)) non.push('pièce du loyer non lue (documents de l\'entité absents)');
    else if (!pieces.some((y) => y && y.sha === x.piece_sha && date(y.effet) && /** @type {string} */ (y.effet) <= mi)) non.push(`pièce du loyer absente des documents lus de l'exercice (empreinte de config/liasse-entite-regles.json, date d'effet au plus tard le 30/06/${an})`);
    for (const n of comptes) if (!balance[n] || balance[n].statut !== 'prouve' || lignes.some((y) => y.compte === n)) non.push(`compte ${n} absent du journal ou non prouvé`);
    for (const n of comptes) { if (non.length) refus.set(n, `loyer hors 125 refusé : ${[...new Set(non)].join(' ; ')}`); else lus.add(n); }
  }
  return { lus, refus };
}

/**
 * Lot FCI-34-ecart-2 : côté imprimé de la comparaison, lu sur la case FINALE (x.imprime en euros) : centimes, ou null avec la raison (plaquette
 * absente, case absente, état illisible, ou case lisible dont une passe a retiré le montant imprimé) ; jamais relu sur la plaquette.
 * @param {{ imprime: any, raison?: string | null }} x @param {{ cases: Record<string, { etat: string, centimes?: number }> } | null} liasse @param {string} id
 */
export function coteImprime(x, liasse, id) {
  if (typeof x.imprime === 'number' && Number.isInteger(x.imprime)) return { imprime: x.imprime * 100, raison: null };
  const p = liasse && liasse.cases ? liasse.cases[id] : null;
  const lisible = !!p && (p.etat === 'imprime' || p.etat === 'vide-ancre') && Number.isInteger(p.centimes) && /** @type {number} */ (p.centimes) % 100 === 0;
  return { imprime: null, raison: !liasse ? 'plaquette de l\'exercice absente' : !p ? 'case absente de la plaquette' : !lisible ? `case de la plaquette ${p.etat} : non lue` : `plaquette non comparée par la case : ${x.raison || 'montant imprimé retiré'}` };
}

const RF = /** @type {[string, { signe?: 'positif' | 'negatif', plus?: string[], moins?: string[] }][]} */ (Object.entries(DEP.resultat_fiscal || {}).filter(([k]) => !k.startsWith('_')));
/**
 * Lot chelsy-rf-formules : cases 2033-B 312, 314, 352, 354, 370, 372 calculées dans l'ordre de config/liasse-dependances.json ›
 * resultat_fiscal (sources dans son « _source » : imprimé 2033-B-SD, notice 2033-NOT-SD). Montant = plus − moins (« positif » :
 * max(0, ·), « negatif » : max(0, −·)) seulement si toutes les entrées ont un montant ; sinon null, jamais 0. Statut : « à prouver »
 * tant qu'une cause globale existe ou qu'une entrée n'est pas « juste » ; sinon comparé à la plaquette (juste, ecart, illisible).
 * Fonction pure : rend une copie des cases ; une case de sortie absente de la liste est ignorée.
 * @param {Record<string, any>} cases @param {string[]} global
 */
export function resultatFiscal(cases, global) {
  /** @type {Record<string, any>} */ const out = { ...cases };
  for (const [id, d] of RF) {
    const x = out[id];
    if (!x) continue;
    const entrees = [...(d.plus || []).map((e) => [e, 1]), ...(d.moins || []).map((e) => [e, -1])];
    /** @type {string[]} */ const r = [...global];
    let somme = /** @type {number | null} */ (0);
    /** @type {string[]} */ const rep = []; // lot reprise-n1-2
    for (const [e, s] of /** @type {[string, number][]} */ (entrees)) {
      const y = out[e];
      if (!y) { r.push(`${e} absente de la liste des cases`); somme = null; continue; }
      if (y.statut === REPRIS) rep.push(e); else if (y.statut !== 'juste') r.push(`dépend de ${e} à prouver`);
      if (!Number.isInteger(y.appli)) somme = null; else if (somme !== null) somme += s * y.appli;
    }
    let appli = somme === null ? null : d.signe === 'positif' ? Math.max(0, somme) : d.signe === 'negatif' ? Math.max(0, -somme) : somme;
    if (appli !== null && appli < 0) { r.push('résultat négatif : déficits imputés ou reportés supérieurs au résultat, incohérent'); appli = null; }
    const base = { ...x, appli, cause: null };
    if (r.length) out[id] = { ...base, statut: 'a-prouver', raison: [...new Set(r)].join(' ; ') };
    else if (!Number.isInteger(x.imprime)) out[id] = { ...base, statut: 'illisible', raison: 'case de la plaquette non lue : non comparée' };
    else if (appli === x.imprime) out[id] = rep.length ? { ...base, statut: REPRIS, raison: `égal à la plaquette, jamais prouvé : dépend de ${rep.join(', ')} repris` } : { ...base, statut: 'juste', raison: null };
    else out[id] = { ...base, statut: 'ecart', raison: `appli ${appli} €, plaquette ${x.imprime} € : écart sans cause écrite` };
  }
  return out;
}

/**
 * Lot C2-37f (feuille de route, action 37) : résultat AVANT IS de l'appli (journal, classes 6 et 7 hors 695 et 699) comparé à celui de
 * la plaquette = 2033-B 310 (bénéfice ou perte) + 306 (impôt sur les bénéfices), cases imprimées en euros ; la plaquette est « à
 * comparer », jamais une preuve. Cause de l'écart : la même que celle du grand livre (comparaison du journal) seulement si la plaquette
 * vaut le résultat avant IS du grand livre arrondi à l'euro ; sinon aucune cause.
 * @param {Record<string, { imprime?: number | null }>} cases @param {any} journal
 */
export function resultatAvantIsPlaquette(cases, journal) {
  const r = journal && journal.comparaison && journal.comparaison.resultat_avant_is;
  const p310 = cases['2033-B|310'] ? cases['2033-B|310'].imprime : null, p306 = cases['2033-B|306'] ? cases['2033-B|306'].imprime : null;
  const plaquette = Number.isInteger(p310) && Number.isInteger(p306) ? /** @type {number} */ (p310) + /** @type {number} */ (p306) : null;
  if (!r || !Number.isInteger(r.appli) || !Number.isInteger(r.gl)) return { appli: null, plaquette, gl: null, egal: null, cause: null, raison: 'résultat avant IS du journal absent' };
  const appli = arrondiEuro(r.appli), gl = arrondiEuro(r.gl);
  if (plaquette === null) return { appli, plaquette, gl, egal: null, cause: null, raison: 'cases 2033-B 310 ou 306 de la plaquette non lues' };
  const egal = appli === plaquette;
  const cause = egal ? null : plaquette === gl && r.cause ? r.cause : null;
  return { appli, plaquette, gl, egal, cause, raison: egal ? null : cause ? `écart égal à celui du grand livre (plaquette = grand livre arrondi à l'euro) : ${(r.ecarts_comptes || []).map((/** @type {any} */ x) => `${x.compte} ${x.cause}`).join(', ')}` : 'écart sans cause (plaquette différente du grand livre, ou écart du grand livre sans cause)' };
}

/**
 * Lot C2-3a2 : statut de l'IS : jamais juste ici ; montants à prouver du lot is-cadre-c-1 (compta/faits/cadre-c.js) ; compte d'IS lu sur la balance du journal (numéro en config od.is.compte).
 * Lot C2-FG1b-1 : conditions PME (compta/faits/pme.js) reprises dans la raison ; absentes = à prouver.
 * Lot chelsyC2-isb : borne haute du résultat fiscal (compta/faits/is-bornes.js) ≤ 0 → impôt nul ÉTABLI (statut « etabli », centimes 0)
 * avec un texte qui dit toujours que le résultat fiscal exact reste à prouver ; jamais un 0 sans ce texte.
 * @param {Record<string, { statut: string, imprime?: number | null }>} cases @param {any} cfg @param {any} journal @param {any} [pme] @param {any} [borne] @param {{ refus: string | null, montants: any, partiel: any, raison: string | null } | null} [cadre]
 */
export function statutImpot(cases, cfg, journal, pme = null, borne = null, cadre = null) {
  const juste = (/** @type {string} */ id) => !!cases[id] && (cases[id].statut === 'juste' || cases[id].statut === REPRIS);
  const n444 = cfg && cfg.od && cfg.od.is && cfg.od.is.compte ? String(cfg.od.is.compte) : null, b4 = n444 && journal && journal.balance ? journal.balance[n444] : null;
  const compte444 = !n444 ? { compte: null, centimes: null, statut: null, raison: 'compte d\'IS non réglé en config' } : !journal ? { compte: n444, centimes: null, statut: null, raison: 'journal absent' }
    : !b4 ? { compte: n444, centimes: null, statut: null, raison: 'compte absent du journal' }
    : { compte: n444, centimes: b4.debit - b4.credit, statut: b4.statut, raison: b4.statut === 'prouve' ? null : b4.statut === REPRIS ? 'solde de départ repris des comptes de l\'exercice précédent approuvés' : `${b4.a_prouver || 0} ligne(s) à prouver au compte` };
  if (borne && borne.etabli === true && !(cadre && cadre.refus) && Number.isInteger(borne.borne)) {
    const imp = (/** @type {string} */ id) => (cases[id] && Number.isInteger(cases[id].imprime) ? /** @type {number} */ (cases[id].imprime) : null);
    const cab = imp('2033-B|354') !== null && imp('2033-B|352') !== null ? /** @type {number} */ (imp('2033-B|352')) - /** @type {number} */ (imp('2033-B|354')) : null;
    const texte = `impôt 0 € établi, résultat fiscal exact à prouver (${cab === null ? 'cabinet non lu' : `${cab} cabinet`}, ${borne.borne} appli)`;
    return { centimes: 0, statut: 'etabli', texte, raison: `borne haute du résultat fiscal ${borne.borne} € ≤ 0 : résultat avant IS du journal − quotes-parts comptables des SCI + part fiscale imprimée aux 2072 + don réintégré (CGI art. 219 I, 238 bis K-I, 238 bis) ; réduction mécénat non imputée (report : CGI art. 220 E)${borne.appui ? ` ; ${borne.appui}` : ''}`, borne_rf: borne.borne, detail: borne.detail, compte_444: compte444, pme };
  }
  return { centimes: null, statut: 'a-prouver', ...(borne && borne.raison ? { borne_raison: borne.raison } : {}), ...(cadre ? { montants: cadre.montants, partiel: cadre.partiel } : {}), raison: `${cadre && cadre.raison ? `${cadre.raison} ; ` : ''}${juste('2033-B|352') && juste('2033-B|354') ? 'impôt jamais juste tant que les conditions du taux réduit, l\'option des brevets et les plus-values à taux particulier ne sont pas prouvées (choix is-cadre-c)' : 'résultat fiscal à prouver (2033-B 352 / 354) : aucun impôt établi, aucune écriture 695 / 444 (plan C2-3)'} ; conditions PME : ${pme ? `${pme.statut} (${Object.entries(pme.conditions).filter(([, x]) => x.statut !== 'lue').map(([k, x]) => `${k} : ${x.raison}`).join(' ; ')})` : 'a-prouver (non jugées)'}`, compte_444: compte444, pme };
}

const entier = (/** @type {any} */ v) => Number.isInteger(v);
/**
 * Lot chelsy-cause-case-2 : statut « frais du notaire » du journal (seul calcul de la somme gardée et du solde imprimé,
 * journal-entite.js › notaire), choisi comme comparer : prouvé, montants entiers ; aucun si un autre « frais du notaire » n'est pas prouvé.
 * @param {any} journal @returns {{ garde: number, solde_imprime: number } | null}
 */
function notaireLu(journal) {
  const st = journal && Array.isArray(journal.statuts) ? journal.statuts.filter((/** @type {any} */ s) => s && s.quoi === 'frais du notaire') : [];
  if (st.some((/** @type {any} */ s) => s.statut !== 'prouve')) return null;
  const s = st.find((/** @type {any} */ x) => entier(x.garde) && entier(x.solde_imprime));
  return s ? { garde: s.garde, solde_imprime: s.solde_imprime } : null;
}
/**
 * Lot chelsy-cause-case (fiche docs/lancements/LOT-chelsy-cause-case.json) : cause d'une case de solde (2033-A, 2033-B cadre A, règle
 * bilan ou resultat de config/liasse_is.json, hors « dont ») en écart avec la plaquette. Rend { cause: 'ecarts-des-comptes', raison }
 * seulement si TOUT est prouvé, sinon null (la case garde « écart sans cause écrite ») :
 * - grand livre reconstruit des lignes de comparaison à compte numérique (entiers, gl_solde = gl_debit − gl_credit, équilibré, aucun
 *   compte non classé ni hors classes 1 à 7 à solde non nul) ; case grand livre par centimesIS (même fonction), arrondie = plaquette ;
 * - lignes de la case = lignes dont un compte à solde non nul (appli ou grand livre) y est classé ; chacun de leurs comptes à solde non
 *   nul classé dans cette case seule (aucun compte mêlé, « dont » compris) ; chaque compte de la balance classé dans la case a sa ligne ;
 * - lignes à jour (appli_solde = Σ des soldes de la balance) et toutes « prouve » ou « repris-n-1 » (lot chelsy-cause-repris-1 : ligne reprise
 *   à écart seulement avec od, mouvements hors OD = grand livre au débit et au crédit ; citée dans la raison, jamais dite prouvée) ; écart de case (centimes, appli − grand livre) non nul
 *   = Σ des écarts signés des lignes ; chaque ligne à écart non nul : cause rangée « explique » ET revérifiée sur la config du jour
 *   (cause « explique », od et article non vides) et sur les écritures du journal (OD de la source od présentes, lignes « prouve »,
 *   montants entiers, Σ des OD sur les comptes appli de la ligne = appli_solde − gl_solde, non nul).
 * Fonction pure, jamais d'exception sur une donnée illisible.
 * @param {{ id: string, imprime: number | null | undefined, journal: any, cfg: any, regles: any, c: any }} e
 * Lot liasse-ecarts-2 : rend aussi statuts_lignes ({ compte du grand livre, statut lu } des lignes retenues), gl_centimes (grand livre de la
 * case) et ecart_centimes (somme des écarts expliqués = appli − grand livre), remplis dans la même boucle, jamais affichés.
 * Lot chelsy-cause-455-1 : rend { cause: 'classement-different', avertissement } dès qu'une ligne de classement est retenue (jamais juste).
 * @returns {{ cause: 'ecarts-des-comptes' | 'classement-different', raison: string, avertissement?: string, statuts_lignes: { compte: string, statut: string }[], gl_centimes: number, ecart_centimes: number } | null}
 */
export function causeEcartCase({ id, imprime, journal, cfg, regles, c }) {
  try {
    const [form, k] = String(id).split('|');
    const groupe = form === '2033-A' ? 'bilan' : form === '2033-B' ? 'resultat' : null;
    if (!groupe || !entier(imprime) || !c || !c.details) return null;
    const estCase = (/** @type {string} */ g, /** @type {string} */ kk) => (regles[g] || []).some((/** @type {any} */ r) => r.case === kk);
    const enDont = (/** @type {string} */ kk) => estCase('dont', kk) || estCase('dontResultat', kk);
    // lot chelsy-cause-455-1 (avis MOYEN 1) : case « dont » du 2033-A (hors règles de bilan) lue seulement avec une ligne de classement (plus bas)
    const estDont = form === '2033-A' && estCase('dont', k) && !estCase(groupe, k);
    if (!estDont && !estCase(groupe, k)) return null;
    if (!estDont && enDont(k)) return null;
    const cmp = journal && journal.comparaison, ecr = journal && journal.ecritures, bal = journal && journal.balance;
    if (!cmp || cmp.absent || !Array.isArray(cmp.lignes) || !Array.isArray(ecr) || !bal || typeof bal !== 'object') return null;
    const causes = cfg && cfg.causes, corr = cfg && cfg.correspondance;
    if (!causes || typeof causes !== 'object' || !corr || typeof corr !== 'object') return null;
    for (const l of cmp.lignes) {
      if (!l || !Array.isArray(l.appli) || typeof l.gl !== 'string' || ![l.gl_debit, l.gl_credit, l.gl_solde, l.appli_solde, l.appli_debit, l.appli_credit].every(entier)) return null;
      if (l.gl_solde !== l.gl_debit - l.gl_credit) return null;
    }
    for (const x of Object.values(bal)) if (!x || ![/** @type {any} */ (x).debit, /** @type {any} */ (x).credit, /** @type {any} */ (x).solde].every(entier)) return null;
    // grand livre reconstruit (comptes numériques ; les auxiliaires non numériques sont déjà dans leur collectif)
    const num = cmp.lignes.filter((/** @type {any} */ l) => /^\d+$/.test(l.gl));
    if (num.reduce((t, /** @type {any} */ l) => t + l.gl_debit, 0) !== num.reduce((t, /** @type {any} */ l) => t + l.gl_credit, 0)) return null;
    if (num.some((/** @type {any} */ l) => l.gl_solde !== 0 && !/^[1-7]/.test(l.gl))) return null;
    const cG = centimesIS(Object.fromEntries(num.map((/** @type {any} */ l) => [l.gl, { lib: '', debit: l.gl_debit, credit: l.gl_credit }])), regles);
    if (cG.nonClasses.bilan.length || cG.nonClasses.resultat.length) return null;
    // lot chelsy-cause-455-1 (avis MOYEN 1) : case « dont » lue dans dontA, sortie du même centimesIS que valeur(), jamais refaite des lignes
    if (estDont && (!cG.dontA || typeof cG.dontA !== 'object' || !c.dontA || typeof c.dontA !== 'object')) return null;
    const caseG = (estDont ? cG.dontA[k] : cG[form === '2033-A' ? 'A' : 'B'][k]) || 0, caseA = (estDont ? c.dontA[k] : c[form === '2033-A' ? 'A' : 'B'][k]) || 0;
    if (arrondiEuro(caseG) !== imprime || caseA === caseG) return null;
    // cases où chaque compte (à solde non nul) est classé, des deux côtés
    /** @param {any} cc */ const ou = (cc) => { /** @type {Map<string, Set<string>>} */ const m = new Map(); for (const g of ['bilan', 'resultat', 'dont', 'dontResultat']) for (const [kk, xs] of Object.entries(cc.details[g] || {})) for (const x of /** @type {any[]} */ (xs)) { const s = m.get(x.num) || new Set(); s.add(`${g === 'bilan' || g === 'dont' ? 'A' : 'B'}|${kk}`); m.set(x.num, s); } return m; };
    const ouA = ou(c), ouG = ou(cG), cible = `${form === '2033-A' ? 'A' : 'B'}|${k}`;
    const montant = (/** @type {any} */ cc, /** @type {string} */ n) => ((cc.details[estDont ? 'dont' : groupe] || {})[k] || []).filter((/** @type {any} */ x) => x.num === n).reduce((t, /** @type {any} */ x) => t + x.montant, 0);
    const lignes = cmp.lignes.filter((/** @type {any} */ l) => l.appli.some((/** @type {string} */ a) => (ouA.get(a) || new Set()).has(cible)) || (ouG.get(l.gl) || new Set()).has(cible));
    if (!lignes.length) return null;
    // chaque compte de la balance classé dans la case a sa ligne ; chaque compte grand livre classé dans la case aussi (par construction)
    for (const [n, s] of ouA) if (s.has(cible) && !lignes.some((/** @type {any} */ l) => l.appli.includes(n))) return null;
    let somme = 0, garde = 0, imprime1 = 0; /** @type {string[]} */ const dit = [], repris = [];
    // lot chelsy-cause-455-1 : lignes de classement, lues AVANT toute autre condition de la ligne (avis FAIBLE : avant la voie « solde égal »)
    /** @type {{ gl: string, choisi: string, ouA: string[], quoi: string, cas: string, statut: string, part: number, diff: number, motif: string | null }[]} */ const cls = [];
    const ouGG = ouGroupe(cG), regle = cfg.od && cfg.od.sci && typeof cfg.od.sci.regle_compte === 'string' ? cfg.od.sci.regle_compte.trim() : '';
    const statuts = Array.isArray(journal.statuts) ? journal.statuts : [];
    const nom = (/** @type {string} */ x) => x.replace('|', ' ').replace(/^A /, '2033-A ').replace(/^B /, '2033-B ');
    // ligne de classement (toutes conditions lues, sinon null et la ligne suit les conditions d'avant) : (a) une seule décision « compte SCI »
    // du journal pour ce compte du cabinet, « prouve », compte choisi = seul compte de l'appli de la ligne, correspondance de config choisi →
    // cabinet ; (b) grand livre : exactement {cible} (case de bilan), ou {cible} plus au plus une case du groupe bilan qui n'est pas un « dont »
    // (lu par regles.dont et le groupe, jamais par le préfixe ni un libellé) ; appli : compte choisi classé, jamais dans la cible ; (c) part =
    // − montant du grand livre (details du même centimesIS), non nulle ; (d) statut, différence et motif de la ligne lus et cités, jamais dits prouvés
    const ligneClassement = (/** @type {any} */ l) => {
      if (!regle || l.appli.length !== 1) return null;
      const ds = statuts.filter((/** @type {any} */ s) => s && typeof s.sci === 'string' && s.quoi === QUOI_SCI(s.sci) && typeof s.compte_cabinet === 'string' && s.compte_cabinet === l.gl);
      if (ds.length !== 1) return null;
      const d = ds[0];
      if (d.statut !== 'prouve' || d.cas === 'nul' || typeof d.compte !== 'string' || !d.compte || d.compte === l.gl || d.compte.includes('/') || l.appli[0] !== d.compte) return null;
      if (typeof corr[d.compte] !== 'string' || corr[d.compte] !== l.gl) return null;
      const sG = ouGG.get(l.gl);
      if (!sG) return null;
      if (estDont) {
        if (!sG.has(`dont|${k}`) || sG.size > 2) return null;
        for (const x of sG) if (x !== `dont|${k}`) { const [g, kk] = x.split('|'); if (g !== 'bilan' || enDont(kk)) return null; }
      } else if (sG.size !== 1 || !sG.has(`${groupe}|${k}`)) return null;
      const sA = ouA.get(d.compte);
      if (!sA || !sA.size || sA.has(cible)) return null;
      const bd = bal[d.compte];
      if (!bd || bd.solde !== l.appli_solde) return null;
      const part = -montant(cG, l.gl);
      if (!entier(part) || part === 0 || montant(c, d.compte) !== 0) return null;
      return { gl: l.gl, choisi: d.compte, ouA: [...sA].sort(), quoi: String(d.quoi), cas: String(d.cas || ''), statut: String(l.statut), part, diff: l.appli_solde - l.gl_solde, motif: typeof l.motif === 'string' && l.motif.trim() ? l.motif : null };
    };
    for (const l of lignes) {
      const cl = ligneClassement(l);
      if (cl) { somme += cl.part; cls.push(cl); continue; }
      // lot chelsy-cause-repris-1 : ligne « repris-n-1 » (écriture reprise des comptes N-1 approuvés) acceptée, jamais dite prouvée
      const reprise = l.statut === REPRIS;
      if (l.statut !== 'prouve' && !reprise) return null;
      for (const a of l.appli) { const s = ouA.get(a); if (s && (s.size !== 1 || !s.has(cible))) return null; }
      { const s = ouG.get(l.gl); if (s && (s.size !== 1 || !s.has(cible))) return null; }
      if (l.appli.reduce((t, /** @type {string} */ a) => { const b = bal[a.split('/')[0]]; return b && !a.includes('/') ? t + b.solde : NaN; }, 0) !== l.appli_solde) return null;
      const e = l.appli.reduce((t, /** @type {string} */ a) => t + montant(c, a), 0) - montant(cG, l.gl);
      if (l.appli_solde === l.gl_solde) { if (e !== 0) return null; if (reprise) repris.push(l.gl); continue; }
      // ligne reprise à écart : seulement avec od (ci-dessous), mouvements hors OD égaux au grand livre des deux côtés
      // ligne à écart : cause « explique » rangée et revérifiée
      const kk = causes[l.gl];
      if (l.cause !== 'explique' || !kk || kk.cause !== 'explique' || typeof kk.article !== 'string' || !kk.article.trim()) return null;
      // lot chelsy-cause-case-2 : conditions écrites de la cause, les mêmes que comparer (journal-entite.js, lot chelsy-notaire-v5),
      // relues sur le journal rangé, jamais recalculées ; une cause sans od n'est bornée que par la garde ou le solde imprimé lus
      const avecOd = typeof kk.od === 'string' && !!kk.od.trim();
      if (reprise && !avecOd) return null;
      if (!avecOd && !kk.garde_exacte && !(kk.solde_imprime && kk.gl_nul)) return null;
      if (kk.si_od !== undefined && (typeof kk.si_od !== 'string' || !kk.si_od.trim() || !ecr.some((/** @type {any} */ x) => x && String(x.source).startsWith(kk.si_od)))) return null;
      if (kk.gl_nul && l.gl_solde !== 0) return null;
      if (kk.garde_exacte || kk.solde_imprime) {
        const nt = notaireLu(journal);
        if (!nt) return null;
        // un même montant lu n'explique qu'une seule ligne de la case
        if (kk.garde_exacte) { if (nt.garde === 0 || l.gl_solde - l.appli_solde !== nt.garde || garde > 0) return null; garde += 1; }
        if (kk.solde_imprime) { if (l.appli_solde !== -nt.solde_imprime || imprime1 > 0) return null; imprime1 += 1; }
      }
      if (avecOd) {
        const ods = ecr.filter((/** @type {any} */ x) => x && String(x.source).startsWith(kk.od));
        if (!ods.length) return null;
        let od = 0, odD = 0, odC = 0;
        for (const x of ods) for (const y of (x.lignes || [])) {
          if (!y || !entier(y.debit) || !entier(y.credit)) return null;
          const ici = l.appli.includes(y.compte);
          if (y.statut !== 'prouve' && (!kk.prouve_comptes || ici)) return null; // prouve_comptes : seules les lignes de ses comptes
          if (ici) { od += y.debit - y.credit; odD += y.debit; odC += y.credit; }
        }
        if (od === 0 || od !== l.appli_solde - l.gl_solde) return null;
        // lot chelsy-cause-repris-1 (avis MOYEN 1) : deux écarts qui se compensent ne passent jamais pour une ligne reprise
        if (reprise && (l.appli_debit - odD !== l.gl_debit || l.appli_credit - odC !== l.gl_credit)) return null;
        if (reprise) repris.push(l.gl);
      } else if (e === 0 || Math.abs(e) !== Math.abs(l.appli_solde - l.gl_solde)) return null; // écart de la ligne entier dans la case
      somme += e;
      const lie = /^même cause que (\d+)/.exec(kk.article), art = lie && causes[lie[1]] && causes[lie[1]].article ? `${kk.article} : ${causes[lie[1]].article}` : kk.article;
      dit.push(avecOd ? `compte ${l.gl} : écart expliqué par les écritures ${kk.od}* (prouvées, somme égale à l'écart) ; ${art}` : `compte ${l.gl} : écart égal à la somme gardée lue sur le relevé (écritures ${kk.si_od || 'du notaire'}* présentes) ; ${art}`);
    }
    if ((!dit.length && !cls.length) || somme !== caseA - caseG) return null;
    if (estDont && !cls.length) return null; // « dont » sans ligne de classement : null comme avant
    for (const g of repris) dit.push(`compte ${g} : écriture reprise des comptes N-1 approuvés (à-nouveau ou son extourne), jamais prouvée`);
    if (cls.length) {
      // lot chelsy-cause-455-1 : au moins une ligne de classement : cause « classement-different », case jamais juste (justeParDocument)
      const eu = (/** @type {number} */ n) => `${(n / 100).toFixed(2)} €`;
      const tc = cls.map((x) => `compte ${x.gl} du cabinet en ${nom(cible)} ; compte ${x.choisi} de l'appli en ${x.ouA.map(nom).join(', ')} (choix ${regle}, décision « ${x.quoi} » prouvée, ${x.cas}) ; part de la ligne ${eu(x.part)} ; ligne « ${x.statut} »${x.diff ? ` ; montant du compte à prouver, compté hors de cette case (appli − cabinet ${eu(x.diff)})` : ''}${x.motif ? ` ; motif lu : ${x.motif}` : ''}`);
      return { cause: 'classement-different', raison: `appli ${arrondiEuro(caseA)} €, plaquette ${imprime} € (= grand livre du cabinet recalculé, arrondi à l'euro) : écart de la case égal, au centime, à la somme des parts de ses comptes ; classement du cabinet différent : ${[...tc, ...dit].join(' ; ')}`,
        avertissement: `classement du cabinet différent du choix ${regle} : comptes du cabinet ${cls.map((x) => x.gl).join(', ')} en ${nom(cible)}, comptes de l'appli ${cls.map((x) => x.choisi).join(', ')} en ${[...new Set(cls.flatMap((x) => x.ouA))].map(nom).join(', ')} ; présentation seulement, aucun effet sur le résultat ni l'impôt ; à dire à l'utilisateur (règle 2)`,
        statuts_lignes: lignes.map((/** @type {any} */ l) => ({ compte: l.gl, statut: l.statut })), gl_centimes: caseG, ecart_centimes: somme };
    }
    // lot liasse-ecarts-2 (B4, avis MOYEN 1) : statuts des lignes retenues tels que lus, grand livre de la case et écart en centimes (contrôle, jamais affichés)
    return { cause: 'ecarts-des-comptes', raison: `appli ${arrondiEuro(caseA)} €, plaquette ${imprime} € (= grand livre du cabinet recalculé, arrondi à l'euro) : écart de la case égal, au centime, à la somme des écarts de ses comptes, chacun expliqué ; ${dit.join(' ; ')}`,
      statuts_lignes: lignes.map((/** @type {any} */ l) => ({ compte: l.gl, statut: l.statut })), gl_centimes: caseG, ecart_centimes: somme };
  } catch { return null; }
}

/**
 * Lot chelsy-cause-455-1 (avis MOYEN 2) : cases de chaque compte (à solde non nul) avec leur groupe (bilan, resultat, dont, dontResultat),
 * lues dans details du même centimesIS ; « dont » et bilan distingués par le groupe, jamais par le préfixe « A| ».
 * @param {any} cc @returns {Map<string, Set<string>>}
 */
function ouGroupe(cc) {
  /** @type {Map<string, Set<string>>} */ const m = new Map();
  for (const g of ['bilan', 'resultat', 'dont', 'dontResultat']) for (const [kk, xs] of Object.entries(cc.details[g] || {})) for (const x of /** @type {any[]} */ (xs)) { const s = m.get(x.num) || new Set(); s.add(`${g}|${kk}`); m.set(x.num, s); }
  return m;
}

/**
 * Lot liasse-ecarts-2 (choix liasse-ecart-document-gagne, B5) : une cause rend la case « juste » par le document seulement si elle est
 * « ecarts-des-comptes » ET que chaque ligne retenue est « prouve » (liste non vide) ; ne lit jamais la raison, ne calcule rien.
 * @param {any} k retour de causeEcartCase ou de la cause du 2033-E @returns {boolean}
 */
export function justeParDocument(k) {
  return !!k && k.cause === 'ecarts-des-comptes' && Array.isArray(k.statuts_lignes) && k.statuts_lignes.length > 0
    && k.statuts_lignes.every((/** @type {any} */ s) => !!s && typeof s === 'object' && s.statut === 'prouve');
}
/** lot liasse-ecarts-2 : fin de l'avertissement d'une case juste par le document (texte du choix de l'expert) @param {number} an */
export const RAISON_A_PRESENTER = (an) => `liasse et comptes approuvés présumés erronés : à présenter à l'utilisateur quand les écarts ${an} seront tous connus (correction comptable PCG art. 122-6 ; correction fiscale par réclamation ou déclaration rectificative : CGI art. 38-4 bis ; LPF art. L169, L190, R*196-1)`;

/** @typedef {{ cases: Record<string, any>, causesGardees: Map<string, any>, journal: any, balance: Record<string, any>, comptes: Record<string, { debit: number, credit: number }>, va: { cases: Record<string, number>, contributeurs: Record<string, number> }, VAR: any, loyers: { lus: Set<string> } }} VaCause */
/** compte qui compte parmi les contributeurs de la ligne k du cadre (même fonction que la case, sur ce seul compte) @param {VaCause} e @param {string} n @param {string} k */
const contribueVA = (e, n, k) => !!e.comptes[n] && ((centimesValeurAjoutee({ [n]: e.comptes[n] }, e.VAR).contributeurs[k]) || 0) > 0;

/**
 * Lot liasse-ecarts-2 (A2) : cause de la case 2033-E 125 en écart = cause de 2033-B 242 (gardée de la boucle des causes, jamais un second appel)
 * hors comptes de loyer listés et lus (choix liasse-125-loyer-piece). Conditions fermées, toutes lues, sinon null :
 * (a) 242 en écart, causée « ecarts-des-comptes » ; (b) chaque ligne de 242 est soit une ligne de loyer listé et lu seul, soit une ligne dont
 * chaque compte (appli et grand livre) est classé en 125 par casesValeurAjoutee ; les contributeurs de 125 (centimesValeurAjoutee) sont
 * exactement les comptes de ces lignes ; chaque loyer lu à solde non nul est dans une ligne de 242 ; (c) chaque ligne de loyer sans écart
 * (appli_solde = gl_solde) ; (d) grand livre de 125 = grand livre de 242 rendu par causeEcartCase − gl_solde des lignes de loyer, arrondi à
 * l'euro = imprimé de 125, et centimes de 125 (va.cases) − ce grand livre = écart expliqué de 242, au centime. Jamais d'exception.
 * @param {VaCause} e
 * @returns {{ cause: 'ecarts-des-comptes', raison: string, statuts_lignes: { compte: string, statut: string }[], gl_centimes: number, ecart_centimes: number } | null}
 */
export function causeEcart125(e) {
  try {
    const x = e.cases[E125], x242 = e.cases[B242], k = e.causesGardees.get(B242);
    if (!x || !x242 || !k || x242.statut !== 'ecart' || x242.cause !== 'ecarts-des-comptes' || k.cause !== 'ecarts-des-comptes' || !entier(x.imprime)) return null;
    if (!e.VAR || !e.va || !entier(e.va.cases['125']) || !entier(k.gl_centimes) || !entier(k.ecart_centimes) || k.ecart_centimes === 0) return null;
    const cmp = e.journal && e.journal.comparaison, sl = k.statuts_lignes;
    if (!cmp || !Array.isArray(cmp.lignes) || !Array.isArray(sl) || !sl.length) return null;
    let glLoyer = 0, n125 = 0;
    /** @type {{ compte: string, statut: string }[]} */ const garde = [];
    /** @type {Set<string>} */ const loyers242 = new Set();
    for (const s of sl) {
      const l = cmp.lignes.find((/** @type {any} */ y) => y && y.gl === s.compte);
      if (!l || !Array.isArray(l.appli) || !entier(l.gl_solde) || !entier(l.appli_solde)) return null;
      const lo = l.appli.filter((/** @type {string} */ a) => e.loyers.lus.has(a));
      if (lo.length) {
        if (lo.length !== l.appli.length || l.appli_solde !== l.gl_solde) return null; // ligne mêlée ou loyer en écart
        for (const a of lo) loyers242.add(a);
        glLoyer += l.gl_solde; continue;
      }
      if (!casesValeurAjoutee(String(l.gl), e.VAR).includes('125')) return null;
      for (const a of l.appli) { if (!casesValeurAjoutee(String(a), e.VAR).includes('125')) return null; if (contribueVA(e, a, '125')) n125 += 1; }
      garde.push({ compte: s.compte, statut: s.statut });
    }
    for (const n of e.loyers.lus) if (e.balance[n] && e.balance[n].solde !== 0 && !loyers242.has(n)) return null;
    if (!garde.length || n125 !== (e.va.contributeurs['125'] || 0)) return null;
    const gl125 = k.gl_centimes - glLoyer;
    if (arrondiEuro(gl125) !== x.imprime || e.va.cases['125'] - gl125 !== k.ecart_centimes) return null;
    return { cause: 'ecarts-des-comptes', raison: `même cause que 2033-B 242 hors loyers listés ; ${x242.raison}`, statuts_lignes: garde, gl_centimes: gl125, ecart_centimes: k.ecart_centimes };
  } catch { return null; }
}

/**
 * Lot liasse-ecarts-2 (A3) : cause de la case 2033-E 146 en écart : « loyer-hors-plaquette » seulement si la plaquette porte zéro lu, si les
 * comptes de loyer listés et lus (choix liasse-125-loyer-piece) sont classés en 146 par casesValeurAjoutee et en sont les seuls contributeurs
 * (centimesValeurAjoutee), si l'écart (centimes de 146 − imprimé) égale au centime la somme de leurs soldes de la balance, et si la ligne de
 * comparaison de chacun est « prouve ». Sinon null. Cause d'une autre nature que « ecarts-des-comptes » : jamais juste par le document.
 * @param {VaCause} e @returns {{ cause: 'loyer-hors-plaquette', raison: string, statuts_lignes: { compte: string, statut: string }[] } | null}
 */
export function causeEcart146(e) {
  try {
    const x = e.cases[E146];
    if (!x || x.imprime !== 0 || !e.VAR || !e.va || !entier(e.va.cases['146'])) return null;
    const cmp = e.journal && e.journal.comparaison;
    if (!cmp || !Array.isArray(cmp.lignes)) return null;
    const lus = [...e.loyers.lus].sort();
    if (!lus.length) return null;
    let somme = 0, n146 = 0;
    /** @type {{ compte: string, statut: string }[]} */ const sl = [];
    for (const n of lus) {
      const bn = e.balance[n];
      if (!bn || !entier(bn.solde) || !casesValeurAjoutee(n, e.VAR).includes('146')) return null;
      if (contribueVA(e, n, '146')) n146 += 1;
      somme += bn.solde;
      const l = cmp.lignes.find((/** @type {any} */ y) => y && Array.isArray(y.appli) && y.appli.includes(n));
      if (!l || l.statut !== 'prouve') return null;
      if (!sl.some((s) => s.compte === l.gl)) sl.push({ compte: l.gl, statut: l.statut });
    }
    if (!n146 || n146 !== (e.va.contributeurs['146'] || 0) || somme === 0 || e.va.cases['146'] - x.imprime * 100 !== somme) return null;
    return { cause: 'loyer-hors-plaquette', raison: `loyer lu sur la pièce, absent de la plaquette : appli ${x.appli} €, plaquette 0 € ; écart égal, au centime, au solde des comptes de loyer listés et lus (${lus.join(', ')}), seuls comptes de la ligne, lignes de comparaison « prouve » (choix liasse-125-loyer-piece)`, statuts_lignes: sl };
  } catch { return null; }
}
