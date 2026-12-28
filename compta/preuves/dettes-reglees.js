// Lot dette-reglee-2 (28/12/2026), étape 77 : la dette fournisseur écrite au 401 à la clôture de N (journal-fin-annee.js) est soldée en N+1
// par son paiement : débit du 401, jamais une charge ni le compte de l'intermédiaire ; elle n'est pas extournée. Règle comptable :
// config/decisions-compta.json › lmnp-dette-facture-cloture. Cas : docs/lancements/LOT-dette-reglee-2.json.
// N range la liste de ses dettes écrites avec ses cases (base-cases-lmnp:<N>.dettes_fin) ; N+1 y cherche leur paiement. Trois sorts :
//   « reglee »      : une seule ligne entière, au jour, au montant et sur le compte du paiement, reliée à aucune autre pièce : débit du 401 ;
//   « a-departager » : des 408 d'ouverture, extournés, peuvent contenir la facture : le paiement débite la charge, qui répond à l'extourne ;
//   « non-reglee »  : tout autre cas ; aucun débit du même montant ne devient une charge dans la fenêtre (compte d'attente).
// Toujours « à prouver ». Fonctions pures, montants en centimes.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { idCompte } from './dettes-cloture.js';
import { est408 } from './extournes-ouverture.js';
import { dateOk } from './ligne-fec.js';
import { cleDe, coherent, unitesDe } from './unites-classement.js';

const req = createRequire(import.meta.url);
/** @type {any} */ const R = req('../../config/journal-entites.json').lmnp.dettes_reglees;
/** jours où le rejet d'un paiement est cherché : même réglage que la preuve de la dette en N */
const CFG_RECUL = /** @type {number} */ (req('../../config/fin-lmnp.json').dettes_cloture.recul);
export const VERSION_DETTES_REGLEES = 'dettes-reglees-1';
export const CONFIG_DETTES_REGLEES = [R, CFG_RECUL];
/** causes rangées (config/causes.json) : la facture peut déjà être ailleurs ; la dette reste à lettrer avec l'ouverture ; les dettes n'ont pas été lues */
export const CAUSE_POSSIBLE = 'double-possible';
const CAUSE_OUVERTURE = 'ouverture-non-soldee', CAUSE_NON_LUE = 'controle-non-fait';
const parTexte = (/** @type {any} */ a, /** @type {any} */ b) => (a < b ? -1 : a > b ? 1 : 0);
const centimes = (/** @type {any} */ m) => Number.isSafeInteger(m) && m > 0;
const compte = (/** @type {any} */ c) => typeof c === 'string' && /^\d{3,}$/.test(c);
const plus = (/** @type {string} */ d, /** @type {number} */ j) => new Date(Date.parse(`${d}T12:00:00Z`) + j * 864e5).toISOString().slice(0, 10);
const enCharge = (/** @type {any} */ c) => /^6/.test(String(c ?? ''));
const nette = (/** @type {any[]} */ ls, /** @type {(l: any) => boolean} */ ok) => ls.filter(ok).reduce((t, l) => t + (l.credit || 0) - (l.debit || 0), 0);

/** dettes écrites au 401 dans le journal rendu de l'exercice, avec leur paiement lu par dettes-cloture.js
 * @param {{ an: number, ecritures: any[], dettes: any[] | null }} e @returns {any[]} */
export function dettesEcrites({ an, ecritures, dettes }) {
  const debut = `dette-${an}-`;
  return ecritures.filter((x) => String(x.source).startsWith(debut)).map((x) => {
    const cle = String(x.source).slice(debut.length), c = x.lignes.find((/** @type {any} */ l) => l.credit > 0), d = x.lignes.find((/** @type {any} */ l) => l.debit > 0), p = ((dettes || []).find((y) => y && String(y.cle) === cle) || {}).paiement;
    return { source: String(x.source), cle, compte: c.compte, charge: d.compte, montant: c.credit, paiement: p ? { date: p.date, compte: p.compte } : null };
  }).sort((a, b) => parTexte(a.source, b.source));
}

/** liste de l'année d'avant : 'aucune' (année que l'appli ne tient pas), 'non-lue' (absente d'une année tenue, illisible, à recalculer ou d'avant ce lot)
 * ou 'lue' @param {any} cases @param {boolean} [tenue] l'année d'avant est tenue par l'appli */
export function listeDAvant(cases, tenue = false) {
  if (!tenue && !(cases || {}).dettes_fin) return { etat: 'aucune', dettes: [], sha: null };
  const l = (cases || {}).dettes_fin, ok = !!l && !!cases.calcul && Array.isArray(l) && l.every((d) => d && typeof d.source === 'string' && typeof d.cle === 'string' && compte(d.compte) && compte(d.charge) && centimes(d.montant)
    && (d.paiement === null || (!!d.paiement && dateOk(d.paiement.date) && typeof d.paiement.compte === 'string'))) && new Set(l.map((d) => d.source)).size === l.length;
  return { etat: ok ? 'lue' : 'non-lue', dettes: ok ? l : [], sha: createHash('sha256').update(JSON.stringify(ok ? l : null)).digest('hex') };
}

/** fournisseurs (401) de l'ouverture, quel que soit le nombre de chiffres du compte : total pour la raison seulement, il ne décide jamais du compte */
const total401 = (/** @type {any[]} */ ouv) => nette(ouv, (l) => /^401/.test(String(l.compte)));

/**
 * @param {{ an: number, avant: { etat: string, dettes: any[] }, banque: any[] | null, classement: any[] | null, verdicts: any, ouvertures: any[] | null, extournes: { od: any[], comptes: any[] }, regles: any[] }} e
 *   an : exercice du paiement ; verdicts : jeu lu (parLigne) ; extournes : résultat de extournes-ouverture.js ;
 *   regles : règles du classement, pour ne croire une ligne « classée en charge » que si le journal l'y écrira
 * @returns {{ etat: string, lignes: Map<string, any>, attente: Map<string, string>, doutes: Map<string, string>, montants: number[], dettes: any[], jusquau: string }}
 *   lignes : id d'unité → { compte, raison, sort, cause } ; attente : unités qui ne peuvent pas devenir une charge ; doutes : unités qui gardent leur sort, à prouver
 */
export function dettesReglees({ an, avant, banque, classement, verdicts, ouvertures, extournes, regles }) {
  const debut = `${an}-01-01`, fin = `${an}-${R.fenetre}`, ouv = ouvertures || [], ls = [...new Map((banque || []).filter(Boolean).map((l) => [JSON.stringify([cleDe(l), l.date, l.montant, l.libelle]), l])).values()], us = (classement || []).filter((u) => u && u.id && Number.isInteger(u.montant) && dateOk(u.date));
  /** @type {Map<string, any>} */ const lignes = new Map(), attente = new Map(), doutes = new Map(), /** @type {any[]} */ dettes = [];
  const rendu = { etat: avant.etat, lignes, attente, doutes, montants: /** @type {number[]} */ ([]), dettes, jusquau: fin };
  if (avant.etat !== 'lue') return rendu;
  const du408 = nette(ouv, (l) => est408(String(l.compte))), extournees = !extournes.comptes.some((c) => c.cause);
  const ecritures408 = extournes.od.map((o) => ({ source: String(o.source), montant: -nette(o.lignes, (l) => est408(String(l.compte))), charges: o.lignes.filter((/** @type {any} */ l) => l.credit > 0).map((/** @type {any} */ l) => String(l.compte)) }));
  const reglesParId = new Map(regles.map((r) => [r.id, r]));
  /** unité entière que le journal écrira pour cette ligne, ou null : imprimée avec un seul contenu, classement égal à l'imprimé @param {any} l */
  const uniteDe = (l) => (ls.filter((x) => cleDe(x) === cleDe(l)).length === 1 ? unitesDe(l, us.filter((u) => String(u.id).replace(/#\d+$/, '') === cleDe(l))).entiere || null : null);
  const trouvees = avant.dettes.map((d) => (d.paiement ? ls.filter((l) => l.date === d.paiement.date && l.montant === -d.montant && idCompte(l.compte) === idCompte(d.paiement.compte)) : []));
  const paiements = new Set(trouvees.flat().map((l) => `${cleDe(l)}#0`));
  /** crédit du même montant sur le même compte dans les jours qui suivent : paiement rejeté ou rendu @param {any} l ligne ou unité */
  const rendue = (l) => ls.find((x) => x.montant === -l.montant && x.compte === l.compte && x.date >= l.date && x.date <= plus(l.date, CFG_RECUL)) || null;
  /** ligne entière classée dans une charge, sans facture reportée (le journal l'enverrait au compte d'attente), jamais rendue. Reliée à une pièce : son compte
   * n'est pas encore jugé, elle ne prouve rien @param {any} u */
  const paieUneCharge = (u) => ls.some((l) => uniteDe(l) === u) && coherent(u, reglesParId.get(u.regle)) && !u.date_achat && enCharge(u.pcg) && !rendue(u) && !!verdicts && !!verdicts.ok
    && !(verdicts.parLigne.get(String(u.id)) || []).some((/** @type {any} */ v) => Array.isArray(v.reportees) && v.reportees.length);
  /** une écriture 408 est une autre facture : un seul débit de charge de l'exercice à son montant exact, qui n'est qu'à elle ; ce débit, ou null
   * @param {any} o @param {any} d @returns {string | null} */
  const autreFacture = (o, d) => {
    const m = us.filter((u) => u.montant === -o.montant);
    return o.montant !== d.montant && ecritures408.filter((x) => x.montant === o.montant).length === 1 && m.length === 1 && paieUneCharge(m[0]) && !paiements.has(String(m[0].id)) ? String(m[0].id) : null;
  };
  /** paiement de chaque dette, ou pourquoi il n'est pas sûr */
  const juges = avant.dettes.map((d, i) => {
    const t = trouvees[i], l = t.length === 1 ? t[0] : null, u = l ? uniteDe(l) : null, id = u ? String(u.id) : null;
    const rejet = t.map(rendue).find(Boolean) || null;
    const vs = id && verdicts && verdicts.ok ? verdicts.parLigne.get(id) || [] : [], pieces = vs.flatMap((/** @type {any} */ v) => [...(Array.isArray(v.pieces) ? v.pieces : []), ...(Array.isArray(v.reportees) ? v.reportees : [])]).concat(u && Array.isArray(u.pieces) ? u.pieces : []).map(String);
    const refus = !t.length ? R.introuvable : t.length > 1 ? R.plusieurs : avant.dettes.some((x, j) => j !== i && trouvees[j].includes(l)) ? R.partage : !u ? R.detail
      : !verdicts || !verdicts.ok ? R.pieces_non_lues : u.statut === 'annulee' || rejet ? R.rejet : pieces.some((c) => c !== d.cle) ? R.autre_piece : null;
    return { t, id, rejet, refus, sur: !!id && !refus };
  });
  /** un 408 ne répond qu'une fois : ce qu'une dette en a pris n'est plus là pour les autres. Servies d'abord : les dettes au paiement
   * sûr, dont la ligne débite la charge en face de l'extourne ; puis montant égal à un 408, puis la plus grande. Ce qui ne tient plus : compte d'attente */
  let pris = 0;
  const exact = (/** @type {any} */ d) => (ecritures408.some((o) => o.montant === d.montant) ? 0 : 1);
  avant.dettes.map((d, i) => ({ d, i })).sort((a, b) => Number(juges[b.i].sur) - Number(juges[a.i].sur) || exact(a.d) - exact(b.d) || b.d.montant - a.d.montant || a.i - b.i).forEach(({ d, i }) => {
    const { t, id, rejet, refus } = juges[i];
    const candidates = (/** @type {string} */ bout) => us.filter((u) => u.montant === -d.montant && u.date >= debut && u.date <= bout);
    const paiementDe = (/** @type {any} */ o) => autreFacture(o, d), inconnues = ecritures408.filter((o) => !paiementDe(o)), ecartees = ecritures408.map(paiementDe).filter(Boolean), somme = (/** @type {any[]} */ os) => os.reduce((s, o) => s + Math.max(o.montant, 0), 0), contenus = somme(inconnues);
    const noter = (/** @type {string} */ sort, /** @type {string} */ raison) => { dettes[i] = { source: d.source, sort, raison, ligne: id, candidates: juges[i].sur ? [] : candidates(fin).map((u) => String(u.id)) }; };
    /** 408 écartés par leur seul montant, alors qu'ils auraient pu contenir la dette : dit, avec la ligne qui les paie */
    const ecarte = contenus < d.montant && somme(ecritures408) >= d.montant ? `${R.ecarte} (${ecartees.join(', ')})` : null;
    // la charge peut être dans un 408 extourné : seul le débit de la charge répond à l'extourne ; passe avant tout le reste
    if (extournees && contenus - pris >= d.montant) {
      pris += d.montant;
      const raison = [R.departager, total401(ouv) >= d.montant ? R.aussi_au_401 : null].filter(Boolean).join(' ; ');
      if (id && !refus) lignes.set(id, { compte: d.charge, raison, sort: 'a-departager', cause: CAUSE_POSSIBLE }); else for (const u of candidates(fin)) doutes.set(String(u.id), raison);
      return noter('a-departager', [raison, refus].filter(Boolean).join(' ; '));
    }
    if (id && !refus && (du408 < d.montant || extournees)) {
      const estime = inconnues.some((o) => o.charges.some((/** @type {string} */ c) => c.slice(0, 3) === d.charge.slice(0, 3)));
      const raison = [R.reglee, contenus >= d.montant ? R.departager : estime ? R.estime : !ouvertures ? R.ouverture_non_lue : total401(ouv) < avant.dettes.reduce((s, x) => s + x.montant, 0) ? R.ouverture_sans : R.ouverture_a_lettrer, ecarte].filter(Boolean).join(' ; ');
      lignes.set(id, { compte: d.compte, raison, sort: 'reglee', cause: CAUSE_OUVERTURE });
      return noter('reglee', raison);
    }
    const raison = `${R.non_reglee} : ${refus || R.ouvert_408}`, bout = rejet && plus(rejet.date, R.apres_rejet) > fin ? plus(rejet.date, R.apres_rejet) : fin;
    for (const u of candidates(bout)) attente.set(String(u.id), raison);
    if (rejet) for (const u of us) if (u.montant === d.montant && String(u.id).replace(/#\d+$/, '') === cleDe(rejet)) attente.set(String(u.id), raison);
    noter('non-reglee', raison);
  });
  // dettes au paiement non sûr et de même montant : on ne sait pas quelle ligne est à laquelle, aucune ne garde sa charge
  dettes.forEach((x, i) => {
    const jumelle = x.sort === 'a-departager' && !juges[i].sur && dettes.some((y, j) => y.sort === 'non-reglee' && avant.dettes[j].montant === avant.dettes[i].montant);
    if (jumelle) { x.sort = 'non-reglee'; x.raison = `${R.non_reglee} : ${x.raison}`; for (const id of x.candidates) attente.set(id, [attente.get(id), x.raison].filter(Boolean).join(' ; ')); }
  });
  // une ligne réglée pour une dette n'est jamais renvoyée en attente par une autre du même montant
  return { ...rendu, montants: avant.dettes.filter((_d, i) => !lignes.has(dettes[i].ligne)).map((d) => d.montant), attente: new Map([...attente].filter(([id]) => !lignes.has(id))) };
}

/** contrepartie d'une unité, après la règle : jamais une charge pour un débit en attente ; à prouver si les dettes d'avant ne sont pas lues
 * @param {any} c contrepartie { contre, prouve, raison } @param {any} u unité classée @param {string} date de la ligne de banque @param {any} r dettesReglees @param {string} compteAttente
 * @param {boolean} [extournees] le journal écrit les extournes reçues ; sinon aucune charge ne répond à une extourne */
export function apresDettes(c, u, date, r, compteAttente, extournees = true) {
  if (!r || r.etat === 'aucune') return c;
  const id = String(u.id), doute = (/** @type {string} */ raison, /** @type {string} */ cause) => ({ ...c, prouve: false, raison: [c.raison, raison].filter(Boolean).join(' ; '), codes: [...new Set([...(c.codes || (c.prouve ? [] : ['cause-inconnue'])), cause])] });
  if (r.attente.has(id) && enCharge(c.contre)) return { contre: compteAttente, prouve: false, raison: r.attente.get(id), lib: null, codes: [CAUSE_POSSIBLE] };
  if (r.doutes.has(id)) return !extournees && enCharge(c.contre) ? { contre: compteAttente, prouve: false, raison: r.doutes.get(id), lib: null, codes: [CAUSE_POSSIBLE] } : doute(r.doutes.get(id), CAUSE_POSSIBLE);
  return r.etat === 'non-lue' && u.montant < 0 && enCharge(c.contre) && date <= r.jusquau ? doute(R.non_lues, CAUSE_NON_LUE) : c;
}
