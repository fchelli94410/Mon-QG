// Action 40 (23/12/2026, lot e40-1) : jeu « cases40 » de l'exercice (compta/faits/cases40.js), sur demande du robot
// « Journal de banque » (POST /api/compta?op=avisfaits&an=AAAA&sorte=cases40, compta/preuves/avis.mjs, après « statutbic »).
// Jeux actifs « declaration » et « statutbic » ; lot e40-2 : + relevés DAC7 des plateformes (config/intermediaires.json ›
// piecesNuits, sorte « annuel »), listés dans OneDrive à chaque passage et lus une fois par api/_compta_pieces_nuits.js avec le
// lecteur à part compta/faits/dac7.js (faits « dac7 »). Sans jeton OneDrive : blocs à prouver « relevé non lu ». Panne d'OneDrive
// ou de la base = erreur, rien d'écrit. Jeu identique au jeu actif = rien écrit.
// Réponse en comptes seulement (journal public du robot) : aucun montant, aucun nom.
import { PERSO } from './_config.js';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { createRequire } from 'node:module';
import { jeuCases40 } from '../compta/faits/cases40.js';
import { faitsDac7, totauxDac7, VERSION_DAC7 } from '../compta/faits/dac7.js';
import { listerPiecesNuits, lirePiecesNuits } from './_compta_pieces_nuits.js';

const req = createRequire(import.meta.url);
const INTER = req('../config/intermediaires.json');
/** lecteur donné à api/_compta_pieces_nuits.js : relevés annuels seulement */
export const LECTEUR_DAC7 = { sortes: ['annuel'], typeDe: () => 'dac7', versionDe: () => VERSION_DAC7, lire: (/** @type {any} */ f, /** @type {any} */ fichier, /** @type {string[] | null} */ pages) => faitsDac7(f.plateforme, fichier, pages) };

/**
 * @param {number} an
 * @param {{ faits?: ReturnType<typeof creerFaits>, perso?: any, maintenant?: Date, at?: string, piecesNuits?: any, lister?: any, telecharger?: any, textePdf?: any }} [d]
 */
export async function jugerCases40(an, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const t0 = Date.now();
  const perso = d.perso || PERSO, p = perso.papiersFiscaux || {};
  const connues = p.declaration && p.declaration.actions && p.declaration.actions['40'];
  if (!Array.isArray(connues) || !connues.length) return { ok: false, erreur: 'liste des cases de l\'action 40 absente (config/perso.json papiersFiscaux.declaration.actions.40)' };
  const faits = d.faits || creerFaits(stockageQgEtat());
  const [decl, statutbic, actif] = await Promise.all([faits.jeuActif('declaration', an), faits.jeuActif('statutbic', an), faits.jeuActif('cases40', an)]);
  // relevés DAC7 : sources « annuel » seulement (les autres sortes ont leur lecteur dans le jeu « nuits »)
  let dac7 = null, pieces = /** @type {any[]} */ ([]), paires = /** @type {[string, any][]} */ ([]), telecharges = 0;
  const cfg = d.piecesNuits || INTER.piecesNuits;
  if (d.at && cfg) {
    const dp = { ...d, piecesNuits: { ...cfg, sources: (cfg.sources || []).filter((/** @type {any} */ s) => s.sorte === 'annuel') }, lecteur: LECTEUR_DAC7 };
    const liste = await listerPiecesNuits(String(d.at), an, dp);
    const avant = (actif && actif.valeur && Array.isArray(actif.valeur.pieces)) ? actif.valeur.pieces : [];
    const lues = await lirePiecesNuits(String(d.at), liste, avant, faits, dp);
    telecharges = lues.telecharges;
    paires = [...lues.paires];
    pieces = lues.pieces.map(({ faits: _f, ...p }) => p);
    dac7 = { plateformes: ((p.declaration && p.declaration.eco && p.declaration.eco.plateformes) || []).map((/** @type {any} */ x) => ({ imprime: String(x.imprime), plateforme: String(x.plateforme) })), totaux: totauxDac7(an, lues.pieces) };
  }
  const { jeu, fin } = jeuCases40(an, { decl: (decl && decl.valeur) || null, statutbic: statutbic && statutbic.valeur ? { cle: statutbic.cle, valeur: statutbic.valeur } : null, connues: connues.map(String), dac7, pieces }, d.maintenant || new Date());
  const c = jeu[1].compteurs, deja = !!(actif && actif.cle === jeu[0]);
  const ecrites = deja && !paires.length ? 0 : (await faits.ajouter(deja ? paires : [...paires, jeu, fin])).ecrites;
  const illisibles = pieces.filter((x) => x.illisible).length;
  return { ok: true, deja, cases: c.cases, justes: c.justes, ecarts: c.ecarts, aProuver: c.a_prouver, sansStatut: c.sans_statut, attente29: c.attente29, eco: c.eco, ecoJustes: c.eco_justes,
    releves: d.at ? pieces.length : null, relevesIllisibles: illisibles, telecharges, ecrites, ms: Date.now() - t0 };
}
