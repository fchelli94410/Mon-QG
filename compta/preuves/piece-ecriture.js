// Lot A77cg (étape 77, c5, 24/12/2026) : la vraie pièce d'une écriture, document, page et ligne. Le document est dit par son identifiant,
// jamais par son nom de fichier. Page et ligne seulement si le texte gardé est celui qui a été lu et si le montant est écrit à cette place ;
// sinon null. Sans document connu : « sans pièce ». Fonctions pures, montants en centimes.
import { createHash } from 'node:crypto';
import { montantEcritA } from '../faits/gerant.js';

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

/** nom de la pièce montré à l'écran, sans code interne @param {any} ref @param {string} quoi @param {string} periode AAAA-MM @param {string} bien */
export const pieceDite = (ref, quoi, periode, bien) => (ref ? `${quoi} ${periode.slice(5, 7)}/${periode.slice(0, 4)}, ${bien}` : SANS_PIECE);

/** nom d'un bien, ou son identifiant @param {any[]} biens @param {string} id */
export const nomDuBien = (biens, id) => { const b = biens.find((x) => x && x.id === id); return String((b && (b.nomCourt || b.nom)) || id); };
