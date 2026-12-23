// Écran « Papiers à valider », lot tickets-1 : place d'un ticket sur une page qui en porte plusieurs. Fonctions pures, sans réseau.
// La place et les deux lectures viennent de deux lecteurs séparés (outil noter_places_tickets), jamais d'un programme : désigner le bon
// ticket d'après l'OCR a été refusé trois fois. La marque ne sert QU'À L'ÉCRAN : ni la pièce notée, ni sa preuve, ni son lien avec la
// banque ne la lisent ; un ticket « plus demandé » reste « à prouver ». Limite : que les deux lecteurs soient vraiment séparés n'est pas vérifiable ici.
import { dates, datesDePiece, montants, totauxLus } from './lecture-scan.js';
import { MAX_CHOIX, valeurOk } from './a-valider.js';

/** marques d'un fichier : { maj, marques: { <clé de réponse>: Marque } } */
export const CLE_PLACES = 'places-tickets:';
/** champ dit effacé par un lecteur, en toutes lettres */
export const EFFACE = 'effacé';
/** @typedef {[number, number, number, number]} Zone gauche, haut, droite, bas, en parts de la page telle que le PDF s'ouvre (0 à 1) */
/** @typedef {{ lecteur: string, montant?: number | string, date?: string }} Lecture montant en centimes */
/** @typedef {{ demander: boolean, page: number | null, zone: Zone | null, lectures: Lecture[], le: string }} Marque */
const COTE_MIN = 0.03, MEME = 2 / 3, RECOUVRE = 1 / 5, MARGE = 0.02;

const aire = (/** @type {number[]} */ z) => Math.max(0, z[2] - z[0]) * Math.max(0, z[3] - z[1]);
const commun = (/** @type {number[]} */ a, /** @type {number[]} */ b) => aire([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);
/** place lisible : dans la page, assez grande @param {any} z @returns {z is Zone} */
export const zoneOk = (z) => Array.isArray(z) && z.length === 4 && z.every((x) => Number.isFinite(x) && x >= 0 && x <= 1) && z[2] - z[0] >= COTE_MIN && z[3] - z[1] >= COTE_MIN;
/** deux places du même ticket @param {Zone} a @param {Zone} b */
export const memePlace = (a, b) => commun(a, b) >= MEME * Math.max(aire(a), aire(b));
/** places de deux tickets qui se marchent dessus @param {Zone} a @param {Zone} b */
export const seRecouvrent = (a, b) => commun(a, b) > RECOUVRE * Math.min(aire(a), aire(b));

/** marque lisible, sinon null (écran comme avant) @param {any} m @returns {Marque | null} */
export function marqueLisible(m) {
  if (!m || typeof m !== 'object' || typeof m.demander !== 'boolean' || !Array.isArray(m.lectures)) return null;
  if (m.zone !== null && !(zoneOk(m.zone) && Number.isInteger(m.page) && m.page >= 1)) return null;
  return m;
}

/** lecture mal écrite (ni valeur, ni « effacé »), ou null @param {any[]} lectures @param {string} aujourdhui */
export function malLue(lectures, aujourdhui) {
  const champ = /** @type {const} */ (['montant', 'date']).find((c) => lectures.some((l) => l[c] !== EFFACE && !valeurOk(c, l[c], aujourdhui)));
  return champ ? `${champ} : chaque lecteur écrit la valeur lue ou « ${EFFACE} »` : null;
}

/** pourquoi un ticket bien lu doit rester demandé, ou null : chaque champ est lu pareil par les deux et égal à la note, ou dit effacé par les deux ;
 * une date absente de la note suffit si les deux la lisent pareil @param {any} p pièce notée @param {any[]} lectures */
export function resteDemande(p, lectures) {
  const note = { montant: p.montant ? Math.abs(p.montant) : null, date: p.date || null };
  for (const champ of /** @type {const} */ (['montant', 'date'])) {
    const [a, b] = lectures.map((l) => l[champ]);
    if (a !== b) return `${champ} : les deux lecteurs ne lisent pas pareil`;
    if (a === EFFACE) continue;
    if (note[champ] === null ? champ === 'montant' : note[champ] !== a) return `${champ} : lecture différente de la note`;
  }
  return null;
}

/** place sur la page redressée de `deg` degrés dans le sens des aiguilles @param {Zone} z @param {number} deg @returns {Zone} */
export function zoneDroite([a, b, c, d], deg) {
  return deg === 90 ? [1 - d, a, 1 - b, c] : deg === 180 ? [1 - c, 1 - d, 1 - a, 1 - b] : deg === 270 ? [b, 1 - c, d, 1 - a] : [a, b, c, d];
}
/** place montrée : une petite marge pour ne rien couper @param {Zone} z @returns {Zone} */
export const avecMarge = (z) => [Math.max(0, z[0] - MARGE), Math.max(0, z[1] - MARGE), Math.min(1, z[2] + MARGE), Math.min(1, z[3] + MARGE)];

/** « en haut à gauche » ; un ticket qui prend toute la largeur ou toute la hauteur n'a pas de côté @param {Zone} z sur la page redressée */
export function motsDePlace([x0, y0, x1, y1]) {
  const cote = (/** @type {number} */ a, /** @type {number} */ b, /** @type {string[]} */ [debut, fin]) => (b - a > 0.7 ? '' : (a + b) / 2 < 0.4 ? debut : (a + b) / 2 > 0.6 ? fin : 'au milieu');
  const h = cote(y0, y1, ['en haut', 'en bas']), l = cote(x0, x1, ['à gauche', 'à droite']);
  return h === l ? h : [h, l].filter(Boolean).join(' ');
}

/**
 * Le papier tel que l'écran le montre quand la place du ticket est connue : page, cadres et forme ramenés au ticket découpé. Les questions
 * posées ne changent jamais ; seuls les choix perdent les valeurs des autres tickets de la page. Ce que les deux lecteurs ont lu est toujours
 * proposé (relecture, GRAVE : la note seule aurait été montrée comme sûre) ; s'ils n'ont rien pu lire, les choix de la page restent.
 * @param {any} q résultat de questionsDe @param {any} p pièce notée @param {any} pl place-ocr:<sha> ou null @param {Marque | null} m @param {any} [s] texte-ocr:<sha>
 */
export function montrerTicket(q, p, pl, m, s = null) {
  if (!m || !m.zone) return q;
  const P = pl && Array.isArray(pl.pages) ? pl.pages.find((/** @type {any} */ x) => x.page === m.page) : null, deg = P ? P.deg : 0;
  const droite = zoneDroite(m.zone, deg), [x0, y0, x1, y1] = zoneDroite(avecMarge(m.zone), deg), l = x1 - x0, h = y1 - y0;
  const dedans = (/** @type {any[]} */ x) => { const cx = (x[1] + x[3]) / 2, cy = (x[2] + x[4]) / 2; return cx >= droite[0] && cx <= droite[2] && cy >= droite[1] && cy <= droite[3]; };
  const lignes = P ? P.lignes.filter(dedans) : [], textes = lignes.map((/** @type {any[]} */ x) => x[0]);
  const borne = (/** @type {number} */ v) => Math.min(1, Math.max(0, v));
  const note = /** @type {any} */ ({ montant: p.montant ? Math.abs(p.montant) : null, date: p.date || null });
  // le mot « échéance » peut être sur la ligne d'avant, absente des lignes placées : la page entière dit quelles dates sont celles d'un papier
  const page = s && m.page !== null ? [s.pages1, s.pages2].map((t) => t && t[Number(m.page) - 1]).filter(Boolean) : [], dePiece = page.length ? new Set(page.flatMap((t) => datesDePiece(t.split(/[\n\f]/)).map((x) => x.date))) : null;
  const lues = /** @type {any} */ ({ montant: [...totauxLus(textes)], date: [...new Set(datesDePiece(textes).map((x) => x.date))].filter((d) => !dePiece || dePiece.has(d)) });
  const choixDe = (/** @type {any} */ x) => { const vus = m.lectures.map((l) => /** @type {any} */ (l)[x.champ]).filter((v) => valeurOk(x.champ, v, '9999-12-31')); return [...new Set([...(note[x.champ] === null ? [] : [note[x.champ]]), ...vus, ...lues[x.champ], ...(vus.length ? [] : x.choix.map((/** @type {any} */ c) => c.valeur))])].slice(0, MAX_CHOIX); };
  return { ...q, page: m.page, deg, ratio: P && P.ratio ? (P.ratio * l) / h : null, tickets: 1, place: motsDePlace(droite), vue: [m.page, ...m.zone.map((x) => Math.round(x * 1e4))].join('-'),
    questions: q.questions.map((/** @type {any} */ x) => ({ champ: x.champ, choix: choixDe(x).map((valeur) => {
      const porte = (/** @type {string} */ t) => (x.champ === 'montant' ? montants(t).includes(valeur) : dates(t).includes(valeur)), avant = x.choix.find((/** @type {any} */ c) => c.valeur === valeur);
      const sur = (/** @type {string} */ t) => (x.champ === 'montant' ? totauxLus([t]).has(valeur) : datesDePiece([t]).some((d) => d.date === valeur));
      const li = lignes.find((/** @type {any[]} */ t) => sur(t[0])) || lignes.find((/** @type {any[]} */ t) => porte(t[0]));
      return { valeur, cadre: li ? [borne((li[1] - x0) / l), borne((li[2] - y0) / h), borne((li[3] - x0) / l), borne((li[4] - y0) / h)] : null, intitule: li && avant ? avant.intitule : '' };
    }) })) };
}
