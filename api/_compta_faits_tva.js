// Lot FCI-32-1 (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-32-1.md v1 relu « pro ») : jeu « tva-<entité> » = cases
// de TVA par trimestre (compta/faits/ca3-entite.js), calculé après le jeu « classement-<entité> », depuis ses lignes et preuves,
// les factures émises et les relevés de factures déjà lus en faits (aucun document relu). Exercice antérieur à fec.premierExercice.
import { cleJeu, cleFin } from './_faits.js';
import { calculerCa3, VERSION_CA3, CASES } from '../compta/faits/ca3-entite.js';
import { reglesDe, COLONNES } from '../compta/faits/banque-entite.js';
import { empreinteConfig } from '../compta/faits/classement.js';
import { chiffresSociete } from './_config.js';

export const nomJeuTva = (/** @type {string} */ entite) => `tva-${String(entite).toLowerCase()}`;

/**
 * @param {number} an @param {string} entite
 * @param {{ faits: any, classement: [string, any], ventes: any[], factures: any[], maintenant?: Date }} d
 * @returns {Promise<{ ok: boolean, erreur?: string, sansObjet?: string, jeu?: string, parTrimestre?: Record<string, Record<string, number>>, debitsNonAttribues?: number, ecrites?: number }>}
 */
export async function rangerTvaEntite(an, entite, d) {
  const cfg = reglesDe(entite);
  if (!cfg || !cfg.tva) return { ok: false, erreur: 'entité sans règles de TVA' };
  const societe = chiffresSociete(String(entite).toLowerCase());
  const premier = societe && societe.fec && Number(societe.fec.premierExercice);
  if (premier && an >= premier) return { ok: true, sansObjet: 'exercice tenu par Mon QG : TVA calculée par api/_compta_tva_ventes.js' };
  const [cle, c] = d.classement;
  const lignes = /** @type {any[][]} */ (c.lignes).map((l) => Object.fromEntries(COLONNES.map((k, i) => [k, l[i]])));
  const r = calculerCa3({ an, lignes, ventes: d.ventes, factures: d.factures, societe, tvaCfg: cfg.tva, horsSuivi: cfg.comptesHorsSuivi || [], relevesComplet: true, // le classement n'est calculé que sur un jeu de relevés complet (api/_compta_faits_releves.js)
    deposee: (cfg.tva.deposees || {})[String(an)] || null });
  if ('erreur' in r) return { ok: false, erreur: r.erreur };
  const nom = nomJeuTva(entite);
  const contenu = {
    regle: 'cases de TVA par trimestre (base HT, collectée, déductible, crédit reporté, nette due, crédit à reporter, paiement) : collectée à l\'encaissement (facture comptée si toutes ses lignes reliées sont dans le trimestre et Σ = TTC imprimé), déductible = TVA imprimée des frais bancaires reliés à la date du débit, avoir en négatif ; à prouver si relevés incomplets, compte hors suivi actif ou ligne bloquante (config › tva) ; statut maximum « a-comparer » sans périodicité lue, nette due et crédit « a-comparer » au plus sans règle d\'arrondi sourcée ; déductible à prouver tant que les OD du cabinet ne sont pas lues (config › tva.odCabinet) ; paiement : débit de famille 5 imprimant la référence du mois de dépôt (config › tva.motifPaiement), rattaché seulement si la périodicité est lue (ses clés gardées dans les preuves de la case, même « à prouver »), montant payé = nette due au centime, « a-comparer » au plus tant que la CA3 déposée n\'est pas lue ; sans périodicité, débits listés « non attribués »',
    version_code: VERSION_CA3, entite, classement: cle, config_sha: empreinteConfig({ tva: cfg.tva, horsSuivi: cfg.comptesHorsSuivi || [] }), ...r
  };
  const actif = await d.faits.jeuActif(nom, an);
  const jeu = /** @type {[string, any]} */ ([cleJeu(nom, an, contenu), contenu]);
  const ecrites = actif && actif.cle === jeu[0] ? 0 : (await d.faits.ajouter([jeu, [cleFin(nom, an, d.maintenant || new Date()), { jeu: jeu[0], version_code: VERSION_CA3, compteurs: r.compteurs }]])).ecrites;
  const parTrimestre = Object.fromEntries(r.trimestres.map((q) => {
    /** @type {Record<string, number>} */ const n = {};
    for (const k of CASES) { const s = /** @type {any} */ (q.cases)[k].statut; n[s] = (n[s] || 0) + 1; }
    return [`T${q.t}`, n];
  }));
  return { ok: true, jeu: nom, parTrimestre, debitsNonAttribues: r.debits_3310ca3_non_attribues.length, ecrites };
}
