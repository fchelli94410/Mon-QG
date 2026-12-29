// Lot A77gm (étape 77, c10) : /api/home?op=grand-livre-lmnp&an=<année>[&format=csv]. Grand livre de la location meublée, calculé à la lecture
// (compta/faits/grand-livre.js) sur le journal rangé, jamais écrit en base. Lecture seule. Journal en cours de réécriture, ou une de ses sources
// changée depuis son calcul (classement, verdicts, libellés, relevés, liasse, choix, réglages, code) : « a-recalculer », aucun montant. Le reste
// n'est pas comparé : la date du calcul et cette limite sont toujours rendues. Journal du serveur : année, code et nombres seulement.
// Lot grand-livre-papiers-1 : en JSON, « papiers » par numéro d'écriture (location meublée), même règle que l'ouverture d'une case ; jamais au csv.
// Lot grand-livre-papiers-2 : de même pour une société, papiers cités par les preuves de son journal (compta/preuves/papiers-entite.js).
import { depotSupabase } from './_pieces.js';
import { CLES, CLE_DECISIONS, empreinte, libellesDe, sourcesComparees } from './_compta_journal_lmnp.js';
import { lireGroupe } from './_compta_base.js';
import { csvGrandLivre, grandLivre, grandLivreEntite } from '../compta/faits/grand-livre.js';
import { etatGel } from '../compta/preuves/journal-fige.js';
import { createRequire } from 'node:module';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { verdictsDuJeu } from '../compta/faits/classement-verdicts.js';
import { PAPIER, papiersDuLivre } from '../compta/preuves/ouverture-cases-lmnp.js';
import { lirePapiers, lirePapiersEntite } from './_compta_papiers_lus.js';
import { papiersEntite } from '../compta/preuves/papiers-entite.js';
import { BIENS_LMNP } from '../compta/preuves/config-lmnp.js';

const req = createRequire(import.meta.url);
const CLASSEMENT = req('../config/classement.json'), JOURNAL = req('../config/journal-entites.json').lmnp, ENTITES = /** @type {Record<string, any>} */ (req('../config/journal-entites.json').entites);
export const MESSAGES = /** @type {Record<string, string>} */ ({ 'pas-calcule': 'Le journal de cette année n’a jamais été calculé.', 'journal-en-erreur': 'Le journal de cette année est en erreur.', 'a-recalculer': 'La liasse, puis le journal, doivent d’abord être recalculés.',
  'journal-illisible': 'Le journal gardé est illisible.', 'grand-livre-different': 'Le grand livre ne retombe pas sur la balance, il n’est pas montré.' });

/** journal calculé avec les sources d'aujourd'hui et rangé en entier : mêmes comparaisons que l'écran des dépenses sans justificatif
 * (sourcesComparees), plus les relevés et la liasse, dont la date est rangée avec les cases sous le même calcul @param {any} l lus */
export function recalculer({ journal: v, cases, choix, liasse, banque, liens, bruts, cl, releves }) {
  const verdicts = verdictsDuJeu(bruts, banque ? banque.maj ?? null : null, liens ? liens.maj ?? null : null), s = v.sources;
  if (!v.calcul || !cases || cases.calcul !== v.calcul || !s || !verdicts.ok || !cl || !releves) return true;
  const tete = { ...sourcesComparees({ cl, verdicts, choix, libelles: libellesDe(banque && Array.isArray(banque.lignes) ? banque.lignes : []), cfgClassement: CLASSEMENT, cfg: JOURNAL, biensConnus: BIENS_LMNP }), releves: releves.cle };
  return !Object.entries(tete).every(([k, x]) => empreinte(s[k] ?? null) === empreinte(x ?? null)) || (cases.liasse_maj ?? null) !== (liasse ? liasse.maj ?? null : null);
}

/** tout ce qui se lit, en une fois ; une lecture ratée lève @param {number} an @param {any} o @param {Record<string, string>} [plus] autres clés lues dans le même groupe (op=valider-annee) */
export async function lireLmnp(an, o, plus = {}) {
  const depot = o.depot || depotSupabase(), faits = o.faits || depot.faits || creerFaits(stockageQgEtat());
  const cles = { journal: CLES(an)[0], cases: CLES(an)[2], choix: CLE_DECISIONS(an), liasse: `base-liasse:${an}`, banque: `base-banque:${an}`, liens: `base-liens:${an}`, bruts: `base-verdicts:${an}`, ...plus };
  const [m, cl, releves] = await Promise.all([lireGroupe(depot, Object.values(cles)), faits.jeuActif('classement', an), faits.jeuActif('releves', an)]);
  return { .../** @type {any} */ (Object.fromEntries(Object.entries(cles).map(([k, c]) => [k, m.get(c) ?? null]))), cl, releves };
}

/** papiers de chaque écriture d'un journal à jour @param {any} lus lireLmnp @param {any} g son grand livre @param {any} o */
async function papiersDe(lus, g, o) {
  const verdicts = /** @type {any} */ (verdictsDuJeu(lus.bruts, lus.banque ? lus.banque.maj ?? null : null, lus.liens ? lus.liens.maj ?? null : null)); // lisibles et à jour : exigé par recalculer
  const parNum = papiersDuLivre({ g, journal: lus.journal.journal, parLigne: verdicts.parLigne, carte: JOURNAL.journal_carte.code }), nums = Object.keys(parNum);
  const { lus: vus, non_lus } = await lirePapiers(nums.map((n) => parNum[n]), o.depot || depotSupabase(), { delaiMs: o.delaiFichesMs, nonLus: PAPIER.nonLusPage });
  return { papiers: Object.fromEntries(nums.map((n, i) => [n, vus[i]])), papiers_non_lus: non_lus };
}

/** @param {any} requete @param {any} res
 * @param {{ send: (res: any, statut: number, corps: any) => any, guard: (req: any, res: any) => boolean, depot?: any, faits?: any, delaiFichesMs?: number }} d depot, faits, delaiFichesMs : remplacés par les tests */
export async function opGrandLivre(requete, res, { send, guard, ...o }) {
  if (!guard(requete, res)) return undefined;
  if (requete.method !== 'GET') return send(res, 405, { error: 'methode', message: 'GET seulement' });
  const q = new URL(requete.url, 'http://x').searchParams, annees = q.getAll('an'), formats = q.getAll('format');
  const an = annees.length === 1 && /^20\d\d$/.test(annees[0]) ? Number(annees[0]) : null;
  if (!an) return send(res, 400, { error: 'annee', message: 'Année illisible' });
  if (formats.length > 1 || (formats.length && !['csv', 'json'].includes(formats[0]))) return send(res, 400, { error: 'format', message: 'Format : csv ou json' });
  /** @type {any} */ let lus;
  try { lus = await lireLmnp(an, o); } catch { console.warn('grand-livre-lmnp', an, 'lecture-ratee'); return send(res, 503, { error: 'base', message: 'La base ne répond pas, réessayez.' }); }
  const v = lus.journal, g = v && !v.erreur && recalculer(lus) ? { code: 'a-recalculer' } : grandLivre(v, an);
  console.log('grand-livre-lmnp', an, g.code || 'rendu', g.lignes ?? '-');
  if (g.code) return send(res, 409, { code: g.code, message: MESSAGES[g.code] });
  if (formats[0] !== 'csv') return send(res, 200, { ...g, ...await papiersDe(lus, g, o) });
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="grand-livre-location-meublee-${an}-${g.statut === 'brouillon' ? 'brouillon' : 'controle'}.csv"`);
  res.setHeader('Cache-Control', 'no-store');
  return res.end(csvGrandLivre(g));
}

/**
 * Lot grand-livre-entite-1 : /api/home?op=grand-livre-entite&s=<entité>&an=<année>[&format=csv]. Grand livre d'une société tiré du jeu
 * « journal-<e> » actif (une lecture du jeu, une de la fiche de gel), calculé à la lecture, jamais écrit en base. Aucun contrôle « à
 * recalculer » : la date du calcul et cette limite sont rendues. Journal du serveur : entité, année, code et nombres seulement.
 * @param {any} requete @param {any} res
 * @param {{ send: (res: any, statut: number, corps: any) => any, guard: (req: any, res: any) => boolean, faits?: any, stockage?: any, delaiFichesMs?: number }} d faits, stockage, delaiFichesMs : remplacés par les tests
 */
export async function opGrandLivreEntite(requete, res, { send, guard, ...o }) {
  if (!guard(requete, res)) return undefined;
  if (requete.method !== 'GET') return send(res, 405, { error: 'methode', message: 'GET seulement' });
  const q = new URL(requete.url, 'http://x').searchParams, entites = q.getAll('s'), annees = q.getAll('an'), formats = q.getAll('format');
  const E = entites.length === 1 ? entites[0].toUpperCase() : '';
  if (!E || !Object.hasOwn(ENTITES, E)) return send(res, 400, { error: 'entite', message: 'Société inconnue' });
  const an = annees.length === 1 && /^20\d\d$/.test(annees[0]) ? Number(annees[0]) : null;
  if (!an) return send(res, 400, { error: 'annee', message: 'Année illisible' });
  if (formats.length > 1 || (formats.length && !['csv', 'json'].includes(formats[0]))) return send(res, 400, { error: 'format', message: 'Format : csv ou json' });
  /** @type {any} */ let actif, gel;
  try {
    const faits = o.faits || creerFaits(stockageQgEtat());
    [actif, gel] = await Promise.all([faits.jeuActifDate(`journal-${E.toLowerCase()}`, an), etatGel(faits, E, an)]);
  } catch { console.warn('grand-livre-entite', E, an, 'lecture-ratee'); return send(res, 503, { error: 'base', message: 'La base ne répond pas, réessayez.' }); }
  const g = grandLivreEntite(actif, an, E, { cfg: ENTITES[E], gel });
  console.log('grand-livre-entite', E, an, g.code || 'rendu', g.lignes ?? '-');
  if (g.code) return send(res, 409, { code: g.code, message: MESSAGES[g.code] });
  if (formats[0] !== 'csv') return send(res, 200, { ...g, ...await lirePapiersEntite(papiersEntite(actif.valeur, ENTITES[E]), (c) => (o.stockage || stockageQgEtat()).lire(c), { delaiMs: o.delaiFichesMs }) });
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="grand-livre-${E.toLowerCase()}-${an}-${g.statut === 'brouillon' ? 'brouillon' : 'controle'}.csv"`);
  res.setHeader('Cache-Control', 'no-store');
  return res.end(csvGrandLivre(g));
}
