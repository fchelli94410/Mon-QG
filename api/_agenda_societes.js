// Agenda 2 (exigence T12, 06/12/2026) : à partir de 2027, Franck déclare FCI et Chelsy sans expert-comptable. Les échéances
// qui dépendent d'un chiffre de la société sont calculées ici, jamais inventées :
//  - « tva »        : TVA selon config/<société>.json › tva.periodicite, sinon tva.periodiciteLue › année (07/12, points 27 et 29) ; inconnue = alerte
//                     « à recopier depuis l'espace professionnel », bloquante dès le 01/01 de l'année (avant la 1re CA3) ;
//                     société non assujettie (tva.assujettie false) = « sans objet » ;
//  - « acomptesIS » : acompte du 15/03 jugé sur l'IS de « exerciceBase » (N-2), acomptes du 15/06 au 15/12 sur l'IS de N-1
//                     (connu après la liasse de mai) ; dus seulement au-delà de 3 000 € ; IS N-1 inconnu = ligne « à confirmer »
//                     datée du 15/06, visible ; IS N-2 inconnu = alerte.
// Les règles fixes (liasse, solde d'IS) restent dans api/_calendrier.js ; les dates fixes sont dans config/calendrier.json.
import { CALENDRIER, FISCALITE, SOCIETES_TENUES, chiffresSociete } from './_config.js';
import { centimesFiscaux, eurosFiscaux, tauxFiscal, valeurFiscale } from './_fiscalite.js';
import { periodiciteTVA } from './_tva_declarations.js';

/** Sociétés par nom de déclarant (champ « qui » / « societe » de config/calendrier.json). */
export const SOCIETES = Object.fromEntries(SOCIETES_TENUES.map((x) => [x.court, chiffresSociete(x.id)]).filter(([, c]) => c)); // 07/12 (T13) : sociétés des réglages, par nom court
/** CGI art. 1668 ; BOI-IS-DECLA-20-10 § 380 : acomptes dus seulement si l'IS de référence dépasse ce montant. */
export const SEUIL_ACOMPTES_IS = FISCALITE.acomptesIS?.seuil; // lu aussi par les tests ; les calculs passent par valeurFiscale (absent = erreur)
/** Règles calculées ici (les autres le sont par api/_calendrier.js). */
export const REGLES_SOCIETES = new Set(['tva', 'acomptesIS']);

/** Action 75 : première année sans régime simplifié de TVA et sa source (config/calendrier.json › finRegimeSimplifieTVA) ; dernière CA12 sur les opérations de l'année d'avant. */
const FIN_SIMPLIFIE = CALENDRIER.finRegimeSimplifieTVA;
const sansSimplifie = (/** @type {number} */ an) => Boolean(FIN_SIMPLIFIE) && an >= FIN_SIMPLIFIE.annee;
/** Périodicité qui vaut pour l'année : une périodicité « annuelle » devient trimestrielle dès la fin du régime simplifié. @param {{ valeur: string|null, source: string|null }} p @param {number} an */
const regimeDe = (p, an) => (p.valeur === 'annuelle' && sansSimplifie(an) ? { ...p, valeur: 'trimestrielle', source: `${p.source} ; ${FIN_SIMPLIFIE.source}` } : p);

/** D115 (F5) : rythme de TVA en mots simples pour l'écran. @type {Record<string, string>} */
const RYTHME = /** @type {Record<string, string>} */ ({ mensuelle: 'chaque mois', trimestrielle: 'chaque trimestre', annuelle: 'une fois par an' });
const ISO_MOIS = (an, mois, jour) => `${an}-${String(mois).padStart(2, '0')}-${String(jour).padStart(2, '0')}`;
const prefixe = (e) => String(e.id).replace(new RegExp(`-${e.annee}$`), '');

/**
 * Lignes de TVA d'une échéance « tva » de l'année N selon la périodicité. Jour exact (selon la société) : dans l'espace
 * professionnel ; l'outil vise le 15 (le plus tôt), reporté au jour ouvré suivant, et marque la date « estimée ».
 * D113 (lot F2, 14/12/2026) : « partie » sépare la déclaration qui porte sur les opérations de N-1 et tombe en N (CA3 de décembre ou
 * du 4e trimestre N-1 au 15/01/N, CA12 de N-1 en mai N, sans les 15 jours du dépôt en ligne des liasses), qui relève du régime de N-1, des déclarations des opérations de N.
 * @param {any} e échéance de config/calendrier.json (regle « tva ») @param {string|null} periodicite
 * @param {{ dateLiasse: (an: number, o?: { enLigne?: boolean }) => string, jourOuvre: (iso: string) => string }} h
 * @param {'avant'|'annee'|'tout'} [partie] avant : déclaration des opérations de N-1 ; annee : celles de N ; tout : les deux
 */
function lignesTVA(e, periodicite, h, partie = 'tout') {
  const an = e.annee, p = prefixe(e), base = { qui: e.qui, obligation: e.obligation, confirmee: false, source: e.source, fait: null, applicabilite: "s'applique" };
  /** @type {any[]} */ let l = [];
  if (periodicite === 'mensuelle') l = Array.from({ length: 12 }, (_, i) => ({ ...base, avant: !i, id: `${p}-${String(i + 1).padStart(2, '0')}-${an}`, quoi: `TVA de ${e.societe} : CA3 ${i ? 'du mois précédent' : 'de décembre ' + (an - 1)}`, titreEcran: `Déclarer la TVA ${i ? 'du mois précédent' : 'de décembre ' + (an - 1)} (CA3)`, date: h.jourOuvre(ISO_MOIS(an, i + 1, 15)) }));
  else if (periodicite === 'trimestrielle') l = [[1, `4e trimestre ${an - 1}`], [4, '1er trimestre'], [7, '2e trimestre'], [10, '3e trimestre']].map(([m, t], i) => ({ ...base, avant: !i, id: `${p}-t${m}-${an}`, quoi: `TVA de ${e.societe} : CA3 du ${t}`, titreEcran: `Déclarer la TVA du ${t} (CA3)`, date: h.jourOuvre(ISO_MOIS(an, Number(m), 15)) }));
  else if (periodicite === 'annuelle') l = [
    { ...base, avant: true, id: `${p}-ca12-${an}`, quoi: `TVA de ${e.societe} : CA12 de ${an - 1} (régime simplifié)`, titreEcran: `Déclarer la TVA de ${an - 1} (CA12)`, date: h.dateLiasse(an, { enLigne: false }) },
    { ...base, avant: false, id: `${p}-acompte07-${an}`, quoi: `TVA de ${e.societe} : acompte de juillet (${tauxFiscal('acomptesTVA', 'juillet')} de la TVA due l’année d’avant)`, titreEcran: 'Payer l’acompte de TVA de juillet', date: h.jourOuvre(ISO_MOIS(an, 7, 15)) },
    { ...base, avant: false, id: `${p}-acompte12-${an}`, quoi: `TVA de ${e.societe} : acompte de décembre (${tauxFiscal('acomptesTVA', 'decembre')})`, titreEcran: 'Payer l’acompte de TVA de décembre', date: h.jourOuvre(ISO_MOIS(an, 12, 15)) }];
  else return null;
  return l.filter((x) => partie === 'tout' || x.avant === (partie === 'avant')).map(({ avant, ...x }) => x);
}

/**
 * Développe une échéance à règle de société en lignes datées, en ligne « sans objet » ou « à confirmer », et en alertes.
 * @param {any} e échéance (regle « tva » ou « acomptesIS », champs societe, annee, exerciceBase)
 * @param {{ aujourdhui: string, societes?: Record<string, any>, dateLiasse: (an: number, o?: { enLigne?: boolean }) => string, jourOuvre: (iso: string) => string }} o
 * @returns {{ lignes: any[], alertes: { id: string, quoi: string, qui: string[], bloquante: boolean, source: string|null }[] }}
 */
export function developper(e, { aujourdhui, societes = SOCIETES, dateLiasse, jourOuvre }) {
  const cfg = (societes || {})[e.societe] || {};
  const commun = { id: e.id, quoi: e.quoi, qui: e.qui, obligation: e.obligation, confirmee: false, source: e.source, fait: e.fait || null, condition: e.condition || null };
  if (e.regle === 'tva') {
    if (cfg.tva && cfg.tva.assujettie === false) return { lignes: [{ ...commun, applicabilite: 'sans objet', raison: `${e.societe} non assujettie à la TVA (config/${String(e.societe).toLowerCase()}.json › tva.assujettie)` }], alertes: [] };
    // points 27 et 29 (07/12) : périodicité de l'ANNÉE de l'échéance (tva › periodicite, sinon tva › periodiciteLue › année, avec sa source)
    // D113 (lot F2, 14/12/2026, règle d'expert-comptable) : la déclaration des opérations de N-1 déposée en N (CA3 du 4e trimestre ou de
    // décembre N-1 au 15/01/N, CA12 de N-1 en mai N) relève du régime de N-1 : elle prend la périodicité de N-1 avec sa source ;
    // les déclarations des opérations de N prennent celle de N. Ids inchangés : aucune ligne en double ni oubliée entre N-1 et N.
    const N = Number(e.annee), h = { dateLiasse, jourOuvre };
    const per = cfg.tva ? regimeDe(periodiciteTVA(cfg.tva, N), N) : { valeur: null, source: null };
    const avant = cfg.tva ? regimeDe(periodiciteTVA(cfg.tva, N - 1), N - 1) : { valeur: null, source: null };
    const limite = `${e.annee}-01-01`; // les CA3 de l'année N commencent au 15/02 (mensuelle) ou au 15/04 : alerte dès le 01/01 (la déclaration du 15/01 suit N-1, D113)
    const alerte = { id: `${e.id}-periodicite`, quoi: `Périodicité de TVA ${e.annee} de ${e.societe} à recopier depuis l'espace professionnel (${sansSimplifie(N) ? 'mensuelle ou trimestrielle' : 'mensuelle, trimestrielle ou annuelle'})`, qui: e.qui, bloquante: aujourdhui >= limite, source: e.source || null };
    const ferme = (/** @type {any[]} */ l, /** @type {any} */ p, /** @type {number} */ an) => l.map((x) => ({ ...x, sourcePeriodicite: p.source, anneePeriodicite: an }));
    // déclaration des opérations de N-1 : régime de N-1 s'il est lu ; sinon montrée sur le régime de N, « à confirmer », avec une alerte
    /** @type {any[]} */ let lAvant = [];
    /** @type {any[]} */ const alertes = [];
    if (avant.valeur) lAvant = ferme(/** @type {any[]} */ (lignesTVA(e, avant.valeur, h, 'avant')), avant, N - 1);
    else if (per.valeur) {
      lAvant = /** @type {any[]} */ (lignesTVA(e, per.valeur, h, 'avant')).map((x) => ({ ...x, applicabilite: 'à confirmer', raison: `périodicité ${N - 1} non écrite ; en ${N} : ${per.valeur} (${per.source}) : à confirmer pour la déclaration de ${N - 1}`, noteEcran: `Rythme ${N - 1} à confirmer (en ${N} : ${RYTHME[String(per.valeur)] || per.valeur})`, sourcePeriodicite: null }));
      alertes.push({ ...alerte, id: `${e.id}-periodicite-${N - 1}`, quoi: `Périodicité de TVA ${N - 1} de ${e.societe} à recopier depuis l'espace professionnel : elle décide de la déclaration de ${N - 1} déposée en ${N}` });
    }
    if (per.valeur) return { lignes: [...lAvant, ...ferme(/** @type {any[]} */ (lignesTVA(e, per.valeur, h, 'annee')), per, N)], alertes };
    // relecture du 08/12 (points 27 et 29) : périodicité de l'année d'avant connue (lue, avec sa source) : dates de N montrées « à confirmer »,
    // jamais fermes ; le régime de l'année se décide sur l'année d'avant (seuils), il n'est donc pas repris tel quel.
    const parAvant = avant.valeur ? lignesTVA(e, regimeDe(avant, N).valeur, h, 'annee') : null; // action 75 : jamais d'acompte ni de CA12 sur une année sans régime simplifié
    if (parAvant) {
      const raison = `périodicité ${e.annee} non écrite ; en ${N - 1} : ${avant.valeur} (${avant.source}) : à confirmer pour ${e.annee}`;
      const noteEcran = `Rythme ${e.annee} à confirmer (en ${N - 1} : ${RYTHME[String(avant.valeur)] || avant.valeur})`; // D115 (F5) : note courte de l'écran, la raison complète va dans « Sources »
      return { lignes: [...lAvant, ...parAvant.map((l) => ({ ...l, applicabilite: 'à confirmer', raison, noteEcran, sourcePeriodicite: null }))], alertes: [{ ...alerte, quoi: `${alerte.quoi} ; ${N - 1} : ${avant.valeur}` }] };
    }
    return {
      lignes: [{ ...commun, applicabilite: 'à confirmer', raison: `périodicité de TVA de ${e.societe} inconnue (config/${String(e.societe).toLowerCase()}.json › tva.periodicite ou tva.periodiciteLue) : aucune date inventée` }],
      alertes: [alerte]
    };
  }
  // acomptesIS : 15/03 sur l'IS de « exerciceBase » (N-2) ; 15/06, 15/09, 15/12 sur l'IS de N-1 (config/<société>.json › anneeAAAA.fiscal.impot)
  const lireIS = (an) => { const f = (cfg[`annee${an}`] || {}).fiscal || {}; return typeof f.impot === 'number' ? f.impot : null; };
  const p = prefixe(e), an1 = e.annee - 1;
  const seuilIS = valeurFiscale('acomptesIS', 'seuil');
  const acompte = (n, m, an, impot) => ({ ...commun, id: `${p}-${n}-${e.annee}`, quoi: `Acompte d'IS n° ${n} de ${e.societe} (2571), un quart de l'IS ${an}`, titreEcran: `Payer l'acompte n° ${n} d'impôt sur les sociétés (2571)`, date: jourOuvre(ISO_MOIS(e.annee, m, 15)), confirmee: true, applicabilite: "s'applique", raison: `IS ${an} = ${impot} € (plus de ${seuilIS} €)` });
  const lignes = [], alertes = [];
  const is0 = lireIS(e.exerciceBase);
  if (is0 === null) {
    lignes.push({ ...commun, id: `${p}-1-${e.annee}`, date: jourOuvre(ISO_MOIS(e.annee, 3, 15)), applicabilite: 'à confirmer', raison: `IS ${e.exerciceBase} de ${e.societe} inconnu : acompte du 15/03 impossible à juger` });
    alertes.push({ id: `${e.id}-is-inconnu`, quoi: `IS ${e.exerciceBase} de ${e.societe} à recopier (liasse) : il décide de l'acompte d'IS du 15/03/${e.annee}`, qui: e.qui, bloquante: false, source: e.source || null });
  } else if (is0 <= seuilIS) lignes.push({ ...commun, id: `${p}-1-${e.annee}`, quoi: `Acompte d'IS du 15/03/${e.annee} de ${e.societe}`, applicabilite: 'sans objet', raison: `IS ${e.exerciceBase} de ${e.societe} = ${is0} € (pas plus de ${seuilIS} €) : pas d'acompte au 15/03` });
  else lignes.push(acompte(1, 3, e.exerciceBase, is0));
  const is1 = lireIS(an1);
  if (is1 === null) lignes.push({ ...commun, id: `${p}-2a4-${e.annee}`, quoi: `Acomptes d'IS du 15/06 au 15/12/${e.annee} de ${e.societe}`, titreEcran: `Payer les acomptes d'impôt sur les sociétés ${e.annee}`, date: jourOuvre(ISO_MOIS(e.annee, 6, 15)), applicabilite: 'à confirmer', raison: `IS ${an1} de ${e.societe} inconnu tant que la liasse ${an1} n'est pas faite (mai ${e.annee}) : acomptes dus seulement s'il dépasse ${seuilIS} €`, noteEcran: `Seulement si l'impôt ${an1} dépasse ${seuilIS.toLocaleString('fr-FR')} € (connu en mai ${e.annee})` });
  else if (is1 <= seuilIS) lignes.push({ ...commun, id: `${p}-2a4-${e.annee}`, quoi: `Acomptes d'IS du 15/06 au 15/12/${e.annee} de ${e.societe}`, applicabilite: 'sans objet', raison: `IS ${an1} de ${e.societe} = ${is1} € (pas plus de ${seuilIS} €) : pas d'acompte du 15/06 au 15/12` });
  else lignes.push(...[[2, 6], [3, 9], [4, 12]].map(([n, m]) => acompte(n, m, an1, is1)));
  return { lignes, alertes };
}

// =====================================================================
// 07/12 (T12, DC24) : une applicabilité « sans objet » se recalcule à partir des données de l'année, jamais d'une estimation.
//  - DAS2        : FEC de l'année, comptes 6221, 6222, 6226, 6228 (commissions, honoraires) par bénéficiaire (compte de tiers 401 de la même écriture, montant
//                  TTC de la facture ; sinon libellé auxiliaire du 6226) : un bénéficiaire au-dessus de 2 400 € = « s'applique » ;
//  - 2777 et IFU : FEC de l'année, comptes 455 (intérêts de compte courant crédités, contrepartie 66) et 457 (dividendes
//                  payés, débits) : un versement = « s'applique » ;
//  - acompte CFE : avis de CFE de l'année d'avant (case « Avis de CFE » de config/gestion.json, montant recopié après double
//                  lecture) : 3 000 € ou plus = « s'applique » ;
//  - rémunération du gérant et Urssaf : FEC de l'année, comptes 644 et 646 : une rémunération = « à confirmer » (échéances à recopier).
// « sans objet » seulement si le FEC de l'année est complet (exercice clos) et ne montre rien, ou si l'avis est sous le seuil.
// Sans donnée de l'année, une ligne « sans objet » écrite d'après une estimation devient « à confirmer » (raison gardée).
/** Seuils en centimes : config/fiscalite.json › das2 (dépassé seulement au-dessus) et cfeAcompte (dû dès le seuil). */
export const SEUIL_DAS2 = FISCALITE.das2?.seuil * 100; // pour les tests ; le calcul passe par centimesFiscaux
/** Obligations dont l'applicabilité est recalculée. */
export const OBLIGATIONS_RECALCULEES = new Set(['das2', '2777', 'ifu', 'acompteCFE', 'urssaf', 'revenusGerant']);
/** @type {Record<string, string>} */
const SOURCE_ATTENDUE = {
  das2: 'FEC de l\'année, comptes 6221, 6222, 6226 et 6228 par ligne 401',
  2777: 'FEC de l\'année, comptes 455 et 457', ifu: 'FEC de l\'année, comptes 455 et 457',
  acompteCFE: 'avis de CFE de l\'année d\'avant (espace professionnel)',
  urssaf: 'FEC de l\'année, comptes 644 et 646', revenusGerant: 'FEC de l\'année, comptes 644 et 646'
};
const eur = (/** @type {number} */ c) => `${(c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/**
 * Données de l'agenda tirées du texte d'un FEC (tabulation, « | » ou « ; »), en centimes.
 * @param {string} texte @param {{ complet?: boolean }} [o] complet : exercice clos (toute l'année est dans le FEC)
 * @returns {{ das2: Record<string, number>, das2Noms: Record<string, string>, das2SansNom: number, dividendes: number, interets: number, remuneration: number, premierVersement: string|null, complet: boolean, erreurs: string[] }}
 */
export function donneesAgendaFEC(texte, { complet = false } = {}) {
  const out = { das2: /** @type {Record<string, number>} */ ({}), das2Noms: /** @type {Record<string, string>} */ ({}), das2SansNom: 0, dividendes: 0, interets: 0, remuneration: 0, premierVersement: /** @type {string|null} */ (null), complet: !!complet, erreurs: /** @type {string[]} */ ([]) };
  const lignes = String(texte || '').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lignes.length) { out.erreurs.push('FEC vide'); out.complet = false; return out; }
  const sep = lignes[0].includes('\t') ? '\t' : lignes[0].includes('|') ? '|' : ';';
  const en = lignes[0].split(sep).map((x) => x.trim()), ix = Object.fromEntries(en.map((k, i) => [k, i]));
  if (!['EcritureNum', 'CompteNum', 'Debit', 'Credit'].every((k) => k in ix)) { out.erreurs.push('colonnes du FEC introuvables'); out.complet = false; return out; }
  const cts = (/** @type {any} */ v) => { const s = String(v ?? '').replace(/[\s ]/g, '').replace(',', '.'); if (s === '') return 0; return /^-?\d+(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : null; };
  /** @type {Map<string, any[]>} */ const ecr = new Map();
  lignes.slice(1).forEach((l, i) => {
    const c = l.split(sep), d = cts(c[ix.Debit]), k = cts(c[ix.Credit]);
    if (d === null || k === null) { out.erreurs.push(`ligne ${i + 2} : montant illisible`); return; }
    const cle = `${c[ix.JournalCode] ?? ''}|${c[ix.EcritureNum]}`;
    if (!ecr.has(cle)) ecr.set(cle, []);
    /** @type {any[]} */ (ecr.get(cle)).push({ compte: String(c[ix.CompteNum] || '').trim(), aux: String(c[ix.CompAuxLib] ?? '').trim(), num: String(c[ix.CompAuxNum] ?? '').trim(), piece: String(c[ix.PieceRef] ?? '').trim(), date: String(c[ix.EcritureDate] ?? '').trim(), d, k });
  });
  const vers = (/** @type {string} */ date) => { const iso = /^\d{8}$/.test(date) ? `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}` : date; if (/^\d{4}-\d\d-\d\d$/.test(iso) && (!out.premierVersement || iso < out.premierVersement)) out.premierVersement = iso; };
  /** @type {Set<string>} */ const parLibelle = new Set(); // clés venues d'un libellé seul (pas de CompAuxNum)
  for (const ls of ecr.values()) {
    // 07/12 (M7) : DAS2 = commissions, courtages, honoraires et autres rémunérations d'intermédiaires (6221, 6222, 6226, 6228),
    // réparties par ligne 401 (un bénéficiaire par ligne, montant TTC) ; une facture qui mêle d'autres charges n'en compte que la part
    // de ces comptes (au prorata des charges de l'écriture, arrondi au centime).
    // 07/12 (F5, 2e relecture) : le bénéficiaire est identifié par son numéro de compte auxiliaire (CompAuxNum, à défaut son libellé) ;
    // chaque honoraire est relié à SA ligne 401 par la pièce (PieceRef) : une écriture à plusieurs factures ne mélange pas les fournisseurs
    /** @type {Map<string, any[]>} */ const parPiece = new Map();
    for (const x of ls) { const p = x.piece || ''; if (!parPiece.has(p)) parPiece.set(p, []); /** @type {any[]} */ (parPiece.get(p)).push(x); }
    const groupes = parPiece.size > 1 && !parPiece.has('') ? [...parPiece.values()] : [ls];
    for (const g of groupes) {
      const hono = g.filter((x) => /^622[1268]/.test(x.compte));
      if (!hono.length) continue;
      const tiers = g.filter((x) => x.compte.startsWith('401'));
      const partHono = hono.reduce((t, x) => t + x.d - x.k, 0), charges = g.filter((x) => x.compte.startsWith('6')).reduce((t, x) => t + x.d - x.k, 0);
      const ajoute = (/** @type {any} */ l, /** @type {number} */ m) => {
        const cle = (l && (l.num || l.aux)) || '';
        if (!cle) { out.das2SansNom += m; return; }
        out.das2[cle] = (out.das2[cle] || 0) + m;
        if (!l.num) parLibelle.add(cle);
        if (l.aux && !out.das2Noms[cle]) out.das2Noms[cle] = l.aux;
      };
      if (tiers.length && charges) for (const t of tiers) ajoute(t, Math.round(((t.k - t.d) * partHono) / charges));
      else ajoute(hono.find((x) => x.num || x.aux), partHono);
    }
    for (const x of ls) {
      if (x.compte.startsWith('457') && x.d > 0) { out.dividendes += x.d; vers(x.date); }
      if (x.compte.startsWith('455') && x.k > 0 && ls.some((y) => y.compte.startsWith('66') && y.d > 0)) { out.interets += x.k; vers(x.date); }
      if (x.compte.startsWith('644') || x.compte.startsWith('646')) out.remuneration += x.d - x.k;
    }
  }
  // 3e relecture (faible 5) : une facture sans numéro auxiliaire, au libellé d'un seul bénéficiaire numéroté, lui est rattachée
  // (« Cabinet X » sans numéro + « 401X Cabinet X » = un seul bénéficiaire) ; deux numéros au même libellé : laissée à part
  const norme = (/** @type {string} */ x) => String(x || '').trim().toLowerCase().replace(/\s+/g, ' ');
  for (const lib of parLibelle) {
    const nums = Object.keys(out.das2).filter((k) => !parLibelle.has(k) && norme(out.das2Noms[k]) === norme(lib));
    if (nums.length !== 1) continue;
    out.das2[nums[0]] += out.das2[lib]; delete out.das2[lib]; delete out.das2Noms[lib];
  }
  if (out.erreurs.length) out.complet = false; // un FEC aux lignes illisibles ne prouve jamais une absence
  return out;
}

/** Année des données qui décident d'une échéance (id « …-AAAA » ; acompte de CFE : CFE de l'année d'avant). */
const anDonnees = (/** @type {any} */ e) => { const an = Number(e.annee ?? (/-(\d{4})$/.exec(String(e.id)) || [])[1]); return e.obligation === 'acompteCFE' ? an - 1 : an; };

/** Preuve lue d'un « sans objet » (lot 82) : une source et une vraie date de lecture AAAA-MM-JJ, après la fin de l'année jugée. @param {any} p @param {number} an */
const preuveLue = (p, an) => Boolean(p && typeof p.source === 'string' && p.source.trim() && /^\d{4}-\d\d-\d\d$/.test(p.lu) && new Date(`${p.lu}T00:00:00Z`).toJSON()?.slice(0, 10) === p.lu && Number(p.lu.slice(0, 4)) > an);

/**
 * Applicabilité recalculée d'une échéance (das2, 2777, ifu, acompteCFE, urssaf, revenusGerant) ; les autres sont rendues telles quelles.
 * @param {any} e échéance de config/calendrier.json
 * @param {Record<string, Record<string, { fec?: ReturnType<typeof donneesAgendaFEC>, cfeAvis?: { montant: number, source: string } }>>} [donnees] par société puis année
 * @param {(iso: string) => string} [jourOuvre]
 */
export function applicabiliteRecalculee(e, donnees = {}, jourOuvre = (x) => x) {
  if (e.sansRecalcul) { // lot 82 : jamais jugée sur l'année entière (2777 d'un seul mois, DAS2 dont le seuil ne suffit pas) ; « sans objet » seulement avec une preuve lue
    return e.applicabilite === 'sans objet' && !preuveLue(e.preuveSansObjet, anDonnees(e)) ? { ...e, applicabilite: 'à confirmer', raison: `« sans objet » écrit sans preuve lue (source, et date après la fin de l'année) : ${e.raison || 'aucune raison'}` } : e;
  }
  if (!OBLIGATIONS_RECALCULEES.has(e.obligation) || e.regle) return e;
  const soc = e.societe || (e.qui || []).find((/** @type {string} */ q) => q in SOCIETES) || (e.qui || [])[0];
  const an = anDonnees(e), d = ((donnees || {})[soc] || {})[an] || {}, fec = d.fec, avis = d.cfeAvis;
  const { noteEcran: _n, ...e0 } = e; // D115 (F5) : la note courte de la config ne vaut que pour la raison de la config
  const sourceDonnee = (/** @type {string} */ s) => `${e.source ? `${e.source} ; ` : ''}donnée de l'année : ${s}`;
  const dateDue = () => {
    if (e.date) return e.date;
    if (e.obligation === 'das2') { let t = Date.UTC(an + 1, 0, 31); while ([0, 6].includes(new Date(t).getUTCDay())) t -= 86400000; return new Date(t).toISOString().slice(0, 10); }
    if (e.obligation === 'ifu') return jourOuvre(`${an + 1}-02-15`);
    if (e.obligation === 'acompteCFE') return jourOuvre(`${an + 1}-06-15`);
    if (e.obligation === '2777' && fec && fec.premierVersement) { const [y, m] = fec.premierVersement.split('-').map(Number); return jourOuvre(ISO_MOIS(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1, 15)); }
    return null;
  };
  const sapplique = (/** @type {string} */ raison, /** @type {string} */ s) => { const date = dateDue(); return date ? { ...e0, date, applicabilite: "s'applique", raison, source: sourceDonnee(s) } : { ...e0, applicabilite: 'à confirmer', raison: `${raison} : date à poser`, source: sourceDonnee(s) }; };
  const aConfirmer = (/** @type {string} */ raison, /** @type {string} */ s = "") => ({ ...e0, applicabilite: 'à confirmer', raison, ...(s ? { source: sourceDonnee(s) } : {}) });
  const sansObjet = (/** @type {string} */ raison, /** @type {string} */ s) => ({ ...e0, applicabilite: 'sans objet', raison, source: sourceDonnee(s) });
  if (e.obligation === 'acompteCFE') {
    if (avis && Number.isInteger(avis.montant)) return avis.montant >= centimesFiscaux('cfeAcompte', 'seuil')
      ? sapplique(`CFE ${an} de ${soc} = ${eur(avis.montant)} (${eurosFiscaux('cfeAcompte', 'seuil')} ou plus) : acompte de ${tauxFiscal('cfeAcompte', 'taux')} au 15/06`, `avis de CFE ${an} (${avis.source})`)
      : sansObjet(`CFE ${an} de ${soc} = ${eur(avis.montant)} (sous ${eurosFiscaux('cfeAcompte', 'seuil')}) d'après l'avis`, `avis de CFE ${an} (${avis.source})`);
  } else if (fec && !(fec.erreurs || []).length) {
    const s = `FEC ${an} de ${soc}${fec.complet ? ' (exercice clos)' : ' (année pas close)'}`;
    if (e.obligation === 'das2') {
      const dessus = Object.entries(fec.das2).filter(([, m]) => m > centimesFiscaux('das2', 'seuil')), s6 = `${s}, comptes 6221, 6222, 6226, 6228`, seuil = eurosFiscaux('das2', 'seuil');
      if (dessus.length) return sapplique(`honoraires ${an} au-dessus de ${seuil} : ${dessus.map(([n, m]) => { const nom = (fec.das2Noms || {})[n]; return `${nom && nom !== n ? `${nom} (${n})` : n} ${eur(m)}`; }).join(', ')}`, s6);
      if (fec.das2SansNom) return aConfirmer(`${eur(fec.das2SansNom)} d'honoraires ou commissions (622x) sans fournisseur lisible dans le FEC ${an} : bénéficiaire à trouver`, s6);
      const max = Math.max(0, ...Object.values(fec.das2));
      if (fec.complet) return sansObjet(`FEC ${an} clos : aucun bénéficiaire d'honoraires au-dessus de ${seuil} (le plus haut : ${eur(max)})`, s6);
      return aConfirmer(`FEC ${an} pas clos : ${eur(max)} au plus pour un bénéficiaire à ce jour (seuil ${seuil})`, s6);
    }
    if (e.obligation === '2777' || e.obligation === 'ifu') {
      const total = fec.dividendes + fec.interets, s5 = `${s}, comptes 455 et 457`;
      if (total > 0) return sapplique(`versés en ${an} : dividendes ${eur(fec.dividendes)}, intérêts de compte courant ${eur(fec.interets)}`, s5);
      if (fec.complet) return sansObjet(`FEC ${an} clos : aucun dividende (457) ni intérêt de compte courant (455) versé`, s5);
      return aConfirmer(`FEC ${an} pas clos : aucun versement à ce jour (comptes 455 et 457)`, s5);
    }
    const s4 = `${s}, comptes 644 et 646`;
    if (fec.remuneration > 0) return aConfirmer(`rémunération du gérant trouvée en ${an} : ${eur(fec.remuneration)} (comptes 644 et 646) : échéances à recopier`, s4);
    if (fec.complet) return sansObjet(`FEC ${an} clos : aucune rémunération du gérant (comptes 644 et 646)`, s4);
    return aConfirmer(`FEC ${an} pas clos : aucune rémunération du gérant à ce jour (comptes 644 et 646)`, s4);
  }
  // aucune donnée de l'année : une estimation ne donne jamais « sans objet »
  if (e.applicabilite === 'sans objet') return aConfirmer(`pas encore de donnée de l'année (${SOURCE_ATTENDUE[e.obligation]}) ; estimation : ${e.raison || 'aucune'}`);
  return e;
}
