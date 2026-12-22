// Écran « Papiers à valider » (feuille de route, action 14 ; écran validé par l'utilisateur le 22/12/2026). Fonctions pures, sans réseau.
// Une pièce notée dont ni le montant ni la date n'ont été prouvés par un lecteur devient une ou deux questions : « le total ? », « la
// date ? ». Une réponse est gardée à part (réponses de l'année) et posée PAR-DESSUS la pièce notée, jamais écrite dedans : l'annuler
// suffit à revenir en arrière. La pièce validée suit alors les mêmes règles qu'une pièce retrouvée par un lecteur de scans
// (montant_ocr) : montant_verifie reste faux et la banque reste le juge du paiement (compta/preuves/joindre.js).
import { net } from './joindre.js';
import { dates, datesDePiece, montants, totauxLus } from './lecture-scan.js';

/** réponses d'une année : { reponses: { <clé de réponse>: { champs, montant?, date?, inconnu?, le } } } */
export const CLE_REPONSES = 'reponses-scans:';
/** valeurs proposées au plus pour une question */
export const MAX_CHOIX = 3;
/** pièces sans paiement propre : jamais une question */
const SANS_QUESTION = new Set(['devis', 'contrat', 'tableau-pret']);
const JOUR = /^\d{4}-\d\d-\d\d$/;
/** @typedef {'montant' | 'date'} Champ */
/** @typedef {{ champs: Champ[], montant?: number, date?: string, inconnu?: boolean, sans_montant?: boolean, le: string }} Reponse champs = questions posées ; sans_montant = « pas de montant sur ce papier » */

/** clé d'une réponse : le contenu du fichier, la pièce, ce qui était noté (une pièce notée autrement est une autre question ; relecture : page et vendeur compris) @param {any} p */
export const cleReponse = (p) => [p.empreinte_fichier, p.rang, p.montant ?? '', p.date ?? '', p.page ?? '', net(p.vendeur)].join(':');
/** toutes les questions de la pièce ont une réponse connue @param {Reponse | undefined | null} r */
export const repondue = (r) => !!r && r.inconnu !== true && Array.isArray(r.champs) && r.champs.length > 0 && (r.sans_montant === true || r.champs.every((c) => r[c] !== undefined));
/** papiers souvent sans aucun montant (lettre d'information, attestation) : notés sans montant, ils n'ont rien à demander */
const SANS_MONTANT = new Set(['attestation', 'assurance']);
/** pièce sans preuve de lecture : une réponse de l'utilisateur s'y applique toujours @param {any} p */
export const sansPreuve = (p) => p.montant_verifie !== true && p.montant_ocr !== true && !!p.empreinte_fichier && !SANS_QUESTION.has(String(p.type));
/** pièce sans preuve qui devient une question @param {any} p */
export const enDoute = (p) => sansPreuve(p) && !(SANS_MONTANT.has(String(p.type)) && !p.montant);

/** pièce avec la réponse de l'utilisateur posée dessus ; pas de réponse complète = la pièce telle quelle @param {any} p @param {Record<string, Reponse>} reponses */
export function avecReponse(p, reponses) {
  const r = sansPreuve(p) ? reponses[cleReponse(p)] : null;
  if (!r || !repondue(r)) return p;
  // papier sans montant : aucun lien avec la banque, dans aucun total
  if (r.sans_montant === true) return { ...p, montant: null, ocr_par: 'utilisateur', note: { montant: p.montant ?? null, date: p.date ?? null } };
  const signe = p.montant < 0 || p.type === 'avoir' ? -1 : 1;
  return { ...p, montant: r.montant === undefined ? p.montant : signe * r.montant, date: r.date ?? p.date, montant_ocr: true, ocr_par: 'utilisateur', note: { montant: p.montant ?? null, date: p.date ?? null } };
}

/** lettres et chiffres seulement @param {string} t */
const serre = (t) => t.toUpperCase().replace(/[^A-Z0-9]/g, '');
/** numéro noté sans son annotation entre parenthèses (« 1 chiffre masqué ») @param {any} numero */
const numeroNu = (numero) => String(numero || '').replace(/\s*\(.*$/, '').trim();
/** numéro ENTIER lu sur une seule ligne, magasin et ticket compris ; bornes : un chiffre de plus = un autre numéro @param {any} numero @param {string[]} lignes */
function numeroLu(numero, lignes) {
  const n = serre(numeroNu(numero));
  // séparateurs libres entre les caractères : « 12-345 », « 12 345 », « 12345 »
  const re = n && new RegExp(`(?<![A-Z0-9])${[...n].join('[^A-Z0-9]{0,3}')}(?![A-Z0-9])`);
  return !!re && lignes.some((l) => re.test(l.toUpperCase()));
}

/**
 * Moitié de la page qui porte CE papier quand deux tickets y sont côte à côte (lot scans-2h) : la seule où sont lues au moins deux de ses trois marques
 * (numéro entier, total, date de pièce). Une seule marque ne suffit jamais : même magasin, même prix ou même jour peuvent être ceux de l'autre ticket
 * quand le bon est mal lu (relectures 1 et 2, GRAVE). Sinon null : l'écran dit « un des deux tickets ».
 * @param {any} p pièce notée @param {string[]} zones texte de chaque moitié @returns {number | null}
 */
export function zoneDuPapier(p, zones) {
  if (zones.length !== 2) return null;
  const lignes = zones.map((z) => z.split('\n')), numero = lignes.map((l) => numeroLu(p.numero, l));
  const sures = [0, 1].filter((i) => {
    const total = Number.isInteger(p.montant) && p.montant !== 0 && totauxLus(lignes[i]).has(Math.abs(p.montant)), date = !!p.date && datesDePiece(lignes[i]).some((x) => x.date === p.date);
    // numéro lu seulement dans l'autre moitié : marques contraires
    return Number(numero[i]) + Number(total) + Number(date) >= 2 && (numero[i] || !numero[1 - i]);
  });
  return sures.length === 1 ? sures[0] : null;
}

/** part de la largeur de la page où est cette moitié, coupée au milieu du blanc entre les deux tickets ; null si les lignes placées ne le disent pas @param {any[]} lignes @param {number} zone @returns {number[] | null} */
function coteDe(lignes, zone) {
  const g = lignes.filter((l) => l[5] === 0).map((l) => l[3]), d = lignes.filter((l) => l[5] === 1).map((l) => l[1]);
  if (!g.length || !d.length) return null;
  const fin = Math.max(...g), debut = Math.min(...d);
  if (fin > debut) return null;
  const coupe = Math.round(((fin + debut) / 2) * 1e4) / 1e4;
  return zone === 0 ? [0, coupe] : [coupe, 1];
}

/** lignes de la page notée, un tableau par lecteur ; vide si la page n'est pas sûre (lot de papiers sans page notée) ; zone = moitié de ce papier, si elle est sûre
 * @param {any} p @param {any} s texte-ocr @returns {{ page: number | null, zones: number, zone: number | null, lecteurs: string[][] }} */
function pageLue(p, s) {
  const nb = s ? s.pages1.length : 0, page = Number.isInteger(p.page) && p.page >= 1 ? p.page : nb === 1 ? 1 : null;
  // relecture (GRAVE) : page inconnue = dite inconnue, jamais la première
  if (!s || page === null || page > nb) return { page: s && page !== null && page > nb ? null : page, zones: 0, zone: null, lecteurs: [] };
  const zones = s.pages2[page - 1].split('\f'), zone = zoneDuPapier(p, zones);
  // moitié sûre : seul son texte compte (le lecteur 1 ne sépare pas les deux tickets)
  if (zone !== null) return { page, zones: 2, zone, lecteurs: [zones[zone].split('\n')] };
  return { page, zones: zones.length, zone, lecteurs: [...zones, s.pages1[page - 1]].map((t) => t.split('\n')) };
}

/** numéro noté, montré seulement s'il est lu sur la page (un numéro noté d'un autre papier tromperait) ; page pas lue par le robot : tel que noté
 * @param {any} p @param {any} s texte-ocr @returns {string | null} */
export function numeroSur(p, s) {
  const { lecteurs } = pageLue(p, s), n = numeroNu(p.numero);
  return n && (!lecteurs.length || lecteurs.some((l) => numeroLu(n, l))) ? n : null;
}

/** ligne utile à l'écran : elle porte un montant ou une date (les autres ne sont pas rangées) @param {string} t */
export const ligneUtile = (t) => montants(t).length > 0 || dates(t).length > 0;

/** ligne de la page qui porte une valeur : d'abord une ligne qu'un lecteur prend pour un total ou une date de pièce @param {any[]} lignes @param {Champ} champ @param {any} valeur */
function ligneDe(lignes, champ, valeur) {
  const a = (/** @type {string} */ t) => (champ === 'montant' ? montants(t).includes(valeur) : dates(t).includes(valeur));
  const sur = (/** @type {string} */ t) => (champ === 'montant' ? totauxLus([t]).has(valeur) : datesDePiece([t]).some((x) => x.date === valeur));
  return lignes.find((x) => sur(x[0])) || lignes.find((x) => a(x[0])) || null;
}

/** mots imprimés devant un montant (« NET A PAYER ») : aide à choisir entre deux totaux @param {string} t */
const intitule = (t) => (/^[^\d]{0,60}/.exec(t) || [''])[0].replace(/[\s:.*€=-]+$/, '').trim().slice(0, 24);

/**
 * Questions d'une pièce en doute. Un champ noté qu'un lecteur retrouve n'est pas redemandé, sauf si la page porte plusieurs tickets.
 * page null = page inconnue : l'écran fait feuilleter le papier. dejaPoses = questions déjà posées pour cette pièce : gardées même si un
 * lecteur a retrouvé la valeur depuis (relecture : sinon le papier ne serait jamais fini).
 * @param {any} p pièce notée (sans réponse posée dessus) @param {any} s texte-ocr:<sha> ou null @param {any} pl place-ocr:<sha> ou null @param {Champ[]} [dejaPoses]
 * tickets = nombre de tickets côte à côte sur la page ; cote = part de la largeur où est celui-ci, si c'est sûr.
 * @returns {{ page: number | null, deg: number, ratio: number | null, tickets: number, cote: number[] | null, questions: { champ: Champ, choix: { valeur: any, cadre: number[] | null, intitule: string }[] }[] }}
 */
export function questionsDe(p, s, pl, dejaPoses = []) {
  const { page, zones, zone, lecteurs } = pageLue(p, s), P = pl && Array.isArray(pl.pages) ? pl.pages.find((/** @type {any} */ x) => x.page === page) : null;
  const placees = P ? P.lignes.filter((/** @type {any[]} */ l) => zone === null || l[5] === zone) : [];
  const tot = lecteurs.map((l) => [...totauxLus(l)]), dat = lecteurs.map((l) => datesDePiece(l));
  const seul = (zones === 1 || zone !== null) && dat.every((ds) => new Set(ds.filter((x) => x.ticket).map((x) => x.date)).size <= 1);
  const note = { montant: Number.isInteger(p.montant) && p.montant ? Math.abs(p.montant) : null, date: JOUR.test(String(p.date || '')) ? p.date : null };
  const lus = { montant: tot, date: dat.map((ds) => [...new Set(ds.map((x) => x.date))]) };
  const champs = /** @type {Champ[]} */ (['montant', 'date']);
  // montant et date chacun retrouvés, mais pas par le même lecteur : le total est redemandé (sinon la pièce n'aurait aucune question)
  const trouve = (/** @type {Champ} */ c) => seul && note[c] !== null && lus[c].some((l) => /** @type {any[]} */ (l).includes(note[c]));
  const poser = champs.filter((c) => !trouve(c) || dejaPoses.includes(c));
  return { page, deg: P ? P.deg : 0, ratio: P ? P.ratio : null, tickets: zones, cote: P && zone !== null ? coteDe(P.lignes, zone) : null, questions: (poser.length ? poser : [champs[0]]).map((champ) => {
    /** @type {Map<any, number>} */ const voix = new Map();
    for (const l of lus[champ]) for (const v of l) voix.set(v, (voix.get(v) || 0) + 1);
    const vus = [...voix].sort((a, b) => b[1] - a[1]).map(([v]) => v).filter((v) => v !== note[champ]);
    return { champ, choix: [...(note[champ] === null ? [] : [note[champ]]), ...vus].slice(0, MAX_CHOIX).map((valeur) => {
      const l = ligneDe(placees, champ, valeur);
      return { valeur, cadre: l ? l.slice(1, 5) : null, intitule: l && champ === 'montant' ? intitule(l[0]) : '' };
    }) };
  }) };
}

/** valeur reçue acceptable : montant en centimes de 0,01 € à un million, date réelle, pas après aujourd'hui @param {Champ} champ @param {any} v @param {string} aujourdhui */
export function valeurOk(champ, v, aujourdhui) {
  if (champ === 'montant') return Number.isInteger(v) && v > 0 && v <= 100000000;
  const d = JOUR.test(String(v)) ? new Date(`${v}T12:00:00Z`) : null;
  return !!d && Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v && v >= '2000-01-01' && v <= aujourdhui;
}
