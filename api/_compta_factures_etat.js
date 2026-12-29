// Lot factures-etat-1 (28/12/2026), étape 77 : lit ce qui est déjà rangé (pièces, liens, banque, comptes rendus de gérant), demande la liste
// à compta/preuves/factures-etat.js et la range dans base-factures:<an>. Aucun document relu, aucune écriture comptable, aucune case.
// Demandé par le journal LMNP au début de son passage (lot factures-dites-1) : un échec ici ne l'arrête pas, il dit alors « non lues » ; l'ancienne liste reste avec sa date.
import { createRequire } from 'node:module';
import { LIBELLES_VENDEURS, faitsDe, piecesDeLAnnee } from './_compta_base.js';
import { lignesGerant } from './_compta_faits_gerants.js';
import { depotSupabase } from './_pieces.js';
import { facturesEtat } from '../compta/preuves/factures-etat.js';
import { APRES_J, net } from '../compta/preuves/joindre.js';
import { CFG_RECUL } from '../compta/preuves/dettes-cloture.js';
import { OPTIONS_LIENS, verdictsEtReportees } from './_compta_reportees.js';
import { jourParis } from './_compta_veille.js';

const req = createRequire(import.meta.url);
const SOURCES = /** @type {any[]} */ (req('../config/intermediaires.json').sources || []);
/** plateformes qui retiennent leur commission : premier mot de leur source, comme dettes-cloture.js */
export const PLATEFORMES = [...new Set(SOURCES.filter((s) => s.plateforme).map((s) => net(s.id).split(' ')[0]))];
/** biens confiés à un gérant (compte 467 de la source) ; une conciergerie envoie sa facture, elle n'est pas un gérant */
const GERANTS = SOURCES.filter((s) => s.faits && s.faits.bien && /^467\b/.test(String(s.compteIntermediaire)));
export const BIENS_GERES = [...new Set(GERANTS.map((s) => s.faits.bien))];
/** conciergeries et gérants : nom écrit par la config de leur paiement en banque */
export const INTERMEDIAIRES = SOURCES.filter((s) => !s.plateforme && s.banque && s.banque.libelle).map((s) => new RegExp(s.banque.libelle, 'i'));
export const CLE_FACTURES = (/** @type {number} */ an) => `base-factures:${an}`;

/** date (ou mois) de chaque dépense des comptes rendus, par fait @param {number[]} annees @param {any} faits */
async function datesDesGerants(annees, faits) {
  /** @type {Map<string, string|null>} */ const dates = new Map();
  if (faits) for (const a of annees) for (const s of GERANTS) for (const l of (await lignesGerant(s.id, a, faits)).lignes || []) if (l && l.fait) dates.set(l.fait, l.date || l.periode || null);
  return dates;
}

/** factures de l'année payées l'année suivante, reliées à nouveau avec ce qui vient d'être lu (lot factures-dites-1) : jamais celles rangées par un vieux calcul des liens
 * @param {number} an @param {any} depot @param {{ liens: any, suite: any, banque: any, suivante: any, pieces: any[][] }} lu */
async function reporteesDuPassage(an, depot, { liens, suite, banque, suivante, pieces }) {
  if (!suite || !Array.isArray(suite.liens) || !suivante || !Array.isArray(suivante.lignes)) return { reportees: [], refusees: [] };
  const lus = /** @type {Record<string, any>} */ ({ [`base-liens:${an}`]: liens, [`base-banque:${an}`]: banque });
  const r = await verdictsEtReportees(an + 1, { pieces: pieces[1], lignes: suivante.lignes, liens: suite.liens, faits: faitsDe(depot), lire: async (c) => (c in lus ? lus[c] : depot.etatLire(c)), lirePieces: async (a) => (a === an ? pieces[0] : piecesDeLAnnee(depot, a)) });
  return { reportees: r.reportees, refusees: r.refusees };
}

/**
 * Calcule la liste, la range et la relit ; la rend pour le journal du même passage.
 * @param {number} an @param {{ depot?: any, le?: string }} d @returns {Promise<any>} valeur rangée, ou { refus }
 */
async function calculerEtRanger(an, d) {
  if (!Number.isInteger(an)) return { refus: 'annee' };
  const depot = d.depot || depotSupabase(), annees = [an, an + 1];
  const [liens, suite, ...banques] = await Promise.all([...annees.map((a) => depot.etatLire(`base-liens:${a}`)), ...[an - 1, ...annees].map((a) => depot.etatLire(`base-banque:${a}`))]);
  if (!liens) return { refus: 'liens-absents' };
  if (!banques[1]) return { refus: 'banque-absente' };
  const pieces = await Promise.all(annees.map((a) => piecesDeLAnnee(depot, a)));
  if (!Array.isArray(liens.liens) || !Array.isArray(banques[1].lignes)) return { refus: 'forme' };
  const ensuite = await reporteesDuPassage(an, depot, { liens, suite, banque: banques[1], suivante: banques[2], pieces });
  const r = facturesEtat({ an, pieces: pieces.flat(), bases: [{ liens: liens.liens }, ...(suite ? [{ liens: suite.liens, ...ensuite }] : [])], banques: Object.fromEntries(banques.map((b, i) => [an - 1 + i, b ? b.lignes : null])),
    plateformes: PLATEFORMES, alias: LIBELLES_VENDEURS, geres: BIENS_GERES, intermediaires: INTERMEDIAIRES, groupes: OPTIONS_LIENS.groupes, datesGerant: await datesDesGerants(annees, faitsDe(depot)) });
  const le = d.le || new Date().toISOString(), v = { le, sources: { liens: liens.maj || null, liens_suivants: suite ? suite.maj || null : null, banques: banques.map((b) => (b ? b.maj || null : null)) }, ...r };
  await depot.etatEcrire(CLE_FACTURES(an), v);
  const relu = await depot.etatLire(CLE_FACTURES(an));
  return relu && relu.le === le && Array.isArray(relu.lignes) && relu.lignes.length === r.lignes.length ? { ...v, suite: !!suite } : { refus: 'non-relue' };
}

/** au-delà, le journal part sans la liste ; lot factures-delai-1 : 16 s mesurées sur le serveur de secours, 60 s laissent finir sous les 120 s de Vercel */
const ATTENTE_MS = 60e3;
/**
 * Liste du passage, pour le journal : jamais une exception, jamais plus que le délai. Un rangement qui finit après n'a aucun effet sur le journal, qui ne lit pas cette clé.
 * @param {number} an @param {{ depot?: any, le?: string, attente?: number }} [d]
 * @returns {Promise<{ reponse: { ok: boolean, code?: string, etats?: Record<string, number>, doublons?: number }, valeur: any }>} reponse : codes et nombres seulement, pour le robot
 */
export async function facturesDuPassage(an, d = {}) {
  /** @type {any} */ let minuteur;
  const trop = new Promise((ok) => { minuteur = setTimeout(() => ok({ refus: 'trop-long' }), d.attente || ATTENTE_MS); });
  const calcul = calculerEtRanger(an, d).catch((e) => ({ refus: /^forme inattendue|^compte des pièces/.test(String(e && /** @type {any} */ (e).message)) ? 'forme' : 'lecture-ratee' }));
  try {
    const v = /** @type {any} */ (await Promise.race([calcul, trop]));
    return v.refus ? { reponse: { ok: false, code: v.refus }, valeur: null } : { reponse: { ok: true, etats: v.etats, doublons: v.doublons }, valeur: v };
  } finally { clearTimeout(minuteur); }
}

/** dernier jour où une facture de l'exercice peut encore se payer, rejet compris */
const finDuDelai = (/** @type {number} */ an) => new Date(Date.parse(`${an}-12-31T12:00:00Z`) + (APRES_J + CFG_RECUL) * 864e5).toISOString().slice(0, 10);
/**
 * Liste du passage telle que le journal la reçoit : refusée si elle vient d'autres liens ou d'une autre banque que les siens, ou sans les liens de l'année suivante.
 * @param {{ reponse: any, valeur: any }} f @param {{ an: number, liensMaj: string | null, banqueMaj: string | null, maintenant: Date }} e @returns {{ liste: any, passe: boolean, raison: string | null }}
 */
export function facturesDuJournal({ reponse, valeur }, { an, liensMaj, banqueMaj, maintenant }) {
  const passe = jourParis(maintenant) > finDuDelai(an);
  if (!valeur) return { liste: null, passe, raison: `liste non faite (${(reponse && reponse.code) || 'sans code'})` };
  if (valeur.sources.liens !== liensMaj || valeur.sources.banques[1] !== banqueMaj) return { liste: null, passe, raison: 'liste faite sur d’autres liens ou une autre banque' };
  if (!valeur.suite) return { liste: null, passe, raison: 'liens de l’année suivante pas rangés' };
  const { le: _le, sources: _s, suite: _u, ...liste } = valeur;
  return { liste, passe, raison: null };
}
