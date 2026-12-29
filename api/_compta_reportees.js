// Lot factures-dites-1 (28/12/2026), étape 77 : verdicts des lignes d'une année et factures de l'année d'avant payées dans celle-ci. Un seul
// calcul pour les liens rangés (api/_compta_base.js › recalculerLiens) et pour l'état des factures (api/_compta_factures_etat.js) : mêmes
// réglages, mêmes contrats, mêmes virements rendus. Ne range rien ; une lecture ratée lève.
import { createRequire } from 'node:module';
import { contratsDesRegles } from './_compta_contrats.js';
import { relierReportees } from '../compta/preuves/pieces-reportees.js';
import { REGLAGE_REMBOURSES, jugerLignes } from '../compta/preuves/verdicts.js';
import { virementsRendus } from '../compta/preuves/virements-internes.js';

const req = createRequire(import.meta.url), CLASSEMENT = req('../config/classement.json'), LMNP = req('../config/journal-entites.json').lmnp;
const VIREMENTS = { delai: LMNP.delai_virement_jours, reglages: LMNP.virements_internes, regles: new Map(CLASSEMENT.regles.map((/** @type {any} */ r) => [r.id, r])) };
/** réglages des liens pièce ↔ ligne (compta/preuves/joindre.js) */
export const OPTIONS_LIENS = { groupes: CLASSEMENT.paiementsGroupes || [], alias: CLASSEMENT.libellesVendeurs || [], retenues: CLASSEMENT.retenuesVersements };

/** @param {number} an @param {{ pieces: any[], lignes: any[], liens: any[], faits: any, lire: (cle: string) => Promise<any>, lirePieces: (an: number) => Promise<any[]> }} e */
export async function verdictsEtReportees(an, { pieces, lignes, liens, faits, lire, lirePieces }) {
  const contrats = await contratsDesRegles(an, faits), rendus = virementsRendus(lignes, VIREMENTS);
  return relierReportees({ an, pieces, lignes, liens, options: OPTIONS_LIENS, juger: (l, p) => jugerLignes(lignes, l, p, contrats, REGLAGE_REMBOURSES, rendus), lire, lirePieces,
    lireReleves: async (a) => { const j = faits && typeof faits.jeuActif === 'function' ? await faits.jeuActif('releves', a) : null; return j ? j.valeur : null; } });
}
