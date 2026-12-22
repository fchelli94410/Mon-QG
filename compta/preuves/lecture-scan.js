// Lecture d'un scan par deux lecteurs indépendants (feuille de route, action 14 ; choix de Franck du 22/12/2026). Fonctions pures,
// sans réseau ni programme lancé. Lecteur 1 : tesseract (compta/preuves/ocr-page.js) ; lecteur 2 : RapidOCR (compta/preuves/ocr2.py).
// Une valeur n'est proposée comme sûre que si
//   total : HT + TVA = TTC au centime (taux français, à un centime d'arrondi près) et le TTC sur une ligne de total, OU le même montant écrit au moins deux
//           fois dont une sur une ligne de total ou de paiement, jamais sur une ligne hors taxe ; ET ce montant est aussi lu par l'autre lecteur ;
//   date  : une seule date possible (voir choisirDate), entre le début de l'exercice d'avant et aujourd'hui ; ET cette date est aussi
//           lue par l'autre lecteur.
// Sinon la valeur est « à valider » avec sa raison : jamais devinée (règle 2). La confiance annoncée par un lecteur n'est pas une
// preuve (mesuré le 22/12 : un numéro faux à 95 %). La banque reste le juge du paiement (compta/preuves/joindre.js).

/** @typedef {{ texte: string, x0: number, y0: number, x1: number, y1: number }} Mot */

/** taux de TVA français, en pour mille */
const TAUX = [200, 100, 55, 21];
const LIGNE_TOTAL = /total|net\s*.?\s*[aà]\s*(?:payer|r[eé]gler)|t\.?\s?t\.?\s?c\b|carte|\bcb\b|esp[eè]ces|r[eé]gl[eé]|montant|pr[eé]lev/i;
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
  if (cote[0] !== undefined && cote[0] === cote[1]) return [mots]; // même total des deux côtés : une seule pièce (facture et son reçu)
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

/** total d'un scan lu par un seul lecteur @param {string[]} lignes @returns {{ montant: number, preuve: 'tva' | 'repete' } | null} */
export function choisirTotal(lignes) {
  const ht = new Set(lignes.filter((l) => LIGNE_HT.test(l) && !LIGNE_TTC.test(l)).flatMap(montants));
  const tous = lignes.flatMap(montants), cles = new Set(lignes.filter((l) => LIGNE_TOTAL.test(l)).flatMap(montants).filter((m) => !ht.has(m))), vus = new Set(tous);
  const tva = [...cles].filter((t) => [...vus].some((h) => estHorsTaxe(h, t, vus)));
  if (tva.length) return { montant: Math.max(...tva), preuve: 'tva' };
  const rep = [...cles].filter((t) => t > 0 && tous.filter((x) => x === t).length >= 2);
  return rep.length ? { montant: Math.max(...rep), preuve: 'repete' } : null;
}

/**
 * Date de la pièce lue par un seul lecteur ; null si aucune ou plusieurs possibles : date annoncée comme celle de la pièce, sinon seule
 * date de la pièce, sinon seule date imprimée avec une heure (ticket), sinon seule date hors échéance, période, livraison…
 * @param {string[]} lignes @param {{ min: string, max: string }} bornes AAAA-MM-JJ : hors d'elles, une date n'est jamais retenue
 */
export function choisirDate(lignes, { min, max }) {
  const lues = lignes.flatMap((l) => datesSituees(l).map((x) => ({ l, ...x }))).filter((x) => x.date >= min && x.date <= max);
  const seule = (/** @type {typeof lues} */ xs) => { const s = new Set(xs.map((x) => x.date)); return s.size === 1 ? [...s][0] : null; };
  const dites = lues.filter((x) => DATE_DE_PIECE.test(x.avant));
  if (dites.length) return seule(dites);
  const ticket = lues.filter((x) => HEURE.test(x.l));
  return seule(lues) || (ticket.length ? seule(ticket) : seule(lues.filter((x) => !LIGNE_AUTRE_DATE.test(x.l))));
}

/**
 * Un ticket ou une facture : total et date choisis chez le lecteur 2, confirmés par le lecteur 1.
 * @param {string[]} lignes2 @param {string} texte1 @param {{ min: string, max: string }} bornes dates possibles : du début de l'exercice d'avant à aujourd'hui
 */
export function lirePiece(lignes2, texte1, bornes) {
  const t = choisirTotal(lignes2), d = choisirDate(lignes2, bornes);
  /** @type {string[]} */ const raisons = [];
  if (!t) raisons.push('total-non-prouve'); else if (!montants(texte1).includes(t.montant)) raisons.push('total-desaccord');
  if (!d) raisons.push('date-incertaine'); else if (!dates(texte1).includes(d)) raisons.push('date-desaccord');
  return { montant: t ? t.montant : null, preuve: t ? t.preuve : null, date: d, sur: !raisons.length, raisons };
}
