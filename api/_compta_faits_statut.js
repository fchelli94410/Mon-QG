// Lot A-5c (22/12/2026, actions 60 et 61) : jeu « statutbic » de l'exercice (compta/faits/statut-bic.js), sur demande du robot
// « Journal de banque » (POST /api/compta?op=avisfaits&an=AAAA&sorte=statutbic, compta/preuves/avis.mjs). Aucun document lu : jeux
// actifs « avis » (exercice et an passé), « declaration », plateformes et gérants (lot A5c4), case 218 de la liasse si elle est à jour (même règle que l'écran).
// Jeu identique au jeu actif = rien écrit. Réponse en comptes seulement (journal public) : ni montant, ni statut fiscal.
import { createRequire } from 'node:module';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { jeuStatutBic } from '../compta/faits/statut-bic.js';
import { recettesA2, sourcesRecettes } from '../compta/faits/statut-recettes.js';
import { casesDeficitsLMNP } from './_declaration_controles.js';

const req = createRequire(import.meta.url);

/** case 218 (recettes) de la liasse à jour ; absente ou périmée = null @param {number} an */
async function case218(an) {
  const [{ liasseFraiche }, { depotSupabase }] = await Promise.all([import('./_compta_fin_table.js'), import('./_pieces.js')]);
  const { l, fr } = await liasseFraiche(depotSupabase(), an, () => creerFaits(stockageQgEtat()));
  if (!fr.ok) return null;
  return depuisLiasse(l);
}
/** @param {any} l base-liasse:<an> */
export function depuisLiasse(l) {
  const x = ((l && l.cases) || []).find((/** @type {any} */ c) => c.formulaire === '2033-B' && c.case === '218');
  return x && Number.isInteger(x.fec_centimes) ? { centimes: Math.abs(x.fec_centimes), statut: String(x.statut) } : null;
}

/**
 * @param {number} an
 * @param {{ faits?: ReturnType<typeof creerFaits>, liasse?: (an: number) => Promise<any>, regle?: any, sources?: any[], deduction?: number, cases?: Record<string, number>, maintenant?: Date }} [d]
 */
export async function jugerStatut(an, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const t0 = Date.now(), regle = d.regle || req('../config/fiscalite.json').statutLoueurMeuble;
  if (!regle || !(regle.seuilRecettes > 0) || !(regle.seuilAffiliation > 0) || !(regle.ansReport > 0) || !Array.isArray(regle.plateformes) || !Array.isArray(regle.declarants) || !regle.horsRecettes) return { ok: false, erreur: 'règle statutLoueurMeuble absente (config/fiscalite.json)' };
  if (Array.isArray(regle.annees) && !regle.annees.includes(an)) return { ok: true, absent: true, raison: 'règle du statut du loueur pas relue pour cet exercice (config/fiscalite.json)' };
  const faits = d.faits || creerFaits(stockageQgEtat());
  const [avis, avisAvant, declaration, actif, liasse218] = await Promise.all([faits.jeuActif('avis', an), faits.jeuActif('avis', an - 1), faits.jeuActif('declaration', an), faits.jeuActif('statutbic', an), (d.liasse || case218)(an)]);
  const sources = d.sources || req('../config/intermediaires.json').sources, ids = sourcesRecettes(sources).map((/** @type {any} */ s) => s.id);
  const lus = await Promise.all(ids.map((/** @type {string} */ id) => faits.jeuActif(id, an)));
  const recettes = recettesA2(sources, Object.fromEntries(ids.map((/** @type {string} */ id, /** @type {number} */ i) => [id, lus[i]])), regle.horsRecettes);
  const { jeu, fin } = jeuStatutBic(an, /** @type {any} */ ({ avis, avisAvant, declaration, liasse218, recettes, regle: { declarants: regle.declarants, deduction: Math.round((d.deduction ?? req('../config/fiscalite.json').deduction10.taux) * 100), ...(regle.nonLu ? { nonLu: regle.nonLu } : {}), seuilRecettes: regle.seuilRecettes, seuilAffiliation: regle.seuilAffiliation, ansReport: regle.ansReport, plateformes: regle.plateformes }, cases: d.cases || casesDeficitsLMNP(an) }), d.maintenant || new Date());
  const c = jeu[1].compteurs, deja = !!(actif && actif.cle === jeu[0]);
  const ecrites = deja ? 0 : (await faits.ajouter([jeu, fin])).ecrites;
  return { ok: true, deja, deficits: c.deficits, sansSource: c.sans_source, statutsVides: c.statuts_vides, ecarts: c.ecarts, aProuver: c.a_prouver, ecrites, ms: Date.now() - t0 };
}
