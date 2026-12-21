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
// Fichiers lus : ceux du dossier de l'exercice (comme le juge de l'étape 3). Réponses en comptes seulement (journal public).
import { createHash } from 'node:crypto';
import { creerFaits, stockageQgEtat, cleDoc } from './_faits.js';
import { faitsFacture, jeuFacture, lecteurFacture } from '../compta/faits/factures.js';
import { INTERMEDIAIRES, listerPieces, telechargerItem } from './_compta_intermediaires.js';
import { faitsFecActifs } from './_compta_faits_plateformes.js';

const canon = (/** @type {any} */ x) => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
export const MAX_TEXTE = 400000; // texte d'une facture : quelques Ko ; au-delà, refusé (jamais coupé)
/** règles de config dont dépend le jeu (gardées dans le jeu) */
const reglesDe = (/** @type {any} */ s) => ({ faits: s.faits, proprietes: s.proprietes ?? null, fec: s.fec ?? null });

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
  const vus = new Set();
  const fichiers = /** @type {{ id: string, nom: string, modifie?: string }[]} */ (s0.annee || []).filter((f) => !vus.has(f.id) && vus.add(f.id));
  if (!fichiers.length) return { ok: false, erreur: 'aucune facture de l\'exercice dans OneDrive' };
  const regles = reglesDe(source);
  const [actif, jeuFecActif] = await Promise.all([faits.jeuActif(id, an), faits.jeuActif('fec', an)]);
  const v = actif && actif.valeur;
  /** @type {Map<string, string>} */ const shaSansDate = new Map();
  for (const f of fichiers) if (!f.modifie) shaSansDate.set(f.id, createHash('sha256').update(await (d.telecharger || telechargerItem)(at, f.id)).digest('hex'));
  const memeFichier = (/** @type {any} */ f, /** @type {any} */ x) => x.id === f.id && !!x.texte_sha
    && (f.modifie ? x.modifie === f.modifie : !x.modifie && x.doc === cleDoc(/** @type {string} */ (shaSansDate.get(f.id)), L.version));
  const memeVersion = !!v && v.version_code === L.version;
  if (memeVersion && v.jeu_fec === (jeuFecActif ? jeuFecActif.cle : null) && canon(v.config) === canon(regles) && v.docs.length === fichiers.length && fichiers.every((f) => v.docs.some((/** @type {any} */ x) => memeFichier(f, x)))) {
    return { ok: true, deja: true, fichiers: fichiers.length, lignes: v.lignes.length, aLire: [], ecrites: 0, ms: Date.now() - t0 };
  }
  const ranges = memeVersion ? fichiers.filter((f) => v.docs.some((/** @type {any} */ x) => memeFichier(f, x))) : [];
  const aLire = fichiers.filter((f) => !ranges.includes(f));
  const envoyes = Array.isArray(corps.fichiers) ? corps.fichiers : null;
  if (aLire.length && !envoyes) return { ok: true, deja: false, aLire: aLire.map((f) => ({ id: f.id, nom: f.nom, modifie: f.modifie || null })), ecrites: 0, ms: Date.now() - t0 };
  /** @type {Map<string, any>} */ const paires = new Map();
  const docs = [];
  for (const f of aLire) {
    const e = /** @type {any[]} */ (envoyes).find((x) => x && x.id === f.id);
    if (!e) return { ok: false, erreur: 'une facture à lire manque dans l\'envoi : rien écrit' };
    if ((e.modifie || null) !== (f.modifie || null)) return { ok: false, erreur: 'fichier modifié entre la liste et l\'envoi : rien écrit' };
    if (shaSansDate.has(f.id) && e.octetsSha !== shaSansDate.get(f.id)) return { ok: false, erreur: 'empreinte envoyée différente des octets du fichier (sans date de modification) : rien écrit' };
    if (typeof e.texte !== 'string' || e.texte.length > MAX_TEXTE) return { ok: false, erreur: 'texte d\'une facture absent ou trop long : rien écrit' };
    const { doc, faits: l } = faitsFacture(source.faits.lecteur, { texte: e.texte, octetsSha: e.octetsSha, nom: f.nom, id: f.id, modifie: f.modifie });
    // mêmes octets déjà rangés avec un autre texte extrait : les faits rangés sont repris tels quels (jamais deux contenus
    // sous les mêmes clés de position)
    const range = paires.has(doc[0]) ? paires.get(doc[0]) : (await faits.lire([doc[0]])).get(doc[0]);
    if (range && range.texte_sha && range.texte_sha !== doc[1].texte_sha) {
      const anciens = paires.has(doc[0]) ? (docs.find((x) => x.doc === doc[0]) || { faits: [] }).faits : (await faits.faitsDuDoc(source.faits.lecteur, doc[0])).filter(([, y]) => y.texte_sha === range.texte_sha);
      docs.push({ doc: doc[0], id: f.id, modifie: f.modifie || null, nom: f.nom, texte_sha: range.texte_sha, faits: anciens });
      continue;
    }
    if (!range) paires.set(doc[0], doc[1]);
    for (const [k, x] of l) paires.set(k, x);
    docs.push({ doc: doc[0], id: f.id, modifie: f.modifie || null, nom: f.nom, texte_sha: doc[1].texte_sha, faits: l });
  }
  for (const f of ranges) {
    const x = v.docs.find((/** @type {any} */ y) => memeFichier(f, y));
    const l = (await faits.faitsDuDoc(source.faits.lecteur, x.doc)).filter(([, y]) => y.texte_sha === x.texte_sha);
    // nombre de faits gardé dans le jeu : une facture sans valeur lue (0) est permise, un fait perdu ne l'est pas
    if (l.length !== x.faits) return { ok: false, erreur: 'faits rangés introuvables pour une facture déjà lue : rien écrit' };
    docs.push({ doc: x.doc, id: f.id, modifie: f.modifie || null, nom: f.nom, texte_sha: x.texte_sha, faits: l });
  }
  const fec = await faitsFecActifs(faits, an);
  const { jeu, fin } = jeuFacture(an, docs, { ...source, ...regles }, fec, d.maintenant || new Date());
  paires.set(jeu[0], jeu[1]);
  if (!(actif && actif.cle === jeu[0])) paires.set(fin[0], fin[1]);
  const r = await faits.ajouter([...paires]);
  const j = jeu[1];
  return { ok: true, deja: false, fichiers: fichiers.length, lus: aLire.length, relus: ranges.length, lignes: j.lignes.length, aProuver: j.a_prouver.length, horsExercice: j.hors_exercice,
    fecAbsent: !fec.fec, totauxEgauxFec: Object.values(j.comparaison).filter((/** @type {any} */ x) => x.ecart === 0).length, totaux: Object.keys(j.comparaison).length, aLire: [], ecrites: r.ecrites, ms: Date.now() - t0 };
}
