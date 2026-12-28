// Lot C2-2b1b (22/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c2-2b1b.md v2 relu « pro », règles R1-R7 de plan-c2.md) :
// cases de la liasse IS d'une entité calculées depuis la balance du journal de l'appli (jeu « journal-<e> », moteur C1) et comparées à
// la plaquette du cabinet (jeu « liasse-<e> », lot 2a4 : « à comparer », jamais une preuve). Avant IS : les cases qui lisent
// l'écriture d'IS sont toujours « a-prouver » (lot C2-3). Fonction pure, sans IA ni réseau, aucune donnée propre à une société.
// Montants : api/_liasse_is.js › centimesIS (même calcul que liasseIS), arrondis par compta/preuves/liasse.js › arrondiEuro.
// Statuts R1, liste FERMÉE : juste, a-prouver, ecart, erreur-cabinet (jamais produit ici), illisible. Juge : champ séparé.
import { cfgSelonJournal } from './compte-sci.js'; // lot chelsy-sci-compte-2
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
import { nonAFournir } from './non-a-fournir.js'; // lot chelsy-c2-zero
import { deficitsEntite, finCadreII, IDS_DEFICITS } from './deficits-entite.js'; // lot deficits-is-1

const req = createRequire(import.meta.url);
const FISCALITE = req('../../config/fiscalite.json'); // lot deficits-is-1 : reportDeficitsIS
const DEP = req('../../config/liasse-dependances.json');

export const VERSION_LIASSE_ENTITE = 'liasse-entite-30'; // 30 : cases à zéro prouvé par le journal complet (case vide de la plaquette jamais lue 0), remboursement d'un prêt par la banque distingué d'une cession (cadre III, 184), 2033-E non à fournir sous le seuil (tout le tableau), loyer classé par la convention lue parmi les pièces de l'entité (chelsy-c2-zero) ; 29 : déficits 2033-D cadre II et cases 346, 356, 360 calculés, 982 reprise de la 870 de la plaquette précédente (deficits-is-1) ; cadre C lu après les déficits ; 28 : taux réduit, chiffre d'affaires, durée et capital repris lus (pme-ca-libere-1) ; 27 : cadre C de la 2065 et impôt sur ce qui est lu (is-cadre-c-1) ; 26 : cause écrite d'une case dont une ligne est une écriture reprise des comptes N-1 approuvés, jamais dite prouvée (chelsy-cause-repris-1) ; 25 : compteur de l'étape 38, justes / en attente d'un papier nommé / bloquantes (chelsy-c2-compteur, statuts inchangés) ; 24 : lignes des corrections fiscales du cadre B tirées des comptes (rf-lignes-1) ; 23 : case appuyée sur un solde de départ repris, jamais juste (reprise-n1-2) ; 22 : cause d'une case relue avec les conditions du notaire (chelsy-cause-case-2) ; 21 : cause écrite d'une case de solde en écart (chelsy-cause-case) ; 20 : raison des cases sci-n1 quand le PV de l'AG de la SCI est lu (chelsy-qp-ag) ; 19 : résultat fiscal 312, 314, 352, 354, 370, 372 calculé (chelsy-rf-formules) ; 18 : montant de la plaquette repris à part, champ repris_depose (FCI-repris-depose-1, statuts inchangés) ; 17 : comptes de chaque case (e48-calc, aucun statut ni montant changé) ; 16 : lignes sci-n sur la ligne 28 de la 2072, motif du PV en sci-n1 (chelsyC2-rf28) ; 15 : impôt nul établi par borne haute du résultat fiscal (chelsyC2-isb) ; 14 : conditions PME capital libéré et détention (C2-FG1b-1) ; 13 : résultat avant IS comparé à la plaquette (C2-37f) ; 12 : effectifs du 2033-E à zéro prouvé (C2-2c6) ; 2 : lignes des corrections fiscales (lot C2-2b3a) ; 3 : don et impôt (2b3b-1) ; 4 : montant 330/350 (2b3b-2) ; 5 : réduction mécénat lue (C2-3a1) ; 6 : cause possible 350, sortie impot (C2-3a2) ; 7 : 2033-C I-II, 2033-D I-A (C2-2c1) ; 8 : 2033-E valeur ajoutée (C2-2d1) ; 9 : 2033-C III, 2033-D I-B à zéro prouvé (C2-2c2) ; 10 : cases une à une à zéro prouvé (C2-2c3) ; 11 : cases du dirigeant (C2-2c4)
export const STATUTS_R1 = ['juste', REPRIS, 'a-prouver', 'ecart', 'erreur-cabinet', 'illisible'];
/** lot FCI-repris-depose-1 : source du montant repris de la plaquette (jamais une preuve ; l'accusé de dépôt n'est pas lu) */
export const SOURCE_REPRIS_DEPOSE = 'repris de la plaquette du cabinet, dépôt non prouvé ; jamais une preuve';
export const PHRASE_REPRIS_DEPOSE = 'montant de la plaquette du cabinet repris à part (repris_depose), dépôt non prouvé ; jamais compté juste ni prouvé : statuts et compteur des justes inchangés';
/** @type {string[]} */ export const ATTEND_IS = DEP.attend_is;
const TOTAUX = /** @type {Record<string, { plus?: string[], moins?: string[], comptes?: string[] }>} */ (DEP.totaux);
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
const ZP = /** @type {{ formulaire: string, cadre: string, cessions?: boolean, p: string[], raison: string, remboursement?: string[] }[]} */ ((req('../../config/liasse_is.json').zero_prouve || {}).cadres || []);
// lot C2-2c3 : cases une à une prouvées à 0 par l'absence de tout compte de leurs préfixes (config/liasse_is.json › zero_prouve › cases)
const ZPC = /** @type {{ formulaire: string, cases: string[], p: string[], raison: string, vide_non_comparee?: boolean, mouvements?: boolean, libelles?: { p: string[], mots: string[] }, source?: string }[]} */ ((req('../../config/liasse_is.json').zero_prouve || {}).cases || []);
/**
 * Lot chelsy-c2-zero : réglages du lot lisibles, sinon erreur au chargement (le robot échoue sans écrire de jeu, l'ancien reste actif) :
 * préfixe vide, case inconnue de config/liasse-cases.json, source manquante (entrées du lot), entité inconnue de config/journal-entites.json.
 * @param {any} r règles (config/liasse_is.json)
 */
export function verifierReglesLot(r) {
  const connue = (/** @type {string} */ f, /** @type {string} */ k) => LIASSE_CASES.cases.some((x) => x.formulaire === f && x.case === String(k));
  const ENT = Object.keys(req('../../config/journal-entites.json').entites || {});
  const err = (/** @type {string} */ m) => { throw new Error(`config/liasse_is.json illisible : ${m}`); };
  const pref = (/** @type {any} */ p, /** @type {string} */ o) => { if (!Array.isArray(p) || !p.length || p.some((x) => typeof x !== 'string' || !/^\d+$/.test(x))) err(`préfixe vide ou illisible (${o})`); };
  for (const z of (r.zero_prouve && r.zero_prouve.cases) || []) {
    pref(z.p, `zero_prouve ${z.formulaire} ${z.cases}`);
    if (!Array.isArray(z.cases) || !z.cases.length || z.cases.some((/** @type {string} */ k) => !connue(z.formulaire, k))) err(`case inconnue (zero_prouve ${z.formulaire} ${z.cases})`);
    if (typeof z.raison !== 'string' || !z.raison.trim()) err(`raison manquante (zero_prouve ${z.formulaire} ${z.cases})`);
    if ((z.vide_non_comparee || z.mouvements || z.libelles) && (typeof z.source !== 'string' || !z.source.trim())) err(`source manquante (zero_prouve ${z.formulaire} ${z.cases})`);
    if (z.libelles) { pref(z.libelles.p, 'libelles'); if (!Array.isArray(z.libelles.mots) || !z.libelles.mots.length || z.libelles.mots.some((/** @type {any} */ w) => typeof w !== 'string' || !w.trim())) err('mots des libellés vides'); }
  }
  for (const z of (r.zero_prouve && r.zero_prouve.cadres) || []) if (z.remboursement) { pref(z.remboursement, 'remboursement'); if (typeof z.source_remboursement !== 'string' || !z.source_remboursement.trim()) err('source du remboursement manquante'); }
  const va = r.valeur_ajoutee || {}, naf = va.non_a_fournir;
  if (naf) {
    if (!naf.entites || typeof naf.entites !== 'object' || Array.isArray(naf.entites) || Object.entries(naf.entites).some(([e, v]) => !ENT.includes(e) || v !== true)) err('entité inconnue dans valeur_ajoutee.non_a_fournir.entites');
    if (!Array.isArray(naf.cases) || !naf.cases.length || naf.cases.some((/** @type {string} */ k) => !connue('2033-E', k))) err('case inconnue dans valeur_ajoutee.non_a_fournir.cases');
    if (naf.comparees !== undefined && (!Array.isArray(naf.comparees) || naf.comparees.some((/** @type {string} */ k) => !connue('2033-E', k)))) err('case inconnue dans valeur_ajoutee.non_a_fournir.comparees');
    if (naf.tableau !== undefined && (naf.tableau !== '2033-E' || typeof naf._tableau !== 'string' || !naf._tableau.trim())) err('tableau non à fournir : seul 2033-E permis, avec sa source (_tableau)');
    for (const c of ['commission', 'surveilles', 'charge_ou_actif', 'banques', 'couverture']) pref(naf[c], `non_a_fournir.${c}`);
    if (!naf.borne) err('borne absente'); else { pref(naf.borne.nets, 'borne.nets'); pref(naf.borne.entiers, 'borne.entiers'); }
    if (!Array.isArray(naf.ca_plaquette) || naf.ca_plaquette.some((/** @type {string} */ id) => !connue(...(/** @type {[string, string]} */ (String(id).split('|')))))) err('case inconnue dans non_a_fournir.ca_plaquette');
  }
  for (const [e, l] of Object.entries((va.loyers && va.loyers.entites) || {})) {
    if (!ENT.includes(e)) err(`entité inconnue dans valeur_ajoutee.loyers (${e})`);
    for (const x of /** @type {any[]} */ (l)) {
      pref(x.comptes, `loyers ${e}`); if (typeof x.piece !== 'string' || !x.piece.trim()) err(`pièce du loyer manquante (${e})`);
      if (typeof x.piece_sha !== 'string' || !/^[0-9a-f]{64}$/.test(x.piece_sha)) err(`empreinte de la pièce du loyer manquante ou illisible (${e})`);
      if (typeof x.entree !== 'string' || !/^[a-z0-9-]+$/.test(x.entree)) err(`entrée des documents du loyer manquante (${e})`);
    }
  }
  return true;
}
verifierReglesLot(req('../../config/liasse_is.json'));
const zpDe = (/** @type {{ formulaire: string, cadre: string, case?: string }} */ lc) => ZP.find((z) => z.formulaire === lc.formulaire && z.cadre === lc.cadre) || ZPC.find((z) => z.formulaire === lc.formulaire && z.cases.includes(String(lc.case))) || null;
// cases du cadre jamais calculées (117, 128) et leur raison : config/liasse_is.json › valeur_ajoutee › non_calculees
const NON_CALC_VA = /** @type {Record<string, string>} */ ((req('../../config/liasse_is.json').valeur_ajoutee || {}).non_calculees || {});
const VA = (/** @type {{ formulaire: string, cadre: string, case?: string }} */ lc) => lc.formulaire === '2033-E' && lc.cadre === CADRE_VA && !(String(lc.case) in NON_CALC_VA);

/** raison d'une case hors du périmètre calculé (jamais un 0 déduit) */
function raisonHors(/** @type {{ formulaire: string, cadre: string, case?: string }} */ c) {
  if (c.formulaire === '2033-A' || (c.formulaire === '2033-B' && c.cadre.startsWith('A'))) return 'aucune règle de compte pour cette case (config/liasse_is.json) : valeur non calculée';
  if (c.formulaire === '2033-B') return 'résultat fiscal : corrections fiscales (lot 2b3) et IS (lot C2-3)';
  if (c.formulaire === '2033-C' || c.formulaire === '2033-D') return 'immobilisations, amortissements, provisions : lot suivant';
  if (c.formulaire === '2033-E' && c.cadre === CADRE_VA && c.case && c.case in NON_CALC_VA) return NON_CALC_VA[c.case];
  if (c.formulaire === '2033-E') return 'case sans compte (R6) : effectifs, valeur ajoutée, CVAE à lire sur pièce';
  return 'IS et récapitulation de la 2065 : lot C2-3';
}

/**
 * @param {{ an: number, cfg: { comptes?: Record<string, string>, comptes_a_prouver?: Record<string, string>, alternatives?: Record<string, string[]>, od?: { is?: { compte?: string } } },
 *   journal: { balance: Record<string, { debit: number, credit: number, solde: number, statut: string, a_prouver?: number }>, statuts: { quoi: string, statut: string, raison?: string | null, comptes?: string[] }[], ecritures?: { origine?: string, source?: string, lignes?: { compte: string, debit: number, credit: number }[] }[],
 *     controles: { ok: boolean, a_prouver?: { compte: string }[], soldes_banque?: { compte: string, date: string, egal: boolean }[] } } | null,
 *   liasse: { cases: Record<string, { etat: string, centimes?: number }>, a_prouver?: string[] } | null, regles: any,
 *   corrections?: { lignes: { sci?: string, motif: string, case: string | null, centimes: number | null, raison: string }[] }, jur?: any,
 *   borne?: { borne: number | null, etabli: boolean, raison: string | null, detail: Record<string, number> | null } | null, raisonPlaquette?: string[] | null,
 *   n1?: { cases: Record<string, { etat: string, centimes?: number }>, a_prouver?: string[] } | null, transferts?: { montant: number, nombre: number } | null,
 *   entite?: string | null, pieces?: { sha: string, effet: string | null }[] | null }} e
 */
export function casesEntite({ an, cfg: brut, journal, liasse, regles, corrections, jur = null, borne = null, raisonPlaquette = null, n1 = null, transferts = null, entite = null, pieces = null }) {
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
    for (const s of journal.statuts || []) if (s.statut !== 'prouve' && !(Array.isArray(s.comptes) && s.comptes.length)) global.push(`${s.quoi} : ${s.raison || 'à prouver'} (aucun compte cité)`);
    if (!journal.controles || !journal.controles.ok) global.push('contrôles du journal faux (équilibre, lignes de banque, soldes, refus)');
    const soldes = (journal.controles && journal.controles.soldes_banque) || [];
    if (!Object.keys(cfg.comptes || {}).length) global.push('aucun compte de banque en réglage : soldes au 31/12 non contrôlés');
    for (const id of Object.keys(cfg.comptes || {})) if (!soldes.some((s) => s.compte === id && s.date === `${an}-12-31` && s.egal)) global.push(`compte de banque ${id} : solde du journal au 31/12 non égal au relevé ou absent`);
    const lignes = (journal.controles && journal.controles.a_prouver) || [];
    for (const [n, x] of Object.entries(balance)) {
      if (n.startsWith('47') && (x.solde !== 0 || x.statut !== 'prouve' || lignes.some((y) => y.compte === n))) global.push(`compte d'attente ${n} : nature inconnue`);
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
    for (const s of journal.statuts || []) {
      if (s.statut === 'prouve') continue;
      for (const n of s.comptes || []) contaminer(n, `${s.quoi} : ${s.raison || 'à prouver'}`);
      // un statut qui ne touche aucune case connue (comptes que nulle règle ne classe) ne doit pas disparaître sans bruit
      if (s.comptes && s.comptes.length && !(s.comptes.some((n) => horsE(n, regles)))) global.push(`${s.quoi} : ${s.raison || 'à prouver'} (comptes cités sans case)`);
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
  if (journal && !ouvertures.length) {
    for (const r of regles.immobilisations || []) for (const k of [r.brut, r.amort].filter(Boolean)) for (const i of [0, 3]) marquer(idCase('2033-C', k[i]), 'à-nouveaux absents du journal');
    for (const r of regles.provisions || []) for (const i of [0, 3]) marquer(idCase('2033-D', r.cases[i]), 'à-nouveaux absents du journal');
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
  const IDS_VA = LIASSE_CASES.cases.filter((x) => VA(x)).map((x) => idCase(x.formulaire, x.case));
  // lot chelsy-c2-zero : loyer classé par la convention lue (config/liasse_is.json › valeur_ajoutee.loyers, BOI-CVAE-BASE-20-20 § 160) :
  // bien corporel, sans sous-location, en cours depuis plus de six mois à la clôture (début au plus tard le 30 juin), non résiliée, chaque compte cité au journal et prouvé
  const lignesDoute = (journal && journal.controles && journal.controles.a_prouver) || [];
  /** @type {Set<string>} */ const loyersLus = new Set();
  /** @type {Set<string>} */ const loyersSansPiece = new Set();
  for (const x of (VAR && VAR.loyers && VAR.loyers.entites && entite ? VAR.loyers.entites[entite] : null) || []) {
    if (!x || x.bien_corporel !== true || x.sous_location !== false || x.fin != null || typeof x.debut !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(x.debut) || x.debut > `${an}-06-30` || !Array.isArray(x.comptes) || !x.comptes.length) continue;
    // relecture du lot (MOYEN 3) : la pièce citée (empreinte) doit être parmi les pièces lues et contrôlées de l'entité (jeu
    // « documents-<e>-<entree> »), avec une date d'effet lue au plus tard le 30 juin de l'exercice ; sinon le loyer n'est pas classé
    if (!(pieces || []).some((/** @type {any} */ y) => y && y.sha === x.piece_sha && typeof y.effet === 'string' && /^\d{4}-\d\d-\d\d$/.test(y.effet) && y.effet <= `${an}-06-30`)) { for (const n of x.comptes) loyersSansPiece.add(n); continue; }
    if (x.comptes.every((/** @type {string} */ n) => balance[n] && balance[n].statut === 'prouve' && !lignesDoute.some((/** @type {any} */ y) => y.compte === n))) for (const n of x.comptes) loyersLus.add(n);
  }
  if (VAR) for (const n of connus) {
    for (const nr of VAR.nature) if (nr.p.some((/** @type {string} */ x) => n.startsWith(x)) && !(nr.loyer && loyersLus.has(n))) {
      for (const k of nr.cases) marquer(idCase('2033-E', k), `compte ${n} : ${nr.raison}`);
      if (nr.loyer && loyersSansPiece.has(n)) for (const k of nr.cases) marquer(idCase('2033-E', k), `compte ${n} : convention non retrouvée parmi les pièces lues de l'entité (empreinte de la config, date d'effet au plus tard le 30/06)`);
      for (const k of nr.sans_valeur ? nr.cases : (nr.sans_valeur_cases || [])) sansValeurVA.add(idCase('2033-E', k));
    }
    if (horsRegleValeurAjoutee(n, VAR)) for (const id of IDS_VA) marquer(id, `compte ${n} sans ligne ni exclusion de la valeur ajoutée (config/liasse_is.json › valeur_ajoutee)`);
  }
  // lot C2-2c2 : signes d'opération (plan-c2-2c2.md v2) : tout le cadre à prouver, jamais un 0 lu
  for (const z of ZP) {
    const ids = LIASSE_CASES.cases.filter((x) => x.formulaire === z.formulaire && x.cadre === z.cadre).map((x) => idCase(x.formulaire, x.case));
    const m = (/** @type {string} */ r) => { for (const id of ids) marquer(id, r); };
    for (const n of connus) if (z.p.some((x) => n.startsWith(x))) m(z.raison.replace('{n}', n));
    if (!z.cessions) continue;
    // lot chelsy-c2-zero : crédit d'un prêt ou d'une créance immobilisée (préfixes « remboursement », ou compte dont toutes les alternatives
    // de classe 2 y sont) dont chaque contrepartie est une banque de l'entité = remboursement, pas une cession (PCG art. 1214-46) ; une
    // contrepartie non bancaire, un titre ou une immobilisation crédités, ou un solde créditeur à la clôture = à prouver
    const REMB = /** @type {string[]} */ (z.remboursement || []);
    const pret = (/** @type {string} */ n) => REMB.some((x) => n.startsWith(x));
    const banqueE = (/** @type {string} */ n) => /^5[13]/.test(n) || Object.values(cfg.comptes || {}).includes(n);
    const immo = (/** @type {string} */ n) => /^2/.test(n) && !/^2[89]/.test(n);
    /** @type {Set<string>} */ const rembourses = new Set();
    for (const e of ecr) {
      if (e.origine === 'ouverture') continue;
      const ls = /** @type {any[]} */ (e.lignes || []);
      for (const l of ls) {
        if (l.debit > 0 && /^28/.test(l.compte)) m(`débit sur l'amortissement ${l.compte} dans l'année : sortie d'actif possible`);
        if (!(l.credit > 0)) continue;
        const alt = ((cfg.alternatives || {})[l.compte] || []).filter(immo);
        if (!immo(l.compte) && !alt.length) continue;
        if (!(immo(l.compte) ? pret(l.compte) : true) || !alt.every(pret)) {
          if (immo(l.compte)) m(`crédit sur l'immobilisation ${l.compte} dans l'année : sortie d'actif possible, plus et moins-values non calculées`);
          if (alt.length) m(`compte ${l.compte} crédité dans l'année, classement possible en ${alt.join(' / ')} (config alternatives) : remboursement = sortie d'actif possible`);
          continue;
        }
        const autres = ls.filter((y) => y !== l && !banqueE(y.compte));
        if (autres.length) m(`crédit du prêt ou de la créance ${l.compte} contre ${[...new Set(autres.map((y) => y.compte))].join(', ')} (contrepartie non bancaire) : cession ou dation possible, plus et moins-values non calculées`);
        else rembourses.add(l.compte);
      }
    }
    for (const n of rembourses) if (!balance[n] || balance[n].debit - balance[n].credit < 0) m(`compte ${n} remboursé au-delà de son solde (solde créditeur ou absent à la clôture) : sortie d'actif possible`);
    if (journal && !ecr.length && [...connus].some((n) => /^2/.test(n) || ((cfg.alternatives || {})[n] || []).some((x) => /^2/.test(x)))) m('écritures du journal absentes : mouvements des immobilisations non vus');
    if ([...connus].some((n) => /^27/.test(n)) && [...connus].some((n) => /^76/.test(n))) m('titres immobilisés (27) et produits financiers (76) : distribution ou répartition de fonds (régularisations) possible');
  }
  // un compte parent d'un préfixe (zéros de fin ôtés, ex. 660000 pour 661) peut le nourrir : il le voit aussi
  const vu = (/** @type {string} */ n, /** @type {string} */ x) => { const r = n.replace(/0+$/, ''); return n.startsWith(x) || (r.length > 0 && x.startsWith(r)); };
  // lot chelsy-c2-zero : « mouvements » : seuls les mouvements de l'année comptent (lignes hors ouverture, statuts, réglages, et tout écart
  // entre la balance et les à-nouveaux) ; « libelles » : ligne des préfixes donnés dont le libellé porte un des mots (liste fermée)
  /** @type {Record<string, { debit: number, credit: number }>} */ const ouv = {};
  for (const e of ouvertures) for (const l of e.lignes || []) { const o = ouv[l.compte] || (ouv[l.compte] = { debit: 0, credit: 0 }); o.debit += l.debit; o.credit += l.credit; }
  const bougent = new Set([...ecr.filter((/** @type {any} */ e) => e.origine !== 'ouverture').flatMap((/** @type {any} */ e) => (e.lignes || []).map((/** @type {any} */ l) => l.compte)),
    ...((journal && journal.statuts) || []).flatMap((x) => x.comptes || []), ...Object.keys(cfg.comptes_a_prouver || {}), ...Object.values(cfg.alternatives || {}).flat(),
    ...Object.entries(balance).filter(([n, x]) => !ouv[n] || ouv[n].debit !== x.debit || ouv[n].credit !== x.credit).map(([n]) => n)]);
  for (const z of ZPC) {
    for (const n of z.mouvements ? bougent : connus) if (z.p.some((x) => vu(n, x))) for (const k of z.cases) marquer(idCase(z.formulaire, k), z.raison.replace('{n}', n));
    if (z.mouvements && journal && !Array.isArray(journal.ecritures)) for (const k of z.cases) marquer(idCase(z.formulaire, k), 'écritures du journal absentes : mouvements de l\'année non vus');
    if (z.libelles) for (const e of ecr) {
      if (e.origine === 'ouverture') continue;
      for (const l of e.lignes || []) {
        if (!z.libelles.p.some((x) => String(l.compte).startsWith(x))) continue;
        const t = `${/** @type {any} */ (e).lib || ''} ${/** @type {any} */ (l).libelle || ''}`.toLowerCase();
        if (z.libelles.mots.some((w) => t.includes(w.toLowerCase()))) for (const k of z.cases) marquer(idCase(z.formulaire, k), `ligne ${l.compte} au libellé d'appel de cotisation : case non calculée`);
      }
    }
    // relecture du lot (MOYEN 1) : libellés de la balance lus aussi ; un compte des préfixes qui bouge dans l'année sans aucune ligne
    // d'écriture lisible (écritures absentes, vides ou ouverture seule) : libellé non vu, jamais un 0 supposé
    if (z.libelles && journal) {
      const lignesVues = new Set(ecr.filter((/** @type {any} */ e) => e.origine !== 'ouverture').flatMap((/** @type {any} */ e) => (e.lignes || []).map((/** @type {any} */ l) => l.compte)));
      for (const [n, x] of Object.entries(balance)) {
        if (!z.libelles.p.some((p) => n.startsWith(p))) continue;
        const t = `${/** @type {any} */ (x).lib || ''} ${/** @type {any} */ (x).libelle || ''}`.toLowerCase();
        if (z.libelles.mots.some((w) => t.includes(w.toLowerCase()))) for (const k of z.cases) marquer(idCase(z.formulaire, k), `compte ${n} au libellé d'appel de cotisation (balance) : case non calculée`);
        const o = ouv[n];
        if (!lignesVues.has(n) && (!o || o.debit !== x.debit || o.credit !== x.credit)) for (const k of z.cases) marquer(idCase(z.formulaire, k), `compte ${n} sans écriture lisible dans l'année : libellé non vu, appel de cotisation possible`);
      }
    }
  }
  // relecture 1 : sans à-nouveaux, un solde ancien de bilan (classes 1 à 5) n'est pas vu : l'absence de compte ne prouve rien
  if (journal && !ouvertures.length) for (const z of ZPC) if (z.p.some((x) => /^[1-5]/.test(x))) for (const k of z.cases) marquer(idCase(z.formulaire, k), 'à-nouveaux absents du journal : soldes anciens non vus');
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

  const valeur = (/** @type {string} */ id) => { const [f, k] = id.split('|'); const v = zpDe(parId.get(id) || { formulaire: '', cadre: '' }) ? 0 : f === '2033-A' ? (k in c.A ? c.A[k] : c.dontA[k]) : f === '2033-C' ? ann.C[k] : f === '2033-D' ? ann.D[k] : f === '2033-E' ? va.cases[k] : (k in c.B ? c.B[k] : c.dontB[k]); return v || 0; };

  // valeur de l'appli : null pour une case à prouver dont rien n'est connu (journal absent, aucun compte, ou un total dont une
  // composante est null) ; jamais un 0 par défaut (R3)
  /** @type {Map<string, number | null>} */ const memo = new Map();
  const appliDe = (/** @type {string} */ id) => {
    if (memo.has(id)) return /** @type {number | null} */ (memo.get(id));
    memo.set(id, null);
    let v = /** @type {number | null} */ (arrondiEuro(valeur(id)));
    const aProuver = global.length > 0 || raisons.has(id);
    if (!journal || sansValeurVA.has(id)) v = null;
    else if (aProuver && id in TOTAUX) { const d = TOTAUX[id]; if ([...(d.plus || []), ...(d.moins || [])].some((x) => !estCalculee(x) || appliDe(x) === null)) v = null; }
    else if (aProuver && !((contributeurs.get(id) || 0) > 0)) v = null;
    memo.set(id, v); return v;
  };
  /** @type {Record<string, any>} */ const cases = {};
  for (const lc of LIASSE_CASES.cases) {
    const id = idCase(lc.formulaire, lc.case);
    const p = liasse && liasse.cases ? liasse.cases[id] : null;
    const lisible = !!p && (p.etat === 'imprime' || p.etat === 'vide-ancre') && Number.isInteger(p.centimes) && /** @type {number} */ (p.centimes) % 100 === 0;
    const imprime = lisible ? /** @type {number} */ (p && p.centimes) / 100 : null;
    const base = { imprime, juge: 'a-verifier', raison_juge: RAISON_JUGE, cause: null };
    if (!estCalculee(id)) {
      cases[id] = { ...base, appli: null, statut: 'a-prouver', raison: raisonHors(lc) }; continue;
    }
    const r = [...global, ...(raisons.get(id) || [])];
    const appli = appliDe(id);
    if (r.length) { cases[id] = { ...base, appli, statut: 'a-prouver', raison: r.join(' ; ') }; continue; }
    // lot chelsy-c2-zero : case vide de la plaquette : jamais « 0 lu » ; zéro prouvé par le journal seul
    const zp = zpDe(lc);
    if (zp && /** @type {any} */ (zp).vide_non_comparee && p && p.etat === 'vide-ancre' && appli === 0) { cases[id] = { ...base, imprime: null, appli, statut: 'juste', raison: 'plaquette : case vide, non comparée' }; continue; }
    if (!lisible) { cases[id] = { ...base, appli, statut: 'illisible', raison: liasse ? `case de la plaquette ${p ? p.etat : 'absente'} : non comparée` : 'plaquette de l\'exercice absente' }; continue; }
    const rep = reprises.get(id);
    if (appli === imprime) cases[id] = rep ? { ...base, appli, statut: REPRIS, raison: `égal à la plaquette, jamais prouvé : ${[...rep].join(' ; ')}` } : { ...base, appli, statut: 'juste', raison: null };
    else cases[id] = { ...base, appli, statut: 'ecart', raison: `appli ${appli} €, plaquette ${imprime} € : écart sans cause écrite` };
  }
  // lot chelsy-c2-zero : 2033-E non à fournir sous le seuil (compta/faits/non-a-fournir.js) ; refusée : cases inchangées, raison ajoutée
  const naf = nonAFournir({ an, entite, cfg, journal, liasse, regle: VAR && VAR.non_a_fournir, global });
  // relecture du lot (MOYEN 2) : « tableau » = tout le formulaire non dû (config/fiscalite.json › formulairesRSI.regle2033E : effectifs et
  // valeur ajoutée) ; « cases » = cases dont un montant imprimé contredit la borne (compta/faits/non-a-fournir.js) ; les autres cases
  // du tableau gardent le montant imprimé du cabinet, non comparé
  const NAFR = (VAR && VAR.non_a_fournir) || {}, NAFC = (NAFR.cases || []).map((/** @type {string} */ k) => idCase('2033-E', k));
  // essais du lot : choix chelsy-c2z-loyer (expert) : les cases « comparees » (125) gardent leur calcul et leur comparaison à la plaquette
  const NAFK = new Set((NAFR.comparees || []).map((/** @type {string} */ k) => idCase('2033-E', k)));
  const NAFT = [...new Set([...NAFC, ...LIASSE_CASES.cases.filter((x) => NAFR.tableau && x.formulaire === NAFR.tableau).map((x) => idCase(x.formulaire, x.case))])].filter((id) => !NAFK.has(id));
  if (naf) for (const id of NAFT) {
    const x = cases[id];
    if (!x) continue;
    if (naf.applique) { const p = liasse && liasse.cases ? liasse.cases[id] : null; cases[id] = { ...x, ...(p && p.etat === 'vide-ancre' ? { imprime: null } : {}), appli: null, statut: 'juste', cause: null, raison: `${naf.raison} ; ${p && p.etat === 'imprime' && p.centimes === 0 ? 'plaquette : 0 imprimé, concordance' : p && p.etat === 'vide-ancre' ? 'plaquette : case vide, non comparée' : p && p.etat === 'imprime' && !NAFC.includes(id) ? 'plaquette : montant imprimé, non comparé (tableau non dû)' : 'plaquette : case non lue, non comparée'}` }; }
    else if (x.statut !== 'juste') cases[id] = { ...x, raison: `${x.raison ? `${x.raison} ; ` : ''}non à fournir refusé : ${naf.raison}` };
  }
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
    }
  }
  // lot chelsy-rf-formules : résultat fiscal du cadre B (après les corrections fiscales, avant la reprise de la plaquette)
  const rf = resultatFiscal(cases, global);
  for (const id of Object.keys(rf)) cases[id] = rf[id];
  // lot deficits-is-1 : 352 / 354 → déficits (356, 360, 2033-D cadre II) → 370 / 372 → 860 / 870 (plaquette précédente n1 : jeu liasse-<e> de l'année d'avant)
  const df = finCadreII(resultatFiscal(deficitsEntite({ an, cases, n1, journal, fisc: FISCALITE.reportDeficitsIS, global, reprisAnnees: EXERCICES_REPRIS, transferts }), global), global);
  for (const id of Object.keys(df)) cases[id] = df[id];
  // lot is-cadre-c-1 (après les déficits du lot deficits-is-1, pour lire 360, 370, 372 finaux) : cadre C de la 2065 (reprises du 2033-B et du 2033-C, ventilation du bénéfice) et impôt sur ce qui est lu
  const pme = conditionsPme({ an, cases, centimes: Object.fromEntries(['210', '214', '218', '230'].map((k) => [k, valeur(`2033-B|${k}`)])), jur, journal }); // lot pme-ca-libere-1 : mêmes centimes que les cases
  const cadre = cadreC({ an, cases, global: [...new Set(global)], pme, borne, duree: pme.duree, resultatComptable: journal && controles.equilibre && controles.tous_classes ? arrondiEuro(c.B['310']) : null });
  for (const id of Object.keys(cadre.cases)) cases[id] = cadre.cases[id];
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
      if ((/** @type {any} */ (lc).type || 'montant') !== 'montant') rd = { euros: null, repris_raison: 'case non monétaire : pas de reprise' };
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
  for (const [id, x] of Object.entries(cases)) {
    if (x.statut !== 'ecart' || x.cause || id in TOTAUX || id in CORR || rfIds.has(id) || IDS_DEFICITS.includes(id)) continue;
    const k = causeEcartCase({ id, imprime: x.imprime, journal, cfg, regles, c });
    if (k) cases[id] = { ...x, cause: k.cause, raison: k.raison };
  }
  const compte = Object.fromEntries(STATUTS_R1.map((s) => [s, Object.values(cases).filter((x) => x.statut === s).length]));
  const compteur = { ...compterCases(Object.fromEntries(Object.entries(cases).map(([id, x]) => [id, { statut: x.statut, raison: x.raison || undefined }]))), par_statut: compte, sans_cause: Object.values(cases).filter((x) => x.statut === 'ecart' && !x.cause).length,
    // lot chelsy-c2-compteur : étape 38, justes / en attente d'un papier nommé (liste commune) / bloquantes, sur le journal et le réglage du calcul
    etape38: compterEtape38(Object.fromEntries(Object.entries(cases).map(([id, x]) => [id, { statut: x.statut, raison: x.raison }])), LIASSE_CASES, { journal, comptes_a_prouver: cfg.comptes_a_prouver || {} }) };
  if (repris !== null) Object.assign(compteur, { repris_depose: repris });
  const resultat_avant_is = resultatAvantIsPlaquette(cases, journal);
  const impot = statutImpot(cases, cfg, journal, pme, borne, cadre);
  return { version: VERSION_LIASSE_ENTITE, resultat_avant_is, controles, causes_globales: [...new Set(global)], cases, compteur, impot, ...(naf ? { non_a_fournir: naf } : {}), ...(corrections ? { corrections: corrections.lignes } : {}), a_prouver_plaquette: liasse ? [...(liasse.a_prouver || [])] : ['plaquette de l\'exercice absente'] };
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
 * @returns {{ cause: 'ecarts-des-comptes', raison: string } | null}
 */
export function causeEcartCase({ id, imprime, journal, cfg, regles, c }) {
  try {
    const [form, k] = String(id).split('|');
    const groupe = form === '2033-A' ? 'bilan' : form === '2033-B' ? 'resultat' : null;
    if (!groupe || !entier(imprime) || !c || !c.details) return null;
    if (!(regles[groupe] || []).some((/** @type {any} */ r) => r.case === k)) return null;
    if ([...(regles.dont || []), ...(regles.dontResultat || [])].some((/** @type {any} */ r) => r.case === k)) return null;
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
    const caseG = (cG[form === '2033-A' ? 'A' : 'B'][k]) || 0, caseA = (c[form === '2033-A' ? 'A' : 'B'][k]) || 0;
    if (arrondiEuro(caseG) !== imprime || caseA === caseG) return null;
    // cases où chaque compte (à solde non nul) est classé, des deux côtés
    /** @param {any} cc */ const ou = (cc) => { /** @type {Map<string, Set<string>>} */ const m = new Map(); for (const g of ['bilan', 'resultat', 'dont', 'dontResultat']) for (const [kk, xs] of Object.entries(cc.details[g] || {})) for (const x of /** @type {any[]} */ (xs)) { const s = m.get(x.num) || new Set(); s.add(`${g === 'bilan' || g === 'dont' ? 'A' : 'B'}|${kk}`); m.set(x.num, s); } return m; };
    const ouA = ou(c), ouG = ou(cG), cible = `${form === '2033-A' ? 'A' : 'B'}|${k}`;
    const montant = (/** @type {any} */ cc, /** @type {string} */ n) => ((cc.details[groupe] || {})[k] || []).filter((/** @type {any} */ x) => x.num === n).reduce((t, /** @type {any} */ x) => t + x.montant, 0);
    const lignes = cmp.lignes.filter((/** @type {any} */ l) => l.appli.some((/** @type {string} */ a) => (ouA.get(a) || new Set()).has(cible)) || (ouG.get(l.gl) || new Set()).has(cible));
    if (!lignes.length) return null;
    // chaque compte de la balance classé dans la case a sa ligne ; chaque compte grand livre classé dans la case aussi (par construction)
    for (const [n, s] of ouA) if (s.has(cible) && !lignes.some((/** @type {any} */ l) => l.appli.includes(n))) return null;
    let somme = 0, garde = 0, imprime1 = 0; /** @type {string[]} */ const dit = [], repris = [];
    for (const l of lignes) {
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
    if (!dit.length || somme !== caseA - caseG) return null;
    for (const g of repris) dit.push(`compte ${g} : écriture reprise des comptes N-1 approuvés (à-nouveau ou son extourne), jamais prouvée`);
    return { cause: 'ecarts-des-comptes', raison: `appli ${arrondiEuro(caseA)} €, plaquette ${imprime} € (= grand livre du cabinet recalculé, arrondi à l'euro) : écart de la case égal, au centime, à la somme des écarts de ses comptes, chacun expliqué ; ${dit.join(' ; ')}` };
  } catch { return null; }
}
