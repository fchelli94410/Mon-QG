// Lecture d'un scan par deux lecteurs indépendants (feuille de route, action 14 ; choix de Franck du 22/12/2026). Fonctions pures,
// sans réseau ni programme lancé. Lecteur 1 : tesseract (compta/preuves/ocr-page.js) ; lecteur 2 : RapidOCR (compta/preuves/ocr2.py).
// Une valeur n'est proposée comme sûre que si
//   total : HT + TVA = TTC au centime (taux français, à un centime d'arrondi près) et le TTC sur une ligne de total, OU le même montant écrit au moins deux
//           fois dont une sur une ligne de total ou de paiement ; un seul total possible, égal au net à payer s'il est imprimé ; ET
//           l'autre lecteur le lit sur une ligne de total, sans en prouver un autre ;
//   date  : une seule date possible (voir choisirDate), entre le début de l'exercice d'avant et aujourd'hui ; jamais une échéance ou une
//           période ; ET l'autre lecteur lit la même.
// Sinon la valeur est « à valider » avec sa raison : jamais devinée (règle 2). La confiance annoncée par un lecteur n'est pas une
// preuve (mesuré le 22/12 : un numéro faux à 95 %). La banque reste le juge du paiement (compta/preuves/joindre.js).

/** @typedef {{ texte: string, x0: number, y0: number, x1: number, y1: number }} Mot */

/** taux de TVA français, en pour mille */
const TAUX = [200, 100, 55, 21];
const LIGNE_TOTAL = /total|[aà]\s*(?:payer|r[eé]gler)|t\.?\s?t\.?\s?c\b|carte|\bcb\b|r[eé]gl[eé]|montant|pr[eé]lev|solde/i;
/** ce qui reste vraiment dû, après remise ou acompte : s'il est imprimé, il l'emporte sur tout autre total */
const LIGNE_NET = /[aà]\s*(?:payer|r[eé]gler|pr[eé]lever)|sera\s+pr[eé]lev/i;
/** lignes dont le montant n'est jamais celui de la pièce : fidélité, espèces données et rendues, remise, report, acompte, nombre d'articles */
const LIGNE_ECARTEE = /fid[eé]lit|cagnotte|points?\b|\bdont\b|rendu|montant\s+remis|remises?\s*(?:[:\d-]|client|exception|fid|imm)|re[cç]u\b|monnaie|esp[eè]ces|articles?\b|report|sous.?total|acompte|avoir\b|[eé]conomi|avantage|capital|promotions?\b|cr[eé]dit disponible/i;
/** ligne d'un total hors taxe : son montant n'est jamais le montant payé */
const LIGNE_HT = /hors\s*(?:tva|taxe)|\bh\.?\s?t\b/i;
const LIGNE_TTC = /t\.?\s?t\.?\s?c\b|taxes?\s+comprises/i;
// ce qui précède la date dit qu'elle est celle de la pièce : « facture (n° …) du », « éditée le », « date : », « Paris, le », « le » en tête
const DATE_DE_PIECE = /(?:factur\S*(?:\s+(?:n\S*\s*)?\S*\d\S*)?\s+du|[eé]dit[eé]+e?\s+le|[eé]mise?\s+le|\bdate(?:\s+(?:de\s+(?:la\s+)?(?:facture|vente)|d.[eé]mission))?\s*:?|^\s*(?:\S+\s*,\s*)?le)\s*$/i;
const LIGNE_AUTRE_DATE = /[eé]ch[eé]ance|limite|avant le|livraison|commande|validit|valable|jusqu|p[eé]riode|\bau\b|retour|[eé]change|naissance|pr[eé]lev|rel[eè]ve|prochain|contrat|devis/i;
const HEURE = /(?<!\d)(?:[01]?\d|2[0-3])\s?[:h]\s?[0-5]\d(?!\d)/;
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const sansAccent = (/** @type {string} */ s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** lignes d'un scan : mots de même hauteur, de gauche à droite @param {Mot[]} mots @returns {string[]} */
export function lignesDesMots(mots) {
  /** @type {Mot[][]} */ const ls = [];
  for (const m of [...mots].sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1))) {
    const c = (m.y0 + m.y1) / 2;
    const l = ls.find((x) => x.some((n) => Math.abs((n.y0 + n.y1) / 2 - c) < Math.min(n.y1 - n.y0, m.y1 - m.y0) / 2));
    if (l) l.push(m); else ls.push([m]);
  }
  return ls.map((l) => l.sort((a, b) => a.x0 - b.x0).map((m) => m.texte).join(' '));
}

/**
 * Deux tickets côte à côte sur une même page : coupe au milieu du plus large couloir vertical sans aucun mot, entre 25 et 75 % de la
 * largeur, si les deux côtés portent chacun une ligne de total. @param {Mot[]} mots @returns {Mot[][]}
 */
export function ticketsDeLaPage(mots) {
  if (mots.length < 12) return [mots];
  const g = Math.min(...mots.map((m) => m.x0)), d = Math.max(...mots.map((m) => m.x1)), l = d - g;
  /** @type {{ x: number, vide: number } | null} */ let mieux = null;
  let fin = g;
  for (const m of [...mots].sort((a, b) => a.x0 - b.x0)) {
    const vide = m.x0 - fin, x = fin + vide / 2;
    if (vide > 0 && x > g + l * 0.25 && x < g + l * 0.75 && (!mieux || vide > mieux.vide)) mieux = { x, vide };
    fin = Math.max(fin, m.x1);
  }
  if (!mieux) return [mots];
  const coupe = mieux.x, cotes = [mots.filter((m) => m.x1 <= coupe), mots.filter((m) => m.x0 >= coupe)];
  const cote = cotes.map((c) => choisirTotal(lignesDesMots(c))?.montant);
  if (cote[0] !== undefined && cote[0] === cote[1]) return [cotes[0]]; // même total des deux côtés : une seule pièce (facture et son reçu), lue une fois
  return cotes.every((c) => c.length >= 8 && lignesDesMots(c).some((t) => LIGNE_TOTAL.test(t) && montants(t).length)) ? cotes : [mots];
}

/** montants au centime écrits dans un texte (« 1 234,56 », « 12.30 ») @param {string} t */
export function montants(t) {
  /** @type {number[]} */ const out = [];
  for (const m of t.matchAll(/(?<![\d.,])(\d{1,3}(?:[ .\u00a0]\d{3})+|\d+)\s?[.,]\s?(\d{2})(?!\d|[.,]\d)/g)) out.push(Number(m[1].replace(/\D/g, '')) * 100 + Number(m[2]));
  return out.filter((c) => Number.isSafeInteger(c));
}

/** dates valides écrites dans un texte, avec ce qui les précède sur la ligne @param {string} t @returns {{ date: string, avant: string }[]} */
function datesSituees(t) {
  /** @type {{ date: string, avant: string }[]} */ const out = [];
  const poser = (/** @type {string} */ a, /** @type {number} */ m, /** @type {number} */ j, /** @type {number} */ i) => {
    const iso = `${a.length === 2 ? `20${a}` : a}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`, d = new Date(`${iso}T12:00:00Z`);
    if (Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === iso) out.push({ date: iso, avant: t.slice(Math.max(0, i - 60), i) });
  };
  // l'heure d'un ticket est parfois collée à l'année (« 12/07/202518:04 »)
  for (const m of t.matchAll(/(?<!\d|\d[/.-])(\d{1,2})\s?([/.-])\s?(\d{2})\s?\2\s?(20\d{2}|\d{2}(?!\d))(?=\D|$|\d{1,2}[:h]\d{2})/g)) poser(m[4], Number(m[3]), Number(m[1]), m.index);
  for (const m of t.matchAll(/(?<!\d)(20\d{2})-(\d{2})-(\d{2})(?!\d)/g)) poser(m[1], Number(m[2]), Number(m[3]), m.index);
  for (const m of t.matchAll(/(?<!\d)(\d{1,2})(?:er)?\s*(\p{L}{3,9})\s*(20\d{2})(?!\d)/gu)) { const k = MOIS.indexOf(sansAccent(m[2])); if (k >= 0) poser(m[3], k + 1, Number(m[1]), m.index); }
  return out;
}
/** dates valides écrites dans un texte, AAAA-MM-JJ @param {string} t */
export const dates = (t) => t.split('\n').flatMap((l) => datesSituees(l).map((x) => x.date));

/** h est-il le hors taxe de t (t − h lu lui aussi, et TVA à un taux français, à un centime d'arrondi près) ? @param {number} h @param {number} t @param {Set<number>} vus */
export const estHorsTaxe = (h, t, vus) => h < t && vus.has(t - h) && TAUX.some((r) => Math.abs(h * r - (t - h) * 1000) <= 1000);

/** lignes utiles d'une pièce : montants des lignes de total (hors taxe et lignes écartées exclus) et du net à payer @param {string[]} lignes */
function totauxLus(lignes) {
  const bonnes = lignes.filter((l) => !LIGNE_ECARTEE.test(l));
  const ht = new Set(lignes.filter((l) => LIGNE_HT.test(l) && !LIGNE_TTC.test(l)).flatMap(montants));
  // ligne « HT TVA TTC » : le plus grand montant est la somme des autres, lui seul est un total
  const deLigne = (/** @type {string} */ l) => { const ms = montants(l), g = Math.max(...ms); return ms.length > 2 && ms.reduce((a, b) => a + b, 0) === 2 * g ? [g] : ms; };
  const de = (/** @type {RegExp} */ re) => new Set(bonnes.filter((l) => re.test(l)).flatMap(deLigne).filter((m) => m > 0 && !ht.has(m)));
  return { tous: bonnes.flatMap(montants), vus: new Set(lignes.flatMap(montants)), cles: de(LIGNE_TOTAL), net: de(LIGNE_NET) };
}

/**
 * Total d'un scan lu par un seul lecteur ; null si aucun n'est prouvé, si plusieurs le sont, ou si le net à payer imprimé n'en est pas un.
 * @param {string[]} lignes @returns {{ montant: number, preuve: 'tva' | 'repete' } | null}
 */
export function choisirTotal(lignes) {
  const { tous, vus, cles, net } = totauxLus(lignes);
  const tva = new Set([...cles].filter((t) => [...vus].some((h) => estHorsTaxe(h, t, vus))));
  const parts = new Set([...tva].flatMap((t) => [...vus].filter((h) => estHorsTaxe(h, t, vus)).flatMap((h) => [h, t - h])));
  const prouves = [...cles].filter((t) => !parts.has(t) && (tva.has(t) || tous.filter((x) => x === t).length >= 2));
  // remise, avoir ou acompte imprimé et net à payer illisible : le total avant déduction n'est pas une preuve
  if (!net.size && lignes.some((l) => LIGNE_NET.test(l) && !dates(l).length) && lignes.some((l) => /remise|avoir\b|acompte|d[eé]duction/i.test(l) && montants(l).length)) return null;
  const retenus = net.size ? prouves.filter((t) => net.has(t)) : prouves;
  return retenus.length === 1 ? { montant: retenus[0], preuve: tva.has(retenus[0]) ? 'tva' : 'repete' } : null;
}

/** dates d'une pièce entre les bornes, sans celles d'une échéance, d'une période, d'une livraison… @param {string[]} lignes @param {{ min: string, max: string }} bornes */
function datesDePiece(lignes, { min, max }) {
  const lues = lignes.flatMap((l) => datesSituees(l).map((x) => ({ l, ...x }))).filter((x) => x.date >= min && x.date <= max);
  return { dites: lues.filter((x) => DATE_DE_PIECE.test(x.avant) && !/[eé]ch[eé]ance|limite|avant|livraison|valable|jusqu/i.test(x.avant)), autres: lues.filter((x) => !LIGNE_AUTRE_DATE.test(x.l)) };
}

/**
 * Date de la pièce lue par un seul lecteur ; null si aucune ou plusieurs possibles : date annoncée comme celle de la pièce, sinon seule
 * date imprimée avec une heure (ticket), sinon seule date de la pièce. Jamais une échéance, une période, une livraison, même seule.
 * @param {string[]} lignes @param {{ min: string, max: string }} bornes AAAA-MM-JJ : hors d'elles, une date n'est jamais retenue
 */
export function choisirDate(lignes, bornes) {
  const { dites, autres } = datesDePiece(lignes, bornes), ticket = autres.filter((x) => HEURE.test(x.l));
  const s = new Set((dites.length ? dites : ticket.length ? ticket : autres).map((x) => x.date));
  return s.size === 1 ? [...s][0] : null;
}

/**
 * Un ticket ou une facture : total et date choisis chez le lecteur 2, confirmés par le lecteur 1 : même montant sur une ligne de total,
 * sans qu'il prouve un autre total ; même date, hors échéance ou période, sans qu'il en choisisse une autre.
 * @param {string[]} lignes2 @param {string} texte1 @param {{ min: string, max: string }} bornes dates possibles : du début de l'exercice d'avant à aujourd'hui
 */
export function lirePiece(lignes2, texte1, bornes) {
  const lignes1 = texte1.split('\n'), lus1 = totauxLus(lignes1), t = choisirTotal(lignes2), d = choisirDate(lignes2, bornes), t1 = choisirTotal(lignes1), d1 = choisirDate(lignes1, bornes);
  /** @type {string[]} */ const raisons = [];
  if (!t) raisons.push('total-non-prouve'); else if (!lus1.cles.has(t.montant) || (lus1.net.size && !lus1.net.has(t.montant)) || (t1 && t1.montant !== t.montant)) raisons.push('total-desaccord');
  if (!d) raisons.push('date-incertaine'); else if (!porteDate(lignes1, d, bornes) || (d1 && d1 !== d)) raisons.push('date-desaccord');
  return { montant: t ? t.montant : null, preuve: t ? t.preuve : null, date: d, sur: !raisons.length, raisons };
}
/** la date est-elle lue comme une date de pièce ? @param {string[]} lignes @param {string} d @param {{ min: string, max: string }} bornes */
const porteDate = (lignes, d, bornes) => { const { dites, autres } = datesDePiece(lignes, bornes); return [...dites, ...autres].some((x) => x.date === d); };

/**
 * Montant ET date déjà notés (lus une première fois par ailleurs) retrouvés par UN lecteur : montant sur une ligne de total, date de
 * pièce (ni échéance ni période). @param {string[]} lignes @param {number} montant centimes @param {string} date
 */
export const pieceRetrouvee = (lignes, montant, date) => totauxLus(lignes).cles.has(montant) && porteDate(lignes, date, { min: date, max: date });
