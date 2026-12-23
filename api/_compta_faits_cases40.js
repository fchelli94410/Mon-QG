// Action 40 (23/12/2026, lot e40-1) : jeu « cases40 » de l'exercice (compta/faits/cases40.js), sur demande du robot
// « Journal de banque » (POST /api/compta?op=avisfaits&an=AAAA&sorte=cases40, compta/preuves/avis.mjs, après « statutbic »).
// Aucune lecture de document : jeux actifs « declaration » et « statutbic ». Jeu identique au jeu actif = rien écrit.
// Réponse en comptes seulement (journal public du robot) : aucun montant, aucun nom.
import { createRequire } from 'node:module';
import { poser } from './_prive.js';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { jeuCases40 } from '../compta/faits/cases40.js';

const req = createRequire(import.meta.url);

/**
 * @param {number} an
 * @param {{ faits?: ReturnType<typeof creerFaits>, perso?: any, maintenant?: Date }} [d]
 */
export async function jugerCases40(an, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const t0 = Date.now();
  const perso = d.perso || poser('perso.json', req('../config/perso.json')), p = perso.papiersFiscaux || {};
  const connues = p.declaration && p.declaration.actions && p.declaration.actions['40'];
  if (!Array.isArray(connues) || !connues.length) return { ok: false, erreur: 'liste des cases de l\'action 40 absente (config/perso.json papiersFiscaux.declaration.actions.40)' };
  const faits = d.faits || creerFaits(stockageQgEtat());
  const [decl, statutbic, actif] = await Promise.all([faits.jeuActif('declaration', an), faits.jeuActif('statutbic', an), faits.jeuActif('cases40', an)]);
  const { jeu, fin } = jeuCases40(an, { decl: (decl && decl.valeur) || null, statutbic: statutbic && statutbic.valeur ? { cle: statutbic.cle, valeur: statutbic.valeur } : null, connues: connues.map(String) }, d.maintenant || new Date());
  const c = jeu[1].compteurs, deja = !!(actif && actif.cle === jeu[0]);
  const ecrites = deja ? 0 : (await faits.ajouter([jeu, fin])).ecrites;
  return { ok: true, deja, cases: c.cases, justes: c.justes, ecarts: c.ecarts, aProuver: c.a_prouver, sansStatut: c.sans_statut, attente29: c.attente29, eco: c.eco, ecrites, ms: Date.now() - t0 };
}
