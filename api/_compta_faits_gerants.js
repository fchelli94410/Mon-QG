// Lot base 3b (21/12/2026) : comptes rendus des gérants rangés en faits (compta/faits/gerant.js) par api/_faits.js, sur demande
// du robot « Comptes intermédiaires » (POST /api/compta?op=gerantfaits&source=ID&an=AAAA). Le serveur n'a pas pdftotext : le
// robot envoie le texte « -layout » de chaque PDF demandé, avec l'empreinte des octets. Lu une fois :
//   1er appel (corps vide) : si le jeu actif porte les mêmes fichiers (id + date de modification OneDrive), la même version de
//   lecteur et les mêmes règles de config, rien n'est fait ; sinon la réponse liste les fichiers à lire (ceux qu'aucun jeu
//   n'a encore rangés) ; s'il n'y en a aucun (règles changées), le jeu est refait tout de suite depuis les faits rangés ;
//   2e appel ({ fichiers }) : faits des fichiers envoyés + faits déjà rangés des autres → nouveau jeu et sa fin.
// Réponses en comptes seulement (journal public des robots).
import { creerFaits, stockageQgEtat } from './_faits.js';
import { faitsGerant, jeuGerant, VERSION_GERANT } from '../compta/faits/gerant.js';
import { INTERMEDIAIRES, listerPieces } from './_compta_intermediaires.js';
import { periodeDuNom } from '../compta/preuves/pieces.js';
import { identifier, nomDUneAutreAnnee, reglesPapier, separerCopies, sha } from '../compta/preuves/papier.js';

const canon = (/** @type {any} */ x) => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
export const MAX_TEXTE = 400000; // texte d'un compte rendu : quelques Ko ; au-delà, refusé (jamais coupé)

/**
 * @param {string} at @param {number} an @param {string} id @param {{ fichiers?: { id: string, nom: string, modifie?: string, octetsSha: string, texte: string }[] }} corps
 * @param {{ faits?: ReturnType<typeof creerFaits>, lister?: typeof listerPieces, source?: any, maintenant?: Date }} [d]
 */
export async function rangerGerant(at, an, id, corps = {}, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const t0 = Date.now();
  const source = d.source || INTERMEDIAIRES.sources.find((/** @type {any} */ s) => s.id === id);
  if (!source || !source.faits || source.faits.type !== 'gerant') return { ok: false, erreur: 'source sans lecteur de compte rendu en faits' };
  const faits = d.faits || creerFaits(stockageQgEtat());
  // lot 3c : dossiers de l'exercice, de l'année précédente et de la suivante (un compte rendu de décembre est souvent rangé
  // l'année d'après) ; gardés : les fichiers dont la période du nom est dans l'exercice, plus ceux du dossier de l'exercice
  // sans période lisible (« à prouver » dans le jeu). Les autres ne sont jamais lus.
  // lot papiers-gerants-2026-1 (P) : la liste rend tous les papiers à ouvrir (dossier suivant compris), triés plus bas par ce qui est
  // imprimé ; les années d'avant gardent leurs motifs de nom, même dans le dossier de l'année suivante
  const lister = d.lister || listerPieces, P = reglesPapier(id, an);
  const [l0, l1] = await Promise.all([lister(at, an), P ? {} : lister(at, an + 1, an)]);
  const de = (/** @type {any} */ l) => /** @type {any} */ ((l.sources || []).find((/** @type {any} */ s) => s.id === id) || {});
  const s0 = de(l0), s1 = de(l1);
  const vus = new Set();
  const dansExercice = (/** @type {{ nom: string }} */ f) => (periodeDuNom(f.nom) || '').startsWith(`${an}-`);
  const fichiers = /** @type {{ id: string, nom: string, modifie?: string }[]} */ ([
    ...(s0.annee || []).filter((/** @type {any} */ f) => P || dansExercice(f) || !periodeDuNom(f.nom)),
    ...(s0.precedente || []).filter(dansExercice), ...(s1.annee || []).filter(dansExercice)
  ]).filter((f) => !vus.has(f.id) && vus.add(f.id));
  if (!fichiers.length) return { ok: false, erreur: 'aucun compte rendu de l\'exercice dans OneDrive' };
  const regles = P ? { faits: source.faits, papier: P } : { faits: source.faits };
  const actif = await faits.jeuActif(id, an);
  const v = actif && actif.valeur;
  /** @type {any[]} */ const anciens0 = v ? (P ? [...v.docs, ...(v.ecartes || [])] : v.docs) : [];
  // même fichier = même id, même date de modification, et texte connu (lot 3c : les faits relus sont ceux de CE texte)
  const memeFichier = (/** @type {any} */ f, /** @type {any} */ x) => x.id === f.id && !!f.modifie && x.modifie === f.modifie && !!x.texte_sha && (!P || x.nom_sha === sha(f.nom));
  if (v && v.version_code === VERSION_GERANT && canon(v.config) === canon(regles) && anciens0.length === fichiers.length && fichiers.every((f) => anciens0.some((/** @type {any} */ x) => memeFichier(f, x)))) {
    return { ok: true, deja: true, fichiers: fichiers.length, lignes: v.lignes.length, aLire: [], ecrites: 0, ms: Date.now() - t0 };
  }
  // fichiers déjà rangés par le jeu actif (même id, même date de modification, même version) : leurs faits sont relus en base
  // règles de tri changées : tout est relu (le jeu ne garde pas les textes)
  const ranges = v && v.version_code === VERSION_GERANT && (!P || canon(v.config.papier) === canon(P)) ? fichiers.filter((f) => anciens0.some((/** @type {any} */ x) => memeFichier(f, x))) : [];
  const aLire = fichiers.filter((f) => !ranges.includes(f));
  const envoyes = Array.isArray(corps.fichiers) ? corps.fichiers : null;
  if (aLire.length && !envoyes) return { ok: true, deja: false, aLire: aLire.map((f) => ({ id: f.id, nom: f.nom, modifie: f.modifie || null })), ecrites: 0, ms: Date.now() - t0 };
  /** @type {Map<string, any>} */ const paires = new Map();
  /** @type {any[]} */ const docs = [], /** @type {any[]} */ ecartes = [];
  for (const f of aLire) {
    const e = /** @type {any[]} */ (envoyes).find((x) => x && x.id === f.id);
    if (!e) return { ok: false, erreur: 'un fichier à lire manque dans l\'envoi : rien écrit' };
    if ((e.modifie || null) !== (f.modifie || null)) return { ok: false, erreur: 'fichier modifié entre la liste et l\'envoi : rien écrit' };
    if (typeof e.texte !== 'string' || (!P && e.texte.length > MAX_TEXTE)) return { ok: false, erreur: 'texte d\'un compte rendu absent ou trop long : rien écrit' };
    /** @type {any} */ let lu = null, /** @type {any} */ plus = {};
    if (P) {
      if (!/^[0-9a-f]{64}$/.test(String(e.octetsSha))) return { ok: false, erreur: 'empreinte d\'un compte rendu illisible : rien écrit' };
      const trace = { id: f.id, modifie: f.modifie || null, nom_sha: sha(f.nom), texte_sha: sha(e.texte) };
      /** @type {any} */ let n = e.texte.length > MAX_TEXTE ? { nature: 'illisible', raison: 'texte trop long' } : identifier(e.texte, P, f.nom, source.motif);
      if (n.nature === 'oui' && !String(n.periode).startsWith(`${an}-`)) n = { ...n, nature: 'hors-exercice' };
      if (n.nature === 'oui') { try { lu = faitsGerant({ texte: e.texte, octetsSha: e.octetsSha, nom: f.nom, id: f.id, modifie: f.modifie }); } catch { n = { ...n, nature: 'illisible', raison: 'mise en page inconnue' }; } }
      if (n.nature === 'illisible' && nomDUneAutreAnnee(f.nom, an)) n = { ...n, nature: 'hors-exercice' };
      if (n.nature !== 'oui') { ecartes.push({ ...trace, ...n }); continue; }
      plus = { nom_sha: trace.nom_sha, periode_imprimee: n.periode };
    }
    const { doc, faits: l } = lu || faitsGerant({ texte: e.texte, octetsSha: e.octetsSha, nom: f.nom, id: f.id, modifie: f.modifie });
    // lot 3d : mêmes octets déjà rangés (fichier seulement re-daté, ou même PDF sous deux noms) : les faits rangés sont repris
    // tels quels, même si le texte extrait ce soir diffère (jamais deux contenus sous les mêmes clés de position)
    const range = paires.has(doc[0]) ? paires.get(doc[0]) : (await faits.lire([doc[0]])).get(doc[0]);
    if (range && range.texte_sha && range.texte_sha !== doc[1].texte_sha) {
      const anciens = paires.has(doc[0]) ? (docs.find((x) => x.doc === doc[0]) || { faits: [] }).faits : (await faits.faitsDuDoc('gerant', doc[0])).filter(([, y]) => y.texte_sha === range.texte_sha);
      if (!anciens.length) return { ok: false, erreur: 'faits rangés introuvables pour un compte rendu déjà lu : rien écrit' };
      docs.push({ doc: doc[0], id: f.id, modifie: f.modifie || null, nom: f.nom, texte_sha: range.texte_sha, faits: anciens, ...plus });
      continue;
    }
    if (!range) paires.set(doc[0], doc[1]);
    for (const [k, x] of l) paires.set(k, x);
    docs.push({ doc: doc[0], id: f.id, modifie: f.modifie || null, nom: f.nom, texte_sha: doc[1].texte_sha, faits: l, ...plus });
  }
  for (const f of ranges) {
    const x = anciens0.find((/** @type {any} */ y) => memeFichier(f, y));
    if (!x.doc) { ecartes.push(x); continue; }
    const l = (await faits.faitsDuDoc('gerant', x.doc)).filter(([, y]) => y.texte_sha === x.texte_sha);
    if (!l.length) return { ok: false, erreur: 'faits rangés introuvables pour un compte rendu déjà lu : rien écrit' };
    docs.push({ doc: x.doc, id: f.id, modifie: f.modifie || null, nom: f.nom, texte_sha: x.texte_sha, faits: l, ...(P ? { nom_sha: x.nom_sha, periode_imprimee: x.periode_imprimee } : {}) });
  }
  // copies d'un même papier : une seule comptée (celle du jeu en place), les autres gardées en trace avec leurs faits rangés
  const { gardes, copies } = P ? separerCopies(docs, new Set(v ? v.docs.map((/** @type {any} */ x) => x.id) : [])) : { gardes: docs, copies: [] };
  for (const c of copies) ecartes.push({ id: c.id, modifie: c.modifie, nom_sha: c.nom_sha, texte_sha: c.texte_sha, nature: 'copie', doc: c.doc, periode_imprimee: c.periode_imprimee });
  ecartes.sort((a, b) => (a.id < b.id ? -1 : 1));
  const { jeu, fin } = jeuGerant(an, gardes, { ...source, faits: source.faits }, d.maintenant || new Date(), P ? { regles: P, ecartes } : null);
  paires.set(jeu[0], jeu[1]);
  if (!(actif && actif.cle === jeu[0])) paires.set(fin[0], fin[1]);
  const r = await faits.ajouter([...paires]);
  const j = jeu[1], nb = (/** @type {string} */ n) => ecartes.filter((x) => x.nature === n).length;
  return { ok: true, deja: false, fichiers: fichiers.length, ...(P ? { papiers: { autres: nb('autre'), illisibles: nb('illisible'), copies: nb('copie'), horsExercice: nb('hors-exercice') } } : {}), lus: aLire.length, relus: ranges.length, lignes: j.lignes.length, aProuver: j.a_prouver.length,
    horsSection: j.hors_section, sansSens: j.sans_sens, horsColonne: j.hors_colonne, mentions: j.mentions, horsExercice: j.hors_exercice, aLire: [], ecrites: r.ecrites, ms: Date.now() - t0 };
}

/** Lignes du jeu actif d'une source de gérant (lecture seule, aucun calcul) : pour le juge de l'étape 6 et chercher_base */
export async function lignesGerant(/** @type {string} */ id, /** @type {number} */ an, faits = creerFaits(stockageQgEtat())) {
  const actif = await faits.jeuActif(id, an);
  if (!actif) return { valeur: null, lignes: [], jeu: null, totaux: null, totaux_controles: null, a_prouver: [], complet: false };
  const v = actif.valeur;
  // lot A-5a-4 (correction de la 1re relecture, FAIBLE) : valeur du jeu rendue avec ses lignes (complétude), jamais relue à part
  return { valeur: v, lignes: v.lignes, jeu: actif.cle, totaux: v.totaux, totaux_controles: v.totaux_controles || null, a_prouver: v.a_prouver, complet: v.a_prouver.length === 0 && v.hors_section === 0 && v.sans_sens === 0 && v.hors_colonne === 0 };
}
