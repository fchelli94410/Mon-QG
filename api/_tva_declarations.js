// S7 (06/12/2026) : déclarations de TVA de FCI comparées aux écritures de l'exercice (relecture du 06/12 prise en compte).
//  - Déclarations chargées dans qg_etat « tva-declarations:<société>:<an> » (liste de { periode, collectee, deductible,
//    netAPayer } en euros, une par déclaration déposée), lues avec listeEtat (api/_etat.js).
//  - Comparaison au centime sur les LIGNES du FEC de l'année (à-nouveaux exclus). Écriture de liquidation = écriture qui
//    touche 4455x (TVA à décaisser), 44567 (crédit à reporter) ou 44583 (remboursement demandé) : elle solde la TVA d'une
//    période déjà déclarée, elle n'en crée pas.
//      TVA collectée (TVA brute) = crédits − débits des comptes 4457x et 4452 (TVA autoliquidée) hors liquidations : les
//        avoirs (débits) sont déduits ;
//      TVA déductible = débits − crédits des comptes 4456x hors 44567, hors liquidations ;
//      net à payer = crédits du compte 44551 dans les liquidations. Une liquidation est datée après sa période (TVA de
//        décembre liquidée en janvier N+1) : la date de l'écriture ne dit pas la période → un écart sur ce poste est
//        « à vérifier », jamais compté comme un écart prouvé.
//  - Aucune déclaration chargée, ou lignes du FEC indisponibles : « inconnu » (jamais vert). Périodicité (config › tva ›
//    periodicite) inconnue ou période manquante : « a_completer ». Société non assujettie (Chelsy) : tâche SIE, jamais cochée.
import { listeEtat } from './_etat.js';
import { COLONNES_FEC, montantCentimes } from './_fec.js';
import { FORMULAIRES_TVA as FORMULAIRES } from './_verite.js';
import { PRENOM } from './_config.js';

/** @param {string} op @param {number} an @param {(k: string) => Promise<any>} [lire] */
export function declarationsTVA(op, an, lire) {
  return listeEtat(`tva-declarations:${op}:${an}`, lire);
}

const OUVERTURE = ['AN', 'RAN', 'ANO', 'ANX'];
const estLiquidation = (/** @type {string} */ n) => n.startsWith('4455') || n.startsWith('44567') || n.startsWith('44583');
/**
 * Lignes d'un FEC (texte, tabulation ou « | ») utiles à la TVA ; null si le texte manque ou est illisible.
 * @param {string | null | undefined} texte
 * @returns {{ ecriture: string, compte: string, debit: number, credit: number, liquidation: boolean }[] | null}
 */
export function lignesTVA(texte) {
  const l = String(texte || '').replace(/^﻿/, '').split(/\r?\n/).filter((x) => x !== '');
  if (!l.length) return null;
  const sep = l[0].includes('\t') ? '\t' : l[0].includes('|') ? '|' : null;
  if (!sep) return null;
  const en = l[0].split(sep), ix = Object.fromEntries(COLONNES_FEC.map((k) => [k, en.indexOf(k)]));
  if (['JournalCode', 'EcritureNum', 'CompteNum', 'Debit', 'Credit'].some((k) => ix[k] < 0)) return null;
  const lignes = [];
  for (const x of l.slice(1)) {
    const c = x.split(sep), d = montantCentimes(c[ix.Debit]), k = montantCentimes(c[ix.Credit]);
    if (d === null || k === null) return null;
    if (OUVERTURE.includes(String(c[ix.JournalCode]).trim().toUpperCase())) continue;
    lignes.push({ ecriture: `${c[ix.JournalCode]}|${c[ix.EcritureNum]}`, compte: String(c[ix.CompteNum]).trim(), debit: d, credit: k, liquidation: false });
  }
  const liq = new Set(lignes.filter((x) => estLiquidation(x.compte)).map((x) => x.ecriture));
  for (const x of lignes) x.liquidation = liq.has(x.ecriture);
  return lignes;
}

const POSTES = [
  { id: 'collectee', nom: 'TVA collectée (brute)', champ: 'collectee', comptes: '4457x et 4452, crédits − débits, hors liquidations', mesure: (/** @type {any} */ x) => (!x.liquidation && (x.compte.startsWith('4457') || x.compte.startsWith('4452')) ? x.credit - x.debit : 0) },
  { id: 'deductible', nom: 'TVA déductible', champ: 'deductible', comptes: '4456x hors 44567, débits − crédits, hors liquidations', mesure: (/** @type {any} */ x) => (!x.liquidation && x.compte.startsWith('4456') && !x.compte.startsWith('44567') ? x.debit - x.credit : 0) },
  { id: 'netAPayer', nom: 'TVA nette à payer', champ: 'netAPayer', comptes: '44551, crédits des liquidations', mesure: (/** @type {any} */ x) => (x.liquidation && x.compte.startsWith('44551') ? x.credit : 0), periodeIncertaine: true }
];
const ATTENDUES = { mensuelle: 12, trimestrielle: 4, annuelle: 1 };
const cts = (/** @type {any} */ v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) : null);
const e2 = (/** @type {number} */ c) => (c / 100).toFixed(2);

/** tâche : charger les déclarations de TVA de l'année @param {string} op @param {number} an @param {string} [nom] */
const tacheCharger = (op, an, nom = '') => ({ source_id: `tva-declarations:${op}:${an}`, titre: `${an} : charger les déclarations de TVA ${an} de ${nom || op.toUpperCase()} dans Mon QG`, detail: `Montants de chaque déclaration (TVA collectée, déductible, nette à payer) pris sur impots.gouv (espace professionnel), lus puis chargés avec l’outil noter_tva : sans elles, la TVA ${an} reste « inconnue ».`, faite: false, manuelle: true });
/** tâche : confirmer le non-assujettissement au SIE @param {any} t bloc tva @param {string} op @param {string} [nom] */
export const tacheSIE = (t, op, nom = '') => ({ source_id: `tva-sie:${op}`, titre: `Confirmer au SIE que ${nom || op.toUpperCase()} n’est pas assujettie à la TVA`, detail: (t && t.aConfirmer) || 'à confirmer auprès du service des impôts des entreprises', faite: false, manuelle: true });

// 07/12 (S7, audit des données d'entrée) : où trouver chaque donnée qui manque (jamais Fideliance quand une autre source existe).
//  - déclarations : impots.gouv, espace professionnel (case fci|comptes|tva) ;
//  - périodicité : impots.gouv, espace professionnel (compte fiscal › obligations : régime de TVA) ;
//  - lignes du FEC : exercice avant config › fec › premierExercice = FEC du cabinet (mails reçus de Fideliance, puis OneDrive ;
//    Fideliance seulement si introuvable) ; à partir de premierExercice = écritures tenues par Mon QG (S1), rien à demander.
/** @param {any} cfg @param {number} an @param {string} op */
export function sourceFEC(cfg, an, op = '') {
  const premier = cfg && cfg.fec && Number.isInteger(cfg.fec.premierExercice) ? cfg.fec.premierExercice : null;
  if (premier === null) return { quoi: `lignes du FEC ${an}`, source: 'inconnue', ou: 'premier exercice tenu par Mon QG inconnu (config › fec › premierExercice)', demander: false };
  if (an >= premier) return { quoi: `écritures ${an}`, source: 'Mon QG', ou: `tenues par Mon QG (FEC ${an} produit par l’outil, exigence S1)`, demander: false };
  return { quoi: `FEC ${an} du cabinet`, source: 'cabinet', case: `${op}|comptes|fec`, ou: 'mails reçus du cabinet (pièce jointe), puis OneDrive', demander: 'le cabinet seulement si introuvable' };
}
const SOURCE_DECLARATIONS = (/** @type {string} */ op, /** @type {number} */ an) => ({ quoi: `déclarations de TVA ${an}`, source: 'impots.gouv', case: `${op}|comptes|tva`, ou: 'impots.gouv (espace professionnel, déclarations de TVA déposées)', demander: false });
// 07/12 (S7) : le robot ne se connecte jamais à impots.gouv. La périodicité se lit dans ce qui est déjà là (periodiciteTVA) ;
// sinon « inconnu » et une ligne « À collecter » pour Franck (il la recopie de son espace professionnel). Rien de deviné.
const SOURCE_PERIODICITE = { quoi: 'périodicité des déclarations de TVA', source: `${PRENOM}`, qui: `${PRENOM}`, ou: `cherchée d’abord dans ce qui est déjà là (déclarations de TVA chargées, mails « Télé déclaration TVA » ou « EDI-TVA » du cabinet, OneDrive, relevés : TVA1-MMAAAA-3310CA3) ; sinon ${PRENOM} la recopie depuis son espace professionnel impots.gouv (le robot ne s’y connecte jamais) dans la configuration (tva › periodiciteLue › année, avec sa source)`, demander: false };
const FORME_PERIODE = (/** @type {string} */ p) => (/^\d{4}-T[1-4]$/.test(p) ? 'trimestrielle' : /^\d{4}-(0[1-9]|1[0-2])$/.test(p) ? 'mensuelle' : /^\d{4}$/.test(p) ? 'annuelle' : null);
// 07/12 (relecture G2) : formulaire et période doivent aller ensemble : CA12 = période AAAA (annuelle) ; CA3 = mois ou trimestre.
/** périodicité prouvée par une déclaration (formulaire lu + période), sinon null @param {any} d */
const periodiciteDe = (d) => {
  const f = String((d && d.formulaire) || '').toUpperCase(), forme = FORME_PERIODE(String((d && d.periode) || '').toUpperCase());
  if (f === 'CA12') return forme === 'annuelle' ? 'annuelle' : null;
  if (f === 'CA3') return forme === 'mensuelle' || forme === 'trimestrielle' ? forme : null;
  return null;
};
/** CA12 pour une périodicité annuelle, CA3 sinon @param {string} v */
const formulaireDe = (v) => (v === 'annuelle' ? 'CA12' : 'CA3');
/**
 * Périodicité de TVA de l'année, avec sa source, sans jamais deviner :
 * 1. configuration (tva › periodicite) ;
 * 2. déclarations de l'année déjà chargées dont le formulaire (CA3 ou CA12) a été lu dans la pièce et va avec la période
 *    (une déclaration sans formulaire ne prouve rien ; formes mêlées = inconnue) ;
 * 3. lue dans un document de cette année-là (tva › periodiciteLue › AAAA = { valeur, source }).
 * Contradiction avec l'indice de l'année (tva › indices › AAAA › formulaire, ex. prélèvement « 3310CA3 » = CA3) : inconnue.
 * Une autre année ne sert que d'indice (le régime peut changer).
 * @param {any} t bloc tva @param {number} an @param {any[]} [declarations]
 * @returns {{ valeur: string | null, source: string | null, indice?: string, contradiction?: string }}
 */
export function periodiciteTVA(t, an, declarations = []) {
  if (!t) return { valeur: null, source: null };
  if (ATTENDUES[/** @type {keyof typeof ATTENDUES} */ (t.periodicite)]) return { valeur: t.periodicite, source: 'configuration (tva › periodicite)' };
  const ind = t.indices && t.indices[String(an)];
  const contre = (/** @type {string} */ v, /** @type {string} */ source) => (ind && ind.formulaire && String(ind.formulaire).toUpperCase() !== formulaireDe(v)
    ? { valeur: null, source: null, contradiction: `${source} dit ${v} (${formulaireDe(v)}), mais ${ind.source || 'l’indice de l’année'} dit ${ind.formulaire} : périodicité inconnue, à collecter` } : null);
  const de = (declarations || []).filter((d) => d && String(d.periode || '').startsWith(String(an)));
  const formes = [...new Set(de.map(periodiciteDe))];
  if (formes.length === 1 && formes[0]) {
    const d = de[0], source = `déclaration ${String(d.formulaire).toUpperCase()} chargée (période ${d.periode}${d.source ? `, ${d.source}` : ''})`;
    return contre(formes[0], source) || { valeur: formes[0], source };
  }
  const lue = t.periodiciteLue && t.periodiciteLue[String(an)];
  if (lue && ATTENDUES[/** @type {keyof typeof ATTENDUES} */ (lue.valeur)] && lue.source) return contre(lue.valeur, lue.source) || { valeur: lue.valeur, source: lue.source };
  const autres = Object.keys(t.periodiciteLue || {}).filter((k) => /^\d{4}$/.test(k) && Number(k) < Number(an)).sort(); // relecture 08/12 : dernière année AVANT celle demandée
  const der = autres.length ? autres[autres.length - 1] : null;
  return { valeur: null, source: null, ...(der ? { indice: `dernière connue : ${t.periodiciteLue[der].valeur} en ${der} (${t.periodiciteLue[der].source}) ; ne vaut pas pour ${an}` } : {}) };
}

/**
 * @param {any} cfg config de la société (bloc tva)
 * @param {string | null} fecTexte FEC de l'année (texte) ; null : lignes indisponibles
 * @param {any[]} declarations
 * @param {{ an: number, op?: string, nom?: string }} o
 */
export function rapprocherTVA(cfg, fecTexte, declarations, { an, op = '', nom = '' }) {
  const t = (cfg && cfg.tva) || null;
  if (!t) return { etat: 'inconnu', ok: null, lignes: [], taches: [], points: [{ titre: 'TVA : règle absente de la configuration', detail: 'bloc « tva » manquant' }] };
  if (t.assujettie === false) {
    const confirme = !!(t.confirmationSIE && t.confirmationSIE.date && t.confirmationSIE.source);
    return { etat: confirme ? 'non_assujettie' : 'non_assujettie_a_confirmer', ok: confirme ? true : null, lignes: [], taches: confirme ? [] : [tacheSIE(t, op, nom)], points: confirme ? [] : [{ titre: 'Non-assujettissement à la TVA : à confirmer au SIE', detail: t.aConfirmer || '' }] };
  }
  const decl = declarations || [];
  if (!decl.length) return { etat: 'inconnu', ok: null, lignes: [], taches: [tacheCharger(op, an, nom)], aCollecter: [SOURCE_DECLARATIONS(op, an), ...(periodiciteTVA(t, an, []).valeur ? [] : [SOURCE_PERIODICITE])], points: [{ titre: `TVA ${an} : aucune déclaration chargée`, detail: 'Comparaison avec les écritures impossible : état inconnu (pas vert).' }] };
  const illisibles = decl.filter((d) => !d || !d.periode || POSTES.some((p) => cts(d[p.champ]) === null));
  if (illisibles.length) return { etat: 'illisible', ok: false, lignes: [], taches: [], points: [{ titre: `TVA ${an} : ${illisibles.length} déclaration(s) illisible(s)`, detail: 'période ou montant manquant ou non chiffré : rien n’est compté à zéro' }] };
  const fec = lignesTVA(fecTexte);
  if (!fec) { const src = sourceFEC(cfg, an, op); return { etat: 'inconnu', ok: null, lignes: [], taches: [], aCollecter: [src], points: [{ titre: `TVA ${an} : lignes du FEC indisponibles`, detail: `Balance seule ou FEC non gardé en texte : il faut les écritures de l’année pour comparer (${src.quoi} : ${src.ou}${src.demander ? ` ; ${src.demander}` : ''}).` }] }; }
  const lignes = POSTES.map((p) => {
    const ecritures = fec.reduce((s, x) => s + p.mesure(x), 0);
    const declare = decl.reduce((s, d) => s + /** @type {number} */ (cts(d[p.champ])), 0);
    const ecart = declare - ecritures;
    return { id: p.id, nom: p.nom, comptes: p.comptes, declare, ecritures, ecart, ok: ecart === 0, aVerifier: ecart !== 0 && !!p.periodeIncertaine };
  });
  const per = periodiciteTVA(t, an, decl);
  const attendues = ATTENDUES[/** @type {keyof typeof ATTENDUES} */ (per.valeur)] || null;
  const periodes = [...new Set(decl.map((d) => String(d.periode)))].filter((p) => p.startsWith(String(an)));
  const points = lignes.filter((l) => !l.ok).map((l) => ({ titre: `${l.nom} ${an} : déclarations ≠ écritures${l.aVerifier ? ' (à vérifier)' : ''}`,
    detail: `déclaré ${e2(l.declare)} €, écritures ${e2(l.ecritures)} € (${l.comptes}), écart ${e2(l.ecart)} €${l.aVerifier ? ' : une liquidation est datée après sa période (décembre liquidé en janvier N+1) ; rapprocher déclaration par déclaration' : ''}` }));
  let complet = null;
  if (!attendues) points.push({ titre: `Périodicité des déclarations de TVA ${an} inconnue`, detail: `Introuvable dans les documents déjà là : à collecter (${PRENOM}, tva › periodiciteLue › ${an}, avec sa source) ; sans elle, rien ne prouve que toutes les déclarations sont là${per.contradiction ? ` (${per.contradiction})` : ''}${per.indice ? ` (${per.indice})` : ''}.` });
  else { complet = periodes.length >= attendues; if (!complet) points.push({ titre: `TVA ${an} : ${periodes.length} déclaration(s) sur ${attendues}`, detail: `périodes chargées : ${periodes.join(', ') || 'aucune'}` }); }
  // 2e relecture M-a : déclaration chargée avant le contrôle de la ligne (montant « hors contexte ») : jamais vert, à vérifier
  const douteuses = decl.filter((d) => Array.isArray(d.horsContexte) && d.horsContexte.length);
  if (douteuses.length) points.push({ titre: `TVA ${an} : ${douteuses.length} déclaration(s) à relire`, detail: `${douteuses.map((d) => `${d.periode} (${d.horsContexte.join(', ')})`).join(' ; ')} : montant présent dans la pièce mais pas sur la ligne de son libellé ; à recharger avec noter_tva` });
  const ecartProuve = lignes.some((l) => !l.ok && !l.aVerifier), aVerifier = lignes.some((l) => l.aVerifier) || douteuses.length > 0;
  const etat = ecartProuve ? 'ecart' : aVerifier ? 'a_verifier' : complet ? 'egal' : 'a_completer';
  const aCollecter = [...(attendues ? [] : [SOURCE_PERIODICITE]), ...(complet === false ? [SOURCE_DECLARATIONS(op, an)] : [])];
  return { etat, ok: etat === 'egal', lignes, periodes, attendues, periodicite: per, taches: complet ? [] : [tacheCharger(op, an, nom)], aCollecter, points };
}

// 07/12 (S7, DC24 ; relecture G2, G3) : chemin d'import des déclarations de TVA déposées (CA3 ou CA12, case de collecte FCI
// « Déclarations de TVA déposées », espace professionnel, fournies par Franck : H3). Rien de deviné, tout est refusé sinon :
//  - société assujettie seulement (Chelsy, non assujettie : refusée) ;
//  - formulaire (CA3 ou CA12) retrouvé dans le nom ou le texte de la pièce ; période AAAA pour une CA12 seulement, mois ou
//    trimestre pour une CA3 ;
//  - pièce lue avec succès par lire_piece_jointe (empreinte, V1), période saisie = période écrite dans la pièce (dates « du … au … »),
//    une pièce pour une seule période, et CHAQUE montant sur la ligne de son vrai libellé (LIBELLES_LIGNE ; ailleurs = refusé) ;
//  - collectée − déductible − crédit reporté = net à payer − crédit dégagé, au centime ;
//  - double lecture en DEUX appels (T7) : le 1er garde la lecture (« à relire »), le 2e, après une nouvelle lecture de la pièce
//    (fiche datée après la 1re saisie) et avec les mêmes montants, l'écrit ; « relu » rempli dans le même appel ne compte pas.
// Même période déjà chargée : remplacée, l'ancienne gardée dans « remplace » (V6).
const PERIODE_TVA = /^(20\d\d)(?:-(0[1-9]|1[0-2])|-T([1-4]))?$/;
const EUROS = (/** @type {any} */ v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
// 2e relecture M-a : libellés réels des lignes de la déclaration, CA3 (3310-CA3) et CA12 (3517-S) ; le montant doit être sur la
// même ligne que son libellé (texte avant lui sur la ligne), ou seul sur sa ligne sous ce libellé ou suivi de lui
export const LIBELLES_LIGNE = {
  collectee: { vu: 'TVA brute due', re: /\btva\s+brute(?:\s+due)?\b|\btotal\s+(?:de\s+la\s+)?taxe\s+(?:brute\s+)?due\b|\btaxe\s+brute\s+due\b/i },
  deductible: { vu: 'Total TVA déductible', re: /\btotal\s+(?:de\s+la\s+)?tva\s+d[ée]ductible\b|\btotal\s+(?:des\s+)?taxes?\s+d[ée]ductibles?\b/i },
  netAPayer: { vu: 'TVA nette due ou Total à payer', re: /\btva\s+nette\s+due\b|\btaxe\s+nette\s+due\b|\btotal\s+[àa]\s+payer\b|\bsolde\s+[àa]\s+payer\b|\bnet\s+[àa]\s+payer\b/i },
  creditReporte: { vu: 'Report du crédit (crédit antérieur)', re: /\breport\s+(?:du|de)\s+cr[ée]dit\b|\bcr[ée]dit\s+(?:de\s+(?:tva|taxe)\s+)?ant[ée]rieur\b/i },
  creditDegage: { vu: 'Crédit de TVA', re: /\bcr[ée]dit\s+de\s+(?:tva|taxe)\b(?!\s+ant[ée]rieur)|\bcr[ée]dit\s+d[ée]gag[ée]\b/i }
};
/** Le montant est-il sur la ligne de son libellé ? @param {any} fiche @param {string} champ @param {number} montant */
export function surSaLigne(fiche, champ, montant) {
  const lib = /** @type {any} */ (LIBELLES_LIGNE)[champ];
  if (!lib || !fiche || !Array.isArray(fiche.contextes)) return false;
  const c = Math.round(Math.abs(Number(montant)) * 100);
  const pasAutre = (/** @type {string} */ t) => !Object.entries(LIBELLES_LIGNE).some(([k, x]) => k !== champ && x.re.test(t) && !lib.re.test(t));
  // libellé écrit avant le montant sur sa ligne : lui seul compte ; montant seul sur sa ligne : ligne du dessus ou du dessous,
  // seulement si c'est une ligne de libellé pur (sans autre nombre), jamais la ligne d'un autre montant
  const lettres = (/** @type {any} */ t) => /[A-Za-zÀ-ÿ]{3}/.test(String(t || ''));
  const pur = (/** @type {any} */ t) => t && !/\d/.test(String(t));
  return fiche.contextes.some((x) => x && x.c === c && (lettres(x.avant) ? [x.avant] : [x.dessus, x.suite].filter(pur)).some((t) => t && lib.re.test(String(t)) && pasAutre(String(t))));
}
const CREDITS = [{ champ: 'creditReporte', nom: 'crédit de TVA antérieur imputé' }, { champ: 'creditDegage', nom: 'crédit de TVA dégagé (à reporter ou rembourser)' }];
/** Le formulaire est-il écrit dans le nom ou le texte gardé de la pièce ? @param {any} fiche @param {'CA3'|'CA12'} f */
export function formulaireDansPiece(fiche, f) {
  const re = FORMULAIRES[f];
  if (!re || !fiche) return false;
  if (Array.isArray(fiche.formulaires) && fiche.formulaires.includes(f)) return true; // lu dans le texte entier à la lecture (_pj.js)
  const textes = [...(Array.isArray(fiche.noms) ? fiche.noms : []), ...(Array.isArray(fiche.contextes) ? fiche.contextes.flatMap((x) => [x && x.avant, x && x.dessus, x && x.suite]) : [])];
  return textes.some((t) => re.test(String(t || '')));
}
/**
 * @param {{ op: string, an: number, periode: string, formulaire: string, collectee: number, deductible: number, netAPayer: number, creditReporte?: number, creditDegage?: number, relu?: any, source: string, empreinte: string }} a
 * @param {{ lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any>, maintenant?: string, config?: any, env?: any }} [o]
 */
export async function importerDeclarationTVA(a, { lire, ecrire, maintenant = new Date().toISOString(), config, env } = {}) {
  (await import('./_porte.js')).refuserEcritureCompta(env); // 18/12 : étape 0 du plan de reconstruction
  const op = String(a.op || '').toLowerCase(), an = Number(a.an), periode = String(a.periode || '').trim().toUpperCase();
  const C = await import('./_config.js'); // 07/12 (T13) : sociétés et chiffres lus dans les réglages
  if (!C.SOCIETES_TENUES.some((x) => x.id === op)) return { erreur: `société inconnue (${C.SOCIETES_TENUES.map((x) => x.id).join(' ou ')})` };
  const cfg = config || C.chiffresSociete(op);
  if (!cfg || !cfg.tva || cfg.tva.assujettie !== true) return { erreur: `${op.toUpperCase()} n'est pas assujettie à la TVA (config › tva › assujettie) : aucune déclaration à charger` };
  const formulaire = String(a.formulaire || '').trim().toUpperCase().replace(/\s+/g, '');
  if (formulaire !== 'CA3' && formulaire !== 'CA12') return { erreur: 'formulaire manquant : CA3 ou CA12, tel qu’écrit sur la déclaration lue' };
  const m = PERIODE_TVA.exec(periode);
  if (!Number.isInteger(an) || !m || Number(m[1]) !== an) return { erreur: `période « ${a.periode} » illisible ou hors de l'année ${an} (AAAA-MM, AAAA-T1 à T4, ou AAAA pour une CA12)` };
  if (periodiciteDe({ formulaire, periode }) === null) return { erreur: formulaire === 'CA12' ? `une CA12 couvre l'année : période « ${an} » seulement` : `une CA3 couvre un mois (AAAA-MM) ou un trimestre (AAAA-T1 à T4), jamais l'année « ${periode} »` };
  for (const p of POSTES) if (!EUROS(/** @type {any} */ (a)[p.champ])) return { erreur: `${p.nom} : montant manquant, négatif ou à plus de 2 décimales : rien n'est chargé (jamais 0 deviné)` };
  for (const c of CREDITS) if (/** @type {any} */ (a)[c.champ] !== undefined && !EUROS(/** @type {any} */ (a)[c.champ])) return { erreur: `${c.nom} : montant illisible` };
  const v = (/** @type {string} */ k) => cts(/** @type {any} */ (a)[k]) || 0;
  if (v('collectee') - v('deductible') - v('creditReporte') !== v('netAPayer') - v('creditDegage')) return { erreur: `collectée − déductible − crédit reporté (${e2(v('collectee') - v('deductible') - v('creditReporte'))} €) ≠ net à payer − crédit dégagé (${e2(v('netAPayer') - v('creditDegage'))} €) : relis la déclaration, rien n'est chargé` };
  const source = String(a.source || '').trim(), empreinte = String(a.empreinte || '').trim().toLowerCase();
  if (!source || !/^[0-9a-f]{64}$/.test(empreinte)) return { erreur: 'écriture sans source refusée (V1) : nom de la déclaration lue et son empreinte (64 caractères hexadécimaux)' };
  const { clePiece, raisonEmpreinte, montantDansPiece } = await import('./_verite.js'); // pièce lue avec succès par lire_piece_jointe, sous ce nom
  const lit = lire || (await import('./_souvenirs.js')).etatLire;
  const fiche = await lit(clePiece(empreinte)).catch(() => null);
  const r = raisonEmpreinte(fiche, empreinte, source);
  if (r) return { erreur: `empreinte refusée : ${r}` };
  if (!formulaireDansPiece(fiche, /** @type {'CA3'|'CA12'} */ (formulaire))) return { erreur: `formulaire ${formulaire} introuvable dans le nom ou le texte de « ${source} » : rien n'est chargé` };
  // 2e relecture M-b : la période saisie doit être celle écrite dans la pièce (dates « du … au … » lues à la lecture, _pj.js) ;
  // la périodicité se déduit ainsi de la période lue, jamais d'une saisie
  const lues = Array.isArray(fiche.periodes) ? fiche.periodes : [];
  if (!lues.includes(periode)) return { erreur: lues.length ? `période « ${periode} » absente de « ${source} », qui couvre ${lues.join(', ')} : rien n'est chargé` : `dates de la période (« du JJ/MM/AAAA au JJ/MM/AAAA ») introuvables dans le texte de « ${source} » : période non prouvée, rien n'est chargé` };
  // 2e relecture M-a : chaque montant sur la ligne de la déclaration qui porte son vrai libellé (CA3 ou CA12) ; « hors contexte »
  // (présent dans la pièce mais ailleurs) = refusé
  const champs = [...POSTES.map((p) => ({ champ: p.champ, nom: p.nom })), ...CREDITS.filter((c) => /** @type {any} */ (a)[c.champ] !== undefined)];
  for (const c of champs) {
    const dans = montantDansPiece(fiche, /** @type {any} */ (a)[c.champ], { libelle: c.nom });
    if (dans === 'sans texte') return { erreur: `« ${source} » n'a pas de texte lisible (scan) : montants impossibles à retrouver, rien n'est chargé` };
    if (dans === 'non') return { erreur: `${c.nom} : ${e2(cts(/** @type {any} */ (a)[c.champ]) || 0)} € introuvable dans « ${source} » : rien n'est chargé` };
    if (!surSaLigne(fiche, c.champ, /** @type {any} */ (a)[c.champ])) return { erreur: `${c.nom} : ${e2(cts(/** @type {any} */ (a)[c.champ]) || 0)} € présent dans « ${source} » mais pas sur la ligne « ${LIBELLES_LIGNE[c.champ].vu} » : rien n'est chargé` };
  }
  const ecrit = ecrire || (await import('./_souvenirs.js')).etatEcrire;
  // double lecture en deux appels
  const lecture = Object.fromEntries(champs.map((c) => [c.champ, cts(/** @type {any} */ (a)[c.champ])]));
  const cleL = `tva-lecture:${op}:${an}`, k = `${periode}|${empreinte}`;
  const enAttente = (await lit(cleL).catch(() => null)) || {};
  // 2e relecture M-b : une même pièce (empreinte) ne sert jamais à deux périodes
  const { liste: dejaLa } = await listeEtat(`tva-declarations:${op}:${an}`, lit);
  const autre = [...dejaLa.filter((d) => d && d.empreinte === empreinte).map((d) => String(d.periode)), ...Object.keys(enAttente).filter((x) => x.endsWith(`|${empreinte}`)).map((x) => x.split('|')[0])].find((p) => p !== periode);
  if (autre) return { erreur: `« ${source} » (même empreinte) sert déjà à la période ${autre} : une pièce ne prouve qu'une période, rien n'est chargé` };
  const premiere = enAttente[k];
  const ignore = a.relu !== undefined ? ' (« relu » donné dans le même appel : ignoré, il ne compte pas comme seconde lecture)' : '';
  // 2e relecture F-a : la 2e lecture exige une relecture de la pièce (fiche datée après la 1re saisie)
  if (premiere && premiere.formulaire === formulaire && !(String(fiche.le || '') > String(premiere.le || ''))) return { erreur: `2e lecture refusée : « ${source} » n'a pas été relue (lire_piece_jointe) depuis la 1re saisie du ${premiere.le} ; relis-la, puis rappelle noter_tva`, aRelire: true };
  if (!premiere || premiere.formulaire !== formulaire) {
    await ecrit(cleL, { ...enAttente, [k]: { formulaire, lecture, le: maintenant } });
    return { aRelire: true, cle: cleL, periode, message: `1re lecture gardée${ignore}. Relis la déclaration dans un nouvel appel de lire_piece_jointe, puis rappelle noter_tva avec les montants relus : elle n'est chargée que si les deux lectures sont égales.` };
  }
  const differents = champs.filter((c) => premiere.lecture[c.champ] !== lecture[c.champ]).map((c) => c.nom);
  if (differents.length || Object.keys(premiere.lecture).length !== champs.length) {
    const { [k]: _jete, ...reste } = enAttente;
    await ecrit(cleL, reste);
    return { erreur: `les deux lectures diffèrent (${differents.join(', ') || 'crédits'}) : rien n'est chargé, tout est à relire depuis le début` };
  }
  const cle = `tva-declarations:${op}:${an}`, { liste } = await listeEtat(cle, lit);
  const avant = liste.find((d) => String(d.periode) === periode);
  const decl = { periode, formulaire, collectee: a.collectee, deductible: a.deductible, netAPayer: a.netAPayer, ...Object.fromEntries(CREDITS.filter((c) => /** @type {any} */ (a)[c.champ] !== undefined).map((c) => [c.champ, /** @type {any} */ (a)[c.champ]])),
    source, empreinte, le: maintenant, methode: `deux lectures de la déclaration déposée (${premiere.le} et ${maintenant}), montants retrouvés dans la pièce, chacun sur la ligne de son libellé`, ...(avant ? { remplace: avant } : {}) };
  const nouvelle = [...liste.filter((d) => String(d.periode) !== periode), decl].sort((x, y) => String(x.periode).localeCompare(String(y.periode)));
  await ecrit(cle, nouvelle);
  const { [k]: _fait, ...reste } = enAttente;
  await ecrit(cleL, reste);
  return { ok: true, cle, periode, nombre: nouvelle.length, ...(avant ? { remplacee: true } : {}) };
}
