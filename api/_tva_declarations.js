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
export function sourceFEC(cfg, an, op = 'fci') {
  const premier = cfg && cfg.fec && Number.isInteger(cfg.fec.premierExercice) ? cfg.fec.premierExercice : null;
  if (premier === null) return { quoi: `lignes du FEC ${an}`, source: 'inconnue', ou: 'premier exercice tenu par Mon QG inconnu (config › fec › premierExercice)', demander: false };
  if (an >= premier) return { quoi: `écritures ${an}`, source: 'Mon QG', ou: `tenues par Mon QG (FEC ${an} produit par l’outil, exigence S1)`, demander: false };
  return { quoi: `FEC ${an} du cabinet`, source: 'cabinet', case: `${op}|comptes|fec`, ou: 'mails reçus de Fideliance (pièce jointe), puis OneDrive', demander: 'Fideliance seulement si introuvable' };
}
const SOURCE_DECLARATIONS = (/** @type {string} */ op, /** @type {number} */ an) => ({ quoi: `déclarations de TVA ${an}`, source: 'impots.gouv', case: `${op}|comptes|tva`, ou: 'impots.gouv (espace professionnel, déclarations de TVA déposées)', demander: false });
// 07/12 (S7) : le robot ne se connecte jamais à impots.gouv. La périodicité se lit dans ce qui est déjà là (periodiciteTVA) ;
// sinon « inconnu » et une ligne « À collecter » pour Franck (il la recopie de son espace professionnel). Rien de deviné.
const SOURCE_PERIODICITE = { quoi: 'périodicité des déclarations de TVA', source: 'Franck', qui: 'Franck', ou: 'cherchée d’abord dans ce qui est déjà là (déclarations de TVA chargées, mails « Télé déclaration TVA » ou « EDI-TVA » du cabinet, OneDrive, relevés : TVA1-MMAAAA-3310CA3) ; sinon Franck la recopie depuis son espace professionnel impots.gouv (le robot ne s’y connecte jamais) dans la configuration (tva › periodiciteLue › année, avec sa source)', demander: false };
const FORME_PERIODE = (/** @type {string} */ p) => (/^\d{4}-T[1-4]$/.test(p) ? 'trimestrielle' : /^\d{4}-(0[1-9]|1[0-2])$/.test(p) ? 'mensuelle' : /^\d{4}$/.test(p) ? 'annuelle' : null);
/**
 * Périodicité de TVA de l'année, avec sa source, sans jamais deviner :
 * 1. configuration (tva › periodicite) ; 2. déclarations de l'année déjà chargées (une CA3 trimestrielle, mensuelle ou une CA12
 * le prouvent ; formes mêlées = inconnue) ; 3. lue dans un document de cette année-là (tva › periodiciteLue › AAAA = { valeur,
 * source }) ; sinon null. Une autre année ne sert que d'indice (le régime peut changer).
 * @param {any} t bloc tva @param {number} an @param {any[]} [declarations]
 * @returns {{ valeur: string | null, source: string | null, indice?: string }}
 */
export function periodiciteTVA(t, an, declarations = []) {
  if (!t) return { valeur: null, source: null };
  if (ATTENDUES[/** @type {keyof typeof ATTENDUES} */ (t.periodicite)]) return { valeur: t.periodicite, source: 'configuration (tva › periodicite)' };
  const formes = [...new Set((declarations || []).filter((d) => d && String(d.periode || '').startsWith(String(an))).map((d) => FORME_PERIODE(String(d.periode).toUpperCase())))];
  if (formes.length === 1 && formes[0]) {
    const d = (declarations || []).find((x) => x && String(x.periode || '').startsWith(String(an)));
    return { valeur: formes[0], source: `déclaration de TVA chargée (période ${d.periode}${d.source ? `, ${d.source}` : ''})` };
  }
  const lue = t.periodiciteLue && t.periodiciteLue[String(an)];
  if (lue && ATTENDUES[/** @type {keyof typeof ATTENDUES} */ (lue.valeur)] && lue.source) return { valeur: lue.valeur, source: lue.source };
  const autres = Object.keys(t.periodiciteLue || {}).filter((k) => /^\d{4}$/.test(k)).sort();
  const der = autres.length ? autres[autres.length - 1] : null;
  return { valeur: null, source: null, ...(der ? { indice: `dernière connue : ${t.periodiciteLue[der].valeur} en ${der} (${t.periodiciteLue[der].source}) ; ne vaut pas pour ${an}` } : {}) };
}

/**
 * @param {any} cfg config de la société (bloc tva)
 * @param {string | null} fecTexte FEC de l'année (texte) ; null : lignes indisponibles
 * @param {any[]} declarations
 * @param {{ an: number, op?: string, nom?: string }} o
 */
export function rapprocherTVA(cfg, fecTexte, declarations, { an, op = 'fci', nom = '' }) {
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
  if (!attendues) points.push({ titre: `Périodicité des déclarations de TVA ${an} inconnue`, detail: `Introuvable dans les documents déjà là : à collecter (Franck, tva › periodiciteLue › ${an}, avec sa source) ; sans elle, rien ne prouve que toutes les déclarations sont là${per.indice ? ` (${per.indice})` : ''}.` });
  else { complet = periodes.length >= attendues; if (!complet) points.push({ titre: `TVA ${an} : ${periodes.length} déclaration(s) sur ${attendues}`, detail: `périodes chargées : ${periodes.join(', ') || 'aucune'}` }); }
  const ecartProuve = lignes.some((l) => !l.ok && !l.aVerifier), aVerifier = lignes.some((l) => l.aVerifier);
  const etat = ecartProuve ? 'ecart' : aVerifier ? 'a_verifier' : complet ? 'egal' : 'a_completer';
  const aCollecter = [...(attendues ? [] : [SOURCE_PERIODICITE]), ...(complet === false ? [SOURCE_DECLARATIONS(op, an)] : [])];
  return { etat, ok: etat === 'egal', lignes, periodes, attendues, periodicite: per, taches: complet ? [] : [tacheCharger(op, an, nom)], aCollecter, points };
}

// 07/12 (S7, DC24) : chemin d'import des déclarations de TVA déposées (CA3 ou CA12, case de collecte FCI « Déclarations de TVA
// déposées », espace professionnel, fournies par Franck : H3). Une déclaration = { periode, collectee, deductible, netAPayer } en
// euros, lue deux fois (T7 : relu = mêmes montants), avec sa source (nom de la pièce) et son empreinte (V1). Même période déjà
// chargée : remplacée, l'ancienne gardée dans « remplace » (V6). Rien de deviné : un champ manquant refuse tout.
const PERIODE_TVA = /^(20\d\d)(?:-(0[1-9]|1[0-2])|-T([1-4]))?$/;
const EUROS = (/** @type {any} */ v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
/**
 * @param {{ op: string, an: number, periode: string, collectee: number, deductible: number, netAPayer: number, relu?: { collectee: number, deductible: number, netAPayer: number }, source: string, empreinte: string }} a
 * @param {{ lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any>, maintenant?: string }} [o]
 */
export async function importerDeclarationTVA(a, { lire, ecrire, maintenant = new Date().toISOString() } = {}) {
  const op = String(a.op || '').toLowerCase(), an = Number(a.an), periode = String(a.periode || '').trim().toUpperCase();
  if (!['fci', 'chelsy'].includes(op)) return { erreur: 'société inconnue (fci ou chelsy)' };
  const m = PERIODE_TVA.exec(periode);
  if (!Number.isInteger(an) || !m || Number(m[1]) !== an) return { erreur: `période « ${a.periode} » illisible ou hors de l'année ${an} (AAAA-MM, AAAA-T1 à T4, ou AAAA pour une CA12)` };
  for (const p of POSTES) if (!EUROS(/** @type {any} */ (a)[p.champ])) return { erreur: `${p.nom} : montant manquant ou à plus de 2 décimales : rien n'est chargé (jamais 0 deviné)` };
  if (!a.relu) return { erreur: 'seconde lecture absente (relu) : chaque montant doit être relu une seconde fois dans la déclaration (T7)' };
  for (const p of POSTES) if (cts(/** @type {any} */ (a.relu)[p.champ]) !== cts(/** @type {any} */ (a)[p.champ])) return { erreur: `${p.nom} : les deux lectures diffèrent : rien n'est chargé, relis la déclaration` };
  const source = String(a.source || '').trim(), empreinte = String(a.empreinte || '').trim().toLowerCase();
  if (!source || !/^[0-9a-f]{64}$/.test(empreinte)) return { erreur: 'écriture sans source refusée (V1) : nom de la déclaration lue et son empreinte (64 caractères hexadécimaux)' };
  const { clePiece, raisonEmpreinte } = await import('./_verite.js'); // pièce lue avec succès par lire_piece_jointe, sous ce nom
  const lit = lire || (await import('./_souvenirs.js')).etatLire;
  const r = raisonEmpreinte(await lit(clePiece(empreinte)).catch(() => null), empreinte, source);
  if (r) return { erreur: `empreinte refusée : ${r}` };
  const cle = `tva-declarations:${op}:${an}`, { liste } = await listeEtat(cle, lit);
  const avant = liste.find((d) => String(d.periode) === periode);
  const decl = { periode, collectee: a.collectee, deductible: a.deductible, netAPayer: a.netAPayer, source, empreinte, le: maintenant, methode: 'double lecture de la déclaration déposée (espace professionnel)', ...(avant ? { remplace: avant } : {}) };
  const nouvelle = [...liste.filter((d) => String(d.periode) !== periode), decl].sort((x, y) => String(x.periode).localeCompare(String(y.periode)));
  const ecrit = ecrire || (await import('./_souvenirs.js')).etatEcrire;
  await ecrit(cle, nouvelle);
  return { ok: true, cle, periode, nombre: nouvelle.length, ...(avant ? { remplacee: true } : {}) };
}
