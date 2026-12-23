// Lot SJ-2c (23/12/2026) : GET /api/home?op=sans-justificatif&an=AAAA, pour l'écran « Valider sans justificatif ». Lit les clés rangées de
// l'exercice et le jeu « classement », compose la réponse (compta/preuves/sans-justificatif-liste.js). Aucune écriture, aucun calcul
// comptable. Une lecture ratée = 503, jamais une liste vide. Journal du serveur : codes et nombres seulement.
import { createRequire } from 'node:module';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { depotSupabase } from './_pieces.js';
import { lireGroupe } from './_compta_base.js';
import { CLES, CLE_DECISIONS, biensAPart, libellesDe, sourcesComparees } from './_compta_journal_lmnp.js';
import { CLE_RECHERCHE } from './_compta_recherche.js';
import { verdictsDuJeu } from '../compta/faits/classement-verdicts.js';
import { BIENS_LMNP } from '../compta/preuves/config-lmnp.js';
import { lireDecisions } from '../compta/preuves/sans-justificatif.js';
import { vueSansJustificatif } from '../compta/preuves/sans-justificatif-liste.js';

const req = createRequire(import.meta.url);
const CLASSEMENT = req('../config/classement.json');
const JOURNAL = req('../config/journal-entites.json').lmnp;
const JUGE = req('../config/pieces-juge.json');

/** @param {any} v @returns {number | null} */
const anneeLue = (v) => (/^\d{4}$/.test(String(v)) && Number(v) >= 2000 && Number(v) <= 2100 ? Number(v) : null);

/**
 * @param {any} requete @param {any} res
 * @param {{ send: (res: any, statut: number, corps: any) => any, guard: (req: any, res: any) => boolean, depot?: any, faits?: any, cfgClassement?: any, cfg?: any, biensConnus?: any[] }} d depot, faits et réglages : remplacés par les tests seulement
 */
export async function opSansJustificatif(requete, res, { send, guard, ...o }) {
  if (!guard(requete, res)) return undefined;
  if (requete.method !== 'GET') return send(res, 405, { error: 'methode', message: 'GET seulement' });
  const annees = new URL(requete.url, 'http://x').searchParams.getAll('an'), an = annees.length === 1 ? anneeLue(annees[0]) : null;
  if (!an) return send(res, 400, { error: 'annee', message: 'Année illisible' });
  /** @type {any[]} */ let lu, /** @type {any} */ cl;
  try {
    const depot = o.depot || depotSupabase(), faits = o.faits || depot.faits || creerFaits(stockageQgEtat());
    const cles = [CLES(an)[0], `base-banque:${an}`, `base-liens:${an}`, `base-verdicts:${an}`, CLE_DECISIONS(an), CLE_RECHERCHE + an];
    const [m, jeu] = await Promise.all([lireGroupe(depot, cles), faits.jeuActif('classement', an)]);
    lu = cles.map((c) => m.get(c) ?? null); cl = jeu;
  } catch { console.warn('sans-justificatif', an, 'lecture-ratee'); return send(res, 503, { error: 'base', message: 'La base ne répond pas, réessayez.' }); }
  try {
    const [journal, banque, liens, bruts, choix, rangee] = lu, cfgClassement = o.cfgClassement || CLASSEMENT, cfg = o.cfg || JOURNAL, biensConnus = o.biensConnus || BIENS_LMNP;
    const verdicts = verdictsDuJeu(bruts, banque ? banque.maj ?? null : null, liens ? liens.maj ?? null : null), libelles = libellesDe(banque && Array.isArray(banque.lignes) ? banque.lignes : []);
    const r = vueSansJustificatif({ an, journal, tete: sourcesComparees({ cl, verdicts, choix, libelles, cfgClassement, cfg, biensConnus }), jeu: cl ? cl.valeur : null, banque, verdicts, decisions: lireDecisions(choix), rangee, juge: JUGE, cfg, biens: biensConnus, aPart: biensAPart(cfgClassement.quotesParts) });
    console.log('sans-justificatif', an, r.code || 'a-jour', r.depenses ? r.depenses.length : '-', r.decisions ? r.decisions.length : '-');
    return send(res, 200, r);
  } catch { console.warn('sans-justificatif', an, 'erreur'); return send(res, 500, { error: 'serveur', message: 'La liste n’a pas pu être préparée.' }); }
}
