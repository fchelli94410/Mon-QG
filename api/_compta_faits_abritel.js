// Lot base 3 (21/12/2026) : export « Revenus » Abritel de l'exercice rangé en faits (compta/faits/abritel.js) par
// api/_faits.js, sur demande du robot « Comptes intermédiaires » (POST /api/compta?op=abritelfaits&an=AAAA). Lu une fois :
// si le jeu actif a été calculé sur les mêmes fichiers (id + date de modification OneDrive) et le même jeu « fec », rien
// n'est téléchargé ni écrit. Réponse en comptes seulement (aucun montant : journal public des robots).
import { creerFaits, stockageQgEtat } from './_faits.js';
import { faitsAbritel, jeuAbritel, VERSION_ABRITEL } from '../compta/faits/abritel.js';
import { INTERMEDIAIRES, listerPieces, telechargerItem } from './_compta_intermediaires.js';

/** faits « fec » du jeu actif de l'exercice (ou null s'il n'y en a pas) */
export async function faitsFecActifs(/** @type {ReturnType<typeof creerFaits>} */ faits, /** @type {number} */ an) {
  const actif = await faits.jeuActif('fec', an);
  if (!actif) return { fec: null, jeuFec: null };
  return { fec: await faits.faitsDuDoc('fec', actif.valeur.doc, { max: 200000 }), jeuFec: actif.cle };
}

/**
 * @param {string} at @param {number} an
 * @param {{ faits?: ReturnType<typeof creerFaits>, lister?: typeof listerPieces, telecharger?: typeof telechargerItem, source?: any, maintenant?: Date }} [d]
 */
export async function rangerAbritel(at, an, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const t0 = Date.now();
  const faits = d.faits || creerFaits(stockageQgEtat());
  const source = d.source || INTERMEDIAIRES.sources.find((s) => s.id === 'abritel');
  if (!source) return { ok: false, erreur: 'source abritel absente de la configuration' };
  const liste = await (d.lister || listerPieces)(at, an);
  const fichiers = /** @type {{ id: string, nom: string, modifie?: string }[]} */ ((liste.sources || []).find((/** @type {any} */ s) => s.id === 'abritel')?.annee || []);
  if (!fichiers.length) return { ok: false, erreur: 'aucun export Abritel de l\'exercice dans OneDrive' };
  const [actif, jeuFecActif] = await Promise.all([faits.jeuActif('abritel', an), faits.jeuActif('fec', an)]);
  const v = actif && actif.valeur;
  const memes = v && v.version_code === VERSION_ABRITEL && v.jeu_fec === (jeuFecActif ? jeuFecActif.cle : null) && v.docs.length === fichiers.length
    && fichiers.every((f) => f.modifie && v.docs.some((/** @type {any} */ x) => x.id === f.id && x.modifie === f.modifie));
  if (memes) return { ok: true, deja: true, fichiers: fichiers.length, lignes: v.lignes.length, telecharges: 0, ecrites: 0, ms: Date.now() - t0 };
  const exports = [];
  /** @type {[string, any][]} */ const paires = [];
  for (const f of fichiers) {
    const octets = await (d.telecharger || telechargerItem)(at, f.id);
    const { doc, faits: l } = faitsAbritel({ octets, nom: f.nom, id: f.id, modifie: f.modifie });
    if (!(await faits.lire([doc[0]])).has(doc[0])) paires.push(doc);
    paires.push(...l);
    exports.push({ doc: doc[0], id: f.id, modifie: f.modifie || null, faits: l });
  }
  if (exports.every((e) => !e.faits.length)) return { ok: false, erreur: 'exports Abritel sans aucune ligne : étape non tenue, rien écrit' };
  const fec = await faitsFecActifs(faits, an);
  const { jeu, fin } = jeuAbritel(an, exports, source, fec, d.maintenant || new Date());
  paires.push(jeu);
  if (!(actif && actif.cle === jeu[0])) paires.push(fin);
  const r = await faits.ajouter(paires);
  const c = jeu[1].comparaison;
  return { ok: true, deja: false, fichiers: fichiers.length, telecharges: fichiers.length, lignes: jeu[1].lignes.length, doublons: jeu[1].doublons, aProuver: jeu[1].a_prouver.length,
    fecAbsent: !fec.fec, totauxEgauxFec: Object.values(c).filter((x) => x.ecart === 0).length, totaux: Object.keys(c).length, ecrites: r.ecrites, ms: Date.now() - t0 };
}

/** Lecture pour chercher_base (table « plateformes ») : vue à plat du jeu actif, sans aucun calcul nouveau */
export async function lignesPlateforme(/** @type {string} */ plateforme, /** @type {number} */ an, faits = creerFaits(stockageQgEtat())) {
  const actif = await faits.jeuActif(plateforme, an);
  if (!actif) return { lignes: [], jeu: null, comparaison: null };
  return { lignes: actif.valeur.lignes, jeu: actif.cle, comparaison: actif.valeur.comparaison, a_prouver: actif.valeur.a_prouver };
}
