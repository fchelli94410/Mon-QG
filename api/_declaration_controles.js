// Contrôles après la saisie sur impots.gouv (06/12/2026, exigences P7 et FC3 ; docs/SPECIFICATIONS-COMPTA.md RL17 et FCR6).
// P7  : les déficits LMNP des années passées, préremplis ou tapés en 2042 C PRO (cases 5GA à 5GJ), sont comparés année par année
//       à ceux du registre de Mon QG (onglet Reports, fiscal.deficitsParAn.debut). Un préremplissage faux est signalé, case par case.
// FC3 : les montants relus sur impots.gouv après la saisie (recopiés par Franck, ou lus dans le PDF de la déclaration) sont comparés,
//       case par case, à la feuille de contrôle (api/_feuille.js). Un écart de saisie est signalé avec sa case et son formulaire.
// Règles pures, sans réseau (tests/declaration-controles.test.js). Rien n'est corrigé tout seul : Mon QG signale, Franck corrige.
import { lireMontantFr } from './_commun.js';

const fr = (n) => Math.round(n).toLocaleString('fr-FR').replace(/ /g, ' ');

// Cases 5GA à 5GJ : déficits de location meublée non professionnelle des 10 années précédentes, de la plus ancienne (5GA = N-10)
// à la plus récente (5GJ = N-1). Source : 2042 C PRO des revenus 2025 (impots.gouv, brochure IR 2026, formulaire n° 11222*28,
// page « Revenus des locations meublées non professionnelles ») : 5GA = 2015 … 5GJ = 2024 ; impots.gouv « Location meublée » :
// ces déficits ne s'imputent que sur les revenus de la même activité des dix années suivantes. À revérifier sur la 2042 C PRO
// des revenus 2026 dès sa parution (avril 2027). Le préremplissage par l'administration est à vérifier lui aussi (P7).
const LETTRES = 'ABCDEFGHIJ';
/** @param {number} revenus année des revenus déclarés @returns {Record<string, number>} case → année d'origine du déficit */
export function casesDeficitsLMNP(revenus) {
  return Object.fromEntries([...LETTRES].map((l, i) => [`5G${l}`, revenus - 10 + i]));
}
// Déficits BIC « autres que locations meublées » (même formulaire, revenus 2025 : 5RN = 2019 … 5RW = 2024). Mon QG ne gère aucune
// autre activité BIC : une valeur ici est sans doute un déficit LMNP écrit deux fois (cas de la déclaration des revenus 2024).
const CASES_BIC_AUTRES = ['5RN', '5RO', '5RP', '5RQ', '5RR', '5RW'];

const nombre = (v) => {
  if (v === true) return 1; // case cochée = 1, comme la feuille (api/_signature.js › feuillePerso)
  if (v === false || v == null || v === '') return 0;
  const l = lireMontantFr(v);
  return l.erreur ? null : Number(l.n);
};

/**
 * P7 : déficits LMNP déclarés (préremplis) comparés au registre de Mon QG.
 * @param {{ revenus: number, registre: { an: number|null, montant: number }[], declare: Record<string, any> }} o
 *   registre en euros (déficits restant au début de l'année des revenus, par année d'origine) ; declare = cases de la 2042 C PRO
 */
export function verifierDeficitsPreremplis({ revenus, registre, declare }) {
  const cases = casesDeficitsLMNP(revenus), d = declare || {};
  const attendu = (an) => Math.round((registre || []).filter((x) => x.an === an).reduce((s, x) => s + (Number(x.montant) || 0), 0));
  const lignes = Object.entries(cases).map(([c, an]) => {
    const lu = nombre(d[c]), mq = attendu(an);
    return { case: c, an, monQG: mq, declare: lu, ok: lu !== null && Math.round(lu) === mq };
  }).filter((x) => x.monQG !== 0 || x.declare !== 0);
  const ecarts = lignes.filter((x) => !x.ok).map((x) => (x.declare === null
    ? `Case ${x.case} (déficit de ${x.an}) : montant illisible (« ${d[x.case]} »), à relire sur impots.gouv.`
    : `Case ${x.case} (déficit de ${x.an}) : impots.gouv dit ${fr(x.declare)} €, Mon QG ${fr(x.monQG)} € (écart ${fr(x.declare - x.monQG)} €). Corriger la case avant de signer, ou le registre (onglet Reports) si c'est lui qui est faux.`));
  const points = [];
  const sansAnnee = (registre || []).filter((x) => x.an == null && x.montant);
  if (sansAnnee.length) points.push(`${sansAnnee.length} déficit(s) du registre sans année d'origine : impossible de savoir dans quelle case 5GA à 5GJ ils doivent être. Écrire l'année dans l'onglet Reports.`);
  const perdus = (registre || []).filter((x) => x.an != null && x.an < revenus - 10 && x.montant);
  for (const x of perdus) points.push(`Déficit de ${x.an} (${fr(x.montant)} €) : plus de dix ans, il ne doit plus figurer sur la déclaration des revenus ${revenus}.`);
  for (const c of CASES_BIC_AUTRES) {
    const v = nombre(d[c]);
    if (v) points.push(`Case ${c} remplie (${fr(v)} €) : déficit BIC hors location meublée, alors que Mon QG n'en connaît aucun. Un déficit LMNP écrit deux fois ? À faire vérifier.`);
  }
  const controles = [...lignes.map((x) => ({ nom: `2042 C PRO ${x.case} : déficit LMNP de ${x.an} préremplis = registre`, ok: x.ok })),
    ...(sansAnnee.length ? [{ nom: '2042 C PRO 5GA à 5GJ : année de chaque déficit du registre connue', ok: false }] : [])];
  return { revenus, cases, lignes, ecarts, points, controles, ok: ecarts.length === 0 && sansAnnee.length === 0 };
}

// --- FC3 : ce qui a été saisi sur impots.gouv, comparé à la feuille de contrôle ---
const cle = (s) => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
/**
 * @param {{ lignes: { n: number, formulaire: string, case: string, clair?: string, montant: number|null }[], totaux?: { nom: string, montant: number|null }[] }} feuille
 * @param {{ cases?: Record<string, any>, totaux?: Record<string, any> }} saisis montants relus sur impots.gouv. Clé d'une case : « 5NA »,
 *   ou « 2033-B 310 » quand le même numéro existe sur deux formulaires ; clé d'un total : son nom dans la feuille.
 */
export function comparerSaisie(feuille, saisis = {}) {
  const sc = saisis.cases || {}, st = saisis.totaux || {};
  const parCle = new Map(Object.entries(sc).map(([k, v]) => [cle(k), v]));
  const nbParCase = new Map();
  for (const l of feuille.lignes) nbParCase.set(cle(l.case), (nbParCase.get(cle(l.case)) || 0) + 1);
  const utilisees = new Set();
  const lignes = feuille.lignes.filter((l) => l.montant != null).map((l) => {
    const complete = cle(`${l.formulaire}${l.case}`), seule = cle(l.case);
    const k = parCle.has(complete) ? complete : nbParCase.get(seule) === 1 && parCle.has(seule) ? seule : null;
    if (k) utilisees.add(k);
    const lu = k ? nombre(parCle.get(k)) : undefined;
    const statut = lu === undefined ? 'non relue' : lu === null ? 'illisible' : Math.round(lu) === l.montant ? 'ok' : 'écart';
    return { n: l.n, formulaire: l.formulaire, case: l.case, clair: l.clair || '', monQG: /** @type {number} */ (l.montant), saisi: lu ?? null, statut };
  });
  const enTrop = [...parCle.entries()].filter(([k, v]) => !utilisees.has(k) && nombre(v)).map(([k, v]) => ({ case: k, saisi: nombre(v) }));
  const totaux = (feuille.totaux || []).filter((t) => t.montant != null && st[t.nom] !== undefined).map((t) => {
    const lu = nombre(st[t.nom]), m = /** @type {number} */ (t.montant);
    const ecart = lu === null ? null : Math.round(lu) - m;
    // FCR6 : ligne probable = une case relue en écart, sinon une case dont le montant vaut l'écart (case oubliée ou en trop)
    const probables = ecart ? [...lignes.filter((x) => x.statut === 'écart'), ...lignes.filter((x) => x.statut !== 'écart' && Math.abs(x.monQG) === Math.abs(ecart))].slice(0, 3) : [];
    return { nom: t.nom, monQG: m, saisi: lu, ecart, ok: ecart === 0, probables: probables.map((x) => `${x.formulaire} ${x.case}`) };
  });
  const ecarts = [
    ...lignes.filter((x) => x.statut === 'écart').map((x) => `${x.formulaire} case ${x.case} (${x.clair}) : saisi ${fr(/** @type {number} */ (x.saisi))} €, feuille ${fr(x.monQG)} € (écart ${fr(/** @type {number} */ (x.saisi) - x.monQG)} €).`),
    ...lignes.filter((x) => x.statut === 'illisible').map((x) => `${x.formulaire} case ${x.case} : montant relu illisible.`),
    ...enTrop.map((x) => `Case ${x.case} saisie (${fr(/** @type {number} */ (x.saisi))} €) mais absente de la feuille : case en trop ?`),
    ...totaux.filter((t) => !t.ok).map((t) => `${t.nom} : impots.gouv ${t.saisi === null ? 'illisible' : fr(t.saisi) + ' €'}, feuille ${fr(t.monQG)} €${t.probables.length ? ` ; ligne probable : ${t.probables.join(', ')}` : ''}.`)
  ];
  const nonRelues = lignes.filter((x) => x.statut === 'non relue').length;
  return { lignes, totaux, enTrop, ecarts, nonRelues, ok: ecarts.length === 0, complet: ecarts.length === 0 && nonRelues === 0 };
}

/**
 * Cases lues dans le texte du PDF de la déclaration (accusé de réception ou déclaration imprimée depuis impots.gouv) : pour chaque
 * case attendue, le premier montant écrit juste après son numéro. Lecture mécanique, sans IA ; une case absente est rendue à part
 * (à recopier à la main). Format des PDF d'impots.gouv à confirmer sur la déclaration des revenus 2026 (mai 2027).
 * @param {string} texte @param {string[]} codes numéros de case attendus (ceux de la feuille)
 */
export function casesDuTexte(texte, codes) {
  const t = String(texte || '').replace(/[  ]/g, ' ');
  const cases = {}, nonTrouvees = [];
  for (const c of [...new Set(codes)]) {
    const re = new RegExp(`(?:^|[^0-9A-Z])${c.replace(/[^0-9A-Z]/gi, '')}(?![0-9A-Z])[^0-9\\n-]{0,40}(-?(?:\\d{1,3}(?: \\d{3})+|\\d+)(?:,\\d+)?)(?!\\d)`, 'i');
    const m = re.exec(t);
    if (m) cases[c] = Math.round(Number(m[1].replace(/ /g, '').replace(',', '.'))); else nonTrouvees.push(c);
  }
  return { cases, nonTrouvees };
}
