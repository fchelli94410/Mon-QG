// Lot A77cg (étape 77, c5, 24/12/2026) : la vraie pièce d'une écriture, document, page et ligne. Le document est dit par son identifiant,
// jamais par son nom de fichier. Page et ligne seulement si le texte gardé est celui qui a été lu et si le montant est écrit à cette place ;
// sinon null. Sans document connu : « sans pièce ». Fonctions pures, montants en centimes.
import { createHash } from 'node:crypto';
import { montantEcritA } from '../faits/gerant.js';
import { dateOk } from './ligne-fec.js';

export const SANS_PIECE = 'sans pièce';
const FAIT = /^fait:gerant:([0-9a-f]{64}):o(\d+):/, DOC = /^doc:([0-9a-f]{64}):/;

/** empreinte du PDF portée par la clé d'un document @param {any} d */
export const empreinteDoc = (d) => (DOC.exec(String(d && d.doc)) || [])[1] || null;

/** empreintes des documents de plusieurs jeux @param {any[]} jeux @returns {string[]} */
export const empreintesDocs = (jeux) => [...new Set(jeux.flatMap((j) => (j && j.valeur && Array.isArray(j.valeur.docs) ? j.valeur.docs : [])).map(empreinteDoc).filter((x) => x !== null))].sort();

/** premier document du jeu qui répond, avec son identifiant, ou null @param {any} docs @param {(d: any) => boolean} bon */
function documentDe(docs, bon) {
  const d = Array.isArray(docs) ? docs.find((x) => x && bon(x)) : null;
  return d && typeof d.id === 'string' && d.id.trim() ? d : null;
}

/** pièce qui couvre tout un document (facture), ou null @param {string} type @param {any} docs @param {any} doc clé du document */
export function documentEntier(type, docs, doc) {
  const d = documentDe(docs, (x) => x.doc === doc);
  return d ? { type, doc: d.id, page: null, ligne: null } : null;
}

/**
 * Pièce d'une ligne lue sur un compte rendu ou un récapitulatif de gérant, ou null si son document est inconnu.
 * @param {any} fait clé du fait @param {any} montant montant du fait, en centimes @param {any} docs documents du jeu @param {Record<string, any> | null | undefined} textes texte gardé par empreinte de PDF
 * @returns {{ type: string, doc: string, page: number | null, ligne: number | null } | null}
 */
export function placeDuFait(fait, montant, docs, textes) {
  const m = FAIT.exec(String(fait)), d = m && documentDe(docs, (x) => empreinteDoc(x) === m[1]);
  if (!m || !d) return null;
  const nu = { type: 'compte-rendu', doc: d.id, page: null, ligne: null }, t = ((textes || {})[m[1]] || {}).texte, pos = Number(m[2]);
  if (typeof t !== 'string' || !d.texte_sha || !Number.isSafeInteger(montant) || createHash('sha256').update(t).digest('hex') !== d.texte_sha || montantEcritA(t, pos) !== Math.abs(montant)) return nu;
  const avant = t.slice(0, pos).split('\f');
  return { ...nu, page: avant.length, ligne: avant[avant.length - 1].split('\n').length };
}

// Lot dates-papiers-2 (29/12/2026) : date de papier (BOI-CF-IOR-60-40-20 § 190 : date figurant sur la pièce).
// Gérants : seulement deux places imprimées exactes, jamais « Le » ou « Fait le » ailleurs dans le papier. Tout le reste = rien.
const JOUR = '(\\d{2}/\\d{2}/\\d{4})';
// récapitulatif : « Référence : chiffres, blanc de colonne, Fait le : jj/mm/aaaa » sur une seule ligne
const RECAPITULATIF = new RegExp(`^[ \\t]*Référence[ \\t]*:[ \\t]*\\d+(?: \\d+)*[ \\t]{2,}Fait le[ \\t]*:[ \\t]*${JOUR}(?![\\d/])`, 'gmu');
// compte rendu : « Le jj/mm/aaaa » seul à droite, puis la ligne « Libellé », puis la ligne « Période du … au … »
const COMPTE_RENDU = new RegExp(`^[ \\t]{20,}Le ${JOUR}[ \\t\\r]*\\n[ \\t]*Libellé[ \\t][^\\n]*\\n[ \\t]*Période du ${JOUR} au ${JOUR}(?![\\d/])`, 'gmu');
const iso = (/** @type {string} */ x) => `${x.slice(6)}-${x.slice(3, 5)}-${x.slice(0, 2)}`;

/** date plausible pour un papier de cette période : du 1er jour de la période à n mois après, mois compris @param {any} d @param {any} periode AAAA-MM @param {number} n */
export function dateDansPeriode(d, periode, n) {
  const p = String(periode), rang = (/** @type {string} */ x) => Number(x.slice(0, 4)) * 12 + Number(x.slice(5, 7));
  if (!dateOk(d) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(p)) return false;
  return rang(d) >= rang(p) && rang(d) <= rang(p) + n;
}

/** date de papier à recopier sur une écriture, ou rien @param {any} d @returns {{ pieceDate?: string }} */
export const dateLue = (d) => (dateOk(d) ? { pieceDate: d } : {});

/**
 * Date imprimée d'un papier de gérant à l'une de ses deux places exactes, ou rien : une seule date dans tout le papier, du mois de la période ou du suivant, et la période imprimée est celle de l'écriture.
 * @param {{ type: string, doc: string } | null} ref pièce de l'écriture @param {any} docs documents du jeu @param {Record<string, any> | null | undefined} textes texte gardé par empreinte de PDF @param {any} periode AAAA-MM
 * @returns {{ pieceDate?: string }}
 */
export function dateDuPapier(ref, docs, textes, periode) {
  const d = ref ? documentDe(docs, (x) => x.id === ref.doc) : null, g = d ? (textes || {})[String(empreinteDoc(d))] || {} : {}, t = g.texte;
  if (typeof t !== 'string' || g.tronque === true || g.complet === false || docs.filter((/** @type {any} */ x) => x && x.id === d.id).length !== 1) return {};
  const texte = t.normalize('NFC'), rendus = [...texte.matchAll(COMPTE_RENDU)], dates = new Set([...rendus, ...texte.matchAll(RECAPITULATIF)].map((m) => iso(m[1]))), [seule] = dates;
  if (dates.size !== 1 || !dateDansPeriode(seule, periode, 1)) return {};
  return rendus.every((m) => iso(m[2]).slice(0, 7) === periode && iso(m[3]).slice(0, 7) === periode) ? { pieceDate: seule } : {};
}

/** nom de la pièce montré à l'écran, sans code interne @param {any} ref @param {string} quoi @param {string} periode AAAA-MM @param {string} bien */
export const pieceDite = (ref, quoi, periode, bien) => (ref ? `${quoi} ${periode.slice(5, 7)}/${periode.slice(0, 4)}, ${bien}` : SANS_PIECE);

/** nom d'un bien, ou son identifiant @param {any[]} biens @param {string} id */
export const nomDuBien = (biens, id) => { const b = biens.find((x) => x && x.id === id); return String((b && (b.nomCourt || b.nom)) || id); };
