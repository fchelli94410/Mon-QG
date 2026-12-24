// Lot A77lg (24/12/2026, étape 77) : lettrage provisoire des comptes 467 des plateformes qui paient séjour par séjour (Airbnb, Abritel).
// Règle : config/decisions-compta.json › lmnp-lettrage-plateformes. Fonction pure, montants en centimes.
//  - un groupe se forme par les documents (versement imprimé, crédit ou reçu qui le paie), jamais parce qu'une somme tombe juste ;
//  - lettre posée si le paiement est établi (même preuve que les lignes du journal), si toutes les lignes sont au journal sur ce compte et si
//    leur somme est nulle ; sinon la ligne reste sans lettre, avec sa raison ;
//  - exercice en brouillon : lettre provisoire, sans date, refaite à chaque calcul ; rien n'est relu du calcul d'avant ;
//  - rangé à côté du journal, par la source de chaque ligne : aucune écriture, aucun solde, aucun statut ne change ;
//  - Booking, gérants, conciergerie : pas encore lettrés, dit.
// Cas : docs/lancements/LOT-A77lg.json.
import { VERSION_ABRITEL } from '../faits/abritel.js';
import { VERSION_AIRBNB } from '../faits/airbnb.js';
import { motifDe } from './journal-plateformes.js';
import { BANQUE_INCOMPLETE } from './somme-due-plateformes.js';
import { groupesAbritel } from './versements-abritel-booking.js';
import { groupesAirbnb } from './versements-airbnb.js';

export const VERSION_LETTRAGE = 'lettrage-lmnp-1';
/** réserves du journal qui empêchent de juger un paiement */
const BANQUE_NON_SURE = [...BANQUE_INCOMPLETE, 'classement-en-double'];
const LETTRABLES = /** @type {Record<string, string>} */ ({ airbnb: VERSION_AIRBNB, abritel: VERSION_ABRITEL });
const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);
const NOTE = 'exercice en brouillon : lettres refaites à chaque calcul, sans date ; lettre définitive et date posées à la validation';
const PAS_ENCORE = 'pas encore lettré', SANS_VERSEMENT = 'aucun versement imprimé en face';

/** lettre de rang i : AA à ZZ, puis AAA… @param {number} i */
export function lettreDe(i) {
  let taille = 2, reste = i;
  while (reste >= 26 ** taille) { reste -= 26 ** taille; taille += 1; }
  let mot = '';
  for (let k = 0; k < taille; k++) { mot = String.fromCharCode(65 + (reste % 26)) + mot; reste = Math.floor(reste / 26); }
  return mot;
}

/** groupes d'une plateforme, ou pourquoi il n'y en a pas @param {string} id @param {any} e @returns {{ raison: string | null, groupes: any[] }} */
function groupesDe(id, e) {
  const non = (/** @type {string} */ raison) => ({ raison, groupes: [] }), jeu = (e.jeux || {})[id];
  if (!Object.hasOwn(LETTRABLES, id)) return non(PAS_ENCORE);
  if (!jeu) return non('aucun document lu');
  if (!jeu.valeur || !Array.isArray(jeu.valeur.lignes) || !Array.isArray(jeu.valeur.a_prouver)) return non('export illisible');
  if (jeu.valeur.version_code !== LETTRABLES[id]) return non('export lu par une autre version du lecteur');
  if (!Array.isArray(e.journal.raisons) || !Array.isArray(e.classement) || !Array.isArray(e.banque) || e.journal.raisons.some((/** @type {any} */ r) => BANQUE_NON_SURE.includes(r.code))) return non('banque de l\'exercice incomplète ou non contrôlée');
  const commun = { an: e.an, jeu, classement: e.classement, banque: e.banque, motif: motifDe(id) };
  return id === 'airbnb' ? groupesAirbnb({ ...commun, principal: e.airbnbPrincipal, autres: e.airbnbAutres, paypal: e.paypal }) : groupesAbritel(commun);
}

/** lettrage d'un compte @param {string} compte @param {string[]} familles @param {any} e */
function duCompte(compte, familles, e) {
  const { an, journal } = e;
  /** @type {{ source: string, montant: number, repere: string }[]} */
  const lignes = journal.ecritures.flatMap((/** @type {any} */ x) => x.lignes.filter((/** @type {any} */ y) => y.compte === compte).map((/** @type {any} */ y) => ({ source: String(x.source), montant: y.debit - y.credit, repere: `${x.date}|${y.debit - y.credit}|${x.piece}`, ouverture: x.origine === 'ouverture' })));
  const parSource = new Map();
  for (const l of lignes) parSource.set(l.source, [...(parSource.get(l.source) || []), l]);
  const toutes = familles.map((id) => ({ id, ...groupesDe(id, e) })), raisons = new Map();
  const dire = (/** @type {string[]} */ sources, /** @type {string} */ raison) => { for (const s of sources) if (!raisons.has(s)) raisons.set(s, raison); };
  const prets = [], proprietaires = new Map();
  for (const g of toutes.flatMap((t) => t.groupes)) {
    const manque = /** @type {string[]} */ ([]), trouver = (/** @type {string[]} */ cles, /** @type {string} */ quoi) => { const l = cles.filter((k) => parSource.has(k)); if (l.length !== 1) manque.push(l.length ? 'ligne du versement écrite deux fois' : quoi); return l; };
    const loyers = g.lignes.flatMap((/** @type {string} */ c) => trouver([`plateforme|${an}|${c}`, `autre-profil|${an}|${c}`], 'ligne du versement absente du journal sur ce compte'));
    const paiements = [...g.credits.flatMap((/** @type {string} */ c) => trouver([c.replace(/#\d+$/, '')], 'paiement absent du journal sur ce compte')), ...g.recus.flatMap((/** @type {string} */ r) => trouver([`plateforme-paypal|${an}|${r}`], 'paiement absent du journal sur ce compte'))];
    const sources = [...loyers, ...paiements], siennes = sources.flatMap((s) => parSource.get(s));
    const raison = g.raison || manque[0] || (new Set(sources).size !== sources.length || siennes.length !== sources.length ? 'ligne en double au journal' : !loyers.length || !paiements.length ? 'versement ou paiement sans ligne au journal' : siennes.reduce((t, l) => t + l.montant, 0) !== 0 ? 'somme du versement et de son paiement différente de zéro' : null);
    const groupe = { date: g.date, sources, raison, ordre: siennes.map((l) => l.repere).sort(parTexte).join(' ') };
    prets.push(groupe);
    // un versement non payé ne prend que ses propres lignes : le crédit qu'il touche peut en payer un autre
    for (const s of new Set(g.raison ? loyers : sources)) proprietaires.set(s, (proprietaires.get(s) || 0) + 1);
  }
  for (const g of prets) if (!g.raison && g.sources.some((s) => proprietaires.get(s) !== 1)) g.raison = 'ligne prise par deux groupes';
  const bons = prets.filter((g) => !g.raison).sort((a, b) => parTexte(String(a.date), String(b.date)) || parTexte(a.ordre, b.ordre) || parTexte(a.sources.join(), b.sources.join()));
  const lettrees = new Set(bons.flatMap((g) => g.sources));
  for (const g of prets) if (g.raison) dire(g.sources, g.raison);
  const general = [...new Set(toutes.map((t) => t.raison).filter((r) => r !== null))].sort(parTexte).join(' ; ');
  /** @type {Map<string, { raison: string, lignes: number, montant: number }>} */ const restes = new Map();
  for (const l of /** @type {any[]} */ (lignes)) {
    if (lettrees.has(l.source)) continue;
    const raison = l.ouverture ? 'à-nouveau : pas relié à un versement de l\'exercice' : raisons.get(l.source) || general || SANS_VERSEMENT, r = restes.get(raison) || { raison, lignes: 0, montant: 0 };
    r.lignes += 1; r.montant += l.montant; restes.set(raison, r);
  }
  const sans = [...restes.values()].sort((a, b) => parTexte(a.raison, b.raison)), montant = sans.reduce((t, x) => t + x.montant, 0), solde = journal.balance[compte] ? journal.balance[compte].solde : 0;
  if (montant !== solde) throw new Error('lignes sans lettre différentes du solde');
  return { compte, familles, raisons: toutes.filter((t) => t.raison).map((t) => ({ famille: t.id, raison: t.raison })), groupes: bons.map((g, i) => ({ lettre: lettreDe(i), date_versement: g.date, sources: g.sources })), sans_lettre: { lignes: sans.reduce((t, x) => t + x.lignes, 0), montant, raisons: sans } };
}

/**
 * Groupes lettrés de chaque compte d'intermédiaire mouvementé, et ses lignes sans lettre ; jamais une exception.
 * @param {{ an: number, journal: any, comptes: Record<string, string> | null | undefined, jeux: Record<string, { cle: string, valeur: any } | null>, airbnbPrincipal: [string, any][] | null, airbnbAutres: [string, any][][] | null, paypal: any, classement: any[], banque: any[] }} e
 *   journal : résultat de journalLmnp ; comptes : famille → compte 467 ; les autres champs : mêmes entrées que journal-plateformes.js › ecrituresPlateformes
 * @returns {{ version: string, statut: 'provisoire', note: string, erreur?: string, comptes: any[] }}
 */
export function lettrageLmnp(e) {
  const tete = /** @type {const} */ ({ version: VERSION_LETTRAGE, statut: 'provisoire', note: NOTE });
  try {
    const par = new Map();
    for (const [famille, compte] of Object.entries(e.comptes || {}).sort(([a], [b]) => parTexte(a, b))) par.set(String(compte), [...(par.get(String(compte)) || []), famille]);
    const mouvementes = new Set(e.journal.ecritures.flatMap((/** @type {any} */ x) => x.lignes.map((/** @type {any} */ y) => String(y.compte))));
    return { ...tete, comptes: [...par].filter(([c]) => mouvementes.has(c)).sort(([a], [b]) => parTexte(a, b)).map(([compte, familles]) => {
      try { return duCompte(compte, familles, e); } catch { return { compte, familles, raisons: familles.map((/** @type {string} */ famille) => ({ famille, raison: 'calcul impossible' })), groupes: [], sans_lettre: null }; }
    }) };
  } catch { return { ...tete, erreur: 'calcul impossible', comptes: [] }; }
}
