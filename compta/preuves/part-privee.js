// Lot A-5a-1 (21/12/2026, feuille de route LMNP, action 25) : part privée d'un bien à usage mixte. Fonction pure.
// Règle et liste FERMÉE des raisons : config/fin-lmnp.json › part_privee (bien, motif de ses libellés au FEC, surface, règle).
//  - aucune clé n'est jamais déduite : « à prouver » tant que les nuits de l'exercice du bien (jeu « nuits », chercher_base table
//    nuits) ne sont pas complètes pour toutes ses plateformes, que la surface louée de l'exercice n'est pas prouvée et que la règle
//    de clé n'est pas écrite avec sa source (puis codée dans un lot avec son test) ; les nuits lues sont montrées comme plancher ;
//  - taux du cabinet : LUS dans les libellés du FEC du bien (motif de config) par les SEULS motifs de taux de la config
//    (part_privee.motifs_taux, avec leur source ; « NN % » seul, comme une TVA à 20 %, n'est pas lu : relecture 1 du lot A-5a-1a), affichés en comparaison seulement (« lu-cabinet »),
//    sans libellé ni montant recopiés ; ils ne deviennent jamais la clé.
import { createRequire } from 'node:module';
import { memeBien } from '../../api/_meme_bien.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').part_privee;
export const VERSION_PART_PRIVEE = CFG.version;
// taux imprimés : motifs de config, groupe nommé « taux », testés sur le libellé en minuscules sans accents
const TAUX = /** @type {string[]} */ (CFG.motifs_taux.motifs).map((m) => new RegExp(m, 'gi'));
const simple = (/** @type {any} */ s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const tauxDe = (/** @type {any} */ lib) => TAUX.flatMap((re) => [...simple(lib).matchAll(re)].map((m) => String((m.groups && m.groups.taux) || m[0]).replace(',', '.').replace(' ', '')));

/**
 * @param {{ an: number, bien: string, nuits: { biens: any[] } | null, fec: any[] | null, cfg?: any }} e
 *   nuits : contenu du jeu « nuits » de l'exercice (null = absent) ; fec : lignes du FEC de l'exercice { cle, date, compte, libelle }
 */
export function partPriveeLmnp({ an, bien, nuits, fec, cfg = CFG.biens[bien] }) {
  if (!cfg) throw new Error(`part privée : bien « ${bien} » absent de config/fin-lmnp.json › part_privee.biens`);
  /** @type {string[]} */ const raisons = [];
  const b = nuits && Array.isArray(nuits.biens) ? nuits.biens.find((x) => x && memeBien(String(x.bien), String(cfg.bien_nuits))) : null;
  if (!b) raisons.push('nuits-non-rangees');
  else {
    if (!b.complet) raisons.push('nuits-incompletes');
    if (b.rouge || (Array.isArray(b.aVerifier) && b.aVerifier.length)) raisons.push('nuits-a-verifier');
  }
  if (!cfg.surface || cfg.surface.prouvee !== true) raisons.push('surface-non-prouvee');
  if (!cfg.regle_cle) raisons.push('regle-cle-non-ecrite');
  else if (!raisons.length) raisons.push('regle-cle-non-codee');
  const motif = new RegExp(cfg.motif_fec, 'i');
  const ecritures = (fec || []).filter((l) => l && String(l.date || '').startsWith(`${an}-`) && motif.test(String(l.libelle || '')))
    .map((l) => ({ cle: l.cle || null, compte: String(l.compte), taux: tauxDe(l.libelle) }))
    .filter((e) => e.taux.length);
  return {
    version: VERSION_PART_PRIVEE, an, bien, regle: CFG.regle, statut: 'a-prouver', cle: null, raisons,
    nuits: b ? { complet: !!b.complet, prouvees_plancher: Number.isInteger(b.total) ? b.total : null, a_fournir: Array.isArray(b.aFournir) ? b.aFournir : [] } : null,
    surface: cfg.surface || null,
    cabinet: { statut: 'lu-cabinet', role: 'comparaison', source: fec ? 'libellés du FEC de l\'exercice' : null, ecritures, taux_lus: [...new Set(ecritures.flatMap((e) => e.taux))] }
  };
}
