// Lot societes-base (24/12/2026) : première étape d'un passage « depuis la base » du robot « Journal de banque » pour une société
// (compta/preuves/societe-base.mjs), sans OneDrive. POST /api/compta?op=societebase&an=AAAA&entite=E, corps { code }.
// 1. contrôle, sans rien écrire : même code que le robot, sauvegarde récente, et chaque jeu lu par les calculs (relevés, FEC de N-1, grand
//    livre, sortes de pièces et entrées de documents réglées) présent, entier, de la version du lecteur en vigueur. Un jeu d'une autre
//    version serait sinon ignoré en silence par le classement ;
// 2. inventaire refait depuis le grand livre rangé (s'il est réglé), puis classement et TVA. Ouverture, journal, forme du FEC et liasse
//    suivent par leurs opérations. Aucun document lu. Réponse en nombres, codes et noms de jeux seulement (journal public).
import { createRequire } from 'node:module';
import { creerFaits, stockageQgEtat } from './_faits.js';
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

const req = createRequire(import.meta.url);
const JOURNAL = req('../config/journal-entites.json');
/** ordre des clés sans effet ; seule la forme compte @param {any} x */
const canon = (x) => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

/** @param {string} code @param {string[]} [jeux] noms des jeux en cause */
const refus = (code, jeux) => ({ ok: false, code, erreur: `refusé (${code})${jeux ? ` : ${jeux.join(', ')}` : ''}`, ...(jeux ? { jeux } : {}) });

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
 * @returns {{ nom: string, an: number, version: string, motif?: string }[]}
 */
export function jeuxAttendus(E, an, cfg = JOURNAL) {
  const e = E.toLowerCase(), p = (cfg.pieces && cfg.pieces[E]) || {};
  return [
    { nom: nomJeu(E), an, version: VERSION_RELEVES }, { nom: `fec-${e}`, an: an - 1, version: VERSION_FEC_ENTITE }, { nom: `gl-${e}`, an, version: VERSIONS.gl },
    ...Object.entries(VERSIONS).filter(([s]) => s !== 'gl' && p[s]).map(([s, version]) => ({ nom: `${s}-${e}`, an, version })),
    ...(p.liasse_precedente ? [{ nom: `liasse-${e}`, an: an - 1, version: VERSIONS.liasse }] : []),
    ...entreesDe(E).map((x) => ({ nom: nomJeuDocuments(E, x.id), an, version: (LECTEURS[x.lecteur] || {}).version, motif: x.motif }))
  ];
}

/**
 * @param {{ an: number, entite: any, code: any }} b
 * @param {{ faits?: any, porte?: () => Promise<any>, code?: () => string, journal?: typeof journalDesReleves, maintenant?: Date, inventaire?: typeof rangerInventaireEntite, classement?: typeof rangerClassementEntite }} [d]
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
  const attendus = jeuxAttendus(E, an), jeux = await Promise.all(attendus.map((x) => faits.jeuActifDate(x.nom, x.an).catch((/** @type {any} */ x2) => { if (/: jeu .* introuvable$/.test(String(x2 && x2.message))) return null; throw x2; })));
  const mot = (/** @type {{ nom: string, an: number }} */ x) => `${x.nom} ${x.an}`;
  const en = (/** @type {(j: any, x: any) => boolean} */ f) => attendus.filter((x, i) => f(jeux[i], x)).map(mot);
  const absents = en((j) => !j || !j.valeur);
  if (absents.length) return refus('jeu-absent', absents);
  const perimes = en((j, x) => !x.version || j.valeur.version_code !== x.version || (x.motif !== undefined && canon(j.valeur.motif) !== canon(x.motif)));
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
  attendus.forEach((x, i) => { ranges[mot(x)] = String(jeux[i].le).slice(0, 10); });
  return { ok: true, jeux: attendus.length, ranges, inventaire, classement };
}
