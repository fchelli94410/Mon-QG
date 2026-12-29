// Lot A24a1, action 24 (22/12/2026) : intérêts des prêts courus à la clôture (compte 1648), lus sur les tableaux d'amortissement.
// Ce module lit, pour chaque prêt, l'échéance qui couvre le 31/12 sur le tableau en vigueur ce jour-là (lecteur unique :
// prets-bilan.js › lireEcheances) ; le calcul (prorata en jours réels, part du bien, un seul arrondi), la comparaison au FEC et le
// contrôle viennent de regularisation.js, jamais refaits ici. Intérêts du mois = intérêts payés + (différés après − différés avant) +
// montant capitalisé. Le prélèvement en banque n'est pas contrôlé dans ce lot : tout montant reste « à prouver ». Fonction pure.
import { createRequire } from 'node:module';
import { lireEcheances, tableauxDuPret, dansPeriode, entreeInvalide, quotePartInvalide, dateDepart, interetsCapitalises, LECTEURS_ATTESTATION } from './prets-bilan.js';
import { regularisationLmnp, controlerRegularisation } from './regularisation.js';
import { texteErreur } from './fin-lmnp.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').regularisation;
const COMPTE = '1648';
export const VERSION_INTERETS_COURUS = 'interets-courus-2'; // lot attente-papiers-1 : quote-part non prouvée = papier attendu nommé, non bloquant seul (2)
const jours = (/** @type {string} */ a, /** @type {string} */ b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

/**
 * Échéance d'un prêt qui couvre le 31/12 : { etat: 'lue', … } | { etat: 'rien', cause } (prêt soldé) | { etat: 'sans', cause, statut }
 * @param {{ an: number, p: any, tableaux: any[], lus: Record<string, any>, quotesParts: Record<string, any> }} e @returns {any}
 */
function echeanceCouvrante({ an, p, tableaux, lus, quotesParts }) {
  const fin = `${an}-12-31`, sans = (/** @type {string} */ cause, statut = 'a-prouver') => ({ etat: 'sans', statut, cause });
  const ts = tableauxDuPret(tableaux, p.id).filter((x) => !LECTEURS_ATTESTATION.includes(x.lecteur) && dansPeriode(x, fin));
  if (!ts.length) return sans('aucun tableau d’amortissement déclaré en vigueur au 31/12');
  if (ts.length > 1) return sans('plusieurs tableaux déclarés en vigueur au 31/12');
  // lot attente-papiers-1 : la quote-part non prouvée est un papier manquant (clé de config quotesParts, jamais déduite du bien) ; les autres
  // refus (tableau, lecteur, période) restent des blocages de code, cherchés même quand la quote-part manque
  const t = ts[0], qp = quotePartInvalide(t, quotesParts), inv = entreeInvalide(t, lus, quotesParts, true);
  const refus = [qp && qp.cause, inv && inv.cause, t.courus_refus].filter(Boolean), papiers = qp ? [{ cle: `quote-part:${t.quotePart}`, papier: 'quote-part' }] : [];
  if (refus.length > (qp ? 1 : 0)) return { ...sans(refus.join(' ; '), inv ? inv.statut : 'a-prouver'), ...(qp ? { papiers, bloque: true } : {}) };
  const x = lecture(an, t, lus, quotesParts);
  if (!qp) return x;
  // relecture : intérêts différés encore dus lus sur le tableau = raison de code, gardée même quand la quote-part manque
  if (x.etat === 'lue' && x.differes_dus_pret_entier) return { ...sans(`${qp.cause} ; ${CFG.raisons['interets-differes-dus']}`), papiers, bloque: true };
  return x.etat === 'sans' ? { ...x, cause: `${qp.cause} ; ${x.cause}`, papiers, bloque: true } : { ...sans(qp.cause), papiers, bloque: false };
}

/** suite de echeanceCouvrante, tableau unique et entrée valable : échéance lue sur le tableau @param {number} an @param {any} t @param {Record<string, any>} lus @param {Record<string, any>} quotesParts @returns {any} */
function lecture(an, t, lus, quotesParts) {
  const fin = `${an}-12-31`, sans = (/** @type {string} */ cause, statut = 'a-prouver') => ({ etat: 'sans', statut, cause });
  const l = lus[t.pret], r = lireEcheances(l.texte, t.lecteur);
  if (!r.ok) return sans(r.raison, 'illisible');
  const k = r.lignes.findIndex((x) => x.date > fin), av = k < 0 ? r.lignes[r.lignes.length - 1] : k > 0 ? r.lignes[k - 1] : null;
  if (k < 0) return av && av.crd === 0 && !av.differes ? { etat: 'rien', cause: 'prêt soldé avant le 31/12 : rien à courir', sha256: l.sha256 || null } : sans('tableau arrêté avant la fin de l’exercice : aucune échéance après le 31/12');
  if (av && av.crd === 0) return sans('échéance après le 31/12 alors que le restant dû est à 0 : tableau contradictoire');
  const x = r.lignes[k], du = av ? av.date : dateDepart(l.texte);
  if (!du || du > fin) return sans('première échéance du tableau après le 31/12, sans date de départ lue');
  if (r.deblocages.some((d) => d > du && d <= x.date)) return sans('déblocage entre les deux échéances : intérêts pas réguliers');
  const sur = jours(du, x.date);
  if (sur < 27 || sur > 32) return sans('rythme mensuel des échéances rompu autour du 31/12 (pause ou report)');
  const variation = x.differes - (av ? av.differes : 0), interets = x.interets + variation + (x.capitalises || 0);
  if (interets < 0) return sans('intérêts du mois négatifs après les différés : tableau illisible', 'illisible');
  // relecture : franchise à taux non nul dont les intérêts seront capitalisés (montant imprimé en tête) : un 0 imprimé n'est pas « rien »
  if (interets === 0 && (interetsCapitalises(l.texte) || 0) > 0) return sans('échéance à 0 alors que le tableau annonce des intérêts de franchise capitalisés : intérêts courus non lus');
  /** @type {string[]} */ const raisons = ['paiement-echeance-non-controle'];
  // colonne « différés » à part du restant dû (LCL) : dette d'intérêts à ajouter ; comprise dans le restant (CA) : frais possibles
  const horsRestant = t.lecteur !== 'ca' && av && av.differes > 0 ? av.differes : 0;
  if (horsRestant) raisons.push('interets-differes-dus');
  if (t.lecteur === 'ca' && variation !== 0) raisons.push('frais-differes-possibles');
  return { etat: 'lue', tableau: t.pret, du, au: x.date, interets, jours: jours(du, fin), sur, raisons, sha256: l.sha256 || null, part: t.quotePart ? quotesParts[t.quotePart] : null, ...(horsRestant ? { differes_dus_pret_entier: horsRestant } : {}) };
}

/**
 * Intérêts courus au 31/12 de l'exercice, prêt par prêt, comparés au FEC. Mêmes entrées que controlePrets (prets-bilan.js).
 * total_lu : somme des montants calculés (tous « à prouver »), null si rien n'est lu ; complet : false dès qu'un prêt n'a pas de montant
 * (manquants) ; od : écritures de clôture seules, sans l'extourne d'ouverture (lot à venir) : jamais ajoutées au résultat telles quelles.
 * @param {{ an: number, fec: any[] | null, journauxOuverture: string[], prets: any[], tableaux: any[], lus: Record<string, any>, quotesParts: Record<string, any> }} e
 */
export function interetsCourus({ an, fec, journauxOuverture, prets, tableaux, lus, quotesParts }) {
  const ps = prets || [], lues = ps.map((p) => ({ p, x: echeanceCouvrante({ an, p, tableaux, lus: lus || {}, quotesParts: quotesParts || {} }) }));
  const cle = (/** @type {any} */ p) => `courus-${an}-${p.id}`;
  const echeances = lues.filter(({ x }) => x.etat === 'lue').map(({ p, x }) => ({ cle: cle(p), pret: String(p.id), ref: String(p.id), bien: p.bien, du: x.du, au: x.au, interets: x.interets,
    raisons: x.raisons, ...(x.part && x.part.num !== undefined ? { part: { num: x.part.num, den: x.part.den } } : {}) }));
  // ancienne part en taux décimal : jamais convertie en fraction devinée
  const enTaux = lues.filter(({ x }) => x.etat === 'lue' && x.part && x.part.num === undefined).map(({ p }) => String(p.id));
  const entrees = { an, fec, journauxOuverture, echeances: echeances.filter((x) => !enTaux.includes(x.pret)), prets: lues.filter(({ x }) => x.etat !== 'rien').map(({ p }) => String(p.id)), echeancesCompletes: true,
    sejours: null, biens: [...new Set(ps.map((p) => p.bien))].map((id) => ({ id })), quotePart: [], cfg: { ...CFG, comptes_traites: [COMPTE] } };
  const r = regularisationLmnp(entrees), manquements = controlerRegularisation(r, entrees);
  if (manquements.length) throw new Error(`contrôle bloquant des intérêts courus : ${manquements.length} manquement(s)`);
  const c = r.comptes.find((x) => x.compte === COMPTE);
  if (!c) throw new Error('compte des intérêts courus absent du résultat');
  const lignes = lues.map(({ p, x }) => {
    const base = { pret: String(p.id), montant: /** @type {number | null} */ (null) };
    if (x.etat === 'rien') return { ...base, montant: 0, statut: 'rien-a-courir', cause: x.cause, sha256: x.sha256 };
    if (x.etat === 'sans') return { ...base, statut: x.statut, cause: x.cause, ...(x.papiers ? { papiers: x.papiers, bloque: x.bloque } : {}) };
    const { etat: _e, part, raisons, ...lu } = x, e = c.elements.find((/** @type {any} */ y) => y.cle === cle(p));
    if (e) return { ...base, ...lu, part, montant: e.montant, statut: 'a-prouver', cause: e.raisons.map((/** @type {string} */ k) => CFG.raisons[k]).join(' ; ') };
    if (enTaux.includes(String(p.id))) return { ...base, ...lu, statut: 'a-prouver', cause: 'part du bien écrite en taux, pas en fraction exacte : part non calculée' };
    if (x.interets === 0 || x.jours === 0) return { ...base, ...lu, montant: 0, statut: horsRestantDu(x) ? 'a-prouver' : 'rien-a-courir', cause: horsRestantDu(x) ? CFG.raisons['interets-differes-dus'] : x.interets === 0 ? 'intérêts de l’échéance qui couvre le 31/12 imprimés à 0' : 'échéance le 31/12 : aucun jour couru' };
    return { ...base, ...lu, statut: 'a-prouver', cause: 'montant non calculé' };
  });
  const calcules = lignes.filter((x) => x.montant !== null), manquants = lignes.filter((x) => x.montant === null).map((x) => x.pret);
  // relecture : rien de lu = total vide, jamais 0 (sinon un FEC à 0 paraîtrait égal) ; différés LCL encore dus = total incomplet
  const total_lu = calcules.length ? calcules.reduce((s, x) => s + /** @type {number} */ (x.montant), 0) : null;
  const complet = calcules.length > 0 && !manquants.length && !lues.some(({ x }) => horsRestantDu(x));
  // lot attente-papiers-1 : complet sauf les prêts qui n'attendent qu'un papier nommé (jamais « complet » : leur montant n'est pas dans le total)
  const attente = lignes.filter((x) => x.montant === null && /** @type {any} */ (x).bloque === false && Array.isArray(/** @type {any} */ (x).papiers) && /** @type {any} */ (x).papiers.length).map((x) => x.pret);
  const complet_hors_papiers = calcules.length > 0 && manquants.every((m) => attente.includes(m)) && !lues.some(({ x }) => horsRestantDu(x));
  const fecKo = ['fec-absent', 'fec-illisible', 'fec-vide', 'entree-illisible'].some((k) => r.raisons.includes(k)), fecLu = fecKo ? null : c.fec;
  const ecart = total_lu === null || fecLu === null ? null : total_lu - fecLu;
  const causes = [fecKo ? 'FEC de l’exercice absent, vide ou illisible : intérêts courus du cabinet non comparés' : ecart === null || ecart === 0 ? ''
    : fecLu === 0 ? 'aucun intérêt couru au FEC du cabinet (comptes 1648 et 1688 vides au 31/12)' : 'intérêts courus du FEC différents du calcul sur les tableaux',
  complet ? '' : `total incomplet, écart provisoire : ${manquants.length ? `prêts sans montant (${manquants.join(', ')})` : calcules.length ? 'intérêts différés encore dus à ajouter' : 'aucun prêt lu'}`].filter(Boolean);
  return { version: VERSION_INTERETS_COURUS, an, compte: COMPTE, prets: lignes, total_lu, complet, complet_hors_papiers, manquants, statut: 'a-prouver', fec: fecLu, ecart, cause_ecart: causes.length ? causes.join(' ; ') : null,
    causes: c.causes, od: r.od.filter((/** @type {any} */ o) => o.source.startsWith(`regul-${COMPTE}-`)) };
}
const horsRestantDu = (/** @type {any} */ x) => !!x.differes_dus_pret_entier;

/** appel du recalcul des liens (api/_compta_base.js) : panne = { erreur }, la liasse reste rangée @param {any} e entrées d'interetsCourus */
export function interetsCourusSur(e) {
  try { return interetsCourus(e); } catch (x) { return { version: VERSION_INTERETS_COURUS, erreur: texteErreur(x, 'calcul en panne sans message').slice(0, 160) }; }
}
