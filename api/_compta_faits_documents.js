// Lot FCI-31b-1 (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-31b1.md v3 relu « pro ») : documents de banque d'une
// entité autres que les relevés de compte (aujourd'hui : relevés de factures des frais bancaires) lus une fois et rangés en FAITS,
// sur demande du robot « Journal de banque » (POST /api/compta?op=documentsfaits&an=AAAA&entite=XXX). Même échange que les
// relevés : 1er appel sans texte → le serveur dit quels documents ne sont pas encore rangés ; 2e appel avec TOUS ces textes.
// Le serveur liste lui-même les fichiers (config/classement-entites.json › entites.<E>.documents : compte suivi + motif, dossiers
// AAAA-1, AAAA et AAAA+1 : une facture est cherchée par son n° dans tous les documents lus) ; il re-télécharge chaque PDF et
// refuse toute empreinte différente. Jeu « documents-<entité> » : contrôles de lecture par document (« à prouver » + raisons),
// périodes couvertes, trous de l'exercice ; complet = tous lus et contrôlés et l'exercice couvert sans trou. Puis le jeu
// « classement-<entité> » est recalculé (rangerClassementEntite lit ce jeu). Aucun montant ni n° de compte dans les réponses.
import { creerFaits, stockageQgEtat, cleDoc, cleJeu, cleFin } from './_faits.js';
import { compteSuivi, enfants, telechargerReleve } from './_compta_journal.js';
import { faitsReleveFactures, lectureFactures, VERSION_FACTURES } from '../compta/faits/releve-factures.js';
import { reglesDe } from '../compta/faits/banque-entite.js';
import { rangerClassementEntite } from './_compta_faits_releves.js';

const SHA = /^[0-9a-f]{64}$/;
export const MAX_TEXTE_DOC = 200000;
export const nomJeuDocuments = (/** @type {string} */ entite) => `documents-${String(entite).toLowerCase()}`;
/** documents suivis d'une entité (null si aucun) : { compte, motif } */
export const documentsDe = (/** @type {string} */ entite) => { const r = reglesDe(entite); return (r && r.documents) || null; };
const jourApres = (/** @type {string} */ d) => new Date(Date.parse(`${d}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);

/** fichiers du motif dans les dossiers AAAA-1, AAAA, AAAA+1 du compte suivi @param {string} at @param {number} an @param {string} entite */
export async function listerDocuments(at, an, entite) {
  if (!Number.isInteger(an) || an < 2000) return { ok: false, erreur: 'année illisible' };
  const cfg = documentsDe(entite), c = cfg && compteSuivi(cfg.compte);
  if (!cfg || !c) return { ok: false, erreur: 'entité sans documents suivis' };
  const re = new RegExp(cfg.motif), base = `${c.racine}/${c.dossier}`;
  // compte sans sous-dossier d'année (config annees: false, lot Chelsy-35) : un seul dossier, l'année est celle du nom (AAAA en tête)
  const l = c.annees === false
    ? (await enfants(at, base)).filter((x) => { const y = Number(String(x.nom).slice(0, 4)); return y >= an - 1 && y <= an + 1; })
    : (await Promise.all([an - 1, an, an + 1].map((a) => enfants(at, `${base}/${a}`)))).flat();
  return { ok: true, an, entite, compte: cfg.compte, fichiers: l.filter((x) => re.test(x.nom)).sort((x, y) => x.nom.localeCompare(y.nom)) };
}

/**
 * Périodes et trous : couverture de l'exercice par les documents contrôlés.
 * @param {number} an @param {{ du: string | null, au: string | null }[]} ok
 */
export function couvertureExercice(an, ok) {
  const p = ok.filter((x) => x.du && x.au).map((x) => ({ du: /** @type {string} */ (x.du), au: /** @type {string} */ (x.au) })).sort((a, b) => a.du.localeCompare(b.du));
  /** @type {{ du: string, au: string }[]} */ const trous = [];
  let suivant = `${an}-01-01`;
  for (const x of p) {
    if (x.au < suivant) continue;
    if (x.du > suivant && suivant <= `${an}-12-31`) trous.push({ du: suivant, au: x.du < `${an + 1}-01-01` ? new Date(Date.parse(`${x.du}T12:00:00Z`) - 864e5).toISOString().slice(0, 10) : `${an}-12-31` });
    suivant = jourApres(x.au);
  }
  if (suivant <= `${an}-12-31`) trous.push({ du: suivant, au: `${an}-12-31` });
  return { periodes: p, trous };
}

/**
 * @param {string} at @param {number} an @param {{ documents?: { id: string, empreinte: string, texte?: string }[] }} corps
 * @param {{ faits?: ReturnType<typeof creerFaits>, lister?: typeof listerDocuments, telecharger?: (at: string, id: string) => Promise<{ empreinte: string }>,
 *   classement?: (an: number, entite: string, d: any) => Promise<any>, maintenant?: Date }} [d]
 * @param {string} [entite]
 */
export async function rangerDocuments(at, an, corps = {}, d = {}, entite = '') {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const cfg = documentsDe(entite);
  if (!cfg) return { ok: false, erreur: 'entité sans documents suivis' };
  const t0 = Date.now(), faits = d.faits || creerFaits(stockageQgEtat()), nom = nomJeuDocuments(entite);
  const envoyes = Array.isArray(corps.documents) ? corps.documents : [];
  for (const e of envoyes) if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !SHA.test(String(e.empreinte))) return { ok: false, erreur: 'document illisible dans l\'envoi (id, empreinte) : rien écrit' };
  if (new Set(envoyes.map((e) => e.id)).size !== envoyes.length) return { ok: false, erreur: 'même fichier deux fois dans l\'envoi : rien écrit' };
  const liste = await (d.lister || listerDocuments)(at, an, entite);
  if (!liste || !liste.ok) return { ok: false, erreur: 'liste des documents illisible' };
  const fichiers = /** @type {any[]} */ (liste.fichiers || []);
  /** @type {Map<string, any>} */ const parId = new Map(fichiers.map((/** @type {any} */ f) => [f.id, f]));
  for (const e of envoyes) if (!parId.has(e.id)) return { ok: false, erreur: 'document hors des dossiers suivis : rien écrit' };
  const manquants = fichiers.filter((/** @type {any} */ f) => !envoyes.some((e) => e.id === f.id)).map((/** @type {any} */ f) => ({ id: f.id, nom: f.nom }));
  // même PDF sous deux noms (même empreinte) : un seul document, les autres fichiers notés « doublons » (jamais lus deux fois)
  const tries = [...envoyes].sort((x, y) => String(parId.get(x.id).nom).localeCompare(String(parId.get(y.id).nom)));
  /** @type {Map<string, any>} */ const uniques = new Map();
  for (const e of tries) if (!uniques.has(e.empreinte) || typeof e.texte === 'string') uniques.set(e.empreinte, uniques.has(e.empreinte) ? { ...e, id: uniques.get(e.empreinte).id } : e);
  const doublons = tries.filter((e) => uniques.get(e.empreinte).id !== e.id).map((e) => ({ id: e.id, nom: parId.get(e.id).nom }));
  const docsEnvoyes = [...uniques.values()];
  const cle = (/** @type {string} */ s) => cleDoc(s, VERSION_FACTURES);
  // contrôles de lecture : rangés dans le jeu « documents-<entité> » du passage qui a lu le document ; ce passage a pu être celui
  // d'une autre année : un fichier du dossier Y est listé par les passages Y-1 à Y+1, et ce passage lit les dossiers an-1 à an+1, donc ses
  // contrôles sont dans un jeu an-2 à an+2 de même version (relecture 2). Jamais rangés (coupure
  // entre écritures) = document redemandé (seul cas de relecture : doc et faits réécrits à l'identique, donc sans écriture)
  const [existants, actif, ...autour] = await Promise.all([faits.lire(docsEnvoyes.map((e) => cle(e.empreinte))), faits.jeuActif(nom, an), ...[-2, -1, 1, 2].map((k) => faits.jeuActif(nom, an + k))]);
  /** @type {Map<string, string[]>} */ const controles = new Map();
  for (const j of [...autour, actif]) for (const x of /** @type {any[]} */ ((j && j.valeur && j.valeur.version_code === VERSION_FACTURES && j.valeur.docs) || [])) if (Array.isArray(x.controles_lecture)) controles.set(x.doc, x.controles_lecture);
  const aLire = docsEnvoyes.filter((e) => !existants.has(cle(e.empreinte)) || !controles.has(cle(e.empreinte)));
  const avecTexte = aLire.filter((e) => typeof e.texte === 'string');
  if (aLire.length && avecTexte.length !== aLire.length) {
    if (avecTexte.length) return { ok: false, erreur: 'textes partiels : tous les documents demandés sont envoyés ensemble : rien écrit' };
    return { ok: true, deja: false, aLire: aLire.map((e) => e.empreinte), ecrites: 0, ms: Date.now() - t0 };
  }
  for (const e of avecTexte) if (/** @type {string} */ (e.texte).length > MAX_TEXTE_DOC) return { ok: false, erreur: 'texte d\'un document trop long : rien écrit' };
  const pdfs = await Promise.all(avecTexte.map((e) => (d.telecharger || ((a, id) => telechargerReleve(a, cfg.compte, id, false, cfg.motif)))(at, e.id)));
  if (pdfs.some((p, i) => p.empreinte !== avecTexte[i].empreinte)) return { ok: false, erreur: 'empreinte envoyée différente du PDF re-téléchargé : rien écrit' };
  /** @type {[string, any][]} */ const nouveaux = [];
  /** @type {Map<string, [string, any][]>} */ const faitsDe = new Map();
  for (const e of avecTexte) {
    const f = parId.get(e.id);
    const r = faitsReleveFactures({ texte: /** @type {string} */ (e.texte), octetsSha: e.empreinte, nom: f.nom, id: e.id, modifie: f.modifie || null });
    nouveaux.push(r.doc, ...r.faits); controles.set(r.doc[0], r.aProuver); faitsDe.set(r.doc[0], r.faits);
  }
  const docs = [];
  for (const e of docsEnvoyes) {
    const k = cle(e.empreinte), f = parId.get(e.id);
    const dv = faitsDe.has(k) ? /** @type {any} */ (nouveaux.find(([c]) => c === k))[1] : existants.get(k);
    const l = faitsDe.get(k) || (await faits.faitsDuDoc('releve-factures', k)).filter(([, y]) => y.texte_sha === dv.texte_sha);
    const lu = lectureFactures(l);
    const cl = /** @type {string[]} */ (controles.get(k));
    // contrôles refaits à chaque passage (sans relire) : nom du fichier « AAAA-MM » = mois de la période imprimée
    const nomOk = lu.du && String(f.nom).startsWith(`${lu.du.slice(0, 7)} `);
    docs.push({ doc: k, id: e.id, nom: f.nom, modifie: f.modifie || null, texte_sha: dv.texte_sha || null, du: lu.du, au: lu.au, factures: lu.factures.map((x) => x.cle), controles_lecture: cl, a_prouver: [...cl, ...(nomOk ? [] : ['nom du fichier différent de la période imprimée'])] });
  }
  // deux documents sur des périodes qui se chevauchent : aucun des deux ne prouve (mois en double)
  for (const x of docs) if (x.du && x.au && docs.some((y) => y !== x && y.du && y.au && y.du <= /** @type {string} */ (x.au) && /** @type {string} */ (x.du) <= y.au)) x.a_prouver.push('période en double avec un autre document');
  const ok = docs.filter((x) => !x.a_prouver.length);
  const { periodes, trous } = couvertureExercice(an, ok);
  const contenu = {
    regle: 'documents de banque de l\'entité (relevés de factures) lus une fois en faits ; un document sert de preuve seulement si tous ses contrôles de lecture passent ; complet = tous les fichiers listés lus, ceux qui touchent l\'exercice (ou de période illisible) contrôlés, exercice couvert sans trou',
    version_code: VERSION_FACTURES, entite, motif: cfg.motif, docs, manquants, doublons, couverture: periodes, trous,
    // un document des années voisines en échec ne prouve rien mais ne rend pas l'exercice incomplet (lot FCI-31b1-bis)
    complet: !manquants.length && docs.filter((x) => !x.du || !x.au || (x.du <= `${an}-12-31` && x.au >= `${an}-01-01`)).every((x) => !x.a_prouver.length) && !trous.length
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu(nom, an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin(nom, an, d.maintenant || new Date()), { jeu: jeu[0], version_code: VERSION_FACTURES, documents: docs.length, a_prouver: docs.length - ok.length }]);
  const neuf = !(actif && actif.cle === jeu[0]);
  // doc, faits, jeu puis fin dans UN envoi (les contrôles de lecture ne vivent que dans le jeu)
  const ecrites = nouveaux.length || neuf ? (await faits.ajouter([...nouveaux, ...(neuf ? [jeu, fin] : [])])).ecrites : 0;
  let classement;
  try { classement = await (d.classement || rangerClassementEntite)(an, entite, { faits, maintenant: d.maintenant }); } catch (x) { classement = { ok: false, erreur: String(/** @type {any} */ (x).message || x).slice(0, 200) }; }
  return { ok: true, deja: !nouveaux.length && !neuf, documents: docs.length, lus: avecTexte.length, aLire: [], aProuver: docs.length - ok.length, trous: trous.length, manquants: manquants.length, doublons: doublons.length, complet: contenu.complet, ecrites, ms: Date.now() - t0, classement };
}

/** factures et couverture des documents CONTRÔLÉS du jeu actif (pour le classement) @param {number} an @param {string} entite @param {any} faits */
export async function facturesControlees(an, entite, faits) {
  const actif = await faits.jeuActif(nomJeuDocuments(entite), an);
  if (!actif) return { documents: null, factures: [], couverture: [] };
  const ok = /** @type {any[]} */ (actif.valeur.docs).filter((x) => !x.a_prouver.length);
  const factures = [];
  for (const x of ok) {
    const l = (await faits.faitsDuDoc('releve-factures', x.doc)).filter(([, y]) => y.texte_sha === x.texte_sha);
    for (const f of lectureFactures(l).factures) factures.push({ ...f, doc: x.doc });
  }
  return { documents: actif.cle, factures, couverture: ok.filter((x) => x.du && x.au).map((x) => ({ du: x.du, au: x.au })) };
}
