// Lot papiers-gerants-2026-1 (27/12/2026, étape 76) : à partir de config/papiers-annee.json › depuis, un compte rendu de gérant
// est reconnu par ce qui est IMPRIMÉ dessus (en-tête, période), jamais par son nom. Avant cette année : rien ne change (null).
// Fonctions pures, sans montant ; rien n'est deviné : période absente, double, impossible ou à cheval sur deux mois = illisible.
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const CFG = req('../../config/papiers-annee.json');
export const VERSION_PAPIER = 'papier-v1';
export const MAX_TEXTE = 400000; // texte d'un compte rendu : quelques Ko ; au-delà, refusé (jamais coupé)
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const deux = (/** @type {number} */ n) => String(n).padStart(2, '0');
export const sha = (/** @type {string} */ t) => crypto.createHash('sha256').update(t).digest('hex');
/** minuscules, sans accents, espaces réduits, lignes gardées */
const aplatir = (/** @type {string} */ t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\S\n]+/g, ' ');

/**
 * Règles de tri d'une source pour l'année d'un dossier, ou null (année d'avant, ou source sans règle).
 * autres : règles des autres sources (un papier qu'une autre source reconnaît n'est jamais « illisible » ici).
 * @param {string} id @param {number} an @returns {{ version: string, regle: any, autres: any[] } | null}
 */
export function reglesPapier(id, an) {
  if (!Number.isInteger(an) || an < CFG.depuis || !Object.hasOwn(CFG.sources, id)) return null;
  return { version: VERSION_PAPIER, regle: CFG.sources[id], autres: Object.keys(CFG.sources).filter((k) => k !== id).map((k) => CFG.sources[k]) };
}
/** nom à ouvrir pour cette source @param {{ regle: any }} regles @param {string} nom */
export const candidat = (regles, nom) => new RegExp(regles.regle.candidats).test(aplatir(nom));

/** mois dits par un nom de fichier : date en tête, « CRG(R)_AA-MM », mois en lettres (année facultative) @param {string} nom */
export function moisDuNom(nom) {
  const t = aplatir(nom);
  /** @type {{ an: number | null, mois: number }[]} */ const l = [];
  const tete = /^(\d{4})-(\d\d)(?!\d)/.exec(t);
  if (tete) l.push({ an: Number(tete[1]), mois: Number(tete[2]) });
  for (const m of t.matchAll(/crgr?[_ ](\d\d)-(\d\d)(?!\d)/g)) l.push({ an: 2000 + Number(m[1]), mois: Number(m[2]) });
  for (const m of t.matchAll(new RegExp(`(?<![a-z])(${MOIS.join('|')})(?![a-z])(?: (\\d{4})(?!\\d))?`, 'g'))) l.push({ an: m[2] ? Number(m[2]) : null, mois: MOIS.indexOf(m[1]) + 1 });
  return l;
}
/** papier illisible d'une autre année : son nom n'en dit que d'autres que an (au moins une), et aucune période imprimée ne tombe dans an
 * @param {string} nom @param {number} an @param {string[]} [imprimees] */
export const nomDUneAutreAnnee = (nom, an, imprimees = []) => { if (imprimees.some((x) => x.startsWith(`${an}-`))) return false; const ans = moisDuNom(nom).flatMap((x) => (x.an === null ? [] : [x.an])); return ans.length > 0 && !ans.includes(an); };

const reconnu = (/** @type {any} */ regle, /** @type {string} */ t) => regle.entete.every((/** @type {string} */ m) => new RegExp(m, 'm').test(t));

const fois = (/** @type {string} */ motif, /** @type {string} */ t) => [...t.matchAll(new RegExp(motif, 'gm'))].length;

/** périodes AAAA-MM imprimées, sans doublon ; null dans la liste = date impossible ou à cheval sur deux mois */
function periodesImprimees(/** @type {any} */ p, /** @type {string} */ t) {
  const l = [...t.matchAll(new RegExp(p.motif, 'gm'))].map((m) => {
    if (p.lire === 'mois-lettres') { const n = MOIS.indexOf(m[1]) + 1; return n ? `${m[2]}-${deux(n)}` : null; }
    const n = m.slice(1).map(Number), dernier = new Date(Date.UTC(n[2], n[1], 0)).getUTCDate();
    if (!(n[1] >= 1 && n[1] <= 12 && n[0] >= 1 && n[0] <= dernier)) return null;
    if (p.lire === 'jour') return `${n[2]}-${deux(n[1])}`;
    if (p.lire === 'du-au') return n[0] === 1 && n[3] === dernier && n[4] === n[1] && n[5] === n[2] ? `${n[2]}-${deux(n[1])}` : null;
    throw new Error('config/papiers-annee.json : façon de lire la période inconnue');
  });
  return [...new Set(l)];
}

/** mois des dates d'une période, même à cheval : sert seulement à savoir si un papier illisible touche l'exercice (du-au : tous les mois couverts, 24 au plus) */
function moisCites(/** @type {any} */ p, /** @type {string} */ t) {
  return [...new Set([...t.matchAll(new RegExp(p.motif, 'gm'))].flatMap((m) => {
    const n = m.slice(1).map(Number), rang = (/** @type {number} */ i) => n[i + 1] * 12 + n[i] - 1, fin = p.lire === 'du-au' ? rang(4) : rang(1);
    return Array.from({ length: Math.min(24, Math.max(1, fin - rang(1) + 1)) }, (_, k) => `${Math.floor((rang(1) + k) / 12)}-${deux((rang(1) + k) % 12 + 1)}`);
  }))];
}

/**
 * Nature d'un papier pour une source : « oui » avec sa période imprimée, « autre » (papier d'une autre nature), « illisible » (à prouver).
 * @param {string} texte texte « -layout » @param {{ regle: any, autres: any[] }} regles @param {string} nom
 * @param {string} [ancien] motif de nom des années d'avant : un nom à ce motif dont l'en-tête n'est reconnu par aucune source est illisible
 * @returns {{ nature: 'oui' | 'autre' | 'illisible', periode?: string, raison?: string, imprimees?: string[] }} imprimees : périodes lues sur un papier illisible
 */
export function identifier(texte, regles, nom, ancien = '') {
  if (texte.length > MAX_TEXTE) return { nature: 'illisible', raison: 'texte trop long' };
  const t = aplatir(texte), { regle } = regles;
  if (!t.trim()) return { nature: 'illisible', raison: 'papier sans texte lisible' };
  if (!reconnu(regle, t)) return ancien && new RegExp(ancien).test(nom) && !regles.autres.some((x) => reconnu(x, t)) ? { nature: 'illisible', raison: 'en-tête non reconnu' } : { nature: 'autre' };
  const l = periodesImprimees(regle.periode, t), p = l[0], imprimees = regle.periode.lire === 'mois-lettres' ? /** @type {string[]} */ (l.filter(Boolean)) : moisCites(regle.periode, t);
  // un PDF qui réunit deux papiers mêlerait deux lots ou deux mois sous une seule période : jamais lu
  if (regle.uniques.some((/** @type {string} */ m) => fois(m, t) !== 1) || regles.autres.some((x) => reconnu(x, t))) return { nature: 'illisible', raison: 'plusieurs papiers réunis dans le même PDF', imprimees };
  if (l.length !== 1 || !p) return { nature: 'illisible', raison: 'période imprimée absente, double ou impossible', imprimees };
  if (regle.periode.lire === 'jour') {
    const dits = moisDuNom(nom);
    if (!dits.length || !dits.every((x) => x.mois === Number(p.slice(5)) && (x.an === null || x.an === Number(p.slice(0, 4))))) return { nature: 'illisible', raison: 'date imprimée d\'un autre mois que le nom du fichier', imprimees };
  }
  return { nature: 'oui', periode: p };
}

const parNom = (/** @type {{ nom: string, id?: string }} */ a, /** @type {{ nom: string, id?: string }} */ b) => a.nom.localeCompare(b.nom) || String(a.id || '').localeCompare(String(b.id || ''));

/**
 * Copies d'un même papier (même texte) : une seule gardée, celle déjà retenue sinon la première par nom.
 * @template {{ nom: string, id: string, texte_sha: string }} T
 * @param {T[]} docs @param {Set<string>} retenus id des papiers du jeu en place @returns {{ gardes: T[], copies: T[] }}
 */
export function separerCopies(docs, retenus) {
  const tries = [...docs].sort((a, b) => Number(retenus.has(b.id)) - Number(retenus.has(a.id)) || parNom(a, b)), vus = new Set();
  /** @type {T[]} */ const gardes = [], /** @type {T[]} */ copies = [];
  for (const d of tries) if (vus.has(d.texte_sha)) copies.push(d); else { vus.add(d.texte_sha); gardes.push(d); }
  return { gardes: gardes.sort(parNom), copies: copies.sort(parNom) };
}

/**
 * Papiers d'une source pour le juge (compta/preuves/intermediaires.mjs) : même tri que le rangement. Le lecteur reçoit la période
 * imprimée en tête du nom ; deux textes différents pour un mois : aucun montant (le jeu, lui, en garde un) ; un papier d'une année d'avant ne sert qu'à relier un paiement de janvier (precedente).
 * @param {{ id: string, nom: string, texte: string, precedente?: boolean }[]} papiers @param {number} an @param {{ regle: any, autres: any[] }} regles
 * @param {string} ancien @param {(texte: string, nom: string) => any[]} lire
 */
export function papiersDuJuge(papiers, an, regles, ancien, lire) {
  /** @type {any[]} */ const docs = [], /** @type {any[]} */ oui = [];
  let autres = 0, illisibles = 0;
  const douteux = (/** @type {string} */ raison, periode = '') => { illisibles++; docs.push({ periode, aProuver: raison, montants: {} }); };
  for (const p of papiers) {
    const r = identifier(p.texte, regles, p.nom, ancien);
    if (r.nature === 'oui') oui.push({ ...p, periode: r.periode, texte_sha: sha(p.texte) });
    else if (r.nature === 'autre') autres++;
    else if (!p.precedente && !nomDUneAutreAnnee(p.nom, an, r.imprimees)) douteux(String(r.raison));
  }
  const { gardes, copies } = separerCopies(oui, new Set()), dits = new Set();
  for (const p of gardes) {
    const avant = Number(p.periode.slice(0, 4)) < an ? { precedente: true } : {};
    if (gardes.some((x) => x !== p && x.periode === p.periode)) { if (p.periode.startsWith(`${an}-`) && !dits.has(p.periode)) douteux('deux papiers différents pour le même mois', p.periode); dits.add(p.periode); continue; }
    try { docs.push(...lire(p.texte, `${p.periode} - ${p.nom}`).map((d) => ({ ...d, ...avant }))); } catch { if (p.periode.startsWith(`${an}-`)) douteux('mise en page inconnue', p.periode); }
  }
  return { docs, autres, illisibles, copies: copies.length };
}
