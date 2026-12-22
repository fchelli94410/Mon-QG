// Texte d'un scan lu par deux lecteurs indépendants (feuille de route, action 14 ; choix de l'utilisateur du 22/12/2026). Fonctions pures,
// sans réseau ni programme lancé. Lecteur 1 : tesseract (compta/preuves/ocr-page.js) ; lecteur 2 : RapidOCR (compta/preuves/ocr2.py).
// Ici, aucune valeur n'est choisie : une pièce DÉJÀ notée (lue une première fois par noter_pieces) est retrouvée, ou non, dans le texte
// d'un lecteur. La banque reste le juge du paiement (compta/preuves/joindre.js). Choisir seul le total et la date d'un scan jamais
// noté est un autre lot (relecture 2 de « scans-1 » : règles pas assez sûres).

/** @typedef {{ texte: string, x0: number, y0: number, x1: number, y1: number }} Mot */

/** ligne d'un total ou d'un paiement */
const LIGNE_TOTAL = /total|[aà]\s*(?:payer|r[eé]gler)|t\.?\s?t\.?\s?c\b|carte|\bcb\b|r[eé]gl[eé]|montant|pr[eé]lev|solde/i;
/** lignes dont le montant n'est jamais celui de la pièce : fidélité, espèces données et rendues, remise, report, acompte, nombre d'articles, TVA seule, solde précédent */
const LIGNE_ECARTEE = /fid[eé]lit|cagnotte|points?\b|\bdont\b|rendu|montant\s+remis|remises?\s*(?:[:\d-]|client|exception|fid|imm)|re[cç]u\b|monnaie|esp[eè]ces|articles?\b|report|sous.?total|acompte|avoir\b|[eé]conomi|avantage|capital|rappel|interm[eé]diaire|promotions?\b|cr[eé]dit disponible|(?:total|montant)[^\d]*\b(?:t\.?v\.?a|taxes?)\b(?!.*t\.?t\.?c)|(?:solde|total|montant)\s+(?:pr[eé]c[eé]dent|ant[eé]rieur)/i;
/** ligne d'un total hors taxe : son montant n'est jamais le montant payé */
const LIGNE_HT = /hors\s*(?:tva|taxe)|\bh\.?\s?t\b/i;
const LIGNE_TTC = /t\.?\s?t\.?\s?c\b|taxes?\s+comprises/i;
// ce qui précède la date dit qu'elle est celle de la pièce : « facture (n° …) du », « éditée le », « date : », « Paris, le », « le » en tête
const DATE_DE_PIECE = /(?:factur\S*(?:\s+(?:n\S*\s*)?\S*\d\S*)?\s+du|[eé]dit[eé]+e?\s+le|[eé]mise?\s+le|\bdate(?:\s+(?:de\s+(?:la\s+)?(?:facture|vente)|d.[eé]mission))?\s*:?|^\s*(?:\S+\s*,\s*)?le)\s*$/i;
const LIGNE_AUTRE_DATE = /[eé]ch[eé]ance|limite|avant le|livraison|commande|validit|valable|jusqu|p[eé]riode|\bau\b|retour|[eé]change|naissance|pr[eé]lev|rel[eè]ve|prochain|contrat|devis/i;
const AVANT_AUTRE_DATE = /[eé]ch[eé]ance|limite|avant|livraison|valable|jusqu|pr[eé]lev/i;
const HEURE = /(?<!\d)(?:[01]?\d|2[0-3])\s?[:h]\s?[0-5]\d(?!\d)/;
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const sansAccent = (/** @type {string} */ s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** lignes d'un scan et leur place : mots de même hauteur, de gauche à droite @param {Mot[]} mots @returns {Mot[]} */
export function lignesSituees(mots) {
  /** @type {Mot[][]} */ const ls = [];
  for (const m of [...mots].sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1))) {
    const c = (m.y0 + m.y1) / 2;
    const l = ls.find((x) => x.some((n) => Math.abs((n.y0 + n.y1) / 2 - c) < Math.min(n.y1 - n.y0, m.y1 - m.y0) / 2));
    if (l) l.push(m); else ls.push([m]);
  }
  return ls.map((l) => ({ texte: l.sort((a, b) => a.x0 - b.x0).map((m) => m.texte).join(' '), x0: Math.min(...l.map((m) => m.x0)), y0: Math.min(...l.map((m) => m.y0)),
    x1: Math.max(...l.map((m) => m.x1)), y1: Math.max(...l.map((m) => m.y1)) }));
}
/** texte des lignes d'un scan @param {Mot[]} mots @returns {string[]} */
export const lignesDesMots = (mots) => lignesSituees(mots).map((l) => l.texte);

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
  return cotes.every((c) => c.length >= 8 && lignesDesMots(c).some((t) => LIGNE_TOTAL.test(t) && montants(t).length)) ? cotes : [mots];
}

/** montants au centime écrits dans un texte (« 12,30 », « 12.30 », espace ou point entre les milliers) @param {string} t */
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

/** montants des lignes de total d'une pièce, hors taxe et lignes écartées exclus @param {string[]} lignes */
export function totauxLus(lignes) {
  const bonnes = lignes.filter((l) => !LIGNE_ECARTEE.test(l));
  const ht = new Set(lignes.filter((l) => LIGNE_HT.test(l) && !LIGNE_TTC.test(l)).flatMap(montants));
  // ligne « HT TVA TTC » : le plus grand montant est la somme des autres, lui seul est un total
  const deLigne = (/** @type {string} */ l) => { const ms = montants(l), g = Math.max(...ms); return ms.length > 2 && ms.reduce((a, b) => a + b, 0) === 2 * g ? [g] : ms; };
  return new Set(bonnes.filter((l) => LIGNE_TOTAL.test(l)).flatMap(deLigne).filter((m) => m > 0 && !ht.has(m)));
}

/** dates d'une pièce, sans celles d'une échéance, d'un prélèvement, d'une période, d'une livraison… (dites sur la ligne ou sur la ligne d'avant) @param {string[]} lignes */
export function datesDePiece(lignes) {
  // « le 03/05/2025 » ou « date : … » seuls ne disent pas de quoi : la ligne d'avant, sans date, peut annoncer une échéance
  const annoncee = (/** @type {number} */ i) => i > 0 && LIGNE_AUTRE_DATE.test(lignes[i - 1]) && !dates(lignes[i - 1]).length;
  return lignes.flatMap((l, i) => datesSituees(l).filter(({ avant }) => {
    if (!DATE_DE_PIECE.test(avant)) return !LIGNE_AUTRE_DATE.test(l) && !annoncee(i);
    return !AVANT_AUTRE_DATE.test(avant) && (/factur|[eé]dit|[eé]mis|vente/i.test(avant) || !annoncee(i));
  }).map((x) => ({ date: x.date, ticket: HEURE.test(l) })));
}

/**
 * Montant ET date déjà notés retrouvés dans le texte d'UN ticket ou d'UNE page chez UN lecteur : montant sur une ligne de total, date de
 * pièce (ni échéance ni période). Deux dates de ticket différentes (date et heure) = deux tickets l'un sous l'autre : non retrouvé.
 * @param {string[]} lignes @param {number} montant centimes @param {string} date AAAA-MM-JJ
 */
export function pieceRetrouvee(lignes, montant, date) {
  const ds = datesDePiece(lignes);
  return totauxLus(lignes).has(montant) && ds.some((x) => x.date === date) && new Set(ds.filter((x) => x.ticket).map((x) => x.date)).size <= 1;
}
