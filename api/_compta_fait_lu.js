// Lot fait-lu-1 (22/12/2026) : outil noter_fait_lu, range en base un « fait enregistré » (compta/faits/fait-enregistre.js) lu par
// deux agents séparés. Contrôles : compta/faits/fait-lu.js. Clé enregistre:<entité>:<exercice>:<sorte>:<empreinte>, INSÉRÉE seulement :
// un fait rangé n'est jamais remplacé (deux envois en même temps : le premier reste, l'autre est comparé). Relu après écriture.
// Ces faits ne sont lus par aucun calcul dans ce lot. Un fait dont texte_verifie = false (scan) demande un recoupement avant usage.
import { createRequire } from 'node:module';
import { stockageQgEtat } from './_faits.js';
import { clePiece } from './_verite.js';
import { CLE_TEXTE } from './_compta_base.js';
import { porteEcriture } from './_porte.js';
import { cleFaitEnregistre, fusionnerLectures, memeValeur } from '../compta/faits/fait-enregistre.js';
import { colonnesSures, controlerLectureCitee, marquerColonnes } from '../compta/faits/fait-lu.js';

const req = createRequire(import.meta.url), JOURNAUX = req('../config/journal-entites.json');

const ENTITES = Object.keys(JOURNAUX.entites);
const trie = (/** @type {any} */ v) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));

/**
 * @param {{ a?: any, b?: any }} q deux lectures séparées
 * @param {{ base?: { inserer: (p: [string, any][]) => Promise<Set<string>>, lire: (c: string[]) => Promise<Map<string, any>> }, porte?: () => Promise<any>, maintenant?: Date, entites?: string[] }} [o]
 */
export async function noterFaitLu(q, { base = stockageQgEtat(), porte = porteEcriture, maintenant = new Date(), entites = ENTITES } = {}) {
  const a = q && q.a, b = q && q.b;
  const f = fusionnerLectures(a, b, maintenant);
  if (!f.ok) return { erreur: `rien rangé : ${f.raison}` };
  // lot constat-pages-1 : la location meublée (lmnp) seulement pour les pages vues à l'œil
  const permises = a.sorte === 'pages-vues' ? [...entites, 'lmnp'] : entites;
  if (!permises.includes(a.entite)) return { erreur: `rien rangé : entité inconnue (${permises.join(', ')})` };
  const emp = a.fichier.empreinte, id = String(a.fichier.id || '');
  if (!id || id !== String(b.fichier.id || '')) return { erreur: 'rien rangé : identifiant du fichier absent ou différent entre les deux lectures' };
  const lus = await base.lire([clePiece(emp), CLE_TEXTE + emp]);
  const piece = lus.get(clePiece(emp)), t = lus.get(CLE_TEXTE + emp);
  // l'empreinte doit venir d'une lecture réussie de CE fichier (comme noter_pieces)
  if (!piece || !piece.fichiers || typeof piece.fichiers !== 'object' || !Object.hasOwn(piece.fichiers, id)) return { erreur: 'rien rangé : cette empreinte ne vient pas d\'une lecture de ce fichier (lire_piece_jointe d\'abord)' };
  // lot fait-lu-2 : seul le vrai texte d'un PDF, entier, sert à contrôler les phrases. Texte reconnu sur un scan (en tout ou partie),
  // coupé ou d'origine inconnue = comme absent : ni refus, ni « vérifié ». Limite : le texte ajouté par un scanner passe pour du vrai.
  const vrai = t && t.origine === 'texte' && t.complet === true && t.tronque !== true && typeof t.texte === 'string' && t.texte.trim() && !t.texte.includes('=== Lu par OCR ===');
  const texte = vrai ? t.texte : null;
  const refus = [['A', a], ['B', b]].flatMap(([n, l]) => controlerLectureCitee(l, texte).map((x) => `lecture ${n} : ${x}`));
  if (refus.length) return { erreur: `rien rangé : ${refus.join(' ; ')}`.slice(0, 1500) };
  const ensemble = (/** @type {string} */ k) => [...new Set([a[k], b[k]].filter(Boolean))].join(' | ');
  const fait = { ...f.fait, citations: marquerColonnes(f.fait.citations), texte_verifie: a.sorte !== 'pages-vues' && texte !== null && colonnesSures(a, texte) && colonnesSures(b, texte),
    ...(ensemble('reste_a_prouver') ? { reste_a_prouver: ensemble('reste_a_prouver') } : {}), ...(ensemble('limite') ? { limite: ensemble('limite') } : {}) };
  const cle = /** @type {string} */ (cleFaitEnregistre({ entite: a.entite, exercice: a.exercice, sorte: a.sorte, empreinte: emp }));
  await porte();
  const neufs = await base.inserer([[cle, fait]]);
  const relu = (await base.lire([cle])).get(cle);
  if (!relu) return { erreur: 'écriture non relue : à refaire' };
  if (neufs.has(cle)) return trie(relu) === trie(fait) ? { ok: true, cle, texte_verifie: fait.texte_verifie } : { erreur: 'écriture relue différente : à contrôler' };
  const memes = relu.valeurs && typeof relu.valeurs === 'object' && [...new Set([...Object.keys(relu.valeurs), ...Object.keys(fait.valeurs)])].every((k) => memeValeur(k, relu.valeurs[k], fait.valeurs[k]));
  return memes ? { ok: true, cle, deja: true, texte_verifie: relu.texte_verifie === true } : { erreur: 'un fait différent est déjà rangé pour ce fichier : il n\'est jamais remplacé' };
}
