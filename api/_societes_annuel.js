// Exercice d'une société (FCI, Chelsy) pour l'écran « Déclaration » : S1 (FEC conforme, contrôle local proche de Test Compta
// Demat ; tout échec BLOQUE), S5 (comptes annuels et projet de décision d'approbation et d'affectation), S7 (déclarations de
// TVA comparées à la balance ; Chelsy non assujettie à confirmer au SIE). Tâches manuelles de Franck rendues avec faite = faux.
// Appelé par declarationSociete (api/_liasse_is.js) ; tâches créées la nuit par le robot « papiers » (api/_garde.js).
import { controleConformiteFEC, tacheTestComptaDemat } from './_fec_conformite.js';
import { comptesAnnuels, projetDecision } from './_comptes_annuels.js';
import { rapprocherTVA, declarationsTVA, tacheSIE } from './_tva_declarations.js';
import { valeurEtat } from './_etat.js';
import { IDS_SOCIETES, chiffresSociete } from './_config.js';

const nomDe = (/** @type {any} */ cfg, /** @type {string} */ op) => (cfg && cfg.identite && cfg.identite.nom) || op.toUpperCase();

/**
 * @param {string} op identifiant d'une société de config/gestion.json
 * @param {any} cfg config de la société
 * @param {number} an
 * @param {{ r: any, comptes?: Record<string, any> | null, lire?: (k: string) => Promise<any>, aujourdhui?: string }} o
 *   r = liasseSociete ; comptes = comptes de l'année (FEC lu ou écritures) ; lire = etatLire (injectable)
 */
export async function suiviAnnuel(op, cfg, an, { r, comptes = null, lire = async () => ({}), aujourdhui = new Date().toISOString().slice(0, 10) }) {
  const nom = nomDe(cfg, op);
  const siren = (cfg && cfg.identite && cfg.identite.siren) || null;
  // S1 : le FEC produit par Mon QG (texte) est contrôlé ; un FEC du cabinet n'est pas réécrit par l'outil (pas de texte gardé)
  const fec = r && r.fecTexte ? controleConformiteFEC(r.fecTexte, { an, siren, societe: nom, op })
    : { ok: null, controles: [], raison: r && r.source && r.source.type === 'fec' ? `FEC ${an} du cabinet : à passer lui-même dans Test Compta Demat` : `pas de FEC ${an} produit par Mon QG`, tache: tacheTestComptaDemat(nom, an, op) };
  const bloquants = [];
  if (fec.ok === false) bloquants.push(`FEC ${an} non conforme : ${fec.controles.filter((/** @type {any} */ c) => !c.ok).map((/** @type {any} */ c) => `${c.nom} (${c.detail})`).join(' ; ')}`);
  // S5
  const comptesA = comptesAnnuels(r);
  // 08/12 (S5, rejeu 2025) : exercice déjà décidé avant Mon QG : décision LUE dans le document signé (config › approbation ›
  // decisionsLues › <an>, source écrite obligatoire) ; une décision notée dans l'outil passe devant
  const notee = valeurEtat(await lire(`affectation:${op}:${an}`).catch(() => null));
  const lue = cfg && cfg.approbation && cfg.approbation.decisionsLues && cfg.approbation.decisionsLues[String(an)];
  const lueOk = lue && String(lue.source || '').trim() ? { ...lue, lue: true } : null;
  const decision = notee || lueOk;
  const approbation = projetDecision(cfg, an, { comptes: comptesA, balance: comptes, decision, fecOk: fec.ok, aujourdhui, nom });
  // 08/12 (relecture) : décision notée dans l'outil qui contredit la décision signée = erreur, jamais un ✅ silencieux
  if (notee && lueOk && String(notee.reste || '') !== String(lueOk.reste || '') && approbation.affectation) approbation.affectation.erreurs.push(`décision notée dans Mon QG (compte ${notee.reste || '?'}) différente de la décision signée (${lueOk.source} : compte ${lueOk.reste})`);
  // S7
  const decl = await declarationsTVA(op, an, lire);
  const tva = rapprocherTVA(cfg, (r && r.fecTexte) || null, decl.liste, { an, op, nom });
  // G4 (audit du 15/12) : contrôle bloquant pour les comptes tenus par l'appli : TVA des déclarations (CA3) = comptes 445 ; écart prouvé = comptes faux
  if (tva.etat === 'ecart' && r && r.source && r.source.type === 'tenue') bloquants.push(`TVA ${an} : déclarations ≠ comptes 445 ; voir les paiements « à prouver » de la TVA et les ventes (${(tva.points || []).filter((/** @type {any} */ p) => !/à vérifier/.test(p.titre)).map((/** @type {any} */ p) => p.detail).join(' ; ')})`);
  const taches = [fec.tache, ...tva.taches];
  if (approbation.affectation && !approbation.affectation.decidee) taches.push({ source_id: `affectation:${op}:${an}`, titre: `${an} : décider l’affectation du résultat ${an} de ${nom}`, detail: `Réserve légale, dividendes, report à nouveau ou autres réserves : aucun montant n’est proposé d’office. Dossier à rendre prêt avant le ${approbation.pretAvant.split('-').reverse().join('/')}.`, faite: false, manuelle: true });
  return { an, fec, bloquants, comptesAnnuels: comptesA, approbation, tva, taches };
}

/**
 * Tâches fixes (créées une seule fois chacune, clé unique source_id), jamais cochées par l'outil :
 *  - Test Compta Demat du FEC de l'exercice an, pour FCI et Chelsy : seulement après la clôture (à partir du 1er janvier
 *    an + 1, datée ce jour-là au plus tôt) et si an est un exercice dont Mon QG produit le FEC (config › fec › premierExercice) ;
 *  - confirmation au SIE du non-assujettissement à la TVA (société traitée non assujettie, pas encore confirmée).
 * @param {number} an exercice
 * @param {{ aujourdhui?: string, cfgs?: Record<string, any> }} [o] cfgs : chiffres par identifiant de société (config/<id>.json)
 */
export function tachesAnnuelles(an, { aujourdhui = new Date().toISOString().slice(0, 10), cfgs = Object.fromEntries(IDS_SOCIETES.map((id) => [id, chiffresSociete(id)])) } = {}) {
  const out = [];
  const apresCloture = `${an + 1}-01-01`;
  for (const [op, cfg] of /** @type {[string, any][]} */ (Object.entries(cfgs))) { // 07/12 (T13) : sociétés de config/gestion.json
    const premier = cfg && cfg.fec && cfg.fec.premierExercice;
    if (typeof premier === 'number' && an >= premier && aujourdhui >= apresCloture) out.push({ ...tacheTestComptaDemat(nomDe(cfg, op), an, op), date: aujourdhui });
    const t = cfg && cfg.tva;
    if (t && t.assujettie === false && !(t.confirmationSIE && t.confirmationSIE.date)) out.push(tacheSIE(t, op, nomDe(cfg, op)));
  }
  return out;
}
