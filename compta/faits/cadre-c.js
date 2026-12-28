// Lot is-cadre-c-1 (28/12/2026), choix is-cadre-c : cadre C de la 2065-SD (23 cases) et impôt brut calculé sur ce qui est lu, commun
// à toutes les sociétés à l'IS. Aucun second calcul : bénéfice et déficit = 2033-B 370 et 372 ; plus-values et exonérations = leur case
// d'origine (config/liasse-cadre-c.json) ; impôt = api/_societe_commun.js › impotSocietes. Fonction pure.
// Sources : notice 2065-SD 2026, cadre C (« Le résultat fiscal doit être ventilé en fonction des différents taux applicables à
// l'entreprise (BOI-IS-LIQ). ») ; CGI art. 219 I et I-b, 209 I, 1657 ; BOI-IS-LIQ-20-10 § 40, 50, 120-150 ; BOI-IS-LIQ-20-20 § 20
// (après déficits), § 50 (plafond au prorata des mois, jours restants sur trente), § 60 (plus de douze mois : non géré).
// Jamais un taux par défaut ni un 0 sans preuve : condition inconnue = cases sans montant et deux montants d'impôt, à prouver.
import { createRequire } from 'node:module';
import { FISCALITE } from '../../api/_config.js';
import { impotSocietes, reporterDeficits } from '../../api/_societe_commun.js';
import { valeurFiscale } from '../../api/_fiscalite.js';
import { REPRIS } from '../preuves/reprise-n1.js';

const req = createRequire(import.meta.url);
const CC = /** @type {{ total_exonerations: string, cases: Record<string, { ventile?: 'normal' | 'reduit', de?: string, zero_de?: string[], montant_de?: string, raison?: string }> }} */ (req('../../config/liasse-cadre-c.json'));
if (!CC || !CC.cases || !CC.total_exonerations) throw new Error('config/liasse-cadre-c.json › cases ou total_exonerations absent : cadre C de la 2065 non calculé');
const RF352 = /** @type {{ plus: string[], moins: string[] }} */ (req('../../config/liasse-dependances.json').resultat_fiscal['2033-B|352']);
const B370 = '2033-B|370', B360 = '2033-B|360';
export const PHRASE_PARTIEL = 'partiel : calculé seulement avec ce qui est lu, à prouver ; ne vaut pas impôt';
const CONTRADICTION = 'contradiction : bénéfice positif en 2033-B 370 alors que la borne haute du résultat fiscal est négative ou nulle';
const GROUPE = 'groupe non géré : intégration fiscale lue (CGI art. 223 A), taux réduit et impôt portés par la société mère';
const DOUZE = 'sous réserve d\'un exercice de 12 mois (durée non lue)', SANS_GROUPE = 'sous réserve d\'absence d\'intégration fiscale (groupe non lu)';

/** @typedef {{ mois: number, jours?: number }} Duree */
/**
 * Plafond du taux réduit ramené à la durée de l'exercice, en euros ; null au-delà de douze mois.
 * @param {Duree} d
 */
export function plafondReduit(d) {
  const mois = d.mois + (d.jours || 0) / 30;
  if (!(mois > 0)) throw new Error('durée de l\'exercice illisible : plafond du taux réduit non calculé');
  if (mois > 12) return null;
  return Math.round(valeurFiscale('impotSocietes', 'plafondTauxReduit') * mois / 12);
}

/** régime du bénéfice d'après les conditions du taux réduit (compta/faits/pme.js) @param {any} pme */
function regimeDe(pme) {
  const c = (pme && pme.conditions) || {}, st = (/** @type {string} */ k) => (c[k] && c[k].statut) || 'a-prouver';
  const manquent = ['ca', 'groupe', 'libere', 'detention'].filter((k) => st(k) !== 'lue').map((k) => `${k} : ${(c[k] && c[k].raison) || 'non jugée'}`);
  const refus = ['ca', 'libere', 'detention'].filter((k) => st(k) === 'non-remplie');
  const regime = refus.length ? 'normal' : manquent.length ? null : 'reduit';
  return { groupe: st('groupe') === 'non-remplie', groupeLu: st('groupe') === 'lue', regime, manquent };
}

/**
 * Impôt brut d'un bénéfice : un seul montant si le régime est tranché, sinon les deux ; toujours à prouver.
 * @param {number} benefice @param {ReturnType<typeof regimeDe>} r @param {Duree | null} duree
 */
function montantsImpot(benefice, r, duree) {
  const plafond = duree ? plafondReduit(duree) : valeurFiscale('impotSocietes', 'plafondTauxReduit');
  if (r.regime !== 'normal' && plafond === null) return { montants: null, raison: 'exercice de plus de 12 mois : non géré (BOI-IS-LIQ-20-20 § 60)' };
  const reserves = [...(r.regime !== 'normal' && !duree ? [DOUZE] : []), ...(r.groupeLu ? [] : [SANS_GROUPE])];
  return { montants: {
    ...(r.regime === 'normal' ? {} : { taux_reduit: impotSocietes(benefice, { plafond: /** @type {number} */ (plafond) }) }),
    ...(r.regime === 'reduit' ? {} : { taux_normal: impotSocietes(benefice, { plafond: 0 }) }),
    unite: 'euros', statut: 'a-prouver', reserves, hors: 'taux particuliers des plus-values et des brevets, réductions et crédits d\'impôt, contribution sur les revenus locatifs et contribution sociale sur les bénéfices' }, raison: null };
}

/**
 * @param {{ an: number, cases: Record<string, any>, global: string[], pme: any, borne?: any, duree?: Duree | null, resultatComptable?: number | null }} e
 *   global : causes globales (journal faux : rien de juste) ; resultatComptable : 2033-B 310 brut du journal en euros, comptes à prouver
 *   compris (null si le journal est absent, déséquilibré ou a un compte sans case : aucun partiel)
 * @returns {{ cases: Record<string, any>, refus: string | null, montants: any, partiel: any, raison: string | null }}
 */
export function cadreC({ an, cases, global, pme, borne = null, duree = null, resultatComptable = null }) {
  for (const k of ['tauxReduit', 'tauxNormal', 'plafondTauxReduit']) valeurFiscale('impotSocietes', k); // absent = erreur qui nomme la règle
  for (const k of ['franchise', 'tauxAuDela']) valeurFiscale('reportDeficitsIS', k);
  const out = { ...cases }, f = (/** @type {string} */ k) => `2065|${k}`;
  const entier = (/** @type {any} */ v) => Number.isInteger(v);
  const sur = (/** @type {any} */ y) => !!y && (y.statut === 'juste' || y.statut === REPRIS);
  const vide = (/** @type {string} */ k, /** @type {string} */ raison) => { if (out[f(k)]) out[f(k)] = { ...out[f(k)], appli: null, statut: 'a-prouver', raison, cause: null }; };
  /** montant calculé : à prouver si une origine l'est, sinon comparé à la plaquette (jamais une preuve)
   * @param {string} k @param {number} appli @param {string[]} origines @param {string[]} [doutes] */
  const poser = (k, appli, origines, doutes = []) => {
    const x = out[f(k)];
    if (!x) return;
    const r = [...global, ...doutes, ...origines.filter((o) => !sur(cases[o])).map((o) => `dépend de ${o} à prouver`)], rep = origines.filter((o) => cases[o] && cases[o].statut === REPRIS);
    const base = { ...x, appli, cause: null };
    out[f(k)] = r.length ? { ...base, statut: 'a-prouver', raison: [...new Set(r)].join(' ; ') }
      : !entier(x.imprime) ? { ...base, statut: 'illisible', raison: 'case de la plaquette non lue : non comparée' }
      : appli !== x.imprime ? { ...base, statut: 'ecart', raison: `appli ${appli} €, plaquette ${x.imprime} € : écart sans cause écrite` }
      : rep.length ? { ...base, statut: REPRIS, raison: `égal à la plaquette, jamais prouvé : dépend de ${rep.join(', ')} repris` } : { ...base, statut: 'juste', raison: null };
  };

  // C2, C3, C4 et déficit : reprise de la case d'origine
  const total = cases[CC.total_exonerations];
  const reprises = Object.entries(CC.cases).filter(([k, d]) => k.startsWith('C3-') && d.de).map(([, d]) => cases[/** @type {string} */ (d.de)]);
  const somme = reprises.reduce((t, y) => t + (y && entier(y.appli) ? y.appli : 0), 0);
  const incoherent = total && entier(total.appli) && somme > total.appli ? [`exonérations reprises (${somme} €) supérieures au total de la case 2033-B 342 (${total.appli} €) : incohérent`] : [];
  for (const [k, d] of Object.entries(CC.cases)) {
    if (d.ventile) continue;
    if (d.de) {
      const y = cases[d.de];
      if (y && entier(y.appli)) poser(k, y.appli, [d.de], k.startsWith('C3-') ? incoherent : []);
      else vide(k, `reprise de la case ${d.de}, sans montant${y && y.raison ? ` : ${y.raison}` : ''}`);
    } else if (d.zero_de && d.zero_de.every((o) => sur(cases[o]) && cases[o].appli === 0)) poser(k, 0, d.zero_de, k.startsWith('C3-') ? incoherent : []);
    else if (d.montant_de && cases[d.montant_de] && entier(cases[d.montant_de].appli) && cases[d.montant_de].appli !== 0) poser(k, cases[d.montant_de].appli, [d.montant_de], [String(d.raison)]);
    else vide(k, `${d.zero_de ? `0 seulement si ${d.zero_de.join(' et ')} est juste à 0 ; ` : ''}${d.raison}`);
  }

  // C1 : ventilation du bénéfice ; refus (contradiction, année hors réglage, groupe) : ni case, ni montant, ni impôt établi à 0
  const r = regimeDe(pme), y = cases[B370], benefice = y && entier(y.appli) ? /** @type {number} */ (y.appli) : null;
  const etabli = !!borne && borne.etabli === true;
  const rien = (/** @type {string} */ raison) => { vide('C1-15', raison); vide('C1-normal', raison); return { cases: out, refus: raison, montants: null, partiel: null, raison }; };
  if (etabli && benefice !== null && benefice > 0) return rien(CONTRADICTION);
  if (!(FISCALITE.impotSocietes.annees || []).includes(an)) return rien(`taux et plafond de l'impôt sur les sociétés non vérifiés pour ${an} (config/fiscalite.json › impotSocietes.annees)`);
  if (r.groupe) return rien(GROUPE);
  const deux = (/** @type {number} */ reduit, /** @type {number} */ normal, /** @type {string[]} */ doutes = []) => { poser('C1-15', reduit, [B370], doutes); poser('C1-normal', normal, [B370], doutes); };
  if (benefice === 0) deux(0, 0);
  else if (etabli) deux(0, 0, [`bénéfice nul établi par la borne haute du résultat fiscal (${borne.borne} €), résultat exact à prouver${borne.appui ? ` ; ${borne.appui}` : ''}`]);
  else if (benefice === null) { const t = `reprise de la case ${B370}, sans montant${y && y.raison ? ` : ${y.raison}` : ''}${r.regime ? '' : ` ; conditions du taux réduit à prouver : ${r.manquent.join(' ; ')}`}`; vide('C1-15', t); vide('C1-normal', t); }
  else if (r.regime === 'normal') deux(0, benefice, r.groupeLu ? [] : [SANS_GROUPE]);
  else {
    const p = duree ? plafondReduit(duree) : null;
    const t = r.regime === null ? `conditions du taux réduit à prouver (CGI art. 219 I-b) : ${r.manquent.join(' ; ')}` : !duree ? 'durée de l\'exercice non lue : plafond du taux réduit non calculé' : p === null ? 'exercice de plus de 12 mois : non géré (BOI-IS-LIQ-20-20 § 60)' : null;
    if (t !== null || p === null) { vide('C1-15', String(t)); vide('C1-normal', String(t)); } else deux(Math.min(benefice, p), Math.max(0, benefice - p));
  }
  if (benefice !== null) { const m = montantsImpot(benefice, r, duree); return { cases: out, refus: null, montants: m.montants, partiel: null, raison: m.raison }; }
  return { cases: out, refus: null, montants: null, partiel: etabli || resultatComptable === null ? null : partielDe(cases, resultatComptable, global, r, duree), raison: null };
}

/**
 * Impôt sur ce qui est lu quand 2033-B 370 n'a pas de montant : objet à part, jamais une case, un total ni une écriture. Point de départ :
 * résultat comptable brut du journal (les cases 310, 312 et 314 restent sans montant tant qu'un de leurs comptes est à prouver), l'impôt
 * comptabilisé (695) compris, puisque la case 324 le réintègre et que la case 350 déduit un produit d'impôt (699).
 * @param {Record<string, any>} cases @param {number} comptable @param {string[]} global @param {ReturnType<typeof regimeDe>} r @param {Duree | null} duree
 */
function partielDe(cases, comptable, global, r, duree) {
  const val = (/** @type {string} */ id) => (cases[id] && Number.isInteger(cases[id].appli) ? /** @type {number} */ (cases[id].appli) : null);
  const REINT = RF352.plus.filter((id) => id !== '2033-B|312'), DEDUC = RF352.moins.filter((id) => id !== '2033-B|314');
  const s = (/** @type {string[]} */ l) => l.reduce((t, id) => t + (val(id) || 0), 0), sans = (/** @type {string[]} */ l) => l.filter((id) => val(id) === null);
  const avant = comptable + s(REINT) - s(DEDUC), anterieurs = val(B360);
  const resultat = avant > 0 && anterieurs !== null ? reporterDeficits(anterieurs, avant).imposable : avant;
  const manquent = { reintegrations: sans(REINT), deductions: sans(DEDUC), deficits_anterieurs: anterieurs === null ? [B360] : [] };
  const m = resultat > 0 ? montantsImpot(resultat, r, duree) : { montants: null, raison: avant > 0 ? 'bénéfice lu absorbé par les déficits antérieurs ; impôt non établi' : 'aucun bénéfice sur ce qui est lu ; impôt non établi' };
  return { statut: 'a-prouver', phrase: PHRASE_PARTIEL, resultat_comptable: comptable, depart: 'résultat brut du journal, comptes à prouver compris', resultat, unite: 'euros', manquent, causes: [...global], montants: m.montants,
    raison: m.raison || `peut monter ou baisser : ${manquent.reintegrations.length} réintégration(s) et ${manquent.deductions.length} déduction(s) sans montant${anterieurs === null ? ' ; déficits antérieurs non lus : impôt avant déficits, peut-être trop haut' : ''}${val('2033-B|324') === null ? ' ; case 324 sans montant : un impôt déjà comptabilisé (695) n\'est pas remis' : ''}` };
}
