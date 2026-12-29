// Lot societes-base (24/12/2026) : première étape d'un passage « depuis la base » du robot « Journal de banque » pour une société
// (compta/preuves/societe-base.mjs), sans OneDrive. POST /api/compta?op=societebase&an=AAAA&entite=E, corps { code }.
// 1. contrôle, sans rien écrire : même code que le robot, sauvegarde récente, et chaque jeu lu par les calculs (relevés, FEC de N-1, grand
//    livre, sortes de pièces et entrées de documents réglées) présent, entier, de la version du lecteur en vigueur. Un jeu d'une autre
//    version serait sinon ignoré en silence par le classement ;
//    Lot jeu-neuf-societes-1 : une pièce qui vient d'être ajoutée aux réglages et n'a jamais été rangée devient une réserve (« pas encore lu,
//    à prouver »), si rien en base ne montre qu'elle a existé et si son absence ne change aucun calcul ; sinon refus, comme pour tout autre jeu ;
// 2. inventaire refait depuis le grand livre rangé (s'il est réglé), puis classement et TVA. Ouverture, journal, forme du FEC et liasse
//    suivent par leurs opérations. Aucun document lu. Réponse en nombres, codes et noms de jeux seulement (journal public).
import { createRequire } from 'node:module';
import { creerFaits, prefixeJeu, stockageQgEtat } from './_faits.js';
import { depotSupabase } from './_pieces.js';
import { porteEcriture } from './_porte.js';
import { comptesDe } from './_compta_journal.js';
import { configReleves, journalDesReleves, nomJeu, rangerClassementEntite } from './_compta_faits_releves.js';
import { entreesDe, LECTEURS, nomJeuDocuments } from './_compta_faits_documents.js';
import { rangerInventaireEntite } from './_compta_faits_inventaire.js';
import { reglesDe, VERSION_BANQUE_ENTITE } from '../compta/faits/banque-entite.js';
import { VERSION_FEC_ENTITE } from '../compta/faits/fec.js';
import { journalDe } from '../compta/faits/journal.js';
import { VERSIONS } from '../compta/faits/pieces-entite.js';
import { REGLES_JEU_RELEVES, VERSION_RELEVES } from '../compta/faits/releves.js';
import { empreinteDuCode } from '../compta/preuves/empreinte-code.js';
import { cleOuverture, REGLAGES } from '../compta/preuves/ouverture-lue.js';

const req = createRequire(import.meta.url);
const JOURNAL = req('../config/journal-entites.json');
/** lecteurs de documents dont une option du journal attend la pièce (ventes, nature des contrats) : jamais « sans effet » */
const LECTEURS_DU_JOURNAL = ['facture-emise', 'releve-assureur'];
/** ordre des clés sans effet ; seule la forme compte @param {any} x */
const canon = (x) => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

/** @param {string} code @param {string[]} [jeux] noms des jeux en cause */
const refus = (code, jeux) => ({ ok: false, code, erreur: `refusé (${code})${jeux ? ` : ${jeux.join(', ')}` : ''}`, ...(jeux ? { jeux } : {}) });

/** marque de fin dont le jeu a disparu (texte de api/_faits.js › jeuActifDate) @param {any} x */
const introuvable = (x) => /: jeu .* introuvable$/.test(String(x && x.message));

/** null si le serveur porte exactement le code du robot @param {any} code @param {() => string} [ici] */
export function codeRefuse(code, ici = empreinteDuCode) {
  let mien = null;
  try { mien = ici(); } catch { /* fichiers absents du serveur : version inconnue */ }
  if (!mien) return refus('code-inconnu');
  return code === mien ? null : refus('code-different');
}

/** jeu des relevés rangé avec d'autres règles ou d'autres comptes que les réglages @param {any} v @param {string} E */
const comptesChanges = (v, E) => v.regles_jeu !== REGLES_JEU_RELEVES || canon(v.config) !== canon(configReleves(comptesDe(E)));

/**
 * Journal provisoire demandé par un passage « depuis la base » (lot provisoire-depuis-base-2) : op=societebase étant sauté en cours d'exercice,
 * ses contrôles de la sauvegarde et des relevés sont faits ici, avant tout calcul et sans rien écrire. Relevés incomplets : normal en cours d'année.
 * @param {number} an @param {string} E @param {{ releves: any, classement: any }} jeux ceux que le calcul a lus
 * @param {{ porte?: () => Promise<any> }} [d]
 * @returns {Promise<any>} refus, ou { ok: true, releves } : jours d'arrêté et nombres seulement (journal public)
 */
export async function controlerProvisoire(an, E, { releves, classement }, d = {}) {
  try { await (d.porte || porteEcriture)(); } catch { return refus('sauvegarde-ancienne'); }
  const nom = [`${nomJeu(E)} ${an}`], v = releves && releves.valeur;
  if (!v) return refus('jeu-absent', nom);
  if (v.version_code !== VERSION_RELEVES) return refus('jeu-perime', nom);
  if (comptesChanges(v, E)) return refus('comptes-changes', nom);
  const cl = classement && classement.valeur;
  if (cl && cl.releves !== releves.cle) return refus('classement-perime', [`classement-${E.toLowerCase()} ${an}`]);
  const manque = new Set(v.manquants.map((/** @type {any} */ m) => m.compte)), avec = v.comptes.filter((/** @type {any} */ c) => c.releves.length);
  const lus = avec.map((/** @type {any} */ c) => c.releves.map((/** @type {any} */ r) => r.au).filter((/** @type {any} */ x) => /^\d{4}-\d\d-\d\d$/.test(String(x))).sort());
  const derniers = lus.map((/** @type {string[]} */ x) => x[x.length - 1]).filter(Boolean).sort();
  return { ok: true, releves: {
    comptes: v.comptes.length, sansReleve: v.comptes.length - avec.length, jourNonLu: lus.filter((/** @type {string[]} */ x) => !x.length).length,
    relevesSansJour: avec.reduce((/** @type {number} */ s, /** @type {any} */ c, /** @type {number} */ i) => s + c.releves.length - lus[i].length, 0),
    coupes: avec.filter((/** @type {any} */ c) => c.chaine !== true || c.debut_couvert !== true || manque.has(c.compte)).length,
    premier: derniers[0] || null, dernier: derniers[derniers.length - 1] || null, repris: !!cl, ancienClassement: !!cl && cl.version_code !== VERSION_BANQUE_ENTITE } };
}

/**
 * Jeux que les calculs de la société lisent : nom, exercice, version attendue et réglage à comparer.
 * @param {string} E @param {number} an @param {any} [cfg] config/journal-entites.json
 * @returns {{ nom: string, an: number, version: string, motif?: string, dossiers?: any[], entree?: string }[]} entree : id de l'entrée de documents
 */
export function jeuxAttendus(E, an, cfg = JOURNAL) {
  const e = E.toLowerCase(), p = (cfg.pieces && cfg.pieces[E]) || {};
  return [
    { nom: nomJeu(E), an, version: VERSION_RELEVES }, { nom: `fec-${e}`, an: an - 1, version: VERSION_FEC_ENTITE }, { nom: `gl-${e}`, an, version: VERSIONS.gl },
    // lot chelsy-cc-sci-3 : relevé du compte courant chez une SCI réglé sous pieces.<E>.sci.liste[i].cc
    ...Object.entries(VERSIONS).filter(([s]) => s !== 'gl' && (s === 'cc' ? !!(p.sci && Array.isArray(p.sci.liste) && p.sci.liste.some((/** @type {any} */ x) => x && x.cc)) : p[s])).map(([s, version]) => ({ nom: `${s}-${e}`, an, version })),
    ...(p.liasse_precedente ? [{ nom: `liasse-${e}`, an: an - 1, version: VERSIONS.liasse }] : []),
    ...entreesDe(E).map((x) => ({ nom: nomJeuDocuments(E, x.id), an, version: (LECTEURS[x.lecteur] || {}).version, motif: x.motif, ...(x.dossiers ? { dossiers: x.dossiers } : {}), entree: x.id }))
  ];
}

/** toutes les valeurs écrites sous une clé donnée d'un réglage, à toute profondeur @param {any} x @param {string[]} cles @returns {string[]} */
const citesSous = (x, cles) => (x && typeof x === 'object' ? Object.entries(x).flatMap(([k, v]) => [...(cles.includes(k) ? [v].flat().filter((y) => typeof y === 'string') : []), ...citesSous(v, cles)]) : []);

/**
 * Entrée de documents dont l'absence ne change aucun résultat d'avant : seule de son lecteur, sans famille de lignes partagée avec une autre
 * entrée du même compte, citée par aucune preuve d'inventaire ni d'intérêts, lue par aucune option du journal. Fonction pure.
 * @param {any} entree @param {any[]} entrees celles de la société, elle comprise @param {any[]} reglages règles de classement et du journal de la société
 */
export function entreeSansEffet(entree, entrees, reglages) {
  const autres = entrees.filter((x) => x.id !== entree.id), fam = entree.familles || [];
  return !LECTEURS_DU_JOURNAL.includes(entree.lecteur) && !autres.some((x) => x.lecteur === entree.lecteur)
    && !autres.some((x) => x.compte === entree.compte && (x.familles || []).some((/** @type {number} */ f) => fam.includes(f)))
    && !citesSous(reglages, ['entree', 'entrees', 'annuel']).includes(entree.id);
}

/**
 * Jeux absents d'un passage « depuis la base », triés : neufs (réserve) ou refusés. Neuf = ni marque de fin ni jeu en base, cité par aucun
 * calcul d'avant (classement et journal de l'exercice, obligatoires ; pour la plaquette N-1, aussi la liasse calculée de N-1 et l'ouverture),
 * et sans effet sur les calculs. Limite : un jeu effacé en entier, puis un calcul refait sans lui, ne se voit pas (relire tous les anciens
 * calculs coûterait trop de transfert ; la base est en ajout seul) ; un journal validé garde ses anciennes sources, un jeu rangé après n'y
 * est pas cité. Une panne de lecture lève.
 * @param {string} E @param {number} an @param {{ nom: string, an: number, entree?: string }[]} absents jeux sans marque de fin
 * @param {any} faits @param {(cle: string) => Promise<any>} lireCle clé de qg_etat, null si absente @param {{ entrees?: any[] }} [d]
 * @returns {Promise<{ neufs: string[], refuses: string[] }>}
 */
export async function trierAbsents(E, an, absents, faits, lireCle, d = {}) {
  const e = E.toLowerCase(), mot = (/** @type {{ nom: string, an: number }} */ x) => `${x.nom} ${x.an}`, tous = { neufs: [], refuses: absents.map(mot) };
  // lot fnp-tva-1 : le réglage des factures à recevoir ne lit les achats qu'à partir du premier exercice ouvert par une clé
  const entrees = d.entrees || entreesDe(E), { fnp_tva: tva, ...journal } = journalDe(E) || {}, reglages = [{ ...reglesDe(E), documents: null }, journal, an >= REGLAGES.premiereAnnee ? tva : null], n1 = (/** @type {any} */ x) => x.nom === `liasse-${e}` && x.an === an - 1;
  const possible = (/** @type {any} */ x) => (x.entree ? entreeSansEffet(entrees.find((y) => y.id === x.entree), entrees, reglages) : n1(x) && !(reglesDe(E) || {}).inventaire);
  if (!absents.some(possible)) return tous;
  // marque perdue avec son jeu = trace illisible, comme une trace obligatoire absente : aucun jeu n'est dit neuf
  const lire = (/** @type {string} */ nom, /** @type {number} */ a) => faits.jeuActif(nom, a).catch((/** @type {any} */ x) => { if (introuvable(x)) return undefined; throw x; });
  const [cl, jo] = await Promise.all([lire(`classement-${e}`, an), lire(`journal-${e}`, an)]);
  // une trace présente mais sans la liste des jeux qu'elle a lus ne prouve rien : aucun jeu n'est dit neuf
  const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x), sources = (/** @type {any} */ x) => objet(x) && objet(x.sources);
  const cites = cl && cl.valeur && cl.valeur.documents;
  if (!objet(cites) || !jo || !sources(jo.valeur)) return tous;
  // entrée renommée ou retirée : son ancien jeu, cité au dernier classement, ne serait plus lu
  if (Object.entries(cites).some(([id, k]) => k && !entrees.some((x) => x.id === id))) return tous;
  const traces = [cl.valeur, jo.valeur];
  if (absents.some(n1)) {
    const la = await lire(`liasse-appli-${e}`, an - 1), ouv = await lireCle(cleOuverture(E, an));
    if (la === undefined || (la && !sources(la.valeur)) || (ouv !== null && !sources(ouv))) return tous;
    traces.push(la && la.valeur, ouv);
  }
  const texte = JSON.stringify(traces);
  const neuf = await Promise.all(absents.map(async (x) => possible(x) && !texte.includes(prefixeJeu(x.nom, x.an)) && !(await faits.jeuEnBase(x.nom, x.an))));
  return { neufs: absents.filter((_, i) => neuf[i]).map(mot), refuses: absents.filter((_, i) => !neuf[i]).map(mot) };
}

/**
 * @param {{ an: number, entite: any, code: any }} b
 * @param {{ faits?: any, porte?: () => Promise<any>, code?: () => string, journal?: typeof journalDesReleves, maintenant?: Date, inventaire?: typeof rangerInventaireEntite, classement?: typeof rangerClassementEntite, lireCle?: (cle: string) => Promise<any>, attendus?: ReturnType<typeof jeuxAttendus>, entrees?: any[] }} [d] attendus, entrees : autres réglages (essais)
 * @returns {Promise<any>}
 */
export async function preparerSociete(b, d = {}) {
  const autre = codeRefuse(b.code, d.code);
  if (autre) return autre;
  const an = b.an, E = String(b.entite || '').toUpperCase();
  if (!Number.isInteger(an) || an < 2000 || an > 2100) return refus('annee-illisible');
  if (E === 'LMNP' || !/^[A-Z][A-Z0-9]{1,19}$/.test(E) || !journalDe(E) || !reglesDe(E) || !comptesDe(E).length) return refus('societe-sans-reglage');
  try { await (d.porte || porteEcriture)(); } catch { return refus('sauvegarde-ancienne'); }
  const faits = d.faits || creerFaits(stockageQgEtat());
  // null : aucune marque de fin ; false : marque dont le jeu est perdu
  const attendus = d.attendus || jeuxAttendus(E, an), jeux = await Promise.all(attendus.map((x) => faits.jeuActifDate(x.nom, x.an).catch((/** @type {any} */ x2) => { if (introuvable(x2)) return false; throw x2; })));
  const mot = (/** @type {{ nom: string, an: number }} */ x) => `${x.nom} ${x.an}`;
  const en = (/** @type {(j: any, x: any) => boolean} */ f) => attendus.filter((x, i) => f(jeux[i], x)).map(mot);
  const perdus = en((j) => j !== null && !(j && j.valeur));
  if (perdus.length) return refus('jeu-absent', perdus);
  const tri = await trierAbsents(E, an, attendus.filter((_, i) => jeux[i] === null), faits, d.lireCle || ((c) => depotSupabase().etatLire(c)), d);
  if (tri.refuses.length) return refus('jeu-absent', tri.refuses);
  const perimes = en((j, x) => j !== null && (!x.version || j.valeur.version_code !== x.version || (x.motif !== undefined && canon(j.valeur.motif) !== canon(x.motif)) || (x.dossiers !== undefined && canon(j.valeur.dossiers) !== canon(x.dossiers))));
  if (perimes.length) return refus('jeu-perime', perimes);
  const [rel, fec, gl] = jeux;
  if (comptesChanges(rel.valeur, E)) return refus('comptes-changes', [mot(attendus[0])]);
  if (!rel.valeur.complet) return refus('releves-incomplets', [mot(attendus[0])]);
  // entiers : un rangement coupé laisserait un FEC, un grand livre ou un relevé à moitié en base
  const shas = rel.valeur.docs.map((/** @type {any} */ x) => String(x.doc).split(':')[1]);
  const [journal, faitsFec, docsGl] = await Promise.all([(d.journal || journalDesReleves)(shas), fec.valeur.doc ? faits.faitsDuDoc('fec', fec.valeur.doc) : [], faits.lire(gl.valeur.docs || [])]);
  if (shas.some((/** @type {string} */ s) => !journal.has(s))) return refus('releve-absent-du-journal');
  if (!faitsFec.length || faitsFec.length !== fec.valeur.lignes) return refus('jeu-partiel', [mot(attendus[1])]);
  const lus = await Promise.all((gl.valeur.docs || []).map(async (/** @type {string} */ c) => { const v = docsGl.get(c); return { faits: v ? (await faits.faitsDuDoc('gl', c)).filter((/** @type {[string, any]} */ [, y]) => y.texte_sha === v.texte_sha) : [] }; }));
  if (!lus.length || lus.some((x) => !x.faits.length)) return refus('jeu-partiel', [mot(attendus[2])]);
  // mêmes refus que le passage complet (charger.mjs, rangerGrandLivre) : un seul grand livre, avec des comptes et des écritures lus
  if ((reglesDe(E) || {}).inventaire && (lus.length !== 1 || !Object.keys(gl.valeur.totaux || {}).length || !(gl.valeur.ecritures || {}).lues)) return refus('grand-livre-douteux', [mot(attendus[2])]);
  // tout est contrôlé : premières écritures
  const inventaire = await (d.inventaire || rangerInventaireEntite)(an, E, { faits, lus, gl: gl.valeur, maintenant: d.maintenant });
  if (inventaire && !inventaire.ok) return { ...refus('inventaire-en-erreur'), inventaire };
  const classement = await (d.classement || rangerClassementEntite)(an, E, { faits, journal: async () => journal, maintenant: d.maintenant });
  /** @type {Record<string, string>} */ const ranges = {};
  attendus.forEach((x, i) => { if (jeux[i]) ranges[mot(x)] = String(jeux[i].le).slice(0, 10); });
  return { ok: true, jeux: attendus.length - tri.neufs.length, ...(tri.neufs.length ? { neufs: tri.neufs } : {}), ranges, inventaire, classement };
}
