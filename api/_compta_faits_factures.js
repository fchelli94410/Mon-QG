// Lot base 3g (21/12/2026) : factures PDF de l'étape 3 (sources de config/intermediaires.json dont faits.type = « facture » :
// Cleerz, Booking, conciergerie) rangées en faits (compta/faits/factures.js) par api/_faits.js, sur demande du robot « Comptes
// intermédiaires » (POST /api/compta?op=facturefaits&source=ID&an=AAAA). Même chemin que les comptes rendus des gérants
// (api/_compta_faits_gerants.js) : le serveur n'a pas pdftotext, le robot envoie le texte « -layout » de chaque PDF demandé
// avec l'empreinte des octets. Lu une fois :
//   1er appel (corps vide) : si le jeu actif porte les mêmes fichiers (id + date de modification OneDrive), la même version de
//   lecteur, les mêmes règles de config et le même jeu « fec », rien n'est fait ; sinon la réponse liste les fichiers à lire
//   (ceux qu'aucun jeu n'a encore rangés) ; s'il n'y en a aucun (règles ou FEC changés), le jeu est refait tout de suite depuis
//   les faits rangés ;
//   2e appel ({ fichiers }) : faits des fichiers envoyés + faits déjà rangés des autres → nouveau jeu et sa fin.
// Fichier sans date de modification OneDrive (relecture du lot 3g) : le serveur télécharge ses octets et en prend l'empreinte ;
// mêmes octets qu'une facture déjà rangée = faits repris, sans relecture du texte ; empreinte envoyée par le robot ≠ celle des
// octets = rien écrit.
// Fichiers lus : ceux du dossier de l'exercice (comme le juge de l'étape 3). Lot papiers-factures-2026-1 : à partir de 2026 (config/
// papiers-annee.json), toutes les factures à ouvrir de ce dossier et du suivant, triées par ce qui est imprimé dessus, jamais par le nom. Réponses en comptes seulement (journal public).
import { createHash } from 'node:crypto';
import { creerFaits, stockageQgEtat, cleDoc } from './_faits.js';
import { CLE_TEXTE, lireGroupe } from './_compta_base.js';
import { depotSupabase } from './_pieces.js';
import { MASQUE } from './_secret.js';
import { faitsFacture, jeuFacture, lecteurFacture, versionsMemesMontants } from '../compta/faits/factures.js';
import { INTERMEDIAIRES, listerPieces, telechargerItem } from './_compta_intermediaires.js';
import { faitsFecActifs } from './_compta_faits_plateformes.js';
import { periodeDuNom } from '../compta/preuves/pieces.js';
import { compterEcartes, moisDuNom, reglesPapier, separerCopies, sha, trierPapier } from '../compta/preuves/papier.js';

const canon = (/** @type {any} */ x) => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
export const MAX_TEXTE = 400000; // texte d'une facture : quelques Ko ; au-delà, refusé (jamais coupé)
/** règles de config dont dépend le jeu (gardées dans le jeu) */
const reglesDe = (/** @type {any} */ s, /** @type {any} */ P = null) => ({ faits: s.faits, proprietes: s.proprietes ?? null, fec: s.fec ?? null, ...(P ? { papier: P } : {}) });

/**
 * @param {string} at @param {number} an @param {string} id @param {{ fichiers?: { id: string, nom: string, modifie?: string, octetsSha: string, texte: string }[] }} corps
 * @param {{ faits?: ReturnType<typeof creerFaits>, lister?: typeof listerPieces, telecharger?: typeof telechargerItem, source?: any, maintenant?: Date }} [d]
 */
export async function rangerFacture(at, an, id, corps = {}, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const t0 = Date.now();
  const source = d.source || INTERMEDIAIRES.sources.find((/** @type {any} */ s) => s.id === id);
  if (!source || !source.faits || source.faits.type !== 'facture' || !lecteurFacture(source.faits.lecteur)) return { ok: false, erreur: 'source sans lecteur de facture en faits' };
  const L = /** @type {NonNullable<ReturnType<typeof lecteurFacture>>} */ (lecteurFacture(source.faits.lecteur));
  const faits = d.faits || creerFaits(stockageQgEtat());
  const liste = await (d.lister || listerPieces)(at, an);
  const s0 = /** @type {any} */ ((liste.sources || []).find((/** @type {any} */ s) => s.id === id) || {});
  const vus = new Set(), P = reglesPapier(id, an, source.proprietes);
  const fichiers = /** @type {{ id: string, nom: string, modifie?: string }[]} */ ([...(s0.annee || []), ...(P ? (s0.precedente || []).filter((/** @type {any} */ f) => (periodeDuNom(f.nom) || '').startsWith(`${an}-`) || moisDuNom(f.nom).some((x) => x.an === an)) : [])]).filter((f) => !vus.has(f.id) && vus.add(f.id));
  if (!fichiers.length) return { ok: false, erreur: 'aucune facture de l\'exercice dans OneDrive' };
  const regles = reglesDe(source, P);
  const [actif, jeuFecActif] = await Promise.all([faits.jeuActif(id, an), faits.jeuActif('fec', an)]);
  const v = actif && actif.valeur;
  /** @type {any[]} */ const anciens0 = v ? (P ? [...v.docs, ...(v.ecartes || [])] : v.docs) : [];
  /** @type {Map<string, string>} */ const shaSansDate = new Map();
  for (const f of fichiers) if (!f.modifie) shaSansDate.set(f.id, createHash('sha256').update(await (d.telecharger || telechargerItem)(at, f.id)).digest('hex'));
  const memeFichier = (/** @type {any} */ f, /** @type {any} */ x) => x.id === f.id && !!x.texte_sha
    && (f.modifie ? x.modifie === f.modifie : !x.modifie && (x.doc || (x.octets_sha && cleDoc(x.octets_sha, L.version))) === cleDoc(/** @type {string} */ (shaSansDate.get(f.id)), L.version)) && (!P || x.nom_sha === sha(f.nom));
  const memeVersion = !!v && v.version_code === L.version;
  if (memeVersion && v.jeu_fec === (jeuFecActif ? jeuFecActif.cle : null) && canon(v.config) === canon(regles) && anciens0.length === fichiers.length && fichiers.every((f) => anciens0.some((/** @type {any} */ x) => memeFichier(f, x)))) {
    return { ok: true, deja: true, fichiers: fichiers.length, lignes: v.lignes.length, aLire: [], ecrites: 0, ms: Date.now() - t0 };
  }
  // règles de tri changées : tout est relu (le jeu ne garde pas les textes)
  const ranges = memeVersion && (!P || canon(v.config.papier) === canon(P)) ? fichiers.filter((f) => anciens0.some((/** @type {any} */ x) => memeFichier(f, x))) : [];
  const aLire = fichiers.filter((f) => !ranges.includes(f));
  const envoyes = Array.isArray(corps.fichiers) ? corps.fichiers : null;
  if (aLire.length && !envoyes) return { ok: true, deja: false, aLire: aLire.map((f) => ({ id: f.id, nom: f.nom, modifie: f.modifie || null })), ecrites: 0, ms: Date.now() - t0 };
  /** @type {Map<string, any>} */ const paires = new Map();
  /** @type {any[]} */ const docs = [], /** @type {any[]} */ ecartes = [];
  for (const f of aLire) {
    const e = /** @type {any[]} */ (envoyes).find((x) => x && x.id === f.id);
    if (!e) return { ok: false, erreur: 'une facture à lire manque dans l\'envoi : rien écrit' };
    if ((e.modifie || null) !== (f.modifie || null)) return { ok: false, erreur: 'fichier modifié entre la liste et l\'envoi : rien écrit' };
    if (shaSansDate.has(f.id) && e.octetsSha !== shaSansDate.get(f.id)) return { ok: false, erreur: 'empreinte envoyée différente des octets du fichier (sans date de modification) : rien écrit' };
    if (typeof e.texte !== 'string' || (!P && e.texte.length > MAX_TEXTE)) return { ok: false, erreur: 'texte d\'une facture absent ou trop long : rien écrit' };
    const lire = () => faitsFacture(source.faits.lecteur, { texte: e.texte, octetsSha: e.octetsSha, nom: f.nom, id: f.id, modifie: f.modifie });
    /** @type {any} */ let lu = null, /** @type {any} */ plus = {};
    if (P) {
      if (!/^[0-9a-f]{64}$/.test(String(e.octetsSha))) return { ok: false, erreur: 'empreinte d\'une facture illisible : rien écrit' };
      const trace = { id: f.id, modifie: f.modifie || null, nom_sha: sha(f.nom), texte_sha: sha(e.texte), octets_sha: e.octetsSha };
      const t = trierPapier({ texte: e.texte, nom: f.nom }, P, an, source.motif, lire);
      if (!t.lu) { ecartes.push({ ...trace, ...t.n }); continue; }
      lu = t.lu; plus = { nom_sha: trace.nom_sha, periode_imprimee: t.n.periode };
    }
    const { doc, faits: l } = lu || lire();
    // mêmes octets déjà rangés avec un autre texte extrait : les faits rangés sont repris tels quels (jamais deux contenus
    // sous les mêmes clés de position)
    const range = paires.has(doc[0]) ? paires.get(doc[0]) : (await faits.lire([doc[0]])).get(doc[0]);
    if (range && range.texte_sha && range.texte_sha !== doc[1].texte_sha) {
      const anciens = paires.has(doc[0]) ? (docs.find((x) => x.doc === doc[0]) || { faits: [] }).faits : (await faits.faitsDuDoc(source.faits.lecteur, doc[0])).filter(([, y]) => y.texte_sha === range.texte_sha);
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
    const l = (await faits.faitsDuDoc(source.faits.lecteur, x.doc)).filter(([, y]) => y.texte_sha === x.texte_sha);
    // nombre de faits gardé dans le jeu : une facture sans valeur lue (0) est permise, un fait perdu ne l'est pas
    if (l.length !== x.faits) return { ok: false, erreur: 'faits rangés introuvables pour une facture déjà lue : rien écrit' };
    docs.push({ doc: x.doc, id: f.id, modifie: f.modifie || null, nom: f.nom, texte_sha: x.texte_sha, faits: l, ...(P ? { nom_sha: x.nom_sha, periode_imprimee: x.periode_imprimee } : {}) });
  }
  const { gardes, copies } = P ? separerCopies(docs, new Set(v ? v.docs.map((/** @type {any} */ x) => x.id) : [])) : { gardes: docs, copies: [] };
  for (const c of copies) ecartes.push({ id: c.id, modifie: c.modifie, nom_sha: c.nom_sha, texte_sha: c.texte_sha, nature: 'copie', doc: c.doc, faits: c.faits.length, periode_imprimee: c.periode_imprimee });
  ecartes.sort((a, b) => (a.id < b.id ? -1 : 1));
  const fec = await faitsFecActifs(faits, an);
  const { jeu, fin } = jeuFacture(an, gardes, { ...source, ...regles }, fec, d.maintenant || new Date(), P ? { regles: P, ecartes } : null);
  paires.set(jeu[0], jeu[1]);
  if (!(actif && actif.cle === jeu[0])) paires.set(fin[0], fin[1]);
  const r = await faits.ajouter([...paires]);
  const j = jeu[1];
  return { ok: true, deja: false, fichiers: fichiers.length, ...(P ? { papiers: compterEcartes(ecartes) } : {}), lus: aLire.length, relus: ranges.length, lignes: j.lignes.length, aProuver: j.a_prouver.length, horsExercice: j.hors_exercice,
    fecAbsent: !fec.fec, totauxEgauxFec: Object.values(j.comparaison).filter((/** @type {any} */ x) => x.ecart === 0).length, totaux: Object.keys(j.comparaison).length, aLire: [], ecrites: r.ecrites, ms: Date.now() - t0 };
}

/** ce qu'une relecture ne doit jamais changer : documents, lignes, totaux et « à prouver », clés de documents sans leur version ;
 * la comparaison au FEC et les mentions de TVA (l'objet de la relecture) n'en font pas partie @param {any} v */
const fondDuJeu = (v) => {
  const doc = (/** @type {any} */ k) => (k == null ? null : String(k).split(':').slice(0, 2).join(':'));
  return canon({ docs: v.docs.map((/** @type {any} */ x) => doc(x.doc)), lignes: v.lignes.map((/** @type {any} */ l) => ({ doc: doc(l.doc), bien: l.bien, periode: l.periode, date: l.date, montants: l.montants, montant: l.montant })),
    totaux: v.totaux, a_prouver: v.a_prouver.map((/** @type {any} */ x) => ({ ...x, doc: doc(x.doc) })), hors_exercice: v.hors_exercice, biens: v.biens });
};

/**
 * Lot booking-relecture-2 : un jeu rangé par une ancienne version DÉCLARÉE du lecteur (mêmes montants, versionsMemesMontants) est relu
 * par la version courante depuis les textes gardés en base (texte-piece:<sha>), sans OneDrive ; op « facturesbase » du robot
 * « Classement ». Tout ou rien : au moindre texte manquant ou à la moindre différence avec l'ancien jeu, rien n'est écrit et
 * l'ancien jeu reste actif. Course résiduelle : un autre robot qui range un jeu entre la dernière lecture et l'écriture ; les deux jeux
 * ont alors été contrôlés, le dernier rangé sert, l'autre reste en base. Réponse en codes et en nombres seulement (journal public).
 * @param {number} an @param {{ faits?: ReturnType<typeof creerFaits>, depot?: any, sources?: any[], maintenant?: Date }} [d]
 * @returns {Promise<{ ok: boolean, sources: { source: string, code: string, factures?: number, ecartees?: number }[] }>}
 */
export async function relireFacturesBase(an, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const faits = d.faits || creerFaits(stockageQgEtat()), depot = d.depot || depotSupabase();
  const sources = (d.sources || INTERMEDIAIRES.sources).filter((/** @type {any} */ s) => s.faits && s.faits.type === 'facture' && versionsMemesMontants(s.faits.lecteur).length > 1);
  /** @type {{ source: string, code: string, factures?: number, ecartees?: number }[]} */ const out = [];
  for (const s of sources) out.push({ source: s.id, ...await relireUneSource(an, s, faits, depot, d.maintenant) });
  return { ok: out.every((x) => ['relues', 'deja', 'absent'].includes(x.code)), sources: out };
}

/** @param {number} an @param {any} source @param {ReturnType<typeof creerFaits>} faits @param {any} depot @param {Date} [maintenant] */
async function relireUneSource(an, source, faits, depot, maintenant) {
  const nom = source.faits.lecteur, version = /** @type {any} */ (lecteurFacture(nom)).version;
  const actif = await faits.jeuActif(source.id, an), v = actif && actif.valeur;
  if (!v) return { code: 'absent' };
  if (v.version_code === version) return { code: 'deja' };
  if (!versionsMemesMontants(nom).includes(v.version_code)) return { code: 'version-inconnue' };
  const P = reglesPapier(source.id, an, source.proprietes), ecartes = P ? v.ecartes : [];
  if (!Array.isArray(v.docs) || !Array.isArray(ecartes) || !(v.docs.length + ecartes.length) || !Array.isArray(v.lignes) || !Array.isArray(v.a_prouver)) return { code: 'jeu-illisible' };
  if (canon(v.config) !== canon(reglesDe(source, P))) return { code: 'reglages-changes' };
  const shas = v.docs.map((/** @type {any} */ x) => String(x.doc).split(':')[1]);
  const [fiches, textes] = await Promise.all([faits.lire(v.docs.map((/** @type {any} */ x) => x.doc)), lireGroupe(depot, shas.map((/** @type {string} */ x) => CLE_TEXTE + x))]);
  /** @type {Map<string, any>} */ const paires = new Map();
  const docs = [];
  let ecartees = 0;
  for (const [i, x] of v.docs.entries()) {
    const t = textes.get(CLE_TEXTE + shas[i]), fiche = fiches.get(x.doc);
    // texte entier d'un PDF seulement : ni coupé, ni lu par reconnaissance d'image, ni avec un passage caché
    if (!fiche || !t || t.origine !== 'texte' || t.complet !== true || t.tronque !== false || typeof t.texte !== 'string' || !t.texte || t.texte.length > MAX_TEXTE || t.texte.includes(MASQUE)) { ecartees++; continue; }
    const { doc, faits: l } = faitsFacture(nom, { texte: t.texte, octetsSha: shas[i], nom: fiche.nom, id: x.id, modifie: x.modifie || undefined });
    const texteSha = doc[1].texte_sha, range = (await faits.lire([doc[0]])).get(doc[0]);
    if (range && range.texte_sha !== texteSha) { ecartees++; continue; } // déjà rangée depuis un autre texte : au robot habituel de la reprendre
    if (!range) paires.set(doc[0], doc[1]);
    for (const [k, y] of l) paires.set(k, y);
    docs.push({ doc: doc[0], id: x.id, modifie: x.modifie || null, nom: fiche.nom, texte_sha: texteSha, faits: l, ...(P ? { nom_sha: x.nom_sha, periode_imprimee: x.periode_imprimee } : {}) });
  }
  if (ecartees) return { code: 'texte-manquant', factures: v.docs.length, ecartees };
  const { jeu, fin } = jeuFacture(an, docs, source, await faitsFecActifs(faits, an), maintenant || new Date(),
    P ? { regles: P, ecartes: ecartes.filter((/** @type {any} */ x) => x.nature !== 'copie') } : null); // copies : relues au passage suivant du robot
  if (fondDuJeu(jeu[1]) !== fondDuJeu(v)) return { code: 'lecture-differente', factures: v.docs.length };
  const encore = await faits.jeuActif(source.id, an);
  if (!encore || encore.cle !== actif.cle) return { code: 'jeu-remplace', factures: v.docs.length };
  await faits.ajouter([...paires, jeu, fin]);
  return { code: 'relues', factures: v.docs.length };
}
