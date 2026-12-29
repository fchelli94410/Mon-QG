// Lot A24d, action 24 (23/12/2026) : charges payées d'avance à la clôture (compte 486), depuis les pièces rangées et leur texte déjà
// gardé (texte-piece:<empreinte>, jamais relu ailleurs). Règle unique : une pièce n'entre dans le total que si TOUT est lu (dépense
// LMNP datée dans l'exercice, texte complet, une seule période de 366 jours au plus finie après le 31/12, un seul débit de banque pour
// le montant entier, bien sans part à prouver, aucune mention exclue, aucune pièce jumelle) ; sinon elle est « à part » avec ses
// raisons et son montant. Prorata en jours, arrondi et contrôle : regularisation.js, jamais refaits ici. Tout reste « à prouver » ;
// aucune case de la liasse ne change. 401 et 408 : solde du FEC seulement ici, calcul dans dettes-cloture.js (lot A24g).
import { createRequire } from 'node:module';
import { regularisationLmnp, controlerRegularisation } from './regularisation.js';
import { biensAQuotePart } from './config-lmnp.js';
import { motsDuVendeur, net } from './joindre.js';
import { dateOk } from './ligne-fec.js';

const req = createRequire(import.meta.url);
const CFG_FIN = req('../../config/fin-lmnp.json');
const CFG = CFG_FIN.regularisation, AVANCE = CFG_FIN.charges_avance;
const PARTS = req('../../config/classement.json').quotesParts || {};
const COMPTE = '486', NON_CALCULES = ['401', '408'];
/** réserves d'un montant retenu : règle citée ailleurs, montant de la pièce égal au débit entier de la banque ; toute autre raison l'écarte */
const ADMISES = ['definition-source-non-lue', 'prorata-source-non-lue', 'montant-non-verifie'];
/** période en toutes lettres (« 1er décembre au 31 décembre ») : vue, jamais lue */
// lot periode-en-lettres-1 : appliqué au texte sans accents (« à » devient « a ») ; « 1 er » avec espace
const EN_LETTRES = /(?:\d{1,2}(?:\s*er)?\s+(MOIS)\.?\s*(?:\d{4}\s*)?|(?<![a-z])du\s+\d{1,2}(?:\s*er)?\s+)(?:jusqu['’]au|au|à|a|-|–)\s*\d{1,2}(?:\s*er)?\s+(MOIS)/.source
  .replaceAll('MOIS', '?:janv(?:ier)?|f[ée]vr?(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|ao[uû]t|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|d[ée]c(?:embre)?');
export const VERSION_CHARGES_AVANCE = 'charges-avance-2'; // lot periode-en-lettres-1
const jour = (/** @type {string} */ d) => Date.parse(`${d}T00:00:00Z`) / 864e5;
const colle = (/** @type {any} */ x) => net(x).replace(/ /g, '');
const effetDe = (/** @type {any} */ p) => (Object.prototype.hasOwnProperty.call(CFG.types_pieces, p.type) ? CFG.types_pieces[p.type] : null);
/** pièce lue ici : dépense de l'entité @param {any} p */
const depense = (p) => !!p && p.domaine === 'lmnp' && effetDe(p) === 'depense';

/** périodes imprimées « date au date » (barres, points ou tirets ; deux chiffres = 20AA) ; null = au moins une illisible
 * @param {string} texte @returns {{ du: string, au: string }[] | null} */
export function periodesImprimees(texte) {
  /** @type {Map<string, { du: string, au: string }>} */ const out = new Map(); let illisible = false;
  const iso = (/** @type {string} */ j, /** @type {string} */ m, /** @type {string} */ a) => `${a.length === 2 ? '20' : ''}${a}-${m.padStart(2, '0')}-${j.padStart(2, '0')}`;
  for (const m of String(texte).matchAll(/(?<![\d./-])(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d\d)\s*(?:inclus\s*)?(?:jusqu['’]au|au|à|a|-|–)\s*(\d{1,2})([/.-])(\d{1,2})\6(\d{4}|\d\d)(?!\d)/gi)) {
    const du = iso(m[1], m[3], m[4]), au = iso(m[5], m[7], m[8]);
    if (!dateOk(du) || !dateOk(au) || du > au || jour(au) - jour(du) + 1 > 366) illisible = true; else out.set(`${du}/${au}`, { du, au });
  }
  for (const x of lettres(texte).lues) { if (!x) illisible = true; else out.set(`${x.du}/${x.au}`, x); }
  return illisible ? null : [...out.values()];
}

// lot periode-en-lettres-1 : périodes écrites en lettres, trois formes seulement, jamais une année reconstituée : tout écrit ; jour et mois,
// année une fois à la fin (mois du début au plus celui de la fin) ; « du » jour « au » jour, mois et année une fois à la fin
const MOIS_L = [['janv(?:ier)?', 1], ['fevr?(?:ier)?', 2], ['mars', 3], ['avr(?:il)?', 4], ['mai', 5], ['juin', 6], ['juil(?:let)?', 7], ['aout', 8], ['sept(?:embre)?', 9], ['oct(?:obre)?', 10], ['nov(?:embre)?', 11], ['dec(?:embre)?', 12]];
const M_L = `(${MOIS_L.map(([m]) => m).join('|')})(?![a-z])\\.?`, J_L = '(?<![\\d/.-])(\\d{1,2})(?:\\s*er)?', A_L = '(\\d{4})(?![\\d/.-])', ENTRE = '\\s*(?:inclus\\s*)?(?:jusqu[\'’]au|au|a|-|–)\\s*';
const FORMES_L = [new RegExp(`${J_L}\\s+${M_L}\\s+${A_L}${ENTRE}${J_L}\\s+${M_L}\\s+${A_L}`, 'g'), new RegExp(`${J_L}\\s+${M_L}${ENTRE}${J_L}\\s+${M_L}\\s+${A_L}`, 'g'),
  new RegExp(`(?<![a-z])du\\s+${J_L}${ENTRE}${J_L}\\s+${M_L}\\s+${A_L}`, 'g')];
const numMois = (/** @type {string} */ m) => /** @type {number} */ (MOIS_L.find(([r]) => new RegExp(`^(?:${r})$`).test(m))?.[1]);
/** périodes en lettres lues (null = date impossible) et reste du texte en lettres non lu @param {string} texte
 * @returns {{ lues: ({ du: string, au: string } | null)[], reste: boolean }} */
export function lettres(texte) {
  let t = String(texte).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  /** @type {({ du: string, au: string } | null)[]} */ const lues = [];
  const iso = (/** @type {string} */ j, /** @type {number} */ m, /** @type {string} */ a) => `${a}-${String(m).padStart(2, '0')}-${j.padStart(2, '0')}`;
  FORMES_L.forEach((re, k) => {
    t = t.replace(re, (tout, ...g) => {
      const [j1, m1, a1, j2, m2, a2] = k === 0 ? g : k === 1 ? [g[0], g[1], g[4], g[2], g[3], g[4]] : [g[0], g[2], g[3], g[1], g[2], g[3]];
      if (k === 1 && numMois(m1) > numMois(m2)) return tout; // année du début non écrite : non lue
      const du = iso(j1, numMois(m1), a1), au = iso(j2, numMois(m2), a2);
      lues.push(!dateOk(du) || !dateOk(au) || du > au || jour(au) - jour(du) + 1 > 366 ? null : { du, au });
      return ' '.repeat(tout.length);
    });
  });
  return { lues, reste: new RegExp(EN_LETTRES, 'i').test(t) };
}

/** empreintes des textes à lire : dépenses de l'entité, un fichier une fois @param {any[]} pieces @returns {string[]} */
export const textesALire = (pieces) => [...new Set((pieces || []).filter((p) => depense(p) && p.empreinte_fichier).map((p) => String(p.empreinte_fichier)))];

/** texte de la pièce : sa page ; tout le fichier s'il ne porte qu'elle @param {any} p @param {any} t @param {number} nb pièces du fichier
 * @returns {{ texte: string | null, raison: string | null }} */
export function texteDe(p, t, nb) {
  if (!t || typeof t.texte !== 'string' || !t.texte.trim()) return { texte: null, raison: 'texte absent' };
  if (t.complet !== true) return { texte: null, raison: 'texte incomplet' };
  if (nb <= 1) return { texte: t.texte, raison: null };
  const pages = t.texte.split('\f'), page = Number.isInteger(p.page) && p.page >= 1 && pages.length > 1 ? pages[p.page - 1] : undefined;
  return typeof page === 'string' && page.trim() ? { texte: page, raison: null } : { texte: null, raison: 'période absente (page de la pièce inconnue dans un fichier à plusieurs pièces)' };
}

/** biens dont une part peut être hors location : liste des quotes-parts à prouver, et tout bien nommé dans les quotes-parts du classement
 * @param {any[]} biens @param {any} quotePart @param {Record<string, any>} parts @returns {Set<string>} */
export function biensPartages(biens, quotePart, parts) {
  const ids = new Set(biensAQuotePart(biens, quotePart)), noms = new Set(Object.keys(parts).map(colle));
  for (const b of biens) if ([b.id, b.nom, b.nomCourt].some((n) => n && noms.has(colle(n)))) ids.add(b.id);
  return ids;
}
/** bien de la pièce (lu sur la pièce, sinon son dossier) @param {any} p @param {any[]} biens */
export const bienDe = (p, biens) => { const n = colle(p.bien || p.bien_du_dossier); return n ? biens.find((b) => [b.id, b.nom, b.nomCourt].some((x) => x && colle(x) === n)) : undefined; };

/**
 * @param {{ an: number, fec: any[] | null, journauxOuverture: string[], pieces: any[], liens: any[], lignes: any[] | null, lignesGerant: any[] | null,
 *   biens: any[], quotePart: any, immobilisations: any[] | null, textes: Map<string, any>, parts?: Record<string, any> }} e
 *   immobilisations : clés des pièces reliées aux acquisitions contrôlées (null = liste non lue : aucun total) ; textes : empreinte → { texte, complet }
 */
export function chargesAvance({ an, fec, journauxOuverture, pieces, liens, lignes, lignesGerant, biens, quotePart, immobilisations, textes, parts = PARTS }) {
  const fin = `${an}-12-31`, debut = `${an}-01-01`;
  const partages = biensPartages(biens, quotePart, parts), immos = new Set(immobilisations || []);
  const lienDe = new Map((liens || []).map((/** @type {any} */ l) => [l.piece, l]));
  /** @type {Map<string, number>} */ const nbFichier = new Map();
  for (const p of pieces) nbFichier.set(String(p.fichier), (nbFichier.get(String(p.fichier)) || 0) + 1);
  const mentions = AVANCE.mentions.map((/** @type {any} */ m) => ({ ...m, re: new RegExp(m.motif, 'iu') }));

  // chaque dépense de l'entité : texte, périodes lues
  const lues = pieces.filter(depense).map((p) => {
    const t = texteDe(p, textes.get(String(p.empreinte_fichier)), nbFichier.get(String(p.fichier)) || 1);
    const ps = t.texte === null ? null : periodesImprimees(t.texte);
    return { p, texte: t.texte, raison: t.raison, ps, une: ps && ps.length === 1 ? ps[0] : null };
  });
  // pièces jumelles : même montant et même période lue ; même montant et même vendeur si une des deux périodes n'est pas lue
  const jumelles = (/** @type {any} */ x) => lues.filter((y) => y.p.cle !== x.p.cle && y.p.montant === x.p.montant && (x.une && y.une
    ? x.une.du === y.une.du && x.une.au === y.une.au : motsDuVendeur(x.p.vendeur).some((m) => motsDuVendeur(y.p.vendeur).includes(m)))).map((y) => y.p.cle);

  /** @type {any[]} */ const aPart = []; /** @type {any[]} */ let retenues = []; const finies = { nb: 0, total: 0 }, sansPeriode = { nb: 0, total: 0 };
  const compter = (/** @type {{ nb: number, total: number }} */ c, /** @type {any} */ p) => { c.nb += 1; c.total += Number.isSafeInteger(p.montant) ? p.montant : 0; };
  for (const x of lues) {
    const { p, ps, une } = x, dansAn = dateOk(p.date) && p.date >= debut && p.date <= fin;
    /** @type {string[]} */ const rs = [];
    if (!dateOk(p.date)) rs.push('date de la pièce non lue');
    else if (p.date > fin) rs.push('datée après la clôture : ni 486 ni 408 calculé');
    else if (!dansAn) rs.push('datée avant l’exercice');
    if (x.raison) rs.push(x.raison);
    else if (lettres(String(x.texte)).reste) rs.push('période absente : écrite en toutes lettres, non lue');
    else if (ps === null) rs.push('période illisible');
    else if (!ps.length) { if (dansAn) { compter(sansPeriode, p); continue; } rs.push('période absente'); }
    else if (ps.every((y) => y.au <= fin)) { if (dansAn) { compter(finies, p); continue; } } else if (!une) rs.push('plusieurs périodes');
    if (immos.has(p.cle)) rs.push('immobilisation, jamais une charge payée d’avance');
    const b = bienDe(p, biens);
    if (!b || b.type === 'commun') rs.push('bien de la pièce non lu ou commun à plusieurs biens');
    else if (partages.has(b.id)) rs.push('part à prouver : le bien ou le contrat peut couvrir un lot hors location');
    if (x.texte !== null) for (const m of mentions) if ((!m.types || m.types.includes(p.type)) && m.re.test(x.texte)) rs.push(m.raison);
    const l = lienDe.get(p.cle), ids = l && Array.isArray(l.lignes) && l.lignes.length ? l.lignes : l && l.ligne ? [l.ligne] : [];
    if (!l || l.gerant || ids.length !== 1) rs.push('paiement non prouvé entier : pas un seul débit de banque relié');
    const js = jumelles(x);
    if (js.length) rs.push('double possible');
    const ligne = { cle: p.cle, vendeur: p.vendeur, date: p.date, bien: p.bien || p.bien_du_dossier || null, montant: p.montant, periode: une, ...(js.length ? { doubles: js } : {}) };
    if (rs.length) aPart.push({ ...ligne, raisons: rs });
    else retenues.push({ ...ligne, paiement: ids[0], piece: { ...p, periode_du: /** @type {any} */ (une).du, periode_au: /** @type {any} */ (une).au } });
  }

  // calcul et comparaison au FEC : moteur commun, seulement sur les pièces retenues (tous les liens : ligne partagée vue)
  const entrees = { an, fec, journauxOuverture, pieces: retenues.map((x) => x.piece), lignes, liens, faitsGerant: lignesGerant, immobilisations, biens, quotePart, piecesCompletes: false,
    sejours: null, echeances: null, prets: null, cfg: { ...CFG, comptes_traites: [COMPTE, ...NON_CALCULES] } };
  const r = regularisationLmnp(entrees), manquements = controlerRegularisation(r, entrees);
  if (manquements.length) throw new Error(`contrôle bloquant des charges payées d’avance : ${manquements.length} manquement(s)`);
  const compte = (/** @type {string} */ c) => r.comptes.find((/** @type {any} */ x) => x.compte === c);
  const c486 = compte(COMPTE);
  if (!c486) throw new Error('compte 486 absent du calcul');
  retenues = retenues.flatMap((x) => {
    const { piece, ...ligne } = x, el = c486.elements.find((/** @type {any} */ y) => y.cle === x.cle), non = el ? el.raisons.filter((/** @type {string} */ k) => !ADMISES.includes(k)) : ['pas de montant calculé'];
    if (non.length) { aPart.push({ ...ligne, raisons: non.map((/** @type {string} */ k) => (/^paiement|^ligne/.test(k) ? `paiement non prouvé entier : ${CFG.raisons[k] || k}` : CFG.raisons[k] || k)) }); return []; }
    const jours = jour(piece.periode_au) - jour(piece.periode_du) + 1, apres = Math.min(jours, jour(piece.periode_au) - jour(fin));
    return [{ ...ligne, jours, jours_apres: apres, avance: el.montant, statut: 'a-prouver', cause: el.raisons.map((/** @type {string} */ k) => CFG.raisons[k]).join(' ; ') }];
  });
  const fecKo = ['fec-absent', 'fec-illisible', 'fec-vide', 'entree-illisible'].some((k) => r.raisons.includes(k));
  const solde = (/** @type {string} */ c) => { const x = compte(c); return fecKo || !x ? null : x.fec; };
  const total = immobilisations ? retenues.reduce((t, x) => t + x.avance, 0) : null, fec486 = solde(COMPTE), ecart = total === null || fec486 === null ? null : total - fec486;
  const cause_ecart = [total === null ? 'liste des immobilisations non lue : aucun total' : '', fec486 === null ? 'FEC de l’exercice absent, vide ou illisible : solde non comparé' : '',
    ecart ? (fec486 === 0 ? AVANCE.cause_non_passee : AVANCE.cause_differente) : '', ecart ? AVANCE.cause_ouverture : '', 'total provisoire : pièces à part non comptées'].filter(Boolean).join(' ; ');
  return { version: VERSION_CHARGES_AVANCE, an, compte: COMPTE, retenues, total, statut: 'a-prouver', fec: fec486, ecart, cause_ecart, a_part: aPart, periode_finie: finies, periode_absente: sansPeriode,
    non_calcules: NON_CALCULES.map((c) => ({ compte: c, fec: solde(c), calcule: null, ecart: null, statut: 'a-prouver', cause: AVANCE.cause_dettes })) };
}

/** appel de la fin d'année (fin-lmnp.js) : panne = { erreur }, le reste est rangé comme avant @param {any} e entrées de chargesAvance */
export function chargesAvanceSur(e) {
  try { return chargesAvance(e); } catch (x) { return { version: VERSION_CHARGES_AVANCE, erreur: `charges payées d’avance en panne : ${String((x && /** @type {any} */ (x).message) || 'sans message').slice(0, 120)}` }; }
}
