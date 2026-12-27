// Lots A77lg, A77lk et A77lc (24/12/2026, étape 77) : lettrage provisoire des comptes 467 des plateformes (Airbnb, Abritel ; Booking, par facture du mois) et de la conciergerie.
// Règles : config/decisions-compta.json › lmnp-lettrage-plateformes, lmnp-lettrage-booking et lmnp-lettrage-conciergerie. Fonction pure, montants en centimes.
//  - un groupe se forme par les documents (versement imprimé, crédit ou reçu qui le paie), jamais parce qu'une somme tombe juste ;
//  - lettre posée si le paiement est établi (même preuve que les lignes du journal), si toutes les lignes sont au journal sur ce compte et si
//    leur somme est nulle ; sinon la ligne reste sans lettre, avec sa raison ;
//  - exercice en brouillon : lettre provisoire, sans date, refaite à chaque calcul ; rien n'est relu du calcul d'avant ;
//  - rangé à côté du journal, par la source de chaque ligne : aucune écriture, aucun solde ne change ; statut de la ligne de banque : lettrage-statut.js ;
//  - Booking : un séjour compris dans une facture et écrit aussi à part = pas de lettre ; gérants : pas encore lettrés, dit ;
//  - conciergerie : une facture reliée et la ligne de banque qui la règle, lien rendu par journal-conciergerie.js, jamais refait ici.
//  - lot lmnp-attente-en-face-1 : compte d'attente, famille « annulations » : une paire « Opération annulée » rendue par journal-lmnp.js (seule
//    source de la paire) = un groupe ; mêmes gardes (chaque source une fois au journal sur ce compte, dans un seul groupe, somme nulle) ;
//    l'autre ligne en face = l'autre source du groupe (aucun champ par ligne) ; ligne sans lettre : la raison de sa ligne au journal.
// Cas : docs/lancements/LOT-A77lg.json, LOT-A77lk.json, LOT-A77lc.json et LOT-lmnp-attente-en-face-1.json.
import { createRequire } from 'node:module';
import { VERSION_ABRITEL } from '../faits/abritel.js';
import { VERSION_AIRBNB } from '../faits/airbnb.js';
import { versionsMemesMontants } from '../faits/factures.js';
import { JEUX_CONCIERGERIE } from './journal-conciergerie.js';
import { DEVISE, motifDe } from './journal-plateformes.js';
import { BANQUE_INCOMPLETE } from './somme-due-plateformes.js';
import { groupesAbritel, groupesBooking } from './versements-abritel-booking.js';
import { groupesAirbnb } from './versements-airbnb.js';

export const VERSION_LETTRAGE = 'lettrage-lmnp-4';
const req = createRequire(import.meta.url);
/** jeux de factures Booking (réglage de la taxe de séjour) */
const BOOKING = /** @type {string[]} */ (req('../../config/taxe-tva.json').taxeSejour.plateformes.booking.jeux);
const LETTRABLES = /** @type {Record<string, () => string[]>} */ ({ airbnb: () => [VERSION_AIRBNB], abritel: () => [VERSION_ABRITEL], ...Object.fromEntries(BOOKING.map((id) => [id, () => versionsMemesMontants('booking')])) });
const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);
const NOTE = 'exercice en brouillon : lettres refaites à chaque calcul, sans date ; lettre définitive et date posées à la validation';
const PAS_ENCORE = 'pas encore lettré', SANS_VERSEMENT = 'aucun versement imprimé en face', SANS_FACTURE = 'facture à prouver, ou paiement sans facture écrite', BANQUE_NON = 'banque de l\'exercice incomplète ou non contrôlée';

/** lettre de rang i : AA à ZZ, puis AAA… @param {number} i */
export function lettreDe(i) {
  let taille = 2, reste = i;
  while (reste >= 26 ** taille) { reste -= 26 ** taille; taille += 1; }
  let mot = '';
  for (let k = 0; k < taille; k++) { mot = String.fromCharCode(65 + (reste % 26)) + mot; reste = Math.floor(reste / 26); }
  return mot;
}

/** la banque de l'exercice permet-elle de dire qu'un paiement est le seul ? @param {any} e */
const banqueSure = (e) => Array.isArray(e.journal.raisons) && Array.isArray(e.classement) && Array.isArray(e.banque) && !e.journal.raisons.some((/** @type {any} */ r) => BANQUE_INCOMPLETE.includes(r.code));

/** factures réglées de la conciergerie : un groupe par facture @param {string} id @param {any} e @returns {{ raison: string | null, groupes: any[] }} */
function groupesConciergerie(id, e) {
  const f = (Array.isArray(e.conciergerie) ? e.conciergerie : []).find((/** @type {any} */ x) => x && x.famille === id), non = (/** @type {string} */ raison) => ({ raison, groupes: [] });
  if (!f || !Array.isArray(f.reglees)) return non('factures de la conciergerie non lues');
  if (['absente', 'refusee'].includes(f.etat)) return non(f.raisons.join(' ; '));
  if (!banqueSure(e)) return non(BANQUE_NON);
  return { raison: null, groupes: f.reglees.map((/** @type {any} */ x) => ({ date: x.date, lignes: [x.source], credits: [x.ligne], recus: [], raison: null })) };
}

/** famille des paires annulées du compte d'attente */
export const ANNULATIONS = 'annulations';
const SANS_RAISON = 'ligne sans raison au journal : rien de lettré en face';

/** groupes d'une plateforme, ou pourquoi il n'y en a pas @param {string} id @param {any} e @returns {{ raison: string | null, groupes: any[] }} */
function groupesDe(id, e) {
  const non = (/** @type {string} */ raison) => ({ raison, groupes: [] }), jeu = (e.jeux || {})[id];
  if (id === ANNULATIONS) return Array.isArray(e.annulations) ? { raison: null, groupes: e.annulations.map((/** @type {any} */ a) => ({ date: null, paire: Array.isArray(a && a.sources) ? a.sources.map(String) : [], lignes: [], credits: [], recus: [], raison: null })) } : non('paires annulées non fournies');
  if (JEUX_CONCIERGERIE.includes(id)) return groupesConciergerie(id, e);
  if (!Object.hasOwn(LETTRABLES, id)) return non(PAS_ENCORE);
  if (!jeu) return non('aucun document lu');
  if (!jeu.valeur || !Array.isArray(jeu.valeur.lignes) || !Array.isArray(jeu.valeur.a_prouver)) return non('export illisible');
  if (!LETTRABLES[id]().includes(jeu.valeur.version_code)) return non('export lu par une autre version du lecteur');
  if (!banqueSure(e)) return non(BANQUE_NON);
  const commun = { an: e.an, jeu, classement: e.classement, banque: e.banque, motif: motifDe(id) };
  if (BOOKING.includes(id)) {
    if (!Array.isArray(e.versementsBooking)) return non('récapitulatifs de versements non lus');
    const factures = jeu.valeur.lignes.map((/** @type {any} */ l) => ({ doc: String(l.doc), bien: l.bien, periode: l.periode, ventes: (l.montants || {}).ventes, commission: (l.montants || {}).commission }));
    return { raison: null, groupes: groupesBooking({ an: e.an, factures, pieces: e.versementsBooking, devise: DEVISE, classement: e.classement, banque: e.banque, motif: commun.motif, attente: jeu.valeur.a_prouver }) };
  }
  return id === 'airbnb' ? groupesAirbnb({ ...commun, principal: e.airbnbPrincipal, autres: e.airbnbAutres, paypal: e.paypal }) : groupesAbritel(commun);
}

/** lettrage d'un compte @param {string} compte @param {string[]} familles @param {any} e */
function duCompte(compte, familles, e) {
  const { an, journal } = e;
  /** @type {{ source: string, montant: number, repere: string, date: string, ouverture: boolean, raison: string | null }[]} */
  const lignes = journal.ecritures.flatMap((/** @type {any} */ x) => x.lignes.filter((/** @type {any} */ y) => y.compte === compte).map((/** @type {any} */ y) => ({ source: String(x.source), montant: y.debit - y.credit, repere: `${x.date}|${y.debit - y.credit}|${x.piece}`, date: String(x.date), ouverture: x.origine === 'ouverture', raison: typeof y.raison === 'string' && y.raison ? y.raison : null })));
  const annulations = familles.includes(ANNULATIONS);
  const parSource = new Map();
  for (const l of lignes) parSource.set(l.source, [...(parSource.get(l.source) || []), l]);
  const toutes = familles.map((id) => ({ id, ...groupesDe(id, e) })), raisons = new Map();
  const dire = (/** @type {string[]} */ sources, /** @type {string} */ raison) => { for (const s of sources) if (!raisons.has(s)) raisons.set(s, raison); };
  const prets = [], proprietaires = new Map();
  for (const g of toutes.flatMap((t) => t.groupes)) {
    const manque = /** @type {string[]} */ ([]), trouver = (/** @type {string[]} */ cles, /** @type {string} */ quoi) => { const l = cles.filter((k) => parSource.has(k)); if (l.length !== 1) manque.push(l.length ? 'ligne du versement écrite deux fois' : quoi); return l; };
    if (g.paire) { // lot lmnp-attente-en-face-1 : paire annulée, deux lignes entières au compte d'attente
      const sources = g.paire.flatMap((/** @type {string} */ s) => trouver([s], 'autre ligne de l\'annulation absente du journal sur ce compte')), siennes = sources.flatMap((s) => parSource.get(s));
      const raison = manque[0] || (g.paire.length !== 2 ? 'annulation qui n\'est pas une paire' : new Set(sources).size !== sources.length || siennes.length !== sources.length ? 'ligne en double au journal' : siennes.reduce((t, l) => t + l.montant, 0) === 0 ? null : 'somme de l\'annulation différente de zéro');
      prets.push({ date: siennes.map((l) => l.date).sort(parTexte)[0] ?? null, sources, raison, ordre: '' });
      if (!raison) for (const s of new Set(sources)) proprietaires.set(s, (proprietaires.get(s) || 0) + 1);
      continue;
    }
    const loyers = g.lignes.flatMap((/** @type {string} */ c) => trouver([`plateforme|${an}|${c}`, `autre-profil|${an}|${c}`, `conciergerie|${an}|${c}`], 'ligne du versement absente du journal sur ce compte'));
    const paiements = [...g.credits.flatMap((/** @type {string} */ c) => trouver([c.replace(/#\d+$/, '')], 'paiement absent du journal sur ce compte')), ...g.recus.flatMap((/** @type {string} */ r) => trouver([`plateforme-paypal|${an}|${r}`], 'paiement absent du journal sur ce compte'))];
    const sources = [...loyers, ...paiements], siennes = sources.flatMap((s) => parSource.get(s));
    // séjour déjà compris dans la facture du mois, écrit aussi à part : l'un des deux est de trop
    const doubles = (g.sejours || []).map((/** @type {string} */ c) => `autre-profil|${an}|${c}`).filter((/** @type {string} */ s) => parSource.has(s)), DOUBLE = 'séjour écrit deux fois : dans la facture du mois et à part';
    if (doubles.length) { manque.unshift(DOUBLE); dire(doubles, DOUBLE); }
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
    const raison = l.ouverture ? 'à-nouveau : pas relié à un versement de l\'exercice' : annulations ? l.raison || raisons.get(l.source) || SANS_RAISON : raisons.get(l.source) || general || (familles.some((id) => JEUX_CONCIERGERIE.includes(id)) ? SANS_FACTURE : SANS_VERSEMENT), r = restes.get(raison) || { raison, lignes: 0, montant: 0 };
    r.lignes += 1; r.montant += l.montant; restes.set(raison, r);
  }
  const sans = [...restes.values()].sort((a, b) => parTexte(a.raison, b.raison)), montant = sans.reduce((t, x) => t + x.montant, 0), solde = journal.balance[compte] ? journal.balance[compte].solde : 0;
  if (montant !== solde) throw new Error('lignes sans lettre différentes du solde');
  return { compte, familles, raisons: toutes.filter((t) => t.raison).map((t) => ({ famille: t.id, raison: t.raison })), groupes: bons.map((g, i) => ({ lettre: lettreDe(i), date_versement: g.date, sources: g.sources })), sans_lettre: { lignes: sans.reduce((t, x) => t + x.lignes, 0), montant, raisons: sans } };
}

/**
 * Groupes lettrés de chaque compte d'intermédiaire mouvementé, et ses lignes sans lettre ; jamais une exception.
 * @param {{ an: number, journal: any, comptes: Record<string, string> | null | undefined, jeux: Record<string, { cle: string, valeur: any } | null>, airbnbPrincipal: [string, any][] | null, airbnbAutres: [string, any][][] | null, paypal: any, versementsBooking?: any[] | null, conciergerie?: any[] | null, attente?: any, annulations?: { sources: string[] }[] | null, classement: any[], banque: any[] }} e
 *   journal : résultat de journalLmnp ; comptes : famille → compte 467 ; les autres champs : mêmes entrées que journal-plateformes.js › ecrituresPlateformes ; conciergerie : familles rendues par ecrituresConciergerie ;
 *   attente : compte d'attente (cfg.attente) ; annulations : journalLmnp().annulations, paires lettrées sur ce compte
 * @returns {{ version: string, statut: 'provisoire', note: string, erreur?: string, comptes: any[] }}
 */
export function lettrageLmnp(e) {
  const tete = /** @type {const} */ ({ version: VERSION_LETTRAGE, statut: 'provisoire', note: NOTE });
  try {
    const par = new Map();
    for (const [famille, compte] of Object.entries(e.comptes || {}).sort(([a], [b]) => parTexte(a, b))) par.set(String(compte), [...(par.get(String(compte)) || []), famille]);
    // lot lmnp-attente-en-face-1 : compte d'attente lu à part (cfg.attente), jamais mêlé aux comptes des intermédiaires ; absent ou illisible : rien
    if (typeof e.attente === 'string' && /^\d{3,}$/.test(e.attente) && !par.has(e.attente)) par.set(e.attente, [ANNULATIONS]);
    const mouvementes = new Set(e.journal.ecritures.flatMap((/** @type {any} */ x) => x.lignes.map((/** @type {any} */ y) => String(y.compte))));
    return { ...tete, comptes: [...par].filter(([c]) => mouvementes.has(c)).sort(([a], [b]) => parTexte(a, b)).map(([compte, familles]) => {
      try { return duCompte(compte, familles, e); } catch { return { compte, familles, raisons: familles.map((/** @type {string} */ famille) => ({ famille, raison: 'calcul impossible' })), groupes: [], sans_lettre: null }; }
    }) };
  } catch { return { ...tete, erreur: 'calcul impossible', comptes: [] }; }
}
