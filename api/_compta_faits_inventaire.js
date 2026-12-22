// Lots FCI-B2-1a-1 et B2-1a-2 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-1.md relu « pro ») : jeu « inventaire-<entité> »
// = pièces des journaux du cabinet listés en config (inventaire, OD) (compta/faits/inventaire-entite.js), calculé depuis les écritures du grand livre déjà
// rangées en faits (lecteur gl-entite-v2), à chaque rangement du grand livre (op piecesentite, sorte gl), aussi quand il est « déjà
// rangé ». Aucun document relu. Réponse en comptes seulement (journal public du robot).
import { cleJeu, cleFin } from './_faits.js';
import { inventaireEntite, VERSION_INVENTAIRE } from '../compta/faits/inventaire-entite.js';
import { reglesDe } from '../compta/faits/banque-entite.js';
import { empreinteConfig } from '../compta/faits/classement.js';

export const nomJeuInventaire = (/** @type {string} */ entite) => `inventaire-${String(entite).toLowerCase()}`;

/**
 * @param {number} an @param {string} entite
 * @param {{ faits: any, lus: { faits: [string, any][] }[], gl: any, maintenant?: Date }} d
 * @returns {Promise<null | { ok: boolean, erreurs: string[], compteurs?: Record<string, number>, ecrites?: number }>} null si l'entité n'a pas de réglage d'inventaire
 */
export async function rangerInventaireEntite(an, entite, d) {
  const cfg = reglesDe(entite);
  if (!cfg || !cfg.inventaire) return null;
  /** @type {any[]} */ const ecritures = [];
  let refus = 0;
  for (const { faits } of d.lus) for (const [, v] of faits) {
    if (!v.champs || v.champs.etiquette !== 'ecriture') continue;
    if (v.champs.refus) { refus++; continue; }
    ecritures.push({ compte: v.reference, date: v.date || null, piece: v.champs.piece || null, journal: v.champs.journal || null, libelle: v.libelle_imprime || '', debit: v.champs.debit, credit: v.champs.credit });
  }
  const ec = (d.gl && d.gl.ecritures) || { a_prouver: [] };
  const r = inventaireEntite({ an, ecritures, refus, comptesTotalLu: Object.keys((d.gl && d.gl.totaux) || {}),
    ecartsGl: ec.a_prouver.filter((/** @type {string} */ s) => /Σ des écritures ≠ total imprimé/.test(s)).length, cfg: cfg.inventaire });
  if (r.erreurs.length) return { ok: false, erreurs: r.erreurs, compteurs: r.compteurs };
  const nom = nomJeuInventaire(entite);
  const contenu = {
    regle: 'pièces des journaux du cabinet listés (config › inventaire.journaux : inventaire, OD) lues au grand livre du cabinet (écritures, lecteur gl-entite-v2) : rubrique par compte exact (config › inventaire.rubriques), pièce sans compte listé « hors rubrique : à classer » ; rubrique avec action ouverte de la feuille : raison « traitée aussi en action … » ; pièce du 1er jour de l\'exercice = extourne non vérifiée ; « prouvee » impossible dans ce lot (pièce de chaque rubrique lue au lot B2-1b) ; montants « lu-cabinet », jamais repris pour le journal de l\'appli',
    version_code: VERSION_INVENTAIRE, entite, config_sha: empreinteConfig({ inventaire: cfg.inventaire }), pieces: r.pieces, compteurs: r.compteurs,
  };
  const actif = await d.faits.jeuActif(nom, an);
  const jeu = /** @type {[string, any]} */ ([cleJeu(nom, an, contenu), contenu]);
  const ecrites = actif && actif.cle === jeu[0] ? 0 : (await d.faits.ajouter([jeu, [cleFin(nom, an, d.maintenant || new Date()), { jeu: jeu[0], version_code: VERSION_INVENTAIRE, compteurs: r.compteurs }]])).ecrites;
  return { ok: true, erreurs: [], compteurs: r.compteurs, ecrites };
}
