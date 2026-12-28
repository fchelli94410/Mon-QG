// Lot nuits-directes-2026-1 (28/12/2026, étape 76) : clé de la part privée d'un bien à usage mixte, dès l'année « depuis » de
// config/papiers-annee.json (plus de fichier du cabinet) : calculée par compta/preuves/part-privee.js, ou « en-attente » quand il ne
// manque QUE des papiers, chacun nommé ; tout le reste est « a-prouver » avec ses doutes. Fonction pure ; aucune clé estimée, aucun montant.
//  - liste fermée des formes de papier (textes de compta/faits/nuits.js, preuve-nuits.js, booking-mois.js) : forme inconnue = doute ;
//  - un relevé déjà reçu n'est jamais redemandé : reçu sans ligne lue, illisible ou pas arrêté = doute ;
//  - séjour à cheval sur deux années : limite dite, le relevé fiscal de l'année seul ne le prouvera pas.
import { createRequire } from 'node:module';
import { memeBien } from '../../api/_meme_bien.js';
import { partPriveeLmnp } from './part-privee.js';

const req = createRequire(import.meta.url);
const BIENS = req('../../config/fin-lmnp.json').part_privee.biens, DEPUIS = req('../../config/papiers-annee.json').depuis;
export const VERSION_CLE_EN_ATTENTE = 'cle-en-attente-1';
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const M = `(?:${MOIS.join('|')}) \\d{4}`, FIN = '(?: ; |$)';
/** formes connues d'un texte « à fournir », la plus longue d'abord ; « ; » peut être dans une forme @type {[string, RegExp][]} */
const FORMES = [
  ['sans-ligne', new RegExp(`relevé Booking des réservations de ${M} : aucune ligne de ce bien, ce qui ne prouve pas 0 nuit ; relevé fiscal annuel Booking \\d{4}${FIN}`, 'y')],
  ['mois', new RegExp(`relevé Booking des réservations de (${M})${FIN}`, 'y')],
  ['mois', new RegExp(`relevés Booking des réservations à lire en entier : (${M}(?:, ${M})*)${FIN}`, 'y')],
  ['annuel', new RegExp(`relevé fiscal annuel [A-Z][a-z]+ (\\d{4}) \\(jours loués par bien\\) avec une ligne pour ce bien${FIN}`, 'y')],
  ['airbnb', new RegExp(`export Airbnb « Montant payé » fait après le (\\d\\d/\\d\\d/\\d{4})${FIN}`, 'y')]
];
/** morceaux d'un texte ; ce qui n'est pas une forme connue = { forme: null, texte } @param {string} texte */
function morceaux(texte) {
  /** @type {{ forme: string | null, texte: string }[]} */ const l = [];
  let i = 0;
  while (i < texte.length) {
    const vu = FORMES.map(([forme, re]) => { re.lastIndex = i; const m = re.exec(texte); return m && { forme, texte: m[1] || '', fin: re.lastIndex }; }).find(Boolean);
    if (!vu) { l.push({ forme: null, texte: texte.slice(i) }); break; }
    l.push({ forme: vu.forme, texte: vu.texte }); i = vu.fin;
  }
  return l;
}
/** « décembre 2026 » → 2026-12 @param {string} t */
const cleMois = (t) => { const [m, a] = t.split(' '); return `${a}-${String(MOIS.indexOf(m) + 1).padStart(2, '0')}`; };
const jourIso = (/** @type {string} */ t) => t.split('/').reverse().join('-');
const NOMS = /** @type {Record<string, string>} */ ({ abritel: 'Abritel', airbnb: 'Airbnb', booking: 'Booking' });

/** ce qui manque à un bien : papiers nommés une fois chacun, et doutes qu'un papier de plus ne règle pas @param {any} b bien du jeu « nuits » @param {any} jeu contenu du jeu @param {number} an */
function manques(b, jeu, an) {
  /** @type {Set<string>} */ const doutes = new Set(), papiers = new Set(), mois = new Set();
  const lusMois = (jeu.couverture && jeu.couverture.booking && jeu.couverture.booking.mois) || {}, recus = (jeu.entrees && Array.isArray(jeu.entrees.pieces) ? jeu.entrees.pieces : []).filter((/** @type {any} */ p) => p && p.sorte === 'annuel');
  if (!Number.isInteger(b.nuits_a_prouver)) doutes.add('séjours directs de l\'année pas déclarés dans ce jeu des nuits');
  if (!Array.isArray(b.mois) || b.mois.length !== 12) doutes.add('mois du jeu des nuits illisibles');
  else if (b.mois.some((/** @type {any} */ m) => !m || m.aVerifier !== 0 || m.douteux || m.chevauchement || m.trop)) doutes.add('réservation à vérifier : statut, dates, nuit louée deux fois ou mois trop plein');
  for (const x of Array.isArray(b.aVerifier) ? b.aVerifier : []) doutes.add(String(x));
  const preuves = Array.isArray(b.preuves_annuelles) ? b.preuves_annuelles : [];
  if (!preuves.length) doutes.add('aucune plateforme jugée pour ce bien');
  for (const p of preuves.filter((/** @type {any} */ x) => !x || x.prouvee !== true)) {
    const nom = NOMS[p && p.plateforme], l = morceaux(String((p && p.a_fournir) || ''));
    if (!nom || l.length !== 1 || l[0].forme !== 'annuel' || l[0].texte !== String(an)) doutes.add(String((p && p.a_fournir) || 'plateforme sans preuve annuelle'));
    else if (recus.some((/** @type {any} */ x) => x.plateforme === p.plateforme)) doutes.add(`relevé fiscal annuel ${nom} ${an} reçu : aucune ligne lue pour ce bien et cette année`);
    else papiers.add(`relevé fiscal annuel ${nom} ${an} (jours loués)${p.sejours_lus === 0 ? ', avec la ligne du bien, ou sans ligne si rien n\'y a été loué' : ', avec la ligne du bien'}`);
  }
  let export_apres = '';
  for (const x of (Array.isArray(b.aFournir) ? b.aFournir : []).flatMap((/** @type {any} */ t) => morceaux(String(t)))) {
    if (x.forme === null) doutes.add(x.texte);
    else if (x.forme === 'mois') for (const m of x.texte.split(', ')) { const k = cleMois(m); if (lusMois[k] && lusMois[k].etat !== 'ok') doutes.add(`relevé Booking des réservations de ${m} reçu, pas utilisable (${lusMois[k].etat})`); else mois.add(k); }
    else if (x.forme === 'airbnb' && jourIso(x.texte) > export_apres) export_apres = jourIso(x.texte);
    // « annuel » et « sans-ligne » : déjà dits par la preuve annuelle de la plateforme
  }
  for (const k of [...mois].sort()) papiers.add(`relevé Booking des réservations de ${MOIS[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`);
  if (export_apres) papiers.add(`export Airbnb « Montant payé » fait après le ${export_apres.split('-').reverse().join('/')}`);
  return { doutes: [...doutes], papiers: [...papiers] };
}

/** plateformes d'un séjour qui déborde de l'année : leur relevé fiscal seul ne prouve pas l'année @param {any} b @param {number} an */
const aCheval = (b, an) => [...new Set((Array.isArray(b.mois) ? b.mois : []).flatMap((/** @type {any} */ m) => (m && Array.isArray(m.reservations) ? m.reservations : [])).filter((/** @type {any} */ s) => s.arrivee < `${an}-01-01` || s.depart > `${an}-12-31`).map((/** @type {any} */ s) => NOMS[s.plateforme] || String(s.plateforme)))].sort();

/**
 * @param {{ an: number, nuits: any, biens?: Record<string, any>, depuis?: number }} e nuits : contenu du jeu « nuits » de l'exercice, null = absent
 * @returns {{ bien: string, etat: 'calculee' | 'en-attente' | 'a-prouver', cle: any, cle_max: any, nuits: { louees: number | null, a_prouver: number | null }, papiers: string[], doutes: string[], limites: string[], raisons: string[] }[] | null}
 */
export function clesDeLAnnee({ an, nuits, biens = BIENS, depuis = DEPUIS }) {
  if (!(an >= depuis)) return null;
  return Object.entries(biens).map(([bien, cfg]) => {
    const r = partPriveeLmnp({ an, bien, nuits, fec: null, statut: null, cfg }), b = nuits && Array.isArray(nuits.biens) ? nuits.biens.find((/** @type {any} */ x) => x && memeBien(String(x.bien), String(cfg.bien_nuits))) : null;
    const raisons = r.raisons.filter((x) => x !== 'statut-loueur-a-prouver'), m = b && !r.cle ? manques(b, nuits, an) : { doutes: [], papiers: [] };
    // seules les nuits incomplètes peuvent attendre un papier ; toute autre raison qui empêche la clé reste à prouver
    const attend = !r.cle && raisons.includes('nuits-incompletes') && !raisons.some((x) => !['nuits-incompletes', 'nuits-a-prouver', 'pieces-louees-a-l-annee'].includes(x)) && !m.doutes.length && m.papiers.length > 0;
    const cheval = b ? aCheval(b, an) : [];
    return { bien, etat: r.cle ? 'calculee' : attend ? 'en-attente' : 'a-prouver', cle: r.cle, cle_max: r.cle_max,
      nuits: { louees: r.nuits ? r.nuits.louees : null, a_prouver: b && Number.isInteger(b.nuits_a_prouver) ? b.nuits_a_prouver : null }, papiers: m.papiers, doutes: m.doutes,
      limites: ['statut du loueur non lu ici', 'clé haute : les nuits directes déclarées, aucune autre', ...(cheval.length ? [`séjour à cheval sur deux années (${cheval.join(', ')}) : le relevé fiscal de l'année seul ne suffira pas, règle à écrire`] : [])], raisons };
  });
}
