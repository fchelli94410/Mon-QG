// Lot FCI-78-ca3od-2 (29/12/2026, fiche docs/lancements/LOT-FCI-78-ca3od-2.json, avis avant code « pro », M1 à M4 ; reprise de
// FCI-78-ca3od-1, refusé : TVA des frais bancaires comptée deux fois) : OD de CA3 trimestrielles d'une société, depuis le jeu TVA
// « tva-<entité> » (compta/faits/ca3-entite.js › calculerCa3, SEULE source des montants : aucune TVA calculée ici).
// Règle (PCG art. 1214-44, recopié dans config/journal-entites.json › od._ca3) : « La TVA à verser au Trésor public au titre du mois ou
// du trimestre est constatée au crédit du compte 4455 « Taxes sur le chiffre d'affaires à décaisser », en débitant le compte 4457 et en
// créditant le compte 4456. »
// Garde (consigne du coordinateur, 29/12/2026) : une OD n'est écrite que si la TVA collectée et la TVA déductible DU JOURNAL sont égales,
// au centime, aux cases du jeu CA3. Sinon : aucune OD, et la ligne passe « à prouver » avec la cause chiffrée. La garde additionne les
// mouvements déjà écrits au journal construit sans OD de CA3 (comptes exacts du réglage, bornes du trimestre du jeu, à-nouveaux exclus) :
// une lecture, jamais un 2e calcul. Crédit de TVA (crédit reporté ou à reporter non nul) : règle en attente (CGI art. 271 à recopier),
// aucune OD. Paiement : aucune écriture (la ligne de banque existe), raison seulement, statut inchangé. Fonctions pures, aucun réseau.
import { VERSION_CA3, TEXTES_HC } from './ca3-entite.js';

export const VERSION_OD_CA3 = 'od-ca3-1';
export const TEXTES_OD_CA3 = {
  quoi: 'OD de CA3',
  garde: 'à prouver : TVA liquidée par le jeu ≠ TVA portée au journal dans le trimestre',
  deuxFois: 'OD non écrite pour ne pas compter la TVA deux fois',
  credit: 'règle du crédit de TVA en attente (CGI art. 271 à recopier) : aucune OD pour un trimestre dont le crédit reporté ou le crédit à reporter n\'est pas nul',
  zero: 'trimestre à 0 (cases du jeu) : rien à liquider, aucune écriture',
  incoherent: 'jeu TVA incohérent',
  ecrite: 'OD de CA3 écrite (montants recopiés des cases du jeu, égaux au journal)',
  aNouveau: 'à-nouveau de la TVA collectée',
  aNouveauRaison: 'à-nouveau créditeur du compte de TVA collectée non liquidé par l\'appli : à prouver (la CA3 du premier trimestre ne le compte pas ; aucune écriture inventée)',
  cabinet: 'régularisations de TVA du cabinet',
  t4: 'à prouver : OD du T4 non écrite',
  sansObjet: 'sans objet : '
};

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const entierPositif = (/** @type {any} */ v) => Number.isInteger(v) && v >= 0;
const num = (/** @type {any} */ c) => typeof c === 'string' && /^\d{6,}$/.test(c);

/** réglage od.ca3 : liste des défauts (vide = bien formé) @param {any} C */
export function controlerReglageCa3(C) {
  /** @type {string[]} */ const err = [];
  if (!objet(C)) return ['od.ca3 : objet attendu'];
  if (!/^[A-Z0-9]{2,6}$/.test(String(C.journal || ''))) err.push('od.ca3.journal : code de journal attendu');
  const k = objet(C.comptes) ? C.comptes : {};
  for (const [c, p] of [['collectee', '4457'], ['deductible', '4456'], ['a_decaisser', '4455'], ['credit', '44567']]) if (!num(k[c]) || !String(k[c]).startsWith(p)) err.push(`od.ca3.comptes.${c} : sous-compte de ${p} attendu`);
  return err;
}

/**
 * état du jeu TVA pour le journal (appelé par le chargeur) : lu seulement s'il est de la version du code et calculé sur le même classement
 * @param {{ cle?: string, valeur?: any } | null | undefined} jeu @param {string | null} cleClassement
 */
export function tvaPourJournal(jeu, cleClassement) {
  if (!jeu || jeu.valeur === null || jeu.valeur === undefined) return { etat: 'absent', raison: 'jeu TVA absent' };
  const v = jeu.valeur;
  if (!objet(v)) return { etat: 'illisible', cle: jeu.cle || null, raison: 'jeu TVA illisible' };
  if (v.version_code !== VERSION_CA3) return { etat: 'autre-version', cle: jeu.cle || null, raison: `jeu TVA d'une autre version (${String(v.version_code)}) : relancer le robot` };
  if (!cleClassement || v.classement !== cleClassement) return { etat: 'autre-classement', cle: jeu.cle || null, raison: 'jeu TVA calculé sur un autre classement que le journal' };
  return { etat: 'lu', cle: jeu.cle || null, valeur: v };
}

const CASES_OD = ['collectee', 'deductible', 'credit_reporte', 'nette_due', 'credit_a_reporter'];
/** trimestres du jeu, ou la raison de l'incohérence (4 trimestres, valeurs entières ≥ 0, cases équilibrées) @param {any} v @param {number} an */
function trimestresLus(v, an) {
  const qs = Array.isArray(v.trimestres) ? v.trimestres : null;
  if (!qs || qs.length !== 4) return { raison: 'pas 4 trimestres' };
  for (let i = 0; i < 4; i++) {
    const q = qs[i];
    if (!objet(q) || q.t !== i + 1 || typeof q.du !== 'string' || typeof q.au !== 'string' || !q.du.startsWith(`${an}-`) || !q.au.startsWith(`${an}-`) || !objet(q.cases)) return { raison: `trimestre ${i + 1} mal formé` };
    for (const c of CASES_OD) if (!objet(q.cases[c]) || !entierPositif(q.cases[c].valeur)) return { raison: `T${i + 1} : case ${c} non entière ou absente` };
    const k = (/** @type {string} */ c) => /** @type {number} */ (q.cases[c].valeur);
    if (k('collectee') - k('deductible') - k('credit_reporte') !== k('nette_due') - k('credit_a_reporter')) return { raison: `T${i + 1} : cases non équilibrées` };
  }
  return { qs };
}

const statutJambe = (/** @type {any} */ c) => (c && c.statut === 'prouvee' ? 'prouve' : 'a-prouver');
const raisonJambe = (/** @type {string} */ nom, /** @type {any} */ q, /** @type {any} */ c) => (c.statut === 'prouvee' ? null
  : `${nom} du T${q.t} : ${String(c.statut)} : ${(Array.isArray(c.raisons) ? c.raisons : []).slice(0, 5).join(' ; ') || 'raison absente du jeu'} ; ${typeof q.comparaison_ca3 === 'string' ? q.comparaison_ca3 : TEXTES_HC.ca3}`);

/**
 * OD de CA3 candidates (avant la garde), statuts et liens de paiement
 * @param {{ an: number, C: any, tva: any }} p
 */
export function odCa3({ an, C, tva }) {
  const K = C.comptes, comptes = [K.collectee, K.deductible, K.a_decaisser, K.credit].map(String);
  const pas = (/** @type {string} */ etat, /** @type {string} */ raison) => ({ etat, raison, cle: tva && tva.cle ? tva.cle : null, candidates: [], refus: [], liens: [], statuts: [{ quoi: TEXTES_OD_CA3.quoi, statut: 'a-prouver', raison: `${raison} : aucune OD de CA3`, comptes }], comptes, jeu: null });
  const defauts = controlerReglageCa3(C);
  if (defauts.length) return pas('reglage', `réglage od.ca3 illisible (${defauts.join(' ; ')})`);
  if (!tva || !objet(tva)) return pas('absent', 'jeu TVA absent');
  if (tva.etat === 'sans-objet') return { etat: 'sans-objet', raison: tva.raison || null, cle: null, candidates: [], refus: [], liens: [], comptes, jeu: null,
    statuts: [{ quoi: TEXTES_OD_CA3.quoi, statut: 'prouve', raison: `${TEXTES_OD_CA3.sansObjet}${tva.raison || 'jeu TVA sans objet pour cet exercice'}`, comptes: [] }] };
  if (tva.etat !== 'lu') return pas(String(tva.etat || 'illisible'), String(tva.raison || 'jeu TVA illisible'));
  const v = tva.valeur, lus = trimestresLus(v, an);
  if (!lus.qs) return pas('incoherent', `${TEXTES_OD_CA3.incoherent} (${lus.raison})`);
  /** @type {any[]} */ const candidates = [], refus = [], liens = [], statuts = [];
  for (const q of lus.qs) {
    const c = q.cases, val = (/** @type {string} */ x) => /** @type {number} */ (c[x].valeur);
    // liens de paiement (prélèvements rattachés par ca3-entite) : raison seulement, quel que soit le sort de l'OD
    for (const id of Array.isArray(c.paiement && c.paiement.preuves) ? c.paiement.preuves : []) liens.push({ source: String(id), raison: `paiement de la CA3 du T${q.t} rattaché par le jeu TVA (case paiement « ${String(c.paiement.statut)} ») ; écart avec la nette due : ${q.ecart_paiement === null || q.ecart_paiement === undefined ? 'non lu' : `${q.ecart_paiement} centimes`} ; ${typeof q.comparaison_ca3 === 'string' ? q.comparaison_ca3 : TEXTES_HC.ca3}` });
    if (val('credit_reporte') || val('credit_a_reporter')) { refus.push({ t: q.t, cause: TEXTES_OD_CA3.credit }); continue; }
    if (!val('collectee') && !val('deductible') && !val('nette_due')) { refus.push({ t: q.t, cause: TEXTES_OD_CA3.zero, zero: true }); continue; }
    const lignes = [
      { compte: String(K.collectee), debit: val('collectee'), credit: 0, statut: statutJambe(c.collectee), raison: raisonJambe('TVA collectée', q, c.collectee) },
      { compte: String(K.deductible), debit: 0, credit: val('deductible'), statut: statutJambe(c.deductible), raison: raisonJambe('TVA déductible', q, c.deductible) },
      { compte: String(K.a_decaisser), debit: 0, credit: val('nette_due'), statut: statutJambe(c.nette_due), raison: raisonJambe('TVA à décaisser', q, c.nette_due) }
    ].filter((y) => y.debit || y.credit);
    candidates.push({ t: q.t, du: q.du, au: q.au, jeu: { collectee: val('collectee'), deductible: val('deductible') },
      od: { journal: String(C.journal), date: q.au, piece: `CA3-${an}-T${q.t}`, lib: `Liquidation de la TVA du T${q.t} (jeu TVA) — ${typeof q.comparaison_ca3 === 'string' ? q.comparaison_ca3 : TEXTES_HC.ca3}`,
        source: `ca3-${an}-T${q.t}`, statut: lignes.every((y) => y.statut === 'prouve') ? 'prouve' : 'a-prouver', pieceManque: { cas: 'piece-introuvable', papier: `déclaration CA3 déposée du T${q.t}` }, lignes } });
  }
  for (const x of Array.isArray(v.paiements_exercice_precedent) ? v.paiements_exercice_precedent : []) if (x && x.id) liens.push({ source: String(x.id), raison: 'paiement de la CA3 du T4 de l\'exercice précédent (à-nouveau du compte à décaisser) rattaché par le jeu TVA' });
  for (const x of Array.isArray(v.debits_3310ca3_non_attribues) ? v.debits_3310ca3_non_attribues : []) if (x && x.id) liens.push({ source: String(x.id), raison: 'prélèvement de TVA non rattaché à un trimestre (jeu TVA)' });
  const cab = objet(v.comparaison_cabinet) ? v.comparaison_cabinet : null;
  if (cab && cab.etat === 'lu' && Number.isInteger(cab.regularisations) && cab.regularisations > 0) statuts.push({ quoi: TEXTES_OD_CA3.cabinet, statut: 'a-prouver', raison: `${cab.regularisations} OD de TVA du cabinet hors liquidation : non écrites par l'appli (jamais depuis le grand livre du cabinet), comparaison seulement`, comptes: [] });
  return { etat: 'lu', raison: null, cle: tva.cle || null, candidates, refus, liens, statuts, comptes, jeu: { trimestres: lus.qs } };
}

/** mouvement d'un compte sur le journal, hors à-nouveaux, entre deux dates (débit − crédit) @param {any} j @param {string} compte @param {string} du @param {string} au */
const mouvement = (j, compte, du, au) => j.ecritures.filter((/** @type {any} */ x) => x.origine !== 'ouverture' && x.date >= du && x.date <= au)
  .reduce((s, /** @type {any} */ x) => s + x.lignes.filter((/** @type {any} */ y) => String(y.compte) === compte).reduce((u, /** @type {any} */ y) => u + (y.debit || 0) - (y.credit || 0), 0), 0);
const texteCause = (/** @type {any} */ a, /** @type {any} */ b) => `${TEXTES_OD_CA3.garde} (collectée : jeu ${a.jeu} / journal ${a.journal} centimes, écart ${a.ecart} ; déductible : jeu ${b.jeu} / journal ${b.journal} centimes, écart ${b.ecart}), ${TEXTES_OD_CA3.deuxFois}`;

/**
 * Garde : sur le journal construit SANS OD de CA3 (j0), OD gardée seulement si la collectée (crédits − débits) et la déductible
 * (débits − crédits) du trimestre égalent au centime les cases du jeu ; sinon aucune OD et statut chiffré.
 * @param {any} j0 @param {ReturnType<typeof odCa3>} ca3 @param {any} C
 */
export function garderCa3(j0, ca3, C) {
  const K = C.comptes;
  /** @type {any[]} */ const od = [], statuts = [], trimestres = [];
  for (const x of ca3.candidates) {
    const cj = -mouvement(j0, String(K.collectee), x.du, x.au), dj = mouvement(j0, String(K.deductible), x.du, x.au);
    const collectee = { jeu: x.jeu.collectee, journal: cj, ecart: cj - x.jeu.collectee }, deductible = { jeu: x.jeu.deductible, journal: dj, ecart: dj - x.jeu.deductible };
    const egal = collectee.journal === collectee.jeu && deductible.journal === deductible.jeu;
    if (egal) {
      od.push(x.od);
      trimestres.push({ t: x.t, ecrite: true, cause: null, collectee, deductible });
      statuts.push({ quoi: `${TEXTES_OD_CA3.quoi} T${x.t}`, statut: x.od.statut, raison: x.od.statut === 'prouve' ? null : `${TEXTES_OD_CA3.ecrite} ; ${TEXTES_HC.ca3}`, comptes: ca3.comptes });
    } else {
      const cause = texteCause(collectee, deductible);
      trimestres.push({ t: x.t, ecrite: false, cause, collectee, deductible });
      statuts.push({ quoi: `${TEXTES_OD_CA3.quoi} T${x.t}`, statut: 'a-prouver', raison: cause, comptes: ca3.comptes });
    }
  }
  for (const r of ca3.refus) {
    trimestres.push({ t: r.t, ecrite: false, cause: r.cause });
    statuts.push({ quoi: `${TEXTES_OD_CA3.quoi} T${r.t}`, statut: 'a-prouver', raison: r.cause, comptes: ca3.comptes });
  }
  trimestres.sort((a, b) => a.t - b.t); statuts.sort((a, b) => a.quoi.localeCompare(b.quoi));
  // TVA jamais virée : à-nouveau créditeur du compte collectée, jamais liquidé par l'appli
  const an0 = j0.ecritures.filter((/** @type {any} */ e) => e.origine === 'ouverture').flatMap((/** @type {any} */ e) => e.lignes).filter((/** @type {any} */ y) => String(y.compte) === String(K.collectee)).reduce((s, /** @type {any} */ y) => s + (y.credit || 0) - (y.debit || 0), 0);
  if (ca3.etat === 'lu' && an0 > 0) statuts.push({ quoi: TEXTES_OD_CA3.aNouveau, statut: 'a-prouver', raison: TEXTES_OD_CA3.aNouveauRaison, comptes: [String(K.collectee)] });
  return { od, statuts, trimestres };
}

/** paiements reliés par la raison (statut et montant inchangés) @param {any} j @param {any[]} liens @param {any} C */
export function relierPaiementsCa3(j, liens, C) {
  let relies = 0, nonTrouves = 0;
  for (const l of liens) {
    const e = j.ecritures.find((/** @type {any} */ x) => x.origine === 'banque' && String(x.source) === l.source);
    const y = e ? e.lignes.find((/** @type {any} */ z) => String(z.compte) === String(C.comptes.a_decaisser)) : null;
    if (!y) { nonTrouves++; continue; }
    if (!String(y.raison || '').includes(l.raison)) y.raison = y.raison ? `${y.raison} ; ${l.raison}` : l.raison;
    relies++;
  }
  return { relies, non_trouves: nonTrouves };
}

/**
 * controles.tva_ca3 : nombres, comparaison par trimestre, contrôle (d′) du compte à décaisser au 31/12 contre la nette due du T4 du jeu
 * @param {any} j @param {ReturnType<typeof odCa3>} ca3 @param {ReturnType<typeof garderCa3> | null} g @param {any} C @param {{ relies: number, non_trouves: number }} lr
 */
export function controleCa3(j, ca3, g, C, lr) {
  const base = { version: VERSION_OD_CA3, etat: ca3.etat, raison: ca3.raison, jeu: ca3.cle };
  if (ca3.etat !== 'lu' || !g || !ca3.jeu) return { ...base, ecrites: 0, a_zero: 0, refus: 0, liens_relies: lr.relies, liens_non_trouves: lr.non_trouves, trimestres: [], cloture: null };
  const compte = String(C.comptes.a_decaisser), q4 = ca3.jeu.trimestres[3];
  const t4 = g.trimestres.find((x) => x.t === 4);
  const b = j.balance[compte], solde = b ? b.credit - b.debit : 0, attendu = q4.cases.nette_due.valeur;
  /** @type {string[]} */ const causes = [];
  if (!t4 || !t4.ecrite) causes.push(`${TEXTES_OD_CA3.t4} : ${t4 ? t4.cause : 'trimestre absent'}`);
  for (const q of ca3.jeu.trimestres) if (q.t < 4 && Number.isInteger(q.ecart_paiement) && q.ecart_paiement !== 0) causes.push(`T${q.t} : écart de paiement du jeu ${q.ecart_paiement} centimes`);
  if (Number.isInteger(q4.ecart_paiement) && q4.ecart_paiement !== 0) causes.push(`T4 : écart de paiement du jeu ${q4.ecart_paiement} centimes (paiement de l'exercice suivant)`);
  causes.push(TEXTES_HC.ca3);
  return { ...base, ecrites: g.od.length, a_zero: ca3.refus.filter((r) => r.zero).length, refus: g.trimestres.filter((x) => !x.ecrite).length,
    liens_relies: lr.relies, liens_non_trouves: lr.non_trouves, trimestres: g.trimestres,
    cloture: { compte, solde, attendu, ecart: solde - attendu, statut: 'a-prouver', causes } };
}
