// Contrôles après la saisie sur impots.gouv (06/12/2026, exigences P7 et FC3 ; docs/SPECIFICATIONS-COMPTA.md RL17 et FCR6).
// P7  : les déficits LMNP des années passées, préremplis ou tapés en 2042 C PRO (cases 5GA à 5GJ), sont comparés année par année
//       à ceux du registre de Mon QG (onglet Reports, fiscal.deficitsParAn.debut). Un préremplissage faux est signalé, case par case.
// FC3 : les montants relus sur impots.gouv après la saisie (recopiés par Franck, ou lus dans le PDF de la déclaration) sont comparés,
//       case par case, à la feuille de contrôle (api/_feuille.js). Un écart de saisie est signalé avec sa case et son formulaire.
// Règles sans réseau (tests/declaration-controles.test.js) ; la correspondance case → année vient de config/fiscalite.json. Rien n'est corrigé tout seul : Mon QG signale, Franck corrige.
import { lireMontantFr } from './_commun.js';
import { FISCALITE } from './_config.js';
import { ansEnMots, ansReportLmnp } from './_fiscalite.js';

const fr = (n) => Math.round(n).toLocaleString('fr-FR').replace(/ /g, ' ');

// Cases 5GA à 5GJ : déficits de location meublée non professionnelle des 10 années précédentes, de la plus ancienne (5GA = N-10)
// à la plus récente (5GJ = N-1). Source : 2042 C PRO des revenus 2025 (impots.gouv, brochure IR 2026, formulaire n° 11222*28,
// page « Revenus des locations meublées non professionnelles ») : 5GA = 2015 … 5GJ = 2024 ; impots.gouv « Location meublée » :
// ces déficits ne s'imputent que sur les revenus de la même activité des dix années suivantes. À revérifier sur la 2042 C PRO
// des revenus 2026 dès sa parution (avril 2027). Le préremplissage par l'administration est à vérifier lui aussi (P7).
// 08/12 (n° 5, notice) : la règle est lue dans config/fiscalite.json › casesDeficitsLMNP (source, années confirmées) : la veille
// (api/_veille.js) la signale « pas confirmée pour les revenus N » tant que la notice de l'année n'a pas été relue.
/** @param {any} r règle casesDeficitsLMNP @returns {string[]} cases de la plus ancienne à la plus récente */
function casesDeLaRegle(r) {
  const m = /^(\d[A-Z])([A-Z])$/.exec(String(r && r.premiere || '')), n = /^(\d[A-Z])([A-Z])$/.exec(String(r && r.derniere || ''));
  if (!m || !n || m[1] !== n[1] || !(Number(r.ecart) > 0)) throw new Error('config/fiscalite.json › casesDeficitsLMNP illisible (premiere, derniere, ecart)');
  const out = [];
  for (let c = m[2].charCodeAt(0); c <= n[2].charCodeAt(0); c++) out.push(`${m[1]}${String.fromCharCode(c)}`);
  if (out.length !== Number(r.ecart)) throw new Error(`config/fiscalite.json › casesDeficitsLMNP : ${out.length} cases pour ${r.ecart} années`);
  return out;
}
/** @param {number} revenus année des revenus déclarés @param {any} [regle] (tests) @returns {Record<string, number>} case → année d'origine du déficit */
export function casesDeficitsLMNP(revenus, regle = /** @type {any} */ (FISCALITE).casesDeficitsLMNP) {
  const cases = casesDeLaRegle(regle);
  return Object.fromEntries(cases.map((k, i) => [k, revenus - Number(regle.ecart) + i]));
}
/** Vrai si la clé (« 5GF », « 2042 C PRO 5GF », « 5gf ») est une case de déficit LMNP de la règle (relue chaque appel). */
export const estCaseDeficit = (k) => { const c = cle(k).replace(/^2042CPRO/, ''); return Object.hasOwn(casesDeficitsLMNP(2000), c); };
// Déficits BIC « autres que locations meublées » (même formulaire, revenus 2025 : 5RN = 2019 … 5RW = 2024). Mon QG ne gère aucune
// autre activité BIC : une valeur ici est sans doute un déficit LMNP écrit deux fois (cas de la déclaration des revenus 2024).
export const CASES_BIC_AUTRES = ['5RN', '5RO', '5RP', '5RQ', '5RR', '5RW'];

// Cases de la 2042 C PRO que Mon QG ne gère pas (06/12) : location meublée du déclarant 2 et des personnes à charge au réel
// (5OA, 5PA bénéfice ; 5OY, 5PY déficit) et micro-BIC (recettes 5NG, 5NH, 5NI, 5OG, 5OH, 5OI, 5PG, 5PH, 5PI), d'après la
// 2042 C PRO des revenus 2025. Franck déclare seul, au réel : une valeur ici est montrée « à vérifier à la main ».
export const CASES_NON_GEREES = ['5OA', '5PA', '5OY', '5PY', '5NG', '5NH', '5NI', '5OG', '5OH', '5OI', '5PG', '5PH', '5PI'];
const FORMULAIRE_DEFICITS = '2042 C PRO';
/** Clé normalisée d'une case : « 2042 C PRO 5GF », « 5gf » et « 5GF » ne font qu'un pour la lecture des cases. */
export const cle = (s) => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
/** Valeur d'une case dans un objet dont les clés sont « 5GF » ou « 2042 C PRO 5GF » (forme envoyée par l'écran). */
export function valeurCase(d, code, formulaire = FORMULAIRE_DEFICITS) {
  const voulues = new Set([cle(code), cle(`${formulaire} ${code}`)]);
  const k = Object.keys(d || {}).find((x) => voulues.has(cle(x)));
  return k === undefined ? undefined : d[k];
}
/** Vrai si l'objet contient au moins une case de déficit LMNP (5GA à 5GJ), quelle que soit l'écriture de la clé. */
export const aDesDeficits = (d) => Object.keys(d || {}).some((k) => estCaseDeficit(k));

const nombre = (v) => {
  if (v === true) return 1; // case cochée = 1, comme la feuille (api/_signature.js › feuillePerso)
  if (v === false || v == null || v === '') return 0;
  const l = lireMontantFr(v);
  return l.erreur ? null : Number(l.n);
};

/**
 * P7 : déficits LMNP déclarés (préremplis) comparés au registre de Mon QG.
 * @param {{ revenus: number, registre: { an: number|null, montant: number }[] | null | undefined, declare: Record<string, any> }} o
 *   registre en euros (déficits restant au début de l'année des revenus, par année d'origine) ; declare = cases de la 2042 C PRO
 */
export function verifierDeficitsPreremplis({ revenus, registre, declare }) {
  if (!Array.isArray(registre)) {
    return { revenus, cases: casesDeficitsLMNP(revenus), lignes: [], ecarts: [], ok: null, controles: [],
      points: ['Registre des déficits (onglet Reports) non lu : cases 5GA à 5GJ non vérifiées.'] };
  }
  const cases = casesDeficitsLMNP(revenus), d = declare || {};
  const attendu = (an) => Math.round((registre || []).filter((x) => x.an === an).reduce((s, x) => s + (Number(x.montant) || 0), 0));
  const lignes = Object.entries(cases).map(([c, an]) => {
    const lu = nombre(valeurCase(d, c)), mq = attendu(an);
    return { case: c, an, monQG: mq, declare: lu, ok: lu !== null && Math.round(lu) === mq };
  }).filter((x) => x.monQG !== 0 || x.declare !== 0);
  const ecarts = lignes.filter((x) => !x.ok).map((x) => (x.declare === null
    ? `Case ${x.case} (déficit de ${x.an}) : montant illisible (« ${valeurCase(d, x.case)} »), à relire sur impots.gouv.`
    : `Case ${x.case} (déficit de ${x.an}) : impots.gouv dit ${fr(x.declare)} €, Mon QG ${fr(x.monQG)} € (écart ${fr(x.declare - x.monQG)} €). Corriger la case avant de signer, ou le registre (onglet Reports) si c'est lui qui est faux.`));
  const points = [];
  const sansAnnee = (registre || []).filter((x) => x.an == null && x.montant);
  if (sansAnnee.length) points.push(`${sansAnnee.length} déficit(s) du registre sans année d'origine : impossible de savoir dans quelle case 5GA à 5GJ ils doivent être. Écrire l'année dans l'onglet Reports.`);
  const perdus = (registre || []).filter((x) => x.an != null && x.an < revenus - ansReportLmnp() && x.montant);
  for (const x of perdus) points.push(`Déficit de ${x.an} (${fr(x.montant)} €) : plus de ${ansEnMots(ansReportLmnp())}, il ne doit plus figurer sur la déclaration des revenus ${revenus}.`);
  for (const c of CASES_BIC_AUTRES) {
    const v = nombre(valeurCase(d, c));
    if (v) points.push(`Case ${c} remplie (${fr(v)} €) : déficit BIC hors location meublée, alors que Mon QG n'en connaît aucun. Un déficit LMNP écrit deux fois ? À faire vérifier.`);
  }
  for (const c of CASES_NON_GEREES) {
    const v = nombre(valeurCase(d, c));
    if (v) points.push(`Case ${c} remplie (${fr(v)} €) : non gérée par Mon QG (déclarant 2, personne à charge ou micro-BIC). À vérifier à la main.`);
  }
  const controles = [...lignes.map((x) => ({ nom: `2042 C PRO ${x.case} : déficit LMNP de ${x.an} préremplis = registre`, ok: x.ok })),
    ...(sansAnnee.length ? [{ nom: '2042 C PRO 5GA à 5GJ : année de chaque déficit du registre connue', ok: false }] : [])];
  return { revenus, cases, lignes, ecarts, points, controles, ok: ecarts.length === 0 && sansAnnee.length === 0 };
}

// --- FC3 : ce qui a été saisi sur impots.gouv, comparé à la feuille de contrôle ---
/**
 * @param {{ lignes: { n: number, formulaire: string, case: string, clair?: string, montant: number|null }[], totaux?: { nom: string, montant: number|null }[] }} feuille
 * @param {{ cases?: Record<string, any>, totaux?: Record<string, any> }} saisis montants relus sur impots.gouv. Clé d'une case : « 5NA »,
 *   ou « 2033-B 310 » quand le même numéro existe sur deux formulaires ; clé d'un total : son nom dans la feuille.
 */
export function comparerSaisie(feuille, saisis = {}) {
  const sc = saisis.cases || {}, st = saisis.totaux || {};
  const parCle = new Map(Object.entries(sc).map(([k, v]) => [cle(k), v])), nomDe = new Map(Object.keys(sc).map((k) => [cle(k), k]));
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
  // les déficits 5GA à 5GJ hors feuille sont contrôlés par P7 (verifierDeficitsPreremplis), pas « en trop »
  const enTrop = [...parCle.entries()].filter(([k, v]) => !utilisees.has(k) && nombre(v) && !estCaseDeficit(k)).map(([k, v]) => ({ case: nomDe.get(k) || k, saisi: nombre(v) }));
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
  // rien de relu (ex. PDF où aucune case n'a été trouvée) : « non relu », jamais « aucun écart »
  const rienRelu = nonRelues === lignes.length && !totaux.length && !enTrop.length;
  const etat = rienRelu ? 'non relu' : ecarts.length ? 'écarts' : nonRelues ? 'relu en partie' : 'complet';
  return { lignes, totaux, enTrop, ecarts, nonRelues, rienRelu, etat, ok: ecarts.length === 0 && !rienRelu, complet: etat === 'complet' };
}

/**
 * Cases lues dans le texte du PDF de la déclaration (accusé de réception ou déclaration imprimée depuis impots.gouv) : pour chaque
 * case attendue, le premier montant écrit juste après son numéro. Lecture mécanique, sans IA ; une case absente est rendue à part
 * (à recopier à la main). Format des PDF d'impots.gouv à confirmer sur la déclaration des revenus 2026 (mai 2027).
 * @param {string} texte @param {string[]} codes numéros de case attendus (ceux de la feuille)
 */
export function casesDuTexte(texte, codes, coches = []) {
  const t = String(texte || '').replace(/[  ]/g, ' ').replace(/\r\n?/g, '\n'); // D143 (relecture) : fins de ligne Windows
  const cases = {}, nonTrouvees = [];
  const NB = '-?(?:\\d{1,3}(?: \\d{3})+|\\d{1,9})(?:,\\d+)?(?!\\d)'; // D143 (relecture) : jamais un SIREN/SIRET (10 chiffres et plus)
  for (const c of [...new Set(codes)]) {
    const code = c.replace(/[^0-9A-Z]/gi, '');
    // D143 (14/12, point 28, FC3) : récapitulatif de télédéclaration impots.gouv, une case par ligne « 1GB Libellé - Déclarant 1 : 27655 »
    // (le libellé contient un tiret et un chiffre). Une ligne qui commence par la case décide seule : un seul « : nombre » en fin de
    // ligne = la valeur ; « : X » seul = case cochée (1, D145) ; sinon (montant ailleurs, deux nombres) non trouvée, jamais une année ou un nombre voisin.
    const debut = new RegExp(`(?:^|\\n)[ \\t]*${code}[ \\t]([^\\n]*)`, 'i').exec(t);
    if (debut) {
      const reste = debut[1], fin = new RegExp(`:[ \\t]*(${NB})[ \\t]*(?:€|euros?)?[ \\t]*$`, 'i').exec(reste);
      const plusieurs = (reste.match(new RegExp(`:[ \\t]*\\d`, 'g')) || []).length > 1;
      // D145 (14/12, point 28) : case à cocher du récapitulatif (« 8UU Case à cocher … : X ») = cochée = 1, comme la feuille
      // seulement pour une case marquée « coche » dans config/efi.json (8UU, DSAE) : un « X » ailleurs reste non trouvé
      const coche = coches.includes(c) && /:[ \t]*X[ \t]*$/.test(reste) && !/:[ \t]*\d/.test(reste);
      if (fin && !plusieurs) cases[c] = Math.round(Number(fin[1].replace(/ /g, '').replace(',', '.'))); else if (coche) cases[c] = 1; else nonTrouvees.push(c);
      continue;
    }
    // Ancienne forme (« Rémunérations 1GB 27 655 ») : « 2DC) » (informations connues de l'administration) n'est pas la case déclarée
    const m = new RegExp(`(?:^|[^0-9A-Z])${code}(?![0-9A-Z)])[^0-9\\n-]{0,40}(${NB})`, 'i').exec(t);
    if (m) cases[c] = Math.round(Number(m[1].replace(/ /g, '').replace(',', '.'))); else nonTrouvees.push(c);
  }
  return { cases, nonTrouvees };
}
