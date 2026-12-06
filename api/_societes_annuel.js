// Exercice d'une société (FCI, Chelsy) pour l'écran « Déclaration » : S1 (FEC conforme, contrôle local proche de Test Compta
// Demat ; tout échec BLOQUE), S5 (comptes annuels et projet de décision d'approbation et d'affectation), S7 (déclarations de
// TVA comparées à la balance ; Chelsy non assujettie à confirmer au SIE). Tâches manuelles de Franck rendues avec faite = faux.
// Appelé par declarationSociete (api/_liasse_is.js) ; tâches créées la nuit par le robot « papiers » (api/_garde.js).
import { controleConformiteFEC, tacheTestComptaDemat } from './_fec_conformite.js';
import { comptesAnnuels, projetDecision } from './_comptes_annuels.js';
import { rapprocherTVA, declarationsTVA, tacheSIE } from './_tva_declarations.js';
import { valeurEtat } from './_etat.js';
import { FCI, CHELSY } from './_config.js';

const nomDe = (/** @type {any} */ cfg, /** @type {string} */ op) => (cfg && cfg.identite && cfg.identite.nom) || op.toUpperCase();

/**
 * @param {'fci'|'chelsy'} op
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
  const decision = valeurEtat(await lire(`affectation:${op}:${an}`).catch(() => null));
  const approbation = projetDecision(cfg, an, { comptes: comptesA, balance: comptes, decision, fecOk: fec.ok, aujourdhui, nom });
  // S7
  const decl = await declarationsTVA(op, an, lire);
  const tva = rapprocherTVA(cfg, comptes, decl.liste, { an, op, nom, depuisBalance: !!(r && r.source && r.source.type === 'balance') });
  const taches = [fec.tache, ...tva.taches];
  if (approbation.affectation && !approbation.affectation.decidee) taches.push({ source_id: `affectation:${op}:${an}`, titre: `${an} : décider l’affectation du résultat ${an} de ${nom}`, detail: `Réserve légale, dividendes, report à nouveau ou autres réserves : aucun montant n’est proposé d’office. Dossier à rendre prêt avant le ${approbation.pretAvant.split('-').reverse().join('/')}.`, faite: false, manuelle: true });
  return { an, fec, bloquants, comptesAnnuels: comptesA, approbation, tva, taches };
}

/**
 * Tâches fixes de l'exercice (créées une seule fois chacune, clé unique source_id) : Test Compta Demat pour FCI et Chelsy,
 * confirmation au SIE du non-assujettissement de Chelsy. Jamais cochées par l'outil.
 * @param {number} an @param {{ FCI?: any, CHELSY?: any }} [cfgs]
 */
export function tachesAnnuelles(an, cfgs = { FCI, CHELSY }) {
  const out = [];
  for (const [op, cfg] of /** @type {[string, any][]} */ ([['fci', cfgs.FCI], ['chelsy', cfgs.CHELSY]])) {
    out.push(tacheTestComptaDemat(nomDe(cfg, op), an, op));
    const t = cfg && cfg.tva;
    if (t && t.assujettie === false && !(t.confirmationSIE && t.confirmationSIE.date)) out.push(tacheSIE(t, op, nomDe(cfg, op)));
  }
  return out;
}
